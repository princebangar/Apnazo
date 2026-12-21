import { logger } from '../../platform/logger/logger.js';
import { haversineKm } from '../zones/geo.js';
import { mapSettings as defaultMapSettings } from '../settings/mapSettings.js';

/**
 * Suggestions while a person types a place, for the apps and the website ("vijay nagar"), from Google's Places API (New).
 *
 * The rule, the same everywhere: only places AROUND the person are suggested. "Vijay Nagar" typed in Indore gives Indore's, never
 * Jabalpur's. Another city's places come only when the text itself asks for them, which is when
 *   - the text is, or ends with, the name of another city ("jabalpur", "vijay nagar jabalpur"), or
 *   - nothing around matches every typed word.
 * A city is a town that a district is named after: villages share names with areas everywhere (Indore's Palasia is also a village
 * in Gujarat), and must not come up.
 *
 * Suggestions carry no position (Google bills that separately); `details` gives it for the one that is picked. Both use the SERVER
 * key. A failure is { ok: false }, and the caller falls back to its own free lookup.
 */
const AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete';
const DETAILS_URL = 'https://places.googleapis.com/v1/places/';
const AROUND_M = 40_000;
const TTL_MS = 60 * 60_000;
const MAX_CACHE = 3000;
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;
const SESSION = /^[A-Za-z0-9_-]{8,36}$/;

