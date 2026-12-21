import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestDb } from '../../../../../../tests/helpers/testDb.js';
import { makeRestaurant, makeItem, oid } from '../../../../../../tests/helpers/qcFactories.js';
import { createPublicRestaurants } from '../publicRestaurants.service.js';

describe('grocery search looks in every store (real MongoDB)', () => {
    let db; let svc;
    const SERVABLE = { zoneId: oid(), location: { type: 'Point', coordinates: [75.86, 22.72] } };
    before(async () => { db = await startTestDb(); }, { timeout: 180000 });
    after(async () => { await db?.stop(); });
    beforeEach(async () => { await db.clear(); svc = createPublicRestaurants(); });
    const names = (r) => r.foods.map((f) => f.name).sort();

    test('by name or brand (not category), across stores; every word must match', async () => {
        const a = await makeRestaurant({ ...SERVABLE, restaurantName: 'Store A' });
        const b = await makeRestaurant({ ...SERVABLE, restaurantName: 'Store B' });
        await makeItem(a._id, { name: 'Whole Wheat Atta', brand: 'Aashirvaad' });
        await makeItem(b._id, { name: 'Multigrain Atta', brand: 'Fortune' });
        await makeItem(b._id, { name: 'Chana Dal', brand: 'Tata', categoryName: 'Atta, Rice & Dal' });
        await makeItem(b._id, { name: 'Red Chilli Powder', brand: 'Everest' });
        assert.deepEqual(names(await svc.publicFoods({ search: 'atta' })), ['Multigrain Atta', 'Whole Wheat Atta']);
        const [chilli] = (await svc.publicFoods({ search: 'everest' })).foods;
        assert.equal(chilli.brand, 'Everest');
        assert.equal(chilli.restaurantName, 'Store B');
        assert.deepEqual(names(await svc.publicFoods({ search: 'atta fortune' })), ['Multigrain Atta']);
        assert.deepEqual(names(await svc.publicFoods({ search: 'atta (' })), [], 'typed symbols are text, not a pattern');
        assert.equal((await svc.publicFoods({})).foods.length, 4);
        assert.equal((await svc.search({ q: 'everest' })).restaurants[0].dishName, 'Red Chilli Powder');
    });

    test('a store outside its hours is marked closed', async () => {
        const r = await makeRestaurant({ ...SERVABLE, isAcceptingOrders: false });
        await makeItem(r._id, { name: 'Milk' });
        assert.equal((await svc.publicFoods({ search: 'milk' })).foods[0].restaurantIsOpen, false);
    });
});
