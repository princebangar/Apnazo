import { useEffect, useState } from "react"
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { financeAPI } from "@food/api"
import { confirmDialog } from "@/core/components/confirm/confirmDialog"
import { can, useAdminAccess } from "@food/utils/adminAccess"
import { Card, Page, PeriodBar, Pager, ReportState, ReportTable, Stats, buttonClass, errorText, fieldClass, inr, primaryClass, todayIst, useReport } from "./financeUi"

const blank = () => ({ id: "", day: todayIst(), category: "", amount: "", note: "" })

/** Costs that belong to no order: salaries, rent, marketing ... They go into the profit and loss report on their date. */
export default function Expenses() {
  const canEdit = can(useAdminAccess(), "finance", "write")
  const report = useReport("expenses")
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState(blank)
  const [busy, setBusy] = useState(false)
  useEffect(() => { financeAPI.meta().then((r) => setCategories(r.data.data.expenseCategories)).catch(() => {}) }, [])
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const { id, ...body } = form
      await (id ? financeAPI.updateExpense(id, body) : financeAPI.addExpense(body))
      toast.success(id ? "Expense saved" : "Expense added")
      setForm(blank())
      report.reload()
    } catch (err) {
      toast.error(errorText(err, "Could not save the expense"))
    } finally {
      setBusy(false)
    }
  }
  const remove = async (row) => {
    if (!(await confirmDialog(`Delete the ${row.categoryLabel} expense of ${inr(row.amount)} on ${row.day}?`))) return
    try {
      await financeAPI.removeExpense(row.id)
      toast.success("Expense deleted")
      if (form.id === row.id) setForm(blank())
      report.reload()
    } catch (err) {
      toast.error(errorText(err, "Could not delete the expense"))
    }
  }

  return (
    <Page title="Expenses" text="What the business spends outside orders. Each expense lowers the profit of the day it is dated.">
      {canEdit ? (
        <Card title={form.id ? "Edit expense" : "Add an expense"}>
          <form onSubmit={save} className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-neutral-600">Date<input required type="date" className={`${fieldClass} mt-1 block`} value={form.day} onChange={set("day")} /></label>
            <label className="text-xs text-neutral-600">Category
              <select required className={`${fieldClass} mt-1 block`} value={form.category} onChange={set("category")}>
                <option value="">Choose</option>
                {categories.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </label>
            <label className="text-xs text-neutral-600">Amount (₹)<input required type="number" min="0.01" step="0.01" className={`${fieldClass} mt-1 block w-36`} value={form.amount} onChange={set("amount")} /></label>
            <label className="min-w-[200px] flex-1 text-xs text-neutral-600">Note<input maxLength={300} className={`${fieldClass} mt-1 block w-full`} placeholder="Optional" value={form.note} onChange={set("note")} /></label>
            <button type="submit" disabled={busy} className={primaryClass}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : form.id ? null : <Plus className="h-4 w-4" />}{form.id ? "Save" : "Add"}</button>
            {form.id ? <button type="button" className={buttonClass} onClick={() => setForm(blank())}>Cancel</button> : null}
          </form>
        </Card>
      ) : null}
      <PeriodBar report={report} kind="expenses" service={false} />
      <ReportState report={report}>
        {(d) => (
          <>
            <Stats items={[["Total expenses", inr(d.totals.amount)], ["Entries", d.totals.count]]} />
            <ReportTable columns={[...d.columns, ...(canEdit ? [{ key: "actions", label: "" }] : [])]} rows={d.rows} empty="No expenses in this period."
              render={{ actions: (r) => (
                <span className="flex justify-end gap-1">
                  <button type="button" aria-label="Edit expense" className="rounded-lg p-2 text-neutral-600 hover:bg-neutral-100" onClick={() => { setForm({ id: r.id, day: r.day, category: r.category, amount: String(r.amount), note: r.note }); window.scrollTo({ top: 0, behavior: "smooth" }) }}><Pencil className="h-4 w-4" /></button>
                  <button type="button" aria-label="Delete expense" className="rounded-lg p-2 text-red-700 hover:bg-red-50" onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></button>
                </span>
              ) }} />
            <Pager report={report} />
          </>
        )}
      </ReportState>
    </Page>
  )
}
