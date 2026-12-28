import mongoose from 'mongoose';
import { ApiError } from '../../platform/errors/ApiError.js';

/**
 * What the public website says: Master > Website. One record per page (collection `platform_site_content`).
 *
 *   landing   the home page, plus the header and footer every page shares
 *   partner   the Partner Hub (/partner)
 *   restaurant, delivery   the two partner pages (/restaurant-partner, /delivery-partner)
 *
 * The website carries its own built-in content. No record = the built-in content; a saved record is laid over it by the website
 * (Frontend/src/modules/landing/siteContent.js), so the server only keeps plain data and does not know the page's fields.
 * `rev` counts the saves: a save made from an older copy is refused instead of overwriting someone else's work.
 */
export const SITE_PAGES = ['landing', 'partner', 'restaurant', 'delivery'];

const LIMITS = { depth: 10, string: 3000, array: 80, keys: 60, bytes: 300_000 };
const KEY = /^[a-zA-Z0-9_-]{1,40}$/;
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
// Browsers skip control characters and spaces inside a scheme, so they are removed before the check.
const CONTROL = /[\u0000- \u007f-\u009f]+/g;
const CODE_LINK = /^((javascript|vbscript):|data:[\w-]+\/)/i;

const schema = new mongoose.Schema(
    {
        _id: { type: String, enum: SITE_PAGES },
        content: { type: mongoose.Schema.Types.Mixed, default: {} },
        rev: { type: Number, default: 0 },
        updatedBy: { type: String, default: '' },
    },
    { collection: 'platform_site_content', timestamps: true, minimize: false, versionKey: false },
);
export const SiteContent = mongoose.models.SiteContent || mongoose.model('SiteContent', schema);

/** A clean copy of what the editor sent: plain data only, within limits, and no text that would run as code when used as a link. */
export const cleanContent = (input) => {
    const walk = (v, depth) => {
        if (depth > LIMITS.depth) throw ApiError.badRequest('The page content is nested too deep');
        if (v === null || typeof v === 'boolean') return v;
        if (typeof v === 'number') { if (!Number.isFinite(v)) throw ApiError.badRequest('A number in the page content is not valid'); return v; }
        if (typeof v === 'string') {
            if (v.length > LIMITS.string) throw ApiError.badRequest(`A text is too long (at most ${LIMITS.string} letters)`);
            if (CODE_LINK.test(v.replace(CONTROL, ''))) throw ApiError.badRequest('A link must start with http://, https:// or /');
            return v.trim();
        }
        if (Array.isArray(v)) {
            if (v.length > LIMITS.array) throw ApiError.badRequest(`A list is too long (at most ${LIMITS.array} entries)`);
            return v.map((x) => walk(x, depth + 1));
        }
        if (typeof v === 'object') {
            const entries = Object.entries(v);
            if (entries.length > LIMITS.keys) throw ApiError.badRequest('The page content has too many fields');
            const out = {};
            for (const [k, x] of entries) {
                if (!KEY.test(k) || RESERVED.has(k)) throw ApiError.badRequest('The page content has a field name that is not allowed');
                out[k] = walk(x, depth + 1);
            }
            return out;
        }
        throw ApiError.badRequest('The page content is not valid');
    };
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw ApiError.badRequest('Page content is required');
    const content = walk(input, 0);
    if (Buffer.byteLength(JSON.stringify(content)) > LIMITS.bytes) throw ApiError.badRequest('The page content is too large');
    return content;
};

export const assertPage = (page) => {
    if (!SITE_PAGES.includes(page)) throw ApiError.notFound('Unknown page');
    return page;
};

/** Every saved page, by name. A page that was never saved is left out. */
export const readSiteContent = async () =>
    Object.fromEntries((await SiteContent.find({ _id: { $in: SITE_PAGES } }).select('content').lean()).map((d) => [d._id, d.content || {}]));

export const readSitePage = async (page) => {
    const d = await SiteContent.findById(assertPage(page)).lean();
    return { page, content: d?.content ?? null, rev: d?.rev || 0, updatedAt: d?.updatedAt || null };
};

/** Saves a page. `rev` is the one the editor loaded; a newer one in the database is a 409. */
export const saveSitePage = async (page, { content, rev }, { by = '' } = {}) => {
    assertPage(page);
    const from = Number(rev);
    if (!Number.isInteger(from) || from < 0) throw ApiError.badRequest('rev is required');
    const clean = cleanContent(content);
    const stale = () => ApiError.conflict('Someone else saved this page after you opened it. Reload the page to get the latest version.');
    try {
        // rev 0 = never saved: the upsert creates it, and collides on _id when another save got there first
        const d = await SiteContent.findOneAndUpdate(
            { _id: page, rev: from },
            { $set: { content: clean, updatedBy: String(by || '') }, $inc: { rev: 1 } },
            { new: true, upsert: from === 0, setDefaultsOnInsert: false },
        ).lean();
        if (!d) throw stale();
    } catch (err) {
        if (err?.code === 11000) throw stale();
        throw err;
    }
    return readSitePage(page);
};
