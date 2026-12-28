/**
 * Day offers: a section of dishes or products at a special price on chosen days of the week ("Sunday Special" in Food,
 * "Sunday Bazaar" in Quick Commerce). The ADMIN decides everything: the section (title, the days it runs, on/off), which
 * dish or product is on it, the discount, an optional per-order unit cap and WHO PAYS for it, per offer:
 *   - 'restaurant': the line is simply sold at the lower price; the restaurant earns less (as with the 99 Store);
 *   - 'platform':   the customer pays the lower price and the platform makes the difference up to the restaurant at
 *                   settlement (`pricing.platformItemSubsidy`), so the restaurant earns what it would have at full price.
 *
 * Days are judged on the India wall clock (IST, no daylight saving), so "Sunday" is Sunday in India whatever the server's
 * time zone. Pure: no database, so every rule is tested on its own (see __tests__/dayOffers.test.js).
 *
 * How a cart line is priced (applyDayOffers):
 *   - only lines a customer pays for: never a freebie, a free buy-one-get-one unit or a 99 Store line (already special-priced);
 *   - the offer comes off the price BEFORE any other unit price rule (`basePriceOf`, e.g. Quick Commerce's normal price before
 *     a bulk slab) and is used only when it beats the price the line already has: offers never stack on a better price;
 *   - add-ons are never discounted (the offer is on the dish or product);
 *   - a unit cap per order is shared by every line of the same item; units past it stay at the line's own price (the line is
 *     split in two, as buy-one-get-one splits a line).
 */
