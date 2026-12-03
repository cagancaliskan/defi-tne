/* lib/jobs/compliance.ts · the four evidence writes that build jsonb from app values, against a
   real database.

   23 Sep 2026 (the Drizzle parameter sweep): four inserts built their jsonb evidence as
   `jsonb_build_object('key', ${value})` with the value UNCAST. `jsonb_build_object` is
   variadic over "any", and Drizzle's postgres-js driver sends every template parameter without
   a type (postgres.js `unsafe`, extended protocol, OID 0) — so Postgres 17 cannot resolve the
   parameter and refuses with 42P18 "could not determine data type of parameter $n" (a string
   and a JS number both fail; reproduced on this stack). Three branches therefore threw the
   whole job the first time their condition held, and a fourth survived by accident:

     · sanctions_delta   a sanctions HIT → the settlement halt's evidence (sanctions_screen_id)
                         — threw; now past the cast, it stops at the NEXT defect (debt #36);
     · tm_rules TM7      a red screening rejection in the last day → the alert's listing_id — threw;
     · concentration     any match in the quarter → the buyer snapshot's tenantId/instrument — threw;
     · tm_rules TM1      three amber listings inside seven days → the alert's listings_7d — worked
                         only because lib/db/client.ts maps bigint to a BigInt, which postgres.js
                         DOES type (int8); a plain number would have thrown. Cast so it no longer
                         depends on that.

   No test ran these branches (tests/db/compliance.test.ts covers the job kinds only), and the
   seed writes its own halts and alerts with postgres.js, which types its parameters — so the
   demo never met the crash. The fix is the house style the manual halt already uses
   (lib/actions/compliance/sanctions.ts:50): an explicit `::text` / `::bigint` on each value.

   ROUND 4 · PART 2 (debt register #18). `tm_rules` now scans TM3, TM4, TM5, TM6, TM8 and TM9 as
   well (08 §5; thresholds content/facts.ts `tm.*`). Each rule below has one case that fires and one
   that must not, on its own organisations (the job scans the whole clone, so every assertion is
   about named subjects), plus the dedupe: one open alert per subject, and a disposed alert is not
   raised again on the same evidence. tests/db/compliance-tm-seed.test.ts runs the scans over the
   demo seed and expects no alert the seed did not write itself.

   The jobs run as they do in production — `asComplianceJob`, the mocked sanctions adapter —
   on a template clone. The application modules read DATABASE_URL at import, so the clone's
   URLs are installed before they are imported (dynamic imports in beforeAll). */
import { beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'compliancejobs'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
  jobs: typeof import('@/lib/jobs/compliance')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
    jobs: await import('@/lib/jobs/compliance'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
  await m.adapters.adapters()
})

