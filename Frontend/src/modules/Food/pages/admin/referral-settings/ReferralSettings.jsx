import { useEffect, useState } from "react"
import { Save, Loader2, Gift } from "lucide-react"
import { Button } from "@food/components/ui/button"
import { adminAPI } from "@food/api"
import { toast } from "sonner"

const debugError = (...args) => {}

const NUMBER_KEYS = [
  "referralRewardUser", "referralRewardFriend", "referralRewardDelivery", "referralLimitUser",
  "referralLimitDelivery", "referralRewardRestaurant", "referralLimitRestaurant",
]
/** Server values -> form state. The rider rule defaults to the old behaviour (paid when the admin approves). */
const toForm = (s = {}) => ({
  ...Object.fromEntries(NUMBER_KEYS.map((k) => [k, s[k] ?? ""])),
  referralDeliveryRewardOn: s.referralDeliveryRewardOn === "delivery" ? "delivery" : "approval",
  referralDeliveriesRequired: String(s.referralDeliveriesRequired ?? 1),
})

const RIDER_RULES = [
  { value: "approval", title: "On registration", hint: "Paid when you approve the new rider" },
  { value: "delivery", title: "On first order", hint: "Paid when the new rider completes deliveries" },
]

export default function ReferralSettings() {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState(toForm())

  const fetchSettings = async () => {
    try {
      setLoading(true)
      const res = await adminAPI.getReferralSettings()
      const s = res?.data?.data?.referralSettings
      if (res?.data?.success && s) {
        setSettings(toForm(s))
      } else {
        setSettings(toForm())
      }
    } catch (e) {
      debugError("Error fetching referral settings:", e)
      toast.error("Failed to load referral settings")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSettings()
  }, [])

  const handleSave = async () => {
    try {
      setSaving(true)
      const body = {
        referralRewardUser: settings.referralRewardUser === "" ? 0 : Number(settings.referralRewardUser),
        referralRewardFriend: settings.referralRewardFriend === "" ? 0 : Number(settings.referralRewardFriend),
        referralRewardDelivery: settings.referralRewardDelivery === "" ? 0 : Number(settings.referralRewardDelivery),
        referralLimitUser: settings.referralLimitUser === "" ? 0 : Number(settings.referralLimitUser),
        referralLimitDelivery: settings.referralLimitDelivery === "" ? 0 : Number(settings.referralLimitDelivery),
        referralRewardRestaurant: settings.referralRewardRestaurant === "" ? 0 : Number(settings.referralRewardRestaurant),
        referralLimitRestaurant: settings.referralLimitRestaurant === "" ? 0 : Number(settings.referralLimitRestaurant),
        referralDeliveryRewardOn: settings.referralDeliveryRewardOn,
        referralDeliveriesRequired: Math.min(100, Math.max(1, Math.floor(Number(settings.referralDeliveriesRequired) || 1))),
        isActive: true,
      }
      const res = await adminAPI.createOrUpdateReferralSettings(body)
      if (res?.data?.success) {
        toast.success("Referral settings saved successfully")
        const saved = res?.data?.data?.referralSettings
        if (saved) {
          setSettings(toForm(saved))
        }
      } else {
        toast.error(res?.data?.message || "Failed to save referral settings")
      }
    } catch (e) {
      debugError("Error saving referral settings:", e)
      toast.error(e?.response?.data?.message || "Failed to save referral settings")
    } finally {
      setSaving(false)
    }
  }

  const onChange = (key) => (e) => {
    const v = String(e.target.value ?? "")
      .replace(/[^\d.]/g, "")
      .replace(/^0+(\d)/, "$1")
    setSettings((prev) => ({ ...prev, [key]: v }))
  }

  return (
    <div className="p-4 lg:p-6 bg-slate-50 min-h-screen">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-orange/80 to-accent-orange flex items-center justify-center">
            <Gift className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Referral Settings</h1>
        </div>
        <p className="text-sm text-slate-600">
          Configure referral reward amounts and maximum credits per referrer.
        </p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Configuration</h2>
              <p className="text-sm text-slate-500 mt-1">
                These values apply instantly to new referrals.
              </p>
            </div>
            <Button
              onClick={handleSave}
              disabled={saving || loading}
              className="bg-accent-orange hover:bg-accent-orange/90 text-white flex items-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Settings
                </>
              )}
            </Button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-accent-orange" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-4">
                <h3 className="font-semibold text-slate-900 mb-3">User Referral</h3>
                <label className="block text-sm text-slate-600 mb-1">Reward amount (₹)</label>
                <input
                  value={settings.referralRewardUser}
                  onChange={onChange("referralRewardUser")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 50"
                />
                <label className="block text-sm text-slate-600 mb-1 mt-3">Reward for the invited friend (₹)</label>
                <input
                  value={settings.referralRewardFriend}
                  onChange={onChange("referralRewardFriend")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 50 (0 = friend gets nothing)"
                />
                <label className="block text-sm text-slate-600 mb-1 mt-3">Max credits per referrer</label>
                <input
                  value={settings.referralLimitUser}
                  onChange={onChange("referralLimitUser")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 10"
                />
              </div>

              <div className="border border-slate-200 rounded-xl p-4">
                <h3 className="font-semibold text-slate-900 mb-3">Delivery Partner Referral</h3>
                <label className="block text-sm text-slate-600 mb-1">Reward amount (₹)</label>
                <input
                  value={settings.referralRewardDelivery}
                  onChange={onChange("referralRewardDelivery")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 2000"
                />
                <label className="block text-sm text-slate-600 mb-1 mt-3">Max credits per referrer</label>
                <input
                  value={settings.referralLimitDelivery}
                  onChange={onChange("referralLimitDelivery")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 5"
                />
                <span className="block text-sm text-slate-600 mb-1 mt-3" id="rider-reward-on">When is the referrer paid?</span>
                <div role="radiogroup" aria-labelledby="rider-reward-on" className="grid grid-cols-2 gap-2">
                  {RIDER_RULES.map((r) => {
                    const on = settings.referralDeliveryRewardOn === r.value
                    return (
                      <button
                        key={r.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setSettings((prev) => ({ ...prev, referralDeliveryRewardOn: r.value }))}
                        className={`text-left rounded-lg border px-3 py-2 transition-colors ${on ? "border-accent-orange bg-orange-50 ring-1 ring-accent-orange" : "border-slate-200 hover:border-slate-300"}`}
                      >
                        <span className="block text-sm font-semibold text-slate-900">{r.title}</span>
                        <span className="block text-xs text-slate-500 mt-0.5">{r.hint}</span>
                      </button>
                    )
                  })}
                </div>
                {settings.referralDeliveryRewardOn === "delivery" && (
                  <>
                    <label className="block text-sm text-slate-600 mb-1 mt-3">Deliveries the new rider must complete</label>
                    <input
                      value={settings.referralDeliveriesRequired}
                      onChange={(e) => setSettings((prev) => ({ ...prev, referralDeliveriesRequired: String(e.target.value ?? "").replace(/\D/g, "").slice(0, 3) }))}
                      inputMode="numeric"
                      className="w-full border border-slate-200 rounded-lg px-3 py-2"
                      placeholder="1 = first delivery"
                    />
                  </>
                )}
                <p className="text-xs text-slate-500 mt-2">
                  {settings.referralDeliveryRewardOn === "delivery"
                    ? `The referrer is paid after the new rider's ${Number(settings.referralDeliveriesRequired) > 1 ? `${settings.referralDeliveriesRequired} completed deliveries` : "first completed delivery"}. Riders already approved and still waiting are paid under the rule in force at that time.`
                    : "The referrer is paid as soon as you approve the new rider's application."}
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-4">
                <h3 className="font-semibold text-slate-900 mb-3">Restaurant Referral</h3>
                <label className="block text-sm text-slate-600 mb-1">Restaurant referral reward (₹)</label>
                <input
                  value={settings.referralRewardRestaurant}
                  onChange={onChange("referralRewardRestaurant")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 500"
                />
                <label className="block text-sm text-slate-600 mb-1 mt-3">Restaurant referral limit</label>
                <input
                  value={settings.referralLimitRestaurant}
                  onChange={onChange("referralLimitRestaurant")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 5 (0 = off)"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

