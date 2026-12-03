import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { progressOf } from '@/components/transfers/progress-line'
import { spineStates, type SpineInput } from '@/lib/chain'

const ev = (lane: string, to: string) => ({ lane, to })

const chain = (over: Partial<SpineInput> = {}): SpineInput => ({
  events: [], commitmentId: 'c1', visibility: { listing: 'shown' }, ...over,
})

describe('the chain spine — which rung is this transfer on', () => {
  it('lights the furthest rung reached and marks everything behind it done', () => {
    const s = spineStates(chain({ events: [ev('listing', 'listed'), ev('slice', 'matched'), ev('slice', 'consented')] }))
    expect(s.commitment).toBe('done')
    expect(s.listed).toBe('done')
    expect(s.matched).toBe('done')
    expect(s.consented).toBe('current')
    expect(s.executed).toBe('ahead')
    expect(s.printed).toBe('ahead')
  })

  /* The regression this function exists for. A slice the desk created already matched never
     emits a `matched` event, so "has any event reached this state" would have shown the
     first rungs as NOT reached on a transfer that is plainly past them. */
  it('marks skipped rungs done — a ladder can arrive above its first rung', () => {
    const s = spineStates(chain({ events: [ev('slice', 'settled')] }))
    expect(s.matched).toBe('done')
    expect(s.consented).toBe('done')
    expect(s.executed).toBe('done')
    expect(s.settled).toBe('current')
  })

  /* Measured on a real printed transfer: its listing never emitted a `listed` event, so the
     offer rung read `ahead` on something plainly finished. A slice cannot exist off an
     unlisted listing, so the slice ladder having started is the proof. */
  it('infers the offer was listed from the slice ladder having started', () => {
    const s = spineStates(chain({ events: [ev('slice', 'printed')] }))
    expect(s.listed).toBe('done')
    expect(s.printed).toBe('current')
  })

  it('withholds the offer rungs from a reader who may not read the listing', () => {
    const s = spineStates(chain({
      commitmentId: null,
      visibility: { listing: 'withheld' },
      events: [ev('slice', 'consented')],
    }))
    expect(s.listed).toBe('withheld')
    expect(s.commitment).toBe('withheld')
    // …and the part the reader IS party to still reads normally.
    expect(s.consented).toBe('current')
  })

  it('shows nothing as reached on a transfer with no history yet', () => {
    const s = spineStates(chain())
    expect(s.commitment).toBe('done')
    expect(s.listed).toBe('ahead')
    expect(Object.values(s).filter((v) => v === 'current')).toEqual([])
  })
})

/* Wave 0 T4, 24 Sep 2026: the transfer sheet drew "matched" AHEAD beside a "matched" chip. A
   slice the desk created at `matched` emits no slice event, so a line built from the events
   alone had nothing reached. The sheet now passes the states it read off the rows. */
describe('the chain spine — the current state counts as reached', () => {
  it('no events, current matched → commitment and listed done, matched current', () => {
    const s = spineStates(chain(), { slice: 'matched', listing: 'listed' })
    expect(s.commitment).toBe('done')
    expect(s.listed).toBe('done')
    expect(s.matched).toBe('current')
    expect(s.consented).toBe('ahead')
    expect(Object.values(s).filter((v) => v === 'current')).toEqual(['current'])
  })

  it('a slice at matched proves the offer was listed even without the listing state', () => {
    const s = spineStates(chain(), { slice: 'matched' })
    expect(s.listed).toBe('done')
    expect(s.matched).toBe('current')
  })

  it('a listing at listed with no slice → listed done, nothing on the slice ladder', () => {
    const s = spineStates(chain(), { slice: null, listing: 'listed' })
    expect(s.listed).toBe('done')
    expect(s.matched).toBe('ahead')
    expect(Object.values(s).filter((v) => v === 'current')).toEqual([])
  })

  it('the furthest of the events and the current state wins — a stale current never pulls the line back', () => {
    expect(spineStates(chain({ events: [ev('slice', 'executed')] }), { slice: 'matched' }).executed).toBe('current')
    const ahead = spineStates(chain({ events: [ev('slice', 'matched')] }), { slice: 'executed' })
    expect(ahead.matched).toBe('done')
    expect(ahead.consented).toBe('done')
    expect(ahead.executed).toBe('current')
  })

  it('an exit is not a rung: a withdrawn slice keeps what its events reached, and adds nothing', () => {
    const s = spineStates(chain({ events: [ev('slice', 'consented')] }), { slice: 'withdrawn', listing: 'listed' })
    expect(s.consented).toBe('current')
    expect(s.executed).toBe('ahead')
  })

  it('a withheld listing stays withheld whatever its current state says', () => {
    const s = spineStates(chain({ commitmentId: null, visibility: { listing: 'withheld' } }), { slice: 'matched', listing: 'listed' })
    expect(s.listed).toBe('withheld')
    expect(s.commitment).toBe('withheld')
    expect(s.matched).toBe('current')
  })

  /* W2-L5 (BUILD-SPEC §3.5 "Transfer sheet — the record") replaced the sheet's spine with
     <ProgressLine> (components/transfers/progress-line.tsx). It must keep the T4 reading: the
     states read off the rows count as reached, beside the history's. */
  it('the transfer sheet passes the slice and listing states it read', () => {
    const src = readFileSync(join(process.cwd(), 'app', '[locale]', '(customer)', 'market', '_sheets', 'transfer.tsx'), 'utf8')
    expect(src).toMatch(/progressOf\(\{ listing: l\?\.state \?\? null, slice: slice\?\.state \?\? /)
    expect(src).toMatch(/reached: chain \? chain\.events/)
  })

  it('the progress line reads the same way: no events, a slice at matched → listed done, matched current', () => {
    const at = (p: Parameters<typeof progressOf>[0]) => Object.fromEntries(progressOf(p).map((s) => [s.key, s.state]))
    const s = at({ listing: null, slice: 'matched', reached: [] })
    expect(s.listed).toBe('done')
    expect(s.matched).toBe('current')
    expect(s.consented).toBe('ahead')
    expect(Object.values(s).filter((v) => v === 'current')).toEqual(['current'])
    // …and a stale current never pulls the line back behind what the history reached.
    expect(at({ listing: 'listed', slice: 'matched', reached: ['executed'] }).executed).toBe('current')
  })
})
