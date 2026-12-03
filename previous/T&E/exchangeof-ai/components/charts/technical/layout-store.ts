/* components/charts/technical/layout-store.ts — THE one file that touches `localStorage`
   (spec §3.5; tests/perimeter/charts-storage.test.ts holds every access here, inside `try`).

   `localStorage` throws in a private window, with site data blocked and over quota, and what it
   returns may have been written by another tab, an extension or an older build. So every read
   is parsed by lib/charts/layout-schema.ts (zod, size caps) and an invalid value is ignored
   whole; every write is refused, never truncated, when it is over a cap; and a throw anywhere
   is a status, never an exception: the chart then works in memory and ⋯ says so
   (`states.noStorage`, `states.storageFull`).

   Keys embed the server's per-viewer HMAC (`viewerKey`): two people on one browser never see
   each other's layout, and no user id is written. A signed-out viewer has no key and nothing
   is stored. Debouncing (400 ms, `setTimeout`) is the caller's; this file does the I/O only. */
import { layoutKey, parseStoredLayout, parseStoredSets, serializeLayout, serializeSets, setsKey, type Layout, type SavedSets } from '@/lib/charts/layout-schema'

export type StoreStatus = 'ok' | 'unavailable' | 'tooLarge'

function readRaw(key: string): { raw: string | null; status: StoreStatus } {
  try {
    return { raw: localStorage.getItem(key), status: 'ok' }
  } catch {
    return { raw: null, status: 'unavailable' }
  }
}

function writeRaw(key: string, json: string): StoreStatus {
  try {
    localStorage.setItem(key, json)
    return 'ok'
  } catch {
    return 'unavailable'
  }
}

/** The stored layout for this viewer and series, or null (absent, invalid, oversized). */
export function readLayout(viewerKey: string | null, code: string): { layout: Layout | null; status: StoreStatus } {
  if (viewerKey === null) return { layout: null, status: 'ok' }
  let key: string
  try {
    key = layoutKey(viewerKey, code)
  } catch {
    return { layout: null, status: 'unavailable' }
  }
  const got = readRaw(key)
  return { layout: parseStoredLayout(got.raw), status: got.status }
}

export function writeLayout(viewerKey: string | null, code: string, layout: Layout): StoreStatus {
  if (viewerKey === null) return 'ok'
  const s = serializeLayout(layout)
  if (!s.ok) return s.reason === 'tooLarge' ? 'tooLarge' : 'unavailable'
  try {
    return writeRaw(layoutKey(viewerKey, code), s.json)
  } catch {
    return 'unavailable'
  }
}

/** Reset chart: the stored layout is removed, and the defaults apply. */
export function clearLayout(viewerKey: string | null, code: string): StoreStatus {
  if (viewerKey === null) return 'ok'
  try {
    localStorage.removeItem(layoutKey(viewerKey, code))
    return 'ok'
  } catch {
    return 'unavailable'
  }
}

/** The viewer's saved indicator sets (Indicators › Saved sets). */
export function readSets(viewerKey: string | null): { sets: SavedSets | null; status: StoreStatus } {
  if (viewerKey === null) return { sets: null, status: 'ok' }
  let key: string
  try {
    key = setsKey(viewerKey)
  } catch {
    return { sets: null, status: 'unavailable' }
  }
  const got = readRaw(key)
  return { sets: parseStoredSets(got.raw), status: got.status }
}

export function writeSets(viewerKey: string | null, sets: SavedSets): StoreStatus {
  if (viewerKey === null) return 'ok'
  const s = serializeSets(sets)
  if (!s.ok) return s.reason === 'tooLarge' ? 'tooLarge' : 'unavailable'
  try {
    return writeRaw(setsKey(viewerKey), s.json)
  } catch {
    return 'unavailable'
  }
}
