import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createPlaceSuggest, matchesAllWords, keepNearby } from '../placeSuggest.js';
import { centreOf } from '../defaultArea.js';

const quiet = { warn() {}, info() {}, error() {} };
const INDORE = { lat: 22.72, lng: 75.86 };
const p = (placeId, main, rest) => ({ placePrediction: { placeId, text: { text: `${main}, ${rest}` }, structuredFormat: { mainText: { text: main } }, distanceMeters: /^Indore/.test(rest) ? 3000 : 400000 } });
const VN_INDORE = p('indore-vijay-nagar', 'Vijay Nagar', 'Indore, Madhya Pradesh, India');
const VN_JABALPUR = p('jabalpur-vijay-nagar', 'Vijay Nagar', 'Jabalpur, Madhya Pradesh, India');

const mk = ({ around = [], wide = [], cities = [], districts = [], place, error, defaultNear } = {}) => {
    const calls = [];
    const fetchImpl = async (url, opts) => {
        const body = opts.body ? JSON.parse(opts.body) : null;
        calls.push({ url, body, headers: opts.headers });
        if (error) return { json: async () => ({ error }) };
        if (!body) return { json: async () => place };
        return { json: async () => ({ suggestions: body.locationRestriction ? around : body.includedPrimaryTypes ? (body.includedPrimaryTypes[0] === 'locality' ? cities : districts) : wide }) };
    };
    return { calls, svc: createPlaceSuggest({ fetchImpl, defaultNear, mapSettings: { getDistanceMatrixApiKey: async () => 'K' }, log: quiet }) };
};
const ids = (r) => r.results.map((x) => x.id);

describe('place suggestions stay in the person\'s own city', () => {
    test('"vijay nagar" typed in Indore: only Indore, and the rest of India is not even asked', async () => {
        const { calls, svc } = mk({ around: [VN_INDORE], wide: [VN_JABALPUR], cities: [p('town', 'Nagar', 'Rajasthan, India')] });
        assert.deepEqual(ids(await svc.suggest({ q: 'vijay nagar', ...INDORE })), ['indore-vijay-nagar']);
        assert.ok(!calls.some((c) => c.body.locationBias));
        assert.equal(calls[0].body.locationRestriction.circle.radius, 40000);
    });
    test('another city in the text brings that city, although something around partly matches', async () => {
        const { svc } = mk({ around: [p('shop', 'Vijay Nagar Jabalpur Sweets', 'Indore, India')], wide: [VN_INDORE, VN_JABALPUR], cities: [p('city', 'Jabalpur', 'Madhya Pradesh, India')], districts: [p('dist', 'Jabalpur', 'Madhya Pradesh, India')] });
        assert.deepEqual(ids(await svc.suggest({ q: 'Vijay Nagar Jabalpur', ...INDORE })), ['jabalpur-vijay-nagar']);
    });
    test('the bare name of another city lists that city first; a town that only starts with the text is not listed', async () => {
        const road = p('bhopal-road', 'Bhopal Road', 'Indore, India');
        const { svc } = mk({ around: [road], cities: [p('bhopal-city', 'Bhopal', 'Madhya Pradesh, India'), p('other', 'Bhopalpur', 'India')], districts: [p('dist', 'Bhopal District', 'India')] });
        assert.deepEqual(ids(await svc.suggest({ q: 'bhopal', ...INDORE })), ['bhopal-city', 'bhopal-road']);
    });
    test('a village elsewhere with the name of a local area does not come up', async () => {
        const { svc } = mk({ around: [p('palasia-indore', 'Palasia', 'Indore, India')], cities: [p('village', 'Palasia', 'Gujarat, India')] });
        assert.deepEqual(ids(await svc.suggest({ q: 'palasia', ...INDORE })), ['palasia-indore']);
    });
    test('nothing around: the rest of India', async () => {
        const { svc } = mk({ wide: [VN_JABALPUR] });
        assert.deepEqual(ids(await svc.suggest({ q: 'vijay nag jab', ...INDORE })), ['jabalpur-vijay-nagar']);
    });
    test('no position given: the middle of the delivery area is used and told back', async () => {
        const { calls, svc } = mk({ around: [VN_INDORE], defaultNear: async () => INDORE });
        assert.deepEqual((await svc.suggest({ q: 'vijay nagar' })).near, INDORE);
        assert.equal(calls[0].body.origin.latitude, INDORE.lat);
    });
    test('the same text is asked once; a refusal is ok:false, never an error', async () => {
        const { calls, svc } = mk({ around: [VN_INDORE] });
        await svc.suggest({ q: 'vijay nagar', ...INDORE });
        const asked = calls.length;
        await svc.suggest({ q: 'Vijay  Nagar', ...INDORE });
        assert.equal(calls.length, asked);
        assert.deepEqual(await mk({ error: { status: 'PERMISSION_DENIED' } }).svc.suggest({ q: 'vijay nagar', ...INDORE }), { ok: false, results: [], near: INDORE });
    });
});

describe('the picked place', () => {
    test('gives its position and address', async () => {
        const { svc } = mk({ place: { location: { latitude: 22.75, longitude: 75.89 }, formattedAddress: 'Vijay Nagar, Indore', addressComponents: [
            { longText: 'Vijay Nagar', types: ['sublocality', 'sublocality_level_1'] }, { longText: 'Indore', types: ['locality'] },
            { longText: 'Madhya Pradesh', shortText: 'MP', types: ['administrative_area_level_1'] }, { longText: '452010', types: ['postal_code'] }] } });
        const r = await svc.details({ id: 'indore-vijay-nagar' });
        assert.deepEqual([r.found, r.lat, r.lng, r.area, r.city, r.state, r.pincode], [true, 22.75, 75.89, 'Vijay Nagar', 'Indore', 'Madhya Pradesh', '452010']);
        assert.equal(r.components[2].short_name, 'MP');
    });
    test('a bad id is not sent to Google', async () => {
        const { calls, svc } = mk();
        assert.deepEqual(await svc.details({ id: '../x?y' }), { found: false });
        assert.equal(calls.length, 0);
    });
});

test('words match by their start, in any script and order', () => {
    assert.ok(matchesAllWords('nag vijay', 'Vijay Nagar, Indore'));
    assert.ok(matchesAllWords('विजय', 'विजय नगर, इंदौर'));
    assert.ok(!matchesAllWords('vijay jab', 'Vijay Nagar, Indore'));
});
test('results with a position: the near ones when they answer the text, otherwise the far ones that do', () => {
    const near = { text: 'Vijay Nagar, Indore', lat: 22.75, lng: 75.89 };
    const far = { text: 'Vijay Nagar, Jabalpur', lat: 23.18, lng: 79.9 };
    assert.deepEqual(keepNearby('vijay nagar', [far, near], INDORE), [near]);
    assert.deepEqual(keepNearby('vijay nagar jabalpur', [near, far], INDORE), [far]);
});
test('the middle of a drawn or a round zone', () => {
    assert.deepEqual(centreOf({ coordinates: [{ latitude: 1, longitude: 1 }, { latitude: 3, longitude: 1 }, { latitude: 3, longitude: 5 }] }), { lat: 2, lng: 3 });
    assert.deepEqual(centreOf({ coordinates: [], circle_center: { lat: 22, lng: 75 } }), { lat: 22, lng: 75 });
    assert.equal(centreOf({}), null);
});
