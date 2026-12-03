/* Wave 0 G2 — the NDA-only provider billing never reaches a buyer who has not accepted the
   confidentiality agreement (20 §2; ADR-04; lib/queries/market-buyer/browse.ts).

   THE DEFECT. `listBrowse` returned every posted row's provider billing, all-in, buyer fee,
   corridor ceiling and floor, and the seller's committed rate, to every T1+ reader, and left
   the hiding to the page. For a take-or-pay listing the billing IS the committed rate (the
   GENERATED column, 0007_market.sql), and each of the other four gives it back: all-in − ask
   − fee, fee ÷ the public buyer rate, list − ceiling − fee, and the floor's seller fee on the
   committed rate. The page hid the billing in a `title` and printed the rest.

   WHAT THIS PINS, through the same wrapper the workspace reads the book under
   (`asMarketReader`, staff-shaped, the reader passed from the session):
     · a billing row read by an organisation WITHOUT the agreement: the five figures are null
       and the fee maths never ran; the ask is still there;
     · the same row read WITH the agreement: every figure, and all-in = ask + billing + fee;
     · an agreement at an OLD version is no agreement (NDA_VERSION is the one representation);
     · the listing's own organisation reads its own billing, agreement or not;
     · a prepaid row bills nothing: nobody's total is redacted on it (per row, not per reader);
     · no row carries `committedRate` or `committedRateCurrency`, for anyone;
     · the redacted row, serialised whole, does not contain the billing, the ceiling or the
       floor anywhere — not only in the five named fields.
   Plus the door that hands a refusal to a buyer: `price_outside_corridor` loses its detail,
   which printed the corridor bounds (lib/actions/transfers/doors.ts).

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), as in tests/db/fee-visibility. */
import { beforeAll, describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'
import { toBuyerState } from '@/lib/actions/transfers/doors'
import type { BrowseRow } from '@/lib/queries/market-buyer/browse'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'market_browse_nda'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'

/** Distinctive values, so a leak is found by its digits anywhere in a row. */
const BILLING = '138.2500000000'
const CEILING = '11.5000000000'
const FLOOR = '4.2500000000'
const ASK = '7.7500000000'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  browse: typeof import('@/lib/queries/market-buyer/browse')
  sql: typeof import('@/lib/queries/market-buyer/sql')
  constants: typeof import('@/lib/actions/market-buyer/constants')
}
let m: Mod

let seller: string
let withNda: string
let withoutNda: string
let oldNda: string
let takeOrPay: string
let prepaid: string

const read = (tenantId: string) => m.sql.asMarketReader((tx) => m.browse.listBrowse(tx, EPOCH, { tenantId }))
const rowOf = (rows: BrowseRow[], id: string): BrowseRow => {
  const r = rows.find((x) => x.id === id)
  expect(r, `listing ${id} is on the posted book`).toBeTruthy()
  return r!
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    browse: await import('@/lib/queries/market-buyer/browse'),
    sql: await import('@/lib/queries/market-buyer/sql'),
    constants: await import('@/lib/actions/market-buyer/constants'),
  }

  seller = (await makeTenant(db, { kybTier: 'T2', name: 'NDA Seller' })).id
  withNda = (await makeTenant(db, { kybTier: 'T2', name: 'NDA Buyer (accepted)' })).id
  withoutNda = (await makeTenant(db, { kybTier: 'T2', name: 'NDA Buyer (none)' })).id
  oldNda = (await makeTenant(db, { kybTier: 'T1', name: 'NDA Buyer (old version)' })).id
  const officer = await makeUser(db)
  const rule = await makeInstrumentRule(db, { priceMode: 'posted' })
  takeOrPay = await makeListing(db, seller, await makeCommitment(db, seller), rule, { state: 'listed', priceMode: 'posted', corridorCeiling: CEILING, corridorFloor: FLOOR })
  prepaid = await makeListing(db, seller, await makeCommitment(db, seller), rule, { state: 'listed', priceMode: 'posted', corridorCeiling: CEILING, corridorFloor: FLOOR })

  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    // The factory files every listing prepaid; the billing row is take-or-pay, whose billing
    // the GENERATED column derives from the committed rate.
    await tx`UPDATE market.listing SET economic_structure = 'take_or_pay', committed_rate = ${BILLING}::numeric, ask = ${ASK}::numeric, ask_currency = 'USD' WHERE id = ${takeOrPay}::uuid`
    await tx`UPDATE market.listing SET committed_rate = ${BILLING}::numeric, ask = ${ASK}::numeric, ask_currency = 'USD' WHERE id = ${prepaid}::uuid`
    await tx`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${withNda}::uuid, ${m.constants.NDA_VERSION}, ${officer}::uuid)`
    await tx`INSERT INTO market.buyer_nda_acceptance (tenant_id, version, accepted_by) VALUES (${oldNda}::uuid, 'nda-v0', ${officer}::uuid)`
  })

  const [check] = await db.migrator<{ billing: string; structure: string }[]>`
    SELECT provider_billing_to_buyer::text AS billing, economic_structure::text AS structure FROM market.listing WHERE id = ${takeOrPay}::uuid`
  expect(check, 'the fixture is a take-or-pay row whose billing is the committed rate').toEqual({ billing: BILLING, structure: 'take_or_pay' })
}, 120_000)

