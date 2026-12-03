# LANE L5F-CLOSE — the closing recomposed: the chart writes the name (17 Oct 2026, part 5f)

The founder (17 Oct 2026), shown part 5e:
- of the weekly prices row: "remove that";
- "the animation is great but the location and placement of assets is terrible here in the screenshot I took for you. Instead of making the animation responsive to our mouse, make it automatically repeating animation which represents the trading graphs but writing exchangeof.ai with themselves. Also that placement of the title and button and call to action must be remaked, cuz its looking too amateurish now".

What changed:
- **The form is gone.** The prices form is no longer on the landing.
- **The words follow the hero's grammar.** The words sit LEFT at the content edge: the h2, then ONE row with the outline door and the waitlist line beside it. The figure runs full-bleed along the stage's foot.
- **The figure is a house canvas.** It is a dot-matrix CHART: every column is a bar of a seeded price walk, scrolling like a tape. On its own clock, the chart's cells rise into the lockup (the Open mark and "exchangeof.ai"), the lockup holds in white, and the cells fall back into the same chart. This repeats forever while the band is on screen. Nothing answers the pointer.
- **The catalog field is retired.** 21st.dev #30145, installed in part 5e, is deleted.

**Status:** every allowed command is green (verbatim below). I did not run typecheck, build, Playwright or the full vitest suite.

## Catalog searched first

CLAUDE.md rule 16 requires a catalog search. I ran three with `mcp__plugin_21st_21st__search`, scoped to components.

| query | results |
|---|---|
| "dot matrix particles morph from chart into text logo canvas loop" | #25484 Dot Text, #8084, #27535 Canvas Text, #30424, #10097, #35288, #2507, #17093, #24194, #2567 |
| "animated bar chart pixel grid that forms text" | #29358, #25484, #32784, #19448, #30648, #25971, #30145 (the retired field), #18252, #37544, #2342 |
| "LED matrix text animation canvas" | #25484, #26623, #10280, #27535, #24868, #1648, #24194, #8084, #4861, #30424 |

None is a live chart whose cells travel into a given logo and back on a loop. Most are typed text, pointer-driven, baked videos or static charts. So the figure is hand-written, as the hero chart was. I pulled no component code and used no 21st AI. The per-item reasons are in docs/ui-rules.md, Part 5f.

## Files

### Added
- **`lib/landing/closing-matrix.ts`** (pure: no DOM, no React, no clock). It holds:
  - the lockup: `LOCKUP_SRC`, `LOCKUP_SIZE` (400 × 49), `LOCKUP_X_HEIGHT`;
  - the grid: `MATRIX_COLUMNS`, `STEP_MIN`, `STEP_MAX`, `MAX_CELLS`, `DPR_CAP`, `MASK_THRESHOLD`, `matrixStep`, `matrixGrid`;
  - the lockup's fit and cells: `fitLockup`, `coverageFromRgba`, `maskFromCoverage`;
  - the inks: `MATRIX_INKS`, `barInk`;
  - the bars: `barRows`;
  - the walk: `seeded` (mulberry32), `createWalk`, `walkHeights`;
  - the timeline: `TICK_MS`, `CHART_MS`, `WRITE_MS`, `HOLD_MS`, `DISSOLVE_MS`, `STAGGER`, `PHASES`, `PHASE_MS`, `cycleMs`, `phaseAt`;
  - the morph: `easeInOutCubic`, `columnProgress`, `columnMorph`, `cellAt`.

  Its header holds the arithmetic table.
- **`components/landing/closing-matrix.tsx`** (client, a plain import, no `motion`). It measures, rasterises, reads the tokens and paints: one canvas and one requestAnimationFrame loop.
- **`tests/unit/landing/closing-matrix.test.ts`** (28 tests).
- **`work/landing/part-5f/sim.py`** with `sim-1440x504.txt`, `sim-1000x340.txt`, `sim-768x573.txt` and `sim-390x439.txt`. It simulates the 0.5-threshold mask on the cell grid.

### Changed
- **`components/landing/closing.tsx`**:
  - `WORDS` is now `relative z-10 mx-auto w-full max-w-7xl px-6 pt-[max(3rem,12svh)]`.
  - A new `ROW` is `mt-8 flex flex-wrap items-center gap-x-8 gap-y-3` (`data-landing-closing-row`).
  - The h2 is `max-w-[24ch] text-balance`. The door no longer carries `mt-8`, and the line no longer carries `mt-4`.
  - Removed: the `prices` block, `PRICES_ROW`, the `<PricesSubscribe>` import, and the `auth`, `common` and `getLocale` reads.
  - The constants now come from `closing-matrix.ts`. The header is rewritten, including the removal note.
