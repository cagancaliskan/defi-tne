'use client'

/* useSectionProgress — a pinned section's progress, as numbers (the landing rebuild, part 2, 17 Oct 2026, lane L-HOW:
   "How a transfer works", the four steps shown by a product frame that changes state as you scroll; the step's starts
   and the jump, part 7, 17 Oct 2026, the audit's ranks 2 and 10).

   The hero's mechanism (components/landing/use-scroll-progress.ts), generalised and left untouched: a section is a
   TRACK taller than the screen holding ONE sticky stage (`sticky top-0 h-svh`, never `fixed`); one passive scroll
   listener, throttled to one requestAnimationFrame, reads how far the page is through the track and writes it on the
   section. No library (house code under components/landing/** never imports `motion`), no smoothing: every value is
   a function of the scroll position, so scrolling back runs everything back.

     · p = clamp((scrollY − the track's top) / the TRAVEL, 0, 1), the travel being the track's height less the
       stage's — the hero's `trackProgress`, the same function. `--p` on the section is p itself, rounded to four
       places: linear, no curve (see THE CURVE).
     · THE STEP is the active index from `--p`: the last step whose START p has reached. The starts are the caller's,
       ascending from 0; `evenStarts(n)` gives equal shares (0, 1/n, 2/n …). The how section passes HOW_STARTS
       (components/landing/how-steps.ts): 0, .2, .4, .6 — steps one to three a fifth of the travel each, step four
       the long end, .6 to 1 (the audit's rank 2: its door opens about a screen earlier). Written as `data-<attr>`
       on the section ONLY when it changes; the CSS keys the active row and the frame's screen on it.
     · THE CURVE: none, on purpose. The starts are thresholds on `--p`, and a curve would move them — the hero's
       square ease-out (`easeOutQuad`, 1 − (1 − p)²) would reach the starts .2, .4 and .6 at 11 %, 23 % and 37 % of
       the travel, so step three would end at 37 % and step four take 63 % of it instead of 40 %. The movement
       itself is eased in time by the CSS (the frame's 0.35 s ease-out crossfade, the rows' 0.4 s fill and
       expansion), so the scroll decides WHICH state shows and the transition how it arrives.
     · THE JUMP (the audit's rank 10). The hook returns `toStep(i)`: an instant jump (`behavior: 'instant'`, never
       smooth) to the MIDDLE of step i's share of the travel (`stepMiddles`; for the how section .1, .3, .5 and .8 —
       step four's is the audit's `top + travel × 0.8`), unless the stage is already pinned on step i. The how
       section's rows call it when one of them takes the focus and when a step's title link is clicked, so the
       raised row, the frame and the focus agree. The step itself is still written only from the scroll position:
       the jump moves the window, the listener does the rest. A no-op while the hook is inactive (the static tree).
       ONCE MORE ON THE NEXT FRAME (the gate fix, 18 Oct 2026): a focus is followed by the browser's own scroll of the
       focused element into view, AFTER the focus event (HTML's focus steps run the focusing steps, then "scroll into
       view"), and an element on a sticky stage can be judged from where the stage stood before the jump — so a door
       focused from below could be carried off the step again. `toStep` therefore runs the same jump a second time in
       the next animation frame, before it is painted; `jumpFor` answers null once the stage is pinned on the step, so
       the second run moves nothing unless the window was carried off it.
     · Measured on mount and whenever the track changes size (a ResizeObserver on the section; the window's resize);
       the jump measures afresh.

   The pure parts are exported for tests/unit/landing/how-scene.test.ts. */
import { useEffect, type RefObject } from 'react'

import { clamp01, trackProgress } from '@/components/landing/use-scroll-progress'

/** No curve: `--p` is the share of the track scrolled. */
export const linear = (p: number): number => clamp01(p)

/** Four places, as `--p` is written. */
const round4 = (x: number): number => Math.round(x * 10000) / 10000

