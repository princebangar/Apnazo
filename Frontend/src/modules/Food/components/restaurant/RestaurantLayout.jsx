import { useCallback, useEffect, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"
import RestaurantSidebar, { isSidebarPath, RESTAURANT_PROFILE_UPDATED } from "./RestaurantSidebar"
import RestaurantTopbar from "./RestaurantTopbar"
import { restaurantAPI } from "@food/api"
import { getModuleToken } from "@food/utils/auth"
import useNotificationInbox from "@food/hooks/useNotificationInbox"

const SIDEBAR_STATE_KEY = "restaurant_sidebar_state"
const REFRESH_MS = 45_000

const restaurantOf = (response) =>
  response?.data?.data?.restaurant || response?.data?.restaurant || response?.data?.data?.user || response?.data?.user || null

/**
 * The partner panel's frame: sidebar and top bar on desktop, one look for every page inside.
 *
 * It appears only for an APPROVED restaurant or store: one still being onboarded or verified gets the plain page.
 * Below `lg` the pages keep their own navbar and bottom nav.
 */
export default function RestaurantLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [isApproved, setIsApproved] = useState(false)
  const [restaurant, setRestaurant] = useState(null)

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
    if (!getModuleToken("restaurant")) return
    try {
      const current = restaurantOf(await restaurantAPI.getCurrentRestaurant())
      setIsApproved(String(current?.status || "").toLowerCase() === "approved")
      setRestaurant(current)
    } catch {
      // Status unknown — stay on the plain layout rather than showing nav
      // an unapproved outlet shouldn't have.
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

  if (!isApproved || !restaurant) {
    return <Outlet />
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
    return () => document.body.classList.remove("partner-ui")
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
      <div className={`min-h-screen transition-[margin] duration-200 ${collapsed ? "lg:ml-[68px]" : "lg:ml-[252px]"}`}>
        <RestaurantTopbar restaurant={restaurant} outlets={outlets} inbox={inbox} onRestaurantChanged={onRestaurantChanged} />
        <main className={`pd-page pd-font mx-auto w-full lg:max-w-[1440px] lg:px-8 lg:py-6 ${isSidebarPath(pathname) ? "pd-top-page" : ""}`}>
          <Outlet context={{ restaurant, outlets }} />
        </main>
      </div>
    </div>
  )
}
