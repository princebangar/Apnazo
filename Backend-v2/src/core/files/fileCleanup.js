import mongoose from 'mongoose';
import { logger } from '../../platform/logger/logger.js';
import { config } from '../../platform/config/env.js';
import { fileStorage, setStoredListener } from './storage.js';
import { isSeedAsset } from './seedAssets.js';

/**
 * Deletes an uploaded file once nothing in the database uses it any more.
 *
 * HOW A FILE GETS HERE. `installFileCleanup()` adds a mongoose plugin to every model. When a record is deleted, soft deleted
 * (deletedAt / isDeleted) or a field that can hold a file is changed, the files the record held BEFORE the change are written to
 * `file_cleanup`. A route therefore never has to remember to delete a file. A write that goes past mongoose (Model.collection...)
 * calls `releaseFiles(oldRecord)` itself. A new upload is noted too, so one that is never saved anywhere goes after ABANDONED_MS.
 *
 * NOTHING IS DELETED ON THAT ALONE. The job looks at every collection first: the same picture may sit in another record (an order
 * keeps the picture of the dish, a brand's outlets share a logo, a rider's Food and Quick accounts share documents). A file still in
 * use is kept and looked at again later, and a default picture that comes with the code (seed-assets) is never deleted. If any collection cannot be read, nothing is deleted in that run. Only files listed in
 * `file_cleanup` are ever touched: the folder is never swept.
 *
 * The job runs in production only: that is the machine that has the files. A developer's PC on the same database only adds rows.
 */
const DELAY_MS = 2 * 60_000; // lets the request, or its transaction, finish (or roll back)
const ABANDONED_MS = 30 * 24 * 3600_000;
const RETRY_MS = [24 * 3600_000, 7 * 24 * 3600_000, 30 * 24 * 3600_000, 90 * 24 * 3600_000]; // still in use: look again, then stop looking
const BATCH = 50;
export const CLEANUP_COLLECTION = 'file_cleanup';

const FILE_KEY = /(?:public|private)\/[a-z0-9_/-]+\/[a-f0-9]{32}\.(?:jpg|png|webp|gif|pdf|mp3|wav|ogg)/g;
const CDN_LINK = /https:\/\/res\.cloudinary\.com\/[^\s"'<>\\]+/g;
const nameOf = (key) => /([a-f0-9]{32})\.[a-z0-9]+$/.exec(key)?.[1] || '';

const isPlain = (v) => v && typeof v === 'object' && !v._bsontype && !(v instanceof Date) && !Buffer.isBuffer(v);

/** Every storage key found in any text of `value`, at any depth. */
export const fileKeysIn = (value, storage = fileStorage) => {
    const found = new Set();
    const walk = (v) => {
        if (typeof v === 'string') {
            for (const m of v.matchAll(FILE_KEY)) found.add(m[0]);
            for (const m of v.matchAll(CDN_LINK)) {
                try { const k = storage.cloudKey?.(new URL(m[0])); if (k) found.add(k); } catch { /* not a link */ }
            }
        } else if (v instanceof Map) v.forEach(walk);
        else if (Array.isArray(v)) v.forEach(walk);
        else if (isPlain(v)) Object.values(v).forEach(walk);
    };
    walk(value);
    return [...found];
};

const rows = () => mongoose.connection.db.collection(CLEANUP_COLLECTION);

const enqueue = async (keys, dueInMs, { keepExisting = false } = {}) => {
    if (!keys.length || !mongoose.connection.db) return;
    const row = { dueAt: new Date(Date.now() + dueInMs), tries: 0 };
    await rows().bulkWrite(keys.map((key) => ({ updateOne: { filter: { _id: key }, update: { [keepExisting ? '$setOnInsert' : '$set']: row }, upsert: true } })), { ordered: false });
};

/** Never lets a problem here break the change the person asked for. */
const quietly = async (what, fn) => {
    try { return await fn(); } catch (err) { logger.warn(`file cleanup: ${what} failed: ${err.message}`); return null; }
};

/** The files in `...values` (old records, links, keys) may no longer be needed: check them soon. */
export const releaseFiles = (...values) => quietly('noting old files', () => enqueue(fileKeysIn(values), DELAY_MS));

// --------------------------------------------------------------------------------------------- which fields hold files
const FILEISH = /image|photo|logo|banner|icon|avatar|picture|gallery|media|thumb|cover|sound|audio|file|doc|url|img|bill|proof|qr|selfie|background|attachment|signature|key$/i;
const SOFT_DELETE = ['deletedAt', 'isDeleted'];

const eachLeaf = (schema, visit, prefix = '') => schema.eachPath((path, type) => {
    if (type.schema) { eachLeaf(type.schema, visit, `${prefix}${path}.`); return; }
    const inner = type.instance === 'Array' ? (type.embeddedSchemaType || type.caster)?.instance : type.instance;
    visit(`${prefix}${path}`, inner, type);
});

const shapes = new WeakMap();
/** text: string paths; open: free-form paths (Mixed / Map); fileish: the paths whose old value is read before a change. */
const shapeOf = (schema) => {
    let s = shapes.get(schema);
    if (s) return s;
    s = { text: [], open: [], fileish: [], soft: SOFT_DELETE.filter((p) => schema.path(p)) };
    eachLeaf(schema, (path, kind, type) => {
        if (kind === 'String') {
            if (type.enumValues?.length) return;
            s.text.push(path);
            if (FILEISH.test(path)) s.fileish.push(path);
        } else if (['Mixed', 'Map', 'Array', undefined].includes(kind)) {
            s.open.push(path);
            s.fileish.push(path);
        }
    });
    shapes.set(schema, s);
    return s;
};

const plainPath = (p) => p.split('.').filter((x) => !/^(\d+|\$(\[.*\])?)$/.test(x)).join('.');
const overlaps = (a, b) => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);

