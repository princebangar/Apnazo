import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useOutletContext } from "react-router-dom"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { ArrowRight, CheckCircle2, ChefHat, Circle, ClipboardList, Clock, IndianRupee, PackageCheck, Plus, RefreshCw, ShoppingBag, Star, Store, Timer, TrendingUp, Truck, Wallet, XCircle } from "lucide-react"
import { restaurantAPI } from "@food/api"
import BottomNavOrders from "@food/components/restaurant/BottomNavOrders"
import { cx, inr, isQcStore, PdAvatar, PdBadge, PdButton, PdCard, PdCardHeader, PdEmpty, PdLink, PdProgress, PdSkeleton, PdStat, timeAgo } from "@food/components/restaurant/ui/PartnerUi"

const BASE = "/food/restaurant"
const REFRESH_MS = 60_000
const AXIS = { fontSize: 11, tickLine: false, axisLine: false, stroke: "var(--pd-ink-3)" }

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}
const compact = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { notation: "compact", maximumFractionDigits: 1 })}`
const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`
/** Change against the day before, or nothing when that day had none (there is no percentage of zero). */
const change = (now, before) => (Number(before) > 0 ? Math.round(((Number(now) - before) / before) * 100) : undefined)

const STATUS = {
  confirmed: ["New", "info"],
  preparing: ["Preparing", "warning"],
  ready: ["Ready", "brand"],
  out_for_delivery: ["On the way", "brand"],
  delivered: ["Delivered", "success"],
  cancelled: ["Cancelled", "danger"],
}

function ChartTip({ active, payload, label, money }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      <p className="mb-1 font-medium text-ink">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-ink-2">
          <span className="size-2 rounded-full" style={{ background: p.color || "var(--pd-brand)" }} />
          {p.name}: <span className="font-semibold tabular-nums text-ink">{money ? inr(p.value) : p.value}</span>
        </p>
      ))}
    </div>
  )
}

/** The first steps of a new partner, each ticked from the saved profile. Gone once they are all done. */
function SetupChecklist({ restaurant, qc }) {
  const photo = typeof restaurant.profileImage === "string" ? restaurant.profileImage : restaurant.profileImage?.url
  const steps = [
    { done: Boolean(photo), label: qc ? "Add your store photo" : "Add your outlet photo", to: "outlet-info" },
    { done: Boolean(restaurant.outletTimings || (restaurant.openingTime && restaurant.closingTime)), label: "Set your opening hours", to: "outlet-timings" },
    { done: Boolean(restaurant.accountNumber && restaurant.ifscCode), label: "Add bank details for payouts", to: "update-bank-details" },
    { done: restaurant.isAcceptingOrders !== false, label: "Go online", to: "status" },
  ]
  const done = steps.filter((s) => s.done).length
  if (done === steps.length) return null
  return (
    <PdCard>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[15px] font-bold text-ink">Finish setting up</h2>
          <p className="mt-0.5 text-[13px] text-ink-3">{done} of {steps.length} done</p>
        </div>
        <div className="w-40"><PdProgress value={(done / steps.length) * 100} /></div>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((s) => (
          <Link key={s.to} to={`${BASE}/${s.to}`} className={cx("group flex items-center gap-3 rounded-xl border border-line px-3.5 py-3", s.done ? "bg-surface-2" : "hover:border-brand")}>
            {s.done ? <CheckCircle2 className="size-5 shrink-0 text-brand" /> : <Circle className="size-5 shrink-0 text-line-strong" />}
            <span className={cx("flex-1 text-[13px] font-medium", s.done ? "text-ink-3" : "text-ink")}>{s.label}</span>
            {!s.done && <ArrowRight className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5" />}
          </Link>
        ))}
      </div>
    </PdCard>
  )
}

