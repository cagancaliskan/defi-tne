/* The gate seed leaves room in the epoch's azure_ptu quarter for the journeys' two buys (Round 4 ·
   Part 1 · Wave 2, lane C2; db/seed/transfers.ts "THE EPOCH'S QUARTER").

   THE FAILURE IT HOLDS. provider.spec ("the azure authority refuses a request in writing") lists
   one unit as Northwind's Trader and buys it as Anadolu Enerji's Buyer; the Buy sheet drew the
   `buyer_concentration` sentence instead of its form (`[data-buy=<listing>]` never appeared). The
   rule was right: from the fifth unreleased slice of an instrument's calendar quarter
   (BUYER_CAP_MIN_SLICES) no buyer may hold more than 20% of it, and Anadolu Enerji holds 100 units
   (northwind-pending). The seed was wrong: the gate's gate-pack exhibit matched on day −12, a third
   slice in the epoch's quarter beside the demo's two, so market-happy's offer A was the fourth and
   provider's buy the fifth. gate-pack now matches in the quarter before, like intra-group.

   WHAT THIS PINS, on a clone seeded `gate` exactly as the e2e reset seeds it (the demo clock at
   CLOCK_EPOCH, a child process like tests/perimeter/seed-idempotent.ts — lib/db/client caches its
   pools per process):
     · the epoch's azure_ptu quarter holds the demo's two slices, 100 units of them Anadolu
       Enerji's; S30's proof pack (gate-pack) is still there, settled, in the quarter before;
     · Anadolu Enerji's Buy sheet is drawn (`buyLimitsFor` — the sheet's own read and arithmetic)
       for market-happy's one-unit offer A and then, with A matched, for provider's one-unit offer;
     · the rule is unchanged: a third buy of hers in the same quarter is refused, and had the seed
       kept a third slice there, provider's buy would have been (the failure above). */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { buyerConcentration } from '@/domain/concentration'
import { dec } from '@/domain/decimal'
import type { TenantContext } from '@/lib/auth/session'
import { id } from '../../db/seed/ids'
import { epoch } from '../../db/seed/scenario'
import { superuserUrl, withDatabase } from '../../lib/db/migrate'
import { testDatabase } from '../helpers/db'

const db = testDatabase('gate_quarter_buy')

const ANADOLU = id('tenant:anadolu-enerji')
const NORTHWIND = id('tenant:northwind')
const RULE = id('instrument_rule:azure_ptu')
const GATE_PACK = id('listing:transfers:gate-pack')

type Mod = {
  elig: typeof import('@/lib/queries/market-buyer/eligibility')
  sql: typeof import('@/lib/queries/market-buyer/sql')
}
let m: Mod
let today: string
let quarterStart: string
let ruleKey: string
/** A Northwind azure_ptu listing: `buyLimitsFor` reads the rule key off it; the offer's units are
 *  the journeys' (one indivisible unit, listed through Sell — e2e/fixtures/wizard.ts). */
let northwindListing: string

const anadolu = { tenantId: ANADOLU } as TenantContext
const oneUnit = () => ({ id: northwindListing, divisible: false, unitsAvailable: '1.000000', minLot: null })

/** A matched one-unit slice for Anadolu Enerji at the epoch — what a journey's lift leaves. */
async function liftOneUnit(): Promise<void> {
  const at = epoch().toISOString()
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    await tx`INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units, reserved_at, matched_at)
             VALUES (${NORTHWIND}::uuid, ${ANADOLU}::uuid, ${northwindListing}::uuid, 'matched', 1, ${at}::timestamptz, ${at}::timestamptz)`
  })
}

