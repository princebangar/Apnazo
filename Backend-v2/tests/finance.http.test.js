import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startAdminApp } from './helpers/adminHarness.js';
import { makeRestaurant, makeItem } from './helpers/foodFactories.js';
import { makeRestaurant as makeStore } from './helpers/qcFactories.js';
import { signAccessToken } from '../src/core/auth/token.js';
import { Customer } from '../src/core/customers/customer.model.js';
import { FoodOrder } from '../src/engines/commerce/orders/order.model.js';
import { QCOrder } from '../src/verticals/quickCommerce/domains/orders/order.model.js';
import { QCReturn } from '../src/verticals/quickCommerce/domains/returns/return.model.js';
import { FoodFeeSettings } from '../src/verticals/food/domains/admin/feeSettings.model.js';
import { FoodZone, FoodDeliveryCommissionRule } from '../src/verticals/food/domains/admin/pricingConfig.models.js';
import { createSettlementService as foodSettlement } from '../src/verticals/food/domains/orders/settlement.service.js';
import { createSettlementService as qcSettlement } from '../src/verticals/quickCommerce/domains/orders/settlement.service.js';
import { recordReturn } from '../src/core/finance/tds.js';
import { fyOf, istDay } from '../src/core/finance/fiscal.js';
import { LedgerEntry, accountBalance, postEntries } from '../src/core/ledger/ledger.js';
import { mapSettings } from '../src/core/settings/mapSettings.js';
import { settings } from '../src/core/settings/resolver.js';

/**
 * The finance section end to end: a Food order placed through the API and a grocery order, settled; then every report, the TDS taken
 * from a withdrawal, a declaration, the read-only financial admin and the downloads. Figures are worked by hand.
 *
 *   Food     2 x 120 + 3 x 60 = 420; GST 5% 21; delivery 20; fee 10 + 1.80; total 473. Commission 10% = 42. Restaurant 378, rider 20,
 *            GST 22.80, Apnazo 52.20
 *   Grocery  100; GST 5% 5; fee 10 + 1.80; delivery 0; total 117 (0.20 round off). Commission 10% = 10. Store 100 + 5 - 10 = 95,
 *            GST 1.80 (the store deposits its own 5), Apnazo 117 - 95 - 1.80 = 20.20
 */
const box = (a, b, c, d) => [{ latitude: a, longitude: c }, { latitude: a, longitude: d }, { latitude: b, longitude: d }, { latitude: b, longitude: c }];
const point = (lng, lat) => ({ type: 'Point', coordinates: [lng, lat] });
const BANK = { accountHolderName: 'Ravi Kumar', accountNumber: '123456789012', ifscCode: 'HDFC0001234', accountType: 'current', bankUpdatedAt: new Date(Date.now() - 5 * 86_400_000) };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

