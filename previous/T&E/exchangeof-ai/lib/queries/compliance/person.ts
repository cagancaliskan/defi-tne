/* A personal account's identity, for the compliance KYB file (DECISIONS-SPEC D10, J25, J31;
   decisions/solo.md §3.5). W2-L7 fills C0's stub.

   The row lives in `core.personal_identity` (0049), written only through
   `core.save_personal_identity(…)` and read by the tenant itself, the regulator and
   `app_compliance` — no other staff role reads a person's identity (answer 5). This read runs on
   the belt (`readAsCompliance`, registered in lib/queries/staff-reads.ts as `compliance.case.read`),
   as `app_compliance`: a desk or ops session is refused before any transaction opens, and even a
   transaction it forced would meet 42501 on the table.

   THE TAX IDENTIFIER IS MASKED to its last four characters (decisions/solo.md §3.5): the file needs
   to show which number is on record, not to be a second copy of it. The person's name, date of
   birth, nationality and residence are what the reviewer checks against the ID — shown whole.

   THE DUPLICATE FLAG (J31) is the latest person check's `duplicate_identity` (0908): another
   account holds the same tax identifier or identity key. It is shown here, to compliance, and
   nowhere an applicant can reach; the check cannot be cleared while it is set.

   26 Sep 2026 (SECURITY-R2 SEC2-009). The flag was frozen when the check opened, while the page
   showed the identity as it is now — so a person who submitted with variant details and re-saved
   their real ones read "same identity as another account: no". `duplicate` is now also true when
   an account that was here first holds this identity TODAY (the rule 0909 applies at clear), and
   `changedSinceCheck` says the details moved after the check opened (0909 refuses that clear). */
import { maskTaxId } from '@/domain/identity/tr-id'
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsCompliance, rows, toIso, toIsoDate } from './sql'

export type PersonIdentityView = {
  legalName: string
  dateOfBirth: string | null
  nationality: string | null
  residence: string
  taxIdScheme: string | null
  taxId: string | null
  /** The own-account statement's version and when it was signed (J29); null when not yet. */
  ownAccountVersion: string | null
  ownAccountDeclaredAt: string | null
  /** J31: the same identity is on another account — flagged when the check opened, or held now by
   *  an account that was here first (SEC2-009). Compliance declines the check. */
  duplicate: boolean
  /** SEC2-009: the person's details changed after the latest check opened; it cannot be cleared. */
  changedSinceCheck: boolean
  /** The latest person check's identity document, and when the vendor matched it. */
  idDocumentKind: string | null
  idDocumentCountry: string | null
  identityCheckedAt: string | null
}

export async function personIdentityFor(session: AppSession, tenantId: string): Promise<PersonIdentityView | null> {
  return readAsCompliance(session, needOf('compliance/person.personIdentityFor'), async (tx): Promise<PersonIdentityView | null> => {
    const found = await rows<{
      legal_name: string
      date_of_birth: unknown
      nationality: string | null
      residence: string
      tax_id_scheme: string | null
      tax_id: string | null
      own_account_version: string | null
      own_account_declared_at: unknown
      duplicate: boolean | null
      id_document_kind: string | null
      id_document_country: string | null
      identity_checked_at: unknown
      duplicate_now: boolean | null
      changed_since_check: boolean | null
    }>(
      tx,
      raw`select p.legal_name, p.date_of_birth, p.nationality, p.residence, p.tax_id_scheme, p.tax_id,
                 p.own_account_version, p.own_account_declared_at,
                 k.duplicate_identity as duplicate, k.id_document_kind, k.id_document_country, k.identity_checked_at,
                 exists (
                   select 1 from core.personal_identity o
                    where o.tenant_id <> p.tenant_id
                      and ((p.tax_id is not null and o.tax_id_scheme = p.tax_id_scheme and o.tax_id = p.tax_id)
                           or (p.person_hash is not null and o.person_hash = p.person_hash))
                      and (o.created_at < p.created_at or (o.created_at = p.created_at and o.tenant_id < p.tenant_id))
                 ) as duplicate_now,
                 (k.identity_version is not null and k.identity_version <> p.identity_version) as changed_since_check
            from core.personal_identity p
            left join lateral (
              select duplicate_identity, id_document_kind, id_document_country, identity_checked_at, identity_version
                from compliance.kyb_check
               where tenant_id = p.tenant_id and subject_kind = 'person'
               order by created_at desc limit 1
            ) k on true
           where p.tenant_id = ${tenantId}::uuid`,
    )
    const r = found[0]
    if (!r) return null
    return {
      legalName: r.legal_name,
      dateOfBirth: toIsoDate(r.date_of_birth as never),
      nationality: r.nationality,
      residence: r.residence,
      taxIdScheme: r.tax_id_scheme,
      taxId: r.tax_id ? maskTaxId(r.tax_id) : null,
      ownAccountVersion: r.own_account_version,
      ownAccountDeclaredAt: toIso(r.own_account_declared_at as never),
      duplicate: r.duplicate === true || r.duplicate_now === true,
      changedSinceCheck: r.changed_since_check === true,
      idDocumentKind: r.id_document_kind,
      idDocumentCountry: r.id_document_country,
      identityCheckedAt: toIso(r.identity_checked_at as never),
    }
  })
}
