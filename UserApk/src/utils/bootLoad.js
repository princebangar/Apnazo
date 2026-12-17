import { prefetchFoodHome } from '../api/homeFeeds';
import { startEarlyLocation } from '../hooks/useDeliveryPoint';

/**
 * Started once when the splash appears: find where the customer is and fetch the Food tab's lists for it while the splash plays, so Home
 * paints with data (Home was the first to ask, about 2.2 s into the splash, and only then did the location and the lists start).
 *
 * Everyone is asked for the location here (the permission question shows on the splash when it is not given yet): the app opens on
 * where the customer is now, and a saved address is chosen only if they are at it.
 */
let started = false;
export function startBootLoad() {
  if (started) return;
  started = true;
  (async () => {
    await startEarlyLocation(prefetchFoodHome);
  })().catch(() => {});
}
