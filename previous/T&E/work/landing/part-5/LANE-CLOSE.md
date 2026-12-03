# LANE L5-CLOSE — the closing rebuilt as the page's set piece: "the market becomes the mark" (17 Oct 2026, part 5)

The founder (17 Oct 2026, verbatim): "only the closing with visual show. it must be visually best thing the users see in the landing page of ours with trade message of "trade unused AI capacity" bla bla thing we have."

The closing is now the third and last dark island. On the left is the house message, `landing.lede` ("Transfer the AI commitment you won't use."), lit letter by letter, with the kept door, waitlist line and prices form under it. On the right is ONE aria-hidden canvas: a tape of 144 sticks (greys and greens, never red) that flies stick by stick into the Open mark as the reader scrolls a 220svh track. The mark ends white and still, and comes apart again when scrolled back.

Result: every command the rules allow is green (verbatim below). Typecheck, build, Playwright and the full vitest suite were NOT run. The orchestrator runs typecheck, the performance probe and the browser captures.

## Backups (rollback only, never restored)

`rsync -R --ignore-existing` into `work/landing/part-5/before/`: `components/landing/closing.tsx`, `app/globals.css`, `tests/unit/landing/who-for.test.ts` (new copies). `app/[locale]/page.tsx`, `e2e/journeys/landing.spec.ts` and `docs/ui-rules.md` were already there from L5-Q, and `--ignore-existing` kept those pre-part-5 copies. New files have no backup: `components/landing/closing-scene.tsx`, `closing-mark.tsx`, `use-track-progress.ts`, `lib/landing/mark-geometry.ts`, `tests/unit/landing/closing.test.ts`, `mark-geometry.test.ts`.

## Files

ADDED
- `lib/landing/mark-geometry.ts` — the pure geometry. It defines:
  - the mark: mark-open.svg's 16×14 box, bars 9/16/11 × 3.4, 1.9 apart, scaled uniformly and centred;
  - 144 end slots (36/64/44 quarter-unit sticks, each `unit/4 − 2px` wide);
  - the seeded field tape: baseline 78 %, heights 0.6…2.6 units, half-pitch wide;
  - the inks: 89 `--landing-stage-4`, 37 `--landing-stage-3`, 18 `--up`, never `--down`;
  - the phases (`closingPhase`), the per-stick flight (`departure`/`arrival`/`formProgress`, in-out cubic), the breath (±8 %/4 s, fading 0.20→0.30), `stickAt`, `parseRgba`/`mixInk`, the LCG and `MARK_DPR_CAP` 1.5.
  - It has no DOM, no clock and no Math.random.
- `components/landing/use-track-progress.ts` — the track hook. It uses a passive scroll listener with one rAF and the hero's `trackProgress`. It writes `--p` (linear, 4 places, only on change) and `data-landing-closing-phase`, and hands p to a small `progressStore`.
- `components/landing/closing-mark.tsx` — the client canvas.
  - It renders `<div data-landing-closing-canvas data-drawn=field|forming|mark><canvas aria-hidden="true">`.
  - It never paints off screen (IntersectionObserver).
  - A scroll step paints once, inside the scroll's frame. The rAF loop runs only while the field breathes, and then ends.
  - Inks are resolved from the section's CSS variables once per run. DPR is capped at 1.5 and a ResizeObserver resizes the canvas.
  - `still` paints the finished mark once.
- `components/landing/closing-scene.tsx` — the client layout.
  - Scroll tree: from md, motion allowed, window ≥ 640 px tall. It is a `h-[220svh]` track with one `sticky top-0 h-svh` stage. The grid is `md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center md:gap-12`, `max-w-7xl`. The canvas is `h-[min(56svh,520px)]`. It includes the `<noscript>` layout rule.
  - Static tree: no track, phase `mark`, `px-4 py-20`, `gap-10`, words first, still canvas `h-[40svh] min-h-[220px] md:h-[min(56svh,520px)]`.
  - Both trees: `mt-24 md:mt-32` and the how section's GROUND object.
- `tests/unit/landing/mark-geometry.test.ts` (22 tests) and `tests/unit/landing/closing.test.ts` (26 tests, EN + TR).

CHANGED
- `components/landing/closing.tsx` — rewritten as a server component.
  - It renders the words: a `<LitOnView data-landing-closing-words>` holding `<LitLetters as="h2" id="landing-closing" trigger="view" size={closingTitleSize(lede)}>`.
  - Then, verbatim from before: the outline door, the waitlist line, and `<PricesSubscribe>` with the labels object key for key. The door group and the form are `.landing-rise` (350 / 500 ms).
  - It renders the no-script drawing (three fills, `bg-(--landing-stage-1)`, 56.25 / 100 / 68.75 % × 3.4/14, 1.9/14 apart, in a 16/14 box at most 720 px wide).
  - It hands both to `<ClosingScene>`.
  - `closingTitleSize` uses the same formula as `whoTitleSize`. Equality is pinned in a test.
