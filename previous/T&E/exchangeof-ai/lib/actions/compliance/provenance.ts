'use server'
/* `/compliance/provenance` — the manual-review decision (08 §2.3). A credit-broker "yes"
   is already auto-rejected by the 0009 trigger before this action ever runs; this closes
   out the manual-review queue for the other seven questions.

   SECURITY-R2 SEC2-038: a rejection ENDS the offer it was filed on. It used to record the
   decision and leave the listing where it stood — a draft still holding its units against the
   cap, or an offer still moving towards the market on a declaration compliance had refused. The
   listing leaves through the transition service (`rejectListing`, ADR-01) with the documented
   reason `unverified_commitment`, whose rule is exactly this one (lib/actions/lifecycle/types.ts:
   "08 §2.3 — a signed provenance declaration accompanies the listing"). From `listed` the
   matrix has no `rejected` exit; that listing is left to the desk's withdrawal, and the audit
   row says which state it was in.

   ROUND 3 · STAGE 4 (0913, plan 3b): the queue now holds every declaration with an unusual answer
   — a dispute or provider notice, delivery not permitted, pledged or listed elsewhere — and every
   one whose seller wrote a NOTE (`compliance.provenance_declaration.note`, ≤ 500, compliance's to
   read). The decision reads the same answers and the note, and its audit row names which of them
   sent the declaration here (`reasons`), so the record says what the analyst decided ON. A
   cleared declaration lifts 0402's `provenance_review_pending` hold on the offer; a rejected one
   ends it, as before. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { rejectListing } from '@/lib/actions/market-seller/advance'
import { routes } from '@/lib/routes'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import { blank } from './input'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const DecideProvenanceInput = z.object({
  declarationId: z.string().uuid(),
  decision: z.enum(['cleared', 'rejected']),
  note: blank(z.string().max(1000)),
  idempotencyKey: z.string().min(8),
})

/** The states a listing may still be `rejected` from (domain/lifecycle LISTING_TRANSITIONS). */
const REJECTABLE: readonly string[] = ['intake', 'attested', 'kyb_cleared', 'consent_precheck']

const handler: Handler<z.output<typeof DecideProvenanceInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const found = await asCompliance(session, (tx) =>
    rows<{ decision: string | null; listing_id: string; tenant_id: string; state: string; reasons: string | null }>(
      tx,
      raw`select d.decision, d.listing_id::text as listing_id, l.tenant_id::text as tenant_id, l.state::text as state,
                 concat_ws(',',
                   case when d.promotional_any then 'promotional' end,
                   case when d.granted_any then 'granted' end,
                   case when d.third_party_acquired then 'third_party_acquired' end,
                   case when not d.no_dispute then 'dispute_or_notice' end,
                   case when not d.agreement_permits_delivery then 'agreement_does_not_permit_delivery' end,
                   case when not d.not_encumbered then 'encumbered_elsewhere' end,
                   case when d.note is not null and btrim(d.note) <> '' then 'note' end) as reasons
            from compliance.provenance_declaration d
            join market.listing l on l.id = d.listing_id
           where d.id = ${input.declarationId}::uuid`,
    ),
  )
  const declaration = found[0]
  if (!declaration) throw new Refused('not_found')
  if (declaration.decision !== null) throw new Refused('already_decided')

  // Once: a second analyst's decision racing this one finds nothing left to decide (0910 §3
  // grants the columns to the compliance function alone).
  const decided = await asCompliance(session, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`update compliance.provenance_declaration
             set decision = ${input.decision}, decision_note = ${input.note ?? null}, reviewed_by = ${session.userId}::uuid, reviewed_at = ops.now()
           where id = ${input.declarationId}::uuid and decision is null
          returning id::text`,
    ),
  )
  if (!decided[0]) throw new Refused('already_decided')

  // SEC2-038: a refused declaration ends the offer it was filed on, while the matrix allows it
  // (intake to consent_precheck). The move writes its own `listing.transition.rejected` row.
  let listing: string = declaration.state
  if (input.decision === 'rejected' && REJECTABLE.includes(declaration.state)) {
    const moved = await rejectListing(declaration.listing_id, 'unverified_commitment', {
      tenantId: declaration.tenant_id,
      userId: session.userId,
      orgType: 'te_staff',
      role: session.role,
      idempotencyKey: `${input.idempotencyKey}:provenance`,
      ip: session.ip,
    })
    listing = moved.ok ? 'rejected' : `${declaration.state}:${moved.code ?? 'refused'}`
  }
  await audit('compliance.provenance.decide', `provenance_declaration:${input.declarationId}`, { decision: input.decision, listing, reasons: declaration.reasons || null })
  revalidatePath(routes.compliance.root)
  return ok(`provenance_${input.decision}`)
}

export async function decideProvenanceAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.provenance.decide', permission: 'compliance.provenance.decide', schema: DecideProvenanceInput, form }, handler)
}
