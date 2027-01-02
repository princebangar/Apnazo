import { Globe, Pill, ShoppingBasket, Truck, UtensilsCrossed, Wrench } from "lucide-react"
import { cn } from "@food/utils/utils"

const ICON = { food: UtensilsCrossed, quick: ShoppingBasket, taxi: Truck, services: Wrench, medical: Pill }
const ORDER = ["food", "quick", "taxi", "services", "medical"]

/** How much waits in a module the admin is not looking at. */
const Count = ({ n }) => (n > 0 ? <span className="shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-white">{n > 99 ? "99+" : n}</span> : null)

/**
 * The module switcher at the top of every admin sidebar: one row of tabs with the open module in white, and Global
 * (the Master panel) below. Which tabs exist, and where they go, is decided by each sidebar.
 */
export default function AdminModuleTabs({ modules, master }) {
  const tabs = ORDER.map((key) => modules.find((m) => m && m.key === key)).filter(Boolean)
  const crowded = tabs.length > 3
  return (
    <div className="space-y-2">
      {tabs.length > 0 && (
        <div role="tablist" aria-label="Switch admin module" className="flex rounded-xl border border-white/5 bg-neutral-800/50 p-1">
          {tabs.map((tab) => {
            const Icon = ICON[tab.key]
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={Boolean(tab.active)}
                disabled={tab.disabled}
                title={tab.disabled ? `${tab.label} is not available yet` : tab.label}
                onClick={tab.onClick}
                className={cn(
                  "flex h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg px-1 text-[13px] font-semibold",
                  tab.disabled
                    ? "cursor-not-allowed text-neutral-600"
                    : tab.active
                      ? "bg-white text-black"
                      : "text-neutral-400 hover:bg-white/5 hover:text-neutral-100"
                )}
              >
                {!crowded && <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{tab.label}</span>
                <Count n={tab.count} />
              </button>
            )
          })}
        </div>
      )}
      {master && (
        <button
          type="button"
          onClick={master.onClick}
          aria-current={master.active ? "page" : undefined}
          className={cn(
            "flex h-9 w-full items-center justify-center gap-2 rounded-lg border text-[13px] font-semibold",
            master.active ? "border-white bg-white text-black" : "border-white/10 bg-neutral-800/40 text-neutral-300 hover:bg-white/5 hover:text-white"
          )}
        >
          <Globe aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          Global
          <Count n={master.count} />
        </button>
      )}
    </div>
  )
}
