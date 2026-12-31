/**
 * Indian days, months and financial years (1 April to 31 March), whatever clock the server runs on.
 */
const IST_OFFSET_MS = 5.5 * 3600_000;
const DAY_MS = 86_400_000;

export const istDay = (d) => new Date(new Date(d).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
/** The moment an Indian day ('YYYY-MM-DD') starts. */
export const istMidnight = (day) => new Date(Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS);
export const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** The financial year a moment falls in, as the bill numbers write it: '2627' is April 2026 to March 2027. */
export const fyOf = (d) => {
    const [y, m] = istDay(d).split('-').map(Number);
    const start = m >= 4 ? y : y - 1;
    return `${String(start % 100).padStart(2, '0')}${String((start + 1) % 100).padStart(2, '0')}`;
};
export const isFy = (v) => typeof v === 'string' && /^\d{4}$/.test(v) && (Number(v.slice(0, 2)) + 1) % 100 === Number(v.slice(2));
/** '2627' -> 'FY 2026-27' */
export const fyLabel = (fy) => `FY 20${fy.slice(0, 2)}-${fy.slice(2)}`;
export const fyRange = (fy) => ({ from: `20${fy.slice(0, 2)}-04-01`, to: `20${fy.slice(2)}-03-31` });

/** The day / month / financial year a moment is reported under. */
export const bucketOf = (d, by) => (by === 'year' ? fyOf(d) : by === 'month' ? istDay(d).slice(0, 7) : istDay(d));

/** Inclusive Indian days as a Mongo date range. */
export const rangeOf = (fromDay, toDay) => ({ $gte: istMidnight(fromDay), $lt: new Date(istMidnight(toDay).getTime() + DAY_MS) });
export const daysBetween = (fromDay, toDay) => Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / DAY_MS) + 1;
