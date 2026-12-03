'use client'

/* useSectionProgress — a pinned section's progress, as numbers (the landing rebuild, part 2, 17 Oct 2026, lane L-HOW:
   "How a transfer works", the four steps shown by a product frame that changes state as you scroll).

   The hero's mechanism (components/landing/use-scroll-progress.ts), generalised and left untouched: a section is a
   TRACK taller than the screen holding ONE sticky stage (`sticky top-0 h-svh`, never `fixed`); one passive scroll
   listener, throttled to one requestAnimationFrame, reads how far the page is through the track and writes it on the
   section. No library (house code under components/landing/** never imports `motion`), no smoothing: every value is
   a function of the scroll position, so scrolling back runs everything back.

     · p = clamp((scrollY − the track's top) / (the track's height − the stage's height), 0, 1) — the hero's
       `trackProgress`, the same function. `--p` on the section is `ease(p)`, rounded to four places.
     · THE STEP is the active index from `--p`: floor(e × steps), held to steps − 1 at the very end — for four steps
       0–.25, .25–.5, .5–.75, .75–1 (DIGEST.md §3 M4, linearity's "step = floor(progress × 3)"). Written as
       `data-<attr>` on the section ONLY when it changes; the CSS keys the active row and the frame's screen on it.
     · THE EASE. The default is none (identity), on purpose: the quarters are thresholds on `--p`, and a curve would
       share the track unevenly — the hero's cubic ease-out would end step three at 37 % of the track and give the
       last step 63 % of it. The movement itself is eased in time by the CSS (the frame's 0.35 s ease-out crossfade,
       the rows' 0.4 s fill and expansion), so the scroll decides WHICH state shows and the transition how it arrives.
       A caller that scrubs a continuous property may pass an ease.
     · Measured on mount and whenever the track changes size (a ResizeObserver on the section; the window's resize).

   The pure parts are exported for tests/unit/landing/how-scene.test.ts. */
import { useEffect, type RefObject } from 'react'

import { clamp01, trackProgress } from '@/components/landing/use-scroll-progress'

/** No curve: `--p` is the share of the track scrolled. */
export const linear = (p: number): number => clamp01(p)

/** The active step, 0 … steps − 1, from the eased progress `e`. */
export function stepAt(e: number, steps: number): number {
  if (!(steps > 0) || !(e > 0)) return 0
  return Math.min(steps - 1, Math.floor(clamp01(e) * steps))
}

/** The section that is the track and the sticky stage inside it (the caller's refs, stable for the component's life). */
export type SectionRefs = {
  section: RefObject<HTMLElement | null>
  stage: RefObject<HTMLElement | null>
}

export type SectionProgressOptions = {
  /** How many steps the track holds. */
  steps: number
  /** The data attribute the step is written to, without `data-` (e.g. `landing-how-step`). */
  attr: string
  /** The curve `--p` takes; none by default. */
  ease?: (p: number) => number
}

/** Drives `--p` and the step attribute of `section` while `active`. */
export function useSectionProgress(active: boolean, { section, stage }: SectionRefs, { steps, attr, ease = linear }: SectionProgressOptions): void {
  useEffect(() => {
    const root = section.current
    const pin = stage.current
    if (!active || !root || !pin) return

    const name = `data-${attr}`
    let top = 0
    let travel = 0
    let frame = 0
    let step: number | null = null

    const measure = () => {
      top = root.getBoundingClientRect().top + window.scrollY
      travel = root.offsetHeight - pin.offsetHeight
    }

    const read = () => {
      const e = ease(trackProgress(window.scrollY, top, travel))
      root.style.setProperty('--p', String(Math.round(e * 10000) / 10000))
      const next = stepAt(e, steps)
      if (next !== step) {
        step = next
        root.setAttribute(name, String(next))
      }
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
  }, [active, section, stage, steps, attr, ease])
}
