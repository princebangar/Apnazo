// Light / dark for the partner panel (desktop and phone pages inside it). The choice is kept per browser.
// The class sits on <body> next to .partner-ui, so dialogs rendered in portals switch too (see partner-ui.css).

const KEY = "partner_panel_theme"

export const readPanelDark = () => {
  try { return localStorage.getItem(KEY) === "dark" } catch { return false }
}

export const applyPanelDark = (dark) => document.body.classList.toggle("pd-dark", Boolean(dark))

/** Switches the theme with a circle growing from (x, y), where available; an instant switch otherwise. */
export function togglePanelDark(x, y) {
  const next = !document.body.classList.contains("pd-dark")
  const apply = () => {
    try { localStorage.setItem(KEY, next ? "dark" : "light") } catch { /* private mode */ }
    applyPanelDark(next)
  }
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  if (!document.startViewTransition || reduce) { apply(); return next }
  const root = document.documentElement
  root.classList.add("pd-theme-switch")
  const t = document.startViewTransition(apply)
  t.ready.then(() => {
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 480, easing: "cubic-bezier(0.4, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
    )
  }).catch(() => {})
  t.finished.finally(() => root.classList.remove("pd-theme-switch"))
  return next
}
