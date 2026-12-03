/* domain/copygate — integrity.md §3.17, ADR-19. Tests: each deny group; scope relaxation;
   the unfilled-placeholder failure. */
import { describe, expect, it } from 'vitest'
import { assertCleanForUi, checkCopy, checkNumberFormatSource } from '@/domain/copygate'

describe('domain/copygate checkCopy — each deny group fires', () => {
  it('group A — Howey / expectation-of-profits language', () => {
    expect(checkCopy('lock in your rate today').some((v) => v.group === 'A')).toBe(true)
  })
  it('group B — accounting-compulsion ("provision", word-bounded)', () => {
    const violations = checkCopy('your auditor requires a provision for this')
    expect(violations.some((v) => v.group === 'B' && v.rule.includes('provision'))).toBe(true)
  })
  it('group B — "provision_relevant_usd" as an identifier does NOT match (word-boundary)', () => {
    expect(checkCopy('provision_relevant_usd is a column name').some((v) => v.group === 'B')).toBe(false)
  })
  it('group C — savings / price-led language', () => {
    expect(checkCopy('guaranteed savings on every transfer').some((v) => v.group === 'C')).toBe(true)
  })
  it('group D — provider ToS / credit-transfer language', () => {
    expect(checkCopy('we buy credits from sellers').some((v) => v.group === 'D')).toBe(true)
  })
  it('group E — grey-market register', () => {
    expect(checkCopy('a secondary market for capacity').some((v) => v.group === 'E')).toBe(true)
  })
  it('group F — dealer / principal language', () => {
    expect(checkCopy("we'll quote you a firm number").some((v) => v.group === 'F')).toBe(true)
  })
  it('group G — operating-status, fires in default scope', () => {
    expect(checkCopy('we operate the venue').some((v) => v.group === 'G')).toBe(true)
  })
  it('group H — competitor naming', () => {
    expect(checkCopy('unlike Touchmark, we...').some((v) => v.group === 'H')).toBe(true)
  })
  it('group I — retired positioning', () => {
    expect(checkCopy('think of it as an ad exchange').some((v) => v.group === 'I')).toBe(true)
  })
  it('group J — house style', () => {
    expect(checkCopy('a seamless, revolutionizing experience').some((v) => v.group === 'J')).toBe(true)
  })
  it('group K — unfilled placeholder markers', () => {
    expect(checkCopy('TODO_COPY: write this section').some((v) => v.group === 'K')).toBe(true)
  })
  it('group TR — the founder seed set, tagged EST', () => {
    const violations = checkCopy('garantili tasarruf imkanı')
    expect(violations.some((v) => v.group === 'TR' && v.tag === 'EST')).toBe(true)
  })
  it('a savings-percentage PATTERN fires even with an en dash range', () => {
    expect(checkCopy('Save 30–70% versus list').some((v) => v.rule.startsWith('PATTERN'))).toBe(true)
  })
})

describe('domain/copygate checkCopy — ADR-19 scope relaxation', () => {
  it('group G is a violation in default scope', () => {
    expect(checkCopy('we publish an index of prices', { scope: 'default' }).some((v) => v.group === 'G')).toBe(true)
  })
  it('group G is relaxed in index scope', () => {
    expect(checkCopy('we publish an index of prices', { scope: 'index' }).some((v) => v.group === 'G')).toBe(false)
  })
  it('group G is relaxed in desk scope', () => {
    expect(checkCopy('we operate the desk', { scope: 'desk' }).some((v) => v.group === 'G')).toBe(false)
  })
  it('a non-G violation still fires inside a relaxed scope', () => {
    expect(checkCopy('we operate the desk with guaranteed savings', { scope: 'desk' }).some((v) => v.group === 'C')).toBe(true)
  })
})

describe('domain/copygate checkCopy — placeholder failure', () => {
  it('{{TR_DENYLIST_PENDING}} fails as an unfilled placeholder', () => {
    const violations = checkCopy('{{TR_DENYLIST_PENDING}}')
    expect(violations.some((v) => v.rule.startsWith('PATTERN'))).toBe(true)
  })
  it('clean text has zero violations', () => {
    expect(checkCopy('Your Anthropic Priority Tier commitment expires in 42 days.')).toEqual([])
  })
})

describe('domain/copygate checkNumberFormatSource', () => {
  it('flags .toFixed(', () => {
    expect(checkNumberFormatSource('const s = amount.toFixed(2)').length).toBeGreaterThan(0)
  })
  it('flags toLocaleString', () => {
    expect(checkNumberFormatSource('value.toLocaleString()').length).toBeGreaterThan(0)
  })
  it('flags Intl.NumberFormat', () => {
    expect(checkNumberFormatSource('new Intl.NumberFormat().format(v)').length).toBeGreaterThan(0)
  })
  it('flags a bare Number( on what the caller knows is a money path', () => {
    expect(checkNumberFormatSource('const n = Number(row.amount)').length).toBeGreaterThan(0)
  })
  it('clean source has zero findings', () => {
    expect(checkNumberFormatSource("import { num } from '@/lib/fmt'")).toEqual([])
  })
})

describe('domain/copygate assertCleanForUi', () => {
  it('throws on a denylisted runtime string', () => {
    expect(() => assertCleanForUi('this is a guaranteed savings opportunity')).toThrow()
  })
  it('passes a clean runtime string through silently', () => {
    expect(() => assertCleanForUi('Realised committed rate exceeds the same-mix list replay.')).not.toThrow()
  })
})
