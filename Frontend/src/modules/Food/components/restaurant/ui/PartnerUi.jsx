import { useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import clsx from "clsx"
import { Inbox, Loader2, Store } from "lucide-react"

/** Building blocks of the partner panel. Colours come from shared/styles/partner-ui.css. */

export const cx = clsx

const BTN = {
  primary: "bg-brand text-on-brand hover:bg-brand-hover shadow-[0_8px_18px_-10px_rgba(239,95,18,0.8)]",
  secondary: "border border-line bg-surface text-ink shadow-sm hover:border-line-strong hover:bg-surface-2",
  soft: "bg-brand-soft text-brand-text hover:brightness-95",
}
export function PdButton({ variant = "primary", size = "md", icon: Icon, loading = false, className, children, ...rest }) {
  return (
    <button
      type="button"
      disabled={loading}
      className={cx(
        "inline-flex select-none items-center justify-center whitespace-nowrap rounded-xl font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-50",
        size === "sm" ? "h-8 gap-1.5 px-3 text-[13px]" : "h-10 gap-2 px-4 text-sm",
        BTN[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon ? <Icon className="size-4" /> : null}
      {children}
    </button>
  )
}

export function PdCard({ className, padded = true, children }) {
  return <section className={cx("rounded-[20px] border border-line bg-surface shadow-panel", padded && "p-5", className)}>{children}</section>
}

export function PdCardHeader({ title, subtitle, icon: Icon, action, className }) {
  return (
    <div className={cx("mb-4 flex items-start justify-between gap-3", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-text"><Icon className="size-[18px]" /></span>}
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

export const PdLink = ({ to, children }) => <Link to={to} className="shrink-0 text-[13px] font-medium text-brand-text hover:underline">{children}</Link>

const TONE = {
  brand: "bg-brand-soft text-brand-text",
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-surface-3 text-ink-2",
}
export function PdBadge({ tone = "neutral", children, className }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", TONE[tone], className)}>
      <span className="size-1.5 rounded-full bg-current" />{children}
    </span>
  )
}

/** One figure. `delta` is a percentage against the figure before it; leave it out when there is nothing to compare with. */
export function PdStat({ label, value, icon: Icon, tone = "brand", delta, sub }) {
  return (
    <PdCard className="p-4 transition-shadow hover:shadow-pop sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-semibold text-ink-3">{label}</p>
        <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-xl", TONE[tone])}><Icon className="size-[18px]" /></span>
      </div>
      <p className="pd-display mt-2 truncate text-[26px] font-extrabold tabular-nums text-ink">{value}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
        {Number.isFinite(delta) && <span className={cx("font-semibold tabular-nums", delta >= 0 ? "text-success" : "text-danger")}>{delta >= 0 ? "+" : ""}{delta}%</span>}
        {sub && <span className="truncate">{sub}</span>}
      </div>
    </PdCard>
  )
}

const BAR = { brand: "bg-brand", warning: "bg-warning", danger: "bg-danger", success: "bg-success" }
export function PdProgress({ value = 0, tone = "brand" }) {
  return <div className="h-1.5 overflow-hidden rounded-full bg-surface-3"><div className={cx("h-full rounded-full transition-[width] duration-500", BAR[tone])} style={{ width: `${Math.min(100, Math.max(0, Number(value) || 0))}%` }} /></div>
}

export function PdEmpty({ icon: Icon = Inbox, title, children, className }) {
  return (
    <div className={cx("flex flex-col items-center px-6 py-10 text-center", className)}>
      <span className="mb-3 flex size-11 items-center justify-center rounded-xl bg-surface-3 text-ink-3"><Icon className="size-5" /></span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {children && <p className="mt-1 max-w-sm text-[13px] text-ink-3">{children}</p>}
    </div>
  )
}

export const PdSkeleton = ({ className }) => <div className={cx("animate-pulse rounded-2xl bg-surface-3", className)} />

/** A picture that falls back to a store icon when there is none or it does not load. */
export function PdAvatar({ src, name = "", size = 32, className = "rounded-lg" }) {
  const url = String((typeof src === "string" ? src : src?.url) || "").trim()
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [url])
  return (
    <span style={{ width: size, height: size }} className={cx("flex shrink-0 items-center justify-center overflow-hidden bg-brand-soft text-brand-text", className)}>
      {url && !failed ? <img src={url} alt={name} className="size-full object-cover" onError={() => setFailed(true)} /> : <Store style={{ width: size * 0.5, height: size * 0.5 }} />}
    </span>
  )
}

/** A button with a panel under it. Closes on a click outside, on Escape, and on anything marked `data-close`. */
export function PdMenu({ trigger, children, align = "right", width = "w-64" }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const outside = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const escape = (e) => { if (e.key === "Escape") setOpen(false) }
    document.addEventListener("mousedown", outside)
    document.addEventListener("keydown", escape)
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape) }
  }, [open])
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          className={cx("pd-in absolute top-full z-10 mt-2 overflow-hidden rounded-xl border border-line bg-surface shadow-pop", width, align === "right" ? "right-0" : "left-0")}
          onClick={(e) => { if (e.target.closest("[data-close]")) setOpen(false) }}
        >
          {children}
        </div>
      )}
    </div>
  )
}

export const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
export const timeAgo = (value) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000))
  if (!Number.isFinite(minutes)) return ""
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`
  return `${Math.round(minutes / 1440)} d ago`
}
export const isQcStore = () => {
  try { return localStorage.getItem("restaurant_vertical") === "qc" } catch { return false }
}
