import { useEffect, useMemo, useState } from "react"
import { Navigate, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, ArrowRight, CircleAlert, Loader2 } from "lucide-react"
import MapPinPicker from "../components/MapPinPicker"
import UploadField from "../components/UploadField"
import { PARTNER_TYPES, partnerApi, partnerSession, errorMessage } from "../partnerApi"

/**
 * The application: four steps, saved as a draft in this browser, submitted once.
 *
 * Which fields are required comes from the server's checklist (the same list
 * the admin approves against), keyed by the stored field name -- so the form
 * never marks something optional that approval will then refuse on.
 */

const STORE_TYPES = [
  { value: "grocery", label: "Grocery" },
  { value: "kirana", label: "Kirana" },
  { value: "supermarket", label: "Supermarket" },
  { value: "pet", label: "Pet supplies" },
  { value: "electronics", label: "Electronics" },
  { value: "stationery", label: "Stationery" },
  { value: "general", label: "General store" },
]

const EMPTY = {
  restaurantName: "",
  ownerName: "",
  ownerEmail: "",
  referralCode: "",
  storeType: "grocery",
  addressLine1: "",
  addressLine2: "",
  area: "",
  city: "",
  state: "",
  pincode: "",
  landmark: "",
  latitude: null,
  longitude: null,
  zoneId: "",
  drugLicenseNumber: "",
  drugLicenseExpiry: "",
  drugLicenseImage: "",
  gstRegistered: false,
  gstNumber: "",
  gstImage: "",
  panNumber: "",
  nameOnPan: "",
  panImage: "",
  fssaiNumber: "",
  fssaiExpiry: "",
  fssaiImage: "",
  businessRegistrationImage: "",
  pharmacistName: "",
  pharmacistRegistrationNumber: "",
  pharmacistCertificateImage: "",
  storeFrontImage: "",
  storeInsideImage: "",
  storeSignboardImage: "",
  accountHolderName: "",
  accountNumber: "",
  bankName: "",
  ifscCode: "",
  upiId: "",
}

/** Store types that sell food, so the food-only documents (FSSAI) are asked of them. Same list as the server's. */
const FOOD_STORE_TYPES = ["grocery", "kirana", "supermarket"]

/** Papers the server accepts only as private files. An address saved by an older version of this form is public, so it is asked for again. */
const isPrivateLink = (url) => /\/files\/private\?/.test(String(url || ""))
const PRIVATE_FIELDS = ["panImage", "gstImage", "fssaiImage"]
const usableDraft = (draft) => {
  const out = { ...draft }
  for (const key of Object.keys(out)) {
    const isDocument = PRIVATE_FIELDS.includes(key) || (key.startsWith("doc_") && !/_(number|expiry)$/.test(key))
    if (isDocument && out[key] && !isPrivateLink(out[key])) out[key] = ""
  }
  delete out.termsAccepted
  return out
}

/** Form field -> the checklist key the server uses for it. */
const CHECK_KEY = {
  restaurantName: "restaurantName",
  ownerName: "ownerName",
  ownerEmail: "ownerEmail",
  addressLine1: "address",
  city: "address",
  latitude: "location",
  drugLicenseNumber: "drugLicenseNumber",
  drugLicenseExpiry: "drugLicenseExpiry",
  drugLicenseImage: "drugLicenseImage",
  panNumber: "panNumber",
  nameOnPan: "nameOnPan",
  panImage: "panImage",
  fssaiNumber: "fssaiNumber",
  fssaiExpiry: "fssaiExpiry",
  fssaiImage: "fssaiImage",
  businessRegistrationImage: "businessRegistrationImage",
  pharmacistName: "pharmacist.name",
  pharmacistRegistrationNumber: "pharmacist.registrationNumber",
  pharmacistCertificateImage: "pharmacist.certificateImage",
  storeFrontImage: "storePhotos.front",
  storeInsideImage: "storePhotos.inside",
  storeSignboardImage: "storePhotos.signboard",
  accountHolderName: "accountHolderName",
  accountNumber: "accountNumber",
  bankName: "bankName",
  ifscCode: "ifscCode",
  upiId: "upiId",
}

