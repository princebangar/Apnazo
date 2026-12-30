/**
 * The road between two points, from Google's Routes API (the older Directions and Distance Matrix APIs are closed to new projects:
 * they answer REQUEST_DENIED for this one). Returns { metres, seconds, polyline }, or null with `onProblem(text)` told why.
 * It never throws, so a caller can always fall back to an estimate. `key` is the SERVER key from the admin's map settings.
 */
const URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const place = (p) => ({ location: { latLng: { latitude: Number(p.lat), longitude: Number(p.lng) } } });

export const googleRoute = async ({ origin, destination, key, withPolyline = false, timeoutMs = 5000, fetchImpl = globalThis.fetch, onProblem = () => {} }) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetchImpl(URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json', 'X-Goog-Api-Key': key,
                // only the fields asked for are billed and sent
                'X-Goog-FieldMask': `routes.distanceMeters,routes.duration${withPolyline ? ',routes.polyline.encodedPolyline' : ''}`,
            },
            body: JSON.stringify({ origin: place(origin), destination: place(destination), travelMode: 'DRIVE' }),
            signal: controller.signal,
        });
        const data = await res.json();
        if (data?.error) { onProblem(`${data.error.status || data.error.code}: ${data.error.message || ''}`); return null; }
        const route = data?.routes?.[0];
        if (!route) { onProblem('no route'); return null; } // normal off the road network
        const metres = route.distanceMeters === undefined ? 0 : Number(route.distanceMeters); // Google leaves out a zero
        const seconds = parseInt(route.duration ?? '0', 10);
        if (!Number.isFinite(metres) || metres < 0) { onProblem('no usable distance'); return null; }
        return { metres, seconds: Number.isFinite(seconds) ? seconds : 0, polyline: route.polyline?.encodedPolyline || '' };
    } catch (err) {
        onProblem(err?.message || String(err));
        return null;
    } finally {
        clearTimeout(timer);
    }
};
