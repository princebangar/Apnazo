import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Check, HeartHandshake, Rocket, ShieldCheck, Sprout } from 'lucide-react'
import './landing.css'
import './home.css'
import { APP_LIVE, HOME_FAQ } from './content'
import { SERVICES, iconSrc } from './services'
import { ArrowButton, Faq, HeroWave, SiteFooter, SiteNav, StoreButton, scrollToId, useReveal, useSitePage } from './chrome'
import { PartnerIndex, SmallThings, Steps, TrackShowcase } from './sections'
import { ServiceIndex, ServiceSections } from './ServiceSections'
import AppScreen from './AppScreen'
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
  const rise = (i) => ({
    initial: { opacity: 0, y: 18 },
    animate: revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 },
    transition: { duration: 0.7, ease: EASE, delay: delay + i * 0.08 },
  })
  return (
    <section id="top" className="az-hero">
      <Skyline />
      <div className="ao-wrap az-hero__grid">
        <div className="az-hero__copy">
          <motion.h1 {...rise(0)}>
            Life. <span className="az-hero__simple">Simplified.
              <svg viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden="true"><path d="M4 15C80 5 190 1 296 7 210 7 120 10 40 18z" fill="currentColor" /></svg>
            </span>
          </motion.h1>
          <motion.p className="az-hero__sub" {...rise(1)}>Your one super app for everyday life</motion.p>
          <motion.p className="az-hero__lead" {...rise(2)}>
            Food, groceries, shopping, rides, hotels, home services, health, education and rentals. Many businesses, one app.
          </motion.p>
          {!APP_LIVE && (
            <motion.div className="az-launch" {...rise(3)}>
              <Rocket size={30} strokeWidth={1.9} aria-hidden="true" />
              <span><strong>Launching <em>Soon</em></strong><small>For a smarter, easier and happier life</small></span>
            </motion.div>
          )}
          <motion.div className="az-hero__actions" {...rise(4)}>
            {APP_LIVE && <StoreButton />}
            <ArrowButton onClick={(e) => { e.preventDefault(); scrollToId('services') }} tone="primary">Explore services</ArrowButton>
            <ArrowButton onClick={(e) => { e.preventDefault(); scrollToId('partners') }} tone="ghost">Partner with us</ArrowButton>
          </motion.div>
        </div>

        <motion.div
          className="az-hero__stage"
          initial={{ opacity: 0, y: 26 }}
          animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 26 }}
          transition={{ duration: 0.8, ease: EASE, delay: delay + 0.15 }}
        >
          <span className="az-hero__disc" aria-hidden="true" />
          <ul className="az-orbit" aria-label="Services">
            {SERVICES.map(({ key, name, art }, i) => (
              <li key={key} style={{ '--i': i }}>
                <a href={`#${key}`} title={name} aria-label={name} onClick={(e) => { e.preventDefault(); scrollToId(key) }}>
                  <img src={iconSrc(art)} width="200" height="200" alt="" />
                </a>
              </li>
            ))}
          </ul>
          <img className="az-hero__family" src="/landing/photos/hero-family.webp" width="1061" height="932" alt="A smiling family of three" fetchPriority="high" />
        </motion.div>
      </div>
      <HeroWave />
    </section>
  )
}

/* ---------- why Apnazo, the phone, our vision ---------- */

const WHY = ['One app for all your needs', 'See every order, ride and booking live', 'Earn reward points as you order', 'Local businesses, verified by our team']
const VALUES = [[Rocket, 'Innovative solutions'], [ShieldCheck, 'Secure and reliable'], [HeartHandshake, 'Customer first'], [Sprout, 'Growth together']]

function WhyVision() {
  return (
    <section id="why" className="az-why" aria-labelledby="az-why-h">
      <div className="ao-wrap">
        <div className="az-why__grid">
          <div className="az-why__copy" data-reveal>
            <h2 id="az-why-h">Why Apnazo?</h2>
            <p className="az-why__sub">A better, smarter way to live</p>
            <ul>{WHY.map((t) => <li key={t}><Check size={13} strokeWidth={4} aria-hidden="true" />{t}</li>)}</ul>
          </div>
          <div className="az-why__phone" aria-hidden="true" data-reveal>
            <div className="az-why__screen">
              <AppScreen />
            </div>
          </div>
          <div className="az-why__vision" data-reveal>
            <h2>Our vision</h2>
            <p>To become India’s most loved super app, bringing convenience, connectivity and care to every home.</p>
            <p className="az-script">Together, let’s build a smarter India!</p>
          </div>
        </div>
        <ul className="az-values" data-reveal>
          {VALUES.map(([I, t]) => <li key={t}><I size={24} strokeWidth={1.9} aria-hidden="true" />{t}</li>)}
          <li className="az-values__end"><span className="az-script">Life. Simplified.</span></li>
        </ul>
      </div>
    </section>
  )
}

/* ---------- closing band ---------- */

function Closing() {
  return (
    <section className="ao-section az-close-sec">
      <div className="ao-wrap">
        <div className="az-close" data-reveal>
          <div>
            <h2>One app for the whole day</h2>
            <p>Breakfast, the ride to work, the plumber at noon and dinner at eight. Apnazo keeps it all in one place.</p>
            <StoreButton tone="light" />
          </div>
          <img src="/landing/photos/svc-rider.webp" width="1000" height="750" alt="" loading="lazy" />
        </div>
      </div>
    </section>
  )
}

/* ---------- page ---------- */

export default function LandingPage() {
  // the hero comes in as the splash opens
  const [behindSplash] = useState(splashOpen)
  const [revealed, setRevealed] = useState(!behindSplash)
  useEffect(() => onSplashClose(() => setRevealed(true)), [])
  // the pages the links lead to load now, so a click opens them without a wait
  useEffect(() => { preloadAllWhenIdle(['partner-page', 'partner-app', 'partner-hub', 'food-app']) }, [])
  useSitePage('Apnazo · Life. Simplified.')
  const location = useLocation()
  useReveal()

  // arriving from another page with /#section: scroll there once the page has laid out
  useEffect(() => {
    const id = location.hash.replace('#', '')
    if (!id) return undefined
    const t = setTimeout(() => scrollToId(id), 300)
    return () => clearTimeout(t)
  }, [location.hash])

  return (
    <div className="ao">
      <SiteNav />

      <main>
        <Hero revealed={revealed} delay={behindSplash ? 0.2 : 0.05} />
        <ServiceIndex />
        <ServiceSections />
        <TrackShowcase />
        <Steps />
        <PartnerIndex />
        <SmallThings />
        <WhyVision />

        <section id="faq" className="ao-section ao-faq-sec-wrap" aria-label="Questions">
          <div className="ao-wrap ao-faq-sec">
            <div className="ao-faq-sec__head" data-reveal>
              <h2>Good to know</h2>
              <p className="ao-lead">Something else on your mind? The Support page has more answers and a way to reach us.</p>
              <ArrowButton to="/support" tone="ghost">Visit Support</ArrowButton>
            </div>
            <div data-reveal><Faq items={HOME_FAQ} /></div>
          </div>
        </section>

        <Closing />
      </main>

      <SiteFooter />
    </div>
  )
}
