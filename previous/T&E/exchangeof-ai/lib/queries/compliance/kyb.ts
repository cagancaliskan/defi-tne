/* View-model for `/compliance/kyb` (the queue, by tier) and `/compliance/kyb/[orgId]`
   (one applicant's full picture: mock vendor result, UBOs with sanctions/PEP, adverse
   media, incorporation-age risk, the T2 bank-in-own-name check). 08 §2.1; 09 §6(d) 15-bd
   SLA; new-seller 90-day cap / 25% collateral note (08 §2.1, kyb.new_company_*).

   `kybChecksFor(session, tenantId)` is the staff read of one organisation's checks: P2's
   applicant columns (lib/queries/auth/onboarding.ts, reused rather than re-selected) plus the
   count of owners whose screen did not come back clear. It lives here, not beside the
   applicant's read, because since LP-6 (0907) only `app_compliance` reads a screen's result:
   it runs as the caller, through the belt. This file also adds the QUEUE shape (across
   tenants, by tier) and the UBO/collateral detail P2's onboarding page does not render. */
import { createHash } from 'node:crypto'

import { fact } from '@/content/facts'
import { addBusinessDays } from '@/domain/clock'
import { Decimal } from '@/domain/decimal'
import type { KybStatus, KybTier } from '@/domain/enums'
import type { AppObservation } from '@/lib/fmt/figure'
import { clock } from '@/lib/clock'
import { APPLICANT_KYB_COLUMNS, toApplicantKyb, type ApplicantKybSqlRow, type KybCheckRow } from '@/lib/queries/auth/onboarding'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, toIsoDate, readAsCompliance, type Tx } from './sql'
import type { AppSession } from '@/lib/auth/session'
import { personIdentityFor, type PersonIdentityView } from './person'

export type { KybCheckRow }

export interface KybQueueRow {
  kybCheckId: string
  tenantId: string
  tenantName: string
  jurisdiction: string
  orgType: string
  tierRequested: KybTier
  currentTier: KybTier
  status: KybStatus
  createdAt: string
  slaDeadline: string
  incorporationAgeDays: number | null
  newSellerCollateral: boolean
}

export async function kybQueue(session: AppSession): Promise<KybQueueRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/kyb.kybQueue'), (tx) =>
    rows<{
      kyb_check_id: string
      tenant_id: string
      tenant_name: string
      jurisdiction: string
      org_type: string
      tier_requested: KybTier
      current_tier: KybTier
      status: KybStatus
      created_at: unknown
      incorporation_date: unknown
    }>(
      tx,
      raw`
        select k.id as kyb_check_id, t.id as tenant_id, t.display_name as tenant_name, t.jurisdiction,
               t.org_type::text as org_type, k.tier_requested, t.kyb_tier as current_tier, k.status,
               k.created_at, k.incorporation_date
          from compliance.kyb_check k
          join core.tenant t on t.id = k.tenant_id
         where k.status = 'pending'
         order by k.created_at asc
      `,
    ),
  )
  const newCompanyAgeThreshold = Number(fact('kyb.new_company_age_threshold_days').value) // lint-fmt-allow: a day-count fact, not money
  return out.map((r) => {
    const createdAt = toIso(r.created_at as never) as string
    const incorporationDate = toIsoDate(r.incorporation_date as never)
    const ageDays = incorporationDate ? daysBetweenDates(incorporationDate, createdAt.slice(0, 10)) : null
    return {
      kybCheckId: r.kyb_check_id,
      tenantId: r.tenant_id,
      tenantName: r.tenant_name,
      jurisdiction: r.jurisdiction,
      orgType: r.org_type,
      tierRequested: r.tier_requested,
      currentTier: r.current_tier,
      status: r.status,
      createdAt,
      slaDeadline: slaDeadlineOf(createdAt),
      incorporationAgeDays: ageDays,
      newSellerCollateral: ageDays !== null && ageDays < newCompanyAgeThreshold,
    }
  })
}

function daysBetweenDates(fromIso: string, toIsoDate2: string): number {
  const from = Date.parse(`${fromIso}T00:00:00.000Z`)
  const to = Date.parse(`${toIsoDate2}T00:00:00.000Z`)
  return Math.round((to - from) / 86_400_000)
}

/** 15-business-day SLA, US calendar (09 §6(d)). */
function slaDeadlineOf(createdAt: string): string {
  return addBusinessDays(createdAt.slice(0, 10) as never, 15, 'US')
}

