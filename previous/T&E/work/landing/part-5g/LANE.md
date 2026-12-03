# LANE L5G-CLOSE — the closing made still: a sign-off (17 Oct 2026, part 5g)

The founder (17 Oct 2026), shown part 5f's loop: "remove the animations from that part. just put that exchangeof.ai logo on top and place the "transfer the AI commitment you wont use" and other things below it in a good design manner, no animation".

What changed:
- **The closing is still.** Nothing in it moves and nothing waits to be reached. It has no canvas, no <LitLetters>, no <LitOnView>, no `data-lit`, no `.landing-rise`, no delay and no <noscript>. The only transitions are the stock Button's and the link's, on hover.
- **One centred column on the third dark island.** From the top:
  1. the header's white Open lockup, 640 px wide at most;
  2. the h2 `landing.lede` as plain text, with the lit h2s' look;
  3. one row: the outline door and the waitlist line.
- **The loop is deleted.** That is the scene, the matrix, its pure module, its test, the derived lockup and the closing's two rise rules.

**Status:** every allowed command is green (verbatim below). I did not run typecheck, build, Playwright or the full vitest suite, and opened no browser.

## Catalog searched first

CLAUDE.md rule 16 requires a catalog search. I loaded `21st:21st-cli-use` and ran one search with `mcp__plugin_21st_21st__search`, scoped to components.

| query | results |
|---|---|
| "centered footer CTA section with logo on top, heading and button, dark, static" | #26899 Simple Centered Footer, #19352 Animated Footer Section, #21220 Centered Nav Header, #26705 Worth Keeping CTA, #28155 CTA Section, #2205 Cta 4, #18475 Call to Action, #19354 CTA Section, #26894 Minimal Centered Hero, #19358 Footer Section 5 |

None fits. Each brings something the founder's sign-off must not have:
- **Extra parts:** nav rows, social icons or a copyright line.
- **Motion:** a scrolling marquee or animated links.
- **Extra copy:** a tagline, an eyebrow, a description or a feature list.
- **Their own look:** a solid primary fill, a pill button, or their own type sizes.

The sign-off is built from the house's own parts: the brand file, the display h2, the stock outline Button and <InlineLink>. So it is hand-written. I pulled no component code and used no 21st AI. The reasons are recorded in docs/ui-rules.md, Part 5g.

## Files

### Changed
- **`components/landing/closing.tsx`** is rewritten as one server component. It renders the whole section.
  - **Exports:** `closingTitleSize` (unchanged, equal to `whoTitleSize`), `LOCKUP_SRC` (`/brand/lockup-open-white.svg`), `LOCKUP_SIZE` (320 × 49), `SECTION`, `COLUMN`, `LOCKUP`, `TITLE` and `ROW`.
  - **The header comment:** the founder's words, the composition, the arithmetic and the line lengths.
  - **Gone:** `RISE`, `WORDS`, the `LitLetters` and `LitOnView` imports, the `closing-matrix` import and `<ClosingScene>`.
- **`app/globals.css`:**
  - The closing's two `.landing-rise` rules and their comment are deleted. A two-line note stays where they were, without the token.
  - The `.landing-band-fade` comment now says the hero's band is the rule's one reader. The rule itself is untouched.
- **`app/[locale]/page.tsx`** (comments only):
  - The closing entry now reads: "a still sign-off: the lockup, the message, the door and the waitlist link (part 5g, 17 Oct 2026: the founder — no animation)", followed by a one-sentence history.
  - The `indexValues` note says the closing draws no chart.
  - `<Closing />` is unchanged.
- **`tests/unit/landing/closing.test.ts`** is rewritten: 24 tests, EN and TR.
- **`tests/unit/landing/who-for.test.ts`:** the pin is now exactly the who section's two `.landing-rise` rules. It checks the count is 2 and that the motion block holds no `data-landing-closing`.
- **`e2e/journeys/landing.spec.ts`:**
  - the DOM-contract entry and the (i) part 5 paragraph, now condensed and with part 5g;
  - the `closing-matrix` import is removed;
  - the matrix helpers are deleted: `LOCKUP_WINDOWS`, `MatrixRead`, `matrixPixels`, `lockupStands`, `chartRuns`, `lockupOnScreen`, `matrixHash`, `recordLoop`, `loopSeen` and `reachClosing`;
  - the three closing tests are replaced by ONE static test, run at 1440 × 810 and then at 390 × 844 with `setViewportSize`;
  - the reduced-motion closing test and the 390 closing test are deleted;
  - in the header test (i), the page's brand images go from 1 to **2** (the header's and the closing's), and the second must sit in the closing.
