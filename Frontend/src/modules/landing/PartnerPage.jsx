// /restaurant-partner and /delivery-partner: one layout, filled from the page's content (content.js, Master > Website).
import { Fragment } from 'react'
import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import './home.css'
import { pic } from './services'
import { SiteIcon } from './siteIcons'
import { sectionOn, useSite } from './siteContent'
import { ArrowButton, BrandMark, Faq, HeroWave, SiteFooter, SiteNav, StoreButton, useReveal, useSitePage } from './chrome'
import { Steps, Things } from './sections'

const EASE = [0.22, 1, 0.36, 1]
const TILES = ['food', 'quick', 'taxi', 'hotel'] // the four places of the banner (landing.css, .ao-svc__tile--*)

// The restaurant page's banner: every Apnazo service a partner can grow with, as photo tiles.
// Static: the page's entrance is its only motion.
function RestaurantVisual({ c }) {
  return (
    <div className="ao-svc" role="img" aria-label={c.panelTitle}>
      <div className="ao-svc__card" aria-hidden="true">
        <div className="ao-svc__head">
          <BrandMark size={46} />
          <span className="ao-svc__title"><strong>{c.panelTitle}</strong><small>{c.panelNote}</small></span>
        </div>
        <div className="ao-svc__grid">
          {c.tiles.slice(0, 4).map(({ img, icon, name, note }, i) => (
            <figure key={i} className={`ao-svc__tile ao-svc__tile--${TILES[i]}`}>
              <img src={pic(img, 600)} alt="" loading="lazy" />
              <figcaption>
                <span className={`ao-svc__ic ao-svc__ic--${TILES[i]}`}><SiteIcon name={icon} /></span>
                <span className="ao-svc__name"><strong>{name}</strong><small>{note}</small></span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
      {c.chip[0] && <div className="ao-svc__chip" aria-hidden="true"><span className="ao-float__icon ao-float__icon--green"><Check size={16} strokeWidth={3} /></span><span><strong>{c.chip[0]}</strong><small>{c.chip[1]}</small></span></div>}
    </div>
  )
}

const RIDE_ROUTE = 'M 70 300 L 200 300 Q 220 300 220 280 L 220 140 Q 220 120 240 120 L 310 120'

function RiderVisual() {
  return (
    <div className="ao-phone" role="img" aria-label="The rider app: a map with the route from pickup to drop, and a new delivery to accept">
      <div className="ao-phone__screen">
        <svg className="ao-phone__map" viewBox="0 0 360 560" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
          <rect width="360" height="560" fill="#e9f3e4" />
          <g fill="#ffffff">
            {[[0, 0, 50, 100], [90, 0, 110, 100], [240, 0, 120, 100], [0, 140, 50, 140], [90, 140, 110, 140], [240, 140, 120, 140], [0, 320, 50, 240], [90, 320, 110, 240], [240, 320, 120, 240]].map(([x, y, w, h]) => (
              <rect key={`${x}-${y}`} x={x + 4} y={y + 4} width={w - 8} height={h - 8} rx="10" />
            ))}
          </g>
          <rect x="102" y="152" width="86" height="116" rx="12" fill="#cfe8c6" />
          <path d={RIDE_ROUTE} stroke="#fbd9b2" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <path d={RIDE_ROUTE} className="ao-phone__route" stroke="#f57c0b" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" pathLength="1" />
          <circle cx="70" cy="300" r="10" fill="#0b5a35" />
          <circle cx="310" cy="120" r="16" fill="#f57c0b" opacity=".2" />
          <circle cx="310" cy="120" r="9" fill="#f57c0b" />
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

const APP_BADGE = { restaurant: ['partner', 'Partner app on'], delivery: ['rider', 'Get the rider app on'] }

function PageHero({ c, kind }) {
  const rise = (i) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.35, ease: EASE, delay: i * 0.04 } })
  const [app, top] = APP_BADGE[kind]
  return (
    <section className="ao-hero ao-hero--partner" data-sec="hero">
      <div className="ao-wrap ao-hero__grid">
        <div className="ao-hero__copy">
          <motion.p className="ao-eyebrow" {...rise(0)}><span className="ao-dot" />{c.kicker}</motion.p>
          <motion.h1 className="ao-h1--sm" {...rise(1)}>{c.title}</motion.h1>
          <motion.p className="ao-hero__lead" {...rise(2)}>{c.lead}</motion.p>
          <motion.div className="ao-hero__actions" {...rise(3)}>
            {c.button[0] && <ArrowButton to={c.button[1]} tone="primary">{c.button[0]}</ArrowButton>}
            {c.appButton && <StoreButton app={app} top={top} />}
          </motion.div>
        </div>
        <motion.div className="ao-phero__vis" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE, delay: 0.08 }}>
          {kind === 'delivery' ? <RiderVisual /> : <RestaurantVisual c={c} />}
        </motion.div>
      </div>
      <HeroWave />
    </section>
  )
}

