import { useState, useEffect, useMemo, useRef } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import {
  Activity,
  BarChart3,
  Boxes,
  ChartNoAxesCombined,
  Headset,
  Map as MapIcon,
  ShoppingBag,
  Store,
  Search,
  FileText,
  Calendar,
  Clock,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Link as LinkIcon,
  UtensilsCrossed,
  Building2,
  FolderTree,
  Plus,
  Utensils,
  Megaphone,
  Send,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  LayoutDashboard,
  Gift,
  DollarSign,
  Image,
  Bell,
  MessageSquare,
  Mail,
  Users,
  Wallet,
  Award,
  Truck,
  Wrench,
  CalendarCheck,
  Shapes,
  HardHat,
  Star,
  Package,
  CreditCard,
  Settings,
  SlidersHorizontal,
  LayoutGrid,
  UserCog,
  Bike,
  Ticket,
  User,
  Globe,
  Palette,
  Camera,
  LogIn,
  Database,
  Zap,
  Phone,
  IndianRupee,
  PiggyBank,
  Lock,
  ShoppingBasket,
  Pill,
  Percent,
  ShieldCheck,
} from "lucide-react"
import AdminModuleTabs from "./AdminModuleTabs"
import AdminSidebarBrand from "./AdminSidebarBrand"
import { cn } from "@food/utils/utils"
import { Input } from "@food/components/ui/input"

import { adminSidebarMenu } from "@food/utils/adminSidebarMenu"
import { masterSidebarMenu, getMasterSidebarMenu } from "@food/utils/masterSidebarMenu"
import { inMasterContext, rememberPanel } from "@food/utils/masterContext"
import { taxiSidebarMenu } from "@food/utils/taxiSidebarMenu"
import { qcSidebarMenu } from "@food/utils/qcSidebarMenu"
import { spSidebarMenu } from "@food/utils/spSidebarMenu"
import { withHeadings } from "@food/utils/menuHeadings"
import { adminAPI } from "@food/api"
import { svAdmin } from "@/modules/ServiceProvider/admin/home/api"
import { rulesFor, VERTICAL } from "@food/utils/verticalVocabulary"
import { getCachedSettings, loadBusinessSettings } from "@food/utils/businessSettings"
import quickSpicyLogo from "@food/assets/super-app-logo.png"
import { useSettings } from "../../../Taxi/shared/context/SettingsContext"
import { useAdminAccess, filterMenuForAccess, hasPanel, isRestricted } from "@food/utils/adminAccess"
import { useFeatureFlags } from "@/config/featureFlags"
/**
 * Which service tabs this admin may see.
 *
 * Reads servicesAccess off the stored admin session. Fails OPEN on purpose: if the
 * session predates this field, or is unparseable, show every tab rather than hide a
 * service from someone entitled to it. The backend is the real gate -- an admin
 * without access gets 403 from the API regardless of what the sidebar renders.
 */
const useServiceAccess = () =>
  useMemo(() => {
    const showAll = { food: true, taxi: true, serviceProvider: true, quickCommerce: true }
    try {
      const raw = localStorage.getItem("admin_user") || sessionStorage.getItem("admin_user")
      if (!raw) return showAll
      const admin = JSON.parse(raw)
      const access = admin?.servicesAccess
      if (!Array.isArray(access) || access.length === 0) return showAll
      if (admin?.adminLevel === "platform_superadmin") return showAll
      return {
        food: access.includes("food"),
        taxi: access.includes("taxi"),
        serviceProvider: access.includes("serviceProvider"),
        quickCommerce: access.includes("quickCommerce"),
      }
    } catch {
      return showAll
    }
  }, [])

/**
 * One quiet look for every group: the icon takes the muted text colour, and only the group that holds the current
 * page shows the accent. Groups are told apart by name and icon, not by ten different colours.
 */
const NEUTRAL_TONE = { chip: "text-[var(--sb-ink-faint)]", on: "text-[var(--sb-accent)]" }
const MASTER_TONES = {}
const DEFAULT_TONE = NEUTRAL_TONE
/** Master's groups have their own colour; any other label (Food's sections and groups) gets a steady one from its name. */
const toneForLabel = (label = "") => MASTER_TONES[label] || DEFAULT_TONE

const debugLog = (...args) => {}
const debugWarn = (...args) => {}
const debugError = (...args) => {}


// Icon mapping
const iconMap = {
  // Registered explicitly: an unmapped name falls back to Utensils, so a missing
  // entry shows a fork beside Platform Settings rather than failing visibly.
  SlidersHorizontal,
  LayoutGrid,
  LayoutDashboard,
  Bike,
  Ticket,
  Percent,
  ShieldCheck,
  Pill,
  UtensilsCrossed,
  Building2,
  FileText,
  Calendar,
  Clock,
  Receipt,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Link: LinkIcon,
  FolderTree,
  Plus,
  Utensils,
  Megaphone,
  Send,
  Gift,
  DollarSign,
  Image,
  Bell,
  MessageSquare,
  Mail,
  Users,
  Wallet,
  Award,
  Truck,
  Package,
  CreditCard,
  Settings,
  UserCog,
  User,
  Globe,
  Palette,
  Camera,
  LogIn,
  Database,
  Zap,
  Phone,
  IndianRupee,
  PiggyBank,
  CalendarCheck,
  Shapes,
  Wrench,
  HardHat,
  Star,
  Lock,
  X,
  ShoppingBag,
  Store,
  Map: MapIcon,
  ChartNoAxesCombined,
  Headset,
  Boxes,
  Activity,
  BarChart3,
  ShoppingBasket,
}

