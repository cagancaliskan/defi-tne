import { describe, expect, it } from 'vitest'
import type { ListingState, SliceState } from '@/domain/enums'
import { LISTING_STATE, SLICE_STATE } from '@/domain/enums'
import {
  LISTING_TRANSITIONS,
  SLICE_TRANSITIONS,
  canTransitionListing,
  canTransitionSlice,
  nextStates,
} from '@/domain/lifecycle/transitions'

describe('domain/lifecycle transitions — listing', () => {
  it('the happy chain: intake → attested → kyb_cleared → consent_precheck → listed', () => {
    expect(canTransitionListing('intake', 'attested')).toBe(true)
    expect(canTransitionListing('attested', 'kyb_cleared')).toBe(true)
    expect(canTransitionListing('kyb_cleared', 'consent_precheck')).toBe(true)
    expect(canTransitionListing('consent_precheck', 'listed')).toBe(true)
  })

  it('rejected is a legal exit from every unlisted source, and only those', () => {
    const rejectableFrom: ListingState[] = ['intake', 'attested', 'kyb_cleared', 'consent_precheck']
    for (const from of rejectableFrom) expect(canTransitionListing(from, 'rejected')).toBe(true)
    for (const from of LISTING_STATE) {
      if (rejectableFrom.includes(from)) continue
      expect(canTransitionListing(from, 'rejected'), from).toBe(false)
    }
  })

  it('withdrawn is legal from listed and from intake (a discarded draft, SEC2-038); expired only from listed', () => {
    expect(canTransitionListing('listed', 'withdrawn')).toBe(true)
    expect(canTransitionListing('intake', 'withdrawn')).toBe(true)
    expect(canTransitionListing('listed', 'expired')).toBe(true)
    for (const from of LISTING_STATE) {
      if (from !== 'listed' && from !== 'intake') expect(canTransitionListing(from, 'withdrawn'), from).toBe(false)
      if (from !== 'listed') expect(canTransitionListing(from, 'expired'), from).toBe(false)
    }
  })

  it('nothing transitions out of a terminal listing exit state', () => {
    for (const terminal of ['rejected', 'withdrawn', 'expired', 'listed'] as ListingState[]) {
      const outgoing = nextStates(LISTING_TRANSITIONS, terminal).filter((t) => t.to !== terminal)
      if (terminal === 'listed') continue // listed has legal exits (withdrawn/expired)
      expect(outgoing, terminal).toHaveLength(0)
    }
  })

  it('every row is well-formed and there are no duplicate (from,to) pairs', () => {
    const seen = new Set<string>()
    for (const t of LISTING_TRANSITIONS) {
      const key = `${t.from}->${t.to}`
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
      expect(LISTING_STATE, t.from).toContain(t.from)
      expect(LISTING_STATE, t.to).toContain(t.to)
    }
  })
})

describe('domain/lifecycle transitions — slice', () => {
  it('the happy chain: matched → consent_requested → consented → executed → settled → printed', () => {
    expect(canTransitionSlice('matched', 'consent_requested')).toBe(true)
    expect(canTransitionSlice('consent_requested', 'consented')).toBe(true)
    expect(canTransitionSlice('consented', 'executed')).toBe(true)
    expect(canTransitionSlice('executed', 'settled')).toBe(true)
    expect(canTransitionSlice('settled', 'printed')).toBe(true)
  })

  it('withdrawn is a legal exit only from matched', () => {
    expect(canTransitionSlice('matched', 'withdrawn')).toBe(true)
    for (const from of SLICE_STATE) {
      if (from === 'matched') continue
      expect(canTransitionSlice(from, 'withdrawn'), from).toBe(false)
    }
  })

  it('expired is a legal exit from matched, consent_requested and consented only', () => {
    const expirable: SliceState[] = ['matched', 'consent_requested', 'consented']
    for (const from of expirable) expect(canTransitionSlice(from, 'expired')).toBe(true)
    for (const from of SLICE_STATE) {
      if (expirable.includes(from)) continue
      expect(canTransitionSlice(from, 'expired'), from).toBe(false)
    }
  })

  it('refused is a legal exit only from consent_requested', () => {
    expect(canTransitionSlice('consent_requested', 'refused')).toBe(true)
    for (const from of SLICE_STATE) {
      if (from === 'consent_requested') continue
      expect(canTransitionSlice(from, 'refused'), from).toBe(false)
    }
  })

  it('failed_execution is a legal exit only from consented, and only refunded follows it', () => {
    expect(canTransitionSlice('consented', 'failed_execution')).toBe(true)
    for (const from of SLICE_STATE) {
      if (from === 'consented') continue
      expect(canTransitionSlice(from, 'failed_execution'), from).toBe(false)
    }
    expect(canTransitionSlice('failed_execution', 'refunded')).toBe(true)
    const outgoing = nextStates(SLICE_TRANSITIONS, 'failed_execution')
    expect(outgoing.map((t) => t.to)).toEqual(['refunded'])
  })

  it('there is no exit whatsoever from executed, settled or printed', () => {
    for (const terminal of ['executed', 'settled', 'printed'] as SliceState[]) {
      const outgoing = nextStates(SLICE_TRANSITIONS, terminal)
      // the only legal "outgoing" rows from these are the next happy-chain step
      expect(outgoing.every((t) => t.kind === 'happy'), terminal).toBe(true)
    }
    // printed has no outgoing row at all — it is the true terminal state
    expect(nextStates(SLICE_TRANSITIONS, 'printed')).toHaveLength(0)
  })

  it('every row is well-formed and there are no duplicate (from,to) pairs', () => {
    const seen = new Set<string>()
    for (const t of SLICE_TRANSITIONS) {
      const key = `${t.from}->${t.to}`
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
      expect(SLICE_STATE, t.from).toContain(t.from)
      expect(SLICE_STATE, t.to).toContain(t.to)
    }
  })
})
