import { Fragment, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Check } from 'lucide-react'
import './home.css'
import { iconSrc, pic } from './services'
import { SiteIcon } from './siteIcons'
import { IS_PREVIEW, linkLeads, serviceDetail, shownServices, useSite } from './siteContent'
import { ArrowButton, Faq, HeroWave, SiteFooter, SiteLink, SiteNav, StoreButton, scrollToId, useReveal, useSitePage } from './chrome'
import { PartnerIndex, Steps, Things, TrackShowcase } from './sections'
import { ServiceIndex, ServiceSections } from './ServiceSections'
import AppScreen from './AppScreen'
import NewYear from './NewYear'
import { onSplashClose, splashOpen } from '@/shared/utils/splash'
import { preloadAllWhenIdle } from '@/shared/utils/lazyPreload'

const EASE = [0.22, 1, 0.36, 1]

/* ---------- hero ---------- */

// Every service rides a ring that turns slowly behind the family; each icon opens its section. The ring waits
// while the pointer is on it, and each icon turns back by the same angle, so it always stands upright (home.css).

function Skyline() {
  return (
    <svg className="az-hero__sky" viewBox="0 0 1200 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d="M0 260V170h50v-40h46v60h34V96h20V70h22v26h20v84h40v-50h60v70h36V60l30-30 30 30v130h40v-80h54v60h30V84h70v100h36v-60h50v76h40V50h16V20h10v30h16v150h44v-90h60v70h40v-50h56v80h40V100l26-24 26 24v90h50v-50h60v120z" fill="currentColor" />
    </svg>
  )
}

function Hero({ revealed, delay }) {
  const site = useSite()
  const { hero: c, app } = site
  const ring = c.ring ? shownServices(site).slice(0, 12) : []
  const rise = (i) => ({
    initial: { opacity: 0, y: 18 },
    animate: revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 },
    transition: { duration: 0.7, ease: EASE, delay: delay + i * 0.08 },
  })
  return (
    <section id="top" data-sec="hero" className="az-hero">
      <Skyline />
      <div className="ao-wrap az-hero__grid">
        <div className="az-hero__copy">
          {(c.title || c.accent) && <motion.h1 {...rise(0)}>
            {c.title} {c.accent && <span className="az-hero__simple">{c.accent}
              <svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true"><path d="M4 15C80 5 190 1 296 7 210 7 120 10 40 18z" fill="currentColor" /></svg>
            </span>}
          </motion.h1>}
          <motion.p className="az-hero__sub" {...rise(1)}>{c.sub}</motion.p>
          <motion.p className="az-hero__lead" {...rise(2)}>{c.lead}</motion.p>
          {!app.live && c.launch.on && (
            <motion.div className="az-launch" {...rise(3)}>
              <SiteIcon name={c.launch.icon} size={30} strokeWidth={1.9} />
              <span><strong>{c.launch.title} <em>{c.launch.accent}</em></strong><small>{c.launch.note}</small></span>
            </motion.div>
          )}
          <motion.div className="az-hero__actions" {...rise(4)}>
            {app.live && <StoreButton />}
            {c.button[0] && linkLeads(site, c.button[1]) && <ArrowButton to={c.button[1]} tone="primary">{c.button[0]}</ArrowButton>}
            {c.button2[0] && linkLeads(site, c.button2[1]) && <ArrowButton to={c.button2[1]} tone="ghost">{c.button2[0]}</ArrowButton>}
          </motion.div>
        </div>

        <motion.div
          className="az-hero__stage"
          initial={{ opacity: 0, y: 26 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 26 }}
          transition={{ duration: 0.8, ease: EASE, delay: delay + 0.15 }}
        >
          <span className="az-hero__disc" aria-hidden="true" />
          {ring.length > 0 && (
            <ul className="az-orbit" aria-label="Services" style={{ '--n': ring.length }}>
              {ring.map((s, i) => (
                <li key={s.key} style={{ '--i': i }}>
                  <SiteLink to={serviceDetail(site, s) ? `/#${s.key}` : '/#services'} title={s.name} aria-label={s.name}>
                    <img src={iconSrc(s.art)} width="200" height="200" alt="" />
                  </SiteLink>
                </li>
              ))}
            </ul>
          )}
          {c.image && <img className="az-hero__family" src={pic(c.image, 1100)} width="1061" height="932" alt="" fetchPriority="high" />}
        </motion.div>
      </div>
      <HeroWave />
    </section>
  )
}

