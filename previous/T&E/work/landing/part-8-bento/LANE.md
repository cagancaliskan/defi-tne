# Lane L8-BENTO: landing part 8, the second screen as two tiles (18 Oct 2026)

The founder, shown the screen after the hero: "what's this screen for, maybe we can change it because we already explain all those on our landing page later on". He chose "index + what changes hands" and added: "we target from all providers like openai, anthropic, elevenlabs and etc. all".

What was built: the bento is now two cells. The INDEX cell is where the chart lands; its inside is unchanged. The PROVIDERS tile names six providers in type. The transfer, quotes, consent and audiences tiles are retired and their files deleted. The first-scroll mechanism is unchanged: the hook's code and the `.landing-hero` rules are untouched.

Rollback copies are in `work/landing/part-8-bento/before/`, taken with `rsync -R --ignore-existing`. `messages/{en,tr}/landing.json` were already there from the copy lane. I did not edit them, and the copies there predate the `tiles.providers.*` keys.

## Files

**Added**
- `components/landing/hero-tiles/providers.tsx`: `ProvidersTile` plus `PROVIDERS = ['openai','anthropic','azure','bedrock','vertex','elevenlabs']`. It is an async server component and follows the idiom of the retired `audiences.tsx`: `TILE_ROOT`, `data-landing-tile="providers"`, `data-layout`.
  - Content, in order:
    - the label `tiles.providers.title` (`text-footnote text-muted-foreground`)
    - the line `tiles.providers.line` (`text-body text-muted-foreground max-w-[30ch]`)
    - one `<ul>` of six `<li data-landing-provider=<key>>`, `text-title font-medium`
    - `tiles.providers.more` (`text-body` muted)
  - `square` layout (from `md`): one name per line at the cell's foot (`mt-auto`), plus `@sm:text-display`.
  - `portrait` layout (the phone): the names flow in rows (`flex flex-wrap gap-x-4 gap-y-1`, `whitespace-nowrap`).
  - Not on the tile: no logo, link, "Sample", `[data-landing-data]` or digit.

**Deleted**
- `components/landing/hero-tiles/audiences.tsx`
- `components/landing/hero-tiles/consent.tsx`
- `components/landing/hero-tiles/ticket.tsx`
- `components/landing/hero-tiles/quotes.tsx`

**Changed**
- `components/landing/hero-scene.tsx`
  - `TILE_SLUGS = ['index','providers']`; `HeroTile.narrow` is now `ReactNode` (never null).
  - `GRID = 'grid h-svh w-full grid-cols-8 grid-rows-[minmax(0,1fr)_auto] gap-4 p-4 md:grid-rows-1'`. `STATIC_GRID` is unchanged (`auto-rows-min`).
  - One `PLACE` for both trees: index `col-span-8 md:col-span-5`, providers `col-span-8 md:col-span-3`. `STATIC_PLACE` is gone.
  - `STAGGER = { providers: 1 }`.
  - `NO_SCRIPT` loses its spacer, room-layer and `grid-row` rules.
  - The short-window spacer element is removed.
  - `data-landing-band` is still on both trees' grids.
  - The header is rewritten: the tiles, where the chart lands with the arithmetic, the short window retired, and the static bento.
- `components/landing/use-scroll-progress.ts`: comments only. The short window is marked retired, and the providers tile is whole at e = 0.86. The code is byte for byte the same.
- `components/landing/hero-tiles/sample-data.ts`: header comment, plus a one-line note on `sampleQuotes` (now unread on the page; kept).
- `components/landing/hero-tiles/sample-label.tsx`: comment only (the providers tile carries no "Sample").
- `app/[locale]/page.tsx`: the four tile imports become `ProvidersTile`. The tiles list is `[{ slug: 'providers', wide: <ProvidersTile layout="square"/>, narrow: <ProvidersTile layout="portrait"/> }]`. Header comments updated.
- `app/globals.css`
  - The `@media (min-width: 48rem) and (max-height: 699.98px)` short-window block is deleted and replaced by a four-line retirement comment.
  - The `.landing-hero-tile` comment now says `--i` 0…1, providers whole at 0.86. The rule itself is unchanged.
