import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../../../platform/http/asyncHandler.js';
import { ApiError } from '../../../../platform/errors/ApiError.js';
import { need } from '../../../../core/identity/adminGuard.js';
import { recordAudit } from '../../../../core/audit/audit.js';
import { describeDays, describeOffer, isOfferOn, offerUnitPrice, MAX_OFFER_UNITS } from '../../../../core/promotions/dayOffers.js';
import { QCDayOffer } from '../offers/offers.models.js';
import { basePriceOf, readDayOfferSection, writeDayOfferSection } from '../offers/dayOffers.service.js';
import { QCItem } from '../menu/food.model.js';
import { QCSeller } from '../restaurants/restaurant.model.js';
import { ok, parse, oid, isId, qs, searchRe } from './lib/kit.js';

/**
 * Day offers ("Sunday Bazaar"), the admin's section: which days it runs, its title, and which product is on it at what discount
 * and who pays. Paths say "day-deals", never "offers": ad blockers kill requests whose path contains "offers" (see offers.admin.routes.js).
 *   GET    /day-deals                 { section, offers }
 *   PUT    /day-deals/section         { title?, description?, days?, isActive? }
 *   GET    /day-deals/items?search=&restaurantId=   products to pick from (approved, switched on), each with `onOffer`
 *   POST   /day-deals                 { itemId, discountType, discountValue, maxDiscount?, fundedBy, maxQtyPerOrder?, startDate?, endDate?, isActive?, sortOrder? }
 *   PATCH  /day-deals/:id             any of the above but itemId
 *   DELETE /day-deals/:id
 */
const money = (max) => z.coerce.number().finite().min(0).max(max);
const offerFields = {
    discountType: z.enum(['percentage', 'flat']),
    discountValue: z.coerce.number().finite().gt(0).max(100000),
    maxDiscount: money(100000).nullable().optional(),
    fundedBy: z.enum(['platform', 'restaurant']),
    maxQtyPerOrder: z.coerce.number().int().min(1).max(MAX_OFFER_UNITS).nullable().optional(),
    startDate: z.coerce.date().nullable().optional(),
    endDate: z.coerce.date().nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
};
const checkOffer = (b, ctx) => {
    if (b.discountType === 'percentage' && b.discountValue >= 100) ctx.addIssue({ code: 'custom', path: ['discountValue'], message: 'A percentage must be less than 100' });
    if (b.startDate && b.endDate && b.endDate <= b.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'The end date must be after the start date' });
};
const createBody = z.object({ itemId: z.string().refine(isId, 'Pick a product'), ...offerFields }).superRefine(checkOffer);
const patchBody = z.object(Object.fromEntries(Object.entries(offerFields).map(([k, v]) => [k, v.optional()]))).superRefine(checkOffer);
const sectionBody = z.object({
    title: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(200).optional(),
    days: z.array(z.coerce.number().int().min(0).max(6)).min(1).max(7).optional(),
    isActive: z.boolean().optional(),
});

