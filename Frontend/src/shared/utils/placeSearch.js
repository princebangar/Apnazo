import api from '@food/api'

/**
 * Place search for every location box on the website: customers, restaurants and the admin.
 *
 * The server decides what to suggest (Google, places around the person first; another city only when the text names it), so the
 * website and the three apps behave the same. OpenStreetMap is the fallback when the server cannot answer.
 */
const NOMINATIM = 'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=in'
const BOX = 0.4 // degrees, about 45 km each way
const MIN_CHARS = 2
const DEBOUNCE_MS = 250

const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v))
const pointOf = (p) => {
  const lat = num(p?.lat ?? p?.latitude)
  const lng = num(p?.lng ?? p?.longitude)
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
}

// one Google billing session covers the typing and the pick that ends it
let session = ''
const currentSession = () => {
  if (!session) session = Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join('').slice(0, 32)
  return session
}

let phonePoint
/** The browser's position, only when the person has already allowed it: a search box never asks for the permission itself. */
const allowedPosition = async () => {
  if (phonePoint !== undefined) return phonePoint
  try {
    const p = await navigator.permissions?.query({ name: 'geolocation' })
    if (p?.state !== 'granted') return null
    phonePoint = await new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition((g) => resolve({ lat: g.coords.latitude, lng: g.coords.longitude }), () => resolve(null), { timeout: 3000, maximumAge: 600000 })
    })
    return phonePoint
  } catch {
    return null
  }
}

const fromOsm = (r) => {
  const a = r.address || {}
  const lat = Number(r.lat)
  const lng = Number(r.lon)
  const text = r.display_name || ''
  const c = (types, value) => (value ? [{ long_name: value, short_name: value, types }] : [])
  const area = a.suburb || a.neighbourhood || a.city_district || a.quarter || ''
  const city = a.city || a.town || a.village || a.county || ''
  return {
    id: `osm-${r.place_id}`, title: text.split(',')[0], text,
    place: {
      found: true, lat, lng, text, road: a.road || '', area, city, state: a.state || '', pincode: a.postcode || '',
      components: [...c(['route'], a.road), ...c(['sublocality', 'sublocality_level_1'], area), ...c(['locality'], city), ...c(['administrative_area_level_1'], a.state), ...c(['postal_code'], a.postcode)],
    },
  }
}

const askOsm = async (text, near) => {
  const get = async (extra) => {
    const res = await fetch(`${NOMINATIM}${extra}&q=${encodeURIComponent(text)}`, { headers: { Accept: 'application/json' } })
    const rows = await res.json()
    return (Array.isArray(rows) ? rows : []).map(fromOsm).filter((r) => Number.isFinite(r.place.lat) && Number.isFinite(r.place.lng))
  }
  if (!near) return get('')
  const around = await get(`&bounded=1&viewbox=${near.lng - BOX},${near.lat + BOX},${near.lng + BOX},${near.lat - BOX}`)
  return around.length ? around : get('')
}

/** Suggestions for the typed text: [{ id, title, text }], places around `near` ({ lat, lng }) first. */
export const suggestPlaces = async (query, near) => {
  const q = String(query || '').trim()
  if (q.length < MIN_CHARS) return []
  let at = pointOf(near) || (await allowedPosition())
  try {
    const res = await api.get('/geo/suggest', { params: { q, lat: at?.lat, lng: at?.lng, session: currentSession() } })
    const d = res?.data?.data
    if (d?.ok) return d.results || []
    at = at || pointOf(d?.near)
  } catch {
    // the free lookup below still answers
  }
  return q.length < 3 ? [] : askOsm(q, at).catch(() => [])
}

/** Where a suggestion is, with its address: { lat, lng, text, road, area, city, state, pincode, components }, or null. */
export const placeDetails = async (item) => {
  if (item?.place) return item.place
  try {
    const res = await api.get('/geo/place', { params: { id: item.id, session: currentSession() } })
    session = ''
    const d = res?.data?.data
    return d?.found ? d : null
  } catch {
    return null
  }
}

/**
 * A suggestion list under an existing text box, with the same calls as google.maps.places.Autocomplete (`addListener('place_changed')`,
 * `getPlace()`), whose old service is not available to new Google projects. `near` is a point or a function that returns one.
 */
