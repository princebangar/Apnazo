import { Fragment, useEffect } from "react"
import { ArrowRight, ArrowUpRight, Check, LayoutDashboard } from "lucide-react"
import { useFeatureFlags } from "@/config/featureFlags"
import { preloadWhenIdle } from "@/shared/utils/lazyPreload"
import "@/modules/landing/home.css"
import { HeroWave, SiteFooter, SiteLink, SiteNav, scrollToId, useReveal, useSitePage } from "@/modules/landing/chrome"
import { PartnerCard, Steps } from "@/modules/landing/sections"
import { iconSrc, pic } from "@/modules/landing/services"
import { SiteIcon } from "@/modules/landing/siteIcons"
import { IS_PREVIEW, sectionOn, useSite } from "@/modules/landing/siteContent"

/*
 * The Partner Hub: what kind of partner are you? The answer opens that sign-in (or sign-up) in a new tab; the hub stays open.
 * It wears the public site's header, footer and colours (modules/landing), so it reads as one website.
 * Everything on it is content: the built-in text is `partner` in landing/content.js, Master > Website > Partner Panel Page
 * changes it. An open card (`soon` off) has a photo and leads to its sign-in; the others are small "Coming soon" cards.
 */

function Hero({ c, open }) {
  const logins = open.filter((o) => o.login)
  return (
    <section className="ao-hero ao-hero--partner" data-sec="hero">
      <div className="ao-wrap ao-hero__grid">
        <div className="ao-hero__copy">
          <p className="az-script az-hub__tag">{c.tag}</p>
          {(c.title || c.accent) && <h1 className="ao-h1--sm">{c.title} <span className="ao-hl">{c.accent}</span></h1>}
          <p className="ao-hero__lead">{c.lead}</p>
          {c.button && (
            <div className="ao-hero__actions">
              <button type="button" className="ao-btn ao-btn--primary" onClick={() => scrollToId("choose")}>{c.button} <ArrowRight size={17} strokeWidth={2.4} aria-hidden="true" /></button>
            </div>
          )}
          {logins.length > 0 && (
            <p className="az-hub__login">
              {c.already}
              {logins.map((o, i) => <SiteLink key={i} to={o.to}>{o.login} <ArrowUpRight size={15} strokeWidth={2.4} aria-hidden="true" /></SiteLink>)}
            </p>
          )}
        </div>
        <div className={`az-svc__art az-hub__art ${c.image2 ? "has-two" : ""}`} aria-hidden="true">
          {c.image && <img className="az-svc__photo" src={pic(c.image, 1000)} alt="" />}
          {c.image2 && <img className="az-svc__photo2" src={pic(c.image2, 500)} alt="" />}
          {c.card.on && (
            <div className="az-w">
              <div className="az-w__head">
                <span className="az-w__icon"><SiteIcon name={c.card.icon} size={18} strokeWidth={2.2} /></span>
                <span><strong>{c.card.title}</strong><small>{c.card.note}</small></span>
              </div>
              <ul className="az-w__chips"><li>Reject</li><li className="is-on">Accept</li></ul>
            </div>
          )}
        </div>
      </div>
      <HeroWave />
    </section>
  )
}

function Choose({ c, open, soon }) {
  return (
    <section id="choose" data-sec="choose" className="ao-section az-hub__choose" aria-labelledby="hub-h">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          {c.title && <h2 id="hub-h" className="az-ruled"><span>{c.title}</span></h2>}
          <p className="ao-lead">{c.lead}</p>
        </div>
        <div className="az-hub__live">
          {open.map((o, i) => (
            <SiteLink key={i} to={o.to} className="az-hub__card">
              <span className="az-hub__photo">{o.image && <img src={pic(o.image, 900)} alt="" className={o.module === "qc" ? "is-low" : ""} />}</span>
              <img className="az-hub__icon" src={iconSrc(o.art)} width="200" height="200" alt="" />
              <span className="az-hub__body">
                <strong>{o.name}</strong>
                <span>{o.body}</span>
                <span className="az-hub__free">{o.note && <><Check size={15} strokeWidth={3} aria-hidden="true" />{o.note}</>}</span>
                {o.button && <span className="ao-btn ao-btn--primary">{o.button} <ArrowRight size={17} strokeWidth={2.4} aria-hidden="true" /></span>}
              </span>
            </SiteLink>
          ))}
        </div>
        {open.length === 0 && <p className="ao-lead az-hub__none">New partner sign-ups are not open right now. Please check back later.</p>}
        <ul className="az-pgrid" data-reveal>
          {soon.map((p, i) => <li key={i}><PartnerCard p={p} /></li>)}
        </ul>
      </div>
    </section>
  )
}

function Perks({ c }) {
  return (
    <section className="ao-section" data-sec="perks" aria-labelledby="hub-perks">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal><h2 id="hub-perks">{c.title}</h2></div>
        <ul className="az-hub__perks" data-reveal>
          {c.items.map((p, i) => <li key={i}><SiteIcon name={p.icon} size={26} strokeWidth={1.9} /><h3>{p.title}</h3><p>{p.body}</p></li>)}
        </ul>
      </div>
    </section>
  )
}

function Outlets({ c }) {
  return (
    <section className="ao-section az-hub__outlets-sec" data-sec="outlets">
      <div className="ao-wrap">
        <div className="az-hub__outlets" data-reveal>
          <div>
            <h2>{c.title}</h2>
            <p>{c.body}</p>
          </div>
          {c.button[0] && <SiteLink to={c.button[1]} className="ao-btn ao-btn--light"><LayoutDashboard size={17} aria-hidden="true" />{c.button[0]}</SiteLink>}
        </div>
      </div>
    </section>
  )
}

export default function ChoosePartner() {
  const page = useSite("partner")
  const flags = useFeatureFlags()
  const cards = page.choose.cards.filter((o) => o.on !== false)
  const open = cards.filter((o) => !o.soon && (!o.module || flags[o.module] !== false))
  useSitePage(page.title)
  useReveal([page, open.length])

  // both sign-ins load in the background, so the one picked opens with no wait
  useEffect(() => {
    if (IS_PREVIEW) return
    preloadWhenIdle("food-app", "restaurant-router", "restaurant-auth")
    preloadWhenIdle("partner-login")
  }, [])

  const parts = {
    hero: <Hero c={page.hero} open={open} />,
    choose: <Choose c={page.choose} open={open} soon={cards.filter((o) => o.soon)} />,
    steps: <Steps c={page.steps} id="hub-steps" sec="steps" />,
    perks: <Perks c={page.perks} />,
    outlets: <Outlets c={page.outlets} />,
  }
  return (
    <div className="ao">
      <SiteNav />
      <main className={sectionOn(page, "hero") && page.sections[0].id === "hero" ? "" : "is-bare"}>
        {page.sections.filter((s) => s.on !== false).map((s) => <Fragment key={s.id}>{parts[s.id]}</Fragment>)}
      </main>
      <SiteFooter />
    </div>
  )
}
