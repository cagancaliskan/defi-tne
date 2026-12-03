/* The `processor_sync` job — every 15 minutes (vercel.json); migration 1014 gives it its job-kind slot (lane L0). The
   body is lane L3a's (Round 4 · Part 3 · Stage A; plan "PART 3", deviation 4 and "Payments": "balance pages, stale
   intents, payee status"; ADR-0017 §3 decision 5).

   Three walks (lib/actions/transfers/core/processor-sync.ts):
     1. every open money operation whose time has come is asked again BY ITS SAME KEY (a pending payment re-fetched,
        never re-collected) and completed — the collection's settlement and `consented`, the release's `settled`, the
        refund's record;
     2. the processor's balance transactions, a page at a time from the stored cursor, into ops.processor_balance_tx
        (what the money reconciliation compares the ledger with);
     3. the payees whose payouts are off, or not looked at for a day, asked for their status.

   The summary keeps the shape every job has ({kind, at, examined, changed, detail}). A walk that cannot reach the
   processor at all (a switch refused, the real adapter not built yet) THROWS, so `ops.job_run` records it failed
   (debt register #37); an operation the processor did not answer stays open for the next run. */
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { dueOperations, reconcileOperation, refreshPayeeStatus, syncBalanceTransactions } from '@/lib/actions/transfers/core/processor-sync'

export type ProcessorSyncSummary = {
  kind: 'processor_sync'
  at: string
  /** Rows looked at this run. */
  examined: number
  /** Rows changed this run. */
  changed: number
  detail: Record<string, string | number | boolean | null>
}

export async function processorSync(): Promise<ProcessorSyncSummary> {
  const due = await dueOperations()
  let completed = 0
  let open = 0
  for (const id of due) {
    try {
      const r = await reconcileOperation(id)
      if (r === 'completed') completed++
      else if (r === 'open') open++
    } catch (e) {
      // One operation's completion failing (a refusal its completer met) never stops the others; it stays open.
      open++
      log.error('transfers.processor_sync.operation_failed', { opId: id, error: e })
    }
  }
  const balance = await syncBalanceTransactions()
  const payees = await refreshPayeeStatus()
  return {
    kind: 'processor_sync',
    at: clock().iso(),
    examined: due.length + balance.txns + payees.examined,
    changed: completed + balance.inserted + payees.changed,
    detail: {
      operations: due.length,
      completed,
      stillOpen: open,
      balancePages: balance.pages,
      balanceTxns: balance.txns,
      balanceCached: balance.inserted,
      payeesChecked: payees.examined,
      payeesChanged: payees.changed,
      payeesUnknown: payees.unknown,
    },
  }
}
