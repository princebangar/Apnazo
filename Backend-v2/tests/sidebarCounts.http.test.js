import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startAdminApp } from './helpers/adminHarness.js';
import * as food from './helpers/foodFactories.js';
import * as qc from './helpers/qcFactories.js';
import { FoodRestaurant } from '../src/verticals/food/domains/restaurants/restaurant.model.js';
import { FoodZone } from '../src/verticals/food/domains/admin/pricingConfig.models.js';
import { QCSeller } from '../src/verticals/quickCommerce/domains/restaurants/restaurant.model.js';
import { QCZone } from '../src/verticals/quickCommerce/domains/admin/pricingConfig.models.js';
import { PayoutRequest } from '../src/core/wallet/payout.js';
import { signAccessToken } from '../src/core/auth/token.js';
import { TdsDeclaration } from '../src/core/finance/tds.js';

/** The numbers in the admin sidebar: every request a restaurant or a store sends is counted in its own panel, and equals what its page lists. */
const PANELS = [
    { base: '/food/admin', f: food, Seller: FoodRestaurant, Zone: FoodZone, review: 'outletReview' },
    { base: '/qc/admin', f: qc, Seller: QCSeller, Zone: QCZone, review: 'storeReview' },
];
const pending = (changes) => ({ status: 'pending', changes, submittedAt: new Date() });

