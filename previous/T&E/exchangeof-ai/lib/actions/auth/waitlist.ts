/* The waitlist: proving the domain, and the decision.

   `approveWaitlistEntry` is the first of the three doors into `createTenant()` (ADR-11).
   The desk or compliance decides; the decision carries the organisation's name and its
   country of residence, because `core.tenant` will not accept a row without them and
   because residency is what settles the currency question (20 §7) before anything is ever
   listed. Both come from the application the applicant filed (`core.waitlist_entry`:
   `company`, `jurisdiction`) — the approver reviews and may override, and an application
   that declares neither is refused `waitlist_application_incomplete` rather than approved
   on particulars somebody invented at the keyboard.

   CORPORATE IDENTITY IS PROVED BEFORE IT IS GRANTED (SECURITY-R1 SEC-040, 24 Sep 2026).

   Anyone could sign up as `treasury@bigbank.com`; `verifyDomainAction` logged "checked" and
   wrote nothing, `domain_dns_proof_at` was written only by the seed, and approval required
   neither a confirmed address nor a proved domain — so an officer approving the queue past an
   "unproven" chip that never changed created a "BigBank" organisation owned by a stranger. Now:

     · VERIFY runs the one domain-proof scheme (domain/identity/domain-proof.ts): the value is
       bound to this entry, its domain and a 14-day window. It asks the DomainProof adapter
       whether the domain publishes it, and stamps `domain_dns_proof_at` ONLY when the adapter
       says yes; otherwise `domain_unproven`, audited, nothing written. `challenge()` is called
       first: it is the adapter's record of what the applicant was asked to publish (the real
       adapter keeps it to know what to look for; the mock also stands in for the applicant,
       who publishes what /waitlist shows unless the domain is one the mock marks unproven).
     · APPROVE refuses `email_unverified` (the applicant never confirmed the address),
       `domain_unproven` (no stamp on the entry), and `domain_already_tenant` (an organisation
       on the venue already holds the domain — the applicant is invited from it instead). It
       carries the proof onto the new organisation, and it decides the entry in the SAME
       transaction that creates the organisation: the entry is locked and re-read first, and
       the stamp is conditional on "still undecided", so two approvals of one entry, or of two
       entries for one domain, cannot both create a tenant.
     · Both decision mails go in the APPLICANT's language with a link in that language
       (SEC-039); they were always English with `/en`.

   25 Sep 2026 (W2-L7; DECISIONS-SPEC D7, D9, J31) — THREE HONEST BASES, ONE DECISION.

     · `domain_proof` — as above. A free-mail domain is never approved as a company's domain.
     · `representative_check` — a company without a domain of its own. Approval re-reads the
       vendor's answer (the registry names the applicant, and the video check passed) and
       refuses `representative_unverified` otherwise; `corporate_domain` stays NULL. One company
       per registration number: the number is locked (`tenant_registration:<country>:<number>`)
       and an organisation already holding it is `registration_already_tenant` — a refusal
       COMPLIANCE meets here; the applicant is never told (J31: no existence oracle).
     · `personal_email` — a person. The confirmed address is the whole admission; identity is
       checked at T1. The account is `personal`, named after the person, resident where they
       live, with no domain and no registration.
     THE FIRST PERSON ACTS (D7). In the same transaction, the only member of a personal account,
     or of a company whose applicant ticked "I can act for this company", receives `sign` and
     `buy` (`grantSoleMember`, lib/actions/auth/sole-member.ts; 0105 accepts the rows only here).
     One `auth.member.grant_authority { basis: 'sole_member', declaredAt }` row per grant goes on
     the NEW account's chain. An application filed before the declaration existed gets none: its
     owner turns them on in Settings › People. Nothing trades before T1/T2 check this same person
     (J41).

   26 Sep 2026 (SECURITY-R2, SEC2-L1) — THE REGISTRY PATH PROVES A PERSON; ONE COMPANY IS ONE TENANT.

     · SEC2-001. The registry check proved a typed name: the vendor was sent the name the applicant
       typed at sign-up, and a stranger reading the public registry could pass as its director.
       Approval now also needs the vendor's `officerIdentityMatched` (the applicant's ID document
       matched to the officer the registry names; `representative_identity_matched_at`), and the
       tenant takes the REGISTRY's legal name. A typed name that differs from it is refused
       `registry_name_mismatch` — compliance's refusal — unless the approver posts the name to use
       AND a note saying why (both on the staff chain).
     · SEC2-010. The domain is checked on every company basis: an applicant who switched to the
       registry path from a company address (J38) still meets `domain_already_tenant` for that
       domain — which is also how a suspended organisation's people meet it. Free mail is skipped:
       the registry path admits it. On the registry path the number is the one the registry
       checked, and an approver's different number is `registration_override_refused`; on the
       domain path a known number (the application's or the approver's) is compared too.
     · SEC2-046. A decline carries one of three reason codes, and the mail carries only that code's
       sentence. What the approver typed is a staff note on the staff chain; the applicant's
       reason column stays empty (J31: staff wording never reaches an applicant). */
