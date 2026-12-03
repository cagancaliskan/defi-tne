/* View-model for `/compliance/ladder/appeals` — 08 §3.5: filed within the ladder step's
   window, the raw evidence exported under NDA (a document), decision within 10 business
   days, published, and — when overturned — retroactive restoration with a fee credit. */
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface AppealRow {
  id: string
  tenantId: string
  tenantName: string
  sanctionEventId: string
  sanctionStep: string
  filedAt: string
  dueAt: string
  decision: 'upheld' | 'overturned' | null
  decidedAt: string | null
  publishedAt: string | null
  restoredAt: string | null
  feeCreditAmount: string | null
  feeCreditCurrency: string | null
  evidenceDocumentId: string | null
  /* WHEN THE SANCTION ITSELF WAS LIFTED, if it was (Wave 0 residual, verdict-0 #9). An
     officer can lift the ladder step on /compliance/ladder before the appeal is decided;
     that lift executes its own `lift_suspension` approval, so `pendingAppealLifts` (which
     reads only UNexecuted ones) no longer has a row for it — and the page, reading only that
     list, hid Overturn behind "needs an approved lift first" forever, although
     `decideAppealAction` overturns an already-lifted sanction with no fresh approval. The
     page reads this instead. `lifted_at` is never set without an executed four-eyes lift
     (`sanction_lift_needs_four_eyes`, 0009). */
  sanctionLiftedAt: string | null
}

export interface PendingAppealLiftRow {
  fourEyesActionId: string
  sanctionEventId: string
  /* WHO asked. 08 §6 wants a second pair of eyes; `requireFourEyes` refuses an approver who
     is the requester, and the page used to show "Approve as second signer" to that very
     person. Compared against `session.userId` at render time. */
  requestedByUserId: string | null
  requestedByName: string | null
  requestedAt: string
  approvedByName: string | null
  approvedAt: string | null
}

/** The `lift_suspension` four-eyes actions still outstanding against an appeal's sanction
 *  event (08 §6) — request/approve are two distinct compliance officers, applied by
 *  `decideAppealAction` itself when the appeal is overturned. Keyed by sanction_event_id
 *  (the subject_ref's tail) so the page can match each open appeal to its own lift state. */
export async function pendingAppealLifts(session: AppSession): Promise<PendingAppealLiftRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/appeals.pendingAppealLifts'), (tx) =>
    rows<{ id: string; subject_ref: string; requested_by: string | null; requested_by_name: string | null; requested_at: unknown; approved_by_name: string | null; approved_at: unknown }>(
      tx,
      raw`
        select f.id, f.subject_ref, f.requested_by, ru.name as requested_by_name, f.requested_at, au.name as approved_by_name, f.approved_at
          from ops.four_eyes_action f
          left join auth."user" ru on ru.id = f.requested_by
          left join auth."user" au on au.id = f.approved_by
         where f.kind = 'lift_suspension'::ops.four_eyes_kind and f.executed_at is null and f.returned_at is null and f.subject_ref like 'sanction_event:%'
         order by f.requested_at desc
      `,
    ),
  )
  return out.map((r) => ({
    fourEyesActionId: r.id,
    sanctionEventId: r.subject_ref.slice('sanction_event:'.length),
    requestedByUserId: r.requested_by,
    requestedByName: r.requested_by_name,
    requestedAt: toIso(r.requested_at as never) as string,
    approvedByName: r.approved_by_name,
    approvedAt: toIso(r.approved_at as never),
  }))
}

/** Whether Overturn may be offered on an open appeal: its sanction is already lifted (the
 *  server then needs no fresh approval), or an approved, unexecuted lift waits for it. */
export function overturnReady(
  appeal: Pick<AppealRow, 'sanctionEventId' | 'sanctionLiftedAt'>,
  lifts: readonly Pick<PendingAppealLiftRow, 'sanctionEventId' | 'approvedAt'>[],
): boolean {
  if (appeal.sanctionLiftedAt !== null) return true
  return lifts.some((l) => l.sanctionEventId === appeal.sanctionEventId && l.approvedAt !== null)
}

export async function appeals(session: AppSession): Promise<{ asOf: string; open: AppealRow[]; decided: AppealRow[] }> {
  const now = clock().iso()
  return readAsCompliance(session, needOf('compliance/appeals.appeals'), async (tx) => {
    const base = raw`
      select a.id, a.tenant_id, t.display_name as tenant_name, a.sanction_event_id, e.step::text as sanction_step,
             a.filed_at, a.due_at, a.decision, a.decided_at, a.published_at, a.restored_at,
             a.fee_credit_amount::text as fee_credit_amount, a.fee_credit_currency, a.evidence_document_id,
             e.lifted_at as sanction_lifted_at
        from compliance.appeal a
        join core.tenant t on t.id = a.tenant_id
        join compliance.sanction_event e on e.id = a.sanction_event_id
    `
    const open = await rows<{
      id: string; tenant_id: string; tenant_name: string; sanction_event_id: string; sanction_step: string
      filed_at: unknown; due_at: unknown; decision: 'upheld' | 'overturned' | null; decided_at: unknown; published_at: unknown; restored_at: unknown
      fee_credit_amount: string | null; fee_credit_currency: string | null; evidence_document_id: string | null
      sanction_lifted_at: unknown
    }>(tx, raw`${base} where a.decision is null order by a.due_at asc`)
    const decided = await rows<typeof open[number]>(tx, raw`${base} where a.decision is not null order by a.decided_at desc limit 30`)

    const toRow = (r: (typeof open)[number]): AppealRow => ({
      id: r.id, tenantId: r.tenant_id, tenantName: r.tenant_name, sanctionEventId: r.sanction_event_id, sanctionStep: r.sanction_step,
      filedAt: toIso(r.filed_at as never) as string, dueAt: toIso(r.due_at as never) as string, decision: r.decision,
      decidedAt: toIso(r.decided_at as never), publishedAt: toIso(r.published_at as never), restoredAt: toIso(r.restored_at as never),
      feeCreditAmount: r.fee_credit_amount, feeCreditCurrency: r.fee_credit_currency, evidenceDocumentId: r.evidence_document_id,
      sanctionLiftedAt: toIso(r.sanction_lifted_at as never),
    })
    return { asOf: now, open: open.map(toRow), decided: decided.map(toRow) }
  })
}
