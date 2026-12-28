import { dayDealTiming } from '../src/utils/dayDeals';

// India times; 27 Dec 2026 is a Sunday
const ist = s => new Date(`${s}+05:30`).getTime();

describe('dayDealTiming: when the section runs, in words', () => {
  test('live today only', () => {
    expect(dayDealTiming({ live: true, endsAt: ist('2026-12-28T00:00:00') }, ist('2026-12-27T15:00:00'))).toBe('Today only · ends at midnight');
  });
  test('live over a weekend: until the last day', () => {
    expect(dayDealTiming({ live: true, endsAt: ist('2026-12-28T00:00:00') }, ist('2026-12-26T10:00:00'))).toBe('Until Sunday midnight');
  });
  test('live every day', () => {
    expect(dayDealTiming({ live: true, endsAt: null })).toBe('On every day');
  });
  test('closed: tomorrow or the next day it runs', () => {
    expect(dayDealTiming({ live: false, startsAt: ist('2026-12-27T00:00:00') }, ist('2026-12-26T20:00:00'))).toBe('Starts tomorrow');
    expect(dayDealTiming({ live: false, startsAt: ist('2026-12-27T00:00:00') }, ist('2026-12-24T09:00:00'))).toBe('Next on Sunday');
    expect(dayDealTiming({ live: false })).toBe('');
  });
});