'use server'

import { getTranslations } from 'next-intl/server'
import { z } from 'zod'

import { adapters } from '@/adapters'
import { ok, type ActionState } from '@/components/auth/action-state'
import { domainChallenge, type BoundDomainProof } from '@/components/auth/domain-proof'
import { foldEntityName } from '@/components/auth/name-fold'
import { emailDomain, isFreeMail, type AuthRefusalCode } from '@/components/auth/refusals'
import { addressLine, countryCode, entityName, postalCode, registrationNumber } from '@/domain/identity/names'
import { normaliseDomain } from '@/domain/identity/domain-proof'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import { createTenant, ownerRoleFor, slugify } from '@/lib/actions/auth/create-tenant'
import { grantSoleMember, type SoleMemberGrants } from '@/lib/actions/auth/sole-member'
import { appUrl } from '@/lib/auth/server'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { declaredJurisdiction } from '@/lib/queries/auth/tenant'
import { routes } from '@/lib/routes'
import { asStaff, raw, rows, toIso } from '@/lib/queries/auth/sql'

/* The three refusals SEC-040 adds. They join AUTH_REFUSALS in components/auth/refusals.ts with
   the Wave 1 lane that owns that file (SECURITY-R1 §5); until then the code travels as the
   string it already is — the audit row, the refusal and /compliance/waitlist's sentence
   (`compliance.shared.refused.<code>`) all carry it — and this is where its type is widened. */
const DOMAIN_UNPROVEN = 'domain_unproven' as string as AuthRefusalCode
const EMAIL_UNVERIFIED = 'email_unverified' as string as AuthRefusalCode
const DOMAIN_ALREADY_TENANT = 'domain_already_tenant' as string as AuthRefusalCode
/* SECURITY-R2 (SEC2-001, SEC2-010): compliance's refusals at approval, never an applicant's. Their
   sentences are `compliance.shared.refused.<code>`; they join AUTH_REFUSALS with the lane that owns
   components/auth/refusals.ts (hand-off H-15), and are widened here until then. */
const REGISTRY_NAME_MISMATCH = 'registry_name_mismatch' as string as AuthRefusalCode
const REGISTRATION_OVERRIDE_REFUSED = 'registration_override_refused' as string as AuthRefusalCode

type EntryRow = {
  id: string
  email: string
  company: string | null
  corporate_domain: string | null
  jurisdiction: string | null
  note: string | null
  requested_at: Date | string
  approved_at: Date | string | null
  rejected_at: Date | string | null
  domain_dns_proof_at: Date | string | null
  // 0048 (DECISIONS-SPEC D6, D9)
  account_kind: 'company' | 'personal' | null
  admission_basis: 'domain_proof' | 'representative_check' | 'personal_email' | null
  registration_number: string | null
  representative_case_ref: string | null
  representative_liveness_ref: string | null
  representative_verified_at: Date | string | null
  acts_for_company_declared_at: Date | string | null
  // 0050 (SEC2-001)
  representative_identity_matched_at: Date | string | null
  registry_legal_name: string | null
}

