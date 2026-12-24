import { useEffect, useState } from "react"
import { Navigate, useLocation } from "react-router-dom"
import { hasModuleSession } from "@food/utils/auth"

// Signed in = a live access token or a refresh token still on hand (see hasModuleSession): an expired access token
// is renewed by the axios interceptor, so it is no reason to send the rider to the login page.
export default function ProtectedRoute({ children }) {
  const location = useLocation()
  const [, setTick] = useState(0)

  useEffect(() => {
    const sync = () => setTick((n) => n + 1)
    window.addEventListener("authRefreshFailed", sync)
    window.addEventListener("storage", sync)
    return () => {
      window.removeEventListener("authRefreshFailed", sync)
      window.removeEventListener("storage", sync)
    }
  }, [])

  if (!hasModuleSession("delivery")) {
    return <Navigate to="/food/delivery/login" state={{ from: location.pathname }} replace />
  }

  return children
}
