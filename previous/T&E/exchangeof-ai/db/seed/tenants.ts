/* The organisations. One `auth.organization` and one `core.tenant` per row, written in the
   same transaction because 0004's deferred trigger refuses an organization without a
   tenant (ADR-11: organizations exist only through createTenant()).

   Users, memberships and invitations are P2's (`db/seed/auth.ts`); everything here is the
   org itself, its jurisdiction and tax residency (which decide the invoicing entity and
   the book), its KYB tier, and its subscription.

   THE DEMO SET (round 3, plan Part 4b; Stage 3). Eight organisations, named in
   db/seed/demo-set.ts: Northwind (a US team that sells), Anadolu Enerji (a Turkish company in
   departments that pays in lira and buys), Bosphorus (a Turkish one-person company — the TRY
   path needs two Turkish parties), a personal Turkish account, the Azure provider portal, and
   the three single-instance orgs: te_staff, benchmark_admin, regulator_readonly. The thirty
   organisations before it (five sellers and five buyers for the k-rules, the Anadolu group's
   second arm, Lakeshore, Meridian, Harbourline, Pathfinder, five more provider portals) are
   gone; the k-rule pages say "not enough data" by design (plan Part 4a).

   THE GATE'S APPLICANT (SEED_SCENARIO=gate only; Round 4 · Part 1, lane R1). One more customer
   organisation, `tenant:gate-applicant`, with no members yet and its company check pending
   (db/seed/compliance.ts writes the check), so Compliance › To do's company-check sheet (S27b)
   has an id to open. The founder's demo never runs it: every organisation there is cleared. */
import type { SeedContext } from './index'
import { DEMO_ORGS } from './demo-set'
import { id } from './ids'
import { dateFromEpoch, fromEpoch } from './scenario'

type OrgType = 'customer' | 'provider' | 'te_staff' | 'benchmark_admin' | 'regulator_readonly'

interface Org {
  key: string
  name: string
  orgType: OrgType
  jurisdiction: string
  taxResidency: string
  kybTier: 'T0' | 'T1' | 'T2' | 'T3'
  timezone: string
  domain?: string
  sellerSinceDays?: number
  subscription?: { tier: 'scan' | 'team' | 'business' | 'enterprise'; fee: string; designPartner?: boolean; connectors?: number | null }
  /** Day offset of the organisation's creation (default −420: long before the story starts). */
  createdDays?: number
  /** A personal account (0048): one person, for themselves — no registration number, no domain. */
  personal?: { address: Record<string, string> }
  note?: string
}

const FACTS: Record<string, Omit<Org, 'key' | 'name' | 'orgType'>> = {
  northwind: { jurisdiction: 'US', taxResidency: 'US', kybTier: 'T2', timezone: 'America/New_York', domain: 'northwind.example', sellerSinceDays: -400, subscription: { tier: 'business', fee: '3500.000000', connectors: 12 }, note: 'the team that sells; the walkthrough follows its Azure PTU' },
  'anadolu-enerji': { jurisdiction: 'TR', taxResidency: 'TR', kybTier: 'T2', timezone: 'Europe/Istanbul', domain: 'enerji.anadolu.example', sellerSinceDays: -300, subscription: { tier: 'team', fee: '1500.000000', connectors: 3 }, note: 'over-committed on Azure PTU in TRY; buys too; two departments' },
  bosphorus: { jurisdiction: 'TR', taxResidency: 'TR', kybTier: 'T2', timezone: 'Europe/Istanbul', domain: 'bosphorus.example', subscription: { tier: 'team', fee: '1500.000000', connectors: 3 }, note: 'Just me: the TR↔TR match, settled in the try_domestic book' },
  'personal-tr': { jurisdiction: 'TR', taxResidency: 'TR', kybTier: 'T1', timezone: 'Europe/Istanbul', personal: { address: { line1: 'Moda Caddesi 12', city: 'İstanbul', country: 'TR' } }, note: 'a personal account, identity checked (T1); its binding texts are pending' },
  'provider-azure': { jurisdiction: 'US', taxResidency: 'US', kybTier: 'T0', timezone: 'UTC' },
  'te-staff': { jurisdiction: 'TR', taxResidency: 'TR', kybTier: 'T0', timezone: 'Europe/Istanbul' },
  benchmark: { jurisdiction: 'TR', taxResidency: 'TR', kybTier: 'T0', timezone: 'Europe/Istanbul' },
  regulator: { jurisdiction: 'TR', taxResidency: 'TR', kybTier: 'T0', timezone: 'Europe/Istanbul' },
}

const ORGS: Org[] = DEMO_ORGS.map((o) => {
  const facts = FACTS[o.key]
  if (!facts) throw new Error(`db/seed/tenants: no facts for the demo organisation ${o.key}`)
  return { key: o.key, name: o.name, orgType: o.orgType, ...facts }
})

/** Written under `gate` only (header): an applicant company whose check is still pending. No
 *  subscription and no domain proof yet — nothing has been verified. */
const GATE_ORGS: readonly Org[] = [
  { key: 'gate-applicant', name: 'Ege Veri Hizmetleri A.Ş.', orgType: 'customer', jurisdiction: 'TR', taxResidency: 'TR', kybTier: 'T0', timezone: 'Europe/Istanbul', domain: 'egeveri.example', createdDays: -3, note: 'gate only: applied, its company check pending, no members yet' },
]

/** The consent authorities (19 §5). `provider_user_id` stays NULL until P2 seeds users. Azure
 *  only: it is the one provider portal in the demo set. */