/** Equal shares: where each of `steps` steps starts on the travel (0, 1/n, 2/n …). */
export function evenStarts(steps: number): number[] {
  return steps > 0 ? Array.from({ length: Math.floor(steps) }, (_, i) => round4(i / steps)) : []
}

/** The active step, 0 … starts.length − 1, from the progress `e`: the last step whose start `e` has reached (`starts`
 *  ascends from 0; past the end, the last step holds). */
export function stepAt(e: number, starts: readonly number[]): number {
  if (!(e > 0)) return 0
  const at = clamp01(e)
  let step = 0
  for (let i = 1; i < starts.length; i++) if (at >= starts[i]!) step = i
  return step
}

/** Where a jump to each step lands: the middle of its share of the travel (the last one's runs to 1), to four places. */
export function stepMiddles(starts: readonly number[]): number[] {
  return starts.map((s, i) => round4((s + (starts[i + 1] ?? 1)) / 2))
}

/** A track's place on the page: its top (document coordinates) and its travel (its height less the stage's). */
export type Track = { top: number; travel: number }

/** The scroll position that shows step `i` on the pinned stage — the middle of its share — or null when there is
 *  nothing to do: no travel, no such step, or the stage already pinned (0 ≤ raw progress ≤ 1) on step `i`. */
export function jumpFor(i: number, scrollY: number, { top, travel }: Track, starts: readonly number[]): number | null {
  if (!(travel > 0) || !(i >= 0 && i < starts.length)) return null
  const raw = (scrollY - top) / travel
  if (raw >= 0 && raw <= 1 && stepAt(raw, starts) === i) return null
  return Math.round(top + travel * stepMiddles(starts)[i]!)
}

/** The section that is the track and the sticky stage inside it (the caller's refs, stable for the component's life). */
export type SectionRefs = {
  section: RefObject<HTMLElement | null>
  stage: RefObject<HTMLElement | null>
}

export type SectionProgressOptions = {
  /** Where each step starts on the travel, ascending from 0 — a module constant, so the effect is not re-run. */
  starts: readonly number[]
  /** The data attribute the step is written to, without `data-` (e.g. `landing-how-step`). */
  attr: string
}

/** The track's top and travel, read now. */
function measureTrack(root: HTMLElement, pin: HTMLElement): Track {
  return { top: root.getBoundingClientRect().top + window.scrollY, travel: root.offsetHeight - pin.offsetHeight }
}

/** Drives `--p` and the step attribute of `section` while `active`; returns `toStep(i)`, the instant jump to step `i`
 *  (a no-op while inactive). */
export function useSectionProgress(active: boolean, { section, stage }: SectionRefs, { starts, attr }: SectionProgressOptions): (i: number) => void {
  useEffect(() => {
    const root = section.current
    const pin = stage.current
    if (!active || !root || !pin) return

    const name = `data-${attr}`
    let track: Track = { top: 0, travel: 0 }
    let frame = 0
    let step: number | null = null

    const measure = () => {
      track = measureTrack(root, pin)
    }

    const read = () => {
      const e = linear(trackProgress(window.scrollY, track.top, track.travel))
      root.style.setProperty('--p', String(round4(e)))
      const next = stepAt(e, starts)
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
  }, [active, section, stage, starts, attr])

  // Called from the rows' focus and click handlers, never during render; its identity is nobody's dependency.
  return (i: number) => {
    const root = section.current
    const pin = stage.current
    if (!active || !root || !pin) return
    const jump = () => {
      const to = jumpFor(i, window.scrollY, measureTrack(root, pin), starts)
      if (to !== null) window.scrollTo({ top: to, behavior: 'instant' })
    }
    jump()
    // The browser scrolls a focused element into view after the focus event: check the place once more before the
    // next paint (THE JUMP, above). A no-op when the stage is still pinned on step i.
    window.requestAnimationFrame(jump)
  }
}
