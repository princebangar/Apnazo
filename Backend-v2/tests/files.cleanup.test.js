import '../src/core/files/installFileCleanup.js'; // before any model, as in apps/api/server.js
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import mongoose from 'mongoose';
import { startTestDb } from './helpers/testDb.js';
import { config } from '../src/platform/config/env.js';

const { createFileStorage } = await import('../src/core/files/storage.js');
const { createFilesModule } = await import('../src/core/files/files.module.js');
const { runFileCleanup, releaseFiles, fileKeysIn } = await import('../src/core/files/fileCleanup.js');

const Schema = mongoose.Schema;
const Dish = mongoose.model('CleanupDish', new Schema({ name: String, status: String, image: String, images: [String], hidden: { type: String, select: false }, pendingEdit: Schema.Types.Mixed, qrImage: { type: String, select: false } }, { collection: 'cl_dishes' }));
const Order = mongoose.model('CleanupOrder', new Schema({ items: [{ name: String, image: String }] }, { collection: 'cl_orders' }));
const Shop = mongoose.model('CleanupShop', new Schema({ name: String, brand: { logoUrl: String }, docs: [{ key: String, file: String }], deletedAt: Date }, { collection: 'cl_shops' }));

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWP4n82AFWEXHbQSAJyVWoGKC0UPAAAAAElFTkSuQmCC', 'base64');