/**
 * Which vertical's admin the operator is currently in.
 *
 * The menu in adminSidebarMenu hardcodes 68 /admin/food/... paths. Quick-commerce
 * renders these SAME screens (see AdminRouter), so without rebasing, its sidebar shows
 * food's links and clicking any of them navigates the operator back out into food.
 *
 * Add a base here when another vertical starts reusing these screens.
 */
const FOOD_ADMIN_BASE = "/admin/food"
const REUSED_ADMIN_BASES = ["/admin/quick-commerce"]

export const currentAdminBase = (pathname = "") =>
  REUSED_ADMIN_BASES.find((base) => pathname.startsWith(base)) || FOOD_ADMIN_BASE

/**
 * A food admin path as it lives in the panel for `base`. Quick Commerce calls
 * its sellers stores, so /restaurants there is /stores (see AdminRouter).
 */
export const rebaseAdminPath = (path, base) => {
  if (typeof path !== "string" || !path.startsWith(FOOD_ADMIN_BASE) || base === FOOD_ADMIN_BASE) return path
  const rest = path.slice(FOOD_ADMIN_BASE.length)
  return `${base}${rest.replace(/^\/restaurants(?=\/|$|\?)/, "/stores")}`
}

/** The same, for the panel the operator is in now: for in-page links on shared screens. */
export const verticalAdminPath = (path) =>
  rebaseAdminPath(path, currentAdminBase(typeof window === "undefined" ? "" : window.location.pathname))

export const getVerticalTitle = (base = "", customName = "") => {
  const name = (customName || "Apnazo").trim()
  if (base === "/admin/quick-commerce") {
    return name.toLowerCase().endsWith("quick") ? name : `${name} Quick`
  }
  if (base === "/admin/food") {
    return name.toLowerCase().endsWith("food") ? name : `${name} Food`
  }
  return name
}

/**
 * What the panel calls itself per vertical. The screens are shared; the words on them
 * must not be, or the operator cannot tell which vertical they are editing -- which is
 * exactly how quick-commerce banner uploads ended up in food.
 */
const VERTICAL_BRANDING = {
  "/admin/food": { title: "Apnazo Food", labels: {} },
  "/admin/quick-commerce": {
    title: "Apnazo Quick",
    labels: {
      "FOOD MANAGEMENT": "PRODUCT MANAGEMENT",
      "RESTAURANT MANAGEMENT": "SELLER MANAGEMENT",
      "Sunday Special": "Sunday Bazaar",
    },
    // Word-level rewrites applied to EVERY menu label, not just section headers.
    // The first branding pass only mapped the two headers, so the items under them
    // ("Food Approval", "Restaurants List") still read as the food vertical.
    //
    // Sourced from verticalVocabulary.js rather than listed here, so the sidebar and
    // the in-page shim cannot drift apart -- this copy had only the title-case half
    // of the table and would have missed a lower-case label.
    words: rulesFor(VERTICAL.QUICK_COMMERCE),
    // A restaurant's delivery radius exists only on the food API; the
    // quick-commerce fork has no such route, so the link would open a page
    // that can only fail.
    // Food only: the cancellation window lives on the food API.
    // Outlets sit under a restaurant (brand); a quick-commerce seller has one store and no outlets.
    hiddenPaths: ['/admin/food/delivery-radius', '/admin/food/order-cancellation', '/admin/food/outlets', '/admin/food/outlets/documents', '/admin/food/stock'],
    hiddenSections: ['CMS Pages', 'Dining'], // food only: the pages are the food apps' policies; table booking is a food service
    // Stock is counted per product size in quick commerce; food dishes are not.
    // First in the menu: it is what a grocery operator checks most.
    extraSectionsFirst: true,
    extraSections: [
      {
        type: "section",
        label: "INVENTORY",
        items: [{ type: "link", label: "Stock", path: "/admin/quick-commerce/stock", icon: "Package" }],
      },
    ],
  },
}

export const brandingFor = (base) => VERTICAL_BRANDING[base] || VERTICAL_BRANDING[FOOD_ADMIN_BASE]

