/* Invariant 10 — 20 §2 ("T&E is never a principal"); 08 §2.1; ADR-01.
   CATALOG `listing_desk_never_principal`; the party-is-customer trigger; `match.is_print` is
           GENERATED from the UBO overlap.
   PROBE   a staff tenant as listing party is refused; a desk-principal listing is refused.
   DATA    no UBO-overlap match is a print; no related-party row is an index input. */
import { afterAll, expect, it } from 'vitest'

import { catalog, closePerimeterDb, constraintNames, describeDb, probe, refusal, triggerNames } from '../helpers/perimeter'

afterAll(closePerimeterDb)

describeDb('Inv 10 · T&E never principal: slice.desk_principal=false CHECK, listing_party_is_customer trigger (staff cannot trade), UBO overlap at match ⇒ is_print=false, related-party rows excluded from assessPoint', () => {
  it('the CHECK and the trigger exist; is_print is generated, never written', async () => {
    expect(await constraintNames('market.listing')).toContain('listing_desk_never_principal')
    expect(await triggerNames('market.listing')).toContain('listing_party_is_customer')
    const [col] = await catalog((sql) => sql<{ is_generated: string; generation_expression: string | null }[]>`
      SELECT is_generated, generation_expression FROM information_schema.columns WHERE table_schema = 'market' AND table_name = 'match' AND column_name = 'is_print'`)
    expect(col.is_generated).toBe('ALWAYS')
    expect(col.generation_expression ?? '').toMatch(/ubo_overlap/)
  })

  it('a staff organisation as a listing party, and T&E as principal, are refused', async () => {
    const r = await probe(async (tx) => {
      const [l] = await tx<{ id: string }[]>`SELECT id::text FROM market.listing LIMIT 1`
      const [staff] = await tx<{ id: string }[]>`SELECT id::text FROM core.tenant WHERE org_type = 'te_staff' LIMIT 1`
      return {
        party: await refusal(tx, (sp) => sp`UPDATE market.listing SET tenant_id = ${staff.id}::uuid WHERE id = ${l.id}::uuid`),
        principal: await refusal(tx, (sp) => sp`UPDATE market.listing SET desk_principal = true WHERE id = ${l.id}::uuid`),
      }
    })
    expect(r.party, 'staff cannot be a listing party').not.toBeNull()
    expect(r.principal?.constraint).toBe('listing_desk_never_principal')
  })

  it('the seeded intra-group (UBO overlap) trade is not a print, and no overlap row is an index input', async () => {
    const overlapping = await catalog((sql) => sql<{ is_print: boolean }[]>`SELECT is_print FROM market.match WHERE ubo_overlap = true`)
    expect(overlapping.length, 'the Anadolu intra-group exhibit').toBeGreaterThan(0)
    expect(overlapping.every((m) => m.is_print === false)).toBe(true)
    const printedOverlap = await catalog((sql) => sql<{ id: string }[]>`
      SELECT r.id::text FROM index.market_reference r WHERE r.basis = 'desk_brokered' AND r.is_print = false`)
    expect(printedOverlap).toEqual([])
  })
})