- `app/globals.css` — two rules inside the first `prefers-reduced-motion: no-preference` block, beside the who section's: `[data-landing-section="closing"] [data-landing-closing-words]:not([data-lit]) .landing-rise {opacity:0}` and `…[data-lit] .landing-rise {animation: landing-enter 0.6s …; animation-delay: var(--enter-delay, 0ms)}`.
- `tests/unit/landing/who-for.test.ts` — the "`.landing-rise` nowhere else" check is TIGHTENED, not loosened. The motion block must now name `.landing-rise` in exactly four rules: who's two and the closing's two, listed verbatim, and in no other place.
- `e2e/journeys/landing.spec.ts`:
  - Imports `endSlots`/`markLayout` from the geometry module. The header gains the DOM-contract entry `[data-landing-closing=scroll|static]` and a part 5 line in (i).
  - New helpers `markPixels` (three stick centres plus one point in the gap between bars 1 and 2, from the same geometry), `isWhite` and `isGround`.
  - New test '(i) "closing": the third dark island — the words left, one aria-hidden canvas right, no chart; the sticks stand in a field at the top of the track and are the mark at its end, and it runs back'. It checks:
    - the last section, right after who, on the hero's ground, h2 = lede;
    - sticky (never fixed), no clipping ancestor, track 2.2 screens;
    - one canvas, aria-hidden, no role, no chart, no svg or img in the section; the page's `[data-chart]` count stays 1;
    - the outline door count stays 2, one form submit, one waitlist link;
    - `--p` 0 at the top and 1 at the end; phase and `data-drawn` read field / forming / mark at 0 / 0.6 / 1; the stage is pinned at 0.6;
    - words left of the mark; canvas min(56svh, 520px); letters lit; rise parts at opacity 1;
    - at p 0 no bar point is white; at p 1 the three bar points are white and the gap point is transparent; scrolled back, not white again;
    - fewer than 200 elements and no filter.
  - New test '(i) the static closing …' under reduced motion: no sticky or fixed element, no 220svh track, phase mark, drawn mark, bars white and gap ground, the canvas still for 500 ms, every part solid and unanimated.
  - New test '(i) "closing" at 390 …': static; words above the mark; canvas inside the screen at max(220, 40svh); bars white; nothing sideways.
- `docs/ui-rules.md`:
  - a §5 table row for the landing closing;
  - the L5-CLOSE bullet appended under "### Round 4 · landing part 5 records". It holds the founder's words, the design, the geometry, the scroll contract, the static tree and the no-script bars, the words kept, the deviations, the spec, and the catalog search (the orchestrator's plus the lane's own two queries, with every id).
- `app/[locale]/page.tsx` — header comment only: the `closing` line describes the set piece.

No message key was added, removed or changed. `merge-messages` was not needed and not run. `landing.closing.title` has no reader now and is left in place in both locales, as `landing.questions.*` was.

## Catalog (CLAUDE.md rule 16)

The orchestrator's three searches (recorded in the doc), plus two of my own on 17 Oct 2026 through `mcp__plugin_21st_21st__search`:
- "scroll scrubbed bars assemble into logo canvas sticky section" → #19344, #26066, #12213, #12461, #26559, #30118, #26151, #33309, #31720, #27531, #9331, #13583;
- "scroll-driven particles morph into shape sticky canvas" → #25612, #12432, #10097, #7994, #2518, #26066, #18358, #8084, #35226, #25586, #38279, #26169.

Every result is a video or image scrubber, a WebGL transition, a cursor toy, a marquee or a CTA block. None assembles our mark from fills on the scroll, so the closing is hand-written. No new dependency, no `motion`, no 21st AI.

## Deviations from the brief, and why

