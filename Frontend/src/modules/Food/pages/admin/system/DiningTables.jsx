import { useCallback, useEffect, useMemo, useState } from "react"
import { Loader2, Plus, Save, Trash2, RefreshCw, Armchair, CalendarDays } from "lucide-react"
import { toast } from "sonner"
import { Switch } from "@food/components/ui/switch"
import { adminAPI } from "@food/api"

/*
 * Dining > Tables & bookings. Per restaurant: the table-booking rules (on / off, party size, slot length, how long a booking
 * holds its table, how far ahead, the notice, auto-confirm) and the FLOOR: a grid the customer app and the restaurant app draw
 * the same way. Click an empty square to add a table there, click a table to edit it. Below, that restaurant's bookings.
 * Server: verticals/food/domains/dining (tableBooking.service.js).
 */
const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 bg-white"
const apiMessage = (e, fallback) => e?.response?.data?.message || fallback
const today = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)
const STATUS_CLS = {
  pending: "bg-amber-50 text-amber-800", confirmed: "bg-blue-50 text-blue-700", checked_in: "bg-violet-50 text-violet-700",
  completed: "bg-green-50 text-green-700", cancelled: "bg-slate-100 text-slate-600", rejected: "bg-slate-100 text-slate-600", no_show: "bg-red-50 text-red-700",
}
const nextLabel = (tables) => {
  let n = tables.length + 1
  const taken = new Set(tables.map((t) => t.label.toUpperCase()))
  while (taken.has(`T${n}`)) n += 1
  return `T${n}`
}

