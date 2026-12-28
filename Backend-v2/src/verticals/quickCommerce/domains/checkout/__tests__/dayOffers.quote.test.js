import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestDb } from '../../../../../../tests/helpers/testDb.js';
import { makeRestaurant, makeItem, oid } from '../../../../../../tests/helpers/qcFactories.js';
import { createQuoteService } from '../quote.service.js';
import { createResolver } from '../../../../../core/settings/resolver.js';
import { PlatformSetting } from '../../../../../core/settings/setting.model.js';
import { Customer } from '../../../../../core/customers/customer.model.js';
import { QCOrder } from '../../orders/order.model.js';
import { billAddsUp } from '../../../../../core/pricing/bill.js';
import { QCFeeSettings } from '../../admin/feeSettings.model.js';
import { QCZone, QCDeliveryCommissionRule } from '../../admin/pricingConfig.models.js';
import { QCOffer, QCDayOffer, QCDayOfferSection } from '../../offers/offers.models.js';
import { saveBogoOffer } from '../../offers/bogo.service.js';
import { computeSplit } from '../../orders/settlement.service.js';

const quiet = { info() {}, warn() {}, error() {}, debug() {} };
const box = (minLat, maxLat, minLng, maxLng) => [
    { latitude: minLat, longitude: minLng }, { latitude: minLat, longitude: maxLng },
    { latitude: maxLat, longitude: maxLng }, { latitude: maxLat, longitude: minLng },
];
const point = (lng, lat) => ({ type: 'Point', coordinates: [lng, lat] });
const SUNDAY = new Date('2026-12-27T07:00:00Z'); // 12:30 in India
const MONDAY = new Date('2026-12-28T07:00:00Z');

