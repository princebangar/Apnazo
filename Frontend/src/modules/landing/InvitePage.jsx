import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { FONT_HREF } from "./content"
import { useSite } from "./siteContent"
import { Logo } from "@/shared/components/ApnazoLogo"
import "./home.css"

/*
 * The invite link a customer, a restaurant / store or a rider shares: apnazo.com/r/CODE.
 * On Android (once the app is on Google Play) it opens the store listing with the code as the install referrer, so the
 * Apnazo app reads it on first launch and fills it in at sign-up; anywhere else it shows the code to type in.
 * The code is never trusted here: the server checks it when the account is created.
 */
const clean = (raw) => String(raw || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20)
const isAndroid = () => typeof navigator !== "undefined" && /android/i.test(navigator.userAgent || "")
const playLinkFor = (url, code) => `${url}${url.includes("?") ? "&" : "?"}referrer=${encodeURIComponent(`ref=${code}`)}`

export default function InvitePage() {
  const { code: raw } = useParams()
  const code = clean(raw)
  const [copied, setCopied] = useState(false)
  const { app } = useSite()
  const store = code ? playLinkFor(app.user, code) : app.user

  useEffect(() => {
    document.title = "You are invited to Apnazo"
    if (!document.querySelector(`link[href="${FONT_HREF}"]`)) {
      const l = document.createElement("link")
      l.rel = "stylesheet"
      l.href = FONT_HREF
      document.head.appendChild(l)
    }
    // straight on to the store on an Android phone, once the app is live there
    if (app.live && code && isAndroid()) {
      const t = setTimeout(() => window.location.replace(store), 900)
      return () => clearTimeout(t)
    }
    return undefined
  }, [app.live, code, store])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "#F1F8EC", fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <section style={{ width: "100%", maxWidth: 420, background: "#fff", borderRadius: 24, padding: 28, boxShadow: "0 20px 50px rgba(120, 60, 20, 0.12)", textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center" }}><Logo size={56} /></div>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: "#1f2937", margin: "18px 0 6px" }}>You are invited to Apnazo</h1>
        <p style={{ fontSize: 15, color: "#4b5563", margin: 0 }}>Food, groceries, rides, home services and more, in one app.</p>

        {code ? (
          <>
            <p style={{ fontSize: 13, color: "#6b7280", margin: "22px 0 8px" }}>Your invite code</p>
            <button
              type="button"
              onClick={copy}
              aria-label={`Copy invite code ${code}`}
              style={{ width: "100%", border: "2px dashed #ef5f12", background: "#FFF1E8", borderRadius: 16, padding: "14px 12px", fontSize: 28, fontWeight: 800, letterSpacing: 4, color: "#c2410c", cursor: "pointer" }}
            >
              {code}
            </button>
            <p style={{ fontSize: 12, color: copied ? "#15803d" : "#6b7280", margin: "8px 0 0" }}>{copied ? "Copied" : "Tap to copy. Enter it when you sign up."}</p>
          </>
        ) : (
          <p style={{ fontSize: 14, color: "#b45309", margin: "22px 0 0" }}>This invite link is not complete. Ask your friend to send it again.</p>
        )}

        {app.live ? (
          <a href={store} style={{ display: "block", marginTop: 22, background: "#ef5f12", color: "#fff", borderRadius: 999, padding: "14px 18px", fontSize: 16, fontWeight: 700, textDecoration: "none" }}>
            Get the app
          </a>
        ) : (
          <p style={{ marginTop: 22, background: "#f3f4f6", color: "#374151", borderRadius: 999, padding: "12px 16px", fontSize: 14, fontWeight: 600 }}>
            The app is launching soon on Google Play. Keep this code for when you sign up.
          </p>
        )}
      </section>
    </main>
  )
}
