import { haversineKm, ROAD_FACTOR } from '../zones/geo.js';
import { googleRoute } from './googleRoute.js';
import { logger } from '../../platform/logger/logger.js';

/**
 * How far the rider actually has to travel, for delivery pricing and delivery radius.
 *
 * Pricing used the straight-line distance. Riders do not fly: on a real order the straight line
 * was 6.28 km and the road 12.66 km (hill switchbacks), so the order was charged from the 6-8 km
 * slab instead of the 12-15 km one and the rider was underpaid for the same trip.
 *
 * Road distance comes from Google (googleRoute.js). Two things make that safe in the pricing path:
 *
 *  - CACHED. Pricing runs on every cart view and edit, not only at checkout, so an uncached lookup
 *    would bill Google many times per order for an answer that cannot change.
 *  - NEVER HARD-FAILS. A missing key, an error, a timeout or "no route" falls back to the straight
 *    line scaled by a road factor, not to bare straight line: an estimate that is roughly right
 *    beats a number that is reliably ~40% low.
 *
 * The source is returned so the fee breakdown records how its distance was measured.
 *
 * A change from the old code: a road result is cached for 24 h as before, but an ESTIMATE (Google
 * unreachable or no key yet) is cached for one minute only. Caching a degraded answer for a day
 * meant an outage, or a key that had not been set up yet, priced every repeat of that trip wrongly
 * long after Google was back.
 */

const round2 = (n) => Math.round(Number(n) * 100) / 100;
const isPoint = (p) => p && p.lat !== null && p.lng !== null && p.lat !== '' && p.lng !== ''
    && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))
    && Math.abs(Number(p.lat)) <= 90 && Math.abs(Number(p.lng)) <= 180;

/**
 * @param {object} deps
 * @param {() => Promise<string|null>} deps.getApiKey  the Google key (read from admin settings, so it can change without a deploy)
 * @param {typeof fetch} [deps.fetchImpl]
 * @param {number} [deps.roadFactor]   multiplier for the fallback estimate (1.4 is flat terrain; hill roads run higher)
 * @param {'road'|'straight'} [deps.source]  'straight' prices on straight line again without a redeploy
 */
export const createDistanceResolver = ({
    getApiKey,
    fetchImpl = globalThis.fetch,
    roadFactor = ROAD_FACTOR,
    source = 'road',
    now = Date.now,
    log = logger,
    roadTtlMs = 24 * 60 * 60 * 1000,
    estimateTtlMs = 60 * 1000,
    maxEntries = 5000,
    timeoutMs = 5000,
} = {}) => {
    const cache = new Map();

    // 4 decimals is about 11 m: finer than a pinned address, coarse enough that repeated views share one entry.
    const keyOf = (a, b) => `${Number(a.lat).toFixed(4)},${Number(a.lng).toFixed(4)}|${Number(b.lat).toFixed(4)},${Number(b.lng).toFixed(4)}`;

    const read = (key) => {
        const hit = cache.get(key);
        if (!hit) return null;
        if (now() > hit.expiresAt) { cache.delete(key); return null; }
        return hit.value;
    };
    const write = (key, value, ttl) => {
        if (cache.size >= maxEntries) cache.delete(cache.keys().next().value); // oldest first
        cache.set(key, { value, expiresAt: now() + ttl });
    };

    const fetchRoadKm = async (origin, destination) => {
        let apiKey;
        try {
            apiKey = await getApiKey?.();
        } catch (err) {
            log.warn(`[delivery-distance] could not read the Google key: ${err.message}`);
            return null;
        }
        if (!apiKey) {
            log.warn('[delivery-distance] no Google Maps key; using scaled straight-line distance');
            return null;
        }

        const road = await googleRoute({ origin, destination, key: apiKey, timeoutMs, fetchImpl, onProblem: (why) => log.warn(`[delivery-distance] ${why}`) });
        return road ? road.metres / 1000 : null;
    };

    /**
     * @param {{lat:number,lng:number}} origin       restaurant
     * @param {{lat:number,lng:number}} destination  customer
     * @returns {Promise<{km:number, source:'road'|'straight_line'|'straight_line_estimated'|'unknown'}>}
     */
    const resolveDeliveryDistanceKm = async (origin, destination) => {
        if (!isPoint(origin) || !isPoint(destination)) return { km: 0, source: 'unknown' };

        const straightKm = haversineKm(Number(origin.lat), Number(origin.lng), Number(destination.lat), Number(destination.lng));
        if (source === 'straight') return { km: round2(straightKm), source: 'straight_line' };

        const key = keyOf(origin, destination);
        const cached = read(key);
        if (cached) return cached;

        const roadKm = await fetchRoadKm(origin, destination);
        if (roadKm !== null) {
            const result = { km: round2(roadKm), source: 'road' };
            write(key, result, roadTtlMs);
            return result;
        }
        // Never bare straight line: that is the bug being fixed.
        const estimate = { km: round2(straightKm * roadFactor), source: 'straight_line_estimated' };
        write(key, estimate, estimateTtlMs);
        return estimate;
    };

    return { resolveDeliveryDistanceKm, clear: () => cache.clear(), size: () => cache.size };
};
