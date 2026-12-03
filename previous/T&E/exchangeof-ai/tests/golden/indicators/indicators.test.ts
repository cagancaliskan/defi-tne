/* Spec §8.1 — the six indicator bodies against Appendix B, under node:test so the golden
   family can run it twice (en_US.UTF-8, then tr_TR.UTF-8) the way `pnpm test:golden` runs
   tests/golden/golden.test.ts. P0 adds this file to that script (package.json is P0's); until
   then tests/unit/charts/indicators-golden.test.ts runs the same checks under vitest.

   Run alone: `tsx --test tests/golden/indicators/indicators.test.ts`. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alsoPinned, appendixB, chartSchool, cm3 } from './check'

test('Appendix B: SMA, EMA, Bollinger, RSI, MACD and ROC at 10 dp, ROUND_HALF_EVEN', () => {
  assert.deepEqual(appendixB(), [])
})

test('Appendix B "also pinned": flat RSI, resets, zero-base ROC, warm-ups, labels', () => {
  assert.deepEqual(alsoPinned(), [])
})

test('StockCharts ChartSchool worked example: Wilder RSI(14)', () => {
  assert.deepEqual(chartSchool(), [])
})

test('C-M3: weighted MA, Donchian on closes, SD, volatility of changes, linear regression, correlation, drawdown', () => {
  assert.deepEqual(cm3(), [])
})