function Audience({ c }) {
  return (
    <section className="ao-section" data-sec="audience">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          <p className="ao-kicker">{c.kicker}</p>
          <h2>{c.title}</h2>
        </div>
        <div className="ao-audience">
          {c.items.map((a, i) => (
            <div key={i} className={`ao-audience__item ${a.image ? '' : 'ao-audience__item--plain'} ${i % 2 ? 'ao-tone--green' : 'ao-tone--orange'}`} data-reveal style={{ transitionDelay: `${i * 60}ms` }}>
              {a.image && <div className="ao-audience__photo"><img src={pic(a.image, 800)} alt="" loading="lazy" /></div>}
              <div className="ao-audience__body">
                <span className="ao-thing__icon"><SiteIcon name={a.icon} size={22} /></span>
                <h3>{a.title}</h3>
                <p>{a.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Questions({ c }) {
  return (
    <section className="ao-section ao-faq-sec-wrap" data-sec="faq">
      <div className="ao-wrap ao-faq-sec">
        <div className="ao-faq-sec__head" data-reveal>
          <p className="ao-kicker">{c.kicker}</p>
          <h2>{c.title}</h2>
          <p className="ao-lead">{c.lead}</p>
          {c.button[0] && <ArrowButton to={c.button[1]} tone="ghost">{c.button[0]}</ArrowButton>}
        </div>
        <div data-reveal><Faq items={c.items} /></div>
      </div>
    </section>
  )
}

function Closing({ c, hero, kind }) {
  const [app] = APP_BADGE[kind]
  return (
    <section className="ao-section ao-close-sec" data-sec="closing">
      <div className="ao-wrap">
        <div className="ao-close" data-reveal>
          <div className="ao-close__copy">
            <p className="ao-kicker ao-kicker--light">{c.kicker}</p>
            <h2>{c.title} <span>{c.accent}</span></h2>
            <p>{c.body}</p>
            <ul className="ao-close__chips">
              {c.chips.map((t, i) => <li key={i}><Check size={14} strokeWidth={3} aria-hidden="true" />{t}</li>)}
            </ul>
            {hero.button[0]
              ? <ArrowButton to={hero.button[1]} tone="light">{hero.button[0]}</ArrowButton>
              : <StoreButton app={app} top="Get the rider app on" tone="light" />}
          </div>
          <div className="ao-close__art" aria-hidden="true">
            <img className="ao-close__p ao-close__p--a" src={pic(c.image, 700)} alt="" loading="lazy" />
            <img className="ao-close__p ao-close__p--b" src={pic(c.image2, 700)} alt="" loading="lazy" />
            <span className="ao-close__logo"><BrandMark size={76} /></span>
          </div>
        </div>
      </div>
    </section>
  )
}

export default function PartnerPage({ kind }) {
  const page = useSite(kind)
  useSitePage(page.title)
  useReveal([kind, page])

  const parts = {
    hero: <PageHero c={page.hero} kind={kind} />,
    audience: <Audience c={page.audience} />,
    steps: <Steps c={page.steps} id="steps" />,
    features: <Things c={page.features} sec="features" />,
    faq: <Questions c={page.faq} />,
    closing: <Closing c={page.closing} hero={page.hero} kind={kind} />,
  }
  return (
    <div className="ao">
      <SiteNav />
      <main className={sectionOn(page, 'hero') && page.sections[0].id === 'hero' ? '' : 'is-bare'}>
        {page.sections.filter((s) => s.on !== false).map((s) => <Fragment key={s.id}>{parts[s.id]}</Fragment>)}
      </main>
      <SiteFooter />
    </div>
  )
}
