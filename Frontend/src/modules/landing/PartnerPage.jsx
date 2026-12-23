// /restaurant-partner and /delivery-partner: one layout, filled from PARTNER_PAGES in content.js
import { motion } from 'framer-motion'
import {
  BadgeCheck, Bike, BarChart3, CarTaxiFront, Check, Clock, FileText, Gift, History, Hotel, LifeBuoy, ListChecks, Navigation, Power,
  Rocket, ShoppingBasket, Smartphone, Star, Store, Tag, UserPlus, UtensilsCrossed, Wallet,
} from 'lucide-react'
import './landing.css'
import { PARTNER_PAGES } from './content'
import { ArrowButton, Faq, HeroBackdrop, SiteFooter, SiteNav, StoreButton, useReveal, useSitePage } from './chrome'
import { Steps } from './sections'
import audienceRestaurant from '@food/assets/partner/hub_restaurant.webp'
import audienceStore from '@food/assets/partner/hub_store.webp'

const EASE = [0.22, 1, 0.36, 1]
const ICONS = {
  menu: UtensilsCrossed, offers: Tag, clock: Clock, orders: ListChecks, star: Star, wallet: Wallet,
  power: Power, route: Navigation, gift: Gift, history: History, help: LifeBuoy, chart: BarChart3,
}
const STEP_ICONS = {
  restaurant: [UserPlus, FileText, BadgeCheck, Rocket],
  delivery: [Smartphone, UserPlus, FileText, Power],
}

// The restaurant page's banner: every Apnazo service a partner can grow with, as photo tiles. Food and Quick
// Commerce take orders today; Taxi & Travel and Hotels are on the way. Static: the page's entrance is its only motion.
const SERVICES = [
  { key: 'food', img: audienceRestaurant, icon: UtensilsCrossed, name: 'Food & Restaurants', note: 'Live now', live: true },
  { key: 'quick', img: audienceStore, icon: ShoppingBasket, name: 'Quick Commerce', note: 'Live now', live: true },
  { key: 'taxi', img: '/landing/photos/mod-taxi.webp', icon: CarTaxiFront, name: 'Taxi & Travel', note: 'Coming soon' },
  { key: 'hotel', img: '/landing/photos/mod-hotel.webp', icon: Hotel, name: 'Hotels', note: 'Coming soon' },
]

