// Shared pieces of the public site: header, footer, buttons, FAQ, and the page-level hooks
// (fonts, title, reveal on scroll, smooth wheel scrolling, looping animations paused off screen).
import useSmoothScroll from '@/shared/hooks/useSmoothScroll'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Bike, ChevronDown, Menu, Minus, Plus, Store, Users, X } from 'lucide-react'
import { APP_LIVE, FONT_HREF, PLAY_URL, reducedMotion } from './content'
import { BrandMark, Logo } from '@/shared/components/ApnazoLogo'
import { SERVICES, iconSrc } from './services'

export { BrandMark, Logo }

const EASE = [0.22, 1, 0.36, 1]

/* ---------- page hooks ---------- */

/** Fonts, document title, smooth scrolling and the pictures further down. */
export function useSitePage(title) {
  useSmoothScroll()
  usePauseOffscreen()
  useWarmImages()
  useEffect(() => {
    if (!document.querySelector(`link[href="${FONT_HREF}"]`)) {
      const l = document.createElement('link')
      l.rel = 'stylesheet'
      l.href = FONT_HREF
      document.head.appendChild(l)
    }
    const prevTitle = document.title
    document.title = title
    window.scrollTo(0, 0)
    return () => { document.title = prevTitle }
  }, [title])
}

/** True once the page has left the top. Only the header uses it, so only the header renders again, not the page. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return scrolled
}

/**
 * Sections off screen stop their looping animations (floating chips, the tracking map), so scrolling
 * only pays for what is in view. Each one starts again the moment it comes back.
 */
function usePauseOffscreen() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) e.target.classList.toggle('ao-off', !e.isIntersecting)
    }, { rootMargin: '200px 0px' })
    const watch = () => document.querySelectorAll('.ao section, .ao footer').forEach((el) => io.observe(el))
    watch()
    const late = window.setTimeout(watch, 1200) // sections that mount after the first paint
    return () => { window.clearTimeout(late); io.disconnect() }
  }, [])
}

/**
 * Once the page is up, the pictures further down load and decode one after another, top to bottom, so they are
 * already there when the visitor scrolls to them. On data saver or a 2G line they keep loading on the way down.
 */
function useWarmImages() {
  useEffect(() => {
    const net = navigator.connection
    if (net?.saveData || /2g/.test(net?.effectiveType || '')) return undefined
    let live = true
    const run = async () => {
      for (const img of document.querySelectorAll('.ao img[loading="lazy"]')) {
        if (!live) return
        img.loading = 'eager'
        try { await img.decode() } catch { /* the browser shows its own fallback */ }
      }
    }
    const t = window.setTimeout(run, 900)
    return () => { live = false; window.clearTimeout(t) }
  }, [])
}

/**
 * Fades and lifts each [data-reveal] block once, just before it scrolls into view (CSS transition only). When the
 * page moves fast the block is simply there (.is-now): a fade would leave blank sections behind the scroll.
 */
