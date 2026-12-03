/* The report view-model: Invariant 18's suppressions, block 8 never empty, the machine
   surfaces carrying every figure, and legacy rows rendered honestly. */
import { describe, expect, it } from 'vitest'

import { RESULTS, RUN, SUPPRESSED, LEGACY } from '../../golden/report/fixture'
import { reportCsv } from '@/lib/report/csv'
import { reportJson } from '@/lib/report/json'
import { departmentOfResults, dollarSuppression, figuresOf, generationBlocked, inputHashOf, mixLiteral, reconVerdict, reportSubject, toViewModel, STANDING_GAPS } from '@/lib/report/model'
import { reportT } from '@/lib/report/i18n'
import { flatten, present } from '@/lib/report/present'
import { uncommencedSchedule } from '@/lib/report/model'

describe('reconciliation bands (16 §5.3 check 10)', () => {
  it('≤0.5 pass · ≤2 warn · >2 block · null unknown', () => {
    expect(reconVerdict('0.5')).toBe('pass')
    expect(reconVerdict('0.5001')).toBe('warn')
    expect(reconVerdict('2')).toBe('warn')
    expect(reconVerdict('2.0001')).toBe('block')
    expect(reconVerdict('-2.5')).toBe('block')
    expect(reconVerdict(null)).toBe('unknown')
  })
  it('generation is blocked only above 2%', () => {
    expect(generationBlocked('2')).toBe(false)
    expect(generationBlocked('2.01')).toBe(true)
  })
  it('dollar figures are withheld when the delta is NULL or above 0.5%', () => {
    expect(dollarSuppression(null)).toEqual({ reason: 'recon_delta_unknown', deltaPct: null })
    expect(dollarSuppression('0.5')).toBeNull()
    expect(dollarSuppression('0.51')).toEqual({ reason: 'recon_delta_over_band', deltaPct: '0.51' })
  })
})

describe('toViewModel', () => {
  it('passes the headline through when reconciled', () => {
    const vm = toViewModel(RUN('en'))
    expect(vm.block0.expected.value).toBe('517000.000000')
    expect(vm.block0.expected.suppressed).toBeUndefined()
    expect(vm.block0.lockPassed).toBe(true)
  })

  it('suppressed headline: every computed dollar figure is withheld; rates are not', () => {
    const vm = toViewModel(SUPPRESSED('en'))
    expect(vm.suppression?.reason).toBe('recon_delta_over_band')
    expect(vm.block0.expected.suppressed).toBeTruthy()
    expect(vm.block4.rows[0].p50.suppressed).toBeTruthy()
    expect(vm.block6.blast[0].monthlyDelta.suppressed).toBeTruthy()
    expect(vm.block9.spread[0].total.suppressed).toBeTruthy()
    expect(vm.block5.blended.suppressed).toBeUndefined()
    const text = flatten(present(vm, reportT('en'))).join('\n')
    expect(text).not.toMatch(/\$517,000/)
    expect(text).toMatch(/0\.70%/)
  })

  it('the basis-mix rule greys the spread dollar in block 9 beside its literal mix, and keeps it out of block 6', () => {
    const vm = toViewModel(RUN('en'))
    expect(vm.block9.spread[0].headlineWithheld).toBe(true)
    expect(vm.block9.spread[0].total.suppressed).toBeUndefined()
    expect(vm.block9.spread[0].mixLiteral).toBe('reference_basis_mix: {posted_rate: 1.00}')
    expect(figuresOf(vm).filter((f) => f.block === 6).map((f) => f.slot)).not.toContain('spread_total')
  })

  it('a refused forecast is unmeasurable, never zero', () => {
    const refused = toViewModel(RUN('en')).block4.rows.find((r) => r.refused)
    expect(refused?.p50.value).toBe('unmeasurable')
  })

  it('TRY figures carry a USD reference', () => {
    const vm = toViewModel(RUN('en'))
    const tryRow = vm.block2.rows.find((r) => r.amount.unit === 'TRY')
    expect(tryRow?.amount.usdRef).toBe('643902.44')
  })

  it('block 8 is never empty: the standing dtok-v0 gaps are always present', () => {
    for (const run of [RUN('en'), SUPPRESSED('tr'), LEGACY('en')]) {
      const codes = toViewModel(run).block8.gaps.map((g) => g.code)
      for (const g of STANDING_GAPS) expect(codes).toContain(g.code)
    }
  })

  it('report_lang comes from the row, never from the viewer', () => {
    expect(toViewModel(RUN('tr')).lang).toBe('tr')
    expect(toViewModel({ ...RUN('en'), reportLang: 'de' }).lang).toBe('en')
  })

  it('a legacy row is marked and renders only what was frozen', () => {
    const vm = toViewModel(LEGACY('en'))
    expect(vm.legacy).toBe(true)
    expect(vm.block2.rows).toHaveLength(0)
    expect(vm.block8.gaps[0].code).toBe('legacy_run_shape')
    expect(vm.suppression?.reason).toBe('recon_delta_unknown')
  })
})