- **`docs/ui-rules.md`:**
  - §5 table row: "STILL since 17 Oct 2026, part 5g: the lockup, the message, the door", with the scene and matrix struck;
  - the part 5e follow-up gets a note that the derived file is deleted;
  - part 5f is struck in the house way: the lead bullet, The matrix, The words recomposed, The arithmetic, Tests and The spec are each struck with a parenthesis;
  - a new **Part 5g** bullet set: the founder's words, the composition, the arithmetic, two deviations, what was removed, the catalog search, the tests and the spec;
  - §9 brand row: the derived lockup is deleted (struck), the closing draws the header's own file at up to 640 px, and "the page's only brand element" is struck ("one of two since part 5g").

### Deleted
- `components/landing/closing-scene.tsx`
- `components/landing/closing-matrix.tsx`
- `lib/landing/closing-matrix.ts`
- `tests/unit/landing/closing-matrix.test.ts`
- `public/brand/lockup-open-field.svg`

closing.test sweeps app, components, lib, scripts, tests and e2e for these names: `closing-scene`, `closing-matrix`, `ClosingScene`, `ClosingMatrix`, `data-landing-closing-(figure|canvas|stage|phase)`, `data-loop` and `lockup-open-field`. Nothing matches except the test itself. The docs keep the history.

### Backups (rollback only, never restored)
`work/landing/part-5g/before/` holds the pre-lane copy of every touched or deleted file:
- `components/landing/{closing,closing-scene,closing-matrix}.tsx`
- `lib/landing/closing-matrix.ts`
- `tests/unit/landing/{closing,closing-matrix,who-for}.test.ts`
- `public/brand/lockup-open-field.svg`
- `app/globals.css`
- `app/[locale]/page.tsx`
- `e2e/journeys/landing.spec.ts`
- `docs/ui-rules.md`

No file was added to the repo.

## The design

```
<section id="closing" data-landing-section="closing" data-theme="dark" aria-labelledby="landing-closing"
         class="mt-24 flex min-h-[80svh] w-full flex-col items-center justify-center px-6 py-24 md:mt-32"
         style="background-color:var(--landing-stage-0);color:var(--landing-stage-1)">
  <div class="flex w-full max-w-4xl flex-col items-center text-center" data-landing-closing-words>
    <img src="/brand/lockup-open-white.svg" alt="" width="320" height="49" class="h-auto w-[min(100%,640px)]" data-landing-closing-lockup>
    <h2 id="landing-closing" class="m-0 mt-14 max-w-[22ch] text-balance font-light tracking-tight text-foreground"
        style="font-size:closingTitleSize(lede);line-height:1.04">{landing.lede}</h2>
    <div class="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3" data-landing-closing-row>
      <a … data-slot="button" data-variant="outline" data-size="lg" class="… h-11 rounded-lg px-4" data-landing-cta="request-access-outline">Request access</a>
      <p class="m-0 text-footnote/5 text-muted-foreground" data-join-waitlist>Not ready for an account? <a … data-landing-link="waitlist">Join the waitlist</a></p>
    </div>
  </div>
</section>
```

The lockup img has no `role` and no `data-chart`, so measure.ts does not count it as a chart. Its `eslint-disable-next-line @next/next/no-img-element` carries a reason, as before. In the static render, React 19 hoists a `<link rel="preload" as="image">` for the lockup. In the page it goes to <head>, and the header already loads the same file.

## The arithmetic

The column's height is the lockup + 56 + the h2's lines at a line height of 1.04 + 40 + the row. The section adds py 96 on each side.

| window | lockup | h2 | row | column | section |
|---|---|---|---|---|---|
| **1440 × 900** | 640 × 98 | 65.6 px, 2 × 68.2 = 136.4 | 44 | **374.4 px** | 720 (80svh); the column sits 172.8 px from the top and from the foot |
| **1000 × 540** | 640 × 98 | 48 px, 2 × 49.9 = 99.8 | 44 | **337.8 px** | 96 + 337.8 + 96 = **529.8 px** (more than 80svh = 432). The whole sign-off fits one 540 px screen, 10 px to spare |
| 390 × 844 | 342 × 52.4 | 36 px, 3 × 37.4 = 112.3 | wraps: 44 + 12 + 44 = 100 | 360.7 px | 675.2 (80svh) |

**Line lengths.** These come from Geist Light's advances, read with fontTools from `node_modules/geist/dist/fonts/geist-sans/Geist-Light.ttf`, with no kerning and −0.025 em tracking. Each pair is the two balanced lines, in px.