describe('listBrowse redacts a billing row on the server for a reader without the agreement (Wave 0 G2)', () => {
  it('without the agreement: billing, all-in, buyer fee, ceiling and floor are null; the ask stays', async () => {
    const r = rowOf(await read(withoutNda), takeOrPay)
    expect(r.billsBuyer).toBe(true)
    expect(r.ndaRedacted).toBe(true)
    expect({
      providerBillingToBuyer: r.providerBillingToBuyer,
      effectiveAllInPerUnit: r.effectiveAllInPerUnit,
      buyerFeePerUnit: r.buyerFeePerUnit,
      corridorCeiling: r.corridorCeiling,
      corridorFloor: r.corridorFloor,
    }).toEqual({ providerBillingToBuyer: null, effectiveAllInPerUnit: null, buyerFeePerUnit: null, corridorCeiling: null, corridorFloor: null })
    expect(r.ask, 'a buyer sees the ask before the agreement (plan §4 "The NDA rule")').toBe(ASK)
  })

  it('the redacted row carries the billing, the ceiling and the floor NOWHERE — not in any field', async () => {
    const r = rowOf(await read(withoutNda), takeOrPay)
    const whole = JSON.stringify(r)
    for (const leak of [BILLING, '138.25', CEILING, '11.5', FLOOR, '4.25']) expect(whole, `the row does not contain ${leak}`).not.toContain(leak)
  })

  it('with the agreement at the current version: every figure, and all-in = ask + billing + fee', async () => {
    const r = rowOf(await read(withNda), takeOrPay)
    expect(r.billsBuyer).toBe(true)
    expect(r.ndaRedacted).toBe(false)
    expect(r.providerBillingToBuyer).toBe(BILLING)
    expect(r.corridorCeiling).toBe(CEILING)
    expect(r.corridorFloor).toBe(FLOOR)
    expect(r.buyerFeePerUnit).not.toBeNull()
    expect(r.effectiveAllInPerUnit).not.toBeNull()
    expect(dec(r.effectiveAllInPerUnit!).eq(dec(ASK).plus(BILLING).plus(r.buyerFeePerUnit!))).toBe(true)
  })

  it('an agreement at an older version is no agreement: the row is redacted', async () => {
    const r = rowOf(await read(oldNda), takeOrPay)
    expect(r.ndaRedacted).toBe(true)
    expect(r.providerBillingToBuyer).toBeNull()
    expect(r.effectiveAllInPerUnit).toBeNull()
  })

  it("the listing's own organisation reads its own billing, with no agreement of its own", async () => {
    const r = rowOf(await read(seller), takeOrPay)
    expect(r.ndaRedacted).toBe(false)
    expect(r.providerBillingToBuyer).toBe(BILLING)
    expect(r.effectiveAllInPerUnit).not.toBeNull()
  })

  it('a prepaid row bills nothing: its total is shown to every reader, agreement or not (per row, not per reader)', async () => {
    for (const reader of [withoutNda, withNda, oldNda]) {
      const r = rowOf(await read(reader), prepaid)
      expect(r.billsBuyer, reader).toBe(false)
      expect(r.ndaRedacted, reader).toBe(false)
      expect(dec(r.providerBillingToBuyer!).isZero(), reader).toBe(true)
      expect(r.effectiveAllInPerUnit, reader).not.toBeNull()
      expect(r.buyerFeePerUnit, reader).not.toBeNull()
      expect(r.corridorCeiling, reader).toBe(CEILING)
    }
  })

  it('no row carries the committed rate or its currency, for any reader', async () => {
    for (const reader of [withoutNda, withNda, seller]) {
      for (const r of await read(reader)) {
        expect(Object.keys(r), reader).not.toContain('committedRate')
        expect(Object.keys(r), reader).not.toContain('committedRateCurrency')
      }
    }
  })

  it('redaction nulls figures, never rows: every reader sees the same book', async () => {
    const ids = async (t: string) => (await read(t)).map((r) => r.id).sort()
    const all = await ids(withNda)
    expect(all).toEqual([prepaid, takeOrPay].sort())
    expect(await ids(withoutNda)).toEqual(all)
    expect(await ids(seller)).toEqual(all)
  })
})

describe('a refusal handed to a buyer never prints the corridor (doors.ts, Wave 0 G2)', () => {
  const rule = '20 §5 — the transfer price sits inside the corridor'

  it('price_outside_corridor keeps its code and rule, and drops the bounds', () => {
    const s = toBuyerState({ status: 'refused', code: 'price_outside_corridor', rule, detail: `96 ∉ [${FLOOR}, ${CEILING}]` })
    expect(s).toEqual({ status: 'refused', code: 'price_outside_corridor', ref: undefined, detail: rule })
    expect(JSON.stringify(s)).not.toContain(CEILING)
    expect(JSON.stringify(s)).not.toContain(FLOOR)
  })

  it('no other refusal hands the buyer its core detail either — the rule alone (SECURITY-R1 SEC-042)', () => {
    const s = toBuyerState({ status: 'refused', code: 'attestation_failed', rule: '20 §8 A1', detail: 'hard_fail' })
    expect(s).toMatchObject({ status: 'refused', code: 'attestation_failed', detail: '20 §8 A1' })
  })
})
