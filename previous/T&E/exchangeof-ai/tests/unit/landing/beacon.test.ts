/* <Beacon>'s `band` event (landing part 4, 17 Oct 2026, lane L4-BAND): the published band is retired and the event's
   target is now the hero's bento (`[data-landing-band]`, hero-scene.tsx). The scroll tree's bento is on screen from the
   first frame but `inert` until the first scroll brings its tiles in, so an IntersectionObserver alone would count
   every view. Held here, with the effect run by hand over stub observers (no DOM in this config; e2e/journeys/
   landing.spec.ts (a) holds the same in the browser):
     · a view is posted once, when the page mounts;
     · half on screen AND `inert` → no band; the attribute going away (the first scroll) → exactly one band;
     · half on screen and not inert (the static tree, below the first screen) → one band at once;
     · less than half on screen → none; where the target is missing, only the view;
     · the body is the contract's, two keys;
     · the target is read two frames after mount (part 4 follow-up, the checker's note): under reduced motion the hero
       hydrates its scroll tree and re-renders the static tree right after, so a grid read in the effect itself could
       be the one replaced a moment later; without requestAnimationFrame (this config) it is read at once. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { beaconBody } from '@/lib/landing/contract'

const { effects } = vi.hoisted(() => ({ effects: [] as (() => void | (() => void))[] }))
vi.mock('react', () => ({
  useRef: <T>(value: T) => ({ current: value }),
  useEffect: (effect: () => void | (() => void)) => {
    effects.push(effect)
  },
}))

type Entry = { isIntersecting: boolean; intersectionRatio: number }
const seen: { callback: ((entries: Entry[]) => void) | null; threshold: number | null; observed: unknown } = { callback: null, threshold: null, observed: null }
const mutations: { callback: (() => void) | null; options: unknown } = { callback: null, options: null }

class FakeIntersectionObserver {
  constructor(callback: (entries: Entry[]) => void, options?: { threshold?: number }) {
    seen.callback = callback
    seen.threshold = options?.threshold ?? null
  }
  observe(target: unknown) {
    seen.observed = target
  }
  disconnect() {}
}
class FakeMutationObserver {
  constructor(callback: () => void) {
    mutations.callback = callback
  }
  observe(_target: unknown, options: unknown) {
    mutations.options = options
  }
  disconnect() {}
}

const attributes = new Set<string>()
const target = { hasAttribute: (name: string) => attributes.has(name) }
let present = true
const sendBeacon = vi.fn<(url: string, body: string) => boolean>(() => true)

const { Beacon } = await import('@/components/landing/beacon')

/** Mount the beacon: render it, then run the effect it registered. */
function mount(): void {
  effects.length = 0
  Beacon({ locale: 'en' })
  expect(effects).toHaveLength(1)
  effects[0]!()
}
const events = () => sendBeacon.mock.calls.map(([, body]) => (JSON.parse(body) as { event: string }).event)
/** The observer says the target is `ratio` of the way on screen. */
const intersect = (ratio: number) => seen.callback!([{ isIntersecting: ratio > 0, intersectionRatio: ratio }])

beforeEach(() => {
  attributes.clear()
  present = true
  seen.callback = null
  seen.threshold = null
  seen.observed = null
  mutations.callback = null
  mutations.options = null
  sendBeacon.mockClear()
  vi.stubGlobal('document', { querySelector: (selector: string) => (selector === '[data-landing-band]' && present ? target : null) })
  vi.stubGlobal('navigator', { sendBeacon })
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
  vi.stubGlobal('MutationObserver', FakeMutationObserver)
})

describe('<Beacon>', () => {
  it('posts one view when it mounts, as the contract\'s two-key body, and watches the band at half', () => {
    mount()
    expect(sendBeacon).toHaveBeenCalledTimes(1)
    expect(sendBeacon).toHaveBeenCalledWith('/api/v1/landing/beacon', beaconBody({ event: 'view', locale: 'en' }))
    expect(seen.threshold).toBe(0.5)
    expect(seen.observed).toBe(target)
    expect(mutations.options, 'the one attribute it waits on').toEqual({ attributes: true, attributeFilter: ['inert'] })
  })

  it('the scroll tree: half on screen but inert is no band; the first scroll lifts inert and posts one', () => {
    attributes.add('inert')
    mount()
    intersect(1)
    expect(events(), 'on screen at once, behind the words, inert: not seen').toEqual(['view'])
    attributes.delete('inert')
    mutations.callback!()
    expect(events()).toEqual(['view', 'band'])
    intersect(1)
    mutations.callback!()
    expect(events(), 'the first time only').toEqual(['view', 'band'])
  })

  it('the static tree: half on screen and not inert posts the band at once, once', () => {
    mount()
    intersect(0.4)
    expect(events(), 'under half').toEqual(['view'])
    intersect(0.5)
    expect(events()).toEqual(['view', 'band'])
    intersect(1)
    expect(events()).toEqual(['view', 'band'])
  })

  it('off screen again before the attribute goes: the latest answer counts', () => {
    attributes.add('inert')
    mount()
    intersect(1)
    intersect(0)
    attributes.delete('inert')
    mutations.callback!()
    expect(events()).toEqual(['view'])
    intersect(0.9)
    expect(events()).toEqual(['view', 'band'])
  })

  it('no target on the page: only the view, and nothing throws', () => {
    present = false
    mount()
    expect(events()).toEqual(['view'])
    expect(seen.callback).toBeNull()
  })

  it('with requestAnimationFrame the target is read two frames after mount — the tree the hero settles on, not the one it hydrated', () => {
    const frames: FrameRequestCallback[] = []
    const cancelled: number[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', (id: number) => cancelled.push(id))
    present = false
    mount()
    expect(events(), 'the view is posted at once').toEqual(['view'])
    expect(seen.observed, 'nothing observed yet').toBeNull()
    frames.shift()!(0)
    expect(seen.observed, 'after one frame still nothing').toBeNull()
    present = true
    frames.shift()!(0)
    expect(seen.observed, 'after the second frame the (new) target is observed').toBe(target)
    intersect(1)
    expect(events()).toEqual(['view', 'band'])
    vi.unstubAllGlobals()
  })

  it('unmounting before the second frame cancels the pending frame', () => {
    const frames: FrameRequestCallback[] = []
    const cancelled: number[] = []
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', (id: number) => cancelled.push(id))
    effects.length = 0
    Beacon({ locale: 'en' })
    const cleanup = effects[0]!()
    expect(typeof cleanup).toBe('function')
    ;(cleanup as () => void)()
    expect(cancelled, 'the first frame\'s id').toEqual([1])
    vi.unstubAllGlobals()
  })
})
