import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { STRAND_MODEL_VERSION, realise } from '@/domain/strand'

describe('realise — 05 §3 rule (2): actuals substituted for the forecast, same model_version, same code path', () => {
  it('realised stranded is max(0, remaining - actual total consumed)', () => {
    const actuals = [new Decimal(1000), new Decimal(1200), new Decimal(800)] // sum 3000
    const out = realise({ remaining: new Decimal(10000), modelVersion: STRAND_MODEL_VERSION }, actuals, STRAND_MODEL_VERSION)
    expect(out.totalConsumed.toString()).toBe('3000')
    expect(out.realisedStranded.toString()).toBe('7000')
    expect(out.modelVersion).toBe(STRAND_MODEL_VERSION)
  })

  it('floors at zero when actual consumption exceeds the remaining amount', () => {
    const actuals = [new Decimal(6000), new Decimal(6000)]
    const out = realise({ remaining: new Decimal(10000), modelVersion: STRAND_MODEL_VERSION }, actuals, STRAND_MODEL_VERSION)
    expect(out.realisedStranded.toString()).toBe('0')
  })

  it('refuses a model_version mismatch against the baseline', () => {
    expect(() => realise({ remaining: new Decimal(1000), modelVersion: 'strand-v0.1' }, [], 'strand-v0.2')).toThrow(
      /model_version mismatch/,
    )
  })

  it('refuses an unsupported model_version even when it matches the baseline (only one version exists)', () => {
    expect(() => realise({ remaining: new Decimal(1000), modelVersion: 'strand-v9.9' }, [], 'strand-v9.9')).toThrow(
      /unsupported model_version/,
    )
  })
})
