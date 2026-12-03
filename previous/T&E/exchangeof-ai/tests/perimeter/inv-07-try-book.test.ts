/* Invariant 7 — 03 §4; 05 §6; 20 §7; ADR-06.
   CATALOG the two CHECKs tying jurisdiction pair, settlement currency and book together.
   PROBE   a TR-TR listing settled in USD, and a USD listing in the TRY book, are refused.
   DATA    every invoice to a TR-resident party is in TRY with its USD reference. */
import { afterAll, expect, it } from 'vitest'

import { invoiceCurrency } from '@/domain/fees'
import { catalog, closePerimeterDb, constraintNames, describeDb, probe, refusal } from '../helpers/perimeter'

afterAll(closePerimeterDb)

describeDb("Inv 7 · (jurisdiction_pair='TR-TR') = (settlement_currency='TRY') = (book='try_domestic'); T&E's invoice to a TR-resident party is TRY with usd_ref", () => {
  it('the CHECKs exist by name', async () => {
    expect(await constraintNames('market.listing')).toEqual(expect.arrayContaining(['listing_try_book', 'listing_book_matches_pair']))
  })

  it('TR-TR in USD and USD in the TRY book are refused', async () => {
    const r = await probe(async (tx) => {
      const [tr] = await tx<{ id: string }[]>`SELECT id::text FROM market.listing WHERE jurisdiction_pair = 'TR-TR' LIMIT 1`
      const [us] = await tx<{ id: string }[]>`SELECT id::text FROM market.listing WHERE jurisdiction_pair <> 'TR-TR' LIMIT 1`
      return {
        usd: await refusal(tx, (sp) => sp`UPDATE market.listing SET settlement_currency = 'USD' WHERE id = ${tr.id}::uuid`),
        book: await refusal(tx, (sp) => sp`UPDATE market.listing SET book = 'try_domestic' WHERE id = ${us.id}::uuid`),
      }
    })
    expect(r.usd?.constraint).toBe('listing_try_book')
    expect(r.book?.constraint).toBe('listing_book_matches_pair')
  })

  it('the fee engine invoices a TR-resident party in TRY', () => {
    expect(invoiceCurrency('TR', 'TR')).toMatchObject({ currency: 'TRY', usdRef: true })
    expect(invoiceCurrency('US', 'US')).toMatchObject({ currency: 'USD', usdRef: false })
  })

  it('every seeded fee invoice to a TR-resident party is TRY with a USD reference', async () => {
    const bad = await catalog((sql) => sql<{ id: string; currency: string; usd_ref: string | null }[]>`
      SELECT i.id::text, i.currency, i.usd_ref::text FROM market.fee_invoice i JOIN core.tenant t ON t.id = i.party_tenant_id
       WHERE t.tax_residency = 'TR' AND (i.currency <> 'TRY' OR i.usd_ref IS NULL)`)
    expect(bad).toEqual([])
    const [n] = await catalog((sql) => sql<{ n: number }[]>`SELECT count(*)::int AS n FROM market.fee_invoice i JOIN core.tenant t ON t.id = i.party_tenant_id WHERE t.tax_residency = 'TR'`)
    expect(n.n).toBeGreaterThan(0)
  })
})
