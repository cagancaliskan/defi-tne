/* The term flow's rules (W3-L3, 26 Sep 2026; w3-register.md §4.5, W3-D1, W3-D4; BUILD-SPEC-W3-7 V5).

   components/register/term-fields.ts is what the edit page reads to decide which term a screen
   shows, where Save and Skip go, what the count line says, and what a term's inputs start with.
   These are the promises it keeps:
     · Finish visits only the terms still pending, in the one order, and never wraps; Edit walks
       the basics and then every term;
     · while a SELL term is pending, Finish on a sell term walks the sell terms only and lands on
       the record after the last (the transfer walk Z5–Z7, 10 Oct 2026); the count line then
       counts the sell terms;
     · Skip leaves the term pending — its next is the next pending AFTER it, not itself;
     · a pending term starts EMPTY: the column's `false` / `unknown` is a default nobody chose
       (A3 W3-D1), so "No" is never pre-selected on a question nobody answered;
     · a rate's unit is a code shown by its words, and an unknown code keeps its place. */
import { describe, expect, it } from 'vitest'

import { PENDING_TERMS, TERM_ORDER } from '@/domain/register/terms'
import {
  BASICS_STEP,
  ORDER_FORM_UPLOAD,
  RATE_UNITS,
  camelOf,
  citable,
  clausePrefill,
  countLineOf,
  flowModeOf,
  flowPlan,
  hintKeyOf,
  isSellTerm,
  kindOf,
  openingStep,
  sellPhase,
  stateOf,
  stepOf,
  termPrefill,
  unitKeyOf,
  type TermSource,
} from '@/components/register/term-fields'
import { routes } from '@/lib/routes'

const ALL = [...PENDING_TERMS]
const CLIFF = '2027-02-01'

const row = (over: Partial<TermSource> = {}): TermSource => ({
  currency: 'USD',
  provider: 'openai',
  committedRate: '0.0240000000',
  committedRateUnit: 'per_mtok',
  committedRateCurrency: 'USD',
  minDrawPerPeriod: null,
  overageRateBasis: 'list',
  terminationFee: null,
  rollover: 'unknown',
  trueUpRight: false,
  earlyCancelTerms: null,
  modelLocked: true,
  lockedModels: ['gpt-5', 'gpt-5-mini'],
  exchangeable: false,
  finalExchangeUsed: false,
  exchangePolicyCliff: null,
  economicStructure: 'prepaid',
  dedicatedHardware: false,
  region: 'us-east',
  dataClass: 'D2',
  scopeChangeable: null,
  portable: true,
  promotional: false,
  ...over,
})

describe('which step the edit page opens on', () => {
  it('reads the basics and every pending-able term from ?term=, and nothing else', () => {
    expect(stepOf('basics')).toBe(BASICS_STEP)
    for (const k of PENDING_TERMS) expect(stepOf(k)).toBe(k)
    for (const k of ['amount', 'starts_on', 'ends_on', 'instrument', '', 'x', null, 3]) expect(stepOf(k)).toBeNull()
  })

  it('finish opens on the first pending term; edit on the basics; the upload answer on the basics', () => {
    expect(openingStep(null, ['portable', 'committed_rate'], false)).toBe('committed_rate')
    expect(openingStep(null, [], false)).toBe(BASICS_STEP)
    expect(openingStep(null, ['committed_rate'], true)).toBe(BASICS_STEP)
    expect(openingStep('rollover', ['committed_rate'], true), 'an asked-for step wins').toBe('rollover')
    expect(openingStep('instrument', ['region'], false), 'nobody enters the instrument').toBe('region')
  })

  it('the mode is finish while anything is pending', () => {
    expect(flowModeOf(ALL)).toBe('finish')
    expect(flowModeOf([])).toBe('edit')
    expect(flowModeOf(['not_a_term']), 'an unknown key is not a pending term').toBe('edit')
  })
})

