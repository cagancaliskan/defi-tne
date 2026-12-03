'use server'
/* `/desk/authorities` — the consent-authority register (P5B-desk.md build item 6; 19 §5).

   TWO PEOPLE (SECURITY-R1 SEC-006). A name on this register is what makes a provider's
   consent a consent: `market.assert_authority_on_register` (0007) accepts an instrument
   signed by any ACTIVE, VERIFIED authority, and recording a consent collects the buyer's
   money. `createAuthorityAction` used to stamp `verified_at` itself when the same person
   ticked "channel established independently", so one desk seat could put "J. Doe, provider
   counsel" on the register and record J. Doe's consent to its own match.

   Now the register takes two steps and two people:
     · `createAuthorityAction` registers the person UNVERIFIED — the tick is the creator's
       claim, and a document showing how the channel was reached may be attached;
     · `confirmAuthorityAction` verifies it: a desk lead or a compliance seat who is NOT the
       person who registered it, against the channel evidence document (attached then, or at
       registration). Only then is `verified_at` set.
   0304 (`market.consent_authority_two_people`) holds the same rules in the database for every
   runtime writer: born unverified, created by the session's person, verified once by another
   person with the evidence, frozen afterwards.

   THE SECOND PERSON CHECKS SOMETHING (SECURITY-R2 SEC2-003). The confirmer used to see a name
   and click: the address the letter goes to and the evidence were shown to nobody, so a desk seat
   colluding with a seller could register "Jane Roe, Anthropic" at the seller's own domain and
   have it confirmed blind. Now `confirmAuthorityAction`
     · requires the `fingerprint` the page drew (lib/queries/desk/reference.ts
       `authorityFingerprint`: the name, role, address, provider, instrument and evidence
       document), recomputed here under `FOR UPDATE` — missing or different is
       `authority_changed`, and nothing is written;
     · refuses `evidence_not_opened` unless this person opened the evidence document being
       confirmed (`desk.authorities.evidence_read`, written by `authorityEvidence` before the
       bytes left), or attaches the document now themselves;
     · asks for a fresh step-up (SEC2-025: `stepUp`, lib/actions/desk/guard.ts). */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { routes } from '@/lib/routes'
import { authorityFingerprint } from '@/lib/queries/desk/reference'
import { asDesk, raw, rows } from '@/lib/queries/desk/sql'
import { Refused, guarded, ok, storeDeskDocument, uploadedFile, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

/** The kind a channel-evidence document is filed under (a staff document: no tenant). */
const CHANNEL_EVIDENCE_KIND = 'consent_authority_channel_evidence'

/* A box left empty is a field not given (final gate, 27 Sep 2026). The form always posts its
   optional boxes, and an empty "instrument" reached the insert as `''::market.instrument_kind` —
   an enum Postgres refuses — so registering a person with no instrument, the usual case, answered
   "Something did not complete." every time. */
const blankToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

const CreateAuthorityInput = z.object({
  provider: z.string().min(1),
  instrument: z.preprocess(blankToUndefined, z.string().optional()),
  personName: z.string().min(1).max(200),
  role: z.preprocess(blankToUndefined, z.string().max(200).optional()),
  email: z.preprocess(blankToUndefined, z.email().optional()),
  channelEstablishedIndependently: z.enum(['true', 'false']),
  idempotencyKey: z.string().min(8),
})

function createHandler(evidence: File | null): Handler<z.output<typeof CreateAuthorityInput>, DeskActionState> {
  return async ({ session, input, audit }) => {
    const id = await asDesk(session, async (tx) => {
      const doc = evidence
        ? await storeDeskDocument(tx, { file: evidence, tenantId: null, kind: CHANNEL_EVIDENCE_KIND, uploadedBy: session.userId, keyPrefix: `desk/authority-evidence/${input.provider}` })
        : null
      const created = await rows<{ id: string }>(
        tx,
        raw`insert into market.consent_authority (provider, instrument, person_name, role, email, channel_established_independently, channel_evidence_document_id, created_by)
              values (${input.provider}::register.provider_kind, ${input.instrument ?? null}::market.instrument_kind, ${input.personName}, ${input.role ?? null}, ${input.email ?? null},
                      ${input.channelEstablishedIndependently === 'true'}, ${doc?.id ?? null}::uuid, ${session.userId}::uuid)
              returning id::text`,
      )
      return created[0].id
    })
    await audit('desk.authorities.created', `authority:${id}`, { provider: input.provider, evidenceAttached: evidence !== null })
    revalidatePath(routes.desk.providers)
    return ok('created', id)
  }
}
export async function createAuthorityAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.authorities.created', permission: 'desk.authority.write', schema: CreateAuthorityInput, form }, createHandler(uploadedFile(form, 'channelEvidence')))
}

