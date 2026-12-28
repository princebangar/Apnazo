import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestDb } from '../../../../../../tests/helpers/testDb.js';
import { makeRestaurant, makeItem, oid } from '../../../../../../tests/helpers/foodFactories.js';
import { createQuoteService } from '../quote.service.js';
import { createResolver } from '../../../../../core/settings/resolver.js';
import { PlatformSetting } from '../../../../../core/settings/setting.model.js';
import { Customer } from '../../../../../core/customers/customer.model.js';
import { FoodOrder } from '../../../../../engines/commerce/orders/order.model.js';
import { billAddsUp } from '../../../../../core/pricing/bill.js';
import { FoodFeeSettings } from '../../admin/feeSettings.model.js';
import { FoodZone, FoodDeliveryCommissionRule } from '../../admin/pricingConfig.models.js';
import { FoodOffer, FoodDayOffer, FoodDayOfferSection } from '../../offers/offers.models.js';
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

describe('day offers in the food quote ("Sunday Special", real MongoDB)', () => {
    let db; let at; let svc; let restaurant; let biryani; let naan;
    const user = oid();

    before(async () => { db = await startTestDb(); await Promise.all([PlatformSetting.init(), FoodOffer.init(), FoodOrder.init(), Customer.init(), FoodDayOffer.init(), FoodDayOfferSection.init()]); }, { timeout: 180000 });
    after(async () => { await db?.stop(); });

    beforeEach(async () => {
        await db.clear();
        at = SUNDAY;
        svc = createQuoteService({
            settings: createResolver({ log: quiet }),
            distance: { resolveDeliveryDistanceKm: async () => ({ km: 2, source: 'road' }) },
            now: () => at,
        });
        const zone = await FoodZone.create({ name: 'Indore', coordinates: box(22.6, 22.85, 75.7, 76.0) });
        restaurant = await makeRestaurant({ location: point(75.86, 22.72), zoneId: zone._id });
        biryani = await makeItem(restaurant._id, { name: 'Chicken Biryani', price: 280 });
        naan = await makeItem(restaurant._id, { name: 'Butter Naan', price: 40 });
        await FoodFeeSettings.create({ platformFee: 0, gstRate: 5, platformFeeGstRate: 18, deliveryFeeComputationMode: 'distance_order_value' });
        await FoodDeliveryCommissionRule.create([{ name: 'Near', minDistance: 0, maxDistance: 5, userDeliveryFee: 20, commissionPerKm: 0, basePayout: 15 }]);
    });

    const offer = (over = {}) => FoodDayOffer.create({ itemId: biryani._id, restaurantId: restaurant._id, discountType: 'percentage', discountValue: 20, fundedBy: 'platform', ...over });
    const quote = (items) => svc.calculateOrderPricing(user, {
        restaurantId: String(restaurant._id),
        items: items || [{ itemId: String(biryani._id), quantity: 1 }, { itemId: String(naan._id), quantity: 2 }],
        address: { street: '12 MG Road', city: 'Indore', state: 'MP', location: point(75.9, 22.75) },
    });

    test('on Sunday the dish is sold at its offer price; the saving is out of the subtotal; the platform owes the restaurant the difference', async () => {
        const o = await offer();
        const { items, pricing: p } = await quote();
        assert.equal(items[0].price, 224, '280 less 20%');
        assert.deepEqual(items[0].specialOffer, { offerId: String(o._id), fundedBy: 'platform', label: 'Sunday Special', priceBefore: 280 });
        assert.equal(items[1].price, 40, 'the naan has no offer');
        assert.equal(p.subtotal, 304, '224 + 2 x 40');
        assert.equal(p.tax, 15.2, 'GST on what is charged');
        assert.deepEqual([p.dayOffer.title, p.dayOffer.savings, p.dayOffer.platformFunded, p.dayOffer.restaurantFunded], ['Sunday Special', 56, 56, 0]);
        assert.equal(p.platformItemSubsidy, 56);
        assert.equal(p.discount, 0, 'not a coupon: nothing else is taken off');
        assert.ok(billAddsUp(p.bill));

        // settlement: the restaurant gets what the customer paid for the food plus the 56 the platform funds
        const withSubsidy = computeSplit({ items, pricing: p, riderTotalPayout: 15 }, 0);
        const without = computeSplit({ items, pricing: { ...p, platformItemSubsidy: 0 }, riderTotalPayout: 15 }, 0);
        assert.equal(Math.round((withSubsidy.restaurant - without.restaurant) * 100) / 100, 56);
        assert.equal(Math.round((withSubsidy.restaurant + withSubsidy.rider + withSubsidy.platform) * 100) / 100, p.total, 'the three shares still add up to what the customer paid');
    });

    test('a restaurant-funded offer: the same lower price, nothing owed by the platform', async () => {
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
        await FoodDayOfferSection.create({ key: 'default', isActive: false });
        ({ pricing: p } = await quote());
        assert.equal(p.subtotal, 360, 'section switched off');

        await FoodDayOfferSection.updateOne({ key: 'default' }, { $set: { isActive: true, days: [0, 1] } });
        at = MONDAY;
        ({ pricing: p } = await quote());
        assert.equal(p.subtotal, 304, 'Monday added to the days');

        await FoodDayOffer.updateOne({ _id: o._id }, { $set: { isActive: false } });
        ({ pricing: p } = await quote());
        assert.equal(p.subtotal, 360, 'row switched off');

        await FoodDayOffer.updateOne({ _id: o._id }, { $set: { isActive: true, endDate: new Date('2026-12-28T00:00:00Z') } });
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
        await FoodOffer.create({ couponCode: 'TENOFF', discountType: 'percentage', discountValue: 10, createdByRole: 'ADMIN' });
        const { pricing: p } = await svc.calculateOrderPricing(user, {
            restaurantId: String(restaurant._id), couponCode: 'TENOFF',
            items: [{ itemId: String(biryani._id), quantity: 1 }],
            address: { street: '12 MG Road', city: 'Indore', state: 'MP', location: point(75.9, 22.75) },
        });
        assert.equal(p.subtotal, 224);
        assert.equal(p.discount, 22, '10% of 224 (coupons round to the rupee), not 28 from 280');
    });
});
