import mongoose from 'mongoose';
import { ttlMemo } from '../../platform/cache/ttlMemo.js';

/**
 * The place to search around when the person's own position is not known (a new restaurant on the website, a phone with GPS off):
 * the middle of the area the platform delivers in, taken from the oldest active zone. Null before any zone is drawn.
 */
export const centreOf = (zone) => {
    const ring = (Array.isArray(zone?.coordinates) ? zone.coordinates : []).map((p) => [Number(p?.latitude), Number(p?.longitude)]).filter((p) => p.every(Number.isFinite));
    if (ring.length >= 3) {
        const mid = (i) => (Math.min(...ring.map((p) => p[i])) + Math.max(...ring.map((p) => p[i]))) / 2;
        return { lat: mid(0), lng: mid(1) };
    }
    const lat = Number(zone?.circle_center?.lat);
    const lng = Number(zone?.circle_center?.lng);
    return zone?.circle_center && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};

export const defaultArea = ttlMemo(5 * 60_000, async () => {
    for (const name of ['food_zones', 'qc_zones']) {
        const zones = await mongoose.connection.collection(name).find({ isActive: true }).sort({ createdAt: 1 }).limit(5).toArray();
        const found = zones.map(centreOf).find(Boolean);
        if (found) return found;
    }
    return null;
});
