import { useEffect } from "react"
import { Link, useLocation } from "react-router-dom"
import { preloadWhenIdle } from "@/shared/utils/lazyPreload"
import { Check, Clock, Headphones, LockKeyhole, PackageCheck, ShoppingBasket, Store, TrendingUp, UtensilsCrossed } from "lucide-react"
import { useFeatureFlags } from "@/config/featureFlags"
import { Logo } from "@/shared/components/ApnazoLogo"

// The public site's colours (modules/landing) over the partner tokens, for the sign-in and application screens only:
// the panel behind the sign-in keeps its own.
export const PARTNER_TINT = {
  "--pd-bg": "#f1f8ec",
  "--pd-surface-2": "#f7fbf4",
  "--pd-surface-3": "#edf5e8",
  "--pd-line": "#dbe7d6",
  "--pd-line-strong": "#b9cdb8",
  "--pd-ink": "#0a2e1c",
  "--pd-ink-2": "#40584b",
  "--pd-ink-3": "#64796d",
  "--pd-brand": "#f07505",
  "--pd-brand-hover": "#d96500",
  "--pd-brand-soft": "#fff0df",
  "--pd-brand-text": "#b04e00",
  "--pd-green": "#0b5a35",
  "--pd-green-hover": "#053b22",
  "--pd-green-soft": "#e3f3dd",
  "--pd-grid": "rgba(5, 59, 34, 0.05)",
}

/** The box around a sign-in form: a card on a computer; on a phone the form sits straight on the sheet. */
// The frame itself draws the card on a computer now (heading and form together), so the form needs no box of its own.
export const AUTH_CARD = ""

/** The Apnazo mark with "Partner" under it. light: for a dark photo behind it. */
export function HubBrand({ small = false, light = false }) {
  return (
    <Link to="/partner" className="flex w-fit items-center" aria-label="Apnazo Partner">
      <Logo size={small ? 46 : 60} light={light} tag="Partner" />
    </Link>
  )
}

// Each sign-in has its own colour and its own little live screen over the photo.
const KINDS = {
  restaurant: {
    label: "Restaurant",
    icon: UtensilsCrossed,
    overlay: "from-[#042c1a]/95 via-[#053b22]/60 to-[#042c1a]/25",
    phoneOverlay: "from-[#042c1a]/95 via-[#053b22]/55 to-[#042c1a]/45",
    glow: "bg-[radial-gradient(60%_50%_at_100%_0%,rgba(239,95,18,0.14),transparent)]",
    accent: "bg-brand",
    login: "/food/restaurant/login",
  },
  store: {
    label: "Quick store",
    icon: ShoppingBasket,
    overlay: "from-[#042c1a]/95 via-[#053b22]/60 to-[#042c1a]/25",
    phoneOverlay: "from-[#042c1a]/95 via-[#053b22]/55 to-[#042c1a]/45",
    glow: "bg-[radial-gradient(60%_50%_at_100%_0%,rgba(15,93,76,0.14),transparent)]",
    accent: "bg-green",
    login: "/partner/login/store",
  },
}

function LiveCards({ kind }) {
  const restaurant = kind === "restaurant"
  return (
    <div aria-hidden className="pointer-events-none absolute right-8 top-28 w-[250px] space-y-3 xl:right-10">
      <div className="pd-rise pd-bob rounded-2xl bg-white/95 p-4 text-ink shadow-pop backdrop-blur" style={{ "--d": "0.35s" }}>
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-extrabold">
            <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60" /><span className="relative inline-flex size-2.5 rounded-full bg-brand" /></span>
            New order
          </span>
          <span className="text-[11px] font-semibold text-ink-3">Just now</span>
        </div>
        <p className="mt-1 text-[11.5px] text-ink-3">{restaurant ? "#AP 2517 · 2 items · Delivery" : "#AP 3108 · 6 items · Delivery"}</p>
        <div className="mt-3 space-y-1.5 border-y border-dashed border-line py-2.5 text-[12.5px] font-semibold">
          {(restaurant ? [["Chicken biryani", "× 1"], ["Butter naan", "× 2"]] : [["Milk 1 L", "× 2"], ["Brown eggs", "× 12"]]).map(([n, q]) => (
            <p key={n} className="flex justify-between"><span>{n}</span><span className="text-ink-3">{q}</span></p>
          ))}
        </div>
        <div className="mt-3 flex justify-end gap-1.5 text-[11.5px] font-bold">
          <span className="rounded-full bg-surface-3 px-3 py-1 text-ink-3">Reject</span>
          <span className="rounded-full bg-green-soft px-3 py-1 text-green">Accept</span>
        </div>
      </div>
      <div className="pd-rise pd-bob ml-10 flex items-center [@media(max-height:780px)]:hidden gap-3 rounded-2xl bg-white/95 px-3.5 py-3 text-ink shadow-pop backdrop-blur" style={{ "--d": "0.55s", animationDelay: "0.55s, -2s" }}>
        <span className={`flex size-9 items-center justify-center rounded-xl ${restaurant ? "bg-brand-soft text-brand-text" : "bg-warning-soft text-warning"}`}>
          {restaurant ? <Clock className="size-4" /> : <PackageCheck className="size-4" />}
        </span>
        <span className="leading-tight">
          <span className="block text-[12.5px] font-bold">{restaurant ? "Preparing · 12 min" : "Low stock · Milk 1 L"}</span>
          <span className="block text-[11px] text-ink-3">{restaurant ? "Rider assigned" : "3 left, restock soon"}</span>
        </span>
      </div>
      <div className="pd-rise pd-bob mr-6 flex items-center [@media(max-height:780px)]:hidden gap-3 rounded-2xl bg-white/95 px-3.5 py-3 text-ink shadow-pop backdrop-blur" style={{ "--d": "0.75s", animationDelay: "0.75s, -4s" }}>
        <span className="flex size-9 items-center justify-center rounded-xl bg-green-soft text-green"><TrendingUp className="size-4" /></span>
        <span className="leading-tight">
          <span className="block text-[12.5px] font-bold">Sales today</span>
          <span className="block text-[11px] text-ink-3">See it live on your dashboard</span>
        </span>
      </div>
    </div>
  )
}

