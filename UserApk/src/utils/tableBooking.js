/**
 * What the booking bar says about the tables picked, by the same rule the server applies (enough seats, and no table more than
 * needed): { ok, seats, message }. The server checks again when the booking is made.
 */
export function seatsCheck(tables, guests) {
  const list = Array.isArray(tables) ? tables : [];
  const seats = list.reduce((n, t) => n + (Number(t.seats) || 0), 0);
  if (!list.length) return { ok: false, seats: 0, message: 'Pick a table' };
  if (seats < guests) {
    return { ok: false, seats, message: `${seats} of ${guests} seats. ${list.length < 4 ? 'Add a table next to it.' : 'Pick bigger tables.'}` };
  }
  const smallest = Math.min(...list.map(t => Number(t.seats) || 0));
  if (list.length > 1 && seats - smallest >= guests) return { ok: false, seats, message: 'You picked more tables than you need. Leave one out.' };
  return { ok: true, seats, message: `${guests} ${guests === 1 ? 'person' : 'people'}, ${seats} seats` };
}

/** A booking's status in words, with a tone the screens colour it by. */
export function bookingStatus(status) {
  switch (status) {
    case 'pending': return { label: 'Waiting', title: 'Waiting for the restaurant to confirm', tone: 'wait' };
    case 'confirmed': return { label: 'Confirmed', title: 'Your table is booked', tone: 'good' };
    case 'checked_in': return { label: 'Seated', title: 'Enjoy your meal', tone: 'good' };
    case 'completed': return { label: 'Done', title: 'Thanks for dining with us', tone: 'done' };
    case 'cancelled': return { label: 'Cancelled', title: 'This booking was cancelled', tone: 'bad' };
    case 'rejected': return { label: 'Declined', title: 'The restaurant could not take this booking', tone: 'bad' };
    case 'no_show': return { label: 'Missed', title: 'Marked as not arrived', tone: 'bad' };
    default: return { label: String(status || ''), title: 'Table booking', tone: 'done' };
  }
}
