/* The `invoice_issue` job — at :05, :20, :35 and :50 (vercel.json); migration 1017 gives it its job-kind slot.
   Round 4 · Part 3 · Stage A: lane L0 made the seam, lane L9 filled the body (plan "PART 3 › Invoicing + tax",
   deviation 4; ADR-0017 §3 decision 12; migration 0611; CONNECT LIST rows 21 and 22).

   WHAT IT DOES, each run:
     1. PLAN    every settled, not refunded slice whose finalised fee assessment has a side with a fee and no invoice row
                gets its pending rows (lib/actions/transfers/core/fees.ts `recordPendingFeeInvoices`) — the settlement's
                own after-commit step normally writes them; this catches a process that died in between. A side the plan
                refuses (no dated USD/TRY rate) is counted and asked again next run.
     2. ISSUE   every invoice row of BOTH tables that is not issued and is due — never tried, past its backoff, or waiting
                on the party's tax details (re-checked every run: the invoice goes out the run after the party saves
                them) — is issued through lib/invoicing/issue.ts `issueInvoice`, in due order, at most BATCH per run.
   Every write is the table's definer door (0611); the issuer is asked outside any transaction under the row's key
   (`fee:<assessment>:<side>` · `desk.fee_invoice:<deal>:<recovered>`).

   A JOB THAT CANNOT DO ITS WORK THROWS (debt register #37): when the invoicing adapter cannot answer at all
   (`AdapterUnavailableError`: `ADAPTER_INVOICING=real` before stage G, a switch the tier refuses) and nothing was issued,
   the run throws that error after recording each row's failure, so ops.job_run says failed. A party's missing details
   are not the job's failure: those rows wait, counted in `detail.waitingTaxIdentity`. */
import { AdapterUnavailableError } from '@/adapters/errors'
import { clock } from '@/lib/clock'
import { withSession } from '@/lib/db/withSession'
import { recordPendingFeeInvoices } from '@/lib/actions/transfers/core/fees'
import { dueInvoices, invoiceCtx, issueInvoice } from '@/lib/invoicing/issue'
import { log } from '@/lib/log'
import { raw, rows } from '@/lib/queries/transfers/sql'

export type InvoiceIssueSummary = {
  kind: 'invoice_issue'
  at: string
  /** Rows looked at this run. */
  examined: number
  /** Rows changed this run. */
  changed: number
  detail: Record<string, string | number | boolean | null>
}

/** Invoice rows asked per run (the job runs every 15 minutes). */
export const INVOICE_BATCH = 100

/** Settled, not refunded slices with a finalised assessment that still has a side with a fee and no invoice row. */
async function slicesToPlan(limit: number): Promise<string[]> {
  const found = await withSession(invoiceCtx(), (tx) =>
    rows<{ slice_id: string }>(
      tx,
      raw`select fa.slice_id::text as slice_id
            from market.fee_assessment fa
            join market.settlement st on st.slice_id = fa.slice_id
           where fa.finalised_at is not null and st.payout_at is not null and st.refunded_at is null
             and (   (fa.seller_fee > 0 and not exists (select 1 from market.fee_invoice fi where fi.fee_assessment_id = fa.id and fi.side = 'seller'))
                  or (fa.buyer_fee > 0 and fa.buyer_tenant_id is not null
                      and not exists (select 1 from market.fee_invoice fi where fi.fee_assessment_id = fa.id and fi.side = 'buyer')))
             -- no provider side: the provider share is payable to the provider, never an invoice it pays (fees.ts planFeeInvoices)
           order by st.payout_at, fa.slice_id
           limit ${limit}`,
    ),
  )
  return found.map((r) => r.slice_id)
}

export async function invoiceIssue(): Promise<InvoiceIssueSummary> {
  // 1. Plan what the settlements did not.
  let planned = 0
  let planRefused = 0
  for (const sliceId of await slicesToPlan(INVOICE_BATCH)) {
    try {
      planned += (await recordPendingFeeInvoices(sliceId)).length
    } catch (e) {
      planRefused += 1
      log.warn('jobs.invoice_issue.plan_refused', { sliceId, error: e })
    }
  }

  // 2. Issue what is due.
  const due = await withSession(invoiceCtx(), (tx) => dueInvoices(tx, INVOICE_BATCH))
  let issued = 0
  let waitingTaxIdentity = 0
  let waitingIssuer = 0
  let failed = 0
  let unavailable: AdapterUnavailableError | null = null
  for (const row of due) {
    try {
      const r = await issueInvoice(row.table, row.id)
      if (r.outcome === 'issued') issued += 1
      else if (r.outcome === 'waiting' && r.on === 'tax_identity_missing') waitingTaxIdentity += 1
      else if (r.outcome === 'waiting') waitingIssuer += 1
      else if (r.outcome === 'failed') failed += 1
    } catch (e) {
      failed += 1
      if (e instanceof AdapterUnavailableError) unavailable ??= e
      else log.error('jobs.invoice_issue.row_failed', { table: row.table, invoiceId: row.id, error: e })
    }
  }
  if (unavailable && issued === 0) throw unavailable

  return {
    kind: 'invoice_issue',
    at: clock().iso(),
    examined: due.length,
    changed: planned + issued,
    detail: { planned, planRefused, issued, waitingTaxIdentity, waitingIssuer, failed },
  }
}
