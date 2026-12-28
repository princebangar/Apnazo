/**
 * Sends the files that only this PC has to the server: those a record in the database uses, that sit in Backend-v2/uploads and that the
 * server does not have. Nothing is changed in the database, nothing is deleted here, and a file the server has is never overwritten.
 *
 *   npm run uploads:push -- --dry     only lists them
 *   npm run uploads:push
 *
 * Needs UPLOAD_PUBLIC_BASE_URL=https://apnazo.com in .env and the server's JWT_REFRESH_SECRET (see core/files/remoteFiles.js).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { config } from '../src/platform/config/env.js';
import { connectMongo, disconnectMongo } from '../src/platform/db/mongo.js';
import { createFileStorage } from '../src/core/files/storage.js';
import { createRemoteFiles } from '../src/core/files/remoteFiles.js';
import { fileKeysIn, CLEANUP_COLLECTION } from '../src/core/files/fileCleanup.js';

const dry = process.argv.includes('--dry');
if (!config.upload.remote) {
    console.error('Set NODE_ENV=development and UPLOAD_PUBLIC_BASE_URL=https://apnazo.com in .env first.');
    process.exit(1);
}
const folder = fileURLToPath(new URL('../uploads', import.meta.url));
const storage = createFileStorage();
const remote = createRemoteFiles({ config });

await connectMongo();
const used = new Set();
for (const { name } of await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray()) {
    if (name.startsWith('system.') || name === CLEANUP_COLLECTION || name === 'audit_logs') continue;
    for await (const doc of mongoose.connection.db.collection(name).find({})) fileKeysIn(doc, storage).forEach((k) => used.add(k));
}
await disconnectMongo();

let sent = 0; let onServer = 0; let failed = 0; const nowhere = [];
for (const key of used) {
    const link = key.startsWith('private/') ? storage.signedUrl(key) : storage.publicUrl(key);
    const res = await fetch(link, { method: 'HEAD', signal: AbortSignal.timeout(20_000) });
    if (res.ok) { onServer += 1; continue; }
    if (res.status !== 404) { failed += 1; console.error(`${key}: the server answered ${res.status}`); continue; }
    let body;
    try { body = await fs.readFile(path.join(folder, key)); } catch { nowhere.push(key); continue; }
    try {
        if (!dry) await remote.put(key, body);
        sent += 1;
        console.log(`${dry ? 'would send' : 'sent'} ${key}`);
    } catch (err) { failed += 1; console.error(`${key}: ${err.message}`); }
}
console.log(`\nused by the database: ${used.size}, already on the server: ${onServer}, ${dry ? 'to send' : 'sent'}: ${sent}, failed: ${failed}, on neither: ${nowhere.length}`);
process.exit(failed ? 1 : 0);
