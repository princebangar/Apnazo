import { loadPref, savePref } from './storage';

/**
 * A place the customer chose on the map for browsing (no account needed): { lat, lng, label }.
 * It is what a guest, or someone who denied the location permission, uses to see restaurants. A saved address still wins.
 * Kept on the phone and shared between screens.
 */
const KEY = 'pref.pickedLocation';
let current = null;
let loaded = false;
let earlier = false; // the place came back from storage (picked on an earlier day), not picked in this session
const listeners = new Set();

export const getPickedLocation = () => current;
/** The place was picked before this launch: the phone's own location, once known, replaces it. */
export const pickedEarlier = () => !!current && earlier;
export const onPickedLocation = fn => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const setPickedLocation = place => {
  earlier = false;
  current = place && Number.isFinite(place.lat) && Number.isFinite(place.lng) ? { lat: place.lat, lng: place.lng, label: place.label || '' } : null;
  savePref(KEY, current);
  listeners.forEach(fn => fn(current));
};
export async function loadPickedLocation() {
  if (loaded) return current;
  loaded = true;
  const saved = await loadPref(KEY, null);
  if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lng) && !current) {
    current = saved;
    earlier = true;
    listeners.forEach(fn => fn(current));
  }
  return current;
}