- `tests/unit/landing/hero-tiles.test.ts`: rewritten for the index tile (unchanged) and the providers tile. Cases:
  - the six names in order from the JSON, EN and TR, identical strings
  - title, line and more, in that order
  - no digit, link, logo, "Sample" or `data-landing-data`
  - the square and portrait classes
  - the shared contract
  - the `tiles` key list
- `tests/unit/landing/hero-scene.test.ts`: updated cases:
  - two cells, index first, in both trees
  - the retired slugs are absent
  - the grid classes
  - `data-landing-band` on both grids
  - no spacer
  - the stagger: index 0, providers 1
  - the no-JS rule without its short-window parts
  - the new arithmetic: 1440×900, 390×844, 1000×540, 1280×700, 844×390
  - no short-window block in the CSS; the stagger rule unchanged
- `e2e/journeys/landing.spec.ts`
  - Contract header updated: two cells, `[data-landing-provider]`; the spacer and `[data-landing-provider-role]` lines are removed; a part 8 summary is added.
  - Local `PROVIDERS` constant.
  - First-scroll test: two tiles `['index','providers']`, the caption words, the providers' words and names from the messages, no img/svg/link/data in the tile, the retired tiles absent, opacities `[0,0]`. Its mechanism checks are unchanged: the chart within 4 px of the slot, the slot inside the index tile, every tile whole and on screen, reversible.
  - Static hero: 2 tiles in one band.
  - 1000×540 test re-targeted: no spacer; travel 90svh; the stage and grid are the screen's height; at the end, the chart in its slot, slot ≥ 180 px, one band, both tiles whole on screen, nothing clipped.
  - (f) and (h) are unchanged.
- `docs/ui-rules.md` §5
  - The four tiles are struck in the part 1c record, and the part 1e five-cell bullet is marked retired.
  - Part 3b's board reference notes the deleted file.
  - Part 7 ranks 7, 11 and 13 and "Left open" are annotated.
  - New section: "### Round 4 · landing part 8 records (18 Oct 2026, lane L8-BENTO; the second screen: two tiles)".

## The arithmetic

Worked from the classes. The caption is taken as 110 px, the padding is `p-6` from `md` (`p-5` below), and the slot is the largest box of the band's aspect at the foot of the index cell's free area. The hook measures the real boxes.

| Window | Index cell | Free area | Band | Chart lands as | `--ms` | Providers |
|---|---|---|---|---|---|---|
| 1440×900 | 874×868 (part 1c: 1052×579) | 826×694 | 1440×558 at y 342 | 826×320 at (40, 540) | 0.574 (was 0.697) | cell 518 wide; ~366 px tall |
| 1440×810 | 874×778 | 826×604 | 1440×502 | 826×288 | — | — |
| 1280×700 | 774×668 | — | 1280×434 | 726×246 | — | cell 458 wide (display size), ~366 of 668 px |
| 1000×540 | 599×508 | 551×334 | 1000×380 | 551×209 (≥ 180) | — | cell 353×508, needs ~342 |
| 390×844 | 358×544 | 318×378 | 390×422 | 318×344 (same as part 1g) | 0.815 | tile ~252 px (names flowing) |
| 844×390 | — | — | — | slot 184 tall | — | 358 px for its 342 (16 spare) |

- **Providers height** (from `md`, title size): padding 48 + label 18 + line 48 + list 200 (pt-6 + 6×26 + 5×4) + "and others" 28 = **342 px**. At display size it is **366 px**.
- **1440×900, measured differently from before:** the index cell is larger in area (759k vs 609k px²) but narrower, so the chart's slot is 82% of its old width.
- **390×844:** if the names were one per line (~334 px), the slot would shrink to 274×296.
- **Grid choice:** the 8-column idiom gives the index 874 px at 1440; `1.6fr` would give 857.
- **Short window:** two tiles fit one screen at 1000×540 and 1280×700, so the two-band block, the spacer and their no-JS rules are deleted. From `md`, the floor is a window about 374 px tall.
- **Stagger:** the providers tile (`--i` 1) is whole at e = 0.86, which is 507 px of the 810 px travel at 1440×900. The chart lands at 1.
- **Static bento at 1440×900:** one band of about 366 px (398 with gutters; it was 628).

## Commands (verbatim results)