| | 1440 (column 896) | 1000 (h2 at 22ch = 695) | 390 (column 342) |
|---|---|---|---|
| EN | 420 / 782: "Transfer the AI" / "commitment you won't use." | 308 / 572 | three lines: 231 / 266 / 155 |
| TR | 720 / 770 | 526 / 564 | "taahhüdünü devredin." is 338 of 342, so possibly four lines |

## Deviations from the brief, and why

1. **The column is `max-w-4xl` (896 px), not `max-w-3xl` (768).**
   - At 768 px the English lede cannot set on two lines at 1440. Its balanced pair is 420 / 782 px, and the greedy pair is 800 / 401, so it would take three lines.
   - At 896 px it takes two in both locales.
   - The lockup stays at `min(100%, 640px)`.
2. **The padding is `py-24` at every width, with no `md:py-32`.**
   - With 128 px on each side, the section at 1000 × 540 would be 128 + 337.8 + 128 = 593.8 px, taller than the window.
   - With 96 px it is 529.8 px and fits, which is the brief's own arithmetic.
   - On a tall window, `min-h-[80svh]` and `justify-center` give the air instead (172.8 px above and below at 1440 × 900).
3. **The header test (i) changed, though the brief did not list it.** It pinned exactly one `img[src*="/brand/"]` on the page. The closing's lockup is the founder's ask, so the test now pins two: the header's, and one inside the closing.
4. **The spec's single static test resizes inside the test** (1440 × 810, then `page.setViewportSize` to 390 × 844), rather than living in two describes.
   - At 1440 `getAnimations({ subtree: true })` is asserted strictly right after load.
   - At 390 it is read 300 ms after the resize, so a stock hover transition started by the reflow cannot be mistaken for an animation.
   - The `animation-name` check is strict at both widths.
5. **`closing.tsx` imports `LETTER_EM` from lit-letters.tsx** (a constant, for `closingTitleSize`), not the `LitLetters` component. The unit test pins exactly that import.
6. **The §9 brand row** now reads "one mark a surface" island by island: the header's lockup and the closing's each stand on their own dark island, more than a screen apart. If the brand README means one mark a page, that is the founder's line (see Open).

## Commands and verbatim results

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/closing.test.ts tests/unit/landing/who-for.test.ts
 Test Files  2 passed (2)
      Tests  51 passed (51)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts tests/perimeter/inv-09-gates.test.ts
 Test Files  30 passed (30)
      Tests  561 passed | 1 skipped (562)

$ pnpm -s lint:copy
  lint:copy: clean — 1495 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
lint:copy exit=0
$ pnpm -s lint:fmt
  lint:fmt: clean — 1450 files
lint:fmt exit=0

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint components/landing/closing.tsx tests/unit/landing/closing.test.ts tests/unit/landing/who-for.test.ts "app/[locale]/page.tsx"
eslint exit=0
$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint --no-ignore e2e/journeys/landing.spec.ts
eslint spec exit=0
$ node <ts.transpileModule, reportDiagnostics> e2e/journeys/landing.spec.ts
syntax diagnostics: 0 output bytes: 98036
```

**The count against part 5f's set.** Part 5f's set was 31 files, 596 passed and 1 skipped (597). Then:
- closing-matrix.test is deleted (−28);
- closing.test goes from 31 tests to 24 (−7).

So 597 − 28 − 7 = 562, of which 561 passed and 1 skipped, in 30 files.

## Machine

I started and stopped nothing. I did not touch the dev server on :3000, opened no browser and ran no Playwright. Listening after the lane:
- ControlCenter :7000
- rapportd
- figma_agent :44950
- node :3000 (the founder's)
- docker :5432

This is the set part 5f reported.

## Open (for the orchestrator)

- **Not seen in a browser.** The captures at 1440 × 900, 1000 × 540 and 390 are yours. The arithmetic predicts:
  - two h2 lines at 1440 and at 1000;
  - the whole section inside the 540 px window, 10 px to spare;
  - at 390, the lockup 342 px wide and the row wrapped.
- **Not run:** typecheck and the Playwright spec (rewritten, linted and transpiled only). Both new typed spots follow existing patterns in the spec: `Element.getAnimations({ subtree: true })` and `lockup.evaluate((img: HTMLImageElement) => …)`.
- **Two lockups on the page** (the header's and the closing's). This is the founder's ask. The §9 row reads the brand README's "one mark a surface" island by island. If he means one a page, that is his line.
- **`work/landing/closing-timeline.ts`** is outside the repo and still reads retired closing attributes. It has nothing to time now and can be dropped.
- **Turkish at 390** may set the h2 on four lines: "taahhüdünü devredin." is 338 of the 342 px line. The spec asserts the line count for English only.
