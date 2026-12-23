import { useState, useEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { AlertCircle, ShieldCheck, ArrowLeft } from "lucide-react"
import { Button } from "@food/components/ui/button"
import { restaurantAPI } from "@food/api"
import {
  clearModuleAuth,
  setAuthData as setRestaurantAuthData,
  setRestaurantPendingPhone,
} from "@food/utils/auth"
import { checkOnboardingStatus, isRestaurantOnboardingComplete } from "@food/utils/onboardingUtils"
import { motion, AnimatePresence } from "framer-motion"
import { AUTH_CARD } from "../../../../partner/components/PartnerAuthFrame"
import { AuthButton, OtpBoxes, codeErrorText, emptyCode } from "../../../../partner/components/AuthFields"
import { formatDisplayPhone } from "../../../../../utils/phone.util"
import { preloadPages } from "@/shared/utils/lazyPreload"

const readAuthData = () => {
  try { return JSON.parse(sessionStorage.getItem("restaurantAuthData")) } catch { return null }
}

const contactOf = (data) => {
  if (data?.method === "email" && data.email) return data.email
  const parts = data?.phone?.match(/(\+\d+)\s*(.+)/)
  return parts ? `${parts[1]} ${parts[2].replace(/\D/g, "")}` : data?.phone || ""
}

export default function RestaurantOTP() {
  const navigate = useNavigate()

  const [otp, setOtp] = useState(emptyCode)
  const [isLoading, setIsLoading] = useState(false)
  const [codeWrong, setCodeWrong] = useState(false)
  const [resendTimer, setResendTimer] = useState(60)
  // Read at once, not in an effect: a first render without it left the page empty for a moment.
  const [authData] = useState(readAuthData)
  const contactInfo = contactOf(authData)
  const [pendingMessage, setPendingMessage] = useState("")
  const [isRejected, setIsRejected] = useState(false)
  const [rejectionReason, setRejectionReason] = useState("")
  const hasSubmittedRef = useRef(false)

  useEffect(() => {
    if (!authData) {
      navigate("/food/restaurant/login", { replace: true })
    }
  }, [navigate, authData])

  // The panel's first pages load while the code is typed, so the panel opens straight after it.
  useEffect(() => { preloadPages("panel:OrdersMain", "panel:Dashboard") }, [])

  // Counts down after the first code and after every resend.
  useEffect(() => {
    if (resendTimer <= 0) return undefined
    const timer = setTimeout(() => setResendTimer((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendTimer])

  const handleVerify = async (otpValue = null) => {
    const code = otpValue || otp.join("")
    /*
     * One verification per code, whichever path asks for it.
     *
     * The ref was never set to true anywhere, so this guard could not block
     * anything, and the auto-submit effect below was additionally exempted by
     * `&& !otpValue` -- which is the path it actually fires through. A verified
     * OTP is deleted server-side, being single-use, so the first request
     * succeeded and every repeat came back 401 "OTP not found". The logs show
     * three calls for one login: a 200 from the OTP screen, then two 401s
     * referred from the page it had already navigated to.
     */
    if (hasSubmittedRef.current) return
    if (code.length !== otp.length) {
      toast.error(`Enter all ${otp.length} digits`)
      hasSubmittedRef.current = false
      return
    }

    hasSubmittedRef.current = true
    setIsLoading(true)
    setCodeWrong(false)

    try {
      if (!authData) throw new Error("Session expired.")
      const phone = authData.method === "phone" ? authData.phone : null
      const email = authData.method === "email" ? authData.email : null
      const purpose = authData.isSignUp ? "register" : "login"

      const response = await restaurantAPI.verifyOTP(phone, code, purpose, null, email)
      const data = response?.data?.data || response?.data
      const needsRegistration = data?.needsRegistration === true
      const normalizedPhone = data?.phone || phone

      if (data?.pendingApproval === true) {
        setIsLoading(false)
        setPendingMessage(data.message)
        setIsRejected(data.isRejected || false)
        setRejectionReason(data.rejectionReason || "")
        if (data.isRejected) {
          setRestaurantPendingPhone(data.phone || phone)
          if (data.restaurant) {
            try {
              sessionStorage.setItem("rejectedRestaurantData", JSON.stringify(data.restaurant))
            } catch (e) {
              console.error("Error storing rejectedRestaurantData:", e)
            }
          }
        }
        return
      }

      if (needsRegistration) {
        // A new number: no previous seller's session may carry into onboarding.
        clearModuleAuth("restaurant")
        setRestaurantPendingPhone(normalizedPhone)
        sessionStorage.removeItem("restaurantAuthData")
        sessionStorage.removeItem("restaurantLoginPhone")
        navigate("/food/restaurant/onboarding", { replace: true })
        return
      }

      const accessToken = data?.accessToken
      const refreshToken = data?.refreshToken ?? null
      const restaurant = data?.user ?? data?.restaurant

      if (accessToken && restaurant) {
        setRestaurantAuthData("restaurant", accessToken, restaurant, refreshToken)
        try { sessionStorage.removeItem("restaurant_panel_approved") } catch { /* no storage */ }
        window.dispatchEvent(new Event("restaurantAuthChanged"))
        sessionStorage.removeItem("restaurantAuthData")
        sessionStorage.removeItem("restaurantLoginPhone")

        setTimeout(async () => {
          if (authData?.isSignUp) {
            navigate("/food/restaurant/onboarding", { replace: true })
          } else {
            try {
              if (!isRestaurantOnboardingComplete(restaurant)) {
                const incompleteStep = await checkOnboardingStatus()
                if (incompleteStep) {
                  navigate(`/food/restaurant/onboarding?step=${incompleteStep}`, { replace: true })
                  return
                }
              }
              navigate("/food/restaurant", { replace: true })
            } catch (err) { navigate("/food/restaurant", { replace: true }) }
          }
        }, 0)
      }
    } catch (err) {
      const message = err?.response?.data?.message || err?.response?.data?.error || err?.message || "Invalid OTP."
      if (/pending approval/i.test(message)) {
        const pendingPhone = authData?.phone || authData?.email || contactInfo
        if (pendingPhone) setRestaurantPendingPhone(pendingPhone)
        sessionStorage.removeItem("restaurantAuthData")
        sessionStorage.removeItem("restaurantLoginPhone")
        navigate("/food/restaurant/pending-verification", {
          replace: true, state: { phone: pendingPhone || "" },
        })
        return
      }
      // The boxes go empty and take the focus back on the first one (OtpBoxes).
      toast.error(codeErrorText(message))
      setCodeWrong(true)
      setOtp(emptyCode())
      hasSubmittedRef.current = false
    } finally { setIsLoading(false) }
  }

  const handleResend = async () => {
    if (resendTimer > 0) return
    setIsLoading(true)
    setCodeWrong(false)
    try {
      if (!authData) throw new Error("Session expired.")
      const purpose = authData.isSignUp ? "register" : "login"
      const phone = authData.method === "phone" ? authData.phone : null
      const email = authData.method === "email" ? authData.email : null
      await restaurantAPI.sendOTP(phone, purpose, email)
      setResendTimer(60)
      toast.success("A new code is on its way")
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not send a new code.")
    }
    setIsLoading(false)
    // A resend issues a new code, so the one-submission-per-code guard has to
    // reopen -- otherwise the first attempt latches it and the fresh code can
    // never be submitted.
    hasSubmittedRef.current = false
    setOtp(emptyCode())
  }

  if (!authData) return null

  return (
        <div className="flex w-full flex-col">
          {!pendingMessage && (
            <div className="mb-6">
              <button type="button" onClick={() => navigate(authData.isSignUp ? "/food/restaurant/signup" : "/food/restaurant/login", { replace: true })} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
                <ArrowLeft className="size-4" /> Change number
              </button>
              <h1 className="text-[28px] font-bold leading-tight text-ink">Enter the code</h1>
              <p className="mt-1.5 text-[15px] text-ink-2">
                Sent to <span className="font-semibold text-ink">{contactInfo}</span>{" "}
                <button type="button" onClick={() => navigate(authData.isSignUp ? "/food/restaurant/signup" : "/food/restaurant/login", { replace: true })} className="font-medium text-brand-text hover:underline">Change</button>
              </p>
            </div>
          )}

          <AnimatePresence mode="wait">
            {!pendingMessage ? (
              <form
                key="input-view"
                onSubmit={(e) => { e.preventDefault(); handleVerify() }}
                className={`space-y-5 ${AUTH_CARD}`}
              >
                <OtpBoxes
                  digits={otp}
                  onChange={(next) => { setOtp(next); setCodeWrong(false) }}
                  onComplete={handleVerify}
                  disabled={isLoading}
                  invalid={codeWrong}
                />
                <AuthButton busy={isLoading} busyText="Checking..." disabled={otp.some((d) => !d)}>Verify and continue</AuthButton>
                <p className="text-center text-sm text-ink-2">
                  Didn&rsquo;t get it?{" "}
                  {resendTimer > 0 ? (
                    <span className="tabular-nums text-ink-3">Resend in {resendTimer}s</span>
                  ) : (
                    <button type="button" onClick={handleResend} disabled={isLoading} className="font-semibold text-brand-text hover:underline">Resend code</button>
                  )}
                </p>
              </form>
            ) : (
              <motion.div
                key="pending-view"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center space-y-8"
              >
                <div className={`w-20 h-20 mx-auto rounded-3xl flex items-center justify-center shadow-xl transform rotate-12 ${isRejected ? "bg-red-50 text-red-600 border border-red-100" : "bg-surface text-ink border border-line-strong"}`}>
                   {isRejected ? <AlertCircle size={40} className="-rotate-12" /> : <ShieldCheck size={40} className="-rotate-12" />}
                </div>

                <div className="space-y-3">
                  <h3 className={`text-[26px] font-bold tracking-tight ${isRejected ? "text-red-600" : "text-ink"}`}>
                     {isRejected ? "Registration Denied" : "Pending Approval"}
                  </h3>
                  <p className="text-sm font-medium text-ink-3 leading-relaxed">
                     {pendingMessage}
                  </p>
                </div>

                {isRejected && rejectionReason && (
                   <div className="bg-red-50 p-5 rounded-2xl border border-red-100">
                      <p className="text-xs font-bold text-red-500 uppercase tracking-wider mb-1">Feedback</p>
                      <p className="text-sm text-red-700 font-medium">"{rejectionReason}"</p>
                   </div>
                )}

                <div className="pt-6 flex flex-col gap-4">
                   {isRejected && (
                      <Button
                        onClick={() => {
                          try {
                            const rawData = sessionStorage.getItem("rejectedRestaurantData")
                            if (rawData) {
                              const r = JSON.parse(rawData)
                              const mapped = {
                                step1: {
                                  restaurantName: r.restaurantName || "",
                                  pureVegRestaurant: typeof r.pureVegRestaurant === 'boolean' ? r.pureVegRestaurant : null,
                                  ownerName: r.ownerName || "",
                                  ownerEmail: r.ownerEmail || "",
                                  ownerPhone: formatDisplayPhone(r.ownerPhone || contactInfo || ""),
                                  primaryContactNumber: formatDisplayPhone(r.primaryContactNumber || ""),
                                  zoneId: r.zoneId || "",
                                  location: {
                                    formattedAddress: r.location?.formattedAddress || r.location?.address || "",
                                    addressLine1: r.location?.addressLine1 || r.addressLine1 || "",
                                    addressLine2: r.location?.addressLine2 || r.addressLine2 || "",
                                    area: r.location?.area || r.area || "",
                                    city: r.location?.city || r.city || "",
                                    state: r.location?.state || r.state || "",
                                    pincode: r.location?.pincode || r.pincode || "",
                                    landmark: r.location?.landmark || r.landmark || "",
                                    latitude: r.location?.latitude || (r.location?.coordinates ? r.location.coordinates[1] : ""),
                                    longitude: r.location?.longitude || (r.location?.coordinates ? r.location.coordinates[0] : "")
                                  }
                                },
                                step2: {
                                  menuImages: r.menuImages || [],
                                  profileImage: r.profileImage || null,
                                  cuisines: r.cuisines || [],
                                  estimatedDeliveryTime: r.estimatedDeliveryTime || "",
                                  openingTime: r.openingTime || "",
                                  closingTime: r.closingTime || "",
                                  openDays: r.openDays || []
                                },
                                step3: {
                                  panNumber: r.panNumber || "",
                                  nameOnPan: r.nameOnPan || "",
                                  panImage: r.panImage || null,
                                  gstRegistered: typeof r.gstRegistered === 'boolean' ? r.gstRegistered : false,
                                  gstNumber: r.gstNumber || "",
                                  gstLegalName: r.gstLegalName || "",
                                  gstAddress: r.gstAddress || "",
                                  gstImage: r.gstImage || null,
                                  fssaiNumber: r.fssaiNumber || "",
                                  fssaiExpiry: r.fssaiExpiry ? String(r.fssaiExpiry).split("T")[0] : "",
                                  fssaiImage: r.fssaiImage || null,
                                  accountNumber: r.accountNumber || "",
                                  confirmAccountNumber: r.accountNumber || "",
                                  ifscCode: r.ifscCode || "",
                                  accountHolderName: r.accountHolderName || "",
                                  accountType: r.accountType || ""
                                },
                                currentStep: 1,
                                timestamp: Date.now()
                              }
                              localStorage.setItem("restaurant_onboarding_data", JSON.stringify(mapped))
                            }
                          } catch (e) {
                            console.error("Error setting onboarding local storage:", e)
                          }
                          navigate("/food/restaurant/onboarding", { replace: true, state: { phone: (authData?.method === "web" ? "" : contactInfo) || authData?.phone || authData?.email || "", isRejected: true, rejectionReason } })
                        }}
                        className="w-full h-12 rounded-xl font-bold bg-red-600 hover:bg-red-700 text-white shadow-lg"
                      >
                        RE-APPLY NOW
                      </Button>
                   )}
                   <button 
                    onClick={() => navigate("/food/restaurant/login")} 
                    className="text-xs font-bold text-ink-3 uppercase tracking-widest hover:text-ink transition-all"
                   >
                    BACK TO LOGIN
                   </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

        </div>
  )
}
