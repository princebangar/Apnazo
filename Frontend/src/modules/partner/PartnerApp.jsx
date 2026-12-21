import { lazy, Suspense } from "react"
import { Link, Navigate, Outlet, Route, Routes, useParams } from "react-router-dom"
import { useFeatureFlags } from "@/config/featureFlags"
import { CircleHelp, Loader2 } from "lucide-react"

const ChoosePartner = lazy(() => import("./pages/ChoosePartner"))
const PartnerLogin = lazy(() => import("./pages/PartnerLogin"))
const PartnerApply = lazy(() => import("./pages/PartnerApply"))
const PartnerStatus = lazy(() => import("./pages/PartnerStatus"))

/**
 * /partner -- one door for everyone who sells on Apnazo.
 *
 *   /partner                 choose Restaurant, Store or Medical store
 *   /partner/login/:type     sign in: phone and OTP
 *   /partner/register/:type  register a new store: phone and OTP, then apply
 *                            (restaurants go to their own login and sign-up)
 *   /partner/apply/:type     the application, new or being fixed
 *   /partner/status          waiting for review, rejected, or approved
 */
// Master > Feature flags: a store type whose module is switched off goes back to the chooser.
const MODULE_OF = { restaurant: "food", store: "qc", medical: "qc" }
function TypeGate({ children }) {
  const { type } = useParams()
  const flags = useFeatureFlags()
  return flags[MODULE_OF[type]] === false ? <Navigate to="/partner" replace /> : children
}

const Loading = () => (
  <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-ink-3">
    <Loader2 className="size-4 animate-spin" /> Loading
  </div>
)

/** The application form and its status: a plain header over the page. */
function HeaderPage() {
  return (
    <div className="pd-font min-h-screen overflow-x-hidden bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4">
          <Link to="/partner"><img src="/apnazo-partner-logo.png" alt="Apnazo Partner" className="size-16 object-contain" /></Link>
          <nav className="flex items-center gap-3">
            <Link to="/support" className="hidden items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface-3 sm:inline-flex">
              <CircleHelp className="size-4" /> Need help?
            </Link>
            <Link to="/partner" className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand hover:bg-brand-hover">Sign in</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-10 md:py-14"><Outlet /></main>
    </div>
  )
}

export default function PartnerApp() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route index element={<ChoosePartner />} />
        <Route path="login/:type" element={<TypeGate><PartnerLogin mode="login" /></TypeGate>} />
        <Route path="register/:type" element={<TypeGate><PartnerLogin mode="register" /></TypeGate>} />
        <Route element={<HeaderPage />}>
          <Route path="apply/:type" element={<TypeGate><PartnerApply /></TypeGate>} />
          <Route path="status" element={<PartnerStatus />} />
        </Route>
        <Route path="*" element={<Navigate to="/partner" replace />} />
      </Routes>
    </Suspense>
  )
}