export default function DiningTables() {
  const [restaurants, setRestaurants] = useState([])
  const [rid, setRid] = useState("")
  const [floor, setFloor] = useState(null) // { settings, tables, cols, rows, restaurant }
  const [tables, setTables] = useState([])
  const [settings, setSettings] = useState(null)
  const [selected, setSelected] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState("")
  const [date, setDate] = useState(today())
  const [bookings, setBookings] = useState([])
  const [bLoading, setBLoading] = useState(false)

  useEffect(() => {
    adminAPI.getDiningRestaurants({ limit: 500 }).then((res) => {
      const list = (res?.data?.data?.restaurants || []).map((r) => ({ id: r._id || r.id, name: r.name || r.restaurantName, enabled: r.diningSettings?.isEnabled === true }))
      setRestaurants(list)
      if (list.length && !rid) setRid(String((list.find((r) => r.enabled) || list[0]).id))
    }).catch(() => toast.error("Could not load restaurants"))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const load = useCallback(async () => {
    if (!rid) return
    setLoading(true)
    try {
      const d = (await adminAPI.getDiningFloor(rid))?.data?.data
      setFloor(d)
      setTables(d.tables || [])
      setSettings(d.settings)
      setSelected(-1)
    } catch (e) {
      toast.error(apiMessage(e, "Could not load the floor"))
      setFloor(null)
    }
    setLoading(false)
  }, [rid])
  const loadBookings = useCallback(async () => {
    if (!rid) return
    setBLoading(true)
    try {
      const d = (await adminAPI.getDiningBookings({ restaurantId: rid, date }))?.data?.data
      setBookings(d?.bookings || [])
    } catch {
      setBookings([])
    }
    setBLoading(false)
  }, [rid, date])
  useEffect(() => { load() }, [load])
  useEffect(() => { loadBookings() }, [loadBookings])

  const cols = floor?.cols || 12
  const rows = floor?.rows || 16
  const at = useMemo(() => new Map(tables.map((t, i) => [`${t.x}:${t.y}`, i])), [tables])
  const seats = tables.filter((t) => t.isActive !== false).reduce((n, t) => n + Number(t.seats || 0), 0)

  const addAt = (x, y) => {
    setTables((list) => [...list, { label: nextLabel(list), seats: 2, area: list.at(-1)?.area || "", shape: "square", x, y, isActive: true }])
    setSelected(tables.length)
  }
  const edit = (k, v) => setTables((list) => list.map((t, i) => (i === selected ? { ...t, [k]: v } : t)))
  const remove = () => { setTables((list) => list.filter((_, i) => i !== selected)); setSelected(-1) }

  const saveFloor = async () => {
    if (tables.some((t) => !String(t.label).trim())) return toast.error("Every table needs a name")
    setSaving("floor")
    try {
      const body = { tables: tables.map((t) => ({ ...(t.id ? { id: t.id } : {}), label: String(t.label).trim(), seats: Number(t.seats), area: t.area || "", shape: t.shape || "square", x: t.x, y: t.y, isActive: t.isActive !== false })) }
      const d = (await adminAPI.saveDiningFloor(rid, body))?.data?.data
      setTables(d.tables)
      setSelected(-1)
      toast.success("Floor saved")
    } catch (e) {
      toast.error(apiMessage(e, "Could not save the floor"))
    }
    setSaving("")
  }
  const saveSettings = async () => {
    setSaving("settings")
    try {
      const { enabled, ...rest } = settings
      const d = (await adminAPI.saveDiningBookingSettings(rid, { ...rest, isEnabled: enabled }))?.data?.data
      setSettings(d.settings)
      setRestaurants((list) => list.map((r) => (String(r.id) === String(rid) ? { ...r, enabled: d.settings.enabled } : r)))
      toast.success("Booking rules saved")
    } catch (e) {
      toast.error(apiMessage(e, "Could not save the rules"))
    }
    setSaving("")
  }
  const setNum = (k) => (e) => setSettings((s) => ({ ...s, [k]: Number(String(e.target.value).replace(/\D/g, "")) || 0 }))
  const sel = selected >= 0 ? tables[selected] : null

  return (
    <div className="p-4 lg:p-6 bg-slate-50 min-h-screen space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-orange/80 to-accent-orange flex items-center justify-center"><Armchair className="w-6 h-6 text-white" /></div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Tables & bookings</h1>
              <p className="text-sm text-slate-600">Draw each restaurant&apos;s floor and set how table booking works. Booking is free; the bill is paid at the restaurant.</p>
            </div>
          </div>
          <select value={rid} onChange={(e) => setRid(e.target.value)} className="min-w-[240px] rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white" aria-label="Restaurant">
            {restaurants.length === 0 ? <option value="">No restaurants</option> : null}
            {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}{r.enabled ? "" : " (booking off)"}</option>)}
          </select>
        </div>
      </div>

      {loading && !floor ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-accent-orange" /></div>
      ) : !floor || !settings ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-600">Pick a restaurant to set up its tables.</div>
      ) : (
        <>
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">Booking rules</h2>
              <button type="button" onClick={saveSettings} disabled={saving === "settings"} className="inline-flex items-center gap-2 rounded-lg bg-accent-orange px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
                {saving === "settings" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save rules
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
              <div className="flex items-center gap-3 col-span-2 md:col-span-4">
                <Switch checked={settings.enabled} onCheckedChange={(v) => setSettings((s) => ({ ...s, enabled: v }))} aria-label="Table booking on" />
                <span className="text-sm text-slate-700">{settings.enabled ? "Customers can book tables here" : "Table booking is off for this restaurant"}</span>
              </div>
              <label className="block"><span className="block text-sm text-slate-600 mb-1">Most people per booking</span><input className={inputCls} inputMode="numeric" value={settings.maxGuests} onChange={setNum("maxGuests")} /></label>
              <label className="block"><span className="block text-sm text-slate-600 mb-1">Times every</span>
                <select className={inputCls} value={settings.slotMinutes} onChange={(e) => setSettings((s) => ({ ...s, slotMinutes: Number(e.target.value) }))}>
                  {[15, 30, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
                </select>
              </label>
              <label className="block"><span className="block text-sm text-slate-600 mb-1">A booking holds the table for (min)</span><input className={inputCls} inputMode="numeric" value={settings.durationMinutes} onChange={setNum("durationMinutes")} /></label>
              <label className="block"><span className="block text-sm text-slate-600 mb-1">Bookable days ahead</span><input className={inputCls} inputMode="numeric" value={settings.advanceDays} onChange={setNum("advanceDays")} /></label>
              <label className="block"><span className="block text-sm text-slate-600 mb-1">Notice before a booking (min)</span><input className={inputCls} inputMode="numeric" value={settings.minNoticeMinutes} onChange={setNum("minNoticeMinutes")} /></label>
              <div className="flex items-center gap-3 col-span-2 md:col-span-3">
                <Switch checked={settings.autoConfirm} onCheckedChange={(v) => setSettings((s) => ({ ...s, autoConfirm: v }))} aria-label="Confirm bookings at once" />
                <span className="text-sm text-slate-700">{settings.autoConfirm ? "Bookings are confirmed at once" : "The restaurant accepts each booking request"}</span>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-3">Booking times follow the restaurant&apos;s opening hours; a booking must end by closing time.</p>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Floor</h2>
                <p className="text-sm text-slate-500 mt-1">{tables.length} tables, {seats} seats. Click an empty square to add a table, click a table to change it.</p>
              </div>
              <button type="button" onClick={saveFloor} disabled={saving === "floor"} className="inline-flex items-center gap-2 rounded-lg bg-accent-orange px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
                {saving === "floor" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save floor
              </button>
            </div>
            <div className="mt-4 flex flex-col xl:flex-row gap-6">
              <div className="overflow-x-auto">
                <div className="grid gap-1 p-3 rounded-xl bg-slate-100" style={{ gridTemplateColumns: `repeat(${cols}, 44px)` }} role="grid" aria-label="Floor plan">
                  {Array.from({ length: rows * cols }, (_, k) => {
                    const x = k % cols
                    const y = Math.floor(k / cols)
                    const i = at.get(`${x}:${y}`)
                    const t = i === undefined ? null : tables[i]
                    if (!t) {
                      return <button key={k} type="button" onClick={() => addAt(x, y)} className="w-11 h-11 rounded-md border border-dashed border-slate-300 text-slate-300 hover:border-accent-orange hover:text-accent-orange flex items-center justify-center" aria-label={`Add a table at column ${x + 1}, row ${y + 1}`}><Plus className="w-3.5 h-3.5" /></button>
                    }
                    const on = i === selected
                    return (
                      <button key={k} type="button" onClick={() => setSelected(i)} aria-pressed={on} aria-label={`${t.label}, ${t.seats} seats`}
                        className={`w-11 h-11 flex flex-col items-center justify-center text-[10px] font-bold border-2 ${t.shape === "round" ? "rounded-full" : "rounded-md"} ${t.isActive === false ? "bg-slate-200 text-slate-500 border-slate-300" : "bg-white text-slate-800 border-accent-orange"} ${on ? "ring-2 ring-blue-600" : ""}`}>
                        <span>{t.label}</span><span className="font-medium text-slate-500">{t.seats}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="flex-1 min-w-[240px]">
                {sel ? (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <h3 className="font-semibold text-slate-900">Table {sel.label}</h3>
                    <label className="block"><span className="block text-sm text-slate-600 mb-1">Name</span><input className={inputCls} maxLength={12} value={sel.label} onChange={(e) => edit("label", e.target.value)} /></label>
                    <label className="block"><span className="block text-sm text-slate-600 mb-1">Seats</span><input className={inputCls} inputMode="numeric" value={sel.seats} onChange={(e) => edit("seats", Math.min(20, Number(e.target.value.replace(/\D/g, "")) || 1))} /></label>
                    <label className="block"><span className="block text-sm text-slate-600 mb-1">Area (optional)</span><input className={inputCls} maxLength={30} value={sel.area} onChange={(e) => edit("area", e.target.value)} placeholder="e.g. Indoor, Terrace" /></label>
                    <label className="block"><span className="block text-sm text-slate-600 mb-1">Shape</span>
                      <select className={inputCls} value={sel.shape} onChange={(e) => edit("shape", e.target.value)}>
                        <option value="square">Square</option><option value="round">Round</option><option value="rect">Long</option>
                      </select>
                    </label>
                    <div className="flex items-center gap-3">
                      <Switch checked={sel.isActive !== false} onCheckedChange={(v) => edit("isActive", v)} aria-label="Table bookable" />
                      <span className="text-sm text-slate-700">{sel.isActive !== false ? "Bookable" : "Off (shown greyed out)"}</span>
                    </div>
                    <button type="button" onClick={remove} className="inline-flex items-center gap-2 text-sm text-red-600 hover:underline"><Trash2 className="w-4 h-4" /> Remove table</button>
                    <p className="text-xs text-slate-500">Changes are kept when you press Save floor. A table with upcoming bookings cannot be removed: switch it off instead.</p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">No table selected.</div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h2 className="text-lg font-bold text-slate-900 inline-flex items-center gap-2"><CalendarDays className="w-5 h-5 text-slate-500" /> Bookings</h2>
              <div className="flex items-center gap-2">
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" aria-label="Day" />
                <button type="button" onClick={loadBookings} className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Refresh bookings"><RefreshCw className={`w-4 h-4 ${bLoading ? "animate-spin" : ""}`} /></button>
              </div>
            </div>
            {bLoading && !bookings.length ? (
              <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
            ) : bookings.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No bookings on this day.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-slate-500 border-b border-slate-200">
                    <th className="py-2 pr-3 font-medium">Time</th><th className="py-2 pr-3 font-medium">Booking</th><th className="py-2 pr-3 font-medium">Guest</th>
                    <th className="py-2 pr-3 font-medium">Table</th><th className="py-2 pr-3 font-medium">People</th><th className="py-2 font-medium">Status</th>
                  </tr></thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr key={b.id} className="border-b border-slate-100 align-top">
                        <td className="py-2 pr-3 font-medium text-slate-900">{b.slot}</td>
                        <td className="py-2 pr-3 text-slate-600">{b.bookingId}</td>
                        <td className="py-2 pr-3"><span className="block text-slate-900">{b.customerName || "—"}</span><span className="block text-xs text-slate-500">{b.customerPhone}</span>{b.specialRequest ? <span className="block text-xs text-slate-500 italic">{b.specialRequest}</span> : null}</td>
                        <td className="py-2 pr-3">{(b.tables || []).join(" + ")}</td>
                        <td className="py-2 pr-3">{b.guests}</td>
                        <td className="py-2"><span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[b.status] || ""}`}>{b.status.replace("_", " ")}</span>{b.reason ? <span className="block text-xs text-slate-500 mt-0.5">{b.reason}</span> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
