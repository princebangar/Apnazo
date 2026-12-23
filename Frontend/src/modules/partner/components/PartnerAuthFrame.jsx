import { useEffect } from "react"
import { Link, useLocation } from "react-router-dom"
import { preloadWhenIdle } from "@/shared/utils/lazyPreload"
import { ArrowUpRight, BellRing, Bike, Check, Clock, Headphones, LockKeyhole, Landmark, PackageCheck, ShoppingBasket, Sparkles, Store, TicketPercent, TrendingUp, UtensilsCrossed } from "lucide-react"
import { useFeatureFlags } from "@/config/featureFlags"
import quickArt from "@food/assets/partner/hub_store.webp"
import restro1 from "@food/assets/partner/side_restro_1.webp"
import restro2 from "@food/assets/partner/side_restro_2.webp"
import restro3 from "@food/assets/partner/side_restro_3.webp"
import restro4 from "@food/assets/partner/side_restro_4.webp"

// The Partner Hub's warm page colour, peach at the top easing to a mint at the bottom: the whole page, both columns.
const HUB_BG = "bg-[linear-gradient(180deg,#ffe9d8_0%,#fff3ea_30%,#fff8f2_65%,#f1f8f3_100%)]"

/** The box around a sign-in form: a card on a computer; on a phone the form sits straight on the sheet. */
// The frame itself draws the card on a computer now (heading and form together), so the form needs no box of its own.
export const AUTH_CARD = ""

