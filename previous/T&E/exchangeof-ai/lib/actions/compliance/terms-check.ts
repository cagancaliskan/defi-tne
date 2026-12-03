'use server'
/* `/compliance/terms` — the terms check a customer asked for (DECISIONS-SPEC D8, J36; W2-L6;
   decisions/solo.md §3.2). A compliance seat — `register.commitment.verify_assisted`, held by
   compliance and head_compliance and nobody else — compares the two sell terms (`SELL_TERMS`: the
   committed rate and the model lock) and the party named with the Order Form, and either confirms
   or returns. Since 0209 (founder 9 Oct 2026; Round 3 · Stage 5 lane D) that is the whole check:
   it is the remedy for `committed_rate_out_of_range`, the exception path WITHOUT PAPERWORK, so the
   other terms may still be "Not entered yet" and are neither compared nor waited for.

   BOTH DECISIONS NEED A FRESH STEP-UP (SECURITY-R2 SEC2-025): the guard's `stepUp` refuses
   `step_up_required` unless this session confirmed it is its person in the last ten minutes.

   CONFIRM is ONE `app_compliance` transaction (0204, 0205, 0206, 0209):
     1. lock the request; it must be `open` (`request_not_open`);
     2. lock the commitment; its version must be the one the customer asked about and it must
        still be unverified (`terms_changed` — an edit supersedes the request by itself, so this
        is the race the lock closes);
     3. the two sell terms are entered (`terms_not_entered`; 0209 refuses the same — the other
        terms may still be pending);
     4. the organisation's legal name is still the one it asked under (`party_changed`, SEC2-023;
        a rename supersedes the request by itself, so this is the race again);
     5. THIS person opened the Order Form of THIS request (`order_form_not_opened`, SEC2-007): the
        required `register.terms_check.read { what: 'order_form' }` row the Order Form handler
        writes before the bytes leave — the terms are compared with it, not with memory;
     6. SEC-024's two rate checks, the same the customer's verify path makes: a rate that is not
        a per-unit price never becomes an index reference;
     7. stamp the commitment verified by this person at the business clock (0204's (b″) admits it
        only from a compliance seat on this open request, and (b′) still refuses an author);
     8. close the request `verified`;
     9. `register.record_observed_bilateral_assisted(request)` files the SAME one observed_bilateral
        reference the customer's path files, `contributor_tenant_id` the customer, under the
        provider's instrument (0205).
   Then the two audit rows — the staff chain `register.terms_check.confirm`, and the customer's
   chain `register.commitment.verify { via: 'terms_check' }` (both say `checked: 'sell_terms'`) (the actor is recorded; the role is
   left empty, so the customer's audit view never names a staff role) — both REQUIRED
   (SEC2-026, SEC-033's contract): a decision the chain cannot record answers `failed`, never
   "done". Then one mail to the person who asked (`terms_check.confirmed`).

   RETURN closes the request `returned` with one closed reason: the staff chain and the
   customer's chain each get `register.terms_check.return { reason }`, both required (SEC2-026);
   the mail (`terms_check.returned`) carries no reason — it is on the commitment's page. A request
   returned for its party or another reason is not asked again unchanged (0205, SEC2-022).

   Neither revalidates /compliance/terms: the open sheet keeps its one status line ("Confirmed.
   The commitment is verified.") instead of being redrawn as a closed request, and closing the
   sheet reads the list again (components/compliance/terms-check-decision.tsx). */
import { z } from 'zod'

import { sellTermsPending } from '@/domain/register/terms'
import { writeAudit } from '@/lib/queries/auth/audit'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { asCompliance, raw, rows, type Tx } from '@/lib/queries/compliance/sql'
import { RETURN_REASONS } from '@/lib/queries/register/terms-check'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const ConfirmInput = z.object({
  requestId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
})

const ReturnInput = ConfirmInput.extend({
  reason: z.enum(RETURN_REASONS),
})

type Locked = {
  id: string
  tenant_id: string
  commitment_id: string
  commitment_version: number
  state: string
  requested_by: string
  party_name: string | null
}

/** Lock the request; refuse anything that is not open. */
async function lockOpen(tx: Tx, requestId: string): Promise<Locked> {
  const r = (
    await rows<Locked>(
      tx,
      raw`select r.id::text as id, r.tenant_id::text as tenant_id, r.commitment_id::text as commitment_id,
                 r.commitment_version, r.state, r.requested_by::text as requested_by, r.party_name
            from register.verification_request r
           where r.id = ${requestId}::uuid
             for update`,
    )
  )[0]
  if (!r || r.state !== 'open') throw new Refused('request_not_open')
  return r
}

/** The person who asked: where the mail goes, in their language. */
async function askerIn(tx: Tx, userId: string): Promise<{ email: string; locale: 'en' | 'tr' } | null> {
  const u = (await rows<{ email: string; locale: string }>(tx, raw`select auth.email_for_mail(u.id) as email, u.locale from auth."user" u where u.id = ${userId}::uuid`))[0]
  return u ? { email: u.email, locale: u.locale === 'tr' ? 'tr' : 'en' } : null
}

