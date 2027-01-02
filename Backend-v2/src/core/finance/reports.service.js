import mongoose from 'mongoose';
import { ApiError } from '../../platform/errors/ApiError.js';
import { round2 } from '../pricing/money.js';
import { LedgerEntry, fromPaise } from '../ledger/ledger.js';
import { PayoutRequest } from '../wallet/payout.js';
import { FinanceBill } from './bills.js';
import { FinanceExpense, EXPENSE_CATEGORIES } from './expenses.js';
import { TdsEntry, TdsDeclaration } from './tds.js';
import { financeVerticals, findSeller, SELLER_FIELDS } from './verticals.js';
import { gstLinesOf, profitLinesOf, sellerSaleOf } from './orderMoney.js';
import { istDay, isDay, fyOf, fyLabel, fyRange, bucketOf, rangeOf, daysBetween } from './fiscal.js';

/**
 * The finance reports: bills, GST, TDS, one order's whole money, and profit and loss. Read only. Food and Grocery together, or one.
 *
 * An order counts on the day its money was settled (delivered and paid: the day its bill was issued), in Indian time. Every figure is
 * read from what was stored when the order was placed and settled, never recalculated at today's rates.
 */
const ORDER_FIELDS = 'order_id orderStatus customerName restaurantId pricing payment.method payment.status payment.refund.amount billNo settledAt createdAt platformProfit riderTotalPayout';
const MAX_ROW_DAYS = 366;
const add = (into, row, keys) => { for (const k of keys) into[k] = round2((into[k] || 0) + (Number(row[k]) || 0)); };
const zero = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
const oid = (v) => new mongoose.Types.ObjectId(String(v));

/** from / to as Indian days (default: this month so far). */
export const periodOf = (q = {}, { now = new Date(), maxDays = MAX_ROW_DAYS, defaultFrom } = {}) => {
    const today = istDay(now);
    const from = q.from ? String(q.from) : defaultFrom || `${today.slice(0, 8)}01`;
    const to = q.to ? String(q.to) : today;
    if (!isDay(from) || !isDay(to)) throw ApiError.badRequest('Dates must look like 2026-12-31');
    if (from > to) throw ApiError.badRequest('The start date must not be after the end date');
    if (daysBetween(from, to) > maxDays) throw ApiError.badRequest(maxDays === MAX_ROW_DAYS ? 'Choose a period of at most one year' : 'Choose a shorter period');
    return { from, to };
};
export const verticalsOf = (key) => {
    if (!key || key === 'all') return financeVerticals();
    const list = financeVerticals(String(key));
    if (!list.length) throw ApiError.badRequest('Unknown service');
    return list;
};

const sellersOf = async (v, ids) => new Map((await v.Seller.find({ _id: { $in: [...new Set(ids.filter(Boolean).map(String))] } }).select(SELLER_FIELDS).lean()).map((s) => [String(s._id), s]));
const nameOf = (s) => (s ? [s.restaurantName, s.outletName].filter(Boolean).join(' - ') : '');

/** Settled orders of a period, with their seller. */
const settledOrders = async (v, { from, to }, fields = ORDER_FIELDS) => {
    const orders = await v.Order.find({ settledAt: rangeOf(from, to) }).select(fields).sort({ settledAt: 1 }).lean();
    const sellers = await sellersOf(v, orders.map((o) => o.restaurantId));
    return orders.map((order) => ({ order, seller: sellers.get(String(order.restaurantId)) || null }));
};

/** Refunded returns of a period, with the tax and sale that went back. */
const refundedReturns = async (v, { from, to }) => {
    if (!v.Returns) return [];
    const rows = await v.Returns.find({ status: 'refunded', refundedAt: rangeOf(from, to) }).select('orderId orderNumber returnNumber restaurantId items refundedAt money').lean();
    if (!rows.length) return [];
    const orders = new Map((await v.Order.find({ _id: { $in: rows.map((r) => r.orderId) } }).select(`${ORDER_FIELDS} items`).lean()).map((o) => [String(o._id), o]));
    const sellers = await sellersOf(v, rows.map((r) => r.restaurantId));
    return rows.filter((r) => orders.has(String(r.orderId))).map((r) => {
        const order = orders.get(String(r.orderId));
        const m = v.returnMoney(order, r.items);
        const p = order.pricing || {};
        const share = Number(p.subtotal) > 0 ? Math.min(1, m.itemsValue / Number(p.subtotal)) : 0;
        const itemShareOfTax = Number(p.bill?.gstOnTopOfPackaging) || 0;
        return { ret: r, order, seller: sellers.get(String(r.restaurantId)) || null, taxable: round2((Number(p.commissionableAmount ?? p.subtotal) || 0) * share), gst: round2(Math.max(0, (Number(p.tax) || 0) - itemShareOfTax) * share) };
    });
};