describe('where Save and next, and Skip for now, go', () => {
  it('finish: Save goes to the next PENDING term after this one; the last goes back to the record', () => {
    const pending = ['overage_rate_basis', 'rollover', 'portable']
    expect(flowPlan('overage_rate_basis', pending, 'finish')).toEqual({ afterSave: 'rollover', afterSkip: 'rollover' })
    expect(flowPlan('rollover', pending, 'finish')).toEqual({ afterSave: 'portable', afterSkip: 'portable' })
    expect(flowPlan('portable', pending, 'finish')).toEqual({ afterSave: null, afterSkip: null })
  })

  it('the sell phase: a sell term goes to the next pending SELL term, then to the record — never to a detail term (walk Z5–Z7)', () => {
    // A fresh commitment: every term pending. The flow is committed rate → model lock → record.
    expect(sellPhase('committed_rate', ALL, 'finish')).toBe(true)
    expect(flowPlan('committed_rate', ALL, 'finish')).toEqual({ afterSave: 'model_locked', afterSkip: 'model_locked' })
    expect(flowPlan('model_locked', ALL, 'finish'), 'after the second sell term: the record, whose button is Put it on offer').toEqual({ afterSave: null, afterSkip: null })
    // Only the rate is missing: its save is the last; a skip leaves it for the record.
    expect(flowPlan('committed_rate', ['committed_rate', 'rollover', 'portable'], 'finish')).toEqual({ afterSave: null, afterSkip: null })
    // The model lock was skipped earlier; the rate's save goes back to the record (never wraps).
    expect(flowPlan('model_locked', ['committed_rate', 'model_locked'], 'finish')).toEqual({ afterSave: null, afterSkip: null })
  })

  it('outside the sell phase a sell term is an ordinary step', () => {
    // No sell term pending: an entered sell term reached by "Go to a term" walks on to the details.
    expect(sellPhase('committed_rate', ['rollover', 'portable'], 'finish')).toBe(false)
    expect(flowPlan('committed_rate', ['rollover', 'portable'], 'finish').afterSave).toBe('rollover')
    // A detail term with a sell term pending is not the sell phase either.
    expect(sellPhase('rollover', ['committed_rate', 'rollover'], 'finish')).toBe(false)
    expect(sellPhase(BASICS_STEP, ALL, 'finish')).toBe(false)
    expect(sellPhase('committed_rate', [], 'edit')).toBe(false)
    expect(flowPlan('committed_rate', [], 'edit').afterSave, 'Edit walks every term').toBe(TERM_ORDER[1])
    expect(['committed_rate', 'model_locked'].every(isSellTerm)).toBe(true)
    expect(isSellTerm('rollover')).toBe(false)
  })

  it('finish never wraps: a skipped term earlier in the order is left for the record', () => {
    // committed_rate was skipped; saving portable (the last pending in order) returns to the record.
    expect(flowPlan('portable', ['committed_rate', 'portable'], 'finish').afterSave).toBeNull()
  })

  it('finish on an entered term (reached by "Go to a term") goes on to the next pending one', () => {
    expect(flowPlan('min_draw_per_period', ['committed_rate', 'portable'], 'finish').afterSave).toBe('portable')
  })

  it('edit walks every term in order after the basics', () => {
    expect(flowPlan(BASICS_STEP, [], 'edit').afterSave).toBe(TERM_ORDER[0])
    for (let i = 0; i < TERM_ORDER.length - 1; i++) expect(flowPlan(TERM_ORDER[i], [], 'edit').afterSave).toBe(TERM_ORDER[i + 1])
    expect(flowPlan(TERM_ORDER[TERM_ORDER.length - 1], [], 'edit').afterSave).toBeNull()
  })

  it('the basics in finish mode go to the first pending term', () => {
    expect(flowPlan(BASICS_STEP, ['portable', 'rollover'], 'finish').afterSave).toBe('rollover')
  })
})

describe('the count line', () => {
  it('names what is left, with the last-term sentence only when this is the last one', () => {
    expect(countLineOf('committed_rate', ALL)).toEqual({ kind: 'many', n: ALL.length })
    expect(countLineOf('portable', ['portable'])).toEqual({ kind: 'last', n: 1 })
    expect(countLineOf('rollover', ['portable'])).toEqual({ kind: 'one', n: 1 })
    expect(countLineOf(BASICS_STEP, [])).toEqual({ kind: 'none', n: 0 })
  })

  it('in the sell phase it counts the sell terms only (walk Z5: never "18 terms")', () => {
    expect(countLineOf('committed_rate', ALL, true)).toEqual({ kind: 'many', n: 2 })
    expect(countLineOf('model_locked', ['model_locked', 'rollover', 'portable'], true)).toEqual({ kind: 'last', n: 1 })
    expect(countLineOf('committed_rate', ['model_locked', 'rollover'], true), 'the other sell term is pending').toEqual({ kind: 'one', n: 1 })
  })
})

