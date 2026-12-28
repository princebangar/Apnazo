import { useSyncExternalStore } from 'react'
import { DEFAULTS } from './content'
import { holdSplash, splashOpen } from '@/shared/utils/splash'

/**
 * What the public pages say: the built-in content (content.js, services.js) with what the admin saved in Master > Website
 * laid over it. Served by GET /v1/site-content.
 *
 * The last known copy is kept in localStorage, so a return visit paints it at once and never flashes the built-in text; it is
 * fetched fresh once per page load. Fails open: no server, no problem, the page shows what it has.
 *
 * Preview: the editor shows the real page in an iframe (/?site-preview) and sends it the unsaved content. Only a parent
 * window of this same site is listened to.
 */
const STORAGE_KEY = 'apnazo_site_content'
const PREVIEW_PARAM = 'site-preview'
const FIRST_WAIT_MS = 900 // how long the splash waits for the content on the very first visit

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Saved values win, field by field; a list is replaced whole. A saved value of another kind than the built-in one is ignored. */
export function merge(base, over) {
  if (over === undefined || over === null) return base
  if (isObject(base)) {
    if (!isObject(over)) return base
    const out = { ...base }
    for (const k of Object.keys(over)) out[k] = k in base ? merge(base[k], over[k]) : over[k]
    return out
  }
  if (base === undefined || base === null) return over
  return Array.isArray(base) === Array.isArray(over) && typeof base === typeof over ? over : base
}

/** One page, complete. Sections added to the code after the page was saved are kept, at the end. */
export function pageContent(page, saved) {
  const base = DEFAULTS[page]
  const full = merge(base, saved)
  const known = full.sections.filter((s) => base.sections.some((b) => b.id === s?.id))
  return { ...full, sections: [...known, ...base.sections.filter((b) => !known.some((s) => s.id === b.id))] }
}

/** Only what differs from the built-in content, so the untouched parts keep following the code. */
export function changedOnly(page, full) {
  const base = DEFAULTS[page]
  return Object.fromEntries(Object.entries(full).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(base[k])))
}

const build = (saved) => Object.fromEntries(Object.keys(DEFAULTS).map((p) => [p, pageContent(p, saved?.[p])]))

const readStored = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) } catch { return null }
}

const listeners = new Set()
let saved = readStored()
let current = build(saved)
const emit = () => listeners.forEach((fn) => fn())

function setSaved(next) {
  if (saved && JSON.stringify(next) === JSON.stringify(saved)) return
  saved = next
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* private mode: this page load only */ }
  current = build(next)
  emit()
}

/** After a save in the editor: this browser shows it at once. */
export const setSavedPage = (page, content) => setSaved({ ...(saved || {}), [page]: content })

async function load() {
  const base = String(import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '')
  try {
    const res = await fetch(`${base}/site-content`, { credentials: 'omit' })
    const body = res.ok ? await res.json() : null
    if (isObject(body?.data)) setSaved(body.data)
  } catch { /* offline or no server: what we have stands */ }
}

let started = false
function start() {
  if (started || typeof window === 'undefined') return
  started = true
  if (IS_PREVIEW) { listenForPreview(); return }
  const done = load()
  if (saved || !splashOpen()) return
  // first visit: the splash stays a moment longer rather than showing the built-in text and then changing it
  const release = holdSplash()
  Promise.race([done, new Promise((r) => { setTimeout(r, FIRST_WAIT_MS) })]).then(release)
}

const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** The content of a page: 'landing' (also the header and footer), 'partner', 'restaurant' or 'delivery'. */
export const useSite = (page = 'landing') => useSyncExternalStore(subscribe, () => current[page])

/** Is this section of the page switched on? */
export const sectionOn = (site, id) => site.sections.some((s) => s.id === id && s.on !== false)

/** The services that show, in order. */
export const shownServices = (site) => site.services.filter((s) => s.on !== false && s.key)

/** Has this service its own full section on the home page? */
export const serviceDetail = (site, s) => sectionOn(site, 'services') && s.on !== false && s.detail !== false

const ANCHOR = { top: 'hero', services: 'index', how: 'how', why: 'why', partners: 'partners', faq: 'faq' }

/** False for a link to a home page section that is switched off: the menus and the footer leave it out. */
export function linkLeads(site, to) {
  const id = /^\/?#([\w-]+)$/.exec(to || '')?.[1]
  if (!id) return Boolean(to)
  if (ANCHOR[id]) return sectionOn(site, ANCHOR[id])
  const service = site.services.find((s) => s.key === id)
  return service ? serviceDetail(site, service) : true
}

/* ---------- preview ---------- */

export const IS_PREVIEW = typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(window.location.search).has(PREVIEW_PARAM)
export const previewUrl = (path) => `${path}?${PREVIEW_PARAM}=1`

function listenForPreview() {
  const { origin } = window.location
  const tell = (msg) => window.parent.postMessage({ apz: 'preview', ...msg }, origin)
  window.addEventListener('message', (e) => {
    if (e.origin !== origin || e.source !== window.parent || e.data?.apz !== 'editor') return
    if (isObject(e.data.pages)) {
      current = { ...current, ...e.data.pages }
      emit()
    }
    if (e.data.show) {
      // after React has drawn the new content
      setTimeout(() => {
        const el = document.querySelector(`[data-sec="${CSS.escape(String(e.data.show))}"]`)
        if (el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 70))
      }, 60)
    }
  })
  // in the preview a click picks the section to edit; links and buttons do not leave the page
  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('a')
    if (link) { e.preventDefault(); e.stopPropagation() }
    const sec = e.target.closest?.('[data-sec]')?.dataset.sec
    if (sec) tell({ pick: sec })
  }, true)
  tell({ ready: true })
}

start()