// ================================================================================================= bills
export const billsReport = async (q = {}) => {
    const period = periodOf(q);
    const keys = verticalsOf(q.service).map((v) => v.key);
    const bills = await FinanceBill.find({ issuedAt: rangeOf(period.from, period.to), vertical: { $in: keys } }).sort({ fy: 1, seq: 1 }).lean();
    const sellers = new Map();
    for (const v of financeVerticals()) for (const [k, s] of await sellersOf(v, bills.filter((b) => b.vertical === v.key).map((b) => b.sellerId))) sellers.set(k, s);
    const label = Object.fromEntries(financeVerticals().map((v) => [v.key, v.label]));
    const rows = bills.map((b) => ({ id: String(b.orderId), billNo: b.billNo, date: b.issuedAt, orderNumber: b.orderNumber, service: label[b.vertical] || b.vertical, seller: nameOf(sellers.get(String(b.sellerId))), total: round2(b.total) }));
    return {
        period, rows, totals: { count: rows.length, total: round2(rows.reduce((a, r) => a + r.total, 0)) },
        columns: [['billNo', 'Bill no.'], ['date', 'Bill date', 'date'], ['orderNumber', 'Order ID'], ['service', 'Service'], ['seller', 'Seller'], ['total', 'Bill amount', 'money']],
    };
};

// ================================================================================================= GST
const GST_SUM = ['taxableItems', 'itemGst', 'platformFee', 'platformFeeGst', 'cgst', 'sgst', 'totalGst', 'apnazoGst', 'sellerGst', 'total'];
export const gstReport = async (q = {}) => {
    const period = periodOf(q);
    const rows = [];
    for (const v of verticalsOf(q.service)) {
        for (const { order: o, seller } of await settledOrders(v, period)) {
            rows.push({ id: String(o._id), type: 'Sale', billNo: o.billNo || '', date: o.settledAt, orderNumber: o.order_id, service: v.label, seller: nameOf(seller), sellerGstin: seller?.gstNumber || '', ...gstLinesOf(o) });
        }
        for (const r of await refundedReturns(v, period)) {
            const byPlatform = r.order.pricing?.itemGstPaidBy === 'platform';
            const cgst = round2(r.gst / 2);
            rows.push({
                id: String(r.order._id), type: 'Return', billNo: r.order.billNo || '', date: r.ret.refundedAt, orderNumber: r.order.order_id, service: v.label, seller: nameOf(r.seller), sellerGstin: r.seller?.gstNumber || '',
                taxableItems: -r.taxable, itemGstRate: Number(r.order.pricing?.gstRate) || 0, itemGst: -r.gst, platformFee: 0, platformFeeGstRate: 0, platformFeeGst: 0, totalGst: -r.gst, cgst: -cgst, sgst: -round2(r.gst - cgst),
                itemGstPaidBy: byPlatform ? 'platform' : 'seller', apnazoGst: byPlatform ? -r.gst : 0, sellerGst: byPlatform ? 0 : -r.gst, total: -round2(r.ret.money?.refund || 0),
            });
        }
    }
    rows.sort((a, b) => new Date(a.date) - new Date(b.date));
    const totals = { count: rows.filter((r) => r.type === 'Sale').length, ...zero(GST_SUM) };
    const byService = {};
    for (const r of rows) {
        add(totals, r, GST_SUM);
        byService[r.service] ??= { service: r.service, orders: 0, ...zero(GST_SUM) };
        if (r.type === 'Sale') byService[r.service].orders += 1;
        add(byService[r.service], r, GST_SUM);
    }
    return {
        period, rows: rows.map((r) => ({ ...r, depositedBy: r.itemGstPaidBy === 'platform' ? 'Apnazo' : 'Seller' })), totals, byService: Object.values(byService),
        columns: [
            ['type', 'Type'], ['billNo', 'Bill no.'], ['date', 'Date', 'date'], ['orderNumber', 'Order ID'], ['service', 'Service'], ['seller', 'Seller'], ['sellerGstin', 'Seller GSTIN'],
            ['taxableItems', 'Taxable value (items)', 'money'], ['itemGstRate', 'Item GST %', 'number'], ['itemGst', 'Item GST', 'money'], ['depositedBy', 'Item GST deposited by'],
            ['platformFee', 'Platform fee', 'money'], ['platformFeeGstRate', 'Fee GST %', 'number'], ['platformFeeGst', 'Platform fee GST', 'money'],
            ['cgst', 'CGST', 'money'], ['sgst', 'SGST', 'money'], ['totalGst', 'Total GST', 'money'], ['apnazoGst', 'GST Apnazo deposits', 'money'], ['sellerGst', 'GST seller deposits', 'money'], ['total', 'Bill amount', 'money'],
        ],
    };
};

