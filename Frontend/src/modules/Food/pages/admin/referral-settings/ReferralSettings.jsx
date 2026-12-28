import { useEffect, useState } from "react"
import { Save, Loader2, Gift } from "lucide-react"
import { Button } from "@food/components/ui/button"
import { adminAPI } from "@food/api"
import { toast } from "sonner"
import AppReferralProgram from "./AppReferralProgram"

const debugError = (...args) => {}

const NUMBER_KEYS = [
  "referralRewardUser", "referralRewardFriend", "referralRewardDelivery", "referralLimitUser",
  "referralLimitDelivery", "referralRewardRestaurant", "referralLimitRestaurant",
]
/** Server values -> form state. Nobody is paid on approval: the reward waits for the new partner's first orders. */
const toForm = (s = {}) => ({
  ...Object.fromEntries(NUMBER_KEYS.map((k) => [k, s[k] ?? ""])),
  referralDeliveriesRequired: String(s.referralDeliveriesRequired ?? 1),
  referralRestaurantOrdersRequired: String(s.referralRestaurantOrdersRequired ?? 1),
})

const orders = (v) => Math.min(100, Math.max(1, Math.floor(Number(v) || 1)))

/** How many delivered orders the new partner needs before whoever brought them is paid. */
function OrdersField({ id, label, value, onChange, hint }) {
  return (
    <>
      <label htmlFor={id} className="block text-sm text-slate-600 mb-1 mt-3">{label}</label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(String(e.target.value ?? "").replace(/\D/g, "").slice(0, 3))}
        inputMode="numeric"
        className="w-full border border-slate-200 rounded-lg px-3 py-2"
        placeholder="1 = first order"
      />
      <p className="text-xs text-slate-500 mt-2">{hint}</p>
    </>
  )
}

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
        referralDeliveriesRequired: orders(settings.referralDeliveriesRequired),
        referralRestaurantOrdersRequired: orders(settings.referralRestaurantOrdersRequired),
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
          Rewards for invites: customers, restaurants, stores and delivery partners bringing new customers (the whole app), and anyone bringing a new restaurant, store or delivery partner.
        </p>
      </div>

      <AppReferralProgram />

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">New partners joining</h2>
              <p className="text-sm text-slate-500 mt-1">
                Anyone can bring them with their own code: a customer, a restaurant, a store or a delivery partner. Whoever brings them is paid these amounts after the new partner's first order, never on approval. The Food and Quick panels each set the amounts for their own new partners.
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
              {/* Customer invites (the old "User Referral" card) moved to the app-wide program above; its old values are kept and sent back unchanged. */}
              <div className="border border-slate-200 rounded-xl p-4">
                <h3 className="font-semibold text-slate-900 mb-3">Someone brings a new delivery partner</h3>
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
                <OrdersField
                  id="ref-rider-orders"
                  label="Paid after how many deliveries of the new rider?"
                  value={settings.referralDeliveriesRequired}
                  onChange={(v) => setSettings((prev) => ({ ...prev, referralDeliveriesRequired: v }))}
                  hint={`Paid after the new rider's ${orders(settings.referralDeliveriesRequired) > 1 ? `first ${orders(settings.referralDeliveriesRequired)} completed deliveries` : "first completed delivery"}. Approving the rider pays nothing.`}
                />
              </div>

              <div className="border border-slate-200 rounded-xl p-4">
                <h3 className="font-semibold text-slate-900 mb-3">Someone brings a new restaurant / store</h3>
                <label className="block text-sm text-slate-600 mb-1">Reward amount (₹)</label>
                <input
                  value={settings.referralRewardRestaurant}
                  onChange={onChange("referralRewardRestaurant")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 500"
                />
                <label className="block text-sm text-slate-600 mb-1 mt-3">Max credits per referrer</label>
                <input
                  value={settings.referralLimitRestaurant}
                  onChange={onChange("referralLimitRestaurant")}
                  inputMode="numeric"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2"
                  placeholder="e.g. 5 (0 = off)"
                />
                <OrdersField
                  id="ref-shop-orders"
                  label="Paid after how many orders of the new restaurant / store?"
                  value={settings.referralRestaurantOrdersRequired}
                  onChange={(v) => setSettings((prev) => ({ ...prev, referralRestaurantOrdersRequired: v }))}
                  hint={`Paid after ${orders(settings.referralRestaurantOrdersRequired) > 1 ? `its first ${orders(settings.referralRestaurantOrdersRequired)} delivered orders` : "its first delivered order"}. Approving it pays nothing.`}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

