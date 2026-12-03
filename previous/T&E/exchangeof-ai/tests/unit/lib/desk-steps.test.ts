/* The desk's step table is total (Wave 5, W5-L2, 26 Sep 2026; w5-staff-lists.md §4.3, §9.1):
   every listing state and every slice state maps to one Today step or to none, and the facts
   refine a state's step without ever producing one the table does not name. */
import { describe, expect, it } from 'vitest'

import { LISTING_STATE, SLICE_STATE } from '@/domain/enums'
import { BROKER_STATEMENT_DAYS, LISTING_STEP, SLICE_STEP, STEP_VERB, automatic, listingStep, sliceStep, statementDue, statementInForce, type DeskStep } from '@/lib/ui/desk-steps'

const STEPS = Object.keys(STEP_VERB) as DeskStep[]

describe('lib/ui/desk-steps — total over the two state machines', () => {
  it('names every listing state and every slice state, and nothing else', () => {
    expect(Object.keys(LISTING_STEP).sort()).toEqual([...LISTING_STATE].sort())
    expect(Object.keys(SLICE_STEP).sort()).toEqual([...SLICE_STATE].sort())
  })

  it('every refined step is a step the table knows', () => {
    for (const state of LISTING_STATE) {
      for (const priceMode of ['desk', 'posted', 'rfq']) {
        for (const unitsLeft of [true, false]) {
          const step = listingStep({ state, priceMode, unitsLeft })
          if (step !== null) expect(STEPS).toContain(step)
        }
      }
    }
    const flags = [true, false]
    for (const state of SLICE_STATE) {
      for (const consentRequest of [null, 'sent', 'responded', 'expired']) {
        for (const buyerConfirming of flags) for (const personOnFile of flags) for (const blocked of flags) for (const packComplete of flags) {
          for (const priceMode of ['desk', 'rfq', 'posted', null]) for (const payoutFailed of flags) for (const assemblyRefused of flags) {
            const step = sliceStep({ state, priceMode, buyerConfirming, consentRequest, personOnFile, blocked, payoutFailed, packComplete, assemblyRefused })
            if (step !== null) expect(STEPS).toContain(step)
          }
        }
      }
    }
  })

  it('only a desk-arranged offer with units left is matched by the desk', () => {
    expect(listingStep({ state: 'listed', priceMode: 'desk', unitsLeft: true })).toBe('match')
    expect(listingStep({ state: 'listed', priceMode: 'posted', unitsLeft: true })).toBeNull()
    expect(listingStep({ state: 'listed', priceMode: 'desk', unitsLeft: false })).toBeNull()
    expect(listingStep({ state: 'intake', priceMode: 'posted', unitsLeft: true })).toBe('check')
    expect(listingStep({ state: 'kyb_cleared', priceMode: 'rfq', unitsLeft: true })).toBe('ask')
  })

  it('a matched slice waits for the buyer, then needs a person, then a letter — and a sent letter moves it on', () => {
    const base = { state: 'matched' as const, priceMode: 'desk', consentRequest: null, personOnFile: true, blocked: false, payoutFailed: false, packComplete: false, assemblyRefused: false }
    expect(sliceStep({ ...base, buyerConfirming: true })).toBe('confirm_wait')
    expect(sliceStep({ ...base, buyerConfirming: false, personOnFile: false })).toBe('no_person')
    expect(sliceStep({ ...base, buyerConfirming: false })).toBe('letter')
    expect(sliceStep({ ...base, buyerConfirming: false, consentRequest: 'sent' })).toBeNull()
  })

  it('a step with no verb waits on someone else; every other step names the verb that acts on it', () => {
    expect(STEPS.filter((s) => STEP_VERB[s] === null).sort()).toEqual(['confirm_wait', 'payout_held', 'print_wait'])
    expect(STEP_VERB.payout).toBe('settlement.payout')
    expect(STEP_VERB.match).toBe('desk.match.create')
  })
})

/* Round 3 · Stage 5 (plan 3d): a posted offer's letter, payout and proof happen on their own; the
   desk is asked only where a person is needed. */
describe('lib/ui/desk-steps — the automatic path', () => {
  const at = (over: Partial<Parameters<typeof sliceStep>[0]>) =>
    sliceStep({ state: 'matched', priceMode: 'posted', buyerConfirming: false, consentRequest: null, personOnFile: true, blocked: false, payoutFailed: false, packComplete: false, assemblyRefused: false, ...over })

  it('only a posted offer is automatic', () => {
    expect(automatic('posted')).toBe(true)
    for (const m of ['desk', 'rfq', null]) expect(automatic(m)).toBe(false)
  })

  it('letter: a posted offer still at matched with a person on file is a failed automatic send; nobody on file is no_person', () => {
    expect(at({})).toBe('letter')
    expect(at({ personOnFile: false })).toBe('no_person')
    expect(at({ consentRequest: 'sent' })).toBeNull()
  })

  it('payout: none while the run can pay; held while a blocker stands; payout once the run could not', () => {
    expect(at({ state: 'executed' })).toBeNull()
    expect(at({ state: 'executed', priceMode: 'desk' })).toBeNull()
    expect(at({ state: 'executed', blocked: true })).toBe('payout_held')
    expect(at({ state: 'executed', payoutFailed: true })).toBe('payout')
    expect(at({ state: 'executed', blocked: true, payoutFailed: true })).toBe('payout_held')
  })

  it('proof: a desk deal (and an RFQ trade) always; a posted offer only when its assembly was refused', () => {
    expect(at({ state: 'settled' })).toBeNull()
    expect(at({ state: 'settled', assemblyRefused: true })).toBe('proof')
    expect(at({ state: 'settled', priceMode: 'desk' })).toBe('proof')
    expect(at({ state: 'settled', priceMode: 'rfq' })).toBe('proof')
    expect(at({ state: 'settled', packComplete: true, assemblyRefused: true })).toBe('print_wait')
  })

  it('the standing statement holds ninety days and is due again a week before it ends', () => {
    expect(BROKER_STATEMENT_DAYS).toBe(90)
    const now = '2026-10-10T09:00:00.000Z'
    expect(statementDue(null, now)).toBe(true)
    expect(statementDue({ validUntil: '2026-10-10T08:59:59.999Z' }, now)).toBe(true)
    expect(statementInForce('2026-10-10T08:59:59.999Z', now)).toBe(false)
    expect(statementDue({ validUntil: '2026-10-16T09:00:00.000Z' }, now)).toBe(true)
    expect(statementDue({ validUntil: '2026-10-18T09:00:00.000Z' }, now)).toBe(false)
  })
})
