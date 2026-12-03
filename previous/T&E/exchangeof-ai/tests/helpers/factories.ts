/* Fixtures for tests/db. Deliberately minimal and explicit: each factory writes the
   smallest row the constraints will accept, and takes overrides for the column under test.
   They run on the app_migrator connection (which has the `migrator_all` policy from 0013),
   because a test about a CHECK should not also be a test about RLS. */
import type { TestDb } from './db'

let n = 0
const uniq = () => `${Date.now().toString(36)}${(++n).toString(36)}`

export interface TenantRow {
  id: string
  slug: string
}

export async function makeTenant(
  db: TestDb,
  over: Partial<{
    orgType: 'customer' | 'provider' | 'te_staff' | 'benchmark_admin' | 'regulator_readonly'
    kybTier: 'T0' | 'T1' | 'T2' | 'T3'
    jurisdiction: string
    taxResidency: string
    name: string
  }> = {},
): Promise<TenantRow> {
  const slug = `t-${uniq()}`
  const orgType = over.orgType ?? 'customer'
  const [row] = await db.migrator<TenantRow[]>`
    WITH org AS (
      INSERT INTO auth.organization (name, slug) VALUES (${over.name ?? slug}, ${slug}) RETURNING id
    )
    INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address)
    SELECT org.id, ${slug}, ${over.name ?? slug}, ${orgType}::core.org_type,
           ${over.kybTier ?? 'T0'}::core.kyb_tier, ${over.jurisdiction ?? 'US'}, ${over.taxResidency ?? 'US'},
           '{"line1":"1 Test Way","city":"Testville"}'::jsonb
      FROM org
    RETURNING id, slug
  `
  return row
}

export async function makeUser(db: TestDb, over: Partial<{ email: string; name: string; status: string }> = {}): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO auth."user" (name, email, status)
    VALUES (${over.name ?? 'Test Person'}, ${over.email ?? `u-${uniq()}@example.com`}, ${over.status ?? 'active'})
    RETURNING id
  `
  return row.id
}

export async function addMember(db: TestDb, orgId: string, userId: string, role = 'owner'): Promise<void> {
  await db.migrator`INSERT INTO auth.member (organization_id, user_id, role) VALUES (${orgId}, ${userId}, ${role})`
}

export async function makeDocument(db: TestDb, tenantId: string | null, kind = 'evidence'): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO core.document (tenant_id, kind, storage_key, sha256, mime, byte_size)
    VALUES (${tenantId}, ${kind}, ${`blob/${uniq()}`}, ${'a'.repeat(64)}, 'application/pdf', 1024)
    RETURNING id
  `
  return row.id
}

export async function makeCommitment(
  db: TestDb,
  tenantId: string,
  over: Partial<{ promotional: boolean; verified: boolean; endsOn: string; startsOn: string; amount: string; provider: string }> = {},
): Promise<string> {
  const docId = over.verified === false ? null : await makeDocument(db, tenantId, 'commitment_contract')
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.commitment (
      tenant_id, provider, kind, label, amount, currency, starts_on, ends_on,
      promotional, source_document_id, data_quality, verified_by, verified_at,
      committed_rate, committed_rate_unit, committed_rate_currency
    ) VALUES (
      ${tenantId}, ${(over.provider ?? 'azure_foundry') as string}::register.provider_kind, 'reserved_throughput',
      'Test commitment', ${over.amount ?? '1000000.000000'}, 'USD',
      ${over.startsOn ?? '2026-01-01'}, ${over.endsOn ?? '2027-12-31'},
      ${over.promotional ?? false}, ${docId},
      ${over.verified === false ? 'unverified' : 'verified'}::register.verification_state,
      ${over.verified === false ? null : await makeUser(db)},
      ${over.verified === false ? null : new Date('2026-09-01T00:00:00Z')},
      '120.0000000000', 'per_ptu_month', 'USD'
    ) RETURNING id
  `
  return row.id
}

export async function makeInstrumentRule(
  db: TestDb,
  over: Partial<{ refusedInWriting: boolean; priceMode: string; depth: string; buyerGuarantee: boolean; consentCycleP50: number | null; instrument: string }> = {},
): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.instrument_rule (
      provider, instrument, region, data_class, price_mode, integration_depth,
      consent_status, refused_in_writing, unit, buyer_guarantee, consent_cycle_days_p50, effective_from
    ) VALUES (
      'azure_foundry', ${(over.instrument ?? 'azure_ptu') as string}::market.instrument_kind,
      ${`region-${uniq()}`}, 'D2',
      ${(over.priceMode ?? 'desk') as string}::market.price_mode,
      ${(over.depth ?? 'consented') as string}::market.integration_depth,
      'obtainable', ${over.refusedInWriting ?? false}, 'PTU-month',
      ${over.buyerGuarantee ?? false}, ${over.consentCycleP50 ?? null}, '2026-01-01T00:00:00Z'
    ) RETURNING id
  `
  return row.id
}

