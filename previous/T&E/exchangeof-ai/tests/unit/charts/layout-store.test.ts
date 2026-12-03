/* Spec §3.5 / §8.1 — the one file that touches localStorage
   (components/charts/technical/layout-store.ts). Pins: a throwing get or set gives the defaults and
   a status, never an exception; garbage, a wrong version, over 64 KB and over 200 drawings are
   ignored whole; a write over a cap is refused ('tooLarge'), never truncated; the key embeds the
   server's viewerKey, and a signed-out viewer stores nothing. The URL-over-storage rule is pinned
   in state.test.ts (initialState). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LAYOUT_LIMITS, LAYOUT_VERSION, layoutKey, type Layout, type SavedSets } from '@/lib/charts/layout-schema'
import { clearLayout, readLayout, readSets, writeLayout, writeSets } from '@/components/charts/technical/layout-store'

const VK = '0123456789abcdef'

function memory(): Storage & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => void map.set(k, v),
  }
}

const throwing: Storage = {
  length: 0,
  clear: () => {},
  key: () => null,
  getItem: () => {
    throw new Error('SecurityError')
  },
  setItem: () => {
    throw new Error('QuotaExceededError')
  },
  removeItem: () => {
    throw new Error('SecurityError')
  },
}

const layout = (over: Partial<Layout> = {}): Layout => ({
  v: LAYOUT_VERSION,
  type: 'line',
  interval: 'week',
  scale: 'auto',
  compareMode: 'overlay',
  indicators: [{ kind: 'sma', params: { length: 20 }, uid: 'sma1', visible: true, width: 1 }],
  drawings: [],
  settings: { grid: true, lastValue: true, invert: false },
  panel: { open: false, tab: 'details' },
  ...over,
})

afterEach(() => vi.unstubAllGlobals())

describe('the layout store', () => {
  it('writes under te-chart:v1:<viewerKey>:<code> and reads it back', () => {
    const s = memory()
    vi.stubGlobal('localStorage', s)
    expect(writeLayout(VK, 'AZ-1', layout())).toBe('ok')
    expect([...s.map.keys()]).toEqual([layoutKey(VK, 'AZ-1')])
    expect(layoutKey(VK, 'AZ-1')).toContain(VK)
    expect(readLayout(VK, 'AZ-1')).toEqual({ layout: layout(), status: 'ok' })
    expect(readLayout(VK, 'OTHER').layout).toBeNull()
  })

  it('a throwing localStorage gives the defaults and a status, never an exception', () => {
    vi.stubGlobal('localStorage', throwing)
    expect(readLayout(VK, 'AZ-1')).toEqual({ layout: null, status: 'unavailable' })
    expect(writeLayout(VK, 'AZ-1', layout())).toBe('unavailable')
    expect(clearLayout(VK, 'AZ-1')).toBe('unavailable')
    expect(readSets(VK)).toEqual({ sets: null, status: 'unavailable' })
  })

  it('no localStorage at all (a server, a locked-down frame) is the same', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(readLayout(VK, 'AZ-1').layout).toBeNull()
    expect(writeLayout(VK, 'AZ-1', layout())).toBe('unavailable')
  })

  it('garbage, a wrong version, over 64 KB and over 200 drawings are ignored whole', () => {
    const s = memory()
    vi.stubGlobal('localStorage', s)
    const k = layoutKey(VK, 'AZ-1')
    for (const raw of ['{not json', JSON.stringify({ ...layout(), v: 2 }), JSON.stringify({ ...layout(), type: 'area' }), 'x'.repeat(LAYOUT_LIMITS.bytes + 1)]) {
      s.map.set(k, raw)
      expect(readLayout(VK, 'AZ-1').layout, raw.slice(0, 20)).toBeNull()
    }
    const many = Array.from({ length: LAYOUT_LIMITS.drawings + 1 }, (_, i) => ({ id: `h${i}`, kind: 'hline', p: '1', style: { w: 1, dash: 'solid', ink: 'fg' } }))
    s.map.set(k, JSON.stringify({ ...layout(), drawings: many }))
    expect(readLayout(VK, 'AZ-1').layout).toBeNull()
  })

  it('a write over a cap is refused, never truncated', () => {
    const s = memory()
    vi.stubGlobal('localStorage', s)
    const notes = Array.from({ length: 200 }, (_, i) => ({ id: `n${i}`, kind: 'note' as const, a: { t: '2026-09-01', p: '1' }, text: 'x'.repeat(280), style: { w: 1 as const, dash: 'solid' as const, ink: 'fg' as const } }))
    expect(writeLayout(VK, 'AZ-1', layout({ drawings: notes }))).toBe('tooLarge')
    expect(s.map.size).toBe(0)
  })

  it('a signed-out viewer (no key) stores nothing and reads nothing', () => {
    const s = memory()
    vi.stubGlobal('localStorage', s)
    expect(writeLayout(null, 'AZ-1', layout())).toBe('ok')
    expect(s.map.size).toBe(0)
    expect(readLayout(null, 'AZ-1')).toEqual({ layout: null, status: 'ok' })
  })

  it('a malformed viewerKey is refused (never a raw user id in a key)', () => {
    vi.stubGlobal('localStorage', memory())
    expect(readLayout('user-42', 'AZ-1').status).toBe('unavailable')
    expect(writeLayout('user-42', 'AZ-1', layout())).toBe('unavailable')
  })

  it('reset removes the key; saved sets round-trip', () => {
    const s = memory()
    vi.stubGlobal('localStorage', s)
    writeLayout(VK, 'AZ-1', layout())
    expect(clearLayout(VK, 'AZ-1')).toBe('ok')
    expect(s.map.size).toBe(0)
    const sets: SavedSets = { v: LAYOUT_VERSION, sets: [{ name: 'Mine', indicators: [{ kind: 'rsi', params: { length: 14 }, width: 1 }] }] }
    expect(writeSets(VK, sets)).toBe('ok')
    expect(readSets(VK).sets).toEqual(sets)
  })
})