/** The top-level fields to read before this change: [] = no file can be affected, null = the whole record. */
const fieldsAtRisk = (schema, touched) => {
    const shape = shapeOf(schema);
    const paths = touched.map(plainPath);
    if (paths.some((p) => shape.soft.includes(p))) return null;
    return [...new Set(shape.fileish.filter((f) => paths.some((p) => overlaps(p, f))).map((f) => f.split('.')[0]))];
};

const touchedBy = (update) => {
    if (Array.isArray(update)) return update.flatMap((stage) => Object.values(stage).flatMap((v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v : Object.keys(v || {}))));
    return Object.entries(update || {}).flatMap(([op, v]) => (op === '$setOnInsert' ? [] : op.startsWith('$') ? Object.keys(v || {}) : [op]));
};

const noteOld = async (model, filter, { fields, session, many = false, sort }) => {
    if (fields && !fields.length) return;
    const shape = shapeOf(model.schema);
    if (!shape.fileish.length) return;
    const cursor = model.collection.find(filter, { session: session || undefined, projection: fields ? Object.fromEntries(fields.map((f) => [f, 1])) : undefined, ...(sort ? { sort } : {}), ...(many ? {} : { limit: 1 }) });
    const keys = new Set();
    for await (const doc of cursor) for (const k of fileKeysIn(doc)) keys.add(k);
    await enqueue([...keys], DELAY_MS);
};

export const fileCleanupPlugin = (schema) => {
    const castFilter = (query) => { const q = query.model.find(query.getFilter()); q.cast(query.model); return q.getFilter(); };

    const beforeUpdate = (many) => async function noteBeforeUpdate() {
        await quietly('reading the old record', async () => {
            const fields = fieldsAtRisk(this.model.schema, touchedBy(this.getUpdate()));
            await noteOld(this.model, castFilter(this), { fields, many, session: this.getOptions().session, sort: this.getOptions().sort });
        });
    };
    const beforeRemove = (many) => async function noteBeforeRemove() {
        await quietly('reading the old record', () => noteOld(this.model, castFilter(this), { fields: null, many, session: this.getOptions().session, sort: this.getOptions().sort }));
    };
    const onQuery = { document: false, query: true };
    schema.pre(['updateOne', 'findOneAndUpdate'], onQuery, beforeUpdate(false));
    schema.pre('updateMany', onQuery, beforeUpdate(true));
    schema.pre(['deleteOne', 'findOneAndDelete', 'replaceOne', 'findOneAndReplace'], onQuery, beforeRemove(false));
    schema.pre('deleteMany', onQuery, beforeRemove(true));
    schema.pre('save', async function noteBeforeSave() {
        if (this.isNew || !this.constructor?.collection) return; // new, or a record inside another one
        await quietly('reading the old record', () => noteOld(this.constructor, { _id: this._id }, { fields: fieldsAtRisk(this.constructor.schema, this.modifiedPaths()), session: this.$session() }));
    });
    schema.pre('deleteOne', { document: true, query: false }, async function noteBeforeDelete() {
        if (!this.constructor?.collection) return;
        await quietly('reading the old record', () => noteOld(this.constructor, { _id: this._id }, { fields: null, session: this.$session() }));
    });
};

/** Must run before any model is made: see installFileCleanup.js, the first import of the API. */
export const installFileCleanup = () => {
    mongoose.plugin(fileCleanupPlugin);
    setStoredListener((key) => quietly('noting a new file', () => enqueue([key], ABANDONED_MS, { keepExisting: true })));
};