// ================================================================================================= TDS
export const TDS_REASON = { rate: 'Normal rate', no_pan: 'No PAN on file', declaration: 'Declaration approved', off: 'TDS switched off' };
const PAYOUT_LABEL = { pending: 'Waiting', approved: 'Approved, not paid', processed: 'Paid' };
export const tdsReport = async (q = {}) => {
    const period = periodOf(q);
    const range = rangeOf(period.from, period.to);
    const rows = [];
    const waiting = [];
    for (const v of verticalsOf(q.service)) {
        const ids = await v.Seller.distinct('_id');
        // A paid withdrawal belongs to the day it was paid (that is when the tax was deducted); one still waiting, to the day it was asked for.
        const payouts = await PayoutRequest.find({
            ownerType: 'RESTAURANT', ownerId: { $in: ids }, debitedAt: { $ne: null },
            $or: [{ status: 'processed', processedAt: range }, { status: { $in: ['pending', 'approved'] }, createdAt: range }],
        }).sort({ createdAt: 1 }).lean();
        const sellers = await sellersOf(v, payouts.map((p) => p.ownerId));
        const entries = await TdsEntry.aggregate([
            { $match: { payoutId: { $in: payouts.map((p) => p._id) } } },
            { $group: { _id: { payout: '$payoutId', rate: '$ratePercent', reason: '$reason' }, gross: { $sum: '$grossPaise' }, tds: { $sum: '$tdsPaise' }, orders: { $sum: { $cond: [{ $eq: ['$kind', 'sale'] }, 1, 0] } } } },
        ]);
        const byPayout = new Map();
        for (const e of entries) byPayout.set(String(e._id.payout), [...(byPayout.get(String(e._id.payout)) || []), e]);
        for (const p of payouts) {
            const parts = byPayout.get(String(p._id)) || [];
            const s = sellers.get(String(p.ownerId));
            rows.push({
                id: String(p._id), sellerId: String(p.ownerId), date: p.processedAt || p.createdAt, seller: nameOf(s), pan: s?.panNumber || '', service: v.label,
                orders: parts.reduce((a, e) => a + e.orders, 0), grossSale: fromPaise(p.tdsGrossPaise || 0),
                rate: parts.map((e) => `${e._id.rate}%`).filter((x, i, l) => l.indexOf(x) === i).join(', '), reason: parts.map((e) => TDS_REASON[e._id.reason] || '').filter((x, i, l) => x && l.indexOf(x) === i).join(', '),
                payout: fromPaise(p.amountPaise), tds: fromPaise(p.tdsPaise || 0), net: fromPaise(p.amountPaise - (p.tdsPaise || 0)), status: PAYOUT_LABEL[p.status], paid: p.status === 'processed', reference: p.reference || '',
            });
        }
        // Sales whose TDS has not been taken yet: it comes off the seller's next withdrawal.
        const open = await TdsEntry.aggregate([{ $match: { payoutId: null, ownerId: { $in: ids } } }, { $group: { _id: '$ownerId', gross: { $sum: '$grossPaise' }, orders: { $sum: { $cond: [{ $eq: ['$kind', 'sale'] }, 1, 0] } } } }]);
        const openSellers = await sellersOf(v, open.map((x) => x._id));
        for (const x of open) waiting.push({ sellerId: String(x._id), seller: nameOf(openSellers.get(String(x._id))), pan: openSellers.get(String(x._id))?.panNumber || '', service: v.label, orders: x.orders, grossSale: fromPaise(x.gross) });
    }
    rows.sort((a, b) => new Date(a.date) - new Date(b.date));
    const sum = (list, k) => round2(list.reduce((a, r) => a + r[k], 0));
    const paid = rows.filter((r) => r.paid);
    const bySeller = new Map();
    for (const r of paid) {
        const s = bySeller.get(r.sellerId) || { sellerId: r.sellerId, seller: r.seller, pan: r.pan, service: r.service, payouts: 0, grossSale: 0, payout: 0, tds: 0, net: 0 };
        s.payouts += 1; add(s, r, ['grossSale', 'payout', 'tds', 'net']); bySeller.set(r.sellerId, s);
    }
    return {
        period, rows, sellers: [...bySeller.values()].sort((a, b) => b.tds - a.tds), waiting,
        totals: { count: rows.length, grossSale: sum(paid, 'grossSale'), payout: sum(paid, 'payout'), tdsDeducted: sum(paid, 'tds'), net: sum(paid, 'net'), tdsWaiting: sum(rows.filter((r) => !r.paid), 'tds') },
        columns: [
            ['date', 'Date', 'date'], ['seller', 'Seller'], ['pan', 'PAN'], ['service', 'Service'], ['orders', 'Orders covered', 'number'], ['grossSale', 'Gross sale (without GST)', 'money'], ['rate', 'TDS rate'], ['reason', 'Why this rate'],
            ['payout', 'Payout before TDS', 'money'], ['tds', 'TDS', 'money'], ['net', 'Paid to seller', 'money'], ['status', 'Payout status'], ['reference', 'Bank reference'],
        ],
    };
};

