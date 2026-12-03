# LANE L5D-CLOSE — the closing recomposed: "the sign-off" (17 Oct 2026, part 5d)

The founder (17 Oct 2026, verbatim), about the closing as parts 5b and 5c left it: "now it appears but the design can be better. it looks like you randomly places assets here, and also that morph into the T&E logo from candle graph is requiring too much scroll, it can be a one time only animation which happens automatically maybe. redesign please".

## What changed

**One composed screen, on one centred axis: message → door → logo.**
- The section is in the flow. There is no track, nothing is sticky, and nothing reacts to scroll.
- One stage, `relative flex min-h-svh w-full flex-col`, holds:
  - the words: a centred column with the h2, then the outline door, then the waitlist line;
  - the band, at its foot as before: the hero's chart along the bottom, with the mark forming in the middle under the words.
- The prices form has left the stage. It is now a quiet row after the stage, still inside the section, aligned left at the content edge.

**The morph is a one-time, automatic event.**
- Reaching the stage starts one clock. t = 0 is the first animation frame after the stage's top passes the middle of the screen.
- On that clock:
  - the letters light from 0;
  - the door rises at 600 ms and the waitlist line at 750 ms;
  - the chart reveals stick by stick from 300 ms, then holds for 700 ms;
  - the candles fly into the centred mark over 1.6 s.
- The mark stands at 4 176 ms for 60 candles, and stays.

**Status:** every allowed command is green (verbatim below). Not run: typecheck, build, Playwright, the full vitest suite.

## Backups (rollback only, never restored)

These were copied with `rsync -R` into `work/landing/part-5d/before/` before any edit:
- `components/landing/{closing,closing-scene,closing-mark}.tsx`
- `components/landing/use-track-progress.ts`
- `lib/landing/mark-geometry.ts`
- `tests/unit/landing/{closing,mark-geometry,who-for}.test.ts`
- `app/globals.css`
- `app/[locale]/page.tsx`
- `e2e/journeys/landing.spec.ts`
- `docs/ui-rules.md`

`who-for.test.ts` was backed up but did not need a change.

## Files

### Deleted

- `components/landing/use-track-progress.ts`: the track hook, its store and `roundProgress`. No reference is left in app, components, lib, tests, e2e or scripts.

### Added

**`lib/landing/closing-clock.ts`** (pure)
- Constants: `REVEAL_START` 300, `HOLD_MS` 700, `FLIGHT_MS` 1600.
- `flightStart(n)` = 300 + revealDuration(n) + 700.
- `clockEnd(n)` = flightStart(n) + 1600.
- `phaseAt(elapsedMs, n)` → `{ reveal, p, phase }`:

| elapsedMs | reveal | p | phase |
|---|---|---|---|
| < 0 or NaN | −1 | 0 | field |
| before flightStart | ms into the hero's reveal (Infinity once done) | 0 | field |
| during the flight | Infinity | 0.30 + 0.55·q | closingPhase(p) |
| after the flight | Infinity | 1 | mark |

**`tests/unit/landing/closing-clock.test.ts`** (7 tests)
- The constants and the hero's reveal steps.
- Not begun: nothing drawn.
- Before 300 ms nothing is drawn. Then the reveal, done at 300 + revealDuration(n).
- The hold.
- p is 0.30 at flightStart and 0.85 at its end. After that: mark, p = 1. Infinity gives the mark.
- Monotone in p and in phase, for n = 60 and 30. The whole event is under 5 s for 60.
- Fed to `flyerAt`: the field does not move before the flight, and every candle is its column once the phase is mark.

### Changed

**`lib/landing/mark-geometry.ts`** (only the mark box changed; everything else is kept)
- `markLayout` now centres the box: left = (w − 16·unit)/2.
- Box width = `min(60 % of w, 560px)` from 768. Below 768 it is the content column.
- `unit = min(box/16, (h − MARK_ROOM)/14)`, with `MARK_ROOM` = `MARK_AIR` 96 + `MARK_FOOT` 12.
- Whole-pixel snapping is kept. `MarkLayout.right` is dropped (left is the inset).
- New constants: `MARK_AIR` 96, `WORDS_GAP` 32, `RESERVE_LIFT` 64.
- Changed values: `MARK_BOX_SHARE` 0.44 → 0.6, `MARK_MAX_WIDTH` 520 → 560, `MARK_ROOM` 24 → 108.
- The header carries the arithmetic.
- Untouched: `columnsPerBar`, `endColumns`, `closingField`, `flyerAt`, `formProgress`, `departure`, `arrival`, `closingPhase`, `parseRgba`, `mixInk`, `MARK_DPR_CAP`, `FADE_LIFTED`.

