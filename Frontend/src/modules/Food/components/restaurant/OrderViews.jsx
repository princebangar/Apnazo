import { useEffect } from "react"
import { createPortal } from "react-dom"
import { Download, MapPin, StickyNote, X } from "lucide-react"
import { cx, PdBadge, PdButton, timeAgo } from "./ui/PartnerUi"

const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** The server's status -> what the partner calls it, its colour, and how far along the order is. */
const STATUS = {
  created: ["New", "info", 0],
  confirmed: ["Accepted", "info", 0],
  preparing: ["Preparing", "warning", 1],
  ready_for_pickup: ["Ready", "brand", 2],
  ready: ["Ready", "brand", 2],
  picked_up: ["On the way", "brand", 3],
  out_for_delivery: ["On the way", "brand", 3],
  delivered: ["Delivered", "success", 4],
  cancelled_by_restaurant: ["Rejected by you", "danger"],
  cancelled_by_user: ["Cancelled by customer", "danger"],
  cancelled_by_admin: ["Cancelled by Apnazo", "danger"],
}
const STEPS = ["Accepted", "Preparing", "Ready", "On the way", "Delivered"]
const statusOf = (raw = {}) => {
  const key = String(raw.orderStatus || raw.status || "").toLowerCase()
  return STATUS[key] || [key.replace(/_/g, " ") || "Unknown", key.includes("cancel") || key.includes("reject") ? "danger" : "neutral"]
}
const payLabel = (raw = {}) => {
  const m = String(raw.payment?.method || raw.paymentMethod || "").toLowerCase()
  return !m ? "" : ["cash", "cod"].includes(m) ? "Cash" : m === "wallet" ? "Wallet" : "Online"
}

/** Order history as a table (desktop). `orders` are the rows AllOrdersPage already filtered. */
export function OrdersTable({ orders, onOpen, onInvoice }) {
  const head = "whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-ink-3"
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-panel">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-surface-2">
            {["Order", "Placed", "Customer", "Items", "Status", "Payment"].map((h) => <th key={h} className={head}>{h}</th>)}
            <th className={cx(head, "text-right")}>Total</th><th className={head}><span className="sr-only">Invoice</span></th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => {
            const [label, tone] = statusOf(o.rawOrder)
            return (
              <tr key={o.mongoId || o.id} onClick={() => onOpen(o)} className="cursor-pointer border-b border-line text-ink-2 last:border-0 hover:bg-surface-2">
                <td className="whitespace-nowrap px-4 py-3">
                  <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(o) }} className="text-[13px] font-semibold tabular-nums text-ink hover:underline">{o.id}</button>
                </td>
                <td className="whitespace-nowrap px-4 py-3">{o.date}, {o.time}</td>
                <td className="px-4 py-3 text-ink">{o.customer}</td>
                <td className="max-w-xs px-4 py-3"><span className="line-clamp-1">{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</span></td>
                <td className="px-4 py-3"><PdBadge tone={tone}>{label}</PdBadge></td>
                <td className="px-4 py-3">{payLabel(o.rawOrder)}</td>
                <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">{money(o.totalPrice)}</td>
                <td className="px-2 py-3 text-right">
                  <button type="button" onClick={(e) => onInvoice(o, e)} aria-label={`Download invoice of ${o.id}`} className="rounded-lg p-2 text-ink-3 hover:bg-surface-3 hover:text-ink"><Download className="size-4" /></button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** One order from the history, in a panel at the right. Read only: orders are handled on Live orders. */
export function OrderDrawer({ order, onClose, onInvoice }) {
  useEffect(() => {
    if (!order) return undefined
    const onKey = (e) => { if (e.key === "Escape") onClose() }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [order, onClose])
  if (!order) return null

  const raw = order.rawOrder || {}
  const [label, tone, step] = statusOf(raw)
  const p = raw.pricing || {}
  const reason = raw.cancellationReason || raw.rejectionReason
  const note = raw.note || raw.customerNote || raw.instructions
  const lines = [["Item total", p.subtotal], ["Packaging", p.packagingFee ?? p.packaging], ["Taxes", p.tax], ["Delivery fee", p.deliveryFee], ["Platform fee", p.platformFee], ["Discount", p.discount ? -p.discount : 0]].filter(([, v]) => Number(v))

  return createPortal(
    <div className="pd-font fixed inset-0 z-[80] flex justify-end">
      <div className="absolute inset-0 bg-black/35" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={`Order ${order.id}`} className="pd-in relative flex h-full w-full max-w-xl flex-col border-l border-line bg-surface text-ink shadow-pop">
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold">Order {order.id}</h2>
            <p className="mt-0.5 text-[13px] text-ink-3">{order.date}, {order.time} · {timeAgo(order.createdAt)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-ink-3 hover:bg-surface-3 hover:text-ink"><X className="size-5" /></button>
        </div>
        <div data-lenis-prevent className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5">
          <div className="flex flex-wrap gap-2"><PdBadge tone={tone}>{label}</PdBadge>{payLabel(raw) && <PdBadge>{payLabel(raw)}</PdBadge>}</div>
          {step !== undefined && (
            <ol className="grid grid-cols-5 gap-1.5">
              {STEPS.map((s, i) => (
                <li key={s} className="text-center">
                  <div className={cx("h-1.5 rounded-full", i <= step ? "bg-brand" : "bg-surface-3")} />
                  <p className={cx("mt-1.5 text-[11px]", i <= step ? "font-medium text-ink" : "text-ink-3")}>{s}</p>
                </li>
              ))}
            </ol>
          )}
          {reason && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">Reason: {reason}</p>}
          <section className="overflow-hidden rounded-xl border border-line">
            <ul className="divide-y divide-line">
              {order.items.map((i, k) => (
                <li key={k} className="flex justify-between gap-3 px-4 py-3 text-sm"><span><span className="font-semibold">{i.quantity} ×</span> {i.name}</span><span className="tabular-nums text-ink-2">{money(i.price * i.quantity)}</span></li>
              ))}
            </ul>
            <dl className="space-y-1.5 border-t border-line bg-surface-2 px-4 py-3 text-[13px]">
              {lines.map(([k, v]) => <div key={k} className="flex justify-between text-ink-2"><dt>{k}</dt><dd className="tabular-nums">{v < 0 ? `−${money(-v)}` : money(v)}</dd></div>)}
              <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Customer total</dt><dd className="tabular-nums">{money(order.totalPrice)}</dd></div>
            </dl>
          </section>
          {note && <p className="flex gap-2.5 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning"><StickyNote className="mt-0.5 size-4 shrink-0" />{String(note)}</p>}
          <section className="rounded-xl border border-line p-4">
            <p className="text-xs text-ink-3">Customer</p>
            <p className="mt-1 text-sm font-semibold">{order.customer}</p>
            {order.address && <p className="mt-1 flex items-start gap-1.5 text-[13px] text-ink-2"><MapPin className="mt-0.5 size-3.5 shrink-0" />{order.address}</p>}
          </section>
        </div>
        <div className="flex justify-end border-t border-line bg-surface-2 px-5 py-3.5"><PdButton variant="secondary" icon={Download} onClick={(e) => onInvoice(order, e)}>Invoice</PdButton></div>
      </aside>
    </div>,
    document.body,
  )
}
