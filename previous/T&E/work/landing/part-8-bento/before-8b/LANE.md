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
