import { useRef, useState } from "react"
import { AlertTriangle, Cloud, CheckCircle2, HardDrive, ImageIcon, Info, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { developerAPI, errText } from "../api"
import { LoadState, PageHeader, Status, useLoad } from "../components/Page"

/** Image Setting, as in Hungryman: where newly uploaded pictures are stored. Documents, PDFs and sounds always stay on the server. */
export default function ImageStorage() {
  const state = useLoad(developerAPI.imageStorage, "Could not load the image settings")
  const { data, setData } = state
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false) // guards a double click before the page re-renders as disabled

  const choose = async (provider) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      setData(await developerAPI.setImageStorage(provider))
      toast.success(provider === "cloudinary" ? "New uploads will go to Cloudinary" : "New uploads will be saved locally")
    } catch (err) {
      toast.error(errText(err, "Failed to update upload provider"))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader icon={ImageIcon} title="Image Storage" description="Choose where newly uploaded pictures are kept." action={data && <Status tone={data.nodeEnv === "production" ? "ok" : "warn"} className="pt-2">Server mode: {data.nodeEnv || "development"}</Status>} />

      <LoadState {...state}>
        {() => (
          <div className="space-y-6">
            <div>
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: "local", label: "Local Storage", Icon: HardDrive, desc: "Saved on this server's disk" },
                    { key: "cloudinary", label: "Cloudinary", Icon: Cloud, desc: "Saved on Cloudinary (CDN-hosted)" },
                  ].map(({ key, label, Icon, desc }) => {
                    const active = data.provider === key
                    const disabled = key === "cloudinary" && !data.cloudinaryConfigured
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={busy || disabled}
                        onClick={() => !active && choose(key)}
                        className={`flex items-center gap-3 rounded-[14px] border p-5 text-left transition-all disabled:cursor-not-allowed ${
                          active ? "border-[var(--dv-accent)] bg-[var(--dv-raised)]" : "border-[var(--dv-line)] bg-[var(--dv-panel)] hover:border-[var(--dv-line-strong)]"
                        } ${disabled ? "opacity-50" : ""}`}
                      >
                        <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg ${active ? "bg-[var(--dv-accent)] text-[var(--dv-accent-ink)]" : "bg-[var(--dv-raised)] text-[var(--dv-muted)]"}`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900">{label}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                          {disabled && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-amber-700">
                              <AlertTriangle className="h-3 w-3" /> Cloudinary keys not saved (Environment &amp; Keys)
                            </p>
                          )}
                        </div>
                        {busy && !active ? (
                          <Loader2 className="h-5 w-5 animate-spin text-[var(--dv-accent)]" />
                        ) : (
                          active && <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-[var(--dv-accent)]" />
                        )}
                      </button>
                    )
                  })}
                </div>

                <div className="dv-panel p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Info className="h-4 w-4 text-[var(--dv-muted)]" />
                    <p className="dv-display text-lg font-bold">How uploads are stored</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm leading-6 text-slate-600">
                    <div>
                      <p className="font-semibold text-slate-900 mb-1">If Cloudinary is selected</p>
                      <p>Pictures are stored on Cloudinary, whatever the server mode is. The server needs the <code className="rounded bg-slate-100 px-1">CLOUDINARY_*</code> keys. If Cloudinary cannot be reached, the picture is saved on this server instead.</p>
                    </div>

                    <div>
                      <p className="font-semibold text-slate-900 mb-1">If Local is selected</p>
                      <p className="mb-2">Files are saved on the server's disk. The folder depends on the server mode (<code className="rounded bg-slate-100 px-1">NODE_ENV</code>):</p>
                      <ul className="space-y-1.5">
                        <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">Development</span>
                          <span className="text-slate-400">→</span>
                          <code className="rounded bg-slate-100 px-1.5 py-0.5">Backend-v2/uploads</code>
                        </li>
                        <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-800">Production</span>
                          <span className="text-slate-400">→</span>
                          <code className="rounded bg-slate-100 px-1.5 py-0.5">/var/www/uploads</code>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <ul className="mt-5 space-y-1.5 border-t border-[var(--dv-line)] pt-4 text-sm text-slate-500">
                    <li>• Identity documents, PDFs and sounds always stay on this server.</li>
                    <li>• Switching only affects new uploads; existing files stay where they are.</li>
                    {data.localUploadDir && (
                      <li className="break-all">• Local folder in use right now: <code className="rounded bg-white px-1">{data.localUploadDir}</code></li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </LoadState>
    </>
  )
}
