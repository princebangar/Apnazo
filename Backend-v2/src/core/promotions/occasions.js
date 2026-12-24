/**
 * Birthday and anniversary coupons.
 *
 * The customer keeps a date of birth and an anniversary on their one account (core Customer), so the same dates serve
 * every module. An admin coupon can be tied to one occasion (`occasion: 'birthday' | 'anniversary'`) and then works only
 * for a customer whose day it is: from the day itself for `occasionValidDays` days (1 = that day only).
 *
 * Days are counted in India time: a birthday on 5 March starts at 00:00 IST, not at 05:30. Only the month and day of the
 * stored date matter (the year is the year of birth). Someone born on 29 February has their day on 28 February in a year
 * that has no 29th. A window that starts late in December runs on into January.
 *
 * Pure apart from the source registry: every rule is testable without a database.
 */

export const OCCASIONS = Object.freeze(['birthday', 'anniversary']);
export const OCCASION_FIELD = Object.freeze({ birthday: 'dateOfBirth', anniversary: 'anniversary' });
export const MAX_OCCASION_DAYS = 31;
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const isOccasion = (v) => OCCASIONS.includes(v);
/** A coupon's window length in days, 1 to 31 (anything else becomes 1). */
export const occasionDays = (v) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= 1 ? Math.min(MAX_OCCASION_DAYS, n) : 1;
};

/** The calendar day (year, month 0-11, day) a moment falls on in India. */
export const istDay = (at) => {
    const d = new Date(new Date(at).getTime() + IST_OFFSET_MS);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
};

/**
 * The month and day of a stored date. Dates saved from a date picker are midnight UTC or midnight IST (18:30 UTC the day
 * before), so the IST reading is the one the customer typed in both cases.
 */
const storedDay = (value) => {
    if (!value) return null;
    const t = new Date(value).getTime();
    if (!Number.isFinite(t)) return null;
    const utc = new Date(t);
    // Midnight UTC exactly: read as UTC (that is the day that was picked); anything else as IST.
    if (utc.getUTCHours() === 0 && utc.getUTCMinutes() === 0) return { m: utc.getUTCMonth(), d: utc.getUTCDate() };
    const ist = istDay(t);
    return { m: ist.m, d: ist.d };
};

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** The day number (days since 1970) of a month/day in a given year, 29 Feb moved to 28 Feb in a short year. */
const dayNumber = (y, m, d) => {
    const day = m === 1 && d === 29 && !isLeap(y) ? 28 : d;
    return Math.floor(Date.UTC(y, m, day) / DAY_MS);
};

/**
 * Is `now` inside the window that starts on this occasion's day and lasts `validDays` days?
 * Returns { inWindow, dayIndex } where dayIndex is 0 on the day itself.
 */
export const occasionWindow = (storedDate, now = new Date(), validDays = 1) => {
    const md = storedDay(storedDate);
    if (!md) return { inWindow: false, dayIndex: -1 };
    const days = occasionDays(validDays);
    const today = istDay(now);
    const todayNo = Math.floor(Date.UTC(today.y, today.m, today.d) / DAY_MS);
    // This year's day, or last year's when a late-December window runs into January.
    for (const y of [today.y, today.y - 1]) {
        const start = dayNumber(y, md.m, md.d);
        const idx = todayNo - start;
        if (idx >= 0 && idx < days) return { inWindow: true, dayIndex: idx };
    }
    return { inWindow: false, dayIndex: -1 };
};

/** Is today the occasion's day itself (for the greeting push)? */
export const isOccasionToday = (storedDate, now = new Date()) => occasionWindow(storedDate, now, 1).inWindow;

/**
 * The coupon rule: null when this customer may use the coupon now, else the reason (for the customer) they may not.
 * A coupon with no occasion is always null.
 */
export const occasionRefusal = (offer, customer, now = new Date()) => {
    const occasion = offer?.occasion;
    if (!isOccasion(occasion)) return null;
    const label = occasion === 'birthday' ? 'birthday' : 'anniversary';
    const date = customer?.[OCCASION_FIELD[occasion]];
    if (!date) return `This coupon is for your ${label}. Add your ${occasion === 'birthday' ? 'date of birth' : 'anniversary date'} in your profile to use it.`;
    if (!occasionWindow(date, now, offer.occasionValidDays).inWindow) {
        const days = occasionDays(offer.occasionValidDays);
        return days === 1 ? `This coupon works only on your ${label}.` : `This coupon works only in the ${days} days from your ${label}.`;
    }
    return null;
};

/** The Mongo filter that leaves occasion coupons out of public lists (a coupon saved before this field existed has none). */
export const NOT_OCCASION_FILTER = Object.freeze({ occasion: { $nin: OCCASIONS } });

/**
 * Where each module's occasion coupons come from, for the greeting push and the "your offers" list.
 * A module registers { vertical, label, list: async (occasion, now) => [{ couponCode, discountType, discountValue, maxDiscount, minOrderValue, occasionValidDays, endDate }] }.
 * Core never imports a module's models: the modules register here at start-up.
 */
const sources = new Map();
export const registerOccasionSource = (source) => {
    if (!source?.vertical || typeof source.list !== 'function') throw new Error('An occasion source needs a vertical and a list function');
    sources.set(source.vertical, source);
};
export const occasionSources = () => [...sources.values()];
export const clearOccasionSources = () => sources.clear();

