/* The registry path: a company without its own email domain proves who is applying
   (DECISIONS-SPEC D9, J32, J38; decisions/solo.md §3.4).

   A domain proof (SEC-040) stands in for the registry: control of `acme.com` says the applicant
   is Acme. A small company on a free-mail address, or one that cannot edit its DNS, has no such
   stand-in — so the registry itself is asked. `startRepresentativeCheckAction`, from the
   applicant's own /waitlist page:

     1. refuses `liveness_consent_missing` without the explicit consent tick (J32): the check
        films the applicant's face, and a biometric check starts only after they agree to it;
     2. reads the applicant's OWN undecided application (by the session's address — never an id
        the form could carry);
     3. on an undecided `domain_proof` entry with no proof yet (J38), switches it to
        `representative_check` in the same statement, with the registration number (asked
        inline when the entry has none); `corporate_domain` is cleared — it is never proved on
        this path;
     4. asks the KYB vendor whether the company's registry record names the applicant as a
        director or authorised signatory (`KybVendor.representative`), and starts the video
        check (`Liveness.start`);
     5. stamps `representative_verified_at` when the vendor answered yes to both — and says
        NOTHING about the answer to the applicant: "Done. We finish the rest during the review."
        The result is compliance's (/compliance/waitlist), re-read at approval
        (`representative_unverified`, lib/actions/auth/waitlist.ts).

   ONCE PER 24 HOURS. A second press inside the window starts nothing and answers the same
   "Done" — a vendor case and a video session per click would be the cost, and the outcome of
   the first is not the applicant's to see. The window runs on the business clock, like the stamp.

   The audit row goes to the platform chain (a waitlisted session has no organisation), which no
   applicant reads; it carries whether the entry switched from the domain basis.

   26 Sep 2026 (SECURITY-R2 SEC2-001) — A PERSON, NOT A TYPED NAME.

   The check sent the vendor `session.name` — whatever the applicant typed at sign-up — and a
   stranger who read the public registry could type its director's name, show their own face to
   the camera, and be admitted as the company. The applicant now names their date of birth and an
   ID document (its kind and issuing country), and the vendor matches the DOCUMENT to the officer
   the registry names (`officerIdentityMatched`). The video is bound to the representative case
   (`Liveness.start({ referenceCaseId })`). `representative_verified_at` is stamped only when the
   case cleared, the registry names the applicant, the identity matched and the video passed; the
   identity match has its own stamp (`representative_identity_matched_at`, which L2's J41 reads),
   and the registry's name for the company is kept (`registry_legal_name`) — the tenant's name on
   this path. Until the form posts the three fields the action answers `invalid` and starts
   nothing: the registry path fails closed. The document is the vendor's to hold; nothing of it is
   stored here.

   12 Oct 2026 (Round 4 · Part 3 · Stage A, lane L4; migration 0115; ADR-0017 §3 decision 6) — THE ANSWER MAY COME
   LATER. Sumsub reviews the case and the video check on its own time. The action now stamps the two references as
   `<vendor>:<id>` with `representative_review_state = 'pending'`, and the stamps above are written by
   lib/identity/record.ts `settleRepresentative` — at once when the vendor has already decided (the mock), else by the
   Sumsub webhook or `kyb_poll`. The applicant reads the same "Done" either way; the case carries the waitlist entry's
   id as the vendor's own reference for it. */
'use server'

import { z } from 'zod'

import { adapters } from '@/adapters'
import { invalid, ok, type ActionState } from '@/components/auth/action-state'
import { countryCode, registrationNumber } from '@/domain/identity/names'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import { clock } from '@/lib/clock'
import { settleRepresentative } from '@/lib/identity/record'
import { identitySource, vendorRef } from '@/lib/identity/vendor-ref'
import { asStaff, raw, rows, toIso } from '@/lib/queries/auth/sql'

const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

const StartInput = z.object({
  /** The stock Checkbox posts `on` when ticked and nothing when not. */
  livenessConsent: z.preprocess(blank, z.literal('on').optional()),
  registrationNumber: z.preprocess(blank, registrationNumber.optional()),
  /* SEC2-001: who the applicant is, for the vendor to match to the registry's officer. Absent is
     `invalid` at the field, before anything starts (the checks are below, after the consent). */
  dateOfBirth: z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'a date').optional()),
  idDocumentKind: z.preprocess(blank, z.enum(['national_id', 'passport', 'residence_permit']).optional()),
  idDocumentCountry: z.preprocess(blank, countryCode.optional()),
  idempotencyKey: z.string().min(8),
})

type EntryRow = {
  id: string
  company: string | null
  jurisdiction: string | null
  account_kind: 'company' | 'personal'
  admission_basis: 'domain_proof' | 'representative_check' | 'personal_email'
  registration_number: string | null
  domain_dns_proof_at: unknown
  representative_verified_at: unknown
}

