/**
 * Lists the files of the upload folder that nothing uses: no record in the database, not a default picture of the code (seed-assets),
 * not named in the code, and not waiting in `file_cleanup` (the API deletes those itself when they are due).
 *
 *   npm run uploads:unused                        only lists them, changes nothing
 *   npm run uploads:unused -- --move              moves them to <upload folder>-unused, keeping their sub folders
 *   npm run uploads:unused -- --folder <path>     another folder than the server's own
 *
 * Nothing is ever deleted. To undo a move, copy <upload folder>-unused back over the upload folder.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { config } from '../src/platform/config/env.js';
import { connectMongo, disconnectMongo } from '../src/platform/db/mongo.js';
import { CLEANUP_COLLECTION } from '../src/core/files/fileCleanup.js';
import { isSeedAsset } from '../src/core/files/seedAssets.js';

const args = process.argv.slice(2);
const move = args.includes('--move');
const at = args.indexOf('--folder');
if (at >= 0 && !args[at + 1]) { console.error('--folder needs a path'); process.exit(1); }
const root = path.resolve(at >= 0 ? args[at + 1] : config.upload.root);
const target = `${root}-unused`;
const RECENT_MS = 60 * 60_000; // a file this new may belong to a form that is being filled in right now

const NAME = /[a-f0-9]{32}/g;
const STORED = /^([a-f0-9]{32})\.[a-z0-9]+$/;
const list = async (dir) => (await fs.readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => path.join(e.parentPath ?? e.path, e.name));

// The files first, the database after: a file saved in between is then simply not in the list.
const files = (await Promise.all(['public', 'private'].map((d) => list(path.join(root, d)).catch((err) => { if (err.code === 'ENOENT') return []; throw err; })))).flat();

const inDb = new Set(); const inCode = new Set(); const waiting = new Set();
const note = (set, text) => { for (const m of text.matchAll(NAME)) set.add(m[0]); };

for (const dir of ['src', 'scripts']) {
    for (const f of await list(fileURLToPath(new URL(`../${dir}`, import.meta.url)))) {
        if (/\.(js|mjs|json)$/.test(f)) note(inCode, await fs.readFile(f, 'utf8'));
    }
}
await connectMongo();
const queue = (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).filter((n) => !n.startsWith('system.') && n !== 'audit_logs');
await Promise.all(Array.from({ length: 6 }, async () => {
    while (queue.length) {
        const name = queue.pop();
        for await (const doc of mongoose.connection.db.collection(name).find({})) note(name === CLEANUP_COLLECTION ? waiting : inDb, JSON.stringify(doc));
    }
}));
await disconnectMongo();

const count = { database: 0, defaults: 0, waiting: 0, recent: 0, other: 0 };
const unused = [];
for (const file of files) {
    const key = path.relative(root, file).split(path.sep).join('/');
    const name = STORED.exec(path.basename(file))?.[1];
    const { size, mtimeMs } = await fs.stat(file);
    if (!name) count.other += 1;
    else if (inDb.has(name)) count.database += 1;
    else if (inCode.has(name) || await isSeedAsset(key)) count.defaults += 1;
    else if (waiting.has(name)) count.waiting += 1;
    else if (Date.now() - mtimeMs < RECENT_MS) count.recent += 1;
    else unused.push({ file, key, size });
}

const folders = {};
for (const u of unused) {
    const f = path.posix.dirname(u.key);
    folders[f] ??= { files: 0, MB: 0 };
    folders[f].files += 1;
    folders[f].MB += u.size / 1048576;
}
for (const f of Object.values(folders)) f.MB = Number(f.MB.toFixed(2));
console.log(`\n${root}: ${files.length} files`);
console.log(`used by the database: ${count.database}, defaults of the code: ${count.defaults}, left to the API's own cleanup: ${count.waiting}, less than an hour old: ${count.recent}, not named by the API: ${count.other}`);
console.log(`UNUSED: ${unused.length} (${(unused.reduce((n, u) => n + u.size, 0) / 1048576).toFixed(1)} MB)`);
if (unused.length) console.table(folders);

if (move && unused.length) {
    if (!count.database) { console.error('No file here is used by this database: wrong folder or wrong database. Nothing was moved.'); process.exit(1); }
    await fs.mkdir(target, { recursive: true, mode: 0o700 }); // it can hold identity documents
    for (const u of unused) {
        const to = path.join(target, u.key);
        await fs.mkdir(path.dirname(to), { recursive: true });
        await fs.rename(u.file, to);
    }
    console.log(`Moved ${unused.length} files to ${target}. Nothing was deleted.`);
} else if (unused.length) console.log('Nothing was changed. Add -- --move to move them out.');
