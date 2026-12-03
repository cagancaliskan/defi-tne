/* Invariant 18 — 16 §6.3, §8; 05 §2.6; PRD §2.10.2.
   SOURCE  the report model refuses a dollar headline when the reconciliation delta is NULL or
           above 0.5% and blocks generation above 2%; the spread dollar is suppressed while the
           posted+modelled share exceeds 0.80 (0.80 itself is shown); provision_relevant is
           NULL exactly when the termination fee is NULL.
   CATALOG `dollar_headline_suppressed` is GENERATED from the share; `spread_provision_iff_fee`;
           `onerous_indicated` is a boolean with a reason column; lease verdicts are exported
           through the reviewed-only view. */
import { afterAll, describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'
import { basisMix, dollarHeadlineSuppressed, provisionRelevant } from '@/domain/spread'
import { dollarSuppression, generationBlocked, reconVerdict } from '@/lib/report/model'
import { catalog, closePerimeterDb, code, constraintNames, describeDb } from '../helpers/perimeter'

const TITLE =
  'Inv 18 · Report renderer refuses a dollar headline when recon_delta_pct is NULL or > 0.5% and prints the delta; spread dollar suppressed while posted/modelled share > 0.80; provision_relevant_usd NULL ⇔ termination_fee NULL; onerous_indicated boolean + reason; lease verdicts draft until reviewed_by; export reads reviewed rows only'

afterAll(closePerimeterDb)

const mix = (postedShare: string) =>
  basisMix([
    { basis: 'posted_rate', weight: dec(postedShare) },
    { basis: 'observed_bilateral', weight: dec('1').minus(postedShare) },
  ] as never)

describe(TITLE, () => {
  it('the dollar headline: shown at 0.5%, withheld above it and when the delta is unknown; generation refused above 2%', () => {
    expect(dollarSuppression('0.5')).toBeNull()
    expect(dollarSuppression('0.51')).toMatchObject({ reason: 'recon_delta_over_band' })
    expect(dollarSuppression(null)).toMatchObject({ reason: 'recon_delta_unknown' })
    expect(reconVerdict('2')).toBe('warn')
    expect(generationBlocked('2.01')).toBe(true)
    expect(generationBlocked('2')).toBe(false)
  })

  it('the spread dollar: suppressed above 0.80 posted+modelled, shown at 0.80', () => {
    expect(dollarHeadlineSuppressed(mix('0.81'))).toBe(true)
    expect(dollarHeadlineSuppressed(mix('0.80'))).toBe(false)
  })

  it('provision_relevant is the lesser of spread and fee, and NULL exactly when the fee is unknown', () => {
    expect(provisionRelevant(dec('100'), null)).toBeNull()
    expect(provisionRelevant(dec('100'), dec('40'))?.toString()).toBe('40')
  })

  it('the lease export reads the reviewed view only', () => {
    expect(code('app/[locale]/(customer)/register/commitments/export/accounting/route.ts') + code('lib/queries/register/governance.ts')).toMatch(/lease_assessment_reviewed/)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('the generated suppression, the provision CHECK, the onerous boolean and reason, the reviewed view', async () => {
    expect(await constraintNames('register.commitment_spread')).toContain('spread_provision_iff_fee')
    const cols = await catalog((sql) => sql<{ column_name: string; data_type: string; is_generated: string; generation_expression: string | null }[]>`
      SELECT column_name, data_type, is_generated, generation_expression FROM information_schema.columns
       WHERE table_schema = 'register' AND table_name = 'commitment_spread' AND column_name IN ('dollar_headline_suppressed', 'onerous_indicated', 'onerous_reason')`)
    const by = Object.fromEntries(cols.map((c) => [c.column_name, c]))
    expect(by.dollar_headline_suppressed?.is_generated).toBe('ALWAYS')
    expect(by.dollar_headline_suppressed?.generation_expression ?? '').toMatch(/0\.80/)
    expect(by.onerous_indicated?.data_type).toBe('boolean')
    expect(by.onerous_reason).toBeTruthy()
    const [view] = await catalog((sql) => sql<{ def: string }[]>`SELECT pg_get_viewdef('register.lease_assessment_reviewed'::regclass) AS def`)
    expect(view.def).toMatch(/reviewed_by IS NOT NULL/i)
  })
})