export function useReveal(deps = []) {
  useEffect(() => {
    const nodes = document.querySelectorAll('.ao [data-reveal]:not(.is-in)')
    if (reducedMotion() || !('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('is-in'))
      return undefined
    }
    let lastY = window.scrollY
    let lastT = performance.now()
    let speed = 0 // px per ms
    const onScroll = () => {
      const now = performance.now()
      if (now - lastT < 8) return
      speed = Math.abs(window.scrollY - lastY) / (now - lastT)
      lastY = window.scrollY
      lastT = now
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return
        if (speed > 1.6 && performance.now() - lastT < 120) e.target.classList.add('is-now')
        e.target.classList.add('is-in')
        io.unobserve(e.target)
      }),
      { rootMargin: '0px 0px 6% 0px' },
    )
    nodes.forEach((n) => io.observe(n))
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

export function scrollToId(id) {
  const el = document.getElementById(id)
  if (!el) return
  const top = el.getBoundingClientRect().top + window.scrollY - 66
  if (window.__apzLenis && !reducedMotion()) window.__apzLenis.scrollTo(top, { duration: 0.9 })
  else window.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' })
}

/** The orange and green swoosh at the foot of a hero, over the white curve into the page. */
export function HeroWave() {
  return (
    <svg className="az-hero__wave" viewBox="0 0 1440 150" preserveAspectRatio="none" aria-hidden="true">
      <path d="M760 150C980 140 1180 90 1440 0V150z" fill="var(--orange)" />
      <path d="M860 150C1060 142 1250 104 1440 38V150z" fill="var(--green-deep)" />
      <path d="M0 74C240 128 520 140 800 128S1240 104 1440 92V151H0z" fill="#fff" />
    </svg>
  )
}

/* ---------- small pieces ---------- */

/** The Google Play mark in its own four colours. */
export function PlayIcon({ size = 24 }) {
  return (
    <svg width={size} height={size * (30 / 28)} viewBox="0 0 28 30" aria-hidden="true">
      <path d="M1.2.9C.9 1.2.8 1.7.8 2.3v25.4c0 .6.2 1.1.5 1.4l.1.1L15.6 15v-.3L1.3.8z" fill="#00A0FF" />
      <path d="M20.3 19.8l-4.7-4.7v-.3l4.7-4.7.1.1 5.6 3.2c1.6.9 1.6 2.4 0 3.3l-5.6 3.2z" fill="#FFBC00" />
      <path d="M20.4 19.7L15.6 15 1.2 29.3c.5.6 1.4.6 2.4.1l16.8-9.7" fill="#FF3A44" />
      <path d="M20.4 10.3L3.6.7C2.6.1 1.7.2 1.2.8L15.6 15l4.8-4.7z" fill="#00D06E" />
    </svg>
  )
}

/** The Play store badge: black, the coloured Play mark, "GET IT ON / Google Play". tone light: a white badge for dark bands. */
export function StoreButton({ href = PLAY_URL, top = 'Get it on', label = 'Google Play', tone = 'dark' }) {
  // before launch (APP_LIVE false): the same badge, not a link
  if (!APP_LIVE) {
    return (
      <span className={`ao-badge ao-badge--${tone} ao-badge--soon`} aria-disabled="true" title={`Launching soon on ${label}`}>
        <PlayIcon size={24} />
        <span className="ao-badge__text">
          <small>Launching soon on</small>
          <strong>{label}</strong>
        </span>
      </span>
    )
  }
  return (
    <a className={`ao-badge ao-badge--${tone}`} href={href} target="_blank" rel="noreferrer" aria-label={`${top} ${label}`}>
      <PlayIcon size={24} />
      <span className="ao-badge__text">
        <small>{top}</small>
        <strong>{label}</strong>
      </span>
    </a>
  )
}

/** primary: the solid orange pill. ghost: an outlined pill. dark/link: a text link with an arrow. */
export function ArrowButton({ to, href, onClick, tone = 'link', newTab = false, children }) {
  const cls = { primary: 'ao-btn ao-btn--primary', ghost: 'ao-btn ao-btn--ghost', light: 'ao-btn ao-btn--light' }[tone] || 'ao-textlink'
  const inner = (
    <>
      <span>{children}</span>
      {tone === 'primary' || tone === 'light'
        ? <span className="ao-arrow-badge" aria-hidden="true"><ArrowUpRight className="ao-arrow" size={17} strokeWidth={2.5} /></span>
        : <ArrowUpRight className="ao-arrow" size={18} strokeWidth={2} aria-hidden="true" />}
    </>
  )
  if (to) return <Link className={cls} to={to} {...(newTab ? NEW_TAB : {})}>{inner}</Link>
  if (href) return <a className={cls} href={href} target="_blank" rel="noreferrer" onClick={onClick}>{inner}</a>
  return <a className={cls} href="#" onClick={onClick}>{inner}</a>
}

export function Faq({ items }) {
  const [open, setOpen] = useState(0)
  const base = useId()
  return (
    <div className="ao-faq">
      {items.map(([q, a], i) => {
        const isOpen = open === i
        return (
          <div className={`ao-faq__item ${isOpen ? 'is-open' : ''}`} key={q}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`${base}-${i}`}
                onClick={() => setOpen(isOpen ? -1 : i)}
              >
                <span>{q}</span>
                <span className="ao-faq__icon" aria-hidden="true">{isOpen ? <Minus size={16} strokeWidth={2} /> : <Plus size={16} strokeWidth={2} />}</span>
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  id={`${base}-${i}`}
                  className="ao-faq__a"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: EASE }}
                >
                  <p>{a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

/* ---------- header ---------- */

// Partner pages open in a new tab, so the customer site stays where it was.
export const NEW_TAB = { target: '_blank', rel: 'noopener' }

const PARTNER_LINKS = [
  { to: '/restaurant-partner', icon: Store, title: 'Restaurants and stores', body: 'Sell your food or groceries on Apnazo' },
  { to: '/delivery-partner', icon: Bike, title: 'Delivery partners', body: 'Earn on your own schedule' },
]

export function SiteNav() {
  const scrolled = useScrolled()
  const [menuOpen, setMenuOpen] = useState(false)
  const [partnersOpen, setPartnersOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const [servicesOpen, setServicesOpen] = useState(false)
  const ddRef = useRef(null)
  const svcRef = useRef(null)
  const onHome = location.pathname === '/'

  useEffect(() => { setMenuOpen(false); setPartnersOpen(false); setServicesOpen(false) }, [location.pathname])
  useEffect(() => {
    if (!partnersOpen && !servicesOpen) return undefined
    const close = (e) => {
      if (!ddRef.current?.contains(e.target)) setPartnersOpen(false)
      if (!svcRef.current?.contains(e.target)) setServicesOpen(false)
    }
    const esc = (e) => { if (e.key === 'Escape') { setPartnersOpen(false); setServicesOpen(false) } }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc) }
  }, [partnersOpen, servicesOpen])

  // On the home page these scroll; elsewhere they go home and scroll there
  const section = (id) => (e) => {
    e.preventDefault()
    setMenuOpen(false)
    setServicesOpen(false)
    if (onHome) scrollToId(id)
    else navigate(`/#${id}`)
  }

  return (
    <header className={`ao-nav ${scrolled || menuOpen ? 'is-solid' : ''}`}>
      <div className="ao-wrap ao-nav__row">
        <Link to="/" aria-label="Apnazo home" onClick={(e) => { if (!onHome) return; e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
          <Logo size={50} />
        </Link>

        <nav className="ao-nav__links" aria-label="Main">
          <div className="ao-dd" ref={svcRef}>
            <button type="button" aria-expanded={servicesOpen} aria-haspopup="true" onClick={() => setServicesOpen((v) => !v)}>
              Our services <ChevronDown size={15} strokeWidth={2} aria-hidden="true" className="ao-dd__chev" />
            </button>
            <AnimatePresence>
              {servicesOpen && (
                <motion.div
                  className="ao-dd__panel ao-dd__panel--svc"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.18, ease: EASE }}
                >
                  {SERVICES.map(({ key, name, line, art, soon }) => (
                    <a key={key} href={`/#${key}`} onClick={section(key)} className="ao-dd__svc">
                      <img src={iconSrc(art)} width="200" height="200" alt="" />
                      <span><strong>{name}</strong><small>{soon ? 'Coming soon' : line}</small></span>
                    </a>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <a href="/#how" onClick={section('how')}>How it works</a>
          <a href="/#why" onClick={section('why')}>Why Apnazo</a>
          <div className="ao-dd" ref={ddRef}>
            <button type="button" aria-expanded={partnersOpen} aria-haspopup="true" onClick={() => setPartnersOpen((v) => !v)}>
              Partner with us <ChevronDown size={15} strokeWidth={2} aria-hidden="true" className="ao-dd__chev" />
            </button>
            <AnimatePresence>
              {partnersOpen && (
                <motion.div
                  className="ao-dd__panel"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.18, ease: EASE }}
                >
                  {PARTNER_LINKS.map(({ to, icon: Icon, title, body }) => (
                    <Link key={to} to={to} className="ao-dd__item" {...NEW_TAB}>
                      <span className="ao-dd__icon"><Icon size={21} strokeWidth={2} aria-hidden="true" /></span>
                      <span><strong>{title}</strong><span>{body}</span></span>
                      <ArrowUpRight className="ao-dd__go" size={18} strokeWidth={2} aria-hidden="true" />
                    </Link>
                  ))}
                  <Link to="/partner" className="ao-dd__foot" {...NEW_TAB}>Already a partner? Sign in <ArrowUpRight size={15} strokeWidth={2.25} aria-hidden="true" /></Link>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </nav>

        <div className="ao-nav__cta">
          <Link to="/partner" className="ao-btn ao-btn--ghost ao-btn--sm" {...NEW_TAB}><Users size={16} strokeWidth={2.2} aria-hidden="true" />Partner login</Link>
          {APP_LIVE
            ? <a className="ao-btn ao-btn--primary ao-btn--sm" href={PLAY_URL} target="_blank" rel="noreferrer">Get the app</a>
            : <a className="ao-btn ao-btn--primary ao-btn--sm" href="/#partners" onClick={section('partners')}>Join us</a>}
        </div>
        <button
          type="button"
          className="ao-nav__menu"
          aria-expanded={menuOpen}
          aria-controls="ao-mobile-nav"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? <X size={22} strokeWidth={1.75} /> : <Menu size={22} strokeWidth={1.75} />}
        </button>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            id="ao-mobile-nav"
            className="ao-nav__panel"
            aria-label="Main"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: EASE }}
          >
            <p className="ao-nav__group">Our services</p>
            <div className="ao-nav__svcs">
              {SERVICES.map(({ key, nav, art }) => <a key={key} href={`/#${key}`} onClick={section(key)}><img src={iconSrc(art)} width="200" height="200" alt="" />{nav}</a>)}
            </div>
            <a href="/#how" onClick={section('how')}>How it works</a>
            <a href="/#why" onClick={section('why')}>Why Apnazo</a>
            <p className="ao-nav__group">Partner with us</p>
            {PARTNER_LINKS.map(({ to, title }) => <Link key={to} to={to} {...NEW_TAB}>{title}</Link>)}
            <Link to="/partner" {...NEW_TAB}>Partner sign in</Link>
            <StoreButton />
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}

/* ---------- footer ---------- */

export function SiteFooter() {
  const location = useLocation()
  const navigate = useNavigate()
  const section = (id) => (e) => {
    e.preventDefault()
    if (location.pathname === '/') scrollToId(id)
    else navigate(`/#${id}`)
  }
  return (
    <footer className="ao-foot">
      <div className="ao-wrap">
        <div className="ao-foot__top">
          <div className="ao-foot__brand">
            <Logo size={62} light />
            <p className="ao-foot__lead">Your one super app for everyday life. Many services, many local businesses, one account.</p>
            <StoreButton tone="light" />
          </div>
          <nav className="ao-foot__cols" aria-label="Footer">
            <div>
              <h4>Services</h4>
              <div className="ao-foot__svcs">
                {SERVICES.map(({ key, nav }) => <a key={key} href={`/#${key}`} onClick={section(key)}>{nav}</a>)}
              </div>
            </div>
            <div>
              <h4>Partners</h4>
              <Link to="/restaurant-partner" {...NEW_TAB}>Restaurants and stores</Link>
              <Link to="/delivery-partner" {...NEW_TAB}>Delivery partners</Link>
              <Link to="/partner" {...NEW_TAB}>Partner sign in</Link>
            </div>
            <div>
              <h4>Apnazo</h4>
              <a href="/#why" onClick={section('why')}>Why Apnazo</a>
              <a href="/#how" onClick={section('how')}>How it works</a>
              <a href="/#faq" onClick={section('faq')}>Questions</a>
              <Link to="/support">Support</Link>
              <Link to="/terms">Terms</Link>
              <Link to="/privacy">Privacy</Link>
            </div>
          </nav>
        </div>
        <div className="ao-foot__bottom">
          <span>© {new Date().getFullYear()} Apnazo</span>
          <span className="az-script">Life. Simplified.</span>
        </div>
      </div>
    </footer>
  )
}
