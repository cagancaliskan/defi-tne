/* Step 1 — the entity profile.

   Residency is the load-bearing field and the form refuses without it. 20 §7 and 03 §4: a
   transfer between two Turkish-resident entities is denominated in Turkish lira, the
   corridor is shown in the settlement currency with the USD reference beside it, and a
   TR↔TR slice never clears in USD. That is a product constraint decided by this dropdown,
   not a compliance footnote, and it cannot be inferred from a postal address — a company
   can be registered in one country, addressed in another and resident in a third.

   SECURITY-R1 SEC-004, 24 Sep 2026 — THIS STEP DECLARES AN IDENTITY; IT DOES NOT REWRITE ONE.

   The profile rewrote the legal name, registration, jurisdiction, residency, address and
   domain at ANY tier, with no KYB check and an audit row without the name. A T2 owner renamed
   the company to a third party's name here, added that party's bank account as the payout
   destination (TM4 compares the holder with the live name, so it passed), and renamed it
   back. Now:

     · ABOVE T0 the identity fields are locked here: a change is refused
       `profile_locked_use_settings`, and made on /settings/org, where it re-opens KYB
       (lib/actions/auth/organization.ts, db/migrations/0044). The fields that are not
       identity — timezone, tax id, reporting framework — still save.
     · AT T0 the first save is the declaration itself (nothing was verified yet). A LATER edit
       of a declared identity is a sensitive act: `requireStepUp`, and the owners and admins
       are told (`org_identity_changed`). A changed domain voids its DNS proof at every tier
       (0044).
     · The legal name is also the organisation's name (`auth.organization.name`), which the
       org switcher and every mail read; it is renamed with the row.
     · The organisation's own chain records which fields changed; the values go to the staff
       chain. The fields are held to domain/identity/names.ts (SEC-039).

   26 Sep 2026 (SECURITY-R2, SEC2-L1):
     · SEC2-009. A declared identity does not move while a check is looking at it: an identity
       edit while any KYB check of the account is pending is refused `kyb_in_review` — one
       sentence, the same for everyone (J31). Submitting with variant details and re-saving the
       real ones after was how one person got a second account; 0909 refuses the clear as well.
     · SEC2-010. When the profile names a registration number, `core.note_registration_collision`
       (0050) asks whether another customer organisation in the same country holds it. If so,
       compliance is paged (`registration_collision`) and the staff chain names both; the
       applicant's answer is `saved` either way, and nothing it reads depends on the question.
     · B1-S H-5: the next step is Settings › Company (`routes.settings.section('company')`). */
'use server'

import { z } from 'zod'

import { invalid, ok, type ActionState } from '@/components/auth/action-state'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import type { KybTier } from '@/domain/enums'
import { addressLine, corporateDomain, countryCode, entityName, personName, postalCode, registrationNumber } from '@/domain/identity/names'
import { addressIdentity, anyIdentityChange, identityChanges, type TenantIdentity } from '@/domain/identity/tenant-identity'
import { TAX_ID_SCHEMES, canonicalTaxId, isValidTaxId, type TaxIdScheme } from '@/domain/identity/tr-id'
import { uboNameHash } from '@/domain/identity/ubo-name'
import { Refused, guarded } from '@/lib/actions/onboarding/guard'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { requireSecret } from '@/lib/env/secret'
import { requireStepUp } from '@/lib/auth/step-up'
import { log } from '@/lib/log'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, asTenant, raw, rows, toIsoDate } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'

/* `profile_locked_use_settings` joins AUTH_REFUSALS with the Wave 1 lane that owns
   components/auth/refusals.ts (SECURITY-R1 §5); its sentence is
   `onboarding.refusals.profile_locked_use_settings`. Widened here until then. */
const PROFILE_LOCKED_USE_SETTINGS = 'profile_locked_use_settings' as string as AuthRefusalCode
/* SEC2-009: `kyb_in_review` — its sentence is `onboarding.refusals.kyb_in_review`; it joins
   AUTH_REFUSALS with the lane that owns components/auth/refusals.ts (hand-off H-15). */
