// The form controls of the Website editor, drawn from siteSchema.js.
import { useEffect, useRef, useState } from "react"
import { ChevronDown, ChevronUp, GripVertical, ImagePlus, Loader2, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { uploadAPI } from "@food/api"
import { confirmDialog } from "@/core/components/confirm/confirmDialog"
import { ART, iconSrc, pic } from "@/modules/landing/services"
import { SITE_ICONS, SiteIcon } from "@/modules/landing/siteIcons"
import { SIZES, getAt, setAt } from "./siteSchema"

const inputCls = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900/10"
const ghostCls = "inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
const iconBtn = "grid h-8 w-8 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-30 disabled:hover:bg-transparent"
const LINKS_ID = "site-link-options"
const LINKS = ["/partner", "/restaurant-partner", "/delivery-partner", "/partner/login/store", "/food/restaurant/login", "/support", "/terms", "/privacy", "/#services", "/#how", "/#partners", "/#why", "/#faq"]

export const LinkOptions = () => <datalist id={LINKS_ID}>{LINKS.map((l) => <option key={l} value={l} />)}</datalist>

export function Switch({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? "bg-emerald-600" : "bg-neutral-300"}`}>
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : ""}`} />
    </button>
  )
}

function Labelled({ x, children }) {
  return (
    <div>
      <p className="text-sm font-medium text-neutral-800">{x.label}</p>
      <div className="mt-1">{children}</div>
      {x.hint && <p className="mt-1 text-xs text-neutral-500">{x.hint}</p>}
    </div>
  )
}

/** Uploads a picture; the server stores it as WebP. */
function UploadButton({ label, onUrl }) {
  const [busy, setBusy] = useState(false)
  const upload = async (file) => {
    if (!file) return
    setBusy(true)
    try {
      const res = await uploadAPI.uploadMedia(file, { folder: "platform/website" })
      const url = res?.data?.data?.url
      if (!url) throw new Error("Upload returned no link")
      onUrl(url)
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "Upload failed")
    } finally {
      setBusy(false)
    }
  }
  return (
    <label className={`${ghostCls} cursor-pointer`}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}{label}
      <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = "" }} />
    </label>
  )
}

/** A button that opens a small grid to pick from; a click outside or Escape closes it. */
function Picker({ button, children }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (e.type === "keydown" ? e.key === "Escape" : !ref.current?.contains(e.target)) setOpen(false) }
    document.addEventListener("pointerdown", away)
    document.addEventListener("keydown", away)
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", away) }
  }, [open])
  return (
    <div ref={ref}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={ghostCls}>{button}<ChevronDown className="h-4 w-4" /></button>
      {open && <div className="mt-2 rounded-lg border border-neutral-200 bg-white p-2 shadow-lg">{children(() => setOpen(false))}</div>}
    </div>
  )
}

function IconField({ value, onChange }) {
  const [find, setFind] = useState("")
  const names = Object.keys(SITE_ICONS).filter((n) => n.toLowerCase().includes(find.trim().toLowerCase()))
  return (
    <Picker button={<><SiteIcon name={value} size={18} />Change icon</>}>
      {(close) => (
        <>
          <input className={inputCls} placeholder="Search: car, home, wallet" value={find} onChange={(e) => setFind(e.target.value)} />
          <div className="mt-2 grid max-h-48 grid-cols-8 gap-1 overflow-y-auto">
            {names.map((n) => (
              <button key={n} type="button" title={n} aria-label={n} onClick={() => { onChange(n); close() }} className={`grid h-9 place-items-center rounded-md hover:bg-neutral-100 ${n === value ? "bg-emerald-100 text-emerald-800" : "text-neutral-700"}`}>
                <SiteIcon name={n} size={18} />
              </button>
            ))}
          </div>
          {names.length === 0 && <p className="p-2 text-xs text-neutral-500">No icon with this name.</p>}
        </>
      )}
    </Picker>
  )
}