// ================================================================================================= orders
const ORDER_SUM = ['items', 'discount', 'gst', 'delivery', 'platformFee', 'total', 'sellerGot', 'riderGot', 'commission', 'gstHeld', 'platformProfit', 'refund'];
/** What each side got from a settled order; zeros until it is settled. */
const splitOf = (o) => {
    if (!o.settledAt) return { sellerGot: 0, riderGot: 0, commission: 0, gstHeld: 0, platformProfit: 0 };
    const p = o.pricing || {};
    const { profit } = profitLinesOf(o);
    const held = gstLinesOf(o).apnazoGst;
    const rider = round2(o.riderTotalPayout);
    return { sellerGot: round2(p.total - rider - held - profit), riderGot: rider, commission: round2(p.restaurantCommission), gstHeld: held, platformProfit: profit };
};
export const ordersReport = async (q = {}, { page = 1, limit = 50, all = false } = {}) => {
    const search = String(q.search || '').trim().slice(0, 60);
    const period = periodOf(q);
    const rows = [];
    for (const v of verticalsOf(q.service)) {
        const filter = { createdAt: rangeOf(period.from, period.to) };
        if (search) {
            const re = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
            const ids = await v.Seller.find({ restaurantName: re }).distinct('_id');
            delete filter.createdAt; // someone looking for one bill or order should not have to know its date
            filter.$or = [{ order_id: re }, { billNo: re }, { customerName: re }, { restaurantId: { $in: ids } }];
        }
        const orders = await v.Order.find(filter).select(ORDER_FIELDS).sort({ createdAt: -1 }).limit(search ? 500 : 200_000).lean();
        const sellers = await sellersOf(v, orders.map((o) => o.restaurantId));
        for (const o of orders) {
            const p = o.pricing || {};
            rows.push({
                id: String(o._id), date: o.createdAt, orderNumber: o.order_id, billNo: o.billNo || '', service: v.label, seller: nameOf(sellers.get(String(o.restaurantId))), customer: o.customerName || '', status: o.orderStatus,
                method: o.payment?.method || '', paymentStatus: o.payment?.status || '', items: round2(p.subtotal), discount: round2(p.discount), gst: round2((p.tax || 0) + (p.platformFeeGst || 0)),
                delivery: round2((p.deliveryFee || 0) + (p.surgeAmount || 0)), platformFee: round2(p.platformFee), total: round2(p.total), refund: round2(o.payment?.refund?.amount), ...splitOf(o),
            });
        }
    }
    rows.sort((a, b) => new Date(b.date) - new Date(a.date));
    const totals = { count: rows.length, delivered: rows.filter((r) => r.status === 'delivered').length, ...zero(ORDER_SUM) };
    for (const r of rows) if (r.status === 'delivered') add(totals, r, ORDER_SUM); // a cancelled order's bill was never earned
    return {
        period, totals, total: rows.length, page, limit, rows: all ? rows : rows.slice((page - 1) * limit, page * limit),
        columns: [
            ['date', 'Order date', 'date'], ['orderNumber', 'Order ID'], ['billNo', 'Bill no.'], ['service', 'Service'], ['seller', 'Seller'], ['customer', 'Customer'], ['status', 'Status'], ['method', 'Paid by'], ['paymentStatus', 'Payment status'],
            ['items', 'Items', 'money'], ['discount', 'Discount', 'money'], ['gst', 'GST', 'money'], ['delivery', 'Delivery', 'money'], ['platformFee', 'Platform fee', 'money'], ['total', 'Customer paid', 'money'],
            ['commission', 'Commission', 'money'], ['sellerGot', 'Seller got', 'money'], ['riderGot', 'Rider got', 'money'], ['gstHeld', 'GST held by Apnazo', 'money'], ['platformProfit', 'Apnazo earned', 'money'], ['refund', 'Refunded', 'money'],
        ],
    };
};