describe('day offers in the Quick Commerce quote ("Sunday Bazaar", real MongoDB)', () => {
    let db; let at; let svc; let restaurant; let biryani; let naan;
    const user = oid();

    before(async () => { db = await startTestDb(); await Promise.all([PlatformSetting.init(), QCOffer.init(), QCOrder.init(), Customer.init(), QCDayOffer.init(), QCDayOfferSection.init()]); }, { timeout: 180000 });
    after(async () => { await db?.stop(); });

    beforeEach(async () => {
        await db.clear();
        at = SUNDAY;
        svc = createQuoteService({
            settings: createResolver({ log: quiet }),
            distance: { resolveDeliveryDistanceKm: async () => ({ km: 2, source: 'road' }) },
            now: () => at,
        });
        const zone = await QCZone.create({ name: 'Indore', coordinates: box(22.6, 22.85, 75.7, 76.0) });
        restaurant = await makeRestaurant({ location: point(75.86, 22.72), zoneId: zone._id });
        biryani = await makeItem(restaurant._id, { name: 'Basmati Rice 5kg', price: 280 });
        naan = await makeItem(restaurant._id, { name: 'Milk 1L', price: 40 });
        await QCFeeSettings.create({ platformFee: 0, gstRate: 5, platformFeeGstRate: 18, deliveryFeeComputationMode: 'distance_order_value' });
        await QCDeliveryCommissionRule.create([{ name: 'Near', minDistance: 0, maxDistance: 5, userDeliveryFee: 20, commissionPerKm: 0, basePayout: 15 }]);
    });

    const offer = (over = {}) => QCDayOffer.create({ itemId: biryani._id, restaurantId: restaurant._id, discountType: 'percentage', discountValue: 20, fundedBy: 'platform', ...over });
    const quote = (items) => svc.calculateOrderPricing(user, {
        restaurantId: String(restaurant._id),
        items: items || [{ itemId: String(biryani._id), quantity: 1 }, { itemId: String(naan._id), quantity: 2 }],
        address: { street: '12 MG Road', city: 'Indore', state: 'MP', location: point(75.9, 22.75) },
    });

    test('on Sunday the product is sold at its offer price; the saving is out of the subtotal; the platform owes the restaurant the difference', async () => {
        const o = await offer();
        const { items, pricing: p } = await quote();
        assert.equal(items[0].price, 224, '280 less 20%');
        assert.deepEqual(items[0].specialOffer, { offerId: String(o._id), fundedBy: 'platform', label: 'Sunday Bazaar', priceBefore: 280 });
        assert.equal(items[1].price, 40, 'the milk has no offer');
        assert.equal(p.subtotal, 304, '224 + 2 x 40');
        assert.equal(p.tax, 15.2, 'GST on what is charged');
        assert.deepEqual([p.dayOffer.title, p.dayOffer.savings, p.dayOffer.platformFunded, p.dayOffer.restaurantFunded], ['Sunday Bazaar', 56, 56, 0]);
        assert.equal(p.platformItemSubsidy, 56);
        assert.equal(p.discount, 0, 'not a coupon: nothing else is taken off');
        assert.ok(billAddsUp(p.bill));

        // settlement: the store gets what the customer paid for the goods plus the 56 the platform funds
        const withSubsidy = computeSplit({ items, pricing: p, riderTotalPayout: 15 }, 0);
        const without = computeSplit({ items, pricing: { ...p, platformItemSubsidy: 0 }, riderTotalPayout: 15 }, 0);
        assert.equal(Math.round((withSubsidy.restaurant - without.restaurant) * 100) / 100, 56);
        assert.equal(Math.round((withSubsidy.restaurant + withSubsidy.rider + withSubsidy.platform) * 100) / 100, p.total, 'the three shares still add up to what the customer paid');
    });

    test('a restaurant-funded offer: the same lower price, nothing owed by the platform (store-funded)', async () => {
        await offer({ fundedBy: 'restaurant' });
        const { pricing: p } = await quote();
        assert.equal(p.subtotal, 304);
        assert.deepEqual([p.dayOffer.platformFunded, p.dayOffer.restaurantFunded, p.platformItemSubsidy], [0, 56, 0]);
    });

    test('not on Monday, not when the section or the row is off, not outside its dates', async () => {
        const o = await offer();
        at = MONDAY;
        let { pricing: p } = await quote();
        assert.deepEqual([p.subtotal, p.dayOffer, p.platformItemSubsidy], [360, null, 0]);

        at = SUNDAY;
        await QCDayOfferSection.create({ key: 'default', isActive: false });
        ({ pricing: p } = await quote());
        assert.equal(p.subtotal, 360, 'section switched off');

        await QCDayOfferSection.updateOne({ key: 'default' }, { $set: { isActive: true, days: [0, 1] } });
        at = MONDAY;
        ({ pricing: p } = await quote());
        assert.equal(p.subtotal, 304, 'Monday added to the days');

        await QCDayOffer.updateOne({ _id: o._id }, { $set: { isActive: false } });
        ({ pricing: p } = await quote());
        assert.equal(p.subtotal, 360, 'row switched off');

        await QCDayOffer.updateOne({ _id: o._id }, { $set: { isActive: true, endDate: new Date('2026-12-28T00:00:00Z') } });
        ({ pricing: p } = await quote());
        assert.equal(p.subtotal, 360, 'past its end date');
    });

    test('a unit cap: only that many units at the offer price, the rest at the menu price', async () => {
        await offer({ maxQtyPerOrder: 1 });
        const { items, pricing: p } = await quote([{ itemId: String(biryani._id), quantity: 3 }]);
        assert.deepEqual(items.map((l) => [l.quantity, l.price, Boolean(l.specialOffer)]), [[1, 224, true], [2, 280, false]]);
        assert.equal(p.subtotal, 784);
        assert.equal(p.platformItemSubsidy, 56);
    });

    test('buy-one-get-one first: the free unit stays free and only the paid unit gets the offer', async () => {
        await offer();
        await saveBogoOffer(restaurant._id, { isActive: true, offers: [{ itemId: String(biryani._id), buyQty: 1, getQty: 1 }] }, 'ADMIN');
        const { items, pricing: p } = await quote([{ itemId: String(biryani._id), quantity: 2 }]);
        assert.equal(items.find((l) => l.isBogoFree).price, 0);
        assert.equal(items.find((l) => !l.isBogoFree).price, 224);
        assert.equal(p.subtotal, 224);
        assert.equal(p.platformItemSubsidy, 56);
    });

    test('a coupon is worked out on the offer price', async () => {
        await offer();
        await QCOffer.create({ couponCode: 'TENOFF', discountType: 'percentage', discountValue: 10, createdByRole: 'ADMIN' });
        const { pricing: p } = await svc.calculateOrderPricing(user, {
            restaurantId: String(restaurant._id), couponCode: 'TENOFF',
            items: [{ itemId: String(biryani._id), quantity: 1 }],
            address: { street: '12 MG Road', city: 'Indore', state: 'MP', location: point(75.9, 22.75) },
        });
        assert.equal(p.subtotal, 224);
        assert.equal(p.discount, 22, '10% of 224 (coupons round to the rupee), not 28 from 280');
    });
});

describe('a return under a platform-funded "Sunday Bazaar" offer', () => {
    test('the store gives back what settlement paid it for those units, subsidy included (never more than the refund)', async () => {
        const { returnMoney } = await import('../../returns/returnPolicy.js');
        const order = {
            items: [{ itemId: 'a', price: 224, quantity: 2, specialOffer: { fundedBy: 'platform', priceBefore: 280 } }, { itemId: 'b', price: 40, quantity: 1 }],
            pricing: { subtotal: 488, total: 520, tax: 24.4, discount: 0, restaurantCommission: 0 },
            payment: { refund: { amount: 0 } },
        };
        const m = returnMoney(order, [{ lineIndex: 0, quantity: 1 }]);
        assert.equal(m.itemsValue, 224);
        assert.equal(m.refund, 235.2, '224 + its 5% GST');
        assert.equal(m.storeShare, 235.2, 'no commission: what the store was paid for the unit, capped at the refund');
        const plain = returnMoney({ ...order, items: [{ ...order.items[0], specialOffer: undefined }, order.items[1]], pricing: { ...order.pricing, restaurantCommission: 48.8 } }, [{ lineIndex: 0, quantity: 1 }]);
        const subsidised = returnMoney({ ...order, pricing: { ...order.pricing, restaurantCommission: 48.8 } }, [{ lineIndex: 0, quantity: 1 }]);
        assert.equal(plain.storeShare, 212.8, 'no offer: 224 + 11.20 GST - 22.40 commission');
        assert.equal(subsidised.storeShare, 235.2, 'with the 56 subsidy it was paid more than that, so it gives back up to the whole refund');
    });
});
