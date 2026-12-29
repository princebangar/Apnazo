// Shared pieces of the public site: header, footer, buttons, FAQ, and the page-level hooks
// (fonts, title, reveal on scroll, smooth wheel scrolling, looping animations paused off screen).
import useSmoothScroll from '@/shared/hooks/useSmoothScroll'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, ChevronDown, Menu, Minus, Plus, Users, X } from 'lucide-react'
import { FONT_HREF, reducedMotion } from './content'
import { BrandMark, Logo } from '@/shared/components/ApnazoLogo'
import { iconSrc } from './services'
import { SiteIcon } from './siteIcons'
import { IS_PREVIEW, linkLeads, serviceDetail, shownServices, usePreviewAt, useSite } from './siteContent'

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
    window.scrollTo(0, 0)
    return () => { document.title = prevTitle }
    // the title an admin is typing must not send the page back to the top
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { document.title = title }, [title])
}

/**
 * Whether the header wears its full white bar. It follows the direction, not only the place: scrolling down brings the bar in
 * after a few pixels, scrolling up lets it go as the top comes near, without waiting for the smooth scroll to settle.
 * Only the header uses it, so only the header renders again, not the page.
 */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    setScrolled(last > 24)
    const onScroll = () => {
      const y = window.scrollY
      if (y > last && y > 24) setScrolled(true)
      else if (y < last && y < 110) setScrolled(false)
      last = y
    }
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
    if (IS_PREVIEW || reducedMotion() || !('IntersectionObserver' in window)) {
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

/* ---------- links ---------- */

// Partner pages open in a new tab, so the customer site stays where it was.
const NEW_TAB = { target: '_blank', rel: 'noopener' }
const PARTNER_PATH = /^\/(partner|restaurant-partner|delivery-partner|food\/restaurant)(\/|$)/

/** Any link of the site's content: a section (/#how), a page of ours, or an outside address. Anything else goes to Support. */
export function SiteLink({ to, onClick, children, ...rest }) {
  const navigate = useNavigate()
  const link = String(to || '').trim()
  const id = /^\/?#([\w-]+)$/.exec(link)?.[1]
  if (id) {
    const go = (e) => {
      e.preventDefault()
      onClick?.(e)
      if (document.getElementById(id)) scrollToId(id)
      else navigate(`/#${id}`)
    }
    return <a href={`/#${id}`} onClick={go} {...rest}>{children}</a>
  }
  if (/^https?:\/\//i.test(link)) return <a href={link} target="_blank" rel="noreferrer" onClick={onClick} {...rest}>{children}</a>
  if (/^(mailto|tel):/i.test(link)) return <a href={link} onClick={onClick} {...rest}>{children}</a>
  const path = /^\/(?!\/)/.test(link) ? link : '/support'
  return <Link to={path} onClick={onClick} {...(PARTNER_PATH.test(path) ? NEW_TAB : {})} {...rest}>{children}</Link>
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
export function StoreButton({ app = 'user', top = 'Get it on', label = 'Google Play', tone = 'dark' }) {
  const links = useSite().app
  // before launch: the same badge, not a link
  if (!links.live) {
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
    <a className={`ao-badge ao-badge--${tone}`} href={links[app]} target="_blank" rel="noreferrer" aria-label={`${top} ${label}`}>
      <PlayIcon size={24} />
      <span className="ao-badge__text">
        <small>{top}</small>
        <strong>{label}</strong>
      </span>
    </a>
  )
}

/** primary: the solid orange pill. ghost: an outlined pill. dark/link: a text link with an arrow. */
export function ArrowButton({ to, tone = 'link', children }) {
  const cls = { primary: 'ao-btn ao-btn--primary', ghost: 'ao-btn ao-btn--ghost', light: 'ao-btn ao-btn--light' }[tone] || 'ao-textlink'
  return (
    <SiteLink className={cls} to={to}>
      <span>{children}</span>
      {tone === 'primary' || tone === 'light'
        ? <span className="ao-arrow-badge" aria-hidden="true"><ArrowUpRight className="ao-arrow" size={17} strokeWidth={2.5} /></span>
        : <ArrowUpRight className="ao-arrow" size={18} strokeWidth={2} aria-hidden="true" />}
    </SiteLink>
  )
}

export function Faq({ items }) {
  const [open, setOpen] = useState(0)
  const base = useId()
  // the question being edited in Master > Website opens in the preview
  const at = usePreviewAt()
  useEffect(() => { if (at?.[0] === 'faq' && at[1] === 'items' && at[2] !== undefined) setOpen(Number(at[2])) }, [at])
  return (
    <div className="ao-faq">
      {items.map(([q, a], i) => {
        const isOpen = open === i
        return (
          <div className={`ao-faq__item ${isOpen ? 'is-open' : ''}`} key={i}>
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

export function SiteNav() {
  const scrolled = useScrolled()
  const site = useSite()
  const { nav, app } = site
  const services = shownServices(site)
  const [menuOpen, setMenuOpen] = useState(false)
  const [partnersOpen, setPartnersOpen] = useState(false)
  const location = useLocation()
  const [servicesOpen, setServicesOpen] = useState(false)
  const ddRef = useRef(null)
  const svcRef = useRef(null)
  const onHome = location.pathname === '/'

  useEffect(() => { setMenuOpen(false); setPartnersOpen(false); setServicesOpen(false) }, [location.pathname])
  useEffect(() => {
    if (!partnersOpen && !servicesOpen) return undefined
    const outside = (e) => {
      if (!ddRef.current?.contains(e.target)) setPartnersOpen(false)
      if (!svcRef.current?.contains(e.target)) setServicesOpen(false)
    }
    const esc = (e) => { if (e.key === 'Escape') { setPartnersOpen(false); setServicesOpen(false) } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc) }
  }, [partnersOpen, servicesOpen])

  // while the menu is edited in Master > Website, the preview keeps the part being edited open
  const at = usePreviewAt()
  useEffect(() => {
    if (!at) return
    const inNav = at[0] === 'nav'
    const phone = window.matchMedia('(max-width: 960px)').matches
    setMenuOpen(inNav && phone)
    setPartnersOpen(inNav && !phone && (at[1] === 'links' || at[1] === 'signin'))
    setServicesOpen(false)
  }, [at])

  const close = () => { setMenuOpen(false); setServicesOpen(false) }
  const target = (s) => (serviceDetail(site, s) ? `/#${s.key}` : '/#services')
  const links = [['/#how', nav.how], ['/#why', nav.why]].filter(([to, label]) => label && linkLeads(site, to))
  const partnersTo = linkLeads(site, '/#partners') ? '/#partners' : '/partner'

  return (
    <header data-sec="nav" className={`ao-nav ${scrolled || menuOpen ? 'is-solid' : ''}`}>
      <div className="ao-wrap ao-nav__row">
        <Link to="/" aria-label="Apnazo home" onClick={(e) => { if (!onHome) return; e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
          <Logo size={50} />
        </Link>

        <nav className="ao-nav__links" aria-label="Main">
          {services.length > 0 && nav.services && <div className="ao-dd" ref={svcRef}>
            <button type="button" aria-expanded={servicesOpen} aria-haspopup="true" onClick={() => setServicesOpen((v) => !v)}>
              {nav.services} <ChevronDown size={15} strokeWidth={2} aria-hidden="true" className="ao-dd__chev" />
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
                  {services.map((s) => (
                    <SiteLink key={s.key} to={target(s)} onClick={close} className="ao-dd__svc">
                      <img src={iconSrc(s.art)} width="200" height="200" alt="" />
                      <span><strong>{s.name}</strong><small>{s.soon ? 'Coming soon' : s.line}</small></span>
                    </SiteLink>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>}
          {links.map(([to, label]) => <SiteLink key={to} to={to} onClick={close}>{label}</SiteLink>)}
          {nav.partner && <div className="ao-dd" ref={ddRef}>
            <button type="button" aria-expanded={partnersOpen} aria-haspopup="true" onClick={() => setPartnersOpen((v) => !v)}>
              {nav.partner} <ChevronDown size={15} strokeWidth={2} aria-hidden="true" className="ao-dd__chev" />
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
                  {nav.links.map(({ to, icon, title, body }, i) => (
                    <SiteLink key={i} to={to} className="ao-dd__item">
                      <span className="ao-dd__icon"><SiteIcon name={icon} size={21} /></span>
                      <span><strong>{title}</strong><span>{body}</span></span>
                      <ArrowUpRight className="ao-dd__go" size={18} strokeWidth={2} aria-hidden="true" />
                    </SiteLink>
                  ))}
                  {nav.signin && <Link to="/partner" className="ao-dd__foot" {...NEW_TAB}>{nav.signin} <ArrowUpRight size={15} strokeWidth={2.25} aria-hidden="true" /></Link>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>}
        </nav>

        <div className="ao-nav__cta">
          {nav.login && <Link to="/partner" className="ao-btn ao-btn--ghost ao-btn--sm" {...NEW_TAB}><Users size={16} strokeWidth={2.2} aria-hidden="true" />{nav.login}</Link>}
          {app.live
            ? <a className="ao-btn ao-btn--primary ao-btn--sm" href={app.user} target="_blank" rel="noreferrer">Get the app</a>
            : nav.join && <SiteLink className="ao-btn ao-btn--primary ao-btn--sm" to={partnersTo}>{nav.join}</SiteLink>}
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
            {services.length > 0 && nav.services && <p className="ao-nav__group">{nav.services}</p>}
            <div className="ao-nav__svcs">
              {services.map((s) => <SiteLink key={s.key} to={target(s)} onClick={close}><img src={iconSrc(s.art)} width="200" height="200" alt="" />{s.nav || s.name}</SiteLink>)}
            </div>
            {links.map(([to, label]) => <SiteLink key={to} to={to} onClick={close}>{label}</SiteLink>)}
            {nav.partner && <p className="ao-nav__group">{nav.partner}</p>}
            {nav.links.map(({ to, title }, i) => <SiteLink key={i} to={to}>{title}</SiteLink>)}
            {nav.login && <Link to="/partner" {...NEW_TAB}>{nav.login}</Link>}
            <StoreButton />
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}

/* ---------- footer ---------- */

export function SiteFooter() {
  const site = useSite()
  const f = site.footer
  const services = f.showServices ? shownServices(site) : []
  return (
    <footer className="ao-foot" data-sec="footer">
      <div className="ao-wrap">
        <div className="ao-foot__top">
          <div className="ao-foot__brand">
            <Logo size={62} light />
            <p className="ao-foot__lead">{f.lead}</p>
            {f.badge && <StoreButton tone="light" />}
          </div>
          <nav className="ao-foot__cols" aria-label="Footer">
            {services.length > 0 && (
              <div>
                <h4>{f.servicesTitle}</h4>
                <div className="ao-foot__svcs">
                  {services.map((s) => <SiteLink key={s.key} to={serviceDetail(site, s) ? `/#${s.key}` : '/#services'}>{s.nav || s.name}</SiteLink>)}
                </div>
              </div>
            )}
            {f.columns.map((c, i) => (
              <div key={i}>
                <h4>{c.title}</h4>
                {c.links.filter(([, to]) => linkLeads(site, to)).map(([label, to], j) => <SiteLink key={j} to={to}>{label}</SiteLink>)}
              </div>
            ))}
          </nav>
        </div>
        <div className="ao-foot__bottom">
          <span>© {new Date().getFullYear()} {f.copyright}</span>
          <span className="az-script">{f.tagline}</span>
        </div>
      </div>
    </footer>
  )
}
