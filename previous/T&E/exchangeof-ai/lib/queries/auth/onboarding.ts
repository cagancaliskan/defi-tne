/* What the onboarding stepper reads.

   The steps are RESUMABLE, which means completion is DERIVED from the rows each step
   writes, never from a "step 3 done" flag. A flag and the data it claims about drift the
   first time anything is edited from another surface, and the fix — re-reading the rows —
   is what this is. */
import type { AccountKind, AcknowledgementKind, KybStatus, KybTier, ProviderKind } from '@/domain/enums'
import { acknowledgementVersionFor } from '@/components/auth/acknowledgement-versions'
import { asStaff, raw, readOrNull, rows, toIso, toIsoDate } from './sql'
import { acknowledgementsOf, type TenantRow } from './tenant'

/* TWO READS OF ONE TABLE, AND THE DIFFERENCE IS THE POINT (Wave 0, 24 Sep 2026).

   The applicant's own surfaces — /onboarding/kyb and /settings/org — printed how many of the
   entity's beneficial owners had come back from the sanctions screen as a possible match.
   Telling a customer that one of its owners is with compliance is tipping off: the screen
   exists so that the person screened does not learn the result from us.

   So the read an applicant's page makes, `kybChecksForApplicant`, has NO screening field and
   does not touch `compliance.sanctions_screen` at all — a field that is not fetched cannot be
   rendered by a later edit. The staff read, which adds the flagged count on top of the same
   columns, is compliance's own: `kybChecksFor(session, tenantId)` in
   lib/queries/compliance/kyb.ts, running as `app_compliance` — since LP-6 (0907) the screen
   result is not readable by the staff-shaped session this file's reads use.
   tests/perimeter/tipping-off.test.ts holds both halves. */

/** One KYB check as the applicant may see it: the tier, the bank test, the dates and how
 *  many owners are on file. Nothing about any screen's result. */
export type ApplicantKybCheckRow = {
  id: string
  tierRequested: KybTier
  tierGranted: KybTier | null
  status: KybStatus
  bankAccountInOwnName: boolean | null
  bankJurisdiction: string | null
  incorporationDate: string | null
  incorporationAgeDays: number | null
  videoLivenessAt: string | null
  createdAt: string
  uboCount: number
  /** 0916 (Round 4 · Part 3, L4): where the vendor's review stands — `init` until the applicant finishes the vendor's
   *  page, then `pending`/`on_hold`, then `completed`; null before the vendor holds a case. Where the applicant
   *  stands, never what anyone found (the answer is compliance's). */
  vendorStatus: 'init' | 'pending' | 'on_hold' | 'completed' | null
  /** 0916: the video check — consented, started, pending, passed, failed; null before the consent tick. */
  livenessStatus: 'consented' | 'started' | 'pending' | 'passed' | 'failed' | null
}

/** The staff view of the same check: plus the owners whose screen did not come back clear
 *  (read by `kybChecksFor`, lib/queries/compliance/kyb.ts). */
export type KybCheckRow = ApplicantKybCheckRow & {
  uboFlagged: number
}

export type ApplicantKybSqlRow = {
  id: string
  tier_requested: KybTier
  tier_granted: KybTier | null
  status: KybStatus
  bank_account_in_own_name: boolean | null
  bank_jurisdiction: string | null
  incorporation_date: Date | string | null
  age_days: string | null
  video_liveness_at: Date | string | null
  created_at: Date | string
  ubo_count: string
  vendor_status: ApplicantKybCheckRow['vendorStatus']
  liveness_status: ApplicantKybCheckRow['livenessStatus']
}

/** The applicant's columns — shared with compliance's staff read, which adds one count. */
export const APPLICANT_KYB_COLUMNS = raw`k.id, k.tier_requested, k.tier_granted, k.status, k.bank_account_in_own_name,
  k.bank_jurisdiction, k.incorporation_date,
  case when k.incorporation_date is null then null
       else floor(extract(epoch from (ops.now() - k.incorporation_date::timestamptz)) / 86400)::text end as age_days,
  k.video_liveness_at, k.created_at,
  (select count(*)::text from compliance.kyb_ubo u where u.kyb_check_id = k.id) as ubo_count,
  k.vendor_status, k.liveness_status`

