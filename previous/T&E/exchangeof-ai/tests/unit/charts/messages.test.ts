/* messages/{en,tr}/charts.json — the `charts` namespace, written whole by lane K0 from spec
   Appendix A. What this pins beyond merge-messages (which already fails on a missing key or a
   placeholder mismatch):
     · every value compiles and formats in next-intl's own ICU formatter, in both locales;
     · no value holds a digit outside a placeholder (numbers arrive through count()/dateOnly());
     · every key the contract code names — labelOf's keys, the reconcile notices, the interval,
       type, scale, compare, panel and range words — exists, so no chart can render a key path. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import { INDICATOR_KINDS, INTERVALS, labelOf, INDICATORS } from '@/domain/indicators'
import { CHART_TYPES, COMPARE_MODES, PANEL_TABS, SCALES } from '@/lib/charts/types'
import type { ChartNotice } from '@/lib/charts/url'

const ROOT = join(__dirname, '..', '..', '..')
type Tree = { [k: string]: string | Tree }
const load = (l: 'en' | 'tr'): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', l, 'charts.json'), 'utf8')) as Tree
const flat = (t: Tree, p = ''): [string, string][] => Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : flat(v, `${p}${k}.`)))
const EN = new Map(flat(load('en')))
const TR = new Map(flat(load('tr')))
const holes = (s: string) => [...s.matchAll(/\{\s*([A-Za-z0-9_]+)\s*\}/g)].map((m) => m[1]!).sort()

describe('charts.json', () => {
  it('holds every Appendix A key, the same set in both locales, with the same placeholders', () => {
    // 217 Appendix A keys + 9 lane C added for names the spec left unnamed: toolbar.label,
    // panel.{label,close,published,method,revisedAt}, indicators.none, legend.period.{week,month};
    // + 11 at C-M2: draw.{limit,moveHint,inkStrong,inkSoft}, ind.{activityWeekly,activityWeekOnly},
    // indicators.{apply,save,setsEmpty,setsDeviceOnly,setsLimit}; + 9 at C-M3: ind.{wma,donchian,
    // stdev,hv,linreg,corr,drawdown,labelPlain,needsCompare}, type.{hlcArea,areaNeedsWeek},
    // panel.{maximise,restore}; + 1 at the phase-1 fix: draw.hintEnter (placing from the keyboard);
    // + 8 at lane CA (founder answer 1, 25 Sep 2026): access.{customersOnly,verify,verifyLink,
    // twoStep,twoStepLink,acting}, link.{priceChart,paletteItem}.
    expect(EN.size).toBe(259)
    expect([...TR.keys()].sort()).toEqual([...EN.keys()].sort())
    for (const [k, v] of EN) expect(holes(TR.get(k)!), k).toEqual(holes(v))
  })

  it('no value holds a digit outside a placeholder', () => {
    for (const [k, v] of [...EN, ...TR]) expect(v.replace(/\{[^}]*\}/g, ''), k).not.toMatch(/\d/)
  })

  it('every value compiles and formats in next-intl, in both locales', () => {
    for (const l of ['en', 'tr'] as const) {
      const t = createTranslator({ locale: l, messages: { charts: load(l) } as never, namespace: 'charts' as never }) as unknown as (k: string, v?: Record<string, string>) => string
      for (const [k, v] of l === 'en' ? EN : TR) {
        const values = Object.fromEntries(holes(v).map((h) => [h, `<${h}>`]))
        const out = t(k, values)
        expect(out, `${l} ${k}`).not.toContain(`charts.${k}`)
        for (const h of holes(v)) expect(out, `${l} ${k}`).toContain(`<${h}>`)
      }
    }
  })

  it('has every key the contract code names', () => {
    const named = new Set<string>([
      'ind.needs',
      'mode.toTechnical',
      'mode.toSimple',
      'legend.index',
      'legend.assessment',
      'range.months',
      'range.years',
      'range.ytd',
      'range.all',
      ...INTERVALS.map((i) => `interval.${i}`),
      ...CHART_TYPES.map((c) => `type.${c}`),
      ...SCALES.map((s) => `scale.${s}`),
      ...COMPARE_MODES.map((c) => `compare.${c}`),
      ...PANEL_TABS.map((p) => `panel.${p}`),
      ...(['type.candlesNeedWeek', 'scale.pctNotice', 'compare.needsSameUnit', 'indicators.limit', 'indicators.panesLimit'] satisfies ChartNotice[]),
      // lib/charts/entitlement.ts `accessLine`, and the chart links (decisions A-CA3).
      'access.customersOnly',
      'access.verify',
      'access.verifyLink',
      'access.twoStep',
      'access.twoStepLink',
      'access.acting',
      'link.priceChart',
      'link.paletteItem',
    ])
    for (const kind of INDICATOR_KINDS) {
      for (const iv of INTERVALS) {
        for (const n of [1, 2]) {
          const p = labelOf(kind, { ...INDICATORS[kind].defaults, length: n } as never, iv)
          named.add(p.template).add(p.name).add(p.needs.key)
          if ('period' in p) named.add(p.period.key)
          if ('unit' in p) named.add(p.unit)
        }
      }
    }
    const missing = [...named].filter((k) => !EN.has(k))
    expect(missing).toEqual([])
  })

  it('a key is a leaf, never a branch, and the singular forms exist beside their plurals', () => {
    for (const k of ['ind.period.days', 'ind.period.daysOne', 'measure.days', 'measure.daysOne', 'measure.published', 'measure.publishedOne', 'legend.days', 'legend.oneDay']) {
      expect(EN.has(k), k).toBe(true)
    }
  })
})
