/* <LitLetters> — the hero's h1, its letters lighting up in a shuffled order (the landing rebuild,
   part 1c, 16 Oct 2026; openhome's headline reveal: each letter from opacity 0, no colour and a
   30 px glow to solid, half a second each, 0.02 s apart in a shuffled order, from 1.2 s after load).

   HAND-WRITTEN ON PURPOSE, after a catalog search (docs/ui-rules.md §5, "Round 4 · landing part 1c
   records"): #27105 Text Blur Reveal, #3170 Blur Text Effect, #18544 Blur Reveal, #19228 Blur In
   Text, #26072 Glow Text Reveal and #26077 Flickering Text — none lights the letters in a shuffled
   order from a glow, most are scroll-triggered or sequential, and several import `motion`. This is
   markup and one CSS rule; no JavaScript, no `motion`.

     · ONE GROUP A WORD. Each word is an `inline-block whitespace-nowrap` span, with a plain space
       between groups, so a line breaks only between words.
     · THE ORDER is a deterministic shuffle of the letter indices, seeded by the title itself
       (FNV-1a into mulberry32), so the server and the browser agree and a title always lights the
       same way. Letter at shuffled place p starts at LIT_START + p · LIT_STEP seconds, written as its
       own `--lit-delay`.
     · THE NAME. The letters are `aria-hidden` (and so is their wrapper, with the spaces); one
       `sr-only` copy of the title inside the h1 is its accessible name, exactly.
     · THE MOTION is `@keyframes landing-lit` and the rule `.landing-lit > span > span` in
       app/globals.css, inside `@media (prefers-reduced-motion: no-preference)`: under reduced motion
       there is no animation at all and the title is solid at once.
     · THE SIZE. The largest display size that keeps the title to one or two lines at 1440 and to
       three at 390: 96 px at 1440, 44 px at 390, linear between, and never more than lets the
       longest word fit the phone's line (16 px gutters; Geist light at -0.025 em is under half an
       em a letter). So the Turkish title, whose first word is eighteen letters, sets at about 40 px
       on a phone and keeps its words. The size is the h1's own style: the house type roles stop at
       24 px, and this is the landing's one display line (pending the founder's line on the size).

   TWO TRIGGERS (part 2, 17 Oct 2026, lane L-HOW). `trigger="mount"` (the default) is everything above: the run
   starts at load, from LIT_START. `trigger="view"` is openhome's SDK heading (work/landing/references/openhome/
   capture.md, "ScrollTrigger start top 65%"): the wrapper carries `data-lit-on="view"` and its letters wait unlit
   (opacity 0, the keyframe's `from`) until the wrapper gets `data-lit`, which <LitOnView>
   (components/landing/lit-on-view.tsx) sets once the block reaches 35 % of the viewport; then the same shuffled
   glow-to-solid run plays, from 0 s (the trigger is the start). Both rules sit in app/globals.css inside
   `prefers-reduced-motion: no-preference`, so under reduced motion either trigger is solid at once. `as` picks the
   heading level (the hero's h1, the how section's h2) and `size` overrides the font size for a block narrower
   than the screen (the how section's left column).

   A LITANY (part 4, 17 Oct 2026, lane L4-NEVER: "What we never do", components/landing/never-band.tsx). `as="p"` draws
   a line of running text the same way (the four promises, one a line), `lineHeight` sets its leading (1.04 by default,
   the display line's), and `offsetMs` starts the whole run later: it is written once on the root as `--lit-offset`,
   which the rule `.landing-lit > span > span` adds to every letter's `--lit-delay` (app/globals.css,
   `calc(var(--lit-offset, 0ms) + var(--lit-delay))`), so lines sharing one <LitOnView> light one after the other.
   Without `offsetMs` and `lineHeight` the markup is byte for byte what it was (the hero's h1, the how h2).

   Server-safe: no hooks; it renders the same inside the client hero scene. */
import { Fragment, type CSSProperties } from 'react'