describe('an uploaded file goes when no record uses it any more', () => {
    let db; let root; let storage;
    const later = (min = 5) => new Date(Date.now() + min * 60_000);
    const has = async (key) => fs.access(path.join(root, key)).then(() => true, () => false);
    const up = (visibility = 'public') => storage.put({ buffer: PNG, folder: 'dishes', visibility });
    const run = (now = later()) => runFileCleanup({ storage, now });
    const queue = () => mongoose.connection.db.collection('file_cleanup').find({}).toArray();

    before(async () => {
        db = await startTestDb();
        root = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanup-'));
        storage = createFileStorage({ root, publicBaseUrl: 'https://apnazo.com' });
    });
    after(async () => { await db.stop(); await fs.rm(root, { recursive: true, force: true }); });
    beforeEach(() => db.clear());

    test('the link saved in the database carries the domain', async () => {
        assert.match((await up()).url, /^https:\/\/apnazo\.com\/api\/v1\/files\/public\/dishes\/[a-f0-9]{32}\.webp$/);
    });

    test('replaced by updateOne, findByIdAndUpdate and save()', async () => {
        for (const change of [
            (d, url) => Dish.updateOne({ _id: d._id }, { $set: { image: url } }),
            (d, url) => Dish.findByIdAndUpdate(d._id, { image: url }),
            async (d, url) => { const doc = await Dish.findById(d._id); doc.image = url; await doc.save(); },
        ]) {
            const [a, b] = [await up(), await up()];
            const d = await Dish.create({ name: 'x', image: a.url });
            await change(d, b.url);
            await run();
            assert.equal(await has(a.key), false);
            assert.equal(await has(b.key), true);
        }
    });

    test('removed: $unset, $pull, an emptied list, a hidden field, a nested field and a free-form field', async () => {
        const f = await Promise.all(Array.from({ length: 6 }, () => up()));
        const d = await Dish.create({ image: f[0].url, images: [f[1].url, f[2].url], qrImage: f[3].key, pendingEdit: { photo: f[4].url } });
        const s = await Shop.create({ brand: { logoUrl: f[5].url } });
        await Dish.updateOne({ _id: d._id }, { $unset: { image: 1 }, $pull: { images: f[1].url } });
        await run();
        assert.deepEqual(await Promise.all(f.map((x) => has(x.key))), [false, false, true, true, true, true]);
        await Dish.updateOne({ _id: d._id }, { $set: { images: [], qrImage: '', pendingEdit: null } });
        await Shop.updateOne({ _id: s._id }, { $set: { 'brand.logoUrl': '' } });
        await run();
        assert.deepEqual(await Promise.all(f.map((x) => has(x.key))), Array(6).fill(false));
    });

    test('deleted: deleteOne, deleteMany, document.deleteOne and a soft delete; private documents too', async () => {
        const f = [await up(), await up(), await up(), await up('private'), await up()];
        const [a, , , c] = await Dish.create([{ image: f[0].url }, { name: 'm', image: f[1].url }, { name: 'm', image: f[2].url }, { image: f[4].url }]);
        const s = await Shop.create({ docs: [{ key: 'pan', file: f[3].key }] });
        await Dish.deleteOne({ _id: a._id });
        await Dish.deleteMany({ name: 'm' });
        await c.deleteOne();
        await Shop.updateOne({ _id: s._id }, { $set: { deletedAt: new Date() } });
        await run();
        assert.deepEqual(await Promise.all(f.map((x) => has(x.key))), Array(5).fill(false));
    });

    test('kept while another record uses it (short link, full link or key), deleted once that one lets go', async () => {
        const a = await up();
        const d = await Dish.create({ image: a.url });
        const o = await Order.create({ items: [{ image: `/api/v1/files/${a.key}` }] });
        await Dish.deleteOne({ _id: d._id });
        assert.deepEqual(await run(), { deleted: 0, kept: 1 });
        assert.equal(await has(a.key), true);
        await Order.deleteOne({ _id: o._id });
        await run();
        assert.equal(await has(a.key), false);
    });

    test('a collection without a model also keeps a file; an audit log does not', async () => {
        const [a, b] = [await up(), await up()];
        await mongoose.connection.db.collection('raw_carts').insertOne({ lines: [{ deep: { image: a.url } }] });
        await mongoose.connection.db.collection('audit_logs').insertOne({ before: { image: b.url } });
        await releaseFiles({ image: a.url }, b.url);
        await run();
        assert.equal(await has(a.key), true);
        assert.equal(await has(b.key), false);
    });

    test('a change that does not touch the picture, or is rolled back, deletes nothing', async () => {
        const a = await up();
        const d = await Dish.create({ name: 'x', image: a.url });
        await Dish.updateOne({ _id: d._id }, { $set: { name: 'y' } });
        assert.ok((await queue()).every((r) => r.dueAt > later(24 * 60)));
        const session = await mongoose.startSession();
        await assert.rejects(session.withTransaction(async () => {
            await Dish.updateOne({ _id: d._id }, { $set: { image: '' } }, { session });
            throw new Error('stop');
        }));
        await session.endSession();
        await run();
        assert.equal(await has(a.key), true);
    });

    test('nothing goes before the short wait is over', async () => {
        const a = await up();
        const d = await Dish.create({ image: a.url });
        await Dish.deleteOne({ _id: d._id });
        assert.equal((await run(new Date())).deleted, 0);
        assert.equal(await has(a.key), true);
    });

    test('an upload never saved anywhere goes after 30 days, a saved one stays', async () => {
        const [lost, saved] = [await up(), await up()];
        await Dish.create({ image: saved.url });
        await run(later(29 * 24 * 60));
        assert.equal(await has(lost.key), true);
        await run(later(31 * 24 * 60));
        assert.equal(await has(lost.key), false);
        assert.equal(await has(saved.key), true);
    });

    test('a default picture that comes with the code is never deleted', async () => {
        const folder = 'public/sv/services';
        const [name] = await fs.readdir(new URL(`../seed-assets/${folder}/`, import.meta.url));
        await fs.mkdir(path.join(root, folder), { recursive: true });
        await fs.writeFile(path.join(root, folder, name), PNG);
        const d = await Dish.create({ image: `/api/v1/files/${folder}/${name}` });
        await Dish.deleteOne({ _id: d._id });
        assert.equal((await run()).deleted, 0);
        assert.equal(await has(`${folder}/${name}`), true);
    });

    test('if the database cannot be read completely, nothing is deleted', async () => {
        const a = await up();
        const d = await Dish.create({ image: a.url });
        await Dish.deleteOne({ _id: d._id });
        const real = mongoose.connection.db.listCollections;
        mongoose.connection.db.listCollections = () => { throw new Error('down'); };
        try { await assert.rejects(run()); } finally { mongoose.connection.db.listCollections = real; }
        assert.equal(await has(a.key), true);
    });

    test('keys are found in links, keys and longer text', () => {
        const n = 'a'.repeat(32);
        assert.deepEqual(fileKeysIn({ html: `<img src="/api/v1/files/public/x/${n}.webp?w=800">`, k: `private/kyc/${n}.pdf`, other: 'https://example.com/a.png' }), [`public/x/${n}.webp`, `private/kyc/${n}.pdf`]);
    });
});

