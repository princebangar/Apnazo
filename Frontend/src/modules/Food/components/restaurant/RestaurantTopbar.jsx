import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { Bell, Check, ChevronDown, CircleHelp, Compass, LogOut, Moon, Pause, Play, Sun, UserRound, Zap } from "lucide-react"
import { restaurantAPI } from "@food/api"
import { clearModuleAuth, setAuthData } from "@food/utils/auth"
import { cx, isQcStore, PdAvatar, PdBadge, PdMenu, timeAgo } from "./ui/PartnerUi"
import { readPanelDark, togglePanelDark } from "./ui/panelTheme"

const BASE = "/food/restaurant"
const ROW = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-ink-2 hover:bg-surface-3 hover:text-ink"
const messageOf = (err, fallback) => err?.response?.data?.message || fallback
const placeOf = (r) => [r?.area || r?.location?.area, r?.city || r?.location?.city].filter(Boolean).join(", ")

/** The other pages (navbar, status page) read the online state from here. */
const shareOnlineState = (isOnline) => {
  try { localStorage.setItem("restaurant_online_status", JSON.stringify(Boolean(isOnline))) } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent("restaurantStatusChanged", { detail: { isOnline: Boolean(isOnline) } }))
}

function OutletSwitcher({ restaurant, outlets }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState("")
  const name = restaurant.restaurantName || restaurant.name || "My outlet"

  const switchTo = async (outlet) => {
    if (busy || outlet.current) return
    setBusy(outlet.id)
    try {
      const d = (await restaurantAPI.switchOutlet(outlet.id))?.data?.data || {}
      if (!d.accessToken) throw new Error("No session returned")
      setAuthData("restaurant", d.accessToken, d.user || d.restaurant, d.refreshToken)
      // A full reload so every screen and cache starts from the new outlet.
      window.location.assign(`${BASE}/dashboard`)
    } catch (err) {
      toast.error(messageOf(err, "Could not switch outlet"))
      setBusy("")
    }
  }

  const label = (
    <>
      <PdAvatar src={restaurant.profileImage} name={name} size={26} className="rounded-md" />
      <span className="min-w-0 max-w-52">
        <span className="block truncate text-[13px] font-semibold leading-tight text-ink">{name}</span>
        {placeOf(restaurant) && <span className="block truncate text-[11px] leading-tight text-ink-3">{placeOf(restaurant)}</span>}
      </span>
    </>
  )
  if (outlets.length < 2) return <div className="flex h-10 items-center gap-2.5 px-1">{label}</div>
  return (
    <PdMenu width="w-80" align="left" trigger={({ toggle, open }) => (
      <button type="button" onClick={toggle} aria-expanded={open} className={cx("flex h-10 items-center gap-2.5 rounded-xl border bg-surface px-2.5 text-left transition-colors", open ? "border-brand" : "border-line hover:border-line-strong")}>
        {label}<ChevronDown className="size-4 shrink-0 text-ink-3" />
      </button>
    )}>
      <p className="border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">Switch outlet</p>
      <div data-lenis-prevent className="max-h-72 overflow-y-auto overscroll-contain p-1.5">
        {outlets.map((o) => (
          <button key={o.id} type="button" disabled={Boolean(busy) || (!o.current && !o.canSwitch)} onClick={() => switchTo(o)} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-surface-3 disabled:opacity-50">
            <PdAvatar src={o.profileImage || o.image} name={o.name} size={30} className="rounded-md" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium text-ink">{o.outletName || o.name}</span>
              <span className="block truncate text-[11px] text-ink-3">{[placeOf(o), o.status === "approved" ? (o.isAcceptingOrders ? "Online" : "Offline") : "Waiting for approval"].filter(Boolean).join(" · ")}</span>
            </span>
            {o.current && <Check className="size-4 text-brand" />}
          </button>
        ))}
      </div>
      <button type="button" data-close onClick={() => navigate(`${BASE}/manage-outlets`)} className="w-full border-t border-line px-4 py-2.5 text-left text-[13px] font-medium text-brand-text hover:bg-surface-2">Manage outlets</button>
    </PdMenu>
  )
}

