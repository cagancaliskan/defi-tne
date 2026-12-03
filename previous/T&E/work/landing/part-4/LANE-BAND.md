# LANE-BAND (L4-BAND) — the old prices band is retired

Repo: /Users/cagancaliskan/Desktop/T&E/exchangeof-ai. Rollback copies of every file touched: /Users/cagancaliskan/Desktop/T&E/work/landing/part-4/before/ (rsync -R; docs/ownership.json and components/ui/marquee-utils/use-media-query.ts were copied as a precaution and are unchanged). Nothing was restored.

## One thing to read first: a deviation from the brief, on purpose

The brief says the beacon's "band" (the hero's bento) "on every width happens only after the first scroll". With the attribute simply moved, that is false in the scroll tree. The bento grid is `absolute inset-0` inside the sticky `h-svh` stage, so it is on screen at the first frame (opacity 0, `inert`, `aria-hidden`, behind the words). An IntersectionObserver ignores opacity and `inert`, so it would fire `band` with `view` on every visit and band reach would read 100 percent. The existing spec (hero first-scroll test) already asserts the grid is `inert` at the top and not inert at the end of the track.

So, besides moving the target, components/landing/beacon.tsx now also waits for `inert` to go. It keeps a `half` flag from the IntersectionObserver (latest entry wins) and a MutationObserver on the one attribute `inert`; it posts `band` once, when `half && !band.hasAttribute('inert')`. The static tree (reduced motion) has no `inert`, so there it posts as soon as half the grid is on screen, which is below the first screen. `band` and `[data-landing-band]` are unchanged, and the wire contract is unchanged. If you want the literal move without the guard, restore components/landing/beacon.tsx from before/ and replace its header comment; the spec's (a) test and tests/unit/landing/beacon.test.ts would then need the same reversal.

## Files changed

