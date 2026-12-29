// Home page sections. Every animation is CSS, started when the block scrolls into view
// ([data-reveal] gets .is-in from useReveal; the tracking map plays while it is on screen): no scroll listeners.
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Phone } from 'lucide-react'
import { iconSrc } from './services'
import { SiteIcon } from './siteIcons'
import { SiteLink } from './chrome'

/* ---------- live tracking: the route draws and the rider rides it, again and again while the map is on screen ---------- */

const MAP_ROUTE = 'M 92 336 L 92 316 Q 92 280 128 280 L 252 280 Q 288 280 288 244 L 288 184 Q 288 148 324 148 L 436 148 Q 472 148 472 112 L 472 78'

// The town under the route. Blocks: x, y, w, h, tone. Houses: x, y, w, h, roof tone. Trees: x, y, r.
const BLOCKS = [[-10, -10, 82, 138, 'park'], [112, -10, 156, 138, 'sand'], [308, -10, 144, 138, 'lawn'], [492, -10, 80, 270, 'sand'], [-10, 168, 82, 92, 'sand'],
  [112, 168, 156, 92, 'lawn'], [308, 168, 144, 92, 'sand'], [-10, 300, 82, 110, 'lawn'], [112, 300, 156, 110, 'sand'], [308, 300, 144, 110, 'park'], [492, 300, 80, 110, 'sand']]
const HOUSES = [[126, 6, 58, 44, 0], [196, 6, 58, 44, 1], [126, 64, 46, 50, 2], [184, 64, 70, 50, 0], [322, 8, 50, 46, 1], [322, 68, 64, 46, 0], [506, 14, 50, 60, 2], [506, 134, 50, 52, 0],
  [506, 198, 50, 48, 1], [6, 182, 52, 62, 0], [126, 182, 60, 64, 2], [322, 182, 52, 64, 1], [386, 182, 52, 64, 0], [6, 316, 46, 44, 1], [126, 314, 56, 60, 0], [196, 314, 58, 36, 1], [506, 316, 50, 60, 0]]
const TREES = [[18, 22, 13], [46, 46, 16], [20, 78, 15], [50, 104, 11], [394, 20, 11], [420, 42, 14], [410, 100, 12], [516, 104, 11], [544, 104, 11], [208, 192, 12], [240, 202, 15], [212, 236, 13],
  [330, 322, 14], [434, 318, 11], [430, 384, 15], [332, 386, 12], [30, 388, 14], [212, 380, 13], [242, 372, 10]]
const TONE = { park: '#8fce7c', lawn: '#c3e6b1', sand: '#ffe3bd' }
const ROOF = [['#f79a3e', '#ee7f16'], ['#fdf6ea', '#f0dfc4'], ['#3f8f63', '#2f7a51']]

/** The scooter from above, riding `route` (a path in the svg's own units) in step with the line drawn behind it. Also in PartnerPage.jsx. */
export function Rider({ route, scale = 1, className = '' }) {
  return (
    <g className={`ao-map__rider ${className}`} style={{ offsetPath: `path('${route}')` }}>
      <g transform={`scale(${scale})`}>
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
  )
}

/** The blocks of a map with their houses and trees; the roads are the gaps between them. `children` lie on the ground (a pond). */
export function Town({ blocks, houses, trees, children }) {
  return (
    <>
      {blocks.map(([x, y, w, h, tone]) => <rect key={`${x} ${y}`} x={x} y={y} width={w} height={h} rx="12" fill={TONE[tone]} />)}
      {children}
      {houses.map(([x, y, w, h, c]) => (
        <g key={`${x} ${y}`}>
          <rect x={x + 3} y={y + 4} width={w} height={h} rx="6" fill="#053b22" opacity=".16" />
          <rect x={x} y={y} width={w} height={h} rx="6" fill={ROOF[c][0]} />
          <path d={`M ${x} ${y + h / 2} H ${x + w} V ${y + h - 6} q 0 6 -6 6 H ${x + 6} q -6 0 -6 -6 Z`} fill={ROOF[c][1]} />
        </g>
      ))}
      {trees.map(([x, y, s]) => (
        <g key={`${x} ${y}`}>
          <circle cx={x + 2} cy={y + 3} r={s} fill="#053b22" opacity=".16" />
          <circle cx={x} cy={y} r={s} fill="#2f8f52" />
          <circle cx={x - s * 0.25} cy={y - s * 0.25} r={s * 0.55} fill="#4fb06c" />
        </g>
      ))}
    </>
  )
}

