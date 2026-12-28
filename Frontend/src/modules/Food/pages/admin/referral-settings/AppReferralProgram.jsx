import { useCallback, useEffect, useState } from "react"
import { Loader2, Save, Users, Store, Bike, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { Switch } from "@food/components/ui/switch"
import { adminAPI } from "@food/api"

/*
 * The app-wide referral program (server: core/referrals/program.js). ONE set of rules for the whole customer account: the same
 * code and the same rewards in Food, Quick and any module added later, so both panels show and edit the same values.
 *   customer  a customer invites a friend: paid on sign-up or on the friend's first delivered order (admin's choice)
 *   partner   a restaurant / store invites a customer: paid on that customer's first delivered order
 *   driver    a delivery partner invites a customer: paid on that customer's first delivered order
 */
const inputCls = "w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
const digits = (v) => String(v ?? "").replace(/[^\d.]/g, "").replace(/^0+(\d)/, "$1")
const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
const toForm = (p) => ({
  customer: { enabled: p.customer.enabled, reward: String(p.customer.reward), friendReward: String(p.customer.friendReward), limit: String(p.customer.limit), rewardOn: p.customer.rewardOn },
  partner: { enabled: p.partner.enabled, reward: String(p.partner.reward), limit: String(p.partner.limit) },
  driver: { enabled: p.driver.enabled, reward: String(p.driver.reward), limit: String(p.driver.limit) },
})
const toBody = (f) => ({
  customer: { enabled: f.customer.enabled, reward: Number(f.customer.reward || 0), friendReward: Number(f.customer.friendReward || 0), limit: Math.floor(Number(f.customer.limit || 0)), rewardOn: f.customer.rewardOn },
  partner: { enabled: f.partner.enabled, reward: Number(f.partner.reward || 0), limit: Math.floor(Number(f.partner.limit || 0)) },
  driver: { enabled: f.driver.enabled, reward: Number(f.driver.reward || 0), limit: Math.floor(Number(f.driver.limit || 0)) },
})
const KIND_LABEL = { customer: "Customer", partner: "Restaurant / store", driver: "Delivery partner" }
const STATUS_CLS = { credited: "bg-green-50 text-green-700", pending: "bg-amber-50 text-amber-800", rejected: "bg-slate-100 text-slate-600" }
const REASON = {
  program_off: "invites of this kind are off", phone_already_rewarded: "this phone was rewarded before", reward_disabled: "reward is 0",
  limit_disabled: "limit is 0", referrer_not_active: "inviter not active", limit_reached: "inviter reached the limit",
}

function Field({ label, value, onChange, placeholder, hint }) {
  return (
    <label className="block mt-3">
      <span className="block text-sm text-slate-600 mb-1">{label}</span>
      <input value={value} onChange={(e) => onChange(digits(e.target.value))} inputMode="decimal" className={inputCls} placeholder={placeholder} />
      {hint ? <span className="block text-xs text-amber-700 mt-1">{hint}</span> : null}
    </label>
  )
}

export default function AppReferralProgram() {
  const [form, setForm] = useState(null)
  const [master, setMaster] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [logs, setLogs] = useState([])
  const [kind, setKind] = useState("")
  const [logsLoading, setLogsLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = (await adminAPI.getReferralProgram())?.data?.data
      setForm(toForm(d.program))
      setMaster(d.masterOverrides || {})
    } catch {
      toast.error("Could not load the referral program")
    }
    setLoading(false)
  }, [])
  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    try {
      const d = (await adminAPI.getReferralProgramLogs(kind ? { kind } : {}))?.data?.data
      setLogs(d?.logs || [])
    } catch {
      setLogs([])
    }
    setLogsLoading(false)
  }, [kind])

  useEffect(() => { load() }, [load])
  useEffect(() => { loadLogs() }, [loadLogs])

  const set = (k, field, v) => setForm((f) => ({ ...f, [k]: { ...f[k], [field]: v } }))

  const save = async () => {
    setSaving(true)
    try {
      const d = (await adminAPI.saveReferralProgram(toBody(form)))?.data?.data
      setForm(toForm(d.program))
      setMaster(d.masterOverrides || {})
      toast.success("Referral program saved")
    } catch (e) {
      toast.error(e?.response?.data?.message || "Could not save the referral program")
    }
    setSaving(false)
  }

  const masterHint = (key) => (master?.[key] ? "A value set in Master settings is used instead of this one." : "")

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden mb-6">
      <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Refer & Earn for the whole app</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">
              One program for every module: a customer has one code, the same in Food, Quick and anything added later. Restaurants, stores and delivery partners can invite customers too; they are paid when that customer&apos;s first order is delivered.
            </p>
          </div>
          <button type="button" onClick={save} disabled={!form || saving || loading} className="bg-accent-orange hover:bg-accent-orange/90 text-white rounded-lg px-4 py-2 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save program
          </button>
        </div>

        {loading || !form ? (
          <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-accent-orange" /></div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="border border-slate-200 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900 inline-flex items-center gap-2"><Users className="w-4 h-4 text-slate-500" /> Customer invites a friend</h3>
                <Switch checked={form.customer.enabled} onCheckedChange={(v) => set("customer", "enabled", v)} aria-label="Customer invites on" />
              </div>
              <Field label="Reward for the inviter (₹)" value={form.customer.reward} onChange={(v) => set("customer", "reward", v)} placeholder="e.g. 50" hint={masterHint("reward")} />
              <Field label="Welcome reward for the friend (₹)" value={form.customer.friendReward} onChange={(v) => set("customer", "friendReward", v)} placeholder="0 = nothing" hint={masterHint("friendReward")} />
              <Field label="Most rewarded invites per customer" value={form.customer.limit} onChange={(v) => set("customer", "limit", v.replace(/\D/g, ""))} placeholder="e.g. 10" hint={masterHint("limit")} />
              <span className="block text-sm text-slate-600 mb-1 mt-3" id="cust-when">When are they paid?</span>
              <div role="radiogroup" aria-labelledby="cust-when" className="grid grid-cols-2 gap-2">
                {[{ v: "signup", t: "On sign-up", h: "When the friend joins" }, { v: "first_order", t: "On first order", h: "When their first order is delivered" }].map((o) => {
                  const on = form.customer.rewardOn === o.v
                  return (
                    <button key={o.v} type="button" role="radio" aria-checked={on} onClick={() => set("customer", "rewardOn", o.v)}
                      className={`text-left rounded-lg border px-3 py-2 transition-colors ${on ? "border-accent-orange bg-orange-50 ring-1 ring-accent-orange" : "border-slate-200 hover:border-slate-300"}`}>
                      <span className="block text-sm font-semibold text-slate-900">{o.t}</span>
                      <span className="block text-xs text-slate-500 mt-0.5">{o.h}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {[["partner", "Restaurant / store invites a customer", Store, "Most rewarded customers per restaurant / store"], ["driver", "Delivery partner invites a customer", Bike, "Most rewarded customers per delivery partner"]].map(([k, title, Icon, limitLabel]) => (
              <div key={k} className="border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900 inline-flex items-center gap-2"><Icon className="w-4 h-4 text-slate-500" /> {title}</h3>
                  <Switch checked={form[k].enabled} onCheckedChange={(v) => set(k, "enabled", v)} aria-label={`${title} on`} />
                </div>
                <Field label="Reward (₹)" value={form[k].reward} onChange={(v) => set(k, "reward", v)} placeholder="e.g. 25" />
                <Field label={limitLabel} value={form[k].limit} onChange={(v) => set(k, "limit", v.replace(/\D/g, ""))} placeholder="e.g. 100" />
                <p className="text-xs text-slate-500 mt-3">Paid into their earnings wallet when the customer&apos;s first order is delivered. Works for every module they work in.</p>
              </div>
            ))}
          </div>
        )}

        <div className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h3 className="font-semibold text-slate-900">Recent invites</h3>
            <div className="flex items-center gap-2">
              <select value={kind} onChange={(e) => setKind(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white" aria-label="Who invited">
                <option value="">Everyone</option>
                <option value="customer">Customers</option>
                <option value="partner">Restaurants / stores</option>
                <option value="driver">Delivery partners</option>
              </select>
              <button type="button" onClick={loadLogs} className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Refresh invites">
                <RefreshCw className={`w-4 h-4 ${logsLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
          {logsLoading && !logs.length ? (
            <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
          ) : logs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No invites yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200">
                    <th className="py-2 pr-3 font-medium">When</th>
                    <th className="py-2 pr-3 font-medium">Invited by</th>
                    <th className="py-2 pr-3 font-medium">New customer</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Reward</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100">
                      <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{new Date(l.createdAt).toLocaleDateString("en-IN")}</td>
                      <td className="py-2 pr-3">
                        <span className="block text-slate-900">{l.referrerName || l.code}</span>
                        <span className="block text-xs text-slate-500">{KIND_LABEL[l.kind]}{l.vertical ? ` · ${l.vertical === "quickCommerce" ? "Quick" : "Food"}` : ""}</span>
                      </td>
                      <td className="py-2 pr-3"><span className="block text-slate-900">{l.customerName || "—"}</span><span className="block text-xs text-slate-500">{l.customerPhone}</span></td>
                      <td className="py-2 pr-3">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[l.status]}`}>{l.status === "pending" ? "Waiting for first order" : l.status === "credited" ? "Paid" : "Not paid"}</span>
                        {l.reason ? <span className="block text-xs text-slate-500 mt-0.5">{REASON[l.reason] || l.reason}</span> : null}
                      </td>
                      <td className="py-2 text-right whitespace-nowrap">{l.status === "credited" ? rupees(l.rewardAmount) : "—"}{l.friendRewardAmount > 0 ? <span className="block text-xs text-slate-500">friend {rupees(l.friendRewardAmount)}</span> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