function ArtField({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      <img src={iconSrc(value)} alt="" className="h-12 w-12 rounded-lg border border-neutral-200 bg-neutral-50 object-contain p-1" />
      <Picker button="Choose">
        {(close) => (
          <div className="grid grid-cols-6 gap-1">
            {ART.map((n) => (
              <button key={n} type="button" title={n.replaceAll("_", " ")} aria-label={n.replaceAll("_", " ")} onClick={() => { onChange(n); close() }} className={`rounded-md p-1.5 hover:bg-neutral-100 ${n === value ? "bg-emerald-100" : ""}`}>
                <img src={iconSrc(n)} alt="" className="h-9 w-9 object-contain" />
              </button>
            ))}
          </div>
        )}
      </Picker>
      <UploadButton label="Upload" onUrl={onChange} />
    </div>
  )
}

function ImageField({ value, onChange }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-16 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
        {value ? <img src={pic(value, 240)} alt="" className="h-full w-full object-cover" /> : <ImagePlus className="h-5 w-5 text-neutral-400" />}
      </div>
      <UploadButton label={value ? "Replace" : "Upload"} onUrl={onChange} />
      {value && <button type="button" className={iconBtn} aria-label="Remove picture" onClick={() => onChange("")}><Trash2 className="h-4 w-4" /></button>}
    </div>
  )
}

const move = (arr, from, to) => { const next = [...arr]; next.splice(to, 0, ...next.splice(from, 1)); return next }

/** The up, down and remove buttons of one entry. */
export function Order({ i, n, onMove, onRemove }) {
  return (
    <span className="flex shrink-0">
      <button type="button" className={iconBtn} aria-label="Move up" disabled={i === 0} onClick={() => onMove(i - 1)}><ChevronUp className="h-4 w-4" /></button>
      <button type="button" className={iconBtn} aria-label="Move down" disabled={i === n - 1} onClick={() => onMove(i + 1)}><ChevronDown className="h-4 w-4" /></button>
      {onRemove && <button type="button" className={`${iconBtn} hover:text-red-600`} aria-label="Remove" onClick={onRemove}><Trash2 className="h-4 w-4" /></button>}
    </span>
  )
}

