import mongoose from 'mongoose';
import { logger } from '../../../../platform/logger/logger.js';
import { applyDayOffers, describeDays, describeOffer, isOfferOn, isSectionLive, normalizeDays, offerUnitPrice, sectionWindow } from '../../../../core/promotions/dayOffers.js';
import { QCDayOffer, QCDayOfferSection } from './offers.models.js';

/**
 * Quick Commerce's day offers ("Sunday Bazaar"): the admin's section of products at a special price on chosen days. Rules in
 * core/promotions/dayOffers.js; this file reads the section and the rows and hands the live ones to the quote, the product
 * feeds and the admin page.
 */
export const DEFAULT_SECTION = Object.freeze({ title: 'Sunday Bazaar', description: '', days: [0], isActive: true });

/** The section, every field filled in (the defaults until an admin saves it). */
export const readDayOfferSection = async ({ Section = QCDayOfferSection } = {}) => {
    const d = await Section.findOne({ key: 'default' }).lean();
    return {
        title: d?.title || DEFAULT_SECTION.title,
        description: d?.description || '',
        days: normalizeDays(d?.days ?? DEFAULT_SECTION.days),
        isActive: d ? d.isActive !== false : DEFAULT_SECTION.isActive,
    };
};

export const writeDayOfferSection = async (patch, { Section = QCDayOfferSection } = {}) => {
    const set = {};
    if (patch.title !== undefined) set.title = String(patch.title).trim().slice(0, 60) || DEFAULT_SECTION.title;
    if (patch.description !== undefined) set.description = String(patch.description).trim().slice(0, 200);
    if (patch.days !== undefined) set.days = normalizeDays(patch.days);
    if (patch.isActive !== undefined) set.isActive = patch.isActive === true;
    await Section.updateOne({ key: 'default' }, { $set: set, $setOnInsert: { key: 'default' } }, { upsert: true });
    return readDayOfferSection({ Section });
};

/** The section as the customer app shows it: words for the days and when it runs. */
export const describeSection = (section, at = new Date()) => {
    const w = sectionWindow(section, at);
    return {
        title: section.title, description: section.description, days: section.days, daysLabel: describeDays(section.days),
        active: section.isActive !== false, live: Boolean(w?.live), startsAt: w?.startsAt || null, endsAt: w?.endsAt || null,
    };
};

const oids = (ids) => [...new Set((ids || []).map(String))].filter((v) => mongoose.Types.ObjectId.isValid(v)).map((v) => new mongoose.Types.ObjectId(v));

/**
 * The offers live NOW, as Map(itemId -> row): empty when the section is off or today is not one of its days.
 *   restaurantIds / itemIds narrow the read (a cart reads only its own store's rows).
 */
export const liveDayOffers = async ({ at = new Date(), restaurantIds, itemIds } = {}, { Offer = QCDayOffer, Section = QCDayOfferSection } = {}) => {
    const section = await readDayOfferSection({ Section });
    if (!isSectionLive(section, at)) return { section, offers: new Map() };
    const filter = { isActive: true };
    if (restaurantIds) filter.restaurantId = { $in: oids(restaurantIds) };
    if (itemIds) filter.itemId = { $in: oids(itemIds) };
    const rows = await Offer.find(filter).sort({ sortOrder: 1, createdAt: -1 }).lean();
    return { section, offers: new Map(rows.filter((o) => isOfferOn(o, at)).map((o) => [String(o.itemId), o])) };
};

/**
 * Price a cart's lines with the live offers of its restaurant (after buy-one-get-one, before the subtotal). Never throws: an
 * offer problem must not stop a customer ordering, it only means no offer price.
 */
export const applyLiveDayOffers = async (restaurantId, lines, at = new Date(), opts = {}) => {
    try {
        const { section, offers } = await liveDayOffers({ at, restaurantIds: [restaurantId], itemIds: (lines || []).map((l) => l?.itemId) });
        if (!offers.size) return { items: lines, summary: null };
        const { items, summary } = applyDayOffers(lines, offers, { label: section.title, ...opts });
        return { items, summary: summary.savings > 0 ? { title: section.title, ...summary } : null };
    } catch (err) {
        logger.error(`day offers could not be applied for ${restaurantId}: ${err?.message || err}`);
        return { items: lines, summary: null };
    }
};

/** The price an offer is taken off for a product: its own price, or its cheapest size when it is sold by sizes. */
export const basePriceOf = (item) => {
    const sizes = item?.variantsEnabled === false ? [] : (item?.variants || []).map((v) => Number(v.price)).filter((p) => Number.isFinite(p) && p > 0);
    return sizes.length ? Math.min(...sizes) : Number(item?.price) || 0;
};

/**
 * What a product card shows for its live offer: { price, normalPrice, label, title, maxQtyPerOrder, fromPrice } or null. Who pays is never
 * shown to customers. `fromPrice` is true for a product sold by sizes (the offer price of its cheapest size; every size gets the offer).
 */
export const dayOfferBadge = (offer, item, section) => {
    if (!offer || !item) return null;
    const base = basePriceOf(item);
    const price = offerUnitPrice(offer, base);
    if (price === null) return null;
    const fromPrice = item.variantsEnabled !== false && (item.variants || []).length > 0;
    return { price, normalPrice: base, label: describeOffer(offer), title: section?.title || '', maxQtyPerOrder: offer.maxQtyPerOrder ?? null, fromPrice };
};
