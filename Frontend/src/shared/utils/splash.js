/**
 * The white Apnazo splash: one loading screen for the public site and the partner pages. index.html draws it before
 * any script has loaded; this file closes it, with a circle that shrinks on the logo, once the page under it is ready.
 *
 * <BrandSplash> (the Suspense fallback) says "still loading" while it is mounted. A wait after the first load brings
 * the splash back only when it is a long one, so a normal click shows nothing at all.
 */
const LATE_MS = 350 // a wait inside the app shorter than this shows no splash
const INTRO_MS = 850 // the first home page visit of a session: long enough to see the logo
const OUT_MS = 600 // the closing transition in index.html
const INTRO_KEY = "apnazo_intro_v2"

const current = () => document.getElementById("apz-splash")
const listeners = new Set()
let waiting = 0
let timer = 0
let minUntil = 0 // ms since the page started

try {
  if (location.pathname === "/" && !sessionStorage.getItem(INTRO_KEY)) {
    minUntil = INTRO_MS
    sessionStorage.setItem(INTRO_KEY, "1")
  }
} catch { /* private mode: no intro */ }

function close() {
  const el = current()
  if (!el) return
  el.removeAttribute("id") // from here on it counts as closed
  el.classList.add("is-out")
  setTimeout(() => el.remove(), OUT_MS + 50)
  listeners.forEach((fn) => fn())
  listeners.clear()
}

export const splashOpen = () => Boolean(current())

/** Runs fn when the splash starts to close; straight away when it is not open. Returns the cancel. */
export function onSplashClose(fn) {
  if (!splashOpen()) { fn(); return () => {} }
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Closes the splash unless something is still loading. The short wait covers one fallback handing over to the next. */
export function settleSplash() {
  if (waiting) return
  clearTimeout(timer)
  timer = setTimeout(() => { if (!waiting) close() }, Math.max(50, minUntil - performance.now()))
}

/** Something is loading, until the returned function is called. */
export function holdSplash() {
  waiting += 1
  clearTimeout(timer)
  timer = setTimeout(() => { if (waiting && !current()) window.__apzSplash?.(true) }, LATE_MS)
  return () => { waiting -= 1; settleSplash() }
}