// The store sign-in runs on the green: buttons, links and focus rings follow --pd-brand.
const STORE_TINT = {
  "--pd-brand": "#0b5a35",
  "--pd-brand-hover": "#053b22",
  "--pd-brand-soft": "#e3f3dd",
  "--pd-brand-text": "#0b5a35",
}

/** Restaurant | Store: jump between the two sign-ins (a switched-off module is left out). */
function KindSwitch({ kind }) {
  const flags = useFeatureFlags()
  const { pathname } = useLocation()
  const options = [
    ["restaurant", flags.food !== false],
    ["store", flags.qc !== false],
  ].filter(([, on]) => on)
  if (options.length < 2 || /signup|register/.test(pathname)) return null
  return (
    <div className="mb-6 grid w-full grid-cols-2 rounded-2xl border border-line bg-surface p-1 shadow-panel sm:inline-flex sm:w-fit lg:mb-7" role="tablist" aria-label="Partner type">
      {options.map(([k]) => {
        const { label, icon: Icon, login, accent } = KINDS[k]
        const on = k === kind
        return (
          <Link key={k} to={login} role="tab" aria-selected={on}
            className={`flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-[14px] font-bold transition duration-300 ${on ? `${accent} text-white shadow-panel` : "text-ink-3 hover:bg-surface-3 hover:text-ink"}`}>
            <Icon className="size-4" />{label}
          </Link>
        )
      })}
    </div>
  )
}

/**
 * The frame of every partner screen.
 * A sign-in or sign-up, restaurant or store (kind): the photo full height with the brand green over it and a few live
 * order cards, the form on the right. Phone and web view: the photo on top, the form on a sheet over it. The Partner
 * Hub (ChoosePartner) is a page of the public site and does not use this frame.
 */
