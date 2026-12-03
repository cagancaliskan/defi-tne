'use client'
/* The workspace's small external stores and browser hooks. Everything the engine reports many
   times a second (the bar under the crosshair, the visible bars, the pane boxes, the pointer's
   price) lives in a store the legend and the panels subscribe to, so a mouse move re-renders the
   legend and never the workspace. Browser facts (the theme, reduced motion, a coarse pointer,
   full screen) are read through `useSyncExternalStore`, never set from an effect. */
import { useSyncExternalStore } from 'react'
import { resolveTokens, themeKey, watchTheme, type Theme } from './engine/theme'

export type Store<T> = { get: () => T; set: (v: T) => void; subscribe: (l: () => void) => () => void }

export function createStore<T>(initial: T, same: (a: T, b: T) => boolean = Object.is): Store<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set: (v) => {
      if (same(value, v)) return
      value = v
      for (const l of listeners) l()
    },
    subscribe: (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
  }
}

export function useStore<T>(s: Store<T>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get)
}

export type PaneBox = { top: number; height: number }
export type Range2 = { from: number; to: number } | null

export const sameRange = (a: Range2, b: Range2) => a === b || (!!a && !!b && a.from === b.from && a.to === b.to)

export type WorkspaceStores = {
  /** The primary's bar under the crosshair; null = resting on the latest bar, or a slot where
   *  the primary did not publish (then `slot` is set). */
  track: Store<number | null>
  /** The axis slot under the crosshair (the union with compared series); null = at rest. */
  slot: Store<number | null>
  visible: Store<Range2>
  panes: Store<PaneBox[]>
  /** The pointer's price on the price pane, on the drawn scale. */
  pointer: Store<number | null>
  /** The price-pane legend's height in px (the scale's top margin keeps the line below it). */
  legend: Store<number>
}

export function createStores(): WorkspaceStores {
  return { track: createStore<number | null>(null), slot: createStore<number | null>(null), visible: createStore<Range2>(null, sameRange), panes: createStore<PaneBox[]>([]), pointer: createStore<number | null>(null), legend: createStore(0) }
}

// ── the theme ─────────────────────────────────────────────────────────────────────────────

let cached: { key: string; theme: Theme } | null = null
function currentTheme(): Theme {
  const key = themeKey()
  if (!cached || cached.key !== key) cached = { key, theme: resolveTokens(document.body) }
  return cached.theme
}

/** The resolved tokens; null on the server (the workspace only renders on the client). */
export function useChartTheme(): Theme | null {
  return useSyncExternalStore(watchTheme, currentTheme, () => null)
}

// ── media ─────────────────────────────────────────────────────────────────────────────────

const REDUCED = '(prefers-reduced-motion: reduce)'
const COARSE = '(pointer: coarse)'
const NARROW = '(max-width: 767.98px)'
const subscribers = new Map<string, (cb: () => void) => () => void>()
function subscriberOf(query: string) {
  let s = subscribers.get(query)
  if (!s) {
    s = (cb: () => void) => {
      const mq = matchMedia(query)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    }
    subscribers.set(query, s)
  }
  return s
}

function useMedia(query: string): boolean {
  return useSyncExternalStore(subscriberOf(query), () => matchMedia(query).matches, () => false)
}

export function useReducedMotion(): boolean {
  return useMedia(REDUCED)
}

export function useCoarsePointer(): boolean {
  return useMedia(COARSE)
}

/** Below the md breakpoint (768): dialogs become bottom sheets. */
export function useNarrow(): boolean {
  return useMedia(NARROW)
}

// ── the platform ──────────────────────────────────────────────────────────────────────────

/** A browser fact that never changes while the page lives. */
const never = () => () => {}

const MAC = /Mac|iPhone|iPad|iPod/
function isMac(): boolean {
  const n = navigator as Navigator & { userAgentData?: { platform?: string } }
  return MAC.test(n.userAgentData?.platform ?? n.platform ?? '')
}

/** macOS or iOS: shortcuts are written ⌥, not Alt (keys.ts `shortcutText`). */
export function useMac(): boolean {
  return useSyncExternalStore(never, isMac, () => false)
}

// ── full screen (spec C3) ─────────────────────────────────────────────────────────────────

const onFullscreen = (cb: () => void) => {
  document.addEventListener('fullscreenchange', cb)
  return () => document.removeEventListener('fullscreenchange', cb)
}

/** Full screen on the DOCUMENT, never on the workspace element: an element-level request hides
 *  every Radix portal (dialogs, menus), so the workspace instead becomes `fixed inset-0` while
 *  the document is full screen. `enabled` is false on iPhone Safari, and then no button is drawn. */
export function useFullscreen(): { enabled: boolean; on: boolean; toggle: () => void } {
  const on = useSyncExternalStore(onFullscreen, () => document.fullscreenElement !== null, () => false)
  const enabled = useSyncExternalStore(never, () => document.fullscreenEnabled === true, () => false)
  const toggle = () => {
    const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    p.catch(() => {})
  }
  return { enabled, on, toggle }
}