function LiveOrders({ orders, qc }) {
  const count = (status) => orders.filter((o) => o.status === status).length
  const stages = [
    { key: "confirmed", label: "New", sub: "Waiting for you", icon: ShoppingBag, tone: "bg-info-soft text-info" },
    { key: "preparing", label: qc ? "Packing" : "Preparing", sub: "In progress", icon: ChefHat, tone: "bg-warning-soft text-warning" },
    { key: "ready", label: "Ready", sub: "For pickup", icon: PackageCheck, tone: "bg-brand-soft text-brand-text" },
    { key: "out_for_delivery", label: "On the way", sub: "With the rider", icon: Truck, tone: "bg-success-soft text-success" },
  ]
  return (
    <PdCard className="flex flex-col">
      <PdCardHeader title="Live orders" subtitle="Right now" icon={ClipboardList} action={<PdLink to={BASE}>Open</PdLink>} />
      <div className="grid flex-1 grid-cols-2 gap-2.5">
        {stages.map((s) => (
          <Link key={s.key} to={BASE} className="flex flex-col justify-between rounded-xl border border-line p-3.5 transition-colors hover:border-brand hover:bg-surface-2">
            <span className={cx("flex size-8 items-center justify-center rounded-lg", s.tone)}><s.icon className="size-4" /></span>
            <span className="mt-3">
              <span className="pd-display block text-2xl font-bold tabular-nums text-ink">{count(s.key)}</span>
              <span className="block text-[13px] font-medium text-ink-2">{s.label}</span>
              <span className="block text-[11px] text-ink-3">{s.sub}</span>
            </span>
          </Link>
        ))}
      </div>
    </PdCard>
  )
}

