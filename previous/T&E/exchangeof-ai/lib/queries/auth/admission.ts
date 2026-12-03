/* How an application is being admitted, for the applicant's own /waitlist page (W2-L7;
   DECISIONS-SPEC D9, J31, J32, J38).

   The applicant reads what they filed and what is in their hands: who the account is for, the
   basis (their domain, the registry and a video check, or their confirmed email), the
   registration number they gave, and whether they have started the registry check. NEVER the
   registry's or the video check's answer — `representative_verified_at` is compliance's to read
   (/compliance/waitlist), exactly as the sanctions screen's result is (Wave 0, tipping off) — and
   never anything about another application (J31). Read by the applicant's own address, which
   the session proved; bootstrap-shaped like `waitlistEntryFor` (lib/queries/auth/tenant.ts). */
import type { AccountKind } from '@/domain/enums'
import { asStaff, asTenant, raw, readOrNull, rows, toIso, toIsoDate } from './sql'

export type AdmissionBasis = 'domain_proof' | 'representative_check' | 'personal_email'

export type WaitlistAdmission = {
  accountKind: AccountKind
  basis: AdmissionBasis
  registrationNumber: string | null
  /** When the applicant ticked the consent and started the registry check (J32); null before. */
  identityStartedAt: string | null
}

export async function waitlistAdmissionFor(email: string): Promise<WaitlistAdmission | null> {
  const found = await readOrNull('core.waitlist_entry admission', () =>
    asStaff(null, (tx) =>
      rows<{ account_kind: string | null; admission_basis: string | null; registration_number: string | null; consent_at: unknown }>(
        tx,
        raw`select account_kind::text as account_kind, admission_basis, registration_number,
                   representative_liveness_consent_at as consent_at
              from core.waitlist_entry where lower(email) = lower(${email})`,
      ),
    ),
  )
  const r = found?.[0]
  if (!r) return null
  const basis: AdmissionBasis =
    r.admission_basis === 'representative_check' || r.admission_basis === 'personal_email' ? r.admission_basis : 'domain_proof'
  return {
    accountKind: r.account_kind === 'personal' ? 'personal' : 'company',
    basis,
    registrationNumber: r.registration_number,
    identityStartedAt: toIso(r.consent_at as never),
  }
}

/* A PERSON'S OWN DETAILS, READ BY THE PERSON (W2-L7; DECISIONS-SPEC J30). The personal profile
   form fills itself from the row, and the identity-check page reads whether the own-account
   statement is signed at the version in force. Read in the TENANT session (0049's `tenant_r`:
   the account reads its own row, and only its own) — never staff-shaped, which 0049 refuses. */
export type OwnPersonalIdentity = {
  legalName: string
  dateOfBirth: string | null
  nationality: string | null
  residence: string
  taxIdScheme: string | null
  taxId: string | null
  tradingName: string | null
  ownAccountVersion: string | null
  ownAccountDeclaredAt: string | null
}

export async function ownPersonalIdentity(ctx: { tenantId: string; userId: string; role: string | null }): Promise<OwnPersonalIdentity | null> {
  const found = await readOrNull('core.personal_identity (own)', () =>
    asTenant({ tenantId: ctx.tenantId, userId: ctx.userId, orgType: 'customer', role: ctx.role }, (tx) =>
      rows<{
        legal_name: string
        date_of_birth: unknown
        nationality: string | null
        residence: string
        tax_id_scheme: string | null
        tax_id: string | null
        trading_name: string | null
        own_account_version: string | null
        own_account_declared_at: unknown
      }>(
        tx,
        raw`select legal_name, date_of_birth, nationality, residence, tax_id_scheme, tax_id, trading_name,
                   own_account_version, own_account_declared_at
              from core.personal_identity where tenant_id = ${ctx.tenantId}::uuid`,
      ),
    ),
  )
  const r = found?.[0]
  if (!r) return null
  return {
    legalName: r.legal_name,
    dateOfBirth: toIsoDate(r.date_of_birth as never),
    nationality: r.nationality,
    residence: r.residence,
    taxIdScheme: r.tax_id_scheme,
    taxId: r.tax_id,
    tradingName: r.trading_name,
    ownAccountVersion: r.own_account_version,
    ownAccountDeclaredAt: toIso(r.own_account_declared_at as never),
  }
}
