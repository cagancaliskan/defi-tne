# Landing rebuild · Part 5c · 17 Oct 2026 — the closing runs in a short window

Founder, with a capture from his pane (about 1000 × 540 CSS px): "last part look like that and dont work now" — the
words in one column, no chart, no mark.

## Cause
Part 5b's scroll tree required a window at least 640 px tall and sent shorter ones to the static tree (words first,
the band in the flow with the finished mark), so in his pane the set piece never ran and the mark sat below the fold.
The hero and how sections carry no height guard, so they worked in the same pane.

## Fix (the orchestrator, in place)
- The height guard is gone (`CLOSING_TALL` deleted): from md with motion allowed the scroll tree runs at any height.
- The band's floors fell: `max(240px,46svh)` below md, `max(260px,50svh)` from md (the no-script box follows), so on a
  short window the mark stays under the form; the words layer starts at `max(3rem,10svh)` instead of 14svh.
- At 1000 × 540 the chart runs along the foot under the words and the mark forms at the bottom right with ~40 px under
  the form's note; at 1280 × 700 and 1440 × 900 nothing else moved. The static tree (below md, reduced motion) is unchanged.
- Tests and the spec's band-height pin follow; the test's stale height scaffolding removed.

## Proof
- frames/1000x540-closing-dark-000.png, frames/540/closing-dark-{060,100}.png, frames/1280x700-closing-dark-100.png.
- Gates: vitest landing 342/342; eslint (incl. the spec under --no-ignore), lint:fmt clean; typecheck clean (server
  stopped). Rollback copies in before/.