describe('sanctions_delta — a hit pages an analyst and halts nothing', () => {
  /* Debt #36 is closed (SECURITY-R1 SEC-008, 0906). The job used to try to open a venue-wide
     `ops.halt(scope = 'settlement_run')` with `halted_by` null, which the NOT NULL column
     refused (23502), so the job failed whenever a hit arrived. A nightly job acts as no person,
     and a vendor hit is not yet a finding: the job now records the hit and pages the analyst
     (`sanctions_hit`, subject `sanctions_screen:<id>`, no organisation named in the alert). The
     seller halt is opened by the analyst's disposition (lib/actions/compliance/sanctions.ts),
     for that organisation only — tests/db/compliance-perimeter.test.ts §1. */
  it('the hit is recorded, one `sanctions_hit` alert names the screen, and no halt is opened', async () => {
    // `SANCTIONED…` is the mock adapter's hit trigger (adapters/mock/sanctions.ts).
    const sanctioned = await makeTenant(db, { name: 'SANCTIONED HOLDINGS LLC', jurisdiction: 'RU' })

    const summary = await m.jobs.sanctionsDelta()
    expect(summary.detail.hits).toBeGreaterThanOrEqual(1)

    const screens = await db.migrator<{ id: string }[]>`
      SELECT id::text FROM compliance.sanctions_screen WHERE tenant_id = ${sanctioned.id} AND result = 'hit'`
    expect(screens).toHaveLength(1)

    const alerts = await db.migrator<{ title: string; body: string }[]>`
      SELECT title, body FROM ops.internal_alert WHERE subject_ref = ${`sanctions_screen:${screens[0].id}`}`
    expect(alerts.map((a) => a.title)).toEqual(['sanctions_hit'])
    expect(alerts[0].body).not.toContain('SANCTIONED HOLDINGS')

    const halts = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.halt WHERE (scope_ref = ${sanctioned.id} OR scope IN ('settlement_run', 'all')) AND restored_at IS NULL`
    expect(halts[0].n, 'the job opens no halt — the analyst’s disposition does').toBe(0)
  })
})

describe('tm_rules — TM1 and TM7 alerts carry their evidence', () => {
  let seller: TenantRow

  beforeAll(async () => {
    seller = await makeTenant(db, { kybTier: 'T2' })
    const ruleId = await makeInstrumentRule(db)
    const commitmentId = await makeCommitment(db, seller.id)
    // TM1 · structuring: three amber listings inside seven days (intake_at defaults to ops.now()).
    for (let i = 0; i < 3; i++) await makeListing(db, seller.id, commitmentId, ruleId, { screenBand: 'amber' })
  })

  it('TM1: three amber listings in seven days → one alert, listings_7d as a JSON number', async () => {
    await m.jobs.tmRules()
    const alerts = await db.migrator<{ evidence: Record<string, unknown> }[]>`
      SELECT evidence FROM compliance.tm_alert WHERE rule = 'TM1' AND subject_tenant_id = ${seller.id}`
    expect(alerts).toHaveLength(1)
    expect(alerts[0].evidence).toEqual({ listings_7d: 3 })
  })

  it('TM7: a red rejection in the last day → one alert naming the listing, and a second run adds none', async () => {
    const owner = await makeTenant(db, { kybTier: 'T2' })
    const ruleId = await makeInstrumentRule(db)
    const commitmentId = await makeCommitment(db, owner.id)
    const listingId = await makeListing(db, owner.id, commitmentId, ruleId, { state: 'rejected', screenBand: 'red' })
    await db.migrator`UPDATE market.listing SET exited_at = ${EPOCH}::timestamptz - interval '1 hour', exit_reason = 'screen_red' WHERE id = ${listingId}`

    await m.jobs.tmRules()
    const first = await db.migrator<{ evidence: Record<string, unknown> }[]>`
      SELECT evidence FROM compliance.tm_alert WHERE rule = 'TM7' AND subject_tenant_id = ${owner.id}`
    expect(first).toHaveLength(1)
    expect(first[0].evidence).toEqual({ listing_id: listingId })

    // The job's own dedupe reads `evidence->>'listing_id'` — the text key it just wrote.
    await m.jobs.tmRules()
    const again = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.tm_alert WHERE rule = 'TM7' AND subject_tenant_id = ${owner.id}`
    expect(again[0].n).toBe(1)
  })
})

