import { useEffect, useMemo, useRef } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { BarChart3, Bell, Boxes, Building2, ChevronsLeft, ChevronsRight, CalendarCheck, ClipboardList, Clock, Compass, Copy, Download, FileText, Gift, Landmark, Layers, LayoutDashboard, LifeBuoy, MapPinned, Package, ReceiptText, ShieldCheck, Star, Store, Tag, UserRound, UtensilsCrossed, Wallet } from "lucide-react"
import { cx, isQcStore } from "./ui/PartnerUi"

/**
 * Desktop sidebar of the partner panel: a near-black rail (as the Foodie restaurant panel) with grouped links,
 * collapsible to icons from the round button on its edge.
 * Hidden below `lg`, where the pages keep their own navbar and bottom nav.
 */
const getNavSections = (base, qc) => [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", path: `${base}/dashboard`, icon: LayoutDashboard },
      { label: "Live orders", path: `${base}`, icon: ClipboardList, exact: true, badge: "orders" },
      { label: "All orders", path: `${base}/orders/all`, icon: ReceiptText },
      { label: "Notifications", path: `${base}/notifications`, icon: Bell, badge: "inbox" },
    ],
  },
  {
    label: qc ? "Catalog" : "Menu",
    items: [
      { label: qc ? "Products" : "Menu & items", path: `${base}/inventory`, icon: qc ? Package : UtensilsCrossed },
      // Stores count stock per size; restaurants do not.
      ...(qc ? [{ label: "Stock", path: `${base}/stock`, icon: Boxes }] : []),
      { label: "Categories", path: `${base}/menu-categories`, icon: Layers },
      { label: "Combos", path: `${base}/combos`, icon: Boxes },
    ],
  },
  {
    label: "Business",
    items: [
      { label: qc ? "Store info" : "Outlet info", path: `${base}/outlet-info`, icon: Building2 },
      { label: qc ? "My store" : "My outlets", path: `${base}/manage-outlets`, icon: Store },
      { label: "Operating hours", path: `${base}/outlet-timings`, icon: Clock },
      { label: "Delivery zones", path: `${base}/zone-setup`, icon: MapPinned },
      { label: "Documents", path: `${base}/documents`, icon: ShieldCheck },
      { label: "Owner & login number", path: `${base}/edit-owner`, icon: UserRound },
      ...(qc ? [] : [{ label: "Reservations", path: `${base}/reservations`, icon: CalendarCheck }]),
    ],
  },
  {
    label: "Growth",
    items: [
      { label: "Coupons", path: `${base}/coupon`, icon: Tag },
      { label: "Buy one get one", path: `${base}/bogo-offers`, icon: Copy },
      { label: "Free item offers", path: `${base}/free-item-offers`, icon: Gift },
      { label: "Ratings & reviews", path: `${base}/ratings-reviews`, icon: Star },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Earnings", path: `${base}/earnings`, icon: BarChart3 },
      { label: "Payouts", path: `${base}/hub-finance`, icon: Wallet },
      { label: "Withdrawals", path: `${base}/withdrawal-history`, icon: Landmark },
      { label: "Performance", path: `${base}/analytics`, icon: FileText },
      { label: "Reports", path: `${base}/download-report`, icon: Download },
    ],
  },
  {
    label: "Help",
    items: [
      { label: "Support", path: `${base}/help-centre/support`, icon: LifeBuoy },
      { label: "More", path: `${base}/explore`, icon: Compass },
    ],
  },
]

/** Fired after the outlet's name or photo is saved, so the panel re-reads them. */
export const RESTAURANT_PROFILE_UPDATED = "restaurantProfileUpdated"

/** Is this path one the sidebar links to? Such a page needs no back arrow. */
export const isSidebarPath = (pathname) => getNavSections("/food/restaurant", isQcStore()).some((s) => s.items.some((i) => i.path === pathname.replace(/\/+$/, "")))

