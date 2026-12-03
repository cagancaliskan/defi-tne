/* The vitest mirror of tests/golden/indicators/indicators.test.ts (spec §8.1): the same checks,
   collected by `pnpm test` today, while the node:test file waits for P0 to list it in
   `pnpm test:golden`. The checks themselves live once, in tests/golden/indicators/check.ts. */
import { describe, expect, it } from 'vitest'
import { alsoPinned, appendixB, chartSchool, cm3 } from '../../golden/indicators/check'

describe('domain/indicators — the golden vectors', () => {
  it('Appendix B: every row at 10 dp, ROUND_HALF_EVEN', () => {
    expect(appendixB()).toEqual([])
  })

  it('Appendix B "also pinned": flat RSI, resets, zero-base ROC, warm-ups, labels', () => {
    expect(alsoPinned()).toEqual([])
  })

  it('StockCharts ChartSchool: Wilder RSI(14), all nineteen published values', () => {
    expect(chartSchool()).toEqual([])
  })

  it('C-M3: the seven more against reference.py, their resets, warm-ups and labels', () => {
    expect(cm3()).toEqual([])
  })
})
