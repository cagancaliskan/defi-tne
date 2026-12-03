/* The closing's clock — the set piece as ONE time-driven event (the landing rebuild, part 5d, 17 Oct 2026, lane
   L5D-CLOSE). Pure: a time in, a frame out; no DOM, no clock read, no Math.random. components/landing/closing-mark.tsx
   reads the time (performance.now(), from the moment the stage is reached) and asks this file what to draw.

   THE FOUNDER, 17 Oct 2026, of part 5b/5c's 220svh track that gathered the chart into the mark as the reader scrolled:
   "that morph into the T&E logo from candle graph is requiring too much scroll, it can be a one time only animation
   which happens automatically maybe". So the closing has no track and nothing reads the scroll: when the stage is
   reached the event plays ONCE, on its own, like the hero's load choreography (components/landing/hero-scene.tsx ENTER:
   the letters, the lines, the button and the candles arriving on one timeline), and then the mark stands, forever.

   ONE TIMELINE, t = 0 when the stage is reached:
     · the h2's letters light from 0 (<LitLetters trigger="view">), the door rises at 600 ms and the waitlist line at
       750 ms (`--enter-delay`, components/landing/closing.tsx) — the words are CSS, this file is the band's part;
     · the chart REVEALS stick by stick from REVEAL_START (300 ms): the hero's own reveal, lib/landing/chart-geometry.ts
       revealProgress(i, elapsed − REVEAL_START) — candle i 24 ms after candle i − 1, 160 ms each — for revealDuration(n)
       (1 576 ms for sixty candles);
     · it HOLDS still for HOLD_MS (700 ms): the chart, read;
     · the FLIGHT, FLIGHT_MS (1 600 ms) from flightStart(n): p = FORM_FROM + (FORM_TO − FORM_FROM) · q, q the share of
       the flight gone (0.30 → 0.85), fed to lib/landing/mark-geometry.ts flyerAt — so each candle's own stagger and
       in-out easing are part 5b's, untouched: the leftmost leaves first, every candle has landed by p = 0.85;
     · then the MARK: p = 1, still. The loop ends; nothing is drawn again but on a resize.
   Sixty candles: the flight starts at 300 + 1 576 + 700 = 2 576 ms and the mark stands at 4 176 ms (thirty, on a phone:
   1 856 and 3 456 ms). Before the stage is reached (elapsed < 0) nothing is drawn; under reduced motion the painter asks
   for Infinity — the finished mark at once.

   p is the share of the choreography mark-geometry.ts speaks in: 0 in the field (revealing, then holding), 0.30 … 0.85
   in flight, 1 once the mark stands; the phase is closingPhase(p). Monotone in time for a given n. Held by
   tests/unit/landing/closing-clock.test.ts. */
import { revealDuration } from '@/lib/landing/chart-geometry'
import { clamp01, closingPhase, FORM_FROM, FORM_TO, type ClosingPhase } from '@/lib/landing/mark-geometry'

/** When the first candle starts to grow, ms after the stage is reached (the letters light from 0). */
export const REVEAL_START = 300
/** How long the revealed chart stands still before it gathers (ms). */
export const HOLD_MS = 700
/** How long the gathering takes, the first candle's departure to the last one's landing (ms). */
export const FLIGHT_MS = 1600

/** When the flight starts for `n` candles (ms after the stage is reached): the reveal, then the hold. */
export const flightStart = (n: number): number => REVEAL_START + revealDuration(n) + HOLD_MS
/** When the mark stands for `n` candles (ms): the flight's end. */
export const clockEnd = (n: number): number => flightStart(n) + FLIGHT_MS

export type ClockFrame = {
  /** How far the hero's reveal has run (ms; revealProgress reads it): negative before it starts (nothing drawn),
   *  Infinity once every candle has grown. */
  reveal: number
  /** The choreography's progress (mark-geometry.ts): 0 in the field, 0.30 … 0.85 in flight, 1 once the mark stands. */
  p: number
  phase: ClosingPhase
}

/** The frame `elapsedMs` after the stage was reached, for `n` candles (negative or NaN: not reached; Infinity: over). */
export function phaseAt(elapsedMs: number, n: number): ClockFrame {
  if (!(elapsedMs >= 0)) return { reveal: -1, p: 0, phase: 'field' }
  const reveal = elapsedMs >= REVEAL_START + revealDuration(n) ? Number.POSITIVE_INFINITY : elapsedMs - REVEAL_START
  const from = flightStart(n)
  if (elapsedMs < from) return { reveal, p: 0, phase: 'field' }
  const p = elapsedMs > from + FLIGHT_MS ? 1 : FORM_FROM + (FORM_TO - FORM_FROM) * clamp01((elapsedMs - from) / FLIGHT_MS)
  return { reveal, p, phase: closingPhase(p) }
}
