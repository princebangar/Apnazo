import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { startAdminApp } from './helpers/adminHarness.js';
import { makeRestaurant, makeItem } from './helpers/foodFactories.js';
import { signAccessToken } from '../src/core/auth/token.js';
import { Customer } from '../src/core/customers/customer.model.js';
import { CustomerWallet } from '../src/core/wallet/wallet.model.js';
import { Wallet, getBalancePaise } from '../src/core/wallet/wallet.js';
import { LedgerEntry } from '../src/core/ledger/ledger.js';
import { PayoutRequest, resolvePayout } from '../src/core/wallet/payout.js';
import { FoodItem } from '../src/verticals/food/domains/menu/food.model.js';
import { FoodAddon } from '../src/verticals/food/domains/menu/addon.model.js';
import { FoodOrder } from '../src/engines/commerce/orders/order.model.js';
import { FoodRestaurant } from '../src/verticals/food/domains/restaurants/restaurant.model.js';
import { FoodFeeSettings } from '../src/verticals/food/domains/admin/feeSettings.model.js';
import { FoodCommissionSchedule } from '../src/verticals/food/domains/admin/commissionSchedule.model.js';
import { FoodZone, FoodDeliveryCommissionRule } from '../src/verticals/food/domains/admin/pricingConfig.models.js';
import { FoodOffer } from '../src/verticals/food/domains/offers/offers.models.js';
import { createSettlementService } from '../src/verticals/food/domains/orders/settlement.service.js';
import { evaluateCancellation } from '../src/verticals/food/domains/orders/refundPolicy.js';
import { mapSettings } from '../src/core/settings/mapSettings.js';

/**
 * The restaurant's MONEY, worked by hand. Every expected figure below was calculated on paper from the menu prices and the rules
 * (GST 5% on food + packaging, platform fee 10 + 18% GST, delivery 20, commission as stated), NOT by running the code, and is written in
 * integer paise. The orders are placed through the real API (so the stored pricing snapshot is what checkout really produces), delivered,
 * settled, and the restaurant's wallet is compared with the hand figure.
 *
 * Apnazo deposits the GST on restaurant food (section 9(5)), so no GST is part of what the restaurant is paid.
 */
const box = (a, b, c, d) => [{ latitude: a, longitude: c }, { latitude: a, longitude: d }, { latitude: b, longitude: d }, { latitude: b, longitude: c }];
const point = (lng, lat) => ({ type: 'Point', coordinates: [lng, lat] });
const BANK = { accountHolderName: 'Ravi Kumar', accountNumber: '123456789012', ifscCode: 'HDFC0001234', accountType: 'current' };
const HOUR = 3600_000;

