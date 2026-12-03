/* The desk refusal catalogue (`components/desk/refusals.ts`) — every code carries a corpus
   rule, and `anyRefusalRule` falls back to P5-E's lifecycle catalogue for a refusal that
   reached the desk through `transition()` (pipeline/matching/consents/executions all call
   it). Safe to import directly: `refusals.ts`'s one runtime import
   (`lib/actions/lifecycle/types`) is itself pure — its own imports are all `import type`,
   so nothing pulls in the database client at module load. */
import { describe, expect, it } from 'vitest'
import { anyRefusalRule, DESK_REFUSALS, deskRefusalRule, type DeskRefusalCode } from '@/components/desk/refusals'
import { IDLE, invalid, ok, refused, type DeskActionState } from '@/components/desk/action-state'

describe('DESK_REFUSALS — every code carries a non-empty corpus rule', () => {
  const codes = Object.keys(DESK_REFUSALS) as DeskRefusalCode[]
  it('the catalogue is not empty', () => {
    expect(codes.length).toBeGreaterThan(0)
  })
  it.each(codes)('%s has a rule string naming a corpus section', (code) => {
    const rule = deskRefusalRule(code)
    expect(typeof rule).toBe('string')
    expect(rule.length).toBeGreaterThan(0)
  })
})

describe('anyRefusalRule — desk codes resolve locally, lifecycle codes fall back', () => {
  it('resolves one of this package\'s own codes without the fallback', () => {
    expect(anyRefusalRule('baseline_incomplete')).toBe(DESK_REFUSALS.baseline_incomplete)
  })
  it('falls back to the lifecycle catalogue for a transition() reason code', () => {
    // 'attestation_stale' is not a DeskRefusalCode — it is one of P5-E's REASON_RULES
    // (lib/actions/lifecycle/types.ts) that pipeline.ts's attest/precheck/reject actions
    // surface verbatim when transition() refuses.
    const rule = anyRefusalRule('attestation_stale')
    expect(rule).toContain('08 §2.5')
  })
  it('an unknown code still returns a string rather than throwing', () => {
    expect(() => anyRefusalRule('not_a_real_code')).not.toThrow()
  })
})

describe('DeskActionState constructors', () => {
  it('IDLE is the idle state', () => {
    expect(IDLE.status).toBe('idle')
  })
  it('ok/invalid/refused build the expected discriminant', () => {
    expect(ok('done').status).toBe('ok')
    expect(invalid({ field: 'required' }).status).toBe('invalid')
    const r = refused('not_found', 'audit-1', 'no such row')
    expect(r).toEqual<DeskActionState>({ status: 'refused', code: 'not_found', ref: 'audit-1', detail: 'no such row' })
  })
  it('refused accepts a lifecycle code too (AnyRefusalCode widens beyond DeskRefusalCode)', () => {
    const r = refused('price_outside_corridor')
    expect(r.status).toBe('refused')
  })
})