```
NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts
 Test Files  29 passed (29)
      Tests  573 passed | 1 skipped (574)

pnpm lint:copy
  lint:copy: clean — 1493 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending

pnpm lint:fmt
  lint:fmt: clean — 1448 files

npx eslint components/landing/hero-scene.tsx components/landing/use-scroll-progress.ts components/landing/hero-tiles/providers.tsx components/landing/hero-tiles/sample-data.ts components/landing/hero-tiles/sample-label.tsx "app/[locale]/page.tsx" tests/unit/landing/hero-scene.test.ts tests/unit/landing/hero-tiles.test.ts
eslint changed files exit=0

npx eslint --no-ignore e2e/journeys/landing.spec.ts
eslint spec exit=0

syntax transpile (ts.transpileModule) — landing.spec.ts, providers.tsx, hero-scene.tsx, page.tsx, hero-scene.test.ts, hero-tiles.test.ts: diagnostics 0 each
```

Earlier single-file runs: hero-tiles.test.ts 40 passed, hero-scene.test.ts 42 passed.

Not run, by the brief: typecheck, `pnpm build`, Playwright and the full suite. No server was started and none was touched; :3000 was left alone. I took no captures.

## Deviations and things the orchestrator should know

1. **The glide's direction at 1440×900 changes. Pending the founder's look.**
   - Part 1e's mechanism puts the slot at the foot of the index cell's free area, and a one-row bento makes that cell a screen tall.
   - So the chart now settles toward its own foot (its bottom edge ends 40 px above the band's, `--my` +198) instead of rising 160 px.
   - The spec's "keep the index cell's box at least as large as today's" holds in area and height, not width: the slot is 826 wide, against 1004.
   - Two reversible ways back to the rise, neither taken:
     - index `md:col-span-6` + providers `md:col-span-2`: slot 1004×389 again, but the providers cell is 340 px at 1440 and 172 px at 768, where "Google Vertex AI" breaks;
     - the area's `items-end` changed to `items-start`: this changes the index cell's inside and leaves the space under the chart empty.
2. **On the phone the names flow in rows** instead of one per line. It is still one `<ul>` of six `<li>` at `text-title`. This keeps the phone's slot at 318×344.
3. **The 8-column idiom** was used (index 5, providers 3), not `minmax(0,1.6fr)_minmax(280px,1fr)`.
4. **Stagger: providers `--i` 1**, not 3. The bento is complete at e 0.86, and the chart's landing finishes the track. The CSS rule is unchanged.
5. **`use-scroll-progress.ts` comments edited.** Two comment passes, no code changed.
6. **Copy left as is (the JSON is the copy lane's):**
   - `landing.tiles.{consent.title, consent.line, ticket.title}` are now unread.
   - `quotes.title` is read only by a who-frames test's negative check.
   - The tiles-words unit test now lists every `tiles` leaf, these four included.
7. **`[data-landing-provider-role]` has no element left.** It lived only on the consent tile, so I removed it from the spec contract. The how and who letters keep the role through their own attributes.
8. **Stale history comments left in files outside the lane:**
   - `components/landing/who-frames/teams.tsx` and `who-frames/providers.tsx`
   - `components/landing/how-frames/consent.tsx`
   - `tests/unit/landing/who-frames.test.ts` (e.g. "the board appears once, in the bento", which is now nowhere)
   These are recorded under "Left open" in the part 8 records.
9. **Very short `md` windows:** under about 374 px tall the providers tile would cut its foot. A landscape phone at 844×390 is about 16 px clear.
10. **Catalog searched before hand-writing** (`mcp__plugin_21st_21st__search`, two queries). Nothing fits:
    - #12815, #21466 and #21465 are logo grids, and the claims rule forbids logos;
    - #35508 is one brand's footer;
    - #8320, #27082, #18898, #622, #38308, #26901, #6541 and #26904 are whole bento grids;
    - #9658 and #10457 are a chart card and a tabbed card.
    The ids are recorded in providers.tsx and in docs/ui-rules.md. No 21st AI was used.

## Part 8b

Lane L8B-BAND, 18 Oct 2026, working from the orchestrator's capture (shots/end-*.png). The capture showed the geometry right and the composition wrong. At 1440 × 900 the screen-tall index cell was 874 × 868, and its width-bound 826 × 320 slot sat at the cell's foot with 374 px of dead air under the caption. The providers tile had about 500 px of nothing between its label and its names. The founder has rejected this twice: "too bad whitespace usage" (part 2b) and "it looks like you randomly placed assets" (5d).

What was built: from `md` the bento is a content-sized band, centred in the stage. The chart area takes the band's aspect, so the chart fills the index cell under its caption with only the gap-4 between them. On the phone the names stand in two columns at the headline role.

Rollback copies of every file this lane changed are in `work/landing/part-8-bento/before-8b/` (taken with `rsync -R --ignore-existing`; LANE.md with `cp -n`). Part 8's `before/` was not touched.

### Files changed

- `components/landing/hero-scene.tsx`
  - `GRID = 'grid h-svh w-full grid-cols-8 grid-rows-[minmax(0,1fr)_auto] gap-4 p-4 md:grid-rows-[auto] md:content-center'`. The grid element stays `h-svh absolute inset-0 z-0`.
  - New `INDEX_CAP = 'md:max-h-[calc(100svh-2rem)]'`, on the scroll tree's index cell only (`landing-hero-tile ${INDEX_CAP}`).
  - New `AREA = 'mt-auto flex min-h-0 w-full flex-1 items-end md:flex-initial md:aspect-(--band-aspect)'`. The custom-property form was chosen and is pinned in the unit test.
  - The slot div, the static tree (`STATIC_GRID`, the caption-only index cell) and `NO_SCRIPT` are unchanged.
  - Header comments:
    - "THE TILES ARE TWO": one band, centred.
    - "WHERE THE CHART LANDS": rewritten with the 8b arithmetic, the capture and the founder's two lines.
    - "THE SHORT WINDOW": adds the cap that a phone on its side meets.
    - The `GRID` doc comment.
- `components/landing/use-scroll-progress.ts`
  - One line in `measure()`, right after `b` is read and checked, before `room.getBoundingClientRect()`:
    `root.style.setProperty('--band-aspect', String(Math.round((b.width / b.height) * 10000) / 10000))`
  - Comment: "THE AREA'S SHAPE" under THE CHART'S MOVE.
  - Nothing else in the code changed, and nothing new is exported.
- `components/landing/hero-tiles/providers.tsx`
  - `portrait`: `<ul>` is `m-0 mt-auto list-none p-0 pt-6 grid grid-cols-2 gap-x-4 gap-y-1`, each `<li>` is `text-headline font-medium whitespace-nowrap`.
  - `square` is byte-identical in its output.
  - `flow` was renamed to `phone`.
  - LAYOUT paragraph rewritten, and the 8b catalog search recorded.
- `tests/unit/landing/hero-scene.test.ts`
  - Header updated.
  - The GRID pin.
  - A new case: the cap and the area classes in the scroll tree, the slot unchanged, no cap on the providers cell.
  - The static tree: no area, no `band-aspect`, no `max-h`.
  - `estimate()` rewritten for 8b, with `PROVIDERS_TITLE` 342, `PROVIDERS_DISPLAY` 366 and `PROVIDERS_PHONE` 238.
  - Cases: 1440 × 900, 1000 × 540, 1280 × 700 with 768 × 1024, 844 × 390 (the cap), 390 × 844, the floors, and centring in six windows.
  - A source-order check that the hook writes `--band-aspect` after the band check and before the area is measured, that the scene reads it, and that the CSS does not.
  - The stagger case is unchanged.
- `tests/unit/landing/hero-tiles.test.ts`: the portrait case is now two columns at headline, in order, and no `flex-wrap`. The square case is unchanged. Header note added.
- `e2e/journeys/landing.spec.ts`
  - Contract summary: a part 8b line.
  - First-scroll test (i), after "every tile whole":
    - asserts vw ≥ 768;
    - the cells share their top and bottom (≤ 1 px);
    - the band is centred in the stage (|above − below| ≤ 1);
    - the slot's top is the caption's bottom + 16 (± 2).
  - 1000 × 540 test:
    - title and comment re-worded;
    - "the grid is the screen's height (the band is centred inside it)" is kept;
    - adds the centring (≤ 1), `end.at.index.top` 78 ± 2, and no air beyond 16 (± 2);
    - slot ≥ 180 is kept.
- `docs/ui-rules.md` §5, part 8 records:
  - three bold annotations on the grid, arithmetic and pending bullets;
  - a new "Part 8b (18 Oct 2026, lane L8B-BAND; the orchestrator's capture)" paragraph covering the capture, the founder's words, the change, `--band-aspect`, the cap, the phone's columns, the catalog search, the arithmetic table, the glide's new reading and the tests.

### The arithmetic (exact, from the classes; caption 110, `p-6` from md)

| Window | Index cell | Band (aspect) | Area | Providers | Row; cells at y | Slot | Move |
|---|---|---|---|---|---|---|---|
| 1440 × 900 | 874 × 494.08 | 1440 × 558 (2.5806) | 826 × 320.075 | 366 (518 wide, display) | 494.08; 202.96 … 697.04 | 826 × 320.075 at (40, 352.96) | `--mx` 40, `--my` 10.96, `--ms` 0.574; the foot rises 226.96 |
| 1280 × 700 | 774 × 420.16 | 1280 × 434 (2.9493) | 726 × 246.16 | 366 (458 wide) | 420.16; 139.92 | 726 × 246.16 at (40, 289.92) | `--my` 23.92 |
| 1000 × 540 | 599 × 383.38 | 1000 × 380 (2.6316) | 551 × 209.38 | 342 (353 wide, title) | 383.38; 78.31 … 461.69 | 551 × 209.38 at (40, 228.31) | `--my` 68.31, `--ms` 0.551 |
| 768 × 1024 | 454 × 509.63 | 768 × 634.88 (1.2097) | 406 × 335.63 | 342 (266 wide) | 509.63; 257.19 | 406 × 335.63 | — |
| 844 × 390 | 501.5 × 358 (cap; natural 378.18) | 844 × 380 (2.2211) | 453.5 × 184 | 342 | 358; 16 | 408.67 × 184, height-bound | — |
| 390 × 844 | 358 × 558 | 390 × 422 (0.9242) | 318 × 392 | 238 (two columns) | — | 318 × 344.09 | `--ms` 0.815 |

### Commands (verbatim results)

```
NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/hero-scene.test.ts tests/unit/landing/hero-tiles.test.ts
 Test Files  2 passed (2)
      Tests  88 passed (88)

NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts
 Test Files  29 passed (29)
      Tests  579 passed | 1 skipped (580)

pnpm lint:copy
  lint:copy: clean — 1493 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending

pnpm lint:fmt
  lint:fmt: clean — 1448 files

npx eslint components/landing/hero-scene.tsx components/landing/use-scroll-progress.ts components/landing/hero-tiles/providers.tsx tests/unit/landing/hero-scene.test.ts tests/unit/landing/hero-tiles.test.ts
eslint changed files exit=0

npx eslint --no-ignore e2e/journeys/landing.spec.ts
eslint spec exit=0

syntax transpile (ts.transpileModule) — landing.spec.ts, hero-scene.tsx, use-scroll-progress.ts, providers.tsx, hero-scene.test.ts, hero-tiles.test.ts: diagnostics 0 each

tailwindcss 4.3.3 compile() on the new candidates (no server, no build):
  .md\:aspect-\(--band-aspect\) { aspect-ratio: var(--band-aspect) }   .md\:max-h-\[calc\(100svh-2rem\)\] { max-height: calc(100svh - 2rem) }
  .md\:flex-initial { flex: 0 auto }   .md\:grid-rows-\[auto\] { grid-template-rows: auto }   .md\:content-center { align-content: center }   (all inside @media (width >= 48rem))
```

The hook's source-order check was negative-controlled. With the write moved after `room.getBoundingClientRect()`, the check reads false.

Not run, by the brief: typecheck, `pnpm build`, Playwright and the full suite. No server was started and none was touched; :3000 was left alone. I took no captures.

### Deviations and things the orchestrator should know

1. **The glide at 1440 × 900 reads differently again. Pending the founder's look**, as part 8's deviation 1 was.
   - The chart's top edge holds: it lands 11 px under the band's top (342).
   - Its foot rises 227 px (900 → 673), at scale 0.574.
   - Part 8 had it settle toward its own foot (`--my` 198); part 1c's rose 160 px.
2. **Exact figures differ from the brief's rounded ones.** The tests pin the exact values.
   - 1000 × 540: the cell is 383.38, not 383, so the cells' top is 78.31 (not 78.5) and `--my` is 68.31 (not 68.5). The e2e's 78 ± 2 holds.
   - 768 × 1024: the band is 634.88, so its aspect is 1.2097 (not 1.2094).
   - 1440 × 900: the area is 320.075, so `--my` is 10.96.
3. **The "hook writes `--band-aspect`" case is a source-order check, not a run.** The pure parts take no element, and vitest runs in `node` with no DOM. The check is negative-controlled (above).
4. **Rollback copies are in a new folder, `before-8b/`, not `before/`.** `before/` holds the state from before part 8, where `providers.tsx` did not exist. Adding 8b-era copies there would mix two rollback points.
5. **The real boxes depend on the caption's height.** The arithmetic and the e2e's "78 ± 2" take the caption as 110 px (four lines, the `max-w-xs` line on two). A taller caption grows the band, and its top moves up by half the difference. The "no air" and centring checks are relative and do not depend on it.
6. **Before the hook's first measure, `--band-aspect` is unset.** The area is then `aspect-ratio: auto` with no content height, which is 0 from md, and the cell is the caption alone. The hook writes the aspect in its first synchronous `measure()` on mount, before the first read.
   - No feedback loop: the band's box does not depend on the bento. The ResizeObserver's next pass writes the same number.
   - Without JavaScript the area is `display:none`, as before.
7. **One stale comment in `app/globals.css` was left alone.** The retired short-window comment still says "the providers tile fills about 342 px of its 508". Since 8b, 1000 × 540 gives a 383 px band. The brief said nothing in that file changes; the fix is one comment line.
8. **The first-scroll e2e asserts its precondition outright** (vw ≥ 768; the describe sets 1440 × 810) rather than branching on width.
9. **`flow` was renamed to `phone`** in `providers.tsx`, since the names no longer flow. The square output is unchanged.
10. **The catalog was searched before hand-writing** (`mcp__plugin_21st_21st__search`, two queries). Nothing fits:
    - "two column list of company names text only no logos inside a card":
      - #21466, #12815, #7496 and #29329 draw logos;
      - #5737, #7303, #1775, #28132, #4759 and #1108 are whole cards with their own borders, images, prices or motion.
    - "bento row vertically centered content height two cells chart card": #9205, #1197, #37507, #9206, #9594, #622, #18898, #17354, #13814 and #10457 are whole grids or cards.

    The ids are recorded in `providers.tsx` and in `docs/ui-rules.md`. No 21st AI was used.

## Orchestrator pass (18 Oct 2026, after the checker's PASS WITH NOTES)

- Captured part 8's first cut (shots/8-end-*.png): right by arithmetic, wrong by air — 374 px between the caption and the chart at 1440 × 900. Briefed and ran part 8b (the centred, content-sized band). Captured 8b (shots/8b-end-*.png, 8b-mid-1440 at e 0.84, 8b-static reduced): the cells at y 203 … 697 at 1440 × 900, 78 … 461 in the pane, the phone's slot 318 × 344 — exactly the arithmetic.
- The checker's notes closed by hand: app/globals.css's retired short-window comment (the 383 px band); docs/ui-rules.md part 8 bullets annotated for 8b (the flow → two columns, 252 → 238, the screen-tall wording); the `@sm` threshold wording corrected everywhere — the container query reads the tile's CONTENT box (inside p-6), so the display role starts at a 432 px cell (about a 1211 px window), not 384; `estimate()` now compares `providersWidth − 2 · pad` with 384 (no pinned value moved); the spec's absolute `index.top ≈ 78` loosened from ± 2 to ± 12 (the EN caption wraps its last line by 1.4 px). Not changed: NOTE D (the providers tile's 128 px between its line and its names at 1440 — the names anchored at the foot, level with the chart; left for the founder's eye) and NOTE F (pre-existing: below md and under about 420 px tall the index cell clips; no pinned window).
- The "N" circle at the bottom-left of every dev capture is Next.js's dev-tools indicator, not a landing element (no landing or app component draws a fixed bottom-left control). On the phone it sits over "and others" at the end of the track in dev only.
- Checks: hero-scene + hero-tiles 88 passed; lint:fmt clean; eslint (touched files, the spec with --no-ignore) exit 0; the dev server stopped, `NODE_OPTIONS=--max-old-space-size=3072 pnpm typecheck` exit 0; the server restarted (serverId 5180ad64-e6bd-4814-8a43-ddf0698dd115).
- Perf probe (scripts/landing-perf.ts, perf-8b.json): 497 nodes (part 7: 573), load CPU 88 ms, scroll CPU 161 ms, 162 frames, p95 16.8 ms, 0 frames over 34 ms, heap 13 MB.
- Unrun, by the round's rule: Playwright (landing.spec's first-scroll, static and 1000 × 540 tests), the gate.

## Part 8c (18 Oct 2026, the orchestrator — the founder's three lines)

"the space usage here is terrible. fix it" (the providers tile at his full window) · "you can use maybe their logo too" · "the sapce usage here is also terrible, fix this too" (the teams desk).

- providers.tsx: from md a SIZE container; the names at `PROVIDER_NAME_SIZE = clamp(1.25rem, min(9.4cqw, 14cqh − 17px), 4.5rem)` (the fourth inline clamp, recorded in docs §5 part 8c); each row a mark (a CSS mask of public/brand/providers/<key>.svg on a span in the current ink) and the name; the phone two columns at callout with the marks. Sources: svgl.app (openai_dark, azure, aws_dark) and simpleicons.org (anthropic, googlecloud, elevenlabs); raw files in marks-sources/.
- teams.tsx: no 24 rem floor; the title at title, the ticket row at display, `<Progress stagger across>` (parts.tsx: a new optional prop; StateWord takes a className).
- Tests updated: hero-tiles (marks, clamp arithmetic), hero-scene (phone 232, the 390 cell 564), who-frames (no floor, display row, across; the no-grid rule scoped outside the <ol>), the spec (marks resolve to this origin, names ≥ 20 px; the desk's one row left to right, the price at the right edge, no floor).
- Captures: shots/8c-end-{1440,1728x975,1000x540,390}.png, shots/8c-desk-{1440,1000,390-tr}.png. At 1440 the names are 44 px (rows 49 tall), at 1728 × 975 50 px, in the pane 29 px; the desk 1280 × 292 / 952 × 276.
- Rollback copies: before-8c/.

## Part 8d (18 Oct 2026, the orchestrator — the founder's fourth line)

"logos and texts are fucking stacked. looking absurdly big. fix this as an UX UI expert" (of 8c's scaled names). providers.tsx: the clamp, the size container and `providerNameSizePx` removed; the names at `text-title @sm:text-display`, the mark `size-[1.2em]`, the `<ul>` `min-h-0 flex-1 auto-rows-fr grid-cols-1 pt-4` so the six rows share the free height evenly (56 px a row at 1440, 60 at 1728 × 975, 37 in the pane). Tests: the clamp cases replaced by the rhythm pins; the mark class 1.2em; the row gap-3. Captures: shots/8d-end-*.png.

## Checker (8d) and the closing pass

- check:part8d (sonnet): PASS WITH NOTES, no functional defect. Verified: the six SVGs (xmllint, no script/image/use/xlink/foreignObject; only internal url(#id) in azure.svg), the CSP covers a same-origin mask fetch, the mask file served 200 as image/svg+xml; the tile's layout by reasoning (a stretched grid item is definite for `h-full`; `flex-1` + `auto-rows-fr` = six equal rows: 56 at 1440, 37.5 in the pane, 33 at 844 × 390); Progress's how output byte-identical (renderToStaticMarkup old vs new); the Tailwind classes compiled; no inline sizes or clamps left.
- Closed from its notes: stale wording in hero-scene.tsx, both unit tests, the spec and the docs (the mark is 1.2em; the phone is callout with marks, 232; "no logo" → "no image element"; the test model at the true 314/338 heights with pt-4 and no gaps); the phone edge it flagged (2 px of slack at 390, overflow at 375): the phone list is `grid-cols-1 @min-[19.5rem]:grid-cols-2` — two columns at 390 (tile 232, chart 318 × 344), one column at 375 (tile 310, chart 266 × 288; shots/8d-end-375-dark-en.png).
- Left as noted, unpinned: the desk's state chip wraps to two lines between 768 and about 840 px (the three tops stay shared); under forced-colors the masks take the canvas colour and vanish (they are aria-hidden; the names remain).
- Checks after the pass: hero-tiles + hero-scene 88 passed; lint:fmt clean; eslint (touched files, the spec) exit 0. The typecheck of the 8d state passed before the pass; the pass changed comments, test constants and one class string.
