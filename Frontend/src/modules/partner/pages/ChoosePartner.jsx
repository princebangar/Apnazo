import { useEffect } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, ArrowUpRight, BadgeCheck, BarChart3, BellRing, Check, FileText, Landmark, LayoutDashboard, MousePointerClick, Rocket, TicketPercent } from "lucide-react"
import { useFeatureFlags } from "@/config/featureFlags"
import { preloadWhenIdle } from "@/shared/utils/lazyPreload"
import "@/modules/landing/landing.css"
import "@/modules/landing/home.css"
import { HeroWave, SiteFooter, SiteNav, scrollToId, useReveal, useSitePage } from "@/modules/landing/chrome"
import { Steps } from "@/modules/landing/sections"
import { PARTNERS, iconSrc } from "@/modules/landing/services"
import restaurantArt from "@food/assets/partner/hub_restaurant.webp"
import chefArt from "@food/assets/partner/restaurant.webp"
import storeArt from "@food/assets/partner/hub_store.webp"

/*
 * The Partner Hub: what kind of partner are you? The answer picks the sign-in (or sign-up) flow, opened in a new tab.
 * It wears the public site's header, footer and colours (modules/landing), so it reads as one website.
 *
 * LIVE: the types that sign up today. `module` is the module each belongs to (Master > Feature flags); a switched-off
 * module offers no sign-up. The "Coming soon" cards are the PARTNERS without a page (landing/services.js).
 *
 * The Medical (pharmacy) card is not offered on the public page: the payment gateway's review asked for no
 * medicine/pharmacy content on the website, and Medical is switched off in App Services. The medical sign-up
 * itself still exists (PARTNER_TYPES.medical) for invited pharmacies.
 */
const LIVE = [
  {
    type: "restaurant", module: "food", art: restaurantArt, icon: "pot_of_food", title: "Food and restaurant",
    body: "Restaurants of every size. Manage your menu, offers, table bookings and orders.",
  },
  {
    type: "store", module: "qc", art: storeArt, icon: "shopping_cart", title: "Quick commerce",
    body: "Grocery stores and supermarkets. Manage products, stock and orders, delivered in minutes.",
  },
]
const SOON = PARTNERS.filter((p) => !p.to)
const STEPS = [
  ["Select your business", "Pick what you run"],
  ["Submit documents", "PAN, bank, FSSAI or GST"],
  ["Get verified", "Our team checks your details"],
  ["Go live", "Start taking orders"],
]
const STEP_ICONS = [MousePointerClick, FileText, BadgeCheck, Rocket]
const PERKS = [
  [BellRing, "Live order alerts", "With sound, on the web and in the app."],
  [TicketPercent, "Offers and coupons", "Combos, buy one get one and freebies, set by you."],
  [BarChart3, "Sales reports", "See your daily earnings and what sells best."],
  [Landmark, "Bank payouts", "Withdraw your earnings to your bank account."],
]

// The sign-in opens in its own tab; the hub stays open in this one.
const LOGIN_OF = (type) => (type === "restaurant" ? "/food/restaurant/login" : `/partner/login/${type}`)
const openTab = (type) => window.open(LOGIN_OF(type), "_blank", "noopener")

