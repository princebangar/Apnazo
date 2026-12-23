import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Banknote, Check, Clock, MapPin, Star } from 'lucide-react'
import './landing.css'
import { HOME_FAQ, INTRO_KEY, reducedMotion } from './content'
import { ArrowButton, Faq, HeroBackdrop, SiteFooter, SiteNav, StoreButton, scrollToId, useReveal, useSitePage } from './chrome'
import { ItemStrip, Modules, PartnerIndex, SmallThings, Steps, TrackShowcase } from './sections'
import Preloader, { OPEN_AT } from './effects/Preloader'

const EASE = [0.22, 1, 0.36, 1]

/* ---------- hero ---------- */

function Hero({ revealed, delay }) {
  const rise = (i) => ({
    initial: { opacity: 0, y: 18 },
    animate: revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 },
    transition: { duration: 0.7, ease: EASE, delay: delay + i * 0.08 },
  })
  const pop = (i) => ({
    initial: { opacity: 0, scale: 0.9, y: 10 },
    animate: revealed ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.9, y: 10 },
    transition: { duration: 0.6, ease: EASE, delay: delay + 0.35 + i * 0.12 },
  })

  return (
    <section id="top" className="ao-hero ao-hero--dark">
      <HeroBackdrop />
      <div className="ao-wrap ao-hero__grid">
        <div className="ao-hero__copy">
          <motion.p className="ao-eyebrow" {...rise(0)}><span className="ao-dot" />Food delivery and Quick</motion.p>
          <motion.h1 {...rise(1)}>
            Tonight’s dinner and tomorrow’s milk, <span className="ao-hl">from one app</span>
          </motion.h1>
          <motion.p className="ao-hero__lead" {...rise(2)}>
            Order from restaurants near you, or restock fruit, vegetables, dairy and home basics in minutes.
            Follow every order live on the map, and pay online or cash on delivery.
          </motion.p>
          <motion.div className="ao-hero__actions" {...rise(3)}>
            <StoreButton tone="light" />
            <ArrowButton tone="ghost" onClick={(e) => { e.preventDefault(); scrollToId('food') }}>See what’s on Apnazo</ArrowButton>
          </motion.div>
          <motion.ul className="ao-hero__checks" {...rise(4)}>
            <li><Check size={15} strokeWidth={3} aria-hidden="true" />Live order tracking</li>
            <li><Check size={15} strokeWidth={3} aria-hidden="true" />Cash on delivery</li>
            <li><Check size={15} strokeWidth={3} aria-hidden="true" />Coupons at checkout</li>
          </motion.ul>
        </div>

        <div className="ao-hero__stage" aria-hidden="true">
          <motion.figure className="ao-hero__card ao-hero__card--food" {...pop(0)}>
            <img src="/landing/photos/hero-food.webp" width="1440" height="900" alt="" fetchPriority="high" />
            <figcaption><span className="ao-tag ao-tag--orange">Food</span>Biryani, curries, naan</figcaption>
          </motion.figure>
          <motion.figure className="ao-hero__card ao-hero__card--quick" {...pop(1)}>
            <img src="/landing/photos/hero-quick.webp" width="1440" height="900" alt="" />
            <figcaption><span className="ao-tag ao-tag--green">Quick</span>Milk, fruit, veggies</figcaption>
          </motion.figure>

          <motion.div className="ao-float ao-float--a" {...pop(2)}>
            <span className="ao-float__icon ao-float__icon--green"><Check size={16} strokeWidth={3} /></span>
            <span><strong>Order accepted</strong><small>The kitchen has it</small></span>
          </motion.div>
          <motion.div className="ao-float ao-float--b" {...pop(3)}>
            <span className="ao-float__icon ao-float__icon--orange"><Clock size={16} strokeWidth={2.5} /></span>
            <span><strong>Arriving in 12 min</strong><small>Rider on the way</small></span>
          </motion.div>
          <motion.div className="ao-float ao-float--c" {...pop(4)}>
            <span className="ao-float__icon ao-float__icon--blue"><MapPin size={16} strokeWidth={2.5} /></span>
            <span><strong>Home</strong><small>Saved address</small></span>
          </motion.div>
          <motion.div className="ao-float ao-float--d" {...pop(5)}>
            <span className="ao-float__icon ao-float__icon--amber"><Banknote size={16} strokeWidth={2.5} /></span>
            <span><strong>Cash on delivery</strong><small>Pay at the door</small></span>
          </motion.div>
          <motion.div className="ao-float ao-float--stars" {...pop(6)}>
            {[0, 1, 2, 3, 4].map((i) => <Star key={i} size={14} strokeWidth={0} fill="currentColor" />)}
          </motion.div>
        </div>
      </div>
    </section>
  )
}

/* ---------- closing band ---------- */

function Closing() {
  return (
    <section className="ao-section ao-close-sec">
      <div className="ao-wrap">
        <div className="ao-close" data-reveal>
          <div className="ao-close__copy">
            <p className="ao-kicker ao-kicker--light">Get the app</p>
            <h2>Hungry or running low? <span>Apnazo has you covered.</span></h2>
            <p>Order a hot meal or restock the kitchen in minutes. Track it live and pay the way you like.</p>
            <ul className="ao-close__chips">
              <li><Check size={14} strokeWidth={3} aria-hidden="true" />Live tracking</li>
              <li><Check size={14} strokeWidth={3} aria-hidden="true" />Cash on delivery</li>
              <li><Check size={14} strokeWidth={3} aria-hidden="true" />Coupons</li>
            </ul>
            <StoreButton tone="light" />
          </div>
          <div className="ao-close__art" aria-hidden="true">
            <img className="ao-close__p ao-close__p--a" src="/landing/photos/hero-food.webp" width="1440" height="900" alt="" loading="lazy" />
            <img className="ao-close__p ao-close__p--b" src="/landing/photos/hero-quick.webp" width="1440" height="900" alt="" loading="lazy" />
            <span className="ao-close__logo"><img src="/landing/apnazo-logo.webp" width="88" height="88" alt="" /></span>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------- page ---------- */

export default function LandingPage() {
  const [intro, setIntro] = useState(() => {
    if (reducedMotion()) return false
    try { return !sessionStorage.getItem(INTRO_KEY) } catch { return false }
  })
  const [revealed, setRevealed] = useState(!intro)
  const heroDelay = useRef(intro ? OPEN_AT : 0.05).current
  const scrolled = useSitePage('Apnazo · Food and Quick, delivered')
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
      <AnimatePresence>
        {intro && <Preloader key="pre" onComplete={() => { setIntro(false); setRevealed(true) }} />}
      </AnimatePresence>

      <SiteNav scrolled={scrolled} />

      <main>
        <Hero revealed={revealed} delay={heroDelay} />
        <ItemStrip />
        <Modules />
        <TrackShowcase />
        <SmallThings />
        <Steps />
        <PartnerIndex />

        <section id="faq" className="ao-section ao-faq-sec-wrap" aria-label="Questions">
          <div className="ao-wrap ao-faq-sec">
            <div className="ao-faq-sec__head" data-reveal>
              <p className="ao-kicker">Questions</p>
              <h2>Good to know before your first order</h2>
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