describe('a developer PC keeps its files on the server', () => {
    let server; let root; let pcRoot; let onServer; let pc; let wrongPc; let base;
    before(async () => {
        root = await fs.mkdtemp(path.join(os.tmpdir(), 'srv-'));
        pcRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'pc-'));
        onServer = createFileStorage({ root });
        const app = express();
        const pass = (_q, _s, next) => next();
        for (const m of createFilesModule({ storage: onServer }).mounts({ auth: { authenticate: pass }, limiters: { sensitiveActionRateLimiter: pass } })) app.use(`/api${m.path}`, ...m.handlers);
        app.use((err, _q, res, _n) => res.status(err.statusCode || err.status || 500).json({ message: err.message }));
        server = http.createServer(app);
        await new Promise((r) => { server.listen(0, r); });
        base = `http://127.0.0.1:${server.address().port}`;
        const cfg = { ...config, upload: { ...config.upload, publicBaseUrl: base, remote: true } };
        pc = createFileStorage({ config: cfg, root: pcRoot });
        wrongPc = createFileStorage({ config: { ...cfg, auth: { ...config.auth, refreshSecret: 'another-secret' } }, root: pcRoot });
    });
    after(async () => { await new Promise((r) => { server.close(r); }); await fs.rm(root, { recursive: true, force: true }); await fs.rm(pcRoot, { recursive: true, force: true }); });

    test('upload, read, private read and delete all happen on the server; the PC keeps nothing', async () => {
        const a = await pc.put({ buffer: PNG, folder: 'dishes' });
        const doc = await pc.put({ buffer: PNG, folder: 'kyc', visibility: 'private' });
        assert.ok(a.url.startsWith(`${base}/api/v1/files/public/dishes/`));
        await fs.access(path.join(root, a.key));
        assert.deepEqual(await fs.readdir(pcRoot), []);
        assert.equal((await pc.readPublic(a.key)).type, 'image/webp');
        const q = Object.fromEntries(new URL(pc.signedUrl(doc.key)).searchParams);
        assert.equal((await pc.readPrivate(q)).type, 'image/webp');
        await pc.remove(a.key);
        await assert.rejects(fs.access(path.join(root, a.key)));
        await assert.rejects(pc.readPublic(a.key), (e) => e.statusCode === 404);
    });

    test('without the server\'s secret nothing can be written or deleted', async () => {
        const a = await onServer.put({ buffer: PNG, folder: 'dishes' });
        await assert.rejects(wrongPc.put({ buffer: PNG }), (e) => e.statusCode === 503 && /JWT_REFRESH_SECRET/.test(e.message));
        await assert.rejects(wrongPc.remove(a.key), (e) => e.statusCode === 503);
        await fs.access(path.join(root, a.key));
        for (const method of ['PUT', 'DELETE']) assert.equal((await fetch(`${base}/api/v1/files/sync?key=${a.key}&exp=${Date.now() + 1000}&sig=${'0'.repeat(64)}`, { method, ...(method === 'PUT' ? { body: PNG } : {}) })).status, 403);
    });
});
