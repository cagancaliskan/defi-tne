/* The `refund_due` job — hourly at :45 (vercel.json); migration 1015 gives it its job-kind slot (lane L0). The body is
   lane L3a's (Round 4 · Part 3 · Stage A; plan "PART 3", "Payments"; 03 §5 and Invariant 2; founder F7 pending).

   The 28-day refund clock (lib/actions/transfers/core/refund-clock.ts): day 21 a Sev-3 and the desk's alert row, day
   26 a Sev-2, day 28 a collection still not paid out is refunded in full as `expired` — unless a halt covers it, when it
   is NOT refunded and a Sev-1 asks for the two-person "refund now". Each stage once per settlement.

   The summary keeps the shape every job has ({kind, at, examined, changed, detail}). A run that cannot reach the
   database or the pager THROWS, so `ops.job_run` records it failed (debt register #37). */
import { clock } from '@/lib/clock'
import { runRefundClock } from '@/lib/actions/transfers/core/refund-clock'

export type RefundDueSummary = {
  kind: 'refund_due'
  at: string
  /** Rows looked at this run. */
  examined: number
  /** Rows changed this run. */
  changed: number
  detail: Record<string, string | number | boolean | null>
}

export async function refundDue(): Promise<RefundDueSummary> {
  const r = await runRefundClock()
  return {
    kind: 'refund_due',
    at: clock().iso(),
    examined: r.examined,
    changed: r.day21 + r.day26 + r.refunded + r.halted,
    detail: { day21: r.day21, day26: r.day26, refunded: r.refunded, halted: r.halted, leftToExecutionWindow: r.skipped },
  }
}
