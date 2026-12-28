// Home page sections. Every animation is CSS, started when the block scrolls into view
// ([data-reveal] gets .is-in from useReveal; the tracking map plays while it is on screen): no scroll listeners.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bike, Check, Clock, Heart, LayoutGrid, LifeBuoy, MapPin, Phone, RotateCcw, TicketPercent, Wallet } from 'lucide-react'
import { STOPS, THINGS, TRACK_STEPS } from './content'
import { PARTNERS, iconSrc } from './services'
import { NEW_TAB } from './chrome'

/* ---------- live tracking: the route draws and the rider rides it, once, when it scrolls in ---------- */

const MAP_ROUTE = 'M 92 350 L 92 300 Q 92 280 112 280 L 268 280 Q 288 280 288 260 L 288 168 Q 288 148 308 148 L 452 148 Q 472 148 472 128 L 472 78'

// The town under the route. Blocks: x, y, w, h, tone. Houses: x, y, w, h, roof tone. Trees: x, y, r.
const BLOCKS = [[-10, -10, 82, 138, 'park'], [112, -10, 156, 138, 'sand'], [308, -10, 144, 138, 'lawn'], [492, -10, 80, 270, 'sand'], [-10, 168, 82, 92, 'sand'],
  [112, 168, 156, 92, 'lawn'], [308, 168, 144, 92, 'sand'], [-10, 300, 82, 110, 'lawn'], [112, 300, 156, 110, 'sand'], [308, 300, 144, 110, 'park'], [492, 300, 80, 110, 'sand']]
const HOUSES = [[126, 6, 58, 44, 0], [196, 6, 58, 44, 1], [126, 64, 46, 50, 2], [184, 64, 70, 50, 0], [322, 8, 50, 46, 1], [322, 68, 64, 46, 0], [506, 14, 50, 60, 2], [506, 134, 50, 52, 0],
  [506, 198, 50, 48, 1], [6, 182, 52, 62, 0], [126, 182, 60, 64, 2], [322, 182, 52, 64, 1], [386, 182, 52, 64, 0], [6, 316, 46, 44, 1], [126, 314, 56, 60, 0], [196, 314, 58, 36, 1], [506, 316, 50, 60, 0]]
const TREES = [[18, 22, 13], [46, 46, 16], [20, 78, 15], [50, 104, 11], [394, 20, 11], [420, 42, 14], [410, 100, 12], [516, 104, 11], [544, 104, 11], [208, 192, 12], [240, 202, 15], [212, 236, 13],
  [330, 322, 14], [434, 318, 11], [430, 384, 15], [332, 386, 12], [30, 388, 14], [212, 380, 13], [242, 372, 10]]