describe('what a term starts with', () => {
  it('a pending term starts empty whatever its column holds (A3 W3-D1)', () => {
    const r = row()
    for (const k of PENDING_TERMS) {
      const p = termPrefill(r, k, ALL, CLIFF)
      expect(p.value, k).toBe('')
      expect(p.models, k).toBe('')
    }
  })

  it('a pending rate starts in the commitment currency; a pending Azure cut-off at the policy date', () => {
    expect(termPrefill(row({ currency: 'TRY' }), 'committed_rate', ALL, CLIFF)).toEqual({ value: '', unit: '', currency: 'TRY', models: '' })
    expect(termPrefill(row({ provider: 'azure_foundry' }), 'exchange_policy_cliff', ALL, CLIFF).value).toBe(CLIFF)
    expect(termPrefill(row({ provider: 'openai' }), 'exchange_policy_cliff', ALL, CLIFF).value).toBe('')
  })

  it('an entered term starts from its column, as the inputs post it', () => {
    const r = row()
    expect(termPrefill(r, 'committed_rate', [], CLIFF)).toEqual({ value: '0.0240000000', unit: 'per_mtok', currency: 'USD', models: '' })
    expect(termPrefill(r, 'model_locked', [], CLIFF)).toEqual({ value: 'yes', unit: '', currency: '', models: 'gpt-5, gpt-5-mini' })
    expect(termPrefill(r, 'true_up_right', [], CLIFF).value).toBe('no')
    expect(termPrefill(r, 'scope_changeable', [], CLIFF).value, 'a tri left unstated has no answer to pre-select').toBe('')
    expect(termPrefill(r, 'portable', [], CLIFF).value).toBe('yes')
    expect(termPrefill(r, 'rollover', [], CLIFF).value).toBe('unknown')
    expect(termPrefill(r, 'region', [], CLIFF).value).toBe('us-east')
    expect(termPrefill(r, 'min_draw_per_period', [], CLIFF).value).toBe('')
  })

  it('a clause reads back as page and sentence, or as "doesn’t say" only without a sentence', () => {
    expect(clausePrefill({ committed_rate: { page: 2, quote: 'USD 0.024' } }, 'committed_rate')).toEqual({ page: '2', quote: 'USD 0.024', unknown: false })
    expect(clausePrefill({ rollover: { unknown: true } }, 'rollover')).toEqual({ page: '', quote: '', unknown: true })
    expect(clausePrefill({}, 'portable')).toEqual({ page: '', quote: '', unknown: false })
  })

  it('the jump list states: pending, silent, uncited, entered', () => {
    const r = row()
    expect(stateOf(r, {}, ['portable'], 'portable')).toBe('pending')
    expect(stateOf(r, { rollover: { unknown: true } }, [], 'rollover')).toBe('silent')
    expect(stateOf(r, {}, [], 'scope_changeable'), 'a tri left null is "doesn’t say"').toBe('silent')
    expect(stateOf(r, {}, [], 'committed_rate')).toBe('uncited')
    expect(stateOf(r, { committed_rate: { page: 1, quote: 'q' } }, [], 'committed_rate')).toBe('entered')
    expect(stateOf(r, {}, [], 'promotional'), 'promotional carries no citation').toBe('entered')
  })
})

describe('kinds, words and paths', () => {
  it('every pending term has an input kind a person enters', () => {
    for (const k of PENDING_TERMS) expect(['money', 'date', 'rate', 'choice', 'tri', 'flag', 'models', 'text'], k).toContain(kindOf(k))
    expect(citable('promotional')).toBe(false)
    expect(citable('committed_rate')).toBe(true)
  })

  it('hint keys are the form’s own camelCase names', () => {
    expect(camelOf('min_draw_per_period')).toBe('minDrawPerPeriod')
    expect(hintKeyOf('exchange_policy_cliff')).toBe('register.form.hint.exchangePolicyCliff')
  })

  it('a unit is a code with words, and an unknown code has none', () => {
    expect(RATE_UNITS.map((u) => u.code)).toEqual(['per_ptu_month', 'per_gsu_month', 'per_gpu_hour', 'per_mtok'])
    expect(unitKeyOf('per_ptu_month')).toBe('register.form.unit.ptuMonth')
    expect(unitKeyOf('per_million_dtok')).toBeNull()
  })

  it('the upload path sits under the commitments list (the handler route, B1-S N-3)', () => {
    expect(ORDER_FORM_UPLOAD).toBe(`${routes.register.commitments}/order-form`)
  })
})