export function toApplicantKyb(r: ApplicantKybSqlRow): ApplicantKybCheckRow {
  return {
    id: r.id,
    tierRequested: r.tier_requested,
    tierGranted: r.tier_granted,
    status: r.status,
    bankAccountInOwnName: r.bank_account_in_own_name,
    bankJurisdiction: r.bank_jurisdiction,
    incorporationDate: toIsoDate(r.incorporation_date),
    incorporationAgeDays: r.age_days === null ? null : Number.parseInt(r.age_days, 10),
    videoLivenessAt: toIso(r.video_liveness_at),
    createdAt: toIso(r.created_at) as string,
    uboCount: Number.parseInt(r.ubo_count, 10),
    vendorStatus: r.vendor_status ?? null,
    livenessStatus: r.liveness_status ?? null,
  }
}

/** Every KYB check of one tenant, newest first, as the APPLICANT may see it. The only read
 *  a customer-facing page makes. */
export async function kybChecksForApplicant(tenantId: string): Promise<ApplicantKybCheckRow[]> {
  const result = await readOrNull('compliance.kyb_check', () =>
    asStaff(null, (tx) =>
      rows<ApplicantKybSqlRow>(
        tx,
        raw`select ${APPLICANT_KYB_COLUMNS}
              from compliance.kyb_check k
             where k.tenant_id = ${tenantId}::uuid
             order by k.created_at desc`,
      ),
    ),
  )
  return (result ?? []).map(toApplicantKyb)
}

export type ProviderAccountRow = {
  id: string
  provider: ProviderKind
  externalAccountId: string
  displayName: string
  verifiedAt: string | null
  revokedAt: string | null
}

export async function providerAccountsOf(tenantId: string): Promise<ProviderAccountRow[]> {
  const result = await readOrNull('register.provider_account', () =>
    asStaff(null, (tx) =>
      rows<{
        id: string
        provider: ProviderKind
        external_account_id: string
        display_name: string
        last_success_at: Date | string | null
        revoked_at: Date | string | null
      }>(
        tx,
        raw`select id, provider, external_account_id, display_name, last_success_at, revoked_at
              from register.provider_account
             where tenant_id = ${tenantId}::uuid and revoked_at is null
             order by created_at`,
      ),
    ),
  )
  return (result ?? []).map((r) => ({
    id: r.id,
    provider: r.provider,
    externalAccountId: r.external_account_id,
    displayName: r.display_name,
    verifiedAt: toIso(r.last_success_at),
    revokedAt: toIso(r.revoked_at),
  }))
}

export type PayoutAccountRow = {
  id: string
  accountHolderName: string
  bankJurisdiction: string | null
  /** The LAST FOUR characters of the processor's account reference, never the whole of it
   *  (SECURITY-R2 SEC2-016): a page prints `…` and these four so a reader can tell two accounts
   *  apart, and no page needs more — the change-request form posts the account's id. The four-eyes
   *  bindings compare full references inside SQL (0902, 0905) and never read this field. */
  reference: string
  addedAt: string
  verifiedAt: string | null
  holdUntil: string | null
  active: boolean
}

export async function payoutAccountsOf(tenantId: string): Promise<PayoutAccountRow[]> {
  const result = await readOrNull('compliance.trusted_payout_account', () =>
    asStaff(null, (tx) =>
      rows<{
        id: string
        account_holder_name: string
        bank_jurisdiction: string | null
        reference_last4: string
        added_at: Date | string
        verified_at: Date | string | null
        first_settlement_hold_until: Date | string | null
        active: boolean
      }>(
        tx,
        // 0917 (lane L3b): a processor-verified destination's reference is the processor's id (ba_…); its bank
        // account's last four digits are `last4`. A typed destination has none, and shows its reference's last four.
        raw`select id, account_holder_name, bank_jurisdiction, coalesce(btrim(last4), right(processor_external_account_ref, 4)) as reference_last4,
                   added_at, verified_at, first_settlement_hold_until, active
              from compliance.trusted_payout_account
             where tenant_id = ${tenantId}::uuid
             order by added_at`,
      ),
    ),
  )
  return (result ?? []).map((r) => ({
    id: r.id,
    accountHolderName: r.account_holder_name,
    bankJurisdiction: r.bank_jurisdiction,
    // The SQL already takes four; the slice keeps it four if the select ever changes.
    reference: r.reference_last4.slice(-4),
    addedAt: toIso(r.added_at) as string,
    verifiedAt: toIso(r.verified_at),
    holdUntil: toIso(r.first_settlement_hold_until),
    active: r.active,
  }))
}

