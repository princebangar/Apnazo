import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startAdminApp } from './helpers/adminHarness.js';
import { makeRestaurant, makeItem } from './helpers/foodFactories.js';
import { signAccessToken } from '../src/core/auth/token.js';
import { Customer } from '../src/core/customers/customer.model.js';
import { FoodItem } from '../src/verticals/food/domains/menu/food.model.js';
import { FoodOrder } from '../src/engines/commerce/orders/order.model.js';
import { FoodFeeSettings } from '../src/verticals/food/domains/admin/feeSettings.model.js';
import { FoodZone, FoodDeliveryCommissionRule } from '../src/verticals/food/domains/admin/pricingConfig.models.js';
import { FoodDayOffer, FoodDayOfferSection } from '../src/verticals/food/domains/offers/offers.models.js';
import { mapSettings } from '../src/core/settings/mapSettings.js';
import { computeSplit } from '../src/verticals/food/domains/orders/settlement.service.js';

const box = (a, b, c, d) => [{ latitude: a, longitude: c }, { latitude: a, longitude: d }, { latitude: b, longitude: d }, { latitude: b, longitude: c }];
const point = (lng, lat) => ({ type: 'Point', coordinates: [lng, lat] });
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]; // the real clock is used here, so the section runs every day while a test needs it live

