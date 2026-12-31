import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../platform/http/asyncHandler.js';
import { ApiError } from '../../platform/errors/ApiError.js';
import { need, zoneScope } from '../identity/adminGuard.js';
import { recordAudit } from '../audit/audit.js';
import { multipartBody } from '../files/multipart.js';
import { uploadLimits, requireFile } from '../files/files.module.js';
import { fileStorage } from '../files/storage.js';
import { settings } from '../settings/resolver.js';
import { fromPaise, toPaise } from '../ledger/ledger.js';
import { FinanceExpense, EXPENSE_CATEGORIES } from './expenses.js';
import { TdsDeclaration, submitDeclaration, decideDeclaration } from './tds.js';
import { billsReport, gstReport, tdsReport, ordersReport, orderReport, pnlReport, declarationList, periodOf } from './reports.service.js';
import { financeVerticals, SELLER_FIELDS } from './verticals.js';
import { isDay, istDay } from './fiscal.js';
import { sendSheet } from './sheet.js';

/**
 * The admin's finance section: /v1/platform/finance. Mounted behind sign-in + the ADMIN role + loadAdmin.
 *
 * `finance.read` opens every report and download and changes nothing: that is all a financial admin is given. Expenses, declarations
 * and TDS rates need `finance.write`. The figures cover the whole company, so an admin limited to some zones is refused.
 */
const ok = (res, data = null, message = 'OK', status = 200) => res.status(status).json({ success: true, message, data });
const parse = (schema, input) => {
    const r = schema.safeParse(input ?? {});
    if (r.success) return r.data;
    const i = r.error.issues[0];
    throw ApiError.badRequest(`${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`);
};
const idOf = (v) => { if (typeof v !== 'string' || !/^[a-f\d]{24}$/i.test(v)) throw ApiError.badRequest('Invalid id'); return v; };
/** Only plain text query values: an array or object is "not given". */
const plain = (q) => Object.fromEntries(Object.entries(q || {}).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, v.trim().slice(0, 100)]));
const paging = (q) => ({ page: Math.min(100_000, Math.max(1, Number.parseInt(q.page, 10) || 1)), limit: Math.min(200, Math.max(1, Number.parseInt(q.limit, 10) || 50)) });
const fileFormat = (q) => (['xlsx', 'csv'].includes(q.format) ? q.format : null);
const allZones = (req, _res, next) => (zoneScope(req) ? next(ApiError.forbidden('Finance reports cover the whole company. Your account is limited to some zones.')) : next());

const DOCUMENTS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const TDS_KEYS = { enabled: 'finance.tdsEnabled', rate: 'finance.tdsRate', rateNoPan: 'finance.tdsRateNoPan' };
const readTds = async () => { const s = await settings.getMany(Object.values(TDS_KEYS), {}); return Object.fromEntries(Object.entries(TDS_KEYS).map(([k, key]) => [k, s[key].value])); };