/** Online / paused / offline, with a timed pause and rush mode. Going online opens the status page, which checks today's hours first. */
function StatusControl({ restaurant, onChanged }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const online = restaurant.isAcceptingOrders !== false
  const paused = online && restaurant.pausedUntil && new Date(restaurant.pausedUntil).getTime() > Date.now()
  const rush = online && !paused && restaurant.isRushMode === true
  const label = !online ? "Offline" : paused ? `Paused until ${new Date(restaurant.pausedUntil).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : rush ? "Online · Rush" : "Online"
  const dot = !online ? "bg-ink-3" : paused ? "bg-warning" : "bg-success"

  const run = async (fn, done, failed) => {
    setBusy(true)
    try {
      await fn()
      toast.success(done)
      await onChanged()
    } catch (err) {
      toast.error(messageOf(err, failed))
    } finally {
      setBusy(false)
    }
  }
  const pause = (m) => run(() => restaurantAPI.setPause(m), m ? `Paused for ${m} minutes` : "You are taking orders again", "Could not change the pause")
  const setRush = (on) => run(() => restaurantAPI.setRushMode(on), on ? "Rush mode is on: customers see 15 more minutes" : "Rush mode is off", "Could not change rush mode")
  const goOffline = () => run(async () => { await restaurantAPI.updateAcceptingOrders(false); shareOnlineState(false) }, "You are offline", "Could not go offline")

  return (
    <PdMenu width="w-72" align="left" trigger={({ toggle, open }) => (
      <button type="button" onClick={toggle} disabled={busy} aria-expanded={open} className="flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-[13px] font-semibold text-ink hover:border-line-strong disabled:opacity-60">
        <span className={cx("size-2.5 rounded-full", dot)} />{label}<ChevronDown className="size-4 text-ink-3" />
      </button>
    )}>
      <div className="p-1.5">
        {online ? (
          <>
            <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">Take a break</p>
            {paused
              ? <button type="button" data-close onClick={() => pause(0)} className={ROW}><Play className="size-4" />Resume now</button>
              : [15, 30, 60].map((m) => <button key={m} type="button" data-close onClick={() => pause(m)} className={ROW}><Pause className="size-4" />Pause for {m} minutes</button>)}
            <button type="button" data-close onClick={() => setRush(!restaurant.isRushMode)} className={ROW}><Zap className="size-4" />{restaurant.isRushMode ? "Turn off rush mode" : "Rush mode (+15 min)"}</button>
            <div className="my-1 h-px bg-line" />
            <button type="button" data-close onClick={goOffline} className="flex w-full items-center rounded-lg px-2.5 py-2 text-[13px] font-medium text-danger hover:bg-danger-soft">Go offline</button>
          </>
        ) : (
          <button type="button" data-close onClick={() => navigate(`${BASE}/status`)} className={cx(ROW, "font-medium text-success hover:text-success")}><Play className="size-4" />Go online</button>
        )}
      </div>
    </PdMenu>
  )
}

function Notifications({ items, unread, onOpen }) {
  const navigate = useNavigate()
  return (
    <PdMenu width="w-96" trigger={({ toggle, open }) => (
      <button type="button" onClick={() => { if (!open) onOpen(); toggle() }} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open} className="relative flex size-10 items-center justify-center rounded-xl text-ink-2 hover:bg-surface-3 hover:text-ink">
        <Bell className="size-[19px]" />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 min-w-4 rounded-full bg-danger px-1 text-center text-[10px] font-bold leading-4 tabular-nums text-white">{unread > 9 ? "9+" : unread}</span>}
      </button>
    )}>
      <p className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">Notifications</p>
      <div data-lenis-prevent className="max-h-96 overflow-y-auto overscroll-contain">
        {items.length ? items.map((n) => (
          <button key={n.id} type="button" data-close onClick={() => navigate(`${BASE}/notifications`)} className="flex w-full gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-surface-2">
            <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-brand")} />
            <span className="min-w-0">
              <span className="block text-[13px] font-medium text-ink">{n.title}</span>
              {n.message && <span className="mt-0.5 line-clamp-2 block text-xs text-ink-3">{n.message}</span>}
              <span className="mt-1 block text-[11px] text-ink-3">{timeAgo(n.createdAt)}</span>
            </span>
          </button>
        )) : <p className="px-4 py-10 text-center text-sm text-ink-3">You are all caught up.</p>}
      </div>
      <button type="button" data-close onClick={() => navigate(`${BASE}/notifications`)} className="w-full border-t border-line px-4 py-2.5 text-[13px] font-medium text-brand-text hover:bg-surface-2">See all</button>
    </PdMenu>
  )
}

function ProfileMenu({ restaurant }) {
  const navigate = useNavigate()
  const name = restaurant.restaurantName || restaurant.name || ""
  const signOut = async () => {
    try { await restaurantAPI.logout() } catch { /* the session is cleared here anyway */ }
    clearModuleAuth("restaurant")
    try {
      for (const key of ["restaurant_onboarding", "restaurant_accessToken", "restaurant_authenticated", "restaurant_user"]) localStorage.removeItem(key)
      sessionStorage.removeItem("restaurantAuthData")
    } catch { /* private mode */ }
    window.dispatchEvent(new Event("restaurantAuthChanged"))
    navigate("/partner", { replace: true })
  }
  return (
    <PdMenu trigger={({ toggle, open }) => (
      <button type="button" onClick={toggle} aria-label="Account" aria-expanded={open} className="flex shrink-0 items-center gap-2 rounded-xl p-1 pr-2 hover:bg-surface-3">
        <PdAvatar src={restaurant.profileImage} name={name} size={32} /><ChevronDown className="size-4 text-ink-3" />
      </button>
    )}>
      <div className="border-b border-line px-4 py-3">
        <p className="truncate text-sm font-semibold text-ink">{name}</p>
        <p className="truncate text-xs text-ink-3">{[restaurant.ownerName, restaurant.ownerPhone].filter(Boolean).join(" · ")}</p>
        <PdBadge tone="success" className="mt-2">{isQcStore() ? "Store partner" : "Restaurant partner"}</PdBadge>
      </div>
      <div className="p-1.5">
        {[[`${BASE}/outlet-info`, "Business profile", UserRound], [`${BASE}/explore`, "All settings", Compass], [`${BASE}/help-centre/support`, "Help & support", CircleHelp]].map(([to, text, Icon]) => (
          <button key={to} type="button" data-close onClick={() => navigate(to)} className={ROW}><Icon className="size-4" />{text}</button>
        ))}
        <div className="my-1 h-px bg-line" />
        <button type="button" data-close onClick={signOut} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-danger hover:bg-danger-soft"><LogOut className="size-4" />Sign out</button>
      </div>
    </PdMenu>
  )
}

/** Sun / moon: shows the mode you switch to. */
function ThemeToggle() {
  const [dark, setDark] = useState(readPanelDark)
  const flip = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    setDark(togglePanelDark(r.left + r.width / 2, r.top + r.height / 2))
  }
  return (
    <button type="button" onClick={flip} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}
      className="relative flex size-10 items-center justify-center overflow-hidden rounded-xl text-ink-2 hover:bg-surface-3 hover:text-ink">
      <Sun className={cx("absolute size-[19px] transition-all duration-500", dark ? "rotate-0 scale-100 opacity-100" : "rotate-90 scale-0 opacity-0")} />
      <Moon className={cx("absolute size-[19px] transition-all duration-500", dark ? "-rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100")} />
    </button>
  )
}

/** The bar over every page of the panel (desktop): outlet, online status, theme, notifications, account. */
export default function RestaurantTopbar({ restaurant, outlets, inbox, onRestaurantChanged }) {
  return (
    <header className="pd-font sticky top-0 z-[45] hidden h-[68px] items-center justify-between gap-4 border-b border-line bg-surface/90 px-6 backdrop-blur lg:flex">
      <div className="flex min-w-0 items-center gap-3">
        <OutletSwitcher restaurant={restaurant} outlets={outlets} />
        <StatusControl restaurant={restaurant} onChanged={onRestaurantChanged} />
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <span className="mr-2 hidden text-[12.5px] font-medium text-ink-3 xl:block">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</span>
        <ThemeToggle />
        <Notifications items={inbox.items} unread={inbox.unreadCount} onOpen={inbox.refresh} />
        <div className="mx-2 h-6 w-px bg-line" />
        <ProfileMenu restaurant={restaurant} />
      </div>
    </header>
  )
}
