import { Car, ShoppingBasket, UtensilsCrossed, Wrench } from "lucide-react"

/** The modules a feature flag can switch off. `key` is the flag's name on the server. */
export const MODULES = [
  { key: "food", label: "Food", icon: UtensilsCrossed, hint: "Restaurants, food orders, dining. Master settings, customers and admin sign-in stay." },
  { key: "qc", label: "Quick Commerce (Dailyneeds)", icon: ShoppingBasket, hint: "Grocery and medical stores, their products and orders." },
  { key: "taxi", label: "Taxi (Rides)", icon: Car, hint: "Bike taxi, parcel, outstation, rental, drivers." },
  { key: "services", label: "Home Services", icon: Wrench, hint: "Service providers (workers) and their bookings." },
]