/** Where a ride starts or ends: a 3D icon in a white disc. */
export const MapPlace = ({ x, y, icon, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <circle r="25" fill="#fff" stroke="#f57c0b" strokeWidth="3" />
    <image href={iconSrc(icon)} x="-16" y="-16" width="32" height="32" />
  </g>
)

/* True while at least `threshold` of the element is on screen. */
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

export function TrackShowcase({ c }) {
  const ref = useRef(null)
  const live = useInView(ref, 0.35) // the map itself, so the ride starts as the map comes into view
  const [seen, setSeen] = useState(false)
  useEffect(() => { if (live) setSeen(true) }, [live])
  return (
    <section data-sec="track" className={`ao-section ao-track ${seen ? 'is-seen' : ''} ${live ? 'is-live' : ''}`} aria-label="Live order tracking">
      <div className="ao-wrap ao-track__grid">
        <div className="ao-track__copy">
          <h2>{c.title}</h2>
          <p className="ao-lead">{c.lead}</p>
          <ol className="ao-timeline">
            {c.steps.map(([t, d], i) => (
              <li key={i} className={`ao-tl--${i}`}>
                <span className="ao-timeline__dot" aria-hidden="true"><Check size={11} strokeWidth={3} /></span>
                <span className="ao-timeline__t">{t}</span>
                <span className="ao-timeline__d">{d}</span>
              </li>
            ))}
          </ol>
        </div>

        <div ref={ref} className="ao-map" role="img" aria-label="A map with the rider moving from the restaurant to your home">
          <svg viewBox="0 0 560 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="560" height="400" fill="#3b5c4c" />
            <path d="M 92 0 V 400 M 288 0 V 400 M 472 0 V 400 M 0 148 H 560 M 0 280 H 560" stroke="#fff" strokeOpacity=".4" strokeWidth="1.5" strokeDasharray="9 9" fill="none" />
            <Town blocks={BLOCKS} houses={HOUSES} trees={TREES}>
              <ellipse cx="380" cy="352" rx="38" ry="25" fill="#7cc8e8" />
              <path d="M 358 348 q 7 -5 14 0 t 14 0 M 374 360 q 6 -4 12 0 t 12 0" stroke="#fff" strokeOpacity=".75" strokeWidth="2" fill="none" strokeLinecap="round" />
            </Town>
            <path d={MAP_ROUTE} stroke="#fff" strokeOpacity=".5" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <path className="ao-map__route" d={MAP_ROUTE} stroke="#ff8a1c" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
            <circle className="ao-map__ping" cx="472" cy="62" r="28" fill="#ff8a1c" opacity=".3" />
            {/* the rider sets off in front of the kitchen and ends behind the door */}
            <MapPlace x={92} y={366} icon="pot_of_food" />
            <Rider route={MAP_ROUTE} scale={1.35} />
            <MapPlace x={472} y={58} icon="house_with_garden" />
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

/** Cards with an icon: what every service shares, and what a partner panel can do (PartnerPage.jsx). */
export function Things({ c, sec }) {
  return (
    <section className="ao-section ao-things" data-sec={sec} aria-labelledby={`${sec}-h`}>
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          {c.kicker && <p className="ao-kicker">{c.kicker}</p>}
          <h2 id={`${sec}-h`}>{c.title}</h2>
        </div>
        <ul className="ao-things__grid">
          {c.items.map((t, i) => (
            <li key={i} className={`ao-thing ao-tone--${i % 2 ? 'green' : 'orange'}`} data-reveal style={{ transitionDelay: `${(i % 3) * 50}ms` }}>
              <span className="ao-thing__icon"><SiteIcon name={t.icon} size={22} /></span>
              <h3>{t.title}</h3>
              <p>{t.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ---------- how it works: numbered cards on a dashed route ---------- */

export function Steps({ c, id, sec = id }) {
  return (
    <section id={id} data-sec={sec} className="ao-section ao-steps-sec" aria-labelledby={`${id}-h`}>
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          {c.kicker && <p className="ao-kicker">{c.kicker}</p>}
          <h2 id={`${id}-h`}>{c.title}</h2>
        </div>
        <ol className={`ao-steps ao-steps--${c.steps.length}`} data-reveal>
          {c.steps.map((s, i) => (
            <li key={i} style={{ '--i': i }}>
              <span className="ao-steps__big" aria-hidden="true">{i + 1}</span>
              <span className="ao-steps__icon"><SiteIcon name={s.icon} size={24} /></span>
              <span className="ao-steps__n">Step {i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ---------- partners: one card per kind of business ---------- */

/** A small partner card. `soon` cards lead nowhere yet. */
export function PartnerCard({ p, go = 'Join now' }) {
  const inner = (
    <>
      <img src={iconSrc(p.art)} width="200" height="200" loading="lazy" alt="" />
      <strong>{p.name}</strong>
      <span className="az-pcard__body">{p.body}</span>
      {p.soon ? <em className="az-soon">Coming soon</em> : go && <span className="az-pcard__go">{go}<ArrowRight size={16} strokeWidth={2.4} aria-hidden="true" /></span>}
    </>
  )
  return p.soon ? <div className="az-pcard">{inner}</div> : <SiteLink to={p.to} className="az-pcard">{inner}</SiteLink>
}

export function PartnerIndex({ c }) {
  return (
    <section id="partners" data-sec="partners" className="ao-section az-partners" aria-labelledby="az-partners-h">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          {c.title && <h2 id="az-partners-h" className="az-ruled"><span>{c.title}</span></h2>}
          <p className="ao-lead">{c.lead}</p>
        </div>
        <ul className="az-pgrid" data-reveal>
          {c.items.filter((p) => p.on !== false).map((p, i) => <li key={i}><PartnerCard p={p} go={c.go} /></li>)}
        </ul>
      </div>
    </section>
  )
}
