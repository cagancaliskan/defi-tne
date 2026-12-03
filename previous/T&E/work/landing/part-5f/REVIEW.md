# Landing rebuild · Part 5f · 17 Oct 2026 — the chart writes the name; the prices form gone; the words recomposed

Founder, on part 5e (the catalog's Pixel Flow Field, one-time scatter, pointer wake; a centred three-line h2 and a lone
button; the weekly prices form row): "remove that" (the form) and "the animation is great but the location and
placement of assets is terrible … Instead of making the animation responsive to our mouse, make it automatically
repeating animation which represents the trading graphs but writing exchangeof.ai with themselves. Also that placement of
the title and button and call to action must be remaked, cuz its looking too amateurish now".

## What changed (lane L5F-CLOSE, opus; checker sonnet: PASS WITH NOTES, no blocker)
- The weekly prices form left the landing. components/landing/prices-subscribe.tsx stays for /subscribe and
  /unsubscribe; its landing form is marked unused; CONNECT LIST row 34 notes the next entry point is open.
- The words follow the hero's grammar: left at the content edge, the h2 (`landing.lede`, lit on reach) on two lines
  (`max-w-[24ch]`), then ONE ROW: the outline Request access and the waitlist line beside it. Nothing else above the band.
- The figure is a house canvas (components/landing/closing-matrix.tsx; the pure geometry, walk, timeline and morph in
  lib/landing/closing-matrix.ts, 28 tests): a dot-matrix CHART — every column a bar of a seeded price walk, scrolling as a
  tape (one column per 90 ms), rising bars in the hero's green, the rest grey — that on its own clock RISES INTO THE
  LOCKUP (the Open mark + "exchangeof.ai", sampled from public/brand/lockup-open-field.svg with its side margins; per
  column the bar's cells pair with the letters' cells bottom-up and travel, left to right), HOLDS in white, and FALLS
  back into the current chart: 5.0 s chart → 1.6 s write → 3.5 s hold → 1.2 s dissolve, 11.3 s a cycle, forever while
  on screen; the clock pauses off screen and on a hidden tab; nothing answers the pointer; reduced motion → the lockup,
  still; no JavaScript → the lockup as a <noscript> image. One canvas in an aria-hidden box, no role, no data-chart;
  DPR 1.5; at most 14 000 cells; batched fills.
- The catalog's #30145 Pixel Flow Field is retired (installed and used one evening; the file deleted; its cell-matrix
  idea kept; the §5 record struck in the house way; the inv-09 allow row removed). The catalog was searched again
  (three queries, recorded) — nothing loops a chart into a given logo.
- The band is taller (`max(300px,52svh)` / `max(340px,56svh)` from md); the fade on top stays.

## Proof
- frames/1440/closing-dark-{1200,5900,7600,11200}ms.png (chart, writing, hold, dissolving), frames/540/closing-dark-
  {1200,7600}ms.png, shots/closing-390-tr.png.
- Performance probe (work/landing/perf/after-part5f.json): page nodes 637, load CPU 66 ms, scroll CPU 172 ms, frame
  p95 16.8 ms, no frame over 34 ms, heap 15 MB.
- Gates: vitest landing + messages + the perimeter set green (closing 31, closing-matrix 28); landing-truth (e)
  tightened (no form under components/landing); lint:copy, lint:fmt, eslint (the spec under --no-ignore) clean;
  typecheck clean (server stopped). The spec's closing tests (the loop's phases by `data-loop`, pixel sampling) run at
  the round's gate.

## Open (for the founder's line)
- On a wide-and-short window (1440 × 540) the words run into the band's faded top and the lockup's first glyph sits
  ~30 px under them; the pane and ordinary windows are clear.
- The tallest chart bars can reach the band's faded top, level with the row of the door; rare, and at ≤ 40 % ink.
