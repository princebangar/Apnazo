import { Copy, Users } from "lucide-react"
import { toast } from "sonner"
import { developerAPI } from "../api"
import { LoadState, PageHeader, Panel, RefreshButton, Status, useLoad } from "../components/Page"

const COMMANDS = [
  { label: "Add a developer, or set a new password", text: "npm run seed:developer -- <email> <password>" },
  { label: "Take access away", text: "npm run admin:developer -- <email> --off" },
]

const copy = async (text) => {
  try {
    await navigator.clipboard.writeText(text)
    toast.success("Command copied")
  } catch {
    toast.error("Could not copy")
  }
}

export default function Accounts() {
  const state = useLoad(developerAPI.accounts, "Could not load developer accounts")
  const { data, loading, reload } = state

  return (
    <>
      <PageHeader
        icon={Users} title="Developers"
        description="Accounts that can open this panel. They are not listed in the admin panel, and only someone with access to the server can add or remove one."
        action={<RefreshButton loading={loading} onClick={reload} />}
      />
      <LoadState {...state}>
        {() => (
          <>
            <Panel className="!p-0">
              {data.accounts.length === 0 && <p className="p-5 text-sm text-[var(--dv-muted)]">No developer accounts.</p>}
              <ul className="divide-y divide-[var(--dv-line)]">
                {data.accounts.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                    <span className="dv-tile dv-display h-10 w-10 font-extrabold">{(a.name || a.email).charAt(0).toUpperCase()}</span>
                    <span className="min-w-0 flex-1 basis-48">
                      <span className="block truncate text-sm font-medium">{a.name}</span>
                      <span className="block truncate text-sm text-[var(--dv-muted)]">{a.email}</span>
                    </span>
                    <span className="text-sm text-[var(--dv-muted)]">{a.lastLoginAt ? `Signed in ${new Date(a.lastLoginAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : "Never signed in"}</span>
                    <Status tone={a.isActive ? "ok" : "bad"} className="w-28">{a.isActive ? "Active" : "Deactivated"}</Status>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel>
              <h2 className="dv-display text-lg font-bold">Change who has access</h2>
              <p className="mt-1 text-sm text-[var(--dv-muted)]">Run these in the Backend-v2 folder.</p>
              <div className="mt-4 space-y-3">
                {COMMANDS.map((c) => (
                  <div key={c.text} className="flex items-center gap-3 rounded-lg border border-[var(--dv-line)] bg-[var(--dv-rail)] py-2 pl-4 pr-2">
                    <div className="min-w-0 flex-1">
                      <span className="block text-xs text-[var(--dv-muted)]">{c.label}</span>
                      <code className="dv-mono dv-scroll block overflow-x-auto whitespace-nowrap py-1 text-sm">{c.text}</code>
                    </div>
                    <button type="button" onClick={() => copy(c.text)} aria-label={`Copy: ${c.label}`} className="dv-btn dv-btn-quiet dv-btn-icon"><Copy className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            </Panel>
          </>
        )}
      </LoadState>
    </>
  )
}
