'use server'
/* `/compliance/payouts` — 08 §6: a payout-destination change is four-eyes. The organisation's
   OWNER asks for it on /settings/payout (lib/actions/register/payout.ts), naming the account
   and the new reference, holder and jurisdiction; a compliance officer — never the requester,
   never the settlement revenue owner — approves it, and the approval IS the apply.

   ONE STEP, ONE TRANSACTION (Wave 0, 24 Sep 2026). This file used to hold three actions:
   compliance could REQUEST a change itself, a second officer APPROVED it, and then anyone
   holding the verb APPLIED it by typing a reference, a holder and a jurisdiction into a form
   — after the approval, so the approved change and the applied change were never compared,
   and the verdict it checked ignored `executed_at`, so the same approval applied again with
   any account. Now the values come from the request row itself (`payload`, written once by
   the requester and not updatable by any runtime role), the account is moved to exactly
   them inside the transaction that approves the request, and the 0902/0903 trigger refuses
   the UPDATE if any of that is not true — and, since 0903, spends the approval in the same
   statement that moves the account. No input on this action accepts a reference.

   The change also re-opens KYB as an event trigger — the 0009/0902 trigger inserts that row;
   this file does not duplicate it — and restarts the 24-hour first-settlement hold
   (`added_at`), and clears `verified_at`: the processor has not confirmed the new account. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { approverCarriesRevenueTag } from '@/lib/auth/access'
import { requireStepUp } from '@/lib/auth/step-up'
import { notifySecurity } from '@/lib/notify/security'
import { routes } from '@/lib/routes'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import { returnFourEyesHandler, ReturnFourEyesInput } from './four-eyes'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const ApproveAndApplyInput = z.object({
  fourEyesActionId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
})

const ACCOUNT_SUBJECT = /^payout_account:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/

type RequestRow = {
  kind: string
  subject_ref: string
  requested_by: string
  approved_at: unknown
  executed_at: unknown
  returned_at: unknown
  payload: { from_ref?: unknown; processor_ref?: unknown; holder?: unknown; jurisdiction?: unknown } | null
}

const present = (v: unknown) => v !== null && v !== undefined

/* What the database says when the move itself is refused, as the refusal the officer reads.
   Both mean the request no longer describes a change that can be made: the reference has
   meanwhile landed on another of the organisation's accounts (the (tenant_id, ref) UNIQUE),
   or the account is not where the request found it (0902 `payout_change_unbound`). The
   checks above normally answer first; these are the races they cannot see. */
function staleFromDb(e: unknown): Refused | null {
  for (let c: unknown = e, depth = 0; c && depth < 4; c = (c as { cause?: unknown }).cause, depth++) {
    const code = (c as { code?: unknown }).code
    const message = String((c as { message?: unknown }).message ?? '')
    if (code === '23505' || message.startsWith('payout_change_unbound')) return new Refused('payout_request_stale')
  }
  return null
}