**`components/landing/closing-mark.tsx`** (rewritten)

The canvas plus the one clock driver.
- **Reach:** an IntersectionObserver on `[data-landing-closing-stage]`, with rootMargin `0px 0px -50% 0px` (`REACH_LINE` 0.5), using lit-on-view's `reached()`. It also counts a stage lying wholly above the viewport. It fires once.
- **First frame:**
  - `data-lit` goes on `[data-landing-closing-words]` and its `.landing-lit`;
  - elapsed = 0;
  - n is captured.
- **Each frame:**
  - `elapsed += min(250, dt)` (`MAX_STEP_MS`);
  - paint `phaseAt(elapsed, n)`;
  - write `data-reveal` (seed · running · done), `data-drawn`, `data-landing-closing-phase` on the section, and `--p` on the section (four places, only once started);
  - the loop ends at p = 1.
- **The clock lives in a ref**, so strict mode or a media-query re-run never replays it.
- **`still`** (reduced motion): the mark at once, `--p` 1.
- **Hidden tab:** no frames run, so the clock waits or pauses by itself.

**`components/landing/closing-scene.tsx`** (rewritten)
- Section: `relative mt-24 flex w-full flex-col md:mt-32`, `data-theme="dark"`, GROUND, `data-landing-closing-phase="field"`.
- The `<noscript>` style is one rule: the letters and rises solid.
- Stage: `STAGE` = `relative flex min-h-svh w-full flex-col` + `RESERVE` (`pb-[calc(max(240px,46svh)_-_64px)] md:pb-[calc(max(260px,50svh)_-_64px)]`).
- The stage holds the words, then `ClosingBand`: `absolute inset-x-0 bottom-0 z-0` + `BAND`, with the canvas under `landing-band-fade` and the noscript bars.
- The prices row follows the stage.
- Only `REDUCE` is read; there is no static tree.

**`components/landing/closing.tsx`**
- `WORDS` = `relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-6 text-center pt-[max(2rem,7svh)]`, carrying `data-landing-closing-words`.
- The h2 is `<LitLetters as="h2" trigger="view">` with `m-0 max-w-[20ch] text-balance`.
- The door is the outline Button with `landing-rise mt-8 h-11 rounded-lg px-4` at `--enter-delay:600ms`.
- The waitlist line is `landing-rise m-0 mt-4 …` at `--enter-delay:750ms`.
- `PRICES_ROW` = `relative z-10 mx-auto w-full max-w-7xl px-6 py-10 md:py-12` (`data-landing-closing-prices`). It holds `<PricesSubscribe>` with the labels object verbatim.
- `BARS_BOX` is the centred no-script box: `absolute inset-x-0 bottom-3 mx-auto aspect-[16/14] w-[min(calc(100%_-_48px),560px,calc((max(240px,46svh)_-_108px)*16/14))] md:w-[min(60%,560px,calc((max(260px,50svh)_-_108px)*16/14))]`.
- `RISE` is exported.

