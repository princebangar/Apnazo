/** Straight-line distance in km between two { lat, lng } points. */
export const distanceKm = (a, b) => {
  if (!a || !b || [a.lat, a.lng, b.lat, b.lng].some(v => typeof v !== 'number' || Number.isNaN(v))) return null;
  const R = 6371;
  const rad = d => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
/** About how far the road is: 1.4 times the straight line, the same as the server uses. Null when a point is missing. */
export const roadKm = (a, b) => {
  const km = distanceKm(a, b);
  return km == null ? null : km * 1.4;
};
export const kmLabel = km => (km == null ? '—' : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`);
/** Rough ride time at city speed (~20 km/h), shown as an estimate only. */
export const etaMinutes = km => (km == null ? null : Math.max(1, Math.round((km / 20) * 60)));
