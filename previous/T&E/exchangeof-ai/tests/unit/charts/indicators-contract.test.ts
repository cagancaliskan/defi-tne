/* domain/indicators.ts — what lane K0 ships: the vocabulary, the bounds, `clampParams`,
   `warmUp` and `labelOf` (charts spec §3.3.6, §3.4.2, Appendix B "Also pinned"). The six maths
   bodies are lane C's and are pinned by tests/golden/indicators/indicators.test.ts; here they
   only have to refuse loudly until then.

   Labels are checked through next-intl's own formatter over the real messages, in both locales:
   a legend label is generated from the params the maths receives and names the period's unit,
   and its digits are fmt-v0's — the same in EN and TR. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import {
  INDICATORS,
  INDICATOR_KINDS,
  clampParams,
  labelOf,
  paramsInBounds,
  periodOf,
  warmUp,
  type Interval,
} from '@/domain/indicators'
import { indicatorLabel, type ChartsT } from '@/lib/charts/labels'
import { BB_WIDTHS } from '@/lib/charts/layout-schema'

const ROOT = join(__dirname, '..', '..', '..')
const messages = (l: 'en' | 'tr') => JSON.parse(readFileSync(join(ROOT, 'messages', l, 'charts.json'), 'utf8')) as Record<string, unknown>
const tFor = (l: 'en' | 'tr'): ChartsT => {
  const t = createTranslator({ locale: l, messages: { charts: messages(l) } as never, namespace: 'charts' as never })
  return (key, values) => (t as unknown as (k: string, v?: Record<string, string>) => string)(key, values)
}
const en = tFor('en')
const tr = tFor('tr')

describe('warm-up: bars of the displayed interval before the first value', () => {
  it('matches Appendix B at the defaults', () => {
    const at = Object.fromEntries(INDICATOR_KINDS.map((k) => [k, warmUp(k, INDICATORS[k].defaults as never)]))
    expect(at).toEqual({ sma: 20, ema: 20, bb: 20, rsi: 15, macd: 34, roc: 11, wma: 20, donchian: 20, stdev: 20, hv: 21, linreg: 50, corr: 20, drawdown: 1 })
  })

  it('matches the golden vectors\' first defined index (warm-up − 1)', () => {
    expect(warmUp('sma', { length: 3 })).toBe(3) // SMA(3) first at index 2
    expect(warmUp('rsi', { length: 3 })).toBe(4) // RSI(3) first at index 3
    expect(warmUp('macd', { fast: 2, slow: 4, signal: 2 })).toBe(5) // MACD(2,4,2) signal first at index 4
    expect(warmUp('roc', { length: 2 })).toBe(3) // ROC(2) first at index 2
  })
})

describe('clampParams: untrusted input → params in bounds, or null', () => {
  it('fills defaults, clamps numbers, and refuses a non-number', () => {
    expect(clampParams('sma', {})).toEqual({ length: 20 })
    expect(clampParams('sma', { length: 250 })).toEqual({ length: 200 })
    expect(clampParams('sma', { length: '7' })).toEqual({ length: 7 })
    expect(clampParams('sma', { length: 2.5 })).toBeNull()
    expect(clampParams('sma', { length: '2.5' })).toBeNull()
    expect(clampParams('rsi', { length: 1 })).toEqual({ length: 2 })
    expect(clampParams('roc', { length: 0 })).toEqual({ length: 1 })
    expect(clampParams('macd', { fast: 26, slow: 12 })).toBeNull()
    expect(clampParams('macd', { fast: 5 })).toEqual({ fast: 5, slow: 26, signal: 9 })
  })

  it('snaps the Bollinger width to its 0.5 step inside [0.5, 4], always spelled as BB_WIDTHS spells it', () => {
    expect(clampParams('bb', { width: 2.3 })).toEqual({ length: 20, width: '2.5' })
    expect(clampParams('bb', { width: '9' })).toEqual({ length: 20, width: '4' })
    expect(clampParams('bb', { width: '0' })).toEqual({ length: 20, width: '0.5' })
    expect(clampParams('bb', { width: 'x' })).toBeNull()
    expect(clampParams('bb', { width: Number.NaN })).toBeNull()
    for (let tenths = 0; tenths <= 60; tenths++) {
      const w = clampParams('bb', { width: `${Math.floor(tenths / 10)}.${tenths % 10}` })!.width
      expect(BB_WIDTHS as readonly string[], w).toContain(w)
    }
  })

  it('paramsInBounds holds exactly for what clampParams returns', () => {
    expect(paramsInBounds('sma', { length: 20 })).toBe(true)
    expect(paramsInBounds('sma', { length: 201 })).toBe(false)
    expect(paramsInBounds('bb', { length: 20, width: '2.25' })).toBe(false)
    expect(paramsInBounds('bb', { length: 20, width: '2.5' })).toBe(true)
    expect(paramsInBounds('macd', { fast: 26, slow: 12, signal: 9 })).toBe(false)
  })
})

describe('labelOf: the label is generated from the params the maths receives', () => {
  it('names the period in bars of the interval, with its own singular key', () => {
    expect(labelOf('sma', { length: 20 }, 'day')).toMatchObject({ template: 'ind.label', name: 'ind.sma', code: 'MA', period: { key: 'ind.period.days', n: 20 }, needs: { key: 'ind.period.days', n: 20 } })
    expect(labelOf('rsi', { length: 14 }, 'week')).toMatchObject({ period: { key: 'ind.period.weeks', n: 14 }, needs: { key: 'ind.period.weeks', n: 15 }, warmUp: 15 })
    expect(labelOf('roc', { length: 1 }, 'month')).toMatchObject({ period: { key: 'ind.period.monthsOne', n: 1 }, needs: { key: 'ind.period.months', n: 2 } })
    expect(labelOf('bb', { length: 20, width: '2.5' }, 'day')).toMatchObject({ template: 'ind.labelBb', k: '2.5' })
    expect(labelOf('macd', { fast: 12, slow: 26, signal: 9 }, 'week')).toMatchObject({ template: 'ind.labelMacd', fast: 12, slow: 26, signal: 9, unit: 'ind.unit.weeks', needs: { n: 34 } })
    expect(periodOf('day', 1).key).toBe('ind.period.daysOne')
  })

  it('reads as the spec says in English (e2e test 6 reads the same words)', () => {
    const l = (k: Parameters<typeof labelOf>[0], p: never, iv: Interval) => indicatorLabel(labelOf(k, p, iv), en)
    expect(l('sma', { length: 20 } as never, 'day')).toEqual({
      label: 'Moving average · 20 published days',
      needs: 'Moving average · 20 published days · needs 20 published days',
      end: 'MA 20',
    })
    expect(l('sma', { length: 20 } as never, 'week').label).toBe('Moving average · 20 weeks')
    expect(l('ema', { length: 1 } as never, 'month').label).toBe('Exponential moving average · 1 month')
    expect(l('bb', { length: 20, width: '2.5' } as never, 'day').label).toBe('Bollinger bands · 20 published days · width 2.5')
    expect(l('bb', { length: 20, width: '2' } as never, 'day').end).toBe('BB 20')
    expect(l('rsi', { length: 14 } as never, 'week').needs).toBe('Relative strength (RSI) · 14 weeks · needs 15 weeks')
    expect(l('macd', { fast: 12, slow: 26, signal: 9 } as never, 'day')).toMatchObject({ label: 'MACD · 12, 26, 9 published days', end: 'MACD 12 26 9' })
    expect(l('roc', { length: 200 } as never, 'day').label).toBe('Rate of change · 200 published days')
    // C-M3: a width like Bollinger's, and one with no period at all.
    expect(l('linreg', { length: 50, width: '2' } as never, 'week')).toMatchObject({ label: 'Linear regression channel · 50 weeks · width 2', end: 'LR 50' })
    expect(l('drawdown', {} as never, 'day')).toMatchObject({ label: 'Drawdown from peak', end: 'DD' })
    expect(l('hv', { length: 20 } as never, 'day').needs).toBe('Volatility of changes · 20 published days · needs 21 published days')
  })

  it('prints the same digits in Turkish, in Turkish words', () => {
    const digits = (s: string) => s.replace(/[^\d.,]/g, '')
    for (const kind of INDICATOR_KINDS) {
      for (const iv of ['day', 'week', 'month'] as const) {
        const parts = labelOf(kind, INDICATORS[kind].defaults as never, iv)
        const a = indicatorLabel(parts, en)
        const b = indicatorLabel(parts, tr)
        expect(digits(b.label), `${kind} ${iv}`).toBe(digits(a.label))
        expect(b.end).toBe(a.end)
        expect(b.label).not.toBe(a.label)
      }
    }
    expect(indicatorLabel(labelOf('sma', { length: 20 }, 'day'), tr).label).toBe('Hareketli ortalama · 20 yayımlanmış gün')
  })
})
