import { useEffect, useState } from "react"
import { Outlet, useLocation } from "react-router-dom"
import { motion } from "framer-motion"
import { developerAPI, storedUser } from "../api"
import { useBrand } from "../brand"
import { ServerProvider } from "../server"
import DeveloperHeader from "./DeveloperHeader"
import DeveloperSidebar from "./DeveloperSidebar"

const COLLAPSED = "developer_sidebar_collapsed"
const readCollapsed = () => {
  try { return localStorage.getItem(COLLAPSED) === "1" } catch { return false }
}

export default function DeveloperLayout() {
  const brand = useBrand()
  const { pathname } = useLocation()
  const [user, setUser] = useState(storedUser)
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)

  // Checks the session as soon as the panel opens: a refused one is cleared by the API client, which shows the sign-in.
  useEffect(() => {
    developerAPI.me().then((d) => setUser(d.user)).catch(() => {})
  }, [])

  const toggleCollapse = () => {
    setCollapsed((c) => {
      try { localStorage.setItem(COLLAPSED, c ? "0" : "1") } catch { /* storage unavailable */ }
      return !c
    })
  }

  return (
    <ServerProvider>
      <div className="flex h-[100dvh] overflow-hidden bg-[var(--dv-bg)] text-[var(--dv-text)]">
        <div aria-hidden="true" onClick={() => setOpen(false)} className={`fixed inset-0 z-[60] bg-[#000000a6] transition-opacity duration-300 lg:hidden ${open ? "" : "pointer-events-none opacity-0"}`} />
        <DeveloperSidebar brand={brand} user={user} open={open} collapsed={collapsed} onClose={() => setOpen(false)} onToggleCollapse={toggleCollapse} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <DeveloperHeader user={user} onMenuClick={() => setOpen((o) => !o)} />
          {/* a new page starts at its top */}
          <main key={pathname} className="dv-scroll min-h-0 w-full flex-1 overflow-y-auto overflow-x-hidden">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="mx-auto max-w-[1240px] space-y-5 px-4 py-6 md:px-8 md:py-8">
              <Outlet />
            </motion.div>
          </main>
        </div>
      </div>
    </ServerProvider>
  )
}
