import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion, useAnimationControls } from "framer-motion"
import { AlertTriangle, ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react"
import { useFeatureFlags } from "@/config/featureFlags"
import { developerAPI, errText } from "../api"
import { useBrand } from "../brand"
import SystemMap from "../components/SystemMap"

/** The panel's name types itself once; anyone who asked for less motion sees it written out. */
function TypedName({ text }) {
  const [count, setCount] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 0))
  useEffect(() => {
    if (count >= text.length) return undefined
    const t = setTimeout(() => setCount((c) => c + 1), count === 0 ? 450 : 38)
    return () => clearTimeout(t)
  }, [count, text])
  return (
    <p className="dv-display text-[17px] font-bold">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{text.slice(0, count)}<span className="dv-caret" /></span>
    </p>
  )
}

export default function Login() {
  const brand = useBrand()
  const flags = useFeatureFlags()
  const shake = useAnimationControls()
  const page = useRef(null)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false) // guards a double submit before the button re-renders as disabled

  const fail = (text) => {
    setError(text)
    shake.start({ x: [0, -9, 8, -5, 3, 0], transition: { duration: 0.4 } })
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busyRef.current) return
    if (!email.trim() || !password) return fail("Enter your email and password")
    busyRef.current = true
    setBusy(true)
    setError("")
    try {
      await developerAPI.login(email.trim(), password) // the routes move on by themselves once signed in
    } catch (err) {
      fail(errText(err, "Sign in failed"))
      setBusy(false)
      busyRef.current = false
    }
  }

  const follow = (e) => {
    page.current?.style.setProperty("--x", `${e.clientX}px`)
    page.current?.style.setProperty("--y", `${e.clientY}px`)
  }
  const watchCaps = (e) => setCaps(Boolean(e.getModifierState?.("CapsLock")))

  return (
    <div ref={page} onPointerMove={follow} className="dv-login">
      <div className="dv-login-grid" />
      <div className="dv-login-spot" />
      <div className="mx-auto grid min-h-[100dvh] max-w-[1320px] items-center gap-10 px-5 py-6 sm:px-8 lg:h-[100dvh] lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.35fr)_minmax(360px,1fr)] lg:gap-16 lg:px-12">
        {/* on a wide screen the whole page fits the window: the map takes whatever height the words leave */}
        <section className="hidden max-h-[820px] min-h-0 flex-col self-stretch lg:my-auto lg:flex lg:h-full">
          <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="dv-display max-w-[16ch] text-[clamp(32px,7vh,56px)] font-extrabold leading-[1.08]">
            Everything {brand.name} runs on
          </motion.h1>
          <p className="mt-3 max-w-[52ch] text-base leading-7 text-[var(--dv-soft)]">The control room behind every app, every store and every order.</p>
          <SystemMap flags={flags} busy={busy} className="mt-[clamp(12px,4vh,40px)] min-h-0 max-w-[680px] flex-1" />
        </section>

        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }} className="dv-scroll mx-auto w-full max-w-[420px] lg:max-h-full lg:overflow-y-auto">
          <motion.form animate={shake} onSubmit={submit} noValidate className="dv-panel p-6 sm:px-8 sm:py-7">
            <div className="flex items-center gap-3">
              <img src={brand.logo} alt="" onError={brand.onLogoError} className="h-11 w-11 rounded-lg object-contain" />
              <TypedName text={`${brand.name} Developer Panel`} />
            </div>
            <h2 className="dv-display mt-6 text-2xl font-extrabold">Sign in</h2>
            <p className="mt-1 text-sm text-[var(--dv-muted)]">For accounts with developer access only.</p>

            <label className="mt-6 block">
              <span className="mb-1.5 block text-sm font-medium text-[var(--dv-soft)]">Email</span>
              <input type="email" autoComplete="username" autoFocus spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} className="dv-input h-11" />
            </label>
            <div className="mt-4">
              <label htmlFor="dv-password" className="mb-1.5 block text-sm font-medium text-[var(--dv-soft)]">Password</label>
              <div className="relative">
                <input id="dv-password" type={shown ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyUp={watchCaps} onKeyDown={watchCaps} disabled={busy} className="dv-input h-11 pr-11" />
                <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"} className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-lg text-[var(--dv-muted)] hover:text-[var(--dv-text)]">
                  {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {caps && <p className="mt-1.5 text-xs text-[var(--dv-warn)]">Caps Lock is on</p>}
            </div>

            <AnimatePresence initial={false}>
              {error && (
                <motion.div key="error" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <p role="alert" className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <button type="submit" disabled={busy} className="dv-btn dv-btn-primary group mt-6 h-11 w-full">
              {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in</> : <>Sign in <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></>}
            </button>
          </motion.form>
        </motion.div>
      </div>
    </div>
  )
}
