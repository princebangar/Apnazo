// The services on the home page: the index of tiles, and one full section per service.
import { Link } from 'react-router-dom'
import { ArrowRight, Check, MapPin } from 'lucide-react'
import { SERVICES, iconSrc } from './services'
import { NEW_TAB, scrollToId } from './chrome'

const go = (id) => (e) => { e.preventDefault(); scrollToId(id) }

export function ServiceIndex() {
  return (
    <section id="services" className="ao-section az-index" aria-labelledby="az-index-h">
      <div className="ao-wrap">
        <div className="ao-sec-head ao-sec-head--center" data-reveal>
          <h2 id="az-index-h" className="az-ruled"><span>One app. Every service.</span></h2>
          <p className="ao-lead">One login, your saved addresses and your reward points, across everything you need in a day.</p>
        </div>
        <ul className="az-tiles" data-reveal>
          {SERVICES.map(({ key, name, line, art, tone, soon, img }) => (
            <li key={key} className={`az-tiles__${key}`}>
              <a href={`#${key}`} onClick={go(key)} className={`az-tile az-tone--${tone}`}>
                <span className="az-tile__text">
                  <strong>{name}</strong>
                  <small>{line}</small>
                  {soon && <em className="az-soon">Coming soon</em>}
                </span>
                {!soon && <img className="az-tile__photo" src={img} loading="lazy" alt="" />}
                <img className="az-tile__icon" src={iconSrc(art)} width="200" height="200" loading="lazy" alt="" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The small app card on the photo. Decoration: the section's text says the same thing. */
function Widget({ w }) {
  const Icon = w.icon
  return (
    <div className="az-w" aria-hidden="true">
      <div className="az-w__head">
        <span className="az-w__icon"><Icon size={18} strokeWidth={2.2} /></span>
        <span><strong>{w.title}</strong><small>{w.sub}</small></span>
      </div>
      {w.steps && (
        <ol className="az-w__steps">
          {w.steps.map((s, i) => <li key={s} className={i <= w.at ? 'is-done' : ''}><i>{i <= w.at && <Check size={10} strokeWidth={4} />}</i>{s}</li>)}
        </ol>
      )}
      {w.items && (
        <ul className="az-w__items">
          {w.items.map(([n, f]) => <li key={n}><img src={`/landing/photos/${f}.webp`} alt="" loading="lazy" />{n}</li>)}
        </ul>
      )}
      {w.vehicles && (
        <ul className="az-w__cars">
          {w.vehicles.map(([n, f], i) => <li key={n} className={i === 1 ? 'is-on' : ''}><img src={iconSrc(f)} alt="" loading="lazy" />{n}</li>)}
        </ul>
      )}
      {w.chips && (
        <ul className="az-w__chips">
          {w.chips.map((c, i) => <li key={c} className={i === w.on ? 'is-on' : ''}>{c}</li>)}
        </ul>
      )}
      {w.route && (
        <ol className="az-w__route">
          <li><i />{w.route[0]}</li>
          <li><MapPin size={14} strokeWidth={2.6} />{w.route[1]}</li>
        </ol>
      )}
    </div>
  )
}

function ServiceSection({ s }) {
  return (
    <section id={s.key} className={`az-svc az-svc--${s.band} az-tone--${s.tone} ${s.flip ? 'is-flip' : ''}`} aria-labelledby={`${s.key}-h`}>
      <div className="ao-wrap">
        <div className="az-svc__grid">
          <div className={`az-svc__art ${s.img2 ? 'has-two' : ''}`} data-reveal>
            <img className="az-svc__photo" src={s.img} width="1000" height="750" loading="lazy" alt="" />
            {s.img2 && <img className="az-svc__photo2" src={s.img2} width="1000" height="750" loading="lazy" alt="" />}
            <Widget w={s.widget} />
          </div>
          <div className="az-svc__copy" data-reveal>
            <p className="az-svc__name"><img src={iconSrc(s.art)} width="200" height="200" loading="lazy" alt="" />{s.name}{s.soon && <em className="az-soon">Coming soon</em>}</p>
            <h2 id={`${s.key}-h`}>{s.title}</h2>
            <p className="az-svc__body">{s.body}</p>
            <ul className="az-covers">
              {s.covers.map(([I, label]) => <li key={label}><I size={19} strokeWidth={2} aria-hidden="true" />{label}</li>)}
            </ul>
            <Link to={s.cta[1]} className="az-svc__cta" {...NEW_TAB}>{s.cta[0]}<ArrowRight size={17} strokeWidth={2.4} aria-hidden="true" /></Link>
          </div>
        </div>
        <ul className="az-roles" data-reveal aria-label={`Who makes ${s.name.toLowerCase()} work`}>
          {s.roles.map(([I, who, what]) => (
            <li key={who}>
              <span className="az-roles__icon"><I size={20} strokeWidth={2} aria-hidden="true" /></span>
              <div><h3>{who}</h3><p>{what}</p></div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function ServiceSections() {
  return SERVICES.map((s) => <ServiceSection key={s.key} s={s} />)
}
