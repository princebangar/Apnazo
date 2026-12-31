import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, Loader2, Printer } from "lucide-react"
import { useNavigate, useParams } from "react-router-dom"
import { financeAPI } from "@food/api"
import { Card, buttonClass, dateTime, errorText, inr } from "./financeUi"

const Lines = ({ lines, total, totalLabel }) => (
  <dl className="text-sm">
    {lines.map((l) => (
      <div key={l.label} className="flex justify-between gap-4 py-1.5">
        <dt className="text-neutral-600">{l.label}{l.note ? <span className="text-neutral-400"> ({l.note})</span> : null}</dt>
        <dd className={`tabular-nums ${l.amount < 0 ? "text-red-700" : "text-neutral-900"}`}>{inr(l.amount)}</dd>
      </div>
    ))}
    <div className="mt-1 flex justify-between gap-4 border-t border-neutral-200 pt-2 font-semibold text-neutral-900"><dt>{totalLabel}</dt><dd className="tabular-nums">{inr(total)}</dd></div>
  </dl>
)
const Facts = ({ items }) => (
  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
    {items.filter(([, v]) => v !== "" && v !== null && v !== undefined).map(([k, v]) => <div key={k}><dt className="text-xs text-neutral-500">{k}</dt><dd className="break-words text-neutral-900">{v}</dd></div>)}
  </dl>
)
const PRINT_CSS = "@media screen{#order-print{display:none}}@media print{body>*:not(#order-print){display:none!important}html,body{height:auto!important;overflow:visible!important;background:#fff!important}}"
const words = (v) => String(v || "").replace(/_/g, " ")

