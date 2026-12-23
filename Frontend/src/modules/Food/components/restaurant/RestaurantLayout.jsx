import { Suspense, useCallback, useEffect, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"
import RestaurantSidebar, { isSidebarPath, RESTAURANT_PROFILE_UPDATED } from "./RestaurantSidebar"
import RestaurantTopbar from "./RestaurantTopbar"
import { restaurantAPI } from "@food/api"
import { getCurrentUser, getModuleToken } from "@food/utils/auth"
import useNotificationInbox from "@food/hooks/useNotificationInbox"
import { applyPanelDark, readPanelDark } from "./ui/panelTheme"
import { preloadAllWhenIdle } from "@/shared/utils/lazyPreload"

const SIDEBAR_STATE_KEY = "restaurant_sidebar_state"
const REFRESH_MS = 45_000

const isApprovedStatus = (r) => String(r?.status || "").toLowerCase() === "approved"

// The restaurant saved at sign-in: when it is approved the panel opens with it at once, and the live check
// (getCurrentRestaurant) then replaces it in the background instead of holding the page.
// APPROVED_HINT: this tab has seen the panel approved (set here after a check, and by the store sign-in).
export const APPROVED_HINT = "restaurant_panel_approved"
const readHint = () => { try { return sessionStorage.getItem(APPROVED_HINT) === "1" } catch { return false } }
const writeHint = (on) => { try { if (on) sessionStorage.setItem(APPROVED_HINT, "1"); else sessionStorage.removeItem(APPROVED_HINT) } catch { /* no storage */ } }
const savedApproved = () => {
  if (!getModuleToken("restaurant")) return null
  const saved = getCurrentUser("restaurant")
  return saved && (isApprovedStatus(saved) || readHint()) ? saved : null
}

const restaurantOf = (response) =>
  response?.data?.data?.restaurant || response?.data?.restaurant || response?.data?.data?.user || response?.data?.user || null

/**
 * The partner panel's frame: sidebar and top bar on desktop, one look for every page inside.
 *
 * It appears only for an APPROVED restaurant or store: one still being onboarded or verified gets the plain page.
 * Below `lg` the pages keep their own navbar and bottom nav.
 */
export default function RestaurantLayout({ preload }) {
  const [collapsed, setCollapsed] = useState(false)
  const [restaurant, setRestaurant] = useState(savedApproved)
  const [isApproved, setIsApproved] = useState(() => Boolean(savedApproved()))
  // false only when nothing is saved yet and the first status check is still out: the panel's outline shows meanwhile
  const [checked, setChecked] = useState(() => !getModuleToken("restaurant") || Boolean(savedApproved()))

  // every page of the panel loads in the background, so a click opens its page with no wait
  useEffect(() => { if (preload?.length) preloadAllWhenIdle(preload) }, [preload])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_STATE_KEY)
      if (saved !== null) {
        const state = JSON.parse(saved)
        if (state && typeof state.isCollapsed !== "undefined") {
          setCollapsed(Boolean(state.isCollapsed))
        }
      }
    } catch {
      // Corrupt value; the default (expanded) is fine.
    }
  }, [])

  const loadRestaurant = useCallback(async () => {
    if (!getModuleToken("restaurant")) { setChecked(true); return }
    try {
      const current = restaurantOf(await restaurantAPI.getCurrentRestaurant())
      setIsApproved(isApprovedStatus(current))
      setRestaurant(current)
      writeHint(isApprovedStatus(current))
    } catch {
      // Status unknown — stay on the plain layout rather than showing nav
      // an unapproved outlet shouldn't have.
    } finally {
      setChecked(true)
    }
  }, [])

  useEffect(() => {
    loadRestaurant()
    // Outlet info fires the first after the name or photo changes, the status page the second.
    window.addEventListener(RESTAURANT_PROFILE_UPDATED, loadRestaurant)
    window.addEventListener("restaurantStatusChanged", loadRestaurant)
    return () => {
      window.removeEventListener(RESTAURANT_PROFILE_UPDATED, loadRestaurant)
      window.removeEventListener("restaurantStatusChanged", loadRestaurant)
    }
  }, [loadRestaurant])

  function handleToggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_STATE_KEY, JSON.stringify({ isCollapsed: next }))
      } catch {
        // Storage unavailable (private mode); collapsing still works this session.
      }
      return next
    })
  }

  if (!checked) return <FrameSkeleton />

  if (!isApproved || !restaurant) {
    return <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
  }

  return (
    <PartnerFrame restaurant={restaurant} collapsed={collapsed} onToggleCollapse={handleToggleCollapse} onRestaurantChanged={loadRestaurant} />
  )
}

