# Landing rebuild · Part 5 · 17 Oct 2026 — the questions removed; the closing as the set piece

Founder (asked what stays below the readers): "only the closing with visual show. it must be visually best thing the
users see in the landing page of ours with trade message of 'trade unused AI capacity' bla bla thing we have."

## What changed
- Removed (lane L5-Q, sonnet): the questions section (components/landing/questions.tsx deleted; its keys left in the
  JSON, no orphan test); the header's third link is now "Who it is for" → #who; the spec's SECTIONS is four
  (hero · how · who · closing); the (h) fold allowance and the (f) fold exemptions removed, never loosened.
- The closing (lane L5-CLOSE, opus) — "the market becomes the mark": the third and last dark island, the hero's ground.
  LEFT, server-rendered: the house message `landing.lede` ("Transfer the AI commitment you won't use.") as the h2 lit
  letter by letter when reached; under it, verbatim from before, the outline Request access (`request-access-outline`),
  the waitlist line, the weekly prices form. RIGHT: ONE aria-hidden canvas (no role, no data-chart — not a chart for the
  gates): 144 sticks — the Open mark (16×14; bars 9/16/11 × 3.4, 1.9 apart) cut into quarter-unit columns — that stand
  in a market tape (greys and the up green, never red; heights breathing on a slow loop) and fly, stick by stick, into
  the mark as the reader scrolls a 220svh track with one sticky stage; linear `--p`, phases field / forming / mark at
  0.30 / 0.85, every flight 0.40 long, reversible (a frame is a pure function of p and the clock); the rAF loop runs only
  on screen and only while the field breathes; DPR 1.5. Below md, under reduced motion and on short windows: no track,
  the words then the finished mark, still; without JavaScript three fills draw the mark.
- Orchestrator follow-up after the first captures: STICK_GAP 2 → 0 — the landed sticks touch, so the bars FUSE into the
  solid white mark instead of a striped barcode (geometry tests re-pinned; docs record updated).
- No message key added. The lede appears twice on the page (hero and closing): the bookend the founder asked for.

## Proof
- frames/closing-dark-{000,050,070,100}.png (the field, mid-flight, landing, the mark), shots/closing-390-tr.png.
- Performance probe (scripts/landing-perf.ts → work/landing/perf/after-part5.json): page nodes 661, 0 filters, load
  CPU 59 ms, scroll CPU 158 ms, frame p95 16.7 ms, no frame over 34 ms, heap 17 MB (after part 2: 594 nodes, 61 / 146 ms).
- Checker (sonnet): PASS WITH NOTES, no blocker. Gates: vitest landing 341/341 (closing 26, mark-geometry 22 new;
  who-for's "`.landing-rise` nowhere else" tightened to four named rules), messages + perimeter green (the checker's run:
  30 files, 577 passed, 1 skipped); lint:copy, lint:fmt, eslint (the spec under --no-ignore) clean; typecheck clean
  (server stopped). The spec's new "(i) closing" test, the header test and the section-order test run at the gate.

## Open (for the founder's line)
- The checker's note: the closing's h2 is the hero's lede, so the sentence appears twice; `closing.title` ("Bring the
  commitment you won't use.") is the alternative, one key to swap.
- At 768–1023 px the Turkish word "Kullanmayacağınız" may spill ~24 px into the column gap (the clamp caps on the
  viewport, not the column); the phone tree is fine.
- `use-track-progress` measures the track once on mount and on resize; a late layout shift above the closing skews p
  until the next resize (parity with the hero/how hooks).
- Remaining old pieces on the page: none below the closing but the footer (later part: footer, metadata, OG, favicon);
  then the TR pass and the round's ONE gate (e2e landing.spec in full, budgets P01 strict, a11y).
