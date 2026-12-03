/* The proof-pack job — `evidence_assembly`, hourly at :35, after `settlement_run` (:20) has paid
   the sellers (Round 3 · Stage 5, plan 3d; founder, 9 Oct 2026: "after delivery nothing to sign";
   "mostly full-autonomous"). Migration 1005 gives it its job-kind slot.

   WHAT IT DOES. Every settled trade on a POSTED offer whose proof pack is not sealed yet is sealed
   here, with no human press: `completeEvidencePack` (lib/actions/transfers/core/evidence.ts) as a
   job actor checks the signed offer's ask and the buyer's order against the trade (SEC2-005 for
   posted offers), cites the consent letter and record, the delivery confirmation, the settlement,
   the unsigned settled-price record, `commitment_verified` and the desk lead's standing statement,
   and seals the lot. The index administrator's print follows as before (ADR-03).

   WHAT IT LEAVES ALONE. A desk deal (or an RFQ trade): its pack keeps the two signatures and the
   desk lead's press. A pack already sealed. A pack the index RETURNED (`returned_at`): what was
   wrong with it is the desk's to put right, and the desk lead re-seals it by hand.

   NO STANDING STATEMENT, NO ATTEMPT. The broker-not-principal attestation is the desk lead's
   statement in force (lib/actions/desk/standing-statement.ts). When none is in force the job
   attempts nothing — no refusal row per transfer — and counts every waiting trade under
   `broker_attestation_missing`; Desk › Today shows the desk lead one row, "Sign the broker
   statement", until it is signed. The next run seals them all.

   A REFUSAL IS THE DESK'S ROW. A trade whose price is not proven (`posted_price_unproven`) or that
   is refused for any other reason is left settled; `operation()` writes its `evidence.complete`
   row with the outcome and code, and Desk › Today reads that row to show the desk lead a `proof`
   step (lib/ui/desk-steps.ts). The idempotency key is per trade and per business day, as
   `settlement_run`'s is: a refused trade is asked again tomorrow (and is the desk's today), never
   once an hour. Business time from `clock()` (rule 4). */
import { clock } from '@/lib/clock'
import { withSession } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { brokerStatementInForce } from '@/lib/actions/desk/standing-statement'
import { jobActor, systemCtx } from '@/lib/actions/transfers/actor'
import { completeEvidencePack } from '@/lib/actions/transfers/core/evidence'
import { raw, rows } from '@/lib/queries/transfers/sql'

/** At most this many packs sealed per run; the rest wait for the next hour. */
export const ASSEMBLY_BATCH = 200

export type EvidenceAssemblySummary = {
  kind: 'evidence_assembly'
  at: string
  /** Settled posted trades with no sealed pack. */
  examined: number
  /** Packs sealed this run. */
  changed: number
  detail: {
    /** Trades left as they were, by the code each waits on or was refused with. */
    waiting: Record<string, number>
    /** Attempts that ended in an error (logged with the slice). */
    errors: number
    /** Whether a standing broker statement was in force at the run. */
    statementInForce: boolean
  }
}

/** The trades this run looks at: settled, matched on a posted offer, and no pack sealed (a pack
 *  row with nothing sealed yet — the settled price opened it at payout — or no row at all). A
 *  returned pack is sealed and returned, so `completed_at` is set and it is not taken. */
async function due(): Promise<{ ids: string[]; statementInForce: boolean }> {
  return withSession(systemCtx(jobActor('evidence_assembly')), async (tx) => {
    const found = await rows<{ id: string }>(
      tx,
      raw`select s.id::text as id
            from market.slice s
            join market.match m on m.slice_id = s.id
            left join market.evidence_pack p on p.slice_id = s.id
           where s.state = 'settled' and m.price_mode = 'posted'
             and (p.id is null or p.completed_at is null)
           order by s.settled_at, s.id
           limit ${ASSEMBLY_BATCH}`,
    )
    return { ids: found.map((r) => r.id), statementInForce: (await brokerStatementInForce(tx)) !== null }
  })
}

export async function evidenceAssembly(): Promise<EvidenceAssemblySummary> {
  const { ids, statementInForce } = await due()
  const waiting: Record<string, number> = {}
  let changed = 0
  let errors = 0

  if (!statementInForce) {
    if (ids.length > 0) {
      waiting.broker_attestation_missing = ids.length
      log.warn('jobs.evidence_assembly.no_statement', { waiting: ids.length })
    }
  } else {
    const today = clock().today()
    for (const id of ids) {
      const r = await completeEvidencePack({ sliceId: id }, { ...jobActor('evidence_assembly'), idempotencyKey: `job:evidence_assembly:${id}:${today}` })
      if (r.status === 'ok') {
        changed++
      } else if (r.status === 'refused') {
        waiting[r.code] = (waiting[r.code] ?? 0) + 1
        log.info('jobs.evidence_assembly.refused', { sliceId: id, code: r.code })
      } else {
        errors++
        log.error('jobs.evidence_assembly.failed', { sliceId: id, outcome: r.status, code: r.status === 'error' ? r.code : null })
      }
    }
  }

  return {
    kind: 'evidence_assembly',
    at: clock().iso(),
    examined: ids.length,
    changed,
    detail: { waiting, errors, statementInForce },
  }
}
