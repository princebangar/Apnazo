import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { AnimatePresence, motion } from "framer-motion"
import { AlertTriangle, Flag, Loader2 } from "lucide-react"
import { setFeatureFlagsLocal } from "@/config/featureFlags"
import { developerAPI, errText } from "../api"
import { LoadState, PageHeader, RefreshButton, Toggle, useLoad } from "../components/Page"
import { MODULES } from "../modules"
import { useServer } from "../server"

/**
 * Switches a whole module on or off for this deployment. Off, the module is gone everywhere: its API answers 404,
 * and the admin panel, the website and the three apps hide it. Nothing is deleted; on again, everything is back.
 */
export default function FeatureFlags() {
  const state = useLoad(developerAPI.getFeatureFlags, "Could not load feature flags")
  const { data, setData, loading, reload } = state
  const { setFlags } = useServer()
  const [values, setValues] = useState(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false) // guards a double click before the button re-renders as disabled

  const saved = data?.flags
  useEffect(() => { if (saved) setValues(saved) }, [saved])

  const changed = values && saved ? MODULES.filter((m) => values[m.key] !== saved[m.key]) : []
  const allOff = values ? MODULES.every((m) => values[m.key] === false) : false

  const save = async () => {
    if (savingRef.current || !changed.length) return
    savingRef.current = true
    setSaving(true)
    try {
      const next = await developerAPI.updateFeatureFlags(Object.fromEntries(changed.map((m) => [m.key, values[m.key] === true])))
      setData(next)
      setFlags(next.flags)
      setFeatureFlagsLocal(next.flags) // the rest of the site in this browser follows at once
      toast.success("Feature flags saved")
    } catch (err) {
      toast.error(errText(err, "Could not save feature flags"))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        icon={Flag} title="Feature Flags"
        description="A module switched off disappears from the admin panel, the website and all three apps, and its API stops answering. No data is deleted. Apps pick up a change the next time they open or come to the front."
        action={<RefreshButton loading={loading || saving} onClick={reload} />}
      />
      <LoadState {...state}>
        {() => (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {MODULES.map(({ key, label, hint, icon: Icon }) => {
                const on = values?.[key] === true
                const edited = changed.some((m) => m.key === key)
                return (
                  <div key={key} className={`dv-panel flex flex-col gap-5 p-5 transition-colors duration-300 ${edited ? "!border-[var(--dv-accent)]" : on ? "!border-[var(--dv-line-strong)]" : "!bg-transparent"}`}>
                    <div className="flex items-center justify-between gap-4">
                      <span className={`dv-tile h-11 w-11 transition-colors duration-300 ${on ? "" : "!text-[var(--dv-muted)]"}`}><Icon className="h-5 w-5" /></span>
                      <span className="flex items-center gap-3">
                        <span className={`text-sm font-medium ${on ? "text-[var(--dv-ok)]" : "text-[var(--dv-muted)]"}`}>{on ? "On" : "Off"}</span>
                        <Toggle checked={on} disabled={saving || loading} label={label} onChange={(next) => setValues((v) => ({ ...v, [key]: next }))} />
                      </span>
                    </div>
                    <div className={`transition-opacity duration-300 ${on ? "" : "opacity-75"}`}>
                      <h2 className="dv-display text-lg font-bold">{label}</h2>
                      <p className="mt-1 text-sm leading-6 text-[var(--dv-muted)]">{hint}</p>
                    </div>
                  </div>
                )
              })}
            </div>

            {allOff && (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                Every module is off: the apps will show "service not available" and the admin panel keeps only Master.
              </p>
            )}

            <AnimatePresence>
              {changed.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  className="dv-panel sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 !border-[var(--dv-line-strong)] !bg-[var(--dv-raised)] p-3 pl-5 shadow-[0_20px_50px_-20px_#000]">
                  <span className="text-sm">{changed.map((m) => `${m.label} ${values[m.key] ? "on" : "off"}`).join(", ")} <span className="text-[var(--dv-muted)]">(not saved yet)</span></span>
                  <span className="ml-auto flex gap-2">
                    <button type="button" onClick={() => setValues(saved)} disabled={saving} className="dv-btn dv-btn-quiet">Discard</button>
                    <button type="button" onClick={save} disabled={saving || loading} className="dv-btn dv-btn-primary">{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save</button>
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </LoadState>
    </>
  )
}
