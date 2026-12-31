import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startTestDb } from '../../../../tests/helpers/testDb.js';
import { fyOf, bucketOf, istDay, isDay, isFy, rangeOf, fyRange, daysBetween } from '../fiscal.js';
import { gstHeldOf, gstLinesOf, profitLinesOf, sellerSaleOf, netSubsidyOf } from '../orderMoney.js';
import { issueBill, FinanceBill, formatBillNo } from '../bills.js';
import { recordSale, claimTds, releaseTds, tdsPreview, submitDeclaration, decideDeclaration, pickRows, TdsEntry, TdsDeclaration } from '../tds.js';
import { cellOf } from '../sheet.js';
import { settings } from '../../settings/resolver.js';
import { registerFinanceVertical } from '../verticals.js';
import { servicesAccessOf, can } from '../../identity/permissions.js';

const oid = () => new mongoose.Types.ObjectId();

describe('Indian days and financial years', () => {
    test('the year changes at midnight in India on 1 April, not in UTC', () => {
        assert.equal(fyOf('2026-03-31T18:29:59Z'), '2526');
        assert.equal(fyOf('2026-03-31T18:30:00Z'), '2627');
        assert.equal(fyOf('2027-01-15T00:00:00Z'), '2627');
        assert.equal(fyOf('2099-06-01T00:00:00Z'), '9900');
    });
    test('days, months and ranges', () => {
        assert.equal(istDay('2026-12-31T19:00:00Z'), '2027-01-01');
        assert.equal(bucketOf('2026-12-31T19:00:00Z', 'month'), '2027-01');
        assert.deepEqual([isDay('2026-02-30'), isDay('2026-02-28'), isDay({ $gt: '' }), isFy('2627'), isFy('2628')], [false, true, false, true, false]);
        const r = rangeOf('2026-12-31', '2026-12-31');
        assert.equal(r.$gte.toISOString(), '2026-12-30T18:30:00.000Z');
        assert.equal(r.$lt.toISOString(), '2026-12-31T18:30:00.000Z');
        assert.deepEqual(fyRange('2627'), { from: '2026-04-01', to: '2027-03-31' });
        assert.equal(daysBetween('2026-04-01', '2027-03-31'), 365);
    });
});

describe('one order: tax, sale and profit (worked by hand)', () => {
    // 420 of food (GST 5% on top = 21), delivery 20, platform fee 10 + 1.80; commission 42; rider 20; total 473 (0.20 round off)
    const pricing = { subtotal: 420, commissionableAmount: 420, tax: 21, gstRate: 5, deliveryFee: 20, platformFee: 10, platformFeeGst: 1.8, platformFeeGstRate: 18, roundOff: 0.2, total: 473, restaurantCommission: 42, itemGstPaidBy: 'platform', gstHeld: 22.8 };
    const food = { pricing, platformProfit: 52.2, riderTotalPayout: 20 };

    test('Food: Apnazo holds all the GST; a grocery order: only that on its own fee', () => {
        assert.equal(gstHeldOf(food), 22.8);
        const g = gstLinesOf(food);
        assert.deepEqual([g.totalGst, g.cgst, g.sgst, g.apnazoGst, g.sellerGst], [22.8, 11.4, 11.4, 22.8, 0]);
        const qc = gstLinesOf({ pricing: { ...pricing, itemGstPaidBy: undefined } });
        assert.deepEqual([qc.apnazoGst, qc.sellerGst], [1.8, 21]);
    });
    test('an odd paisa of tax is not lost between CGST and SGST', () => {
        const g = gstLinesOf({ pricing: { tax: 0.05, platformFeeGst: 0 } });
        assert.equal(Math.round((g.cgst + g.sgst) * 100), 5);
    });
    test('the profit lines add up to the profit: 42 + 10 + 20 - 20 + 0.20 = 52.20', () => {
        const { profit, lines } = profitLinesOf(food);
        assert.equal(profit, 52.2);
        assert.deepEqual([lines.commission, lines.platformFee, lines.deliveryCharged, lines.riderPay, lines.other], [42, 10, 20, -20, 0.2]);
    });
    test('an order settled before this change had the fee GST inside its profit: it is taken out', () => {
        const { gstHeld, itemGstPaidBy, ...old } = pricing;
        assert.equal(profitLinesOf({ pricing: old, platformProfit: 54, riderTotalPayout: 20 }).profit, 52.2);
    });
    test('the sale for TDS: without GST, before commission, less the seller\'s own discount, plus an offer Apnazo funds', () => {
        assert.equal(sellerSaleOf(food), 420);
        assert.equal(sellerSaleOf({ pricing: { ...pricing, discount: 50, discountFundedByPlatform: false } }), 370);
        assert.equal(sellerSaleOf({ pricing: { ...pricing, discount: 50, discountFundedByPlatform: true } }), 420);
        assert.equal(sellerSaleOf({ pricing: { ...pricing, packagingMode: 'RESTAURANT', packagingFee: 15 } }), 435);
        assert.equal(netSubsidyOf({ subtotal: 105, gstInclusiveItemAmount: 105, gstRate: 5, platformItemSubsidy: 21 }), 20);
    });
});

