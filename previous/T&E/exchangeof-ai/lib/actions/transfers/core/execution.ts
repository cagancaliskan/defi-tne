/* Execution. 19 §2 (the three operations: provision to the buyer's tenant, re-attribute
   billing, net the seller's obligation), 20 §3 (consented → executed; ten business days or
   failed_execution), 20 §8 A7 (a failed execution is refunded in full and logged against
   the provider's consent record), 05 §4.4 (the third reconciliation leg).

   All three operations or none: the form refuses before a row is written, and the
   `execution_three_operations` CHECK refuses if anything gets past it.

   THE PROVIDER'S STATEMENT (Round 4 · Part 3, lane L10; plan "PART 3": "the provider's execution
   statement (amount+units on the execution form) recorded in 0612 `market.provider_billing_
   observation`"). The form may carry what the provider bills the buyer for the slice — an amount
   and the units it covers, both or neither — and it is written in THIS transaction, beside the
   execution confirmation it belongs to, as the obligation leg of the reconciliation compares it
   with the buyer's own connector rows (lib/jobs/recon.ts, lib/recon/obligation.ts). Until Part 3
   this step wrote the settlement's own transfer amount into the mock as "provider billing" — the
   ledger then reconciled against a copy of itself (the tautology, removed). Without a statement
   nothing is invented in its place: the recon counts the slice `unstated`. The currency is the
   one the provider bills the commitment in (the listing's committed-rate currency); the unit is
   the listing's.

   The fee assessment is FINALISED here — `g_settled` requires it, and 20 §6's waiver
   question ("is this one of the first three prints?") is answered at the moment the trade
   is known to have happened.

   SECURITY-R1 SEC-006 (0604): the execution is not confirmed by the person who recorded the
   consent (`second_person_required`; the 0604 trigger stamps `recorded_by` from the session
   and holds the same line), and a confirmation document handed in is evidence for this slice
   only (`requireBoundDocument`). */
import { dec } from '@/domain/decimal'
import { executionDeadline } from '@/domain/lifecycle'
import { statementPeriod } from '@/lib/recon/obligation'
import { withSession } from '@/lib/db/withSession'
import { clock } from '@/lib/clock'
import { transition } from '@/lib/actions/lifecycle/transition'
import { one, raw, rows, toIso } from '@/lib/queries/transfers/sql'
import { assertSliceActor, sliceParties, systemCtx, type Actor } from '../actor'
import { operation } from '../run'
import { ok, TransferRefusal, type TransferState } from '../state'
import { EVIDENCE_KIND, loadSliceFull, money6, mustTransition, recordDocument, requireBoundDocument, requireSlice, requireState } from './common'
import { finaliseFees } from './fees'

type Out = Record<string, string | number | boolean | null>

export interface RecordExecutionInput {
  sliceId: string
  opProvisioned: boolean
  opBillingReattributed: boolean
  opObligationNetted: boolean
  buyerProviderTenantRef: string
  documentId?: string | null
  confirmedByAuthorityUserId?: string | null
  /** What the provider bills the buyer for the slice (decimal string ≥ 0) and the units that covers (> 0): both or
   *  neither. The obligation leg's statement (0612). */
  statementAmount?: string | null
  statementUnits?: string | null
}

const DECIMAL = /^\d{1,14}(\.\d{1,6})?$/

/** The statement's two numbers, checked. Pure. A lone field is `execution_statement_incomplete` ("both or neither");
 *  two fields that are not plain decimals, or units that are not above zero, are `execution_statement_invalid`: the user
 *  is told the number is the problem, not that a field is missing. */
export function statementOf(input: Pick<RecordExecutionInput, 'statementAmount' | 'statementUnits'>): { amount: string; units: string } | null {
  const amount = input.statementAmount?.trim() || null
  const units = input.statementUnits?.trim() || null
  if (amount === null && units === null) return null
  if (amount === null || units === null) {
    throw new TransferRefusal('execution_statement_incomplete', 'the provider\'s statement is an amount and the units it covers, both or neither')
  }
  if (!DECIMAL.test(amount) || !DECIMAL.test(units) || !dec(units).gt(0)) {
    throw new TransferRefusal('execution_statement_invalid', 'the amount and the units are plain numbers (up to 6 decimals), the units above zero')
  }
  return { amount, units }
}

