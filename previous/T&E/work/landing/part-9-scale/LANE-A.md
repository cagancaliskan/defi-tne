# Lane A: the scale, the hero and the bento (part 9, 18 Oct 2026)

Status: **green.** The lane's unit and perimeter tests, lint:copy, lint:fmt, lint:tokens, eslint on every changed file and `eslint --no-ignore` on the spec all pass. A transpile pass on the spec is clean. There is one layout deviation, SHORT_ROOM (item 1 below), and it needs the founder's view.

Backups are in `work/landing/part-9-scale/before/` (rsync `--ignore-existing`).

## Files

- **`app/globals.css`**
  - Appended after `.landing-door`: `[data-landing] { --landing-lede, --landing-name, --landing-line, --landing-label, --landing-value }`, exactly as RULES gives them.
  - Added the five `@utility landing-t-{lede,name,line,label,value}` rules, each with its own leading (1.35, 1.2, 1.45, 1.4, 1.1).
  - The comment above them holds: the founder's words, the date, "part 9", the audit's sizes, the computed px at 390 · 1000 · 1440 · 1728, the named deviation, and why `@utility` (the `[&_…]:` and `before:` variants) and why custom properties (NO_SCRIPT).
  - `@theme static` is untouched.
  - Compiled in-process with Tailwind 4.3.3 (`@tailwindcss/node` `compile().build()`, no server). Every new class compiles:
    - `.landing-t-*`
    - `.\[\&_\[data-landing-index-value\]\]\:landing-t-value [data-landing-index-value]{font-size:var(--landing-value);line-height:1.1}`
    - `.before\:landing-t-label::before{…}`
    - `md:[@media(max-height:699.98px)]:gap-4` and `md:[@media(max-height:699.98px)]:pb-24`, as nested media
- **`components/landing/hero-scene.tsx`**
  - Room: the lede is `max-w-3xl landing-t-lede` and the never line is `max-w-2xl landing-t-label`. The h1 and the CTA are unchanged.
  - New `SHORT_ROOM` (deviation 1).
  - `STATIC_VALUE` is now `[&_[data-landing-index-value]]:landing-t-value`.
  - `NO_SCRIPT` now reads `font-size:var(--landing-value)!important;line-height:1.1!important`.
  - Rewrote the header's arithmetic (THE FIRST SCREEN, WHERE THE CHART LANDS, THE SHORT WINDOW, THE STATIC BENTO), the prop doc and the constant docs.
- **`app/[locale]/page.tsx`** (figureCaption)
  - The series label and the day line: `landing-t-label`.
  - The value wrapper: `text-title` → `landing-t-value font-medium`.
  - The last line: `max-w-sm landing-t-line`.
  - Updated the comment.
- **`components/landing/hero-tiles/providers.tsx`**
  - The label and "and others": `landing-t-label`.
  - The line: `landing-t-line`, keeping `max-w-[30ch]`.
  - The marks: `size-[1em]`. The names stay `text-title @sm:text-display`.
  - Updated the header (THE MARKS, THE RHYTHM, LAYOUT, with the recomputed heights).
- **`components/landing/hero-tiles/index.tsx`**
  - The label and the kind line: `landing-t-label`. The name: `landing-t-line`. The value: `landing-t-value`.
  - SampleLabel stays at caption.
  - Added a TYPE paragraph to the header.
  - This tile is not drawn on the page; only hero-tiles.test renders it.
- **`components/landing/hero-tiles/sample-label.tsx`**: unchanged.
- **`tests/unit/landing/hero-scene.test.ts`**
  - New module-level `SCALE`/`step()`.
  - `caption(vw)` and `providersNeed(vw)` replace the fixed 110 and the PROVIDERS_* constants. `estimate()` reads both.
  - Re-pinned cases: 1440 × 900, 1000 × 540, 1280 × 700, 768 × 1024, 844 × 390 and 390 × 844. New case: 1728 × 975.
  - Updated the STATIC_VALUE and NO_SCRIPT pins.
  - New pins:
    - The room's lede and never line classes in both trees, plus the SHORT_ROOM classes.
    - The stylesheet: the five clamps exactly, checked against `SCALE`.
    - The five utilities and their leadings.
    - The computed px table.
    - The seven roles, untouched.
- **`tests/unit/landing/hero-tiles.test.ts`**
  - The providers' class pins now use `landing-t-*`, with no house role on its words.
  - The mark class is `size-[1em]`.
  - New pin: the index tile's words are on the scale.
  - Updated the comments.
