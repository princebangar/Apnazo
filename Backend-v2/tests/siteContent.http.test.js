import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startAdminApp } from './helpers/adminHarness.js';
import { FeatureFlags, clearFeatureFlagsCache } from '../src/core/settings/featureFlags.js';

/** Master > Website: what the admin saves for the public pages, and what the website is given. */
describe('site content (real app)', () => {
    let app; let sa;
    before(async () => { app = await startAdminApp(); }, { timeout: 180000 });
    after(async () => { await app?.stop(); });
    beforeEach(async () => { await app.db.clear(); clearFeatureFlagsCache(); sa = await app.superAdmin(); });

    const path = (page) => `/platform/settings/site-content/${page}`;
    const put = (page, content, rev = 0) => app.call('PUT', path(page), { token: sa.token, body: { content, rev } });
    const site = async () => (await app.call('GET', '/site-content')).body.data;

    test('nothing saved: the website gets nothing and keeps its built-in content', async () => {
        assert.deepEqual(await site(), {});
        const r = await app.call('GET', path('landing'), { token: sa.token });
        assert.equal(r.status, 200, r.text);
        assert.equal(r.body.data.content, null);
        assert.equal(r.body.data.rev, 0);
    });

    test('a save is public at once, word for word, lists and false included', async () => {
        const content = { hero: { sub: 'Food & groceries < 30 min', on: false }, services: [{ key: 'food', soon: false, covers: [['Leaf', 'Veg']] }], sections: [{ id: 'faq', on: false }], faq: [] };
        const r = await put('landing', content);
        assert.equal(r.status, 200, r.text);
        assert.equal(r.body.data.rev, 1);
        assert.deepEqual(await site(), { landing: content });
        await put('partner', { hero: { tag: 'Hub' } });
        assert.deepEqual(Object.keys(await site()).sort(), ['landing', 'partner']);
    });

    test('a save from an old copy is refused and changes nothing', async () => {
        await put('landing', { a: 'one' });
        assert.equal((await put('landing', { a: 'two' }, 1)).status, 200);
        assert.equal((await put('landing', { a: 'late' }, 1)).status, 409);
        assert.equal((await put('landing', { a: 'late' }, 0)).status, 409);
        assert.deepEqual((await site()).landing, { a: 'two' });
    });

    test('code links, odd field names, unknown pages and oversized content are refused', async () => {
        for (const bad of ['javascript:alert(1)', ' java\tscript:alert(1)', 'data:text/html,x', 'vbscript:x']) assert.equal((await put('landing', { list: [{ to: bad }] })).status, 400, bad);
        assert.equal((await put('landing', { text: 'Data: safe with us' })).status, 200);
        assert.equal((await put('partner', { 'a.b': 1 })).status, 400);
        assert.equal((await put('partner', { a: 'x'.repeat(3001) })).status, 400);
        assert.equal((await put('partner', { a: Array(81).fill('x') })).status, 400);
        assert.equal((await put('partner', [])).status, 400);
        assert.equal((await put('nope', { a: 1 })).status, 404);
        assert.equal((await app.call('PUT', path('partner'), { token: sa.token, body: { content: { a: 1 } } })).status, 400);
    });

    test('no sign-in, no saving; the public read works with every module switched off', async () => {
        assert.ok([401, 403].includes((await app.call('PUT', path('landing'), { body: { content: {}, rev: 0 } })).status));
        assert.ok([401, 403].includes((await app.call('GET', path('landing'))).status));
        await FeatureFlags.updateOne({ _id: 'flags' }, { $set: { food: false, qc: false, taxi: false, services: false } }, { upsert: true });
        clearFeatureFlagsCache();
        assert.equal((await app.call('GET', '/site-content')).status, 200);
    });
});