export class PlaceAutocomplete {
  constructor(input, { near } = {}) {
    this.input = input
    this.near = typeof near === 'function' ? near : () => near
    this.listeners = []
    this.items = []
    this.active = -1
    this.seq = 0
    input.setAttribute('autocomplete', 'off')
    input.setAttribute('role', 'combobox')
    input.setAttribute('aria-autocomplete', 'list')
    input.setAttribute('aria-expanded', 'false')
    this.onInput = () => {
      if (this.filling) return
      clearTimeout(this.timer)
      const text = input.value
      const mine = ++this.seq
      if (text.trim().length < MIN_CHARS) return this.close()
      this.timer = setTimeout(async () => {
        const rows = await suggestPlaces(text, this.near())
        if (mine === this.seq && document.activeElement === input) this.show(rows)
      }, DEBOUNCE_MS)
    }
    this.onKey = (e) => {
      if (!this.box) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        this.mark((this.active + (e.key === 'ArrowDown' ? 1 : -1) + this.items.length) % this.items.length)
      } else if (e.key === 'Enter') {
        e.preventDefault() // the first suggestion, unless another one is marked
        this.pick(this.items[Math.max(0, this.active)])
      } else if (e.key === 'Escape') this.close()
    }
    this.onBlur = () => {
      this.seq += 1
      this.close()
    }
    input.addEventListener('input', this.onInput)
    input.addEventListener('keydown', this.onKey)
    input.addEventListener('blur', this.onBlur)
  }

  addListener(event, fn) {
    if (event === 'place_changed') this.listeners.push(fn)
    return { remove: () => { this.listeners = this.listeners.filter((x) => x !== fn) } }
  }

  getPlace() { return this.place || {} }

  destroy() {
    clearTimeout(this.timer)
    this.seq += 1
    this.close()
    this.input.removeEventListener('input', this.onInput)
    this.input.removeEventListener('keydown', this.onKey)
    this.input.removeEventListener('blur', this.onBlur)
    this.listeners = []
  }

  close() {
    this.box?.remove()
    this.box = null
    this.active = -1
    this.input.setAttribute('aria-expanded', 'false')
    window.removeEventListener('scroll', this.moveBox, true)
    window.removeEventListener('resize', this.moveBox)
  }

  mark(i) {
    this.active = i
    ;[...this.box.children].forEach((el, k) => {
      el.style.background = k === i ? '#f1f5f9' : ''
      el.setAttribute('aria-selected', String(k === i))
    })
  }

  moveBox = () => {
    if (!this.box) return
    const r = this.input.getBoundingClientRect()
    Object.assign(this.box.style, { left: `${r.left}px`, top: `${r.bottom + 4}px`, width: `${r.width}px`, maxHeight: `${Math.max(140, Math.min(300, window.innerHeight - r.bottom - 12))}px` })
  }

  show(rows) {
    this.close()
    this.items = rows
    if (!rows.length) return
    const box = document.createElement('div')
    box.setAttribute('role', 'listbox')
    Object.assign(box.style, { position: 'fixed', zIndex: 999999, overflowY: 'auto', background: '#fff', color: '#0f172a', border: '1px solid #e2e8f0', borderRadius: '12px', boxShadow: '0 12px 28px rgba(15,23,42,.16)', fontSize: '14px' })
    rows.forEach((item, i) => {
      const row = document.createElement('div')
      row.setAttribute('role', 'option')
      Object.assign(row.style, { padding: '10px 14px', cursor: 'pointer', borderBottom: i < rows.length - 1 ? '1px solid #f1f5f9' : '' })
      const line = (text, style) => {
        const el = document.createElement('div')
        el.textContent = text // never HTML: the names come from outside
        Object.assign(el.style, { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...style })
        row.appendChild(el)
      }
      line(item.title, { fontWeight: 600 })
      const rest = item.text.startsWith(`${item.title}, `) ? item.text.slice(item.title.length + 2) : item.text
      if (rest && rest !== item.title) line(rest, { fontSize: '12px', color: '#64748b' })
      row.addEventListener('mousedown', (e) => e.preventDefault()) // keep the box focused until the pick is done
      row.addEventListener('click', () => this.pick(item))
      row.addEventListener('mouseenter', () => this.mark(i))
      box.appendChild(row)
    })
    document.body.appendChild(box)
    this.box = box
    this.input.setAttribute('aria-expanded', 'true')
    this.moveBox()
    window.addEventListener('scroll', this.moveBox, true)
    window.addEventListener('resize', this.moveBox)
  }

  async pick(item) {
    if (!item) return
    this.close()
    const mine = ++this.seq
    const d = await placeDetails(item)
    if (mine !== this.seq || !d) return
    this.place = {
      place_id: item.id, name: item.title, formatted_address: d.text || item.text, address_components: d.components || [],
      geometry: { location: { lat: () => d.lat, lng: () => d.lng, toJSON: () => ({ lat: d.lat, lng: d.lng }) } },
    }
    // shown in the box and told to React, without starting another search
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    this.filling = true
    setValue.call(this.input, item.text)
    this.input.dispatchEvent(new Event('input', { bubbles: true }))
    this.filling = false
    this.listeners.forEach((fn) => fn())
  }
}
