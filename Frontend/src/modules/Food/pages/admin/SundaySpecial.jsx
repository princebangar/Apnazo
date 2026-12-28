import { useCallback, useEffect, useMemo, useState } from "react"
import { CalendarDays, Loader2, Pencil, Plus, RefreshCw, Search, Trash2, X, AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import { Card } from "@food/components/ui/card"
import { Switch } from "@food/components/ui/switch"
import { adminAPI } from "@food/api"
import { confirmDialog } from "@/core/components/confirm/confirmDialog"
import { adminPanelOf } from "@food/utils/adminPanel"

/*
 * Sunday Special (food) / Sunday Bazaar (quick commerce): the admin's section of dishes or products at a special price on
 * chosen days (India time). The admin picks each one, its discount, an optional unit cap per order, and WHO PAYS:
 *   platform   - the customer pays less and the platform makes the difference up to the restaurant at settlement
 *   restaurant - the dish is simply sold for less and the restaurant earns on the lower price
 * Rules live on the server (core/promotions/dayOffers.js); this page only edits them.
 */

const DAYS = [
  { d: 1, short: "Mon" }, { d: 2, short: "Tue" }, { d: 3, short: "Wed" }, { d: 4, short: "Thu" },
  { d: 5, short: "Fri" }, { d: 6, short: "Sat" }, { d: 0, short: "Sun" },
]
const money = (n) => (n == null ? "—" : `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`)
const apiMessage = (e, fallback) => e?.response?.data?.message || e?.response?.data?.error || fallback
const inputCls = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
const dateInput = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "")

/** The offer price the server will charge, worked out the same way (core/promotions/dayOffers.js offerUnitPrice). */
const previewPrice = (base, form) => {
  const b = Number(base)
  const v = Number(form.discountValue)
  if (!(b > 0) || !(v > 0)) return null
  let cut = form.discountType === "flat" ? v : (b * Math.min(v, 100)) / 100
  const cap = Number(form.maxDiscount)
  if (form.discountType !== "flat" && cap > 0) cut = Math.min(cut, cap)
  const price = Math.round((b - cut) * 100) / 100
  return price > 0 && price < b ? price : null
}

const EMPTY_FORM = { discountType: "percentage", discountValue: "", maxDiscount: "", fundedBy: "platform", maxQtyPerOrder: "", startDate: "", endDate: "", isActive: true }
const formOf = (o) => ({
  discountType: o.discountType, discountValue: String(o.discountValue ?? ""), maxDiscount: o.maxDiscount == null ? "" : String(o.maxDiscount),
  fundedBy: o.fundedBy, maxQtyPerOrder: o.maxQtyPerOrder == null ? "" : String(o.maxQtyPerOrder),
  startDate: dateInput(o.startDate), endDate: dateInput(o.endDate), isActive: o.isActive !== false,
})
const bodyOf = (f) => ({
  discountType: f.discountType,
  discountValue: Number(f.discountValue),
  maxDiscount: f.discountType === "percentage" && f.maxDiscount !== "" ? Number(f.maxDiscount) : null,
  fundedBy: f.fundedBy,
  maxQtyPerOrder: f.maxQtyPerOrder === "" ? null : Number(f.maxQtyPerOrder),
  startDate: f.startDate ? new Date(`${f.startDate}T00:00:00+05:30`).toISOString() : null,
  endDate: f.endDate ? new Date(`${f.endDate}T00:00:00+05:30`).toISOString() : null,
  isActive: f.isActive,
})
const PROBLEM = {
  item_missing: "This item was deleted: the offer sells nothing.",
  item_unlisted: "This item is not live right now (unapproved or switched off).",
  discount_too_big: "The discount takes the whole price: it is not applied.",
}