/* WHO CONFIRMS. A desk lead, or compliance — never a plain desk seat, which is the one that
   registers names. The verb is `desk.authority.confirm` (25 Sep 2026, ADR-0012), held by exactly
   those three roles in lib/auth/roles.ts, so the guard's `assert` is the whole check: the
   handler's private role list is gone (the matrix is the one source), and an impersonated
   session is refused by `assert` itself because the verb is a write. The guard used to ask for
   `desk.read` — a read — and narrow it here, which made a signing act look like a read to the
   matrix. The "not the creator" rule stays in the handler and in 0304. */
const ConfirmAuthorityInput = z.object({
  authorityId: z.uuid(),
  // The page's `authorityFingerprint` of the row it drew. Optional at the boundary so a form
  // without it is refused `authority_changed` with its row, not bounced as a field error.
  fingerprint: z.string().max(128).optional(),
  idempotencyKey: z.string().min(8),
})

function confirmHandler(evidence: File | null): Handler<z.output<typeof ConfirmAuthorityInput>, DeskActionState> {
  return async ({ session, input, audit }) => {
    const outcome = await asDesk(session, async (tx) => {
      const a = (await rows<{
        created_by: string | null; verified_at: unknown; active: boolean; channel_evidence_document_id: string | null
        person_name: string; role: string | null; email: string | null; provider: string; instrument: string | null
      }>(
        tx,
        raw`select created_by::text, verified_at, active, channel_evidence_document_id::text,
                   person_name, role, email, provider::text as provider, instrument::text as instrument
              from market.consent_authority where id = ${input.authorityId}::uuid for update`,
      ))[0]
      if (!a) throw new Refused('not_found')
      if (a.verified_at) return 'already_confirmed' as const
      if (!a.active) throw new Refused('authority_unlisted')
      if (a.created_by === null || a.created_by === session.userId) throw new Refused('authority_second_person')

      // SEC2-003: what the confirmer was shown is what is confirmed.
      const shown = authorityFingerprint({
        personName: a.person_name, role: a.role, email: a.email, provider: a.provider, instrument: a.instrument, evidenceDocumentId: a.channel_evidence_document_id,
      })
      if (!input.fingerprint || input.fingerprint.toLowerCase() !== shown) throw new Refused('authority_changed')

      const attached = evidence
        ? await storeDeskDocument(tx, { file: evidence, tenantId: null, kind: CHANNEL_EVIDENCE_KIND, uploadedBy: session.userId, keyPrefix: `desk/authority-evidence/${input.authorityId}` })
        : null
      const evidenceId = attached?.id ?? a.channel_evidence_document_id
      if (!evidenceId) throw new Refused('authority_evidence_required')

      // SEC2-003: the evidence was opened by THIS person — the required row `authorityEvidence`
      // writes before the bytes leave, for this entry and this document — unless they attach it
      // now, which is their own document.
      if (!attached) {
        const opened = await rows<{ one: number }>(
          tx,
          raw`select 1 as one from ops.audit_event
               where actor_user_id = ${session.userId}::uuid
                 and action = 'desk.authorities.evidence_read'
                 and resource_type = 'authority' and resource_id = ${input.authorityId}
                 and detail ->> 'document_id' = ${evidenceId}
               limit 1`,
        )
        if (opened.length === 0) throw new Refused('evidence_not_opened')
      }

      await tx.execute(raw`
        update market.consent_authority
           set channel_evidence_document_id = ${evidenceId}::uuid,
               channel_established_independently = true,
               verified_by = ${session.userId}::uuid,
               verified_at = ops.now()
         where id = ${input.authorityId}::uuid
      `)
      return 'confirmed' as const
    })
    if (outcome === 'confirmed') {
      await audit('desk.authorities.confirmed', `authority:${input.authorityId}`, { evidenceAttachedNow: evidence !== null })
      revalidatePath(routes.desk.providers)
    }
    return ok(outcome)
  }
}
export async function confirmAuthorityAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.authorities.confirmed', permission: 'desk.authority.confirm', schema: ConfirmAuthorityInput, form, stepUp: true }, confirmHandler(uploadedFile(form, 'channelEvidence')))
}

const DeactivateInput = z.object({ authorityId: z.uuid(), idempotencyKey: z.string().min(8) })
const deactivateHandler: Handler<z.output<typeof DeactivateInput>, DeskActionState> = async ({ session, input, audit }) => {
  await asDesk(session, (tx) => tx.execute(raw`update market.consent_authority set active = false where id = ${input.authorityId}::uuid`))
  await audit('desk.authorities.deactivated', `authority:${input.authorityId}`)
  revalidatePath(routes.desk.providers)
  return ok('deactivated')
}
export async function deactivateAuthorityAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.authorities.deactivated', permission: 'desk.authority.write', schema: DeactivateInput, form }, deactivateHandler)
}