- **`tests/unit/landing/chart-geometry.test.ts`**
  - The STAGES lede and never heights now come from the scale. Added stages 1728 × 975 and 1440 × 810 (the journeys' window), each in EN and TR.
  - SHORT_STAGES (1000 × 540) carries the scale, the wider never span (281–719) and SHORT_ROOM.
  - New test: centred, the larger words would meet the candles, and the short room lifts the never line's foot by 28 px.
- **`e2e/journeys/landing.spec.ts`**
  - New `LANDING_SCALE`/`scaleAt`/`offScale` helpers.
  - The first-scroll test now checks:
    - each mark is its name's size within 0.5 px (1em);
    - the caption's label, value, day and line, and the providers' label, line and "and others", are each within 0.05 px of their step;
    - the room's lede and never line are on the scale.
  - Static hero: the value is checked against the value step (it was `'24px'`).
  - 1000 × 540: `index.top` is now about 63 ± 12 (it was 78). The air = 16 and centring checks are kept.
  - `expectBackdrop`'s mask list is fixed (deviation 2).
  - Updated the header.

## The arithmetic

The scale in px, at 390 · 1000 · 1440 · 1728:

| step | 390 | 1000 | 1440 | 1728 |
|---|---|---|---|---|
| lede | 18 | 20.4 | 23.04 | 24 |
| name | 20 | 21 | 23.2 | 24.64 |
| line | 16 | 17.1 | 18.64 | 19.65 |
| label | 14 | 14.8 | 15.68 | 16.26 |
| value | 32 | 35 | 41.6 | 45.92 |

At 1280 / 844 / 768: label 15.36 / 14.49 / 14.34, line 18.08 / 16.55 / 16.29, value 39.2 / 32.66 / 32.

**How the line counts were measured.** I used Geist's advances (public/fonts/geist-sans-variable.woff2 via fontTools) less 2 % for kerning. That correction is calibrated on audit-type/1728x975.json: the 13 px never line comes out at 383 px and the 17 px lede at 458 px (the capture: 383 and 459).

**The caption's last line takes two lines at every window, in both languages.** "Sell what you won't use, or buy what others can spare." is 24.6 em and the Turkish line is 27.6 em, so the first line holds up to 384 px. At 390 it wraps at 318 px, still into two lines.

**Caption height** = 2 × 1.4 × label + 1.1 × value + 2 × 1.45 × line + 3 × gap-1 (4). It was 110 at every window.

| window | caption |
|---|---|
| 1728 | 165.01 |
| 1440 | 155.72 |
| 1280 | 150.56 |
| 1000 | 141.53 |
| 844 | 136.50 |
| 768 | 134.58 |
| 390 | 132.80 |

**The bento.**

- From `md`, the index cell is 48 + caption + 16 + inner/aspect tall, capped at vh − 32. Cells' top = 16 + (vh − 32 − row)/2.
- The slot is unchanged wherever the cell is under its cap: the caption grows the row, not the chart.

| window | index cell | cells' y | slot | slot top | `--my` | scale |
|---|---|---|---|---|---|---|
| 1728 × 975 | 1054 × 580.9 | 197.0 … 778.0 | 1006 × 351.9 | 402.0 | 31.5 | 0.582 |
| 1440 × 900 | 874 × 539.8 | 180.1 … 719.9 | 826 × 320.1 | 375.8 | 33.8 | 0.574 |
| 1440 × 810 | 874 × 507.8 | 151.1 … 658.9 | 826 × 288.1 | — | — | — |
| 1280 × 700 | 774 × 460.7 | 119.6 … | 726 × 246.2 | 310.2 | 44.2 | — |
| 1000 × 540 | 599 × 414.9 | 62.5 … 477.5 | 551 × 209.4 | 244.1 | 84.1 | 0.551 |
| 768 × 1024 | 454 × 534.2 | 244.9 … | 406 × 335.6 | — | — | — |
| 844 × 390 | 501.5 × 358 (cap; natural 404.7, was 378) | 16 | 349.8 × 157.5 | — | — | — |
| 390 × 844 | 358 × 556.4 (was 564) | — | 318 × 344.1 | — | — | 0.815 |

- **1440 × 900:** the top edge ends 34 px under the band's top and the foot rises 204 px.
- **844 × 390:** the area is 157.5 tall (it was 184) and the slot is height-bound. That is **over 150 px**, so nothing to flag.
- **390 × 844:** the area is 318 × 367.6 (it was 398). The slot is unchanged.
- **1000 × 540:** the new e2e centre is 16 + (508 − 414.9)/2 = **62.5**, pinned as 63 ± 12. Both tiles are whole: the row of 414.9 is ≤ 508, the cells sit inside 16 … 524, the providers tile needs 327.0 ≤ 414.9, and the index cell is exactly its content.

**The providers tile's needed heights.**

- From `md`: 48 + label·1.4 + (8 + lines × line·1.45) + 16 + 6 rows (26 at the title role / 30 at display) + (8 + label·1.4).
- The phone: 40 + label + (8 + 2 lines) + 24 + 3 × 22 + 2 × 4 + (8 + label).

| window | needed | was |
|---|---|---|
| 390 (phone) | **239.6** | 232 |
| 1000 (title) | **327.0** | 314 |
| 1440 (display) | **358.0** | 338 |
| 1728 (display) | **362.5** | — |
| 844 (title) | 324.6 (33 px clear of the 358 cap) | — |
| 768 (title; the line takes three lines in 218 px) | 347.0 | — |
| 1280 (display) | 355.4 | — |

- Turkish takes the same line counts.
- How the rows share the free height: 60 px a row at 1440, 66 at 1728, 41 at 1000.
- A phone row ("Amazon Bedrock" plus a 1em mark and the gap) is about 147 px of the 151 available.

**The static bento at 1440:**

- the index cell 48 + 156 = 204, the providers tile 358;
- the band is 358 tall, 390 with the gutters, which is under 810.

## Commands (verbatim results)

```
NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/hero-scene.test.ts tests/unit/landing/hero-tiles.test.ts tests/unit/landing/chart-geometry.test.ts tests/unit/landing/beacon.test.ts tests/perimeter/landing-truth.test.ts tests/perimeter/house-style.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/quiet-pass.test.ts
 Test Files  9 passed (9)
      Tests  245 passed | 1 skipped (246)
   (the skip is not mine: no-coloured-edges › "an allowance excuses only its own span: …")
pnpm lint:copy    →  lint:copy: clean — 1493 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
pnpm lint:fmt     →  lint:fmt: clean — 1448 files
pnpm lint:tokens  →  lint:tokens: clean — 398 files in app, components/app, components/charts, components/figure
npx eslint components/landing/hero-scene.tsx "app/[locale]/page.tsx" components/landing/hero-tiles/{index,providers,sample-label}.tsx tests/unit/landing/{hero-scene,hero-tiles,chart-geometry}.test.ts  →  clean, exit 0
npx eslint --no-ignore e2e/journeys/landing.spec.ts  →  clean, exit 0
ts.transpileModule e2e/journeys/landing.spec.ts  →  0 diagnostics (the three unit test files too)
```

- house-style rule 9 and every perimeter test accept the `landing-t-*` names; no test was loosened.
- Not run, as instructed: typecheck, build, Playwright.
- No server was started and none was touched. The Tailwind check ran in-process.

## Deviations

1. **SHORT_ROOM (hero-scene.tsx; pending the founder's view).** On `md` screens under 700 px tall, the room is now `md:[@media(max-height:699.98px)]:gap-4 …:pb-24`. That is tighter, and raised 16 px.
   - **Why:** chart-geometry's short stage failed on the scale alone. At 1000 × 540, part 9's centred room put the never line's foot at y 390.7 over candles starting at y 392. The line's span widened from 382 to 438 px (x 281–719) and now reaches the chart's right-hand rise. English cleared by 1.3 px, against the 8 px rule. Turkish crossed: with its lede on two lines (767 px measured in a 768 px box, so on the edge) the foot is at 404.5.
   - **The fix:** with SHORT_ROOM the foot is at 362.7 (376.5), clear by 29 (15) px. The h1 still sits under the 56 px header. The 700 px threshold matches the chart's SHORT_BAND exactly.
   - **Where it is pinned:** both tests and the e2e pixel test cover it.
   - **Alternatives I set aside:**
     - Raising PLOT_TOP_NARROW (lib/landing/chart-geometry.ts, not my file).
     - A globals.css media block: hero-scene.test bans the retired short-window block's exact media query.
   - **844 × 390 (phone on its side):** the first screen there already overflowed before part 9, because the h1 runs to two lines at 66 px. With SHORT_ROOM the block's top sits at about 41 px, 6 px higher than its about 47 before, so it already sat under the 56 px header and still does. This is unpinned.
2. **e2e `expectBackdrop` mask list was already broken and is now fixed.** It expected `['landingChartMove']`, but since part 8c the six provider marks in the bento are CSS masks too. It now expects the chart's wrapper and then six `landingProviderMark`, exactly. Every expectBackdrop run (1440 × 810, static, 390) would have failed it.
3. **New pins beyond the brief:** the scale checked against the stylesheet; mark = name size; computed px in e2e; the index tile's classes; the 1728 × 975 and 1440 × 810 room stages.
4. **STATIC_VALUE no longer changes the size.** The page's value span is now `landing-t-value` in both trees, so STATIC_VALUE only holds that size. I kept it as specified.
5. **No 21st.dev catalog search.** No component was built or replaced; this lane only changes type classes on existing house components and adds the scale the orchestrator specified.

## Fix pass

Fix lane, 18 Oct 2026. Comment and wording edits only: no assertion, class, size or copy changed. Before editing I backed up with `rsync -R --ignore-existing` into `before/`. The existing pre-part-9 copies of the spec, closing.tsx and closing.test.ts were kept. `docs/ui-rules.md` had no copy there, so `before/docs/ui-rules.md` is the state after the lanes and before this fix pass.

**Blocker 1, applied (e2e/journeys/landing.spec.ts, the closing's 1000 × 540 comment, now lines 1535–1536):**
`// the closing still fits the window — 72 + 382.6 + 72 = 526.6 px by the section's header (part 9: the fees line`
`// is at the label step; 523.8 before).`
The two assertions below it are byte-identical: `pane.section ≤ 540` and `pane.column ≤ 540 − 2 * 72`.

**Blocker 2, applied (wording only):**
- The spec header, lines 52–53, now reads `(part 7): one still line (the label step) and a plain link to /method#fees;` / `no canvas, no chart, no form, nothing moves`. It is rewrapped to the block's width of about 120 columns.
- The spec, line 561, now reads `The fees: the closing's fees link (part 7, …`.
- `components/landing/closing.tsx`, line 44: `ONE still footnote —` → `ONE still line —` (comment).
- `tests/unit/landing/closing.test.ts`, line 20: `one still footnote,` → `one still line,` (comment).
- `tests/unit/landing/closing.test.ts`, line 350: `one still footnote` → `one still line` (test title only).
- `footnote` no longer appears in the spec. The remaining `text-footnote` mentions in closing.* are explicit "before" history.

**Cheap notes, applied (docs/ui-rules.md):**
- §5 part 9's "Spec follow-ups still open" is now "Spec follow-ups". Items 1 and 2 are marked APPLIED by this pass, comments only. Items 3 and 4 are unchanged.
- §6 Type: one sentence added. The one named deviation from the seven roles is the landing's editorial scale (`landing-t-*` on `[data-landing]`, with a pointer to §5 part 9).
- §11 Type roles: "Screen code uses no other size" now names the same single exception and pointer.

**Not changed (by the briefs; pending the founder):**
- The closing lockup, 640 × 98.
- The people phone, 2.9× its words.
- The providers letter, 2.5×.
- The Turkish edge cases recorded in the review notes.

### Commands (verbatim results)

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/perimeter/landing-truth.test.ts tests/perimeter/house-style.test.ts
 RUN  v5.0.0 /Users/cagancaliskan/Desktop/T&E/exchangeof-ai
 Test Files  11 passed (11)
      Tests  395 passed (395)
   Duration  4.68s (tests 41%, import 35%, transform 24%, worker 1%)

$ pnpm lint:fmt
$ tsx scripts/lint-fmt.ts
  lint:fmt: clean — 1448 files
(exit 0)

$ npx eslint components/landing/closing.tsx tests/unit/landing/closing.test.ts
(no output, exit 0)

$ npx eslint --no-ignore e2e/journeys/landing.spec.ts
(no output, exit 0)
```

Not run, as instructed: typecheck, build, Playwright, the full vitest suite. No server was started, the :3000 dev server was not touched, and nothing I started is listening. No temporary file was left in the repo.

## Orchestrator pass (after the fix lane)

- After-captures: work/landing/audit-type/after/<w>x<h>.json + PNGs (the type-audit script re-run at 1728 × 975, 1440 × 900, 1000 × 540). At 1728: lede 24, never 16.3; the index value 45.9, labels 16.3, line 19.6; the providers' line 19.6, label 16.3, names 24, marks 24; the how names 24.6, lines 19.6, states 16.3, the frame's focal 40 (52 before); the who lines 24; the closing's waitlist line 19.6 and fees 16.3. Titles 72–96 untouched.
- The sign-up phone's floor lowered to 520 / 540 (people.tsx + who-frames.test.ts; docs §5 part 3b annotated, part 9 appended). who-frames + who-for: 76 passed; lint:fmt clean; eslint exit 0. Captured: after/1728x975-who-people-row.png.
