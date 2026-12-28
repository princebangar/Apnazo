import crypto from 'node:crypto';
import { config } from '../../platform/config/env.js';
import { fileStorage } from './storage.js';
import { fetchImage } from './fetchImage.js';

/**
 * The pictures of a bulk upload sheet: links to other sites, and photos pasted into the Excel file. Each is stored like any upload
 * (WebP, on our server), never linked to. One picture failing does not stop the sheet: its row gets a warning.
 *
 * The request must answer before the proxy gives up (60 s), so downloading stops after BUDGET_MS. What was stored is remembered, so
 * uploading the same sheet again carries on from there, and an unchanged picture is not stored twice.
 */
const IMAGES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const BUDGET_MS = 40_000;
const AT_ONCE = 6;
const REMEMBER = 5000;

const idOf = (source) => crypto.createHash('sha256').update(source).digest('hex');

export const createSheetPhotos = ({ storage = fileStorage, fetchPhoto = fetchImage, budgetMs = BUDGET_MS, now = Date.now } = {}) => {
    const stored = new Map(); // id of the source -> { key, url }
    const known = async (id) => {
        const hit = stored.get(id);
        if (!hit) return null;
        try { await storage.readPublic(hit.key); return hit; } catch { stored.delete(id); return null; } // deleted since
    };
    const one = async (id, source, folder) => {
        const hit = await known(id);
        if (hit) return { url: hit.url };
        const buffer = Buffer.isBuffer(source) ? source : await fetchPhoto(source, { maxBytes: config.upload.maxMb * 1024 * 1024 });
        const { key, url } = await storage.put({ buffer, folder, visibility: 'public', allow: IMAGES });
        if (stored.size >= REMEMBER) stored.delete(stored.keys().next().value);
        stored.set(id, { key, url });
        return { url };
    };

    /** sources: links and Buffers. Returns (source) => { url } or { error }. */
    return async (sources, folder) => {
        const todo = new Map(sources.map((s) => [idOf(s), s]));
        const out = new Map();
        const end = now() + budgetMs;
        const queue = [...todo];
        await Promise.all(Array.from({ length: AT_ONCE }, async () => {
            for (let next = queue.shift(); next; next = queue.shift()) {
                const [id, source] = next;
                if (now() > end) { out.set(id, { error: 'There was no time left for this photo. Upload the same sheet again to add it' }); continue; }
                try { out.set(id, await one(id, source, folder)); } catch (err) {
                    out.set(id, { error: err?.code === 'FILE_TYPE' ? 'Photo not added: the link must open the picture itself (JPG, PNG, WebP...), not a web page' : 'Photo not added: the link could not be opened. Use a public picture link or add the photo from the menu screen' });
                }
            }
        }));
        return (source) => out.get(idOf(source)) || { error: 'Photo not added' };
    };
};
export const sheetPhotos = createSheetPhotos();