const wordsOf = (s) => String(s || '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
/** Every typed word starts a word of the place's text ("vijay nag" matches "Vijay Nagar, Indore"). */
export const matchesAllWords = (query, text) => {
    const have = wordsOf(text);
    return wordsOf(query).every((w) => have.some((h) => h.startsWith(w)));
};
/** The nearby suggestions, unless only the wider ones answer what was typed. */
export const chooseNearby = (query, around, wide) => {
    if (around.some((r) => matchesAllWords(query, r.text))) return around;
    const asked = wide.filter((r) => matchesAllWords(query, r.text));
    if (asked.length) return asked;
    return around.length ? around : wide;
};
const sameName = (a, b) => wordsOf(a).join(' ') === wordsOf(b).join(' ');
const TWO_WORD_CITIES = new Set(['new delhi', 'navi mumbai', 'greater noida', 'port blair']);
const parts = (text) => String(text || '').split(',');

const remember = (cache, key, value, at) => {
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
    cache.set(key, { at, value });
    return value;
};

export const createPlaceSuggest = ({ fetchImpl = (...a) => fetch(...a), mapSettings = defaultMapSettings, defaultNear = async () => null, now = Date.now, log = logger } = {}) => {
    const cache = new Map();
    const placeCache = new Map();
    const cityCache = new Map();

    const ask = async (key, body) => {
        const res = await fetchImpl(AUTOCOMPLETE_URL, {
            method: 'POST', signal: AbortSignal.timeout(5000),
            headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': key },
            body: JSON.stringify({ includedRegionCodes: ['in'], languageCode: 'en', ...body }),
        });
        const data = await res.json();
        if (data?.error) throw new Error(`${data.error.status || res.status}: ${data.error.message || ''}`);
        return (data?.suggestions || []).map((s) => s.placePrediction).filter((p) => p?.placeId).map((p) => ({
            id: p.placeId,
            title: String(p.structuredFormat?.mainText?.text || p.text?.text || '').slice(0, 120),
            text: String(p.text?.text || '').slice(0, 300),
            distanceKm: Number.isFinite(p.distanceMeters) ? Math.round(p.distanceMeters / 100) / 10 : null,
        }));
    };

    /** The city the text is, or ends with: { name, row }, or null. Each word is looked up once a day per area. */
    const cityIn = async (key, text, origin) => {
        const words = wordsOf(text);
        const lastTwo = words.slice(-2).join(' ');
        const name = TWO_WORD_CITIES.has(lastTwo) ? lastTwo : words[words.length - 1] || '';
        if (name.length < 4) return null;
        const at = `${name}|${Math.round(origin.latitude)},${Math.round(origin.longitude)}`; // how far it is depends on where the person is
        const hit = cityCache.get(at);
        if (hit && now() - hit.at < 24 * TTL_MS) return hit.value;
        const [towns, districts] = await Promise.all([
            ask(key, { input: name, origin, includedPrimaryTypes: ['locality'] }),
            TWO_WORD_CITIES.has(name) ? null : ask(key, { input: name, origin, includedPrimaryTypes: ['administrative_area_level_3', 'administrative_area_level_2'] }),
        ]);
        const row = towns.find((c) => sameName(c.title, name));
        const real = row && (!districts || districts.some((d) => wordsOf(d.title)[0] === name));
        return remember(cityCache, at, real ? { name, row } : null, now());
    };

    /** @param {{ q: string, lat?: number, lng?: number, session?: string }} p -> { ok, results: [{ id, title, text, distanceKm }], near } */
    const suggest = async ({ q, lat, lng, session }) => {
        const text = String(q || '').trim().replace(/\s+/g, ' ').slice(0, 100);
        const given = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
        const near = given ? { lat, lng } : await Promise.resolve(defaultNear()).catch(() => null);
        if (text.length < 2) return { ok: true, results: [], near };
        const id = `${text.toLowerCase()}|${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`;
        const hit = cache.get(id);
        if (hit && now() - hit.at < TTL_MS) return hit.value;

        const key = await mapSettings.getDistanceMatrixApiKey();
        if (!key) return { ok: false, results: [], near };
        const base = { input: text, ...(SESSION.test(session || '') ? { sessionToken: session } : {}) };
        try {
            if (!near) return remember(cache, id, { ok: true, results: (await ask(key, base)).slice(0, 6), near }, now());
            const origin = { latitude: near.lat, longitude: near.lng };
            const circle = { circle: { center: origin, radius: AROUND_M } };
            const wider = () => ask(key, { ...base, origin, locationBias: circle });
            const [around, city] = await Promise.all([ask(key, { ...base, origin, locationRestriction: circle }), cityIn(key, text, origin)]);
            const answers = around.filter((r) => matchesAllWords(text, r.text));
            const away = city && city.row.distanceKm * 1000 > AROUND_M;
            let chosen = null;
            if (away && sameName(city.name, text)) {
                chosen = [city.row, ...answers.filter((r) => r.id !== city.row.id)];
            } else if (away) {
                const there = (await wider()).filter((r) => (r.distanceKm === null || r.distanceKm * 1000 > AROUND_M) && parts(r.text).some((p) => sameName(p, city.name)));
                if (there.length) chosen = there;
            }
            if (!chosen) chosen = answers.length ? around : chooseNearby(text, around, await wider());
            return remember(cache, id, { ok: true, results: chosen.slice(0, 6), near }, now());
        } catch (err) {
            log.warn(`Place suggestions failed: ${err.message}`);
            return { ok: false, results: [], near };
        }
    };

    /** Where a suggestion is, and its address. `components` keeps Google's classic address_components names the website reads. */
    const details = async ({ id, session }) => {
        const none = { found: false };
        if (!PLACE_ID.test(String(id || ''))) return none;
        const hit = placeCache.get(id);
        if (hit && now() - hit.at < 24 * TTL_MS) return hit.value;
        const key = await mapSettings.getDistanceMatrixApiKey();
        if (!key) return none;
        try {
            const url = `${DETAILS_URL}${encodeURIComponent(id)}?languageCode=en${SESSION.test(session || '') ? `&sessionToken=${session}` : ''}`;
            const res = await fetchImpl(url, { signal: AbortSignal.timeout(5000), headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'id,location,formattedAddress,addressComponents' } });
            const data = await res.json();
            const lat = Number(data?.location?.latitude);
            const lng = Number(data?.location?.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                if (data?.error) log.warn(`Place details failed: ${data.error.status || res.status}: ${data.error.message || ''}`);
                return none;
            }
            const components = (data.addressComponents || []).map((c) => ({ long_name: c.longText || '', short_name: c.shortText || '', types: c.types || [] }));
            const pick = (...types) => components.find((c) => types.some((t) => c.types.includes(t)))?.long_name || '';
            return remember(placeCache, id, {
                found: true, id, lat, lng, text: data.formattedAddress || '',
                road: [pick('street_number', 'premise', 'subpremise'), pick('route')].filter(Boolean).join(', '),
                area: pick('sublocality_level_1', 'sublocality', 'neighborhood', 'sublocality_level_2'),
                city: pick('locality', 'administrative_area_level_2'), state: pick('administrative_area_level_1'), pincode: pick('postal_code'),
                components,
            }, now());
        } catch (err) {
            log.warn(`Place details failed: ${err.message}`);
            return none;
        }
    };

    return { suggest, details };
};

/** Results with a position: those within ~45 km when any of them answers the whole text, otherwise the farther ones that do. */
export const keepNearby = (query, results, near) => {
    if (!near) return results;
    const km = (r) => haversineKm(near.lat, near.lng, r.lat, r.lng);
    return chooseNearby(query, results.filter((r) => km(r) <= 45), results.filter((r) => km(r) > 45));
};
