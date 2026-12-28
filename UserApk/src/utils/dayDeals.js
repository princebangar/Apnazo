/**
 * Words for when a day-offer section ("Sunday Special" / "Sunday Bazaar") runs, from what the server sends: `live`, `endsAt` (the end of
 * today's run) and `startsAt` (the next run when it is not live), both as times in ms. Runs start and end at midnight India time.
 */
const DAY = 86_400_000;
const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const IST = 330 * 60_000;
const istDay = t => Math.floor((t + IST) / DAY); // the India calendar day a moment falls on
const weekdayOf = t => WEEKDAY[new Date(t + IST).getUTCDay()];

export function dayDealTiming({ live, endsAt, startsAt } = {}, now = Date.now()) {
  if (live) {
    if (!endsAt) return 'On every day';
    // endsAt is the midnight that ends the run: the last day of the run is the day before it
    const lastDay = istDay(endsAt - 1);
    if (lastDay <= istDay(now)) return 'Today only · ends at midnight';
    return `Until ${weekdayOf(endsAt - 1)} midnight`;
  }
  if (!startsAt) return '';
  const days = istDay(startsAt) - istDay(now);
  if (days <= 1) return 'Starts tomorrow';
  return `Next on ${weekdayOf(startsAt)}`;
}
