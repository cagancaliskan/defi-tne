/* Invariant 4 — 20 §10 (no forward delivery); plan "market" table.
   CATALOG no delivery-date column anywhere; `delivery_basis = 'immediate'` CHECKs on listing and
           slice; the future-delivery request log exists and holds the seeded tripwire row.
   PROBE   a forward delivery basis is refused by name.
   SOURCE  the RFQ action refuses a delivery field and writes the log. */
import { afterAll, describe, expect, it } from 'vitest'

import { catalog, closePerimeterDb, code, constraintNames, describeDb, probe, refusal } from '../helpers/perimeter'

const TITLE = "Inv 4 · No delivery-date column anywhere; a future-dated request is refused and logged to market.future_delivery_request_log; slice.delivery_basis = 'immediate' CHECK"

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('the RFQ and wizard actions refuse a forward delivery and write the log', () => {
    const rfq = code('lib/actions/market-buyer/rfq.ts')
    expect(rfq).toMatch(/future_delivery_refused/)
    expect(rfq).toMatch(/future_delivery_request_log/)
    expect(code('lib/actions/market-seller/wizard.ts')).toMatch(/future_delivery_requested/)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('no column anywhere carries a delivery date', async () => {
    const cols = await catalog((sql) => sql<{ where: string }[]>`
      SELECT table_schema || '.' || table_name || '.' || column_name AS where FROM information_schema.columns
       WHERE table_schema IN ('core','register','desk','market','index','compliance','ledger','ops')
         AND column_name ~ '^(requested_)?deliver(y)?_(date|on|at|start|starts_on|from|by|window|month)$'
         AND NOT (table_name = 'future_delivery_request_log')`)
    // (`alert_delivery.delivered_at` is when an e-mail left; `agreement_permits_delivery` is a
    // yes/no on a provenance declaration — neither dates a delivery of capacity.)
    expect(cols.map((c) => c.where)).toEqual([])
  })

  it('the immediate-delivery CHECKs exist and refuse a forward basis; the log holds the seeded tripwire', async () => {
    expect(await constraintNames('market.slice')).toContain('slice_delivery_is_immediate')
    expect(await constraintNames('market.listing')).toContain('listing_delivery_is_immediate')
    const r = await probe(async (tx) => {
      const [l] = await tx<{ id: string }[]>`SELECT id::text FROM market.listing LIMIT 1`
      return refusal(tx, (sp) => sp`UPDATE market.listing SET delivery_basis = 'forward' WHERE id = ${l.id}::uuid`)
    })
    expect(r?.constraint).toBe('listing_delivery_is_immediate')
    const [log] = await catalog((sql) => sql<{ n: number }[]>`SELECT count(*)::int AS n FROM market.future_delivery_request_log`)
    expect(log.n).toBeGreaterThan(0)
  })
})
