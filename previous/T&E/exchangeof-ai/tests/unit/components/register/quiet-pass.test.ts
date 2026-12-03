/* The Register's quiet-pass helpers (W1-L2, 24 Sep 2026; BUILD-SPEC §2.3 "W1-L2 Register").

   Rendered to static markup with `createElement` (vitest collects `*.test.ts` only), the way
   ./basis-mix.test.ts renders its component. What each block holds:
     · chart-gate.ts asks the chart's OWN question, so a page never opens a titled region round
       a chart that then draws nothing: five points → no, six equal → no, six that vary → yes,
       and the chart itself agrees (it renders nothing exactly when the gate says no);
     · term-value.tsx reads a term the way the Order Form says it: "Yes" / "No" / "Not stated in
       the Order Form", an enum's gloss with its code in `title` and `data-code`, money through
       <Money>, a date through <Stamp> — never `true`, `unknown` or `take_or_pay`;
     · lib/register/framework.ts names the standard ("IFRS 16"), falling back to the code;
     · sentence.tsx fills a message's `{slots}` with rendered parts, in the language's order;
     · revision-diff.tsx prints a field's label and a formatted value, and folds what is
       machine-shaped (an id, a hash, an object) instead of printing it. */
import { createElement as h, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { LineChart } from '@/components/charts/line-chart'
import { StackedBars } from '@/components/charts/stacked-bars'
import { barsDrawable, lineDrawable } from '@/components/register/chart-gate'
import { RevisionDiff } from '@/components/register/revision-diff'
import { fillParts } from '@/components/register/sentence'
import { termValue, type TermLabels } from '@/components/register/term-value'
import type { CommitmentRow } from '@/lib/queries/register/commitments'
import { FRAMEWORK_NAME, frameworkName } from '@/lib/register/framework'

const html = (node: ReactNode) => renderToStaticMarkup(h(Fragment, null, node))

describe('chart-gate: the page asks the chart its own question', () => {
  const pts = (ys: number[]) => ys.map((y, i) => ({ x: i, y }))
  const line = (ys: number[]) => [{ name: 'a', points: pts(ys) }]
  const draw = (ys: number[]) => html(h(LineChart, { series: line(ys), xLabel: String, yLabel: String, title: 't' }))

  it('a line: five points no, six equal no, six that vary yes — and the chart agrees', () => {
    for (const ys of [[1, 2, 3, 4, 5], [4, 4, 4, 4, 4, 4], [1, 2, 3, 4, 5, 6]]) {
      expect(lineDrawable(line(ys)), ys.join(',')).toBe(draw(ys) !== '')
    }
    expect(lineDrawable(line([1, 2, 3, 4, 5]))).toBe(false)
    expect(lineDrawable(line([4, 4, 4, 4, 4, 4]))).toBe(false)
    expect(lineDrawable(line([1, 2, 3, 4, 5, 6]))).toBe(true)
  })

  it('a line counts distinct x across every series, and a null y is not an observation', () => {
    const observed = [{ name: 'o', points: [{ x: 0, y: 1 }, { x: 1, y: 2 }, { x: 2, y: null }] }]
    const projected = [{ name: 'p', points: [{ x: 2, y: 3 }, { x: 3, y: 4 }, { x: 4, y: 5 }, { x: 5, y: 6 }] }]
    expect(lineDrawable([...observed, ...projected])).toBe(true)
    expect(lineDrawable(observed)).toBe(false)
  })

  it('stacked bars gate on the row totals, and the chart agrees', () => {
    const rows = (totals: number[]) => totals.map((v, x) => ({ x, values: [v / 2, v / 2] }))
    const draw = (totals: number[]) => html(h(StackedBars, { rows: rows(totals), seriesNames: ['a', 'b'], xLabel: String, yLabel: String, title: 't' }))
    for (const totals of [[1, 2, 3, 4, 5], [2, 2, 2, 2, 2, 2], [1, 2, 3, 4, 5, 6]]) {
      expect(barsDrawable(rows(totals)), totals.join(',')).toBe(draw(totals) !== '')
    }
    // Five expiry bands (/register/position) never make a chart.
    expect(barsDrawable(rows([10, 20, 30, 40, 50]))).toBe(false)
  })
  // B1-R: the band and timeline gates went with /register/price and /register/timeline.
})

describe('term-value: a term the way the Order Form says it', () => {
  const L: TermLabels = {
    yes: 'Yes',
    no: 'No',
    notStated: 'Not stated in the Order Form',
    feeNull: 'Not stated, so no exit-cost cap is shown.',
    finalExchangeUsed: 'Final exchange used',
    overage: (c) => ({ list: 'overage at list rate', contracted: 'overage at the contracted rate', unknown: 'not stated' })[c] ?? c,
    rollover: (c) => ({ forfeit: 'forfeited at expiry' })[c] ?? c,
    structure: (c) => ({ take_or_pay: 'paid whether used or not' })[c] ?? c,
  }
  const c = {
    amount: '120000.00',
    currency: 'USD',
    startsOn: '2026-03-01',
    endsOn: '2027-02-28',
    rollover: 'forfeit',
    modelLocked: true,
    lockedModels: ['gpt-4o', 'o3'],
    minDrawPerPeriod: null,
    overageRateBasis: null,
    trueUpRight: null,
    earlyCancelTerms: null,
    terminationFee: null,
    terminationFeeCurrency: null,
    exchangeable: false,
    finalExchangeUsed: false,
    exchangePolicyCliff: '2027-02-01',
    scopeChangeable: true,
    portable: false,
    dedicatedHardware: false,
    economicStructure: 'take_or_pay',
    committedRate: '118.00',
    committedRateUnit: 'per PTU-month',
    committedRateCurrency: 'USD',
  } as unknown as CommitmentRow
  const at = (field: string) => html(termValue(c, field, L))

  it('a yes/no term is Yes, No or "Not stated in the Order Form" — never true, false or unknown', () => {
    expect(at('scope_changeable')).toBe('Yes')
    expect(at('portable')).toBe('No')
    expect(at('dedicated_hardware')).toBe('No')
    expect(at('exchangeable')).toContain('No')
    expect(at('true_up_right')).toContain('Not stated in the Order Form')
    for (const f of ['scope_changeable', 'portable', 'dedicated_hardware', 'exchangeable', 'true_up_right']) {
      expect(at(f), f).not.toMatch(/\btrue\b|\bfalse\b|\bunknown\b|<code/)
    }
  })

  it('an enum is its gloss, the code in title and data-code', () => {
    expect(at('economic_structure')).toMatch(/title="take_or_pay"[^>]*data-code="take_or_pay"[^>]*>paid whether used or not</)
    expect(at('overage_rate_basis')).toMatch(/data-code="unknown"[^>]*>not stated</)
    expect(at('rollover')).toContain('>forfeited at expiry<')
  })

  it('money through <Money>, dates through <Stamp>, a locked model list as words', () => {
    expect(at('amount')).toContain('$120,000.00')
    expect(at('amount')).not.toContain('font-mono')
    expect(at('committed_rate')).toMatch(/\$118\.00.*per PTU-month/)
    expect(at('ends_on')).toMatch(/<time dateTime="2027-02-28"[^>]*>28 Feb 2027<\/time>/)
    expect(at('model_locked')).toContain('gpt-4o, o3')
    expect(at('termination_fee')).toContain('Not stated, so no exit-cost cap is shown.')
    expect(at('min_draw_per_period')).toContain('—')
  })
})

describe('framework: the standard by its name', () => {
  it('names both frameworks and falls back to the code', () => {
    expect(frameworkName('ifrs16')).toBe('IFRS 16')
    expect(frameworkName('asc842')).toBe('ASC 842')
    expect(frameworkName('gaap_x')).toBe('gaap_x')
    expect(Object.keys(FRAMEWORK_NAME).sort()).toEqual(['asc842', 'ifrs16'])
  })
})

describe('fillParts: rendered parts in a message sentence', () => {
  it('puts each part where the template puts it, in either language', () => {
    const b = (s: string) => h('b', null, s)
    expect(html(fillParts('Spending {observed} a day; {required} a day would use it all.', { observed: b('$1'), required: b('$2') }))).toBe(
      'Spending <b>$1</b> a day; <b>$2</b> a day would use it all.',
    )
    expect(html(fillParts('Günde {observed} harcanıyor.', { observed: b('$1') }))).toBe('Günde <b>$1</b> harcanıyor.')
  })

  it('leaves a slot with no part as written, so a missing part shows in review', () => {
    expect(html(fillParts('Blocked: {month} is {value}.', { month: 'August' }))).toBe('Blocked: August is {value}.')
  })
})

describe('RevisionDiff: labels and formatted values, machine shapes folded', () => {
  const render = (changed: { field: string; before: string; after: string }[]) =>
    html(
      h(RevisionDiff, {
        title: 'Version 2',
        changed,
        labels: { none: 'none', fields: { ends_on: 'Ends', amount: 'Amount' }, yes: 'Yes', no: 'No', details: 'Details', currency: 'USD' },
      }),
    )

  it('a field is its label, a date a <Stamp>, money <Money>, a boolean Yes/No — and no mono', () => {
    const out = render([
      { field: 'ends_on', before: '"2027-02-28"', after: '"2027-05-31"' },
      { field: 'amount', before: '"120000.00"', after: '"150000.00"' },
      { field: 'exchangeable', before: 'false', after: 'true' },
    ])
    expect(out).toContain('>Ends<')
    expect(out).toContain('28 Feb 2027')
    expect(out).toContain('$150,000.00')
    expect(out).toContain('>Yes<')
    expect(out).not.toMatch(/font-mono|"2027-02-28"<|>true<|>false</)
  })

  it('an id or an object is one step away in a closed fold, never on the row', () => {
    const out = render([
      { field: 'verified_by', before: 'null', after: '"0b6f3c1e-4a2d-4f7e-9c11-2d3e4f5a6b7c"' },
      { field: 'clause_refs', before: '{}', after: '{"amount":{"page":1}}' },
    ])
    // The id after (null before is the dash), and the object before and after.
    expect(out.match(/<details data-fold="revision-value"/g) ?? []).toHaveLength(3)
    expect(out).toMatch(/<details[^>]*>(?:(?!<\/details>)[\s\S])*0b6f3c1e-4a2d-4f7e-9c11-2d3e4f5a6b7c/)
    expect(out).not.toMatch(/<details[^>]*\bopen\b/)
  })
})