export default function ChoosePartner() {
  const flags = useFeatureFlags()
  const options = LIVE.filter((o) => flags[o.module] !== false)
  useSitePage("Apnazo Partner Hub")
  useReveal([options.length])

  // both sign-ins load in the background, so the one picked opens with no wait
  useEffect(() => {
    preloadWhenIdle("food-app", "restaurant-router", "restaurant-auth")
    preloadWhenIdle("partner-login")
  }, [])

  return (
    <div className="ao">
      <SiteNav />
      <main>
        <section className="ao-hero ao-hero--partner">
          <div className="ao-wrap ao-hero__grid">
            <div className="ao-hero__copy">
              <p className="az-script az-hub__tag">Partner Hub</p>
              <h1 className="ao-h1--sm">Grow your business with <span className="ao-hl">Apnazo</span></h1>
              <p className="ao-hero__lead">Reach customers nearby and manage orders, menu or stock, offers and payouts, all from one panel.</p>
              <div className="ao-hero__actions">
                <button type="button" className="ao-btn ao-btn--primary" onClick={() => scrollToId("choose")}>Join as a partner <ArrowRight size={17} strokeWidth={2.4} aria-hidden="true" /></button>
              </div>
              {options.length > 0 && (
                <p className="az-hub__login">
                  Already a partner?
                  {options.map((o) => (
                    <button key={o.type} type="button" onClick={() => openTab(o.type)}>{o.type === "restaurant" ? "Restaurant" : "Store"} login <ArrowUpRight size={15} strokeWidth={2.4} aria-hidden="true" /></button>
                  ))}
                </p>
              )}
            </div>
            <div className="az-svc__art has-two az-hub__art" aria-hidden="true">
              <img className="az-svc__photo" src={chefArt} alt="" />
              <img className="az-svc__photo2" src={storeArt} alt="" />
              <div className="az-w">
                <div className="az-w__head">
                  <span className="az-w__icon"><BellRing size={18} strokeWidth={2.2} /></span>
                  <span><strong>New order</strong><small>Alerts the moment it comes in</small></span>
                </div>
                <ul className="az-w__chips"><li>Reject</li><li className="is-on">Accept</li></ul>
              </div>
            </div>
          </div>
          <HeroWave />
        </section>

        <section id="choose" className="ao-section az-hub__choose" aria-labelledby="hub-h">
          <div className="ao-wrap">
            <div className="ao-sec-head ao-sec-head--center" data-reveal>
              <h2 id="hub-h" className="az-ruled"><span>What do you run?</span></h2>
              <p className="ao-lead">Pick your business to register or sign in with your phone number.</p>
            </div>
            <div className="az-hub__live">
              {options.map(({ type, art, icon, title, body }) => (
                <button key={type} type="button" className="az-hub__card" onClick={() => openTab(type)}>
                  <span className="az-hub__photo"><img src={art} alt="" className={type === "store" ? "is-low" : ""} /></span>
                  <img className="az-hub__icon" src={iconSrc(icon)} width="200" height="200" alt="" />
                  <span className="az-hub__body">
                    <strong>{title}</strong>
                    <span>{body}</span>
                    <span className="az-hub__free"><Check size={15} strokeWidth={3} aria-hidden="true" />Free to register</span>
                    <span className="ao-btn ao-btn--primary">Get started <ArrowRight size={17} strokeWidth={2.4} aria-hidden="true" /></span>
                  </span>
                </button>
              ))}
            </div>
            {options.length === 0 && <p className="ao-lead az-hub__none">New partner sign-ups are not open right now. Please check back later.</p>}
            <ul className="az-pgrid" data-reveal>
              {SOON.map(({ art, name, body }) => (
                <li key={name}>
                  <div className="az-pcard">
                    <img src={iconSrc(art)} width="200" height="200" loading="lazy" alt="" />
                    <strong>{name}</strong>
                    <span className="az-pcard__body">{body}</span>
                    <em className="az-soon">Coming soon</em>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Steps steps={STEPS} icons={STEP_ICONS} id="hub-steps" title="From sign-up to going live" />

        <section className="ao-section" aria-labelledby="hub-perks">
          <div className="ao-wrap">
            <div className="ao-sec-head ao-sec-head--center" data-reveal><h2 id="hub-perks">What you get</h2></div>
            <ul className="az-hub__perks" data-reveal>
              {PERKS.map(([Icon, t, d]) => <li key={t}><Icon size={26} strokeWidth={1.9} aria-hidden="true" /><h3>{t}</h3><p>{d}</p></li>)}
            </ul>
            <div className="az-hub__outlets" data-reveal>
              <div>
                <h2>Run more than one outlet?</h2>
                <p>Add every outlet to the same account and switch between them from the panel, with each one’s live orders in view.</p>
              </div>
              <Link to="/restaurant-partner" target="_blank" rel="noopener" className="ao-btn ao-btn--light"><LayoutDashboard size={17} aria-hidden="true" />See the partner panel</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
