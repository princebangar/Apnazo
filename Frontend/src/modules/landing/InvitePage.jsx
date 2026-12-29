import { useEffect, useState } from "react"
import { useParams, useSearchParams } from "react-router-dom"
import { FONT_HREF } from "./content"
import { useSite } from "./siteContent"
import { Logo } from "@/shared/components/ApnazoLogo"
import "./home.css"

/*
 * The invite link a customer, a restaurant / store or a rider shares: apnazo.com/referral/CODE.
 * The same code brings a customer, a restaurant / store or a rider, so the page asks which app they want; a link shared for one
 * of them says so (?as=customer | partner | rider) and on Android goes straight to that app's Play Store page (once the apps are
 * live there). The code travels as the install referrer: each app reads it and fills it in at sign-up.
 * The code is never trusted here: the server checks it when the account is created.
 */
const APPS = [
  { as: "customer", key: "user", title: "Order on Apnazo", sub: "Food and groceries to your door" },
  { as: "partner", key: "partner", title: "Sell on Apnazo", sub: "Register your restaurant or store" },
  { as: "rider", key: "rider", title: "Deliver with Apnazo", sub: "Join as a delivery partner" },
]
const clean = (raw) => String(raw || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20)
const isAndroid = () => typeof navigator !== "undefined" && /android/i.test(navigator.userAgent || "")
const playLinkFor = (url, code) => `${url}${url.includes("?") ? "&" : "?"}referrer=${encodeURIComponent(`ref=${code}`)}`

export default function InvitePage() {
  const { code: raw } = useParams()
  const code = clean(raw)
  const [copied, setCopied] = useState(false)
  const { app } = useSite()
  const [params] = useSearchParams()
  const chosen = APPS.find((a) => a.as === params.get("as"))
  const linkOf = (a) => (code ? playLinkFor(app[a.key], code) : app[a.key])
  const store = chosen ? linkOf(chosen) : ""

  useEffect(() => {
    document.title = "You are invited to Apnazo"
    if (!document.querySelector(`link[href="${FONT_HREF}"]`)) {
      const l = document.createElement("link")
      l.rel = "stylesheet"
      l.href = FONT_HREF
      document.head.appendChild(l)
    }
    // straight on to the store on an Android phone, once the app is live there
    if (app.live && code && store && isAndroid()) {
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
        <p style={{ fontSize: 15, color: "#4b5563", margin: 0 }}>Order, sell or deliver with one invite code.</p>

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
          <div style={{ marginTop: 22, display: "grid", gap: 10 }}>
            {APPS.map((a) => {
              const main = a.as === (chosen?.as || "customer")
              return (
                <a key={a.as} href={linkOf(a)} style={{ display: "block", textAlign: "left", background: main ? "#c2410c" : "#fff", color: main ? "#fff" : "#1f2937", border: `1px solid ${main ? "#c2410c" : "#e5e7eb"}`, borderRadius: 16, padding: "12px 16px", textDecoration: "none" }}>
                  <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>{a.title}</span>
                  <span style={{ display: "block", fontSize: 13, marginTop: 2, color: main ? "#fff" : "#4b5563" }}>{a.sub}</span>
                </a>
              )
            })}
          </div>
        ) : (
          <p style={{ marginTop: 22, background: "#f3f4f6", color: "#374151", borderRadius: 999, padding: "12px 16px", fontSize: 14, fontWeight: 600 }}>
            The apps are launching soon on Google Play. Keep this code for when you sign up.
          </p>
        )}
      </section>
    </main>
  )
}
