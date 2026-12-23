import { useEffect, useState } from "react"
import { Link, Navigate, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft } from "lucide-react"
import { toast } from "sonner"
import { PARTNER_TYPES, partnerApi, partnerSession, errorMessage, openSellerDashboard } from "../partnerApi"
import { isSellerApp, SELLER_APP_READY_EVENT } from "@food/utils/sellerApp"
import { clearModuleAuth } from "@food/utils/auth"
import PartnerAuthFrame, { AUTH_CARD } from "../components/PartnerAuthFrame"
import { AuthButton, CODE_LENGTH, OtpBoxes, PhoneField, codeErrorText, emptyCode } from "../components/AuthFields"
import loginArt from "@food/assets/partner/login_store.webp"

/*
 * Signing in and registering are separate pages:
 *
 *   login     /partner/login/:type -- a registered store: phone + OTP. Only
 *             takes numbers that already have a store.
 *   register  /partner/register/:type -- a new store: phone + OTP, then the
 *             application. Only takes numbers that have no store yet.
 *
 * Inside the partner app the login page keeps its one phone check that sorts
 * both (no purpose is sent), as the app has no separate sign-up screen.
 */
export default function PartnerLogin({ mode = "login" }) {
  const { type } = useParams()
  const navigate = useNavigate()
  const isRegister = mode === "register"
  const [inApp, setInApp] = useState(() => isSellerApp())
  const [phone, setPhone] = useState("")
  const [otp, setOtp] = useState(emptyCode)
  const [codeWrong, setCodeWrong] = useState(false)
  const [step, setStep] = useState("phone")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [devOtp, setDevOtp] = useState("")
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  // The code step is a step of this page, not a page: the browser's back button returns to the number, not out of sign-in.
  useEffect(() => {
    if (step !== "otp") return undefined
    if (!window.history.state?.pdOtp) window.history.pushState({ ...(window.history.state || {}), pdOtp: true }, "")
    const onPop = () => { setStep("phone"); setOtp(emptyCode()); setCodeWrong(false); setError("") }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [step])
  // "Change number" goes back through that history entry, so the browser's back and this link do the same thing
  const backToPhone = () => { if (window.history.state?.pdOtp) window.history.back(); else goTo("phone") }

  useEffect(() => {
    const onBridgeReady = () => setInApp(true)
    window.addEventListener(SELLER_APP_READY_EVENT, onBridgeReady)
    return () => window.removeEventListener(SELLER_APP_READY_EVENT, onBridgeReady)
  }, [])

  if (type === "restaurant") {
    return <Navigate to={isRegister ? "/food/restaurant/signup" : "/food/restaurant/login"} replace />
  }
  if (!PARTNER_TYPES[type]) return <Navigate to="/partner" replace />

  const digits = phone.replace(/\D/g, "").slice(-10)
  // What the phone path is for; the backend refuses a number on the wrong page.
  const purpose = isRegister ? "register" : inApp ? undefined : "login"
  const label = PARTNER_TYPES[type].label
  const goTo = (next) => {
    setError("")
    setOtp(emptyCode())
    setCodeWrong(false)
    setDevOtp("")
    setStep(next)
  }

  const sendOtp = async (e) => {
    e?.preventDefault()
    if (digits.length !== 10) {
      setError("Enter your 10-digit mobile number.")
      return
    }
    setBusy(true)
    setError("")
    try {
      // A new sign-in: drop any seller session already in this browser, so a
      // sign-in that ends elsewhere never lands in the previous seller's panel.
      clearModuleAuth("restaurant")
      const data = await partnerApi.requestOtp(digits, type, purpose)
      setDevOtp(data?.otp ? String(data.otp) : "")
      setOtp(emptyCode())
      setCodeWrong(false)
      if (step === "otp") toast.success("A new code is on its way")
      setStep("otp")
      setCooldown(30)
    } catch (err) {
      const text = errorMessage(err, "Could not send the code. Try again.")
      if (step === "otp") toast.error(text)
      else setError(text)
    } finally {
      setBusy(false)
    }
  }

  const verify = async (code = otp.join("")) => {
    if (busy) return
    if (code.length < CODE_LENGTH) {
      toast.error(`Enter all ${CODE_LENGTH} digits`)
      return
    }
    setCodeWrong(false)
    setBusy(true)
    setError("")
    try {
      const data = await partnerApi.verifyOtp(digits, code, type, purpose)
      if (data.state === "other_type") {
        setError(data.message)
        return
      }
      // Approved: signed in, straight into the dashboard.
      if (data.state === "approved" && data.session?.accessToken) {
        partnerSession.clear()
        openSellerDashboard(data.session, navigate)
        return
      }
      partnerSession.set({
        type,
        phone: digits,
        state: data.state,
        onboardingToken: data.onboardingToken || null,
        application: data.application || null,
        checklist: data.checklist || null,
      })
      navigate(data.state === "new" ? `/partner/apply/${type}` : "/partner/status", { replace: true })
    } catch (err) {
      // The boxes go empty and take the focus back on the first one (OtpBoxes).
      toast.error(codeErrorText(errorMessage(err, "")))
      setCodeWrong(true)
      setOtp(emptyCode())
    } finally {
      setBusy(false)
    }
  }

  // --------------------------------------------------------------- render ---

  return (
    <PartnerAuthFrame
      kind="store"
      image={loginArt}
      title="Your store, always stocked and selling"
      subtitle="Manage products and stock, take orders and get paid, from one screen."
      points={["Live order alerts", "Stock per size", "Offers and coupons", "Payouts to your bank"]}
    >
    <div className="space-y-6">
      {step === "otp" ? (
        <button type="button" onClick={backToPhone} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Change number
        </button>
      ) : (
        <Link to="/partner" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Change partner type
        </Link>
      )}
      <div>
        <h1 className="text-[28px] font-bold leading-tight">
          {isRegister ? `Register your ${label.toLowerCase()}` : `${label} partner sign in`}
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-2">
          {isRegister
            ? "Verify your mobile number to start your application. This number becomes your sign-in."
            : inApp
              ? <>Sign in with your mobile number. If it is new, we&rsquo;ll take you through registration.</>
              : "We'll send a 6-digit code to your registered number."}
        </p>
      </div>

      <div className={AUTH_CARD}>
        {step === "phone" ? (
          <form onSubmit={sendOtp} noValidate className="space-y-5">
            <PhoneField
              value={phone}
              onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "").slice(0, 10)); setError("") }}
              error={error}
              autoFocus
            />
            <AuthButton busy={busy} busyText="Sending code..." disabled={digits.length !== 10}>Send code</AuthButton>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); verify() }} className="space-y-5">
            <p className="text-sm text-ink-2">
              Enter the code sent to <span className="font-semibold text-ink">+91 {digits}</span>{" "}
              <button type="button" onClick={backToPhone} className="font-medium text-brand-text hover:underline">Change</button>
            </p>
            <OtpBoxes
              digits={otp}
              onChange={(next) => { setOtp(next); setCodeWrong(false); setError("") }}
              onComplete={verify}
              disabled={busy}
              invalid={codeWrong}
            />
            {devOtp && <p className="text-xs text-ink-3">Test code: {devOtp}</p>}
            {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
            <AuthButton busy={busy} busyText="Checking..." disabled={otp.some((d) => !d)}>Verify and continue</AuthButton>
            <p className="text-center text-sm text-ink-2">
              Didn&rsquo;t get it?{" "}
              {cooldown > 0
                ? <span className="tabular-nums text-ink-3">Resend in {cooldown}s</span>
                : <button type="button" onClick={sendOtp} disabled={busy} className="font-semibold text-brand-text hover:underline">Resend code</button>}
            </p>
          </form>
        )}
      </div>

      {!inApp && (
        <p className="text-center text-sm text-ink-2">
          {isRegister ? "Already registered? " : `New ${label.toLowerCase()}? `}
          <Link
            to={isRegister ? `/partner/login/${type}` : `/partner/register/${type}`}
            className="font-semibold text-brand-text"
          >
            {isRegister ? "Sign in" : "Register here"}
          </Link>
        </p>
      )}
    </div>
    </PartnerAuthFrame>
  )
}
