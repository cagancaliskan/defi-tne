# Landing rebuild · Part 5g · 17 Oct 2026 — the closing, still

Founder, on part 5f's loop: "remove the animations from that part. just put that exchangeof.ai logo on top and place the
'transfer the AI commitment you wont use' and other things below it in a good design manner, no animation".

## What changed (lane L5G-CLOSE, opus; checker sonnet: PASS WITH NOTES, no blocker)
- The closing is one still, centred column on the third dark island (`min-h-[80svh]`, `py-24`): the header's white
  Open lockup on top (up to 640 px wide), the message `landing.lede` as a plain h2 at the landing's display clamp
  (two lines at 1440, three on a phone), then one row — the outline Request access (`request-access-outline`) and the
  waitlist line. Nothing moves: no canvas, no letter-lighting, no rises, no reach observer, no noscript.
- Removed: closing-scene.tsx, closing-matrix.tsx, lib/landing/closing-matrix.ts, its test, the derived
  lockup-open-field.svg, the closing's two `.landing-rise` rules (who-for.test's pin tightened to the who section's two).
- The catalog was searched once more (centred footer CTA with a logo on top; ten ids, each with extra parts, motion
  or its own look) — hand-written from the brand file, the display h2, the stock outline Button and <InlineLink>.
- Records: docs/ui-rules.md §5 (the table row, the 5f bullets struck, the 5g bullets, the §9 brand row: the closing
  draws the header's own file at up to 640 px).

## Proof
- frames/1440/closing-dark-100.png, frames/540/closing-dark-100.png, shots/closing-390-tr.png.
- Gates: vitest landing + messages + the perimeter set green (closing 24); lint:copy, lint:fmt, eslint (the spec under
  --no-ignore) clean; typecheck clean (server stopped). The spec's one static closing test runs at the round's gate.
- Arithmetic (the checker's): 1440 × 900 — the column 374 px in a 720 px section; 1000 × 540 — the column 338 px in a
  530 px section; 390 — the lockup at the column width, three lines, the row wraps.

## Remaining on the landing
- The footer (the legal line and the five links exist; the fuller footer, metadata, OG image and favicon are the next
  part), then the TR pass and the round's ONE gate (e2e landing.spec in full, budgets P01 strict, a11y).
