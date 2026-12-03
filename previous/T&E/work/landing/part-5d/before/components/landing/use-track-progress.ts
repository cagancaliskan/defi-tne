'use client'

/* useTrackProgress — a pinned section's progress as a share of its track, and the phase it names (the landing rebuild,
   part 5, 17 Oct 2026, lane L5-CLOSE: the closing, where the market becomes the mark; unchanged in part 5b, where the
   market is the hero's candlestick chart and each candle becomes a column of the mark).

   The hero's and the how section's mechanism (components/landing/use-scroll-progress.ts, use-section-progress.ts — both
   left untouched): a section is a TRACK taller than the screen holding ONE sticky stage (`sticky top-0 h-svh`, never
   `fixed`); one passive scroll listener, throttled to one requestAnimationFrame, reads how far the page is through the
   track and writes it on the section. No library (house code under components/landing/** never imports `motion`), no
   smoothing: every value is a function of the scroll position, so scrolling back runs everything back.

     · p = clamp((scrollY − the track's top) / (the track's height − the stage's height), 0, 1) — the hero's
       `trackProgress`. `--p` on the section is p rounded to four places, written only when it changes.
     · NO CURVE, on purpose (the how section's reasoning, use-section-progress.ts): the closing's phases are thresholds
       on p (lib/landing/mark-geometry.ts: the field to 0.30, the mark from 0.85), and each candle eases its own flight
       in and out; the hero's cubic ease-out on top would spend the whole flight in the first half of the track and
       leave the finished mark half of it.
     · THE PHASE is `phaseOf(p)`, written as `data-<attr>` on the section ONLY when it changes.
     · THE STORE. A canvas cannot read `--p` without a style read a frame, so the hook also hands p to a small store
       (progressStore) the painter subscribes to: one write a frame, and the painter wakes only when p moved.
     · Measured on mount and whenever the track changes size (a ResizeObserver on the section; the window's resize).

   The pure parts are exported for tests/unit/landing/closing.test.ts. */
import { useEffect, type RefObject } from 'react'

import { trackProgress } from '@/components/landing/use-scroll-progress'

/** p as `--p` writes it: four places. */
export const roundProgress = (p: number): number => Math.round(p * 10000) / 10000

/** The latest p, and who wants to know when it moves. */
export type ProgressStore = {
  readonly value: number
  set(p: number): void
  subscribe(listener: () => void): () => void
}

export function progressStore(initial = 0): ProgressStore {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get value() {
      return value
    },
    set(p: number) {
      if (p === value) return
      value = p
      for (const l of Array.from(listeners)) l()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** The section that is the track and the sticky stage inside it (the caller's refs, stable for the component's life). */
export type TrackRefs = {
  section: RefObject<HTMLElement | null>
  stage: RefObject<HTMLElement | null>
}

export type TrackOptions = {
  /** The data attribute the phase is written to, without `data-` (e.g. `landing-closing-phase`). */
  attr: string
  /** The phase p is in (a module-level function: it is an effect dependency). */
  phaseOf: (p: number) => string
  /** Where p goes besides `--p`. */
  store?: ProgressStore | null
}

/** Drives `--p`, the phase attribute and the store of `section` while `active`. */
export function useTrackProgress(active: boolean, { section, stage }: TrackRefs, { attr, phaseOf, store = null }: TrackOptions): void {
  useEffect(() => {
    const root = section.current
    const pin = stage.current
    if (!active || !root || !pin) return

    const name = `data-${attr}`
    let top = 0
    let travel = 0
    let frame = 0
    let written: number | null = null
    let phase: string | null = null

    const measure = () => {
      top = root.getBoundingClientRect().top + window.scrollY
      travel = root.offsetHeight - pin.offsetHeight
    }

    const read = () => {
      const p = roundProgress(trackProgress(window.scrollY, top, travel))
      if (p !== written) {
        written = p
        root.style.setProperty('--p', String(p))
      }
      const next = phaseOf(p)
      if (next !== phase) {
        phase = next
        root.setAttribute(name, next)
      }
      store?.set(p)
    }

    let remeasure = false
    const run = () => {
      frame = 0
      if (remeasure) {
        remeasure = false
        measure()
      }
      read()
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(run)
    }
    const onResize = () => {
      remeasure = true
      onScroll()
    }

    measure()
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onResize)
    observer?.observe(root)
    return () => {
      observer?.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    }
  }, [active, section, stage, attr, phaseOf, store])
}
