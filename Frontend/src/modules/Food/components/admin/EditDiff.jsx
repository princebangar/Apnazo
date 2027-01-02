import { useState } from "react"
import { ArrowRight, Eye, X } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@food/components/ui/dialog"

// A waiting change of something live, old next to new: the old value struck through in red, the new one in green.
// Food and Quick Commerce open the same screens, so every approval page of both shows its changes through this file.
// `edits` is [{ key, label, kind: 'text' | 'images', before, after }].

export function EditBadge({ noun = "item" }) {
  return (
    <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 whitespace-nowrap">
      Edit of a live {noun}
    </span>
  )
}

/** One short line for a table row: which details changed. The values are behind the eye button. */
export function ChangedFields({ edits, className = "" }) {
  const names = (Array.isArray(edits) ? edits : []).map((e) => e.label || e.key)
  if (names.length === 0) return null
  return <p className={`text-xs font-normal text-slate-500 whitespace-normal ${className}`}>Changed: {names.join(", ")}</p>
}

const isBlank = (v) => v === null || v === undefined || v === ""
const words = (v) => (isBlank(v) ? "(empty)" : String(v))
const urlsOf = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean)

function Old({ children }) {
  return <span className="break-words text-sm font-medium text-red-600 line-through decoration-red-400 decoration-2">{children}</span>
}

function New({ children }) {
  return <span className="break-words rounded bg-green-50 px-2 py-0.5 text-sm font-bold text-green-700">{children}</span>
}

function OldNew({ before, after }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Old>{words(before)}</Old>
      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-gray-400" />
      <New>{words(after)}</New>
    </div>
  )
}

const PHOTO = {
  old: { label: "OLD", tag: "bg-red-100 text-red-700", img: "border-red-200 opacity-50 grayscale" },
  new: { label: "NEW", tag: "bg-green-600 text-white", img: "border-green-500" },
  same: { label: "SAME", tag: "bg-slate-200 text-slate-600", img: "border-slate-200" },
}

function Photo({ src, tone }) {
  const t = PHOTO[tone]
  return (
    <a href={src} target="_blank" rel="noreferrer" title="Open the photo" className="relative block">
      <img src={src} alt={`${t.label.toLowerCase()} photo`} className={`h-24 w-24 rounded-lg border-2 object-cover ${t.img}`} />
      {tone === "old" && (
        <span className="absolute inset-0 flex items-center justify-center"><X className="h-10 w-10 text-red-600" strokeWidth={3} /></span>
      )}
      <span className={`absolute left-1 top-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${t.tag}`}>{t.label}</span>
    </a>
  )
}

function Photos({ before, after }) {
  const was = urlsOf(before)
  const now = urlsOf(after)
  const removed = was.filter((u) => !now.includes(u))
  const added = now.filter((u) => !was.includes(u))
  const same = now.filter((u) => was.includes(u))
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        {removed.map((u) => <Photo key={`old-${u}`} src={u} tone="old" />)}
        {removed.length > 0 && added.length > 0 && <ArrowRight className="h-5 w-5 shrink-0 text-gray-400" />}
        {added.map((u) => <Photo key={`new-${u}`} src={u} tone="new" />)}
        {same.map((u) => <Photo key={`same-${u}`} src={u} tone="same" />)}
      </div>
      {removed.length === 0 && added.length === 0 && same.length > 0 && <p className="text-xs text-slate-500">Same photos in a new order (shown in the new order).</p>}
      {now.length === 0 && <p className="text-xs text-slate-500">No photo after this change.</p>}
    </div>
  )
}

/** Opening hours come as one line for the whole week: only the days that differ are worth reading. */
function Hours({ before, after }) {
  const was = String(before || "").split(", ")
  const now = String(after || "").split(", ")
  if (was.length !== now.length) return <OldNew before={before} after={after} />
  return (
    <div className="space-y-1">
      {now.map((day, i) => (day === was[i] ? null : <OldNew key={day} before={was[i]} after={day} />))}
    </div>
  )
}

export function EditDiff({ edits }) {
  if (!Array.isArray(edits) || edits.length === 0) return null
  return (
    <div className="space-y-2 text-left whitespace-normal">
      {edits.map((e, i) => (
        <div key={e.key || i} className="rounded-lg border border-gray-200 bg-white p-3">
          <p className="mb-1 text-xs font-semibold text-gray-500">{e.label || e.key}</p>
          {e.kind === "images" ? (
            <Photos before={e.before} after={e.after} />
          ) : e.key === "outletTimings" ? (
            <Hours before={e.before} after={e.after} />
          ) : (
            <OldNew before={e.before} after={e.after} />
          )}
        </div>
      ))}
    </div>
  )
}

/**
 * The eye button of an approval row, with the popup it opens. `onApprove` / `onReject` are the row's own actions (left out = the popup only
 * shows the change, e.g. one already decided); the popup closes first, so a confirm or a reason box opens on a clear screen.
 */
export function ViewChanges({ title, subtitle = "", noun = "item", edits, onApprove, onReject, busy = false, compact = false, className = "" }) {
  const [open, setOpen] = useState(false)
  if (!Array.isArray(edits) || edits.length === 0) return null
  const then = (action) => () => { setOpen(false); action() }
  const waiting = Boolean(onApprove || onReject)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="See changes"
        aria-label={`See changes of ${title || noun}`}
        className={compact
          ? `rounded-lg p-2 text-blue-600 hover:bg-blue-50 ${className}`
          : `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 ${className}`}
      >
        <Eye className="h-4 w-4" />{compact ? null : " See changes"}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl border-none bg-white p-0 text-left shadow-2xl">
          <DialogHeader className="border-b border-gray-100 p-5 pr-12 text-left">
            <DialogTitle className="text-lg font-bold text-gray-900">{title || "Changes"}</DialogTitle>
            <DialogDescription className="text-sm text-gray-500">
              {subtitle ? `${subtitle}. ` : ""}
              {waiting ? `The ${noun} stays as it was until you approve.` : "What was changed."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-4 border-b border-gray-100 bg-slate-50 px-5 py-2 text-xs text-slate-600">
            <span><span className="font-medium text-red-600 line-through decoration-2">Old</span> = before</span>
            <span><span className="rounded bg-green-50 px-1.5 font-bold text-green-700">New</span> = after approval</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50/50 p-5"><EditDiff edits={edits} /></div>
          <DialogFooter className="flex flex-row justify-end gap-2 border-t border-gray-100 p-4">
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
            {onReject && <button type="button" disabled={busy} onClick={then(onReject)} className="rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Reject</button>}
            {onApprove && <button type="button" disabled={busy} onClick={then(onApprove)} className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">Approve changes</button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
