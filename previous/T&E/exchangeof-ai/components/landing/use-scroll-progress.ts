'use client'

/* useScrollProgress — the landing hero's first scroll, as numbers (the landing rebuild, part 1e, 16 Oct 2026).

   The founder, 16 Oct 2026, of the part-1c first scroll (#1849's ContainerScale): "the hero scaling down until it
   disappears is not a bad idea generally but making the whole page scale down looks like a cheap powerpoint design,
   make the morph more homogeneous." So nothing scales as a layer any more. openhome's first scroll
   (work/landing/references/DIGEST.md §3 M1) is the model: ONE gesture, scrubbed by the scroll position with no
   smoothing and reversible, in which the hero's one object — here the chart — travels into the next view's slot.

     · p is how far the page has scrolled through the track: (scrollY − the track's top) / (the track's height − the
       sticky stage's height), clamped to 0 … 1. The stage is `h-svh`, so its own height is the travel's other end
       (100svh in pixels, which a phone's moving address bar does not change). (Part 7's short window, where the stage
       grew past the screen and the track added a 90svh spacer, is retired in part 8: the two-tile bento fits one
       screen, 1000 × 540 included; the subtraction is the same either way.)
     · e = 1 − (1 − p)², a quadratic ease-out, written to the section as `--p` — the one variable every rule of the
       `.landing-hero` block in app/globals.css reads. No spring, no lerp. (openhome's is GSAP power3.out, quartic; this
       hook ran a cubic until 17 Oct 2026. The audit of that day, rank 8: with the cubic one wheel notch of 100 px took
       the words to 18 % and hid Request access after 127 px — 76 px on a 540 px screen — and the track's last 220 px
       moved nothing. With the square, at 1440 × 900 (a travel of 90svh, 810 px) the first notch leaves the words at
       42 %, they are gone at 183 px (e = 0.4: p = 1 − √0.6 = 0.225) and the last tile is whole at 695 px (e = 0.98:
       p = 1 − √0.02 = 0.859); at 540 tall, 110 px and 417 px of a 486 px travel. Since part 8 the last tile is the
       providers tile, `--i` 1, whole at e = 0.86: 507 px at 900 tall, 304 px at 540; the chart lands at the end.)
     · `data-landing-morph` on the section: `start` below 0.02, `end` above 0.98, `moving` between (the chart takes
       `will-change: transform` only while moving); `data-landing-text-hidden` once e passes 0.4 (TEXT_GONE), where the text
       block's opacity reaches 0, so Request access can no longer be focused or clicked behind the tiles; and the
       returned `covered` (e below 0.45, where the first tile starts to show): the scene makes the bento `inert` and
       `aria-hidden` while it holds, so the first screen holds one control.
     · THE CHART'S MOVE, measured on mount and whenever a box changes size (a ResizeObserver on the track, the band
       and the index tile's free area; and the window's resize): the band's rect is its STATIC frame's (the element
       that holds the transformed wrapper, so the move never measures itself), the slot's is the largest box of the
       band's own aspect that fits the index tile's free area, at its bottom-left corner — the hook sizes the slot
       element to it. Both are read in the same frame from inside the sticky stage, so their difference does not
       depend on the scroll position. `--mx` / `--my` = the slot's left / top less the band's; `--ms` = the slot's
       width over the band's — one uniform scale, so the chart is never distorted. The CSS interpolates the
       transform by e; the canvas inside is never resized during the move (transform only).
       THE AREA'S SHAPE (part 8b, 18 Oct 2026, the orchestrator's capture). From `md` the free area is a box of the
       band's own aspect, as wide as the index cell: the hook writes that aspect as `--band-aspect` (four decimals)
       on the section, and the scene's class `md:aspect-(--band-aspect)` reads it (app/globals.css reads nothing
       new). So the slot fills the area, and the chart sits under the caption with only the cell's gap between them;
       under the cell's cap (a phone on its side) the area shrinks and the slot is height-bound at its foot. The
       number is written BEFORE the area is measured: the area's height comes from it, and reading its box after the
       write forces the layout. Below `md` the area fills the cell as before (the class is `md:` only). The aspect
       does not move with the scroll, so the observer's next pass writes the same number and nothing loops.

   A passive scroll listener, throttled to one requestAnimationFrame; no library (house code under
   components/landing/** never imports `motion`, tests/perimeter/landing-truth.test.ts (c)). The pure parts are
   exported for tests/unit/landing/hero-scene.test.ts. */
import { useEffect, useState, type RefObject } from 'react'