export async function makeListing(
  db: TestDb,
  tenantId: string,
  commitmentId: string,
  ruleId: string,
  over: Partial<{
    state: string
    units: string
    settlementCurrency: string
    jurisdictionPair: string
    book: string
    divisible: boolean
    corridorFloor: string | null
    corridorCeiling: string | null
    corridorStatus: string | null
    screenBand: string | null
    transferBy: string | null
    expiresOn: string
    kybTier: string
    priceMode: string
  }> = {},
): Promise<string> {
  const units = over.units ?? '100.000000'
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.listing (
      tenant_id, commitment_id, instrument_rule_id, state, units, units_available, unit,
      divisible, price_mode_at_listing, economic_structure, committed_rate, committed_rate_currency,
      expires_on, transfer_by, seller_kyb_tier, settlement_currency, jurisdiction_pair, book,
      corridor_floor, corridor_ceiling, corridor_status, screen_band
    ) VALUES (
      ${tenantId}, ${commitmentId}, ${ruleId}, ${(over.state ?? 'intake') as string}::market.listing_state,
      ${units}, ${units}, 'PTU-month', ${over.divisible ?? false},
      ${(over.priceMode ?? (over.divisible ? 'rfq' : 'desk')) as string}::market.price_mode, 'prepaid',
      '120.0000000000', ${over.settlementCurrency ?? 'USD'},
      ${over.expiresOn ?? '2027-06-30'}, ${over.transferBy ?? '2027-03-31'},
      ${over.kybTier ?? 'T2'}::core.kyb_tier,
      ${over.settlementCurrency ?? 'USD'}, ${over.jurisdictionPair ?? 'US-US'},
      ${(over.book ?? 'usd_cross_border') as string}::market.book,
      ${over.corridorFloor ?? '10.0000000000'}, ${over.corridorCeiling ?? '120.0000000000'},
      ${(over.corridorStatus ?? 'open') as string}::market.corridor_status,
      ${(over.screenBand ?? 'green') as string}::market.screen_band
    ) RETURNING id
  `
  return row.id
}

export async function makeSlice(
  db: TestDb,
  listingId: string,
  sellerTenantId: string,
  buyerTenantId: string,
  over: Partial<{ state: string; units: string }> = {},
): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units)
    VALUES (${sellerTenantId}, ${buyerTenantId}, ${listingId},
            ${(over.state ?? 'matched') as string}::market.slice_state, ${over.units ?? '100.000000'})
    RETURNING id
  `
  return row.id
}

export async function makeLedgerAccount(db: TestDb, tenantId: string, type: string, currency = 'USD'): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO ledger.account (tenant_id, currency, account_type)
    VALUES (${tenantId}, ${currency}, ${type}::ledger.account_type)
    RETURNING id
  `
  return row.id
}

/** There is exactly one te_staff org and one benchmark_admin org per database (0004's
 *  partial unique indexes), so tests share them rather than creating a second. */
export async function singletonTenant(db: TestDb, orgType: 'te_staff' | 'benchmark_admin'): Promise<TenantRow> {
  const existing = await db.migrator<TenantRow[]>`SELECT id, slug FROM core.tenant WHERE org_type = ${orgType}::core.org_type LIMIT 1`
  if (existing.length) return existing[0]
  return makeTenant(db, { orgType })
}
