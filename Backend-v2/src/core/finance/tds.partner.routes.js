import express from 'express';
import mongoose from 'mongoose';
import { asyncHandler } from '../../platform/http/asyncHandler.js';
import { fileStorage } from '../files/storage.js';
import { multipartBody } from '../files/multipart.js';
import { uploadLimits, requireFile } from '../files/files.module.js';
import { fromPaise } from '../ledger/ledger.js';
import { TdsDeclaration, submitDeclaration, tdsPreview } from './tds.js';
import { fyOf, fyLabel } from './fiscal.js';

/**
 * The seller's own TDS page, the same for restaurants and stores: GET /tds and POST /tds/declaration. Mounted inside the partner
 * router after sign-in, so the seller is always the token's own.
 */
const DOCUMENTS = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

/** The TDS figures the app shows, in rupees. */
export const tdsSummary = async (ownerId) => {
    const t = await tdsPreview(ownerId);
    return { due: fromPaise(t.duePaise), grossSale: fromPaise(t.grossPaise), orders: t.orders, ratePercent: t.ratePercent, reason: t.reason, hasPan: t.hasPan };
};

export const createTdsPartnerRouter = ({ limiters, storage = fileStorage }) => {
    const r = express.Router();
    const view = async (ownerId) => {
        const fy = fyOf(new Date());
        const [tds, d] = await Promise.all([tdsSummary(ownerId), TdsDeclaration.findOne({ ownerId: new mongoose.Types.ObjectId(String(ownerId)), fy }).lean()]);
        return {
            ...tds, fy, fyLabel: fyLabel(fy),
            declaration: d ? { status: d.status, reason: d.rejectionReason || '', sentAt: d.sentAt || d.createdAt, link: storage.signedUrl(d.documentFile) } : null,
        };
    };
    r.get('/tds', asyncHandler(async (req, res) => res.status(200).json({ success: true, message: 'TDS fetched', data: await view(req.user.userId) })));
    r.post('/tds/declaration', limiters.sensitiveActionRateLimiter, multipartBody(uploadLimits()), asyncHandler(async (req, res) => {
        const file = requireFile(req, ['file', 'document']);
        const stored = await storage.put({ buffer: file.buffer, folder: 'tds-declarations', visibility: 'private', allow: DOCUMENTS });
        await submitDeclaration({ ownerId: req.user.userId, documentFile: stored.key, by: 'seller' });
        return res.status(201).json({ success: true, message: 'Declaration sent for approval', data: await view(req.user.userId) });
    }));
    return r;
};
