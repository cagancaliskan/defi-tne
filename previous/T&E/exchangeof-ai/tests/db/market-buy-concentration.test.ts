/* The quarter-concentration rule, read before the Buy sheet draws its button (walk loop 3,
   Round 3; 08 §2.1; lib/queries/market-buyer/eligibility.ts `buyLimitsFor`).

   WHAT THIS PINS, under the market reader the sheet reads the book with:
     · the shared quarter read (`buyerQuarterOf`, which the match calls under its lock) sums every
       buyer's matched units on the instrument rule's key in the quarter of `today`, and this
       buyer's, and counts the slices — a released slice and last quarter's are not counted;
     · a buyer already above 20% of the quarter is `concentrated` (even the smallest slice would be
       refused) and can buy again on the first day of the next quarter; a buyer with no share is not;
     · the list rate the offer's corridor was computed on leaves as a decimal string, and nothing
       else of the basis does (it carries the committed rate).

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as in tests/db/market-browse-nda. */
import { beforeAll, describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'
import type { TenantContext } from '@/lib/auth/session'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeTenant } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'market_buy_concentration'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const TODAY = '2026-10-10'
const IN_QUARTER = '2026-10-05T10:00:00Z'
const LAST_QUARTER = '2026-09-20T10:00:00Z'
const LIST_RATE = '150.0000000000'
const COMMITTED = '97.3100000000'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  elig: typeof import('@/lib/queries/market-buyer/eligibility')
  sql: typeof import('@/lib/queries/market-buyer/sql')
}
let m: Mod

let heavy: string
let none: string
let ruleKey: string
let offer: { id: string; divisible: boolean; unitsAvailable: string; minLot: string | null }

const ctxOf = (tenantId: string) => ({ tenantId }) as TenantContext

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    elig: await import('@/lib/queries/market-buyer/eligibility'),
    sql: await import('@/lib/queries/market-buyer/sql'),
  }

  const seller = (await makeTenant(db, { kybTier: 'T2', name: 'Concentration Seller' })).id
  heavy = (await makeTenant(db, { kybTier: 'T2', name: 'Concentration Buyer (heavy)' })).id
  none = (await makeTenant(db, { kybTier: 'T2', name: 'Concentration Buyer (none)' })).id
  const other = (await makeTenant(db, { kybTier: 'T2', name: 'Concentration Buyer (other)' })).id
  const rule = await makeInstrumentRule(db, { priceMode: 'posted' })
  const listed = await makeListing(db, seller, await makeCommitment(db, seller), rule, { state: 'listed', priceMode: 'posted', divisible: true })
  const sold = await makeListing(db, seller, await makeCommitment(db, seller), rule, { state: 'listed', priceMode: 'posted', divisible: true, units: '5000.000000' })
  const basis = { kind: 'list_rate_equivalent', list_rate: '150', list_rate_currency: 'USD', facts: { listRate: LIST_RATE, committedRate: COMMITTED } }

  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    await tx`UPDATE market.listing SET corridor_reference_basis = ${JSON.stringify(basis)} WHERE id = ${listed}::uuid`
    const slice = (buyer: string, units: string, at: string, released = false) =>
      tx`INSERT INTO market.slice (tenant_id, buyer_tenant_id, listing_id, state, units, reserved_at, matched_at, released_at)
         VALUES (${seller}::uuid, ${buyer}::uuid, ${sold}::uuid, 'matched', ${units}::numeric, ${at}::timestamptz, ${at}::timestamptz,
                 ${released ? at : null}::timestamptz)`
    // This quarter: 60 of 260 units are the heavy buyer's (23%), over five slices.
    await slice(heavy, '60', IN_QUARTER)
    for (let i = 0; i < 4; i++) await slice(other, '50', IN_QUARTER)
    // Not counted: a released slice, and last quarter's (either would pull the share under 20%).
    await slice(other, '1000', IN_QUARTER, true)
    await slice(other, '1000', LAST_QUARTER)
  })

  const [k] = await db.migrator<{ key: string }[]>`
    SELECT concat_ws(':', provider::text, instrument::text, region, data_class) AS key FROM market.instrument_rule WHERE id = ${rule}::uuid`
  ruleKey = k.key
  offer = { id: listed, divisible: true, unitsAvailable: '100.000000', minLot: null }
}, 120_000)

describe('buyerQuarterOf — the one quarter read (the match and the sheet)', () => {
  it('sums the quarter on the rule key: every buyer, this buyer, the slices', async () => {
    const q = await m.sql.asMarketReader((tx) => m.elig.buyerQuarterOf(tx, { ruleKey, tenantId: heavy, today: TODAY }))
    expect({ total: dec(q.quarterUnits).toString(), mine: dec(q.buyerUnits).toString(), slices: q.slices }).toEqual({ total: '260', mine: '60', slices: 5 })
  })
})

describe('buyLimitsFor — said before the press', () => {
  it('a buyer above the cap is concentrated, and can buy again on the first day of the next quarter', async () => {
    const r = await m.elig.buyLimitsFor(ctxOf(heavy), offer, TODAY)
    expect(r.concentrated).toBe(true)
    expect(r.buyAgainOn).toBe('2027-01-01')
  })

  it('a buyer with no share of the quarter is not', async () => {
    const r = await m.elig.buyLimitsFor(ctxOf(none), offer, TODAY)
    expect(r.concentrated).toBe(false)
  })

  it('the list rate the corridor was computed on leaves; the committed rate in the basis does not', async () => {
    const r = await m.elig.buyLimitsFor(ctxOf(none), offer, TODAY)
    expect(r.listRate).toBe(LIST_RATE)
    expect(JSON.stringify(r)).not.toContain('97.31')
  })
})
