/* The report generation decisions the action depends on (Invariants 18 and 22; critic B20):
   refused over 2%; headline suppressed over 0.5% with the delta printed; report_lang fixed
   at generation from the requester's locale; input_hash stable over key order. DB-free. */
import { describe, expect, it } from 'vitest'

import { RESULTS, RUN } from '../../golden/report/fixture'
import { inputHashOf } from '@/lib/report/model'
import { reportT } from '@/lib/report/i18n'
import { generationBlocked, reportLangFor, toViewModel, type FrozenResults } from '@/lib/report/model'
import { present } from '@/lib/report/present'

describe('generateReport decisions', () => {
  it('generation is refused when the worst closed-month delta is above 2%', () => {
    expect(generationBlocked('2.4000')).toBe(true)
    expect(generationBlocked('1.3000')).toBe(false)
    expect(generationBlocked(null)).toBe(false)
  })

  it('a report generated at 1.30% renders with the headline suppressed and the delta printed', () => {
    const vm = toViewModel({ ...RUN('en'), reconDeltaPct: '1.3000', results: { ...RESULTS, recon: { month: '2026-08', deltaPct: '1.3000', verdict: 'warn' } } })
    const p = present(vm, reportT('en'))
    expect(p.headline.suppressed).toMatch(/1\.30%/)
    expect(p.headline.value.o.suppressed).toBeTruthy()
  })

  it('report_lang is the requesting user locale, fixed on the row', () => {
    expect(reportLangFor('tr')).toBe('tr')
    expect(reportLangFor('en')).toBe('en')
    expect(reportLangFor(null)).toBe('en')
    const tr = present(toViewModel(RUN('tr')), reportT('tr'))
    expect(tr.blocks[0].title).toBe('Neyi ölçtük')
  })

  it('input_hash is canonical: key order does not change it, a changed figure does', () => {
    const shuffled = Object.fromEntries(Object.entries(RESULTS).reverse()) as unknown as FrozenResults
    expect(inputHashOf(shuffled)).toBe(inputHashOf(RESULTS))
    expect(inputHashOf({ ...RESULTS, headline: { ...RESULTS.headline, expectedStranded: '517000.000001' } })).not.toBe(inputHashOf(RESULTS))
  })
})