function RestaurantVisual() {
  return (
    <div className="ao-svc" role="img" aria-label="Apnazo services: Food and Quick Commerce live now, Taxi and Hotels coming soon">
      <div className="ao-svc__card" aria-hidden="true">
        <div className="ao-svc__head">
          <img src="/apnazo-partner-logo.png" width="44" height="44" alt="" />
          <span className="ao-svc__title"><strong>One partner panel</strong><small>For every Apnazo service</small></span>
          <span className="ao-svc__badge"><span className="ao-live-dot" />2 live</span>
        </div>
        <div className="ao-svc__grid">
          {SERVICES.map(({ key, img, icon: Icon, name, note, live }) => (
            <figure key={key} className={`ao-svc__tile ao-svc__tile--${key}`}>
              <img src={img} alt="" loading="lazy" />
              <figcaption>
                <span className={`ao-svc__ic ao-svc__ic--${key}`}><Icon /></span>
                <span className="ao-svc__name"><strong>{name}</strong><small className={live ? 'is-live' : ''}>{note}</small></span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
      <div className="ao-svc__chip" aria-hidden="true"><span className="ao-float__icon ao-float__icon--green"><Check size={16} strokeWidth={3} /></span><span><strong>Free to register</strong><small>Go live in four steps</small></span></div>
    </div>
  )
}

const RIDE_ROUTE = 'M 70 300 L 200 300 Q 220 300 220 280 L 220 140 Q 220 120 240 120 L 310 120'

function RiderVisual() {
  return (
    <div className="ao-phone" role="img" aria-label="The rider app: a map with the route from pickup to drop, and a new delivery to accept">
      <div className="ao-phone__screen">
        <svg className="ao-phone__map" viewBox="0 0 360 560" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
          <rect width="360" height="560" fill="#f4efe6" />
          <g fill="#ffffff">
            {[[0, 0, 50, 100], [90, 0, 110, 100], [240, 0, 120, 100], [0, 140, 50, 140], [90, 140, 110, 140], [240, 140, 120, 140], [0, 320, 50, 240], [90, 320, 110, 240], [240, 320, 120, 240]].map(([x, y, w, h]) => (
              <rect key={`${x}-${y}`} x={x + 4} y={y + 4} width={w - 8} height={h - 8} rx="10" />
            ))}
          </g>
          <rect x="102" y="152" width="86" height="116" rx="12" fill="#d9eedd" />
          <path d={RIDE_ROUTE} stroke="#f3dcc6" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d={RIDE_ROUTE} className="ao-phone__route" stroke="#f26a1b" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
          <circle cx="70" cy="300" r="10" fill="#0f5d4c" />
          <circle cx="310" cy="120" r="16" fill="#f26a1b" opacity=".2" />
          <circle cx="310" cy="120" r="9" fill="#f26a1b" />
        </svg>
        <div className="ao-phone__top">
          <span><span className="ao-dot ao-dot--green" />You are online</span>
          <span className="ao-switch is-on" aria-hidden="true"><span /></span>
        </div>
        <div className="ao-phone__sheet">
          <div className="ao-phone__sheet-head"><strong>New delivery</strong><span>0:24</span></div>
          <ol className="ao-phone__stops">
            <li><span className="ao-phone__pin" /><span><small>Pickup</small>Shahi Handi</span></li>
            <li><span className="ao-phone__pin ao-phone__pin--drop" /><span><small>Drop</small>Sunrise Residency</span></li>
          </ol>
          <div className="ao-kot__actions"><span className="ao-kot__reject">Skip</span><span className="ao-kot__accept">Accept</span></div>
        </div>
      </div>
    </div>
  )
}

export default function PartnerPage({ kind }) {
  const page = PARTNER_PAGES[kind]
  const scrolled = useSitePage(`${page.title} · Apnazo`)
  useReveal([kind])
  const rise = (i) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.35, ease: EASE, delay: i * 0.04 } })
  const AudienceIcon = kind === 'delivery' ? Bike : Store

  const primary = page.primary.href
    ? <StoreButton href={page.primary.href} top="Get the rider app on" tone="light" />
    : <ArrowButton to={page.primary.to} tone="primary" newTab>{page.primary.label}</ArrowButton>

  return (
    <div className="ao">
      <SiteNav scrolled={scrolled} />
      <main>
        <section className="ao-hero ao-hero--partner ao-hero--dark">
          <HeroBackdrop />
          <div className="ao-wrap ao-hero__grid">
            <div className="ao-hero__copy">
              <motion.p className="ao-eyebrow" {...rise(0)}><span className="ao-dot" />{page.kicker}</motion.p>
              <motion.h1 className="ao-h1--sm" {...rise(1)}>{page.headline}</motion.h1>
              <motion.p className="ao-hero__lead" {...rise(2)}>{page.lead}</motion.p>
              <motion.div className="ao-hero__actions" {...rise(3)}>
                {primary}
                {page.secondary && <StoreButton href={page.secondary.href} top="Partner app on" tone="light" />}
              </motion.div>
            </div>
            <motion.div className="ao-phero__vis" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE, delay: 0.08 }}>
              {kind === 'delivery' ? <RiderVisual /> : <RestaurantVisual />}
            </motion.div>
          </div>
        </section>

        <section className="ao-section">
          <div className="ao-wrap">
            <div className="ao-sec-head ao-sec-head--center" data-reveal>
              <p className="ao-kicker">Who it is for</p>
              <h2>{kind === 'delivery' ? 'Ride with us if you have a vehicle and some time' : 'Made for kitchens and stores of every size'}</h2>
            </div>
            <div className="ao-audience">
              {page.audience.map(([t, d], i) => {
                const photo = kind === 'restaurant' ? [audienceRestaurant, audienceStore][i] : null
                return (
                  <div key={t} className={`ao-audience__item ${photo ? '' : 'ao-audience__item--plain'} ${i ? 'ao-tone--green' : 'ao-tone--orange'}`} data-reveal style={{ transitionDelay: `${i * 60}ms` }}>
                    {photo && <div className="ao-audience__photo"><img src={photo} alt="" loading="lazy" /></div>}
                    <div className="ao-audience__body">
                      <span className="ao-thing__icon"><AudienceIcon size={22} strokeWidth={2} aria-hidden="true" /></span>
                      <h3>{t}</h3>
                      <p>{d}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <Steps steps={page.steps} icons={STEP_ICONS[kind]} id="steps" kicker="Getting started" title={page.stepsTitle} />

        <section className="ao-section ao-things">
          <div className="ao-wrap">
            <div className="ao-sec-head ao-sec-head--center" data-reveal>
              <p className="ao-kicker">{kind === 'delivery' ? 'The rider app' : 'The partner panel'}</p>
              <h2>{page.featuresTitle}</h2>
            </div>
            <ul className="ao-things__grid">
              {page.features.map(([icon, t, d], i) => {
                const Icon = ICONS[icon]
                return (
                  <li key={t} className={`ao-thing ao-tone--${['orange', 'green', 'blue', 'rose', 'amber', 'violet'][i % 6]}`} data-reveal style={{ transitionDelay: `${(i % 3) * 50}ms` }}>
                    <span className="ao-thing__n" aria-hidden="true">0{i + 1}</span>
                    <span className="ao-thing__icon"><Icon size={22} strokeWidth={2} aria-hidden="true" /></span>
                    <h3>{t}</h3>
                    <p>{d}</p>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        <section className="ao-section ao-faq-sec-wrap">
          <div className="ao-wrap ao-faq-sec">
            <div className="ao-faq-sec__head" data-reveal>
              <p className="ao-kicker">Questions</p>
              <h2>Before you sign up</h2>
              <p className="ao-lead">Anything else? Reach our team from the Support page.</p>
              <ArrowButton to="/support" tone="ghost">Visit Support</ArrowButton>
            </div>
            <div data-reveal><Faq items={page.faq} /></div>
          </div>
        </section>

        <section className="ao-section ao-close-sec">
          <div className="ao-wrap">
            <div className="ao-close" data-reveal>
              <div className="ao-close__copy">
                <p className="ao-kicker ao-kicker--light">{kind === 'delivery' ? 'Start riding' : 'Start selling'}</p>
                <h2>{kind === 'delivery' ? <>Ready to ride? <span>Start earning nearby.</span></> : <>Ready to take orders? <span>Grow with Apnazo.</span></>}</h2>
                <p>{kind === 'delivery' ? 'Download the rider app and sign up in a few minutes.' : 'Register your restaurant or store and our team will take it from there.'}</p>
                <ul className="ao-close__chips">
                  {(kind === 'delivery' ? ['Your own hours', 'Wallet and withdrawals', 'Help in the app'] : ['Free to register', 'Live order alerts', 'Payouts to your bank']).map((c) => (
                    <li key={c}><Check size={14} strokeWidth={3} aria-hidden="true" />{c}</li>
                  ))}
                </ul>
                {page.primary.href
                  ? <StoreButton href={page.primary.href} top="Get the rider app on" tone="light" />
                  : <ArrowButton to={page.primary.to} tone="light" newTab>{page.primary.label}</ArrowButton>}
              </div>
              <div className="ao-close__art" aria-hidden="true">
                <img className="ao-close__p ao-close__p--a" src={kind === 'delivery' ? '/landing/photos/hero-food.webp' : audienceRestaurant} alt="" loading="lazy" />
                <img className="ao-close__p ao-close__p--b" src={kind === 'delivery' ? '/landing/photos/mod-quick.webp' : audienceStore} alt="" loading="lazy" />
                <span className="ao-close__logo"><img src={kind === 'delivery' ? '/apnazo-rider-logo.png' : '/apnazo-partner-logo.png'} width="88" height="88" alt="" /></span>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