export default function RestaurantSidebar({ collapsed, onToggleCollapse, counts = {} }) {
  const navigate = useNavigate()
  const asideRef = useRef(null)
  const navRef = useRef(null)

  // The wheel over the sidebar scrolls its menu only: at the menu's end (or when it all fits) the page behind stays put.
  useEffect(() => {
    const aside = asideRef.current
    if (!aside) return undefined
    const onWheel = (e) => {
      if (e.ctrlKey) return // pinch zoom
      e.preventDefault()
      const nav = navRef.current
      if (nav) nav.scrollTop += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
    }
    aside.addEventListener("wheel", onWheel, { passive: false })
    return () => aside.removeEventListener("wheel", onWheel)
  }, [])
  const { pathname } = useLocation()
  const base = pathname.startsWith("/food/restaurant") ? "/food/restaurant" : "/restaurant"
  const qc = isQcStore()
  const sections = useMemo(() => getNavSections(base, qc), [base, qc])

  const isActive = (item) => (item.exact ? pathname === item.path : pathname === item.path || pathname.startsWith(`${item.path}/`))

  return (
    <aside ref={asideRef} data-lenis-prevent className={cx("pd-charcoal pd-font fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-line transition-[width] duration-200 lg:flex", collapsed ? "w-[76px]" : "w-[264px]")}>
      <button type="button" onClick={onToggleCollapse} aria-label={collapsed ? "Expand menu" : "Collapse menu"} title={collapsed ? "Expand menu" : "Collapse menu"}
        className="absolute -right-3 top-[22px] z-50 grid size-6 place-items-center rounded-full border border-line-strong bg-surface-2 text-ink-2 shadow-sm transition hover:text-ink">
        {collapsed ? <ChevronsRight className="size-3.5" /> : <ChevronsLeft className="size-3.5" />}
      </button>
      <div className={cx("flex h-[68px] shrink-0 items-center gap-3 border-b border-line", collapsed ? "justify-center" : "px-4")}>
        <img src="/apnazo-partner-logo.png" alt="" className="size-11 shrink-0 rounded-xl bg-white object-contain p-0.5" />
        {!collapsed && (
          <span className="min-w-0 leading-tight">
            <span className="pd-display block truncate text-[15px] font-bold text-ink">Apnazo Partner</span>
            <span className="block truncate text-[10.5px] font-semibold uppercase tracking-wider text-ink-3">{qc ? "Store panel" : "Restaurant panel"}</span>
          </span>
        )}
      </div>

      <nav ref={navRef} aria-label="Partner panel" className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 [scrollbar-color:var(--pd-line-strong)_transparent] [scrollbar-width:thin]">
        {sections.map((section) => (
          <div key={section.label} className="mb-5">
            {collapsed ? <div className="mx-auto mb-2 h-px w-6 bg-line" /> : <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-3">{section.label}</p>}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon
                const active = isActive(item)
                const n = Number(item.badge ? counts[item.badge] : 0) || 0
                return (
                  <li key={item.path}>
                    <button
                      type="button"
                      onClick={() => navigate(item.path)}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "relative flex h-10 w-full items-center gap-3 rounded-xl text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand",
                        collapsed ? "justify-center" : "px-3",
                        active ? "bg-white/10 font-semibold text-white shadow-[inset_3px_0_0_var(--pd-brand)]" : "text-ink-2 hover:bg-white/5 hover:text-white",
                      )}
                    >
                                            <Icon className={cx("size-[19px] shrink-0", active && "text-brand")} strokeWidth={active ? 2.2 : 1.8} />
                      {!collapsed && <span className="flex-1 truncate text-left">{item.label}</span>}
                      {n > 0 && (collapsed
                        ? <span className="absolute right-2 top-1.5 size-2 rounded-full bg-danger" />
                        : <span className={cx("min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-5 tabular-nums", "bg-danger text-white")}>{n > 99 ? "99+" : n}</span>)}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

    </aside>
  )
}
