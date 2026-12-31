import { useCallback, useEffect, useState } from "react"
import { FileText, Loader2, Upload } from "lucide-react"
import { toast } from "sonner"
import { financeAPI } from "@food/api"
import { can, useAdminAccess } from "@food/utils/adminAccess"
import { Card, Page, PeriodBar, Pager, ReportState, ReportTable, Stats, Tabs, buttonClass, dateTime, errorText, fieldClass, inr, primaryClass, useReport } from "./financeUi"

const SELLER_COLS = [{ key: "seller", label: "Seller" }, { key: "pan", label: "PAN" }, { key: "service", label: "Service" }, { key: "payouts", label: "Payouts", kind: "number" }, { key: "grossSale", label: "Gross sale (without GST)", kind: "money" }, { key: "payout", label: "Payout before TDS", kind: "money" }, { key: "tds", label: "TDS deducted", kind: "money" }, { key: "net", label: "Paid to seller", kind: "money" }]
const WAIT_COLS = [{ key: "seller", label: "Seller" }, { key: "pan", label: "PAN" }, { key: "service", label: "Service" }, { key: "orders", label: "Orders", kind: "number" }, { key: "grossSale", label: "Gross sale (without GST)", kind: "money" }]
const DECL_COLS = [{ key: "seller", label: "Seller" }, { key: "pan", label: "PAN" }, { key: "service", label: "Service" }, { key: "fyLabel", label: "Year" }, { key: "sentAt", label: "Sent", kind: "date" }, { key: "by", label: "Sent by" }, { key: "status", label: "Status" }, { key: "actions", label: "" }]
const STATUS = { pending: "Waiting", approved: "Approved", rejected: "Turned down" }

function RateSettings() {
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { financeAPI.meta().then((r) => { const t = r.data.data.tds; setForm({ enabled: t.enabled, rate: String(t.rate), rateNoPan: String(t.rateNoPan) }) }).catch(() => toast.error("Could not load the TDS rates")) }, [])
  if (!form) return null
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await financeAPI.saveTds({ enabled: form.enabled, rate: Number(form.rate), rateNoPan: Number(form.rateNoPan) })
      toast.success("TDS settings saved")
    } catch (err) {
      toast.error(errorText(err, "Could not save"))
    } finally {
      setBusy(false)
    }
  }
  const field = (k, label) => <label className="text-xs text-neutral-600">{label}<input required type="number" min="0" max="100" step="0.01" className={`${fieldClass} mt-1 block w-36`} value={form[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></label>
  return (
    <Card title="TDS rates">
      <form onSubmit={save} className="flex flex-wrap items-end gap-4">
        <label className="flex h-10 items-center gap-2 text-sm text-neutral-800"><input type="checkbox" className="h-4 w-4" checked={form.enabled} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} /> Deduct TDS from seller payouts</label>
        {field("rate", "Rate with PAN (%)")}
        {field("rateNoPan", "Rate without PAN (%)")}
        <button type="submit" disabled={busy} className={primaryClass}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save</button>
      </form>
      <p className="mt-2 text-xs text-neutral-500">Worked out on the seller&apos;s gross sale: before commission, without GST. A new rate applies to withdrawals asked for from now on.</p>
    </Card>
  )
}

function UploadForSeller({ onDone }) {
  const [search, setSearch] = useState("")
  const [sellers, setSellers] = useState([])
  const [sellerId, setSellerId] = useState("")
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => financeAPI.sellers(search.trim()).then((r) => setSellers(r.data.data.sellers)).catch(() => setSellers([])), 300)
    return () => clearTimeout(t)
  }, [search])
  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await financeAPI.uploadDeclaration(sellerId, file)
      toast.success("Declaration saved and approved")
      setFile(null); setSellerId(""); e.target.reset()
      onDone()
    } catch (err) {
      toast.error(errorText(err, "Could not upload the declaration"))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card title="Upload a declaration a seller gave you">
      <form onSubmit={send} className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-neutral-600">Find seller<input className={`${fieldClass} mt-1 block w-52`} placeholder="Name or phone" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <label className="text-xs text-neutral-600">Seller
          <select required className={`${fieldClass} mt-1 block w-72`} value={sellerId} onChange={(e) => setSellerId(e.target.value)}>
            <option value="">Choose</option>
            {sellers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.service}{s.pan ? "" : ", no PAN"})</option>)}
          </select>
        </label>
        <label className="text-xs text-neutral-600">Document (photo or PDF)<input required type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1 block h-10 text-sm" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
        <button type="submit" disabled={busy || !file || !sellerId} className={primaryClass}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload</button>
      </form>
      <p className="mt-2 text-xs text-neutral-500">It is approved at once and covers this financial year for every outlet on the same PAN.</p>
    </Card>
  )
}

