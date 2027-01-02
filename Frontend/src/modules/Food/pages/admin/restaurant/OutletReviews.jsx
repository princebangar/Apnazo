import { useCallback, useEffect, useMemo, useState } from "react"
import { useLocation } from "react-router-dom"
import { CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react"
import { toast } from "sonner"
import { Card } from "@food/components/ui/card"
import { adminAPI } from "@food/api"
import { confirmDialog } from "@/core/components/confirm/confirmDialog"
import { ChangedFields, ViewChanges } from "@food/components/admin/EditDiff"

/*
 * Outlet detail change requests from restaurants (name, address, photos...). The outlet keeps
 * running on the old details while a request waits; approving puts the new ones live, rejecting
 * keeps the old ones and tells the owner why.
 */

const STATUSES = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
]

const when = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""

export default function OutletReviews() {
  // The Quick Commerce panel shows the same page for its stores.
  const store = useLocation().pathname.startsWith("/admin/quick-commerce")
  const thing = store ? "store" : "outlet"
  const [status, setStatus] = useState("pending")
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [busyId, setBusyId] = useState("")
  const [rejecting, setRejecting] = useState(null)
  const [reason, setReason] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const res = await adminAPI.getOutletReviews(status)
      setRows(res?.data?.data?.reviews || [])
    } catch {
      toast.error("Could not load outlet reviews")
      setRows([])
      setFailed(true)
    }
    setLoading(false)
  }, [status])

  useEffect(() => {
    load()
  }, [load])

  const approve = async (row) => {
    if (busyId) return
    if (!await confirmDialog(`Put ${row.name}'s new ${thing} details live?`)) return
    setBusyId(row.id)
    try {
      await adminAPI.approveOutletReview(row.id)
      toast.success(`Approved ${row.name}'s ${thing} changes`)
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not approve")
    } finally {
      setBusyId("")
      await load()
    }
  }

  const reject = async (e) => {
    e.preventDefault()
    if (busyId) return
    if (reason.trim().length < 3) {
      toast.error(`Give a reason so the ${store ? "store" : "restaurant"} knows what to fix`)
      return
    }
    const row = rejecting
    setBusyId(row.id)
    try {
      await adminAPI.rejectOutletReview(row.id, reason.trim())
      toast.success(`Rejected ${row.name}'s change`)
      setRejecting(null)
      setReason("")
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not reject")
    } finally {
      setBusyId("")
      await load()
    }
  }

  const title = useMemo(() => STATUSES.find((s) => s.key === status)?.label || "", [status])

  return (
    <div className="space-y-4 p-4 lg:p-6 bg-slate-50 min-h-screen">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{store ? "Store changes" : "Outlet changes"}</h1>
          <p className="text-sm text-slate-500">
            Photos, address, hours and other details changed by {store ? "stores" : "restaurants"}. The old details stay live while a change waits.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label="Status">
            {STATUSES.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStatus(s.key)}
                aria-pressed={status === s.key}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${status === s.key ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={load} aria-label="Refresh" className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-blue-600" /></div>
      ) : failed ? (
        <Card className="border border-red-200 p-10 text-center text-sm text-red-700">
          Could not load the {thing} changes.{" "}
          <button type="button" onClick={load} className="font-semibold underline">Try again</button>
        </Card>
      ) : rows.length === 0 ? (
        <Card className="border border-slate-200 p-10 text-center text-sm text-slate-500">No {title.toLowerCase()} {thing} changes.</Card>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => {
            const fields = row.review?.fields || []
            // Rows already decided only know which fields changed, not their values: nothing to open.
            const edits = row.review?.status === "pending" ? fields : []
            return (
              <Card key={row.id} className="border border-slate-200 shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-slate-900">{row.name || "Unnamed restaurant"}</h2>
                      {row.outletStatus && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">{store ? "Store" : "Restaurant"} {row.outletStatus}</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[row.ownerName, row.ownerPhone].filter(Boolean).join(" · ")}
                      {row.review?.requestedAt ? ` · sent ${when(row.review.requestedAt)}` : ""}
                      {row.review?.reviewedAt ? ` · reviewed ${when(row.review.reviewedAt)}` : ""}
                    </p>
                    {row.review?.status === "rejected" && row.review?.rejectionReason && (
                      <p className="mt-1 text-xs text-red-700">Reason: {row.review.rejectionReason}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <ViewChanges
                      title={row.name}
                      subtitle={row.review?.requestedAt ? `Sent ${when(row.review.requestedAt)}` : ""}
                      noun={thing}
                      edits={edits}
                      busy={busyId === row.id}
                      onApprove={row.review?.status === "pending" ? () => approve(row) : undefined}
                      onReject={row.review?.status === "pending" ? () => { setRejecting(row); setReason("") } : undefined}
                    />
                  {row.review?.status === "pending" && (
                    <>
                      <button
                        type="button"
                        onClick={() => { setRejecting(row); setReason("") }}
                        disabled={busyId === row.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" /> Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => approve(row)}
                        disabled={busyId === row.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                      >
                        {busyId === row.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Approve
                      </button>
                    </>
                  )}
                  </div>
                </div>
                <div className="px-4 py-3"><ChangedFields edits={fields} className="text-sm" /></div>
              </Card>
            )
          })}
        </div>
      )}

      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="reject-title">
          <form onSubmit={reject} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h2 id="reject-title" className="text-base font-semibold text-slate-900">Reject {rejecting.name}'s change</h2>
            <p className="mt-1 text-sm text-slate-500">The restaurant sees this reason. The live details stay as they are.</p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              maxLength={500}
              autoFocus
              placeholder="e.g. Outlet photo is blurry, upload a clear one"
              className="mt-3 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setRejecting(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700">
                Cancel
              </button>
              <button type="submit" disabled={busyId === rejecting.id} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                Reject change
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
