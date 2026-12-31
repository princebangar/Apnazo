import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Download, Loader2, ChevronLeft, ChevronRight } from "lucide-react"
import { toast } from "sonner"
import { financeAPI } from "@food/api"

/**
 * What every finance page shares: the period and service filters, loading one report, the table drawn from the columns the server
 * names, and the Excel / CSV download. Server side: core/finance/finance.admin.routes.js.
 */
export const inr = (v) => `${Number(v) < 0 ? "-" : ""}₹${Math.abs(Number(v) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const IST = { timeZone: "Asia/Kolkata" }
export const dateTime = (v) => (v ? new Date(v).toLocaleString("en-IN", { ...IST, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-")
export const errorText = (err, fallback) => err?.response?.data?.message || fallback

/** Today in India, as YYYY-MM-DD. */
export const todayIst = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)
const shift = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10)
const fyStart = (day) => { const [y, m] = day.split("-").map(Number); return `${m >= 4 ? y : y - 1}-04-01` }

export const PRESETS = [
  { key: "today", label: "Today", range: (t) => ({ from: t, to: t }) },
  { key: "yesterday", label: "Yesterday", range: (t) => ({ from: shift(t, -1), to: shift(t, -1) }) },
  { key: "month", label: "This month", range: (t) => ({ from: `${t.slice(0, 8)}01`, to: t }) },
  { key: "lastMonth", label: "Last month", range: (t) => { const end = shift(`${t.slice(0, 8)}01`, -1); return { from: `${end.slice(0, 8)}01`, to: end } } },
  { key: "fy", label: "This financial year", range: (t) => ({ from: fyStart(t), to: t }) },
  { key: "lastFy", label: "Last financial year", range: (t) => { const end = shift(fyStart(t), -1); return { from: fyStart(end), to: end } } },
]
export const presetRange = (key) => PRESETS.find((p) => p.key === key).range(todayIst())

export const fieldClass = "h-10 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-900 outline-none focus:border-neutral-900"
export const buttonClass = "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50"
export const primaryClass = "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-900 px-4 text-sm font-medium text-white disabled:opacity-50"

export function Page({ title, text, actions, children }) {
  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">{title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-neutral-500">{text}</p>
        </div>
        {actions}
      </div>
      {children}
    </div>
  )
}
export const Card = ({ title, children, className = "" }) => (
  <section className={`rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 ${className}`}>
    {title ? <h2 className="mb-3 text-base font-semibold text-neutral-900">{title}</h2> : null}
    {children}
  </section>
)

/** One report with its filters. `extra` is anything else sent with it (search, by). */
export function useReport(kind, { preset = "month", extra } = {}) {
  const [filters, setFilters] = useState(() => ({ ...presetRange(preset), service: "all" }))
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const run = useRef(0)
  const extraKey = JSON.stringify(extra || {})
  const params = useMemo(() => ({ ...filters, ...JSON.parse(extraKey) }), [filters, extraKey])

  const load = useCallback(async () => {
    const mine = (run.current += 1)
    setLoading(true)
    setError("")
    try {
      const res = await financeAPI.report(kind, { ...params, page, limit: 50 })
      if (mine === run.current) setData(res?.data?.data || null)
    } catch (err) {
      if (mine === run.current) { setData(null); setError(errorText(err, "Could not load this report")) }
    } finally {
      if (mine === run.current) setLoading(false)
    }
  }, [kind, params, page])
  useEffect(() => { load() }, [load])

  return { data, error, loading, params, filters, page, setPage, reload: load, setFilters: (next) => { setPage(1); setFilters((f) => ({ ...f, ...next })) }, resetPage: () => setPage(1) }
}

const SERVICES = [["all", "Food + Grocery"], ["food", "Food"], ["qc", "Grocery"]]
export function PeriodBar({ report, kind, service = true, children }) {
  const { filters, setFilters } = report
  const active = PRESETS.find((p) => { const r = p.range(todayIst()); return r.from === filters.from && r.to === filters.to })?.key || "custom"
  return (
    <div className="flex flex-wrap items-end gap-2">
      <select aria-label="Period" className={fieldClass} value={active} onChange={(e) => e.target.value !== "custom" && setFilters(presetRange(e.target.value))}>
        {PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        <option value="custom" disabled>Custom dates</option>
      </select>
      <input aria-label="From" type="date" className={fieldClass} value={filters.from} max={filters.to} onChange={(e) => e.target.value && setFilters({ from: e.target.value })} />
      <span className="pb-2.5 text-sm text-neutral-500">to</span>
      <input aria-label="To" type="date" className={fieldClass} value={filters.to} min={filters.from} onChange={(e) => e.target.value && setFilters({ to: e.target.value })} />
      {service ? (
        <select aria-label="Service" className={fieldClass} value={filters.service} onChange={(e) => setFilters({ service: e.target.value })}>
          {SERVICES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      ) : null}
      {children}
      <div className="ml-auto flex gap-2">
        <DownloadButton kind={kind} params={report.params} format="xlsx" label="Excel" disabled={!report.data} />
        <DownloadButton kind={kind} params={report.params} format="csv" label="CSV" disabled={!report.data} />
      </div>
    </div>
  )
}

export function DownloadButton({ kind, params, format, label, disabled }) {
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    try {
      const res = await financeAPI.download(kind, params, format)
      const name = /filename="([^"]+)"/.exec(res.headers?.["content-disposition"] || "")?.[1] || `apnazo-${kind}-${params.from}-to-${params.to}.${format}`
      const url = URL.createObjectURL(res.data)
      const a = document.createElement("a")
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch {
      toast.error("Could not download the report")
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" onClick={go} disabled={busy || disabled} className={buttonClass}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {label}
    </button>
  )
}

/** items: [label, value, hint?] */
export const Stats = ({ items }) => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {items.map(([label, value, hint]) => (
      <div key={label} className="rounded-2xl border border-neutral-200 bg-white p-4">
        <p className="text-xs text-neutral-500">{label}</p>
        <p className="mt-1 text-lg font-semibold tabular-nums text-neutral-900 sm:text-xl">{value}</p>
        {hint ? <p className="mt-0.5 text-xs text-neutral-500">{hint}</p> : null}
      </div>
    ))}
  </div>
)

const show = (row, c) => {
  const v = row[c.key]
  if (c.kind === "money") return inr(v)
  if (c.kind === "date") return dateTime(v)
  return v === "" || v === null || v === undefined ? "-" : String(v)
}

/** columns: [{ key, label, kind }] as the server sends them. `render` may draw a cell itself: { key: (row) => node }. */
export function ReportTable({ columns, rows, empty = "Nothing in this period.", render = {}, onRow, rowKey }) {
  if (!rows?.length) return <p className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">{empty}</p>
  const right = (c) => c.kind === "money" || c.kind === "number"
  return (
    <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-neutral-50 text-xs text-neutral-600">
          <tr>{columns.map((c) => <th key={c.key} scope="col" className={`whitespace-nowrap px-3 py-2.5 font-medium ${right(c) ? "text-right" : "text-left"}`}>{c.label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-neutral-100 text-neutral-800">
          {rows.map((row, i) => (
            <tr key={rowKey ? rowKey(row, i) : `${row.id || row.key || ""}-${i}`} onClick={onRow ? () => onRow(row) : undefined} className={onRow ? "cursor-pointer hover:bg-neutral-50" : ""}>
              {columns.map((c) => (
                <td key={c.key} className={`whitespace-nowrap px-3 py-2.5 ${right(c) ? "text-right tabular-nums" : ""} ${c.kind === "money" && Number(row[c.key]) < 0 ? "text-red-700" : ""}`}>
                  {render[c.key] ? render[c.key](row) : show(row, c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Pager({ report }) {
  const { data, page, setPage } = report
  const pages = Math.max(1, Math.ceil((data?.total || 0) / (data?.limit || 50)))
  if (pages <= 1) return null
  return (
    <div className="flex items-center justify-end gap-2 text-sm text-neutral-600">
      <span>Page {page} of {pages} ({data.total} rows)</span>
      <button type="button" aria-label="Previous page" className={buttonClass} disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></button>
      <button type="button" aria-label="Next page" className={buttonClass} disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></button>
    </div>
  )
}

/** Loading, a failure with Try again, or the report. Keeps the old figures on screen (dimmed) while new ones load. */
export function ReportState({ report, children }) {
  if (report.error) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center">
        <p className="text-sm text-neutral-700">{report.error}</p>
        <button type="button" onClick={report.reload} className={`${buttonClass} mt-3`}>Try again</button>
      </div>
    )
  }
  if (!report.data) return <div className="flex justify-center p-12"><Loader2 className="h-6 w-6 animate-spin text-neutral-400" /></div>
  return <div className={`space-y-4 ${report.loading ? "opacity-60" : ""}`}>{children(report.data)}</div>
}

export const Tabs = ({ value, onChange, items }) => (
  <div role="tablist" className="flex flex-wrap gap-1 border-b border-neutral-200">
    {items.map(([k, label]) => (
      <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${value === k ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-800"}`}>
        {label}
      </button>
    ))}
  </div>
)
