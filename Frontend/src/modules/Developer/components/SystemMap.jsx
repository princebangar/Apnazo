import { useId } from "react"
import { useReducedMotion } from "framer-motion"
import { Bike, Car, Database, Globe, Server, ShoppingBasket, Smartphone, Store, UtensilsCrossed, Wrench } from "lucide-react"

/**
 * How Apnazo is put together: the apps and the site talk to one API, which runs the modules and the database. Dots travel along
 * the lines that are in use; a module that is off, or a database that is down, has a dashed line and no traffic.
 */
const W = 640
const H = 440
const NODE_W = 148
const NODE_H = 44
const CORE = { x: 256, y: 168, w: 128, h: 84 }

const CLIENTS = [
  { label: "Customer app", icon: Smartphone },
  { label: "Partner app", icon: Store },
  { label: "Delivery app", icon: Bike },
  { label: "Website", icon: Globe },
]
const MODULES = [
  { key: "food", label: "Food", icon: UtensilsCrossed },
  { key: "qc", label: "Quick", icon: ShoppingBasket },
  { key: "taxi", label: "Rides", icon: Car },
  { key: "services", label: "Services", icon: Wrench },
]
const rowY = (i) => 24 + i * 84
const coreMid = CORE.y + CORE.h / 2

const curve = (x1, y1, x2, y2) => `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`

function Node({ x, y, w = NODE_W, label, icon: Icon, off, delay = 0 }) {
  return (
    <g className={`dv-node ${off ? "dv-node-off" : ""}`} style={{ animationDelay: `${delay}s` }}>
      <rect x={x} y={y} width={w} height={NODE_H} rx="10" fill={off ? "var(--dv-bg)" : "var(--dv-panel)"} stroke={off ? "var(--dv-line)" : "var(--dv-line-strong)"} />
      <Icon x={x + 13} y={y + 14} width={16} height={16} color={off ? "#5c6878" : "var(--dv-accent)"} aria-hidden="true" />
      <text x={x + 38} y={y + 26.5}>{label}</text>
      {off && <text x={x + w - 12} y={y + 26.5} textAnchor="end" style={{ fontSize: 11 }}>off</text>}
    </g>
  )
}

export default function SystemMap({ flags, apiUp = true, databaseUp = true, busy = false, className = "" }) {
  const still = useReducedMotion()
  const id = useId()
  const db = { x: CORE.x - 10, y: 366 }

  const edges = [
    ...CLIENTS.map((_, i) => ({ d: curve(NODE_W + 4, rowY(i) + NODE_H / 2, CORE.x, coreMid + (i - 1.5) * 10), on: apiUp, delay: i * 0.55 })),
    ...MODULES.map((m, i) => ({ d: curve(CORE.x + CORE.w, coreMid + (i - 1.5) * 10, W - NODE_W - 4, rowY(i) + NODE_H / 2), on: apiUp && flags?.[m.key] !== false, delay: 0.9 + i * 0.5 })),
    { d: `M${CORE.x + CORE.w / 2} ${CORE.y + CORE.h} V${db.y}`, on: apiUp && databaseUp, delay: 0.4 },
  ]

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" className={`dv-map block h-auto w-full ${className}`} data-busy={busy} role="img"
      aria-label={`Apps and website connect to the Apnazo API, which runs ${MODULES.filter((m) => flags?.[m.key] !== false).map((m) => m.label).join(", ") || "no module"} and the database`}>
      {edges.map((e, i) => (
        <g key={i}>
          <path id={`${id}-${i}`} d={e.d} pathLength={e.on ? 1 : undefined} className={`dv-edge ${e.on ? "dv-edge-draw" : "dv-edge-off"}`} style={{ animationDelay: `${0.25 + i * 0.05}s` }} />
          {e.on && !still && (
            <circle r="3" fill="var(--dv-accent)" opacity="0">
              <animateMotion dur={busy ? "0.7s" : "2.6s"} begin={`${1.1 + (busy ? 0 : e.delay)}s`} repeatCount="indefinite" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".45 0 .3 1">
                <mpath href={`#${id}-${i}`} />
              </animateMotion>
              <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.85;1" dur={busy ? "0.7s" : "2.6s"} begin={`${1.1 + (busy ? 0 : e.delay)}s`} repeatCount="indefinite" />
            </circle>
          )}
        </g>
      ))}

      {CLIENTS.map((c, i) => <Node key={c.label} x={4} y={rowY(i)} {...c} delay={i * 0.06} />)}
      {MODULES.map((m, i) => <Node key={m.key} x={W - NODE_W - 4} y={rowY(i)} label={m.label} icon={m.icon} off={flags?.[m.key] === false} delay={0.3 + i * 0.06} />)}
      <Node x={db.x} y={db.y} label="Database" icon={Database} off={!databaseUp} delay={0.55} />

      {apiUp && <rect className="dv-core" x={CORE.x - 6} y={CORE.y - 6} width={CORE.w + 12} height={CORE.h + 12} rx="20" fill="none" stroke="var(--dv-accent)" strokeOpacity=".45" />}
      <g className="dv-node" style={{ animationDelay: ".2s" }}>
        <rect x={CORE.x} y={CORE.y} width={CORE.w} height={CORE.h} rx="14" fill={apiUp ? "var(--dv-accent)" : "var(--dv-raised)"} stroke={apiUp ? "none" : "var(--dv-bad)"} />
        <Server x={CORE.x + CORE.w / 2 - 11} y={CORE.y + 16} width={22} height={22} color={apiUp ? "var(--dv-accent-ink)" : "var(--dv-bad)"} aria-hidden="true" />
        <text x={CORE.x + CORE.w / 2} y={CORE.y + 62} textAnchor="middle" style={{ fill: apiUp ? "var(--dv-accent-ink)" : "var(--dv-bad)", fontSize: 13.5, fontWeight: 500 }}>Apnazo API</text>
      </g>
    </svg>
  )
}