const ACCOUNT = { escrow: 'Customer payments held', restaurant: 'Seller wallet', rider: 'Rider wallet', platform: 'Apnazo', customer: 'Customer wallet', cod_cash: 'Cash with rider', gateway: 'Payment gateway', bank: 'Bank', gst_payable: 'GST to deposit', tds_payable: 'TDS to deposit', payout_pending: 'Payouts waiting' };
const KIND = {
    'order.payment': 'Customer paid', 'order.settlement': 'Order money split', 'order.refund': 'Refund to customer', 'order.cancellation': 'Cancellation charges', 'order.cancellation.compensation': 'Cancellation pay to seller',
    'order.cancellation.rider': 'Cancellation pay to rider', 'order.return': 'Return refunded', 'order.return.rider': 'Return pickup pay', 'customer.cashback': 'Cashback', 'rider.earning_addon': 'Rider bonus',
};
/** Everything about one order's money. `ref` is its database id, order ID or bill number. */
export const orderReport = async (ref) => {
    const text = String(ref || '').trim();
    const filter = /^[a-f\d]{24}$/i.test(text) ? { _id: oid(text) } : { $or: [{ order_id: text }, { billNo: text }] };
    let v; let o;
    for (const x of financeVerticals()) { o = await x.Order.findOne(filter).lean(); if (o) { v = x; break; } }
    if (!o) throw ApiError.notFound('Order not found');
    const p = o.pricing || {};
    const b = p.bill || {};
    const [seller, ledger, tds, bill, returns] = await Promise.all([
        v.Seller.findById(o.restaurantId).select(`${SELLER_FIELDS} addressLine1 area city`).lean(), LedgerEntry.find({ orderId: o._id }).sort({ createdAt: 1, _id: 1 }).lean(),
        TdsEntry.find({ orderId: o._id }).sort({ at: 1 }).lean(), FinanceBill.findOne({ orderId: o._id }).lean(), v.Returns ? v.Returns.find({ orderId: o._id }).select('returnNumber status refundedAt money').lean() : [],
    ]);
    const payouts = new Map((await PayoutRequest.find({ _id: { $in: tds.map((t) => t.payoutId).filter(Boolean) } }).select('status processedAt reference').lean()).map((x) => [String(x._id), x]));
    const line = (label, amount, note = '') => ({ label, amount: round2(amount), note });
    const some = (list) => list.filter((l) => l && l.amount !== 0);
    const customer = some([
        line('Items', b.netItemAmountBeforeDiscount ?? p.subtotal), line('Packaging', b.netPackagingFeeBeforeDiscount ?? p.packagingFee), line('Discount', -(b.discountOnNet ?? p.discount ?? 0), p.couponCode || ''),
        line(`GST on items${p.gstRate ? ` (${p.gstRate}%)` : ''}`, p.tax), line('Delivery fee', (p.deliveryFee || 0) + (p.surgeAmount || 0)), line('Platform fee', p.platformFee),
        line(`GST on platform fee${p.platformFeeGstRate ? ` (${p.platformFeeGstRate}%)` : ''}`, p.platformFeeGst), line('Tip for rider', p.tip), line('Round off', p.roundOff),
    ]);
    const settled = Boolean(o.settledAt);
    const split = splitOf(o);
    const gst = gstLinesOf(o);
    const { profit, lines } = profitLinesOf(o);
    const LINE_LABEL = { commission: 'Commission from seller', platformFee: 'Platform fee', deliveryCharged: 'Delivery fee collected', packaging: 'Packaging', riderPay: 'Paid to rider for delivery', couponCost: 'Coupon paid by Apnazo', dayOfferCost: 'Offer paid by Apnazo', other: 'Rounding and other' };
    const postings = new Map();
    for (const e of ledger) {
        const g = postings.get(e.postingKey) || { event: KIND[e.kind] || e.kind, at: e.createdAt, from: [], to: [] };
        (e.direction === 'debit' ? g.from : g.to).push({ account: ACCOUNT[e.account] || e.account, amount: fromPaise(e.amountPaise) });
        postings.set(e.postingKey, g);
    }
    return {
        id: String(o._id), orderNumber: o.order_id, billNo: o.billNo || '', billDate: bill?.issuedAt || null, service: v.label, status: o.orderStatus, orderedAt: o.createdAt, deliveredAt: o.deliveryState?.deliveredAt || null, settledAt: o.settledAt || null, settled,
        customer: { name: o.customerName || o.deliveryAddress?.fullName || o.deliveryAddress?.name || '', address: [o.deliveryAddress?.street, o.deliveryAddress?.city, o.deliveryAddress?.state].filter(Boolean).join(', ') },
        seller: { id: String(o.restaurantId), name: nameOf(seller), gstin: seller?.gstNumber || '', pan: seller?.panNumber || '', address: [seller?.addressLine1, seller?.area, seller?.city].filter(Boolean).join(', ') },
        items: (o.items || []).map((i) => ({ name: [i.name, i.variantName].filter(Boolean).join(' - '), quantity: i.quantity, price: round2((i.price || 0) + (i.addonsTotal || 0)), amount: round2(((i.price || 0) + (i.addonsTotal || 0)) * i.quantity) })),
        bill: { lines: customer, total: round2(p.total) },
        payment: { method: o.payment?.method || '', status: o.payment?.status || '', gatewayPaymentId: o.payment?.razorpay?.paymentId || '', refunded: round2(o.payment?.refund?.amount), refundStatus: o.payment?.refund?.status || 'none', refundId: o.payment?.refund?.refundId || '' },
        split: settled ? { ...split, total: round2(p.total) } : null,
        sellerLines: settled ? some([line('Sale without GST', sellerSaleOf(o)), line('GST given to the seller to deposit', gst.sellerGst), line('Commission', -(p.restaurantCommission || 0), p.commissionLabel || ''), line('Rounding and other', split.sellerGot - sellerSaleOf(o) - gst.sellerGst + (p.restaurantCommission || 0))]) : [],
        platformLines: settled ? some(Object.entries(lines).map(([k, amount]) => line(LINE_LABEL[k], amount))) : [], platformProfit: settled ? profit : 0,
        gst,
        tds: tds.map((t) => {
            const pay = payouts.get(String(t.payoutId));
            return { kind: t.kind, sale: fromPaise(t.grossPaise), rate: t.ratePercent, reason: TDS_REASON[t.reason] || '', tds: fromPaise(t.tdsPaise), state: !t.payoutId ? 'Will be deducted at the seller\'s next payout' : pay?.status === 'processed' ? `Deducted, paid out${pay.reference ? ` (reference ${pay.reference})` : ''}` : 'In a payout that is waiting', paidAt: pay?.processedAt || null };
        }),
        cancellation: o.cancelledAt ? { by: o.cancelledBy, reason: o.cancellationReason, at: o.cancelledAt, fee: fromPaise(o.cancellationResult?.feePaise), deliveryKept: fromPaise(o.cancellationResult?.deliveryRetainedPaise), sellerCompensation: fromPaise((o.cancellationResult?.restaurantCompensationPaise || 0) + (o.cancellationResult?.platformCompensationPaise || 0)) } : null,
        returns: returns.map((r) => ({ number: r.returnNumber, status: r.status, refund: round2(r.money?.refund), refundedAt: r.refundedAt })),
        movements: [...postings.values()],
    };
};

