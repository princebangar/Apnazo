import { useEffect, useState } from "react"
import { Search } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { Page, PeriodBar, Pager, ReportState, ReportTable, Stats, fieldClass, inr, useReport } from "./financeUi"

/** Every order's money in one line; a row opens the full breakdown (OrderMoney.jsx). */
export default function Transactions() {
  const [text, setText] = useState("")
  const [search, setSearch] = useState("")
  const report = useReport("orders", { extra: search ? { search } : {} })
  const { resetPage } = report
  const navigate = useNavigate()
  useEffect(() => {
    const t = setTimeout(() => { if (text.trim() !== search) { resetPage(); setSearch(text.trim()) } }, 400)
    return () => clearTimeout(t)
  }, [text, search, resetPage])
  return (
    <Page title="Order transactions" text="Who paid what and who got what, order by order. Open an order for its full breakdown. The totals count delivered orders.">
      <PeriodBar report={report} kind="orders">
        <label className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-neutral-400" />
          <input aria-label="Search orders" className={`${fieldClass} w-64 pl-9`} placeholder="Order ID, bill no., customer, seller" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </PeriodBar>
      {search ? <p className="text-xs text-neutral-500">Searching all dates.</p> : null}
      <ReportState report={report}>
        {(d) => (
          <>
            <Stats items={[["Customers paid", inr(d.totals.total), `${d.totals.delivered} delivered of ${d.totals.count}`], ["Sellers got", inr(d.totals.sellerGot)], ["Riders got", inr(d.totals.riderGot)], ["Apnazo earned", inr(d.totals.platformProfit), `GST held: ${inr(d.totals.gstHeld)}`]]} />
            <ReportTable columns={d.columns} rows={d.rows} empty="No orders found." onRow={(r) => navigate(`/admin/master/finance/transactions/${r.id}`)}
              render={{ status: (r) => String(r.status).replace(/_/g, " ") }} />
            <Pager report={report} />
          </>
        )}
      </ReportState>
    </Page>
  )
}