describe('machine surfaces', () => {
  it('CSV and JSON carry every figure the view-model has, at full precision', () => {
    const vm = toViewModel(RUN('en'))
    const n = figuresOf(vm).length
    expect(reportCsv(vm).trim().split('\n')).toHaveLength(n + 1)
    const j = reportJson(vm)
    expect(j.figures).toHaveLength(n)
    expect(j.figures[0]).toMatchObject({ value: '517000.000000', unit: 'USD', data_quality: 'derived' })
    expect(j.report_lang).toBe('en')
    expect(j.input_hash).toBe(RUN('en').inputHash)
  })
  it('a suppressed figure has an empty value and a reason in the machine form', () => {
    const j = reportJson(toViewModel(SUPPRESSED('en')))
    expect(j.figures[0]).toMatchObject({ value: null, suppressed_reason: 'recon_delta_over_band' })
  })
})

/* debt #84 (Round 4 · Part 2): a report FOR one department. The department rides in the frozen
   results (`results.department`, its name as it read at generation) and in `params.departmentId`;
   a whole-company report carries no department key at all, so its canonical JSON, its input_hash
   and its JSON surface are byte for byte what they were. */
describe('a report for one department (#84)', () => {
  const PLATFORM = { id: '44444444-4444-4444-8444-444444444444', name: 'Platform' }
  const FOR_PLATFORM = () => ({ ...RUN('en'), results: { ...RESULTS, department: PLATFORM } })

  it('departmentOfResults reads the frozen department, and only a well-formed one', () => {
    expect(departmentOfResults({ ...RESULTS, department: PLATFORM })).toEqual(PLATFORM)
    expect(departmentOfResults({ department: { id: PLATFORM.id.toUpperCase(), name: 'Platform' } })).toEqual(PLATFORM)
    for (const bad of [RESULTS, null, undefined, {}, { department: null }, { department: 'Platform' }, { department: { id: 'x', name: 'Platform' } }, { department: { id: PLATFORM.id, name: '  ' } }, { department: { id: PLATFORM.id } }]) {
      expect(departmentOfResults(bad), JSON.stringify(bad)).toBeNull()
    }
    // A legacy row never claims a department.
    expect(departmentOfResults(LEGACY('en').results)).toBeNull()
  })

  it('the view-model names it; a whole-company or legacy report is for nobody in particular', () => {
    expect(toViewModel(FOR_PLATFORM()).department).toEqual(PLATFORM)
    expect(toViewModel(RUN('en')).department).toBeNull()
    expect(toViewModel(LEGACY('en')).department).toBeNull()
  })

  it('the title names the company, then the department — in both report languages', () => {
    expect(reportSubject('Golden Fixture Ltd', PLATFORM)).toBe('Golden Fixture Ltd · Platform')
    expect(reportSubject('Golden Fixture Ltd', null)).toBe('Golden Fixture Ltd')
    for (const lang of ['en', 'tr'] as const) {
      const scoped = present(toViewModel({ ...FOR_PLATFORM(), reportLang: lang }), reportT(lang))
      const whole = present(toViewModel(RUN(lang)), reportT(lang))
      expect(scoped.docTitle).toContain('Golden Fixture Ltd · Platform')
      expect(whole.docTitle).toContain('Golden Fixture Ltd')
      expect(whole.docTitle).not.toContain('·')
      expect(flatten(scoped)[0]).toBe(scoped.docTitle)
    }
  })

  it('the JSON names the department of a scoped report, and a whole-company report has no key for it', () => {
    expect(reportJson(toViewModel(FOR_PLATFORM()))).toMatchObject({ department: PLATFORM })
    expect('department' in reportJson(toViewModel(RUN('en')))).toBe(false)
  })

  it('the department is inside the hash: a scoped report cannot pass for the whole company, and a whole-company hash is unchanged', () => {
    const scoped = inputHashOf({ ...RESULTS, department: PLATFORM })
    expect(scoped).not.toBe(inputHashOf(RESULTS))
    expect(inputHashOf({ ...RESULTS, department: { ...PLATFORM, name: 'Research' } })).not.toBe(scoped)
    expect(Object.keys(RESULTS)).not.toContain('department')
  })

  it('the figures are the frozen ones either way: scoping happens at generation, never at render', () => {
    expect(figuresOf(toViewModel(FOR_PLATFORM())).map((f) => f.slot)).toEqual(figuresOf(toViewModel(RUN('en'))).map((f) => f.slot))
  })
})

describe('helpers', () => {
  it('mixLiteral sorts and prints two decimals', () => {
    expect(mixLiteral({ posted_rate: '0.6', desk_brokered: '0.4' })).toBe('reference_basis_mix: {desk_brokered: 0.40, posted_rate: 0.60}')
    expect(mixLiteral({})).toBe('reference_basis_mix: {}')
  })
  it('uncommenced schedule pro-rates by calendar days and sums to the amount', () => {
    const s = uncommencedSchedule([{ startsOn: '2026-10-01', endsOn: '2027-09-30', amountUsd: '365000' }])
    expect(s.map((x) => x.fiscalYear)).toEqual(['FY2026', 'FY2027'])
    expect(s[0].amountUsd).toBe('92000')
    expect(s[1].amountUsd).toBe('273000')
    void RESULTS
  })
})
