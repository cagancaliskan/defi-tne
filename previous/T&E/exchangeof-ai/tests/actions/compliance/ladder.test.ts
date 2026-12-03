/* `components/compliance/ladder.ts` — the 2·1 sequence (08 §3.4: warning → suspended →
   delisted, one step at a time), shared by the write path (`lib/actions/compliance/
   ladder.ts`'s `stepLadderAction`) and the read path (the page's "what's the next legal
   step for this member?"). */
import { describe, expect, it } from 'vitest'
import { isForwardLadderStep, isLadderStep, ladderIndexOf, LADDER_ORDER, nextLadderStep } from '@/components/compliance/ladder'

describe('ladderIndexOf / nextLadderStep', () => {
  it('a member off the ladder is index -1, next step warning', () => {
    expect(ladderIndexOf(null)).toBe(-1)
    expect(nextLadderStep(null)).toBe('warning')
  })
  it('advances one step at a time through the whole sequence', () => {
    expect(nextLadderStep('warning')).toBe('suspended')
    expect(nextLadderStep('suspended')).toBe('delisted')
  })
  it('delisted is terminal — nextLadderStep does not run off the end', () => {
    expect(nextLadderStep('delisted')).toBe('delisted')
  })
  it('a 2·2 hook value (not in the 2·1 subset) is off-ladder, same as null', () => {
    expect(ladderIndexOf('observation')).toBe(-1)
    expect(ladderIndexOf('provisional')).toBe(-1)
    expect(ladderIndexOf('clawback')).toBe(-1)
  })
})

describe('isLadderStep', () => {
  it('true only for the three 2·1 steps', () => {
    for (const s of LADDER_ORDER) expect(isLadderStep(s)).toBe(true)
  })
  it('false for a hook value, null, or an arbitrary string', () => {
    expect(isLadderStep('deranked')).toBe(false)
    expect(isLadderStep(null)).toBe(false)
    expect(isLadderStep('not_a_step')).toBe(false)
  })
})

describe('isForwardLadderStep — the one legal move: forward, one step, into the 2·1 subset', () => {
  it('accepts the single legal forward move at every rung', () => {
    expect(isForwardLadderStep(null, 'warning')).toBe(true)
    expect(isForwardLadderStep('warning', 'suspended')).toBe(true)
    expect(isForwardLadderStep('suspended', 'delisted')).toBe(true)
  })
  it('refuses a skip', () => {
    expect(isForwardLadderStep(null, 'suspended')).toBe(false)
    expect(isForwardLadderStep('warning', 'delisted')).toBe(false)
  })
  it('refuses a backward or repeated move', () => {
    expect(isForwardLadderStep('suspended', 'warning')).toBe(false)
    expect(isForwardLadderStep('warning', 'warning')).toBe(false)
  })
  it('refuses a 2·2 hook value as a `to` target — this helper only accepts the 2·1 subset', () => {
    expect(isForwardLadderStep(null, 'observation')).toBe(false)
    expect(isForwardLadderStep('warning', 'deranked')).toBe(false)
  })
})