- app/[locale]/page.tsx. Removed `<PublishedBand/>`, its import, `publishedSeries()` (the hero caption and `hero.latest` come from the frozen sample, so `series` was the band's alone), `latestAsOf`, `publishedTableLabels`, `labels`, `latest`, `l('bandLabel')`, and the then-unused `clock` import. Header comment: "Six sections", the `published` line gone, a "THE PUBLISHED BAND IS RETIRED (17 Oct 2026, part 4)" paragraph, `force-dynamic because it reads the session`. Render order: hero, how, who, never, questions, closing.
- components/landing/hero-scene.tsx. `data-landing-band=""` added on BOTH bento grids (the static tree's `<div className={GRID} data-landing-tiles="">` and the scroll tree's `absolute inset-0` grid). Only one of the two is ever in the DOM (the reduced-motion early return), so querySelector finds exactly one; the header comment says so and says the first in DOM order, the static tree's, would win if both were drawn.
- components/landing/beacon.tsx. Header comment rewritten (the "band" is the hero's bento, half on screen and shown; the stale reference to components/landing/hero.tsx is gone); the inert guard above.
- lib/landing/contract.ts. Comment only: `BEACON_EVENTS` doc no longer says "published-prices band".
- app/globals.css. Removed the comment block, `--animate-marquee-x|y` and both `@keyframes marquee-*`.
- e2e/journeys/landing.spec.ts. See below.
- tests/unit/charts/prices-page.test.ts. Removed `describe('the front door draws the same rows')` (the only HomePage case), the `HomePage` import, and updated the header comment and the `rich` mock comment. The /series cases are untouched.
- tests/unit/landing/beacon.test.ts. NEW (5 tests, allowed run set): view once with the contract body; scroll-tree case (half on screen but inert posts nothing, lifting `inert` posts one, never twice); static-tree case (under half nothing, at half one); latest answer wins; no target means only the view.
- docs/ui-rules.md. C4 named-deviation row struck (`~~…~~ **(retired 17 Oct 2026, part 4: the band is gone; the hero's bento shows the published index; the file is deleted)**`, the C4 text struck, "Struck, not removed" cell); the install record struck in the stacking-cards form (title struck, text kept struck, what was deleted and what stayed); new `### Round 4 · landing part 4 records (17 Oct 2026, lane L4-BAND; the prices band retired)` before `## 6 · Type` (what went, what stayed, where the beacon target lives and why the inert wait, the spec).
- docs/ownership.json. UNCHANGED: it holds only globs (`components/ui/**`, `components/landing/**`), no row names a deleted file (grep of `published-band|band-marquee|marquee|use-in-view` returned nothing).

## Files deleted

- components/landing/published-band.tsx
- components/landing/band-marquee.tsx
- components/ui/marquee.tsx (imported only by band-marquee.tsx)
- components/ui/marquee-utils/use-in-view.ts (imported only by marquee.tsx and band-marquee.tsx)

## What stayed, and why

- components/ui/marquee-utils/use-media-query.ts STAYS. `useMediaQuery` is imported by components/landing/hero-scene.tsx (line 71) and components/landing/how-scene.tsx (line 59), and tests/unit/landing/hero-scene.test.ts and how-scene.test.ts `vi.mock` it by that path. Moving it was out of scope; the folder keeps the name `marquee-utils`.
- tests/perimeter/landing-truth.test.ts:261 contains the string `import { Marquee } from '@/components/ui/marquee'` as a fixture for `motionImports` (an inline string, not an import). Left alone.
- components/auth/lead-form.tsx:11 says "brand marquee" in a comment about another catalog candidate. Left alone.
- Message keys left in place (no orphan-key test exists: grep of tests/unit/messages, tests/perimeter, scripts for orphan/unused/unreferenced found only unrelated hits; tests/perimeter/inv-24-message-keys.test.ts checks only the opposite direction, a used key must exist). `landing.published`, `publishedEmpty`, `bandLabel` and `seeAllPrices` now have no reader (a later part may use them for the footer). `landing.howBuilt` is used by app/[locale]/series/page.tsx:81; `colName`, `colValue`, `colAsOf`, `colState` by components/index/published-table.tsx (Prices; also asserted in prices-page.test.ts:144) and `colState` by who-frames/providers.tsx. No key changed, so `pnpm merge-messages` was not run.

## e2e/journeys/landing.spec.ts

- `SECTIONS` = hero, how, who, never, questions, closing; test title "six sections in order"; header comment and DOM contract updated (band lines out; `[data-landing-band]` now the bento grid; `a[data-landing-link]` = signup, how, fees, provider, waitlist; "(b) retired").
- "(a) beacon" REWRITTEN: view post kept; at the top `[data-landing-band]` is one element, carries `data-landing-tiles`, is `inert`, and after 1 s no `band` was posted; then it scrolls to the end of the hero's track (same expression as the first-scroll test's `travelTo('end')`) and expects the `band` post `{event:'band', locale}`, the grid no longer `inert`, no query on any beacon URL, one view, at most one band. (`scrollIntoViewIfNeeded` alone would do nothing: the grid is already in the viewport.)
- DELETED: "(b) the band runs when seen…", "(b) every item is ONE link…" (with its published-heading line), "(b) the band is a still hand-scroll box…" (reduced-motion describe; its divider comment now just "reduced motion").
- (e) at 390: now "the one filled button is on the first screen"; the band-height half deleted.
- (c) kept, two changes forced by the band's removal. The EN/TR number-strings test read `a[data-landing-series]`, which no longer exists; `bandNumbers` became `landingNumbers`, reading every `[data-landing-data]` block in `main[data-landing]`, keyed by its tile or section and its place (`index#0`, `ticket#0`, `how#2` …); same equality assertions, so it now covers every figure on the page. The "a number is never in a sentence" test: `OK` drops `section[data-landing-section="published"] h2`.
- (g) doors test, forced change: it required `main a[data-landing-link="prices"]` and `"method"`, both of which only the band supplied (the header uses `data-landing-nav-link`, outside `<main>`). Prices is now `header a[data-landing-nav-link="prices"]` (count 1, href `/<locale>/series`); the method is `footer a[href$="/method"]` (at least one, each href `/<locale>/method`); the fees, provider and waitlist assertions are untouched.
- Not run (Playwright is off limits here); the orchestrator's browser pass should cover (a), (c), (g).

## Greps run (repo-wide, excluding node_modules and .next)

- `marquee` (case-insensitive) over components app lib tests e2e scripts hooks i18n domain adapters content messages and root *.ts|*.mjs|*.json, then docs. Remaining hits: only use-media-query's path (hero-scene, how-scene, the two unit-test mocks), the landing-truth fixture string, the lead-form comment, the page.tsx retirement comment, the spec's retirement comments, and docs/ui-rules.md (struck rows and the new records).
- `use-in-view|useInView`: only marquee.tsx, band-marquee.tsx (deleted) and docs.
- `PublishedBand|BandMarquee|published-band|band-marquee|data-landing-series|landing:band|animate-marquee|@keyframes marquee`: none outside docs/ui-rules.md and the page.tsx comment.
- `bandLabel|seeAllPrices|howBuilt|publishedEmpty|colName|colValue|colAsOf` and `landing.(published|bandLabel|seeAllPrices|publishedEmpty)` and `'landing', '<key>'` in e2e/tests: see "Message keys" above.
- `data-landing-link` with prices/method, `data-landing-nav-link`, `data-landing-tiles`, `data-landing-band` (exact attribute; `data-landing-band-figure` and `-frame` are different attributes and unaffected), `landing-section="published"`: used to find the (g) fallout and to confirm hero-scene.test.ts's regexes still hold.
- `published-band|band-marquee|marquee|use-in-view` in docs/ownership.json: none.

## Commands and verbatim results

`NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts`

     Test Files  28 passed (28)
          Tests  527 passed | 1 skipped (528)
       Duration  4.01s

(The first run, before the new beacon test, was 27 files, 522 passed, 1 skipped. The new test alone after a final tidy: `Test Files 1 passed (1)`, `Tests 5 passed (5)`.)

`pnpm lint:copy`  ->  `lint:copy: clean — 1497 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending`
`pnpm lint:fmt`   ->  `lint:fmt: clean — 1452 files`
`npx eslint app/[locale]/page.tsx components/landing/beacon.tsx components/landing/hero-scene.tsx lib/landing/contract.ts tests/unit/charts/prices-page.test.ts tests/unit/landing/beacon.test.ts`  ->  exit 0, no output
`npx eslint --no-ignore e2e/journeys/landing.spec.ts`  ->  exit 0, no output
Syntax checks, `node -e` with `typescript.transpileModule` (reportDiagnostics): landing.spec.ts `diagnostics: 0`; prices-page.test.ts `prices-page diagnostics 0`.

NOT run, per the standing rules: typecheck, `pnpm build`, Playwright, the full vitest suite, `pnpm merge-messages` (no key changed). tests/unit/charts/prices-page.test.ts was not run: it fails to import under the unit config for the pre-existing lib/db/urls DATABASE_URL reason, which I did not touch; I only edited its assertions (syntax and eslint checked).
Typecheck is for the orchestrator. The only typed risks I see are in beacon.tsx (`entries[entries.length - 1]` is guarded with `!!latest`) and the new test's stubs.

## Processes

I started no server, watcher or background process. `lsof -nP -iTCP -sTCP:LISTEN` at the end: ControlCenter :7000, rapportd :61974, figma agent :44950, docker (postgres) :5432, node :3000 (the orchestrator's dev server, untouched).
