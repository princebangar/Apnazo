import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import '../src/registry.js'; // every module's models, as the server loads them
import { connectMongo, disconnectMongo } from '../src/platform/db/mongo.js';
import { ensureModuleCollections } from '../src/platform/db/moduleCollections.js';

/** A module that is off leaves no empty collections; switching it on makes them, with their unique indexes. */
describe('collections of modules that are off', () => {
    let replSet;
    const names = async () => (await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
    before(async () => {
        replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
        await connectMongo(replSet.getUri());
        await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).init()));
    }, { timeout: 180000 });
    after(async () => { await disconnectMongo(); await replSet?.stop(); });

    test('taxi and services make nothing while off; food, quick commerce and the core are ready', async () => {
        await ensureModuleCollections({ food: true, qc: true, taxi: false, services: false });
        const all = await names();
        assert.deepEqual(all.filter((n) => /^(taxi|sv_|payment_taxi_)/.test(n)), []);
        for (const n of ['food_orders', 'qc_orders', 'users', 'food_delivery_partners']) assert.ok(all.includes(n), n);
    });

    test('switched on: every collection of that module, with its indexes, and only that module', async () => {
        await ensureModuleCollections({ taxi: true, services: false });
        const all = await names();
        assert.ok(all.includes('taxirides') && all.includes('taxidrivers') && all.includes('payment_taxi_payments'));
        assert.deepEqual(all.filter((n) => n.startsWith('sv_')), []);
        const models = mongoose.modelNames().map((n) => mongoose.model(n)).filter((m) => m.collection.name.startsWith('taxi'));
        for (const m of models) {
            const made = await m.collection.indexes();
            assert.ok(made.length >= m.schema.indexes().length, `${m.collection.name} indexes`);
        }
    });
});
