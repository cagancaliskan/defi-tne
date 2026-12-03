/* Invariant 3 — ADR-01; 20 §3 (the exits table); integrity.md §1.12.
   CATALOG the ordering CHECKs on market.slice and the transition triggers on both tables.
   PROBE   execution before consent is refused; an exit after `executed` is refused by the
           trigger; a listing move outside the matrix is refused.
   SOURCE  the TypeScript matrix has no exit from executed/settled/printed. */
import { afterAll, describe, expect, it } from 'vitest'

import { SLICE_TRANSITIONS } from '@/domain/lifecycle'
import { closePerimeterDb, constraintNames, describeDb, probe, refusal, triggerNames } from '../helpers/perimeter'

const TITLE = 'Inv 3 · consented_at < executed_at < settled_at CHECKs; no exit after executed; transition triggers on listing and slice'

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('the TypeScript matrix offers no exit once a slice has executed', () => {
    const late = SLICE_TRANSITIONS.filter((t) => ['executed', 'settled', 'printed'].includes(t.from))
    expect(late.filter((t) => t.kind === 'exit')).toEqual([])
    expect(late.map((t) => `${t.from}→${t.to}`)).toEqual(['executed→settled', 'settled→printed'])
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('the CHECKs and triggers exist by name', async () => {
    expect(await constraintNames('market.slice')).toEqual(expect.arrayContaining(['slice_consent_before_execution', 'slice_execution_before_settlement']))
    expect(await triggerNames('market.slice')).toContain('slice_transition')
    expect(await triggerNames('market.listing')).toContain('listing_transition')
  })

  it('execution before consent, an exit after executed, and a listing move outside the matrix are all refused', async () => {
    const r = await probe(async (tx) => {
      const [executed] = await tx<{ id: string }[]>`SELECT id::text FROM market.slice WHERE state IN ('executed','settled','printed') AND consented_at IS NOT NULL LIMIT 1`
      const [listed] = await tx<{ id: string }[]>`SELECT id::text FROM market.listing WHERE state = 'listed' LIMIT 1`
      await tx`SELECT set_config('app.env', 'test', true)`
      return {
        order: await refusal(tx, (sp) => sp`UPDATE market.slice SET executed_at = consented_at - interval '1 hour' WHERE id = ${executed.id}::uuid`),
        exit: await refusal(tx, (sp) => sp`UPDATE market.slice SET state = 'refused', exited_at = ops.now(), exit_reason = 'perimeter' WHERE id = ${executed.id}::uuid`),
        matrix: await refusal(tx, (sp) => sp`UPDATE market.listing SET state = 'intake' WHERE id = ${listed.id}::uuid`),
      }
    })
    expect(r.order?.constraint).toBe('slice_consent_before_execution')
    expect(r.exit, 'an exit after executed').not.toBeNull()
    expect(r.exit?.message ?? '').toMatch(/no_exit_after_executed|not_in_matrix|transition/)
    expect(r.matrix, 'listed → intake is not in the matrix').not.toBeNull()
  })
})
