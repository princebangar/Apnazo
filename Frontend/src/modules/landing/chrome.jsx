// Shared pieces of the public site: header, footer, buttons, FAQ, and the page-level hooks
// (fonts, title, reveal on scroll, smooth wheel scrolling, looping animations paused off screen).
import useSmoothScroll from '@/shared/hooks/useSmoothScroll'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Bike, ChevronDown, Menu, Minus, Plus, Store, X } from 'lucide-react'
import { APP_LIVE, FONT_HREF, PLAY_URL, reducedMotion } from './content'

const EASE = [0.22, 1, 0.36, 1]

/* ---------- page hooks ---------- */

/** Fonts, document title and the "scrolled" flag for the header. */
export function useSitePage(title) {
  const [scrolled, setScrolled] = useState(false)
  useSmoothScroll()
  usePauseOffscreen()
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
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = 0; setScrolled(window.scrollY > 12) })
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      document.title = prevTitle
    }
  }, [title])
  return scrolled
}

/**
 * Sections off screen stop their looping animations (marquee, floating chips, the tracking map), so scrolling
 * only pays for what is in view. Each one starts again the moment it comes back.
 */
function usePauseOffscreen() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) e.target.classList.toggle('ao-off', !e.isIntersecting)
    }, { rootMargin: '200px 0px' })
    const watch = () => document.querySelectorAll('.ao section, .ao footer, .ao .ao-strip').forEach((el) => io.observe(el))
    watch()
    const late = window.setTimeout(watch, 1200) // sections that mount after the first paint
    return () => { window.clearTimeout(late); io.disconnect() }
  }, [])
}

/** Fades and lifts each [data-reveal] block once, the first time it scrolls into view (CSS transition only). */
export function useReveal(deps = []) {
  useEffect(() => {
    const nodes = document.querySelectorAll('.ao [data-reveal]:not(.is-in)')
    if (reducedMotion() || !('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('is-in'))
      return undefined
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) }
      }),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    )
    nodes.forEach((n) => io.observe(n))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

export function scrollToId(id) {
  const el = document.getElementById(id)
  if (!el) return
  const top = el.getBoundingClientRect().top + window.scrollY - 72
  if (window.__apzLenis && !reducedMotion()) window.__apzLenis.scrollTo(top, { duration: 0.9 })
  else window.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' })
}

/* ---------- the dark hero backdrop (landing and partner pages) ---------- */

// A deep green-black banner: a faint grid, warm light from the top right and one dashed delivery route. Static.
export function HeroBackdrop() {
  return (
    <div className="ao-hbg" aria-hidden="true">
      <div className="ao-hbg__grid" />
      <svg className="ao-hbg__route" viewBox="0 0 1600 800" preserveAspectRatio="none">
        <path d="M-40 690 C 240 590, 380 760, 640 650 S 1000 470, 1260 520 S 1520 630, 1660 560" />
      </svg>
    </div>
  )
}

/* ---------- small pieces ---------- */

/** The logo picture already spells the name, so the header shows it alone (withName: false). */
export function Logo({ size = 32, withName = true }) {
  return (
    <span className={`ao-logo ${withName ? '' : 'ao-logo--mark'}`}>
      <img src="/landing/apnazo-logo.webp" width={size} height={size} alt="" />
      {withName && <span>Apnazo</span>}
    </span>
  )
}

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
  // before launch (APP_LIVE false): the same badge, marked "Coming soon", and not a link
  if (!APP_LIVE) {
    return (
      <span className={`ao-badge ao-badge--${tone} ao-badge--soon`} aria-disabled="true" title={`Coming soon on ${label}`}>
        <PlayIcon size={24} />
        <span className="ao-badge__text">
          <small>Coming soon on</small>
          <strong>{label}</strong>
        </span>
        <span className="ao-badge__soon">Soon</span>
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

export function SiteNav({ scrolled }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [partnersOpen, setPartnersOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const ddRef = useRef(null)
  const onHome = location.pathname === '/'

  useEffect(() => { setMenuOpen(false); setPartnersOpen(false) }, [location.pathname])
  useEffect(() => {
    if (!partnersOpen) return undefined
    const close = (e) => { if (!ddRef.current?.contains(e.target)) setPartnersOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setPartnersOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc) }
  }, [partnersOpen])

  // On the home page these scroll; elsewhere they go home and scroll there
  const section = (id) => (e) => {
    e.preventDefault()
    setMenuOpen(false)
    if (onHome) scrollToId(id)
    else navigate(`/#${id}`)
  }

  return (
    <header className={`ao-nav ${scrolled || menuOpen ? 'is-solid' : ''}`}>
      <div className="ao-wrap ao-nav__row">
        <Link to="/" aria-label="Apnazo home" onClick={(e) => { if (!onHome) return; e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
          <Logo size={48} withName={false} />
        </Link>

        <nav className="ao-nav__links" aria-label="Main">
          <a href="/#food" onClick={section('food')}>Food</a>
          <a href="/#quick" onClick={section('quick')}>Quick</a>
          <a href="/#how" onClick={section('how')}>How it works</a>
          <div className="ao-dd" ref={ddRef}>
            <button type="button" aria-expanded={partnersOpen} aria-haspopup="true" onClick={() => setPartnersOpen((v) => !v)}>
              Partners <ChevronDown size={15} strokeWidth={2} aria-hidden="true" className="ao-dd__chev" />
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

        {APP_LIVE ? (
          <a className="ao-btn ao-btn--primary ao-btn--sm ao-nav__cta" href={PLAY_URL} target="_blank" rel="noreferrer">
            Get the app
          </a>
        ) : (
          <span className="ao-btn ao-btn--primary ao-btn--sm ao-nav__cta ao-btn--soon" aria-disabled="true" title="The app is coming soon on Google Play">
            App coming soon
          </span>
        )}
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
            <a href="/#food" onClick={section('food')}>Food</a>
            <a href="/#quick" onClick={section('quick')}>Quick</a>
            <a href="/#how" onClick={section('how')}>How it works</a>
            <p className="ao-nav__group">Partners</p>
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

// The header stays on screen over the footer, so the footer does not repeat the logo: the big wordmark is the sign-off.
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
            <p className="ao-foot__lead">Meals from local kitchens and groceries from the store nearby, delivered and tracked live.</p>
            <StoreButton tone="light" />
          </div>
          <nav className="ao-foot__cols" aria-label="Footer">
            <div>
              <h4>Order</h4>
              <a href="/#food" onClick={section('food')}>Food</a>
              <a href="/#quick" onClick={section('quick')}>Quick</a>
              <a href="/#how" onClick={section('how')}>How it works</a>
              <a href="/#faq" onClick={section('faq')}>Questions</a>
            </div>
            <div>
              <h4>Partners</h4>
              <Link to="/restaurant-partner" {...NEW_TAB}>Restaurants and stores</Link>
              <Link to="/delivery-partner" {...NEW_TAB}>Delivery partners</Link>
              <Link to="/partner" {...NEW_TAB}>Partner sign in</Link>
            </div>
            <div>
              <h4>Help</h4>
              <Link to="/support">Support</Link>
              <Link to="/terms">Terms</Link>
              <Link to="/privacy">Privacy</Link>
            </div>
          </nav>
        </div>
        <div className="ao-foot__mark" aria-hidden="true">Apnazo</div>
        <div className="ao-foot__bottom">
          <span>© {new Date().getFullYear()} Apnazo</span>
          <span>Food and Quick, delivered</span>
        </div>
      </div>
    </footer>
  )
}
