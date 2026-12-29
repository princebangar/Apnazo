import { useEffect, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { CornerDownLeft, ExternalLink, LogOut, Menu, Search } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@food/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@food/components/ui/dropdown-menu"
import { developerAPI } from "../api"
import { searchMenu } from "../menu"
import { useServer } from "../server"
import { Status } from "./Page"

function ServerStatus() {
  const { data, error } = useServer()
  if (!data && !error) return null
  if (error) return <Status tone="bad"><span title={error}>Not answering</span></Status>
  const good = data.health.status === "UP"
  return (
    <Status tone={good ? "ok" : "warn"} live={good}>
      {good ? "API up" : "Database down"}
    </Status>
  )
}

export default function DeveloperHeader({ user, onMenuClick }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState("")
  const [picked, setPicked] = useState(0)
  const results = searchMenu(query).flatMap((g) => g.items)
  const page = pathname.replace(/^\/developer\/?/, "").replace(/\/$/, "") || "dashboard"

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setSearching(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const close = (open) => {
    setSearching(open)
    if (!open) { setQuery(""); setPicked(0) }
  }
  const go = (to) => {
    close(false)
    navigate(to)
  }
  const onKeyDown = (e) => {
    if (e.key === "Enter" && results[picked]) return go(results[picked].to)
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (!step || !results.length) return undefined
    e.preventDefault()
    return setPicked((p) => (p + step + results.length) % results.length)
  }

  return (
    <header className="flex h-[72px] shrink-0 items-center gap-3 border-b border-[var(--dv-line)] px-4 md:px-8">
      <button type="button" onClick={onMenuClick} aria-label="Open menu" className="dv-btn dv-btn-quiet dv-btn-icon -ml-2 lg:hidden"><Menu className="h-5 w-5" /></button>
      <p className="dv-mono min-w-0 truncate text-sm">
        <Link to="/developer" className="hidden text-[var(--dv-muted)] hover:text-[var(--dv-text)] sm:inline">developer</Link>
        <span className="hidden text-[var(--dv-line-strong)] sm:inline"> / </span>{page}
      </p>

      <div className="ml-auto flex shrink-0 items-center gap-3 md:gap-5">
        <ServerStatus />
        <button type="button" onClick={() => setSearching(true)} aria-label="Go to a page" className="dv-btn !px-3 text-[var(--dv-muted)]">
          <Search className="h-4 w-4" />
          <span className="hidden w-28 text-left font-normal md:inline">Go to page</span>
          <kbd className="dv-mono hidden text-xs md:inline">Ctrl K</kbd>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="Account" className="dv-display grid h-9 w-9 place-items-center rounded-full bg-[var(--dv-accent)] text-sm font-extrabold text-[var(--dv-accent-ink)] transition-transform hover:scale-105">
              {(user?.name || user?.email || "D").charAt(0).toUpperCase()}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="z-[80] w-60 rounded-xl border-[var(--dv-line-strong)] bg-[var(--dv-raised)] p-1.5 text-[var(--dv-text)]">
            <div className="px-2.5 py-2">
              <span className="block truncate text-sm font-medium">{user?.name || "Developer"}</span>
              <span className="block truncate text-xs text-[var(--dv-muted)]">{user?.email}</span>
            </div>
            <DropdownMenuItem onClick={() => window.open("/", "_blank", "noopener")} className="cursor-pointer gap-2.5 px-2.5 py-2"><ExternalLink className="h-4 w-4" /> Open website</DropdownMenuItem>
            <DropdownMenuItem onClick={developerAPI.logout} className="cursor-pointer gap-2.5 px-2.5 py-2 text-[var(--dv-bad)] focus:text-[var(--dv-bad)]"><LogOut className="h-4 w-4" /> Log out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Dialog open={searching} onOpenChange={close}>
        <DialogContent aria-describedby={undefined} showCloseButton={false} className="z-[90] max-w-lg gap-0 overflow-hidden rounded-2xl border-[var(--dv-line-strong)] bg-[var(--dv-panel)] p-0 text-[var(--dv-text)]">
          <DialogTitle className="sr-only">Go to a page</DialogTitle>
          <div className="flex items-center gap-3 border-b border-[var(--dv-line)] px-4">
            <Search className="h-4 w-4 shrink-0 text-[var(--dv-accent)]" />
            <input
              autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setPicked(0) }} onKeyDown={onKeyDown}
              placeholder="Page or setting, e.g. payment" aria-label="Search pages" className="h-14 w-full bg-transparent text-base !outline-none placeholder:text-[#748193]"
            />
          </div>
          <div className="dv-scroll max-h-[26rem] overflow-y-auto p-2">
            {!results.length && <p className="py-8 text-center text-sm text-[var(--dv-muted)]">No page matches that</p>}
            {results.map(({ to, label, hint, icon: Icon }, i) => (
              <button key={to} type="button" onClick={() => go(to)} onPointerMove={() => setPicked(i)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${picked === i ? "bg-[var(--dv-raised)]" : ""}`}>
                <Icon className={`h-[18px] w-[18px] shrink-0 ${picked === i ? "text-[var(--dv-accent)]" : "text-[var(--dv-muted)]"}`} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{label}</span><span className="block truncate text-xs text-[var(--dv-muted)]">{hint}</span></span>
                {picked === i && <CornerDownLeft className="h-4 w-4 text-[var(--dv-muted)]" />}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </header>
  )
}
