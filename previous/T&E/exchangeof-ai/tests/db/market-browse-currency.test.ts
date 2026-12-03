/* SECURITY-R2 SEC2-011 (SEC-010's residual) — the Buy sheet prints the billing, the buyer fee and
   the all-in in ONE currency, the settlement currency, and the all-in it prints is the one the
   match records (lib/queries/market-buyer/browse.ts; core/match.ts).

   THE DEFECT. `listBrowse` fed the committed rate — held in the COMMITMENT's currency — straight
   into the fee maths and returned the raw billing, and the sheet printed both under the
   settlement currency: a TRY-book take-or-pay offer over a USD $120 commitment said "Provider
   billing TRY 120.00" where the match records about TRY 4,800.00. `maxTotal` binds only the ask,
   so nothing corrected it before the binding act.

   WHAT THIS PINS, through the wrapper the workspace reads the book under (`asMarketReader`):
     · no dated USD/TRY row yet: the three figures are null (an em dash), never a mixed number;
     · with the row: the billing is the committed rate × the rate, and the all-in equals the
       match's `effective_all_in_per_unit` to ten places, for the same lift;
     · a same-currency row is byte-identical to the unconverted maths.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as tests/db/market-browse-nda.test.ts. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { dec } from '@/domain/decimal'
import { effectiveAllIn } from '@/domain/corridor'
import { feeAssignment } from '@/domain/fees'
import type { BrowseRow } from '@/lib/queries/market-buyer/browse'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'market_browse_currency'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z' // a Monday

const COMMITTED_USD = '120.0000000000'
const USD_TRY = '40.0000000000'
const ASK_TRY = '4000.0000000000'
const ASK_USD = '150.0000000000'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  browse: typeof import('@/lib/queries/market-buyer/browse')
  sql: typeof import('@/lib/queries/market-buyer/sql')
  constants: typeof import('@/lib/actions/market-buyer/constants')
  match: typeof import('@/lib/actions/transfers/core/match')
  client: typeof import('@/lib/db/client')
  adapters: typeof import('@/adapters')
}
let m: Mod

let buyer: string
let buyerOfficer: string
let tryOverUsd: string
let usdOverUsd: string

async function setClock(iso: string) {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${iso}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
}

// `anyBook`: this file pins the currency maths of every row; the TR buyer could not buy the USD one
// (book_mismatch), and which rows a reader sees is pinned in sell-preview.test.ts.
const read = () => m.sql.asMarketReader((tx) => m.browse.listBrowse(tx, EPOCH, { tenantId: buyer, anyBook: true }))
const rowOf = (rows: BrowseRow[], id: string): BrowseRow => {
  const r = rows.find((x) => x.id === id)
  expect(r, `listing ${id} is on the posted book`).toBeTruthy()
  return r!
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    browse: await import('@/lib/queries/market-buyer/browse'),
    sql: await import('@/lib/queries/market-buyer/sql'),
    constants: await import('@/lib/actions/market-buyer/constants'),
    match: await import('@/lib/actions/transfers/core/match'),
    client: await import('@/lib/db/client'),
    adapters: await import('@/adapters'),
  }
  await setClock(EPOCH)
  const a = await m.adapters.adapters()

  // A TR seller and a TR buyer: the trade clears in TRY (20 §7). The buyer is eligible and has
  // accepted the agreement, so no figure is redacted for it.
  const seller = (await makeTenant(db, { kybTier: 'T2', jurisdiction: 'TR', taxResidency: 'TR', name: 'Currency Seller' })).id
  buyer = (await makeTenant(db, { kybTier: 'T1', jurisdiction: 'TR', taxResidency: 'TR', name: 'Currency Buyer' })).id
  const sellerSigner = await makeUser(db)
  buyerOfficer = await makeUser(db)
  await addMember(db, seller, sellerSigner, 'signing_officer')
  await addMember(db, buyer, buyerOfficer, 'buyer_officer')
  await db.migrator`INSERT INTO market.buyer_payment_method (tenant_id, processor_ref, brand, last4, verified_at, active)
                    VALUES (${buyer}, 'pm_currency_buyer', 'visa', '4242', '2026-09-01T00:00:00Z', true)`
  await db.migrator`INSERT INTO core.acknowledgement (tenant_id, kind, version, signed_by) VALUES (${buyer}, 'mirror_intermediation_ban', 'v1', ${buyerOfficer})`
  await db.migrator`INSERT INTO register.provider_account (tenant_id, provider, external_account_id, display_name, adapter)
                    VALUES (${buyer}, 'azure_foundry', 'sub-currency-buyer', 'Buyer Azure', 'azure_cm_export')`
  await db.migrator`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${buyer}, ${m.constants.NDA_VERSION}, ${buyerOfficer})`

  // Mode 3 with the buyer guarantee, so a buyer fee exists and rides on the committed rate.
  const rule = await makeInstrumentRule(db, { priceMode: 'posted', buyerGuarantee: true })

  // A TRY-book take-or-pay offer over a USD commitment.
  const c1 = await makeCommitment(db, seller)
  tryOverUsd = await makeListing(db, seller, c1, rule, {
    state: 'listed', priceMode: 'posted', divisible: true, units: '1000.000000', settlementCurrency: 'TRY',
    jurisdictionPair: 'TR-TR', book: 'try_domestic', corridorFloor: '1000.0000000000', corridorCeiling: '9000.0000000000',
  })
  // The same offer in one currency throughout.
  const c2 = await makeCommitment(db, seller)
  usdOverUsd = await makeListing(db, seller, c2, rule, {
    state: 'listed', priceMode: 'posted', divisible: true, units: '1000.000000', settlementCurrency: 'USD',
    jurisdictionPair: 'US-US', book: 'usd_cross_border', corridorFloor: '10.0000000000', corridorCeiling: '400.0000000000',
  })
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    await tx`UPDATE market.listing SET economic_structure = 'take_or_pay', committed_rate = ${COMMITTED_USD}::numeric, committed_rate_currency = 'USD',
                                       ask = ${ASK_TRY}::numeric, ask_currency = 'TRY' WHERE id = ${tryOverUsd}::uuid`
    await tx`UPDATE market.listing SET economic_structure = 'take_or_pay', committed_rate = ${COMMITTED_USD}::numeric, committed_rate_currency = 'USD',
                                       ask = ${ASK_USD}::numeric, ask_currency = 'USD' WHERE id = ${usdOverUsd}::uuid`
  })
  await a.attestation.arm({ commitmentRef: c1, instrument: 'azure_ptu', remaining: '1000.000000', remainingUnit: 'PTU-month' })
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

// The three run in order: the first reads the book before any USD/TRY rate exists.
describe('the Buy sheet prints one currency, the settlement currency (SEC2-011)', () => {
  it('no dated USD/TRY rate: the billing, the buyer fee and the all-in are null — never a USD figure under TRY', async () => {
    const r = rowOf(await read(), tryOverUsd)
    expect(r.settlementCurrency.trim()).toBe('TRY')
    expect(r.ndaRedacted).toBe(false)
    expect(r.billsBuyer).toBe(true)
    expect({ billing: r.providerBillingToBuyer, fee: r.buyerFeePerUnit, allIn: r.effectiveAllInPerUnit }).toEqual({ billing: null, fee: null, allIn: null })
    expect(r.ask).toBe(ASK_TRY)
    expect(JSON.stringify(r)).not.toContain('120.0000000000')
  })

  it('with the rate: the billing is the committed rate in TRY, and the all-in equals the match’s to ten places', async () => {
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-09-01', ${USD_TRY}::numeric, 'test')`
    const r = rowOf(await read(), tryOverUsd)
    const committedTry = dec(COMMITTED_USD).times(dec(USD_TRY))
    expect(dec(r.providerBillingToBuyer as string).eq(committedTry)).toBe(true)
    expect(r.buyerFeePerUnit).not.toBeNull()
    expect(dec(r.buyerFeePerUnit as string).isPositive(), 'the guarantee fee rides on the converted rate').toBe(true)
    expect(dec(r.effectiveAllInPerUnit as string).eq(dec(ASK_TRY).plus(committedTry).plus(dec(r.buyerFeePerUnit as string)))).toBe(true)

    // The same lift, through the match.
    const lifted = await m.match.createMatch(
      { listingId: tryOverUsd, buyerTenantId: buyer, pricePerUnit: ASK_TRY, expectedAsk: ASK_TRY, priceMode: 'posted', units: '10' },
      { userId: buyerOfficer, role: 'buyer_officer', tenantId: buyer, orgType: 'customer', idempotencyKey: `currency-lift-${Math.random().toString(36).slice(2, 10)}` },
    )
    if (lifted.status !== 'ok') throw new Error(`expected the lift to match, got ${JSON.stringify(lifted)}`)
    const [mt] = await db.migrator<{ all_in: string; currency: string }[]>`
      SELECT effective_all_in_per_unit::text AS all_in, trim(price_currency) AS currency FROM market.match WHERE listing_id = ${tryOverUsd}`
    expect(mt.currency).toBe('TRY')
    expect(dec(r.effectiveAllInPerUnit as string).toDP(10).eq(dec(mt.all_in))).toBe(true)
  })

  it('a same-currency row is byte-identical to the unconverted maths', async () => {
    const r = rowOf(await read(), usdOverUsd)
    const [l] = await db.migrator<{ billing: string; units: string }[]>`
      SELECT provider_billing_to_buyer::text AS billing, units_available::text AS units FROM market.listing WHERE id = ${usdOverUsd}`
    expect(r.providerBillingToBuyer).toBe(l.billing)
    const fee = feeAssignment({ priceMode: 'posted', marketForm: 'assignment', integrationDepth: 'consented', units: l.units, committedRate: COMMITTED_USD, buyerGuarantee: true, waiverCount: 99 })
    const perUnit = fee.buyerFee.div(dec(l.units))
    expect(r.buyerFeePerUnit).toBe(perUnit.toString())
    expect(r.effectiveAllInPerUnit).toBe(effectiveAllIn(ASK_USD, l.billing, perUnit).toString())
  })
})