/* ---------- why Apnazo, the phone, our vision ---------- */

function WhyVision({ c }) {
  return (
    <section id="why" data-sec="why" className="az-why" aria-labelledby="az-why-h">
      <div className="ao-wrap">
        <div className="az-why__grid">
          <div className="az-why__copy" data-reveal>
            <h2 id="az-why-h">{c.title}</h2>
            <p className="az-why__sub">{c.sub}</p>
            <ul>{c.points.filter(Boolean).map((t, i) => <li key={i}><Check size={13} strokeWidth={4} aria-hidden="true" />{t}</li>)}</ul>
          </div>
          <div className="az-why__phone" aria-hidden="true" data-reveal>
            <div className="az-why__screen">
              <AppScreen />
            </div>
          </div>
          <div className="az-why__vision" data-reveal>
            <h2>{c.visionTitle}</h2>
            <p>{c.vision}</p>
            {c.script && <p className="az-script">{c.script}</p>}
          </div>
        </div>
        <ul className="az-values" style={{ '--n': c.values.length }} data-reveal>
          {c.values.map(([icon, t], i) => <li key={i}><SiteIcon name={icon} size={24} strokeWidth={1.9} />{t}</li>)}
          {c.tagline && <li className="az-values__end"><span className="az-script">{c.tagline}</span></li>}
        </ul>
      </div>
    </section>
  )
}

/* ---------- closing band ---------- */

function Questions({ c }) {
  return (
    <section id="faq" data-sec="faq" className="ao-section ao-faq-sec-wrap" aria-label="Questions">
      <div className="ao-wrap ao-faq-sec">
        <div className="ao-faq-sec__head" data-reveal>
          <h2>{c.title}</h2>
          <p className="ao-lead">{c.lead}</p>
          {c.button[0] && <ArrowButton to={c.button[1]} tone="ghost">{c.button[0]}</ArrowButton>}
        </div>
        <div data-reveal><Faq items={c.items} /></div>
      </div>
    </section>
  )
}

function Closing({ c }) {
  return (
    <section data-sec="closing" className="ao-section az-close-sec">
      <div className="ao-wrap">
        <div className="az-close" data-reveal>
          <div>
            <h2>{c.title}</h2>
            <p>{c.body}</p>
            <StoreButton tone="light" />
          </div>
          {c.image && <img src={pic(c.image, 1000)} width="1000" height="750" alt="" loading="lazy" />}
        </div>
      </div>
    </section>
  )
}

/* ---------- page ---------- */

export default function LandingPage() {
  const site = useSite()
  // the hero comes in as the splash opens
  const [behindSplash] = useState(splashOpen)
  const [revealed, setRevealed] = useState(!behindSplash)
  useEffect(() => onSplashClose(() => setRevealed(true)), [])
  // the pages the links lead to load now, so a click opens them without a wait
  useEffect(() => { if (!IS_PREVIEW) preloadAllWhenIdle(['partner-page', 'partner-app', 'partner-hub', 'food-app']) }, [])
  useSitePage(site.title)
  const location = useLocation()
  useReveal([site])

  // arriving from another page with /#section: scroll there once the page has laid out
  useEffect(() => {
    const id = location.hash.replace('#', '')
    if (!id) return undefined
    const t = setTimeout(() => scrollToId(id), 300)
    return () => clearTimeout(t)
  }, [location.hash])

  // one entry per section; the content decides the order and which ones show
  const shown = site.sections.filter((s) => s.on !== false)
  const reveal = { revealed, delay: behindSplash ? 0.2 : 0.05 }
  const parts = {
    newyear: <NewYear c={site.newyear} {...reveal} />,
    hero: <Hero {...reveal} />,
    index: <ServiceIndex />,
    services: <ServiceSections />,
    track: <TrackShowcase c={site.track} />,
    how: <Steps c={site.how} id="how" />,
    partners: <PartnerIndex c={site.partners} />,
    things: <Things c={site.things} sec="things" />,
    why: <WhyVision c={site.why} />,
    faq: <Questions c={site.faq} />,
    closing: <Closing c={site.closing} />,
  }

  return (
    <div className="ao">
      <SiteNav />
      <main className={['newyear', 'hero'].includes(shown[0]?.id) ? '' : 'is-bare'}>
        {shown.map((s) => <Fragment key={s.id}>{parts[s.id]}</Fragment>)}
      </main>
      <SiteFooter />
    </div>
  )
}