// --------------------------------------------------------------------------------------------- is it still used?
// Copies, history and technical rows: a link in here does not keep a file alive.
const NOT_A_USE = new Set([CLEANUP_COLLECTION, 'audit_logs', 'idempotency_keys', 'push_outbox', 'payment_webhook_events', 'payment_reconciliation_reports', 'payment_ledger_entries', 'app_env_settings', 'app_vault']);
// Free-form fields of these hold prices and rules, never a file, and there are very many of them. Their text fields are still checked.
const NO_OPEN_FIELDS = new Set(['food_orders', 'qc_orders', 'taxirides', 'payment_taxi_payments', 'payment_customer_wallet_transactions']);

/** Which of `keys` some record still uses. Throws when a collection cannot be read. */
export const keysInUse = async (keys) => {
    const byName = new Map(keys.map((k) => [nameOf(k), k]));
    const used = new Set();
    const pattern = new RegExp([...byName.keys()].join('|'));
    const all = new RegExp(pattern, 'g');
    const mark = (doc) => { for (const m of JSON.stringify(doc).matchAll(all)) used.add(byName.get(m[0])); };

    const known = new Map();
    for (const name of mongoose.modelNames()) {
        const M = mongoose.model(name);
        const s = shapeOf(M.schema);
        const at = known.get(M.collection.name) || { text: new Set(), open: new Set(), soft: new Set() };
        for (const k of ['text', 'open', 'soft']) s[k].forEach((p) => at[k].add(p));
        known.set(M.collection.name, at);
    }
    const names = (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)
        .filter((n) => !n.startsWith('system.') && !NOT_A_USE.has(n));

    const look = async (name) => {
        const col = mongoose.connection.db.collection(name);
        const shape = known.get(name);
        if (!shape) { for await (const doc of col.find({})) mark(doc); return; } // no model: every field
        const alive = {};
        if (shape.soft.has('deletedAt')) alive.deletedAt = null;
        if (shape.soft.has('isDeleted')) alive.isDeleted = { $ne: true };
        // a Map field is stored as an object: "map.$*" is not a path to ask for
        const text = [...shape.text].filter((p) => !p.includes('$*'));
        if (text.length) for await (const doc of col.find({ ...alive, $or: text.map((p) => ({ [p]: pattern })) })) mark(doc);
        const open = NO_OPEN_FIELDS.has(name) ? [] : [...new Set([...shape.open, ...shape.text].filter((p) => shape.open.has(p) || p.includes('$*')).map((p) => p.split('.')[0]))];
        if (open.length) for await (const doc of col.find({ ...alive, $or: open.map((p) => ({ [p]: { $exists: true, $nin: [null, {}, []] } })) }, { projection: Object.fromEntries(open.map((p) => [p, 1])) })) mark(doc);
    };
    const queue = [...names];
    await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await look(queue.pop()); }));
    return used;
};

/** One run: delete the files that are due and unused. Returns { deleted, kept }. */
export const runFileCleanup = async ({ storage = fileStorage, now = new Date() } = {}) => {
    const due = await rows().find({ dueAt: { $lte: now } }).sort({ dueAt: 1 }).limit(BATCH).toArray();
    const bad = due.filter((r) => !nameOf(r._id));
    if (bad.length) await rows().deleteMany({ _id: { $in: bad.map((r) => r._id) } });
    const list = due.filter((r) => nameOf(r._id));
    if (!list.length) return { deleted: 0, kept: 0 };
    const used = await keysInUse(list.map((r) => r._id));
    let deleted = 0;
    for (const r of list) {
        if (await isSeedAsset(r._id)) { await rows().deleteOne({ _id: r._id }); continue; }
        if (used.has(r._id)) {
            const wait = RETRY_MS[r.tries || 0];
            if (wait) await rows().updateOne({ _id: r._id, dueAt: r.dueAt }, { $set: { dueAt: new Date(now.getTime() + wait), tries: (r.tries || 0) + 1 } });
            else await rows().deleteOne({ _id: r._id, dueAt: r.dueAt });
            continue;
        }
        try {
            await storage.remove(r._id);
            await rows().deleteOne({ _id: r._id });
            deleted += 1;
        } catch (err) {
            logger.warn(`file cleanup: ${r._id} could not be deleted: ${err.message}`);
            await rows().updateOne({ _id: r._id }, { $set: { dueAt: new Date(now.getTime() + 3600_000) } });
        }
    }
    if (deleted) logger.info(`file cleanup: ${deleted} unused file(s) deleted, ${list.length - deleted} kept`);
    return { deleted, kept: list.length - deleted };
};

export const fileCleanupJob = { name: 'cleanup', everyMs: 60_000, run: async () => { if (config.isProd) await runFileCleanup(); } };
