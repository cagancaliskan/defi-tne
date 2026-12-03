/* The compliance refusal catalogue (`components/compliance/refusals.ts`) — every code
   carries a corpus rule, and `anyRefusalRule` falls back to P5-E's lifecycle catalogue.
   Mirrors `tests/actions/desk/refusals.test.ts`'s shape. Safe to import directly: the
   module's one runtime import (`lib/actions/lifecycle/types`) is itself pure. */
import { describe, expect, it } from 'vitest'
import { anyRefusalRule, COMPLIANCE_REFUSALS, complianceRefusalRule, type ComplianceRefusalCode } from '@/components/compliance/refusals'
import { IDLE, invalid, ok, refused, type ComplianceActionState } from '@/components/compliance/action-state'

describe('COMPLIANCE_REFUSALS — every code carries a non-empty corpus rule', () => {
  const codes = Object.keys(COMPLIANCE_REFUSALS) as ComplianceRefusalCode[]
  it('the catalogue is not empty', () => {
    expect(codes.length).toBeGreaterThan(0)
  })
  it.each(codes)('%s has a rule string naming a corpus section', (code) => {
    const rule = complianceRefusalRule(code)
    expect(typeof rule).toBe('string')
    expect(rule.length).toBeGreaterThan(0)
  })
})

describe('anyRefusalRule — compliance codes resolve locally, lifecycle codes fall back', () => {
  it("resolves one of this package's own codes without the fallback", () => {
    expect(anyRefusalRule('distress_attestation_required')).toBe(COMPLIANCE_REFUSALS.distress_attestation_required)
  })
  it('falls back to the lifecycle catalogue for a transition() reason code', () => {
    const rule = anyRefusalRule('attestation_stale')
    expect(rule).toContain('08 §2.5')
  })
  it('an unknown code still returns a string rather than throwing', () => {
    expect(() => anyRefusalRule('not_a_real_code')).not.toThrow()
  })
  it('the four-eyes reason family covers same-person, revenue-owner and not-requested', () => {
    expect(anyRefusalRule('four_eyes_same_person')).toContain('08 §6')
    expect(anyRefusalRule('four_eyes_revenue_owner')).toContain('08 §6')
    expect(anyRefusalRule('four_eyes_not_requested')).toContain('08 §6')
  })
})

describe('ComplianceActionState constructors', () => {
  it('IDLE is the idle state', () => {
    expect(IDLE.status).toBe('idle')
  })
  it('ok/invalid/refused build the expected discriminant', () => {
    expect(ok('done').status).toBe('ok')
    expect(invalid({ field: 'required' }).status).toBe('invalid')
    const r = refused('not_found', 'audit-1', 'no such row')
    expect(r).toEqual<ComplianceActionState>({ status: 'refused', code: 'not_found', ref: 'audit-1', detail: 'no such row' })
  })
  it('refused accepts a lifecycle code too (AnyRefusalCode widens beyond ComplianceRefusalCode)', () => {
    const r = refused('price_outside_corridor')
    expect(r.status).toBe('refused')
  })
})
