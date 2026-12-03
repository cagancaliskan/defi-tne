# LANE L5E-CLOSE — the closing's figure replaced: the Pixel Flow Field (17 Oct 2026, part 5e)

The founder (17 Oct 2026), shown the catalog's candidates for the closing: "pixel flow field" / "pixel flow field may be good". He chose 21st.dev #30145 "Pixel Flow Field" by educalvolpz.

Part 5d's composition and words are kept: the stage, the centred column (h2 `landing.lede`, the outline door, the waitlist line), the band at the stage's foot with the hero's fade, `RESERVE`, the prices row under the stage, and the dark island. Only the band's figure changed. The candle-to-mark canvas and its clock are gone. The field is now shaped from OUR lockup, so the Open mark and "exchangeof.ai" assemble from pixels once, by themselves, then drift and part around the pointer.

**Status:** every allowed command is green (results verbatim below). No named deviation was needed: the catalog file passed every gate unmodified, so C7 is unused. I did not run typecheck, build, Playwright or the full vitest suite.

## Installed

`components/ui/pixel-flow-field.tsx` is the MCP payload's `component.componentCode` (`mcp__plugin_21st_21st__get_component`, id 30145, component 16371), byte for byte.
- **sha256:** `d182bafbf1b16b2c7da3ca3c5b7f11d288e0c4fe90784570d0e0252fe143ac99` (1 081 lines, 32 117 bytes, ends in a newline, no tabs, no CR).
- **Dependencies:** no registry files and no npm dependency. It imports `cn` from `@/lib/utils` and `useReducedMotion` from `motion/react`.
- **Payload install command (not run):** `npx shadcn@latest add "https://21st.dev/r/educalvolpz/pixel-flow-field?api_key=$API_KEY_21ST"`.
- **Not independently checked:** the file was written from the payload's decoded string. I tried to fetch a second copy to diff against, through the cached 21st CLI (`get 30145 --json`), and it answered `get_component failed (HTTP 401).` To confirm the bytes, re-pull id 30145 and hash its `componentCode`.

## Files

### Added

