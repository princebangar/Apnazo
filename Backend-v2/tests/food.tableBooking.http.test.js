import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startAdminApp } from './helpers/adminHarness.js';
import { makeRestaurant } from './helpers/foodFactories.js';
import { signAccessToken } from '../src/core/auth/token.js';
import { Customer } from '../src/core/customers/customer.model.js';
import { FoodDiningTable, FoodTableBooking, FoodTableLock } from '../src/verticals/food/domains/dining/dining.models.js';
import { istYmd, addDays } from '../src/verticals/food/domains/dining/tableBooking.rules.js';

describe('table booking: the admin\'s floor, the customer\'s booking, the restaurant\'s day (real app, real replica set)', () => {
    let app; let sa; let restaurant; let rtoken; let asha; let ravi; let tomorrow; let t1; let t2; let t3;
    before(async () => {
        app = await startAdminApp();
        await Promise.all([Customer.init(), FoodDiningTable.init(), FoodTableBooking.init(), FoodTableLock.init()]);
    }, { timeout: 180000 });
    after(async () => { await app?.stop(); });
    beforeEach(async () => {
        await app.db.clear();
        sa = await app.superAdmin();
        // no opening hours entered: bookings are offered 11:00 to 23:00
        restaurant = await makeRestaurant({ restaurantName: 'Spice Route', diningSettings: { isEnabled: true, maxGuests: 6 } });
        rtoken = signAccessToken({ userId: String(restaurant._id), role: 'RESTAURANT' });
        asha = signAccessToken({ userId: String((await Customer.create({ phone: '9300000001', name: 'Asha' }))._id), role: 'USER' });
        ravi = signAccessToken({ userId: String((await Customer.create({ phone: '9300000002', name: 'Ravi' }))._id), role: 'USER' });
        tomorrow = addDays(istYmd(new Date()), 1);
        const floor = await admin('PUT', `/dining/restaurants/${restaurant._id}/floor`, { tables: [
            { label: 'T1', seats: 2, x: 0, y: 0, area: 'Indoor' }, { label: 'T2', seats: 4, x: 2, y: 0, area: 'Indoor', shape: 'rect' }, { label: 'T3', seats: 2, x: 4, y: 0, area: 'Terrace', shape: 'round' },
        ] });
        assert.equal(floor.status, 200, floor.text);
        [t1, t2, t3] = floor.body.data.tables.sort((a, b) => a.label.localeCompare(b.label)).map((t) => t.id);
    });
    const admin = (method, path, body) => app.call(method, `/food/admin${path}`, { token: sa.token, body });
    const cust = (token) => (method, path, body) => app.call(method, `/food/dining${path}`, { token, body });
    const place = (token, over = {}) => cust(token)('POST', '/bookings', { restaurantId: String(restaurant._id), date: tomorrow, slot: '19:00', guests: 2, tableIds: [t1], ...over });
    const mine = (method, path, body) => app.call(method, `/food/restaurant/dining${path}`, { token: rtoken, body });

    test('the admin draws the floor and sets the rules; bad floors are refused', async () => {
        const f = (await admin('GET', `/dining/restaurants/${restaurant._id}/floor`)).body.data;
        assert.deepEqual(f.tables.map((t) => [t.label, t.seats, t.area, t.shape, t.x, t.y]), [['T1', 2, 'Indoor', 'square', 0, 0], ['T2', 4, 'Indoor', 'rect', 2, 0], ['T3', 2, 'Terrace', 'round', 4, 0]]);
        assert.deepEqual([f.cols, f.rows, f.settings.slotMinutes, f.settings.durationMinutes], [12, 16, 30, 90]);
        const dup = await admin('PUT', `/dining/restaurants/${restaurant._id}/floor`, { tables: [{ label: 'T1', seats: 2, x: 0, y: 0 }, { label: 't1', seats: 2, x: 1, y: 0 }] });
        assert.equal(dup.body.code, 'DUPLICATE_LABEL');
        assert.equal((await admin('PUT', `/dining/restaurants/${restaurant._id}/floor`, { tables: [{ label: 'A', seats: 2, x: 0, y: 0 }, { label: 'B', seats: 2, x: 0, y: 0 }] })).body.code, 'SAME_SPOT');
        for (const bad of [{ label: 'X', seats: 0, x: 0, y: 0 }, { label: 'X', seats: 2, x: 12, y: 0 }, { label: '', seats: 2, x: 0, y: 0 }]) {
            assert.equal((await admin('PUT', `/dining/restaurants/${restaurant._id}/floor`, { tables: [bad] })).status, 400, JSON.stringify(bad));
        }
        // labels swapped between two tables in one save
        const swapped = await admin('PUT', `/dining/restaurants/${restaurant._id}/floor`, { tables: [{ id: t1, label: 'T2', seats: 2, x: 0, y: 0 }, { id: t2, label: 'T1', seats: 4, x: 2, y: 0 }, { id: t3, label: 'T3', seats: 2, x: 4, y: 0 }] });
        assert.equal(swapped.status, 200, swapped.text);
        assert.equal(swapped.body.data.tables.find((t) => t.id === t1).label, 'T2');
        const s = await admin('PATCH', `/dining/restaurants/${restaurant._id}/booking-settings`, { slotMinutes: 60, advanceDays: 3, autoConfirm: false });
        assert.deepEqual([s.body.data.settings.slotMinutes, s.body.data.settings.advanceDays, s.body.data.settings.autoConfirm], [60, 3, false]);
        assert.equal((await admin('PATCH', `/dining/restaurants/${restaurant._id}/booking-settings`, { slotMinutes: 20 })).status, 400);
        assert.equal((await app.call('PUT', `/food/admin/dining/restaurants/${restaurant._id}/floor`, { token: rtoken, body: { tables: [] } })).status, 403);
    });

    test('the customer sees the dates, the times and the floor, books a table, and that table is taken for the length of the booking', async () => {
        const info = (await cust(null)('GET', `/restaurants/${restaurant._id}/booking-info`)).body.data;
        assert.deepEqual([info.enabled, info.tables, info.maxGuests, info.dates.length, info.dates[1].label, info.dates[1].date], [true, 3, 6, 8, 'Tomorrow', tomorrow]);
        const slots = (await cust(null)('GET', `/restaurants/${restaurant._id}/slots?date=${tomorrow}&guests=2`)).body.data.slots;
        assert.equal(slots[0].time, '11:00');
        assert.equal(slots.at(-1).time, '21:30', 'the last start still ends by 23:00');
        assert.deepEqual(slots.find((x) => x.time === '19:00'), { ...slots.find((x) => x.time === '19:00'), available: true, freeTables: 3 });

        const booked = await place(asha, { specialRequest: 'Window seat <b>please</b>' });
        assert.equal(booked.status, 201, booked.text);
        const b = booked.body.data.booking;
        assert.match(b.bookingId, /^TB\d{8}$/);
        assert.deepEqual([b.status, b.tables, b.guests, b.slot, b.restaurantName], ['confirmed', ['T1'], 2, '19:00', 'Spice Route']);
        assert.equal(b.specialRequest.includes('<'), false, 'no markup kept');
        assert.equal(await FoodTableLock.countDocuments({ bookingId: b.id }), 6, '90 minutes = six 15-minute steps');

        const floor = (await cust(null)('GET', `/restaurants/${restaurant._id}/floor?date=${tomorrow}&slot=19:30&guests=2`)).body.data;
        assert.deepEqual(floor.tables.map((t) => [t.label, t.status]), [['T1', 'booked'], ['T2', 'free'], ['T3', 'free']]);
        assert.equal((await place(ravi, { slot: '19:30' })).body.code, 'TABLE_TAKEN');
        assert.equal((await place(ravi, { slot: '20:30' })).status, 201, 'right after it ends the table is free again');
        assert.equal((await place(asha, { slot: '19:30', tableIds: [t3] })).body.code, 'ALREADY_BOOKED', 'one person cannot be at two tables at once');

        const list = (await cust(asha)('GET', '/bookings')).body.data;
        assert.deepEqual([list.upcoming.length, list.past.length], [1, 0]);
        assert.equal((await cust(ravi)('GET', `/bookings/${b.id}`)).status, 404, 'someone else\'s booking is not found');
    });

    test('two people booking the last table at the same moment: one gets it', async () => {
        const [a, r] = await Promise.all([place(asha, { slot: '21:00', tableIds: [t2], guests: 4 }), place(ravi, { slot: '21:00', tableIds: [t2], guests: 4 })]);
        assert.deepEqual([a.status, r.status].sort(), [201, 409]);
        assert.equal(await FoodTableBooking.countDocuments({ status: 'confirmed' }), 1);
    });

    test('party size: joined tables only when needed; the restaurant\'s limit; a time it does not offer; dining switched off', async () => {
        assert.equal((await place(asha, { slot: '13:00', guests: 4, tableIds: [t1, t3] })).status, 201, 'two 2-seaters for four');
        assert.equal((await place(ravi, { slot: '13:00', guests: 3, tableIds: [t2] })).status, 201);
        assert.equal((await place(ravi, { slot: '15:00', guests: 3, tableIds: [t2, t1] })).body.code, 'TOO_MANY_TABLES');
        assert.equal((await place(ravi, { slot: '15:00', guests: 3, tableIds: [t1] })).body.code, 'TOO_FEW_SEATS');
        assert.equal((await place(ravi, { slot: '15:00', guests: 7, tableIds: [t2] })).body.code, 'TOO_MANY_GUESTS');
        assert.equal((await place(ravi, { slot: '15:10' })).body.code, 'BAD_SLOT');
        assert.equal((await place(ravi, { slot: '23:00' })).body.code, 'BAD_SLOT', 'it would end after closing');
        assert.equal((await place(ravi, { date: addDays(tomorrow, 30) })).body.code, 'DATE_OUT_OF_RANGE');
        await admin('PATCH', `/dining/restaurants/${restaurant._id}/booking-settings`, { isEnabled: false });
        assert.equal((await place(ravi, { slot: '17:00' })).body.code, 'DINING_OFF');
        assert.equal((await cust(null)('GET', `/restaurants/${restaurant._id}/booking-info`)).body.data.enabled, false);
    });

    test('a cancelled booking gives the table back; the restaurant runs its day; a booked table cannot be removed from the floor', async () => {
        const b = (await place(asha)).body.data.booking;
        const cancelled = await cust(asha)('PATCH', `/bookings/${b.id}/cancel`, { reason: 'plans changed' });
        assert.equal(cancelled.body.data.booking.status, 'cancelled');
        assert.equal(await FoodTableLock.countDocuments({ bookingId: b.id }), 0);
        const again = (await place(ravi)).body.data.booking;
        assert.ok(again, 'the table is free again');

        const day = (await mine('GET', `/bookings?date=${tomorrow}`)).body.data;
        assert.deepEqual([day.totals.bookings, day.totals.guests, day.totals.tables, day.totals.seats], [1, 2, 3, 8]);
        assert.equal(day.bookings.find((x) => x.id === again.id).customerPhone, '9300000002', 'the restaurant can call its guest');
        const floor = (await mine('GET', `/floor?date=${tomorrow}&slot=19:00`)).body.data;
        assert.deepEqual(floor.tables.find((t) => t.label === 'T1').booking.name, 'Ravi');

        assert.equal((await admin('PUT', `/dining/restaurants/${restaurant._id}/floor`, { tables: [{ id: t2, label: 'T2', seats: 4, x: 2, y: 0 }, { id: t3, label: 'T3', seats: 2, x: 4, y: 0 }] })).body.code, 'TABLE_HAS_BOOKINGS');

        assert.equal((await mine('PATCH', `/bookings/${again.id}/status`, { status: 'completed' })).body.code, 'BAD_MOVE', 'not seated yet');
        assert.equal((await mine('PATCH', `/bookings/${again.id}/status`, { status: 'cancelled' })).body.code, 'REASON_REQUIRED');
        assert.equal((await mine('PATCH', `/bookings/${again.id}/status`, { status: 'checked_in' })).body.data.booking.status, 'checked_in');
        assert.equal((await mine('PATCH', `/bookings/${again.id}/status`, { status: 'completed' })).body.data.booking.status, 'completed');
        assert.equal(await FoodTableLock.countDocuments({ bookingId: again.id }), 0, 'finishing early frees the table');
        assert.equal((await cust(ravi)('PATCH', `/bookings/${again.id}/cancel`, {})).body.code, 'NOT_CANCELLABLE');

        const other = await makeRestaurant({ restaurantName: 'Other' });
        const otherToken = signAccessToken({ userId: String(other._id), role: 'RESTAURANT' });
        assert.equal((await app.call('PATCH', `/food/restaurant/dining/bookings/${again.id}/status`, { token: otherToken, body: { status: 'no_show' } })).status, 404, 'another restaurant cannot touch it');
        assert.equal((await admin('GET', `/dining/bookings?restaurantId=${restaurant._id}`)).body.data.bookings.length, 2);
    });

    test('a restaurant that accepts each request: pending until it confirms; a rejection frees the table', async () => {
        await admin('PATCH', `/dining/restaurants/${restaurant._id}/booking-settings`, { autoConfirm: false });
        const b = (await place(asha)).body.data.booking;
        assert.equal(b.status, 'pending');
        assert.equal((await place(ravi)).body.code, 'TABLE_TAKEN', 'a request holds the table too');
        assert.equal((await mine('PATCH', `/bookings/${b.id}/status`, { status: 'rejected', reason: 'Private event that evening' })).body.data.booking.status, 'rejected');
        assert.equal((await place(ravi)).status, 201);
    });
});