const STEPS = [
  { id: "basic", title: "Basic details" },
  { id: "documents", title: "Documents" },
  { id: "photos", title: "Store photos" },
  { id: "bank", title: "Bank details" },
]

const STEP_FIELDS = {
  basic: ["restaurantName", "ownerName", "ownerEmail", "zoneId", "addressLine1", "city", "latitude"],
  documents: [
    "drugLicenseNumber", "drugLicenseExpiry", "drugLicenseImage", "panNumber", "nameOnPan", "panImage",
    "businessRegistrationImage", "pharmacistName", "pharmacistRegistrationNumber", "pharmacistCertificateImage",
    "fssaiNumber", "fssaiExpiry", "fssaiImage", "gstImage",
  ],
  photos: ["storeFrontImage", "storeInsideImage", "storeSignboardImage"],
  bank: ["accountHolderName", "accountNumber", "bankName", "ifscCode", "upiId"],
}

const LABELS = {
  restaurantName: "Store name",
  ownerName: "Owner name",
  ownerEmail: "Email",
  addressLine1: "Store address",
  city: "City",
  latitude: "Location on map",
  zoneId: "Zone",
  drugLicenseNumber: "Drug licence number",
  drugLicenseExpiry: "Drug licence expiry date",
  drugLicenseImage: "Drug licence document",
  panNumber: "PAN number",
  nameOnPan: "Name on PAN",
  panImage: "PAN card photo",
  businessRegistrationImage: "Store / business registration document",
  pharmacistName: "Pharmacist name",
  pharmacistRegistrationNumber: "Pharmacist registration number",
  pharmacistCertificateImage: "Pharmacist registration certificate",
  fssaiNumber: "FSSAI number (14 digits)",
  fssaiExpiry: "FSSAI expiry date",
  fssaiImage: "FSSAI licence",
  gstImage: "GST certificate",
  storeFrontImage: "Front / entrance photo",
  storeInsideImage: "Inside the store photo",
  storeSignboardImage: "Signboard photo",
  accountHolderName: "Account holder name",
  accountNumber: "Account number",
  bankName: "Bank name",
  ifscCode: "IFSC code",
  upiId: "UPI ID",
}

const draftKey = (phone, type) => `partner_draft_${type}_${phone}`

const fromApplication = (app) => {
  if (!app) return {}
  const out = {}
  for (const key of Object.keys(EMPTY)) {
    if (app[key] !== undefined && app[key] !== null) out[key] = app[key]
  }
  for (const d of app.extraDocuments || []) {
    out[`doc_${d.key}`] = d.image || ""
    out[`doc_${d.key}_number`] = d.number || ""
    out[`doc_${d.key}_expiry`] = d.expiry || ""
  }
  if (app.drugLicenseExpiry) out.drugLicenseExpiry = String(app.drugLicenseExpiry).slice(0, 10)
  return out
}

function TextInput({ label, required, value, onChange, ...rest }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-ink">
        {label}
        {required ? <span className="text-rose-600"> *</span> : <span className="text-ink-3"> (optional)</span>}
      </span>
      <input
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-line-strong bg-white px-3 text-base outline-none focus:ring-2 focus:ring-brand"
        {...rest}
      />
    </label>
  )
}

