import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { createCustomerOrders } from '../customerOrders.service.js';
import { createOrderRoute } from '../orderRoute.js';

const uid = new mongoose.Types.ObjectId();
const oid = new mongoose.Types.ObjectId();
const rid = new mongoose.Types.ObjectId();

const order = (over = {}) => ({
    _id: oid,
    orderStatus: 'confirmed',
    deliveryAddress: { location: { coordinates: [75.9, 22.7] } },
    restaurantId: { restaurantName: 'R', location: { coordinates: [75.8, 22.72] } },
    dispatch: {},
    ...over,
});

const build = (o, calls, answer) => {
    const Order = { findOne: () => ({ select: () => ({ populate: () => ({ lean: async () => o }) }) }) };
    const Partner = { findById: () => ({ select: () => ({ lean: async () => null }) }) };
    const fetchImpl = answer || (async (url, init) => {
        calls.push(JSON.parse(init.body));
        return { json: async () => ({ routes: [{ polyline: { encodedPolyline: 'abc' }, duration: '600s', distanceMeters: 2500 }] }) };
    });
    const routes = createOrderRoute({ fetchImpl, mapSettings: { getDistanceMatrixApiKey: async () => 'k' } });
    return createCustomerOrders({ Order, Partner, routes });
};

describe('customer order route', () => {
    test('no rider yet: the planned road from the restaurant to the customer, as a preview with no rider position or arrival time', async () => {
        const calls = [];
        const r = await build(order(), calls).route(uid, oid, {});
        assert.equal(r.preview, true);
        assert.equal(r.origin, null);
        assert.equal(r.durationMins, null);
        assert.equal(r.polyline, 'abc');
        assert.equal(r.distanceKm, 2.5);
        assert.deepEqual(calls[0].origin.location.latLng, { latitude: 22.72, longitude: 75.8 });
        assert.deepEqual(calls[0].destination.location.latLng, { latitude: 22.7, longitude: 75.9 });
    });

    test('a rider has accepted: the rider position and arrival time, not a preview', async () => {
        const o = order({ dispatch: { status: 'accepted', deliveryPartnerId: rid }, lastRiderLocation: { coordinates: [75.85, 22.71] } });
        const r = await build(o, []).route(uid, oid, {});
        assert.equal(r.preview, undefined);
        assert.deepEqual(r.origin, { lat: 22.71, lng: 75.85 });
        assert.equal(r.durationMins, 10);
    });

    test('Google refuses: about how far and how long is still shown, never an empty answer', async () => {
        const o = order({ dispatch: { status: 'accepted', deliveryPartnerId: rid }, lastRiderLocation: { coordinates: [75.85, 22.71] } });
        const r = await build(o, [], async () => ({ json: async () => ({ error: { code: 403, status: 'PERMISSION_DENIED', message: 'x' } }) })).route(uid, oid, {});
        assert.equal(r.polyline, '');
        assert.ok(r.distanceKm > 0 && r.durationMins >= 1);
    });

    test('a finished order has no route preview', async () => {
        const r = await build(order({ orderStatus: 'delivered' }), []).route(uid, oid, {});
        assert.equal(r.preview, undefined);
        assert.equal(r.polyline, '');
    });
});