async function readEntry(actor: string, entryId: string): Promise<EntryRow | null> {
  const found = await asStaff(actor, (tx) =>
    rows<EntryRow>(
      tx,
      raw`select id::text as id, email, company, corporate_domain, jurisdiction, note, requested_at,
                 approved_at, rejected_at, domain_dns_proof_at,
                 account_kind::text as account_kind, admission_basis, registration_number,
                 representative_case_ref, representative_liveness_ref, representative_verified_at,
                 acts_for_company_declared_at, representative_identity_matched_at, registry_legal_name
            from core.waitlist_entry where id = ${entryId}::uuid`,
    ),
  )
  return found[0] ?? null
}

/** The registry path's answer, read again from the vendor at approval (D9, SEC2-001): the registry
 *  names the applicant, the vendor matched the applicant's ID document to that officer, and the
 *  video check passed — plus the company's name as the registry holds it. The stamps alone are not
 *  enough: the vendor is the record, and a case it never heard of is not a pass. */
async function representativeAnswer(entry: EntryRow): Promise<{ verified: boolean; registryLegalName: string | null }> {
  if (
    !entry.representative_verified_at ||
    !entry.representative_identity_matched_at ||
    !entry.representative_case_ref ||
    !entry.representative_liveness_ref
  ) {
    return { verified: false, registryLegalName: null }
  }
  const a = await adapters()
  const [poll, live] = await Promise.all([a.kyb.poll(entry.representative_case_ref), a.liveness.result(entry.representative_liveness_ref)])
  const verified = poll.status === 'cleared' && poll.officerMatch === true && poll.officerIdentityMatched === true && live.status === 'passed'
  const registryLegalName = (poll.registryLegalName ?? entry.registry_legal_name ?? '').trim() || null
  return { verified, registryLegalName }
}

/** A registration number as the lock and the comparison hold it: separators out, upper case. */
function registrationKey(n: string): string {
  return n.replace(/[\s./-]+/g, '').toUpperCase()
}

/** The applicant's language: the mail and its link are in it. */
function localeOf(v: unknown): 'en' | 'tr' {
  return v === 'tr' ? 'tr' : 'en'
}

const VerifyDomainInput = z.object({
  entryId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
})

export async function verifyDomainAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.waitlist.verify_domain', permission: 'compliance.waitlist.approve', schema: VerifyDomainInput, form },
    async ({ session, input, audit }) => {
      const entry = await readEntry(session.userId, input.entryId)
      if (!entry) throw new Refused('org_creation_refused', 'no such waitlist entry')
      if (entry.approved_at || entry.rejected_at) throw new Refused('org_creation_refused', 'already decided')

      const domain = normaliseDomain(entry.corporate_domain ?? emailDomain(entry.email))
      const resource = `waitlist_entry:${entry.id}`
      if (entry.domain_dns_proof_at) {
        await audit('auth.waitlist.verify_domain', resource, { domain, outcome: 'already_proven' })
        return ok('domain_checked')
      }

      const challenge = domainChallenge({ entryId: entry.id, domain, requestedAt: toIso(entry.requested_at) ?? clock().iso(), now: clock().iso() })
      const proof = (await adapters()).domainProof as BoundDomainProof
      await proof.challenge(domain, { entryId: entry.id, issuedOn: challenge.issuedOn })
      const { verified } = await proof.verify(domain, challenge.value)
      log.info('auth.waitlist.domain_check', { domain, host: challenge.host, verified })

      if (!verified) {
        await audit('auth.waitlist.verify_domain', resource, { domain, outcome: 'unproven', issuedOn: challenge.issuedOn })
        throw new Refused(DOMAIN_UNPROVEN)
      }

      // Stamped only on a true verify, only while the entry is undecided and unproven. The
      // domain is written onto an entry that carried none, so the approval's domain is the
      // proved one.
      const stamped = await asStaff(session.userId, (tx) =>
        rows<{ id: string }>(
          tx,
          raw`update core.waitlist_entry
                 set domain_dns_proof_at = ops.now(), corporate_domain = coalesce(corporate_domain, ${domain})
               where id = ${entry.id}::uuid and approved_at is null and rejected_at is null and domain_dns_proof_at is null
           returning id::text as id`,
        ),
      )
      if (!stamped[0]) {
        // Somebody else decided or proved it meanwhile; say which.
        const now = await readEntry(session.userId, entry.id)
        if (!now || now.approved_at || now.rejected_at) throw new Refused('org_creation_refused', 'already decided')
      }
      await audit('auth.waitlist.verify_domain', resource, { domain, outcome: 'proven', issuedOn: challenge.issuedOn })
      return ok('domain_checked')
    },
  )
}