export default function SundaySpecial() {
  const isQC = adminPanelOf().vertical === "qc"
  const W = isQC
    ? { page: "Sunday Bazaar", item: "product", Item: "Product", items: "products", seller: "store", Seller: "Store" }
    : { page: "Sunday Special", item: "dish", Item: "Dish", items: "dishes", seller: "restaurant", Seller: "Restaurant" }

  const [section, setSection] = useState(null)
  const [sectionForm, setSectionForm] = useState(null)
  const [offers, setOffers] = useState([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [savingSection, setSavingSection] = useState(false)
  const [busyId, setBusyId] = useState("")
  // the add / edit panel: { mode: 'add' | 'edit', offer?, item?, form }
  const [editor, setEditor] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setFailed(false)
    try {
      const d = (await adminAPI.getDayDeals())?.data?.data || {}
      setSection(d.section || null)
      setSectionForm((cur) => cur || (d.section ? { title: d.section.title, description: d.section.description || "", days: d.section.days, isActive: d.section.isActive } : null))
      setOffers(d.offers || [])
    } catch {
      setFailed(true)
      toast.error(`Could not load the ${W.page}`)
    }
    setLoading(false)
  }, [W.page])

  useEffect(() => { load() }, [load])

  const sectionDirty = section && sectionForm && JSON.stringify({ t: sectionForm.title, d: sectionForm.description, days: [...sectionForm.days].sort(), a: sectionForm.isActive })
    !== JSON.stringify({ t: section.title, d: section.description || "", days: [...section.days].sort(), a: section.isActive })

  const toggleDay = (d) => setSectionForm((f) => {
    const has = f.days.includes(d)
    if (has && f.days.length === 1) return f // at least one day
    return { ...f, days: has ? f.days.filter((x) => x !== d) : [...f.days, d] }
  })

  const saveSection = async () => {
    if (!sectionForm.title.trim() || sectionForm.title.trim().length < 2) return toast.error("Give the section a title")
    setSavingSection(true)
    try {
      const d = (await adminAPI.saveDayDealSection({ title: sectionForm.title.trim(), description: sectionForm.description.trim(), days: sectionForm.days, isActive: sectionForm.isActive }))?.data?.data
      setSection(d.section)
      setSectionForm({ title: d.section.title, description: d.section.description || "", days: d.section.days, isActive: d.section.isActive })
      toast.success("Section saved")
    } catch (e) {
      toast.error(apiMessage(e, "Could not save the section"))
    }
    setSavingSection(false)
  }

  const setActive = async (o, isActive) => {
    setBusyId(o.id)
    try {
      const d = (await adminAPI.updateDayDeal(o.id, { isActive }))?.data?.data
      setOffers((list) => list.map((x) => (x.id === o.id ? d.offer : x)))
    } catch (e) {
      toast.error(apiMessage(e, "Could not change it"))
    }
    setBusyId("")
  }

  const remove = async (o) => {
    if (!(await confirmDialog(`Take "${o.itemName}" off the ${W.page}?`))) return
    setBusyId(o.id)
    try {
      await adminAPI.deleteDayDeal(o.id)
      setOffers((list) => list.filter((x) => x.id !== o.id))
      toast.success("Removed")
    } catch (e) {
      toast.error(apiMessage(e, "Could not remove it"))
    }
    setBusyId("")
  }

  const onSaved = (offer, mode) => {
    setOffers((list) => (mode === "add" ? [offer, ...list] : list.map((x) => (x.id === offer.id ? offer : x))))
    setEditor(null)
  }

  const runsOn = section ? `${section.daysLabel || ""}${section.isActive ? "" : " (switched off)"}` : ""
  const liveCount = offers.filter((o) => o.isActive && !o.problem).length

  return (
    <div className="p-4 lg:p-6 bg-slate-50 min-h-screen space-y-6">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-orange/80 to-accent-orange flex items-center justify-center">
              <CalendarDays className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{section?.title || W.page}</h1>
              <p className="text-sm text-slate-600 mt-0.5">
                Pick {W.items} and their discount for the days below (India time). Customers see a section in the app on those days and the price applies at checkout.
              </p>
            </div>
          </div>
          <button type="button" onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </Card>

      {loading && !section ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-accent-orange" /></div>
      ) : failed && !section ? (
        <Card className="p-10 text-center">
          <p className="text-slate-700 font-medium">Could not load the {W.page}.</p>
          <button type="button" onClick={load} className="mt-4 rounded-lg bg-accent-orange px-4 py-2 text-sm font-medium text-white">Try again</button>
        </Card>
      ) : (
        <>
          {/* the section */}
          <Card className="p-6">
            <h2 className="text-lg font-bold text-slate-900">Section</h2>
            <p className="text-sm text-slate-500 mt-1">Runs on: <span className="font-medium text-slate-700">{runsOn}</span></p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <label className="block">
                <span className="block text-sm text-slate-600 mb-1">Title customers see</span>
                <input className={inputCls} value={sectionForm.title} maxLength={60} onChange={(e) => setSectionForm((f) => ({ ...f, title: e.target.value }))} placeholder={W.page} />
              </label>
              <label className="block">
                <span className="block text-sm text-slate-600 mb-1">Short line under the title (optional)</span>
                <input className={inputCls} value={sectionForm.description} maxLength={200} onChange={(e) => setSectionForm((f) => ({ ...f, description: e.target.value }))} placeholder="e.g. Big savings on family favourites" />
              </label>
              <div className="md:col-span-2">
                <span className="block text-sm text-slate-600 mb-2" id="days-label">Days it runs</span>
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby="days-label">
                  {DAYS.map(({ d, short }) => {
                    const on = sectionForm.days.includes(d)
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleDay(d)}
                        className={`min-w-[56px] rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${on ? "border-accent-orange bg-orange-50 text-slate-900 ring-1 ring-accent-orange" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}
                      >
                        {short}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Switch checked={sectionForm.isActive} onCheckedChange={(v) => setSectionForm((f) => ({ ...f, isActive: v }))} aria-label="Section on" />
                <span className="text-sm text-slate-700">{sectionForm.isActive ? "On: shown and applied on its days" : "Off: hidden, no offer prices"}</span>
              </div>
              <div className="flex items-center justify-end">
                <button type="button" onClick={saveSection} disabled={!sectionDirty || savingSection} className="inline-flex items-center gap-2 rounded-lg bg-accent-orange px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                  {savingSection ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Save section
                </button>
              </div>
            </div>
          </Card>

          {/* the offers */}
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{W.Item}s on offer</h2>
                <p className="text-sm text-slate-500 mt-1">{offers.length} in total, {liveCount} ready to sell on the day.</p>
              </div>
              {!editor ? (
                <button type="button" onClick={() => setEditor({ mode: "add", form: EMPTY_FORM })} className="inline-flex items-center gap-2 rounded-lg bg-accent-orange px-4 py-2 text-sm font-medium text-white">
                  <Plus className="w-4 h-4" /> Add a {W.item}
                </button>
              ) : null}
            </div>

            {editor ? <OfferEditor W={W} editor={editor} onClose={() => setEditor(null)} onSaved={onSaved} /> : null}

            {offers.length === 0 && !editor ? (
              <div className="py-12 text-center">
                <p className="text-slate-700 font-medium">No {W.items} on the {section?.title || W.page} yet.</p>
                <p className="text-sm text-slate-500 mt-1">Add one to show the section to customers on its days.</p>
              </div>
            ) : offers.length ? (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-slate-500 border-b border-slate-200">
                      <th className="py-2 pr-3 font-medium">{W.Item}</th>
                      <th className="py-2 pr-3 font-medium">Price</th>
                      <th className="py-2 pr-3 font-medium">Offer</th>
                      <th className="py-2 pr-3 font-medium">Who pays</th>
                      <th className="py-2 pr-3 font-medium">Limits</th>
                      <th className="py-2 pr-3 font-medium">On</th>
                      <th className="py-2 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {offers.map((o) => (
                      <tr key={o.id} className="border-b border-slate-100 align-top">
                        <td className="py-3 pr-3">
                          <div className="flex items-start gap-3">
                            {o.image ? <img src={o.image} alt="" className="w-12 h-12 rounded-lg object-cover bg-slate-100" /> : <div className="w-12 h-12 rounded-lg bg-slate-100" />}
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900">{o.itemName}</p>
                              <p className="text-xs text-slate-500">{o.restaurantName}</p>
                              {o.problem ? (
                                <p className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700"><AlertTriangle className="w-3.5 h-3.5" />{PROBLEM[o.problem]}</p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <span className="text-slate-400 line-through mr-1">{money(o.price)}</span>
                          <span className="font-semibold text-slate-900">{money(o.offerPrice)}</span>
                          {o.hasSizes ? <p className="text-xs text-slate-500">cheapest size; every size gets it</p> : null}
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">{o.label}</td>
                        <td className="py-3 pr-3">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${o.fundedBy === "platform" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-800"}`}>
                            {o.fundedBy === "platform" ? "Platform" : W.Seller}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-600">
                          <p>{o.maxQtyPerOrder ? `${o.maxQtyPerOrder} per order` : "No unit limit"}</p>
                          {o.startDate || o.endDate ? <p>{o.startDate ? dateInput(o.startDate) : "…"} to {o.endDate ? dateInput(o.endDate) : "…"}</p> : null}
                        </td>
                        <td className="py-3 pr-3">
                          <Switch checked={o.isActive} disabled={busyId === o.id} onCheckedChange={(v) => setActive(o, v)} aria-label={`${o.itemName} on`} />
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <button type="button" onClick={() => setEditor({ mode: "edit", offer: o, form: formOf(o) })} disabled={busyId === o.id} className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 hover:bg-slate-100" aria-label={`Edit ${o.itemName}`}>
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => remove(o)} disabled={busyId === o.id} className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-red-600 hover:bg-red-50" aria-label={`Remove ${o.itemName}`}>
                            {busyId === o.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </Card>
        </>
      )}
    </div>
  )
}

/** Add (search, pick, set the discount) or edit one offer. */
function OfferEditor({ W, editor, onClose, onSaved }) {
  const [form, setForm] = useState(editor.form)
  const [item, setItem] = useState(editor.mode === "edit" ? { name: editor.offer.itemName, restaurantName: editor.offer.restaurantName, price: editor.offer.price, hasSizes: editor.offer.hasSizes } : null)
  const [search, setSearch] = useState("")
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  useEffect(() => {
    if (editor.mode !== "add" || item) return undefined
    const t = setTimeout(async () => {
      setSearching(true)
      try {
        const d = (await adminAPI.searchDayDealItems(search.trim() ? { search: search.trim() } : {}))?.data?.data
        setResults(d?.items || [])
      } catch {
        setResults([])
      }
      setSearching(false)
    }, 300)
    return () => clearTimeout(t)
  }, [search, item, editor.mode])

  const preview = useMemo(() => (item ? previewPrice(item.price, form) : null), [item, form])

  const save = async () => {
    const v = Number(form.discountValue)
    if (!(v > 0)) return toast.error("Enter the discount")
    if (form.discountType === "percentage" && v >= 100) return toast.error("A percentage must be less than 100")
    if (form.startDate && form.endDate && form.endDate <= form.startDate) return toast.error("The end date must be after the start date")
    if (preview === null) return toast.error(`This discount takes the whole price of the ${W.item}`)
    setSaving(true)
    try {
      const body = bodyOf(form)
      const res = editor.mode === "add" ? await adminAPI.createDayDeal({ itemId: item.id, ...body }) : await adminAPI.updateDayDeal(editor.offer.id, body)
      toast.success(editor.mode === "add" ? "Added" : "Saved")
      onSaved(res?.data?.data?.offer, editor.mode)
    } catch (e) {
      toast.error(apiMessage(e, "Could not save"))
    }
    setSaving(false)
  }

  return (
    <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">{editor.mode === "add" ? `Add a ${W.item}` : `Edit ${item?.name || ""}`}</h3>
        <button type="button" onClick={onClose} className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-white" aria-label="Close"><X className="w-4 h-4" /></button>
      </div>

      {!item ? (
        <div className="mt-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input className={`${inputCls} pl-9 bg-white`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search a ${W.item} or ${W.seller} name`} autoFocus />
          </div>
          <div className="mt-3 max-h-80 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {searching ? (
              <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>
            ) : results.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No live {W.items} found.</p>
            ) : results.map((r) => (
              <button key={r.id} type="button" disabled={r.onOffer} onClick={() => setItem(r)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed">
                {r.image ? <img src={r.image} alt="" className="w-10 h-10 rounded-lg object-cover bg-slate-100" /> : <div className="w-10 h-10 rounded-lg bg-slate-100" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 truncate">{r.name}</p>
                  <p className="text-xs text-slate-500 truncate">{r.restaurantName}{r.categoryName ? ` · ${r.categoryName}` : ""}</p>
                </div>
                <span className="text-sm text-slate-700">{money(r.price)}{r.hasSizes ? "+" : ""}</span>
                {r.onOffer ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">On offer</span> : null}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2">
            <div>
              <p className="text-sm font-medium text-slate-900">{item.name}</p>
              <p className="text-xs text-slate-500">{item.restaurantName} · {money(item.price)}{item.hasSizes ? " (cheapest size)" : ""}</p>
            </div>
            {editor.mode === "add" ? <button type="button" onClick={() => setItem(null)} className="text-sm text-blue-700 hover:underline">Change</button> : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block">
              <span className="block text-sm text-slate-600 mb-1">Discount type</span>
              <select className={`${inputCls} bg-white`} value={form.discountType} onChange={(e) => set("discountType", e.target.value)}>
                <option value="percentage">Percentage (%)</option>
                <option value="flat">Flat amount (₹)</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-sm text-slate-600 mb-1">{form.discountType === "flat" ? "Amount off (₹)" : "Percent off"}</span>
              <input className={`${inputCls} bg-white`} inputMode="decimal" value={form.discountValue} onChange={(e) => set("discountValue", e.target.value.replace(/[^\d.]/g, ""))} placeholder={form.discountType === "flat" ? "e.g. 30" : "e.g. 20"} />
            </label>
            {form.discountType === "percentage" ? (
              <label className="block">
                <span className="block text-sm text-slate-600 mb-1">Max off per unit (₹, optional)</span>
                <input className={`${inputCls} bg-white`} inputMode="decimal" value={form.maxDiscount} onChange={(e) => set("maxDiscount", e.target.value.replace(/[^\d.]/g, ""))} placeholder="No cap" />
              </label>
            ) : <div />}
          </div>

          <div>
            <span className="block text-sm text-slate-600 mb-2" id="who-pays">Who pays for the discount?</span>
            <div role="radiogroup" aria-labelledby="who-pays" className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {[
                { v: "platform", t: "Platform", h: `The customer pays less; the ${W.seller} is still paid the full price at settlement.` },
                { v: "restaurant", t: W.Seller, h: `The ${W.item} is sold for less and the ${W.seller} earns on the lower price.` },
              ].map((o) => {
                const on = form.fundedBy === o.v
                return (
                  <button key={o.v} type="button" role="radio" aria-checked={on} onClick={() => set("fundedBy", o.v)}
                    className={`text-left rounded-lg border px-3 py-2 transition-colors ${on ? "border-accent-orange bg-orange-50 ring-1 ring-accent-orange" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                    <span className="block text-sm font-semibold text-slate-900">{o.t}</span>
                    <span className="block text-xs text-slate-500 mt-0.5">{o.h}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block">
              <span className="block text-sm text-slate-600 mb-1">Units per order at this price (optional)</span>
              <input className={`${inputCls} bg-white`} inputMode="numeric" value={form.maxQtyPerOrder} onChange={(e) => set("maxQtyPerOrder", e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="No limit" />
            </label>
            <label className="block">
              <span className="block text-sm text-slate-600 mb-1">From (optional)</span>
              <input type="date" className={`${inputCls} bg-white`} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
            </label>
            <label className="block">
              <span className="block text-sm text-slate-600 mb-1">Until, not including (optional)</span>
              <input type="date" className={`${inputCls} bg-white`} value={form.endDate} onChange={(e) => set("endDate", e.target.value)} />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Switch checked={form.isActive} onCheckedChange={(v) => set("isActive", v)} aria-label="Offer on" />
              <span className="text-sm text-slate-700">{form.isActive ? "On" : "Off"}</span>
              <span className="text-sm text-slate-500">
                Customer pays: {preview === null ? <span className="text-amber-700">enter a discount that leaves a price</span> : <><span className="line-through mr-1">{money(item.price)}</span><span className="font-semibold text-slate-900">{money(preview)}</span></>}
              </span>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700">Cancel</button>
              <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-accent-orange px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null} {editor.mode === "add" ? "Add to section" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