function StringsField({ x, value, onChange, path }) {
  const items = value || []
  return (
    <div className="space-y-1.5">
      {items.map((s, i) => (
        <div key={i} className="flex items-center gap-1" data-at={[...path, i].join(".")} data-kind="text">
          <input className={inputCls} value={s} aria-label={`${x.label} ${i + 1}`} onChange={(e) => onChange(setAt(items, [i], e.target.value))} />
          <Order i={i} n={items.length} onMove={(to) => onChange(move(items, i, to))} onRemove={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
      {items.length < x.max && <button type="button" className={ghostCls} onClick={() => onChange([...items, ""])}><Plus className="h-4 w-4" />Add</button>}
    </div>
  )
}

const TAG = { Live: "bg-emerald-100 text-emerald-800", "Coming soon": "bg-amber-100 text-amber-800" }

function ListField({ x, value, onChange, path }) {
  const items = value || []
  const [open, setOpen] = useState(-1)
  const add = () => { onChange([...items, x.blank()]); setOpen(items.length) }
  const remove = async (i) => {
    if (!(await confirmDialog({ title: `Remove "${x.name(items[i]) || "this entry"}"?`, message: "It goes from the website when you save.", confirmText: "Yes, remove", tone: "danger", icon: "trash" }))) return
    onChange(items.filter((_, j) => j !== i))
    setOpen(-1)
  }
  return (
    <div>
      <p className="text-sm font-medium text-neutral-800">{x.label} <span className="font-normal text-neutral-500">({items.length})</span></p>
      {x.hint && <p className="text-xs text-neutral-500">{x.hint}</p>}
      <ul className="mt-1.5 divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
        {items.map((item, i) => {
          const tag = x.tag?.(item)
          return (
            <li key={item?.key || i} data-at={[...path, i].join(".")} data-kind="entry" data-name={x.name(item)}>
              <div className="flex items-center gap-1 pr-1">
                <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-neutral-900">
                  {item?.art !== undefined ? <img src={iconSrc(item.art)} alt="" className="h-6 w-6 object-contain" /> : <GripVertical className="h-4 w-4 text-neutral-300" />}
                  <span className="truncate">{x.name(item) || "No name"}</span>
                  {tag && <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${TAG[tag] || "bg-neutral-200 text-neutral-700"}`}>{tag}</span>}
                </button>
                {!x.fixed && <Order i={i} n={items.length} onMove={(to) => { onChange(move(items, i, to)); setOpen(open === i ? to : -1) }} onRemove={items.length > (x.min || 0) ? () => remove(i) : undefined} />}
              </div>
              {open === i && (
                <div className="border-t border-neutral-100 bg-neutral-50 p-3">
                  <Fields fields={x.fields} value={item} onChange={(next) => onChange(setAt(items, [i], next))} path={[...path, i]} />
                </div>
              )}
            </li>
          )
        })}
        {items.length === 0 && <li className="px-3 py-3 text-sm text-neutral-500">Nothing here yet.</li>}
      </ul>
      {!x.fixed && items.length < x.max && <button type="button" className={`${ghostCls} mt-2`} onClick={add}><Plus className="h-4 w-4" />Add</button>}
    </div>
  )
}

function Field({ x, value, onChange, path }) {
  if (x.type === "list") return <ListField x={x} value={value} onChange={onChange} path={path} />
  if (x.type === "toggle") {
    const stored = value === undefined ? Boolean(x.missing) : Boolean(value)
    return (
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-neutral-800">{x.label}</p>
          {x.hint && <p className="mt-0.5 text-xs text-neutral-500">{x.hint}</p>}
        </div>
        <Switch label={x.label} on={x.invert ? !stored : stored} onChange={(on) => onChange(x.invert ? !on : on)} />
      </div>
    )
  }
  if (x.type === "image" || x.type === "art") {
    const Control = x.type === "art" ? ArtField : ImageField
    return <Labelled x={{ ...x, hint: x.hint || (x.type === "art" ? SIZES.icon : x.size) }}><Control value={value} onChange={onChange} /></Labelled>
  }
  if (x.type === "icon") return <Labelled x={x}><IconField value={value} onChange={onChange} /></Labelled>
  if (x.type === "strings") return <Labelled x={x}><StringsField x={x} value={value} onChange={onChange} path={path} /></Labelled>
  return (
    <label className="block">
      <span className="text-sm font-medium text-neutral-800">{x.label}</span>
      <span className="mt-1 block">
        {x.type === "area" && <textarea rows={3} maxLength={2000} className={inputCls} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />}
        {x.type === "select" && <select className={inputCls} value={value ?? x.options[0][0]} onChange={(e) => onChange(e.target.value)}>{x.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
        {(x.type === "text" || x.type === "link") && <input className={inputCls} maxLength={x.type === "link" ? 500 : 200} list={x.type === "link" ? LINKS_ID : undefined} placeholder={x.type === "link" ? "/page or https://..." : undefined} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />}
      </span>
      {x.hint && <span className="mt-1 block text-xs text-neutral-500">{x.hint}</span>}
    </label>
  )
}

/** `path` is where `value` sits in the page's content. Each control carries its own path (data-at), so the preview can follow the one in use. */
export function Fields({ fields, value, onChange, path = [] }) {
  return (
    <div className="space-y-4">
      {fields.filter((x) => !x.when || x.when(value)).map((x) => (
        <div key={x.at.join(".")} data-at={[...path, ...x.at].join(".")} data-kind={x.type} data-seen={x.seen}>
          <Field x={x} value={getAt(value, x.at)} onChange={(v) => onChange(setAt(value, x.at, v))} path={[...path, ...x.at]} />
        </div>
      ))}
    </div>
  )
}
