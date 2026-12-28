import express from 'express';
import { asyncHandler } from '../../platform/http/asyncHandler.js';
import { sendResponse } from '../../platform/http/response.js';
import { need } from '../identity/adminGuard.js';
import { recordAudit } from '../audit/audit.js';
import { readSiteContent, readSitePage, saveSitePage } from './siteContent.js';

/** The page text is plain text shown by React, never HTML: the global tag escaping would turn "&" into "&amp;" on every save. */
export const SITE_CONTENT_XSS_EXEMPT = /\/platform\/settings\/site-content\//;

/** GET /v1/site-content (public): { landing?, partner?, restaurant?, delivery? }, only the pages an admin has saved. */
export const createSiteContentRouter = () => {
    const r = express.Router();
    r.get('/', asyncHandler(async (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache'); // asked for again each time (304 when unchanged), so a save shows on the next page load
        sendResponse(res, 200, 'Site content', await readSiteContent());
    }));
    return r;
};

/**
 * Master > Website, on the Master settings router.
 *   GET /site-content/:page   { page, content | null, rev, updatedAt }
 *   PUT /site-content/:page   { content, rev }   goes live at once
 */
export const addSiteContentRoutes = (r, { ok }) => {
    r.get('/site-content/:page', need('settings'), asyncHandler(async (req, res) => ok(res, await readSitePage(req.params.page))));
    r.put('/site-content/:page', need('settings', 'write'), asyncHandler(async (req, res) => {
        const saved = await saveSitePage(req.params.page, req.body || {}, { by: req.admin.id });
        await recordAudit(req, 'settings.site_content_update', { entity: 'settings', entityId: `site-${saved.page}`, meta: { page: saved.page, rev: saved.rev } });
        ok(res, saved, 'Saved. The website shows it now.');
    }));
};