describe('admin sidebar counts (real replica set)', () => {
    let app; let boss;
    before(async () => { app = await startAdminApp(); }, { timeout: 180000 });
    after(async () => { await app?.stop(); });
    beforeEach(async () => { await app.db.clear(); boss = (await app.superAdmin()).token; });
    const get = async (path, token = boss) => { const r = await app.call('GET', path, { token }); assert.equal(r.status, 200, `${path} ${r.text.slice(0, 200)}`); return r.body; };
    const counts = async (base, token) => (await get(`${base}/sidebar-badges`, token)).counts;

    for (const [i, p] of PANELS.entries()) {
        test(`${p.base}: a new photo, documents, category, zone and dish edits are counted like their lists, and only in this panel`, async () => {
            const s = await p.f.makeRestaurant({ restaurantName: 'Live One', status: 'approved' });
            assert.deepEqual(Object.values(await counts(p.base)).filter(Boolean), [], 'nothing waits');

            await p.Seller.updateOne({ _id: s._id }, { $set: { [p.review]: pending({ images: ['https://x.test/a.jpg'] }), documentReview: pending({ panNumber: 'ABCDE1234F' }) } });
            await p.f.makeItem(s._id, { name: 'Live item', approvalStatus: 'approved', pendingEdit: pending({ price: 99 }) });
            await p.f.makeItem(s._id, { name: 'New item', approvalStatus: 'pending' });
            await p.f.makeCategory({ name: 'New category', approvalStatus: 'pending' });
            await p.f.makeCategory({ name: 'Live category', approvalStatus: 'approved', pendingEdit: pending({ name: 'Renamed' }) });
            await p.Zone.collection.insertOne({ name: 'Z', approvalStatus: 'pending', isActive: false });
            const gone = await p.f.makeRestaurant({ restaurantName: 'Removed', status: 'approved' });
            await p.Seller.updateOne({ _id: gone._id }, { $set: { deletedAt: new Date(), [p.review]: pending({ name: 'X' }) } });

            const c = await counts(p.base);
            assert.deepEqual([c.storeChanges, c.documentReviews, c.foodApprovals, c.foods, c.categoryApprovals, c.zoneApprovals], [1, 1, 2, 2, 2, 1]);
            const total = async (path) => (await get(`${p.base}${path}`)).data.total;
            assert.deepEqual(
                [await total('/restaurants/outlet-reviews'), await total('/restaurants/document-reviews'), await total('/foods/pending-approvals'), await total('/categories?approvalStatus=pending'), await total('/zones?approvalStatus=pending')],
                [c.storeChanges, c.documentReviews, c.foodApprovals, c.categoryApprovals, c.zoneApprovals], 'each number equals its page',
            );
            const other = await counts(PANELS[1 - i].base);
            assert.deepEqual([other.storeChanges, other.documentReviews, other.foodApprovals, other.categoryApprovals, other.zoneApprovals], [0, 0, 0, 0, 0]);

            const r = await app.call('POST', `${p.base}/restaurants/${s._id}/outlet-review/reject`, { token: boss, body: { reason: 'Photo is blurred' } });
            assert.equal(r.status, 200, r.text);
            assert.equal((await counts(p.base)).storeChanges, 0, 'decided: gone from the count');
        });

        test(`${p.base}: a sub-admin is told only about their sections and zones`, async () => {
            const [za, zb] = [p.f.oid(), p.f.oid()];
            const a = await p.f.makeRestaurant({ restaurantName: 'In A', status: 'approved', zoneId: za });
            const b = await p.f.makeRestaurant({ restaurantName: 'In B', status: 'approved', zoneId: zb });
            await p.Seller.updateMany({ _id: { $in: [a._id, b._id] } }, { $set: { [p.review]: pending({ name: 'New name' }) } });
            await p.f.makeItem(a._id, { name: 'One', approvalStatus: 'pending' });
            await p.f.makeItem(b._id, { name: 'Two', approvalStatus: 'pending' });
            const inA = await counts(p.base, (await app.makeAdmin({ permissions: ['restaurants.read', 'foods.read'], foodZoneIds: [za] })).token);
            assert.deepEqual([inA.storeChanges, inA.foodApprovals], [1, 1]);
            const orders = await counts(p.base, (await app.makeAdmin({ permissions: ['orders.read'] })).token);
            assert.deepEqual([orders.storeChanges, orders.foodApprovals], [0, 0]);
        });
    }

    for (const p of PANELS) {
        test(`${p.base}: approving new photos makes the first one the cover the partner app shows; a cover chosen apart survives other edits`, async () => {
            const me = `${p.base.replace('/admin', '')}/restaurant`;
            const s = await p.f.makeRestaurant({ restaurantName: 'Photo Shop', status: 'approved' });
            const approve = async (changes) => {
                await p.Seller.updateOne({ _id: s._id }, { $set: { [p.review]: pending(changes) } });
                const r = await app.call('POST', `${p.base}/restaurants/${s._id}/outlet-review/approve`, { token: boss, body: {} });
                assert.equal(r.status, 200, r.text);
                const d = await p.Seller.findById(s._id).lean();
                return [d.coverImage, d.galleryImages];
            };
            const token = signAccessToken({ userId: String(s._id), role: 'RESTAURANT' });
            const shown = async () => { const r = await app.call('GET', `${me}/current`, { token }); assert.equal(r.status, 200, r.text); return (r.body.data.restaurant || r.body.data).coverImage; };
            assert.deepEqual(await approve({ images: ['/u/a.jpg', '/u/b.jpg'] }), ['/u/a.jpg', ['/u/a.jpg', '/u/b.jpg']]);
            assert.equal(await shown(), '/u/a.jpg');
            assert.deepEqual((await approve({ images: ['/u/b.jpg', '/u/a.jpg'] }))[0], '/u/b.jpg');
            await p.Seller.updateOne({ _id: s._id }, { $set: { coverImage: '/u/admin.jpg' } });
            assert.equal((await approve({ landmark: 'Near the park' }))[0], '/u/admin.jpg');
            await p.Seller.updateOne({ _id: s._id }, { $set: { coverImage: '' } });
            assert.equal(await shown(), '/u/b.jpg', 'photos saved before this rule still show a cover');
        });
    }

    test('withdrawals count in the owner\'s panel only; a TDS declaration is for whoever may see finance', async () => {
        const r = await food.makeRestaurant({ restaurantName: 'Dhaba' }); const s = await qc.makeRestaurant({ restaurantName: 'Kirana' }); const s2 = await qc.makeRestaurant({ restaurantName: 'Kirana 2' });
        for (const o of [r, s, s2]) await PayoutRequest.create({ ownerType: 'RESTAURANT', ownerId: o._id, amountPaise: 10000 });
        await TdsDeclaration.collection.insertOne({ status: 'pending', sellerId: r._id, fy: '2627' });
        assert.deepEqual([(await counts('/food/admin')).restaurantWithdrawals, (await counts('/qc/admin')).restaurantWithdrawals], [1, 2]);
        assert.equal((await counts('/food/admin')).tdsDeclarations, 1);
        assert.equal((await counts('/food/admin', (await app.makeAdmin({ permissions: ['foods.read'] })).token)).tdsDeclarations, 0);
    });
});
