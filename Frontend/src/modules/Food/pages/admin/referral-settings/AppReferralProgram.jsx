import { useCallback, useEffect, useRef, useState } from "react"
import { Loader2, Save, Users, Store, Bike, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { adminAPI } from "@food/api"

/*
 * What a referral pays (server: core/referrals/apps.js), by the app that was referred:
 *   customer  a new customer           paid on their first delivered order
 *   partner   a new restaurant / store paid after its first delivered order(s)
 *   rider     a new delivery partner   paid after their first delivery / deliveries
 * Who refers never changes the amount. One set for every module, edited in the Master panel only.
 */
const APPS = [
  { key: "customer", title: "Customer app", Icon: Users, who: "a new customer orders for the first time" },
  { key: "partner", title: "Partner app", Icon: Store, who: "a new restaurant or store", after: "Paid after how many delivered orders?" },
  { key: "rider", title: "Rider app", Icon: Bike, who: "a new delivery partner", after: "Paid after how many deliveries?" },
]
const inputCls = "w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
const digits = (v) => String(v ?? "").replace(/[^\d.]/g, "").replace(/^0+(\d)/, "$1")
const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
const toForm = (p) => Object.fromEntries(APPS.map(({ key }) => [key, Object.fromEntries(Object.entries(p[key]).map(([k, v]) => [k, String(v)]))]))
const whole = (v) => Math.floor(Number(v || 0))
const toBody = (f) => ({
  customer: { reward: Number(f.customer.reward || 0), friendReward: Number(f.customer.friendReward || 0), limit: whole(f.customer.limit) },
  ...Object.fromEntries(["partner", "rider"].map((k) => [k, { reward: Number(f[k].reward || 0), limit: whole(f[k].limit), orders: Math.min(100, Math.max(1, whole(f[k].orders))) }])),
})
const KIND_LABEL = { customer: "Customer", partner: "Restaurant / store", driver: "Delivery partner" }
const STATUS_CLS = { credited: "bg-green-50 text-green-700", pending: "bg-amber-50 text-amber-800", waiting: "bg-blue-50 text-blue-700", rejected: "bg-slate-100 text-slate-600" }
const JOINED = { customer: "Customer", RESTAURANT: "Restaurant", DELIVERY_PARTNER: "Delivery partner" }
const moduleName = (v) => (v === "quickCommerce" ? "Quick" : v === "food" ? "Food" : v || "")
const statusText = (l) => (l.status === "credited" ? "Paid" : l.status === "waiting" ? "Waiting for approval" : l.status === "pending" ? (l.app === "rider" ? "Waiting for first delivery" : "Waiting for first order") : "Not paid")
const day = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—")
// new customers and new partners come from two places on the server; the page shows them as one list
const fromCustomer = (l) => ({ ...l, app: "customer", joined: JOINED.customer, name: l.customerName, phone: l.customerPhone, referrerKind: l.kind, referrerVertical: l.vertical })
const fromJoin = (j) => ({
  ...j, app: j.role === "RESTAURANT" ? "partner" : "rider",
  joined: j.role === "RESTAURANT" && j.vertical === "quickCommerce" ? "Grocery store" : `${JOINED[j.role]}${j.role === "RESTAURANT" ? "" : ` · ${moduleName(j.vertical)}`}`,
})
const TABS = [{ key: "", label: "All" }, { key: "customer", label: "Customers" }, { key: "partner", label: "Restaurants / stores" }, { key: "rider", label: "Riders" }]
const REASON = {
  program_off: "invites of this kind are off", phone_already_rewarded: "this phone was rewarded before", not_first_account: "had an account on this phone before", reward_disabled: "reward is 0",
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
  const [app, setApp] = useState("")
  const [logsFailed, setLogsFailed] = useState(false)
  const lastAsk = useRef(0) // a slow answer for an older filter must not replace the newer one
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
    const ask = ++lastAsk.current
    setLogsLoading(true)
    const params = kind ? { kind } : {}
    try {
      const [customers, joins] = await Promise.all([
        !app || app === "customer" ? adminAPI.getReferralProgramLogs(params) : null,
        app !== "customer" ? adminAPI.getReferralProgramJoins(app ? { ...params, app } : params) : null,
      ])
      if (ask !== lastAsk.current) return
      const rows = [...(customers?.data?.data?.logs || []).map(fromCustomer), ...(joins?.data?.data?.joins || []).map(fromJoin)]
      setLogs(rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)))
      setLogsFailed(false)
    } catch {
      if (ask !== lastAsk.current) return
      setLogs([])
      setLogsFailed(true)
    }
    setLogsLoading(false)
  }, [kind, app])

  useEffect(() => { load() }, [load])
  useEffect(() => { loadLogs() }, [loadLogs])

  const set = (k, field, v) => setForm((f) => ({ ...f, [k]: { ...f[k], [field]: v } }))

  const save = async () => {
    setSaving(true)
    try {
      const d = (await adminAPI.saveReferralProgram(toBody(form)))?.data?.data
      const sent = toBody(form)
      const kept = APPS.every(({ key }) => Number(d.program[key].reward) === sent[key].reward && Number(d.program[key].limit) === sent[key].limit)
      setForm(toForm(d.program))
      setMaster(d.masterOverrides || {})
      if (!kept) toast.error("Saved, but a value in Master settings is used instead of yours")
      else toast.success("Referral amounts saved")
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
            <h2 className="text-xl font-bold text-slate-900">Which app was referred?</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">
              Everyone has one code, and it works for all three apps. If a customer brings a restaurant, the customer gets the Partner app amount once the restaurant&apos;s first order is delivered.
            </p>
          </div>
          <button type="button" onClick={save} disabled={!form || saving || loading} className="bg-accent-orange hover:bg-accent-orange/90 text-white rounded-lg px-4 py-2 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
          </button>
        </div>

        {loading || !form ? (
          <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-accent-orange" /></div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {APPS.map(({ key, title, Icon, who, after }) => {
              const f = form[key]
              const off = !(Number(f.reward) > 0 && Number(f.limit) > 0)
              const n = Math.max(1, whole(f.orders))
              return (
                <div key={key} className="border border-slate-200 rounded-xl p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-slate-900 inline-flex items-center gap-2"><Icon className="w-4 h-4 text-slate-500" /> {title}</h3>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${off ? "bg-slate-100 text-slate-600" : "bg-green-50 text-green-700"}`}>{off ? "Off" : `Pays ${rupees(f.reward)}`}</span>
                  </div>
                  <Field label="Whoever refers gets (₹)" value={f.reward} onChange={(v) => set(key, "reward", v)} placeholder="0 = off" hint={key === "customer" ? masterHint("reward") : ""} />
                  <Field label="Most rewarded referrals per person" value={f.limit} onChange={(v) => set(key, "limit", v.replace(/\D/g, ""))} placeholder="0 = off" hint={key === "customer" ? masterHint("limit") : ""} />
                  {key === "customer" ? (
                    <Field label="Welcome reward for the new customer (₹)" value={f.friendReward} onChange={(v) => set(key, "friendReward", v)} placeholder="0 = nothing" hint={masterHint("friendReward")} />
                  ) : (
                    <Field label={after} value={f.orders} onChange={(v) => set(key, "orders", v.replace(/\D/g, "").slice(0, 3))} placeholder="1 = the first one" />
                  )}
                  <p className="text-xs text-slate-500 mt-3">
                    {key === "customer"
                      ? "Paid when the new customer's first order is delivered, never on sign-up. The welcome reward is given when a customer referred them."
                      : `Paid when ${who} has completed ${n > 1 ? `${n} ${key === "rider" ? "deliveries" : "orders"}` : `the first ${key === "rider" ? "delivery" : "order"}`}. Approving them pays nothing.`}
                  </p>
                </div>
              )
            })}
          </div>
        )}

        <div className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="font-semibold text-slate-900">Who referred whom</h3>
              <p className="text-sm text-slate-500 mt-0.5">Every new customer, restaurant, store and rider who joined with a code.</p>
            </div>
            <div className="flex items-center gap-2">
              <select value={kind} onChange={(e) => setKind(e.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white" aria-label="Who invited">
                <option value="">Invited by anyone</option>
                <option value="customer">Invited by customers</option>
                <option value="partner">Invited by restaurants / stores</option>
                <option value="driver">Invited by riders</option>
              </select>
              <button type="button" onClick={loadLogs} className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Refresh invites">
                <RefreshCw className={`w-4 h-4 ${logsLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mb-3" role="tablist" aria-label="Who joined">
            {TABS.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={app === t.key} onClick={() => setApp(t.key)}
                className={`rounded-full px-3 py-1.5 text-sm border ${app === t.key ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
                {t.label}
              </button>
            ))}
          </div>
          {logsLoading && !logs.length ? (
            <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
          ) : logs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">{logsFailed ? "Could not load the list. Press refresh to try again." : "Nobody has joined with a code yet."}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200">
                    <th className="py-2 pr-3 font-medium">When</th>
                    <th className="py-2 pr-3 font-medium">Referred by</th>
                    <th className="py-2 pr-3 font-medium">Who joined</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Reward</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={`${l.app}-${l.id}`} className="border-b border-slate-100">
                      <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{day(l.createdAt)}</td>
                      <td className="py-2 pr-3">
                        <span className="block text-slate-900">{l.referrerName || l.code || "—"}</span>
                        <span className="block text-xs text-slate-500">{KIND_LABEL[l.referrerKind]}{l.referrerVertical ? ` · ${moduleName(l.referrerVertical)}` : ""}{l.code && l.referrerName ? ` · ${l.code}` : ""}</span>
                      </td>
                      <td className="py-2 pr-3"><span className="block text-slate-900">{l.name || "—"}</span><span className="block text-xs text-slate-500">{[l.joined, l.phone].filter(Boolean).join(" · ")}</span></td>
                      <td className="py-2 pr-3">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[l.status]}`}>{statusText(l)}</span>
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