export default function PartnerApply() {
  const { type } = useParams()
  const navigate = useNavigate()
  const session = partnerSession.get()
  const [form, setForm] = useState(() => {
    if (!session) return EMPTY
    let draft = {}
    try {
      draft = JSON.parse(localStorage.getItem(draftKey(session.phone, type)) || "{}")
    } catch {
      draft = {}
    }
    // What the server holds beats the draft: it may have been fixed elsewhere.
    return { ...EMPTY, ...usableDraft(draft), ...fromApplication(session.application) }
  })
  const [step, setStep] = useState(0)
  const [checklist, setChecklist] = useState(session?.checklist || null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [shown, setShown] = useState([])
  // Zones on this trade's map, and the zone the pin actually falls in.
  const [zones, setZones] = useState([])
  const [zonesLoading, setZonesLoading] = useState(true)
  const [pinZone, setPinZone] = useState(null) // { status, zoneId, name }
  // What the admin asks for. null until it loads: the built-in papers are shown meanwhile.
  const [asked, setAsked] = useState(null)
  const [terms, setTerms] = useState(false)
  const zoneVertical = type === "medical" ? "medical" : "quick"

  useEffect(() => {
    let live = true
    setZonesLoading(true)
    partnerApi
      .zones(zoneVertical)
      .then((d) => live && setZones(Array.isArray(d?.zones) ? d.zones : []))
      .catch(() => live && setZones([]))
      .finally(() => live && setZonesLoading(false))
    return () => {
      live = false
    }
  }, [zoneVertical])

  useEffect(() => {
    let live = true
    partnerApi
      .documentsConfig()
      .then((d) => live && Array.isArray(d?.documents) && setAsked(d.documents))
      .catch(() => {}) // the server checks the list again on submit
    return () => {
      live = false
    }
  }, [])

  // The "Please add" list is about the form as it was when a button was pressed: any change clears it.
  useEffect(() => setShown([]), [form, terms])

  // Where the pin is: picks the zone when none is chosen, warns on a mismatch.
  useEffect(() => {
    if (!Number.isFinite(form.latitude) || !Number.isFinite(form.longitude)) {
      setPinZone(null)
      return undefined
    }
    let live = true
    const t = setTimeout(() => {
      partnerApi
        .detectZone(zoneVertical, form.latitude, form.longitude)
        .then((d) => {
          if (!live) return
          const id = d?.zoneId ? String(d.zoneId) : ""
          setPinZone({ status: d?.status || "", zoneId: id, name: d?.zone?.name || d?.zone?.zoneName || "" })
          if (id) setForm((f) => (f.zoneId ? f : { ...f, zoneId: id }))
        })
        .catch(() => live && setPinZone(null))
    }, 300)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [form.latitude, form.longitude, zoneVertical])

  useEffect(() => {
    if (!session) return
    try {
      localStorage.setItem(draftKey(session.phone, type), JSON.stringify(form))
    } catch {
      // No storage: the form still works, it just is not remembered.
    }
  }, [form, session, type])

  useEffect(() => {
    if (!session?.onboardingToken || checklist) return
    partnerApi.getApplication(session.onboardingToken).then((d) => setChecklist(d.checklist)).catch(() => {})
  }, [session, checklist])

  const requiredKeys = useMemo(() => {
    const set = new Set((checklist?.items || []).filter((i) => i.required).map((i) => i.key))
    return set
  }, [checklist])

  if (!session || session.type !== type || !PARTNER_TYPES[type] || type === "restaurant") {
    return <Navigate to="/partner" replace />
  }
  if (!session.onboardingToken) return <Navigate to="/partner/status" replace />

  const isMedical = type === "medical"
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const sellsFood = FOOD_STORE_TYPES.includes(form.storeType)
  /** The admin's row for a built-in paper: undefined when it is switched off or does not apply to this kind of store. */
  const paper = (key) => (asked ? asked.find((d) => d.key === key && (sellsFood || !d.foodOnly)) : { key, required: key !== "gst" })
  const extras = isMedical ? [] : (asked || []).filter((d) => !["pan", "gst", "fssai"].includes(d.key) && (sellsFood || !d.foodOnly))
  const paperOf = (field) => (field === "nameOnPan" || field.startsWith("pan") ? "pan" : field.startsWith("fssai") ? "fssai" : field.startsWith("gst") ? "gst" : "")
  const isRequired = (field) => {
    if (field === "zoneId") return true
    if (!isMedical && ["pan", "fssai"].includes(paperOf(field))) return paper(paperOf(field))?.required === true
    if (field === "gstImage") return form.gstRegistered === true || paper("gst")?.required === true
    if (field === "city") return requiredKeys.has("address")
    return requiredKeys.has(CHECK_KEY[field])
  }
  const isFilled = (field) => {
    if (field === "latitude") return Number.isFinite(form.latitude) && Number.isFinite(form.longitude)
    if (field === "gstImage") return Boolean(form.gstImage && form.gstNumber)
    return String(form[field] ?? "").trim() !== ""
  }
  const visible = (field) => {
    const medicalOnly = ["drugLicenseNumber", "drugLicenseExpiry", "drugLicenseImage", "businessRegistrationImage", "pharmacistName", "pharmacistRegistrationNumber", "pharmacistCertificateImage"]
    if (medicalOnly.includes(field)) return isMedical
    if (field.startsWith("fssai")) return !isMedical && Boolean(paper("fssai"))
    if (!isMedical && paperOf(field)) return Boolean(paper(paperOf(field)))
    return true
  }
  /** Admin-added papers still missing (photo, number, expiry). */
  const missingExtras = () =>
    extras.filter((d) => d.required).flatMap((d) => [
      ...(form[`doc_${d.key}`] ? [] : [d.label]),
      ...(d.askNumber && !form[`doc_${d.key}_number`] ? [d.numberLabel || `${d.label} number`] : []),
      ...(d.askExpiry && !form[`doc_${d.key}_expiry`] ? [`${d.label} expiry date`] : []),
    ])
  /** Filled in, but the server or the admin would turn it down. */
  const wrongOn = (stepId) => {
    const out = []
    if (stepId === "documents") {
      if (visible("panNumber") && form.panNumber && !/^[A-Z]{5}[0-9]{4}[A-Z]$/i.test(form.panNumber)) out.push("A valid PAN number, like ABCDE1234F")
      if (visible("fssaiNumber") && form.fssaiNumber && !/^\d{14}$/.test(form.fssaiNumber)) out.push("A 14-digit FSSAI number")
      if (visible("fssaiExpiry") && form.fssaiExpiry && new Date(form.fssaiExpiry).getTime() <= Date.now()) out.push("An FSSAI licence that has not expired")
    }
    if (stepId === "bank" && form.ifscCode && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(form.ifscCode)) out.push("A valid IFSC code, like HDFC0001234")
    return out
  }
  const missingOn = (stepId) => [
    ...STEP_FIELDS[stepId].filter((f) => visible(f) && isRequired(f) && !isFilled(f)).map((f) => LABELS[f]),
    ...(stepId === "documents" ? missingExtras() : []),
    ...wrongOn(stepId),
  ]

  const next = () => {
    const missing = missingOn(STEPS[step].id)
    if (missing.length) {
      setShown(missing)
      return
    }
    setShown([])
    setStep((s) => Math.min(s + 1, STEPS.length - 1))
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const submit = async () => {
    const allMissing = STEPS.flatMap((s) => missingOn(s.id))
    if (allMissing.length) {
      setShown(allMissing)
      return
    }
    if (session.state === "new" && !terms) {
      setShown(["Your agreement to the Terms & Conditions and Privacy Policy"])
      return
    }
    setShown([])
    setBusy(true)
    setError("")
    try {
      const body = {
        ...form,
        termsAccepted: terms ? "true" : undefined,
        storeType: isMedical ? "pharmacy" : form.storeType,
        latitude: form.latitude != null ? String(form.latitude) : undefined,
        longitude: form.longitude != null ? String(form.longitude) : undefined,
        gstRegistered: form.gstRegistered ? "true" : "false",
        panNumber: form.panNumber.toUpperCase(),
        ifscCode: form.ifscCode.toUpperCase(),
        formattedAddress: [form.addressLine1, form.addressLine2, form.area, form.city, form.state, form.pincode]
          .filter(Boolean)
          .join(", "),
      }
      const data = await partnerApi.submitApplication(session.onboardingToken, body)
      partnerSession.set({ ...session, state: data.state, application: data.application, checklist: data.checklist })
      try {
        localStorage.removeItem(draftKey(session.phone, type))
      } catch {
        // nothing to remove
      }
      navigate("/partner/status", { replace: true })
    } catch (err) {
      setError(errorMessage(err, "Could not submit. Check the details and try again."))
    } finally {
      setBusy(false)
    }
  }

  const current = STEPS[step].id
  const token = session.onboardingToken

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-sm font-medium text-brand-text">{PARTNER_TYPES[type].label} registration</p>
        <h1 className="text-2xl font-bold tracking-tight">
          {session.state === "rejected" ? "Fix and resubmit" : session.state === "pending" ? "Update your application" : "Register your store"}
        </h1>
        <p className="mt-1 text-sm text-ink-3">Mobile number +91 {session.phone} · your progress is saved on this device</p>
      </div>

      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => i < step && setStep(i)}
              className={`w-full border-t-4 pt-2 text-left text-xs font-medium ${
                i <= step ? "border-brand text-ink" : "border-line text-ink-3"
              }`}
            >
              {s.title}
            </button>
          </li>
        ))}
      </ol>

      {session.state === "rejected" && session.application?.rejectionReason && (
        <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <span className="font-semibold">Reason: </span>
          {session.application.rejectionReason}
        </p>
      )}

      <section className="space-y-4 rounded-2xl border border-line bg-white p-5 shadow-sm">
        {current === "basic" && (
          <>
            <TextInput label={isMedical ? "Pharmacy / store name" : "Store name"} required={isRequired("restaurantName")} value={form.restaurantName} onChange={set("restaurantName")} />
            <div className="grid gap-4 md:grid-cols-2">
              <TextInput label="Owner name" required={isRequired("ownerName")} value={form.ownerName} onChange={set("ownerName")} autoComplete="name" />
              <TextInput label="Email" required={isRequired("ownerEmail")} value={form.ownerEmail} onChange={set("ownerEmail")} type="email" autoComplete="email" />
            </div>
            <TextInput label="Referral code" value={form.referralCode} onChange={(v) => set("referralCode")(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))} placeholder="Enter it if anyone on Apnazo invited you" autoComplete="off" />
            {!isMedical && (
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink">What kind of store</span>
                <select
                  value={form.storeType}
                  onChange={(e) => set("storeType")(e.target.value)}
                  className="h-11 w-full rounded-xl border border-line-strong bg-white px-3"
                >
                  {STORE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink">
                Zone<span className="text-rose-600"> *</span>
              </span>
              <select
                value={form.zoneId}
                onChange={(e) => set("zoneId")(e.target.value)}
                disabled={zonesLoading}
                className="h-11 w-full rounded-xl border border-line-strong bg-white px-3"
              >
                <option value="">{zonesLoading ? "Loading zones..." : "Select your zone"}</option>
                {zones.map((z) => (
                  <option key={z._id} value={String(z._id)}>
                    {z.name || z.zoneName || "Zone"}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-ink-3">
                {!zonesLoading && zones.length === 0
                  ? "We are not taking new stores here yet. Contact support."
                  : "The area your store serves. Pinning the store below picks it for you."}
              </span>
            </label>
            <TextInput label="Store address" required={isRequired("addressLine1")} value={form.addressLine1} onChange={set("addressLine1")} placeholder="Shop no., building, street" />
            <div className="grid gap-4 md:grid-cols-2">
              <TextInput label="Area / locality" value={form.area} onChange={set("area")} />
              <TextInput label="Landmark" value={form.landmark} onChange={set("landmark")} />
              <TextInput label="City" required={isRequired("city")} value={form.city} onChange={set("city")} />
              <TextInput label="State" value={form.state} onChange={set("state")} />
              <TextInput label="Pincode" value={form.pincode} onChange={(v) => set("pincode")(v.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" />
            </div>
            <div>
              <span className="mb-1 block text-sm font-medium text-ink">
                Location on map{isRequired("latitude") && <span className="text-rose-600"> *</span>}
              </span>
              <MapPinPicker
                value={{ lat: form.latitude, lng: form.longitude }}
                onChange={({ lat, lng }) => setForm((f) => ({ ...f, latitude: lat, longitude: lng }))}
                // A searched address fills the empty address fields; typed ones are kept.
                onAddress={(addr) =>
                  setForm((f) => {
                    const next = { ...f }
                    for (const [k, v] of Object.entries(addr || {})) if (v && !String(f[k] || "").trim()) next[k] = v
                    return next
                  })
                }
                zone={zones.find((z) => String(z._id) === String(form.zoneId)) || null}
              />
              {pinZone?.status === "OUT_OF_SERVICE" && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  This pin is outside our service areas. Move it to your store inside the selected zone.
                </p>
              )}
              {pinZone?.zoneId && form.zoneId && pinZone.zoneId !== String(form.zoneId) && (
                <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  This pin is inside {pinZone.name || "another zone"}, not the zone you selected. Check the zone above, or move the pin.
                </p>
              )}
            </div>
          </>
        )}

        {current === "documents" && (
          <>
            {isMedical && (
              <div className="space-y-4 rounded-xl bg-surface-2 p-4">
                <h2 className="text-sm font-semibold text-ink">Drug licence</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  <TextInput label="Licence number" required={isRequired("drugLicenseNumber")} value={form.drugLicenseNumber} onChange={set("drugLicenseNumber")} />
                  <TextInput label="Valid until" required={isRequired("drugLicenseExpiry")} value={form.drugLicenseExpiry} onChange={set("drugLicenseExpiry")} type="date" min={new Date().toISOString().slice(0, 10)} />
                </div>
                <UploadField label="Drug licence" required={isRequired("drugLicenseImage")} value={form.drugLicenseImage} onChange={set("drugLicenseImage")} token={token} />
              </div>
            )}
            {visible("panNumber") && <div className="grid gap-4 md:grid-cols-2">
              <TextInput label="PAN number" required={isRequired("panNumber")} value={form.panNumber} onChange={(v) => set("panNumber")(v.toUpperCase().slice(0, 10))} placeholder="ABCDE1234F" />
              <TextInput label="Name on PAN" required={isRequired("nameOnPan")} value={form.nameOnPan} onChange={set("nameOnPan")} />
            </div>}
            {visible("panImage") && <UploadField label="PAN card" kind="pan" required={isRequired("panImage")} value={form.panImage} onChange={set("panImage")} token={token} />}
            {isMedical ? (
              <>
                <UploadField label="Store / business registration document" hint="Shop & establishment certificate, trade licence or similar" required={isRequired("businessRegistrationImage")} value={form.businessRegistrationImage} onChange={set("businessRegistrationImage")} token={token} />
                <div className="space-y-4 rounded-xl bg-surface-2 p-4">
                  <h2 className="text-sm font-semibold text-ink">Registered pharmacist</h2>
                  <div className="grid gap-4 md:grid-cols-2">
                    <TextInput label="Pharmacist name" required={isRequired("pharmacistName")} value={form.pharmacistName} onChange={set("pharmacistName")} />
                    <TextInput label="Registration number" required={isRequired("pharmacistRegistrationNumber")} value={form.pharmacistRegistrationNumber} onChange={set("pharmacistRegistrationNumber")} />
                  </div>
                  <UploadField label="Pharmacist registration certificate" required={isRequired("pharmacistCertificateImage")} value={form.pharmacistCertificateImage} onChange={set("pharmacistCertificateImage")} token={token} />
                </div>
              </>
            ) : visible("fssaiImage") ? (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  <TextInput label="FSSAI number" required={isRequired("fssaiNumber")} value={form.fssaiNumber} onChange={(v) => set("fssaiNumber")(v.replace(/\D/g, "").slice(0, 14))} inputMode="numeric" placeholder="14 digits" />
                  <TextInput label="FSSAI expiry date" required={isRequired("fssaiExpiry")} value={form.fssaiExpiry} onChange={set("fssaiExpiry")} type="date" min={new Date(Date.now() + 86400000).toISOString().slice(0, 10)} />
                </div>
                <UploadField label="FSSAI licence" kind="fssai" required={isRequired("fssaiImage")} value={form.fssaiImage} onChange={set("fssaiImage")} token={token} />
              </>
            ) : null}
            {extras.map((d) => (
              <div key={d.key} className="space-y-4">
                {(d.askNumber || d.askExpiry) && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {d.askNumber && <TextInput label={d.numberLabel || `${d.label} number`} required={d.required} value={form[`doc_${d.key}_number`] || ""} onChange={set(`doc_${d.key}_number`)} />}
                    {d.askExpiry && <TextInput label={`${d.label} expiry date`} required={d.required} value={form[`doc_${d.key}_expiry`] || ""} onChange={set(`doc_${d.key}_expiry`)} type="date" />}
                  </div>
                )}
                <UploadField label={d.label} kind="documents" required={d.required} value={form[`doc_${d.key}`] || ""} onChange={set(`doc_${d.key}`)} token={token} />
              </div>
            ))}
            {visible("gstImage") && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.gstRegistered} onChange={(e) => set("gstRegistered")(e.target.checked)} className="h-4 w-4 accent-[#ef5f12]" />
              My business is GST registered
            </label>}
            {visible("gstImage") && form.gstRegistered && (
              <div className="grid gap-4 md:grid-cols-2">
                <TextInput label="GST number" required value={form.gstNumber} onChange={(v) => set("gstNumber")(v.toUpperCase())} />
                <UploadField label="GST certificate" kind="gst" required value={form.gstImage} onChange={set("gstImage")} token={token} />
              </div>
            )}
          </>
        )}

        {current === "photos" && (
          <>
            <p className="text-sm text-ink-2">
              We use the front photo to confirm your store is a real, physical shop. Take it from the street so the entrance
              {isMedical ? " and pharmacy sign are" : " is"} clearly visible.
            </p>
            <UploadField label="Front / entrance photo" kind="front" required={isRequired("storeFrontImage")} value={form.storeFrontImage} onChange={set("storeFrontImage")} token={token} accept="image/*" capture="environment" />
            <UploadField label="Inside the store" kind="inside" required={isRequired("storeInsideImage")} value={form.storeInsideImage} onChange={set("storeInsideImage")} token={token} accept="image/*" capture="environment" />
            <UploadField label={isMedical ? "Pharmacy signboard" : "Signboard"} kind="signboard" required={isRequired("storeSignboardImage")} value={form.storeSignboardImage} onChange={set("storeSignboardImage")} token={token} accept="image/*" capture="environment" />
          </>
        )}

        {current === "bank" && (
          <>
            <p className="text-sm text-ink-2">Payouts for your orders are sent to this account.</p>
            <TextInput label="Account holder name" required={isRequired("accountHolderName")} value={form.accountHolderName} onChange={set("accountHolderName")} />
            <div className="grid gap-4 md:grid-cols-2">
              <TextInput label="Account number" required={isRequired("accountNumber")} value={form.accountNumber} onChange={(v) => set("accountNumber")(v.replace(/\D/g, "").slice(0, 18))} inputMode="numeric" />
              <TextInput label="IFSC code" required={isRequired("ifscCode")} value={form.ifscCode} onChange={(v) => set("ifscCode")(v.toUpperCase().slice(0, 11))} placeholder="HDFC0001234" />
            </div>
            <TextInput label="Bank name" required={isRequired("bankName")} value={form.bankName} onChange={set("bankName")} placeholder="HDFC Bank" />
            <TextInput label="UPI ID" required={isRequired("upiId")} value={form.upiId} onChange={set("upiId")} placeholder="name@bank" />
            {session.state === "new" && (
              <label className="flex items-start gap-2 text-sm text-ink-2">
                <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#ef5f12]" />
                <span>
                  I accept the{" "}
                  <a href="/terms?role=restaurant" target="_blank" rel="noreferrer" className="font-medium text-brand-text underline">Terms &amp; Conditions</a> and{" "}
                  <a href="/privacy" target="_blank" rel="noreferrer" className="font-medium text-brand-text underline">Privacy Policy</a>.
                </span>
              </label>
            )}
          </>
        )}
      </section>

      {shown.length > 0 && (
        <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">
          <p className="flex items-center gap-1.5 font-semibold">
            <CircleAlert className="h-4 w-4" /> Please add
          </p>
          <ul className="mt-1 list-disc pl-5">
            {shown.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (step === 0 ? navigate("/partner") : setStep((s) => s - 1))}
          className="inline-flex h-12 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-ink-2"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={next}
            className="inline-flex h-12 items-center gap-1.5 rounded-xl bg-brand hover:bg-brand-hover px-6 font-semibold text-white"
          >
            Next <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand px-6 font-semibold text-white disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {session.state === "new" ? "Submit application" : "Resubmit for review"}
          </button>
        )}
      </div>
    </div>
  )
}