export const IST_OFFSET_MINUTES = 330;
const DAY_MS = 86_400_000;
export const WEEKDAYS = Object.freeze(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
export const DISCOUNT_TYPES = Object.freeze(['percentage', 'flat']);
export const FUNDED_BY = Object.freeze(['platform', 'restaurant']);
export const MAX_OFFER_UNITS = 99;

const round2 = (n) => Math.round(Number(n) * 100) / 100;
const toDate = (v) => (v instanceof Date ? v : new Date(v ?? Date.now()));

/** 0 = Sunday ... 6 = Saturday, on the India wall clock. */
export const istWeekday = (at = new Date()) => new Date(toDate(at).getTime() + IST_OFFSET_MINUTES * 60_000).getUTCDay();

/** Midnight (IST) that starts the India day `at` falls in, as a real instant. */
export const istDayStart = (at = new Date()) => {
    const shifted = toDate(at).getTime() + IST_OFFSET_MINUTES * 60_000;
    return new Date(Math.floor(shifted / DAY_MS) * DAY_MS - IST_OFFSET_MINUTES * 60_000);
};

/** The days a section runs: whole numbers 0-6, sorted, no repeats. Nothing valid means Sunday, the default. */
export const normalizeDays = (days) => {
    const list = [...new Set((Array.isArray(days) ? days : [days]).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
    return list.length ? list : [0];
};

/** "Sunday", "Saturday & Sunday", "Friday, Saturday & Sunday", "Every day". */
export const describeDays = (days) => {
    const list = normalizeDays(days);
    if (list.length === 7) return 'Every day';
    // read Monday first so a weekend reads "Saturday & Sunday"
    const names = [...list].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => WEEKDAYS[d]);
    return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} & ${names.at(-1)}`;
};

/** Is the section open today (India)? */
export const isSectionLive = (section, at = new Date()) => Boolean(section) && section.isActive !== false && normalizeDays(section.days).includes(istWeekday(at));

/**
 * When the section is open: { live, startsAt, endsAt }. Live: today's run (ends at the next IST midnight, or later when the next
 * day is also an offer day). Not live: the next run. Null when the section is switched off.
 */
export const sectionWindow = (section, at = new Date()) => {
    if (!section || section.isActive === false) return null;
    const days = new Set(normalizeDays(section.days));
    const today = istDayStart(at);
    const dayOf = (i) => istWeekday(new Date(today.getTime() + i * DAY_MS));
    if (days.has(dayOf(0))) {
        let i = 1;
        while (i < 7 && days.has(dayOf(i))) i += 1;
        return { live: true, startsAt: today, endsAt: i >= 7 ? null : new Date(today.getTime() + i * DAY_MS) };
    }
    let i = 1;
    while (!days.has(dayOf(i))) i += 1;
    let j = i + 1;
    while (j < i + 7 && days.has(dayOf(j))) j += 1;
    return { live: false, startsAt: new Date(today.getTime() + i * DAY_MS), endsAt: j >= i + 7 ? null : new Date(today.getTime() + j * DAY_MS) };
};

/** Is this one offer row on (switched on, inside its optional dates)? The end date is exclusive. */
export const isOfferOn = (offer, at = new Date()) => {
    if (!offer || offer.isActive === false) return false;
    const t = toDate(at).getTime();
    if (offer.startDate && t < new Date(offer.startDate).getTime()) return false;
    if (offer.endDate && t >= new Date(offer.endDate).getTime()) return false;
    return true;
};

/**
 * The unit price an offer gives on `basePrice`, or null when it gives nothing (no price, no discount, or a discount that would
 * take the whole price: a misconfigured offer never sells anything for free).
 *   percentage: basePrice less discountValue %, the cut capped at maxDiscount when set
 *   flat:       basePrice less discountValue rupees
 */
export const offerUnitPrice = (offer, basePrice) => {
    const base = Number(basePrice);
    const value = Number(offer?.discountValue);
    if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(value) || value <= 0) return null;
    let cut = offer.discountType === 'flat' ? value : base * Math.min(value, 100) / 100;
    const cap = Number(offer.maxDiscount);
    if (offer.discountType !== 'flat' && offer.maxDiscount !== null && offer.maxDiscount !== undefined && Number.isFinite(cap) && cap > 0) cut = Math.min(cut, cap);
    const price = round2(base - cut);
    return price > 0 && price < base ? price : null;
};

/** "20% off", "20% off up to ₹50", "₹30 off": the badge a dish card shows. */
export const describeOffer = (offer) => {
    const v = Number(offer?.discountValue) || 0;
    if (offer?.discountType === 'flat') return `₹${round2(v)} off`;
    const cap = Number(offer?.maxDiscount);
    return `${round2(v)}% off${Number.isFinite(cap) && cap > 0 ? ` up to ₹${round2(cap)}` : ''}`;
};

const skipLine = (line) => !line || line.isFreebie === true || line.isBogoFree === true || line.store99 === true || !(Number(line.quantity) >= 1);

/**
 * Price the cart lines with the live offers. `offersByItemId`: Map(itemId -> offer row), already filtered to what is live now.
 * Returns { items, summary } where summary = { savings, platformFunded, restaurantFunded, lines: [...] } (all zero / empty
 * when nothing applied). An offered line carries `specialOffer: { offerId, fundedBy, label, priceBefore }`.
 *   basePriceOf(line): the price the offer is taken off (default: the line's own price)
 */
export const applyDayOffers = (lines, offersByItemId, { label = '', basePriceOf = (line) => line.price } = {}) => {
    const list = Array.isArray(lines) ? lines : [];
    const empty = { savings: 0, platformFunded: 0, restaurantFunded: 0, lines: [] };
    if (!(offersByItemId instanceof Map) || !offersByItemId.size) return { items: list, summary: empty };

    const used = new Map(); // units already given the offer, per item, so a cap is shared across sizes / add-on mixes
    const items = [];
    const summary = { ...empty, lines: [] };
    for (const line of list) {
        const offer = skipLine(line) ? null : offersByItemId.get(String(line.itemId || ''));
        if (!offer) { items.push(line); continue; }
        const charged = Number(line.price) || 0;
        const unit = offerUnitPrice(offer, basePriceOf(line));
        if (unit === null || !(unit < charged)) { items.push(line); continue; }

        const key = String(line.itemId);
        const qty = Math.floor(Number(line.quantity));
        const cap = Number(offer.maxQtyPerOrder);
        const room = Number.isFinite(cap) && cap >= 1 ? Math.max(0, Math.floor(cap) - (used.get(key) || 0)) : qty;
        const n = Math.min(qty, room);
        if (n <= 0) { items.push(line); continue; }
        used.set(key, (used.get(key) || 0) + n);

        const fundedBy = offer.fundedBy === 'restaurant' ? 'restaurant' : 'platform';
        items.push({ ...line, quantity: n, price: unit, specialOffer: { offerId: String(offer._id || offer.id || ''), fundedBy, label: label || '', priceBefore: round2(charged) } });
        if (qty > n) items.push({ ...line, quantity: qty - n });

        const unitSaving = round2(charged - unit);
        const saving = round2(unitSaving * n);
        summary.savings = round2(summary.savings + saving);
        if (fundedBy === 'platform') summary.platformFunded = round2(summary.platformFunded + saving);
        else summary.restaurantFunded = round2(summary.restaurantFunded + saving);
        summary.lines.push({ itemId: key, name: String(line.name || ''), variantName: String(line.variantName || ''), quantity: n, unitSaving, saving, fundedBy });
    }
    return { items, summary };
};

/** What the platform owes the restaurant for platform-funded offer lines on a stored order (re-derived from its lines). */
export const platformSubsidyOfLines = (lines = []) => round2((Array.isArray(lines) ? lines : []).reduce((sum, l) => (
    l?.specialOffer?.fundedBy === 'platform' ? sum + Math.max(0, (Number(l.specialOffer.priceBefore) || 0) - (Number(l.price) || 0)) * (Number(l.quantity) || 0) : sum
), 0));