export async function startRepresentativeCheckAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.waitlist.representative_check', permission: null, schema: StartInput, form },
    async ({ session, input, audit }) => {
      // J32: the consent comes first, before anything is read or started.
      if (input.livenessConsent !== 'on') throw new Refused('liveness_consent_missing')

      const found = await asStaff(session.userId, (tx) =>
        rows<EntryRow>(
          tx,
          raw`select id::text as id, company, jurisdiction, account_kind::text as account_kind, admission_basis,
                     registration_number, domain_dns_proof_at, representative_verified_at
                from core.waitlist_entry
               where lower(email) = lower(${session.email}) and approved_at is null and rejected_at is null`,
        ),
      )
      const entry = found[0]
      if (!entry) throw new Refused('org_creation_refused', 'no open application for this account')
      if (entry.account_kind === 'personal') throw new Refused('org_creation_refused', 'a personal application has no registry check')
      if (entry.admission_basis === 'domain_proof' && entry.domain_dns_proof_at) {
        throw new Refused('org_creation_refused', 'the company domain is already proved')
      }
      if (toIso(entry.representative_verified_at as never)) return ok('representative_started')

      const number = entry.registration_number ?? input.registrationNumber ?? null
      // SEC2-001: the person, before anything starts — the 24-hour window is not spent on a form
      // that could not have passed.
      const missing: Record<string, string> = {}
      if (!number) missing.registrationNumber = 'required'
      if (!input.dateOfBirth) missing.dateOfBirth = 'required'
      else if (input.dateOfBirth >= clock().iso().slice(0, 10)) missing.dateOfBirth = 'a date in the past'
      if (!input.idDocumentKind) missing.idDocumentKind = 'required'
      if (!input.idDocumentCountry) missing.idDocumentCountry = 'required'
      if (Object.keys(missing).length > 0 || !number || !input.dateOfBirth || !input.idDocumentKind || !input.idDocumentCountry) {
        return invalid(missing)
      }
      const person = {
        name: session.name,
        dateOfBirth: input.dateOfBirth,
        idDocument: { kind: input.idDocumentKind, country: input.idDocumentCountry.toUpperCase() },
      }
      const switchedFrom = entry.admission_basis === 'domain_proof' ? 'domain_proof' : null

      // The switch (J38), the number and the consent stamp — one statement, only while the
      // application is undecided and no check started in the last 24 hours.
      const started = await asStaff(session.userId, (tx) =>
        rows<{ id: string }>(
          tx,
          raw`update core.waitlist_entry
                 set admission_basis = 'representative_check',
                     registration_number = coalesce(registration_number, ${number}),
                     corporate_domain = null,
                     representative_liveness_consent_at = ops.now()
               where id = ${entry.id}::uuid and approved_at is null and rejected_at is null
                 and domain_dns_proof_at is null and account_kind = 'company'
                 and (representative_liveness_consent_at is null
                      or representative_liveness_consent_at <= ops.now() - interval '24 hours')
           returning id::text as id`,
        ),
      )
      if (!started[0]) return ok('representative_started')

      const a = await adapters()
      const jurisdiction = (entry.jurisdiction ?? '').toUpperCase()
      const { caseId } = await a.kyb.representative(
        {
          company: {
            legalName: entry.company ?? '',
            registrationNumber: number,
            jurisdiction,
            registeredAddress: { country: jurisdiction },
            officers: [],
          },
          person,
        },
        { externalRef: entry.id },
      )
      // The video is evidence for THIS case (SEC2-001).
      const { sessionId } = await a.liveness.start({ userId: session.userId, name: session.name, referenceCaseId: caseId })

      // 0115: the references, and the review pending until the vendor has answered both.
      await asStaff(session.userId, (tx) =>
        tx.execute(raw`update core.waitlist_entry
                          set representative_case_ref = ${vendorRef(identitySource('KYB'), caseId)},
                              representative_liveness_ref = ${vendorRef(identitySource('LIVENESS'), sessionId)},
                              representative_verified_at = null, representative_identity_matched_at = null,
                              representative_review_state = 'pending', representative_reviewed_at = null
                        where id = ${entry.id}::uuid and approved_at is null and rejected_at is null`),
      )
      // A vendor that has already decided is recorded now; otherwise the webhook or kyb_poll records it.
      const settled = await settleRepresentative(entry.id)
      const completed = settled.outcome === 'recorded' && settled.completed
      const verified = settled.outcome === 'recorded' && settled.verified

      await audit('auth.waitlist.representative_check', `waitlist_entry:${entry.id}`, {
        switchedFrom,
        consent: true,
        // Whether the vendor answered in this request; its answer is the stamps (compliance's to read).
        reviewed: completed,
        verified,
      })
      return ok('representative_started')
    },
  )
}
