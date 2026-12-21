import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createPlaceSearch } from '../placeSearch.js';

const quiet = { warn() {}, info() {}, error() {} };
const reply = { places: [{ id: 'p1', displayName: { text: 'Treasure Island Mall' }, formattedAddress: 'MG Road, Indore', location: { latitude: 22.72, longitude: 75.87 } }, { displayName: { text: 'no id' }, location: { latitude: 1, longitude: 2 } }] };
const mk = ({ key = 'K', body = reply, now = () => 0 } = {}) => {
    const calls = [];
    const fetchImpl = async (url, opts) => { calls.push({ url, headers: opts.headers, body: JSON.parse(opts.body) }); return { json: async () => body }; };
    return { calls, svc: createPlaceSearch({ fetchImpl, mapSettings: { getDistanceMatrixApiKey: async () => key }, now, log: quiet }) };
};

describe('place search (the drop box of a ride)', () => {
    test('asks Google with the server key, biased to the customer, and returns clean places', async () => {
        const { calls, svc } = mk();
        const r = await svc.search({ q: 'treasure', lat: 22.72, lng: 75.86 });
        assert.deepEqual(r, { ok: true, results: [{ id: 'p1', title: 'Treasure Island Mall', text: 'Treasure Island Mall, MG Road, Indore', lat: 22.72, lng: 75.87 }] });
        assert.equal(calls[0].body.textQuery, 'treasure');
        assert.deepEqual(calls[0].body.locationBias.circle, { center: { latitude: 22.72, longitude: 75.86 }, radius: 30000 });
        assert.equal(calls[0].headers['X-Goog-Api-Key'], 'K');
        assert.ok(!calls[0].url.includes('K&') && !calls[0].url.includes('key='), 'the key is never in an address');
    });
    test('the same text near the same place is asked once an hour', async () => {
        let t = 0;
        const { calls, svc } = mk({ now: () => t });
        await svc.search({ q: 'Palasia', lat: 22.7, lng: 75.8 });
        await svc.search({ q: 'palasia', lat: 22.7, lng: 75.8 });
        assert.equal(calls.length, 1);
        t = 61 * 60_000;
        await svc.search({ q: 'Palasia', lat: 22.7, lng: 75.8 });
        assert.equal(calls.length, 2);
    });
    test('short text, no key, a Google refusal: no results, never an error; an empty reply is a real empty answer', async () => {
        assert.deepEqual(await mk().svc.search({ q: 'a' }), { ok: true, results: [] });
        assert.deepEqual(await mk({ key: '' }).svc.search({ q: 'palasia' }), { ok: false, results: [] });
        assert.deepEqual(await mk({ body: { error: { status: 'PERMISSION_DENIED', message: 'Places API not enabled' } } }).svc.search({ q: 'palasia' }), { ok: false, results: [] });
        assert.deepEqual(await mk({ body: {} }).svc.search({ q: 'zzzz' }), { ok: true, results: [] });
    });
});