export async function recordExecution(input: RecordExecutionInput, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'execution.confirm', actor, resource: `slice:${input.sliceId}` }, async ({ sink, setAuditTenant }) => {
    if (!(input.opProvisioned && input.opBillingReattributed && input.opObligationNetted)) {
      throw new TransferRefusal('execution_three_operations', 'provisioned, billing re-attributed and obligation netted — all three')
    }
    if (!input.buyerProviderTenantRef.trim()) throw new TransferRefusal('buyer_provider_ref_missing')
    const statement = statementOf(input)
    const ctx = systemCtx(actor)
    const done = await withSession(ctx, async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['provider', 'authority', 'desk'], ['provider.execution.confirm', 'slice.transition.executed'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      requireState(s, ['consented'])

      // SEC-006: two people behind a transfer's two provider-side acts.
      const consent = await one<{ recorded_by: string | null }>(
        tx,
        raw`select recorded_by from market.consent_instrument where slice_id = ${s.id}::uuid`,
      )
      if (actor.userId !== null && consent?.recorded_by && consent.recorded_by === actor.userId) {
        throw new TransferRefusal('second_person_required', 'the person who recorded the consent does not also confirm the execution')
      }
      if (input.documentId) {
        await requireBoundDocument(tx, input.documentId, { kind: EVIDENCE_KIND.execution, tenantId: s.seller_tenant_id, sliceId: s.id })
      }

      const doc =
        input.documentId ??
        (
          await recordDocument(tx, {
            tenantId: s.seller_tenant_id,
            kind: EVIDENCE_KIND.execution,
            uploadedBy: actor.userId,
            body: {
              slice_id: s.id,
              op_provisioned: true,
              op_billing_reattributed: true,
              op_obligation_netted: true,
              buyer_provider_tenant_ref: input.buyerProviderTenantRef,
              at: clock().iso(),
            },
          })
        ).id

      const ec = await one<{ id: string }>(
        tx,
        raw`insert into market.execution_confirmation (tenant_id, listing_id, slice_id, confirmed_at, confirmed_by_authority_id,
                                                       op_provisioned, op_billing_reattributed, op_obligation_netted,
                                                       buyer_provider_tenant_ref, document_id)
            values (${s.seller_tenant_id}::uuid, ${s.listing_id}::uuid, ${s.id}::uuid, ops.now(), ${parties.authorityId}::uuid,
                    ${input.opProvisioned}, ${input.opBillingReattributed}, ${input.opObligationNetted},
                    ${input.buyerProviderTenantRef}, ${doc}::uuid)
            on conflict (slice_id) do nothing
            returning id`,
      )
      // Append-only (Invariant 15): a second confirmation for the slice is the first one.
      const ecId = ec?.id ?? (await one<{ id: string }>(tx, raw`select id from market.execution_confirmation where slice_id = ${s.id}::uuid`))?.id
      if (!ecId) throw new Error('execution_confirmation insert returned nothing')
      await rows(tx, raw`update market.slice set provider_ref = ${input.buyerProviderTenantRef} where id = ${s.id}::uuid`)

      await finaliseFees(tx, s, actor)
      mustTransition(await transition('slice', s.id, 'executed', ctx, { tx, auditSink: sink }))

      // The obligation leg's statement (0612), in the execution's own transaction: what the PROVIDER says it bills
      // the buyer, never a figure of ours. The first confirmation's statement is the one (append-only, like it).
      let statementId: string | null = null
      if (statement) {
        const period = statementPeriod(clock().today())
        const st = await one<{ id: string }>(
          tx,
          raw`insert into market.provider_billing_observation (slice_id, execution_confirmation_id, seller_tenant_id, buyer_tenant_id,
                                                                provider, buyer_provider_ref, statement_amount, statement_currency,
                                                                statement_units, statement_unit, period_start, period_end, stated_by)
              select ${s.id}::uuid, ${ecId}::uuid, ${s.seller_tenant_id}::uuid, ${s.buyer_tenant_id}::uuid,
                     ${s.provider}::register.provider_kind, ${input.buyerProviderTenantRef.trim()}, ${money6(dec(statement.amount))}::numeric,
                     btrim(coalesce(l.committed_rate_currency, l.settlement_currency)), ${money6(dec(statement.units))}::numeric, l.unit,
                     ${period.start}::date, ${period.end}::date, ${actor.userId}::uuid
                from market.listing l where l.id = ${s.listing_id}::uuid
              on conflict (slice_id) do nothing
              returning id`,
        )
        statementId = st?.id ?? null
      }
      return { s, ec: ecId, statementId }
    })

    return ok<Out>('executed', { sliceId: done.s.id, executionConfirmationId: done.ec, providerStatementId: done.statementId })
  })
}

/**
 * The provider reports that the three operations could not be performed. 20 §8 A7: logged
 * against the provider's consent record at once. The EXIT itself (`failed_execution` →
 * refund) follows the ten-business-day window (20 §3): before the window closes the move
 * is refused with `execution_window_open` and the report stands on the record; after it,
 * the slice moves and the refund runs.
 */
export async function reportExecutionFailure(input: { sliceId: string; reason: string }, actor: Actor): Promise<TransferState<Out>> {
  return operation<Out>({ action: 'execution.confirm', actor, resource: `slice:${input.sliceId}` }, async ({ setAuditTenant }) => {
    const ctx = systemCtx(actor)
    const logged = await withSession(ctx, async (tx) => {
      const parties = await sliceParties(tx, input.sliceId)
      if (!parties) throw new TransferRefusal('slice_unknown')
      setAuditTenant(parties.sellerTenantId)
      assertSliceActor(actor, parties, ['provider', 'authority', 'desk'], ['provider.execution.report_failure', 'slice.exit.failed_execution'])
      const s = requireSlice(await loadSliceFull(tx, input.sliceId, true), input.sliceId)
      requireState(s, ['consented'])
      const consentedAt = toIso(s.consented_at) ?? clock().iso()
      const due = executionDeadline(consentedAt, 'US')
      await rows(
        tx,
        raw`insert into market.sla_breach (subject_type, subject_ref, sla, due_at, note)
            values ('slice', ${s.id}::uuid, 'execution_reported_failed', ${due}::date::timestamptz,
                    ${`provider ${s.provider} reported a failed execution: ${input.reason.slice(0, 500)} (20 §8 A7)`})`,
      )
      return { s, due }
    })
    if (logged.due >= clock().today()) {
      return ok<Out>('failure_logged_window_open', { sliceId: logged.s.id, executionDeadline: logged.due })
    }
    const { failExecution } = await import('./exits')
    return failExecution({ sliceId: logged.s.id }, actor)
  })
}
