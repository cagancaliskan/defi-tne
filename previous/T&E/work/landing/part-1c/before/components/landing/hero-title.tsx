'use client'

/* <HeroTitle> — the landing's h1 text, rolling in (the landing rebuild, 14 Oct 2026). The catalog's
   `ibelick/text-roll` #56 (components/ui/text-roll.tsx, written verbatim — docs/ui-rules.md §5)
   turns each letter over once; this wrapper decides only where it may break and when each letter
   starts. It is hero-05's `title` (the C5 edit: `title: React.ReactNode`), so it renders inside the
   catalog's own <h1>.

     · ONE GROUP A WORD. The lede is split on spaces; each word is a <TextRoll> inside
       `inline-block whitespace-nowrap`, and a literal ' ' text node stands between groups. A line
       breaks only between words — never inside one — and the h1's accessible name is the lede
       exactly: TextRoll marks its letters `aria-hidden` and carries an `sr-only` copy of its word,
       so the name is those copies and the spaces (tests/unit/landing/hero-title.test.ts).
     · THE TIMING. The catalog's default starts letter i at i × 0.1 s — over five seconds for a
       headline. Here every letter steps on from the previous word's last one, so the roll runs
       left to right across the whole line, at most 0.02 s a letter and shortened so the last
       letter lands at about 1.5 s whatever the language's length. The exit half keeps the
       catalog's own 0.2 s lag behind its entry, and the duration its own 0.5 s.
     · REDUCED MOTION renders the plain string: the catalog file has no escape of its own, and a
       still headline is the whole of what the reader asked for. `useMediaQuery` is the hook the
       marquee wrapper reads (components/ui/marquee-utils), so every landing piece agrees.

   House code never imports `motion` (tests/perimeter/landing-truth.test.ts (c)): the library is
   the catalog file's import, not this one's. */
import { Fragment } from 'react'

import { TextRoll } from '@/components/ui/text-roll'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'

/** The whole roll ends here, in seconds: the last letter's exit has finished turning. */
export const ROLL_TOTAL = 1.5
/** The catalog's own per-letter duration and its exit lag (text-roll.tsx defaults). */
export const ROLL_DURATION = 0.5
export const ROLL_EXIT_LAG = 0.2
/** The step between two letters, at most. */
export const ROLL_STEP_MAX = 0.02

/** The words of the lede and, for each, the index of its first letter in the whole line. */
export function wordGroups(text: string): { word: string; start: number }[] {
  const out: { word: string; start: number }[] = []
  let start = 0
  for (const word of text.split(' ').filter((w) => w.length > 0)) {
    out.push({ word, start })
    start += word.length
  }
  return out
}

/** Seconds between two letters, so the last of `letters` finishes at `ROLL_TOTAL`. */
export function rollStep(letters: number): number {
  if (letters <= 1) return ROLL_STEP_MAX
  return Math.min(ROLL_STEP_MAX, (ROLL_TOTAL - ROLL_DURATION - ROLL_EXIT_LAG) / (letters - 1))
}

export function HeroTitle({ text }: { text: string }) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  if (reduced) return <>{text}</>

  const groups = wordGroups(text)
  const letters = groups.reduce((n, g) => n + g.word.length, 0)
  const step = rollStep(letters)
  return (
    <>
      {groups.map(({ word, start }, i) => (
        <Fragment key={`${i}-${word}`}>
          {i > 0 ? ' ' : null}
          <span className="inline-block whitespace-nowrap">
            <TextRoll duration={ROLL_DURATION} getEnterDelay={(k) => (start + k) * step} getExitDelay={(k) => (start + k) * step + ROLL_EXIT_LAG}>
              {word}
            </TextRoll>
          </span>
        </Fragment>
      ))}
    </>
  )
}
