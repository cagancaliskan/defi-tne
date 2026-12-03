# Part 9 · Lane B: the how, who and closing sections at the landing editorial scale

Lane B (Opus), 18 Oct 2026. The founder, at 1728 × 975: "the main texts and titles are fucking small but examples and logos and etc. are fucking big." This lane moves the how, who and closing sections onto lane A's scale (`landing-t-*`, app/globals.css `[data-landing]`, already in globals.css when this lane ran). It also drops the examples' focal figure one step below the words and re-centres the how block in its stage. Snapshot before editing: `work/landing/part-9-scale/before/` (rsync -R --ignore-existing).

## Files

| file | change |
|---|---|
| components/landing/how-scene.tsx | step name `text-headline` → `landing-t-name`; counter `before:text-footnote` → `before:landing-t-label`; state word `text-footnote` → `landing-t-label`; line `text-body` → `landing-t-line`. Weights, muted inks, lit-row fill, door and step links are unchanged. Stage top `pt-[18svh]` → `STAGE_TOP = 'pt-[max(3rem,calc(50svh_-_16.5rem))]'`. Header: new "THE WORDS AT THE LANDING'S SCALE" and "THE STAGE'S TOP" bullets with the arithmetic. The stale "33/35 rem, 720 × 600" note is corrected to the code's 29/30 rem (720 × 522). |
| components/landing/how-frames/parts.tsx | `FOCAL_SIZE` `clamp(2rem, 0.95rem + 5.6cqi, 3.25rem)` → `clamp(1.75rem, 0.9rem + 4.4cqi, 2.5rem)`; header and constant comments updated. |
| components/landing/who-for.tsx | reader's line `text-headline` → `landing-t-lede` (`m-0 max-w-[36ch] landing-t-lede text-muted-foreground`). WHO_NAME_SIZE, h2, doors, BAND/WORDS and shapes are unchanged. THE WORDS header updated with the heights. |
| components/landing/closing.tsx | waitlist line `text-footnote/5` → `landing-t-line`. Its InlineLink drops `text-footnote` so it inherits the line step. `FEES` `text-footnote` → `landing-t-label`. Lockup, h2 and door are unchanged. Header and ARITHMETIC re-derived. |
| tests/unit/landing/how-scene.test.ts | h3 pin updated. The contract (both trees) now pins the state word, the line and "no app role on a row's words". New describe "part 9: the rows' arithmetic…" (6 tests): it reads the scale from globals.css and the spacing from the rendered markup. It pins the row heights and stacks at 1728 × 975, 1440 × 900 and 1000/768 × 560, the stage top, the frame against the words, and the centring padding class. |
| tests/unit/landing/how-frames.test.ts | FOCAL_SIZE pin, plus computed sizes: 40 · 40 · 33.6 · 28.4 px for frame boxes 656 · 672 · 435.5 · 318. |
| tests/unit/landing/who-for.test.ts | line pin → `landing-t-lede`, plus "no app role on the reader's words"; header. |
| tests/unit/landing/closing.test.ts | waitlist `<p>` pin; link has no size of its own; FEES pin. ARITHMETIC now reads `--landing-label` and `@utility landing-t-label` from globals.css: 14.8 px, 20.72 px box, column 382.6, section 526.6, column ≤ 540 − 2 × 72. |
| tests/unit/landing/who-frames.test.ts | unchanged (nothing in it moved; it still asserts the who screens never use FOCAL_SIZE). |

Text widths below come from Geist's advances (fontTools on node_modules/geist), calibrated against the audit's own measurements: 249 px for step three's title at 17 px, against 254.7 by advances, so ×0.98.

## The arithmetic

### How rows (pinned tree)

How a row's height is built:
- **Folded row:** py-3 (24) + the title line. The title line is the name's 1.2 box; the state word and the counter sit inside it, baseline-aligned.
- **State word on its own line:** + gap-y-1 (4) + the label's 1.4 box.
- **Lit row:** + pt-2 (8) + the line's 1.45 box + pb-1 (4).
- **Step four:** also adds the door, mt-3 (12) + 44.
- **Rows** are gap-1 (4) apart. **Words block** = h2 + gap-8 (32) + stack.
- **Words column:** 464 px from `xl` (432 inside a row); (window − 96) / 2.15 below that.

| window | name / label / line px | folded | row 3 (state word on its own line) | lit +, step 4 + | stack (steps 1–3 / 4) | words block | frame |
|---|---|---|---|---|---|---|---|
| 1728 × 975 | 24.6 / 16.3 / 19.6 | 53.6 (48) | 80.3 | 40.5, 96.5 | 293.5 / 349.5 (236 / 292) | 149.8 + 32 + stack = 475.3 / 531.3 | 522 |
| 1440 × 900 | 23.2 / 15.7 / 18.6 | 51.8 | 77.8 | 39.0, 95.0 | 284.3 / 340.3 | 136.4 + 32 + stack = 452.8 / 508.8 | 522 (still the taller) |
| 1000 × 560 | 21 / 14.8 / 17.1 | 49.2 | 73.9 | 36.8, 92.8 | 270.3 / 326.3 | 99.8 + 32 + stack = 458.2 at step 4 | n/a |

