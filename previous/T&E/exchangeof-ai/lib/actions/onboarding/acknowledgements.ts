/* Step 5 — the versioned acknowledgements (ADR-15).

   Six kinds, each with a VERSION. The version is the point: "the customer accepted the
   terms" is worth nothing a year later; "this tenant signed telemetry_licence v1 at
   09:14 UTC on 14 Sep 2026 from this address, against this document hash" is an answer.
   Guards read these rows directly — `g_matched` will not match a buyer who has not signed
   the mirror-intermediation ban (ADR-04), so an unsigned acknowledgement is not a nag
   screen, it is a closed door further down.

   Signing goes through the `Esign` mock, which produces an envelope; the row records the
   version, the moment, the address and the document. Two of the texts on the page —
   the sanction ladder and the audit right — are shown but not signed here: they are
   conditions of the terms rather than separate instruments, and `core.acknowledgement_kind`
   is a closed enum with six values (domain/enums.ts). P2's report asks whether they should
   become kinds of their own.

   25 Sep 2026 (W2-L7; DECISIONS-SPEC D11, R32): a personal account signs the PERSONAL versions
   of these texts, which are not in force until counsel approves them — so it is refused
   `personal_texts_pending` first, before anything is written. The version recorded is the one
   in force for the account's kind (`acknowledgementVersionFor`).

   EACH SIDE SIGNS ITS OWN PLEDGE (SECURITY-R2 SEC2-039, 26 Sep 2026). `acknowledgement.sign` is
   held by the owner and by both officers, so any of them signed either side's text: a signing
   officer the buyer's `mirror_intermediation_ban`, a buyer officer the seller's `finality`. The
   buyer's pledge now also needs `quote.accept` and the seller's `listing.create` — asked through
   `assert`, the grant-aware `can()` rule, so an owner holding `buy` or `sign` (a one-person
   company's sole-member grants, J39) still signs both, and an owner holding neither signs
   neither. The other four texts are the organisation's and keep `acknowledgement.sign` alone. */
'use server'

import { z } from 'zod'

import { ACKNOWLEDGEMENT_KIND, type AcknowledgementKind } from '@/domain/enums'
import { ok, type ActionState } from '@/components/auth/action-state'
import { Refused, guarded } from '@/lib/actions/onboarding/guard'
import { acknowledgementVersionFor } from '@/components/auth/acknowledgement-versions'
import { assert } from '@/lib/auth/access'
import { requirePersonalTextsSignable } from '@/lib/auth/personal-texts'
import type { Permission } from '@/lib/auth/roles'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

/** SEC2-039: the side's own verb each side's pledge needs besides `acknowledgement.sign`. */
const PLEDGE_VERB: Readonly<Partial<Record<AcknowledgementKind, Permission>>> = {
  mirror_intermediation_ban: 'quote.accept',
  finality: 'listing.create',
}

const SignInput = z.object({
  kind: z.enum(ACKNOWLEDGEMENT_KIND as unknown as [string, ...string[]]),
  idempotencyKey: z.string().min(8),
})

export async function signAcknowledgementAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.acknowledgement.sign', permission: 'acknowledgement.sign', schema: SignInput, form },
    async ({ session, input, audit }) => {
      requirePersonalTextsSignable(session, (code) => {
        throw new Refused(code)
      })
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      // SEC2-039: the buyer's pledge by a seat that buys, the seller's by a seat that lists.
      const sideVerb = PLEDGE_VERB[input.kind as AcknowledgementKind]
      if (sideVerb) assert(session, sideVerb)

      const version = acknowledgementVersionFor(input.kind as AcknowledgementKind, session.accountKind)

      const inserted = await asStaff(session.userId, (tx) =>
        rows<{ id: string }>(
          tx,
          raw`insert into core.acknowledgement (tenant_id, kind, version, signed_by, ip)
              values (${tenantId}::uuid, ${input.kind}::core.acknowledgement_kind, ${version},
                      ${session.userId}::uuid, ${session.ip}::inet)
              on conflict (tenant_id, kind, version) do nothing
              returning id`,
        ),
      )

      await audit('onboarding.acknowledgement.sign', `tenant:${tenantId}`, {
        kind: input.kind,
        version,
        alreadySigned: inserted.length === 0,
      })
      return ok('acknowledgement_signed')
    },
  )
}
