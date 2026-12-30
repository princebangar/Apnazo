import { logger } from '../../../../platform/logger/logger.js';
import { mapSettings as defaultMapSettings } from '../../../../core/settings/mapSettings.js';
import { googleRoute } from '../../../../core/tracking/googleRoute.js';
import { roadKmEstimate } from '../../../../core/zones/geo.js';

/**
 * The road route for the leg the rider is on: to the restaurant before pickup, to the customer after. Used by the
 * customer's tracking map (origin = the rider's last ping) and can be used by the rider's trip screen (origin = the
 * phone's position).
 *
 * The Google key is the SERVER key (map settings), never one shipped in an app. The answer always carries the
 * origin, even when no polyline can be built, because the customer map places the rider marker from it. A Google
 * failure is cosmetic: it never fails the screen. Results are cached per order, leg and ~100 m of origin for 20 s, so a
 * map polling every few seconds does not pay Google for every poll.
 */
const TTL_MS = 20_000;
const MAX_CACHE = 2000;
const minutes = (seconds) => Math.max(1, Math.round(seconds / 60)); // never "0 min": the apps read that as unknown

const pointOf = (geo) => {
    const c = geo?.coordinates;
    if (!Array.isArray(c) || c.length < 2) return null;
    const lng = Number(c[0]); const lat = Number(c[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
    return { lat, lng };
};

/** Which leg: before pickup the rider is heading to the restaurant. */
export const legOf = (order) => {
    if (['picked_up', 'reached_drop', 'delivered'].includes(order?.orderStatus)) return 'customer';
    const phase = order?.deliveryState?.currentPhase;
    return phase === 'en_route_to_delivery' || phase === 'at_drop' ? 'customer' : 'restaurant';
};

export const createOrderRoute = ({ fetchImpl = (...a) => fetch(...a), mapSettings = defaultMapSettings, now = Date.now, log = logger } = {}) => {
    const cache = new Map();

    /**
     * @param order   lean order with restaurantId populated (location) and deliveryAddress
     * @param origin  { lat, lng } or null
     * @param target  'restaurant' | 'customer' | undefined (decided from the order's phase)
     */
    const routeFor = async ({ order, origin, target }) => {
        const leg = target === 'restaurant' || target === 'customer' ? target : legOf(order);
        const destination = leg === 'restaurant' ? pointOf(order?.restaurantId?.location) : pointOf(order?.deliveryAddress?.location);
        const base = { target: leg, origin: origin || null, destination: destination || null, polyline: '', durationMins: null, distanceKm: null };
        if (!origin || !destination) return base;

        const key = `${order._id}|${leg}|${origin.lat.toFixed(3)},${origin.lng.toFixed(3)}`;
        const hit = cache.get(key);
        if (hit && now() - hit.at < TTL_MS) return { ...hit.value, origin };

        // no road from Google: the straight line times 1.4 at 20 km/h, so the customer still sees about how far and how long
        const estimate = () => {
            const km = roadKmEstimate(origin.lat, origin.lng, destination.lat, destination.lng);
            return { ...base, durationMins: minutes(km * 180), distanceKm: Number(km.toFixed(2)), estimated: true };
        };
        const apiKey = await mapSettings.getDistanceMatrixApiKey();
        if (!apiKey) return estimate();
        const road = await googleRoute({
            origin, destination, key: apiKey, withPolyline: true, timeoutMs: 4000, fetchImpl,
            onProblem: (why) => log.warn(`Route lookup for order ${order?._id}: ${why}`),
        });
        if (!road) return estimate();
        const value = { ...base, polyline: road.polyline, durationMins: minutes(road.seconds), distanceKm: Number((road.metres / 1000).toFixed(2)) };
        if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
        cache.set(key, { at: now(), value });
        return value;
    };

    return { routeFor, pointOf };
};
