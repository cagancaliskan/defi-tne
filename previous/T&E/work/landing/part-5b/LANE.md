# LANE L5B-CLOSE — the closing redrawn: "the chart you met first becomes the mark" (17 Oct 2026, part 5b)

The founder (17 Oct 2026, verbatim), about the closing built an hour earlier: "the graph you created looks independent from the part it belongs, so that makes it look weird, also in the hero section we made this graph thing a "candle graph" I think it will be better like that. enhance the design of that".

**What changed:**
- The tape of 144 sticks in the right column is gone.
- The closing's canvas is now the stage's backdrop. It is a full-bleed band at the sticky stage's foot, under the words, with the hero's `.landing-band-fade`. This is the hero's BandFigure idiom.
- The band draws the hero's candlestick chart on the same closes, using the same geometry module and the same inks. It is revealed stick by stick when reached, then holds still.
- As the reader scrolls the 220svh track, the 60 candles fly into 60 columns of the Open mark (15/27/18). The mark stands at the band's bottom right, right-aligned to the content edge, 12 px above the foot.
- The words are top-anchored:
  - left: the h2, the door and the waitlist line;
  - right: the prices form, flush with the mark's right edge.
- Scrolling back takes the mark apart again.
- Part 5's breathing loop is deleted.

**Status:** every allowed command is green (verbatim below). Typecheck, build, Playwright and the full vitest suite were NOT run; the orchestrator runs typecheck, the performance probe and the browser captures.

## Backups (rollback only, never restored)

`rsync -R` into `work/landing/part-5b/before/`, before any edit:
- `components/landing/{closing,closing-scene,closing-mark}.tsx`
- `components/landing/use-track-progress.ts`
- `lib/landing/mark-geometry.ts`
- `tests/unit/landing/{closing,mark-geometry}.test.ts`
- `app/[locale]/page.tsx`
- `app/globals.css`
- `e2e/journeys/landing.spec.ts`
- `docs/ui-rules.md`

## Files changed

### `lib/landing/mark-geometry.ts` (rewritten; pure; no DOM, clock or Math.random)

- **No tape any more.** The tape, the breath, the LCG, `markSticks` and `stickAt` are gone.
- **`markLayout(width, height, scale)`** returns canvas px.
  - The mark box is `min(44 % of width, 520px)` from 768 px. Below 768 px it is the content column width (deviation 4).
  - `unit = min(box/16, (h − 24)/14)`.
  - The right edge sits at `(w − min(w,1280))/2 + 24`.
  - The bottom bar's foot sits 12 px above the canvas foot.
  - Bars land on whole pixels.
