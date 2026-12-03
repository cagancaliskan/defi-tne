/* `sheetSteps` (lib/queries/market-buyer/eligibility.ts; Round 3 · Stage 5, lane B): which of the
   three steps the Buy sheet can take in its one submit are still missing for this buyer, in the
   order the submit takes them — payment method → own-use pledge → confidentiality agreement — and
   the agreement only for an offer that needs it. Buy verification and the provider account are
   never steps: they stay blockers with their own fix links. Pure; no database. */
import { describe, expect, it, vi } from 'vitest'

// The pure helpers need no database; the module's SQL door is stubbed so importing it opens none.
vi.mock('@/lib/queries/market-buyer/sql', () => ({ one: async () => null, rows: async () => [], raw: () => ({}), toIso: () => null }))

const { buyButtonOf, buySheetSteps, SHEET_STEPS, sheetStepsOf } = await import('@/lib/queries/market-buyer/eligibility')

const ALL = { paymentMethodVerified: true, mirrorAckSigned: true, ndaAccepted: true }
const NONE = { paymentMethodVerified: false, mirrorAckSigned: false, ndaAccepted: false }

describe('sheetStepsOf — what is still missing, in the submit\'s order', () => {
  it('nothing missing: no section, one press buys', () => {
    expect(sheetStepsOf(ALL)).toEqual([])
  })
  it('everything missing: the three, in order', () => {
    expect(sheetStepsOf(NONE)).toEqual(['payment_method', 'pledge', 'nda'])
    expect(SHEET_STEPS).toEqual(['payment_method', 'pledge', 'nda'])
  })
  it('each alone', () => {
    expect(sheetStepsOf({ ...ALL, paymentMethodVerified: false })).toEqual(['payment_method'])
    expect(sheetStepsOf({ ...ALL, mirrorAckSigned: false })).toEqual(['pledge'])
    expect(sheetStepsOf({ ...ALL, ndaAccepted: false })).toEqual(['nda'])
  })
  it('the blockers are not steps: the shape carries no tier or provider account', () => {
    expect(sheetStepsOf(NONE)).not.toContain('kyb_tier')
    expect(sheetStepsOf(NONE)).not.toContain('provider_account')
  })
})

describe('buySheetSteps — the agreement only when the offer needs it', () => {
  it('an offer that bills the buyer keeps the agreement', () => {
    expect(buySheetSteps(NONE, { needsNda: true })).toEqual(['payment_method', 'pledge', 'nda'])
  })
  it('an offer that bills nothing drops it — a prepaid offer is bought without it', () => {
    expect(buySheetSteps(NONE, { needsNda: false })).toEqual(['payment_method', 'pledge'])
    expect(buySheetSteps({ ...ALL, ndaAccepted: false }, { needsNda: false })).toEqual([])
  })
  it('an accepted agreement is never asked again', () => {
    expect(buySheetSteps({ ...NONE, ndaAccepted: true }, { needsNda: true })).toEqual(['payment_method', 'pledge'])
  })
})

describe('buyButtonOf — the one button says what the press does (walk loop 2, E5)', () => {
  it('nothing left to sign: Buy', () => {
    expect(buyButtonOf([])).toBe('buy')
    expect(buyButtonOf(['payment_method']), 'a card is not an agreement').toBe('buy')
  })
  it('the agreement still pending: Agree and buy', () => {
    expect(buyButtonOf(buySheetSteps({ ...ALL, ndaAccepted: false }, { needsNda: true }))).toBe('agree_and_buy')
    expect(buyButtonOf(['payment_method', 'nda'])).toBe('agree_and_buy')
  })
  it('the pledge still pending is an agreement too', () => {
    expect(buyButtonOf(['pledge'])).toBe('agree_and_buy')
    expect(buyButtonOf(sheetStepsOf(NONE))).toBe('agree_and_buy')
  })
  it('an offer that bills nothing drops the agreement, so a buyer with only it pending reads Buy', () => {
    expect(buyButtonOf(buySheetSteps({ ...ALL, ndaAccepted: false }, { needsNda: false }))).toBe('buy')
  })
})
