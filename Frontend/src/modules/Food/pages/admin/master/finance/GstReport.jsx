import { useNavigate } from "react-router-dom"
import { Card, Page, PeriodBar, Pager, ReportState, ReportTable, Stats, inr, useReport } from "./financeUi"

const SUMMARY = [
  { key: "service", label: "Service" }, { key: "orders", label: "Orders", kind: "number" }, { key: "taxableItems", label: "Taxable value", kind: "money" }, { key: "itemGst", label: "Item GST", kind: "money" },
  { key: "platformFeeGst", label: "Platform fee GST", kind: "money" }, { key: "cgst", label: "CGST", kind: "money" }, { key: "sgst", label: "SGST", kind: "money" }, { key: "apnazoGst", label: "Apnazo deposits", kind: "money" }, { key: "sellerGst", label: "Seller deposits", kind: "money" },
]

/** GST collected per order, and who deposits it: Apnazo for restaurant food and its own platform fee, the store for its groceries. */
export default function GstReport() {
  const report = useReport("gst")
  const navigate = useNavigate()
  return (
    <Page title="GST report" text="GST collected on each delivered order. Apnazo deposits the GST on restaurant food and on its platform fee; a grocery store deposits the GST on its own items.">
      <PeriodBar report={report} kind="gst" />
      <ReportState report={report}>
        {(d) => (
          <>
            <Stats items={[["Total GST collected", inr(d.totals.totalGst), `${d.totals.count} orders`], ["Apnazo has to deposit", inr(d.totals.apnazoGst)], ["Sellers deposit", inr(d.totals.sellerGst)], ["CGST + SGST", `${inr(d.totals.cgst)} + ${inr(d.totals.sgst)}`]]} />
            {d.byService.length > 1 ? <Card title="By service"><ReportTable columns={SUMMARY} rows={d.byService} /></Card> : null}
            <ReportTable columns={d.columns} rows={d.rows} empty="No GST in this period." onRow={(r) => navigate(`/admin/master/finance/transactions/${r.id}`)} />
            <Pager report={report} />
          </>
        )}
      </ReportState>
    </Page>
  )
}
