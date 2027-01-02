import mongoose from 'mongoose';
import { ApiError } from '../../platform/errors/ApiError.js';
import { settings } from '../settings/resolver.js';
import { toPaise, fromPaise } from '../ledger/ledger.js';
import { fyOf, fyLabel } from './fiscal.js';
import { sellerSaleOf } from './orderMoney.js';
import { findSeller } from './verticals.js';

/**
 * TDS (tax deducted at source) on what sellers sell through the platform.
 *
 * WHAT IT IS CHARGED ON. The seller's gross sale: before commission, without GST (orderMoney.sellerSaleOf). Every settled order writes
 * one `sale` row here, and a completed return writes one negative `return` row.
 *
 * WHEN IT IS TAKEN. When the seller is paid: a withdrawal request picks up every row not yet accounted for, and the TDS on them comes
 * off that withdrawal. The wallet gives the full amount; the bank transfer is the amount less TDS. A rejected withdrawal lets its rows go
 * again. So no sale is ever deducted twice or missed, however the seller splits their withdrawals.
 *
 * RATES are settings (finance.tdsRate, finance.tdsRateNoPan). A seller whose declaration for that financial year was approved has
 * nothing deducted on that year's sales.
 */
const { ObjectId } = mongoose.Schema.Types;
const oid = (v) => new mongoose.Types.ObjectId(String(v));

const entrySchema = new mongoose.Schema(
    {
        key: { type: String, required: true, unique: true }, // sale:<order id> | return:<return id>
        kind: { type: String, enum: ['sale', 'return'], required: true },
        vertical: { type: String, required: true },
        ownerId: { type: ObjectId, required: true },
        orderId: { type: ObjectId, required: true, index: true },
        orderNumber: { type: String, default: '' },
        fy: { type: String, required: true },
        at: { type: Date, required: true },
        grossPaise: { type: Number, required: true, validate: Number.isSafeInteger }, // negative for a return
        payoutId: { type: ObjectId, default: null, index: true },
        ratePercent: { type: Number, default: null },
        reason: { type: String, enum: ['', 'rate', 'no_pan', 'declaration', 'off'], default: '' },
        tdsPaise: { type: Number, default: 0, validate: Number.isSafeInteger },
    },
    { collection: 'finance_tds_entries', timestamps: true },
);
entrySchema.index({ ownerId: 1, payoutId: 1, at: 1 });
export const TdsEntry = mongoose.models.TdsEntry || mongoose.model('TdsEntry', entrySchema);