const KYB_IN_REVIEW = 'kyb_in_review' as string as AuthRefusalCode

/** SEC2-009: is any KYB check of this account still open? Its own rows, by its own id. */
async function checkPending(actor: string, tenantId: string): Promise<boolean> {
  const found = await asStaff(actor, (tx) =>
    rows<{ one: number }>(
      tx,
      raw`select 1 as one from compliance.kyb_check where tenant_id = ${tenantId}::uuid and status = 'pending' limit 1`,
    ),
  )
  return found.length > 0
}

/** SEC2-010: after the profile names a registration number, compliance — and only compliance —
 *  hears of another customer organisation in the same country holding it (0050's DEFINER pages
 *  them). The staff chain names both; the applicant's answer never depends on this, so a failure
 *  here is logged and nothing else. */
async function noteRegistrationCollision(session: AppSession, tenantId: string, jurisdiction: string): Promise<void> {
  try {
    const found = await asStaff(session.userId, (tx) =>
      rows<{ other: string | null }>(tx, raw`select core.note_registration_collision(${tenantId}::uuid)::text as other`),
    )
    const other = found[0]?.other ?? null
    if (!other) return
    await writeAudit({
      tenantId: null,
      actorUserId: session.userId,
      actorRole: session.role,
      action: 'onboarding.profile.registration_collision',
      resource: `tenant:${tenantId}`,
      ip: session.ip,
      meta: { tenantId, otherTenantId: other, jurisdiction, impersonatedBy: session.impersonatedBy ?? null },
    })
  } catch (e) {
    log.warn('onboarding.profile.registration_collision_unavailable', { tenantId, error: e })
  }
}

/** A field the form renders but the person left empty is ABSENT, not the empty string. */
function blank<T extends z.ZodType>(schema: T) {
  return z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional())
}

const ProfileInput = z.object({
  legalName: entityName,
  registrationNumber,
  taxId: blank(z.string().max(80).refine((s) => !/[\r\n]/.test(s), 'must not contain a line break')),
  jurisdiction: countryCode,
  taxResidency: countryCode,
  addressLine1: addressLine,
  addressLine2: blank(addressLine),
  addressCity: addressLine,
  addressPostalCode: postalCode,
  addressCountry: countryCode,
  // Required of a company admitted on its domain; a company admitted on the registry path has
  // none, and whatever the form posts is not taken as one (W2-L7, below).
  corporateDomain: blank(corporateDomain),
  primaryTimezone: z.string().min(1).max(64),
  reportingFramework: z.enum(['ifrs16', 'asc842']),
  idempotencyKey: z.string().min(8),
})

type TenantRow = {
  kyb_tier: KybTier
  display_name: string
  registration_number: string | null
  jurisdiction: string
  tax_residency: string
  registered_address: unknown
  corporate_domain: string | null
  admission_basis: string | null
}

