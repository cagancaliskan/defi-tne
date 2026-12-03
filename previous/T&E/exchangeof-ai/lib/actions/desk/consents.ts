'use server'
/* `/desk/consents/new` + `/desk/consents/[id]` — send the letter, record the written
   response (P5B-desk.md build item 5; 19 §5; 20 §3; ADR-04).

   Doors onto the Transfers core (WAVE3-FIX; `lib/actions/transfers/doors.ts`):

     · `sendConsentRequestAction` → `sendConsentRequest`: the authority must be ACTIVE and
       VERIFIED on the register and belong to the slice's provider (an unlisted name is
       "verbal comfort, i.e. nothing"); the letter (both parties, the slice, its term,
       "T&E is broker and not principal") and the slice schedule are recorded as hashed
       evidence documents; the consent request row and `matched → consent_requested` happen
       in one transaction; the Mailer letter goes out after the commit.
     · `recordConsentResponseAction` → `recordProviderResponse`: a written consent inserts
       the consent instrument (the DB trigger checks the register) and runs
       `fundOnConsent` in the SAME transaction — `Payments.collect`, the settlement row with
       the 28-day deadline and the first-payout hold, the payment event, the ledger entry —
       and moves the slice to `consented`; a failed collection leaves `funding_pending`
       with the buyer's retry. A written refusal records the refusal document, voids the
       fee and moves the slice to `refused`.

   THE PROVIDER'S OWN DOCUMENT (SECURITY-R1 SEC-006). A consent the desk records collects the
   buyer's money, and it used to take nothing but a text box: the core wrote the instrument
   from what the desk typed. Now a recorded CONSENT needs the provider's written consent as
   received — the file on the form (`providerDocument`). This action stores those bytes, hashed,
   under the slice's seller (`consent_written_response`), and hands the core a `documentId`: the
   instrument (`consent_instrument`, or `consent_refusal` for a refusal) whose canonical body
   names this slice, this request, this authority and the provider document's id and sha256 —
   so the instrument that completes the pack is bound to the slice it consents to and to the
   bytes the provider sent. Without the file a consent is refused `consent_needs_document`
   before the core is called; a refusal may still be recorded from its text alone (no money
   moves on a refusal). Which person may record it — never the one who sent the request — is
   the core's rule (SEC-006, L3).

   Neither door writes `market.consent_request` or a `state` column itself. */
import { revalidatePath } from 'next/cache'
import type { z } from 'zod'

import { actorFromSession } from '@/lib/actions/transfers/actor'
import { recordDocument } from '@/lib/actions/transfers/core/common'
import { recordProviderResponse, sendConsentRequest } from '@/lib/actions/transfers/core/consent'
import { DeskConsentRequestInput, DeskConsentResponseInput, toDeskState } from '@/lib/actions/transfers/doors'
import { clock } from '@/lib/clock'
import { asDesk, raw, rows } from '@/lib/queries/desk/sql'
import { routes } from '@/lib/routes'
import { Refused, guarded, refused, storeDeskDocument, uploadedFile, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

const sendHandler: Handler<z.output<typeof DeskConsentRequestInput>, DeskActionState> = async ({ session, input }) => {
  const outcome = await sendConsentRequest(
    { sliceId: input.sliceId, authorityId: input.authorityId, channel: input.channel },
    actorFromSession(session, input.idempotencyKey),
  )
  if (outcome.status === 'ok') {
    revalidatePath(routes.desk.transfers)
    revalidatePath(routes.desk.root)
  }
  return toDeskState(outcome, 'sliceId')
}

export async function sendConsentRequestAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.consents.request_sent', permission: 'desk.consent_request.create', schema: DeskConsentRequestInput, form }, sendHandler)
}

function responseHandler(providerDocument: File | null): Handler<z.output<typeof DeskConsentResponseInput>, DeskActionState> {
  return async ({ session, input }) => {
    const request = (await asDesk(session, (tx) =>
      rows<{ slice_id: string; authority_id: string; seller_tenant_id: string }>(
        tx,
        raw`select cr.slice_id::text, cr.authority_id::text, s.tenant_id::text as seller_tenant_id
              from market.consent_request cr join market.slice s on s.id = cr.slice_id
             where cr.id = ${input.consentRequestId}::uuid`,
      ),
    ))[0]
    if (!request) return refused('not_found', undefined, `no consent request ${input.consentRequestId}`)

    const consenting = input.outcome === 'accepted'
    if (consenting && !providerDocument) throw new Refused('consent_needs_document')
    // Fix round (verifier 2 #6): a refusal recorded for the provider is the provider's own
    // written answer too — never the desk's word alone.
    if (!consenting && !providerDocument) throw new Refused('refusal_needs_document')

    const documentId = providerDocument
      ? await asDesk(session, async (tx) => {
          const received = await storeDeskDocument(tx, {
            file: providerDocument,
            tenantId: request.seller_tenant_id,
            kind: 'consent_written_response',
            uploadedBy: session.userId,
            keyPrefix: 'transfers/consent_written_response',
          })
          const instrument = await recordDocument(tx, {
            tenantId: request.seller_tenant_id,
            kind: consenting ? 'consent_instrument' : 'consent_refusal',
            uploadedBy: session.userId,
            body: {
              slice_id: request.slice_id,
              consent_request_id: input.consentRequestId,
              authority_id: request.authority_id,
              ...(consenting ? { per_transaction: true } : { reason: input.responseText }),
              written_response: input.responseText,
              provider_document: { document_id: received.id, sha256: received.sha256 },
              recorded_by: 'desk',
              at: clock().iso(),
            },
          })
          return instrument.id
        })
      : null

    const outcome = await recordProviderResponse(
      {
        sliceId: request.slice_id,
        outcome: consenting ? 'consented' : 'refused',
        reason: consenting ? null : input.responseText,
        writtenResponse: input.responseText,
        documentId,
      },
      actorFromSession(session, input.idempotencyKey),
    )
    if (outcome.status === 'ok') {
      revalidatePath(routes.desk.transfers)
      revalidatePath(routes.desk.root)
    }
    return toDeskState(outcome)
  }
}

export async function recordConsentResponseAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded(
    // SECURITY-R2 SEC2-025: a recorded consent collects the buyer's money — a fresh step-up.
    { action: 'desk.consents.response_recorded', permission: 'desk.consent_request.create', schema: DeskConsentResponseInput, form, stepUp: true },
    responseHandler(uploadedFile(form, 'providerDocument')),
  )
}