- **1000 × 560** is the lowest pinned window at that width. The founder's 1000 × 540 pane is under `TALL` (560 px) and gets the **static** tree, so the words column never stands beside the frame there. In the static tree the rows are 736 px wide and every line fits.
- **Does the lit row's line wrap?** In English, no, at any width from 1000 up. The longest line, step one's, is 361 px of the 440 available at 1728. Turkish step three's line now takes two lines (564 px at 1728); it took one before. At 768 wide, English lines one, three and four take two lines.
- **State word wrapping (flex-wrap kept).** At every pinned width, row three's "Provider approved" (136 px) no longer fits beside "The provider says yes in writing" (384 px) in 432 px. It drops to its own line, left-aligned. It already did this at 1000 and 768 before part 9. Turkish row four also drops at 1728, 1000 and 768; at 1440 it fits by 2 px. At 768, English rows three and four both drop.
- **29/30 rem screens vs the words column.** At 1440 the frame (522) is taller than the words at every step (≤ 508.8). At 1728 the two are about one height: 475.3–531.3 against 522, with step four 9.3 px taller.

### The stage (task 5)

- **Before:** at 1728 × 975 the words ran 175.5–593.3 (step two) and the frame 175.5–697.5, leaving 277.5 px of foot. That is over the 220 threshold.
- **The taller rows nearly balance the frame:** 475 / 531 px of words against 522 px of frame. The 277 px foot remained, so the block is now centred.
- **How it's centred:** `pt-[max(3rem, 50svh − 16.5rem)]` centres a 33 rem block (the frame's 32.6 rem; the words' 33.2 at step four) in the stage, never closer than 3 rem to the top. This is a padding, not `justify-center` or `content-center`. A centred grid would glide the h2 and the frame by half the height change every time a row opens: 4.6 px at step four in English, 18 px in Turkish.

| window | top padding | frame bottom | foot under frame | step four words end |
|---|---|---|---|---|
| 1728 × 975 | 223.5 (175.5) | 745.5 | 229.5 (277.5) | 754.8 (pb-12 limit 927) |
| 1440 × 900 | 186 (162) | 708 | 192 (216) | — |
| 1440 × 810 | 141 (145.8) | — | — | — |

- **Low windows (under 624 px tall):** the top is 3 rem.
  - 1000 × 560 ends at 506.2 with step four open (546.6 before), inside the stage's pb-12.
  - 768 × 560 ends at 527.9 (527.3 before), inside the window.
  - Keeping part 2b's 18svh top with the bigger rows would have put 768 × 560's door row at 580.7, past the window.
- **`SCREENS_HEIGHT` is unchanged.** Its 82svh − 6rem cap is conservative under the new padding at every height.

### Examples' focal figure

FOCAL_SIZE now gives:
- 40 px in the 720 px frame (52 before), both pinned from `xl` and in the static tree from 768 wide. **The founder's 1000 × 540 pane is therefore 40, not "about 35".**
- About 33.6 px in the md–xl pinned frame (484–496 px wide at 1000–1024); 39.5 before.
- 28.4 px in a 358 px phone frame (33 before).

The example's figure (40) now sits a step under the h2 (65.6 / 72) and close to the step name (23.2 / 24.6), no longer outranking the section's words.

### Who rows

The line moves to the lede step: 24 px at 1728, 23 at 1440, 20.4 at 1000, 18 on a phone, with a 1.35 leading. `36ch` grows with it (573 / 550 / 487 px). Words block = name lines × 1.1 + 20 + line + 20 + door 8 + 44.

| window | people | teams band | providers |
|---|---|---|---|
| 1728 | 2 × 44 + 20 + 32.4 + 20 + 52 = **212.4** (204; Turkish 245, two lines) | 193 (176) | 168.4 (160) |
| 1000 | 229 (two lines) | — | 188 (two lines) |

The English people line is 570 px in a 573 px `36ch`. It fits at every width where the column is at least 36ch, as it did before.

**Shapes over 1.6× the words (task 5; not changed):**
- **people:** phone 620 / 212.4 = **2.9×** (2.5× in Turkish).
- **providers:** letter about 415 / 168.4 = **2.5×**.
- **teams:** the band sits above a full-width desk, not beside it, so the ratio does not apply.

Every row is still centred against its shape (`items-center`).

### Closing

Column = py 72 + lockup + 56 + h2 lines at 1.04 + 40 + row + 24 + fees lines at the label's 1.4 + 72. The row stays 44: the waitlist link's `min-h-11` box sets it.

