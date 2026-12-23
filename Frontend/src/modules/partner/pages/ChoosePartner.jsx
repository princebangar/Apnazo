import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import {
  ArrowRight, ArrowUpRight, BadgeCheck, BarChart3, BellRing, CarTaxiFront, Check, FileText, Hotel, Landmark, LayoutDashboard,
  LogIn, MousePointerClick, Rocket, Search, ShoppingBasket, ShoppingCart, Smartphone, Sparkles, Store, TicketPercent,
  UtensilsCrossed, Wrench,
} from "lucide-react"
import { useFeatureFlags } from "@/config/featureFlags"
import PartnerAuthFrame from "../components/PartnerAuthFrame"
import { preloadWhenIdle } from "@/shared/utils/lazyPreload"
import useSmoothScroll from "@/shared/hooks/useSmoothScroll"
import restaurantArt from "@food/assets/partner/hub_restaurant.webp"
import storeArt from "@food/assets/partner/hub_store.webp"

/*
 * The Partner Hub: what kind of partner are you? The answer picks the sign-in (or sign-up) flow, opened in a new tab.
 *
 * LIVE: the types that sign up today. `module` is the module each belongs to (Master > Feature flags); a switched-off
 * module offers no sign-up. SOON: modules on the way, shown as "Coming soon"; move one to LIVE once its sign-up exists.
 *
 * The Medical (pharmacy) card is not offered on the public page: the payment gateway's review asked for no
 * medicine/pharmacy content on the website, and Medical is switched off in App Services. The medical sign-up
 * itself still exists (PARTNER_TYPES.medical) for invited pharmacies.
 */
const LIVE = [
  {
    type: "restaurant", module: "food", icon: UtensilsCrossed, art: restaurantArt,
    title: "Food & Restaurant", body: "Restaurants of every size. Manage your menu, offers and orders.",
    iconBg: "bg-brand", ring: "hover:border-brand",
  },
  {
    type: "store", module: "qc", icon: ShoppingBasket, art: storeArt,
    title: "Quick Commerce", body: "Grocery, supermarkets and daily needs delivered in minutes. Manage products, stock and orders.",
    iconBg: "bg-green", ring: "hover:border-green",
  },
]
const SOON = [
  { key: "travel", icon: CarTaxiFront, title: "Taxi & Travel", body: "List your vehicles and offer rides and trips.", tile: "from-[#ffd54f] to-[#f5a400]", soft: "bg-[#fff6d6]" },
  { key: "hotel", icon: Hotel, title: "Hotel", body: "Rooms and stays, booked by guests nearby.", tile: "from-[#8ea8ff] to-[#3b5bdb]", soft: "bg-[#eaf0ff]" },
  { key: "services", icon: Wrench, title: "Service Provider", body: "Repairs, cleaning, beauty and home services.", tile: "from-[#c4a3ff] to-[#7c3aed]", soft: "bg-[#f3ecff]" },
  { key: "ecommerce", icon: ShoppingCart, title: "E-commerce", body: "Sell fashion, electronics and more online.", tile: "from-[#ff9db5] to-[#e0335f]", soft: "bg-[#ffecf1]" },
]
const JOURNEY = [
  { icon: MousePointerClick, title: "Select business", body: "Pick what you run" },
  { icon: FileText, title: "Submit documents", body: "PAN, bank, FSSAI or GST" },
  { icon: BadgeCheck, title: "Verification", body: "Our team checks your details" },
  { icon: Rocket, title: "Go live", body: "Start taking orders" },
]
const PERKS = [
  { icon: BellRing, title: "Live order alerts", body: "With sound, on web and app", tone: "bg-brand-soft text-brand-text" },
  { icon: TicketPercent, title: "Offers & coupons", body: "Combos, BOGO, freebies", tone: "bg-[#fff6d6] text-[#a46300]" },
  { icon: BarChart3, title: "Sales reports", body: "Daily earnings and insights", tone: "bg-[#eaf0ff] text-[#1f4fd6]" },
  { icon: Landmark, title: "Bank payouts", body: "Withdraw your earnings", tone: "bg-green-soft text-green" },
]

// The sign-in opens in its own tab; the hub stays open in this one.
const LOGIN_OF = (type) => (type === "restaurant" ? "/food/restaurant/login" : `/partner/login/${type}`)
const openTab = (type) => window.open(LOGIN_OF(type), "_blank", "noopener")

