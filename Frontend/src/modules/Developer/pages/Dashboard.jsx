import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, LayoutDashboard } from "lucide-react"
import { LoadState, PageHeader, Panel, RefreshButton, Status } from "../components/Page"
import SystemMap from "../components/SystemMap"
import { MODULES } from "../modules"
import { useServer } from "../server"

const two = (n) => String(n).padStart(2, "0")

/** Counts on from the server's own figure, so it moves between two answers. */
function Uptime({ seconds, at }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const s = seconds + Math.max(0, Math.floor((now - at) / 1000))
  const days = Math.floor(s / 86400)
  return <>{days > 0 && `${days}d `}{two(Math.floor((s % 86400) / 3600))}:{two(Math.floor((s % 3600) / 60))}:{two(s % 60)}</>
}

const Fact = ({ label, children }) => (
  <div className="flex items-center justify-between gap-4 border-b border-[var(--dv-line)] py-3 text-sm last:border-0 last:pb-0">
    <dt className="text-[var(--dv-muted)]">{label}</dt>
    <dd className="text-right">{children}</dd>
  </div>
)

export default function Dashboard() {
  const server = useServer()
  const { data, error, loading, reload } = server

  return (
    <>
      <PageHeader icon={LayoutDashboard} title="Dashboard" description="The API server behind the apps and the website. Updates by itself every 20 seconds." action={<RefreshButton loading={loading} onClick={reload} />} />
      <LoadState {...server}>
        {() => {
          const dbUp = data.health.mongo === "connected"
          return (
            <>
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)]">
                <Panel className="flex items-center sm:p-7">
                  <SystemMap flags={data.flags} apiUp={!error} databaseUp={dbUp} />
                </Panel>
                <Panel>
                  <h2 className="dv-display mb-2 text-lg font-bold">Server</h2>
                  <dl>
                    <Fact label="Database (MongoDB)"><Status tone={dbUp ? "ok" : "bad"}>{dbUp ? "Connected" : data.health.mongo}</Status></Fact>
                    <Fact label="Redis"><Status tone={["ok", "connected"].includes(data.health.redis) ? "ok" : data.health.redis === "disabled" ? "idle" : "bad"}>{data.health.redis === "disabled" ? "Not used" : data.health.redis}</Status></Fact>
                    <Fact label="Environment"><span className="dv-mono">{data.server.environment}</span></Fact>
                    <Fact label="Version"><span className="dv-mono">{data.server.version}</span></Fact>
                    <Fact label="Node"><span className="dv-mono">{data.server.node}</span></Fact>
                    <Fact label="Running for"><span className="dv-mono"><Uptime seconds={data.server.uptimeSeconds} at={data.at} /></span></Fact>
                    <Fact label="Memory"><span className="dv-mono">{data.server.memoryMb} MB</span></Fact>
                    <Fact label="Server time"><span className="dv-mono">{new Date(data.server.time).toLocaleString("en-IN")}</span></Fact>
                  </dl>
                </Panel>
              </div>

              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="dv-display text-lg font-bold">Modules</h2>
                  <Link to="/developer/feature-flags" className="group inline-flex items-center gap-1.5 text-sm font-medium text-[var(--dv-accent)]">Change <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></Link>
                </div>
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {MODULES.map((m) => {
                    const on = data.flags[m.key]
                    return (
                      <li key={m.key} className={`dv-panel flex items-center gap-3 p-4 ${on ? "" : "!bg-transparent"}`}>
                        <span className={`dv-tile h-10 w-10 ${on ? "" : "!text-[var(--dv-muted)]"}`}><m.icon className="h-[18px] w-[18px]" /></span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium" title={m.label}>{m.label}</span>
                          <Status tone={on ? "ok" : "idle"}>{on ? "On" : "Off"}</Status>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            </>
          )
        }}
      </LoadState>
    </>
  )
}
