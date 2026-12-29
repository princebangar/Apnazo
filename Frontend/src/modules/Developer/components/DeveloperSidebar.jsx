import { NavLink } from "react-router-dom"
import { motion } from "framer-motion"
import { LogOut, PanelLeftClose, PanelLeftOpen, X } from "lucide-react"
import { developerAPI } from "../api"
import { MENU } from "../menu"

export default function DeveloperSidebar({ brand, user, open, collapsed, onClose, onToggleCollapse }) {
  const narrow = collapsed && !open // the mobile drawer is always full width
  const iconButton = "grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--dv-muted)] transition-colors hover:bg-[var(--dv-raised)] hover:text-[var(--dv-text)]"

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-[70] flex w-[min(17.5rem,calc(100vw-3rem))] shrink-0 flex-col border-r border-[var(--dv-line)] bg-[var(--dv-rail)] transition-[width,transform] duration-300 ease-[var(--dv-ease)] lg:static lg:z-auto lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "lg:w-[76px]" : "lg:w-[264px]"}`}
    >
      <div className={`flex h-[72px] shrink-0 items-center gap-3 ${narrow ? "justify-center px-2" : "px-5"}`}>
        <img src={brand.logo} alt="" onError={brand.onLogoError} className="h-10 w-10 shrink-0 rounded-lg object-contain" />
        {!narrow && (
          <span className="min-w-0 flex-1">
            <span className="dv-display block truncate text-[17px] font-extrabold leading-5">{brand.name}</span>
            <span className="dv-mono block text-xs text-[var(--dv-muted)]">developer</span>
          </span>
        )}
        <button type="button" onClick={onClose} aria-label="Close menu" className={`${iconButton} lg:hidden`}><X className="h-5 w-5" /></button>
      </div>

      <nav aria-label="Developer panel" className="dv-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-4 pt-2">
        {MENU.map((group, i) => (
          <div key={group.section || "top"} className={i ? (narrow ? "mt-3 border-t border-[var(--dv-line)] pt-3" : "mt-6") : ""}>
            {group.section && !narrow && <p className="mb-1.5 px-3 text-xs font-medium text-[var(--dv-muted)]">{group.section}</p>}
            <div className="space-y-1">
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to} to={to} end={end} onClick={onClose} title={narrow ? label : undefined} aria-label={narrow ? label : undefined}
                  className={({ isActive }) => `group relative flex h-10 items-center gap-3 rounded-lg text-sm font-medium transition-colors ${narrow ? "justify-center" : "px-3"} ${isActive ? "text-[var(--dv-text)]" : "text-[var(--dv-soft)] hover:text-[var(--dv-text)]"}`}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span layoutId="dv-nav" transition={{ type: "spring", stiffness: 420, damping: 36 }} className="absolute inset-0 rounded-lg border border-[var(--dv-line-strong)] bg-[var(--dv-raised)]" />
                      )}
                      <Icon className={`relative h-[18px] w-[18px] shrink-0 transition-transform duration-200 ${isActive ? "text-[var(--dv-accent)]" : "text-[var(--dv-muted)] group-hover:translate-x-0.5 group-hover:text-[var(--dv-text)]"}`} />
                      {!narrow && <span className="relative truncate">{label}</span>}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className={`shrink-0 border-t border-[var(--dv-line)] p-3 ${narrow ? "flex flex-col items-center gap-1" : "flex items-center gap-1"}`}>
        {!narrow && (
          <span className="min-w-0 flex-1 px-2">
            <span className="block truncate text-sm font-medium">{user?.name || "Developer"}</span>
            <span className="block truncate text-xs text-[var(--dv-muted)]">{user?.email}</span>
          </span>
        )}
        <button type="button" onClick={onToggleCollapse} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand" : "Collapse"} className={`${iconButton} hidden lg:grid`}>
          {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
        </button>
        <button type="button" onClick={developerAPI.logout} aria-label="Log out" title="Log out" className={`${iconButton} hover:!text-[var(--dv-bad)]`}>
          <LogOut className="h-[18px] w-[18px]" />
        </button>
      </div>
    </aside>
  )
}