/** The Partner Hub mark: logo, name, and the line under it. light: for a dark photo behind it. */
export function HubBrand({ small = false, light = false }) {
  return (
    <Link to="/partner" className="flex w-fit items-center gap-3">
      <img src="/apnazo-partner-logo.png" alt="Apnazo Partner" className={`${small ? "size-11" : "size-14"} rounded-2xl bg-white object-contain p-0.5 shadow-panel`} />
      <span className="flex flex-col items-start gap-1 leading-none">
        {/* the name in the logo's own colours, blue into orange; on a photo it stays white */}
        <span className={`pd-display block font-extrabold tracking-[-0.03em] ${small ? "text-[21px]" : "text-[27px]"} ${light ? "text-white" : "bg-[linear-gradient(100deg,#1f4fd6_0%,#2f6bff_55%,#ef5f12_120%)] bg-clip-text text-transparent"}`}>Apnazo</span>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-[5px] text-[10.5px] font-extrabold uppercase tracking-[0.16em] ${light ? "bg-white/15 text-white ring-1 ring-white/25 backdrop-blur" : "bg-brand text-white shadow-[0_6px_14px_-6px_rgba(239,95,18,0.8)]"}`}>
          <span className={`size-1.5 rounded-full ${light ? "bg-[#ffb27a]" : "bg-white"}`} />Partner Hub
        </span>
      </span>
    </Link>
  )
}

// Each sign-in has its own colour and its own little live screen over the photo.
const KINDS = {
  restaurant: {
    label: "Restaurant",
    icon: UtensilsCrossed,
    overlay: "from-[#2a1003]/95 via-[#5a2207]/55 to-[#2a1003]/20",
    phoneOverlay: "from-[#2a1003]/90 via-[#5a2207]/40 to-black/30",
    glow: "bg-[radial-gradient(60%_50%_at_100%_0%,rgba(239,95,18,0.14),transparent)]",
    accent: "bg-brand",
    login: "/food/restaurant/login",
  },
  store: {
    label: "Quick store",
    icon: ShoppingBasket,
    overlay: "from-[#03241c]/95 via-[#0b4639]/55 to-[#03241c]/20",
    phoneOverlay: "from-[#03241c]/90 via-[#0b4639]/40 to-black/30",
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
        <p className="mt-1 text-[11.5px] text-ink-3">{restaurant ? "#AD 2517 · 2 items · Delivery" : "#AD 3108 · 6 items · Delivery"}</p>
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

// The hub's side banner: a designed promo (no figures), the dish on a turning ring.
function PromoBanner() {
  return (
    <div className="pd-rise relative mt-5 overflow-hidden rounded-[28px] bg-[radial-gradient(120%_120%_at_100%_0%,#ff9a52_0%,#f26a1b_42%,#c2410c_100%)] p-6 text-white shadow-pop" style={{ "--d": "0.55s" }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-25 [background-image:radial-gradient(rgba(255,255,255,0.55)_1px,transparent_1.2px)] [background-size:14px_14px] [mask-image:linear-gradient(120deg,black,transparent_60%)]" />
      <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-10 size-44 rounded-full bg-white/10" />
      <div className="relative flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11.5px] font-bold ring-1 ring-white/25 backdrop-blur"><Sparkles className="size-3.5" />Apnazo Partner</span>
          <p className="pd-display mt-3 text-[23px] font-extrabold leading-[1.15]">Your food, on every phone nearby</p>
          <p className="mt-2 text-[13px] leading-relaxed text-white/85">Free to register. Go live in four simple steps.</p>
        </div>
        <div className="relative size-[124px] shrink-0">
          <span aria-hidden className="pd-spin absolute -inset-2 rounded-full border-2 border-dashed border-white/45" />
          <img src="/landing/photos/item-biryani.webp" alt="" loading="lazy" className="size-full rounded-full object-cover shadow-[0_18px_30px_-12px_rgba(0,0,0,0.55)] ring-4 ring-white" />
          <span className="pd-bob absolute -bottom-1 -left-4 flex size-10 items-center justify-center rounded-2xl bg-white text-brand shadow-panel" style={{ animationDelay: "-2s" }}><Bike className="size-5" /></span>
        </div>
      </div>
      <ul className="relative mt-5 flex flex-wrap gap-2 text-[12px] font-semibold">
        {[[BellRing, "Live order alerts"], [TicketPercent, "Offers & coupons"], [Landmark, "Bank payouts"]].map(([Icon, t]) => (
          <li key={t} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[#9a3412] shadow-sm"><Icon className="size-3.5" />{t}</li>
        ))}
      </ul>
    </div>
  )
}

// The restaurants collage for the hub's side column: four small tiles, so each photo shows at its own size.
const RESTRO_TILES = [restro1, restro2, restro3, restro4]

// The store sign-in runs on the green: buttons, links and focus rings follow --pd-brand.
const STORE_TINT = {
  "--pd-brand": "#0f6b56",
  "--pd-brand-hover": "#0b5545",
  "--pd-brand-soft": "#e3f3ec",
  "--pd-brand-text": "#0f6b56",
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
 *  - hub: the Partner Hub (what do you run?): a warm side panel with the promise, ticks and a photo card.
 *  - otherwise a sign-in or sign-up, restaurant or store (kind): the photo full height with that kind's colour over it
 *    and a few live order cards, the form on the right. Phone and web view: the photo on top, the form on a sheet over it.
 */
export default function PartnerAuthFrame({ image, title, subtitle, points = [], wide = false, hub = false, kind = "restaurant", bottomInset = 0, children }) {
  const k = KINDS[kind] || KINDS.restaurant
  const KindIcon = k.icon
  // the other sign-in (and the hub) load in the background, so the Restaurant | Store switch is instant
  useEffect(() => {
    if (hub) return
    if (kind === "store") preloadWhenIdle("restaurant-router", "panel:OrdersMain", "panel:Dashboard", "restaurant-auth")
    else preloadWhenIdle("partner-app", "partner-login", "partner-hub")
  }, [hub, kind])
  return (
    <div className={`pd-font flex min-h-[100dvh] flex-col bg-surface text-ink lg:flex-row ${hub ? HUB_BG : "lg:bg-canvas"}`}>
      {/* phone */}
      <div className="relative h-[34dvh] max-h-[320px] min-h-[220px] shrink-0 overflow-hidden bg-[#2a1a0e] text-white lg:hidden">
        <img src={image} alt="" className="pd-zoom absolute inset-0 size-full max-w-none object-cover object-[50%_22%]" />
        <div className={`absolute inset-0 bg-gradient-to-t ${hub ? "from-[#3a1d08]/90 via-[#3a1d08]/35 to-black/30" : k.phoneOverlay}`} />
        <div className="relative flex h-full flex-col justify-between px-5 pb-12 pt-4">
          <div className="flex items-center justify-between">
            <Link to="/partner"><img src="/apnazo-partner-logo.png" alt="Apnazo Partner" className="size-12 rounded-xl bg-white object-contain p-0.5" /></Link>
            <Link to="/support" className="rounded-full bg-white/90 px-3.5 py-2 text-[13px] font-semibold text-ink">Need help?</Link>
          </div>
          <div>
            {!hub && <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[12px] font-bold backdrop-blur"><KindIcon className="size-3.5" />{k.label} partner</span>}
            <p className="pd-display max-w-[320px] text-2xl font-extrabold leading-[1.2]">{title}</p>
          </div>
        </div>
      </div>

      {/* computer */}
      {hub ? (
        // scrolls with the page: the side panel runs the full height, its content stacked from the top
        <aside className="relative hidden w-[36%] max-w-[540px] shrink-0 overflow-y-clip lg:block">
          <div className="relative flex h-full flex-col px-10 py-8">
            <div aria-hidden className="pd-drift pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[#ffd0ad]/50" />
            <div aria-hidden className="pd-drift pointer-events-none absolute -left-24 top-[45%] size-80 rounded-full bg-[#ffe0c7]/60" style={{ animationDelay: "-3s" }} />
            <div aria-hidden className="pd-drift pointer-events-none absolute -bottom-32 -right-20 size-80 rounded-full bg-[#d8efe4]/80" style={{ animationDelay: "-6s" }} />
            <div className="pd-rise relative"><HubBrand /></div>
            <div className="relative mt-10">
              <h2 className="pd-rise pd-display max-w-md text-[34px] font-extrabold leading-[1.12] text-ink xl:text-[38px]" style={{ "--d": "0.08s" }}>{title}</h2>
              {subtitle && <p className="pd-rise mt-3 max-w-md text-[15px] leading-relaxed text-ink-2" style={{ "--d": "0.14s" }}>{subtitle}</p>}
              {points.length > 0 && (
                <ul className="mt-6 grid max-w-md gap-3">
                  {points.map((p, i) => (
                    <li key={p} className="pd-rise flex items-center gap-3 text-[15px] font-semibold text-ink" style={{ "--d": `${0.2 + i * 0.06}s` }}>
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-green text-white"><Check className="size-3.5" strokeWidth={3} /></span>{p}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="pd-rise relative mt-10" style={{ "--d": "0.5s" }}>
              <div className="grid grid-cols-2 gap-2.5 rounded-[28px] bg-white p-2.5 shadow-pop">
                {RESTRO_TILES.map((src, i) => (
                  <div key={i} className={`overflow-hidden ${["rounded-tl-[20px] rounded-[10px]", "rounded-tr-[20px] rounded-[10px]", "rounded-bl-[20px] rounded-[10px]", "rounded-br-[20px] rounded-[10px]"][i]}`}>
                    <img src={src} alt="" className="aspect-[16/10] w-full object-cover transition-transform duration-700 hover:scale-[1.06]" />
                  </div>
                ))}
              </div>
              <div className="pd-bob absolute -bottom-5 -right-3 flex items-center gap-2.5 rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-panel" style={{ animationDelay: "-1s" }}>
                <span className="flex size-8 items-center justify-center rounded-xl bg-green-soft text-green"><TrendingUp className="size-4" /></span>
                <span className="leading-tight"><span className="block text-[13px] font-bold">More orders</span><span className="block text-[11.5px] text-ink-3">From customers nearby</span></span>
              </div>
              <div className="pd-bob absolute -left-3 -top-5 flex items-center gap-2.5 rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-panel" style={{ animationDelay: "-3s" }}>
                <span className="flex size-8 items-center justify-center rounded-xl bg-brand-soft text-brand-text"><BellRing className="size-4" /></span>
                <span className="leading-tight"><span className="block text-[13px] font-bold">New order</span><span className="block text-[11.5px] text-ink-3">Alerts the moment it comes in</span></span>
              </div>
            </div>
            <PromoBanner />
            <div className="pd-rise relative mt-5 overflow-hidden rounded-3xl border-[5px] border-white bg-white shadow-panel" style={{ "--d": "0.6s" }}>
              <img src={quickArt} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover object-[50%_75%]" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#03241c]/90 via-[#03241c]/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-green px-2.5 py-1 text-[11.5px] font-bold"><ShoppingBasket className="size-3.5" />Quick Commerce</span>
                <p className="pd-display mt-2 text-[17px] font-extrabold leading-snug">Grocery stores and supermarkets</p>
                <p className="text-[12.5px] text-white/80">Products, stock and orders, all in the same panel.</p>
              </div>
            </div>
            <Link to="/support" className="pd-rise relative mt-5 flex items-center gap-3.5 rounded-3xl border border-green/15 bg-white/80 p-4 shadow-panel backdrop-blur transition hover:-translate-y-0.5 hover:shadow-pop" style={{ "--d": "0.6s" }}>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-green text-white"><Headphones className="size-5" /></span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[15px] font-bold text-ink">Questions before you join?</span>
                <span className="mt-0.5 block text-[12.5px] text-ink-3">Our partner team helps with sign-up and documents.</span>
              </span>
              <ArrowUpRight className="size-5 shrink-0 text-green" />
            </Link>
          </div>
        </aside>
      ) : (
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
      )}

      <main className="relative z-10 -mt-7 flex min-w-0 flex-1 flex-col overflow-clip rounded-t-[28px] bg-surface lg:mt-0 lg:rounded-none lg:bg-transparent" style={{ paddingBottom: bottomInset || undefined, ...(!hub && kind === "store" ? STORE_TINT : null) }}>
        {!hub && <div aria-hidden className="pd-grid pointer-events-none absolute inset-0 hidden [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)] lg:block" />}
        {hub && <div aria-hidden className="pd-drift pointer-events-none absolute -right-28 top-[38%] hidden size-96 rounded-full bg-[#ffd0ad]/35 lg:block" style={{ animationDelay: "-4s" }} />}
        {hub && <div aria-hidden className="pd-drift pointer-events-none absolute -bottom-24 left-[30%] hidden size-96 rounded-full bg-[#d8efe4]/70 lg:block" style={{ animationDelay: "-9s" }} />}
        {!hub && <div aria-hidden className={`pointer-events-none absolute inset-0 hidden lg:block ${k.glow}`} />}
        {!hub && <div aria-hidden className="pd-drift pointer-events-none absolute -bottom-40 -left-24 hidden size-96 rounded-full bg-brand/10 blur-3xl lg:block" />}
        {!hub && <div aria-hidden className="pd-drift pointer-events-none absolute -right-20 top-24 hidden size-72 rounded-full bg-brand/10 blur-3xl lg:block" style={{ animationDelay: "-7s" }} />}
        <header className="relative hidden items-center justify-end gap-3 px-10 py-5 lg:flex">
          <Link to="/support" className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 py-2.5 shadow-panel transition hover:border-line-strong">
            <span className="flex size-8 items-center justify-center rounded-xl bg-brand-soft text-brand-text"><Headphones className="size-4" /></span>
            <span className="leading-tight"><span className="block text-[11.5px] text-ink-3">Need help?</span><span className="block text-[13.5px] font-bold">Partner support</span></span>
          </Link>
        </header>
        <div className={`relative mx-auto flex w-full flex-1 flex-col px-5 pb-8 pt-7 sm:px-6 lg:px-10 lg:pb-12 lg:pt-0 ${hub ? "max-w-[1100px]" : `lg:justify-center ${wide ? "max-w-[620px]" : "max-w-[500px]"}`}`}>
          {!hub && <div className="pd-rise" style={{ "--d": "0.1s" }}><KindSwitch kind={kind} /></div>}
          {hub ? children : (
            <>
              <div className="pd-rise relative lg:rounded-[30px] lg:border lg:border-line lg:bg-surface lg:p-9 lg:shadow-[0_1px_2px_rgba(70,40,10,0.05),0_40px_80px_-40px_rgba(70,40,10,0.35)]" style={{ "--d": "0.16s" }}>
                <span aria-hidden className="absolute inset-x-9 top-0 hidden h-1 rounded-b-full bg-brand lg:block" />
                {children}
              </div>
              <p className="pd-rise mt-5 flex items-center justify-center gap-2 text-[12.5px] font-medium text-ink-3" style={{ "--d": "0.24s" }}>
                <LockKeyhole className="size-3.5" />Secure sign-in with a one-time code. We never ask for a password.
              </p>
            </>
          )}
        </div>
        <footer className="relative flex items-center justify-center gap-5 pb-6 text-xs font-medium text-ink-3">
          {!hub && <span className="hidden items-center gap-1.5 sm:flex"><Store className="size-3.5" />Apnazo Partner</span>}
          <Link to="/terms?role=restaurant" className="hover:text-ink">Partner terms</Link>
          <Link to="/privacy?role=restaurant" className="hover:text-ink">Privacy policy</Link>
        </footer>
      </main>
    </div>
  )
}