/** Re-point every menu path at `base`. Returns the menu untouched for food. */
export const rebaseAdminMenu = (nodes, base) => {
  if (base === FOOD_ADMIN_BASE || !Array.isArray(nodes)) return nodes
  const rebase = (path) => rebaseAdminPath(path, base)
  const { labels, words = [], hiddenPaths = [], hiddenSections = [], onlyPaths } = brandingFor(base)
  const relabel = (label) => {
    if (!label) return label
    if (labels[label]) return labels[label]
    return words.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), label)
  }
  /*
   * A vertical that names `onlyPaths` gets those links and nothing else.
   *
   * Applied before rebasing, so the list is written in the food paths the
   * shared menu actually holds. A section or an expandable survives only if
   * something inside it did -- otherwise the menu keeps empty headings, which
   * read as broken rather than as deliberately spare.
   */
  const keeps = (node) => {
    if (!onlyPaths) return true
    if (node.path) return onlyPaths.includes(node.path)
    const children = node.items || node.subItems
    return Array.isArray(children) && children.some(keeps)
  }

  const rebased = nodes
    .filter((node) => !(node.path && hiddenPaths.includes(node.path)))
    .filter((node) => !(node.label && hiddenSections.includes(node.label)))
    .filter(keeps)
    .map((node) => ({
      ...node,
      ...(node.path ? { path: rebase(node.path) } : {}),
      ...(node.label ? { label: relabel(node.label) } : {}),
      ...(node.items ? { items: rebaseAdminMenu(node.items, base) } : {}),
      ...(node.subItems ? { subItems: rebaseAdminMenu(node.subItems, base) } : {}),
    }))
  // Only at the top level: a nested call would append the vertical's own
  // sections inside every expandable item it recursed into.
  const { extraSections = [], extraSectionsFirst = false } = brandingFor(base)
  if (nodes !== adminSidebarMenu || extraSections.length === 0) return rebased
  if (!extraSectionsFirst) return [...rebased, ...extraSections]
  // Keep MASTER (platform-wide screens) above everything, then this vertical's own.
  const masterAt = rebased.findIndex((n) => n.label === "MASTER")
  return masterAt === -1
    ? [...extraSections, ...rebased]
    : [...rebased.slice(0, masterAt + 1), ...extraSections, ...rebased.slice(masterAt + 1)]
}