export async function saveProfileAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.profile.save', permission: 'settings.org.write', schema: ProfileInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      if (!input.taxResidency.trim()) throw new Refused('residency_required')

      const found = await asStaff(session.userId, (tx) =>
        rows<TenantRow>(
          tx,
          raw`select kyb_tier, display_name, registration_number, jurisdiction, tax_residency, registered_address, corporate_domain,
                     admission_basis
                from core.tenant where id = ${tenantId}::uuid`,
        ),
      )
      const prior = found[0]
      if (!prior) throw new Refused('org_creation_refused', 'no tenant row')

      /* W2-L7 (DECISIONS-SPEC D9): a company admitted on the registry path proved no domain, and
         a domain typed here would be an unproven claim the same-group check (SEC-029) reads — so
         its domain stays what it is (none). Every other company names its domain, as before. */
      const registryAdmitted = prior.admission_basis === 'representative_check'
      const domain = registryAdmitted ? prior.corporate_domain : (input.corporateDomain ?? null)
      if (!registryAdmitted && !domain) return invalid({ corporateDomain: 'required' })

      const address = {
        line1: input.addressLine1,
        line2: input.addressLine2 ?? null,
        city: input.addressCity,
        postalCode: input.addressPostalCode,
        country: input.addressCountry,
        taxId: input.taxId ?? null,
        reportingFramework: input.reportingFramework,
      }
      const before: TenantIdentity = {
        displayName: prior.display_name,
        registrationNumber: prior.registration_number,
        jurisdiction: prior.jurisdiction,
        taxResidency: prior.tax_residency,
        address: addressIdentity(prior.registered_address),
        corporateDomain: prior.corporate_domain,
      }
      const after: TenantIdentity = {
        displayName: input.legalName,
        registrationNumber: input.registrationNumber,
        jurisdiction: input.jurisdiction,
        taxResidency: input.taxResidency,
        address: addressIdentity(address),
        corporateDomain: domain,
      }
      const changed = identityChanges(before, after)
      const identityChanged = anyIdentityChange(changed)

      // Verified facts change on /settings/org, where KYB sees them (0044).
      if (prior.kyb_tier !== 'T0' && identityChanged) throw new Refused(PROFILE_LOCKED_USE_SETTINGS)
      // SEC2-009: nor while a check is looking at them.
      if (identityChanged && (await checkPending(session.userId, tenantId))) throw new Refused(KYB_IN_REVIEW)

      // The first save declares the profile; a later edit of it is a sensitive act. "Declared"
      // is the test the onboarding step itself uses: a registered address with a first line.
      const declared = before.address.line1 !== null
      const redeclared = identityChanged && declared
      if (redeclared) requireStepUp(session)

      await asStaff(session.userId, async (tx) => {
        await tx.execute(raw`
          update core.tenant
             set display_name = ${input.legalName},
                 registration_number = ${input.registrationNumber},
                 jurisdiction = ${input.jurisdiction},
                 tax_residency = ${input.taxResidency},
                 registered_address = ${JSON.stringify(address)}::jsonb,
                 corporate_domain = ${domain},
                 primary_timezone = ${input.primaryTimezone}
           where id = ${tenantId}::uuid
        `)
        await tx.execute(raw`update auth.organization set name = ${input.legalName} where id = ${tenantId}::uuid`)
      })

      const ref = await audit('onboarding.profile.save', `tenant:${tenantId}`, {
        jurisdiction: input.jurisdiction,
        taxResidency: input.taxResidency,
        reportingFramework: input.reportingFramework,
        timezone: input.primaryTimezone,
        legalNameChanged: changed.legalName,
        registrationChanged: changed.registration,
        addressChanged: changed.address,
        domainChanged: changed.domain,
        redeclared,
      })

      if (identityChanged) {
        // Compliance's copy of what was declared, old and new (the staff chain).
        await writeAudit({
          tenantId: null,
          actorUserId: session.userId,
          actorRole: session.role,
          action: 'onboarding.profile.save',
          resource: `tenant:${tenantId}`,
          ip: session.ip,
          meta: {
            tenantId,
            kybTier: prior.kyb_tier,
            redeclared,
            legalNameBefore: changed.legalName ? before.displayName : null,
            legalNameAfter: changed.legalName ? after.displayName : null,
            registrationBefore: changed.registration ? before.registrationNumber : null,
            registrationAfter: changed.registration ? after.registrationNumber : null,
            jurisdictionBefore: changed.jurisdiction ? before.jurisdiction : null,
            jurisdictionAfter: changed.jurisdiction ? after.jurisdiction : null,
            residencyBefore: changed.residency ? before.taxResidency : null,
            residencyAfter: changed.residency ? after.taxResidency : null,
            addressBefore: changed.address ? JSON.stringify(before.address) : null,
            addressAfter: changed.address ? JSON.stringify(after.address) : null,
            domainBefore: changed.domain ? before.corporateDomain : null,
            domainAfter: changed.domain ? after.corporateDomain : null,
            impersonatedBy: session.impersonatedBy ?? null,
          },
        })
      }
      if (redeclared) {
        await notifySecurity({ event: 'org_identity_changed', tenantId, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
      }
      if (changed.registration || changed.jurisdiction) await noteRegistrationCollision(session, tenantId, input.jurisdiction)

      /* The button on this step says "Save and continue", and for a long time it did the
         first half: the action returned a bare `ok('saved')`, a green box appeared, and the
         reader stayed on step one. This is the second half. <AuthForm> honours `to` for
         every form in the package now, so naming the next step here is the whole fix — and
         this step is the one form on its page, so saving it IS finishing it. The frame's
         Back control is how a correction gets made. The next step is Settings › Company
         (B1-S H-5). */
      return ok('saved', undefined, routes.settings.section('company'))
    },
  )
}

