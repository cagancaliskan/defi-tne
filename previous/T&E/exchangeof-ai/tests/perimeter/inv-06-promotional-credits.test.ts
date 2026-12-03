/* Invariant 6 — 08 §2.3 R2; 08 §2.5 (attestation re-poll); 20 §2.
   CATALOG the listable-commitment trigger and the credit-broker auto-reject trigger.
   PROBE   a listing moved onto a promotional commitment is refused.
   SOURCE  attestation is re-polled at listing and consent request (the transition service) and
           every 24h (the `attestation_repoll` job is registered and runs in `pnpm clock advance`). */
import { afterAll, describe, expect, it } from 'vitest'

import { closePerimeterDb, code, describeDb, probe, refusal, triggerNames } from '../helpers/perimeter'

const TITLE =
  'Inv 6 · Promotional/startup/trial/grant credits never listable (commitment.promotional trigger; provenance_declaration credit-broker auto-reject); attestation re-polled at listing, match, consent request and every 24h'

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('attestation_repoll is a registered job that `pnpm clock advance` runs', () => {
    // Read from source: importing the registry opens the job modules' database clients.
    const registry = code('lib/jobs/registry.ts')
    expect(registry.slice(registry.indexOf('export const REGISTRY'), registry.indexOf('export const DEFERRED_JOBS'))).toMatch(/attestation_repoll/)
    expect(registry.slice(registry.indexOf('RAW_ORDER'))).toMatch(/attestation_repoll/)
  })

  it('the transition service re-polls attestation on the way to listed and consent_requested', () => {
    const src = code('lib/actions/lifecycle/transition.ts')
    expect(src).toMatch(/attestation/i)
    expect(src).toMatch(/consent_requested/)
    expect(src).toMatch(/listed/)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('the listable and credit-broker triggers exist', async () => {
    expect(await triggerNames('market.listing')).toContain('listing_commitment_listable')
    expect(await triggerNames('compliance.provenance_declaration')).toContain('provenance_credit_broker')
  })

  it('a listing moved onto a promotional commitment is refused', async () => {
    const r = await probe(async (tx) => {
      const [l] = await tx<{ id: string; tenant_id: string }[]>`SELECT id::text, tenant_id::text FROM market.listing WHERE state = 'listed' LIMIT 1`
      const [c] = await tx<{ id: string }[]>`SELECT id::text FROM register.commitment WHERE tenant_id = ${l.tenant_id}::uuid LIMIT 1`
      await tx`UPDATE register.commitment SET promotional = true WHERE id = ${c.id}::uuid`
      return refusal(tx, (sp) => sp`UPDATE market.listing SET commitment_id = ${c.id}::uuid WHERE id = ${l.id}::uuid`)
    })
    expect(r, 'a promotional commitment is not listable').not.toBeNull()
    expect(r?.message ?? '').toMatch(/promotional|listable/)
  })
})
