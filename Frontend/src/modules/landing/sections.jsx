// Home page sections. Every animation is CSS, started when the block scrolls into view
// ([data-reveal] gets .is-in from useReveal; the tracking map plays while it is on screen): no scroll listeners.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, ArrowUpRight, Bike, CarTaxiFront, Check, Clock, Heart, Hotel, LifeBuoy, MapPin, Phone, RotateCcw, ShoppingBasket,
  ShoppingCart, Sparkles, Store, TicketPercent, UtensilsCrossed, Wallet, Wrench,
} from 'lucide-react'
import { APP_LIVE, ITEMS, MODULES, PLAY_URL, STOPS, THINGS, TRACK_STEPS } from './content'
import { NEW_TAB } from './chrome'

/* ---------- the services: one card each, more cards as modules are added ---------- */

const MODULE_ICON = { food: UtensilsCrossed, quick: ShoppingBasket }
const MODULE_EXTRA = {
  food: { tag: 'Hot and fresh', points: ['Full menus near you', 'Coupons at checkout', 'Rider live on the map'] },
  quick: { tag: 'In minutes', points: ['Fruit and vegetables', 'Milk, bread and eggs', 'Snacks and home basics'] },
}
const SOON = [['Taxi & Travel', 'Rides and trips', CarTaxiFront], ['Hotels', 'Rooms and stays', Hotel], ['Home services', 'Repairs and more', Wrench], ['E-commerce', 'Shop online', ShoppingCart]]