/* ── A PERSON'S DETAILS (W2-L7; DECISIONS-SPEC D10, J25, J30; decisions/solo.md §3.4, §3.5) ──

   A personal account has no legal entity to describe: its "profile" is the person — the full
   name as on their ID, date of birth, nationality, home address (their country of residence is
   the account's residency and jurisdiction), a tax identifier checked by its own digits
   (domain/identity/tr-id.ts), and an optional trading name.

   WHERE IT GOES. The identity row is written ONLY through `core.save_personal_identity` (0049,
   SECURITY DEFINER: the session's person must own this personal account); no runtime role can
   write the table itself. The account's name, address and residency go on core.tenant as for a
   company, so the org switcher, the mails and 0044's re-verification see them.

   WHAT IS READ BACK, AND HOW (J30). The prior values are read in the TENANT session (`asTenant`,
   0049's `tenant_r`), never staff-shaped — app_staff holds no SELECT on a person's identity.

   A SECOND SAVE IS A SENSITIVE ACT (SEC-004). Once the details are on file, changing any of them
   asks "Confirm it's you" first and tells the owner. Above T0 the database re-opens the identity
   check itself: a changed name through 0044 (`legal_name_change`), a changed date of birth,
   nationality or tax identifier through 0049 (`identity_change`) — one check per change (J42).

   `person_hash` is HMAC(UBO_NAME_KEY, the canonical name ‖ date of birth ‖ nationality): the same
   person typed two ways is one key, and the key is never a name. The duplicate flag on the T1
   check (0908) compares it; nothing here compares anything, so the answer is the same for every
   applicant (J31). */
const blankPersonal = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

const PersonalProfileInput = z.object({
  legalName: personName,
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'a date'),
  nationality: countryCode,
  addressLine1: addressLine,
  addressLine2: z.preprocess(blankPersonal, addressLine.optional()),
  addressCity: addressLine,
  addressPostalCode: postalCode,
  residence: countryCode,
  taxIdScheme: z.enum(TAX_ID_SCHEMES),
  taxId: z.string().trim().min(1).max(40).refine((v) => !/[\r\n]/.test(v), 'must not contain a line break'),
  tradingName: z.preprocess(blankPersonal, entityName.optional()),
  idempotencyKey: z.string().min(8),
})

type PriorPerson = {
  legal_name: string
  date_of_birth: Date | string | null
  nationality: string | null
  residence: string
  tax_id_scheme: string | null
  tax_id: string | null
  trading_name: string | null
}

/** The identity key the duplicate flag compares (0908). Never a name, never shown. */
function personHashOf(name: string, dob: string, nationality: string): string {
  return uboNameHash([name, dob, nationality.toUpperCase()].join(' | '), requireSecret('UBO_NAME_KEY'))
}

