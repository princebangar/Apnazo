import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { NavLink, useParams } from "react-router-dom"
import { ChevronRight, ExternalLink, Info, Loader2, Monitor, RotateCcw, Smartphone } from "lucide-react"
import { toast } from "sonner"
import { platformSettingsAPI } from "@food/api"
import { confirmDialog } from "@/core/components/confirm/confirmDialog"
import { DEFAULTS } from "@/modules/landing/content"
import { changedOnly, pageContent, previewUrl, setSavedPage, useSite } from "@/modules/landing/siteContent"
import { Fields, LinkOptions, Order, Switch } from "./fields"
import { SCHEMA, getAt, problems } from "./siteSchema"

/**
 * Master > Website: the public pages, edited beside a live preview. The preview is the real page in an iframe, given the unsaved
 * content (modules/landing/siteContent.js); visitors see nothing until Save.
 */
const PAGES = {
  landing: { label: "Landing page", path: "/" },
  partner: { label: "Partner Hub", path: "/partner" },
  restaurant: { label: "Restaurant and store page", path: "/restaurant-partner" },
  delivery: { label: "Delivery partner page", path: "/delivery-partner" },
}
const PARTNER_TABS = ["partner", "restaurant", "delivery"]
const btnCls = "inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:bg-neutral-200 disabled:text-neutral-500"
const ghostCls = "inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Edits not saved yet, by page: they are still there after a visit to another admin screen (not after a reload, which asks first).
const kept = {}

const VIEW = { desktop: 1280, phone: 390 }

/**
 * Where the admin is in the form, for the preview: the section, the path, and what the page should be showing there.
 * `at` is { group, path, kind, seen, name } (see focusField), or only { group } when a section was opened.
 */
function placeOf(draft, { group, path = [], kind = "", seen, name }) {
  let sec = seen || group
  if (group === "services") {
    const s = path[1] !== undefined ? draft.services[path[1]] : draft.services.find((x) => x.on !== false && x.detail !== false)
    sec = s ? `service-${s.key}` : group
  }
  const value = kind === "entry" ? name : ["text", "area", "link", "image", "art"].includes(kind) ? getAt(draft, path) : ""
  return { sec, kind, path: path.length ? path : [group], value: String(value ?? "").trim() }
}