export function Modules() {
  return (
    <section className="ao-section ao-modules" aria-labelledby="ao-modules-h">
      <span id="food" className="ao-anchor" />
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          <p className="ao-kicker">One app, everyday needs</p>
          <h2 id="ao-modules-h">What would you like today?</h2>
          <p className="ao-lead">Pick a service in the app. Same account, same addresses, same way to pay.</p>
        </div>
        <div className="ao-modules__grid">
          {MODULES.filter((m) => m.live).map((m, i) => {
            const Icon = MODULE_ICON[m.key] || Sparkles
            const extra = MODULE_EXTRA[m.key] || { points: [] }
            return (
              <article key={m.key} id={m.key === 'quick' ? 'quick' : undefined} className={`ao-mod ao-mod--${m.key}`} data-reveal style={{ transitionDelay: `${i * 60}ms` }}>
                <div className="ao-mod__art">
                  <img src={m.img} width="1440" height="900" loading="lazy" alt="" />
                  <span className="ao-mod__tag"><Clock size={14} strokeWidth={2.5} aria-hidden="true" />{extra.tag}</span>
                </div>
                <div className="ao-mod__body">
                  <div className="ao-mod__title">
                    <span className="ao-mod__icon"><Icon size={22} strokeWidth={2} aria-hidden="true" /></span>
                    <h3>{m.title}</h3>
                  </div>
                  <p>{m.body}</p>
                  <ul>
                    {extra.points.map((pt) => <li key={pt}><Check size={14} strokeWidth={3} aria-hidden="true" />{pt}</li>)}
                  </ul>
                  {APP_LIVE
                    ? <a className="ao-mod__go" href={PLAY_URL} target="_blank" rel="noreferrer">Order on the app <ArrowRight size={16} strokeWidth={2.25} aria-hidden="true" /></a>
                    : <span className="ao-mod__go ao-mod__go--soon" aria-disabled="true">App coming soon on Google Play</span>}
                </div>
              </article>
            )
          })}
          <article className="ao-mod ao-mod--soon" data-reveal style={{ transitionDelay: '120ms' }}>
            <span className="ao-chip ao-chip--light"><Sparkles size={13} strokeWidth={2.25} aria-hidden="true" />Coming soon</span>
            <h3>More on the way</h3>
            <p>New services are joining the same app. Your account, addresses and wallet come along.</p>
            <ul className="ao-mod__soon-list">
              {SOON.map(([label, sub, I], k) => (
                <li key={label} style={{ '--k': k }}>
                  <span className="ao-mod__soon-icon"><I size={20} strokeWidth={2} aria-hidden="true" /></span>
                  <span><strong>{label}</strong><small>{sub}</small></span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </div>
    </section>
  )
}

/* ---------- a moving shelf of what people order ---------- */

export function ItemStrip() {
  const row = [...ITEMS, ...ITEMS]
  return (
    <section className="ao-strip" aria-label="Things people order on Apnazo">
      <div className="ao-strip__track">
        {row.map((it, i) => (
          <figure key={`${it.id}-${i}`} className="ao-strip__item" aria-hidden={i >= ITEMS.length ? 'true' : undefined}>
            <img src={it.src} width="120" height="160" loading="lazy" alt="" />
            <figcaption><strong>{it.name}</strong><span>{it.world}</span></figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}

/* ---------- live tracking: the route draws and the rider rides it, once, when it scrolls in ---------- */

const MAP_ROUTE = 'M 92 388 L 92 300 Q 92 280 112 280 L 268 280 Q 288 280 288 260 L 288 168 Q 288 148 308 148 L 452 148 Q 472 148 472 128 L 472 84'

/* True while at least a fifth of the element is on screen. */
function useInView(ref, threshold = 0.2) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) { setOn(true); return undefined }
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, threshold])
  return on
}

export function TrackShowcase() {
  const ref = useRef(null)
  const live = useInView(ref)
  const [seen, setSeen] = useState(false)
  useEffect(() => { if (live) setSeen(true) }, [live])
  return (
    <section ref={ref} className={`ao-section ao-track ${seen ? 'is-seen' : ''} ${live ? 'is-live' : ''}`} aria-label="Live order tracking">
      <div className="ao-wrap ao-track__grid">
        <div className="ao-track__copy">
          <p className="ao-kicker"><span className="ao-live-dot" aria-hidden="true" />Live tracking</p>
          <h2>Watch it come to you</h2>
          <p className="ao-lead">
            Every order shows where it is, from the moment the kitchen accepts it to the knock on your door.
            Once it is picked up, your rider moves on the map in real time.
          </p>
          <ol className="ao-timeline">
            {TRACK_STEPS.map(([t, d], i) => (
              <li key={t} className={`ao-tl--${i}`}>
                <span className="ao-timeline__dot" aria-hidden="true"><Check size={11} strokeWidth={3} /></span>
                <span className="ao-timeline__t">{t}</span>
                <span className="ao-timeline__d">{d}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="ao-map" role="img" aria-label="A map with the rider moving from the restaurant to your home">
          <svg viewBox="0 0 560 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="560" height="460" fill="#f4efe6" />
            <g fill="#ffffff">
              {[[20, 20, 52, 96], [112, 20, 156, 108], [308, 20, 144, 108], [492, 20, 52, 240], [20, 136, 52, 124], [112, 168, 156, 92],
                [308, 168, 144, 92], [20, 300, 52, 140], [112, 300, 156, 140], [308, 300, 144, 140], [492, 300, 52, 140]].map(([x, y, w, h]) => (
                <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="10" />
              ))}
            </g>
            <g fill="#d9eedd">
              <rect x="328" y="320" width="104" height="100" rx="12" />
              <rect x="132" y="40" width="72" height="68" rx="12" />
            </g>
            <path d={MAP_ROUTE} stroke="#f3dcc6" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path className="ao-map__route" d={MAP_ROUTE} stroke="#f26a1b" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
            <g transform="translate(92 400)">
              <circle r="18" fill="#0f5d4c" />
              <path d="M -5 -7 V 7 M 3 -7 V 7 M -8 -7 V -1 Q -5 2 -2 -1 V -7" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>
            <g transform="translate(472 70)">
              <circle className="ao-map__ping" r="20" fill="#f26a1b" opacity=".2" />
              <circle r="12" fill="#f26a1b" />
              <path d="M -5 2 L 0 -4 L 5 2 V 6 H -5 Z" fill="#fff" />
            </g>
            <g className="ao-map__rider" style={{ offsetPath: `path('${MAP_ROUTE}')` }}>
              <circle r="15" fill="#f26a1b" opacity=".22" />
              <circle r="8" fill="#fff" stroke="#f26a1b" strokeWidth="3.5" />
            </g>
          </svg>
          <span className="ao-map__done" aria-hidden="true"><Check size={14} strokeWidth={3} />Delivered</span>
          <div className="ao-map__card">
            <div className="ao-map__eta">
              <span className="ao-map__label">Your order</span>
              <strong className="ao-map__eta-a">Arriving in 12 min</strong>
              <strong className="ao-map__eta-b">Delivered</strong>
            </div>
            <div className="ao-map__rider-row">
              <span className="ao-map__face">RK</span>
              <span><strong>Rohit</strong><span>Your delivery partner</span></span>
              <span className="ao-map__call"><Phone size={15} strokeWidth={2} aria-hidden="true" /></span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------- the small things ---------- */

const THING_ICON = { addr: MapPin, coupon: TicketPercent, pay: Wallet, rate: Heart, again: RotateCcw, help: LifeBuoy }
const THING_TONE = ['orange', 'green', 'blue', 'rose', 'amber', 'violet']

export function SmallThings() {
  return (
    <section className="ao-section ao-things" aria-labelledby="ao-things-h">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          <p className="ao-kicker">The small things</p>
          <h2 id="ao-things-h">Made for the way you order</h2>
        </div>
        <ul className="ao-things__grid">
          {THINGS.map((t, i) => {
            const Icon = THING_ICON[t.key]
            return (
              <li key={t.key} className={`ao-thing ao-tone--${THING_TONE[i % THING_TONE.length]}`} data-reveal style={{ transitionDelay: `${(i % 3) * 50}ms` }}>
                <span className="ao-thing__n" aria-hidden="true">0{i + 1}</span>
                <span className="ao-thing__icon"><Icon size={22} strokeWidth={2} aria-hidden="true" /></span>
                <h3>{t.title}</h3>
                <p>{t.body}</p>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/* ---------- how it works: numbered cards on a dashed route ---------- */

const STOP_ICON = [ShoppingBasket, Wallet, Bike]

export function Steps({ steps = STOPS, icons = STOP_ICON, id = 'how', kicker = 'How it works', title = 'From your phone to your door in three stops' }) {
  return (
    <section id={id} className="ao-section ao-steps-sec" aria-labelledby={`${id}-h`}>
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          <p className="ao-kicker">{kicker}</p>
          <h2 id={`${id}-h`}>{title}</h2>
        </div>
        <ol className={`ao-steps ao-steps--${steps.length}`} data-reveal>
          {steps.map(([t, d], i) => {
            const Icon = icons[i] || Clock
            return (
              <li key={t} style={{ '--i': i }}>
                <span className="ao-steps__big" aria-hidden="true">{i + 1}</span>
                <span className="ao-steps__icon"><Icon size={24} strokeWidth={2} aria-hidden="true" /></span>
                <span className="ao-steps__n">Step {i + 1}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

/* ---------- partners: one green band, two doors ---------- */

const PARTNER_ROWS = [
  {
    to: '/restaurant-partner',
    icon: Store,
    who: 'Restaurants and stores',
    title: 'Bring your kitchen or store online',
    body: 'List your menu or your shelves, set your offers and timings, and take orders from customers nearby.',
  },
  {
    to: '/delivery-partner',
    icon: Bike,
    who: 'Delivery partners',
    title: 'Ride on your own hours',
    body: 'Deliver meals and groceries around your area. Go online when it suits you and withdraw to your bank.',
  },
]

export function PartnerIndex() {
  return (
    <section className="ao-section ao-partners" aria-labelledby="ao-partners-h">
      <div className="ao-wrap">
        <div className="ao-partners__band" data-reveal>
          <div className="ao-partners__head">
            <p className="ao-kicker ao-kicker--light">Partner with Apnazo</p>
            <h2 id="ao-partners-h">Grow with the people who order near you</h2>
            <p>Restaurants, stores and riders run their side of Apnazo from their own app and panel.</p>
            <Link to="/partner" className="ao-btn ao-btn--light" {...NEW_TAB}>Partner sign in <ArrowRight size={17} strokeWidth={2} aria-hidden="true" /></Link>
          </div>
          <ul className="ao-partners__cards">
            {PARTNER_ROWS.map(({ to, icon: Icon, who, title, body }) => (
              <li key={to}>
                <Link to={to} className="ao-pcard" {...NEW_TAB}>
                  <span className="ao-pcard__icon"><Icon size={22} strokeWidth={1.75} aria-hidden="true" /></span>
                  <span className="ao-pcard__who">{who}</span>
                  <span className="ao-pcard__title">{title}</span>
                  <span className="ao-pcard__body">{body}</span>
                  <span className="ao-pcard__go">Learn more <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
