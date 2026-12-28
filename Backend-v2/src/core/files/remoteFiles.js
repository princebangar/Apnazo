import crypto from 'node:crypto';
import { ApiError } from '../../platform/errors/ApiError.js';
import { hmacSha256Hex, safeSignatureEqual } from '../../platform/util/safeCompare.js';

/**
 * Files of a developer's PC, kept on the deployed server.
 *
 * The PC and the server share one database, so a picture saved on the PC's disk would be a broken picture on the live site. With
 * UPLOAD_PUBLIC_BASE_URL set in development, the PC sends each file to PUT <server>/api/v1/files/sync and deletes with DELETE.
 * There is no login: each request is signed with a key made from JWT_REFRESH_SECRET (the same on both sides), for one method, one file
 * name and one content, and is valid for 5 minutes.
 */
const VALID_MS = 5 * 60_000;
const TIMEOUT_MS = 60_000;
const TRIES = 3; // a weak connection drops some requests; every request here is safe to repeat

const sha256 = (body) => crypto.createHash('sha256').update(body || '').digest('hex');
const signatureOf = ({ secret, method, key, exp, body }) => hmacSha256Hex(hmacSha256Hex(secret, 'file-sync'), `${method}|${key}|${exp}|${sha256(body)}`);

export const checkSyncSignature = ({ secret, method, key, exp, sig, body, now }) => {
    const e = Number(exp);
    if (!Number.isFinite(e) || e < now || e > now + 2 * VALID_MS) return false;
    if (body !== undefined && !Buffer.isBuffer(body)) return false;
    return safeSignatureEqual(signatureOf({ secret, method, key, exp: e, body }), String(sig || ''));
};

export const createRemoteFiles = ({ config, fetchImpl = (...a) => fetch(...a), now = Date.now }) => {
    const base = config.upload.publicBaseUrl;
    const call = async (url, init) => {
        for (let left = TRIES - 1; ; left -= 1) {
            try {
                return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
            } catch (err) {
                if (left > 0 && err?.name !== 'TimeoutError') continue;
                throw ApiError.unavailable(`The file server ${base} did not answer (${err?.cause?.code || err.message}).`);
            }
        }
    };
    const sync = async (method, key, body) => {
        const exp = now() + VALID_MS;
        const query = new URLSearchParams({ key, exp: String(exp), sig: signatureOf({ secret: config.auth.refreshSecret, method, key, exp, body }) });
        const res = await call(`${base}/api/v1/files/sync?${query}`, { method, ...(body ? { body, headers: { 'Content-Type': 'application/octet-stream' } } : {}) });
        if (res.ok) return;
        const why = res.status === 403 ? 'refused: JWT_REFRESH_SECRET here must be the same as on the server, and this PC\'s clock must be right'
            : res.status === 404 ? 'does not know this request: deploy the latest backend there first' : `answered ${res.status}`;
        throw ApiError.unavailable(`The file server ${base} ${why}.`);
    };
    return {
        has: async (url) => {
            const res = await call(url, { method: 'HEAD' });
            if (!res.ok && res.status !== 404) throw ApiError.unavailable(`The file server ${base} answered ${res.status}.`);
            return res.ok;
        },
        put: (key, body) => sync('PUT', key, body),
        remove: (key) => sync('DELETE', key),
        get: async (url) => {
            const res = await call(url);
            if (res.status === 404) throw ApiError.notFound('File not found');
            if (!res.ok) throw ApiError.unavailable(`The file server ${base} answered ${res.status}.`);
            return { buffer: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') || 'application/octet-stream' };
        },
    };
};