export default function PartnerAuthFrame({ image, title, subtitle, points = [], wide = false, kind = "restaurant", bottomInset = 0, children }) {
  const k = KINDS[kind] || KINDS.restaurant
  const KindIcon = k.icon
  // the other sign-in (and the hub) load in the background, so the Restaurant | Store switch is instant
  useEffect(() => {
    if (kind === "store") preloadWhenIdle("food-app", "restaurant-router", "panel:OrdersMain", "panel:Dashboard", "restaurant-auth")
    else preloadWhenIdle("partner-app", "partner-login", "partner-hub")
  }, [kind])
  return (
    <div className="pd-font flex min-h-[100dvh] flex-col bg-surface text-ink lg:flex-row lg:bg-canvas" style={PARTNER_TINT}>
      {/* phone */}
      <div className="relative h-[34dvh] max-h-[320px] min-h-[220px] shrink-0 overflow-hidden bg-[#053b22] text-white lg:hidden">
        <img src={image} alt="" className="pd-zoom absolute inset-0 size-full max-w-none object-cover object-[50%_22%]" />
        <div className={`absolute inset-0 bg-gradient-to-t ${k.phoneOverlay}`} />
        <div className="relative flex h-full flex-col justify-between px-5 pb-12 pt-4">
          <div className="flex items-center justify-between">
            <HubBrand small light />
            <Link to="/support" className="rounded-full bg-white/90 px-3.5 py-2 text-[13px] font-semibold text-ink">Need help?</Link>
          </div>
          <div>
            <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold backdrop-blur"><KindIcon className="size-3.5" />{k.label} partner</span>
            <p className="pd-display max-w-[320px] text-2xl font-extrabold leading-[1.2]">{title}</p>
          </div>
        </div>
      </div>

      {/* computer */}
        <aside className="relative hidden w-[46%] max-w-[700px] shrink-0 overflow-clip lg:block">
          <div className="sticky top-0 h-screen overflow-hidden text-white">
            <img src={image} alt="" className="pd-zoom absolute inset-0 size-full max-w-none object-cover object-top" />
            <div className={`absolute inset-0 bg-gradient-to-t ${k.overlay}`} />
            <div className="absolute inset-0 bg-gradient-to-r from-black/25 to-transparent" />
            <div className="relative flex h-full flex-col justify-between p-10">
              <div className="pd-rise"><HubBrand light /></div>
              <div className="max-w-md">
                <span className="pd-rise mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-[13px] font-bold ring-1 ring-white/20 backdrop-blur" style={{ "--d": "0.1s" }}>
                  <KindIcon className="size-4" />{k.label} partner
                </span>
                <h2 className="pd-rise pd-display text-[38px] font-extrabold leading-[1.1] xl:text-[44px]" style={{ "--d": "0.16s" }}>{title}</h2>
                {subtitle && <p className="pd-rise mt-3 text-[15.5px] leading-relaxed text-white/80" style={{ "--d": "0.22s" }}>{subtitle}</p>}
                {points.length > 0 && (
                  <ul className="mt-6 flex flex-wrap gap-2">
                    {points.map((p, i) => (
                      <li key={p} className="pd-rise flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[13px] font-semibold ring-1 ring-white/15 backdrop-blur" style={{ "--d": `${0.28 + i * 0.05}s` }}>
                        <Check className="size-3.5 text-[#7ee2b8]" strokeWidth={3} />{p}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <LiveCards kind={kind} />
          </div>
        </aside>

      <main className="relative z-10 -mt-7 flex min-w-0 flex-1 flex-col overflow-clip rounded-t-[28px] bg-surface lg:mt-0 lg:rounded-none lg:bg-transparent" style={{ paddingBottom: bottomInset || undefined, ...(kind === "store" ? STORE_TINT : null) }}>
        <div aria-hidden className="pd-grid pointer-events-none absolute inset-0 hidden [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)] lg:block" />
        <div aria-hidden className={`pointer-events-none absolute inset-0 hidden lg:block ${k.glow}`} />
        <div aria-hidden className="pd-drift pointer-events-none absolute -bottom-40 -left-24 hidden size-96 rounded-full bg-brand/10 blur-3xl lg:block" />
        <div aria-hidden className="pd-drift pointer-events-none absolute -right-20 top-24 hidden size-72 rounded-full bg-brand/10 blur-3xl lg:block" style={{ animationDelay: "-7s" }} />
        <header className="relative hidden items-center justify-end gap-3 px-10 py-5 lg:flex">
          <Link to="/support" className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-2.5 shadow-panel transition hover:border-line-strong">
            <span className="flex size-8 items-center justify-center rounded-xl bg-brand-soft text-brand-text"><Headphones className="size-4" /></span>
            <span className="leading-tight"><span className="block text-[11.5px] text-ink-3">Need help?</span><span className="block text-[13.5px] font-bold">Partner support</span></span>
          </Link>
        </header>
        <div className={`relative mx-auto flex w-full flex-1 flex-col px-5 pb-8 pt-7 sm:px-6 lg:px-10 lg:pb-12 lg:pt-0 lg:justify-center ${wide ? "max-w-[620px]" : "max-w-[500px]"}`}>
          <div className="pd-rise" style={{ "--d": "0.1s" }}><KindSwitch kind={kind} /></div>
              <div className="pd-rise relative lg:rounded-[30px] lg:border lg:border-line lg:bg-surface lg:p-9 lg:shadow-[0_1px_2px_rgba(5,59,34,0.05),0_40px_80px_-40px_rgba(5,59,34,0.35)]" style={{ "--d": "0.16s" }}>
                <span aria-hidden className="absolute inset-x-9 top-0 hidden h-1 rounded-b-full bg-brand lg:block" />
                {children}
              </div>
              <p className="pd-rise mt-5 flex items-center justify-center gap-2 text-[12.5px] font-medium text-ink-3" style={{ "--d": "0.24s" }}>
                <LockKeyhole className="size-3.5" />Secure sign-in with a one-time code. We never ask for a password.
              </p>
        </div>
        <footer className="relative flex items-center justify-center gap-5 pb-6 text-xs font-medium text-ink-3">
          <span className="hidden items-center gap-1.5 sm:flex"><Store className="size-3.5" />Apnazo Partner</span>
          <Link to="/terms?role=restaurant" className="hover:text-ink">Partner terms</Link>
          <Link to="/privacy?role=restaurant" className="hover:text-ink">Privacy policy</Link>
        </footer>
      </main>
    </div>
  )
}
