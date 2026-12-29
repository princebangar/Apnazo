import { Flag, ImageIcon, KeyRound, LayoutDashboard, Smartphone, Users } from "lucide-react"

/** The sidebar, the header's path and the search all read this. */
export const MENU = [
  { items: [{ to: "/developer", label: "Dashboard", icon: LayoutDashboard, end: true, hint: "Server, database and module status" }] },
  { section: "Platform", items: [{ to: "/developer/feature-flags", label: "Feature Flags", icon: Flag, hint: "Switch whole modules on or off" }] },
  {
    section: "Configuration",
    items: [
      { to: "/developer/keys", label: "Environment & Keys", icon: KeyRound, hint: "Payment, SMS, email, maps and server settings" },
      { to: "/developer/app-keys", label: "Mobile App Keys", icon: Smartphone, hint: "Signing passwords of the Android apps" },
      { to: "/developer/image-storage", label: "Image Storage", icon: ImageIcon, hint: "Where uploaded pictures are kept" },
    ],
  },
  { section: "Access", items: [{ to: "/developer/accounts", label: "Developers", icon: Users, hint: "Who can open this panel" }] },
]

export const searchMenu = (query) => {
  const q = query.trim().toLowerCase()
  return MENU.map((group) => ({ ...group, items: group.items.filter((i) => !q || `${group.section || ""} ${i.label} ${i.hint}`.toLowerCase().includes(q)) }))
    .filter((group) => group.items.length)
}
