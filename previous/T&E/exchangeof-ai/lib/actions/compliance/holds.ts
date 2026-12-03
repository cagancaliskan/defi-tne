'use server'
/* `/compliance/holds` — the amber band (ADR-02; 08 §2.4/§2.5). Release requires the SELLER's
   signed distress attestation and closes the review labelled `distressed`; Reject closes it
   without releasing. This package writes only `compliance.screen_review` — never
   `market.listing.state` directly (COMMON §9 / Invariant 1 of the plan:
   `lib/actions/lifecycle/transition.ts` is the sole writer of that column, and `compliance`
   does not hold a `listing.transition.*` permission in the frozen matrix). The listing's own
   progression past an open review is the listing-lifecycle guard's business, reading this
   table.

   SECURITY-R1 SEC-052 — three changes:
     · THE REVIEWER NO LONGER AUTHORS THE EVIDENCE IT REVIEWS. `recordDistressAttestationAction`
       let a compliance officer write the seller's distress statement (any expiry, no document)
       and then release the hold on it. The statement is the seller's, signed in the listing
       wizard (lib/actions/market-seller/wizard.ts `signDistressAttestationAction`, with its
       document); 0906 takes INSERT/UPDATE on the table away from staff and makes every new row
       a seller-signed one with a document. The export below survives only as a refusal
       (`attestation_from_seller`, audited) because components/compliance/holds-decision.tsx
       still imports it; it and its registry row go when that form is removed (W1-L6).
     · THE DECISION IS BOUND TO ITS OWN LISTING. It read the attestation of the POSTED
       listing and updated the posted review, so one listing's signed attestation released
       another's hold. The review is now read `for update`, its own `listing_id` is the one
       whose attestation counts, and a posted listing that disagrees is `not_found`.
     · ONE DECISION. The update is conditional (`outcome is null`), inside the same
       transaction as the read: two officers deciding at once get one decision and one
       `already_decided`. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { routes } from '@/lib/routes'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import { blank } from './input'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const RecordAttestationInput = z.object({
  idempotencyKey: z.string().min(8),
})

const recordAttestationHandler: Handler<z.output<typeof RecordAttestationInput>, ComplianceActionState> = async () => {
  throw new Refused('attestation_from_seller', 'the seller signs the distress statement in the listing wizard (08 §2.4)')
}
export async function recordDistressAttestationAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.holds.distress_attestation_recorded', permission: 'compliance.hold.release', schema: RecordAttestationInput, form }, recordAttestationHandler)
}

const DecideHoldInput = z.object({
  reviewId: z.string().uuid(),
  listingId: z.string().uuid().optional(),
  decision: z.enum(['release', 'reject']),
  note: blank(z.string().max(1000)),
  idempotencyKey: z.string().min(8),
})

const decideHoldHandler: Handler<z.output<typeof DecideHoldInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const listingId = await asCompliance(session, async (tx) => {
    const found = await rows<{ listing_id: string; outcome: string | null }>(
      tx,
      raw`select listing_id::text as listing_id, outcome from compliance.screen_review where id = ${input.reviewId}::uuid for update`,
    )
    const review = found[0]
    if (!review) throw new Refused('not_found')
    if (review.outcome !== null) throw new Refused('already_decided')
    if (input.listingId !== undefined && input.listingId !== review.listing_id) throw new Refused('not_found', 'the review belongs to another listing')

    if (input.decision === 'release') {
      // The seller's own signed attestation, with its document, for THIS review's listing.
      const attested = await rows<{ id: string }>(
        tx,
        raw`select id::text from compliance.distress_attestation where listing_id = ${review.listing_id}::uuid and document_id is not null`,
      )
      if (attested.length === 0) throw new Refused('distress_attestation_required')
    }

    const written = await rows<{ id: string }>(
      tx,
      raw`update compliance.screen_review
             set outcome = ${input.decision === 'release' ? 'approved' : 'rejected'}, reviewed_by = ${session.userId}::uuid,
                 reviewed_at = ops.now(), note = ${input.note ?? null}
           where id = ${input.reviewId}::uuid and outcome is null
          returning id::text`,
    )
    if (!written[0]) throw new Refused('already_decided')
    return review.listing_id
  })
  await audit('compliance.holds.decided', `screen_review:${input.reviewId}`, { decision: input.decision, listingId })
  revalidatePath(routes.compliance.root)
  return ok(input.decision === 'release' ? 'hold_released' : 'hold_rejected')
}
export async function decideHoldAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.holds.decided', permission: 'compliance.hold.release', schema: DecideHoldInput, form }, decideHoldHandler)
}