/** "20% off (up to Rs 100)" / "Rs 50 off": the short line shown on a coupon. */
export const describeOccasionCoupon = (c) => {
    const value = Number(c?.discountValue) || 0;
    const cap = Number(c?.maxDiscount) || 0;
    const base = c?.discountType === 'percentage' ? `${value}% off${cap > 0 ? ` (up to Rs ${cap})` : ''}` : `Rs ${value} off`;
    const min = Number(c?.minOrderValue) || 0;
    return min > 0 ? `${base} on orders above Rs ${min}` : base;
};

/**
 * The occasion coupons this customer may use right now, from every module: [{ vertical, label, occasion, couponCode, title, ... }].
 * Today's own occasion (birthday / anniversary / null) comes with them, for a greeting in the app.
 */
export const occasionOffersFor = async (customer, now = new Date(), { list = occasionSources } = {}) => {
    const today = OCCASIONS.filter((o) => customer?.[OCCASION_FIELD[o]] && isOccasionToday(customer[OCCASION_FIELD[o]], now));
    const live = OCCASIONS.filter((o) => customer?.[OCCASION_FIELD[o]]);
    const offers = [];
    for (const source of list()) {
        for (const occasion of live) {
            let rows = [];
            try { rows = (await source.list(occasion, now)) || []; } catch { rows = []; } // one module failing must not hide the others
            for (const c of rows) {
                const w = occasionWindow(customer[OCCASION_FIELD[occasion]], now, c.occasionValidDays);
                if (!w.inWindow) continue;
                offers.push({
                    vertical: source.vertical, label: source.label || source.vertical, occasion,
                    couponCode: c.couponCode, discountType: c.discountType, discountValue: c.discountValue,
                    maxDiscount: c.maxDiscount ?? null, minOrderValue: c.minOrderValue || 0,
                    validDays: occasionDays(c.occasionValidDays), daysLeft: occasionDays(c.occasionValidDays) - w.dayIndex,
                    title: describeOccasionCoupon(c),
                });
            }
        }
    }
    return { today: today[0] || null, offers };
};

const DAY_TEXT = {
    birthday: { title: 'Happy birthday! 🎂', line: 'A birthday treat is waiting for you' },
    anniversary: { title: 'Happy anniversary! 💐', line: 'An anniversary treat is waiting for you' },
};

/**
 * The morning greeting: once a day, from 9 am India time, every customer whose birthday or anniversary is today gets a push
 * and an inbox message naming a coupon, but only when some module has a live coupon for that occasion (no coupon, no push).
 * Safe to run every few minutes: a dedupe key per customer, occasion and year makes a second run (or a restart) send nothing.
 *
 * deps: { Customer, push: () => pushService, now, list, log }
 */
export const createOccasionGreeter = ({ Customer, push, now = () => new Date(), list = occasionSources, log = console, fromHour = 9 } = {}) => {
    let doneFor = '';
    const run = async () => {
        const at = now();
        const t = istDay(at);
        const key = `${t.y}-${t.m}-${t.d}`;
        if (doneFor === key) return { skipped: 'done' };
        const istHour = new Date(at.getTime() + IST_OFFSET_MS).getUTCHours();
        if (istHour < fromHour) return { skipped: 'early' };
        let sent = 0;
        for (const occasion of OCCASIONS) {
            const offers = [];
            for (const source of list()) {
                try { offers.push(...((await source.list(occasion, at)) || []).map((c) => ({ ...c, vertical: source.vertical, label: source.label || source.vertical }))); } catch { /* skip that module */ }
            }
            if (!offers.length) continue;
            const field = OCCASION_FIELD[occasion];
            // Dates are saved as midnight UTC of the picked day; a 29 February one is greeted on the 28th in a short year.
            const leapSkip = t.m === 1 && t.d === 28 && !isLeap(t.y);
            const match = leapSkip
                ? { $or: [{ $and: [{ $eq: [{ $month: `$${field}` }, 2] }, { $eq: [{ $dayOfMonth: `$${field}` }, 28] }] }, { $and: [{ $eq: [{ $month: `$${field}` }, 2] }, { $eq: [{ $dayOfMonth: `$${field}` }, 29] }] }] }
                : { $and: [{ $eq: [{ $month: `$${field}` }, t.m + 1] }, { $eq: [{ $dayOfMonth: `$${field}` }, t.d] }] };
            const best = offers[0];
            const text = DAY_TEXT[occasion];
            const cursor = Customer.find({ deletedAt: null, [field]: { $ne: null }, $expr: match }).select('_id name').lean().cursor();
            for await (const c of cursor) {
                const first = String(c.name || '').trim().split(/\s+/)[0];
                try {
                    await push().deliver({ type: 'USER', id: String(c._id) }, {
                        title: first ? `${text.title.replace('!', `, ${first}!`)}` : text.title,
                        message: `${text.line}: use ${best.couponCode} for ${describeOccasionCoupon(best)} on ${best.label}.`,
                        link: 'app:coupons', category: 'offers',
                        dedupeKey: `occasion:${occasion}:${c._id}:${t.y}`,
                        data: { type: 'occasion_offer', occasion, couponCode: best.couponCode, vertical: best.vertical },
                    });
                    sent += 1;
                } catch (err) { log.warn?.(`occasion greeting failed for ${c._id}: ${err?.message || err}`); }
            }
        }
        doneFor = key;
        return { sent };
    };
    return { run };
};