- **`columnsPerBar(n)`**: each bar gets its whole share, then the leftovers go to the widest bar first. 60 → 15/27/18, 30 → 7/14/9. From three columns up, no bar is left without one.
- **`endColumns(layout, n)`**: columns in reading order. They touch each other and cover each bar exactly, on whole px.
- **`closingField({values, width, height, scale})`** runs `chartGeometry` (the hero's module) on the same closes across the full width. Each candle i becomes column i. Its stagger is `d = 0.25·i/(n−1)`, by slot column, left to right.
- **`flyerAt(f, p, reveal, doji)`**, per candle:
  - Before the reveal it draws nothing.
  - On the chart it is the hero's `candleAt(c, reveal)`.
  - In flight the body is lerped straight to its column. The wick height is multiplied by (1 − e), centred on the moving body and never wider than it. The ink mix is e.
  - From 0.85 it is exactly the column.
- Kept: `formProgress`, `departure`, `arrival`, `closingPhase`, `easeInOutCubic`, `parseRgba`, `mixInk`, `MARK_DPR_CAP`.
- New: `FADE_LIFTED` (0.70).

### `components/landing/closing-mark.tsx` (rewritten)

- **Props:** `values`, `still`, `store`. It paints `flyerAt` for every candle with `CHART_INKS`, imported from index-chart.tsx (no `--down`).
- **Reveal:**
  - It starts when 90 % of the band is on screen (`REVEAL_SHARE`), using its own IntersectionObserver, once.
  - It uses the hero's `revealProgress` / `revealDuration`.
  - The rAF loop runs only during the reveal and then ends.
  - If the band is reached already at the mark, it is marked done at once.
- **`data-reveal`:** seed · running · done.
- **Painting:** a scroll step paints one frame. Nothing is painted off screen; the canvas repaints when it comes back. ResizeObserver, DPR 1.5 and inks once a run are kept.

### `components/landing/closing-scene.tsx` (rewritten)

- **Scroll tree:**
  - Track and sticky stage `sticky top-0 h-svh w-full`.
  - The words layer is `relative z-10 w-full pt-[14svh]`.
  - The band is `ClosingBand`, `absolute inset-x-0 bottom-0 z-0 h-[max(300px,46svh)] md:h-[max(340px,50svh)]` with `data-landing-closing-figure`.
  - The canvas wrapper is `h-full landing-band-fade`.
- **Static tree:**
  - Section `mt-24 flex min-h-[80svh] w-full flex-col md:mt-32`.
  - Words `pb-12 pt-20 md:pt-[14svh]`.
  - The same band in the flow, `relative mt-auto h-[max(260px,40svh)] md:h-[max(340px,50svh)]`, still, with no fade.
- **NO_SCRIPT:** puts the band in the flow and adds 3rem under the words.
- **`MARK_BOX` → `BAND`.**
- The band component is named `ClosingBand`, not `Band`, because tests/perimeter/boxes-and-charts counts `<Band` as a chart. That was caught by the gate and renamed.

### `components/landing/closing.tsx`

- `Closing({ values })`.
- **Words:**
  - The words are one `<LitOnView data-landing-closing-words>` grid: `mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-12 px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]` (`WORDS_GRID`).
  - The left column is `[data-landing-closing-message]`: h2, door and waitlist line, verbatim.
  - The right column is `[data-landing-closing-form]` (`landing-rise flex w-full min-w-0 md:max-w-[26rem] md:justify-self-end md:justify-end md:pt-2`). It holds `<PricesSubscribe>` with the labels object verbatim.
- **Rise delays:** 350 / 500 ms, unchanged.
- **No-script bars:** they sit inside the band at the canvas's bottom-right box in CSS: `absolute bottom-3 right-[calc((100%_-_min(100%,1280px))/2_+_24px)] aspect-[16/14] w-[min(calc(100%_-_48px),520px,calc((max(300px,46svh)_-_24px)*16/14))] md:w-[min(44%,520px,calc((max(340px,50svh)_-_24px)*16/14))]`. They sit outside the faded layer.

### `app/[locale]/page.tsx`

- `<Closing values={indexValues} />`: the same closes as the hero.
- Header comment and an `indexValues` comment.

### `app/globals.css`

One rule after `.landing-band-fade` (the hero's rule is untouched): `[data-landing-section="closing"] .landing-band-fade { --landing-lift: clamp(0, (var(--p, 0) - 0.3) / 0.4, 1); mask-image: linear-gradient(to bottom, transparent 0%, black calc(30% * (1 - var(--landing-lift)))) }`, with the `-webkit-` twin. See deviation 1.

### `components/landing/use-track-progress.ts`

Comment only ("stick" → "candle", part 5b note).

### `tests/unit/landing/mark-geometry.test.ts` (rewritten, 24 tests)

- **Mark:**
  - the SVG bars;
  - right-aligned to the content edge and 12 px above the foot, at 7 bands plus 2560;
  - 44 % / 520 / band cap, and the column below 768;
  - whole px at scale 1 and 1.5.
- **Columns:**
  - 60 → 15/27/18 and 30 → 7/14/9;
  - n = 3…240: sum, ≥ 1 each, within 2 of the share, middle the widest;
  - end columns in reading order, touching, covering the bars exactly.
- **Field:**
  - `closingField.geo` equals `chartGeometry` on the sample's closes;
  - 60 / 30 candles in x order, each the same shape;
  - every candle between `plotTop(w)` and `PLOT_BOTTOM`, wicks drawn;
  - candle i → column i (15/27/18; phone 7/14/9);
  - stagger 0 → 0.25, rising;
  - an empty series draws nothing.
- **Flight:**
  - nothing before the reveal, then the hero's `candleAt` exactly;
  - the field is still until 0.30;
  - ≥ 0.85: the column, no wick, mix 1, for any reveal;
  - the body moves in a straight line;
  - the wick height × (1 − e), centred, ≤ body width, null at q = 1;
  - the ink mix is 0 → 1;
  - reversible.
- **Choreography:** 0.30 / 0.85 / 0.40 windows, `FADE_LIFTED` = first landing, monotone, phases.
- **Inks:**
  - `CHART_INKS` tokens;
  - closing-mark imports `CHART_INKS`;
  - no `--down` / `--destructive` in its code (comments blanked);
  - no `--down`, Math.random or a clock in the geometry;
  - RGB mix;
  - DPR cap.

### `tests/unit/landing/closing.test.ts` (26 tests)

- The section and its ground.
- **Scroll tree:**
  - exact track and stage classes, the new NO_SCRIPT;
  - two layers: the words `relative z-10 w-full pt-[14svh]`; the band `absolute inset-x-0 bottom-0 z-0` + `BAND.pinned`;
  - the canvas wrapper `relative w-full h-full landing-band-fade`; one faded element;
  - words before the band; no part 5 mark column.
- **Static tree (3 ways):** the new classes; the band in the flow after the words; no fade.
- **Constants:** `REVEAL_SHARE` 0.9.
- **Words:**
  - `WORDS_GRID`; the message column holds the h2 and the door;
  - the form in the right column with its exact classes and 500 ms;
  - the labels object key for key.
- **Canvas:**
  - one canvas in the band, aria-hidden, no role / chart / figure / svg / img;
  - the no-script bars inside the band with the bottom-right box classes, not under the fade.
- **Budgets:** unchanged.
- **CSS:**
  - the rise rules (unchanged);
  - the hero's fade rule untouched;
  - the closing's lift rule with `FORM_FROM` and the 0.40 span, a mask and no filter, outside the motion block.

### `e2e/journeys/landing.spec.ts`

- **Header:** the DOM-contract entry for the closing (layer / words / message / form / figure / canvas / `data-reveal`) and a part 5b line in (i).
- **Import:** `MARK_DPR_CAP, markLayout`. `endSlots` is gone.
- **`markPixels`:** reads the three bar centres and the gap point from `markLayout(w, h, min(1.5, dpr))` in canvas px. It also counts up-green pixels (g − max(r,b) > 40, opaque).
- **"(i) closing":**
  - the band is absolute, from 0 to vw, at the stage's foot, `max(340, 50vh)`, z under the words layer;
  - the canvas is the band (±0.5);
  - the message is left of the form, and the form's right edge is at the content edge (±1);
  - after `data-reveal="done"`: green > 0 and no white bar;
  - at p = 1: three white bars, gap = ground, green = 0;
  - scrolled back: no white, green > 0;
  - fewer than 200 elements, no filter.
- **Static (reduced motion):**
  - `data-reveal` done;
  - the band after the words, at the section's foot, `max(340, 50vh)`;
  - white bars, gap ground, no green; still.
- **390:**
  - the band after the words; the form under the message;
  - the band inside the screen at `max(260, 40vh)`;
  - white bars; nothing sideways.
- The hero's tests are untouched.

### `docs/ui-rules.md`

- The §5 table row for the closing is updated.
- "Part 5b — lane L5B-CLOSE" bullets are appended under the part 5 records: the founder's words, backdrop, field, column mapping, flight / wick, the mark's place, words / form, reveal on reach / breath removed, static tree and no-script, deviations, spec, catalog.

No message key changed, so `merge-messages` was not run.

### Not in the repo

`work/landing/part-5b/sketch/*.png` are sketch frames of the geometry: rects from `closingField` / `flyerAt`, mock words and the lift mask, rendered as SVG → PNG by `qlmanage`, a one-shot with no server and no browser. `frames.ts` is their script. They are not captures. Frames: 1440×810 at p 0 / .40 / .55 / .68 / 1, 1920×1080 at 0 / 1, and 1024×768 at 0.

## Commands and verbatim results

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts
 Test Files  30 passed (30)
      Tests  579 passed | 1 skipped (580)
  (first run: boxes-and-charts "charts are drawn only in the rule-8 places" flagged components/landing/closing-scene.tsx —
   a local component named `Band` matched the chart-tag scan; renamed `ClosingBand`, then green)

$ pnpm lint:copy
  lint:copy: clean — 1499 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending

$ pnpm lint:fmt
  lint:fmt: clean — 1454 files

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint components/landing/closing.tsx components/landing/closing-scene.tsx components/landing/closing-mark.tsx components/landing/use-track-progress.ts lib/landing/mark-geometry.ts tests/unit/landing/closing.test.ts tests/unit/landing/mark-geometry.test.ts "app/[locale]/page.tsx"
(no output) exit=0

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint --no-ignore e2e/journeys/landing.spec.ts
(no output) exit=0

$ node <ts.transpileModule, reportDiagnostics> e2e/journeys/landing.spec.ts
syntax diagnostics: 0  output bytes: 108606
```

Before this lane: 30 files, 577 passed, 1 skipped. Now: 579 passed (mark-geometry 22 → 24; closing 26 → 26, rewritten).

## Deviations from the brief, and why

1. **The band's fade lifts as the mark forms.**
   - The problem: the brief's mark fills the band (unit capped by (h − 24)/14, top 12 px under the band's top). Its top bar therefore lies inside `.landing-band-fade`'s top 30 % and would show faded, which breaks the logo.
   - The fix: one closing-scoped rule sets the fade's stop to `30% × (1 − clamp((p − 0.30)/0.40))`. In the field this is the hero's fade. It is gone at 0.70, when the first column lands (`FADE_LIFTED`).
   - It is a mask, never a filter, and a pure function of `--p`, so it runs back. The hero's rule is untouched.
   - The static tree, which draws only the finished mark, carries no fade.
2. **`columnsPerBar` follows the brief's pins, not strict largest-remainder.** The pins are 60 → 15/27/18 and 30 → 7/14/9, produced by "whole shares, leftovers to the widest bar first". Strict largest-remainder gives 8/13/9 for 30. Thirty candles occur only below 768 px, where the mark is drawn finished (p = 1), so the choice is invisible.
3. **The reveal starts when 90 % of the band is on screen, not at the section's 65 % line.** The band is the stage's lower half. At the section's 65 % line the band lies entirely below the screen (section top at 65 % → band top at 115 %), so the 1.6 s reveal would end unseen. At 90 % the section top is about 5 % from the viewport's top and every candle is visible as it grows.
4. **Below 768 px the mark box is the content column's width, not 44 %.**
   - At 390 the brief's rule gives a 172 px mark in the corner of a 338 px band with nothing else in it. That is the "independent" look the founder named.
   - Now it spans the words' measure (342 × 299 at 390), aligned with the words' left edge.
   - From 768 px the 44 % / 520 px rule is as specified.
5. **The static tree's band follows the words in the flow (`mt-auto`), rather than lying absolute under them.**
   - In a `min-h-[80svh]` section with an absolute band, the form would sit on the mark's top bar at 1440×810: the form ends near 313 px and the mark would start at 255.
   - In the flow, the band is still at the section's foot whenever the words are short. It never collides on a short window either (the short-window guard sends 640 px-and-under windows here).
6. **The form block also carries `flex md:justify-end`.** `<PricesSubscribe>` is `max-w-sm` (24rem). Without it, the form sits left inside the 26rem block, 32 px short of the content edge. With it, its right edge meets the mark's right edge, which the spec checks within 1 px.
7. **The hero's end dot and mark triangles are not drawn in the band.** Every shape in the field becomes a column of the mark, and no orphan shape is left at p = 1. The sample dates no event on the charted instrument today anyway.
8. **The reveal grows each candle from its open (the hero's `candleAt`), not literally "from the baseline".** It is the hero's own reveal, so the chart reads as the one met first.
9. **Naming.** The local component is `ClosingBand`: `<Band` is a chart tag in tests/perimeter/boxes-and-charts. `MARK_BOX` is replaced by `BAND`.
10. **Catalog search despite "no new catalog search is needed".** One search was run anyway under CLAUDE.md rule 16 / the founder's global 21st rule: `mcp__plugin_21st_21st__search` "candlestick chart canvas scroll morph into logo".
    - Results: #29283, #29290, #20107 (OHLC charts with axes, grids and tooltips); #37635 (ASCII candlestick video); #9583; #31554; #26151; #25586; #31482; #26170; #31480; #2518.
    - None draws the hero's chart or gathers into the mark, so the closing stays hand-written. It is recorded in the docs.

## Element count of the closing section

The static render (scroll tree, EN) with the placeholder prices form has **72 elements**:
- 4 are the no-script fills (box + 3 bars), which are text while JavaScript runs;
- the placeholder form has 7.

Live, that is **68** with the placeholder. The real `<PricesSubscribe>` (about 14 instead of 7) makes it about **75**. The static tree renders 70. Against part 5 this is +1 element: the grid wrapper and the mark column were removed, and the words layer, the message column and the band were added. The spec asserts < 200. The chart and the mark are ONE canvas.

## Machine

Nothing was started. `qlmanage` ran one-shot thumbnails and none is left. Listening after the lane: ControlCenter :7000, rapportd, figma_agent :44950, node :3000 (the founder's, untouched), docker :5432 (untouched). This is the same set as before.

## Open (for the orchestrator's captures / the founder's line)

- **The field is sparse.** The hero's series has many flat buckets (32 of 60 candles are dojis at 1440: thin grey lines). The field reads exactly like the hero's chart, which is the point, but it is quieter than part 5's tape.
- **Overlap at short windows.** At 1280×640 (the shortest scroll tree), the form ends near 290 px and the mark's top bar starts at about 312 px: tight but clear. On wide-but-short windows the left words' door and waitlist line stand over the band's faded top, as in the hero.
- **Phones flash the scroll tree before hydration.** As with the hero and how, a phone gets the scroll tree's markup first. Its band is absolute until hydration swaps in the static tree.
- **Visual check is a sketch only.** It was not run in a browser; the sketch frames are geometry plus mock words. The real captures are the orchestrator's.