export default function ChoosePartner() {
  const flags = useFeatureFlags()
  const [q, setQ] = useState("")
  useSmoothScroll()
  const options = LIVE.filter((o) => flags[o.module] !== false)

  // both sign-ins load in the background, so the one picked opens with no wait
  useEffect(() => {
    preloadWhenIdle("restaurant-router", "restaurant-auth")
    preloadWhenIdle("partner-login")
  }, [])

  const match = (t) => !q.trim() || `${t.title} ${t.body} ${t.type === "store" ? "kirana grocery store" : ""}`.toLowerCase().includes(q.trim().toLowerCase())
  const live = useMemo(() => options.filter(match), [options, q]) // eslint-disable-line react-hooks/exhaustive-deps
  const soon = SOON.filter(match)

  return (
    <PartnerAuthFrame
      hub
      image={restaurantArt}
      title={<>Grow your business with <span className="text-brand">Apnazo</span></>}
      subtitle="Reach customers nearby and manage orders, menu or stock, offers and payouts, all from one panel."
      points={["More customers nearby", "Live order alerts", "Offers and coupons", "Payouts to your bank", "Help from our support team"]}
    >
      {/* steps + already a partner */}
      <div className="pd-rise grid gap-4 2xl:grid-cols-[1fr_auto] 2xl:items-center">
        <ol className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-line bg-surface p-3 shadow-panel [scrollbar-width:none]">
          {JOURNEY.map((s, i) => (
            <li key={s.title} className="flex min-w-max flex-1 items-center gap-2">
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${i === 0 ? "bg-brand text-on-brand shadow-[0_0_0_4px_var(--pd-brand-soft)]" : "bg-surface-3 text-ink-3"}`}>{i + 1}</span>
              <span className={`text-[13px] font-semibold ${i === 0 ? "text-brand-text" : "text-ink-3"}`}>{s.title}</span>
              {i < JOURNEY.length - 1 && <span className="mx-1 h-px min-w-6 flex-1 border-t-2 border-dashed border-line-strong" />}
            </li>
          ))}
        </ol>
        {options.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-green/15 bg-green-soft px-4 py-3 2xl:flex-nowrap">
            <LogIn className="size-5 shrink-0 text-green" />
            <span className="text-[13.5px] font-semibold text-ink">Already a partner?</span>
            <div className="flex gap-2">
              {options.map((o) => (
                <button key={o.type} type="button" onClick={() => openTab(o.type)} className="inline-flex items-center gap-1.5 rounded-xl bg-green px-3.5 py-2 text-[13px] font-bold text-white transition hover:bg-green-hover active:scale-[0.98]">
                  {o.type === "restaurant" ? "Restaurant" : "Quick store"} login <ArrowUpRight className="size-3.5" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* heading + search */}
      <div className="pd-rise mt-9 flex flex-col gap-4 md:flex-row md:items-end md:justify-between" style={{ "--d": "0.08s" }}>
        <div>
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-brand-text"><Sparkles className="size-4" />Join Apnazo Partner Hub</p>
          <h1 className="pd-display mt-1 text-[30px] font-extrabold leading-tight text-ink md:text-[38px]">What do you run?</h1>
          <p className="mt-1.5 text-[15px] text-ink-3">Pick your business type to sign up or sign in. More are on the way.</p>
        </div>
        <label className="flex h-12 w-full items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 shadow-panel transition focus-within:border-brand focus-within:shadow-[0_0_0_4px_var(--pd-brand-soft)] md:w-80">
          <Search className="size-4 shrink-0 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: restaurant, quick, grocery…" className="w-full bg-transparent text-[14px] outline-none placeholder:text-ink-3" />
        </label>
      </div>

      {/* live business cards */}
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {live.map(({ type, icon: Icon, art, title, body, iconBg, ring }, i) => (
          <button
            key={type}
            type="button"
            onClick={() => openTab(type)}
            style={{ "--d": `${0.14 + i * 0.08}s` }}
            className={`pd-rise group relative flex flex-col overflow-hidden rounded-[26px] border-2 border-transparent bg-surface text-left shadow-panel transition duration-300 hover:-translate-y-1.5 hover:shadow-pop focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${ring}`}
          >
            <span className="relative block h-44 overflow-hidden">
              <img src={art} alt="" className={`absolute inset-0 size-full object-cover ${type === "store" ? "object-[50%_90%]" : ""} transition-transform duration-700 group-hover:scale-[1.06]`} />
              <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
              <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11.5px] font-bold text-green backdrop-blur">● Open now</span>
              <span className={`absolute bottom-3 left-4 flex size-12 items-center justify-center rounded-2xl ${iconBg} text-white shadow-lg ring-4 ring-white/90`}><Icon className="size-5" /></span>
            </span>
            <span className="flex flex-1 flex-col p-5">
              <span className="pd-display text-[19px] font-extrabold text-ink">{title}</span>
              <span className="mt-1.5 text-[13.5px] leading-relaxed text-ink-3">{body}</span>
              <span className="mt-4 flex flex-wrap gap-2 text-[12px] font-semibold">
                <span className="flex items-center gap-1.5 rounded-full bg-surface-3 px-2.5 py-1 text-ink-2"><Smartphone className="size-3.5" />Sign up with your phone</span>
                <span className="flex items-center gap-1.5 rounded-full bg-green-soft px-2.5 py-1 text-green"><Check className="size-3.5" strokeWidth={3} />Free to register</span>
              </span>
              <span className="mt-5 flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand text-[14.5px] font-bold text-on-brand shadow-[0_10px_22px_-12px_rgba(239,95,18,0.9)] transition group-hover:bg-brand-hover">
                Get started <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
            </span>
          </button>
        ))}
      </div>

      {/* coming soon */}
      {soon.length > 0 && (
        <>
          <div className="pd-rise mt-8 flex items-center gap-3" style={{ "--d": "0.3s" }}>
            <h2 className="pd-display text-[17px] font-extrabold text-ink">Coming soon to Apnazo</h2>
            <span className="h-px flex-1 bg-line" />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {soon.map(({ key, icon: Icon, title, body, tile, soft }, i) => (
              <div key={key} style={{ "--d": `${0.34 + i * 0.06}s` }}
                className={`pd-rise group relative flex flex-col overflow-hidden rounded-3xl border border-line ${soft} p-5 transition duration-300 hover:-translate-y-1 hover:shadow-panel`}>
                <span aria-hidden className="absolute -right-8 -top-8 size-24 rounded-full bg-white/50" />
                <span className={`relative flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br ${tile} text-white shadow-lg transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105`}>
                  <Icon className="size-7" strokeWidth={1.75} />
                </span>
                <span className="pd-display relative mt-4 text-[16.5px] font-extrabold text-ink">{title}</span>
                <span className="relative mt-1 flex-1 text-[13px] leading-relaxed text-ink-2">{body}</span>
                <span className="relative mt-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-bold text-ink shadow-sm">
                  <span className="size-1.5 rounded-full bg-brand" />Coming soon
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {live.length === 0 && soon.length === 0 && (
        <p className="mt-6 rounded-2xl border border-line bg-surface p-6 text-ink-2">Nothing matches “{q}”. Try “restaurant” or “quick”.</p>
      )}
      {options.length === 0 && !q && (
        <p className="mt-6 rounded-2xl border border-line bg-surface p-6 text-ink-2">New partner sign-ups are not open right now. Please check back later.</p>
      )}

      {/* what you get */}
      <section className="pd-rise mt-10 grid gap-3 rounded-3xl border border-[#ffd9bd] bg-[linear-gradient(110deg,#fff4ea,#fffaf5_60%,#eef8f2)] p-4 sm:grid-cols-2 lg:grid-cols-4" style={{ "--d": "0.4s" }}>
        {PERKS.map(({ icon: Icon, title, body, tone }) => (
          <div key={title} className="flex items-center gap-3 rounded-2xl bg-white/80 p-3.5 shadow-sm">
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon className="size-5" /></span>
            <span className="leading-tight"><span className="block text-[13.5px] font-bold text-ink">{title}</span><span className="mt-0.5 block text-[12px] text-ink-3">{body}</span></span>
          </div>
        ))}
      </section>

      {/* how it works */}
      <section className="pd-rise mt-6 rounded-3xl border border-line bg-surface p-6 shadow-panel md:p-7" style={{ "--d": "0.45s" }}>
        <h2 className="pd-display text-[19px] font-extrabold text-ink">How it works</h2>
        <p className="mt-0.5 text-[13.5px] text-ink-3">From registration to going live in four steps</p>
        <ol className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {JOURNEY.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="relative flex items-start gap-3">
              <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${["bg-brand-soft text-brand-text", "bg-[#e8eeff] text-[#1f4fd6]", "bg-green-soft text-green", "bg-[#f3e8ff] text-[#7c3aed]"][i]}`}><Icon className="size-5" /></span>
              <span>
                <span className="block text-[14px] font-bold text-ink">{i + 1}. {title}</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-3">{body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* many outlets */}
      <section className="pd-rise relative mt-6 overflow-hidden rounded-3xl bg-[radial-gradient(120%_140%_at_0%_0%,#13715c_0%,#0f5d4c_45%,#0b4639_100%)] p-6 text-white md:p-8" style={{ "--d": "0.5s" }}>
        <div aria-hidden className="pd-drift absolute -right-16 -top-16 size-56 rounded-full bg-white/5" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15"><Store className="size-6" /></span>
            <div>
              <h2 className="pd-display text-[21px] font-extrabold text-white">Run more than one outlet?</h2>
              <p className="mt-1 max-w-xl text-[14px] leading-relaxed text-white/75">Add every outlet to the same account and switch between them from the panel, with each one’s live orders in view.</p>
              <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] font-semibold text-white/90">
                {["One login", "Outlet switcher", "Live orders per outlet"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5"><Check className="size-4 text-[#7ee2b8]" strokeWidth={3} />{t}</li>
                ))}
              </ul>
            </div>
          </div>
          <Link to="/restaurant-partner" target="_blank" rel="noopener" className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-[14px] font-bold text-green transition hover:bg-[#fff4ec]">
            <LayoutDashboard className="size-4" /> See the partner panel
          </Link>
        </div>
      </section>
    </PartnerAuthFrame>
  )
}
