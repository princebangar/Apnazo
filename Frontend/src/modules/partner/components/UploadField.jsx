import { useRef, useState } from "react"
import { CheckCircle2, FileText, Loader2, Trash2, Upload } from "lucide-react"
import { partnerApi, errorMessage } from "../partnerApi"

// A private file's link carries its name in ?key=..., so ".pdf" is followed by "&".
const isPdf = (url) => /\.pdf(\?|&|$)/i.test(String(url || ""))

/**
 * One document or photo. Uploads the moment it is chosen, so a slow connection
 * shows up here rather than as a long spinner on submit, and the application
 * only ever carries URLs.
 */
export default function UploadField({ label, hint, required, value, onChange, token, kind, accept = "image/*,application/pdf", capture }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [noPreview, setNoPreview] = useState("") // a private link stops opening after a few minutes; the upload itself is still good

  const pick = async (file) => {
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setError("That file is over 10 MB. Choose a smaller photo or PDF.")
      return
    }
    setBusy(true)
    setError("")
    try {
      const { url } = await partnerApi.upload(token, file, kind)
      onChange(url)
    } catch (e) {
      setError(errorMessage(e, "Upload failed. Try again."))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-ink">
          {label}
          {required ? <span className="text-rose-600"> *</span> : <span className="text-ink-3"> (optional)</span>}
        </span>
      </div>
      <div className="flex items-stretch gap-2">
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
          value ? "border-brand bg-brand-soft/60" : "border-dashed border-line-strong bg-white hover:bg-surface-2"
        }`}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-2">
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin text-ink-3" />
          ) : value && !isPdf(value) && noPreview !== value ? (
            <img src={value} alt="" onError={() => setNoPreview(value)} className="h-full w-full object-cover" />
          ) : value ? (
            <FileText className="h-5 w-5 text-rose-500" />
          ) : (
            <Upload className="h-5 w-5 text-ink-3" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-ink-2">
            {busy ? "Uploading…" : value ? "Uploaded — tap to replace" : "Tap to upload a photo or PDF"}
          </span>
          {hint && <span className="block text-xs text-ink-3">{hint}</span>}
        </span>
        {value && !busy && <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-text" />}
      </button>
      {value && !busy && (
        <button type="button" onClick={() => { setError(""); onChange("") }} aria-label={`Delete ${label}`} title="Delete" className="flex w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-white text-rose-600 transition-colors hover:bg-rose-50">
          <Trash2 className="h-5 w-5" />
        </button>
      )}
      </div>
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      <input
        ref={input}
        type="file"
        accept={accept}
        capture={capture}
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = ""
        }}
      />
    </div>
  )
}