function Preview({ page, draft, at, off, onPick }) {
  const frame = useRef(null)
  const box = useRef(null)
  const landing = useSite("landing")
  const [view, setView] = useState("desktop")
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [ready, setReady] = useState(0) // counts the loads of the page in the frame: each one needs the draft again
  const [shown, setShown] = useState(true)
  const last = useRef({})

  const send = useCallback((msg) => frame.current?.contentWindow?.postMessage({ apz: "editor", ...msg }, window.location.origin), [])

  useEffect(() => {
    const on = (e) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow || e.data?.apz !== "preview") return
      if (e.data.ready) setReady((n) => n + 1)
      if (e.data.shown !== undefined) setShown(e.data.shown)
      if (e.data.pick) onPick(String(e.data.pick))
    }
    window.addEventListener("message", on)
    return () => window.removeEventListener("message", on)
  }, [onPick])

  useEffect(() => {
    if (!ready) return undefined
    const t = setTimeout(() => {
      // go to the section when the admin moves to another field, or the view changes; typing must not move the page around
      const jump = last.current.at !== at || last.current.view !== view || last.current.ready !== ready
      last.current = { at, view, ready }
      send({ pages: { landing, [page]: draft }, at: at ? placeOf(draft, at) : null, jump })
    }, 80)
    return () => clearTimeout(t)
  }, [ready, draft, landing, page, at, view, send])

  const inTab = at?.seen === "tab"
  const note = !at || inTab || (shown && !off) ? "" : off ? "This section is hidden. Switch it on to see it here."
    : view === "phone" ? "This does not show on a phone. Look in the Computer view." : "This is not on the page right now. It is switched off, or shows only on a phone."

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])

  const width = VIEW[view]
  const scale = Math.min(1, size.w / width) || 1
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white">
      <div className="flex items-center gap-2 border-b border-neutral-200 px-3 py-2">
        <p className="text-sm font-medium text-neutral-900">Live preview</p>
        <p className="hidden text-xs text-neutral-500 xl:block">Click a section to edit it</p>
        <div className="ml-auto flex rounded-lg bg-neutral-100 p-0.5">
          {[["desktop", Monitor, "Computer"], ["phone", Smartphone, "Phone"]].map(([k, Icon, label]) => (
            <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${view === k ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-600"}`}><Icon className="h-4 w-4" />{label}</button>
          ))}
        </div>
      </div>
      {/* the browser tab, so the page's title can be seen too */}
      <div className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-100 px-3 pt-1.5">
        <p className={`flex min-w-0 max-w-[280px] items-center gap-2 rounded-t-lg bg-white px-3 py-1.5 text-xs text-neutral-800 ${inTab ? "outline-dashed outline-2 outline-blue-600" : ""}`} title="Browser tab title">
          <img src="/super-app-logo.png" alt="" className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{draft.title || "No title"}</span>
        </p>
        <span className="hidden truncate text-xs text-neutral-500 sm:block">Browser tab</span>
      </div>
      {note && <p role="status" className="flex items-center gap-1.5 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900"><Info className="h-3.5 w-3.5 shrink-0" />{note}</p>}
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-neutral-200">
        {!ready && <Loader2 className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 animate-spin text-neutral-500" />}
        <iframe
          ref={frame} title="Website preview" src={previewUrl(PAGES[page].path)}
          className="absolute top-0 border-0 bg-white"
          style={{ width, height: size.h / scale, left: Math.max(0, (size.w - width * scale) / 2), transform: `scale(${scale})`, transformOrigin: "0 0", opacity: ready ? 1 : 0 }}
        />
      </div>
    </div>
  )
}