/** Everything about one order's money: the customer's bill, the payment, how it was split, GST, TDS, refunds and every movement. */
export default function OrderMoney() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [d, setD] = useState(null)
  const [error, setError] = useState("")
  const page = useRef(null)
  // The admin layout scrolls inside itself, so printing it gives one screen with the sidebar: print a copy that stands alone.
  const print = () => {
    const box = document.createElement("div")
    box.id = "order-print"
    box.append(page.current.cloneNode(true))
    document.body.append(box)
    window.addEventListener("afterprint", () => box.remove(), { once: true })
    window.print()
  }
  const load = useCallback(async () => {
    setError("")
    try { setD((await financeAPI.order(id)).data.data) } catch (err) { setError(errorText(err, "Could not load this order")) }
  }, [id])
  useEffect(() => { load() }, [load])

  if (error) return <div className="p-10 text-center text-sm text-neutral-700">{error}<div><button type="button" onClick={load} className={`${buttonClass} mt-3`}>Try again</button></div></div>
  if (!d) return <div className="flex justify-center p-16"><Loader2 className="h-6 w-6 animate-spin text-neutral-400" /></div>
  return (
    <div ref={page} className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:p-6">
      <style>{PRINT_CSS}</style>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <button type="button" aria-label="Back" onClick={() => navigate(-1)} className={`${buttonClass} print:hidden`}><ArrowLeft className="h-4 w-4" /></button>
          <div>
            <h1 className="text-xl font-semibold text-neutral-900">{d.orderNumber}</h1>
            <p className="text-sm text-neutral-500">{d.billNo ? `Bill ${d.billNo}` : "No bill issued"} · {d.service} · {words(d.status)}</p>
          </div>
        </div>
        <button type="button" onClick={print} className={`${buttonClass} print:hidden`}><Printer className="h-4 w-4" /> Print</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Order">
          <Facts items={[["Ordered", dateTime(d.orderedAt)], ["Delivered", d.deliveredAt ? dateTime(d.deliveredAt) : ""], ["Bill date", d.billDate ? dateTime(d.billDate) : ""], ["Customer", d.customer.name], ["Delivery address", d.customer.address],
            ["Seller", d.seller.name], ["Seller address", d.seller.address], ["Seller GSTIN", d.seller.gstin || "Not given"], ["Seller PAN", d.seller.pan || "Not given"]]} />
        </Card>
        <Card title="Payment">
          <Facts items={[["Paid by", words(d.payment.method)], ["Status", words(d.payment.status)], ["Gateway payment ID", d.payment.gatewayPaymentId], ["Refunded", d.payment.refunded ? inr(d.payment.refunded) : ""], ["Refund status", d.payment.refunded ? words(d.payment.refundStatus) : ""], ["Refund ID", d.payment.refundId]]} />
          {d.cancellation ? (
            <div className="mt-4 border-t border-neutral-200 pt-3">
              <Facts items={[["Cancelled by", words(d.cancellation.by)], ["When", dateTime(d.cancellation.at)], ["Reason", d.cancellation.reason], ["Cancellation fee kept", inr(d.cancellation.fee)], ["Delivery fee kept", inr(d.cancellation.deliveryKept)], ["Paid to seller for the food", inr(d.cancellation.sellerCompensation)]]} />
            </div>
          ) : null}
        </Card>

        <Card title="What the customer was billed">
          <ul className="mb-3 space-y-1 border-b border-neutral-200 pb-3 text-sm">
            {d.items.map((i, n) => <li key={n} className="flex justify-between gap-4"><span className="text-neutral-700">{i.quantity} x {i.name}</span><span className="tabular-nums text-neutral-900">{inr(i.amount)}</span></li>)}
          </ul>
          <Lines lines={d.bill.lines} total={d.bill.total} totalLabel="Customer total" />
        </Card>
        <Card title="Who got the money">
          {d.split ? (
            <Lines lines={[{ label: "Seller", amount: d.split.sellerGot }, { label: "Rider", amount: d.split.riderGot }, { label: "GST Apnazo deposits", amount: d.split.gstHeld }, { label: "Apnazo", amount: d.split.platformProfit }]} total={d.split.total} totalLabel="Total" />
          ) : <p className="text-sm text-neutral-500">The money is split when the order is delivered and paid.</p>}
        </Card>

        {d.split ? <Card title="How the seller's amount is made"><Lines lines={d.sellerLines} total={d.split.sellerGot} totalLabel="Seller got" /></Card> : null}
        {d.split ? <Card title="How Apnazo's amount is made"><Lines lines={d.platformLines} total={d.platformProfit} totalLabel={d.platformProfit < 0 ? "Apnazo lost" : "Apnazo earned"} /></Card> : null}

        <Card title="GST">
          <Facts items={[["Taxable value (items and packaging)", inr(d.gst.taxableItems)], [`Item GST (${d.gst.itemGstRate}%)`, inr(d.gst.itemGst)], [`Platform fee GST (${d.gst.platformFeeGstRate}%)`, inr(d.gst.platformFeeGst)], ["CGST / SGST", `${inr(d.gst.cgst)} / ${inr(d.gst.sgst)}`], ["Apnazo deposits", inr(d.gst.apnazoGst)], ["Seller deposits", inr(d.gst.sellerGst)]]} />
        </Card>
        <Card title="TDS">
          {d.tds.length ? d.tds.map((t, n) => (
            <div key={n} className="mb-3 last:mb-0"><Facts items={[[t.kind === "return" ? "Returned sale" : "Sale without GST", inr(t.sale)], ["TDS", t.rate === null ? "-" : `${inr(t.tds)} (${t.rate}%)`], ["Rate used", t.reason], ["Status", t.state]]} /></div>
          )) : <p className="text-sm text-neutral-500">No TDS is recorded for this order.</p>}
          {d.returns.length ? <div className="mt-4 border-t border-neutral-200 pt-3 text-sm">{d.returns.map((r) => <p key={r.number} className="text-neutral-700">Return {r.number}: {words(r.status)}, {inr(r.refund)}</p>)}</div> : null}
        </Card>
      </div>

      <Card title="Every movement of money">
        {d.movements.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-neutral-600"><tr>{["When", "What", "From", "To"].map((h) => <th key={h} scope="col" className="px-2 py-2 text-left font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-neutral-100 align-top text-neutral-800">
                {d.movements.map((m, n) => (
                  <tr key={n}>
                    <td className="whitespace-nowrap px-2 py-2">{dateTime(m.at)}</td><td className="px-2 py-2">{m.event}</td>
                    {[m.from, m.to].map((side, s) => <td key={s} className="px-2 py-2">{side.map((x, k) => <div key={k} className="whitespace-nowrap">{x.account}: <span className="tabular-nums">{inr(x.amount)}</span></div>)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-neutral-500">No money has moved for this order yet.</p>}
      </Card>
    </div>
  )
}