const expenseBody = z.object({
    day: z.string().refine(isDay, 'Choose a date'),
    category: z.enum(Object.keys(EXPENSE_CATEGORIES), { errorMap: () => ({ message: 'Choose a category' }) }),
    amount: z.union([z.number(), z.string().trim().regex(/^\d{1,9}(\.\d{1,2})?$/, 'Enter an amount with at most two decimals')]).transform(Number)
        .refine((n) => Number.isFinite(n) && n > 0 && n <= 100_000_000 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Enter an amount with at most two decimals'),
    note: z.string().trim().max(300).optional().default(''),
});
const expenseView = (x) => ({ id: String(x._id), day: x.day, category: x.category, categoryLabel: EXPENSE_CATEGORIES[x.category] || x.category, amount: fromPaise(x.amountPaise), note: x.note || '' });

export const createFinanceAdminRouter = ({ storage = fileStorage } = {}) => {
    const r = express.Router();
    r.use(allZones);
    const read = need('finance');
    const write = need('finance', 'write');

    const answer = async (res, q, report, { name, title }) => {
        const { columns, rows, ...rest } = report;
        const format = fileFormat(q);
        if (format) return sendSheet(res, { format, title, columns, rows, filename: `apnazo-${name}-${report.period.from}-to-${report.period.to}` });
        const cols = columns.map(([key, label, kind]) => ({ key, label, kind: kind || 'text' }));
        if (rest.total !== undefined || q.paged === 'false') return ok(res, { ...rest, rows, columns: cols });
        const { page, limit } = paging(q);
        return ok(res, { ...rest, columns: cols, rows: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit });
    };

    r.get('/meta', read, asyncHandler(async (_req, res) => ok(res, {
        services: financeVerticals().map((v) => ({ key: v.key, label: v.label })), today: istDay(new Date()),
        expenseCategories: Object.entries(EXPENSE_CATEGORIES).map(([key, label]) => ({ key, label })), tds: await readTds(),
    })));
    r.get('/bills', read, asyncHandler(async (req, res) => { const q = plain(req.query); return answer(res, q, await billsReport(q), { name: 'bills', title: 'Bills' }); }));
    r.get('/gst', read, asyncHandler(async (req, res) => { const q = plain(req.query); return answer(res, q, await gstReport(q), { name: 'gst', title: 'GST report' }); }));
    r.get('/tds', read, asyncHandler(async (req, res) => { const q = plain(req.query); return answer(res, q, await tdsReport(q), { name: 'tds', title: 'TDS report' }); }));
    r.get('/pnl', read, asyncHandler(async (req, res) => { const q = plain(req.query); return answer(res, { ...q, paged: 'false' }, await pnlReport(q), { name: 'profit-loss', title: 'Profit and loss' }); }));
    r.get('/orders', read, asyncHandler(async (req, res) => { const q = plain(req.query); return answer(res, q, await ordersReport(q, { ...paging(q), all: Boolean(fileFormat(q)) }), { name: 'transactions', title: 'Order transactions' }); }));
    r.get('/orders/:ref', read, asyncHandler(async (req, res) => ok(res, await orderReport(req.params.ref))));

    // ------------------------------------------------------------------ expenses
    r.get('/expenses', read, asyncHandler(async (req, res) => {
        const q = plain(req.query);
        const period = periodOf(q, { maxDays: 3700 });
        const filter = { deletedAt: null, day: { $gte: period.from, $lte: period.to }, ...(EXPENSE_CATEGORIES[q.category] ? { category: q.category } : {}) };
        const rows = (await FinanceExpense.find(filter).sort({ day: -1, _id: -1 }).lean()).map(expenseView);
        return answer(res, q, { period, rows, totals: { count: rows.length, amount: fromPaise(rows.reduce((a, x) => a + toPaise(x.amount), 0)) }, columns: [['day', 'Date'], ['categoryLabel', 'Category'], ['note', 'Note'], ['amount', 'Amount', 'money']] }, { name: 'expenses', title: 'Expenses' });
    }));
    const expenseDoc = (body) => { const b = parse(expenseBody, body); return { day: b.day, category: b.category, note: b.note, amountPaise: toPaise(b.amount) }; };
    r.post('/expenses', write, asyncHandler(async (req, res) => {
        const x = await FinanceExpense.create({ ...expenseDoc(req.body), createdBy: req.admin.id });
        await recordAudit(req, 'finance.expense_add', { entity: 'expense', entityId: x._id, after: expenseView(x) });
        return ok(res, expenseView(x), 'Expense added', 201);
    }));
    r.put('/expenses/:id', write, asyncHandler(async (req, res) => {
        const before = await FinanceExpense.findOneAndUpdate({ _id: idOf(req.params.id), deletedAt: null }, { $set: expenseDoc(req.body) }).lean();
        if (!before) throw ApiError.notFound('Expense not found');
        const after = await FinanceExpense.findById(before._id).lean();
        await recordAudit(req, 'finance.expense_update', { entity: 'expense', entityId: before._id, before: expenseView(before), after: expenseView(after) });
        return ok(res, expenseView(after), 'Expense saved');
    }));
    r.delete('/expenses/:id', write, asyncHandler(async (req, res) => {
        const x = await FinanceExpense.findOneAndUpdate({ _id: idOf(req.params.id), deletedAt: null }, { $set: { deletedAt: new Date(), deletedBy: req.admin.id } }).lean();
        if (!x) throw ApiError.notFound('Expense not found');
        await recordAudit(req, 'finance.expense_delete', { entity: 'expense', entityId: x._id, before: expenseView(x) });
        return ok(res, null, 'Expense deleted');
    }));

    // ------------------------------------------------------------------ TDS declarations and rates
    r.get('/declarations', read, asyncHandler(async (req, res) => {
        const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : '';
        return ok(res, { rows: await declarationList({ status, links: (key) => storage.signedUrl(key) }), waiting: await TdsDeclaration.countDocuments({ status: 'pending' }) });
    }));
    // The admin sends in the paper a seller gave them: approved at once.
    r.post('/declarations', write, multipartBody(uploadLimits()), asyncHandler(async (req, res) => {
        const ownerId = idOf(req.body?.sellerId);
        const file = requireFile(req, ['file', 'document']);
        const stored = await storage.put({ buffer: file.buffer, folder: 'tds-declarations', visibility: 'private', allow: DOCUMENTS });
        const d = await submitDeclaration({ ownerId, documentFile: stored.key, by: 'admin', reviewer: req.admin.id });
        await recordAudit(req, 'finance.declaration_add', { entity: 'tds_declaration', entityId: d._id, after: { sellerId: ownerId, fy: d.fy, status: d.status } });
        return ok(res, { id: String(d._id), status: d.status }, 'Declaration saved and approved', 201);
    }));
    r.patch('/declarations/:id', write, asyncHandler(async (req, res) => {
        const b = parse(z.object({ approve: z.boolean(), reason: z.string().trim().max(500).optional() }), req.body);
        const d = await decideDeclaration(idOf(req.params.id), { ...b, by: req.admin.id });
        await recordAudit(req, `finance.declaration_${b.approve ? 'approve' : 'reject'}`, { entity: 'tds_declaration', entityId: d._id, after: { sellerId: String(d.ownerId), fy: d.fy, status: d.status, reason: d.rejectionReason } });
        return ok(res, { id: String(d._id), status: d.status }, b.approve ? 'Declaration approved' : 'Declaration turned down');
    }));
    /** Sellers to pick from when the admin uploads a declaration. */
    r.get('/sellers', write, asyncHandler(async (req, res) => {
        const text = String(plain(req.query).search || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(text, 'i');
        const lists = await Promise.all(financeVerticals().map(async (v) => (await v.Seller.find({ status: 'approved', deletedAt: null, ...(text ? { $or: [{ restaurantName: re }, { ownerPhone: re }] } : {}) }).select(SELLER_FIELDS).sort({ restaurantName: 1 }).limit(20).lean())
            .map((s) => ({ id: String(s._id), name: [s.restaurantName, s.outletName].filter(Boolean).join(' - '), phone: s.ownerPhone || '', pan: s.panNumber || '', service: v.label }))));
        return ok(res, { sellers: lists.flat() });
    }));
    r.put('/tds-settings', write, asyncHandler(async (req, res) => {
        const pct = z.number().min(0).max(100);
        const b = parse(z.object({ enabled: z.boolean(), rate: pct, rateNoPan: pct }), req.body);
        const before = await readTds();
        for (const [k, key] of Object.entries(TDS_KEYS)) await settings.set(key, { level: 'global', value: b[k], updatedBy: req.admin.id, reason: 'Finance: TDS settings' });
        await recordAudit(req, 'finance.tds_settings', { entity: 'setting', entityId: 'finance.tds', before, after: b });
        return ok(res, await readTds(), 'TDS settings saved');
    }));
    return r;
};