import { cn } from '@/lib/utils'

/** When the first letter starts, and the step between two letters in the shuffled order (seconds). */
export const LIT_START = 0.3
export const LIT_STEP = 0.02
/** Geist Sans at weight 300 and -0.025 em tracking draws a long word at under this many em a letter. */
export const LETTER_EM = 0.5

/** FNV-1a, 32-bit: the seed of a title. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (const ch of text) {
    h ^= ch.codePointAt(0)!
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/** mulberry32: a small seeded generator in 0..1. */
function generator(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** For each of `count` letters, its place in the shuffled order (a permutation of 0..count-1). */
export function litOrder(text: string, count: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i)
  const next = generator(hash(text))
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    const held = order[i]!
    order[i] = order[j]!
    order[j] = held
  }
  const place = new Array<number>(count)
  order.forEach((letter, p) => {
    place[letter] = p
  })
  return place
}

export type LitWord = { word: string; letters: { ch: string; delayMs: number }[] }

/** The title's words, each letter with its start in milliseconds (from `start` seconds; the load's LIT_START by default). */
export function litWords(text: string, start: number = LIT_START): LitWord[] {
  const words = text.split(' ').filter((w) => w.length > 0)
  const count = words.reduce((n, w) => n + Array.from(w).length, 0)
  const place = litOrder(text, count)
  let i = 0
  return words.map((word) => ({
    word,
    letters: Array.from(word).map((ch) => ({ ch, delayMs: Math.round((start + place[i++]! * LIT_STEP) * 1000) })),
  }))
}

/** The h1's font size: 44 px at 390, 96 px at 1440, linear between, capped so the longest word fits a phone line. */
export function litSize(text: string): string {
  const longest = Math.max(1, ...text.split(' ').map((w) => Array.from(w).length))
  return `min(clamp(2.75rem, 1.543rem + 4.952vw, 6rem), calc((100vw - 2rem) / ${longest * LETTER_EM}))`
}

/** When the letters light: at load (`mount`), or once the block is reached (`view`, set by <LitOnView>). */
export type LitTrigger = 'mount' | 'view'

export type LitLettersProps = {
  text: string
  className?: string
  /** The element: the hero's h1 (the default), a section's h2, or a line of running text (the never section's lines). */
  as?: 'h1' | 'h2' | 'p'
  id?: string
  trigger?: LitTrigger
  /** A font size for a block narrower than the screen; the h1's `litSize(text)` by default. */
  size?: string
  /** The leading, unitless; the display line's 1.04 by default. */
  lineHeight?: number
  /** Milliseconds added to every letter's start (`--lit-offset` on the root), so several runs on one trigger follow
   *  one another; none by default, and then no custom property is written. */
  offsetMs?: number
}

export function LitLetters({ text, className, as: Tag = 'h1', id, trigger = 'mount', size, lineHeight = 1.04, offsetMs }: LitLettersProps) {
  const view = trigger === 'view'
  const words = litWords(text, view ? 0 : LIT_START)
  const style = { fontSize: size ?? litSize(text), lineHeight, ...(offsetMs === undefined ? {} : { '--lit-offset': `${offsetMs}ms` }) } as CSSProperties
  return (
    <Tag id={id} className={cn('font-light tracking-tight text-foreground', className)} style={style}>
      <span className="sr-only">{text}</span>
      <span className="landing-lit" aria-hidden="true" data-lit-on={view ? 'view' : undefined}>
        {words.map(({ word, letters }, w) => (
          <Fragment key={`${w}-${word}`}>
            {w > 0 ? ' ' : null}
            <span className="inline-block whitespace-nowrap">
              {letters.map(({ ch, delayMs }, k) => (
                <span key={k} aria-hidden="true" style={{ '--lit-delay': `${delayMs}ms` } as CSSProperties}>
                  {ch}
                </span>
              ))}
            </span>
          </Fragment>
        ))}
      </span>
    </Tag>
  )
}
