import { useCallback, useEffect, useState } from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { errText } from "../api"

/** Loads one thing for a page: { data, setData, loading, error, reload }. `fetcher` must be stable. */
export function useLoad(fetcher, failText) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const reload = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      setData(await fetcher())
    } catch (err) {
      setError(errText(err, failText))
    } finally {
      setLoading(false)
    }
  }, [fetcher, failText])

  useEffect(() => { reload() }, [reload])

  return { data, setData, loading, error, reload }
}

export function PageHeader({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 pb-2">
      <div className="flex min-w-0 flex-1 basis-full items-start gap-4 sm:basis-0">
        {Icon && <span className="dv-tile mt-0.5 h-11 w-11"><Icon className="h-5 w-5" /></span>}
        <div className="min-w-0">
          <h1 className="dv-display text-2xl font-extrabold text-[var(--dv-text)] lg:text-[28px] lg:leading-9">{title}</h1>
          {description && <p className="mt-1 max-w-[68ch] text-sm leading-6 text-[var(--dv-muted)]">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

export function RefreshButton({ loading, onClick, label = "Refresh" }) {
  return (
    <button type="button" onClick={onClick} disabled={loading} className="dv-btn">
      <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> {label}
    </button>
  )
}

export function Panel({ className = "", children }) {
  return <div className={`dv-panel p-5 ${className}`}>{children}</div>
}

/** On / off. `label` names it for screen readers; clicking a <label> around it works too. */
export function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className="dv-switch">
      <span className="dv-switch-knob" />
    </button>
  )
}

const TONES = { ok: "text-[var(--dv-ok)]", warn: "text-[var(--dv-warn)]", bad: "text-[var(--dv-bad)]", idle: "text-[var(--dv-muted)]" }

/** A dot and a word. `live` makes the dot pulse. */
export function Status({ tone = "idle", live, children, className = "" }) {
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-medium ${TONES[tone]} ${className}`}>
      <span className={`dv-dot ${live ? "dv-dot-live" : ""}`} aria-hidden="true" />{children}
    </span>
  )
}

/** The loading and error states of a page; renders `children()` only once there is data. */
export function LoadState({ data, loading, error, reload, children }) {
  if (data) {
    return (
      <>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {children()}
      </>
    )
  }
  if (loading) {
    return (
      <div role="status" aria-label="Loading" className="space-y-4">
        {[0, 1, 2].map((i) => (
          <Panel key={i} className="flex items-center gap-4">
            <span className="dv-skeleton h-10 w-10 shrink-0" />
            <span className="flex-1 space-y-2.5"><span className="dv-skeleton block h-3.5 w-1/3" /><span className="dv-skeleton block h-3 w-2/3" /></span>
          </Panel>
        ))}
      </div>
    )
  }
  return (
    <Panel className="flex flex-col items-start gap-4">
      <p role="alert" className="flex items-start gap-2 text-sm text-red-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</p>
      <RefreshButton onClick={reload} label="Try again" />
    </Panel>
  )
}