- **`components/ui/pixel-flow-field.tsx`:** the catalog file (above).
- **`lib/landing/closing-field.ts`** (pure). What the field is given:
  - `LOCKUP_SRC`, `LOCKUP_SIZE` (320 × 49), `LOCKUP_X_HEIGHT` 21.28;
  - `FIELD_INKS`, `FIELD_MOTION`;
  - `LOCKUP_COLUMNS` 135, `STEP_MIN` 4, `STEP_MAX` 9, `CELL_MIN` 3;
  - `fieldStep`, `fieldCells`, and `fieldGrid` (a mirror of the component's buildGrid, used for the arithmetic tests).
  - Its header holds the arithmetic table.
  - It is a separate file because `closing.tsx` is a server component and cannot read constants out of a `'use client'` module.
- **`tests/unit/landing/pixel-flow-field-install.test.ts`** (4 tests):
  - the sha256 pin;
  - the payload's shape (three imports, the default export, the props, the behaviour constants we rely on);
  - `motion` is installed and `cn` is `@/lib/utils`;
  - only `closing-scene.tsx` imports the file, and only through `next/dynamic`.
- **`work/landing/part-5e/sim.py`** plus four `sim-*.txt` outputs: the sampler simulation (below).

### Changed

**`components/landing/closing-scene.tsx`** (rewritten, `'use client'`)
- The section and stage are as in 5d, minus `data-landing-closing-phase`. `values` is gone.
- `BAND`, `STAGE`, `RESERVE` (still the band less 64; now a literal string so Tailwind sees it) and `RESERVE_LIFT` 64 are exported.
- `ClosingField` is the `data-landing-closing-canvas` wrapper, `relative h-full w-full landing-band-fade`.
  - A ResizeObserver reads the band's width.
  - An IntersectionObserver at `LIT_ROOT_MARGIN` with `reached()` fires once.
  - When the band is reached (or at once under reduced motion) and its width is known, the wrapper renders the field:

```tsx
const PixelFlowField = dynamic(() => import('@/components/ui/pixel-flow-field'), { ssr: false })
<PixelFlowField className="h-full w-full" src={LOCKUP_SRC} text="" colors={FIELD_INKS}
  cellSize={cells.cellSize} gap={cells.gap} shape="square"
  speed={0.6} pointerRadius={140} pointerStrength={0.8} />   // no children
```
- `FIELD_INKS = ['--landing-stage-4', '--landing-stage-3', '--landing-stage-1']`. All three are defined once on `:root` in `app/globals.css` (lines 187–191, the landing stage block), and no theme block redefines them, so the probe span resolves them on the dark island in either theme. The unit test checks this.

**`components/landing/closing.tsx`**
- The words column is `<LitOnView className={WORDS} data-landing-closing-words="">`, replacing 5d's reach in `closing-mark.tsx`. At LIT_LINE 0.65 the h2 lights, and the door and line rise at 600 and 750 ms.
- The no-script figure is the lockup itself, replacing part 5d's three fills:

```tsx
<noscript><img src="/brand/lockup-open-white.svg" alt="" width={320} height={49}
  className="absolute inset-0 size-full object-contain" data-landing-closing-lockup="" /></noscript>
```
- `BARS_BOX` and `barPlace` are removed. `Closing()` takes no props.

**Other changes**
- `app/[locale]/page.tsx`: `<Closing />`, and the header comment and the `indexValues` comment updated. `indexValues` stays the hero's.
- `app/globals.css`:
  - the 5d fade-lift rule `[data-landing-section="closing"] .landing-band-fade { --landing-lift … }` is deleted;
  - the closing rise comment is updated;
  - the two `.landing-rise` rules are unchanged, so who-for.test's pin of the four rules holds;
  - the hero's `.landing-band-fade` is untouched.
- `tests/unit/landing/closing.test.ts`: rewritten, 32 tests.
- `e2e/journeys/landing.spec.ts`:
  - the DOM-contract entry and the part 5 paragraph (part 5e appended);
  - the import is now `fieldStep, LOCKUP_SIZE` from `lib/landing/closing-field`;
  - new helpers `fieldPixels`, `lockupStands`, `lockupOnScreen`, `fieldHash` and `reachClosing`;
  - the three closing tests are rewritten.
- `docs/ui-rules.md`:
  - the §5 table row for the closing ("Redesigned 17 Oct 2026, part 5e: the field"), naming #30145 and its sha256;
  - the §9 brand row: the same file is now also the closing field's source and the no-script picture. No derived SVG was needed;
  - "Part 5e" bullets appended to the part 5 records: the founder's pick, the install record, the source, the cell arithmetic, the colours, the wiring, the reach idiom, the no-script lockup, what was retired, the tests, the spec, and the orchestrator's six catalog searches verbatim with #30145 marked CHOSEN.

### Deleted

- `components/landing/closing-mark.tsx`
- `lib/landing/mark-geometry.ts`
- `lib/landing/closing-clock.ts`
- `tests/unit/landing/mark-geometry.test.ts`
- `tests/unit/landing/closing-clock.test.ts`

No reference to them remains in app, components, lib, tests, e2e or scripts (checked with grep). The older records in `docs/ui-rules.md` keep them as history.

### Backups (rollback only, never restored)

These are in `work/landing/part-5e/before/`:
- `components/landing/{closing,closing-scene,closing-mark,lit-on-view}.tsx`
- `lib/landing/{mark-geometry,closing-clock}.ts`
- `tests/unit/landing/{closing,mark-geometry,closing-clock,who-for}.test.ts`
- `tests/perimeter/landing-truth.test.ts`
- `app/globals.css`
- `app/[locale]/page.tsx`
- `e2e/journeys/landing.spec.ts`
- `docs/ui-rules.md`

`lit-on-view.tsx`, `who-for.test.ts` and `landing-truth.test.ts` were not changed. A rollback must also delete the three added repo files.

## The source and the cell arithmetic

**The source** is `public/brand/lockup-open-white.svg`.
- It already has `width="320" height="49" viewBox="0 0 320 49"`, so no derived file was needed and the brand file is untouched.
- The fill is `#FAFAFA` on transparent, which the sampler reads as full coverage.
- In its 320 × 49 units:
  - the mark spans x 0 … 44: bars 25, 44 and 30 wide, each 9 tall, 6 apart;
  - the wordmark spans x 65.4 … 316.3, with x-height 21.28 and stems 5.7.

**The fit.** The component fits the lockup at min(cols / 320, rows / 49), centred. On every ordinary window the band is narrower than 6.5 times its height, so the lockup spans the band's width:
- 1440 × 220 px at 1440;
- 1000 × 153 at 1000;
- 390 × 60 at 390.

**Why the brief's fixed 6 + 3 (step 9) was not kept.** At 1000 it gives 112 columns, an x-height of 7.45 cells: the letters merge. So the step follows the band's width:
- step = clamp(width / 135, 4, 9). With 135 columns across the lockup, the x-height is 9.0 cells from 540 to 1 215 px, and more above that.
- The cell is ⅔ of the step and never under 3 (the component raises anything smaller to its MIN_STEP). The gap is the rest.

| window | band | step | cell / gap | cols × rows = cells | x-height (cells) | mark: wide · bar · gap (cells) |
|---|---|---|---|---|---|---|
| 1440 × 900 | 1440×450 | 9 | 6 / 3 | 160 × 50 = 8 000 | 10.6 | 22.0 · 4.5 · 3.0 |
| 1280 × 700 | 1280×350 | 9 | 6 / 3 | 143 × 39 = 5 577 | 9.5 | 19.7 · 4.0 · 2.7 |
| **1000 × 540** | 1000×270 | 7.41 | 4.94 / 2.47 | 135 × 37 = 4 995 | **9.0** | 18.6 · 3.8 · 2.5 |
| 768 × 1024 | 768×512 | 5.69 | 3.79 / 1.90 | 135 × 90 = 12 150 | 9.0 | 18.6 · 3.8 · 2.5 |
| 390 × 844 | 390×388 | 4 | 3 / 1 | 98 × 98 = 9 604 | 6.5 | 13.5 · 2.8 · 1.8 |
| 1920 × 1080 | 1920×540 | 9 | 6 / 3 | 214 × 60 = 12 840 | 14.2 | 29.4 · 6.0 · 4.0 |

- Every row is under the component's MAX_CELLS of 14 000, and its MIN_COLS of 44 never binds.
- The mark's three bars survive at every width: at 1000 they are 3.8 cells tall with 2.5-cell gaps.

**Simulation** (`sim.py`). It draws the lockup's paths at the cell grid, box-filters them, applies the component's mask (cov × 0.98, smoothstep from 0.08 to 0.86) and prints the tiers as ASCII.
- `sim-1000x270-step7.41.txt` reads "exchangeof.ai" letter by letter.
- `sim-1000x270-step9-brief.txt` shows the merging.
- `sim-1440x450-step9.txt` reads.
- `sim-390x388-step4.txt` is legible but small.

**Air under the words at 1000 × 540.** This uses 5d's estimate that the words end at 323.6 and the stage is one screen.
- The lockup's box top is 58.4 px into the 270 px band.
- The mark's top bar is at 74.0, which is 20.4 px under the words' box. It sits at x 0–78, left of the 116–884 column, and about 33 px under the line's text.
- The nearest glyph under the column is the "h" ascender at 92.8, which is 39.2 px under the words' box.
- At 1440 × 810 the mark's top bar is about 120 px under. At 390 it is more than 100.

## Deviations from the brief, and why

1. **The cell size is not a fixed 6 / 3.** The step follows the band's width (the table above). It is 6 / 3 from 1 215 px up, as the brief proposed.
2. **The field mounts on the band's reach rather than on page load.**
   - The component's observer effect starts with `isOnScreen = true` and calls `sync()` before its first callback. So when it is mounted below the fold it sets `hasStarted` and plays the 1.75 s re-form at mount, unseen.
   - My wrapper mounts it only when the band's top passes LIT_LINE 0.65 (the how and who idiom, `reached()`, once), so the re-form is seen. Under reduced motion it mounts at once.
   - The chunk loads at the reach. It is not preloaded, which keeps it out of the hero's bundle.
3. **`text=""` is passed** so that the component's default word "smooth" never draws, neither before the SVG decodes nor if it fails. In those cases only the dim field shows.
4. **A new pure file, `lib/landing/closing-field.ts`, holds the constants.** A server component cannot read constants from a `'use client'` file.
5. **The no-script `<img>` is `absolute inset-0 size-full object-contain`.** That is the component's own fit, contained in the band's box, and it still carries the width and height attributes.
6. **The spec's samples are windows, not single points.** Each window is ±5 % of the width across the canvas's middle rows (40–60 %), at 15, 35, 50, 65 and 85 %.
   - A bare point at 15 % lands exactly in the gap between the mark (which ends at 44 units) and the "e" (which starts at 65.4).
   - "Formed" also requires no near-white pixel more than two cell steps above or below the lockup's box. That catches cells still in flight, or a second scatter.
   - "Near-white" means alpha ≥ 230 and min(rgb) ≥ 200, which is the top tier (≈ 229 grey).
   - "No hue" counts any channel spread over 40, which is stricter than g − max(r, b).
   - The air check is at least 24 px from the waitlist line to the lockup's first glyph row. 5d's 31 px was the mark's.
7. **The §9 brand row was updated although no derived SVG was added.** Its "the page's only brand element" claim now needed the closing's use stated.
8. **The fade:** the hero's `.landing-band-fade` is kept on the field's wrapper. It softens the field's dim top rows under the words. The `--p` lift is deleted.

## Commands and verbatim results

```
$ shasum -a 256 components/ui/pixel-flow-field.tsx
d182bafbf1b16b2c7da3ca3c5b7f11d288e0c4fe90784570d0e0252fe143ac99  components/ui/pixel-flow-field.tsx

$ pnpm -s lint:fmt; pnpm -s lint:copy; pnpm -s lint:tokens          (right after the install, before any other edit)
  lint:fmt: clean — 1455 files
  lint:copy: clean — 1500 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
  lint:tokens: clean — 398 files in app, components/app, components/charts, components/figure

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts tests/perimeter/no-third-party-browser.test.ts
 Test Files  31 passed (31)
      Tests  570 passed | 1 skipped (571)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/closing.test.ts tests/unit/landing/pixel-flow-field-install.test.ts
 Test Files  2 passed (2)
      Tests  36 passed (36)

$ pnpm -s lint:copy
  lint:copy: clean — 1498 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
$ pnpm -s lint:fmt
  lint:fmt: clean — 1453 files
$ pnpm -s lint:tokens
  lint:tokens: clean — 398 files in app, components/app, components/charts, components/figure

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint components/landing/closing.tsx components/landing/closing-scene.tsx lib/landing/closing-field.ts tests/unit/landing/closing.test.ts tests/unit/landing/pixel-flow-field-install.test.ts "app/[locale]/page.tsx"
eslint exit=0
$ npx eslint components/ui/pixel-flow-field.tsx  → 0 errors ("File ignored because of a matching ignore pattern": components/ui is the catalog's)

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint --no-ignore e2e/journeys/landing.spec.ts
eslint spec exit=0
$ node <ts.transpileModule, reportDiagnostics> e2e/journeys/landing.spec.ts
syntax diagnostics: 0 output bytes: 111813
```

**The test count against part 5d's 31 files and 592 passed:** 592 − 37 + 6 + 4 + 5 = 570.
- The two retired test files went: 37 tests (7 in closing-clock and 30 in mark-geometry, per part 5d's notes).
- The closing test went from 26 to 32 (+6).
- The install test is new: 4 tests.
- `no-third-party-browser` joined the set: 5 passed.

## Machine

I started and stopped nothing. I did not touch the dev server on :3000 and opened no browser. Listening after the lane: ControlCenter :7000, rapportd, figma_agent :44950, node :3000 (the founder's), docker :5432. This is the same set part 5d reported.

## Open (for the orchestrator)

- **Not checked in a browser.** These need the 1440 × 900 and 1000 × 540 captures:
  - the re-form's look;
  - legibility at 1000 (the simulation says it reads);
  - the 1000 × 540 air (above).
- **The field runs while on screen.** Its slow flow and its pointer wake run at about 8 000 cells a frame at 1440 × 900 and 9 604 on a phone. They pause off screen and in a hidden tab. This is for the performance probe.
- **`work/landing/closing-timeline.ts`** (the orchestrator's capture script) reads the retired `data-landing-closing-phase`. Use the canvas pixels instead; the spec's `fieldPixels` shows how.
- **Not run:** typecheck and the Playwright spec (rewritten, linted and transpiled only).
- **A reload with the closing already scrolled past** mounts the field. Its re-form then plays unseen (as 5d's event did), and the lockup is standing when the reader scrolls back.

## Fix pass

The review's one blocker is fixed, and so are its three cheap notes. The catalog file is still byte-identical: sha256 `d182bafbf1b16b2c7da3ca3c5b7f11d288e0c4fe90784570d0e0252fe143ac99`, unchanged. No Named deviation was added, so C7 is still unused.

**This section corrects the Status line above.** That line says "the catalog file passed every gate unmodified, so C7 is unused". In fact one gate did need something: the inv-09 automatic fence needed an allow row. It did not need an edit to the file. The lane missed it because `tests/perimeter/inv-09-gates.test.ts` is outside the lane's test set. The "Not independently checked" caveat under *Installed* is now closed. The reviewer re-pulled id 30145, and `cmp` against the installed file reported identical, with the same sha256.

### What changed

**1. The blocker: `tests/perimeter/inv-09-gates.test.ts`.** One row is added to `FENCE_ALLOW`:

```ts
  'components/ui/pixel-flow-field.tsx': {
    importers: ['components/landing/closing-scene.tsx'],
    why: "its four performance.now() reads are the frame clock of a decorative aria-hidden canvas (frame deltas and the re-form's start); no date, no locale, no figure",
  },
```

- `AMBIENT` matches the file's `performance.now()` at lines 330, 753, 814 and 831.
- Line 330 is `startedAt`.
- Line 753 is the frame's `now` and `dt`.
- Line 814 is `lastFrameAt` on resume.
- Line 831 is `scatterAt` on a rescatter.
- The test's stale-row half now also passes. It requires the file to be hazardous and `closing-scene.tsx` to import it, so the row is needed and not stale.

**2. `docs/ui-rules.md`, §5, part 5e, the install bullet.** "Every gate took the unmodified file … so there is NO row under Named deviations (C7 unused)" now reads as follows:
- every gate in the lane's set took the unmodified file;
- ONE gate, the inv-09 automatic fence, needed an allow row instead of an edit (the four lines and the reason are named);
- this was found in review, because the fence sat outside the lane's test set;
- the file stays byte for byte, so there is no Named deviation and C7 is unused.

**3. `app/globals.css`, note (a) and note (c).**
- The closing's orphaned "band uses the same fade" comment was folded into the hero's `.landing-band-fade` comment, above the rule. It no longer sits over the unrelated `.landing-hero[data-landing-morph="moving"] :is(…)` rule.
- Its claim "below the fade's 30 % on an ordinary window" is corrected:
  - on a tall window the lockup starts just under the fade (at 1440 × 900 the mark's top bar is at 30.5 %);
  - on a short, wide window its top edge is inside the fade. The mark's top bar is about 91 % opaque at 1000 × 540. At 1440 × 540 the bar rises from about 58 %, and the ascenders' tops are at about 92 %.
- These numbers use the 270 px band and the 81 px fade, with the bar at y 5 of the lockup's 49 units and the ascender at y ≈ 11.
- The comment change only. No rule changed, so closing.test's `\n.landing-band-fade {` pin and who-for's four rise rules hold.

**4. `e2e/journeys/landing.spec.ts`, the header, note (b).** These are comments only.
- Part 5's "at the end the three bars are white … the mark drawn at once" is now past tense: "until part 5e it ended on the mark — …".
- Part 5b's "the band shows the hero's candles" now reads "until part 5e, … showed".
- Part 5d's "the mark CENTRED" is now "the mark (until part 5e) CENTRED".
- The part 5e paragraph was re-wrapped to the file's width, with its words unchanged.

**Not changed: `docs/debt-register.md` #26.** It says "(4 rows; a stale row fails)". That is the closed entry's snapshot of 12 Oct, and it is left as history. The fence now has 5 rows.

### Backups

- **`work/landing/part-5e/before/`** gained `tests/perimeter/inv-09-gates.test.ts`, its pre-lane original. The rsync used `--ignore-existing`, so the pre-lane copies of `ui-rules.md`, `globals.css` and the spec were kept, not overwritten.
- **`work/landing/part-5e/before-fix/`** holds the lane's state of those four files and of LANE.md, taken just before this pass. It is the rollback for this pass alone.

### Commands and verbatim results

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/perimeter/inv-09-gates.test.ts
 Test Files  1 passed (1)
      Tests  8 passed (8)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts
 Test Files  24 passed (24)
      Tests  502 passed (502)

$ pnpm -s lint:copy
  lint:copy: clean — 1498 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
lint:copy exit=0
$ pnpm -s lint:fmt
  lint:fmt: clean — 1453 files
lint:fmt exit=0

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint tests/perimeter/inv-09-gates.test.ts
eslint inv-09 exit=0
$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint --no-ignore e2e/journeys/landing.spec.ts
eslint spec exit=0
$ node <ts.transpileModule, reportDiagnostics> e2e/journeys/landing.spec.ts
syntax diagnostics: 0 output bytes: 111844

$ shasum -a 256 components/ui/pixel-flow-field.tsx
d182bafbf1b16b2c7da3ca3c5b7f11d288e0c4fe90784570d0e0252fe143ac99  components/ui/pixel-flow-field.tsx
```

`app/globals.css` and `docs/ui-rules.md` are not eslint targets. The CSS change is inside a comment, and the landing tests above read `globals.css`. I did not run typecheck, build, Playwright, the full vitest suite, or the wider perimeter set.

### Machine

I started and stopped nothing, and I did not touch the dev server on :3000. Listening after the pass:
- ControlCenter :7000
- rapportd
- figma_agent :44950
- node :3000 (the founder's)
- docker :5432

This is the same set the lane reported.