- **`components/landing/closing-scene.tsx`**:
  - It renders `<ClosingMatrix still={still} />` and drops the `prices` prop.
  - `BAND` is `h-[max(300px,52svh)] md:h-[max(340px,56svh)]`, and `RESERVE` is the band less 64 px.
  - `next/dynamic` and the catalog import are gone.
  - The header is rewritten: the founder's words, the removal note, and the arithmetic at 1440 × 900, 1000 × 540 and 390 × 844.
- **`components/landing/prices-subscribe.tsx`**: only the header changed. `<PricesSubscribe>` is marked UNUSED since 17 Oct 2026 and kept for the next entry point.
- **`tests/unit/landing/closing.test.ts`**: rewritten, 31 tests.
- **`tests/perimeter/landing-truth.test.ts`**: (e) is rewritten. `closing.tsx` no longer draws `<PricesSubscribe>`, and no file in components/landing renders `<form`, `<PricesSubscribe` or `<AuthForm` outside prices-subscribe.tsx. The form file's own checks are kept: its own action, the honeypot, outline, no off-origin request, no digit.
- **`tests/perimeter/inv-09-gates.test.ts`**: the `FENCE_ALLOW` row for `components/ui/pixel-flow-field.tsx` is removed.
- **`e2e/journeys/landing.spec.ts`**:
  - the DOM-contract entry and the part 5f paragraph;
  - the import is now `LOCKUP_SIZE, matrixGrid` from closing-matrix;
  - new helpers `matrixPixels` (pixels and `data-loop` in one evaluate), `lockupStands`, `chartRuns`, `lockupOnScreen`, `matrixHash`, `recordLoop` and `loopSeen`;
  - (f): `submits` must now be 0 in every section, with the comment updated;
  - the three closing tests are rewritten.
- **`docs/ui-rules.md`**:
  - the §5 table row for the closing;
  - part 5e's install bullet struck in the house way;
  - the part 5e follow-up gets one parenthesis;
  - new "Part 5f" bullets;
  - the §9 brand row now covers the derived lockup.
