/* Opening the vendor's case for a verification check (Round 4 · Part 3 · Stage A, lane L4; plan "PART 3", "Identity
   (Sumsub)": "`submitKybTierAction` (company AND person) creates the applicant, `vendor_ref='sumsub:<id>'`";
   ADR-0017 §3 decision 6; migration 0916).

   THE CHECK IS THE INTENT ROW. `submitKybTierAction` writes the `compliance.kyb_check` row first; the vendor is asked
   AFTER that transaction commits ("a vendor call happens outside a transaction, after an intent row"), with the check's
   id as the vendor's `externalUserId`; the reference is stamped back with `vendor_status = 'init'`. If the vendor cannot
   be reached the submit still succeeds — the check is in review either way — and "Continue verification"
   (`/go/verify?id=<checkId>`, lib/identity/doors.ts) opens the case then: the same function, idempotent (the vendor
   keys an applicant by `externalUserId`, and a reference already stamped is never replaced).

   What the vendor is sent: a company's name, registration number, jurisdiction and registered address; a person's legal
   name, date of birth, nationality, residence, address and the ID document's kind and issuing country. A person's
   identity is read in the TENANT session (J30) — the staff-shaped transactions cannot read it, and must not. */
import { adapters, type AppAdapters } from '@/adapters'
import type { IdDocument, KybInput } from '@/adapters/types'
import type { KybTier } from '@/domain/enums'
import type { AppSession } from '@/lib/auth/session'
import { asComplianceJob } from '@/lib/queries/compliance/sql'
import { asTenant, raw, rows, toIsoDate } from '@/lib/queries/auth/sql'

import { identitySource, ownRef, vendorRef } from './vendor-ref'

type Env = Readonly<Record<string, string | undefined>>
export type ApplicantDeps = { adapters?: () => Promise<Pick<AppAdapters, 'kyb'>>; env?: Env }

type CheckFacts = { id: string; tenant_id: string; tier_requested: KybTier; subject_kind: 'entity' | 'person'; status: string; vendor_ref: string | null; id_document_kind: string | null; id_document_country: string | null }

/** The check, read as compliance (vendor_ref and the document columns are compliance-only, 0907/0908) — but only this
 *  tenant's: the caller passes the session's own organisation. */
async function checkOf(tenantId: string, checkId: string): Promise<CheckFacts | null> {
  const found = await asComplianceJob((tx) =>
    rows<CheckFacts>(
      tx,
      raw`select id::text as id, tenant_id::text as tenant_id, tier_requested::text as tier_requested, subject_kind, status::text as status,
                 vendor_ref, id_document_kind, id_document_country
            from compliance.kyb_check where id = ${checkId}::uuid and tenant_id = ${tenantId}::uuid`,
    ),
  )
  return found[0] ?? null
}

/** The vendor's input for this check (header). Null when the subject's own details are not there to send. */
async function inputOf(session: AppSession, c: CheckFacts): Promise<KybInput | null> {
  if (c.subject_kind === 'person') {
    const kind = c.id_document_kind as IdDocument['kind'] | null
    if (!kind || !c.id_document_country) return null
    const found = await asTenant({ tenantId: c.tenant_id, userId: session.userId, orgType: 'customer', role: session.role }, (tx) =>
      rows<{ legal_name: string; date_of_birth: Date | string | null; nationality: string | null; residence: string; line1: string | null; city: string | null; postal: string | null }>(
        tx,
        raw`select p.legal_name, p.date_of_birth, p.nationality, p.residence,
                   t.registered_address->>'line1' as line1, t.registered_address->>'city' as city,
                   t.registered_address->>'postalCode' as postal
              from core.personal_identity p join core.tenant t on t.id = p.tenant_id
             where p.tenant_id = ${c.tenant_id}::uuid`,
      ),
    )
    const p = found[0]
    const dob = p ? toIsoDate(p.date_of_birth) : null
    if (!p || !dob) return null
    return {
      subject: 'person',
      legalName: p.legal_name,
      dateOfBirth: dob,
      nationality: p.nationality ?? p.residence,
      residence: p.residence,
      residentialAddress: { line1: p.line1 ?? '', city: p.city ?? '', postalCode: p.postal ?? '', country: p.residence },
      idDocument: { kind, country: c.id_document_country.toUpperCase() },
    }
  }
  const found = await asComplianceJob((tx) =>
    rows<{ display_name: string; jurisdiction: string; registration_number: string | null; address: Record<string, string> | null; incorporated: Date | string | null }>(
      tx,
      raw`select t.display_name, t.jurisdiction, t.registration_number, t.registered_address as address, k.incorporation_date as incorporated
            from core.tenant t join compliance.kyb_check k on k.tenant_id = t.id
           where t.id = ${c.tenant_id}::uuid and k.id = ${c.id}::uuid`,
    ),
  )
  const t = found[0]
  if (!t) return null
  const incorporatedOn = toIsoDate(t.incorporated)
  return {
    legalName: t.display_name,
    registrationNumber: t.registration_number ?? '',
    jurisdiction: t.jurisdiction,
    registeredAddress: Object.fromEntries(Object.entries(t.address ?? {}).filter(([, v]) => typeof v === 'string')),
    ...(incorporatedOn ? { incorporatedOn } : {}),
    officers: [],
  }
}

export type OpenedApplicant = { caseId: string } | { refused: 'not_found' | 'decided' | 'details_missing' }

/** The vendor's case for this check — the one already stamped, or a new one (header). Throws what the vendor throws. */
export async function openApplicant(session: AppSession, tenantId: string, checkId: string, deps: ApplicantDeps = {}): Promise<OpenedApplicant> {
  const env = deps.env ?? process.env
  const c = await checkOf(tenantId, checkId)
  if (!c) return { refused: 'not_found' }
  if (c.status !== 'pending') return { refused: 'decided' }
  const held = ownRef(c.vendor_ref, 'KYB', env)
  if (held) return { caseId: held }
  const input = await inputOf(session, c)
  if (!input) return { refused: 'details_missing' }

  const kyb = (await (deps.adapters ?? adapters)()).kyb
  const { caseId } = await kyb.startCase(input, c.tier_requested, { externalRef: c.id, hosted: true })
  const ref = vendorRef(identitySource('KYB', env), caseId)
  const stamped = await asComplianceJob((tx) =>
    rows<{ vendor_ref: string }>(
      tx,
      raw`update compliance.kyb_check
             set vendor_ref = ${ref}, vendor_status = coalesce(vendor_status, 'init')
           where id = ${c.id}::uuid and tenant_id = ${tenantId}::uuid and status = 'pending'
             and (vendor_ref is null or vendor_ref not like ${`${identitySource('KYB', env)}:%`})
          returning vendor_ref`,
    ),
  )
  if (stamped[0]) return { caseId }
  // Another request stamped one first: that one is the case.
  const again = await checkOf(tenantId, checkId)
  return { caseId: ownRef(again?.vendor_ref, 'KYB', env) ?? caseId }
}
