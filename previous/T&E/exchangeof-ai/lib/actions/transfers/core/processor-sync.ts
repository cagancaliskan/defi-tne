/* The payments reconciler (Round 4 · Part 3 · Stage A, lane L3a; plan "PART 3", deviation 4 and "Payments": the job
   `processor_sync` every 15 minutes — "balance pages, stale intents, payee status"; ADR-0017 §3 decision 5; migrations
   0610 and 0613).

   Three walks, each idempotent, each safe to run beside the request that wrote an intent:

     1. OPEN OPERATIONS. Every `market.processor_operation` not completed whose time has come (an intent the request
        that wrote it never called, a call that got no answer, a payment waiting on the payer's 3-D Secure, an answer
        whose completion did not commit) is asked again BY ITS SAME KEY — a pending payment is re-fetched, never
        re-collected — and completed by its area's completer (consent.ts `completeCollect`, settlement.ts
        `completeRelease` / `completeRefund`). `reconcileOperation` is also what the processor webhooks call
        (lib/transfers/webhook-handlers.ts): a webhook says WHICH operation changed; the processor says what it is now.
     2. BALANCE PAGES. The processor's balance transactions, a page at a time from where the last walk stopped
        (`ops.vendor_cursor`), into `ops.processor_balance_tx` (upsert by the processor's own id). The money
        reconciliation reads this cache and nothing else (lib/jobs/recon.ts).
     3. PAYEE STATUS. Each payee account at a processor whose payouts are off, or not looked at for a day, is asked
        (`payeeStatus`) and `market.processor_party` takes its answer — the switch the release's blocker reads
        (`payee_payouts_disabled`). Writing the processor-verified bank account into `trusted_payout_account` (with the
        four-eyes, re-KYB and 24-hour hold a change opens) is lane L3b's (0917).

   A walk that cannot reach the processor at all (a switch refused, the adapter not built) THROWS, so `ops.job_run`
   records the job failed rather than a quiet zero. */
import { AdapterUnavailableError } from '@/adapters/errors'
import { adapters } from '@/adapters'
import { adapterModes } from '@/adapters/select'
import { addSecondsToIsoZ, normaliseZ } from '@/adapters/shared/time'
import type { Processor } from '@/adapters/types'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { applyPayeeStatus } from '@/lib/payments/payee'
import { one, raw, rows, toIso } from '@/lib/queries/transfers/sql'
import { jobActor, systemCtx, type Actor } from '../actor'
import { completeCollect } from './consent'
import { callOperation, loadOperation, type ProcessorOperation } from './processor'
import { completeRefund, completeRelease } from './settlement'

export type ReconcileOutcome = 'completed' | 'open' | 'missing'

/** Ask the processor about one open operation again (by its own key; a pending payment is re-fetched) and complete it.
 *  `force` asks now whatever its back-off says — a webhook just said it changed. */
export async function reconcileOperation(opId: string, opts: { force?: boolean; actor?: Actor } = {}): Promise<ReconcileOutcome> {
  const actor = opts.actor ?? jobActor('processor_sync')
  const ctx = systemCtx(actor)
  const before = await withSession(ctx, (tx) => loadOperation(tx, opId))
  if (!before) return 'missing'
  if (before.completedAt) return 'completed'
  const called = await callOperation(opId, { force: opts.force ?? false, actor })
  if (called.state === 'unanswered') return 'open'
  const op = called.op
  if (op.state !== 'succeeded' && op.state !== 'failed' && !(op.kind === 'collect' && op.state === 'pending')) return 'open'
  const done = await completeOf(op, actor)
  return done ? 'completed' : 'open'
}

async function completeOf(op: ProcessorOperation, actor: Actor): Promise<boolean> {
  if (op.kind === 'collect') {
    const out = await completeCollect(op.id, actor)
    if (out.outcome === 'late_refund') await reconcileOperation(out.refundOpId, { force: true, actor })
    return out.outcome !== 'funding_pending' || op.state === 'failed'
  }
  if (op.kind === 'release') return (await completeRelease(op.id, actor)).outcome !== 'pending'
  const r = await completeRefund(op.id, actor)
  return r.refunded || op.state === 'failed'
}

/** The open operations whose time has come — oldest first. An answered row whose completion did not commit is always due. */
export async function dueOperations(limit = 100): Promise<string[]> {
  const ctx = systemCtx(jobActor('processor_sync'))
  const due = await withSession(ctx, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`select id::text as id from market.processor_operation
           where completed_at is null and (next_attempt_at <= ops.now() or state in ('succeeded', 'failed'))
           order by next_attempt_at, created_at limit ${limit}`,
    ),
  )
  return due.map((d) => d.id)
}

/* ── the balance pages ────────────────────────────────────────────────────────────────────────────────────────────── */

/** Overlap re-read on every walk, so a movement that landed at the edge of the last page is not missed (the primary
 *  key makes the second read a no-op). */
const OVERLAP_MINUTES = 60
/** How far back a first walk reaches when nothing is open: past the 28-day promise, with room. */
const FIRST_WALK_DAYS = 35
/** Pages per run; a longer backlog continues from the stored cursor on the next run. */
const PAGES_PER_RUN = 50

export interface BalanceSyncResult {
  pages: number
  txns: number
  inserted: number
}

/** The cache's processor for one movement: the mock's own when the mock answers, otherwise the one the real adapter
 *  named. A real movement with no processor is refused rather than filed under a guess. */
function processorOf(mode: string, tagged: Processor | undefined): Processor {
  if (mode === 'mock') return 'mock'
  if (!tagged) throw Object.assign(new Error('a real balance transaction carries no processor (adapters/types.ts BalanceTx.processor)'), { code: 'balance_tx_processor_missing' })
  return tagged
}

