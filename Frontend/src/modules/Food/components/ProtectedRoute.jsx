import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { hasModuleSession } from "@food/utils/auth";

/**
 * Role-based Protected Route Component
 * Only allows access if user is signed in for the specific module.
 *
 * Signed in = a live access token or a refresh token still on hand (hasModuleSession): the access token lasts only
 * minutes and the axios interceptor renews it on the next request. Checking the access token alone sent a restaurant
 * or store to the login page on the first click after it expired, with its session still good.
 * When a refresh is refused the interceptor clears the session and fires "authRefreshFailed": then this redirects.
 */
export default function ProtectedRoute({ children, requiredRole, loginPath = "/food/user/auth/login" }) {
  const location = useLocation();
  const [, setTick] = useState(0);

  // Re-check when the interceptor ends the session, or another tab signs in or out.
  useEffect(() => {
    if (!requiredRole) return undefined;
    const sync = () => setTick((n) => n + 1);
    window.addEventListener("authRefreshFailed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("authRefreshFailed", sync);
      window.removeEventListener("storage", sync);
    };
  }, [requiredRole]);

  // If no role required, allow access
  if (!requiredRole) {
    return children;
  }

  // If not signed in for this module, redirect to login
  if (!hasModuleSession(requiredRole)) {
    return <Navigate to={loginPath} state={{ from: location.pathname }} replace />;
  }

  return children;
}