export const createDayOffersAdminRouter = ({ Offer = QCDayOffer, Item = QCItem, Restaurant = QCSeller } = {}) => {
    const r = express.Router();
    const PATH = '/day-deals';

    const names = async (ids) => new Map((await Restaurant.find({ _id: { $in: ids } }).select('restaurantName').lean()).map((x) => [String(x._id), x.restaurantName || '']));
    const present = (o, item, restaurantName) => {
        const base = basePriceOf(item);
        const price = offerUnitPrice(o, base);
        return {
            id: String(o._id), itemId: String(o.itemId), restaurantId: String(o.restaurantId), restaurantName,
            itemName: item?.name || '(product removed)', image: item?.image || '', price: base, offerPrice: price, label: describeOffer(o),
            hasSizes: item?.variantsEnabled !== false && (item?.variants || []).length > 0,
            // why a row would sell nothing: the product is gone or switched off, or the discount takes the whole price
            problem: !item ? 'item_missing' : (item.approvalStatus !== 'approved' || item.isActive === false) ? 'item_unlisted' : price === null ? 'discount_too_big' : null,
            discountType: o.discountType, discountValue: o.discountValue, maxDiscount: o.maxDiscount ?? null, fundedBy: o.fundedBy,
            maxQtyPerOrder: o.maxQtyPerOrder ?? null, startDate: o.startDate || null, endDate: o.endDate || null,
            isActive: o.isActive !== false, runningNow: isOfferOn(o), sortOrder: o.sortOrder || 0, updatedAt: o.updatedAt,
        };
    };
    const load = async (id) => {
        if (!isId(id)) throw ApiError.badRequest('Invalid id');
        const o = await Offer.findById(oid(id)).lean();
        if (!o) throw ApiError.notFound('Offer not found');
        return o;
    };
    const presentOne = async (o) => {
        const item = await Item.findById(o.itemId).select('name image price variants variantsEnabled approvalStatus isActive').lean();
        return present(o, item, (await names([o.restaurantId])).get(String(o.restaurantId)) || '');
    };
    // An offer that would sell the product for nothing (a flat cut bigger than its price) is refused when saved.
    const assertSells = (o, item) => {
        if (offerUnitPrice(o, basePriceOf(item)) === null) throw ApiError.badRequest('This discount takes the whole price of the product. Choose a smaller one.', { code: 'DISCOUNT_TOO_BIG' });
    };

    r.get(PATH, need('promotions'), asyncHandler(async (_req, res) => {
        const [section, rows] = await Promise.all([readDayOfferSection(), Offer.find({}).sort({ sortOrder: 1, createdAt: -1 }).limit(1000).lean()]);
        const items = new Map((await Item.find({ _id: { $in: rows.map((o) => o.itemId) } }).select('name image price variants variantsEnabled approvalStatus isActive').lean()).map((i) => [String(i._id), i]));
        const rn = await names(rows.map((o) => o.restaurantId));
        ok(res, { section: { ...section, daysLabel: describeDays(section.days) }, offers: rows.map((o) => present(o, items.get(String(o.itemId)), rn.get(String(o.restaurantId)) || '')) });
    }));

    r.put(`${PATH}/section`, need('promotions', 'write'), asyncHandler(async (req, res) => {
        const b = parse(sectionBody, req.body);
        if (!Object.keys(b).length) throw ApiError.badRequest('Nothing to update');
        const before = await readDayOfferSection();
        const section = await writeDayOfferSection(b);
        await recordAudit(req, 'dayOffers.section', { entity: 'settings', entityId: 'day-offers', before, after: section });
        ok(res, { section: { ...section, daysLabel: describeDays(section.days) } }, 'Saved');
    }));

    r.get(`${PATH}/items`, need('promotions'), asyncHandler(async (req, res) => {
        const filter = { approvalStatus: 'approved', isActive: { $ne: false } };
        const search = searchRe(qs(req.query, 'search', 60));
        const rid = qs(req.query, 'restaurantId', 24);
        if (isId(rid)) filter.restaurantId = oid(rid);
        if (search) {
            const byName = (await Restaurant.find({ restaurantName: search }).select('_id').limit(50).lean()).map((x) => x._id);
            filter.$or = [{ name: search }, { categoryName: search }, ...(byName.length ? [{ restaurantId: { $in: byName } }] : [])];
        }
        const rows = await Item.find(filter).select('name image price variants variantsEnabled restaurantId categoryName').sort({ name: 1 }).limit(40).lean();
        const [rn, taken] = await Promise.all([names(rows.map((i) => i.restaurantId)), Offer.find({ itemId: { $in: rows.map((i) => i._id) } }).select('itemId').lean()]);
        const on = new Set(taken.map((t) => String(t.itemId)));
        ok(res, {
            items: rows.map((i) => ({
                id: String(i._id), name: i.name, image: i.image || '', price: basePriceOf(i), hasSizes: i.variantsEnabled !== false && (i.variants || []).length > 0,
                categoryName: i.categoryName || '', restaurantId: String(i.restaurantId), restaurantName: rn.get(String(i.restaurantId)) || '', onOffer: on.has(String(i._id)),
            })),
        });
    }));

    r.post(PATH, need('promotions', 'write'), asyncHandler(async (req, res) => {
        const b = parse(createBody, req.body);
        const item = await Item.findById(oid(b.itemId)).select('name image price variants variantsEnabled restaurantId approvalStatus isActive').lean();
        if (!item || item.approvalStatus !== 'approved' || item.isActive === false) throw ApiError.badRequest('This product is not on sale. Pick a listed product.', { code: 'ITEM_UNLISTED' });
        if (b.discountType === 'flat') b.maxDiscount = null;
        assertSells(b, item);
        let doc;
        try {
            doc = await Offer.create({ ...b, itemId: item._id, restaurantId: item.restaurantId });
        } catch (err) {
            if (err?.code === 11000) throw ApiError.conflict('This product already has an offer. Edit that one instead.', { code: 'ALREADY_ON_OFFER' });
            throw err;
        }
        await recordAudit(req, 'dayOffers.create', { entity: 'dayOffer', entityId: String(doc._id), after: b });
        ok(res, { offer: await presentOne(doc.toObject()) }, 'Added', 201);
    }));

    r.patch(`${PATH}/:id`, need('promotions', 'write'), asyncHandler(async (req, res) => {
        const before = await load(req.params.id);
        const b = parse(patchBody, req.body);
        if (!Object.keys(b).length) throw ApiError.badRequest('Nothing to update');
        const next = { ...before, ...b };
        if (next.discountType === 'flat') { next.maxDiscount = null; b.maxDiscount = null; }
        if (next.discountType === 'percentage' && next.discountValue >= 100) throw ApiError.badRequest('discountValue: A percentage must be less than 100');
        if (next.startDate && next.endDate && new Date(next.endDate) <= new Date(next.startDate)) throw ApiError.badRequest('endDate: The end date must be after the start date');
        if (b.discountType !== undefined || b.discountValue !== undefined || b.maxDiscount !== undefined) {
            assertSells(next, await Item.findById(before.itemId).select('price variants variantsEnabled').lean());
        }
        await Offer.updateOne({ _id: before._id }, { $set: b });
        await recordAudit(req, 'dayOffers.update', { entity: 'dayOffer', entityId: String(before._id), before, after: b });
        ok(res, { offer: await presentOne(await Offer.findById(before._id).lean()) }, 'Saved');
    }));

    r.delete(`${PATH}/:id`, need('promotions', 'write'), asyncHandler(async (req, res) => {
        const before = await load(req.params.id);
        await Offer.deleteOne({ _id: before._id });
        await recordAudit(req, 'dayOffers.delete', { entity: 'dayOffer', entityId: String(before._id), before });
        ok(res, { id: String(before._id) }, 'Removed');
    }));

    return r;
};
