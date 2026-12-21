import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { restaurantAPI } from "@food/api"
import { clearModuleAuth } from "@food/utils/auth"
import { AUTH_CARD } from "../../../../partner/components/PartnerAuthFrame"
import { AuthButton, PhoneField } from "../../../../partner/components/AuthFields"

const DEFAULT_COUNTRY_CODE = "+91"

export default function RestaurantSignup() {
  const navigate = useNavigate()

  const [formData, setFormData] = useState({
    phone: "",
    countryCode: "+91",
    name: "",
  })
  const [errors, setErrors] = useState({
    phone: "",
    name: "",
  })
  const [isLoading, setIsLoading] = useState(false)
  const [apiError, setApiError] = useState("")
  const validatePhone = (phone) => {
    if (!phone || phone.trim() === "") return "Phone number required"
    const digitsOnly = phone.replace(/\D/g, "")
    if (digitsOnly.length !== 10) return "Must be 10 digits"
    if (!["6", "7", "8", "9"].includes(digitsOnly[0])) return "Invalid number"
    return ""
  }

  const validateName = (name) => {
    if (!name.trim()) return "Restaurant name is required"
    if (name.trim().length < 2) return "Must be at least 2 characters"
    if (name.trim().length > 50) return "Must be less than 50 characters"
    return ""
  }

  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 10)
    setFormData((prev) => ({ ...prev, phone: value }))
    if (errors.phone) setErrors((prev) => ({ ...prev, phone: validatePhone(value) }))
  }

  const handleNameChange = (e) => {
    const value = e.target.value
    setFormData((prev) => ({ ...prev, name: value }))
    if (errors.name) setErrors((prev) => ({ ...prev, name: validateName(value) }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)
    setApiError("")

    // Validate
    let hasErrors = false
    const newErrors = { phone: "", name: "" }

    const phoneError = validatePhone(formData.phone)
    newErrors.phone = phoneError
    if (phoneError) hasErrors = true

    const nameError = validateName(formData.name)
    newErrors.name = nameError
    if (nameError) hasErrors = true

    setErrors(newErrors)

    if (hasErrors) {
      setIsLoading(false)
      return
    }

    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim()

    try {
      // Registering is a new seller: drop any session already in this browser,
      // or onboarding opens inside the previous seller's panel.
      clearModuleAuth("restaurant")
      await restaurantAPI.sendOTP(fullPhone, "register")
      const authData = {
        method: "phone",
        phone: fullPhone,
        name: formData.name,
        isSignUp: true,
        module: "restaurant",
      }
      sessionStorage.setItem("restaurantAuthData", JSON.stringify(authData))
      navigate("/food/restaurant/otp")
    } catch (error) {
      setApiError(error?.response?.data?.message || error?.response?.data?.error || "Failed to send OTP.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
      <div className="space-y-6">
        <div>
          <h1 className="text-[28px] font-bold leading-tight text-ink">Register your restaurant</h1>
          <p className="mt-1.5 text-[15px] text-ink-2">Verify your number first. It becomes your sign-in.</p>
        </div>

        <form onSubmit={handleSubmit} noValidate className={`space-y-5 ${AUTH_CARD}`}>
          <div>
            <label htmlFor="restaurant-name" className="mb-2 block text-sm font-medium text-ink">Restaurant name</label>
            <input
              id="restaurant-name"
              type="text"
              name="name"
              placeholder="Enter restaurant name"
              value={formData.name}
              onChange={handleNameChange}
              className={`h-[52px] w-full rounded-xl border bg-surface px-4 text-base font-medium text-ink outline-none transition placeholder:font-normal placeholder:text-ink-3/80 focus:border-brand focus:ring-4 focus:ring-brand/10 ${errors.name ? "border-danger" : "border-line-strong"}`}
            />
            {errors.name && <p role="alert" className="mt-2 text-[13px] text-danger">{errors.name}</p>}
          </div>
          <PhoneField label="Owner's mobile number" value={formData.phone} onChange={handlePhoneChange} error={errors.phone || apiError} />
          <AuthButton busy={isLoading} busyText="Sending code..." disabled={formData.phone.length !== 10 || formData.name.length < 2}>Send code</AuthButton>
        </form>

        <p className="text-center text-sm text-ink-2">
          Already registered?{" "}
          <button type="button" onClick={() => navigate("/food/restaurant/login")} className="font-semibold text-brand-text hover:underline">Sign in</button>
        </p>
      </div>
  )
}