/* An HTML form posts every field it renders, empty ones included. `z.string().optional()`
   accepts `undefined`, never `''`, so a blank override has to become absent BEFORE the rule
   runs — otherwise every untouched field fails its own `min()` and the whole submit comes
   back `invalid`, which is precisely how the Approve button became a silent no-op
   (WAVE3-FIX items 3/4). Blank means "no override", not "the empty string". */
function override<T extends z.ZodType>(schema: T) {
  return z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional())
}

/* product.md §1 gives `/compliance/waitlist` one verb: "Approve → T0 Reader". The particulars
   come from the application the applicant filed (`core.waitlist_entry`: company, declared
   country) — the approver may override any of them, and overrides are held to the same rules
   the applicant's own fields are (domain/identity/names.ts: no line break, no control
   character, a name is letters and punctuation). What the approver may NOT do is invent a
   street address for an entity nobody has verified yet; see AddressInput in
   lib/actions/auth/create-tenant.ts. */
const ApproveInput = z.object({
  entryId: z.string().uuid(),
  displayName: override(entityName),
  jurisdiction: override(countryCode),
  taxResidency: override(countryCode),
  addressLine1: override(addressLine),
  addressLine2: override(addressLine),
  addressCity: override(addressLine),
  addressPostalCode: override(postalCode),
  addressCountry: override(countryCode),
  primaryTimezone: z.string().min(1).max(64).default('UTC'),
  registrationNumber: override(registrationNumber),
  /** SEC2-001: why the name differs from the registry's. Required with a name override on the
   *  registry path; kept on the staff chain. */
  overrideNote: override(z.string().trim().min(3).max(500)),
  idempotencyKey: z.string().min(8),
})