const confirm: Handler<z.output<typeof ConfirmInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const done = await asCompliance(session, async (tx) => {
    const r = await lockOpen(tx, input.requestId)
    const c = (
      await rows<{
        version: number
        data_quality: string
        label: string
        terms_pending: string[] | null
        party_now: string
        opened: boolean
        rate_not_positive: boolean
        rate_implausible: boolean
      }>(
        tx,
        raw`select c.version, c.data_quality::text as data_quality, c.label, c.terms_pending,
                   t.display_name as party_now,
                   exists (select 1 from ops.audit_event a
                            where a.actor_user_id = ${session.userId}::uuid and a.action = 'register.terms_check.read'
                              and a.resource_type = 'verification_request' and a.resource_id = ${r.id}
                              and a.detail ->> 'what' = 'order_form') as opened,
                   (c.committed_rate is not null and c.committed_rate <= 0) as rate_not_positive,
                   (c.committed_rate is not null and c.committed_rate_currency = c.currency and c.committed_rate >= c.amount) as rate_implausible
              from register.commitment c
              join core.tenant t on t.id = c.tenant_id
             where c.id = ${r.commitment_id}::uuid
               for update of c`,
      )
    )[0]
    if (!c || c.version !== r.commitment_version || c.data_quality === 'verified') throw new Refused('terms_changed')
    // 0209: the two terms we compare are there; the others may still be "Not entered yet".
    if (sellTermsPending(Array.isArray(c.terms_pending) ? c.terms_pending.map(String) : []).length > 0) throw new Refused('terms_not_entered')
    // SEC2-023: the party the Order Form is compared with is the one the customer asked under.
    if (r.party_name !== null && r.party_name !== c.party_now) throw new Refused('party_changed')
    // SEC2-007: the checker opened THIS request's Order Form (the handler's required read row).
    if (!c.opened) throw new Refused('order_form_not_opened')
    // SEC-024 (as lib/actions/register/commitments.ts): compared in SQL on the numeric columns.
    if (c.rate_not_positive) throw new Refused('committed_rate_not_positive')
    if (c.rate_implausible) throw new Refused('attested_rate_implausible')

    await tx.execute(
      raw`update register.commitment set data_quality = 'verified', verified_by = ${session.userId}::uuid, verified_at = ops.now()
           where id = ${r.commitment_id}::uuid`,
    )
    await tx.execute(
      raw`update register.verification_request set state = 'verified', decided_by = ${session.userId}::uuid, decided_at = ops.now()
           where id = ${r.id}::uuid`,
    )
    const ref = (await rows<{ ref: string | null }>(tx, raw`select register.record_observed_bilateral_assisted(${r.id}::uuid)::text as ref`))[0]
    return { request: r, label: c.label, marketReferenceId: ref?.ref ?? null, asker: await askerIn(tx, r.requested_by) }
  })

  const { request: r } = done
  // SEC2-026: both rows required — a decision the chain cannot record is not reported as done.
  await audit(
    'register.terms_check.confirm',
    `verification_request:${r.id}`,
    { outcome: 'ok', tenant_id: r.tenant_id, commitment_id: r.commitment_id, market_reference_id: done.marketReferenceId, checked: 'sell_terms' },
    { required: true },
  )
  // The customer's own chain: the same action its colleague path writes, marked as ours.
  await writeAudit({
    tenantId: r.tenant_id,
    actorUserId: session.userId,
    actorRole: null,
    action: 'register.commitment.verify',
    resource: `commitment:${r.commitment_id}`,
    // `checked`: what this verification compared (0209) — the sell terms, never "every term".
    meta: { outcome: 'ok', via: 'terms_check', requestId: r.id, market_reference_id: done.marketReferenceId, checked: 'sell_terms' },
    required: true,
  })
  if (done.asker) {
    await enqueueOutbox({
      to: done.asker.email,
      template: 'terms_check.confirmed', // adapters/mock/templates.ts catalogue id
      locale: done.asker.locale,
      vars: { commitment: done.label },
      idempotencyKey: `terms_check_confirmed:${r.id}`,
      tenantId: r.tenant_id,
    })
  }
  return ok('terms_confirmed', r.commitment_id)
}

const giveBack: Handler<z.output<typeof ReturnInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const done = await asCompliance(session, async (tx) => {
    const r = await lockOpen(tx, input.requestId)
    await tx.execute(
      raw`update register.verification_request
             set state = 'returned', decided_by = ${session.userId}::uuid, decided_at = ops.now(), return_reason = ${input.reason}
           where id = ${r.id}::uuid`,
    )
    const label = (await rows<{ label: string }>(tx, raw`select c.label from register.commitment c where c.id = ${r.commitment_id}::uuid`))[0]?.label ?? ''
    return { request: r, label, asker: await askerIn(tx, r.requested_by) }
  })

  const { request: r } = done
  // SEC2-026: both rows required, as for a confirm.
  await audit('register.terms_check.return', `verification_request:${r.id}`, { outcome: 'ok', tenant_id: r.tenant_id, commitment_id: r.commitment_id, reason: input.reason }, { required: true })
  await writeAudit({
    tenantId: r.tenant_id,
    actorUserId: session.userId,
    actorRole: null,
    action: 'register.terms_check.return',
    resource: `commitment:${r.commitment_id}`,
    meta: { outcome: 'ok', requestId: r.id, reason: input.reason },
    required: true,
  })
  if (done.asker) {
    await enqueueOutbox({
      to: done.asker.email,
      template: 'terms_check.returned', // no reason in the mail: it is on the commitment's page
      locale: done.asker.locale,
      vars: { commitment: done.label },
      idempotencyKey: `terms_check_returned:${r.id}`,
      tenantId: r.tenant_id,
    })
  }
  return ok('terms_returned', r.commitment_id)
}

export async function confirmTermsAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'register.terms_check.confirm', permission: 'register.commitment.verify_assisted', schema: ConfirmInput, form, stepUp: true }, confirm)
}

export async function returnTermsAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'register.terms_check.return', permission: 'register.commitment.verify_assisted', schema: ReturnInput, form, stepUp: true }, giveBack)
}
