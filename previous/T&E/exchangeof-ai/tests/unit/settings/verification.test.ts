/* What Settings says about verification, and which verify step is open (W4-L1, 26 Sep 2026;
   components/settings/verification.ts; w4-settings-front.md §4.2 "States of the Verification row",
   §4.9, §4.10).

   The Company section's Verification row and the `sheet=verify` flow read one pure model, so these
   pin the table the design writes down:
     · the row: T0 "Can read · verify to buy or sell" + Apply; in review (its since-date is the
       check's own `createdAt`, never an invented one); a level; declined / expired + Apply again;
       "Apply to sell" at T1 only when somebody can sell;
     · the company flow: T0 offers T1 and T2 (three steps), T1 offers T2, T2 offers T3 only
       (one step, no tracker), T3 has nothing left; a T2 check in review opens its owners step,
       then its video check, then "done"; `?step=` is honoured only for a step the flow has;
     · a person: details first, then the statement, then the ID; in review is done; a person at T1
       has nothing left to apply for (T2 is not offered while their texts are pending, D11). */
import { describe, expect, it } from 'vitest'

import { companyFlow, levelOptions, personalFlow, verificationLine, type CheckFacts } from '@/components/settings/verification'

const check = (o: Partial<CheckFacts> = {}): CheckFacts & { id: string } => ({
  id: 'c1',
  tierRequested: 'T2',
  status: 'pending',
  uboCount: 0,
  videoLivenessAt: null,
  createdAt: '2026-09-24T09:00:00.000Z',
  ...o,
})

describe('the Verification row', () => {
  it('T0 with nothing asked reads "can read" and offers Apply', () => {
    expect(verificationLine('T0', null, { sells: false })).toEqual({ kind: 'readOnly', action: 'apply' })
  })

  it('a check in review is the row, dated by the check itself, and offers nothing', () => {
    expect(verificationLine('T0', check(), { sells: false })).toEqual({ kind: 'inReview', since: '2026-09-24T09:00:00.000Z' })
    expect(verificationLine('T1', check({ tierRequested: 'T2' }), { sells: true })).toEqual({ kind: 'inReview', since: '2026-09-24T09:00:00.000Z' })
  })

  it('a cleared level says the level; "Apply to sell" only at T1 and only when somebody sells', () => {
    expect(verificationLine('T1', check({ status: 'cleared', tierRequested: 'T1' }), { sells: true })).toEqual({ kind: 'level', level: 't1', action: 'applySell' })
    expect(verificationLine('T1', check({ status: 'cleared', tierRequested: 'T1' }), { sells: false })).toEqual({ kind: 'level', level: 't1', action: null })
    expect(verificationLine('T2', check({ status: 'cleared' }), { sells: true })).toEqual({ kind: 'level', level: 't2', action: null })
    expect(verificationLine('T3', null, { sells: true })).toEqual({ kind: 'level', level: 't3', action: null })
  })

  it('declined and expired keep the level held and offer Apply again', () => {
    expect(verificationLine('T1', check({ status: 'failed' }), { sells: true })).toEqual({ kind: 'declined', level: 't1', action: 'applyAgain' })
    expect(verificationLine('T0', check({ status: 'expired', tierRequested: 'T1' }), { sells: false })).toEqual({ kind: 'expired', level: 't0', action: 'applyAgain' })
  })
})

describe("a company's verify flow", () => {
  it('offers what each level may apply for, T3 only once T2 is granted', () => {
    expect(levelOptions('T0')).toEqual(['T1', 'T2'])
    expect(levelOptions('T1')).toEqual(['T2'])
    expect(levelOptions('T2')).toEqual(['T3'])
    expect(levelOptions('T3')).toEqual([])
  })

  it('T0 draws the three-step tracker with step 1 open; T2 applying for T3 is one step', () => {
    const t0 = companyFlow('T0', null)
    expect(t0.steps).toEqual(['what', 'owners', 'video'])
    expect(t0.current).toBe('what')
    expect(t0.options).toEqual(['T1', 'T2'])
    const t2 = companyFlow('T2', check({ status: 'cleared' }))
    expect(t2.steps).toEqual(['what'])
    expect(t2.current).toBe('what')
    expect(t2.options).toEqual(['T3'])
  })

  it('a T3 organisation has nothing left to apply for', () => {
    expect(companyFlow('T3', null).current).toBe('nothing')
  })

  it('a T2 check in review opens its owners step, then the video check, then done', () => {
    expect(companyFlow('T0', check()).current).toBe('owners')
    expect(companyFlow('T0', check({ uboCount: 2 })).current).toBe('video')
    const done = companyFlow('T0', check({ uboCount: 2, videoLivenessAt: '2026-09-25T10:00:00.000Z' }))
    expect(done.current).toBe('done')
    expect([...done.completed].sort()).toEqual(['owners', 'video', 'what'])
    // The check in review carries through, with its id, for the owners form.
    expect(companyFlow('T0', check()).pending?.id).toBe('c1')
  })

  it('honours ?step= only for a step the flow has', () => {
    expect(companyFlow('T0', check(), 'video').current).toBe('video')
    expect(companyFlow('T0', check(), 'what').current).toBe('what')
    expect(companyFlow('T0', check(), 'payout').current).toBe('owners')
    expect(companyFlow('T0', null, 'owners').current).toBe('what')
  })

  it('a T1 or T3 check in review is the whole flow: done, no tracker', () => {
    const t1 = companyFlow('T0', check({ tierRequested: 'T1' }))
    expect(t1.steps).toEqual(['what'])
    expect(t1.current).toBe('done')
  })

  it('a declined check lets the company apply again from where it stands', () => {
    const again = companyFlow('T1', check({ status: 'failed' }))
    expect(again.current).toBe('what')
    expect(again.options).toEqual(['T2'])
    expect(again.pending).toBeNull()
  })
})

describe("a person's identity check", () => {
  const base = { detailsDone: true, statementSigned: false, tier: 'T0' as const, latest: null }
  it('asks for the details first, then the statement, then the ID', () => {
    expect(personalFlow({ ...base, detailsDone: false }).current).toBe('details')
    expect(personalFlow(base).current).toBe('statement')
    expect(personalFlow({ ...base, statementSigned: true }).current).toBe('id')
    // The ID never opens before the statement is signed, whatever the URL asks.
    expect(personalFlow({ ...base, asked: 'id' }).current).toBe('statement')
    expect(personalFlow({ ...base, statementSigned: true, asked: 'statement' }).current).toBe('statement')
  })

  it('in review is done; a person already at T1 has nothing left to apply for', () => {
    expect(personalFlow({ ...base, statementSigned: true, latest: check({ tierRequested: 'T1' }) }).current).toBe('done')
    expect(personalFlow({ ...base, statementSigned: true, tier: 'T1', latest: check({ status: 'cleared', tierRequested: 'T1' }) }).current).toBe('nothing')
  })
})