export default function AdminSidebar({ isOpen = false, onClose, onCollapseChange }) {
  const { activeLogo } = useSettings()
  const location = useLocation()
  const adminBase = currentAdminBase(location.pathname)
  const access = useAdminAccess()
  // Master > Feature flags: a module switched off is gone from the panel (its tile, its menu, its links in Master).
  const flags = useFeatureFlags()
  // A sub-admin sees only what they were given. The server refuses the rest
  // anyway; hiding it here is what makes the panel usable rather than a wall of
  // "no access" screens.
  /*
   * Master is its OWN panel, not a section bolted on top of food's menu.
   *
   * Its paths live under /admin/master, which currentAdminBase does not
   * recognise, so it falls back to the food base and the whole food menu --
   * orders, restaurants, riders -- rendered underneath the three Master links.
   * An operator who switched to Master was still looking at Food.
   *
   * While inside Master the menu is the MASTER section and nothing else, and
   * everywhere else that section is gone: it was repeated at the top of Food,
   * Quick and Medical, so the same five screens appeared in four places. The
   * switcher tab is how you reach Master now, exactly as for every other panel.
   */
  // Master also covers the module-hosted screens it links to, when they were opened from Master (utils/masterContext.js).
  const inMaster = inMasterContext(location.pathname)
  useEffect(() => { rememberPanel(location.pathname) }, [location.pathname])
  // Taxi has its own menu (utils/taxiSidebarMenu.js), never rebased: its paths are /taxi/admin/...
  const inTaxi = location.pathname.startsWith("/taxi/admin")
  // Quick Commerce has its dedicated menu (utils/qcSidebarMenu.js) tailored for grocery/dark-store operations
  const inQC = location.pathname.startsWith("/admin/quick-commerce")
  const allowedTaxi = useMemo(() => filterMenuForAccess(taxiSidebarMenu, access) || [], [access])
  const allowedQC = useMemo(() => filterMenuForAccess(qcSidebarMenu, access) || [], [access])
  // Service Provider (home services) has its own menu (utils/spSidebarMenu.js); its pages are mounted at /admin/sp/*
  const inSP = location.pathname.startsWith("/admin/sp")
  const allowedSP = useMemo(() => filterMenuForAccess(spSidebarMenu, access) || [], [access])
  const allowedMenu = useMemo(
    () => filterMenuForAccess(rebaseAdminMenu(adminSidebarMenu, adminBase), access) || [],
    [adminBase, access],
  )
  /*
   * The Master screens this admin may actually open, already filtered by their
   * permissions. Derived rather than gated on "is an owner": /admin/master/admins
   * resolves to the `subadmins` permission, not __owner__, so a sub-admin who
   * was given it can open Admin Accounts. Taking the section out of Food while
   * hiding the Master tab from them would strand that screen with no way in.
   */
  // Master has its own menu (utils/masterSidebarMenu.js), never rebased: its
  // links point at named services and must stay put whichever panel you came from.
  const allowedMaster = useMemo(
    () => filterMenuForAccess(getMasterSidebarMenu({ flags }), access) || [],
    [access, flags],
  )
  const masterItems = useMemo(
    () =>
      allowedMaster
        .flatMap((section) => section.items || [])
        .flatMap((item) => (item.path ? [item] : item.subItems || [])),
    [allowedMaster],
  )
  const verticalMenu = useMemo(
    // Food switched off: the shared screens Master links to under /admin/food keep the Master menu, not Food's.
    () => (inMaster || !flags.food ? allowedMaster : inTaxi ? allowedTaxi : inQC ? allowedQC : inSP ? allowedSP : allowedMenu.filter((node) => node.label !== "MASTER")),
    [allowedMenu, allowedMaster, allowedTaxi, allowedQC, allowedSP, inMaster, inTaxi, inQC, inSP, flags.food],
  )
  const masterHome = (masterItems.find((item) => item.path.startsWith("/admin/master")) || masterItems[0])?.path
  const navigate = useNavigate()
  const storedAccess = useServiceAccess()
  const serviceAccess = isRestricted(access)
    ? {
        food: hasPanel(access, "food"),
        taxi: hasPanel(access, "taxi"),
        serviceProvider: hasPanel(access, "serviceProvider"),
        quickCommerce: hasPanel(access, "quickCommerce"),
      }
    : { ...storedAccess, serviceProvider: storedAccess.serviceProvider !== false }
  const [searchQuery, setSearchQuery] = useState("")
  const [badges, setBadges] = useState({})
  // The four modules. A module switched off in Master > Feature flags is not shown at all; of the rest, only
  // the ones this build has switched on (and this admin may open) are clickable, the others stay visible but disabled.
  const flagOf = { food: flags.food, taxi: flags.taxi, quick: flags.qc, services: flags.services }
  const moduleTiles = [
    { key: "food", label: "Food", short: "Food", icon: UtensilsCrossed, to: "/admin/food", enabled: Boolean(serviceAccess.food), active: !inMaster && (location.pathname.includes("/admin/food") || location.pathname === "/admin" || location.pathname === "/admin/") },
    { key: "taxi", label: "Taxi", short: "Taxi", icon: Truck, to: "/taxi/admin/dashboard", enabled: Boolean(serviceAccess.taxi), active: location.pathname.startsWith("/taxi") },
    { key: "quick", label: "Quick Commerce", short: "Quick", icon: ShoppingBasket, to: "/admin/quick-commerce", enabled: Boolean(serviceAccess.quickCommerce), active: location.pathname.startsWith("/admin/quick-commerce") },
    { key: "services", label: "Service Provider", short: "Services", icon: Wrench, to: "/admin/sp/dashboard", enabled: Boolean(serviceAccess.serviceProvider), active: location.pathname.startsWith("/admin/sp") },
  ].filter((m) => flagOf[m.key] !== false)

  // Counts of what is waiting. Asked again after every change an admin saves (services/api/axios.js), when the tab is
  // looked at again, and once a minute; Quick Commerce has its own counts, so switching panel asks too.
  useEffect(() => {
    let live = true
    const fetchBadges = async () => {
      if (document.hidden) return
      try {
        const res = await adminAPI.getSidebarBadges()
        if (live && res?.data?.success) setBadges(res.data.counts || {})
      } catch (error) {
        debugError("Error fetching sidebar badges:", error)
      }
    }
    fetchBadges()
    const timer = setInterval(fetchBadges, 60000)
    window.addEventListener("adminDataChanged", fetchBadges)
    document.addEventListener("visibilitychange", fetchBadges)
    return () => {
      live = false
      clearInterval(timer)
      window.removeEventListener("adminDataChanged", fetchBadges)
      document.removeEventListener("visibilitychange", fetchBadges)
    }
  }, [inQC])

  // Home services keeps its own counts (pending workers, waiting withdrawals); fetched only while the admin is in /admin/sp.
  const [spBadges, setSpBadges] = useState({})
  useEffect(() => {
    if (!inSP) return undefined
    const fetchSp = async () => {
      const [w, p, t] = await Promise.allSettled([
        svAdmin.workers.list({ limit: 1 }), svAdmin.finance.payouts({ status: "pending", limit: 1 }), svAdmin.tickets.list({ waiting: "1", limit: 1 }),
      ])
      const td = t.status === "fulfilled" ? t.value?.data?.data : null
      setSpBadges({
        workersPending: w.status === "fulfilled" ? w.value?.data?.data?.counts?.pending || 0 : 0,
        payoutsPending: p.status === "fulfilled" ? p.value?.data?.data?.counts?.pending?.count || 0 : 0,
        ticketsWaiting: td?.total || 0, // not closed, and the customer or worker spoke last
        ticketsOpen: td?.counts?.open || 0,
        refundOpen: td?.counts?.refundOpen || 0,
      })
    }
    fetchSp()
    const timer = setInterval(fetchSp, 60000)
    return () => clearInterval(timer)
  }, [inSP])
  const spBadgeKeys = useMemo(() => {
    const byPath = new Map()
    const byLabel = new Map()
    for (const section of spSidebarMenu) for (const item of section.items || []) {
      if (item.spBadge) (item.path ? byPath.set(item.path, item.spBadge) : byLabel.set(item.label, item.spBadge))
      for (const sub of item.subItems || []) if (sub.spBadge) byPath.set(sub.path, sub.spBadge)
    }
    return { byPath, byLabel }
  }, [])

  const getBadgeCount = (label = "", path = "") => {
    // In home services only its own counts show: its labels ("Support Tickets", "Requests waiting") must not pick up Food's counts.
    if (inSP) {
      const key = (path && spBadgeKeys.byPath.get(path)) || (!path && spBadgeKeys.byLabel.get(label))
      return key ? spBadges[key] || 0 : 0
    }
    const l = label.toLowerCase()
    const p = path?.toLowerCase() || ""

    if (p.includes("restaurants/joining-request")) return badges.restaurants
    if (p.includes("delivery-partners/join-request")) return badges.deliveryPartners
    if (p.includes("support/tickets")) return (badges.userSupportTickets || 0) + (badges.deliverySupportTickets || 0)
    if (p.includes("support/safety")) return badges.safetyReports
    if (p.includes("delivery-withdrawal")) return badges.deliveryWithdrawals
    if (p.includes("restaurant-withdraws")) return badges.restaurantWithdrawals
    if (l.includes("food approval")) return badges.foodApprovals
    if (l === "foods") return badges.foods
    if (l === "restaurants" || l.includes("new joining request")) return badges.restaurants
    if (l.includes("restaurant complaints")) return badges.restaurantComplaints
    if (p.includes("orders/pending")) return badges.orders
    if (p.includes("offline-payments")) return badges.offlinePayments
    if (l.includes("support tickets")) return l.includes("delivery") ? badges.deliverySupportTickets : badges.userSupportTickets
    if (l.includes("withdrawal")) return l.includes("delivery") ? badges.deliveryWithdrawals : badges.restaurantWithdrawals
    if (l.includes("emergency help")) return badges.emergencyHelp
    if (l.includes("earning addon history")) return badges.earningAddons
    if (l.includes("safety emergency reports")) return badges.safetyReports
    if (l === "deliveryman" && !p.includes("join-request")) return badges.deliveryPartners // expandable parent
    if (l.includes("join-request")) return badges.deliveryPartners
    return 0
  }
  const [logoUrl, setLogoUrl] = useState(() => getCachedSettings()?.logo?.url || null)
  const [companyName, setCompanyName] = useState(() => getCachedSettings()?.companyName || null)
  // In Master the heading names the panel, not the vertical whose base the
  // path happened to fall back to.
  const displayTitle = inMaster ? "Global" : inSP ? "Home Services" : inTaxi ? ((n) => (n.toLowerCase().endsWith("taxi") ? n : `${n} Taxi`))(getVerticalTitle("", companyName)) : getVerticalTitle(adminBase, companyName)

  // Business settings ship logo.url as "" until an operator uploads one, so on a fresh
  // install both activeLogo and logoUrl are empty and the expanded rail rendered
  // <img src="">, which paints a broken-image icon. Resolve the source once, fall back
  // to the bundled mark, and let a dead remote URL fall back the same way.
  const logoSrc = activeLogo || logoUrl || quickSpicyLogo
  const handleLogoError = (e) => {
    if (e.target.src !== quickSpicyLogo) e.target.src = quickSpicyLogo
  }

  // Load business settings logo
  useEffect(() => {
    const loadLogo = async () => {
      try {
        // First check cache
        let cached = getCachedSettings()
        if (cached) {
          if (cached.logo?.url) {
            setLogoUrl(cached.logo.url)
          }
          if (cached.companyName) {
            setCompanyName(cached.companyName)
          }
        }

        // Always try to load fresh data to ensure we have the latest
        const settings = await loadBusinessSettings()
        if (settings) {
          if (settings.logo?.url) {
            setLogoUrl(settings.logo.url)
          }
          if (settings.companyName) {
            setCompanyName(settings.companyName)
          }
        }
      } catch (error) {
        debugError('Error loading logo:', error)
      }
    }

    // Load immediately
    loadLogo()

    // Also try after a small delay to ensure DOM is ready
    const timeoutId = setTimeout(() => {
      loadLogo()
    }, 100)

    // Listen for business settings updates
    const handleSettingsUpdate = () => {
      const cached = getCachedSettings()
      if (cached) {
        if (cached.logo?.url) {
          setLogoUrl(cached.logo.url)
        }
        if (cached.companyName) {
          setCompanyName(cached.companyName)
        }
      }
    }
    window.addEventListener('businessSettingsUpdated', handleSettingsUpdate)

    return () => {
      clearTimeout(timeoutId)
      window.removeEventListener('businessSettingsUpdated', handleSettingsUpdate)
    }
  }, [])

  // Get initial states from consolidated admin_sidebar_state
  const getInitialStates = () => {
    try {
      const saved = localStorage.getItem('admin_sidebar_state')
      if (saved) {
        return JSON.parse(saved)
      }
    } catch (e) {
      debugError('Error loading sidebar state:', e)
    }
    return { isCollapsed: false, expandedSections: {} }
  }

  // The collapsed (icon-only) rail is a desktop feature. On a phone the sidebar is a drawer and must always
  // show labels, even if the admin collapsed it on desktop and that preference was saved.
  const [collapsedPref, setIsCollapsed] = useState(() => Boolean(getInitialStates().isCollapsed))
  const [isDesktop, setIsDesktop] = useState(() => typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (e) => setIsDesktop(e.matches)
    setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  const isCollapsed = collapsedPref && isDesktop
  const [expandedSections, setExpandedSections] = useState(() => {
    const initialState = getInitialStates().expandedSections
    if (Object.keys(initialState || {}).length > 0) return initialState

    // Generate defaults if empty
    const state = {}
    adminSidebarMenu.forEach((item) => {
      if (item.type === "section") {
        item.items.forEach((subItem) => {
          if (subItem.type === "expandable") {
            state[subItem.label.toLowerCase().replace(/\s+/g, "")] = false
          }
        })
      }
    })
    return state
  })

  // Save states to consolidated localStorage and notify parent
  useEffect(() => {
    try {
      const currentState = JSON.parse(localStorage.getItem('admin_sidebar_state') || '{}')
      localStorage.setItem('admin_sidebar_state', JSON.stringify({
        ...currentState,
        isCollapsed: collapsedPref
      }))
      if (onCollapseChange) {
        onCollapseChange(collapsedPref)
      }
    } catch (e) {
      debugError('Error saving sidebar collapsed state:', e)
    }
  }, [collapsedPref, onCollapseChange])

  // While the rail changes width, every descendant's hover/colour transition would be re-evaluated on each
  // frame (measured: ~6x the style-recalc time of the whole toggle). Freeze them for the length of the slide.
  const [resizing, setResizing] = useState(false)
  useEffect(() => {
    if (!resizing) return undefined
    const t = setTimeout(() => setResizing(false), 260)
    return () => clearTimeout(t)
  }, [resizing])
  const toggleCollapse = () => {
    setResizing(true)
    setIsCollapsed(prev => !prev)
  }

  // expandedSections state is initialized above in getInitialStates consolidation


  // Filter menu items based on search query
  const headedMenu = useMemo(() => withHeadings(verticalMenu), [verticalMenu])
  const filteredMenuData = useMemo(() => {
    if (!searchQuery.trim()) {
      return headedMenu
    }

    const query = searchQuery.toLowerCase().trim()
    const filtered = []

    headedMenu.forEach((item) => {
      if (item.type === "link") {
        if (item.label.toLowerCase().includes(query)) {
          filtered.push(item)
        }
      } else if (item.type === "section") {
        const filteredItems = []

        item.items.forEach((subItem) => {
          if (subItem.type === "link") {
            if (subItem.label.toLowerCase().includes(query)) {
              filteredItems.push(subItem)
            }
          } else if (subItem.type === "expandable") {
            const matchesLabel = subItem.label.toLowerCase().includes(query)
            const matchingSubItems = subItem.subItems?.filter(
              (si) => si.label.toLowerCase().includes(query)
            ) || []

            if (matchesLabel || matchingSubItems.length > 0) {
              filteredItems.push({
                ...subItem,
                subItems: matchesLabel ? subItem.subItems : matchingSubItems,
              })
            }
          }
        })

        if (filteredItems.length > 0) {
          filtered.push({
            ...item,
            items: filteredItems,
          })
        }
      }
    })

    return filtered
  }, [searchQuery, headedMenu])

  // Auto-expand sections with matches when searching
  useEffect(() => {
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim()

      setExpandedSections((prev) => {
        const newExpandedState = { ...prev }

        ;[...adminSidebarMenu, ...masterSidebarMenu, ...taxiSidebarMenu, ...qcSidebarMenu, ...spSidebarMenu].forEach((item) => {
          if (item.type === "section") {
            item.items.forEach((subItem) => {
              if (subItem.type === "expandable") {
                const matchesLabel = subItem.label.toLowerCase().includes(query)
                const hasMatchingSubItems = subItem.subItems?.some(
                  (si) => si.label.toLowerCase().includes(query)
                )

                if (matchesLabel || hasMatchingSubItems) {
                  const sectionKey = subItem.label.toLowerCase().replace(/\s+/g, "")
                  newExpandedState[sectionKey] = true
                }
              }
            })
          }
        })

        return newExpandedState
      })
    }
  }, [searchQuery])

  const isActive = (path, allPaths = []) => {
    const currentPath = location.pathname.replace(/\/+$/, "") || "/"
    const targetPath = String(path || "").replace(/\/+$/, "") || "/"
    const matchesPath = (candidatePath) =>
      currentPath === candidatePath || currentPath.startsWith(`${candidatePath}/`)

    if (targetPath === "/admin" || targetPath === adminBase) {
      return currentPath === targetPath
    }

    // For subItems, check if this is the most specific match
    if (allPaths.length > 0) {
      // Sort paths by length (longest first) to find most specific match
      const sortedPaths = [...allPaths].sort((a, b) => b.length - a.length)
      const bestMatch = sortedPaths.find((candidatePath) =>
        matchesPath(String(candidatePath || "").replace(/\/+$/, "") || "/")
      )
      return (String(bestMatch || "").replace(/\/+$/, "") || "/") === targetPath
    }

    return matchesPath(targetPath)
  }

  useEffect(() => {
    try {
      const currentState = JSON.parse(localStorage.getItem('admin_sidebar_state') || '{}')
      localStorage.setItem('admin_sidebar_state', JSON.stringify({
        ...currentState,
        expandedSections
      }))
    } catch (e) {
      debugError('Error saving sidebar state:', e)
    }
  }, [expandedSections])

  // Open the group that holds the page being viewed.
  useEffect(() => {
    const group = verticalMenu
      .flatMap((section) => section.items || [])
      .find((g) => g.subItems?.some((si) => isActive(si.path, g.subItems.map((x) => x.path))))
    if (group) setExpandedSections({ [group.label.toLowerCase().replace(/\s+/g, "")]: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inMaster, inTaxi, inQC, inSP, location.pathname])

  // The page being viewed is in sight when a panel opens (a long menu used to start at the top).
  const navRef = useRef(null)
  useEffect(() => {
    const t = setTimeout(() => navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "center" }), 250)
    return () => clearTimeout(t)
  }, [inMaster, inQC, inTaxi, inSP])

  const toggleSection = (sectionKey) => {
    setExpandedSections((prev) => {
      const isCurrentlyOpen = Boolean(prev[sectionKey])

      // Accordion behavior:
      // 1) If current section is open -> close it.
      // 2) If current section is closed -> open it and close all others.
      if (isCurrentlyOpen) {
        return {
          ...prev,
          [sectionKey]: false,
        }
      }

      const next = { [sectionKey]: true }
      Object.keys(prev).forEach((key) => {
        if (key !== sectionKey) {
          next[key] = false
        }
      })
      return next
    })
  }

  const Badge = ({ count, className }) => (count > 0 ? <span className={cn("shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums text-white", className)}>{count > 99 ? "99+" : count}</span> : null)

  const linkProps = (path) => ({ to: path, onClick: () => { if (window.innerWidth < 1024) onClose?.() } })

  const renderMenuItem = (item, index) => {
    const Icon = iconMap[item.icon] || Utensils
    const count = getBadgeCount(item.label, item.path) || 0

    if (item.type === "link") {
      const on = isActive(item.path)
      return (
        <Link
          key={index}
          {...linkProps(item.path)}
          title={isCollapsed ? item.label : undefined}
          aria-label={isCollapsed ? item.label : undefined}
          aria-current={on ? "page" : undefined}
          className={cn(
            "relative flex h-9 items-center gap-2.5 rounded-lg border px-3 text-sm font-semibold",
            on ? "border-white/15 bg-white/10 text-white" : "border-transparent text-neutral-300 hover:bg-white/5 hover:text-white",
            isCollapsed && "justify-center px-0"
          )}
        >
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span className="flex-1 truncate">{item.label}</span>}
          {!isCollapsed ? <Badge count={count} /> : count > 0 && <span className="absolute right-2 top-1 h-2.5 w-2.5 rounded-full border-2 border-neutral-950 bg-red-600" />}
        </Link>
      )
    }

    if (item.type !== "expandable") return null
    const sectionKey = item.label.toLowerCase().replace(/\s+/g, "")
    const isExpanded = Boolean(expandedSections[sectionKey])
    const subItems = item.subItems || []
    const allSubPaths = subItems.map((si) => si.path)
    const groupActive = allSubPaths.some((p) => isActive(p, allSubPaths))
    const toggle = () => toggleSection(sectionKey)

    if (isCollapsed) {
      return (
        <button
          key={index}
          type="button"
          // The narrow rail has no room for the list: it opens the rail with the group open.
          onClick={() => { if (!isExpanded) toggle(); toggleCollapse() }}
          title={item.label}
          aria-label={item.label}
          className={cn("relative flex h-9 w-full items-center justify-center rounded-lg hover:bg-white/5", groupActive ? "bg-white/10 text-white" : "text-neutral-300")}
        >
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
          {count > 0 && <span className="absolute right-2 top-1 h-2.5 w-2.5 rounded-full border-2 border-neutral-950 bg-red-600" />}
        </button>
      )
    }

    return (
      <div key={index}>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isExpanded}
          className={cn("flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-semibold hover:bg-white/5", groupActive ? "text-white" : "text-neutral-200")}
        >
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-neutral-300" />
          <span className="flex-1 truncate">{item.label}</span>
          <Badge count={count} />
          <ChevronDown aria-hidden="true" className={cn("sb-anim h-4 w-4 shrink-0 text-neutral-400", !isExpanded && "-rotate-90")} />
        </button>
        <div className="sb-anim grid" style={{ gridTemplateRows: isExpanded ? "1fr" : "0fr" }} inert={!isExpanded}>
          <div className="min-h-0 overflow-hidden">
            <div className="ml-5 space-y-0.5 py-1 pl-3">
              {subItems.map((subItem, subIndex) => {
                const active = isActive(subItem.path, allSubPaths)
                return (
                  <Link
                    key={subIndex}
                    {...linkProps(subItem.path)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-8 items-center gap-2.5 rounded-md px-3 py-1.5 text-sm",
                      active ? "bg-white/10 font-semibold text-white" : "text-neutral-300 hover:bg-white/5 hover:text-white"
                    )}
                  >
                    <span aria-hidden="true" className={cn("h-1.5 w-1.5 shrink-0 rounded-full", active ? "bg-white" : "bg-neutral-500")} />
                    <span className="flex-1 truncate">{subItem.label}</span>
                    {subItem.countKey && badges[subItem.countKey] > 0 && (
                      <span className="shrink-0 text-[11px] tabular-nums text-neutral-400">{badges[subItem.countKey] > 999 ? "999+" : badges[subItem.countKey]}</span>
                    )}
                    {subItem.alertKey && <Badge count={badges[subItem.alertKey] || 0} />}
                    {!subItem.countKey && !subItem.alertKey && <Badge count={getBadgeCount(subItem.label, subItem.path) || 0} />}
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <style>{`
        /* Near-black rail with white text. The --sb-* names are used below. */
        .admin-sidebar-root {
          --sb-surface: #0a0a0a;
          --sb-border: rgba(38, 38, 38, 0.9);
          --sb-hover: rgba(255, 255, 255, 0.05);
          --sb-ink: #ffffff;
          --sb-ink-soft: #e5e5e5;
          --sb-ink-faint: #a3a3a3;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Helvetica Neue', sans-serif;
        }

        /*
         * Only the rail (its width and slide) and an opening group animate. Transitions on every item made the browser
         * recalculate style for ~90 items on each collapse (measured: ~6x more work), which made it stutter.
         */
        .admin-sidebar-root * { transition: none !important; }
        .admin-sidebar-root:not([data-resizing="true"]) .sb-anim {
          transition: grid-template-rows 200ms cubic-bezier(0.22, 1, 0.36, 1), rotate 200ms cubic-bezier(0.22, 1, 0.36, 1) !important;
        }
        @media (prefers-reduced-motion: reduce) { .admin-sidebar-root, .admin-sidebar-root .sb-anim { transition: none !important; } }

        .admin-sidebar-scroll { scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.18) transparent; }
        .admin-sidebar-root :is(a, button):focus-visible { outline: 2px solid #ffffff; outline-offset: -2px; border-radius: 0.5rem; }
      `}</style>
      <div
        data-resizing={resizing ? "true" : undefined}
        // admin-sidebar-root is where the palette custom properties are defined, so
        // every var(--sb-*) below resolves from here. It also scopes the focus-ring
        // and reduced-motion rules to this rail rather than the whole document.
        className={cn(
          "admin-sidebar-root",
          "bg-[var(--sb-surface)] border-r border-[var(--sb-border)] h-[100dvh] fixed left-0 top-0 z-[70] lg:z-50 flex flex-col overflow-hidden",
          "transform transition-[transform,width] duration-200 ease-out [contain:layout_paint]",
          "lg:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full",
          isCollapsed ? "w-20" : "w-[min(20rem,calc(100vw-1.5rem))] lg:w-80"
        )}
      >
        {/* Header with Logo and Brand */}
        <div className="shrink-0 px-3 pt-3 pb-3 border-b border-[var(--sb-border)] bg-neutral-900">
          <div className={cn("flex items-center mb-3", isCollapsed ? "flex-col gap-2" : "justify-between")}>
            {!isCollapsed && (
              <AdminSidebarBrand logo={logoSrc} name={displayTitle} role={isRestricted(access) ? "Sub-admin" : "Admin panel"} onError={handleLogoError} />
            )}
            {isCollapsed && (
              <div className="w-full flex items-center justify-center">
                <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center ring-1 ring-white/10">
                  <img
                    src={logoSrc}
                    alt={displayTitle}
                    className="w-10 h-10 object-contain"
                    loading="lazy"
                    onError={handleLogoError}
                  />
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                onClick={toggleCollapse}
                className="text-[var(--sb-ink-faint)] hover:text-[var(--sb-ink)] transition-colors duration-150 p-1.5 rounded-lg hover:bg-[var(--sb-hover)]"
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
              <button
                onClick={onClose}
                className="lg:hidden text-[var(--sb-ink-faint)] hover:text-[var(--sb-ink)] transition-colors duration-150"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {!isCollapsed && (
            <div className="mb-3">
              <AdminModuleTabs
                modules={moduleTiles.map((m) => ({ key: m.key, label: m.short, active: m.active, disabled: !m.enabled, onClick: () => m.enabled && navigate(m.to) }))}
                master={masterItems.length > 0 ? {
                  active: inMaster,
                  onClick: () => navigate(masterHome),
                } : null}
              />
            </div>
          )}

          {/* Search Bar */}
          {!isCollapsed && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--sb-ink-faint)] w-4 h-4 z-10" />
              <Input
                type="text"
                placeholder="Search Menu..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={cn(
                  "w-full h-10 pl-9 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-white/40 focus:border-white/40 transition-colors duration-150 text-left",
                  searchQuery ? "pr-9" : "pr-3"
                )}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--sb-ink-faint)] hover:text-[var(--sb-ink)] transition-colors duration-150 z-10"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Navigation Menu */}
        <nav ref={navRef} className="admin-sidebar-scroll flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 pt-3 pb-6 space-y-0.5">
          {filteredMenuData.length === 0 && searchQuery.trim() ? (
            <div className="px-3 py-12 text-left">
              <p className="text-[var(--sb-ink-soft)] text-sm font-medium text-left">No menu items found</p>
              <p className="text-[var(--sb-ink-faint)] text-sm mt-2 text-left">Try a different search term</p>
            </div>
          ) : (
            filteredMenuData.map((item, index) => {
              if (item.type === "link") {
                return renderMenuItem(item, index)
              }

              if (item.type === "section") {
                return (
                  <div
                    key={index}
                    className={cn(
                      index > 0 ? "mt-3 border-t border-neutral-800/70 pt-3" : ""
                    )}
                  >
                    {!isCollapsed && item.label && (
                      <div className="mb-1 px-3 py-1.5">
                        <span className="text-xs font-bold uppercase tracking-wide text-neutral-500">{item.label}</span>
                      </div>
                    )}
                    <div className="space-y-0.5">
                      {item.items.map((subItem, subIndex) => renderMenuItem(subItem, `${index}-${subIndex}`))}
                    </div>
                  </div>
                )
              }

              return null
            })
          )}
        </nav>
        {/* Fades the list out at the bottom so it reads as scrollable without a scrollbar. */}
        <div aria-hidden="true" className="pointer-events-none relative z-10 -mt-6 h-6 shrink-0 bg-[var(--sb-surface)]" />
      </div>
    </>
  )
}