export async function approveWaitlistEntryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.waitlist.approve', permission: 'compliance.waitlist.approve', schema: ApproveInput, form },
    async ({ session, input, audit }) => {
      const entry = await readEntry(session.userId, input.entryId)
      if (!entry) throw new Refused('org_creation_refused', 'no such waitlist entry')
      if (entry.approved_at || entry.rejected_at) throw new Refused('org_creation_refused', 'already decided')

      const user = await asStaff(session.userId, (tx) =>
        rows<{ id: string; name: string | null; email_verified: boolean | null; locale: string | null }>(
          tx,
          // 0110 (debt #60): the applicant's account by the entry's address, through the id door.
          raw`select id::text as id, name, email_verified, locale from auth."user" where id = auth.user_id_by_email(${entry.email})`,
        ),
      )
      const applicant = user[0]
      if (!applicant) throw new Refused('org_creation_refused', 'the applicant has no account')

      // SEC-040: the address is the applicant's — on every basis.
      if (applicant.email_verified !== true) throw new Refused(EMAIL_UNVERIFIED)

      const personal = entry.account_kind === 'personal'
      const basis = entry.admission_basis ?? 'domain_proof'
      /** The proved domain the organisation carries (domain basis only). */
      let domain: string | null = null
      /** SEC2-010: the domain no other organisation may hold — the proved one, or, on the registry
       *  path, the applicant's own address's when it is a company's (free mail is skipped). */
      let domainCheck: string | null = null
      let registration: string | null = null
      let registryName: string | null = null
      if (basis === 'domain_proof') {
        // …and the domain is the company's. A free-mail domain proves nothing (D9).
        if (!entry.domain_dns_proof_at) throw new Refused(DOMAIN_UNPROVEN)
        domain = normaliseDomain(entry.corporate_domain ?? emailDomain(entry.email))
        if (isFreeMail(`x@${domain}`)) throw new Refused(DOMAIN_UNPROVEN)
        domainCheck = domain
        // SEC2-010: a number known here — the application's or the approver's — is compared too.
        registration = (input.registrationNumber ?? entry.registration_number)?.trim() || null
      } else if (basis === 'representative_check') {
        // The number is the one the registry checked; the approver cannot swap it (SEC2-010).
        registration = entry.registration_number?.trim() || null
        if (!registration) throw new Refused('waitlist_application_incomplete', 'the application names no registration number')
        if (input.registrationNumber && registrationKey(input.registrationNumber) !== registrationKey(registration)) {
          throw new Refused(REGISTRATION_OVERRIDE_REFUSED)
        }
        const answer = await representativeAnswer(entry)
        if (!answer.verified || !answer.registryLegalName) throw new Refused('representative_unverified')
        registryName = answer.registryLegalName
        const own = normaliseDomain(emailDomain(entry.email))
        if (!isFreeMail(`x@${own}`)) domainCheck = own
      }

      // The application is the source; an override the approver typed wins over it. Both
      // are named here so the refusal below can say which one is missing. A personal account
      // is named after the person it is for. On the registry path the registry names the
      // company (SEC2-001): a name that differs from it — typed at sign-up or by the approver —
      // needs the approver's name AND a note.
      let displayName: string | undefined
      let nameSource: 'application' | 'approver_override' | 'registry' = input.displayName ? 'approver_override' : 'application'
      if (personal) {
        displayName = input.displayName ?? applicant.name?.trim()
      } else if (registryName) {
        const registry = foldEntityName(registryName)
        const differs = foldEntityName(entry.company ?? '') !== registry || (input.displayName !== undefined && foldEntityName(input.displayName) !== registry)
        if (differs && !(input.displayName && input.overrideNote)) throw new Refused(REGISTRY_NAME_MISMATCH)
        displayName = input.displayName ?? registryName
        nameSource = input.displayName ? 'approver_override' : 'registry'
      } else {
        displayName = input.displayName ?? entry.company?.trim()
      }
      const declaredCountry = (input.jurisdiction ?? entry.jurisdiction ?? declaredJurisdiction(entry.note))?.toUpperCase()
      if (!displayName || displayName.length < 2) {
        throw new Refused('waitlist_application_incomplete', 'the application names no organisation')
      }
      if (!declaredCountry) {
        throw new Refused('waitlist_application_incomplete', 'the application declares no country of residence')
      }
      // A person's residency is where they live (D9); a company's may differ from its registration.
      const taxResidency = (personal ? declaredCountry : (input.taxResidency ?? declaredCountry)).toUpperCase()
      const declaredAt = toIso(entry.acts_for_company_declared_at)
      const soleMember = personal || declaredAt !== null
      let granted: SoleMemberGrants | null = null

      const created = await createTenant(
        {
          displayName,
          slug: slugify(displayName),
          orgType: 'customer',
          jurisdiction: declaredCountry,
          taxResidency,
          // Country only, unless the approver supplied more: the street address belongs to
          // the organisation and arrives at /onboarding/profile. AddressInput carries the
          // argument; `submitKybTierAction` carries the consequence.
          registeredAddress: {
            line1: input.addressLine1,
            line2: input.addressLine2,
            city: input.addressCity,
            postalCode: input.addressPostalCode,
            country: (input.addressCountry ?? declaredCountry).toUpperCase(),
          },
          primaryTimezone: input.primaryTimezone,
          registrationNumber: personal ? undefined : (registration ?? undefined),
          corporateDomain: domain ?? undefined,
          domainDnsProofAt: basis === 'domain_proof' ? toIso(entry.domain_dns_proof_at) : null,
          ownerUserId: applicant.id,
          ownerRole: ownerRoleFor('customer'),
          kybTier: 'T0',
          decidedBy: session.userId,
          reason: 'waitlist_approval',
          accountKind: personal ? 'personal' : 'company',
          admissionBasis: basis,
        },
        {
          // Inside the transaction, before anything is written: one decision per entry, one
          // organisation per domain, one per registration number. The locks serialise two
          // approvals for one domain or number; `for update` serialises two approvals (or an
          // approval and a decline) of one entry.
          before: async (tx) => {
            if (domainCheck) await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('tenant_domain:' || ${domainCheck}, 0))`)
            if (registration) {
              const key = `tenant_registration:${declaredCountry}:${registrationKey(registration)}`
              await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`)
            }
            const again = await rows<{ approved_at: unknown; rejected_at: unknown }>(
              tx,
              raw`select approved_at, rejected_at from core.waitlist_entry where id = ${entry.id}::uuid for update`,
            )
            if (!again[0] || again[0].approved_at || again[0].rejected_at) throw new Refused('org_creation_refused', 'already decided')
            if (domainCheck) {
              const held = await rows<{ id: string }>(
                tx,
                raw`select id::text as id from core.tenant where lower(btrim(corporate_domain)) = ${domainCheck} limit 1`,
              )
              if (held[0]) throw new Refused(DOMAIN_ALREADY_TENANT)
            }
            if (registration) {
              // J31: compliance's refusal, never the applicant's — sign-up never asks this.
              const held = await rows<{ id: string }>(
                tx,
                raw`select id::text as id from core.tenant
                     where org_type = 'customer' and upper(btrim(jurisdiction)) = ${declaredCountry}
                       and upper(regexp_replace(coalesce(registration_number, ''), '[[:space:]./-]+', '', 'g')) = ${registrationKey(registration)}
                     limit 1`,
              )
              if (held[0]) throw new Refused('registration_already_tenant')
            }
          },
          // The decision, stamped only on an entry still undecided, and the account leaves the
          // waitlist — in the transaction that created the organisation. Then the first
          // person's grants (D7), which 0105 accepts only in this transaction.
          after: async (tx, made) => {
            const decided = await rows<{ id: string }>(
              tx,
              raw`update core.waitlist_entry
                     set approved_at = ops.now(), approved_by = ${session.userId}::uuid, created_org_id = ${made.organizationId}::uuid
                   where id = ${entry.id}::uuid and approved_at is null and rejected_at is null
               returning id::text as id`,
            )
            if (!decided[0]) throw new Refused('org_creation_refused', 'already decided')
            await tx.execute(raw`update auth."user" set status = 'active' where id = ${applicant.id}::uuid`)
            if (soleMember) granted = await grantSoleMember(tx, { tenantId: made.organizationId, userId: applicant.id })
          },
        },
      )

      const locale = localeOf(applicant.locale)
      await enqueueOutbox({
        to: entry.email,
        template: 'waitlist.approved', // adapters/mock/templates.ts catalogue id
        locale,
        // The applicant already has an account; approval activates it, so the link is sign-in.
        vars: { name: applicant.name ?? entry.email, inviteUrl: `${appUrl()}/${locale}${routes.auth.login}` },
        idempotencyKey: `waitlist_approved:${entry.id}`,
      })

      await audit('auth.waitlist.approve', `waitlist_entry:${entry.id}`, {
        outcome: 'approved',
        tenantId: created.organizationId,
        jurisdiction: declaredCountry,
        // Which particulars the decision rests on, so the row says whether a human
        // supplied them, the registry did or the application did.
        source: input.jurisdiction ? 'approver_override' : nameSource,
        // SEC2-001: the approver's reason for a name that differs from the registry's. This row
        // is on the deciding staff organisation's chain; no applicant reads it.
        overrideNote: registryName ? (input.overrideNote ?? null) : null,
        domainChecked: domainCheck !== null,
        registeredAddress: input.addressLine1 ? 'approver_supplied' : 'declared_country_only',
        emailVerified: true,
        domainProven: basis === 'domain_proof',
        basis,
        accountKind: personal ? 'personal' : 'company',
        soleMember: granted !== null,
      })

      /* One row per grant on the NEW account's chain (D7): who approved, whose grant, which
         authority, on what basis, and when the applicant declared it (a person's account
         declares it by being theirs). The approval mail already reaches the only owner. */
      const grants = (granted as SoleMemberGrants | null)?.grants ?? []
      for (const g of grants) {
        await writeAudit({
          tenantId: created.organizationId,
          actorUserId: session.userId,
          action: 'auth.member.grant_authority',
          resource: `member_grant:${g.id}`,
          ip: session.ip,
          meta: {
            tenantId: created.organizationId,
            member: applicant.id,
            authority: g.authority,
            basis: 'sole_member',
            declaredAt: personal ? null : declaredAt,
            implicit: personal,
          },
        })
      }

      return ok('approved')
    },
  )
}