/** The text block's opacity reaches 0 here (eased progress); past it the text is hidden outright. */
export const TEXT_GONE = 0.4
/** The first tile starts to show here; below it the bento is inert and aria-hidden. */
export const TILES_FROM = 0.45
/** Within this of either end the morph reads as `start` or `end`. */
export const MORPH_EDGE = 0.02

export type MorphState = 'start' | 'moving' | 'end'
export type Box = { left: number; top: number; width: number; height: number }

export const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x)

/** A quadratic ease-out (gentler than openhome's quartic and the cubic before it: the morph fills the track, and the
 *  first wheel notch no longer erases the first screen). */
export const easeOutQuad = (p: number): number => 1 - (1 - clamp01(p)) ** 2

export function morphState(e: number): MorphState {
  return e < MORPH_EDGE ? 'start' : e > 1 - MORPH_EDGE ? 'end' : 'moving'
}

/** How far the page is through the track: past its top, over its travel; a track with no travel is done. */
export function trackProgress(scrollY: number, top: number, travel: number): number {
  return travel > 0 ? clamp01((scrollY - top) / travel) : 1
}

/** The largest box of `aspect` (width / height) inside `area`, at its bottom-left corner. */
export function fitSlot(area: Box, aspect: number): Box {
  if (!(aspect > 0) || area.width <= 0 || area.height <= 0) return { left: area.left, top: area.top + Math.max(0, area.height), width: 0, height: 0 }
  const width = Math.min(area.width, area.height * aspect)
  const height = width / aspect
  return { left: area.left, top: area.top + area.height - height, width, height }
}

/** The chart's move from the band to the slot: the top-left corner's travel and one uniform scale. */
export function chartMove(band: Box, slot: Box): { mx: number; my: number; ms: number } {
  return { mx: slot.left - band.left, my: slot.top - band.top, ms: band.width > 0 ? slot.width / band.width : 1 }
}

const boxOf = (r: DOMRect): Box => ({ left: r.left, top: r.top, width: r.width, height: r.height })

/** The elements the morph reads and writes: the track, its sticky stage, the band's static frame, the index tile's
 *  free area and the slot inside it (the caller's refs, stable for the component's life). */
export type MorphRefs = {
  section: RefObject<HTMLElement | null>
  stage: RefObject<HTMLElement | null>
  band: RefObject<HTMLElement | null>
  area: RefObject<HTMLElement | null>
  slot: RefObject<HTMLElement | null>
}

/** Drives the first scroll of `section` while `active`; returns whether the bento is still covered (e < 0.45). */
export function useScrollProgress(active: boolean, { section, stage, band, area, slot }: MorphRefs): boolean {
  const [covered, setCovered] = useState(true)

  useEffect(() => {
    const root = section.current
    const pin = stage.current
    const from = band.current
    const room = area.current
    const to = slot.current
    if (!active || !root || !pin || !from || !room || !to) return

    let top = 0
    let travel = 0
    let frame = 0
    let state: MorphState | null = null
    let hidden: boolean | null = null
    let under: boolean | null = null

    const measure = () => {
      top = root.getBoundingClientRect().top + window.scrollY
      travel = root.offsetHeight - pin.offsetHeight
      const b = from.getBoundingClientRect()
      if (b.width <= 0 || b.height <= 0) return
      root.style.setProperty('--band-aspect', String(Math.round((b.width / b.height) * 10000) / 10000))
      const fit = fitSlot(boxOf(room.getBoundingClientRect()), b.width / b.height)
      to.style.setProperty('width', `${fit.width}px`)
      to.style.setProperty('height', `${fit.height}px`)
      const m = chartMove(boxOf(b), boxOf(to.getBoundingClientRect()))
      root.style.setProperty('--mx', `${Math.round(m.mx * 100) / 100}px`)
      root.style.setProperty('--my', `${Math.round(m.my * 100) / 100}px`)
      root.style.setProperty('--ms', String(Math.round(m.ms * 100000) / 100000))
    }

    const read = () => {
      const e = easeOutQuad(trackProgress(window.scrollY, top, travel))
      root.style.setProperty('--p', String(Math.round(e * 10000) / 10000))
      const next = morphState(e)
      if (next !== state) {
        state = next
        root.setAttribute('data-landing-morph', next)
      }
      const gone = e > TEXT_GONE
      if (gone !== hidden) {
        hidden = gone
        root.toggleAttribute('data-landing-text-hidden', gone)
      }
      const behind = e < TILES_FROM
      if (behind !== under) {
        under = behind
        setCovered(behind)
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
    for (const el of [root, from, room]) observer?.observe(el)
    return () => {
      observer?.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    }
  }, [active, section, stage, band, area, slot])

  return covered
}
