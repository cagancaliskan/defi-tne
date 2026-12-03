/* Invariant 11 — 16 §7 CHECK; ADR-03 (`market.print()` is the one door).
   CATALOG `market_reference_desk_brokered_evidence`.
   PROBE   a desk-brokered row without its evidence pack is refused by name.
   DATA    every seeded desk-brokered reference carries all four. */
import { afterAll, expect, it } from 'vitest'

import { catalog, closePerimeterDb, constraintNames, describeDb, probe, refusal } from '../helpers/perimeter'

afterAll(closePerimeterDb)

describeDb('Inv 11 · desk_brokered requires consent_instrument_ref AND countersignature_ref AND evidence_pack_id AND is_print', () => {
  it('the CHECK exists by name', async () => {
    expect(await constraintNames('index.market_reference')).toContain('market_reference_desk_brokered_evidence')
  })

  it('removing any one of the four is refused', async () => {
    const r = await probe(async (tx) => {
      const [ref] = await tx<{ id: string }[]>`SELECT id::text FROM index.market_reference WHERE basis = 'desk_brokered' LIMIT 1`
      return {
        pack: await refusal(tx, (sp) => sp`UPDATE index.market_reference SET evidence_pack_id = NULL WHERE id = ${ref.id}::uuid`),
        consent: await refusal(tx, (sp) => sp`UPDATE index.market_reference SET consent_instrument_ref = NULL WHERE id = ${ref.id}::uuid`),
        countersign: await refusal(tx, (sp) => sp`UPDATE index.market_reference SET countersignature_ref = NULL WHERE id = ${ref.id}::uuid`),
        print: await refusal(tx, (sp) => sp`UPDATE index.market_reference SET is_print = false WHERE id = ${ref.id}::uuid`),
      }
    })
    for (const k of ['pack', 'consent', 'countersign', 'print'] as const) expect(r[k]?.constraint, k).toBe('market_reference_desk_brokered_evidence')
  })

  it('every seeded desk-brokered reference is complete', async () => {
    const bad = await catalog((sql) => sql<{ id: string }[]>`
      SELECT id::text FROM index.market_reference WHERE basis = 'desk_brokered'
         AND (consent_instrument_ref IS NULL OR countersignature_ref IS NULL OR evidence_pack_id IS NULL OR NOT is_print)`)
    expect(bad).toEqual([])
    const [n] = await catalog((sql) => sql<{ n: number }[]>`SELECT count(*)::int AS n FROM index.market_reference WHERE basis = 'desk_brokered'`)
    expect(n.n).toBeGreaterThanOrEqual(4)
  })
})