**`app/globals.css`:** comments only (the closing's rise rules and fade-lift rule). The selectors and declarations are unchanged, so who-for.test's pin of the four `.landing-rise` rules holds.

**`app/[locale]/page.tsx`:** the closing's header comment only.

**`tests/unit/landing/closing.test.ts`** (rewritten, 26 tests)
- The section, EN and TR: in the flow, the phase is field, and there is no `--p`, `220svh`, sticky, fixed or `data-landing-closing=` at render. The noscript rule is checked.
- One composition: the markup below md and under reduced motion is byte-identical to md.
- The stage `min-h-svh` child: words before band, band classes and the fade, one faded element, none of 5b's corners. The prices row comes after the stage.
- The padding is the band less 64, and 64 = `MARK_AIR` − `WORDS_GAP`.
- The reach constants.
- The words column is centred (`max-w-3xl`, `items-center`, `text-center`). The h2 is the verbatim lede, lit on view, one no-wrap group per word, `max-w-[20ch] text-balance`, and the words are not themselves lit at render.
- The door: attributes, `mt-8`, 600 ms, after the h2. The waitlist line: 750 ms, after the door. Two rises.
- The prices row, EN and TR: the form once, the labels key for key, the row's classes, it does not rise, and it is last.
- One canvas, aria-hidden, with no role, chart or figure, both from md and on a phone.
- The noscript bars: the centred box classes, the bar proportions, not under the fade.
- The budgets from spec (f).
- CSS: the rise rules, the fade-lift rule outside the motion block.
- No scroll code in the three closing files, and the hook file is gone.

**`tests/unit/landing/mark-geometry.test.ts`** (30 tests)
- Bands updated to the current CSS (1440×900/810, 1280×700, 1000×540, 1024×768, 768×1024, 1920×1080, 844×390, 390×844).
- The box is centred: the long bar's middle is the canvas's middle, the bars share a left edge, and the box is never in the band's top 96 px.
- 60 % / 560 / band − 108; the column below 768.
- New "short band" block:
  - the room constants;
  - the arithmetic table for 1000×540, 1280×700, 1440×900 and 1440×810;
  - a gap of at least 32 for 8 windows;
  - 844×390 grows the stage.
- Everything else as in part 5b.

**`e2e/journeys/landing.spec.ts`**
- The DOM-contract entry and the header's part 5 paragraph are rewritten for part 5d.
- New helpers: `markOnScreen` (the bars in viewport px, from `markLayout` at the canvas's scale) and `reachClosing` (stage top to screen top, once).
- **"(i) closing" at 1440×810:**
  - no sticky or fixed anywhere in the section; the stage is at least one screen;
  - one canvas, aria-hidden, no role; the page has one `[data-chart]`;
  - door count 2 on the page, 1 here; one submit;
  - before the reach: field, seed, no `--p`;
  - a MutationObserver records the phases;
  - after the reach: lit, the two rises reach opacity 1, reveal done with green present and no white bar point;
  - then, with no further scroll, mark within 6 s. The recorded sequence is exactly forming → mark, the time is under 6 s, scrollY is unchanged and `--p` is 1;
  - the three bar points are white, the gap is ground, and green is 0;
  - the h2, door and line are centred within ±2 px and in order; the band is absolute, full-bleed, at the foot, `max(260, 50vh)` and under the words; the canvas fills the band;
  - the mark is centred within ±1 px, at least 31 px under the line, and standing on the foot;
  - the prices row comes after the stage, and the form sits at the content edge within ±1 px;
  - scrolling away and back keeps the mark and never returns to field;
  - fewer than 200 elements and no filter.
- **Reduced motion:**
  - mark and `--p` 1 at once;
  - nothing pinned; reveal done;
  - the band at the stage's foot, `max(260, 50vh)`; the mark under the words;
  - white bars, gap ground, green 0;
  - still (the canvas hash does not change); the parts are solid with no animation.
- **390:**
  - reached, mark within 6 s;
  - the words centred; the band at the foot, `max(240, 46vh)`, inside the screen;
  - the prices row under; nothing pinned;
  - the mark under the words with at least 31 px and centred; white bars;
  - nothing scrolls sideways.
- The hero's tests are untouched.

**`docs/ui-rules.md`:** the §5 table row for the closing is rewritten, and "Part 5d — lane L5D-CLOSE: the sign-off" bullets are appended after part 5c. They cover: the founder's words, the composition, the clock (with its constants, one time only, no track), the centred mark and the short-band room with the arithmetic, what was deleted, the spec, and the catalog.

No message key changed, so `merge-messages` was not run.

## Commands and verbatim results

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing   (iteration, a subset of the allowed set)
 Test Files  11 passed (11)
      Tests  356 passed (356)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/closing.test.ts tests/unit/landing/closing-clock.test.ts tests/unit/landing/mark-geometry.test.ts --reporter=verbose
Test Files  3 passed (3)
Tests  63 passed (63)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts
 Test Files  31 passed (31)
      Tests  592 passed | 1 skipped (593)

$ pnpm lint:copy
  lint:copy: clean — 1499 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending

$ pnpm lint:fmt
  lint:fmt: clean — 1454 files

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint components/landing/closing.tsx components/landing/closing-scene.tsx components/landing/closing-mark.tsx lib/landing/mark-geometry.ts lib/landing/closing-clock.ts tests/unit/landing/closing.test.ts tests/unit/landing/mark-geometry.test.ts tests/unit/landing/closing-clock.test.ts "app/[locale]/page.tsx"
eslint exit=0

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint --no-ignore e2e/journeys/landing.spec.ts
eslint spec exit=0

$ node <ts.transpileModule, reportDiagnostics> e2e/journeys/landing.spec.ts
syntax diagnostics: 0 output bytes: 111970
```

Before this lane: 30 files, 579 passed, 1 skipped (part 5b). Now: 31 files (+ closing-clock.test), 592 passed, 1 skipped.

## The arithmetic

**Assumptions.**
- The words start at `max(32px, 7svh)`.
- The h2 is set at `closingTitleSize`, `min(clamp(36px, 8px + 4vw, 72px), …)`, line-height 1.04.
  - Its line count is an estimate. It assumes Geist Light at −0.025 em, about 0.48 em a character, inside `min(720px, 20ch)` with balance.
  - On that estimate it is three lines from 768 px up, in EN and TR.
- After the h2: 32 (mt-8) + 44 (door) + 16 (mt-4) + 44 (the waitlist line, because its link is a 44 px target) = 136 px.
- The band from md is `max(260px, 50svh)`.
- Mark top on the stage = stage height − band + (band − 12 − 14·unit).
- Stage height = max(vh, words end + band − 64).

| Window | Band (top) | h2 | Words end | Unit | Mark (w × h) | Mark top | Air | Padding asks |
|---|---|---|---|---|---|---|---|---|
| **1000 × 540** | 270 (270) | 48 px → 149.8 | 37.8 + 149.8 + 136 = **323.6** | min(560/16 = 35, (270 − 108)/14) = **11.57** | 185 × 162 | 540 − 12 − 162 = **366** | **42.4 px** | 529.6 ≤ 540: the stage is one screen |
| **1280 × 700** | 350 (350) | 59.2 px → 184.7 | 49 + 184.7 + 136 = **369.7** | (350 − 108)/14 = **17.29** | 277 × 242 | **446** | **76.3 px** | 655.7 ≤ 700 |
| **1440 × 900** | 450 (450) | 65.6 px → 204.7 | 63 + 204.7 + 136 = **403.7** | (450 − 108)/14 = **24.43** (box cap 35 not binding) | 391 × 342 | **546** | **142.3 px** | 789.7 ≤ 900 |
| 1440 × 810 | 405 | — | 397.4 | 21.21 | 339 × 297 | 501 | 103.6 px | — |
| 844 × 390 (a phone held sideways) | 260 | — | 298.3 | — | — | 330.3 | exactly 32 | the padding grows the stage to 494.3 |

Two of these windows put the mark's top bar inside the fade, so the lift is needed:
- at 1440 × 900 the top 30 % of the band is 135 px, and the mark's top is 96 px into the band;
- at 1280 × 700 the top 30 % is 105 px, and the mark's top is also 96 px in.

## Deviations from the brief, and why

1. **The short-band fix is a constant room above the mark, plus the stage's padding, not the 0.78 cap.**
   - The brief's E numbers used inputs that don't hold:
     - from md the band at 1000 × 540 is 270 px, not 46svh = 248;
     - the waitlist line is 44 px (its link's target size), not 20;
     - the h2 there is 48 px, not about 40.
   - Redone with real inputs, the brief's rule (unit cap (band − 24)/14, with 0.78 × band below 360) puts the mark's top at 317.4 at 1000 × 540. That is on the words (end 323.6). At 1440 × 810 it gives 417 against 397.4: 20 px.
   - So the band's top `MARK_AIR` = 96 px is never the mark's (`MARK_ROOM` 108), with E's `pt-[max(2rem,7svh)]`.
   - The guarantee is the stage's `RESERVE` padding (band − 64), which keeps at least 32 px of air whatever the words' height (locale, font, phone held sideways). It binds on no ordinary window.
   - This is continuous: there is no step at a 360 px band.
2. **The section does not carry `min-h-svh`.** A's second paragraph says it "applies to the STAGE part", and the section is "just the dark ground around both". The stage carries it, plus the `RESERVE` padding.
3. **The h2 adds `text-balance`.** A centred heading must not end on one short word ("use.").
4. **No `md:max-w-[28rem]` wrapper on the prices row.** `<PricesSubscribe>` holds itself at `max-w-sm` (24rem), inside 28rem, so a wrapper would change nothing and add an element. Changing `prices-subscribe.tsx` was out of scope. The form sits left at the content edge, as asked.
5. **The trigger is an IntersectionObserver on the stage cut at the 50 % line** (rootMargin `0px 0px -50% 0px`), not intersectionRatio ≥ 0.5.
   - For a one-screen stage the two are identical.
   - The line version is always reachable when the padding makes the stage taller than the screen.
   - The words are no longer a `<LitOnView>`: the clock's first frame gives them `data-lit`, so the letters, rises and chart share one t = 0. The CSS selectors are unchanged.
6. **The clock is frame time, summed and capped** (`MAX_STEP_MS` 250), rather than `performance.now()` − t0.
   - It is the hero chart's idiom.
   - A hidden tab runs no frames, so "reached while hidden → start when visible" and "pause while hidden" happen without a visibility listener.
   - On a stalled main thread the event slows down rather than skipping.
7. **p values outside the flight.**
   - Before the flight, p = 0. The brief's formula would clamp to 0.30, and `closingPhase(0.30)` is `forming`.
   - After the flight, p = 1. `closingPhase(0.85)` is `forming`, while p = 1 names the mark.
   - `flyerAt` and the fade are identical for p in 0…0.30 and in 0.85…1.
8. **`--p` is kept, written by the clock,** rather than a class toggled at FLIGHT_START. The fade-lift rule stays unchanged and lifts continuously as the columns land. A class would pop the mask, because gradients don't interpolate.
9. **Reduced motion draws the mark at mount,** not at the reach. The two can't be told apart (it is off screen until reached), and the spec checks `mark` at once.
10. **Removed:** `data-landing-closing="scroll|static"`, `[data-landing-closing-layer|message|form]`, `WORDS_GRID`, `REVEAL_SHARE` (now `REACH_LINE`) and `BAND.pinned|still` (now one `BAND`). `CLOSING_PHASE_ATTR` moved to `closing-mark.tsx`, the file that writes it.
11. **A catalog search was run although the brief said none was needed.** It was run under the founder's standing 21st rule: `mcp__plugin_21st_21st__search` (components), "centered closing CTA section with logo reveal animation that plays once on view".
    - Results: #29769, #1960 (galleries), #26705 Worth Keeping CTA (a centred closing over a marquee), #31727 (an avatar row), #19354, #8966, #19343 (`motion`), #27553 (a shader), #28310, #21466.
    - None draws the hero's chart or gathers into our mark, so the closing stays hand-written. This is recorded in the docs.

## Element count

This is an estimate; no browser was run. It assumes the real `<PricesSubscribe>` is about 14 elements.
- Static render: about 77 elements.
- Live, with JavaScript (the `<noscript>` contents are text): about 72.
- Part 5b was about 75. Four wrappers went (layer, message column, form column, door wrapper) and the prices row was added.
- The spec asserts fewer than 200.

## Machine

Nothing was started or stopped. The dev server on :3000 was not touched, and no browser was opened. Listening after the lane: ControlCenter :7000, rapportd, figma_agent :44950, node :3000 (the founder's), docker :5432. This is the same set as before.

## Open (for the orchestrator's captures and the founder's line)

- **Unverified in a browser.** The line count of the h2 and the 44 px waitlist line are estimates. The `RESERVE` padding still guarantees the 32 px air, at worst by making the stage a few px taller than the screen.
- **Before the reach the stage is blank:** unlit letters and an empty band, as with the how and who headings. The event starts when the stage's top crosses mid-screen. A reader who stops with the stage only half on screen sees the reveal begin below the fold. The flight starts at 2.6 s.
- **A reload below the closing** (stage wholly above) plays the event unseen. Scrolling back shows the standing mark.
- **At the very bottom of the page** (footer in view) the stage's top is above the screen. The mark is still in view, above the prices row.
- **Turkish** was verified by the unit render (both locales). The real-font line count in Turkish is the orchestrator's capture to check at 1000 × 540.
