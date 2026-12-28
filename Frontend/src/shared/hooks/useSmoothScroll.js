import { useEffect } from "react"
import Lenis from "lenis"

const STEP = 110 // px one wheel event may add: a small turn stays a small move, whatever the mouse driver sends
const LEAD = 0.85 // the page may run at most this share of the screen ahead, so a hard spin does not fly past sections

/**
 * Smooth wheel scrolling for the public pages (landing, partner pages, Partner Hub).
 * A mouse wheel glides instead of jumping; phones and touchpads keep their own native scroll, and so does anyone
 * who asks the system for reduced motion. Menus, lists and dialogs that scroll on their own keep the wheel
 * (allowNestedScroll). The instance is on window.__apzLenis so anchor links can scroll with it.
 */
export default function useSmoothScroll(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return undefined
    const mq = (q) => window.matchMedia?.(q).matches
    if (mq("(prefers-reduced-motion: reduce)") || mq("(pointer: coarse)")) return undefined
    const lenis = new Lenis({
      lerp: 0.11,
      smoothWheel: true,
      allowNestedScroll: true,
      autoRaf: true,
      virtualScroll: (e) => {
        if (e.event.ctrlKey) return true // zoom
        const lead = lenis.targetScroll - lenis.animatedScroll
        const room = Math.max(0, window.innerHeight * LEAD - lead * Math.sign(e.deltaY))
        e.deltaY = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), STEP, room)
        return true
      },
    })
    window.__apzLenis = lenis
    return () => {
      lenis.destroy()
      if (window.__apzLenis === lenis) window.__apzLenis = null
    }
  }, [enabled])
}