/* WHO THE ACCOUNT IS FOR, AND WHAT ITS PERSON HAS DECLARED (W2-L7; DECISIONS-SPEC D6, D9, J30).

   The account's kind and admission basis are columns on core.tenant (0048). A personal account's
   identity lives in core.personal_identity, which this staff-shaped session may NOT read (0049:
   app_staff holds no SELECT) — so it asks the two DEFINER booleans instead: are the details
   complete, and is the identity complete (the details plus the own-account statement at the
   version in force). Booleans only; no field of a person's identity passes through here. */
export type TenantAdmission = {
  accountKind: AccountKind
  admissionBasis: string | null
  /** "Your details" is complete (personal accounts; false for a company). */
  personalDetails: boolean
  /** T1's identity is complete: the details and the own-account statement at the current version. */
  personalIdentity: boolean
}

export async function tenantAdmission(tenantId: string): Promise<TenantAdmission> {
  const found = await readOrNull('core.tenant admission', () =>
    asStaff(null, (tx) =>
      rows<{ account_kind: AccountKind | null; admission_basis: string | null; details: boolean | null; identity: boolean | null }>(
        tx,
        raw`select t.account_kind::text as account_kind, t.admission_basis,
                   core.personal_details_complete(t.id) as details,
                   core.personal_identity_complete(t.id) as identity
              from core.tenant t where t.id = ${tenantId}::uuid`,
      ),
    ),
  )
  const r = found?.[0]
  return {
    accountKind: r?.account_kind === 'personal' ? 'personal' : 'company',
    admissionBasis: r?.admission_basis ?? null,
    personalDetails: r?.details === true,
    personalIdentity: r?.identity === true,
  }
}

export type OnboardingState = {
  profile: boolean
  kyb: boolean
  providers: boolean
  payout: boolean
  acknowledgements: boolean
  signedKinds: Set<AcknowledgementKind>
  /** W2-L7: the account's kind (0048) and, for a person, whether T1's identity is complete. */
  accountKind: AccountKind
  personalIdentity: boolean
}

/** Which steps are done, derived from the rows each one writes. */
export async function onboardingState(tenant: TenantRow | null): Promise<OnboardingState> {
  const empty: OnboardingState = {
    profile: false,
    kyb: false,
    providers: false,
    payout: false,
    acknowledgements: false,
    signedKinds: new Set(),
    accountKind: 'company',
    personalIdentity: false,
  }
  if (!tenant) return empty

  // The applicant read: this state is computed for the applicant's own stepper and settings.
  const [checks, providers, payouts, acks, admission] = await Promise.all([
    kybChecksForApplicant(tenant.id),
    providerAccountsOf(tenant.id),
    payoutAccountsOf(tenant.id),
    acknowledgementsOf(tenant.id),
    tenantAdmission(tenant.id),
  ])
  const personal = admission.accountKind === 'personal'

  // Signed at the version in force FOR THIS KIND of account (a personal account's texts are its own).
  const signedKinds = new Set(
    acks.filter((a) => acknowledgementVersionFor(a.kind, admission.accountKind) === a.version).map((a) => a.kind),
  )
  // The contributor code is a T3 instrument; a tenant that is not contributing prices has
  // nothing to sign and is not held up by it (08 §2.1 T3).
  const required: AcknowledgementKind[] = ['finality', 'telemetry_licence', 'marketing_constraints', 'mirror_intermediation_ban']

  /* The profile step, per kind (decisions/solo.md §3.4): a company names its registration and
     address, and either proved a domain or was admitted on the registry path (which has none);
     a person's details are complete (J30, the DEFINER boolean). */
  const companyProfile =
    Boolean(tenant.registrationNumber) &&
    Boolean(tenant.registeredAddress?.line1) &&
    (Boolean(tenant.corporateDomain) || admission.admissionBasis === 'representative_check')

  return {
    accountKind: admission.accountKind,
    personalIdentity: admission.personalIdentity,
    profile: personal ? admission.personalDetails : companyProfile,
    kyb: checks.length > 0,
    providers: providers.length > 0,
    payout: payouts.some((p) => p.active),
    acknowledgements: required.every((k) => signedKinds.has(k)),
    signedKinds,
  }
}