// ================================================================================================= profit and loss
/** Ledger events (outside the order split) that move Apnazo's own money, and the line each goes on. A credit is income, a debit a cost. */
const LEDGER_LINES = {
    'order.cancellation': 'cancellation', 'order.cancellation.compensation': 'cancellation', 'order.cancellation.rider': 'cancellation', 'order.return': 'returns', 'order.return.rider': 'returns',
    'customer.cashback': 'cashback', 'customer.topup_bonus': 'cashback', 'customer.admin_fund': 'walletGifts',
    'rider.incentive': 'riderBonus', 'rider.bonus': 'riderBonus', 'rider.earning_addon': 'riderBonus', 'rider.referral': 'referral', 'referral.customer': 'referral', 'restaurant.referral': 'referral',
};
export const PNL_LINES = [
    ['commission', 'Commission from sellers'], ['platformFee', 'Platform fee (without GST)'], ['deliveryCharged', 'Delivery fee collected'], ['packaging', 'Packaging collected'], ['cancellation', 'Cancellation charges, less compensation paid'],
    ['riderPay', 'Paid to riders for deliveries'], ['couponCost', 'Coupons paid by Apnazo'], ['dayOfferCost', 'Special offers paid by Apnazo'], ['cashback', 'Cashback and wallet bonus'], ['walletGifts', 'Wallet money given by admin'],
    ['riderBonus', 'Rider bonus and incentives'], ['referral', 'Referral rewards'], ['refunds', 'Refunds after delivery'], ['returns', 'Returns'], ['other', 'Rounding and other'],
];
const LINE_KEYS = PNL_LINES.map(([k]) => k);