describe('Sunday Special: the admin section, the public feed, the order and its settlement (real app, real replica set)', () => {
    let app; let sa; let ctoken; let rtoken; let restaurant; let dal; let naan; let paneer;
    before(async () => {
        app = await startAdminApp();
        await Promise.all([Customer.init(), FoodOrder.init(), FoodItem.init(), FoodDayOffer.init(), FoodDayOfferSection.init()]);
    }, { timeout: 180000 });
    after(async () => { await app?.stop(); });
    beforeEach(async () => {
        await app.db.clear();
        mapSettings.invalidateCache();
        sa = await app.superAdmin();
        const uid = String((await Customer.create({ phone: '9400000001', name: 'Asha' }))._id);
        ctoken = signAccessToken({ userId: uid, role: 'USER' });
        const zone = await FoodZone.create({ name: 'Indore', coordinates: box(22.6, 22.85, 75.7, 76.0) });
        restaurant = await makeRestaurant({ location: point(75.86, 22.72), zoneId: zone._id, status: 'approved', restaurantName: 'Spice Route' });
        rtoken = signAccessToken({ userId: String(restaurant._id), role: 'RESTAURANT' });
        dal = await makeItem(restaurant._id, { name: 'Dal Tadka', price: 120, approvalStatus: 'approved', foodType: 'Veg' });
        naan = await makeItem(restaurant._id, { name: 'Butter Naan', price: 60, approvalStatus: 'approved', foodType: 'Veg' });
        paneer = await makeItem(restaurant._id, { name: 'Paneer Tikka', price: 300, approvalStatus: 'pending', foodType: 'Veg' });
        await FoodFeeSettings.create({ platformFee: 0, gstRate: 5, platformFeeGstRate: 18 });
        await FoodDeliveryCommissionRule.create({ name: 'All', minDistance: 0, maxDistance: null, userDeliveryFee: 20, commissionPerKm: 0, basePayout: 15 });
    });
    const admin = (method, path, body) => app.call(method, `/food/admin${path}`, { token: sa.token, body });
    const cust = (method, path, body) => app.call(method, `/food${path}`, { token: ctoken, body });
    const pub = (path) => app.call('GET', `/food${path}`, {});
    const address = { street: '12 MG Road', city: 'Indore', state: 'MP', location: point(75.9, 22.75) };
    const cart = (items, over = {}) => ({ restaurantId: String(restaurant._id), items, address, ...over });
    const add = (body) => admin('POST', '/day-deals', { discountType: 'percentage', discountValue: 25, fundedBy: 'platform', ...body });

    test('the admin sets the section and picks dishes; bad input, duplicates, unlisted dishes and other roles are refused', async () => {
        const first = await admin('GET', '/day-deals');
        assert.equal(first.status, 200, first.text);
        assert.deepEqual(first.body.data.section, { title: 'Sunday Special', description: '', days: [0], isActive: true, daysLabel: 'Sunday' });
        assert.deepEqual(first.body.data.offers, []);

        const sec = await admin('PUT', '/day-deals/section', { title: 'Weekend Feast', days: [6, 0], description: 'Big savings' });
        assert.equal(sec.status, 200, sec.text);
        assert.deepEqual([sec.body.data.section.title, sec.body.data.section.days, sec.body.data.section.daysLabel], ['Weekend Feast', [0, 6], 'Saturday & Sunday']);
        for (const bad of [{}, { days: [] }, { days: [7] }, { title: 'x' }]) assert.equal((await admin('PUT', '/day-deals/section', bad)).status, 400, JSON.stringify(bad));

        const picks = await admin('GET', '/day-deals/items?search=dal');
        assert.deepEqual(picks.body.data.items.map((i) => [i.name, i.restaurantName, i.price, i.onOffer]), [['Dal Tadka', 'Spice Route', 120, false]]);
        assert.equal((await admin('GET', '/day-deals/items?search=spice')).body.data.items.length, 2, 'found by restaurant name; the unapproved dish is not offered');

        const made = await add({ itemId: String(dal._id), maxQtyPerOrder: 2 });
        assert.equal(made.status, 201, made.text);
        const o = made.body.data.offer;
        assert.deepEqual([o.itemName, o.price, o.offerPrice, o.label, o.fundedBy, o.maxQtyPerOrder, o.problem], ['Dal Tadka', 120, 90, '25% off', 'platform', 2, null]);
        assert.equal((await admin('GET', '/day-deals/items?search=dal')).body.data.items[0].onOffer, true);

        assert.equal((await add({ itemId: String(dal._id) })).body.code, 'ALREADY_ON_OFFER');
        assert.equal((await add({ itemId: String(paneer._id) })).body.code, 'ITEM_UNLISTED');
        assert.equal((await add({ itemId: String(naan._id), discountType: 'flat', discountValue: 60 })).body.code, 'DISCOUNT_TOO_BIG');
        for (const bad of [{ discountValue: 100 }, { discountValue: 0 }, { fundedBy: 'rider' }, { itemId: 'x' }, { maxQtyPerOrder: 0 }, { startDate: '2027-01-02', endDate: '2027-01-01' }]) {
            assert.equal((await add({ itemId: String(naan._id), ...bad })).status, 400, JSON.stringify(bad));
        }

        const edited = await admin('PATCH', `/day-deals/${o.id}`, { discountType: 'flat', discountValue: 30, maxDiscount: 10, fundedBy: 'restaurant' });
        assert.equal(edited.status, 200, edited.text);
        assert.deepEqual([edited.body.data.offer.offerPrice, edited.body.data.offer.maxDiscount, edited.body.data.offer.fundedBy], [90, null, 'restaurant'], 'a flat cut carries no cap');
        assert.equal((await admin('PATCH', `/day-deals/${o.id}`, { discountValue: 200 })).body.code, 'DISCOUNT_TOO_BIG');

        assert.equal((await app.call('POST', '/food/admin/day-deals', { token: rtoken, body: { itemId: String(naan._id), discountType: 'flat', discountValue: 5, fundedBy: 'platform' } })).status, 403, 'a restaurant cannot add one');
        assert.equal((await app.call('GET', '/food/admin/day-deals', {})).status, 401);

        assert.equal((await admin('DELETE', `/day-deals/${o.id}`)).status, 200);
        assert.equal(await FoodDayOffer.countDocuments(), 0);
    });

    test('live: the feed lists the section\'s dishes at their offer price, every feed and the menu carry the badge; off: nothing', async () => {
        await admin('PUT', '/day-deals/section', { days: EVERY_DAY });
        await add({ itemId: String(dal._id) });
        const feed = (await pub('/restaurant/public/foods?promo=day-deals')).body.data;
        assert.equal(feed.section.live, true);
        assert.equal(feed.section.title, 'Sunday Special');
        assert.deepEqual(feed.foods.map((f) => [f.name, f.price, f.dayOffer.price, f.dayOffer.normalPrice, f.dayOffer.label]), [['Dal Tadka', 120, 90, 120, '25% off']]);
        assert.equal('fundedBy' in feed.foods[0].dayOffer, false, 'who pays is never shown to customers');

        const all = (await pub('/restaurant/public/foods')).body.data.foods;
        assert.equal(all.find((f) => f.name === 'Dal Tadka').dayOffer.price, 90);
        assert.equal(all.find((f) => f.name === 'Butter Naan').dayOffer, null);
        const menu = (await pub(`/restaurant/restaurants/${restaurant._id}/menu`)).body.data.menu;
        const dishes = menu.sections.flatMap((s) => [...s.items, ...s.subsections.flatMap((x) => x.items)]);
        assert.equal(dishes.find((d) => d.name === 'Dal Tadka').dayOffer.price, 90);

        await admin('PUT', '/day-deals/section', { isActive: false });
        const off = (await pub('/restaurant/public/foods?promo=day-deals')).body.data;
        assert.deepEqual([off.foods.length, off.section.live, off.section.active], [0, false, false]);
        assert.equal((await pub('/restaurant/public/foods')).body.data.foods.find((f) => f.name === 'Dal Tadka').dayOffer, null);
    });

    test('an order on the day: the lines and the offer are saved; settlement pays the restaurant the platform-funded difference', async () => {
        await admin('PUT', '/day-deals/section', { days: EVERY_DAY });
        await add({ itemId: String(dal._id), maxQtyPerOrder: 2 });
        const q = await cust('POST', '/orders/calculate', cart([{ itemId: String(dal._id), quantity: 3 }, { itemId: String(naan._id), quantity: 1 }]));
        assert.equal(q.status, 200, q.text);
        assert.deepEqual([q.body.data.pricing.subtotal, q.body.data.pricing.dayOffer.savings, q.body.data.pricing.platformItemSubsidy], [360, 60, 60], '2 x 90 + 1 x 120 + 60');

        const placed = await cust('POST', '/orders', { ...cart([{ itemId: String(dal._id), quantity: 3 }, { itemId: String(naan._id), quantity: 1 }]), paymentMethod: 'cash' });
        assert.equal(placed.status, 201, placed.text);
        const order = await FoodOrder.findById(placed.body.data.order._id).lean();
        assert.deepEqual(order.items.map((l) => [l.name, l.quantity, l.price, l.specialOffer?.fundedBy || null, l.specialOffer?.priceBefore ?? null]),
            [['Dal Tadka', 2, 90, 'platform', 120], ['Dal Tadka', 1, 120, null, null], ['Butter Naan', 1, 60, null, null]]);
        assert.equal(order.pricing.platformItemSubsidy, 60);
        assert.equal(order.pricing.dayOffer.title, 'Sunday Special');

        const split = computeSplit(order, 10);
        const noSubsidy = computeSplit({ ...order, pricing: { ...order.pricing, platformItemSubsidy: 0 } }, 10);
        assert.equal(Math.round((split.restaurant - noSubsidy.restaurant) * 100) / 100, 60, 'the restaurant is paid the 60 the platform funds');
        assert.equal(split.commission, noSubsidy.commission, 'commission is on what was charged');
        assert.equal(Math.round((split.restaurant + split.rider + split.gst + split.platform) * 100) / 100, order.pricing.total);
    });
});