beforeAll(async () => {
  const on = (name: string) => (process.env[name] ? { [name]: withDatabase(process.env[name] as string, db.name) } : {})
  const clone = {
    ...on('DATABASE_URL'),
    ...on('DATABASE_MIGRATOR_URL'),
    ...on('DATABASE_AUTH_URL'),
    DATABASE_SUPERUSER_URL: withDatabase(superuserUrl(), db.name),
  }
  // The e2e reset's seed (e2e/fixtures/db.ts → scripts/db-reset.ts): `gate`, on the demo clock.
  execFileSync('pnpm', ['exec', 'tsx', join('scripts', 'seed.ts'), '--scenario=gate'], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 600_000,
    env: { ...process.env, ...clone, SEED_SCENARIO: 'gate', MOCK_CLOCK: '1', CLOCK_EPOCH: epoch().toISOString() },
  })
  Object.assign(process.env, clone)
  m = {
    elig: await import('@/lib/queries/market-buyer/eligibility'),
    sql: await import('@/lib/queries/market-buyer/sql'),
  }

  today = epoch().toISOString().slice(0, 10)
  const [q] = await db.migrator<{ start: string; key: string; listing: string }[]>`
    SELECT to_char(date_trunc('quarter', ${today}::date), 'YYYY-MM-DD') AS start,
           (SELECT concat_ws(':', provider::text, instrument::text, region, data_class) FROM market.instrument_rule WHERE id = ${RULE}::uuid) AS key,
           (SELECT l.id::text FROM market.listing l WHERE l.instrument_rule_id = ${RULE}::uuid AND l.tenant_id = ${NORTHWIND}::uuid ORDER BY l.id LIMIT 1) AS listing`
  quarterStart = q.start
  ruleKey = q.key
  northwindListing = q.listing
  expect(northwindListing, 'the gate seed lists Northwind azure_ptu').toBeTruthy()
}, 600_000)

describe('the gate seed and the epoch\'s azure_ptu quarter', () => {
  it('holds the demo\'s two slices, 100 units of them Anadolu Enerji\'s', async () => {
    const q = await m.sql.asMarketReader((tx) => m.elig.buyerQuarterOf(tx, { ruleKey, tenantId: ANADOLU, today }))
    expect({ slices: q.slices, total: dec(q.quarterUnits).toString(), mine: dec(q.buyerUnits).toString() }).toEqual({ slices: 2, total: '200', mine: '100' })
  })

  it('keeps S30\'s proof pack: gate-pack settled, its pack written, matched in the quarter before', async () => {
    const [p] = await db.migrator<{ state: string; packs: number; matched: string }[]>`
      SELECT s.state::text AS state, (SELECT count(*)::int FROM market.evidence_pack e WHERE e.slice_id = s.id) AS packs,
             to_char(s.matched_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS matched
        FROM market.slice s WHERE s.listing_id = ${GATE_PACK}::uuid`
    expect(p.state).toBe('settled')
    expect(p.packs).toBe(1)
    expect(p.matched < quarterStart, `gate-pack matched ${p.matched}, before ${quarterStart}`).toBe(true)
  })
})

describe('Anadolu Enerji\'s Buy sheet between two resets (market-happy, then provider)', () => {
  it('is drawn for market-happy\'s offer A, then — A matched — for provider\'s offer; a third buy meets the rule', async () => {
    // market-happy.spec "Buy offer A": the third slice of the quarter.
    expect((await m.elig.buyLimitsFor(anadolu, oneUnit(), today)).concentrated, 'offer A').toBe(false)
    await liftOneUnit()
    // provider.spec "the azure authority refuses a request in writing": the fourth — below the fifth.
    expect((await m.elig.buyLimitsFor(anadolu, oneUnit(), today)).concentrated, 'provider\'s offer').toBe(false)
    await liftOneUnit()
    // The rule is unchanged: a fifth slice at 102 of 302 units (34%) is above the 20% cap.
    const third = await m.elig.buyLimitsFor(anadolu, oneUnit(), today)
    expect(third.concentrated, 'a third buy in the quarter').toBe(true)
    expect(third.buyAgainOn > today).toBe(true)
  })

  it('had the gate seed kept a third slice in the quarter (gate-pack on day −12), provider\'s buy would be refused', () => {
    // The seed's three (gate-pack, northwind-pending, try-match) and market-happy's offer A.
    expect(buyerConcentration('azure_ptu', { quarterUnits: '301', buyerUnits: '101', slices: 4 }, '1').refuses).toBe(true)
  })
})