const listBuckets = (by, { from, to }) => {
    if (by === 'year') { const out = []; for (let y = Number(`20${fyOf(rangeOf(from, from).$gte).slice(0, 2)}`); y <= Number(`20${fyOf(rangeOf(to, to).$gte).slice(0, 2)}`); y += 1) out.push(`${String(y % 100).padStart(2, '0')}${String((y + 1) % 100).padStart(2, '0')}`); return out; }
    const out = [];
    const end = by === 'month' ? to.slice(0, 7) : to;
    for (let d = by === 'month' ? `${from.slice(0, 7)}-01` : from; (by === 'month' ? d.slice(0, 7) : d) <= end;) {
        out.push(by === 'month' ? d.slice(0, 7) : d);
        const next = new Date(`${d}T00:00:00Z`);
        if (by === 'month') next.setUTCMonth(next.getUTCMonth() + 1); else next.setUTCDate(next.getUTCDate() + 1);
        d = next.toISOString().slice(0, 10);
    }
    return out;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const bucketLabel = (by, k) => (by === 'year' ? fyLabel(k) : by === 'month' ? `${MONTHS[Number(k.slice(5)) - 1]} ${k.slice(0, 4)}` : `${Number(k.slice(8))} ${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`);

/**
 * Profit and loss per day, month or financial year. With one service chosen, costs that belong to no order (office expenses, bonuses,
 * referral rewards) are left out: they are the whole company's.
 */
export const pnlReport = async (q = {}, { now = new Date() } = {}) => {
    const by = ['day', 'month', 'year'].includes(q.by) ? q.by : 'day';
    const thisFy = fyRange(fyOf(now));
    const period = periodOf(q, { now, maxDays: by === 'day' ? MAX_ROW_DAYS : 3700, defaultFrom: by === 'day' ? undefined : thisFy.from });
    const vs = verticalsOf(q.service);
    const wholeCompany = vs.length === financeVerticals().length;
    const range = rangeOf(period.from, period.to);
    const buckets = new Map(listBuckets(by, period).map((k) => [k, { key: k, label: bucketLabel(by, k), orders: 0, sales: 0, ...zero(LINE_KEYS), expenses: 0 }]));
    const put = (at, key, amount) => { const b = buckets.get(bucketOf(at, by)); if (b) b[key] = round2(b[key] + amount); };

    for (const v of vs) {
        const cursor = v.Order.find({ settledAt: range }).select('pricing platformProfit riderTotalPayout settledAt').lean().cursor();
        for await (const o of cursor) {
            const b = buckets.get(bucketOf(o.settledAt, by));
            if (!b) continue;
            b.orders += 1; b.sales = round2(b.sales + (o.pricing?.total || 0));
            add(b, profitLinesOf(o).lines, ['commission', 'platformFee', 'deliveryCharged', 'packaging', 'riderPay', 'couponCost', 'dayOfferCost', 'other']);
        }
    }

    const entries = await LedgerEntry.find({ $or: [{ account: 'platform', kind: { $in: Object.keys(LEDGER_LINES) } }, { account: 'escrow', kind: 'order.refund', direction: 'debit' }], createdAt: range }).select('kind direction amountPaise orderId createdAt').lean();
    const orderIds = [...new Set(entries.filter((e) => e.orderId).map((e) => String(e.orderId)))];
    const settledAtOf = new Map(); // orders of the chosen services only
    for (const v of vs) for (let i = 0; i < orderIds.length; i += 5000) for (const o of await v.Order.find({ _id: { $in: orderIds.slice(i, i + 5000) } }).select('settledAt').lean()) settledAtOf.set(String(o._id), o.settledAt || null);
    for (const e of entries) {
        const known = e.orderId ? settledAtOf.has(String(e.orderId)) : false;
        if (!known && !(wholeCompany && !e.orderId)) continue;
        const amount = (e.direction === 'credit' ? 1 : -1) * fromPaise(e.amountPaise);
        if (e.kind === 'order.refund') {
            // Refunding an order that was never split only gives back the customer's own money. After the split it is Apnazo's loss.
            const at = settledAtOf.get(String(e.orderId));
            if (at && new Date(at) <= new Date(e.createdAt)) put(e.createdAt, 'refunds', amount);
        } else put(e.createdAt, LEDGER_LINES[e.kind], amount);
    }

    const expenseByCategory = {};
    if (wholeCompany) {
        for (const x of await FinanceExpense.find({ deletedAt: null, day: { $gte: period.from, $lte: period.to } }).lean()) {
            const rupees = fromPaise(x.amountPaise);
            put(rangeOf(x.day, x.day).$gte, 'expenses', rupees);
            expenseByCategory[x.category] = round2((expenseByCategory[x.category] || 0) + rupees);
        }
    }

    const rows = [...buckets.values()].map((b) => { const orderProfit = round2(LINE_KEYS.reduce((a, k) => a + b[k], 0)); return { ...b, orderProfit, net: round2(orderProfit - b.expenses) }; });
    const sums = ['orders', 'sales', ...LINE_KEYS, 'orderProfit', 'expenses', 'net'];
    const totals = zero(sums);
    for (const r of rows) add(totals, r, sums);
    return {
        by, period, wholeCompany, rows, totals, lines: PNL_LINES.map(([key, label]) => ({ key, label, amount: totals[key] })),
        expenses: Object.entries(expenseByCategory).map(([key, amount]) => ({ key, label: EXPENSE_CATEGORIES[key], amount })),
        columns: [['label', by === 'day' ? 'Day' : by === 'month' ? 'Month' : 'Year'], ['orders', 'Orders', 'number'], ['sales', 'Customers paid', 'money'], ...PNL_LINES.map(([k, l]) => [k, l, 'money']), ['orderProfit', 'Profit from orders', 'money'], ['expenses', 'Business expenses', 'money'], ['net', 'Net profit / loss', 'money']],
    };
};

export const declarationList = async ({ status = '', links }) => {
    const rows = await TdsDeclaration.find(status ? { status } : {}).sort({ updatedAt: -1 }).limit(500).lean();
    const out = [];
    for (const d of rows) {
        const found = await findSeller(d.ownerId);
        out.push({ id: String(d._id), sellerId: String(d.ownerId), seller: nameOf(found?.seller), service: found?.vertical.label || '', pan: d.pan, fy: d.fy, fyLabel: fyLabel(d.fy), status: d.status, uploadedBy: d.uploadedBy, reason: d.rejectionReason, sentAt: d.sentAt || d.createdAt, reviewedAt: d.reviewedAt, link: links(d.documentFile) });
    }
    return out;
};