export async function savePersonalProfileAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.profile.save', permission: 'settings.org.write', schema: PersonalProfileInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      if (session.orgType !== 'customer' || session.accountKind !== 'personal') {
        throw new Refused('org_creation_refused', 'only a personal account has a person\'s details')
      }

      // The tax identifier is checked by its own arithmetic, at the field.
      const scheme = input.taxIdScheme as TaxIdScheme
      const taxId = canonicalTaxId(input.taxId)
      if (!isValidTaxId(scheme, taxId)) return invalid({ taxId: 'not a valid number' })
      // Born before today, on the business clock.
      if (input.dateOfBirth >= clock().iso().slice(0, 10)) return invalid({ dateOfBirth: 'a date in the past' })

      // J30: the prior values, in the tenant session.
      const prior = await asTenant({ tenantId, userId: session.userId, orgType: 'customer', role: session.role }, (tx) =>
        rows<PriorPerson>(
          tx,
          raw`select legal_name, date_of_birth, nationality, residence, tax_id_scheme, tax_id, trading_name
                from core.personal_identity where tenant_id = ${tenantId}::uuid`,
        ),
      )
      const before = prior[0] ?? null
      const changed = before
        ? {
            legalName: before.legal_name !== input.legalName,
            dateOfBirth: toIsoDate(before.date_of_birth) !== input.dateOfBirth,
            nationality: (before.nationality ?? '') !== input.nationality,
            residence: before.residence !== input.residence,
            taxId: before.tax_id_scheme !== scheme || before.tax_id !== taxId,
          }
        : null
      const redeclared = changed !== null && Object.values(changed).some(Boolean)
      // SEC2-009: a person's details do not move while a check is looking at them.
      if (redeclared && (await checkPending(session.userId, tenantId))) throw new Refused(KYB_IN_REVIEW)
      if (redeclared) requireStepUp(session)

      const address = {
        line1: input.addressLine1,
        line2: input.addressLine2 ?? null,
        city: input.addressCity,
        postalCode: input.addressPostalCode,
        country: input.residence,
      }
      const personHash = personHashOf(input.legalName, input.dateOfBirth, input.nationality)

      await asStaff(session.userId, async (tx) => {
        await tx.execute(raw`
          select core.save_personal_identity(
            ${tenantId}::uuid, ${input.legalName}, ${input.dateOfBirth}::date, ${input.nationality}, ${input.residence},
            ${scheme}, ${taxId}, ${input.tradingName ?? null}, ${personHash}, null::uuid)
        `)
        await tx.execute(raw`
          update core.tenant
             set display_name = ${input.legalName},
                 registered_address = ${JSON.stringify(address)}::jsonb,
                 jurisdiction = ${input.residence},
                 tax_residency = ${input.residence}
           where id = ${tenantId}::uuid
        `)
        await tx.execute(raw`update auth.organization set name = ${input.legalName} where id = ${tenantId}::uuid`)
      })

      // The account's own chain: which fields changed, never the values (a person's identity).
      const ref = await audit('onboarding.profile.save', `tenant:${tenantId}`, {
        personal: true,
        redeclared,
        residence: input.residence,
        legalNameChanged: changed?.legalName ?? false,
        dateOfBirthChanged: changed?.dateOfBirth ?? false,
        nationalityChanged: changed?.nationality ?? false,
        residenceChanged: changed?.residence ?? false,
        taxIdChanged: changed?.taxId ?? false,
      })
      if (redeclared) {
        // Compliance's copy (the staff chain): that a verified person's details moved, and which.
        await writeAudit({
          tenantId: null,
          actorUserId: session.userId,
          actorRole: session.role,
          action: 'onboarding.profile.save',
          resource: `tenant:${tenantId}`,
          ip: session.ip,
          meta: {
            tenantId,
            personal: true,
            kybTier: session.kybTier,
            legalNameChanged: changed?.legalName ?? false,
            dateOfBirthChanged: changed?.dateOfBirth ?? false,
            nationalityChanged: changed?.nationality ?? false,
            residenceChanged: changed?.residence ?? false,
            taxIdChanged: changed?.taxId ?? false,
            impersonatedBy: session.impersonatedBy ?? null,
          },
        })
        await notifySecurity({ event: 'org_identity_changed', tenantId, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
      }

      return ok('saved', undefined, routes.settings.section('company'))
    },
  )
}
