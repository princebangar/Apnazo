import { seatsCheck, bookingStatus } from '../src/utils/tableBooking';

describe('table booking: the seats picked and the status words', () => {
  test('enough seats, joined tables only when needed', () => {
    expect(seatsCheck([], 2)).toEqual({ ok: false, seats: 0, message: 'Pick a table' });
    expect(seatsCheck([{ seats: 2 }], 4).ok).toBe(false);
    expect(seatsCheck([{ seats: 2 }, { seats: 2 }], 4)).toEqual({ ok: true, seats: 4, message: '4 people, 4 seats' });
    expect(seatsCheck([{ seats: 4 }, { seats: 2 }], 3).message).toMatch(/more tables than you need/);
    expect(seatsCheck([{ seats: 6 }], 1).ok).toBe(true);
  });
  test('every status has words and a tone', () => {
    for (const st of ['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'rejected', 'no_show']) {
      const w = bookingStatus(st);
      expect(w.label).toBeTruthy();
      expect(['good', 'wait', 'bad', 'done']).toContain(w.tone);
    }
  });
});