const TONE = { park: '#8fce7c', lawn: '#c3e6b1', sand: '#ffe3bd' }
const ROOF = [['#f79a3e', '#ee7f16'], ['#fdf6ea', '#f0dfc4'], ['#3f8f63', '#2f7a51']]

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
          <h2>See it move, all the way to you</h2>
          <p className="ao-lead">
            A meal, a grocery bag, a shopping parcel or a cab: it stays on your screen from the first tap to your door.
            Once it is on the road, you see it move on the map in real time.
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
          <svg viewBox="0 0 560 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="560" height="400" fill="#3b5c4c" />
            <path d="M 92 0 V 400 M 288 0 V 400 M 472 0 V 400 M 0 148 H 560 M 0 280 H 560" stroke="#fff" strokeOpacity=".4" strokeWidth="1.5" strokeDasharray="9 9" fill="none" />
            {BLOCKS.map(([x, y, w, h, tone]) => <rect key={`${x} ${y}`} x={x} y={y} width={w} height={h} rx="12" fill={TONE[tone]} />)}
            <ellipse cx="380" cy="352" rx="38" ry="25" fill="#7cc8e8" />
            <path d="M 358 348 q 7 -5 14 0 t 14 0 M 374 360 q 6 -4 12 0 t 12 0" stroke="#fff" strokeOpacity=".75" strokeWidth="2" fill="none" strokeLinecap="round" />
            {HOUSES.map(([x, y, w, h, c]) => (
              <g key={`${x} ${y}`}>
                <rect x={x + 3} y={y + 4} width={w} height={h} rx="6" fill="#053b22" opacity=".16" />
                <rect x={x} y={y} width={w} height={h} rx="6" fill={ROOF[c][0]} />
                <path d={`M ${x} ${y + h / 2} H ${x + w} V ${y + h - 6} q 0 6 -6 6 H ${x + 6} q -6 0 -6 -6 Z`} fill={ROOF[c][1]} />
              </g>
            ))}
            {TREES.map(([x, y, s]) => (
              <g key={`${x} ${y}`}>
                <circle cx={x + 2} cy={y + 3} r={s} fill="#053b22" opacity=".16" />
                <circle cx={x} cy={y} r={s} fill="#2f8f52" />
                <circle cx={x - s * 0.25} cy={y - s * 0.25} r={s * 0.55} fill="#4fb06c" />
              </g>
            ))}
            <path d={MAP_ROUTE} stroke="#fff" strokeOpacity=".5" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path className="ao-map__route" d={MAP_ROUTE} stroke="#ff8a1c" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
            <circle className="ao-map__ping" cx="472" cy="62" r="28" fill="#ff8a1c" opacity=".3" />
            {/* the scooter from above: it faces right, and turns with the road */}
            <g className="ao-map__rider" style={{ offsetPath: `path('${MAP_ROUTE}')` }}>
              <g transform="scale(1.35)">
                <rect x="-24" y="-9" width="50" height="22" rx="11" fill="#04150c" opacity=".28" />
                <rect x="-25" y="-3" width="9" height="6" rx="3" fill="#1c2521" />
                <rect x="17" y="-3" width="11" height="6" rx="3" fill="#1c2521" />
                <rect x="-17" y="-6" width="36" height="12" rx="6" fill="#fff" />
                <path d="M 14 -13 Q 18 0 14 13" stroke="#1c2521" strokeWidth="3" fill="none" strokeLinecap="round" />
                <circle cx="21" cy="0" r="2.6" fill="#ffd45c" />
                <path d="M 0 -9 L 13 -11 M 0 9 L 13 11" stroke="#0b5a35" strokeWidth="5" strokeLinecap="round" />
                <ellipse cx="0" cy="0" rx="8" ry="11" fill="#0b5a35" />
                <circle cx="4" cy="0" r="7" fill="#fff" />
                <path d="M 7 -6 A 7 7 0 0 1 7 6 Z" fill="#1c2521" />
                <rect x="-23" y="-10" width="18" height="20" rx="4" fill="#f57c0b" />
                <path d="M -14 -10 V 10" stroke="#fff" strokeWidth="2.5" />
              </g>
            </g>
            {[[92, 366, 'pot_of_food'], [472, 58, 'house_with_garden']].map(([x, y, icon]) => (
              <g key={icon}>
                <circle cx={x} cy={y} r="25" fill="#fff" stroke="#f57c0b" strokeWidth="3" />
                <image href={iconSrc(icon)} x={x - 16} y={y - 16} width="32" height="32" />
              </g>
            ))}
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
const THING_TONE = ['orange', 'green']

export function SmallThings() {
  return (
    <section className="ao-section ao-things" aria-labelledby="ao-things-h">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          <h2 id="ao-things-h">The same comforts in every service</h2>
        </div>
        <ul className="ao-things__grid">
          {THINGS.map((t, i) => {
            const Icon = THING_ICON[t.key]
            return (
              <li key={t.key} className={`ao-thing ao-tone--${THING_TONE[i % THING_TONE.length]}`} data-reveal style={{ transitionDelay: `${(i % 3) * 50}ms` }}>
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

const STOP_ICON = [LayoutGrid, Wallet, Bike]

export function Steps({ steps = STOPS, icons = STOP_ICON, id = 'how', kicker, title = 'Three steps, whatever you need' }) {
  return (
    <section id={id} className="ao-section ao-steps-sec" aria-labelledby={`${id}-h`}>
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          {kicker && <p className="ao-kicker">{kicker}</p>}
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

/* ---------- partners: six doors, as on the brand poster ---------- */

export function PartnerIndex() {
  return (
    <section id="partners" className="ao-section az-partners" aria-labelledby="az-partners-h">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          <h2 id="az-partners-h" className="az-ruled"><span>Be a part of Apnazo</span></h2>
          <p className="ao-lead">Grow together. Deliver more. Every partner gets a panel made for their kind of work.</p>
        </div>
        <ul className="az-pgrid" data-reveal>
          {PARTNERS.map(({ art, name, body, to }) => {
            const inner = (
              <>
                <img src={iconSrc(art)} width="200" height="200" loading="lazy" alt="" />
                <strong>{name}</strong>
                <span className="az-pcard__body">{body}</span>
                {to ? <span className="az-pcard__go">Join now<ArrowRight size={16} strokeWidth={2.4} aria-hidden="true" /></span> : <em className="az-soon">Coming soon</em>}
              </>
            )
            return <li key={name}>{to ? <Link to={to} className="az-pcard" {...NEW_TAB}>{inner}</Link> : <div className="az-pcard">{inner}</div>}</li>
          })}
        </ul>
      </div>
    </section>
  )
}