describe('concentration — the buyer/instrument snapshot names its subject in detail', () => {
  it('a match in the quarter → a buyer_instrument_quarter row whose detail carries tenantId and instrument as text', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const ruleId = await makeInstrumentRule(db)
    const commitmentId = await makeCommitment(db, seller.id)
    const listingId = await makeListing(db, seller.id, commitmentId, ruleId, { state: 'listed' })
    const sliceId = await makeSlice(db, listingId, seller.id, buyer.id)
    await db.migrator`
      INSERT INTO market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency, price_mode, ubo_overlap, corridor_snapshot, matched_at)
      VALUES (${seller.id}, ${buyer.id}, ${listingId}, ${sliceId}, '100.0000000000', 'USD', 'desk', false, '{}'::jsonb, ${EPOCH})`

    await m.jobs.concentrationSnapshot()
    const rows = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM compliance.concentration_snapshot WHERE scope = 'buyer_instrument_quarter' AND subject_ref = ${`${buyer.id}:azure_ptu`}`
    expect(rows).toHaveLength(1)
    expect(rows[0].detail).toEqual({ tenantId: buyer.id, instrument: 'azure_ptu' })
  })
})

// ── Round 4 · Part 2 (debt register #18): the TM scans, one fires and one must not, per rule ──

type Alert = { rule: string; evidence: Record<string, unknown>; disposition: string | null }

async function alertsOf(tenantId: string, rule?: string): Promise<Alert[]> {
  return db.migrator<Alert[]>`
    SELECT rule::text AS rule, evidence, disposition FROM compliance.tm_alert
     WHERE subject_tenant_id = ${tenantId} AND (${rule ?? null}::text IS NULL OR rule::text = ${rule ?? null}::text)
     ORDER BY opened_at, id`
}

/** A seller with one listing on a fresh rule and commitment. */
async function sellerWithListing(over: Parameters<typeof makeListing>[4] = {}): Promise<{ seller: TenantRow; listing: string; commitment: string }> {
  const seller = await makeTenant(db, { kybTier: 'T2' })
  const ruleId = await makeInstrumentRule(db)
  const commitment = await makeCommitment(db, seller.id)
  const listing = await makeListing(db, seller.id, commitment, ruleId, over)
  return { seller, listing, commitment }
}

/** One matched trade: a slice of `units` on `listing` to `buyer`, at `price` USD. */
async function trade(listing: string, seller: string, buyer: string, units: string, price: string): Promise<string> {
  const slice = await makeSlice(db, listing, seller, buyer, { units })
  await db.migrator`
    INSERT INTO market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency, price_mode, ubo_overlap, corridor_snapshot, matched_at)
    VALUES (${seller}, ${buyer}, ${listing}, ${slice}, ${price}, 'USD', 'desk', false, '{}'::jsonb, ${EPOCH}::timestamptz - interval '2 days')`
  return slice
}

async function payoutAccount(tenantId: string, ref: string, country: string, addedDaysAgo: number): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, active)
    VALUES (${tenantId}, ${ref}, 'Holder', ${country}, ${EPOCH}::timestamptz - make_interval(days => ${addedDaysAgo}::int), true)
    RETURNING id::text AS id`
  return row.id
}

describe('TM3 · new-entity velocity (08 §5)', () => {
  it('fires on a young entity’s listing over $50k, and not on the same listing by an entity older than 90 days', async () => {
    const young = await sellerWithListing({ units: '1000.000000' }) // 1,000 × $120 = $120,000
    const old = await sellerWithListing({ units: '1000.000000' })
    await db.migrator`UPDATE core.tenant SET created_at = ${EPOCH}::timestamptz - interval '400 days' WHERE id = ${old.seller.id}`
    await m.jobs.tmRules()
    const fired = await alertsOf(young.seller.id, 'TM3')
    expect(fired).toHaveLength(1)
    expect(fired[0].evidence).toMatchObject({ reason: 'new_entity_large_listing', listing_id: young.listing, key: young.listing, source: '08 §5 TM3' })
    expect(await alertsOf(old.seller.id, 'TM3')).toHaveLength(0)
  })

  it('fires on a first listing priced above 3× its verified commitment’s rate, and not at 2.5×', async () => {
    const over = await sellerWithListing()
    const under = await sellerWithListing()
    await db.migrator`UPDATE market.listing SET committed_rate = '400.0000000000' WHERE id = ${over.listing}`
    await db.migrator`UPDATE market.listing SET committed_rate = '300.0000000000' WHERE id = ${under.listing}`
    await m.jobs.tmRules()
    const fired = await alertsOf(over.seller.id, 'TM3')
    expect(fired.map((a) => a.evidence.reason)).toEqual(['first_listing_over_attested_rate'])
    expect(fired[0].evidence).toMatchObject({ listed_rate: '400.0000000000', attested_rate: '120.0000000000' })
    expect(await alertsOf(under.seller.id, 'TM3')).toHaveLength(0)
  })
})

describe('TM4 · payout mismatch (08 §5)', () => {
  it('fires when payout accounts span two bank countries inside 90 days, and not when they share one', async () => {
    const spans = await makeTenant(db, { kybTier: 'T2' })
    await payoutAccount(spans.id, `acct-${spans.slug}-1`, 'TR', 200)
    await payoutAccount(spans.id, `acct-${spans.slug}-2`, 'US', 10)
    const same = await makeTenant(db, { kybTier: 'T2' })
    await payoutAccount(same.id, `acct-${same.slug}-1`, 'US', 200)
    await payoutAccount(same.id, `acct-${same.slug}-2`, 'US', 10)
    await m.jobs.tmRules()
    const fired = await alertsOf(spans.id, 'TM4')
    expect(fired).toHaveLength(1)
    expect(fired[0].evidence).toMatchObject({ reason: 'payout_jurisdictions', countries: 'TR,US' })
    expect(await alertsOf(same.id, 'TM4')).toHaveLength(0)
  })

  it('fires on an account changed within 30 days of a $25k settlement, and not near a small one', async () => {
    const make = async (amount: string) => {
      const { seller, listing } = await sellerWithListing({ state: 'listed' })
      const buyer = await makeTenant(db, { kybTier: 'T1' })
      const slice = await trade(listing, seller.id, buyer.id, '100.000000', '100.0000000000')
      await payoutAccount(seller.id, `acct-${seller.slug}-old`, 'US', 300)
      const changed = await payoutAccount(seller.id, `acct-${seller.slug}-new`, 'US', 3)
      await db.migrator`
        INSERT INTO market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency, payer_tenant_id, payee_tenant_id, funds_collected_at)
        VALUES (${seller.id}, ${buyer.id}, ${listing}, ${slice}, ${amount}, 'USD', ${buyer.id}, ${seller.id}, ${EPOCH}::timestamptz - interval '5 days')`
      return { seller, changed }
    }
    const large = await make('30000.000000')
    const small = await make('2000.000000')
    await m.jobs.tmRules()
    const fired = await alertsOf(large.seller.id, 'TM4')
    expect(fired).toHaveLength(1)
    expect(fired[0].evidence).toMatchObject({ reason: 'payout_change_near_large_settlement', account_id: large.changed })
    expect(await alertsOf(small.seller.id, 'TM4')).toHaveLength(0)
  })
})

describe('TM5 · counterparty concentration (08 §5; one buyer > 70 % of a seller’s 30-day volume)', () => {
  let concentrated: TenantRow
  let bigBuyer: TenantRow

  it('fires when one buyer holds over 70 % of four trades, and not on two trades with one buyer (under the floor)', async () => {
    const a = await sellerWithListing({ state: 'listed', units: '1000.000000', divisible: true })
    concentrated = a.seller
    bigBuyer = await makeTenant(db, { kybTier: 'T1' })
    const small = await makeTenant(db, { kybTier: 'T1' })
    for (let i = 0; i < 3; i++) await trade(a.listing, a.seller.id, bigBuyer.id, '100.000000', '100.0000000000')
    await trade(a.listing, a.seller.id, small.id, '100.000000', '20.0000000000')

    const b = await sellerWithListing({ state: 'listed', units: '1000.000000', divisible: true })
    const only = await makeTenant(db, { kybTier: 'T1' })
    for (let i = 0; i < 2; i++) await trade(b.listing, b.seller.id, only.id, '100.000000', '100.0000000000')

    await m.jobs.tmRules()
    const fired = await alertsOf(a.seller.id, 'TM5')
    expect(fired).toHaveLength(1)
    expect(fired[0].evidence).toMatchObject({ reason: 'buyer_concentration', buyer_tenant_id: bigBuyer.id, currency: 'USD', share: '0.9375', trades: 4 })
    expect(await alertsOf(b.seller.id, 'TM5')).toHaveLength(0)
  })

  it('one open alert per subject, and a disposed alert is not raised again on the same buyer inside the window', async () => {
    await m.jobs.tmRules()
    expect(await alertsOf(concentrated.id, 'TM5')).toHaveLength(1)
    await db.migrator`UPDATE compliance.tm_alert SET disposition = 'false_positive', disposed_at = ${EPOCH} WHERE subject_tenant_id = ${concentrated.id} AND rule = 'TM5'`
    await m.jobs.tmRules()
    const after = await alertsOf(concentrated.id, 'TM5')
    expect(after).toHaveLength(1)
    expect(after[0].disposition).toBe('false_positive')
  })
})

describe('TM6 · chargeback-linked supply (08 §5)', () => {
  it('fires when a live listing’s attestation fails after passing, and not when it keeps passing', async () => {
    const regressed = await sellerWithListing({ state: 'listed' })
    const steady = await sellerWithListing({ state: 'listed' })
    for (const [listing, last] of [[regressed.listing, 'fail'], [steady.listing, 'ok']] as const) {
      await db.migrator`INSERT INTO market.attestation_poll (listing_id, polled_at, strength, result) VALUES (${listing}, ${EPOCH}::timestamptz - interval '2 days', 'strong', 'ok')`
      await db.migrator`INSERT INTO market.attestation_poll (listing_id, polled_at, strength, result) VALUES (${listing}, ${EPOCH}::timestamptz - interval '1 hour', 'strong', ${last})`
    }
    await m.jobs.tmRules()
    const fired = await alertsOf(regressed.seller.id, 'TM6')
    expect(fired).toHaveLength(1)
    expect(fired[0].evidence).toMatchObject({ reason: 'attestation_regressed', listing_id: regressed.listing })
    expect(await alertsOf(steady.seller.id, 'TM6')).toHaveLength(0)
  })

  it('fires on a declared dispute or provider notice on a live listing, and not on a clean declaration', async () => {
    const disputed = await sellerWithListing({ state: 'listed' })
    const clean = await sellerWithListing({ state: 'listed' })
    const signer = await makeUser(db)
    for (const [w, noDispute] of [[disputed, false], [clean, true]] as const) {
      await db.migrator`
        INSERT INTO compliance.provenance_declaration (tenant_id, listing_id, signed_by, retain_until, no_dispute)
        VALUES (${w.seller.id}, ${w.listing}, ${signer}, '2034-09-14', ${noDispute})`
    }
    await m.jobs.tmRules()
    expect((await alertsOf(disputed.seller.id, 'TM6')).map((a) => a.evidence.reason)).toEqual(['dispute_declared'])
    expect(await alertsOf(clean.seller.id, 'TM6')).toHaveLength(0)
  })
})

describe('TM8 · sanctions near-miss cluster (08 §5)', () => {
  it('fires on near misses on two connected parties, and not on one party screened twice', async () => {
    const cluster = await makeTenant(db, { kybTier: 'T1' })
    const repeat = await makeTenant(db, { kybTier: 'T1' })
    const near = (tenant: string, type: string, ref: string) => db.migrator`
      INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result, score, screened_at, delta_run)
      VALUES (${tenant}, ${type}, ${ref}, ARRAY['OFAC']::compliance.sanctions_list[], 'near_miss', 0.8000, ${EPOCH}::timestamptz - interval '3 days', true)`
    await near(cluster.id, 'org', cluster.id)
    await near(cluster.id, 'ubo', `ubo-${cluster.slug}`)
    await near(repeat.id, 'org', repeat.id)
    await near(repeat.id, 'org', repeat.id)
    await m.jobs.tmRules()
    const fired = await alertsOf(cluster.id, 'TM8')
    expect(fired).toHaveLength(1)
    expect(fired[0].evidence).toMatchObject({ reason: 'near_miss_cluster', parties: 2 })
    expect(await alertsOf(repeat.id, 'TM8')).toHaveLength(0)
  })
})

describe('TM9 · identity reuse (08 §5; the person hash on three or more accounts)', () => {
  async function personal(hash: string): Promise<TenantRow> {
    const t = await makeTenant(db, { kybTier: 'T1', jurisdiction: 'TR' })
    await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
    await db.migrator`INSERT INTO core.personal_identity (tenant_id, legal_name, residence, person_hash) VALUES (${t.id}, 'Deniz Kaya', 'TR', ${hash})`
    return t
  }

  it('fires on each of three accounts holding one person hash, and not on two', async () => {
    const reused = await Promise.all([1, 2, 3].map(() => personal('a'.repeat(64))))
    const pair = await Promise.all([1, 2].map(() => personal('b'.repeat(64))))
    await m.jobs.tmRules()
    for (const t of reused) {
      const fired = await alertsOf(t.id, 'TM9')
      expect(fired, t.slug).toHaveLength(1)
      expect(fired[0].evidence).toMatchObject({ reason: 'identity_reuse', accounts: 3, key: `person:${'a'.repeat(16)}` })
      expect(JSON.stringify(fired[0].evidence), 'never the whole hash, never a name').not.toMatch(/a{17}|Deniz/)
    }
    for (const t of pair) expect(await alertsOf(t.id, 'TM9')).toHaveLength(0)
  })
})

describe('TM1 and TM7 — the negatives', () => {
  it('two amber listings in seven days raise no TM1; a red rejection older than a day raises no TM7', async () => {
    const two = await makeTenant(db, { kybTier: 'T2' })
    const ruleId = await makeInstrumentRule(db)
    const commitmentId = await makeCommitment(db, two.id)
    for (let i = 0; i < 2; i++) await makeListing(db, two.id, commitmentId, ruleId, { screenBand: 'amber' })
    const stale = await sellerWithListing({ state: 'rejected', screenBand: 'red' })
    await db.migrator`UPDATE market.listing SET exited_at = ${EPOCH}::timestamptz - interval '3 days', exit_reason = 'screen_red' WHERE id = ${stale.listing}`
    await m.jobs.tmRules()
    expect(await alertsOf(two.id, 'TM1')).toHaveLength(0)
    expect(await alertsOf(stale.seller.id, 'TM7')).toHaveLength(0)
  })
})

describe('debt register #37 — a job whose read fails throws, so `job_run` records it failed', () => {
  it('tm_rules rejects when its first read cannot run, instead of reporting a run that did nothing', async () => {
    await db.admin.unsafe('ALTER TABLE market.listing RENAME COLUMN screen_band TO screen_band_gone')
    try {
      await expect(m.jobs.tmRules()).rejects.toThrow()
    } finally {
      await db.admin.unsafe('ALTER TABLE market.listing RENAME COLUMN screen_band_gone TO screen_band')
    }
  })
})