describe('restaurant money: bill -> order snapshot -> settlement -> wallet -> screens (real app, real replica set)', () => {
    let app; let ctoken; let uid; let restaurant; let rtoken; let dal; let naan; let biryani; let raita; let zone;
    const settle = createSettlementService();
    const riderId = new mongoose.Types.ObjectId();
    let seq = 0;

    before(async () => {
        app = await startAdminApp();
        await Promise.all([Customer.init(), FoodOrder.init(), FoodItem.init(), CustomerWallet.init(), Wallet.init(), LedgerEntry.init(), PayoutRequest.init()]);
    }, { timeout: 180000 });
    after(async () => { await app?.stop(); });

    beforeEach(async () => {
        await app.db.clear();
        mapSettings.invalidateCache();
        uid = String((await Customer.create({ phone: '9400000001', name: 'Asha' }))._id);
        ctoken = signAccessToken({ userId: uid, role: 'USER' });
        zone = await FoodZone.create({ name: 'Indore', coordinates: box(22.6, 22.85, 75.7, 76.0) });
        restaurant = await makeRestaurant({ location: point(75.86, 22.72), zoneId: zone._id, status: 'approved', commissionPercent: 10, ...BANK, bankUpdatedAt: new Date(Date.now() - 3 * 24 * HOUR) });
        rtoken = signAccessToken({ userId: String(restaurant._id), role: 'RESTAURANT' });
        dal = await makeItem(restaurant._id, { name: 'Dal Tadka', price: 120, basePrice: 120, approvalStatus: 'approved', foodType: 'Veg' });
        naan = await makeItem(restaurant._id, { name: 'Butter Naan', price: 60, basePrice: 60, approvalStatus: 'approved', foodType: 'Veg' });
        raita = await FoodAddon.create({ restaurantId: restaurant._id, draft: { name: 'Raita', price: 30 }, published: { name: 'Raita', price: 30 }, approvalStatus: 'approved', requestedAt: new Date() });
        biryani = await makeItem(restaurant._id, {
            name: 'Biryani', price: 150, basePrice: 150, approvalStatus: 'approved', foodType: 'Non-Veg', addonIds: [raita._id],
            variantsEnabled: true, variants: [{ name: 'Half', price: 150 }, { name: 'Full', price: 250 }],
        });
        await FoodFeeSettings.create({ platformFee: 10, gstRate: 5, platformFeeGstRate: 18 });
        await FoodDeliveryCommissionRule.create({ name: 'All', minDistance: 0, maxDistance: null, userDeliveryFee: 20, commissionPerKm: 0, basePayout: 15 });
    });

    const address = { street: '12 MG Road', city: 'Indore', state: 'MP', location: point(75.9, 22.75) };
    const R = (method, path, body) => app.call(method, `/food/restaurant${path}`, { token: rtoken, body });
    const place = async (items, over = {}) => {
        const r = await app.call('POST', '/food/orders', { token: ctoken, body: { restaurantId: String(restaurant._id), items, address, paymentMethod: 'cash', note: `n${(seq += 1)}`, ...over } });
        assert.equal(r.status, 201, r.text);
        return FoodOrder.findById(r.body.data.order._id).lean();
    };
    const deliver = async (order, { method = 'cash', at = new Date() } = {}) => {
        await FoodOrder.updateOne({ _id: order._id }, { $set: { orderStatus: 'delivered', 'payment.status': 'paid', 'payment.method': method, 'deliveryState.deliveredAt': at, 'dispatch.deliveryPartnerId': riderId } });
        return settle.settleOrder(order._id);
    };
    const wallet = () => getBalancePaise('RESTAURANT', restaurant._id);
    const dalLine = (q) => ({ itemId: String(dal._id), quantity: q });
    const naanLine = (q) => ({ itemId: String(naan._id), quantity: q });
    const fullBiryani = (q) => ({ itemId: String(biryani._id), variantId: String(biryani.variants.find((v) => v.name === 'Full')._id), quantity: q, addonIds: [String(raita._id)] });
    const coupon = (over) => FoodOffer.create({ discountType: 'percentage', discountValue: 10, ...over });

    /** One order, hand figures: what the customer pays, what the restaurant is credited, the commission, and that the three shares add up. */
    const check = async (order, { total, restaurantPaise, commission }) => {
        assert.equal(order.pricing.total, total, 'customer total');
        const before = await wallet();
        const done = await deliver(order);
        assert.equal(done.settled, true);
        assert.equal(await wallet() - before, restaurantPaise, 'restaurant wallet credit (paise)');
        const o = await FoodOrder.findById(order._id).lean();
        assert.equal(o.pricing.restaurantCommission, commission, 'commission');
        const legs = await LedgerEntry.find({ postingKey: `settle:${order._id}` }).lean();
        const sum = (d) => legs.filter((l) => l.direction === d).reduce((a, l) => a + l.amountPaise, 0);
        assert.equal(sum('debit'), sum('credit'), 'ledger balances');
        assert.equal(sum('debit'), Math.round(total * 100));
        assert.equal(legs.find((l) => l.account === 'restaurant')?.amountPaise ?? 0, restaurantPaise);
        return o;
    };

    describe('worked examples (GST excluded from menu prices, 5%)', () => {
        test('2 x Dal (120) + 3 x Naan (60) = 420; GST 21.00; delivery 20; platform fee 10 + 1.80; commission 10% of 420 = 42', async () => {
            const o = await place([dalLine(2), naanLine(3)]);
            // 420 + 21 + 20 + 10 + 1.80 = 472.80 -> 473. The restaurant keeps 420 - 42 = 378.00; the 21 GST is Apnazo's to deposit
            assert.equal(o.pricing.subtotal, 420);
            assert.equal(o.pricing.tax, 21);
            const done = await check(o, { total: 473, restaurantPaise: 37_800, commission: 42 });
            // GST kept aside: 21 on the food + 1.80 on the platform fee. Platform: 473 - 378 - 20 rider - 22.80 = 52.20
            assert.equal(done.pricing.gstHeld, 22.8);
            assert.equal(done.platformProfit, 52.2);
            const legs = await LedgerEntry.find({ postingKey: `settle:${o._id}`, account: 'gst_payable' }).lean();
            assert.deepEqual(legs.map((l) => [l.direction, l.amountPaise]), [['credit', 2_280]]);
        });

        test('a variant, an add-on and quantity: 2 x (Biryani Full 250 + Raita 30) = 560; GST 28; commission 56', async () => {
            const o = await place([fullBiryani(2)]);
            // 560 + 28 + 20 + 11.80 = 619.80 -> 620. Restaurant: 560 - 56 = 504.00
            assert.equal(o.pricing.subtotal, 560);
            await check(o, { total: 620, restaurantPaise: 50_400, commission: 56 });
        });

        test('percent coupon with a Rs 50 cap that the RESTAURANT funded: 20% of 560 = 112 -> 50, comes off the restaurant, GST still on 560', async () => {
            await coupon({ couponCode: 'R20', discountValue: 20, maxDiscount: 50, createdByRole: 'RESTAURANT' });
            const o = await place([fullBiryani(2)], { couponCode: 'R20' });
            // customer: 560 - 50 + 28 + 20 + 11.80 = 569.80 -> 570. Restaurant: 560 - 50 - 56 = 454.00
            assert.equal(o.pricing.discount, 50);
            await check(o, { total: 570, restaurantPaise: 45_400, commission: 56 });
        });

        test('the same coupon funded by the PLATFORM: the restaurant is paid as if there were none (504.00); the platform pays the 50', async () => {
            await coupon({ couponCode: 'P20', discountValue: 20, maxDiscount: 50, createdByRole: 'ADMIN' });
            const o = await place([fullBiryani(2)], { couponCode: 'P20' });
            const done = await check(o, { total: 570, restaurantPaise: 50_400, commission: 56 });
            // the rider is paid the 20 delivery fee; GST kept aside 28 + 1.80. 570 - 504 - 20 - 29.80 = 16.20 for the platform
            // (56 commission + 10 platform fee + 0.20 round off - 50 coupon)
            assert.equal(done.riderTotalPayout, 20);
            assert.equal(done.platformProfit, 16.2);
        });

        test('a percent coupon is floored to whole rupees: 12.5% of 420 = 52.5 -> 52 (restaurant funded)', async () => {
            await coupon({ couponCode: 'P125', discountValue: 12.5, createdByRole: 'RESTAURANT' });
            const o = await place([dalLine(2), naanLine(3)], { couponCode: 'P125' });
            // customer: 420 - 52 + 21 + 31.80 = 420.80 -> 421. Restaurant: 420 - 52 - 42 = 326.00
            assert.equal(o.pricing.discount, 52);
            await check(o, { total: 421, restaurantPaise: 32_600, commission: 42 });
        });

        test('flat Rs 30 coupon, restaurant funded: restaurant = 420 - 30 - 42 = 348.00', async () => {
            await coupon({ couponCode: 'F30', discountType: 'flat-price', discountValue: 30, createdByRole: 'RESTAURANT' });
            const o = await place([dalLine(2), naanLine(3)], { couponCode: 'F30' });
            await check(o, { total: 443, restaurantPaise: 34_800, commission: 42 });
        });

        test('prices that INCLUDE GST: 2 x Dal + 1 x Naan = 300 listed; the restaurant keeps the net 285.71 - 10% of it (28.57) = 257.14; the GST inside the price is Apnazo\'s to deposit', async () => {
            await FoodRestaurant.updateOne({ _id: restaurant._id }, { priceIncludesGst: true });
            const o = await place([dalLine(2), naanLine(1)]);
            // 300 + 20 + 11.80 = 331.80 -> 332
            assert.equal(o.pricing.commissionableAmount, 285.71);
            await check(o, { total: 332, restaurantPaise: 25_714, commission: 28.57 });
        });

        test('packaging the RESTAURANT owns (Rs 5 a unit): 3 x Dal = 360 + 15; GST on 375 = 18.75; restaurant = 360 + 15 - 36 = 339.00', async () => {
            await FoodFeeSettings.updateOne({}, { packagingCharge: { isEnabled: true, mode: 'RESTAURANT' } });
            await FoodItem.updateOne({ _id: dal._id }, { packagingCharge: { isEnabled: true, amount: 5, unitsPerCharge: 1 } });
            const o = await place([dalLine(3)]);
            // 360 + 15 + 18.75 + 31.80 = 425.55 -> 426
            assert.equal(o.pricing.packagingFee, 15);
            await check(o, { total: 426, restaurantPaise: 33_900, commission: 36 });
        });

        test('packaging the PLATFORM keeps (Rs 12 a order): 3 x Dal = 360; restaurant = 360 - 36 = 324.00', async () => {
            await FoodFeeSettings.updateOne({}, { packagingCharge: { isEnabled: true, mode: 'ADMIN', adminChargePerOrder: 12 } });
            const o = await place([dalLine(3)]);
            // 360 + 12 + 18.60 + 31.80 = 422.40 -> 422
            assert.equal(o.pricing.packagingFee, 12);
            await check(o, { total: 422, restaurantPaise: 32_400, commission: 36 });
        });

        test('a cart that MIXES an inclusive dish (2 x Dal, GST inside) with an exclusive one (3 x Naan): no GST reaches the restaurant, inside the price or on top', async () => {
            await FoodItem.updateOne({ _id: dal._id }, { priceIncludesGst: true });
            const o = await place([dalLine(2), naanLine(3)]);
            // Dal 240 incl: tax inside 240 - 228.57 = 11.43. Naan 180 excl: tax 9.00. Customer: 228.57 + 180 + 20.43 + 31.80 = 460.80 -> 461
            // Commission: 10% of net food (228.57 + 180 = 408.57) = 40.86. Restaurant: 408.57 - 40.86 = 367.71
            assert.equal(o.pricing.tax, 20.43);
            assert.equal(o.pricing.commissionableAmount, 408.57);
            await check(o, { total: 461, restaurantPaise: 36_771, commission: 40.86 });
        });
    });

    describe('commission: the rate in force when the order was PLACED', () => {
        const base = async () => place([dalLine(2), naanLine(3)]); // 420 (GST 21 is not the restaurant's)
        const window = (over) => FoodCommissionSchedule.create({ startsAt: new Date(Date.now() - HOUR), endsAt: new Date(Date.now() + HOUR), ...over });

        test('the restaurant\'s own schedule (15% = 63.00) beats a platform-wide one (5%) and the standing 10%', async () => {
            await window({ label: 'Platform festive', commission: { type: 'percentage', value: 5 } });
            const s = await window({ restaurantId: restaurant._id, label: 'Diwali', commission: { type: 'percentage', value: 15 } });
            const o = await check(await base(), { total: 473, restaurantPaise: 35_700, commission: 63 });
            assert.equal(o.pricing.commissionSource, 'schedule_restaurant');
            assert.equal(String(o.pricing.commissionScheduleId), String(s._id));
        });

        test('a platform-wide schedule alone (5% = 21.00); a flat Rs 25 schedule; a schedule that ended before the order was placed does not apply', async () => {
            await window({ commission: { type: 'percentage', value: 5 } });
            const o1 = await check(await base(), { total: 473, restaurantPaise: 39_900, commission: 21 });
            assert.equal(o1.pricing.commissionSource, 'schedule_platform');

            await FoodCommissionSchedule.deleteMany({});
            await window({ restaurantId: restaurant._id, commission: { type: 'amount', value: 25 } });
            await check(await base(), { total: 473, restaurantPaise: 39_500, commission: 25 });

            await FoodCommissionSchedule.deleteMany({});
            await window({ restaurantId: restaurant._id, startsAt: new Date(Date.now() - 5 * HOUR), endsAt: new Date(Date.now() - 4 * HOUR), commission: { type: 'percentage', value: 90 } });
            const o3 = await check(await base(), { total: 473, restaurantPaise: 37_800, commission: 42 });
            assert.equal(o3.pricing.commissionSource, 'restaurant_default');
        });

        test('a schedule that ends before delivery still applies (judged at placing); one that starts after placing does not', async () => {
            const placed = await base();
            await FoodOrder.collection.updateOne({ _id: placed._id }, { $set: { createdAt: new Date(Date.now() - 3 * HOUR) } }); // createdAt is immutable through mongoose
            await window({ restaurantId: restaurant._id, startsAt: new Date(Date.now() - 4 * HOUR), endsAt: new Date(Date.now() - 2 * HOUR), commission: { type: 'percentage', value: 20 } });
            await window({ restaurantId: restaurant._id, startsAt: new Date(Date.now() - 2 * HOUR), endsAt: new Date(Date.now() + HOUR), commission: { type: 'percentage', value: 50 } });
            await check({ ...placed, _id: placed._id }, { total: 473, restaurantPaise: 33_600, commission: 84 }); // 420 - 20% of 420
        });

        test('no commission configured at all (null): the restaurant keeps everything, 420.00', async () => {
            await FoodRestaurant.updateOne({ _id: restaurant._id }, { commissionPercent: null });
            await check(await base(), { total: 473, restaurantPaise: 42_000, commission: 0 });
        });
    });

    describe('settlement is one-time, and COD / online differ only in where the customer\'s money comes from', () => {
        test('cash is debited from the rider\'s cash collection, online from escrow; both pay the restaurant the same; a second run pays nothing more', async () => {
            const cash = await place([dalLine(2), naanLine(3)]);
            await check(cash, { total: 473, restaurantPaise: 37_800, commission: 42 });
            assert.equal((await LedgerEntry.find({ postingKey: `settle:${cash._id}`, direction: 'debit', account: { $ne: 'platform' } }).lean())[0].account, 'cod_cash');
            assert.equal((await settle.settleOrder(cash._id)).settled, false);
            assert.equal(await wallet(), 37_800, 'a repeat pays nothing');
            assert.equal(await settle.settleBacklog(), 0);

            const online = await place([dalLine(2), naanLine(3)]);
            await FoodOrder.updateOne({ _id: online._id }, { $set: { orderStatus: 'delivered', 'payment.status': 'paid', 'payment.method': 'razorpay', 'dispatch.deliveryPartnerId': riderId, 'deliveryState.deliveredAt': new Date() } });
            // the sweep finds it, and two parallel sweeps/taps still pay once
            await Promise.all([settle.settleOrder(online._id), settle.settleOrder(online._id), settle.settleBacklog()]);
            assert.equal(await wallet(), 75_600);
            assert.equal((await LedgerEntry.find({ postingKey: `settle:${online._id}`, direction: 'debit', account: { $ne: 'platform' } }).lean())[0].account, 'escrow');
        });

        test('an order that was not delivered, or whose cash was not collected, pays nothing', async () => {
            const o = await place([dalLine(1)]);
            assert.equal((await settle.settleOrder(o._id)).settled, false);
            await FoodOrder.updateOne({ _id: o._id }, { $set: { orderStatus: 'delivered' } }); // delivered but payment still cod_pending
            assert.equal((await settle.settleOrder(o._id)).settled, false);
            assert.equal(await wallet(), 0);
        });
    });

    describe('cancellation money, by hand (policy: kitchen cooking keeps 100% of the food value; nothing kept before)', () => {
        test('online order of 420 + 21 GST (total 473): before cooking the customer gets 473.00 back; while cooking the restaurant is owed 420.00 and 53.00 is refunded', async () => {
            const o = await place([dalLine(2), naanLine(3)]);
            const paid = { ...o, payment: { ...o.payment, method: 'razorpay', status: 'paid' } };
            const confirmed = evaluateCancellation({ order: { ...paid, orderStatus: 'confirmed' }, role: 'USER' });
            assert.deepEqual([confirmed.refundPaise, confirmed.restaurantCompensationPaise, confirmed.feePaise], [47_300, 0, 0]);
            const cooking = evaluateCancellation({ order: { ...paid, orderStatus: 'preparing' }, role: 'USER' });
            assert.deepEqual([cooking.refundPaise, cooking.restaurantCompensationPaise], [5_300, 42_000]);
            const byRestaurant = evaluateCancellation({ order: { ...paid, orderStatus: 'preparing' }, role: 'RESTAURANT' });
            assert.deepEqual([byRestaurant.refundPaise, byRestaurant.restaurantCompensationPaise], [47_300, 0]);
            const cash = evaluateCancellation({ order: { ...o, orderStatus: 'preparing' }, role: 'USER' });
            assert.deepEqual([cash.paidPaise, cash.refundPaise, cash.restaurantCompensationPaise, cash.uncollectedPaise], [0, 0, 0, 42_000]);
        });

        test('50% compensation on a MIXED inclusive/exclusive cart is half of the food without GST (228.57 + 180 = 408.57 -> 204.29)', async () => {
            await FoodItem.updateOne({ _id: dal._id }, { priceIncludesGst: true });
            const o = await place([dalLine(2), naanLine(3)]);
            const paid = { ...o, payment: { ...o.payment, method: 'razorpay', status: 'paid' }, orderStatus: 'preparing' };
            const ev = evaluateCancellation({ order: paid, role: 'USER', policy: { restaurantCompensationPercent: 50 } });
            assert.equal(ev.restaurantCompensationPaise, 20_429);
            assert.equal(ev.refundPaise, 46_100 - 20_429);
        });
    });

    describe('the restaurant\'s screens agree with its wallet', () => {
        test('finance, daily earnings and the wallet show the same money; a withdrawal moves it to "pending" and back on reject, once', async () => {
            await check(await place([dalLine(2), naanLine(3)]), { total: 473, restaurantPaise: 37_800, commission: 42 });
            await deliver(await place([fullBiryani(2)])); // 504.00 more
            assert.equal(await wallet(), 37_800 + 50_400);

            const fin = (await R('GET', '/finance')).body.data;
            assert.equal(fin.currentCycle.totalOrders, 2);
            assert.equal(fin.currentCycle.estimatedPayout, 882, 'the screen\'s earnings are what was credited: 378 + 504');
            assert.equal(fin.wallet.balance, 882);
            const daily = (await R('GET', '/earnings/daily')).body.data.summary.today;
            assert.deepEqual([daily.orders, daily.sales, daily.commission, daily.earnings], [2, 980, 98, 882]);

            const w = await R('POST', '/withdraw', { amount: 400.25 });
            assert.equal(w.status, 201, w.text);
            const after = (await R('GET', '/finance')).body.data;
            assert.deepEqual([after.wallet.balance, after.wallet.pendingWithdrawal], [481.75, 400.25]);
            assert.equal(Math.round((after.wallet.balance + after.wallet.pendingWithdrawal) * 100), 88_200, 'nothing appears or disappears');
            assert.equal(await wallet(), 88_200 - 40_025);

            // one at a time while pending; approving keeps the money held, and a new request may follow because the first is already debited
            assert.equal((await R('POST', '/withdraw', { amount: 100 })).status, 409);
            await resolvePayout(w.body.data.withdrawal.id, 'approve', { by: 'admin' });
            assert.equal((await R('GET', '/finance')).body.data.wallet.pendingWithdrawal, 400.25);
            const rej = await resolvePayout(w.body.data.withdrawal.id, 'reject', { by: 'admin', reason: 'bank mismatch' });
            assert.equal(rej.changed, true);
            assert.equal(await wallet(), 88_200, 'the money is back');
            assert.equal((await resolvePayout(w.body.data.withdrawal.id, 'reject', { by: 'admin', reason: 'again' })).changed, false);
            assert.equal(await wallet(), 88_200, 'a second reject returns nothing more');
            const back = (await R('GET', '/finance')).body.data.wallet;
            assert.deepEqual([back.balance, back.pendingWithdrawal], [882, 0]);
        });

        test('a processed withdrawal can no longer be rejected (the money has gone to the bank); whole balance can be withdrawn, one paisa more cannot', async () => {
            await deliver(await place([dalLine(2), naanLine(3)])); // 378.00
            assert.equal((await R('POST', '/withdraw', { amount: 378.01 })).status, 400);
            const w = await R('POST', '/withdraw', { amount: 378 });
            assert.equal(w.status, 201, w.text);
            assert.equal(await wallet(), 0);
            await resolvePayout(w.body.data.withdrawal.id, 'process', { by: 'admin', reference: 'UTR123' });
            await assert.rejects(resolvePayout(w.body.data.withdrawal.id, 'reject', { by: 'admin', reason: 'late' }), (e) => e.statusCode === 409);
            assert.equal(await wallet(), 0);
            assert.equal((await R('GET', '/finance')).body.data.wallet.pendingWithdrawal, 0);
        });

        test('the screens do not drift when the standing commission percent is edited AFTER settlement (even where the restaurant\'s share was clamped to zero)', async () => {
            const normal = await deliver(await place([dalLine(2), naanLine(3)])); // commission 42 stored; restaurant 378
            assert.equal(normal.settled, true);
            // a restaurant-funded flat Rs 400 coupon on the same 420: 420 - 400 = 20 < commission 42, so the credit is clamped to 0
            await coupon({ couponCode: 'F400', discountType: 'flat-price', discountValue: 400, createdByRole: 'RESTAURANT' });
            await deliver(await place([dalLine(2), naanLine(3)], { couponCode: 'F400' }));
            assert.equal(await wallet(), 37_800, 'the clamped order credited nothing');
            await FoodRestaurant.updateOne({ _id: restaurant._id }, { commissionPercent: 50 });
            const fin = (await R('GET', '/finance')).body.data.currentCycle;
            assert.equal(fin.estimatedPayout, 378, 'still what was credited');
            assert.deepEqual(fin.orders.map((x) => x.payout).sort((a, b) => a - b), [0, 378]);
            const d = (await R('GET', '/earnings/daily')).body.data.summary.today;
            assert.equal(d.earnings, 378);
        });
    });
});
