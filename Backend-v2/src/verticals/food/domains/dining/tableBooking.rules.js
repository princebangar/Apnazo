/**
 * Table booking rules, pure (no database), so each one is tested on its own (see __tests__/tableBooking.test.js).
 *
 * Times are the restaurant's wall clock in India (IST, no daylight saving). A booking holds its tables from `startAt` for the
 * restaurant's booking duration. Two bookings of one table may never overlap: every booking takes a LOCK for each 15-minute
 * step it covers (lockSteps), and a unique index on (table, step) refuses the second one, whatever slot length the restaurant
 * uses or changes to later.
 */
export const IST_OFFSET_MIN = 330;
export const LOCK_STEP_MIN = 15;
const MIN = 60_000;
const DAY = 86_400_000;

export const BOOKING_STATUS = Object.freeze(['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'rejected', 'no_show']);
/** Statuses that hold the table. */
export const ACTIVE_STATUSES = Object.freeze(['pending', 'confirmed', 'checked_in']);
/** What a restaurant may move a booking to, from each status. */
export const RESTAURANT_MOVES = Object.freeze({
    pending: ['confirmed', 'rejected'],
    confirmed: ['checked_in', 'no_show', 'cancelled'],
    checked_in: ['completed'],
});

const clampInt = (v, def, min, max) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/** The restaurant's booking settings (restaurant.diningSettings), every field filled and in range. */
export const bookingSettings = (ds = {}) => ({
    enabled: ds?.isEnabled === true,
    maxGuests: clampInt(ds?.maxGuests, 6, 1, 50),
    slotMinutes: [15, 30, 60].includes(Number(ds?.slotMinutes)) ? Number(ds.slotMinutes) : 30,
    durationMinutes: clampInt(ds?.durationMinutes, 90, 30, 240),
    advanceDays: clampInt(ds?.advanceDays, 7, 0, 30),
    minNoticeMinutes: clampInt(ds?.minNoticeMinutes, 30, 0, 720),
    autoConfirm: ds?.autoConfirm !== false,
});

const pad = (n) => String(n).padStart(2, '0');
/** The India calendar date of a moment, 'YYYY-MM-DD'. */
export const istYmd = (at = new Date()) => {
    const d = new Date(new Date(at).getTime() + IST_OFFSET_MIN * MIN);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
export const isYmd = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
/** The instant of a wall-clock time on a date: minutes may pass 1440 (a window that runs past midnight). */
export const instantOf = (ymd, minutes) => new Date(Date.parse(`${ymd}T00:00:00Z`) - IST_OFFSET_MIN * MIN + minutes * MIN);
export const hhmm = (minutes) => `${pad(Math.floor((minutes % 1440) / 60))}:${pad(minutes % 60)}`;
export const toMinutes = (v) => {
    const m = String(v ?? '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const h = Number(m[1]); const mm = Number(m[2]);
    return h > 23 || mm > 59 ? null : h * 60 + mm;
};
/** 'YYYY-MM-DD' plus n days. */
export const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** No opening hours entered: booking times are offered for a usual dinner-and-lunch day. */
export const DEFAULT_WINDOWS = Object.freeze([{ openingTime: '11:00', closingTime: '23:00' }]);

/**
 * The start times (minutes from that day's midnight) a table can be booked at, from the day's opening windows: every slot from
 * opening while the whole booking still ends by closing. `windows`: array (open), false (closed), null (no hours: defaults).
 */
export const slotTimes = (windows, settings) => {
    if (windows === false) return [];
    const list = Array.isArray(windows) && windows.length ? windows : DEFAULT_WINDOWS;
    const out = new Set();
    for (const w of list) {
        const open = toMinutes(w.openingTime);
        let close = toMinutes(w.closingTime);
        if (open === null || close === null) continue;
        if (close <= open) close += 1440; // runs past midnight
        for (let t = open; t + settings.durationMinutes <= close; t += settings.slotMinutes) out.add(t);
    }
    return [...out].sort((a, b) => a - b);
};

/** The dates a customer may pick: today and the next `advanceDays` days. */
export const bookableDates = (settings, at = new Date()) => {
    const today = istYmd(at);
    return Array.from({ length: settings.advanceDays + 1 }, (_, i) => addDays(today, i));
};

/** Is the slot still bookable (not in the past, and at least the restaurant's notice ahead)? */
export const slotIsOpen = (startAt, settings, at = new Date()) => new Date(startAt).getTime() >= new Date(at).getTime() + settings.minNoticeMinutes * MIN;

/** The 15-minute steps a booking covers, as instants: what it locks on each of its tables. */
export const lockSteps = (startAt, durationMinutes) => {
    const step = LOCK_STEP_MIN * MIN;
    const start = Math.floor(new Date(startAt).getTime() / step) * step;
    const end = new Date(startAt).getTime() + durationMinutes * MIN;
    const out = [];
    for (let t = start; t < end; t += step) out.push(new Date(t));
    return out;
};

/** Do two time ranges overlap (end exclusive)? */
export const overlaps = (aStart, aEnd, bStart, bEnd) => new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd);

/**
 * The floor for one time: every table with its state for `guests` people.
 *   free       nobody holds it then, and it seats them (alone or with other free tables)
 *   booked     a booking holds it for part of the time
 *   off        switched off by the admin
 * `fits` says whether the table alone seats the party; the customer may join free tables when no single one is big enough.
 */
export const floorState = (tables, bookings, { startAt, endAt, guests }) => tables.map((t) => {
    const held = t.isActive === false ? false : bookings.some((b) => (b.tableIds || []).some((id) => String(id) === String(t._id)) && overlaps(b.startAt, b.endAt, startAt, endAt));
    return {
        id: String(t._id), label: t.label, seats: t.seats, area: t.area || '', shape: t.shape || 'square', x: t.x ?? 0, y: t.y ?? 0,
        status: t.isActive === false ? 'off' : held ? 'booked' : 'free', fits: t.seats >= guests,
    };
});

/**
 * Can these tables seat the party? Enough seats in total, and no more tables than needed: every table chosen must be needed
 * (dropping the smallest would leave too few seats), so one person cannot hold three tables for two people.
 */
export const tablesSeat = (tables, guests) => {
    const seats = tables.reduce((n, t) => n + (Number(t.seats) || 0), 0);
    if (seats < guests) return { ok: false, reason: 'TOO_FEW_SEATS', seats };
    const smallest = Math.min(...tables.map((t) => Number(t.seats) || 0));
    if (tables.length > 1 && seats - smallest >= guests) return { ok: false, reason: 'TOO_MANY_TABLES', seats };
    return { ok: true, seats };
};

/** How many free tables, and whether they can seat the party at that time (for the slot list). */
export const slotSummary = (floor, guests) => {
    const free = floor.filter((t) => t.status === 'free');
    const seats = free.reduce((n, t) => n + t.seats, 0);
    return { freeTables: free.length, available: free.some((t) => t.fits) || seats >= guests };
};

/** A readable booking number: TB + 8 digits. */
export const newBookingId = (rand = Math.random) => `TB${String(Math.floor(rand() * 1e8)).padStart(8, '0')}`;