const approveAndApplyHandler: Handler<z.output<typeof ApproveAndApplyInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  // SECURITY-R1 SEC-011: moving where an organisation is paid is a confirmed act — the officer
  // confirmed it is them in the last ten minutes (lib/auth/step-up.ts). Before any read.
  requireStepUp(session)
  const id = input.fourEyesActionId
  const applied = await asCompliance(session, async (tx) => {
    const found = await rows<RequestRow>(
      tx,
      raw`select kind::text as kind, subject_ref, requested_by::text as requested_by, approved_at, executed_at, payload, returned_at
            from ops.four_eyes_action where id = ${id}::uuid for update`,
    )
    const row = found[0]
    if (!row || row.kind !== 'payout_destination_change') throw new Refused('not_found')
    if (present(row.executed_at)) throw new Refused('four_eyes_already_executed')
    // Returned (0912, W5-S) is decided: a returned change is never applied.
    if (present(row.approved_at) || present(row.returned_at)) throw new Refused('already_decided')
    if (row.requested_by === session.userId) throw new Refused('four_eyes_same_person')
    if (await approverCarriesRevenueTag(tx, session.userId, 'payout_destination_change')) throw new Refused('four_eyes_revenue_owner')

    const account = ACCOUNT_SUBJECT.exec(row.subject_ref)?.[1]
    const p = row.payload
    if (!account || !p || typeof p.from_ref !== 'string' || typeof p.processor_ref !== 'string' || typeof p.holder !== 'string' || typeof p.jurisdiction !== 'string') {
      throw new Refused('not_found', 'the request does not name an account and a destination')
    }

    const current = await rows<{ ref: string; tenant_id: string }>(
      tx,
      raw`select processor_external_account_ref as ref, tenant_id::text as tenant_id
            from compliance.trusted_payout_account where id = ${account}::uuid for update`,
    )
    if (!current[0]) throw new Refused('not_found')
    // A newer request for the same account replaces this one, and a request made against a
    // reference that is no longer the account's own asks to change something already gone.
    const newer = await rows<{ id: string }>(
      tx,
      raw`select g.id::text as id from ops.four_eyes_action g
           where g.kind = 'payout_destination_change' and g.subject_ref = ${row.subject_ref} and g.id <> ${id}::uuid
             and (g.payload -> 'supersedes') @> jsonb_build_array(${id}::text)
           limit 1`,
    )
    if (newer.length > 0 || current[0].ref !== p.from_ref) throw new Refused('payout_request_stale')

    await tx.execute(raw`update ops.four_eyes_action set approved_by = ${session.userId}::uuid, approved_at = ops.now() where id = ${id}::uuid and approved_at is null and returned_at is null`)
    // The values are read from the request row by the database itself: nothing typed on
    // this page reaches the account. The account's own trigger (0903) stamps the approval
    // executed IN THIS STATEMENT — the approval is spent by the move itself, so no later
    // statement (or a caller that forgot one) can leave an applied approval unspent.
    await tx.execute(raw`
      update compliance.trusted_payout_account a
         set processor_external_account_ref = f.payload ->> 'processor_ref',
             account_holder_name = f.payload ->> 'holder',
             bank_jurisdiction = f.payload ->> 'jurisdiction',
             active = true,
             added_at = ops.now(),
             verified_at = null,
             -- 0917: which processor reported the destination, and its last four digits, are the REQUEST's — a change
             -- the processor reported (lib/payments/payee.ts, source 'processor') carries them; a typed one names none,
             -- so the old account's are cleared. The payouts switch waits for the processor's next report.
             processor = case when f.payload ->> 'source' = 'processor' and f.payload ->> 'processor' in ('stripe', 'iyzico', 'mock')
                              then f.payload ->> 'processor' end,
             last4 = case when f.payload ->> 'source' = 'processor' and f.payload ->> 'processor' in ('stripe', 'iyzico', 'mock')
                               and f.payload ->> 'last4' ~ '^[0-9]{4}$' then f.payload ->> 'last4' end,
             payouts_enabled = null,
             change_four_eyes_id = f.id
        from ops.four_eyes_action f
       where a.id = ${account}::uuid and f.id = ${id}::uuid
    `)
    // Checked, not consumed: the stamp is the trigger's. A move that left it unstamped did
    // not go through the trigger at all, and the transaction is rolled back as an error.
    const spent = await rows<{ id: string }>(
      tx,
      raw`select id::text as id from ops.four_eyes_action where id = ${id}::uuid and executed_at is not null`,
    )
    if (!spent[0]) throw new Error('payout_change_unstamped: the account moved without spending its approval (0903)')
    return { account, tenantId: current[0].tenant_id }
  }).catch((e: unknown) => {
    throw staleFromDb(e) ?? e
  })
  await audit('compliance.four_eyes.approved', `four_eyes_action:${id}`, { kind: 'payout_destination_change' })
  // The four-eyes id, never the references (a reference is not something the log keeps).
  const ref = await audit('compliance.payouts.destination_changed', `payout_account:${applied.account}`, { fourEyesActionId: id, tenantId: applied.tenantId })
  // SECURITY-R1 SEC-034: the organisation's owners, admins and finance seats hear that the
  // destination moved — the one mail a hijacked request cannot suppress. It never fails the
  // apply (lib/notify/security.ts).
  await notifySecurity({ event: 'payout_change_applied', tenantId: applied.tenantId, subjectUserId: null, actorUserId: session.userId, auditRowId: ref })
  revalidatePath(routes.compliance.root)
  return ok('payout_destination_changed')
}

export async function approveAndApplyPayoutChangeAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded(
    { action: 'compliance.payouts.destination_changed', permission: 'compliance.payout_destination.approve', schema: ApproveAndApplyInput, form },
    approveAndApplyHandler,
  )
}

/* RETURN… (W5-S; w5-staff-lists.md §3.4, W5-13, migration 0912). A compliance officer who will
   not approve an owner's payout change closes it with a reason, and the account stays where it
   is. The same people who may approve it may return it — never the requester (a customer owner,
   so never a staff seat anyway), never the settlement revenue owner. The reason is kept in the
   record and is never shown to the organisation; nothing moves. */
export async function returnPayoutChangeAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  const state = await guarded(
    { action: 'compliance.four_eyes.returned', permission: 'compliance.payout_destination.approve', schema: ReturnFourEyesInput, form },
    returnFourEyesHandler('payout_destination_change', 'compliance.payout_destination.approve'),
  )
  revalidatePath(routes.compliance.root)
  return state
}