1. **`--p` is linear, not the hero's eased idiom.** The phases are thresholds on p, and each stick eases its own flight in and out. The hero's cubic ease-out would end the flight by about half the track (the how section's reasoning).
2. **The phase attribute switches at 0.30 / 0.85, not 0.35 / 0.85.** These are the choreography's own thresholds, so the attribute never says "field" while sticks fly. The e2e points (0 / 0.6 / 1) read the same either way.
3. **The per-stick window is my own definition.** The brief's formula ended every flight by p ≈ 0.81 and the d = 0 flight at 0.75, while its test asked for 1 at 0.85. Here each flight is 0.40 long and leaves between 0.30 and 0.45. The first stick leaves at exactly 0.30 and the last lands at exactly 0.85. It is monotone and pinned in tests.
4. **The unit is also held to height / 14.** At `min(56svh, 520px)`, a 720 px-wide mark (630 px tall) cannot fit, so the unit is min(min(W, 720)/16, H/14).
5. **Field sticks are half the tape's pitch wide, not the end width.** 144 end-width sticks (about 6 px) cannot stand side by side in a 646 px canvas, so they would overlap into a solid mass. Each stick widens as it flies.
6. **Green marks a rise, not a random 12 %.** It goes to the tape's 18 sharpest rises, so `--up` keeps meaning direction (CLAUDE.md rule 7). The faint grey goes to the 37 smallest moves and the muted grey to the rest. The shares are still exactly 62 / 26 / 12 %.
7. **The stagger leans left to right.** It is 75 % the stick's column and 25 % seeded jitter, still within [0, 0.25], so the bars grow from the left like a bar chart drawing itself.
8. **Field heights follow a seeded walk.** It is a walk plus noise plus a slight rise, still within [0.6, 2.6], so the tape reads as a market and not as static.
9. **A short-window guard was added.** Below 640 px of height the static tree is used, as the how section does at 560, because the stage must hold about 600 px of words.
10. **The static tree draws with a still canvas, not the three no-script divs.** It shows the mark made of its sticks, the same object the scroll tree ends on. The three divs are only the `<noscript>` drawing.
11. **The e2e test reads pixels with `getImageData`**, the hero test's way, not with `toDataURL` → offscreen canvas.
12. **`page.tsx`'s header comment was updated.** It was not on the brief's file list. It is a comment only, and the file was backed up.

## Visual check (no dev server touched)

The geometry, transpiled, was painted in a Browser-pane tab opened on https://example.com, using the same paint code and token rgba values. I did not use the founder's :3000.

Frames checked at 1440 × 1000 with the column canvas at 646 × 453:
- p 0: a quiet grey tape with green rises, rising a little to the right, low in the column.
- p 0.45–0.55: sticks lift off and fly.
- p 0.65–0.75: the three bars grow from their left edges, the shortest first.
- p 0.9: three crisp white striped bars.

The tab was closed and the viewport reset. Nothing was started; listening afterwards: ControlCenter :7000, rapportd, figma_agent :44950, node :3000 (the founder's, untouched), docker :5432 (untouched). This is the same set as before the lane.

## Element count of the closing section

The static render (scroll tree, EN) with the placeholder prices form has **67 elements**. 60 are the closing's own:
- section;
- noscript;
- stage and grid;
- words block;
- the h2 and its 44 spans (45 elements): the sr-only span, the lit wrapper, 7 word groups and 35 letters;
- door group, door, waitlist p, link and arrow;
- form wrapper;
- mark column, canvas box, canvas, and the no-script drawing (text while JavaScript runs).

The real `<PricesSubscribe>` (unchanged) adds about 14 in place of the placeholder's 7, so the live section is about **74 elements**. The e2e test asserts < 200. The mark itself is ONE canvas, not 144 nodes.

## Commands and verbatim results

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts
 Test Files  30 passed (30)
      Tests  577 passed | 1 skipped (578)

$ pnpm lint:copy
  lint:copy: clean — 1499 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending

$ pnpm lint:fmt
  lint:fmt: clean — 1454 files
  (the first run flagged `.toFixed(` in mixInk; replaced by Math.round(x * 1000) / 1000, then clean)

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint components/landing/closing.tsx components/landing/closing-scene.tsx components/landing/closing-mark.tsx components/landing/use-track-progress.ts lib/landing/mark-geometry.ts tests/unit/landing/closing.test.ts tests/unit/landing/mark-geometry.test.ts tests/unit/landing/who-for.test.ts "app/[locale]/page.tsx"
(no output) exit=0

$ NODE_OPTIONS=--max-old-space-size=2048 npx eslint --no-ignore e2e/journeys/landing.spec.ts
(no output) exit=0

$ node <ts.transpileModule, reportDiagnostics> e2e/journeys/landing.spec.ts
syntax diagnostics: 0 output bytes: 103356   exit=0
```

Before this lane the set was 28 files with 529 passed and 1 skipped. It is now 30 files: +22 mark-geometry tests and +26 closing tests.

## Open (for the orchestrator's captures / the founder's line)

- **The Turkish h2 may be tight at md.** "Kullanmayacağınız" is 17 letters in the 1fr column. `closingTitleSize` must equal `whoTitleSize`, whose cap is computed against 100vw, not the column. Check the 768 capture. If it overflows, a column cap would break that equality.
- **The field sticks are thin.** They are about 2 px at 1440 (half the tape's pitch). If the founder wants a bolder tape, `FIELD_FILL` is one constant.
- **The finished bars are striped.** There is a 2 px gap between sticks, as the brief asked. If he wants solid bars at rest, the gap can close at p = 1.
- **The finished mark holds only briefly.** It holds for the last 15 % of the track (about 160 px of scroll at 900 tall) before the stage releases and scrolls away with the page.
- **The breathing loop runs continuously in the field.** While the closing is on screen with p < 0.30, rAF runs (144 rects a frame). The performance probe should see it.
- **Phones flash the scroll tree before hydration.** As with the hero and how, a phone gets the scroll tree's markup until hydration swaps in the static tree.
