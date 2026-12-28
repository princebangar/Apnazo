import { useLayoutEffect } from "react"
import { holdSplash } from "@/shared/utils/splash"

/**
 * The Suspense fallback of the public and partner pages. It keeps the white splash (index.html, shared/utils/splash.js)
 * open during the first load, and brings it back for a long wait later on. A short wait shows only this plain page.
 */
export default function BrandSplash() {
  useLayoutEffect(() => holdSplash(), [])
  return <div style={{ minHeight: "100dvh", background: "#f8fcf5" }} aria-busy="true" />
}