function Editor({ page }) {
  const groups = SCHEMA[page]
  const [saved, setSaved] = useState(null) // { content (complete), rev }
  const [draft, setDraft] = useState(null)
  const [failed, setFailed] = useState("")
  const [offline, setOffline] = useState(false) // no answer at all: the server is restarting or the internet is down
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState("hero")
  const [at, setAt] = useState(null) // where the admin is in the form; the preview follows it
  const [tab, setTab] = useState("edit") // small screens: one of the two at a time

  const load = useCallback(async () => {
    setFailed("")
    try {
      const { data } = await platformSettingsAPI.getSiteContent(page)
      const { content, rev } = data.data
      const full = pageContent(page, content)
      setSaved({ content: full, rev })
      setDraft(kept[page]?.rev === rev ? kept[page].draft : full)
      if (kept[page] && kept[page].rev !== rev) { delete kept[page]; toast.info("This page was changed by someone else. You are seeing the latest version.") }
    } catch (err) {
      setOffline(!err?.response)
      setFailed(err?.response?.data?.message || (err?.response ? "Could not load this page's content." : "The server is not answering. Trying again by itself..."))
    }
  }, [page])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!failed || !offline) return undefined
    const t = setTimeout(load, 4000)
    return () => clearTimeout(t)
  }, [failed, offline, load])

  const dirty = Boolean(draft) && !same(draft, saved.content)
  useEffect(() => {
    if (!draft) return undefined
    if (dirty) kept[page] = { draft, rev: saved.rev }
    else delete kept[page]
    if (!dirty) return undefined
    const warn = (e) => e.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty, draft, page, saved])

  const issues = useMemo(() => (draft ? problems(page, draft) : []), [page, draft])

  const save = async () => {
    if (issues.length) { setOpen(issues[0].group); toast.error(issues[0].text); return }
    if (!(await confirmDialog({ title: "Save changes?", message: `"${PAGES[page].label}" changes on the website at once, for every visitor.`, confirmText: "Yes, save", cancelText: "Not now", tone: "default", icon: "help" }))) return
    setBusy(true)
    try {
      const content = changedOnly(page, draft)
      const { data } = await platformSettingsAPI.saveSiteContent(page, { content, rev: saved.rev })
      const full = pageContent(page, data.data.content)
      setSaved({ content: full, rev: data.data.rev })
      setDraft(full)
      setSavedPage(page, data.data.content)
      toast.success("Saved. The website shows it now.")
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save. Please try again.")
    } finally {
      setBusy(false)
    }
  }
  const cancel = async () => {
    if (await confirmDialog({ title: "Discard changes?", message: "Everything you changed since the last save goes back to how it was.", confirmText: "Yes, discard", cancelText: "Keep editing", tone: "danger", icon: "alert" })) setDraft(saved.content)
  }

  // a section picked in the preview opens in the form
  const pick = useCallback((id) => {
    const group = id.startsWith("service-") ? "services" : id
    if (!SCHEMA[page].some((g) => g.id === group)) return
    setOpen(group)
    setTab("edit")
    requestAnimationFrame(() => document.getElementById(`site-group-${group}`)?.scrollIntoView({ block: "nearest" }))
  }, [page])

  if (failed) return <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-700">{failed} <button type="button" className={`${ghostCls} ml-3`} onClick={load}>Try again</button></div>
  if (!draft) return <div className="grid h-64 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-neutral-500" /></div>

  const { sections } = draft
  const setSections = (next) => setDraft({ ...draft, sections: next })
  const byId = (id) => groups.find((g) => g.id === id)
  const rows = [...groups.filter((g) => g.fixed && !g.last), ...sections.map((s) => byId(s.id)).filter(Boolean), ...groups.filter((g) => g.last)]
  const toggleGroup = (g) => {
    const next = open === g.id ? "" : g.id
    setOpen(next)
    if (!next) return
    setAt({ group: g.id })
  }
  const focusField = (g, e) => {
    const el = e.target.closest("[data-at]")
    if (el) setAt({ group: g.id, path: el.dataset.at.split("."), kind: el.dataset.kind, seen: el.dataset.seen, name: el.dataset.name })
  }
  const reset = async (g) => {
    if (!(await confirmDialog({ title: "Reset this section?", message: `The original content goes back into "${g.label}". Nothing changes on the website until you save.`, confirmText: "Yes, reset", tone: "danger", icon: "alert" }))) return
    setDraft({ ...draft, ...Object.fromEntries(g.keys.map((k) => [k, DEFAULTS[page][k]])) })
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className={`text-sm ${dirty ? "font-medium text-amber-800" : "text-neutral-500"}`} role="status">{dirty ? "Changes not saved. Visitors do not see them yet." : "Everything is saved."}</p>
        <div className="ml-auto flex items-center gap-2">
          <a href={PAGES[page].path} target="_blank" rel="noopener" className={ghostCls}><ExternalLink className="h-4 w-4" />Open page</a>
          <button type="button" className={ghostCls} disabled={!dirty || busy} onClick={cancel}>Cancel</button>
          <button type="button" className={btnCls} disabled={!dirty || busy} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save</button>
        </div>
      </div>
      <div className="mt-3 flex rounded-lg bg-neutral-200 p-1 lg:hidden">
        {[["edit", "Edit"], ["preview", "Preview"]].map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-md py-1.5 text-sm font-medium ${tab === k ? "bg-white shadow-sm" : "text-neutral-600"}`}>{l}</button>)}
      </div>

      <div className="mt-3 grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(340px,420px)_minmax(0,1fr)]">
        <div className={`min-h-0 overflow-y-auto rounded-xl border border-neutral-200 bg-white ${tab === "edit" ? "" : "hidden"} lg:block`}>
          <LinkOptions />
          <ul className="divide-y divide-neutral-200">
            {rows.map((g) => {
              const pos = g.fixed ? -1 : sections.findIndex((s) => s.id === g.id)
              const on = pos < 0 || sections[pos].on !== false
              const bad = issues.some((p) => p.group === g.id)
              return (
                <li key={g.id} id={`site-group-${g.id}`}>
                  <div className={`flex items-center gap-1 pr-2 ${open === g.id ? "bg-neutral-50" : ""}`}>
                    <button type="button" aria-expanded={open === g.id} onClick={() => toggleGroup(g)} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-3 text-left">
                      <ChevronRight className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform ${open === g.id ? "rotate-90" : ""}`} />
                      <span className={`truncate text-sm font-medium ${on ? "text-neutral-900" : "text-neutral-500"}`}>{g.label}</span>
                      {!on && <span className="shrink-0 rounded-full bg-neutral-200 px-2 py-0.5 text-xs text-neutral-700">Hidden</span>}
                      {bad && <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" title="Something here needs fixing" />}
                    </button>
                    {pos >= 0 && (
                      <>
                        <Order i={pos} n={sections.length} onMove={(to) => { const next = [...sections]; next.splice(to, 0, ...next.splice(pos, 1)); setSections(next); setAt({ group: g.id }) }} />
                        <Switch label={`Show ${g.label}`} on={on} onChange={(v) => { setSections(sections.map((s, i) => (i === pos ? { ...s, on: v } : s))); if (v) setAt({ group: g.id }) }} />
                      </>
                    )}
                  </div>
                  {open === g.id && (
                    <div className="border-t border-neutral-100 px-3 pb-4 pt-3" onFocus={(e) => focusField(g, e)}>
                      {issues.filter((p) => p.group === g.id).map((p, i) => <p key={i} className="mb-2 rounded-md bg-red-50 px-2.5 py-1.5 text-xs text-red-700">{p.text}</p>)}
                      <Fields fields={g.fields} value={draft} onChange={setDraft} />
                      {g.keys.some((k) => !same(draft[k], DEFAULTS[page][k])) && <button type="button" className="mt-4 inline-flex items-center gap-1.5 text-xs text-neutral-600 hover:text-neutral-900" onClick={() => reset(g)}><RotateCcw className="h-3.5 w-3.5" />Reset this section to the original</button>}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
        <div className={`min-h-0 ${tab === "preview" ? "" : "hidden"} lg:block`}>
          <Preview page={page} draft={draft} at={at} off={Boolean(at) && sections.some((s) => s.id === at.group && s.on === false)} onPick={pick} />
        </div>
      </div>
    </>
  )
}

function Shell({ title, text, tabs, page }) {
  return (
    <div className="flex h-[calc(100dvh-96px)] min-h-[560px] flex-col p-4 lg:p-5">
      <h1 className="text-xl font-semibold text-neutral-900">{title}</h1>
      <p className="mt-0.5 text-sm text-neutral-600">{text}</p>
      {tabs && (
        <nav className="mt-3 flex flex-wrap gap-1" aria-label="Pages">
          {tabs.map((p) => <NavLink key={p} to={`/admin/master/website/partner/${p}`} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${p === page ? "bg-neutral-900 text-white" : "text-neutral-700 hover:bg-neutral-200"}`}>{PAGES[p].label}</NavLink>)}
        </nav>
      )}
      <div className="mt-3 flex min-h-0 flex-1 flex-col"><Editor key={page} page={page} /></div>
    </div>
  )
}

/** /admin/master/website/landing */
export function LandingPageManagement() {
  return <Shell page="landing" title="Landing Page Management" text="Everything on the website's home page, with its top menu and footer. Pictures you upload are stored as WebP." />
}

/** /admin/master/website/partner/:page? */
export function PartnerPanelManagement() {
  const { page } = useParams()
  const at = PARTNER_TABS.includes(page) ? page : "partner"
  return <Shell page={at} tabs={PARTNER_TABS} title="Partner Panel Management" text="The Partner Hub and the two partner pages. The top menu and footer are edited in Landing Page Management." />
}
