# Landing rebuild · Part 4 · 17 Oct 2026 — the prices band retired; "What we never do" rebuilt

Founder: "next" after Part 3 (no direction → the orchestrator's decision under page order).

## Decision
The old prices band after "who" repeated the hero: the bento already shows the published index tile with its value
and day, and the header's "Prices" goes to /series. So the band is retired (lane L4-BAND, sonnet) and "What we never
do" — the next section in page order — is rebuilt (lane L4-NEVER, opus) as the page's SECOND DARK ISLAND. Page order
now: hero → how → who → never → questions → closing.

## What changed
- Retired: components/landing/published-band.tsx, band-marquee.tsx, components/ui/marquee.tsx and its use-in-view hook
  (use-media-query stays: the hero and how read it); the marquee keyframes in app/globals.css; the band's data on the
  page; the spec's band tests (SECTIONS is six). The beacon's "band" event keeps its name and target attribute: the
  attribute now sits on the hero's bento grid, and the beacon waits until the grid is half on screen AND no longer
  `inert` (the scroll tree keeps it inert until the first scroll), so "band seen" means the bento was reached. The
  §5 marquee rows are struck. Message keys for the band stay (no orphan test; a footer may reuse them).
- "What we never do" (components/landing/never-band.tsx): a `data-theme="dark"` section with the hero/how island's
  ground and ink, straight edges (the ellipse is gone), the h2 lit letter by letter at the how section's title size,
  then the FOUR PROMISES — kept word for word — as big lines (`NEVER_LINE_SIZE`, the same clamp as the reader names)
  lighting letter by letter IN SEQUENCE (offsets 0 / 350 / 700 / 1050 ms through a new `offsetMs` prop on
  <LitLetters>, byte-identical output when absent), and one door "Fees" as the landing's outline Button to the method
  page's fees. Reduced motion and no JS: solid at once. No new copy; no new key.
- Orchestrator follow-ups after the checker: the beacon reads its target two frames after mount (under reduced motion
  the hero swaps its hydrated tree for the static one right after hydration, so an immediate read could observe a
  grid that is replaced); hero-scene.test pins the band target on both trees; stale comments about the band and the
  ellipse corrected (ui-rules §5 Stage 10 list, published-table.tsx, series/page.tsx).

## Proof
- frames/never-light-{000,100}.png, never-dark-100.png (1440×900 after the animations), shots/never-390-tr.png.
- Checker (sonnet): PASS WITH NOTES, no blocker. Gates: vitest landing + messages + the perimeter set green (the
  checker's run: 29 files, 549 passed, 1 skipped); lint:copy, lint:fmt, eslint (the spec under --no-ignore) clean.
  After the follow-ups: tests/unit/landing green again (two beacon cases added); typecheck clean (server stopped).
  The spec's rewritten beacon test, the "(i) never" test and the section-order test run at the round's gate.
- Pre-existing, unchanged: tests/unit/charts/prices-page.test.ts cannot import under the unit config (DATABASE_URL);
  its band cases were removed by reading.

## Open (for the founder's line)
- The island's right half is air: the four lines run at most 26 characters wide on the left. A wider measure or a
  centred block are one class each.
- The sequence lights by time from one trigger (the block's top at 65 % of the viewport); on a short window lines
  three and four may light below the fold. Per-line triggers are the alternative.
- The old questions and closing sections follow; later parts.
