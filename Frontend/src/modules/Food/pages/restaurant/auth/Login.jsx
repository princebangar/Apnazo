import { useEffect, useRef, useState } from "react"
import { useNavigate, Link } from "react-router-dom"
import { extractRawPhone } from "../../../../../utils/phone.util"
import { ArrowLeft } from "lucide-react"
import { restaurantAPI } from "@food/api"
import { AUTH_CARD } from "../../../../partner/components/PartnerAuthFrame"
import { AuthButton, PhoneField } from "../../../../partner/components/AuthFields"
import { isSellerApp, SELLER_APP_READY_EVENT } from "@food/utils/sellerApp"
import { clearModuleAuth } from "@food/utils/auth"

const DEFAULT_COUNTRY_CODE = "+91"

export default function RestaurantLogin() {
  const navigate = useNavigate()
  const phoneInputRef = useRef(null)
  const [formData, setFormData] = useState(() => {
    const saved = sessionStorage.getItem("restaurantLoginPhone")
    return {
      phone: saved ? extractRawPhone(saved) : "",
      countryCode: DEFAULT_COUNTRY_CODE,
    }
  })
  const [error, setError] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [isWebPortal, setIsWebPortal] = useState(() => !isSellerApp())
  useEffect(() => {
    const onBridgeReady = () => setIsWebPortal(false)
    window.addEventListener(SELLER_APP_READY_EVENT, onBridgeReady)
    return () => window.removeEventListener(SELLER_APP_READY_EVENT, onBridgeReady)
  }, [])

  const validatePhone = (phone) => {
    const digitsOnly = extractRawPhone(phone)
    if (!digitsOnly || digitsOnly.trim() === "") return "Enter your mobile number"
    if (digitsOnly.length !== 10) return "Enter all 10 digits"
    if (!["6", "7", "8", "9"].includes(digitsOnly[0])) return "Enter a valid mobile number"
    return ""
  }

  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 10)
    setFormData((prev) => ({ ...prev, phone: value }))
    sessionStorage.setItem("restaurantLoginPhone", value)
    if (error) setError(validatePhone(value))
  }

  const handleSendOTP = async (e) => {
    e?.preventDefault?.()
    if (isSending) return
    const phoneError = validatePhone(formData.phone)
    if (phoneError) {
      setError(phoneError)
      return
    }

    const fullPhone = `${formData.countryCode} ${extractRawPhone(formData.phone)}`.trim()

    try {
      setIsSending(true)
      // A new sign-in is a different seller until proved otherwise: drop the
      // session already in this browser, so an attempt that ends without a new
      // one (a new number sent to registration) never lands in the old panel.
      clearModuleAuth("restaurant")
      await restaurantAPI.sendOTP(fullPhone, "login")
      sessionStorage.setItem("restaurantAuthData", JSON.stringify({
        method: "phone",
        phone: fullPhone,
        isSignUp: false,
        module: "restaurant",
      }))
      navigate("/food/restaurant/otp")
    } catch (apiErr) {
      setError(apiErr?.response?.data?.error || apiErr?.response?.data?.message || "Failed to send OTP")
    } finally {
      setIsSending(false)
    }
  }

  return (
      <div className="space-y-6">
        {isWebPortal && (
          <Link to="/partner" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-ink">
            <ArrowLeft className="size-4" /> Change partner type
          </Link>
        )}
        <div>
          <h1 className="text-[28px] font-bold leading-tight text-ink">Sign in to your restaurant</h1>
          <p className="mt-1.5 text-[15px] text-ink-2">We&rsquo;ll send a 6-digit code to your registered number.</p>
        </div>

        <form onSubmit={handleSendOTP} noValidate className={`space-y-5 ${AUTH_CARD}`}>
          <PhoneField inputRef={phoneInputRef} value={formData.phone} onChange={handlePhoneChange} error={error} autoFocus={isWebPortal} />
          <AuthButton busy={isSending} busyText="Sending code..." disabled={formData.phone.length !== 10}>Send code</AuthButton>
        </form>

        {isWebPortal && (
          <p className="text-center text-sm text-ink-2">
            New restaurant?{" "}
            <Link to="/food/restaurant/signup" className="font-semibold text-brand-text hover:underline">Register here</Link>
          </p>
        )}
      </div>
  )
}
