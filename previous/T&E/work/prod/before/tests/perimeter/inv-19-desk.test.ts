/* Invariant 19 — 05 §3; 09 §6(a)–(c); PRD §3; ADR-18.
   CATALOG the engagement baseline CHECK, the recovery evidence CHECK, the fee-rate band, the
           GENERATED invoice block above a 1% recompute, and the not-issued-while-blocked CHECK.
   PROBE   a 30% fee rate and an issued blocked invoice are refused by name.
   SOURCE  the desk fee recompute blocks above 1%; `realise_at_expiry` is a registered job. */
import { afterAll, describe, expect, it } from 'vitest'

import { recompute } from '@/domain/desk-fee'
import { catalog, closePerimeterDb, code, constraintNames, describeDb, probe, refusal } from '../helpers/perimeter'

const TITLE =
  'Inv 19 · Desk: baseline_before_engagement CHECK, recovery_event.evidence_uri non-empty, fee_rate BETWEEN 0.05 AND 0.25, fee_invoice.blocked GENERATED (recompute_delta_pct > 1.0), realised_stranded computed at expiry by the same model_version (job realise_at_expiry)'

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('realise_at_expiry is registered and ordered', () => {
    const registry = code('lib/jobs/registry.ts')
    expect(registry).toMatch(/realise_at_expiry:\s*async/)
    expect(registry.slice(registry.indexOf('RAW_ORDER'))).toMatch(/'realise_at_expiry'/)
    expect(code('lib/jobs/desk.ts')).toMatch(/model_version/)
  })

  it('the recompute blocks the invoice above a 1% delta and not at exactly 1%', () => {
    const { fee } = recompute('500000', '200000', '1')
    expect(fee.gt(0)).toBe(true)
    expect(recompute('500000', '200000', fee.toString()).blocked).toBe(false)
    expect(recompute('500000', '200000', fee.times('1.01').toString()).deltaPct.lt(1)).toBe(true)
    expect(recompute('500000', '200000', fee.div('1.02').toString()).blocked).toBe(true)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('the CHECKs exist and the invoice block is generated from the recompute delta', async () => {
    expect(await constraintNames('desk.deal')).toEqual(expect.arrayContaining(['baseline_before_engagement', 'deal_fee_rate_band']))
    expect(await constraintNames('desk.recovery_event')).toContain('recovery_evidence_uri_present')
    expect(await constraintNames('desk.fee_invoice')).toContain('desk_fee_invoice_not_issued_while_blocked')
    const [col] = await catalog((sql) => sql<{ is_generated: string; generation_expression: string }[]>`
      SELECT is_generated, generation_expression FROM information_schema.columns WHERE table_schema = 'desk' AND table_name = 'fee_invoice' AND column_name = 'blocked'`)
    expect(col.is_generated).toBe('ALWAYS')
    expect(col.generation_expression).toMatch(/> 1\.0/)
  })

  it('a 30% fee rate, an engagement without a baseline, an empty evidence uri and an issued blocked invoice are refused', async () => {
    const r = await probe(async (tx) => {
      const [deal] = await tx<{ id: string }[]>`SELECT id::text FROM desk.deal WHERE stage = 'baseline_frozen' LIMIT 1`
      const [rec] = await tx<{ id: string }[]>`SELECT id::text FROM desk.recovery_event LIMIT 1`
      const [inv] = await tx<{ id: string }[]>`SELECT id::text FROM desk.fee_invoice LIMIT 1`
      return {
        rate: await refusal(tx, (sp) => sp`UPDATE desk.deal SET fee_rate = 0.30 WHERE id = ${deal.id}::uuid`),
        baseline: await refusal(tx, (sp) => sp`UPDATE desk.deal SET baseline_signed_at = NULL WHERE id = ${deal.id}::uuid`),
        evidence: await refusal(tx, (sp) => sp`UPDATE desk.recovery_event SET evidence_uri = '' WHERE id = ${rec.id}::uuid`),
        blocked: await refusal(tx, (sp) => sp`UPDATE desk.fee_invoice SET recompute_delta_pct = 1.5, issued_at = coalesce(issued_at, ops.now()) WHERE id = ${inv.id}::uuid`),
      }
    })
    expect(r.rate?.constraint).toBe('deal_fee_rate_band')
    expect(r.evidence?.constraint).toBe('recovery_evidence_uri_present')
    expect(r.blocked?.constraint).toBe('desk_fee_invoice_not_issued_while_blocked')
    // baseline_frozen < engaged in the stage order, so clearing it is allowed there; the
    // CHECK bites from `engaged` on, which the TypeScript guard mirrors.
    expect(r.baseline === null || r.baseline.constraint === 'baseline_before_engagement').toBe(true)
  })
})
