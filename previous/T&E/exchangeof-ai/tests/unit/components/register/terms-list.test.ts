/* <TermsList> (W3-L2, 26 Sep 2026; w3-register.md §4.2 item 5, §4.3; BUILD-SPEC-W3-7 V5, §8.1).

   Rendered to static markup (vitest collects `*.test.ts` only). What it holds:
     · verify mode draws ONE `[data-verify-row]` per `VERIFIABLE_TERMS` row, in the one list's
       order, in three groups — The money, The exits, Where and how it can be used — and the
       basics drawn with the terms carry `data-term-basic`, never `data-verify-row`;
     · a term reads one of four ways, and "Not entered yet" is never "the Order Form doesn't say"
       (plan F5): pending, silent with and without a value, uncited, cited;
     · "No citation" is foreground at 14/500 in verify mode, and a quiet second line on the record;
     · no chip, no hue, no link on a term row. */
import { createElement as h, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { TermsList, pendingIn, termLines, type TermLine, type TermSection, type TermsListWords } from '@/components/register/terms-list'
import { TERM_GROUPS, VERIFIABLE_TERMS, type TermGroup } from '@/domain/register/terms'

const html = (node: ReactNode) => renderToStaticMarkup(h(Fragment, null, node))

const WORDS: TermsListWords = {
  notEntered: 'Not entered yet',
  noCitation: 'No citation',
  silent: 'The Order Form doesn’t say',
  unstated: 'Not stated in the Order Form',
  citation: (page, quote) => (page === null ? `“${quote}”` : `Page ${page} · “${quote}”`),
}

/** A commitment's stored terms, every one answered. */
const RAW: Record<string, unknown> = {
  amount: '90000.00',
  starts_on: '2026-03-01',
  ends_on: '2027-01-10',
  committed_rate: '0.024',
  min_draw_per_period: null,
  overage_rate_basis: 'list',
  termination_fee: '5000.00',
  rollover: 'forfeit',
  true_up_right: false,
  early_cancel_terms: 'No termination for convenience.',
  model_locked: false,
  exchangeable: false,
  final_exchange_used: false,
  exchange_policy_cliff: null,
  economic_structure: 'prepaid',
  dedicated_hardware: false,
  instrument: 'openai_capacity',
  region: 'us-east',
  data_class: null,
  scope_changeable: false,
  portable: null,
  promotional: false,
}

function sections(pending: string[], clauseRefs: Record<string, { page?: number | null; quote?: string | null; unknown?: boolean }>, raw = RAW): TermSection[] {
  return TERM_GROUPS.map((group: TermGroup) => ({
    group,
    title: group,
    lines: termLines({
      group,
      pending,
      clauseRefs,
      label: (term) => term.key,
      raw: (k) => raw[k],
      value: (k) => `v:${k}`,
      note: (k) => (k === 'instrument' ? 'Follows the provider.' : undefined),
    }),
  }))
}

const rowOf = (out: string, key: string): string => {
  const at = out.indexOf(`data-verify-row="${key}"`)
  expect(at, key).toBeGreaterThan(-1)
  // The row runs to the start of the next row (or the end).
  const next = out.indexOf('data-verify-row=', at + 1)
  return out.slice(at, next === -1 ? undefined : next)
}

describe('TermsList: one list, every row, three groups', () => {
  it('verify mode draws one [data-verify-row] per VERIFIABLE_TERMS row, in order, in three groups', () => {
    const out = html(h(TermsList, { sections: sections([], {}), mode: 'verify', words: WORDS }))
    const keys = [...out.matchAll(/data-verify-row="([a-z_]+)"/g)].map((m) => m[1])
    expect(keys).toEqual(VERIFIABLE_TERMS.map((t) => t.key))
    const groups = [...out.matchAll(/data-term-group="([a-z]+)"/g)].map((m) => m[1])
    expect(groups).toEqual(['money', 'exits', 'where'])
    expect(out).toContain('data-terms-list="verify"')
  })

  it('a basic drawn with the terms is data-term-basic, never a verify row', () => {
    const basic: TermLine = { key: null, label: 'Provider', value: 'OpenAI', state: 'basic', hasValue: true }
    const [money, ...rest] = sections([], {})
    const out = html(h(TermsList, { sections: [{ ...money!, lines: [basic, ...money!.lines] }, ...rest], mode: 'verify', words: WORDS }))
    expect(out.match(/data-term-basic/g) ?? []).toHaveLength(1)
    expect(out.match(/data-verify-row=/g) ?? []).toHaveLength(VERIFIABLE_TERMS.length)
  })

  it('the record draws The money and The exits side by side from 1280 px', () => {
    const [money, exits] = sections([], {})
    const out = html(h(TermsList, { sections: [money!, exits!], mode: 'record', words: WORDS }))
    expect(out).toContain('xl:grid-cols-2')
    expect(out).not.toContain('data-term-group="where"')
  })
})

describe('TermsList: the four ways a term reads', () => {
  const refs = {
    amount: { page: 2, quote: 'USD 90,000 payable in advance' },
    ends_on: { unknown: true },
    portable: { unknown: true },
    starts_on: { quote: 'The term begins on 1 March 2026' },
  }

  it('pending reads "Not entered yet" and nothing under it — never the Order Form not saying', () => {
    const out = html(h(TermsList, { sections: sections(['committed_rate'], refs), mode: 'verify', words: WORDS }))
    const row = rowOf(out, 'committed_rate')
    expect(row).toContain('data-term-state="pending"')
    expect(row).toContain('>Not entered yet<')
    expect(row).not.toContain('doesn’t say')
    expect(row).not.toContain('No citation')
    expect(pendingIn(sections(['committed_rate', 'region'], refs).flatMap((s) => s.lines))).toBe(2)
  })

  it('silent: with no answer the value says so; under an entered value, one quiet line says it', () => {
    const out = html(h(TermsList, { sections: sections([], refs), mode: 'verify', words: WORDS }))
    const portable = rowOf(out, 'portable')
    expect(portable).toContain('data-term-state="silent"')
    expect(portable).toContain('data-clause-unknown="portable"')
    expect(portable).toContain('>The Order Form doesn’t say<')
    const ends = rowOf(out, 'ends_on')
    expect(ends).toContain('>v:ends_on<')
    expect(ends).toMatch(/data-clause-unknown="ends_on">Not stated in the Order Form</)
  })

  it('cited: "Page 2 · “quote”", or the quote alone when no page is recorded', () => {
    const out = html(h(TermsList, { sections: sections([], refs), mode: 'record', words: WORDS }))
    expect(rowOf(out, 'amount')).toContain('data-clause-ref="amount">Page 2 · “USD 90,000 payable in advance”<')
    expect(rowOf(out, 'starts_on')).toContain('data-clause-ref="starts_on">“The term begins on 1 March 2026”<')
  })

  it('uncited: "No citation" in foreground at 14/500 in verify mode, nothing on the record (plan 3a)', () => {
    const verify = rowOf(html(h(TermsList, { sections: sections([], refs), mode: 'verify', words: WORDS })), 'committed_rate')
    expect(verify).toContain('data-term-state="uncited"')
    expect(verify).toMatch(/data-no-citation="committed_rate" class="text-body font-medium text-foreground">No citation</)
    const record = rowOf(html(h(TermsList, { sections: sections([], refs), mode: 'record', words: WORDS })), 'committed_rate')
    expect(record).toContain('data-term-state="uncited"')
    expect(record).not.toContain('No citation')
  })

  it('a term that carries no citation reads entered, with its own note (the capacity type)', () => {
    const out = html(h(TermsList, { sections: sections([], refs), mode: 'verify', words: WORDS }))
    const instrument = rowOf(out, 'instrument')
    expect(instrument).toContain('data-term-state="entered"')
    expect(instrument).toContain('Follows the provider.')
    expect(rowOf(out, 'promotional')).toContain('data-term-state="entered"')
  })

  it('a list whose answer is "unknown" and a tri left unknown have no answer; a flag always has one', () => {
    const out = html(h(TermsList, { sections: sections([], {}, { ...RAW, rollover: 'unknown', true_up_right: null }), mode: 'verify', words: WORDS }))
    expect(rowOf(out, 'rollover')).toContain('>The Order Form doesn’t say<')
    expect(rowOf(out, 'true_up_right')).toContain('>The Order Form doesn’t say<')
    expect(rowOf(out, 'exchangeable')).toContain('>v:exchangeable<')
  })

  it('draws no chip, no hue, no link and no underline on a term row', () => {
    const out = html(h(TermsList, { sections: sections(['region'], refs), mode: 'verify', words: WORDS }))
    expect(out).not.toMatch(/data-state-chip|<a |underline|text-(red|green|amber|blue|yellow)-|text-destructive/)
  })
})
