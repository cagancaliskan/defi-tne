/* View-model for `/compliance/waitlist` — pending signups (09 §6(d): decision within 15
   business days). Domain proof and the pre-tenant sanctions screen are read alongside the
   entry; the decision itself (Approve → createTenant T0 + invitation, Decline with reason)
   is P2's own `approveWaitlistEntryAction`/`declineWaitlistEntryAction`/`verifyDomainAction`
   (lib/actions/auth/waitlist.ts, permission `compliance.waitlist.approve`) — reused here
   rather than re-implemented, the same way every package reuses P2's `writeAudit`.

   A pre-tenant sanctions screen has no tenant yet to key on: `compliance.sanctions_screen`
   is (deliberately) keyed `subject_ref = waitlist_entry.id::text` in that window — a
   package convention documented here since no schema comment can carry it (the FK does not
   exist; `sanctions_screen.tenant_id` stays null until a tenant is created). */
import { addBusinessDays, businessDaysBetween } from '@/domain/clock'
import type { AppObservation } from '@/lib/fmt/figure'
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface WaitlistEntryRow {
  id: string
  email: string
  company: string | null
  corporateDomain: string | null
  jurisdiction: string | null
  requestedAt: string
  domainProvenAt: string | null
  sanctionsResult: 'clear' | 'near_miss' | 'hit' | null
  sanctionsScreenedAt: string | null
  note: string | null
  /** Whether the applicant confirmed their email address (SEC-040): Approve refuses
   *  `email_unverified` until they do, so the queue shows why. null = no account yet. */
  applicantEmailVerified: boolean | null
  /* W2-L7 (DECISIONS-SPEC D7, D9, J31, J38): who the account is for, the basis it is admitted
     on, the applicant's declaration, and — on the registry path — whether the registry named them
     and the video check passed (compliance's to read, never the applicant's). */
  accountKind: 'company' | 'personal'
  admissionBasis: 'domain_proof' | 'representative_check' | 'personal_email'
  registrationNumber: string | null
  applicantName: string | null
  declaredActsForCompany: boolean
  declaredBusinessUse: boolean
  representativeStarted: boolean
  representativeVerified: boolean
  /* SECURITY-R2 SEC2-001 (0050): the company's name as the registry holds it — the name the
     tenant takes on this path — and whether the vendor matched the applicant's ID document to the
     officer the registry names. Compliance's to read; the approve form shows both. */
  registryLegalName: string | null
  identityMatched: boolean
}

// 09 §6(d): decision within 15 business days. The count unit's value is business days
// LEFT on that clock, not the deadline date itself — display() runs the value through
// dec(), and a raw date string ("2026-10-02") is not a decimal (the bug this replaces:
// [DecimalError] Invalid argument, WAVE3-FIX item 5/6). Negative once the SLA is missed;
// <Figure>'s 'count' rendering signs it (MINUS), same as any other overdue count.
function slaClock(requestedAt: string): AppObservation {
  const requestedDate = requestedAt.slice(0, 10)
  const deadline = addBusinessDays(requestedDate as never, 15, 'US')
  const today = clock().iso().slice(0, 10)
  const daysLeft = businessDaysBetween(today as never, deadline, 'US')
  return { value: String(daysLeft), unit: 'count', decimals: 0, observedAt: clock().iso(), quality: 'measured', sourceKind: 'assessment', method: '#compliance-waitlist-v0' }
}

export async function pendingWaitlist(session: AppSession): Promise<WaitlistEntryRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/waitlist.pendingWaitlist'), (tx) =>
    rows<{
      id: string
      email: string
      company: string | null
      corporate_domain: string | null
      jurisdiction: string | null
      requested_at: unknown
      domain_dns_proof_at: unknown
      note: string | null
      sanctions_result: 'clear' | 'near_miss' | 'hit' | null
      sanctions_screened_at: unknown
      applicant_email_verified: boolean | null
      account_kind: string | null
      admission_basis: string | null
      registration_number: string | null
      applicant_name: string | null
      acts_declared: boolean
      business_declared: boolean
      rep_started: boolean
      rep_verified: boolean
      registry_legal_name: string | null
      identity_matched: boolean
    }>(
      tx,
      raw`
        select w.id, w.email, w.company, w.corporate_domain, w.jurisdiction, w.requested_at,
               w.domain_dns_proof_at, w.note,
               s.result as sanctions_result, s.screened_at as sanctions_screened_at,
               a.email_verified as applicant_email_verified,
               w.account_kind::text as account_kind, w.admission_basis, w.registration_number, a.name as applicant_name,
               (w.acts_for_company_declared_at is not null) as acts_declared,
               (w.business_use_declared_at is not null) as business_declared,
               (w.representative_liveness_consent_at is not null) as rep_started,
               (w.representative_verified_at is not null) as rep_verified,
               w.registry_legal_name,
               (w.representative_identity_matched_at is not null) as identity_matched
          from core.waitlist_entry w
          left join lateral (
            select result, screened_at from compliance.sanctions_screen
             where subject_ref = w.id::text order by screened_at desc limit 1
          ) s on true
          left join lateral (
            select u.email_verified, u.name from auth."user" u where u.id = auth.user_id_by_email(w.email) limit 1
          ) a on true
         where w.approved_at is null and w.rejected_at is null
         order by w.requested_at asc
      `,
    ),
  )
  return out.map((r) => ({
    id: r.id,
    email: r.email,
    company: r.company,
    corporateDomain: r.corporate_domain,
    jurisdiction: r.jurisdiction,
    requestedAt: toIso(r.requested_at as never) as string,
    domainProvenAt: toIso(r.domain_dns_proof_at as never),
    sanctionsResult: r.sanctions_result,
    sanctionsScreenedAt: toIso(r.sanctions_screened_at as never),
    note: r.note,
    applicantEmailVerified: r.applicant_email_verified,
    accountKind: r.account_kind === 'personal' ? 'personal' : 'company',
    admissionBasis:
      r.admission_basis === 'representative_check' || r.admission_basis === 'personal_email' ? r.admission_basis : 'domain_proof',
    registrationNumber: r.registration_number,
    applicantName: r.applicant_name,
    declaredActsForCompany: r.acts_declared,
    declaredBusinessUse: r.business_declared,
    representativeStarted: r.rep_started,
    representativeVerified: r.rep_verified,
    registryLegalName: r.registry_legal_name,
    identityMatched: r.identity_matched,
  }))
}

export function waitlistSlaFigure(requestedAt: string): AppObservation {
  return slaClock(requestedAt)
}
