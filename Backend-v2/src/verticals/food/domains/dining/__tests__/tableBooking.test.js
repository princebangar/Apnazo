import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
    bookingSettings, slotTimes, bookableDates, slotIsOpen, lockSteps, overlaps, floorState, tablesSeat, slotSummary, instantOf, istYmd, hhmm, isYmd, addDays,
} from '../tableBooking.rules.js';

const ist = (s) => new Date(`${s}+05:30`);
const S = bookingSettings({ isEnabled: true });

describe('table booking rules', () => {
    test('settings are filled and kept in range', () => {
        assert.deepEqual(S, { enabled: true, maxGuests: 6, slotMinutes: 30, durationMinutes: 90, advanceDays: 7, minNoticeMinutes: 30, autoConfirm: true });
        const odd = bookingSettings({ isEnabled: false, maxGuests: 500, slotMinutes: 20, durationMinutes: 5, advanceDays: -3, minNoticeMinutes: 'x', autoConfirm: false });
        assert.deepEqual(odd, { enabled: false, maxGuests: 50, slotMinutes: 30, durationMinutes: 30, advanceDays: 0, minNoticeMinutes: 30, autoConfirm: false });
    });

    test('times: every slot from opening while the booking ends by closing; split days; past midnight; closed; no hours', () => {
        assert.deepEqual(slotTimes([{ openingTime: '19:00', closingTime: '22:00' }], S).map(hhmm), ['19:00', '19:30', '20:00', '20:30']);
        assert.deepEqual(slotTimes([{ openingTime: '12:00', closingTime: '14:00' }, { openingTime: '19:00', closingTime: '21:00' }], { ...S, slotMinutes: 60 }).map(hhmm), ['12:00', '19:00']);
        assert.deepEqual(slotTimes([{ openingTime: '22:00', closingTime: '01:00' }], S).map(hhmm), ['22:00', '22:30', '23:00', '23:30']);
        assert.deepEqual(slotTimes(false, S), []);
        assert.equal(slotTimes(null, S)[0], 660, 'no hours: from 11:00');
    });

    test('dates in India; the notice before a slot', () => {
        assert.deepEqual(bookableDates({ advanceDays: 2 }, ist('2026-12-24T23:50:00')), ['2026-12-24', '2026-12-25', '2026-12-26']);
        assert.equal(istYmd(new Date('2026-12-24T19:00:00Z')), '2026-12-25', '00:30 in India is already the next day');
        assert.equal(instantOf('2026-12-25', 19 * 60).toISOString(), ist('2026-12-25T19:00:00').toISOString());
        assert.equal(slotIsOpen(ist('2026-12-25T19:00:00'), S, ist('2026-12-25T18:31:00')), false, 'inside the 30-minute notice');
        assert.equal(slotIsOpen(ist('2026-12-25T19:00:00'), S, ist('2026-12-25T18:30:00')), true);
        assert.equal(isYmd('2026-02-30'), false);
        assert.equal(addDays('2026-12-31', 1), '2027-01-01');
    });

    test('locks: one per 15 minutes covered, on a fixed grid, so overlapping bookings share a step', () => {
        const a = lockSteps(ist('2026-12-25T19:00:00'), 90).map((d) => d.toISOString());
        assert.equal(a.length, 6);
        const b = lockSteps(ist('2026-12-25T20:15:00'), 90).map((d) => d.toISOString());
        assert.ok(a.some((x) => b.includes(x)), '19:00-20:30 and 20:15-21:45 overlap');
        const c = lockSteps(ist('2026-12-25T20:30:00'), 60).map((d) => d.toISOString());
        assert.ok(!a.some((x) => c.includes(x)), 'back to back does not');
        assert.equal(overlaps(ist('2026-12-25T19:00:00'), ist('2026-12-25T20:30:00'), ist('2026-12-25T20:30:00'), ist('2026-12-25T21:30:00')), false);
    });

    test('the floor: booked, off and free tables; whether the party fits; joining tables', () => {
        const tables = [{ _id: 'a', label: 'T1', seats: 2 }, { _id: 'b', label: 'T2', seats: 4 }, { _id: 'c', label: 'T3', seats: 2, isActive: false }, { _id: 'd', label: 'T4', seats: 2 }];
        const bookings = [{ tableIds: ['b'], startAt: ist('2026-12-25T19:00:00'), endAt: ist('2026-12-25T20:30:00') }];
        const at = { startAt: ist('2026-12-25T20:00:00'), endAt: ist('2026-12-25T21:30:00'), guests: 4 };
        const f = floorState(tables, bookings, at);
        assert.deepEqual(f.map((t) => [t.label, t.status, t.fits]), [['T1', 'free', false], ['T2', 'booked', true], ['T3', 'off', false], ['T4', 'free', false]]);
        assert.deepEqual(slotSummary(f, 4), { freeTables: 2, available: true }, 'two 2-seaters can be joined');
        assert.deepEqual(slotSummary(f, 5), { freeTables: 2, available: false });
        assert.deepEqual(tablesSeat([tables[0], tables[3]], 4), { ok: true, seats: 4 });
        assert.equal(tablesSeat([tables[0]], 4).reason, 'TOO_FEW_SEATS');
        assert.equal(tablesSeat([tables[1], tables[0]], 3).reason, 'TOO_MANY_TABLES', 'the 4-seater alone is enough');
    });
});
