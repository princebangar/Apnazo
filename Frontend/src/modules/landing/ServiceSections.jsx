// The services on the home page: the index of tiles, and one full section per service.
import { ArrowRight, Check } from 'lucide-react'
import { iconSrc, pic } from './services'
import { SiteIcon } from './siteIcons'
import { SiteLink } from './chrome'
import { serviceDetail, shownServices, useSite } from './siteContent'

/** Tiles fill rows of four: an open service takes two places (it has a photo), then as many of the others as it takes to leave no gap. */
function layTiles(services) {
  const photo = (s) => !s.soon && Boolean(s.img)
  let gap = (4 - ((services.length + services.filter(photo).length) % 4)) % 4
  const small = services.filter((s) => !photo(s)).reverse()
  const wide = new Set()
  for (const s of [...small.filter((x) => x.wide), ...small.filter((x) => !x.wide)]) {
    if (!gap) break
    wide.add(s.key)
    gap -= 1
  }
  return services.map((s) => ({ s, size: photo(s) ? 'is-photo' : wide.has(s.key) ? 'is-wide' : '' }))
}

export function ServiceIndex() {
  const site = useSite()
  const services = shownServices(site)
  if (!services.length) return null
  return (
    <section id="services" data-sec="index" className="ao-section az-index" aria-labelledby="az-index-h">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          {site.index.title && <h2 id="az-index-h" className="az-ruled"><span>{site.index.title}</span></h2>}
          <p className="ao-lead">{site.index.lead}</p>
        </div>
        <ul className="az-tiles" data-reveal>
          {layTiles(services).map(({ s, size }) => {
            const to = serviceDetail(site, s) ? `/#${s.key}` : s.cta?.[1]
            const inner = (
              <>
                <span className="az-tile__text">
                  <strong>{s.name}</strong>
                  <small>{s.line}</small>
                  {s.soon && <em className="az-soon">Coming soon</em>}
                </span>
                {size === 'is-photo' && <img className="az-tile__photo" src={pic(s.img, 700)} loading="lazy" alt="" />}
                <img className="az-tile__icon" src={iconSrc(s.art)} width="200" height="200" loading="lazy" alt="" />
              </>
            )
            return (
              <li key={s.key} className={`${size} ${s.tile === 'green' ? 'is-green' : ''}`}>
                {to ? <SiteLink to={to} className="az-tile">{inner}</SiteLink> : <div className="az-tile">{inner}</div>}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/** The small app card on the photo. Decoration: the section's text says the same thing. */
function Widget({ w }) {
  if (!w?.title) return null
  return (
    <div className="az-w" aria-hidden="true">
      <div className="az-w__head">
        <span className="az-w__icon"><SiteIcon name={w.icon} size={18} strokeWidth={2.2} /></span>
        <span><strong>{w.title}</strong><small>{w.sub}</small></span>
      </div>
      {w.steps && (
        <ol className="az-w__steps">
          {w.steps.filter(Boolean).map((s, i) => <li key={i} className={i <= w.at ? 'is-done' : ''}><i>{i <= w.at && <Check size={10} strokeWidth={4} />}</i>{s}</li>)}
        </ol>
      )}
      {w.items && (
        <ul className="az-w__items">
          {w.items.map(([n, f], i) => <li key={i}><img src={pic(f, 160)} alt="" loading="lazy" />{n}</li>)}
        </ul>
      )}
      {w.vehicles && (
        <ul className="az-w__cars">
          {w.vehicles.map(([n, f], i) => <li key={i} className={i === 1 ? 'is-on' : ''}><img src={iconSrc(f)} alt="" loading="lazy" />{n}</li>)}
        </ul>
      )}
      {w.chips && (
        <ul className="az-w__chips">
          {w.chips.filter(Boolean).map((c, i) => <li key={i} className={i === w.on ? 'is-on' : ''}>{c}</li>)}
        </ul>
      )}
    </div>
  )
}

function ServiceSection({ s, flip }) {
  return (
    <section id={s.key} data-sec={`service-${s.key}`} className={`az-svc az-svc--${s.band || 'plain'} az-tone--${s.tone || 'orange'} ${flip ? 'is-flip' : ''}`} aria-labelledby={`${s.key}-h`}>
      <div className="ao-wrap">
        <div className="az-svc__grid">
          <div className={`az-svc__art ${s.img2 ? 'has-two' : ''}`} data-reveal>
            {s.img
              ? <img className="az-svc__photo" src={pic(s.img, 1000)} width="1000" height="750" loading="lazy" alt="" />
              : <div className="az-svc__photo az-svc__photo--icon"><img src={iconSrc(s.art)} width="200" height="200" loading="lazy" alt="" /></div>}
            {s.img2 && <img className="az-svc__photo2" src={pic(s.img2, 500)} width="1000" height="750" loading="lazy" alt="" />}
            <Widget w={s.widget} />
          </div>
          <div className="az-svc__copy" data-reveal>
            <p className="az-svc__name"><img src={iconSrc(s.art)} width="200" height="200" loading="lazy" alt="" />{s.name}{s.soon && <em className="az-soon">Coming soon</em>}</p>
            <h2 id={`${s.key}-h`}>{s.title}</h2>
            <p className="az-svc__body">{s.body}</p>
            <ul className="az-covers">
              {(s.covers || []).map(([icon, label], i) => <li key={i}><SiteIcon name={icon} size={19} />{label}</li>)}
            </ul>
            {s.cta?.[0] && s.cta[1] && <SiteLink to={s.cta[1]} className="az-svc__cta">{s.cta[0]}<ArrowRight size={17} strokeWidth={2.4} aria-hidden="true" /></SiteLink>}
          </div>
        </div>
        {s.roles?.length > 0 && <ul className="az-roles" data-reveal aria-label={`Who makes ${s.name.toLowerCase()} work`}>
          {s.roles.map(([icon, who, what], i) => (
            <li key={i}>
              <span className="az-roles__icon"><SiteIcon name={icon} size={20} /></span>
              <div><h3>{who}</h3><p>{what}</p></div>
            </li>
          ))}
        </ul>}
      </div>
    </section>
  )
}

/** One full section per service, the photo left and right in turns. */
export function ServiceSections() {
  const site = useSite()
  return shownServices(site).filter((s) => s.detail !== false).map((s, i) => <ServiceSection key={s.key} s={s} flip={i % 2 === 1} />)
}
