import { useEffect, useState } from "react"
import PartnerAuthFrame from "../../../../partner/components/PartnerAuthFrame"
import frameArt from "@food/assets/partner/login_restaurant_v2.webp"
import Login from "./Login"
import OTP from "./OTP"
import Signup from "./Signup"

const PAGES = { login: Login, otp: OTP, signup: Signup }

/**
 * Sign-in, code and sign-up in one piece. The photo and the frame stay on screen while the form inside changes, so
 * moving from the number to the code never shows a loader or an empty page.
 */
export default function RestaurantAuth({ page }) {
  const Page = PAGES[page]
  const isSignup = page === "signup"
  const [keyboardInset, setKeyboardInset] = useState(0)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return undefined
    const update = () => {
      const covered = Math.max(0, window.innerHeight - viewport.height)
      setKeyboardInset(covered > 120 ? covered : 0)
    }
    update()
    viewport.addEventListener("resize", update)
    return () => viewport.removeEventListener("resize", update)
  }, [])

  useEffect(() => {
    // What comes after the code, fetched while the person types it.
    if (page !== "otp") return
    import("@food/pages/restaurant/OrdersMain").catch(() => {})
    import("@food/pages/restaurant/Onboarding").catch(() => {})
  }, [page])

  return (
    <PartnerAuthFrame
      kind="restaurant"
      image={frameArt}
      title={isSignup ? "Bring your restaurant online" : "Run your kitchen from one screen"}
      subtitle={isSignup
        ? "Verify your number, tell us about your restaurant, and start selling once it is approved."
        : "Accept orders, update your menu and track every rupee, across all your outlets."}
      points={["Live order alerts", "Menu and offers", "Several outlets, one login", "Payouts to your bank"]}
      bottomInset={keyboardInset}
    >
      <Page />
    </PartnerAuthFrame>
  )
}