- **`docs/connect-list.md`**: row 34 now says the landing's form was removed, the pages, action and job stay, and the next entry point is open (a footer or the prices page).
- **`app/globals.css`**: comments only. They are the band-fade comment (now the matrix, with the lockup's percentages) and the closing rise comment. No rule changed.
- **`app/[locale]/page.tsx`**: comments only (the closing entry and the `indexValues` note).
- **`public/brand/lockup-open-field.svg`**: only the XML comment changed (part 5f). The paths and attributes are untouched.

### Deleted
- `components/ui/pixel-flow-field.tsx`
- `tests/unit/landing/pixel-flow-field-install.test.ts`
- `lib/landing/closing-field.ts`

Grep finds no remaining reference in app, components, lib, tests, e2e or scripts, apart from closing.test's retirement assertions. The older records in docs keep them as history.

### Backups (rollback only, never restored)
`work/landing/part-5f/before/` holds the pre-lane copy of every touched or deleted file:
- `components/landing/{closing,closing-scene,prices-subscribe}.tsx`
- `components/ui/pixel-flow-field.tsx`
- `lib/landing/closing-field.ts`
- `tests/unit/landing/{closing,pixel-flow-field-install}.test.ts`
- `tests/perimeter/{inv-09-gates,landing-truth}.test.ts`
- `e2e/journeys/landing.spec.ts`
- `docs/{connect-list,ui-rules}.md`
- `app/globals.css`
- `app/[locale]/page.tsx`
- `public/brand/lockup-open-field.svg`

A rollback must also delete the three added repo files.

## The loop's constants

| | |
|---|---|
| grid | step = clamp(width / 170, 4, 9) px; the cell is ⅔ of the step and the gap ⅓; at most 14 000 cells (the step coarsens past that); DPR cap 1.5; the rows stand on the band's foot |
| mask | `/brand/lockup-open-field.svg` drawn once per grid size into a cols × rows offscreen canvas, contained and centred; coverage = luminance × alpha; lit at 0.5 |
| walk | seed 0x5f17 (mulberry32); a velocity with MOMENTUM 0.8 and KICK 0.6; pulled back past WALK_REACH 0.25 of the rows from the middle (PULL 0.08); at most 1 cell a column; held to [2, rows − 2]; starts mid-band |
| tape | TICK_MS 90: one column a tick, in CHART only |
| inks | up `--up`; grey body `--landing-stage-4`; grey cap (top cell) `--landing-stage-3`; lockup `--landing-stage-1`; never `--down` |
| timeline | CHART 5 000 → WRITE 1 600 → HOLD 3 500 → DISSOLVE 1 200; cycleMs 11 300 |
| morph | STAGGER 0.35 (column c moves over [c/cols × 0.35, +0.65]); in-out cubic; pairs bottom-up; unpaired bar cells shrink, unpaired letter cells grow |
| painter | MAX_FRAME_MS 100; MIX_LEVELS 12 (the shades from a bar ink to white, batched); repaints on a tick, on every WRITE or DISSOLVE frame, and once on entering HOLD |

## The arithmetic

The words' height is pt max(3rem, 12svh) + the h2's lines at a line height of 1.04 + 32 + the 44 px row.

| window | grid | words | band | lockup |
|---|---|---|---|---|
| **1440 × 900** | step 8.471, cell 5.65 / gap 2.82, 170 × 60 = 10 200 cells, x-height 9.04 cells | 108 + 2 × 68.2 + 76 = **320 px** | 504 px from y 396: **76 px clear** of the words | 1440 × 176.4 px from y 559.8: **239 px** under the words, its first glyph (the mark's top bar) at 577.8, so 257 px; the box starts 32.5 % down the band, below the fade's 30 % |
| **1000 × 540** | step 5.882, 3.92 / 1.96, 170 × 58 = 9 860, x-height 9.04 | 64.8 + 2 × 49.9 + 76 = **241 px** | 340 px from y 200: the words run 41 px into its faded top, where the ink is at most 40 % | 1000 × 122.5 px from y 308.75: **68 px** under the words, its first glyph 81 px under; the box starts 32 % down the band |
| 390 × 844 | step 4, 98 × 110 = 10 780, x-height 5.21 | 101.3 + 3 × 37.4 + 32 + 100 (the row wraps) = 346 px | 438.9 px from y 405 (59.5 px clear) | 390 × 47.8 px from y 600.7 |

Two more grids:
- **768 × 1024:** 136 × 102 = 13 872 cells (coarsened), x-height 7.24.
- **1920 × 1080:** 210 × 66 = 13 860 (coarsened from 14 552), x-height 11.17.

**Simulation.** The mask was simulated at the cell grid (sim.py and the sim-*.txt files). "exchangeof.ai" reads letter by letter at 170 columns, and the mark's three bars survive at every size.

## Deviations from the brief, and why

1. **`cellAt(index, a, b, t, out?)`.**
   - The first argument is the cell's index in the column's pairing; the column itself is `a` and `b`.
   - The stagger is `columnProgress(p, column, cols)` and `columnMorph(phase, t, column, cols)`.
   - `out` is the painter's one scratch cell, so no object is allocated per cell per frame.
2. **The walk is a velocity with momentum, not a literal ±1 every column.**
   - The height still moves at most one cell a column and stays in [2, rows − 2], starting mid-band.
   - A pull toward the middle keeps the line near the lockup's height. Over 6 000 steps, more than 95 % of heights stay within 1.5 × reach (tested).
   - UP means the price rose, so rises are solid green runs and falls are grey runs.
   - A literal ±1 walk drew 45° staircases. The constants were tuned on simulated ASCII charts.
3. **DISSOLVE runs left to right too.** It is the same stagger undoing the write, not a right-to-left mirror. Both waves read in the name's direction.
4. **The canvas is browser-only.** It is gated by `useSyncExternalStore(subscribeNothing, () => true, () => false)`.
   - This guarantees "no canvas in server markup" on every tree.
   - The unit test mocks the media query to `true` under reduced motion, which real SSR never does.
   - It is hydration-safe and sets no state in an effect.
5. **The canvas mounts on the band's reach**, at LIT_LINE as in 5e, so "nothing mounted below the fold" holds. The loop's clock starts at that mount, so the first cycle starts in CHART at the reach. Under reduced motion it mounts at once.
6. **The canvas repaints only when something changed.** That is a tick, a WRITE or DISSOLVE frame, or the entry into HOLD. Each repaint clears and redraws the whole canvas.
7. **The mix is quantised.** Shades between a bar ink and white come in 12 steps, giving at most 40 fillStyle buckets per paint, rather than one fillStyle per cell.
8. **If the lockup has not decoded**, the loop waits at the end of CHART with the tape running. If it never decodes, the chart keeps running.
9. **`tests/perimeter/landing-truth.test.ts` was changed**, although the brief did not list it. Its (e) pinned `<PricesSubscribe>` in closing.tsx, so it now pins the absence and adds the no-form sweep. Nothing was loosened.
10. **The brief's 1000 × 540 estimate used 52svh (281 px).** From md the band is max(340px, 56svh), which is 340 px at 1000 × 540. So the true clearance is 68 px to the lockup's box and 81 px to the first glyph, not "> 100". It is still far above the spec's 24 px floor.
11. **`data-landing-closing-row`** was added to the row for the tests and the spec.
12. **The spec's loop tests set their own timeouts** (`test.setTimeout(60_000)`, and 45 000 at 390), because a full cycle takes 11.3 s. The dissolve → chart poll allows 8 s.
13. **At 390 the h2's line count is asserted for EN only** (≤ 3). Turkish "taahhüdünü devredin." may take a fourth line at 36 px.

## Commands and verbatim results

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/closing-matrix.test.ts
 Test Files  1 passed (1)
      Tests  28 passed (28)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/closing.test.ts tests/unit/landing/closing-matrix.test.ts
 Test Files  2 passed (2)
      Tests  59 passed (59)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts tests/perimeter/inv-09-gates.test.ts      (after every code and docs edit)
 Test Files  31 passed (31)
      Tests  596 passed | 1 skipped (597)

$ pnpm -s lint:copy
  lint:copy: clean — 1498 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
lint:copy exit=0
$ pnpm -s lint:fmt
  lint:fmt: clean — 1453 files
lint:fmt exit=0

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint components/landing/closing.tsx components/landing/closing-scene.tsx components/landing/closing-matrix.tsx components/landing/prices-subscribe.tsx lib/landing/closing-matrix.ts tests/unit/landing/closing.test.ts tests/unit/landing/closing-matrix.test.ts tests/perimeter/inv-09-gates.test.ts tests/perimeter/landing-truth.test.ts "app/[locale]/page.tsx"
eslint exit=0
$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint --no-ignore e2e/journeys/landing.spec.ts
eslint spec exit=0
$ node <ts.transpileModule, reportDiagnostics> e2e/journeys/landing.spec.ts
syntax diagnostics: 0 output bytes: 116628
```

**The count against part 5e's set.** Part 5e's set had no-third-party-browser (5 tests) and not inv-09 (8 tests): 570 − 5 + 8 = 573. Then:
- closing.test goes from 32 to 31 (−1);
- the install test is deleted (−4);
- closing-matrix.test is new (+28).

So 573 − 1 − 4 + 28 = 596.

## Machine

I started and stopped nothing. I did not touch the dev server on :3000, opened no browser, and ran no Playwright. Listening after the lane:
- ControlCenter :7000
- rapportd
- figma_agent :44950
- node :3000 (the founder's)
- docker :5432

This is the set part 5e reported.

## Open (for the orchestrator)

- **Not seen in a browser.** These need the 1440 × 900 and 1000 × 540 captures:
  - the chart's look;
  - the write, hold and dissolve;
  - the words row;
  - the 1000 × 540 air.

  The arithmetic is above. For a timeline capture, `data-loop` on `[data-landing-closing-canvas]` gives the phase. `work/landing/closing-timeline.ts` still reads the retired `data-landing-closing-phase`.
- **The phone's lockup is small.** It is 390 × 48 px with an x-height of 5.2 cells at the 4 px floor, so it is only borderline legible (sim-390x439.txt). Lowering STEP_MIN to 3 would raise the x-height to about 6.9 cells but make the cells 2 px. That is the founder's call.
- **Bars near the band's top.** The walk's 6 000-step range at 58 rows is about 7 … 44 rows. At 1000 × 540 the tallest bars reach about y 282, just under the words' bottom (241), and they sit inside the faded top.
- **Nobody can subscribe to the weekly prices email from the site.** The form is gone and no other entry point exists yet (CONNECT LIST row 34).
- **Not run:** typecheck, the performance probe (one rAF loop while the band is on screen; about 10 000 cells at 1440 × 900, repainted about 11 times a second in CHART and every frame in WRITE and DISSOLVE), and the Playwright spec (rewritten, linted and transpiled only).
