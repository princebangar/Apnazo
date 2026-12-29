import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createErrorHandler, DB_DOWN_MESSAGE } from '../errorHandler.js';
import { FeatureFlags, getFeatureFlags, clearFeatureFlagsCache } from '../../../core/settings/featureFlags.js';

const quiet = { warn() {}, error() {} };
const answer = (err, isProd = false) => {
    const out = {};
    const res = { status(s) { out.status = s; return res; }, json(b) { out.body = b; }, set() {} };
    createErrorHandler({ isProd, upload: {}, http: {} })(err, { method: 'GET', originalUrl: '/x', log: quiet }, res, () => {});
    return out;
};
const { MongoNetworkError, MongoServerSelectionError } = mongoose.mongo;

describe('the database cannot be reached', () => {
    test('a plain sentence and 503, never the library text, in development and production', () => {
        const buffering = new mongoose.Error('Operation `admins.findOne()` buffering timed out after 10000ms');
        const selection = new mongoose.Error.MongooseServerSelectionError('getaddrinfo ENOTFOUND shard.example.net');
        const poolCleared = Object.assign(new Error('Connection pool for shard:27017 was cleared'), { name: 'MongoPoolClearedError' });
        for (const err of [new MongoNetworkError('connection 5 to 1.2.3.4:27017 closed'), new MongoServerSelectionError('x', {}), buffering, selection, poolCleared]) {
            for (const isProd of [false, true]) {
                const { status, body } = answer(err, isProd);
                assert.equal(status, 503, err.name);
                assert.equal(body.message, DB_DOWN_MESSAGE);
                assert.equal(body.code, 'DATABASE_UNAVAILABLE');
            }
        }
    });

    test('a duplicate key and an ordinary mongoose error are not taken for an outage', () => {
        assert.equal(answer(Object.assign(new Error('E11000'), { name: 'MongoServerError', code: 11000 })).status, 409);
        assert.equal(answer(new mongoose.Error('something else')).status, 500);
    });

    test('a module that is off stays off: the last known feature flags are kept', async (t) => {
        clearFeatureFlagsCache();
        let up = true;
        let state = 1;
        Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => state });
        t.after(() => { delete mongoose.connection.readyState; });
        t.mock.method(FeatureFlags, 'findById', () => ({ lean: async () => { if (!up) throw new Error('down'); return { taxi: false, services: false }; } }));
        const known = { food: true, taxi: false, qc: true, services: false };
        assert.deepEqual(await getFeatureFlags(), known);
        state = 0; // disconnected
        assert.deepEqual(await getFeatureFlags(), known);
        state = 1; up = false; // connected, but the read fails
        const now = Date.now();
        t.mock.method(Date, 'now', () => now + 60_000);
        assert.deepEqual(await getFeatureFlags(), known);
        clearFeatureFlagsCache(); // never known: all on
        assert.deepEqual(await getFeatureFlags(), { food: true, taxi: true, qc: true, services: true });
        clearFeatureFlagsCache();
    });
});