function PartnerFrame({ restaurant, collapsed, onToggleCollapse, onRestaurantChanged }) {
  const { pathname } = useLocation()
  const [outlets, setOutlets] = useState([])
  const inbox = useNotificationInbox("restaurant", { limit: 6, pollMs: 60_000 })

  // The panel's colours, on <body> so dialogs rendered in portals get them too (see partner-ui.css).
  useEffect(() => {
    document.body.classList.add("partner-ui")
    applyPanelDark(readPanelDark())
    return () => { document.body.classList.remove("partner-ui"); applyPanelDark(false) }
  }, [])

  // Every outlet of this owner, with the orders each has open: the switcher and the count beside "Live orders".
  useEffect(() => {
    let live = true
    const load = async () => {
      if (document.visibilityState === "hidden") return
      try {
        const res = await restaurantAPI.getMyOutletsSummary()
        if (live) setOutlets(res?.data?.data?.outlets || [])
      } catch {
        // Keep what is shown; the pages report their own errors.
      }
    }
    load()
    const timer = window.setInterval(load, REFRESH_MS)
    return () => { live = false; window.clearInterval(timer) }
  }, [])

  const counts = { orders: outlets.find((o) => o.current)?.waiting || 0, inbox: inbox.unreadCount }

  return (
    <div className="min-h-screen bg-canvas">
      <RestaurantSidebar collapsed={collapsed} onToggleCollapse={onToggleCollapse} counts={counts} />
      <div className={`min-h-screen transition-[margin] duration-200 ${collapsed ? "lg:ml-[76px]" : "lg:ml-[264px]"}`}>
        <RestaurantTopbar restaurant={restaurant} outlets={outlets} inbox={inbox} onRestaurantChanged={onRestaurantChanged} />
        <main className={`pd-page pd-font mx-auto w-full lg:max-w-[1440px] lg:px-8 lg:py-6 ${isSidebarPath(pathname) ? "pd-top-page" : ""}`}>
          <Suspense fallback={<PageSkeleton />}>
            <Outlet context={{ restaurant, outlets }} />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

/** The panel before its first status check is back: the sidebar and top bar outlined, never a blank page. */
function FrameSkeleton() {
  return (
    <div className="min-h-screen bg-canvas" aria-busy="true" aria-label="Loading">
      <div className="fixed inset-y-0 left-0 hidden w-[264px] bg-[#0b0b0c] p-5 lg:block">
        <div className="h-10 w-36 animate-pulse rounded-xl bg-white/10" />
        <div className="mt-8 space-y-3">{[0, 1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="h-9 animate-pulse rounded-xl bg-white/[0.06]" />)}</div>
      </div>
      <div className="lg:ml-[264px]">
        <div className="hidden h-[68px] items-center justify-between border-b border-line bg-surface px-8 lg:flex">
          <div className="h-8 w-52 animate-pulse rounded-xl bg-surface-3" />
          <div className="h-9 w-40 animate-pulse rounded-full bg-surface-3" />
        </div>
        <div className="mx-auto w-full lg:max-w-[1440px] lg:px-8 lg:py-6"><PageSkeleton /></div>
      </div>
    </div>
  )
}

/** A page of the panel still loading: the frame stays, the content area shows its outline. */
function PageSkeleton() {
  return (
    <div className="space-y-4 p-4 lg:p-0" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-56 animate-pulse rounded-xl bg-surface-3" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-[20px] bg-surface-3" />)}</div>
      <div className="h-72 animate-pulse rounded-[20px] bg-surface-3" />
    </div>
  )
}