/** The partner's home: today's money and orders, the trend, the kitchen, the best sellers. Every figure comes from the server. */
export default function Dashboard() {
  const { restaurant = null, outlets = [] } = useOutletContext() || {}
  const navigate = useNavigate()
  const qc = isQcStore()
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const parts = {
      earnings: restaurantAPI.getDailyEarnings(30),
      finance: restaurantAPI.getFinance(),
      insights: restaurantAPI.getInsights(7),
      orders: restaurantAPI.getOrders({ limit: 50 }),
    }
    const names = Object.keys(parts)
    const results = await Promise.allSettled(Object.values(parts))
    // A part that fails keeps its last figures, and is named above the cards.
    setData((prev) => ({ ...prev, ...Object.fromEntries(names.flatMap((n, i) => (results[i].status === "fulfilled" ? [[n, results[i].value?.data?.data]] : []))) }))
    setFailed(names.filter((_, i) => results[i].status === "rejected"))
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    const timer = window.setInterval(() => { if (document.visibilityState !== "hidden") load() }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [load])

  const orders = data?.orders?.orders || []
  const insights = data?.insights
  const summary = data?.earnings?.summary
  const wallet = data?.finance?.wallet
  const current = outlets.find((o) => o.current)

  const trend = useMemo(() => (data?.earnings?.daily || []).slice(-14).map((d) => ({
    ...d, label: new Date(`${d.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
  })), [data?.earnings])
  const hours = useMemo(() => (insights?.byHour || []).map((n, h) => ({ label: hourLabel(h), orders: n })).slice(7), [insights])
  const busiest = Math.max(0, ...hours.map((h) => h.orders))

  if (!data || !restaurant) {
    return (
      <div className="space-y-4 p-4 lg:p-0">
        <PdSkeleton className="h-14 max-w-sm" />
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <PdSkeleton key={i} className="h-28" />)}</div>
        <PdSkeleton className="h-72" />
      </div>
    )
  }

  const items = qc ? "products" : "dishes"
  const show = (value, text = value) => (value === undefined || value === null ? "—" : text)

  return (
    <div className="space-y-5 p-4 pb-28 lg:p-0 lg:pb-8">
      <div className="pd-hero-banner relative overflow-hidden rounded-3xl border border-[#ffd9bd] bg-[radial-gradient(120%_160%_at_0%_0%,#ffe2cb_0%,#fff3e9_50%,#fffaf5_100%)] p-5 sm:p-6">
        <div aria-hidden className="pd-hero-blob pointer-events-none absolute -right-10 -top-16 size-52 rounded-full bg-[#ffd0ad]/45" />
        <div aria-hidden className="pd-hero-blob pointer-events-none absolute -bottom-20 right-40 size-44 rounded-full bg-[#d8efe4]/70" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <PdAvatar src={restaurant.profileImage} name={restaurant.restaurantName || restaurant.name} size={56} className="rounded-2xl ring-4 ring-white" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-brand-text">{[greeting(), String(restaurant.ownerName || "").split(" ")[0]].filter(Boolean).join(", ")}</p>
              <h1 className="mt-0.5 truncate text-2xl font-extrabold text-ink">{restaurant.restaurantName || restaurant.name}</h1>
              <p className="mt-0.5 text-[13px] text-ink-3">{qc ? "Here is how your store is doing today." : "Here is how your kitchen is doing today."}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <PdButton variant="secondary" icon={RefreshCw} loading={loading} onClick={load}>Refresh</PdButton>
            <PdButton icon={Plus} onClick={() => navigate(`${BASE}/inventory`)}>{qc ? "Add product" : "Add item"}</PdButton>
          </div>
        </div>
      </div>

      {failed.length > 0 && (
        <p role="alert" className="rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-[13px] text-warning">
          Some figures could not be loaded and may be out of date. <button type="button" onClick={load} className="font-semibold underline">Try again</button>
        </p>
      )}

      <SetupChecklist restaurant={restaurant} qc={qc} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <PdStat label="Sales today" value={show(summary?.today?.sales, inr(summary?.today?.sales))} icon={IndianRupee} delta={change(summary?.today?.sales, summary?.yesterday?.sales)} sub={`Yesterday ${inr(summary?.yesterday?.sales)}`} />
        <PdStat label="Orders today" value={show(current?.ordersToday)} icon={ShoppingBag} tone="info" sub={`${summary?.today?.orders ?? 0} delivered`} />
        <PdStat label="Earnings today" value={show(summary?.today?.earnings, inr(summary?.today?.earnings))} icon={TrendingUp} tone="success" sub={`This month ${inr(summary?.thisMonth?.earnings)}`} />
        <PdStat label="Wallet balance" value={show(wallet?.balance, inr(wallet?.balance))} icon={Wallet} tone="warning" sub={<PdLink to={`${BASE}/hub-finance`}>Withdraw</PdLink>} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <PdCard className="xl:col-span-2">
          <PdCardHeader
            title="Sales trend" subtitle="Delivered orders, last 14 days" icon={TrendingUp}
            action={<span className="text-right"><span className="pd-display block text-lg font-bold tabular-nums text-ink">{inr(summary?.last7Days?.sales)}</span><span className="text-xs text-ink-3">last 7 days</span></span>}
          />
          {trend.some((d) => d.sales > 0) ? (
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="pd-sales" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ef5f12" stopOpacity={0.22} /><stop offset="100%" stopColor="#ef5f12" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--pd-line)" strokeDasharray="3 3" />
                <XAxis dataKey="label" {...AXIS} minTickGap={24} />
                <YAxis {...AXIS} width={52} tickFormatter={compact} />
                <Tooltip content={<ChartTip money />} />
                <Area type="monotone" dataKey="sales" name="Sales" stroke="#ef5f12" strokeWidth={2} fill="url(#pd-sales)" />
                <Area type="monotone" dataKey="earnings" name="You earned" stroke="#d97706" strokeWidth={2} fill="none" />
              </AreaChart>
            </ResponsiveContainer>
          ) : <PdEmpty icon={TrendingUp} title="No sales in the last 14 days" className="h-[250px] justify-center">Sales appear here once orders are delivered.</PdEmpty>}
        </PdCard>
        <LiveOrders orders={orders} qc={qc} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <PdCard>
          <PdCardHeader title={qc ? "Store performance" : "Kitchen performance"} subtitle="Last 7 days" icon={Timer} />
          <div className="space-y-4">
            {[
              { label: "Orders accepted", value: show(insights?.acceptanceRate, `${insights?.acceptanceRate}%`), bar: insights?.acceptanceRate, tone: "brand", icon: CheckCircle2 },
              { label: qc ? "Average packing time" : "Average prep time", value: show(insights?.avgPrepMinutes, `${insights?.avgPrepMinutes} min`), bar: null, icon: Clock },
              { label: "Cancelled orders", value: show(insights?.cancellations?.total), bar: insights?.orders ? (insights.cancellations.total / insights.orders) * 100 : 0, tone: "danger", icon: XCircle },
              { label: "Customer rating", value: restaurant.rating ? `${restaurant.rating} (${restaurant.totalRatings || 0})` : "No ratings yet", bar: (restaurant.rating || 0) * 20, tone: "success", icon: Star },
            ].map((r) => (
              <div key={r.label}>
                <div className="flex items-center justify-between text-[13px]"><span className="flex items-center gap-2 text-ink-2"><r.icon className="size-4 text-ink-3" />{r.label}</span><span className="font-semibold tabular-nums text-ink">{r.value}</span></div>
                {r.bar !== null && <div className="mt-1.5"><PdProgress value={r.bar} tone={r.tone} /></div>}
              </div>
            ))}
          </div>
        </PdCard>
        <PdCard>
          <PdCardHeader title="Busiest hours" subtitle="Orders by hour, last 30 days" icon={Clock} />
          {busiest > 0 ? (
            <ResponsiveContainer width="100%" height={190}>
              <BarChart data={hours} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <XAxis dataKey="label" {...AXIS} minTickGap={12} />
                <YAxis {...AXIS} width={26} allowDecimals={false} />
                <Tooltip cursor={{ fill: "var(--pd-surface-3)" }} content={<ChartTip />} />
                <Bar dataKey="orders" name="Orders" radius={[4, 4, 0, 0]}>{hours.map((h) => <Cell key={h.label} fill={h.orders === busiest ? "#ef5f12" : "#ffc49c"} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <PdEmpty icon={Clock} title="No orders yet" />}
        </PdCard>
        <PdCard className="lg:col-span-2 xl:col-span-1">
          <PdCardHeader title={`Top ${items}`} subtitle="By quantity sold, last 7 days" icon={Star} action={<PdLink to={`${BASE}/inventory`}>{qc ? "Products" : "Menu"}</PdLink>} />
          {insights?.topItems?.length ? (
            <ol className="space-y-3">
              {insights.topItems.map((it, i) => (
                <li key={it.name} className="flex items-center gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-surface-3 text-xs font-bold text-ink-2">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{it.name}</span>
                  <span className="text-xs tabular-nums text-ink-3">{it.quantity} sold</span>
                  <span className="w-16 text-right text-[13px] font-semibold tabular-nums text-ink">{inr(it.revenue)}</span>
                </li>
              ))}
            </ol>
          ) : <PdEmpty icon={Star} title="Nothing sold yet" className="py-6">Your best sellers will show here.</PdEmpty>}
        </PdCard>
      </div>

      <PdCard padded={false}>
        <PdCardHeader className="mb-0 p-5" title="Recent orders" icon={ClipboardList} action={<PdLink to={`${BASE}/orders/all`}>View all</PdLink>} />
        {orders.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {orders.slice(0, 6).map((o) => {
              const [label, tone] = STATUS[o.status] || [String(o.status || "").replace(/_/g, " "), "neutral"]
              return (
                <li key={o._id || o.orderId}>
                  <Link to={`${BASE}/orders/all`} className="flex items-center gap-4 px-5 py-3 hover:bg-surface-2">
                    <span className="w-28 shrink-0 truncate text-[13px] font-semibold tabular-nums text-ink">{o.order_id || o.orderId}</span>
                    <span className="hidden min-w-0 flex-1 truncate text-[13px] text-ink-3 sm:block">{(o.items || []).map((i) => `${i.quantity} × ${i.name}`).join(", ")}</span>
                    <PdBadge tone={tone} className="ml-auto">{label}</PdBadge>
                    <span className="hidden w-24 text-right text-xs text-ink-3 md:block">{timeAgo(o.createdAt)}</span>
                    <span className="w-20 text-right text-[13px] font-semibold tabular-nums text-ink">{inr(o.total)}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <PdEmpty icon={ShoppingBag} title="No orders yet" className="border-t border-line">
            {restaurant.isAcceptingOrders !== false ? "You are online. New orders ring and appear here." : "Go online from the top bar to start receiving orders."}
          </PdEmpty>
        )}
      </PdCard>

      {outlets.length > 1 && (
        <PdCard padded={false}>
          <PdCardHeader className="mb-0 p-5" title="All outlets today" icon={Store} action={<PdLink to={`${BASE}/manage-outlets`}>Manage</PdLink>} />
          <div className="grid gap-px border-t border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
            {outlets.map((o) => (
              <div key={o.id} className="bg-surface p-4">
                <div className="flex items-center gap-2.5">
                  <PdAvatar src={o.profileImage || o.image} name={o.name} size={30} className="rounded-md" />
                  <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{o.outletName || o.name}</p>
                  <PdBadge tone={o.status !== "approved" ? "warning" : o.isAcceptingOrders ? "success" : "neutral"}>{o.status !== "approved" ? "Not live" : o.isAcceptingOrders ? "Online" : "Offline"}</PdBadge>
                </div>
                <dl className="mt-3 grid grid-cols-3 text-center">
                  {[["Orders", o.ordersToday], ["Sales", inr(o.revenueToday)], ["Open", o.waiting]].map(([k, v]) => (
                    <div key={k}><dd className="text-sm font-bold tabular-nums text-ink">{v}</dd><dt className="text-[11px] text-ink-3">{k}</dt></div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </PdCard>
      )}

      <div className="lg:hidden"><BottomNavOrders /></div>
    </div>
  )
}