describe('finance: bills, GST, TDS, transactions, profit and loss (real app, real replica set)', () => {
    let app; let boss; let reader; let restaurant; let store; let rtoken; let stoken; let ctoken; let dal; let naan;
    const riderId = new mongoose.Types.ObjectId();
    const today = istDay(new Date());
    const FY = fyOf(new Date());

    before(async () => { app = await startAdminApp(); await Promise.all([FoodOrder.init(), QCOrder.init(), LedgerEntry.init()]); }, { timeout: 180000 });
    after(async () => { await app?.stop(); });
    beforeEach(async () => {
        await app.db.clear(); mapSettings.invalidateCache(); settings.invalidateCache();
        boss = (await app.superAdmin()).token;
        reader = (await app.makeAdmin({ permissions: ['finance.read'] })).token;
        const uid = String((await Customer.create({ phone: '9400000001', name: 'Asha' }))._id);
        ctoken = signAccessToken({ userId: uid, role: 'USER' });
        const zone = await FoodZone.create({ name: 'Indore', coordinates: box(22.6, 22.85, 75.7, 76.0) });
        restaurant = await makeRestaurant({ restaurantName: 'Spice Hub', location: point(75.86, 22.72), zoneId: zone._id, commissionPercent: 10, panNumber: 'ABCDE1234F', ...BANK });
        store = await makeStore({ restaurantName: 'Daily Mart', commissionPercent: 10, panNumber: '', ...BANK });
        rtoken = signAccessToken({ userId: String(restaurant._id), role: 'RESTAURANT' });
        stoken = signAccessToken({ userId: String(store._id), role: 'RESTAURANT' });
        dal = await makeItem(restaurant._id, { name: 'Dal', price: 120, basePrice: 120, approvalStatus: 'approved', foodType: 'Veg' });
        naan = await makeItem(restaurant._id, { name: 'Naan', price: 60, basePrice: 60, approvalStatus: 'approved', foodType: 'Veg' });
        await FoodFeeSettings.create({ platformFee: 10, gstRate: 5, platformFeeGstRate: 18 });
        await FoodDeliveryCommissionRule.create({ name: 'All', minDistance: 0, maxDistance: null, userDeliveryFee: 20, commissionPerKm: 0, basePayout: 15 });
    });

    let n = 0;
    const DONE = { orderStatus: 'delivered', 'payment.status': 'paid', 'deliveryState.deliveredAt': new Date(), 'dispatch.deliveryPartnerId': riderId };
    const foodOrder = async () => {
        const r = await app.call('POST', '/food/orders', { token: ctoken, body: { restaurantId: String(restaurant._id), items: [{ itemId: String(dal._id), quantity: 2 }, { itemId: String(naan._id), quantity: 3 }], address: { street: '12 MG Road', city: 'Indore', state: 'MP', location: point(75.9, 22.75) }, paymentMethod: 'cash', note: `n${(n += 1)}` } });
        assert.equal(r.status, 201, r.text);
        const id = r.body.data.order._id;
        await FoodOrder.updateOne({ _id: id }, { $set: DONE });
        await foodSettlement().settleOrder(id);
        return FoodOrder.findById(id).lean();
    };
    const groceryOrder = async () => {
        const o = await QCOrder.create({
            userId: new mongoose.Types.ObjectId(), restaurantId: store._id, customerName: '=cmd|calc', deliveryAddress: { street: '1 MG Road', city: 'Indore', state: 'MP' }, items: [{ itemId: 'x', name: 'Rice', price: 100, quantity: 1 }], payment: { method: 'razorpay', status: 'paid' }, orderStatus: 'delivered', riderTotalPayout: 0,
            pricing: { subtotal: 100, commissionableAmount: 100, tax: 5, gstRate: 5, platformFee: 10, platformFeeGst: 1.8, platformFeeGstRate: 18, roundOff: 0.2, total: 117 },
        });
        await QCOrder.updateOne({ _id: o._id }, { $set: DONE });
        await qcSettlement().settleOrder(o._id);
        return QCOrder.findById(o._id).lean();
    };
    const fin = async (path, token = reader) => { const r = await app.call('GET', `/platform/finance${path}`, { token }); assert.equal(r.status, 200, r.text.slice(0, 300)); return r.body.data; };
    const upload = (path, token, fields = {}) => {
        const f = new FormData();
        for (const [k, v] of Object.entries(fields)) f.append(k, v);
        f.append('file', new Blob([PDF], { type: 'application/pdf' }), 'declaration.pdf');
        return fetch(`${app.origin}/api/v1${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: f }).then(async (r) => ({ status: r.status, body: await r.json() }));
    };

    test('order ids are separate per service, the bill number is one series', async () => {
        const [a, b, c] = [await foodOrder(), await groceryOrder(), await foodOrder()];
        assert.deepEqual([a.order_id, b.order_id, c.order_id], ['ORD-FOD-001', 'ORD-GRO-001', 'ORD-FOD-002']);
        assert.deepEqual([a.billNo, b.billNo, c.billNo], [1, 2, 3].map((i) => `AP-${FY}-00${i}`));
        const d = await fin('/bills');
        assert.deepEqual(d.rows.map((r) => [r.billNo, r.orderNumber, r.service, r.total]), [[a.billNo, 'ORD-FOD-001', 'Food', 473], [b.billNo, 'ORD-GRO-001', 'Grocery', 117], [c.billNo, 'ORD-FOD-002', 'Food', 473]]);
        assert.deepEqual([d.totals.count, d.totals.total], [3, 1063]);
        assert.equal((await fin('/bills?service=qc')).rows.length, 1);
    });

    test('GST per order: who deposits what', async () => {
        await foodOrder(); await groceryOrder();
        const d = await fin('/gst');
        const [f, g] = d.rows;
        assert.deepEqual([f.taxableItems, f.itemGst, f.platformFeeGst, f.cgst, f.sgst, f.apnazoGst, f.sellerGst, f.depositedBy], [420, 21, 1.8, 11.4, 11.4, 22.8, 0, 'Apnazo']);
        assert.deepEqual([g.itemGst, g.platformFeeGst, g.apnazoGst, g.sellerGst, g.depositedBy], [5, 1.8, 1.8, 5, 'Seller']);
        assert.deepEqual([d.totals.totalGst, d.totals.apnazoGst, d.totals.sellerGst], [29.6, 24.6, 5]);
        assert.equal(await accountBalance('gst_payable'), 2_460, 'the ledger holds exactly what the report says Apnazo deposits');
    });

    test('a refunded grocery return is a negative GST line and lowers the sale TDS is taken on', async () => {
        const o = await groceryOrder();
        await QCReturn.collection.insertOne({ orderId: o._id, orderNumber: o.order_id, returnNumber: 'R1', restaurantId: store._id, status: 'refunded', refundedAt: new Date(), items: [{ lineIndex: 0, quantity: 1 }], money: { refund: 105 } });
        await recordReturn({ vertical: 'qc', order: o, returnId: new mongoose.Types.ObjectId(), share: 1, at: new Date() });
        const d = await fin('/gst?service=qc');
        assert.deepEqual(d.rows.map((r) => [r.type, r.itemGst]), [['Sale', 5], ['Return', -5]]);
        assert.deepEqual([d.totals.sellerGst, d.totals.apnazoGst, d.totals.count], [0, 1.8, 1]);
        assert.equal((await fin('/tds')).waiting[0].grossSale, 0);
    });

    test('TDS comes off the withdrawal: 0.1% with a PAN, 5% without; the seller sees it, the bank gets the rest', async () => {
        await foodOrder(); await groceryOrder();
        const before = (await app.call('GET', '/food/restaurant/finance', { token: rtoken })).body.data;
        assert.deepEqual([before.wallet.balance, before.tds.due, before.tds.ratePercent], [378, 0.42, 0.1]);
        const w = await app.call('POST', '/food/restaurant/withdraw', { token: rtoken, body: { amount: 378 } });
        assert.equal(w.status, 201, w.text);
        assert.deepEqual([w.body.data.withdrawal.amount, w.body.data.withdrawal.tds, w.body.data.withdrawal.netAmount], [378, 0.42, 377.58]);
        const row = (await app.call('GET', '/food/admin/withdrawals', { token: boss })).body.data.requests[0];
        assert.deepEqual([row.amount, row.tds, row.netAmount], [378, 0.42, 377.58]);

        let d = await fin('/tds');
        assert.deepEqual([d.totals.tdsDeducted, d.totals.tdsWaiting], [0, 0.42], 'not deducted until it is paid');
        assert.deepEqual(d.waiting.map((x) => [x.seller, x.grossSale]), [['Daily Mart', 100]]);
        const paid = await app.call('PATCH', `/food/admin/withdrawals/${row.id}`, { token: boss, body: { status: 'processed', reference: 'UTR1' } });
        assert.equal(paid.status, 200, paid.text);
        d = await fin('/tds');
        assert.deepEqual([d.totals.grossSale, d.totals.payout, d.totals.tdsDeducted, d.totals.net], [420, 378, 0.42, 377.58]);
        assert.deepEqual([d.rows[0].pan, d.rows[0].rate, d.rows[0].status, d.sellers[0].tds], ['ABCDE1234F', '0.1%', 'Paid', 0.42]);
        assert.deepEqual([await accountBalance('bank'), await accountBalance('tds_payable'), await accountBalance('payout_pending')], [37_758, 42, 0]);

        const s = (await app.call('GET', '/qc/restaurant/tds', { token: stoken })).body.data;
        assert.deepEqual([s.due, s.ratePercent, s.hasPan, s.declaration], [5, 5, false, null]);
    });

    test('a rejected withdrawal gives the money back and the TDS waits for the next one', async () => {
        await foodOrder();
        const w = await app.call('POST', '/food/restaurant/withdraw', { token: rtoken, body: { amount: 200 } });
        await app.call('PATCH', `/food/admin/withdrawals/${w.body.data.withdrawal.id}`, { token: boss, body: { status: 'rejected', reason: 'wrong bank' } });
        const f = (await app.call('GET', '/food/restaurant/finance', { token: rtoken })).body.data;
        assert.deepEqual([f.wallet.balance, f.tds.due], [378, 0.42]);
        assert.equal((await fin('/tds')).rows.length, 0);
    });

    test('declaration: the seller uploads, the admin approves, nothing is deducted; the reader cannot decide', async () => {
        await foodOrder();
        const up = await upload('/food/restaurant/tds/declaration', rtoken);
        assert.equal(up.status, 201, JSON.stringify(up.body));
        assert.equal(up.body.data.declaration.status, 'pending');
        const list = await fin('/declarations');
        assert.equal(list.waiting, 1);
        assert.match(list.rows[0].link, /private/);
        const url = `/platform/finance/declarations/${list.rows[0].id}`;
        assert.equal((await app.call('PATCH', url, { token: reader, body: { approve: true } })).status, 403);
        assert.equal((await app.call('PATCH', url, { token: boss, body: { approve: true } })).status, 200);
        const w = await app.call('POST', '/food/restaurant/withdraw', { token: rtoken, body: { amount: 378 } });
        assert.equal(w.body.data.withdrawal.tds, 0);
        assert.equal((await fin('/tds')).rows[0].reason, 'Declaration approved');
        assert.equal((await fin('/declarations')).rows[0].sentAt, list.rows[0].sentAt, 'approving does not move the day it was sent');
        assert.equal((await upload('/food/restaurant/tds/declaration', rtoken)).status, 409, 'already approved this year');
        // a store without a PAN cannot use one, whoever uploads
        assert.equal((await upload('/qc/restaurant/tds/declaration', stoken)).status, 400);
        assert.equal((await upload('/platform/finance/declarations', boss, { sellerId: String(store._id) })).status, 400);
        assert.equal((await upload('/platform/finance/declarations', reader, { sellerId: String(store._id) })).status, 403);
    });

    test('one order: every rupee explained, found by id, order id or bill number', async () => {
        const o = await foodOrder();
        for (const ref of [String(o._id), o.order_id, o.billNo]) assert.equal((await fin(`/orders/${ref}`)).id, String(o._id));
        const d = await fin(`/orders/${o.billNo}`);
        assert.equal(Math.round(d.bill.lines.reduce((a, l) => a + l.amount, 0) * 100) / 100, 473);
        assert.deepEqual(d.split, { sellerGot: 378, riderGot: 20, commission: 42, gstHeld: 22.8, platformProfit: 52.2, total: 473 });
        assert.equal(Math.round(d.sellerLines.reduce((a, l) => a + l.amount, 0) * 100), 37_800);
        assert.equal(Math.round(d.platformLines.reduce((a, l) => a + l.amount, 0) * 100), 5_220);
        assert.equal(d.tds[0].sale, 420);
        assert.equal(d.movements[0].event, 'Order money split');
        assert.equal((await app.call('GET', '/platform/finance/orders/NOPE', { token: reader })).status, 404);

        const g = await groceryOrder();
        const s = await fin(`/orders/${g.order_id}`);
        assert.deepEqual([s.split.sellerGot, s.split.platformProfit], [95, 20.2]);
        assert.equal(Math.round(s.sellerLines.reduce((a, l) => a + l.amount, 0) * 100), 9_500);

        const list = await fin('/orders');
        assert.deepEqual([list.total, list.totals.total, list.totals.platformProfit], [2, 590, 72.4]);
        assert.equal((await fin(`/orders?search=${o.billNo}`)).rows.length, 1);
        assert.equal((await fin('/orders?search=.*')).rows.length, 0, 'search text is not a pattern');
    });

    test('profit and loss by day, month and year: order profit, other costs, expenses', async () => {
        const o = await foodOrder(); await groceryOrder();
        await postEntries('t:cashback', 'customer.cashback', [{ account: 'platform', direction: 'debit', amountPaise: 1_000 }, { account: 'customer', accountId: o.userId, direction: 'credit', amountPaise: 1_000 }]);
        await postEntries('t:refund', 'order.refund', [{ account: 'escrow', direction: 'debit', amountPaise: 500 }, { account: 'customer', accountId: o.userId, direction: 'credit', amountPaise: 500 }], { orderId: o._id });
        await postEntries('t:refund2', 'order.refund', [{ account: 'escrow', direction: 'debit', amountPaise: 9_900 }, { account: 'customer', accountId: o.userId, direction: 'credit', amountPaise: 9_900 }], { orderId: new mongoose.Types.ObjectId() });
        const add = (body, token = boss) => app.call('POST', '/platform/finance/expenses', { token, body });
        assert.equal((await add({ day: today, category: 'rent', amount: 100 }, reader)).status, 403);
        for (const bad of [{ day: '2026-02-30', category: 'rent', amount: 1 }, { day: today, category: 'nope', amount: 1 }, { day: today, category: 'rent', amount: -1 }, { day: today, category: 'rent', amount: [5] }]) assert.equal((await add(bad)).status, 400);
        const x = await add({ day: today, category: 'rent', amount: '100.50', note: 'shop' });
        assert.equal(x.status, 201);
        assert.equal((await app.call('PUT', `/platform/finance/expenses/${x.body.data.id}`, { token: boss, body: { day: today, category: 'rent', amount: 30 } })).status, 200);

        // 72.40 order profit - 10 cashback - 5 refund after delivery = 57.40; - 30 rent = 27.40
        for (const by of ['day', 'month', 'year']) {
            const d = await fin(`/pnl?by=${by}`);
            assert.deepEqual([d.totals.orders, d.totals.sales, d.totals.orderProfit, d.totals.expenses, d.totals.net], [2, 590, 57.4, 30, 27.4], by);
            assert.equal(d.rows.at(-1).net, 27.4, by);
        }
        const foodOnly = await fin('/pnl?service=food');
        assert.deepEqual([foodOnly.totals.orderProfit, foodOnly.totals.expenses, foodOnly.wholeCompany], [47.2, 0, false]);
        assert.equal((await app.call('DELETE', `/platform/finance/expenses/${x.body.data.id}`, { token: boss })).status, 200);
        assert.equal((await fin('/pnl')).totals.net, 57.4);
        assert.equal((await app.call('GET', '/platform/finance/pnl?from=2020-01-01&to=2026-01-01', { token: reader })).status, 400, 'days for at most a year');
    });

    test('the financial admin only reads: every report opens, nothing else does, and a zone-limited admin is refused', async () => {
        for (const p of ['meta', 'bills', 'gst', 'tds', 'orders', 'pnl', 'expenses', 'declarations']) assert.equal((await app.call('GET', `/platform/finance/${p}`, { token: reader })).status, 200, p);
        assert.equal((await app.call('PUT', '/platform/finance/tds-settings', { token: reader, body: { enabled: false, rate: 0, rateNoPan: 0 } })).status, 403);
        for (const p of ['/food/admin/orders', '/food/admin/withdrawals', '/food/admin/customers', '/qc/admin/orders']) assert.equal((await app.call('GET', p, { token: reader })).status, 403, p);
        assert.deepEqual((await app.call('GET', '/platform/admins/me', { token: reader })).body.data.servicesAccess, []);
        const other = (await app.makeAdmin({ permissions: ['orders.write'] })).token;
        assert.equal((await app.call('GET', '/platform/finance/gst', { token: other })).status, 403);
        const zoned = (await app.makeAdmin({ permissions: ['finance.read'], foodZoneIds: [new mongoose.Types.ObjectId()] })).token;
        assert.equal((await app.call('GET', '/platform/finance/gst', { token: zoned })).status, 403);
        assert.equal((await app.call('GET', '/platform/finance/gst', { token: rtoken })).status, 403);
        assert.equal((await app.call('GET', '/platform/finance/gst', {})).status, 401);
        const set = await app.call('PUT', '/platform/finance/tds-settings', { token: boss, body: { enabled: true, rate: 1, rateNoPan: 10 } });
        assert.deepEqual(set.body.data, { enabled: true, rate: 1, rateNoPan: 10 });
    });

    test('downloads: csv and xlsx, a formula in a name is harmless', async () => {
        await foodOrder(); await groceryOrder();
        const get = (path) => fetch(`${app.origin}/api/v1/platform/finance${path}`, { headers: { authorization: `Bearer ${reader}` } });
        const csv = await get('/orders?format=csv');
        assert.equal(csv.status, 200);
        assert.match(csv.headers.get('content-disposition'), /apnazo-transactions-.*\.csv/);
        const text = await csv.text();
        assert.match(text, /'=cmd\|calc/);
        assert.match(text, /Total/);
        for (const p of ['bills', 'gst', 'tds', 'pnl', 'expenses', 'orders']) {
            const x = await get(`/${p}?format=xlsx`);
            assert.equal(x.status, 200, p);
            assert.equal(Buffer.from(await x.arrayBuffer()).subarray(0, 2).toString(), 'PK', p);
        }
    });
});