export interface UboRow {
  id: string
  nameHash: string
  sharePct: string
  pep: boolean
  sanctionsResult: 'clear' | 'near_miss' | 'hit' | null
  screeningRequired: boolean
}

/** A person who can sell or buy for a company, as the T1 decision reads them (DECISIONS-SPEC
 *  J41): by a GRANT (0101, 0105 — basis `owner` or `sole_member`) or by an officer SEAT (basis
 *  `officer`, SECURITY-R2 SEC2-002: the seat carries exactly what a grant carries, so it is
 *  confirmed the same way). The name, the basis, and whether the registry named them at
 *  admission — the one case where no tick is needed. Names and basis only; no email, no role. */
export interface GrantHolderRow {
  userId: string
  name: string
  basis: 'owner' | 'sole_member' | 'officer'
  registryMatched: boolean
}

/** SEC2-030: the fingerprint of the holders a KYB file showed — sha256 over each holder's id and
 *  basis, sorted. The decision posts the one its page rendered; a clear whose holders changed
 *  in between (a grant, an officer seat) is refused `authority_changed`, so the J41 tick always
 *  names the people compliance was shown. */
export function authorityDigest(holders: readonly { userId: string; basis: string }[]): string {
  const lines = holders.map((h) => `${h.userId}:${h.basis}`).sort()
  return createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex')
}

export interface KybOrgDetail {
  tenant: {
    id: string
    name: string
    jurisdiction: string
    taxResidency: string
    orgType: string
    kybTier: KybTier
    corporateDomain: string | null
    /** 0048: a personal account's file is about a person (W2-L7). */
    accountKind: 'company' | 'personal'
    admissionBasis: string | null
  }
  checks: KybCheckRow[]
  ubos: UboRow[]
  collateralNote: AppObservation | null
  /** A personal account's person (0049), for compliance only; null for a company. */
  person: PersonIdentityView | null
  /** A company's live authority holders — grants and officer seats (J41, SEC2-002); empty for a
   *  personal account. */
  grantHolders: GrantHolderRow[]
  /** SEC2-030: `authorityDigest(grantHolders)`, which the decision form posts back. */
  authority: { digest: string }
}

/** STAFF ONLY: who can sign or buy in a customer company — a live `sign` or `buy` GRANT, or an
 *  officer seat (basis `officer`, SEC2-002) — and whether the registry named them when it was
 *  admitted. "Named" is the IDENTITY match (SEC2-001, L1's 0050:
 *  `representative_identity_matched_at` on the application that created the company, for that
 *  applicant): a typed name that matched the registry's is not a person, so every registry holder
 *  admitted before that stamp existed needs the tick. Read inside the caller's compliance
 *  transaction — the KYB file's (`kybOrgDetail`, on the belt) and the T1 decision's (J41,
 *  lib/actions/compliance/kyb.ts). */
export async function grantHoldersIn(tx: Tx, tenantId: string): Promise<GrantHolderRow[]> {
  const found = await rows<{ user_id: string; name: string | null; via?: string | null; basis: string | null; registry_matched: boolean }>(
    tx,
    raw`select v.user_id::text as user_id, u.name, v.via, v.basis,
               exists (select 1 from core.waitlist_entry w
                        where w.created_org_id = v.tenant_id and auth.user_id_by_email(w.email) = u.id
                          and w.admission_basis = 'representative_check'
                          and w.representative_identity_matched_at is not null) as registry_matched
          from core.v_member_authority v
          join auth."user" u on u.id = v.user_id
         where v.tenant_id = ${tenantId}::uuid and v.via in ('grant', 'role')
         order by u.name nulls last, v.user_id`,
  )
  const out: GrantHolderRow[] = []
  for (const r of found) {
    const basis: GrantHolderRow['basis'] = r.via === 'role' ? 'officer' : r.basis === 'sole_member' ? 'sole_member' : 'owner'
    const held = out.find((h) => h.userId === r.user_id)
    if (held) {
      // One person's grants read as the weaker claim when their bases differ.
      if (basis === 'owner') held.basis = 'owner'
      continue
    }
    out.push({ userId: r.user_id, name: r.name ?? '—', basis, registryMatched: r.registry_matched })
  }
  return out
}

