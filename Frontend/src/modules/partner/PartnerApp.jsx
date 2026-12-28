import { lazy, Suspense } from "react"
import { Link, Navigate, Outlet, Route, Routes, useParams } from "react-router-dom"
import { useFeatureFlags } from "@/config/featureFlags"
import { CircleHelp } from "lucide-react"
import BrandSplash from "@/shared/components/BrandSplash"
import { lazyWithPreload } from "@/shared/utils/lazyPreload"
import { runtimeReady } from "@/config/runtimeEnv"
import { HubBrand, PARTNER_TINT } from "./components/PartnerAuthFrame"

const ChoosePartner = lazyWithPreload("partner-hub", () => import("./pages/ChoosePartner"))
const PartnerLogin = lazyWithPreload("partner-login", () => runtimeReady().then(() => import("./pages/PartnerLogin")))
const PartnerApply = lazy(() => runtimeReady().then(() => import("./pages/PartnerApply")))
const PartnerStatus = lazy(() => runtimeReady().then(() => import("./pages/PartnerStatus")))

/**
 * /partner -- one door for everyone who sells on Apnazo.
 *
 *   /partner                 the Partner Hub: choose Restaurant or Store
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

/** The application form and its status: a plain header over the page. */
function HeaderPage() {
  return (
    <div className="pd-font min-h-screen overflow-x-hidden bg-canvas text-ink" style={PARTNER_TINT}>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4">
          <HubBrand small />
          <nav className="flex items-center gap-3">
            <Link to="/support" className="hidden items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-ink-2 hover:bg-surface-3 sm:inline-flex">
              <CircleHelp className="size-4" /> Need help?
            </Link>
            <Link to="/partner" className="rounded-xl bg-green px-4 py-2.5 text-sm font-bold text-white hover:bg-green-hover">Sign in</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-10 md:py-14"><Outlet /></main>
    </div>
  )
}

export default function PartnerApp() {
  return (
    <Suspense fallback={<BrandSplash />}>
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
