import { Gift } from "lucide-react"
import AppReferralProgram from "./AppReferralProgram"

export default function ReferralSettings() {
  return (
    <div className="p-4 lg:p-6 bg-slate-50 min-h-screen">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary-orange/80 to-accent-orange flex items-center justify-center">
            <Gift className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Refer & Earn</h1>
        </div>
        <p className="text-sm text-slate-600">
          Set what each app pays when it is referred. The amount is the same whoever refers it: a customer, a restaurant, a store or a rider. It applies to every module.
        </p>
      </div>
      <AppReferralProgram />
    </div>
  )
}
