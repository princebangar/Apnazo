import { useState } from "react"
import { Card, Page, PeriodBar, ReportState, ReportTable, Stats, Tabs, inr, presetRange, useReport } from "./financeUi"

const BY = [["day", "Day by day"], ["month", "Month by month"], ["year", "Year by year"]]
const START = { day: () => presetRange("month"), month: () => presetRange("fy"), year: () => ({ from: presetRange("lastFy").from, to: presetRange("fy").to }) }

/** What the business earned and spent, per day, month or financial year. Order profit comes from settled orders; expenses are typed in. */
export default function ProfitLoss() {
  const [by, setBy] = useState("day")
  const report = useReport("pnl", { extra: { by } })
  const pick = (next) => { setBy(next); report.setFilters(START[next]()) }
  return (
    <Page title="Profit and loss" text="An order counts on the day it is delivered and paid. GST is never counted as income. Add salaries, rent and other costs on the Expenses page.">
      <Tabs value={by} onChange={pick} items={BY} />
      <PeriodBar report={report} kind="pnl" />
      <ReportState report={report}>
        {(d) => {
          const loss = d.totals.net < 0
          // A line that never moved in this period only makes the table wider.
          const columns = d.columns.filter((c) => !d.lines.some((l) => l.key === c.key) || d.rows.some((r) => r[c.key] !== 0))
          // The answer first; what it is made of follows to the right.
          const first = ["label", "net", "orderProfit", "expenses", "orders", "sales"]
          columns.sort((a, b) => (first.indexOf(a.key) + 1 || 99) - (first.indexOf(b.key) + 1 || 99))
          return (
            <>
              <Stats items={[[loss ? "Net loss" : "Net profit", inr(Math.abs(d.totals.net))], ["Profit from orders", inr(d.totals.orderProfit), `${d.totals.orders} orders`], ["Business expenses", inr(d.totals.expenses)], ["Customers paid", inr(d.totals.sales)]]} />
              {!d.wholeCompany ? <p className="text-xs text-neutral-500">Business expenses, rider bonuses and referral rewards belong to the whole company, so they are left out while one service is chosen.</p> : null}
              <div className="grid gap-4 lg:grid-cols-3">
                <Card title="Statement" className="lg:col-span-1">
                  <dl className="text-sm">
                    {[...d.lines.filter((l) => l.amount !== 0), { key: "op", label: "Profit from orders", amount: d.totals.orderProfit, strong: true }, ...d.expenses.map((x) => ({ ...x, amount: -x.amount })), { key: "net", label: loss ? "Net loss" : "Net profit", amount: d.totals.net, strong: true }].map((l) => (
                      <div key={l.key} className={`flex justify-between gap-4 py-1.5 ${l.strong ? "border-t border-neutral-200 font-semibold text-neutral-900" : "text-neutral-600"}`}>
                        <dt>{l.label}</dt><dd className={`tabular-nums ${l.amount < 0 ? "text-red-700" : "text-neutral-900"}`}>{inr(l.amount)}</dd>
                      </div>
                    ))}
                  </dl>
                </Card>
                <div className="min-w-0 lg:col-span-2"><ReportTable columns={columns} rows={[...d.rows].reverse()} rowKey={(r) => r.key} /></div>
              </div>
            </>
          )
        }}
      </ReportState>
    </Page>
  )
}