test('permissions: a finance-only admin reads finance and nothing else, and gets no panel', () => {
    const a = { adminLevel: 'subadmin', permissions: ['finance.read'] };
    assert.deepEqual(servicesAccessOf(a), []);
    assert.deepEqual([can(a, 'finance'), can(a, 'finance', 'write'), can(a, 'orders'), can(a, 'payments')], [true, false, false, false]);
    assert.deepEqual(servicesAccessOf({ adminLevel: 'subadmin', permissions: ['finance.read', 'orders.read'] }), ['food']);
    assert.equal(can({ adminLevel: 'taxi_superadmin' }, 'finance'), false);
});

test('a spreadsheet cell: money stays a number, a name that looks like a formula is defused', () => {
    assert.equal(cellOf({ a: -5 }, ['a', 'A', 'money']), -5);
    assert.equal(cellOf({ a: '=HYPERLINK("x")' }, ['a', 'A']), '\'=HYPERLINK("x")');
    assert.equal(cellOf({ a: '2026-12-31T19:00:00Z' }, ['a', 'A', 'date']), '2027-01-01 00:30');
});

describe('bills and TDS (real MongoDB)', () => {
    let db; const seller = oid(); const twin = oid(); const noPan = oid();
    const people = new Map([[String(seller), 'ABCDE1234F'], [String(twin), 'abcde1234f'], [String(noPan), 'nonsense']]);
    const Seller = { findById: (id) => ({ select: () => ({ lean: async () => (people.has(String(id)) ? { _id: id, restaurantName: 'S', panNumber: people.get(String(id)) } : null) }) }) };
    before(async () => { db = await startTestDb(); registerFinanceVertical({ key: 'food', label: 'Food', Seller }); }, { timeout: 180000 });
    after(async () => { await db?.stop(); });
    beforeEach(async () => { await db.clear(); settings.invalidateCache(); });

    const bill = (orderId = oid(), at = new Date('2026-12-31T10:00:00Z')) => issueBill({ vertical: 'food', orderId, orderNumber: 'ORD-FOD-001', sellerId: seller, total: 100, at });

    test('40 bills at once: AP-2627-001 to 040 with no gap and no repeat', async () => {
        const made = await Promise.all(Array.from({ length: 40 }, () => bill()));
        assert.deepEqual(made.map((b) => b.seq).sort((a, b) => a - b), Array.from({ length: 40 }, (_, i) => i + 1));
        assert.equal(formatBillNo('2627', 1), 'AP-2627-001');
        assert.equal(formatBillNo('2627', 1000), 'AP-2627-1000');
    });
    test('one order gets one bill however often it is asked; a new financial year starts at 001', async () => {
        const id = oid();
        const made = await Promise.all(Array.from({ length: 6 }, () => bill(id)));
        assert.equal(new Set(made.map((b) => b.billNo)).size, 1);
        assert.equal(await FinanceBill.countDocuments(), 1);
        assert.equal((await bill(oid(), new Date('2027-03-31T18:30:00Z'))).billNo, 'AP-2728-001');
        assert.equal((await bill()).billNo, 'AP-2627-002');
    });

    const NOW = new Date();
    const sale = (owner, rupees, at = NOW) => recordSale({ vertical: 'food', at, order: { _id: oid(), restaurantId: owner, order_id: 'X', pricing: { subtotal: rupees, commissionableAmount: rupees } } });

    test('0.1% of the gross sale, once: a second payout takes nothing, a rejected one gives the rows back', async () => {
        await sale(seller, 10_000); await sale(seller, 5_000);
        assert.deepEqual([(await tdsPreview(seller)).duePaise, (await tdsPreview(seller)).orders], [1_500, 2]);
        const p1 = oid();
        assert.deepEqual(await claimTds({ payoutId: p1, ownerId: seller, amountPaise: 500_000 }), { tdsPaise: 1_500, tdsGrossPaise: 1_500_000 });
        assert.deepEqual(await claimTds({ payoutId: p1, ownerId: seller, amountPaise: 500_000 }), { tdsPaise: 1_500, tdsGrossPaise: 1_500_000 }, 'the same payout again');
        assert.equal((await claimTds({ payoutId: oid(), ownerId: seller, amountPaise: 500_000 })).tdsPaise, 0);
        await releaseTds(p1);
        assert.equal((await tdsPreview(seller)).duePaise, 1_500);
    });
    test('5% without a valid PAN; the rates and the switch are settings', async () => {
        await sale(noPan, 1_000);
        assert.deepEqual([(await tdsPreview(noPan)).duePaise, (await tdsPreview(noPan)).reason], [5_000, 'no_pan']);
        await settings.set('finance.tdsRateNoPan', { level: 'global', value: 20 });
        assert.equal((await tdsPreview(noPan)).duePaise, 20_000);
        await settings.set('finance.tdsEnabled', { level: 'global', value: false });
        assert.equal((await tdsPreview(noPan)).duePaise, 0);
        settings.invalidateCache();
    });
    test('a declaration does nothing until approved; then it covers that year only, and every outlet on the PAN', async () => {
        await sale(seller, 1_000); await sale(twin, 1_000);
        const nextYear = new Date(NOW.getTime() + 370 * 86_400_000);
        await sale(seller, 1_000, nextYear);
        const d = await submitDeclaration({ ownerId: seller, documentFile: 'private/a/b.pdf', by: 'seller' });
        assert.equal(d.status, 'pending');
        assert.equal((await tdsPreview(seller)).duePaise, 200);
        await decideDeclaration(d._id, { approve: true, by: 'x' });
        assert.equal((await tdsPreview(seller)).duePaise, 100, 'only next year\'s sale is still taxed');
        assert.equal((await tdsPreview(twin)).duePaise, 0);
        await assert.rejects(submitDeclaration({ ownerId: seller, documentFile: 'private/a/c.pdf', by: 'seller' }), (e) => e.statusCode === 409);
        await assert.rejects(decideDeclaration(d._id, { approve: false }), (e) => e.statusCode === 400, 'a reason is needed');
        await decideDeclaration(d._id, { approve: false, reason: 'expired' });
        assert.equal((await tdsPreview(twin)).duePaise, 100);
        assert.equal((await submitDeclaration({ ownerId: seller, documentFile: 'private/a/c.pdf', by: 'seller' })).status, 'pending');
        assert.equal(await TdsDeclaration.countDocuments(), 1);
        await assert.rejects(submitDeclaration({ ownerId: noPan, documentFile: 'private/a/c.pdf', by: 'seller' }), (e) => e.statusCode === 400);
    });
    test('rows are never picked so that TDS eats the payout or turns negative', async () => {
        const row = (kind, tdsPaise, at) => ({ kind, tdsPaise, at });
        assert.equal(pickRows([row('sale', 60, 1), row('sale', 60, 2)], 100).length, 1);
        assert.deepEqual(pickRows([row('sale', 10, 1), row('return', -30, 2)], 100).map((r) => r.kind), ['sale']);
        assert.equal(pickRows([row('return', -30, 2)], 100).length, 0);
        await sale(seller, 100); await sale(seller, 100);
        assert.equal(await TdsEntry.countDocuments({ payoutId: null }), 2);
    });
});
