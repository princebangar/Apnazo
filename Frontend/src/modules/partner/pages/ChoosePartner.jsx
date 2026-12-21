import { useNavigate } from "react-router-dom"
import { ArrowRight, Check, ShoppingBasket, UtensilsCrossed } from "lucide-react"
import { PARTNER_TYPES } from "../partnerApi"
import { useFeatureFlags } from "@/config/featureFlags"
import PartnerAuthFrame from "../components/PartnerAuthFrame"
import hero from "@food/assets/partner/hero.webp"
import restaurantArt from "@food/assets/partner/restaurant.webp"
import groceryArt from "@food/assets/partner/grocery.webp"

/*
 * The Medical (pharmacy) card is not offered on the public page: the payment gateway's review asked for no
 * medicine/pharmacy content on the website, and Medical is switched off in App Services. The medical sign-up
 * itself still exists (PARTNER_TYPES.medical) for invited pharmacies.
 *
 * `module`: the module each type belongs to (Master > Feature flags); a switched-off module offers no sign-up.
 */
const OPTIONS = [
  { type: "restaurant", module: "food", icon: UtensilsCrossed, art: restaurantArt, points: ["Online orders and alerts", "Menu, offers and outlets"] },
  { type: "store", module: "qc", icon: ShoppingBasket, art: groceryArt, points: ["Products and stock", "On-demand delivery"] },
]

/** First screen: what kind of partner are you? The answer picks the sign-in (or sign-up) flow. */
export default function ChoosePartner() {
  const navigate = useNavigate()
  const flags = useFeatureFlags()
  const options = OPTIONS.filter((o) => flags[o.module] !== false)
  // Restaurants already have a complete sign-in and onboarding of their own.
  const open = (type) => navigate(type === "restaurant" ? "/food/restaurant/login" : `/partner/login/${type}`)

  return (
    <PartnerAuthFrame
      wide
      image={hero}
      title="Grow your business with every order"
      subtitle="One dashboard for orders, menu, stock, offers and payouts."
      points={["Live order alerts", "Sales reports", "Offers and coupons", "Payouts to your bank"]}
    >
      <p className="text-sm font-medium text-brand-text">Join as a partner</p>
      <h1 className="mt-1.5 text-[28px] font-bold leading-tight text-ink">What do you run?</h1>
      <p className="mt-2 text-[15px] text-ink-3">Already registered? Pick the same type and sign in.</p>
      <div className="mt-8 grid gap-4">
        {options.map(({ type, icon: Icon, art, points }) => (
          <button
            key={type}
            type="button"
            onClick={() => open(type)}
            className="group flex items-stretch overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-panel transition hover:-translate-y-0.5 hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span className="relative w-28 shrink-0 overflow-hidden bg-brand-soft sm:w-44">
              <img src={art} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <span className="absolute left-2.5 top-2.5 flex size-7 items-center justify-center rounded-full bg-brand text-on-brand shadow"><Icon className="size-3.5" /></span>
            </span>
            <span className="flex min-w-0 flex-1 items-center justify-between gap-3 p-4 sm:p-5">
              <span>
                <span className="pd-display block text-[17px] font-bold text-ink">{PARTNER_TYPES[type].label}</span>
                {points.map((p) => <span key={p} className="mt-1.5 flex items-start gap-1.5 text-[13px] text-ink-3"><Check className="mt-0.5 size-3.5 shrink-0 text-brand" />{p}</span>)}
              </span>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line text-ink-3 transition-colors group-hover:border-brand group-hover:bg-brand group-hover:text-on-brand"><ArrowRight className="size-4" /></span>
            </span>
          </button>
        ))}
        {options.length === 0 && (
          <p className="rounded-2xl border border-line bg-surface p-6 text-ink-2">New partner sign-ups are not open right now. Please check back later.</p>
        )}
      </div>
    </PartnerAuthFrame>
  )
}