const AUTHORITIES = [
  { key: 'azure', providerOrg: 'provider-azure', provider: 'azure_foundry', instrument: 'azure_ptu', person: 'Reservations Program Manager, EMEA', role: 'Reservation exchange desk', email: 'reservations@azure.example' },
]

/* `core.tenant.registered_address` is `jsonb` holding an OBJECT — `->>'line1'` is what
   `lib/queries/auth/onboarding.ts` ticks the profile step on and what
   `lib/actions/onboarding/kyb.ts` refuses the KYB submit without (08 §2.1: a vendor cannot
   verify a blank). Its shape is the one `saveProfileAction` writes: line1, line2, city,
   postalCode, country, and on an edited profile taxId and reportingFramework.

   This used to be interpolated as `${JSON.stringify(address)}::jsonb`, and that is a silent
   double encoding: postgres.js resolves the parameter's type from the cast, sees jsonb, and
   serialises the value it was given with JSON.stringify — so a string that already held JSON
   was stored as a jsonb STRING, `"{\"line1\":…}"`. `jsonb_typeof` said `string`, `->>'line1'`
   was null, and every seeded organisation was refused `profile_incomplete` at the second
   onboarding step with a profile that looked complete on the page. `sql.json()` is the way to
   pass an object (db/seed/compliance.ts has always used it) and is what the two exhibit
   tenants there were stored correctly by.

   The three fields are the ones this seed has always carried; a postal code is not invented
   here (CLAUDE.md §2), so the profile form asks for one the first time it is edited. */
function registeredAddress(o: Org): Record<string, string> {
  if (o.personal) return o.personal.address
  const city = o.timezone.split('/')[1] ?? 'Istanbul'
  return { line1: `1 ${o.name} Way`, city: city.replace(/_/g, ' '), country: o.jurisdiction }
}

export const SEED_NAME = 'tenants'

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  const gate = ctx.scenario === 'gate'

  for (const o of gate ? [...ORGS, ...GATE_ORGS] : ORGS) {
    const orgId = id(`tenant:${o.key}`)
    await sql.begin(async (tx) => {
      await tx`
        INSERT INTO auth.organization (id, name, slug, created_at)
        VALUES (${orgId}, ${o.name}, ${o.key}, ${fromEpoch(o.createdDays ?? -420)})
        ON CONFLICT (id) DO NOTHING
      `
      await tx`
        INSERT INTO core.tenant (
          id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency,
          registered_address, registration_number, corporate_domain, domain_dns_proof_at,
          primary_timezone, seller_since, created_at, account_kind, admission_basis
        ) VALUES (
          ${orgId}, ${o.key}, ${o.name}, ${o.orgType}::core.org_type, ${o.kybTier}::core.kyb_tier,
          ${o.jurisdiction}, ${o.taxResidency},
          ${sql.json(registeredAddress(o))},
          ${o.personal ? null : `REG-${o.key.toUpperCase()}`}, ${o.domain ?? null},
          ${o.domain && o.createdDays === undefined ? fromEpoch(-410) : null}, ${o.timezone},
          ${o.sellerSinceDays ? dateFromEpoch(o.sellerSinceDays) : null}, ${fromEpoch(o.createdDays ?? -420)},
          ${o.personal ? 'personal' : 'company'}::core.account_kind, ${o.personal ? 'personal_email' : null}
        )
        ON CONFLICT (id) DO UPDATE
          SET registered_address = EXCLUDED.registered_address
          WHERE jsonb_typeof(core.tenant.registered_address) IS DISTINCT FROM 'object'
      `
    })

    if (o.subscription) {
      await sql`
        INSERT INTO core.subscription (id, tenant_id, tier, platform_fee, fee_currency, bps, connectors_cap, refresh, design_partner, starts_on, ends_on)
        VALUES (
          ${id(`subscription:${o.key}`)}, ${orgId}, ${o.subscription.tier}::core.subscription_tier,
          ${o.subscription.fee}, 'USD',
          ${o.subscription.tier === 'business' ? 12 : o.subscription.tier === 'enterprise' ? 8 : 0},
          ${o.subscription.connectors ?? null},
          ${o.subscription.tier === 'scan' ? 'once' : o.subscription.tier === 'team' ? 'weekly' : 'daily'},
          ${o.subscription.designPartner ?? false}, ${dateFromEpoch(-365)},
          ${o.subscription.designPartner ? dateFromEpoch(0) : null}
        )
        ON CONFLICT (id) DO NOTHING
      `
    }
  }
  log(`  tenants: ${ORGS.length} organisations (${ORGS.filter((o) => o.orgType === 'customer').length} customers, ${ORGS.filter((o) => o.orgType === 'provider').length} provider, staff, benchmark, regulator)${gate ? `, + ${GATE_ORGS.length} gate applicant` : ''}`)

  for (const a of AUTHORITIES) {
    await sql`
      INSERT INTO market.consent_authority (
        id, provider, instrument, provider_tenant_id, person_name, role, email,
        channel_established_independently, verified_at, provider_user_id, active
      ) VALUES (
        ${id(`consent_authority:${a.key}`)}, ${a.provider}::register.provider_kind,
        ${a.instrument}::market.instrument_kind, ${id(`tenant:${a.providerOrg}`)},
        ${a.person}, ${a.role}, ${a.email},
        true, ${fromEpoch(-200)}, NULL, true
      )
      ON CONFLICT (id) DO NOTHING
    `
  }
  log(`  tenants: ${AUTHORITIES.length} consent authority (19 §5; provider_user_id is P2's)`)
}
