// React.lazy that can be loaded ahead of time. Once its module is in, the component renders straight away instead
// of suspending, so a page switch (restaurant sign-in <-> store sign-in, hub -> sign-in) shows no loader at all.
// Each wrapper can register under a key, so code that must not import the route files can still warm them up.
import { createElement, lazy, useState } from "react"

const registry = new Map()

export function lazyWithPreload(key, factory) {
  let Loaded = null
  let pending = null
  const load = () => {
    if (!pending) pending = factory().then((m) => { Loaded = m.default; return m }, (e) => { pending = null; throw e })
    return pending
  }
  const Lazy = lazy(load)
  function Preloadable(props) {
    // fixed per mount: switching from the lazy to the loaded type later would remount the page
    const [Component] = useState(() => Loaded || Lazy)
    return createElement(Component, props)
  }
  Preloadable.preload = load
  if (key) registry.set(key, load)
  return Preloadable
}

/** Loads the registered pages one after another (a later key may only register once an earlier one is in). */
export async function preloadPages(...keys) {
  for (const key of keys) {
    const load = registry.get(key)
    if (!load) return
    try { await load() } catch { return }
  }
}

/** preloadPages, when the browser is idle. */
export function preloadWhenIdle(...keys) {
  const run = () => { preloadPages(...keys) }
  if (typeof window === "undefined") return
  if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 2000 })
  else window.setTimeout(run, 600)
}

/** Loads every page given, one after another when the browser is idle; one that fails is skipped (it loads on click). */
export function preloadAllWhenIdle(keys) {
  if (typeof window === "undefined") return
  const run = async () => {
    for (const key of keys) {
      const load = registry.get(key)
      if (!load) continue
      try { await load() } catch { /* loads again when opened */ }
    }
  }
  if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 2500 })
  else window.setTimeout(run, 800)
}
