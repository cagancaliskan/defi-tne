'use client'

/* <LitOnView> — the "when in view" trigger for a block's entrance (the landing rebuild, part 2, 17 Oct 2026, lane
   L-HOW: the how section's letter-reveal headline and its product frame).

   openhome's SDK heading (work/landing/references/openhome/capture.md: "ScrollTrigger start top 65%", once) is a
   time-based run fired by the scroll, not scrubbed: the letters light up once the heading's top passes 65 % of the
   viewport. Here the observed block is the wrapper this component draws; when its top reaches 65 % of the viewport
   — the block covers the bottom 35 % — it sets `data-lit` on itself and on every `.landing-lit` inside it, once,
   and stops observing. The CSS does the rest (app/globals.css, inside `prefers-reduced-motion: no-preference`):
   `.landing-lit[data-lit] > span > span` lights the letters of a <LitLetters trigger="view">, and the how section's
   frame rises in under `[data-lit]` (the `.landing-enter` idiom of the hero, 0.6 s).

     · A block already ABOVE the line when the observer first reports (a reload half-way down the page, the
       `#how` anchor) is lit at once: an IntersectionObserver reports a block scrolled past as not intersecting,
       so the test is "intersecting, or its top is above the line".
     · Without IntersectionObserver (an old engine) the block is lit at once.
     · Without JavaScript nothing sets `data-lit`; the section that draws this component carries a <noscript> rule
       that shows the letters and the frame solid.

   One observer per block, no scroll listener, no library (house code under components/landing/** never imports
   `motion`). */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'

/** The block is reached when its top passes this share of the viewport from the top (openhome's "top 65%"). */
export const LIT_LINE = 0.65

/** The observer's root margin: the viewport with its bottom 35 % cut off, so "intersecting" means "above the line". */
export const LIT_ROOT_MARGIN = `0px 0px -${Math.round((1 - LIT_LINE) * 100)}% 0px`

/** Whether a block is reached: it crosses the cut viewport, or it lies wholly above it (scrolled past). */
export function reached(entry: { isIntersecting: boolean; boundingClientRect: { top: number; bottom: number }; rootBounds: { top: number } | null }): boolean {
  return entry.isIntersecting || entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0)
}

export type LitOnViewProps = {
  children: ReactNode
  className?: string
  style?: CSSProperties
} & { [data: `data-${string}`]: string | undefined }

export function LitOnView({ children, className, style, ...data }: LitOnViewProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const block = ref.current
    if (!block) return
    const light = () => {
      block.setAttribute('data-lit', '')
      for (const el of Array.from(block.querySelectorAll('.landing-lit'))) el.setAttribute('data-lit', '')
    }
    if (block.hasAttribute('data-lit')) return
    if (typeof IntersectionObserver === 'undefined') {
      light()
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(reached)) {
          light()
          observer.disconnect()
        }
      },
      { rootMargin: LIT_ROOT_MARGIN, threshold: 0 },
    )
    observer.observe(block)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={ref} className={className} style={style} {...data}>
      {children}
    </div>
  )
}