function Declarations({ canEdit }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState("")
  const [turningDown, setTurningDown] = useState(null)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState("")
  const load = useCallback(async () => {
    try { setError(""); setRows((await financeAPI.declarations()).data.data.rows) } catch (err) { setError(errorText(err, "Could not load the declarations")) }
  }, [])
  useEffect(() => { load() }, [load])
  const decide = async (id, body) => {
    setBusy(id)
    try {
      await financeAPI.decideDeclaration(id, body)
      toast.success(body.approve ? "Declaration approved" : "Declaration turned down")
      setTurningDown(null); setReason("")
    } catch (err) {
      toast.error(errorText(err, "Could not save the decision"))
    } finally {
      setBusy("")
      load()
    }
  }
  if (error) return <p className="p-6 text-center text-sm text-neutral-700">{error} <button type="button" onClick={load} className={`${buttonClass} ml-2`}>Try again</button></p>
  if (!rows) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-neutral-400" /></div>
  return (
    <div className="space-y-4">
      {canEdit ? <UploadForSeller onDone={load} /> : null}
      {turningDown ? (
        <Card title={`Turn down the declaration of ${turningDown.seller}`}>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); decide(turningDown.id, { approve: false, reason }) }}>
            <label className="min-w-[240px] flex-1 text-xs text-neutral-600">Reason (the seller sees this)<input required autoFocus maxLength={500} className={`${fieldClass} mt-1 block w-full`} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <button type="submit" disabled={busy === turningDown.id || !reason.trim()} className={primaryClass}>Turn down</button>
            <button type="button" className={buttonClass} onClick={() => setTurningDown(null)}>Cancel</button>
          </form>
        </Card>
      ) : null}
      <ReportTable columns={DECL_COLS} rows={rows} empty="No seller has sent a declaration yet."
        render={{
          by: (r) => (r.uploadedBy === "admin" ? "Admin" : "Seller"),
          status: (r) => <span>{STATUS[r.status]}{r.reason ? <span className="block max-w-[220px] whitespace-normal text-xs text-neutral-500">{r.reason}</span> : r.reviewedAt ? <span className="block text-xs text-neutral-500">{dateTime(r.reviewedAt)}</span> : null}</span>,
          actions: (r) => (
            <span className="flex justify-end gap-2">
              <a href={r.link} target="_blank" rel="noreferrer" className={buttonClass}><FileText className="h-4 w-4" /> Open</a>
              {canEdit && r.status === "pending" ? <button type="button" disabled={busy === r.id} className={primaryClass} onClick={() => decide(r.id, { approve: true })}>Approve</button> : null}
              {canEdit && r.status !== "rejected" ? <button type="button" disabled={busy === r.id} className={buttonClass} onClick={() => { setTurningDown(r); setReason("") }}>Turn down</button> : null}
            </span>
          ),
        }} />
    </div>
  )
}

/** TDS taken from seller payouts, what is still to come off, and the declarations of sellers who asked not to have it deducted. */
export default function TdsReport() {
  const canEdit = can(useAdminAccess(), "finance", "write")
  const [tab, setTab] = useState("payouts")
  const report = useReport("tds")
  return (
    <Page title="TDS report" text="TDS comes off a seller's withdrawal before it is paid. A seller with an approved declaration for the year has nothing deducted.">
      <Tabs value={tab} onChange={setTab} items={[["payouts", "Payouts"], ["sellers", "By seller"], ["waiting", "Not deducted yet"], ["declarations", "Declarations"], ...(canEdit ? [["rates", "Rates"]] : [])]} />
      {tab === "declarations" ? <Declarations canEdit={canEdit} /> : tab === "rates" ? <RateSettings /> : (
        <>
          <PeriodBar report={report} kind="tds" />
          <ReportState report={report}>
            {(d) => (
              <>
                <Stats items={[["TDS deducted", inr(d.totals.tdsDeducted), "On payouts already paid"], ["Gross sale covered", inr(d.totals.grossSale)], ["Paid to sellers", inr(d.totals.net), `Before TDS: ${inr(d.totals.payout)}`], ["TDS on waiting payouts", inr(d.totals.tdsWaiting)]]} />
                {tab === "payouts" ? <><ReportTable columns={d.columns} rows={d.rows} empty="No seller payouts in this period." /><Pager report={report} /></> : null}
                {tab === "sellers" ? <ReportTable columns={SELLER_COLS} rows={d.sellers} empty="No payouts were paid in this period." /> : null}
                {tab === "waiting" ? <><p className="text-xs text-neutral-500">Sales whose TDS will come off the seller&apos;s next withdrawal, whatever the dates above.</p><ReportTable columns={WAIT_COLS} rows={d.waiting} empty="Nothing is waiting." /></> : null}
              </>
            )}
          </ReportState>
        </>
      )}
    </Page>
  )
}