export const DECLARATION_STATUS = Object.freeze({ PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected' });
const declarationSchema = new mongoose.Schema(
    {
        ownerId: { type: ObjectId, required: true },
        vertical: { type: String, required: true },
        fy: { type: String, required: true },
        pan: { type: String, default: '' }, // copied when sent: an approved declaration covers every outlet on the same PAN
        documentFile: { type: String, required: true }, // private storage key
        status: { type: String, enum: Object.values(DECLARATION_STATUS), default: 'pending', index: true },
        uploadedBy: { type: String, enum: ['seller', 'admin'], default: 'seller' },
        rejectionReason: { type: String, default: '' },
        sentAt: { type: Date, default: null }, // updatedAt moves when the admin decides, so the day it was sent is kept apart
        reviewedAt: { type: Date, default: null },
        reviewedBy: { type: String, default: '' },
    },
    { collection: 'finance_tds_declarations', timestamps: true },
);
declarationSchema.index({ ownerId: 1, fy: 1 }, { unique: true }); // one per seller per year: sending again replaces it
declarationSchema.index({ pan: 1, fy: 1, status: 1 });
export const TdsDeclaration = mongoose.models.TdsDeclaration || mongoose.model('TdsDeclaration', declarationSchema);

export const isPan = (v) => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(v || '').trim().toUpperCase());
const cleanPan = (v) => (isPan(v) ? String(v).trim().toUpperCase() : '');

const insertOnce = async (doc) => {
    try { await TdsEntry.create(doc); } catch (err) { if (err?.code !== 11000) throw err; }
};

/** Called when an order is settled. A second call for the same order does nothing. */
export const recordSale = async ({ vertical, order, at }) => {
    const grossPaise = toPaise(sellerSaleOf(order));
    if (grossPaise <= 0) return;
    await insertOnce({ key: `sale:${order._id}`, kind: 'sale', vertical, ownerId: order.restaurantId, orderId: order._id, orderNumber: order.order_id || '', fy: fyOf(at), at, grossPaise });
};

/** Called when a return is refunded: that part of the sale did not stand. `share` is the returned part of the items (0 to 1). */
export const recordReturn = async ({ vertical, order, returnId, share, at }) => {
    const sale = await TdsEntry.findOne({ key: `sale:${order._id}` }).lean();
    if (!sale) return; // sold before TDS was tracked
    const packagingFree = sellerSaleOf({ ...order, pricing: { ...order.pricing, packagingMode: '' } });
    const grossPaise = -Math.min(sale.grossPaise, toPaise(packagingFree * Math.min(1, Math.max(0, share))));
    if (grossPaise === 0) return;
    await insertOnce({ key: `return:${returnId}`, kind: 'return', vertical, ownerId: order.restaurantId, orderId: order._id, orderNumber: order.order_id || '', fy: fyOf(at), at, grossPaise });
};

/** How this seller is taxed: `rateFor(fy)` gives { ratePercent, reason }. */
const termsOf = async (ownerId) => {
    const [found, rows] = await Promise.all([findSeller(ownerId), settings.getMany(['finance.tdsEnabled', 'finance.tdsRate', 'finance.tdsRateNoPan'], {})]);
    const pan = cleanPan(found?.seller?.panNumber);
    const approved = await TdsDeclaration.find({ status: 'approved', $or: [{ ownerId: oid(ownerId) }, ...(pan ? [{ pan }] : [])] }).select('fy').lean();
    const years = new Set(approved.map((d) => d.fy));
    const rateFor = (fy) => {
        if (rows['finance.tdsEnabled'].value === false) return { ratePercent: 0, reason: 'off' };
        if (years.has(fy)) return { ratePercent: 0, reason: 'declaration' };
        return pan ? { ratePercent: Number(rows['finance.tdsRate'].value), reason: 'rate' } : { ratePercent: Number(rows['finance.tdsRateNoPan'].value), reason: 'no_pan' };
    };
    return { pan, rateFor, seller: found?.seller || null };
};

const priced = (rows, rateFor) => rows.map((e) => {
    const { ratePercent, reason } = rateFor(e.fy);
    return { ...e, ratePercent, reason, tdsPaise: Math.round((e.grossPaise * ratePercent) / 100) || 0 };
});
const total = (rows) => rows.reduce((a, e) => a + e.tdsPaise, 0);

/** Which waiting rows a payout of `amountPaise` accounts for: all of them, unless they would leave nothing to pay or make TDS negative. */
export const pickRows = (rows, amountPaise = Infinity) => {
    const picked = [...rows].sort((a, b) => new Date(a.at) - new Date(b.at));
    const dropLast = (kind) => { const i = picked.map((e) => e.kind === kind && e.tdsPaise !== 0).lastIndexOf(true); if (i < 0) return false; picked.splice(i, 1); return true; };
    while (total(picked) >= amountPaise && dropLast('sale'));
    while (total(picked) < 0 && dropLast('return')); // more came back than was sold: the rest waits for the next payout
    return picked;
};

/** What the next withdrawal would have deducted. */
export const tdsPreview = async (ownerId) => {
    const terms = await termsOf(ownerId);
    const rows = pickRows(priced(await TdsEntry.find({ ownerId: oid(ownerId), payoutId: null }).lean(), terms.rateFor));
    const now = terms.rateFor(fyOf(new Date()));
    return { duePaise: total(rows), grossPaise: rows.reduce((a, e) => a + e.grossPaise, 0), orders: rows.filter((e) => e.kind === 'sale').length, ratePercent: now.ratePercent, reason: now.reason, hasPan: Boolean(terms.pan) };
};

/** Refuses a withdrawal too small to carry the TDS that must come off it. */
export const assertCoversTds = async (ownerId, amountPaise) => {
    const { duePaise } = await tdsPreview(ownerId);
    if (duePaise > 0 && amountPaise <= duePaise) {
        throw ApiError.badRequest(`TDS of ₹${fromPaise(duePaise).toFixed(2)} is due on your sales. Withdraw more than that.`, { code: 'BELOW_TDS', details: { tdsPaise: duePaise } });
    }
};

/** Ties the waiting rows to a payout and gives the TDS to take from it. Safe to run again for the same payout. */
export const claimTds = async ({ payoutId, ownerId, amountPaise }) => {
    if (!(await TdsEntry.exists({ payoutId }))) {
        const { rateFor } = await termsOf(ownerId);
        const rows = pickRows(priced(await TdsEntry.find({ ownerId: oid(ownerId), payoutId: null }).lean(), rateFor), amountPaise);
        if (rows.length) {
            await TdsEntry.bulkWrite(rows.map((e) => ({
                updateOne: { filter: { _id: e._id, payoutId: null }, update: { $set: { payoutId, ratePercent: e.ratePercent, reason: e.reason, tdsPaise: e.tdsPaise } } },
            })));
        }
    }
    const mine = await TdsEntry.find({ payoutId }).select('tdsPaise grossPaise').lean();
    return { tdsPaise: Math.max(0, total(mine)), tdsGrossPaise: mine.reduce((a, e) => a + e.grossPaise, 0) };
};

/** The payout did not happen: its rows wait for the next one. */
export const releaseTds = (payoutId) => TdsEntry.updateMany({ payoutId }, { $set: { payoutId: null, ratePercent: null, reason: '', tdsPaise: 0 } });

// ---------------------------------------------------------------------------------------------------- declarations
/**
 * The seller's request not to have TDS deducted for a financial year. A new one replaces a waiting or turned-down one; an approved one
 * stays (the admin can turn it down first). An upload by the admin is approved at once: they are holding the paper.
 */
export const submitDeclaration = async ({ ownerId, documentFile, by, reviewer = '', now = new Date() }) => {
    const found = await findSeller(ownerId);
    if (!found) throw ApiError.notFound('Seller not found');
    const fy = fyOf(now);
    const pan = cleanPan(found.seller.panNumber);
    if (!pan) throw ApiError.badRequest('Add a valid PAN number first: a declaration cannot be used without one.', { code: 'PAN_REQUIRED' });
    const approved = by === 'admin';
    const set = {
        vertical: found.vertical.key, pan, documentFile, uploadedBy: by, rejectionReason: '', sentAt: now,
        status: approved ? 'approved' : 'pending', reviewedAt: approved ? now : null, reviewedBy: approved ? reviewer : '',
    };
    try {
        return await TdsDeclaration.findOneAndUpdate({ ownerId: oid(ownerId), fy, ...(approved ? {} : { status: { $ne: 'approved' } }) }, { $set: set }, { new: true, upsert: true, setDefaultsOnInsert: true }).lean();
    } catch (err) {
        if (err?.code === 11000) throw ApiError.conflict(`Your declaration for ${fyLabel(fy)} is already approved.`, { code: 'ALREADY_APPROVED' });
        throw err;
    }
};

export const decideDeclaration = async (id, { approve, reason = '', by = '' }) => {
    if (!approve && !String(reason).trim()) throw ApiError.badRequest('Give a reason for turning it down');
    const doc = await TdsDeclaration.findOneAndUpdate(
        { _id: id, status: approve ? 'pending' : { $in: ['pending', 'approved'] } },
        { $set: { status: approve ? 'approved' : 'rejected', rejectionReason: approve ? '' : String(reason).trim().slice(0, 500), reviewedAt: new Date(), reviewedBy: by } },
        { new: true },
    ).lean();
    if (doc) return doc;
    if (!(await TdsDeclaration.exists({ _id: id }))) throw ApiError.notFound('Declaration not found');
    throw ApiError.conflict('This declaration was already decided. Refresh the page.');
};
