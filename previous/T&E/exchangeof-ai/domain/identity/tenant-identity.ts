/* An organisation's identity, and what changing it re-opens (SECURITY-R1 SEC-004, SEC-030).

   KYB verified a legal name, a registration, a country of registration and of residence, a
   registered address and a corporate domain. Every one of those can be edited afterwards, and
   the controls downstream read the LIVE row: TM4 compares a payout holder with the current
   legal name (lib/actions/{onboarding,register}/payout.ts), the book is fixed from the current
   residency (20 §7), sanctions re-screens screen the current name. So an edit after KYB is not
   a profile tweak. It re-opens know-your-business for exactly what changed (08 §2.1 T2:
   "event-driven on … jurisdiction change").

   The DATABASE does that — `core.tenant_identity_rekyb` in
   db/migrations/0044_tenant_identity_rekyb.sql inserts the pending `compliance.kyb_check`s,
   whoever writes the row. This file is the same rule in TypeScript, for what the actions SAY
   about it (`saved_re_kyb`, the audit booleans, the staff-chain values) and for the payout
   paths' refusal. The two are pinned together by tests/unit/domain/identity/tenant-identity
   (the rule) and tests/db/tenant-identity-rekyb (the trigger).

   Comparison forms, identical in both:
     legal name            exact (the forms tidy it first: domain/identity/names.ts)
     registration number   trimmed, empty = absent
     jurisdiction, residency  trimmed, upper-cased
     registered address    only line1, line2, city, postalCode, country — trimmed, empty =
                           absent, country upper-cased. `taxId` and `reportingFramework` ride
                           in the same jsonb (lib/actions/onboarding/profile.ts) and are not
                           identity.
     corporate domain      trimmed, lower-cased, empty = absent. A domain change also voids
                           the DNS proof, at every tier: a proof is for the domain it proved. */
import type { KybTier } from '@/domain/enums'

export type AddressIdentity = {
  line1: string | null
  line2: string | null
  city: string | null
  postalCode: string | null
  country: string | null
}

export type TenantIdentity = {
  displayName: string
  registrationNumber: string | null
  jurisdiction: string
  taxResidency: string
  address: AddressIdentity
  corporateDomain: string | null
}

export type IdentityField = 'legalName' | 'registration' | 'jurisdiction' | 'residency' | 'address' | 'domain'

export const IDENTITY_FIELDS: readonly IdentityField[] = ['legalName', 'registration', 'jurisdiction', 'residency', 'address', 'domain']

/** The `compliance.kyb_check.event_trigger` each identity change opens. Residency re-opens the
 *  jurisdiction check: it is the other half of where the company is, and what the book reads. */
export const REKYB_EVENT = {
  legalName: 'legal_name_change',
  registration: 'registration_change',
  jurisdiction: 'jurisdiction_change',
  residency: 'jurisdiction_change',
  address: 'address_change',
  domain: 'domain_change',
} as const satisfies Record<IdentityField, string>

export type RekybEvent = (typeof REKYB_EVENT)[IdentityField]

/** The events that stop a payout destination being added or changed while they are pending:
 *  TM4 compares the holder with exactly these facts. */
export const PAYOUT_BLOCKING_EVENTS: readonly RekybEvent[] = ['legal_name_change', 'jurisdiction_change', 'registration_change']

function text(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t === '' ? null : t
}

/** The identity half of a registered address, from the stored jsonb (an object; a legacy row
 *  stored as a JSON string is read too) or from a form's fields. */
export function addressIdentity(a: unknown): AddressIdentity {
  let o: unknown = a
  if (typeof o === 'string') {
    try {
      o = JSON.parse(o)
    } catch {
      o = null
    }
  }
  const r = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>
  const country = text(r.country)
  return { line1: text(r.line1), line2: text(r.line2), city: text(r.city), postalCode: text(r.postalCode), country: country ? country.toUpperCase() : null }
}

function sameAddress(a: AddressIdentity, b: AddressIdentity): boolean {
  return a.line1 === b.line1 && a.line2 === b.line2 && a.city === b.city && a.postalCode === b.postalCode && a.country === b.country
}

const upper = (v: string) => v.trim().toUpperCase()
const domainOf = (v: string | null) => {
  const t = text(v)
  return t === null ? null : t.toLowerCase()
}

/** Which identity fields differ between the row on file and the row about to be written. */
export function identityChanges(before: TenantIdentity, after: TenantIdentity): Record<IdentityField, boolean> {
  return {
    legalName: before.displayName !== after.displayName,
    registration: text(before.registrationNumber) !== text(after.registrationNumber),
    jurisdiction: upper(before.jurisdiction) !== upper(after.jurisdiction),
    residency: upper(before.taxResidency) !== upper(after.taxResidency),
    address: !sameAddress(before.address, after.address),
    domain: domainOf(before.corporateDomain) !== domainOf(after.corporateDomain),
  }
}

export function anyIdentityChange(changes: Record<IdentityField, boolean>): boolean {
  return IDENTITY_FIELDS.some((f) => changes[f])
}

/** The checks the database opens for these changes on a tenant whose tier on file is `tier`:
 *  none at T0 (nothing was verified yet), one per distinct event otherwise. */
export function reKybEvents(changes: Record<IdentityField, boolean>, tier: KybTier): RekybEvent[] {
  if (tier === 'T0') return []
  const out: RekybEvent[] = []
  for (const f of IDENTITY_FIELDS) if (changes[f] && !out.includes(REKYB_EVENT[f])) out.push(REKYB_EVENT[f])
  return out
}