/* SEC2-046: the reason an applicant is told is one of three, and only its sentence
   (`mail.waitlist.declineReason.<code>`) reaches them. Whatever the approver types is a staff
   note: on the staff chain, never in the mail, never in the applicant's reason column. The
   decline form asks which of the three (W5 closing gate, hand-off H-12: no option preselected,
   the field required), and since Round 4 · Part 2 (debt register #64) the server requires it too:
   a missing or blank `reasonCode` is a field error, never a silent `not_eligible`. Not exported:
   a "use server" file exports async functions only (the picker's options are the keys of
   `compliance.waitlist.reasonCode`). */
const DECLINE_REASON_CODES = ['incomplete', 'not_eligible', 'cannot_confirm'] as const
export type DeclineReasonCode = (typeof DECLINE_REASON_CODES)[number]

const DeclineInput = z.object({
  entryId: z.string().uuid(),
  reasonCode: z.preprocess((v) => (typeof v === 'string' ? v.trim() : v), z.enum(DECLINE_REASON_CODES)),
  /** The approver's own words: a staff note. */
  reason: override(z.string().trim().min(3).max(500)),
  idempotencyKey: z.string().min(8),
})

export async function declineWaitlistEntryAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.waitlist.decline', permission: 'compliance.waitlist.approve', schema: DeclineInput, form },
    async ({ session, input, audit }) => {
      const updated = await asStaff(session.userId, (tx) =>
        rows<{ email: string; name: string | null; locale: string | null }>(
          tx,
          raw`update core.waitlist_entry
                 set rejected_at = ops.now(), rejected_reason = null, approved_by = ${session.userId}::uuid
               where id = ${input.entryId}::uuid and approved_at is null and rejected_at is null
           returning email,
                     (select u.name from auth."user" u where u.id = auth.user_id_by_email(waitlist_entry.email)) as name,
                     (select u.locale from auth."user" u where u.id = auth.user_id_by_email(waitlist_entry.email)) as locale`,
        ),
      )
      const entry = updated[0]
      if (!entry) throw new Refused('org_creation_refused', 'already decided')

      const locale = localeOf(entry.locale)
      const t = await getTranslations({ locale, namespace: 'mail' })
      await enqueueOutbox({
        to: entry.email,
        template: 'waitlist.declined', // adapters/mock/templates.ts catalogue id
        locale,
        vars: { name: entry.name ?? entry.email, reason: t(`waitlist.declineReason.${input.reasonCode}`) },
        idempotencyKey: `waitlist_declined:${input.entryId}`,
      })
      // The deciding staff organisation's chain: the code the applicant was told, and the note.
      await audit('auth.waitlist.decline', `waitlist_entry:${input.entryId}`, {
        outcome: 'declined',
        reasonCode: input.reasonCode,
        note: input.reason ?? null,
      })
      return ok('declined')
    },
  )
}