/** Walk the processor's balance transactions from where the last walk stopped into `ops.processor_balance_tx`. */
export async function syncBalanceTransactions(): Promise<BalanceSyncResult> {
  const ctx = systemCtx(jobActor('processor_sync'))
  const mode = adapterModes().PAYMENTS
  const stream = mode === 'mock' ? 'balance:mock' : 'balance:all'
  const a = await adapters()
  const now = clock().iso()

  const cursor = await withSession(ctx, async (tx) => {
    const c = await one<{ page_cursor: string | null; window_from: string | Date | null; last_seen_at: string | Date | null }>(
      tx,
      raw`select page_cursor, window_from, last_seen_at from ops.vendor_cursor where vendor = 'payments' and stream = ${stream}`,
    )
    const oldestOpen = await one<{ at: string | Date | null }>(
      tx,
      raw`select min(funds_collected_at) - interval '1 day' as at from market.settlement where payout_at is null and refunded_at is null`,
    )
    return { c, oldestOpen: toIso(oldestOpen?.at ?? null) }
  })
  let from: string
  let page: string | undefined
  if (cursor.c?.page_cursor && cursor.c.window_from) {
    from = toIso(cursor.c.window_from) as string
    page = cursor.c.page_cursor
  } else if (cursor.c?.last_seen_at) {
    const seen = toIso(cursor.c.last_seen_at) as string
    from = isoMinusMinutes(seen, OVERLAP_MINUTES)
    // A settlement older than the last walk (a backfill, a restore) widens the window rather than being skipped.
    if (cursor.oldestOpen && cursor.oldestOpen < from) from = cursor.oldestOpen
  } else {
    from = cursor.oldestOpen && cursor.oldestOpen < isoMinusMinutes(now, FIRST_WALK_DAYS * 1440) ? cursor.oldestOpen : isoMinusMinutes(now, FIRST_WALK_DAYS * 1440)
  }

  const out: BalanceSyncResult = { pages: 0, txns: 0, inserted: 0 }
  let lastSeen = toIso(cursor.c?.last_seen_at ?? null)
  for (let i = 0; i < PAGES_PER_RUN; i++) {
    const res = await a.payments.balanceTransactions({ from, to: now, ...(page ? { cursor: page } : {}) })
    out.pages++
    out.txns += res.txns.length
    await withSession(ctx, async (tx) => {
      for (const t of res.txns) {
        const m = /^slice:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/.exec(t.ref)
        const inserted = await rows<{ txn_ref: string }>(
          tx,
          raw`insert into ops.processor_balance_tx (processor, txn_ref, kind, amount, currency, at, ref, slice_id, account_ref)
              values (${processorOf(mode, t.processor)}, ${t.id}, ${t.kind}, ${t.amount.toDP(6).toString()}::numeric, ${t.currency},
                      ${t.at}::timestamptz, ${t.ref}, ${m ? m[1] : null}::uuid, ${t.accountRef ?? null})
              on conflict (processor, txn_ref) do nothing
              returning txn_ref`,
        )
        out.inserted += inserted.length
        const at = toIso(t.at)
        if (at && (!lastSeen || at > lastSeen)) lastSeen = at
      }
      await rows(
        tx,
        raw`insert into ops.vendor_cursor (vendor, stream, page_cursor, window_from, last_seen_at, updated_at)
            values ('payments', ${stream}, ${res.nextCursor}, ${res.nextCursor ? from : null}::timestamptz, ${lastSeen}::timestamptz, ops.now())
            on conflict (vendor, stream) do update
              set page_cursor = excluded.page_cursor, window_from = excluded.window_from,
                  last_seen_at = coalesce(excluded.last_seen_at, ops.vendor_cursor.last_seen_at), updated_at = ops.now()`,
      )
    })
    if (!res.nextCursor) break
    page = res.nextCursor
  }
  return out
}

function isoMinusMinutes(iso: string, minutes: number): string {
  return addSecondsToIsoZ(normaliseZ(iso), -minutes * 60)
}

/* ── payee status ─────────────────────────────────────────────────────────────────────────────────────────────────── */

export interface PayeeRefreshResult {
  examined: number
  changed: number
  unknown: number
}

/** Ask the processor about each payee account whose payouts are off or that nobody looked at for a day. */
export async function refreshPayeeStatus(limit = 50): Promise<PayeeRefreshResult> {
  const ctx = systemCtx(jobActor('processor_sync'))
  const due = await withSession(ctx, (tx) =>
    rows<{ id: string; account_ref: string; payouts_enabled: boolean }>(
      tx,
      raw`select id::text as id, account_ref, payouts_enabled from market.processor_party
           where account_ref is not null
             and (not payouts_enabled or status_checked_at is null or status_checked_at < ops.now() - interval '1 day')
           order by status_checked_at nulls first, id limit ${limit}`,
    ),
  )
  const a = await adapters()
  const out: PayeeRefreshResult = { examined: due.length, changed: 0, unknown: 0 }
  for (const p of due) {
    let status
    try {
      status = await a.payments.payeeStatus(p.account_ref)
    } catch (e) {
      if (e instanceof AdapterUnavailableError) throw e
      out.unknown++
      log.warn('transfers.processor_sync.payee_status_failed', { partyId: p.id, error: e })
      continue
    }
    // Lane L3b's one writer (lib/payments/payee.ts): the processor-verified bank account → the trusted destination (or
    // a four-eyes change), and the switch — on only while the processor pays into the trusted active destination.
    const applied = await applyPayeeStatus(p.id, status)
    if (applied.changed) out.changed++
  }
  return out
}
