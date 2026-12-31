import { useNavigate } from "react-router-dom"
import { Page, PeriodBar, Pager, ReportState, ReportTable, Stats, inr, useReport } from "./financeUi"

/** Every bill issued, in order. One series for Food and Grocery; a bill is issued when the order is delivered and paid. */
export default function Bills() {
  const report = useReport("bills")
  const navigate = useNavigate()
  return (
    <Page title="Bills" text="Every delivered order gets the next bill number. Food and Grocery share one series, and it starts again at 001 on 1 April.">
      <PeriodBar report={report} kind="bills" />
      <ReportState report={report}>
        {(d) => (
          <>
            <Stats items={[["Bills", d.totals.count], ["Billed amount", inr(d.totals.total)], ["First bill", d.rows[0]?.billNo || "-", report.page > 1 ? "On this page" : ""], ["Last bill", d.rows.at(-1)?.billNo || "-", d.total > d.limit ? "On this page" : ""]]} />
            <ReportTable columns={d.columns} rows={d.rows} empty="No bills in this period." onRow={(r) => navigate(`/admin/master/finance/transactions/${r.id}`)} />
            <Pager report={report} />
          </>
        )}
      </ReportState>
    </Page>
  )
}