/** STAFF ONLY: one organisation's KYB checks, newest first, as the applicant sees them plus the
 *  count of owners whose sanctions screen did not come back clear. Never import this from an
 *  applicant's page (tests/perimeter/tipping-off.test.ts). */
export async function kybChecksFor(session: AppSession, tenantId: string): Promise<KybCheckRow[]> {
  const found = await readAsCompliance(session, needOf('compliance/kyb.kybChecksFor'), (tx) =>
    rows<ApplicantKybSqlRow & { ubo_flagged: string }>(
      tx,
      raw`select ${APPLICANT_KYB_COLUMNS},
                 (select count(*)::text from compliance.kyb_ubo u
                   join compliance.sanctions_screen s on s.id = u.sanctions_screen_id
                  where u.kyb_check_id = k.id and s.result <> 'clear') as ubo_flagged
            from compliance.kyb_check k
           where k.tenant_id = ${tenantId}::uuid
           order by k.created_at desc`,
    ),
  )
  return found.map((r) => ({ ...toApplicantKyb(r), uboFlagged: Number.parseInt(r.ubo_flagged, 10) }))
}

export async function kybOrgDetail(session: AppSession, tenantId: string): Promise<KybOrgDetail | null> {
  const tenant = await readAsCompliance(session, needOf('compliance/kyb.kybOrgDetail'), (tx) =>
    rows<{
      id: string
      display_name: string
      jurisdiction: string
      tax_residency: string
      org_type: string
      kyb_tier: KybTier
      corporate_domain: string | null
      account_kind: string | null
      admission_basis: string | null
    }>(
      tx,
      raw`select id, display_name, jurisdiction, tax_residency, org_type::text, kyb_tier, corporate_domain,
                 account_kind::text as account_kind, admission_basis
            from core.tenant where id = ${tenantId}::uuid`,
    ),
  )
  const t = tenant[0]
  if (!t) return null

  const checks = await kybChecksFor(session, tenantId)
  const uboRows = await readAsCompliance(session, needOf('compliance/kyb.kybOrgDetail'), (tx) =>
    rows<{ id: string; name_hash: string; share_pct: string; pep: boolean; screening_required: boolean; result: 'clear' | 'near_miss' | 'hit' | null }>(
      tx,
      raw`
        select u.id, u.name_hash, u.share_pct::text, u.pep, u.screening_required, s.result
          from compliance.kyb_ubo u
          left join compliance.sanctions_screen s on s.id = u.sanctions_screen_id
         where u.tenant_id = ${tenantId}::uuid
         order by u.share_pct desc
      `,
    ),
  )

  const latestCheck = checks[0]
  const collateralPct = fact('kyb.new_company_collateral_pct').value
  const collateralNote: AppObservation | null =
    latestCheck && latestCheck.incorporationAgeDays !== null && latestCheck.incorporationAgeDays < Number(fact('kyb.new_company_age_threshold_days').value) // lint-fmt-allow: a day-count fact, not money
      ? { value: new Decimal(collateralPct).times(100).toString(), unit: '%', decimals: 0, observedAt: clock().iso(), quality: 'derived', sourceKind: 'derived', method: '#compliance-kyb-v0', provenanceTag: 'EST' }
      : null

  const personal = t.account_kind === 'personal'
  const [person, grantHolders] = await Promise.all([
    personal ? personIdentityFor(session, tenantId) : Promise.resolve(null),
    personal || t.org_type !== 'customer'
      ? Promise.resolve([] as GrantHolderRow[])
      : readAsCompliance(session, needOf('compliance/kyb.kybOrgDetail'), (tx) => grantHoldersIn(tx, tenantId)),
  ])

  return {
    tenant: {
      id: t.id,
      name: t.display_name,
      jurisdiction: t.jurisdiction,
      taxResidency: t.tax_residency,
      orgType: t.org_type,
      kybTier: t.kyb_tier,
      corporateDomain: t.corporate_domain,
      accountKind: personal ? 'personal' : 'company',
      admissionBasis: t.admission_basis,
    },
    checks,
    ubos: uboRows.map((u) => ({ id: u.id, nameHash: u.name_hash, sharePct: u.share_pct, pep: u.pep, sanctionsResult: u.result, screeningRequired: u.screening_required })),
    collateralNote,
    person,
    grantHolders,
    authority: { digest: authorityDigest(grantHolders) },
  }
}
