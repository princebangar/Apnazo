import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { createFileStorage } from '../storage.js';
import { createSheetPhotos } from '../sheetPhotos.js';
import { fetchImage, isPublicAddress } from '../fetchImage.js';

describe('pictures of a bulk upload sheet', () => {
    let dir; let server; let base; let storage; let hits = 0;
    before(async () => {
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sheet-'));
        storage = createFileStorage({ root: dir, publicBaseUrl: 'https://x.test', remote: null });
        const jpg = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#c00' } }).jpeg().toBuffer();
        server = http.createServer((req, res) => {
            hits += 1;
            if (req.url === '/a.jpg') res.end(jpg);
            else if (req.url === '/moved') res.writeHead(302, { location: '/a.jpg' }).end();
            else if (req.url === '/loop') res.writeHead(302, { location: '/loop' }).end();
            else if (req.url === '/inside') res.writeHead(302, { location: 'http://10.0.0.1/' }).end();
            else if (req.url === '/page') res.end('<html>'.repeat(20));
            else if (req.url === '/big') res.end(Buffer.alloc(5000));
            else res.writeHead(404).end();
        });
        await new Promise((r) => server.listen(0, '127.0.0.1', r));
        base = `http://127.0.0.1:${server.address().port}`;
    });
    after(async () => { await new Promise((r) => server.close(r)); await fs.rm(dir, { recursive: true, force: true }); });
    const local = { allowAddress: (ip) => ip === '127.0.0.1', anyPort: true };

    test('only public addresses are reachable, by number, by name and after a redirect', async () => {
        for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.3', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', '::ffff:127.0.0.1', 'fe80::1', 'fc00::1', '2002:7f00:1::', '64:ff9b::7f00:1', 'x']) assert.equal(isPublicAddress(ip), false, ip);
        for (const ip of ['187.127.188.31', '8.8.8.8', '2606:4700::1111']) assert.equal(isPublicAddress(ip), true, ip);
        const before = hits;
        for (const link of [`${base}/a.jpg`, 'http://127.0.0.1/', 'http://0x7f000001/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://localhost/', 'ftp://example.com/a', 'file:///etc/passwd', 'http://u:p@8.8.8.8/']) {
            await assert.rejects(fetchImage(link), /not allowed/, link);
        }
        await assert.rejects(fetchImage(base.replace('127.0.0.1', 'localhost'), { anyPort: true }), /not allowed/, 'a name that points inside');
        assert.equal(hits, before, 'nothing was requested');
        await assert.rejects(fetchImage(`${base}/inside`, local), /not allowed/);
    });

    test('follows a redirect; stops at a loop, an error page and a file that is too large', async () => {
        assert.ok((await fetchImage(`${base}/moved`, local)).length > 100);
        await assert.rejects(fetchImage(`${base}/loop`, local), /too many/);
        await assert.rejects(fetchImage(`${base}/none`, local), /404/);
        await assert.rejects(fetchImage(`${base}/big`, { ...local, maxBytes: 1000 }), /larger/);
    });

    test('each picture is stored once as WebP; a bad one gives its own message; a deleted one is stored again', async () => {
        const save = createSheetPhotos({ storage, fetchPhoto: (u, o) => fetchImage(u, { ...o, ...local }) });
        const a = `${base}/a.jpg`;
        const got = await save([a, a, `${base}/page`, `${base}/none`, 'not a link'], 'dishes');
        assert.match(got(a).url, /\/public\/dishes\/[a-f0-9]{32}\.webp$/);
        assert.match(got(`${base}/page`).error, /picture itself/);
        assert.match(got(`${base}/none`).error, /could not be opened/);
        assert.match(got('not a link').error, /could not be opened/);
        assert.equal((await fs.readdir(path.join(dir, 'public/dishes'))).length, 1);
        assert.equal((await save([a], 'dishes'))(a).url, got(a).url);
        await fs.rm(path.join(dir, 'public/dishes'), { recursive: true });
        assert.notEqual((await save([a], 'dishes'))(a).url, got(a).url);
    });

    test('when time runs out the rest is reported, and the same sheet again carries on', async () => {
        let t = 0;
        const save = createSheetPhotos({ storage, budgetMs: 10, now: () => t, fetchPhoto: (u, o) => { t += 20; return fetchImage(`${base}/a.jpg`, { ...o, ...local }); } });
        const links = Array.from({ length: 9 }, (_, i) => `http://x/${i}`);
        const left = async () => { const got = await save(links, 'later'); return links.filter((l) => got(l).error).length; };
        const first = await left();
        assert.ok(first > 0 && first < 9);
        assert.ok((await left()) < first);
    });
});