| window | column | section | gap above and below the column |
|---|---|---|---|
| 1728 × 975 | 98 + 56 + 149.8 + 40 + 44 + 24 + 22.8 = 434.5 | 780 (80svh) | 172.7 |
| 1440 × 900 | 420.4 (416.4) | 720 | 149.8 |
| **1000 × 540** | 98 + 56 + 99.8 + 40 + 44 + 24 + 20.7 = **382.6** (379.8) | 72 + 382.6 + 72 = **526.6** (523.8): fits 540 with 13.4 to spare; the column fits inside py-18 (≤ 396) | — |
| 390 × 844 | 423.9 (420.7): row 44 + 12 + 44, fees on two lines × 19.6 | 675.2 | 125.7 |

- **Waitlist line:** about 303 px at 1000, so the door and the line stay on one row from md. Turkish at 390 still takes two lines (436 px at 16 px; it already wrapped at 13 px).
- **Fees line:** one line from md (399 px English, 412 Turkish at 1000); two on a phone (377 / 390 px at 14 px in 342).
- **Lockup:** still 640 × 98, as instructed. That is the "logos are big" item, left for the orchestrator.

## Commands (verbatim results)

```
NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/how-scene.test.ts tests/unit/landing/how-frames.test.ts tests/unit/landing/who-for.test.ts tests/unit/landing/who-frames.test.ts tests/unit/landing/closing.test.ts tests/perimeter/landing-truth.test.ts tests/perimeter/house-style.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/quiet-pass.test.ts
 Test Files  10 passed (10)
      Tests  253 passed | 1 skipped (254)

pnpm lint:copy    →  lint:copy: clean — 1493 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
pnpm lint:fmt     →  lint:fmt: clean — 1448 files
pnpm lint:tokens  →  lint:tokens: clean — 398 files in app, components/app, components/charts, components/figure
npx eslint components/landing/how-scene.tsx components/landing/how-frames/parts.tsx components/landing/who-for.tsx components/landing/closing.tsx tests/unit/landing/how-scene.test.ts tests/unit/landing/how-frames.test.ts tests/unit/landing/who-for.test.ts tests/unit/landing/closing.test.ts
                  →  (no output), exit 0
```

House-style rule 9 accepts the `landing-t-*` names: its size scan only matches `text-[N]` and named sizes.

## Spec follow-ups (e2e/journeys/landing.spec.ts: lane A's; not edited)

1. **Line 1490** (comment): `72 + 379.8 + 72 = 523.8 px` → `72 + 382.6 + 72 = 526.6 px`. The assertions at 1498–1499 do not change and still pass: section 526.6 ≤ 540, column 382.6 ≤ 540 − 2 × 72 = 396.
2. **Lines 52 and 535** (wording only, optional): the fees line is no longer "one still footnote". It is at the label step.
3. **How thresholds: nothing moves.** The 0.19/0.21/… step checks are shares of the travel. The track stays 300svh, the marks stay at .1/.3/.5/.8, and `stageTop === 0` is unaffected by the new top padding. At the 1440 × 810 e2e window, step four's door ends at about 634 of 810.
4. **Note:** the 1000 × 540 describe sees the **static** how tree (`TALL` = 560 px), so no pinned check runs at the pane.

Docs follow-ups (docs/ui-rules.md, not this lane's file):
- **:1379**: FOCAL_SIZE value and "52 px".
- **:2333**: waitlist class `text-footnote/5`.
- **:2432 and :2517**: 523.8 / 16.2 → 526.6 / 13.4.

## Deviations

1. **Centring via padding, not `justify-center`.** Task 5's mechanism, `justify-center` on the stage column, does nothing there: the column is as tall as its content. `content-center` on the grid would glide the h2 and the frame by 5–18 px whenever a row opens. `pt-[max(3rem,calc(50svh − 16.5rem))]` centres with no motion. It also keeps the bigger rows inside the low pinned windows (560–624 px tall). It changes the top at every height: 141 vs 145.8 at 810, 64.5 vs 118 at 1366 × 657, 48 vs 100.8 at 560.
2. **"1000 × 540 pinned" is not pinned.** The how section is the static tree there, so the words-beside-frame check was done at 1000 × 560 and 768 × 560 instead. Both fit.
3. **No pinned row/stack arithmetic existed in how-scene.test.ts.** I added it as a new describe block; numbers are computed from globals.css and the markup, not hardcoded sizes.
4. **Row three's state word wraps onto its own line** at every pinned width, by flex-wrap. I kept that rather than stacking every row's state word: stacking adds about 80 px and would overflow 1000 × 560.
5. **The waitlist link lost its explicit `text-footnote`.** The brief says the InlineLink "inherits", which requires removing that class.
6. **No 21st.dev catalog search.** No UI was built or reshaped: these are class swaps on existing house components plus one padding.
7. **how-scene.tsx's PART 2B note** said "33 rem / 35 rem, 720 × 600". The code (and the audit) are 29 / 30 rem and 720 × 522; the comment is corrected.
8. **Lockup not changed.** The closing lockup (640 × 98) is the one "logos are big" item this lane was told to leave unchanged.
