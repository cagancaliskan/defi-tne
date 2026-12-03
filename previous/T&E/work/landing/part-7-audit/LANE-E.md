# Lane E (sonnet) · part 7 (the audit of 17 Oct 2026) · the spec, the records, the gates

Rollback copies are in `/Users/cagancaliskan/Desktop/T&E/work/landing/part-7-audit/before/` (`rsync -R --ignore-existing`, taken before the first edit; for rollback only, never restored): `e2e/journeys/landing.spec.ts`, `e2e/journeys/auth.spec.ts`, `e2e/budgets.ts`, `docs/ui-rules.md`, `docs/connect-list.md`, `tests/unit/landing/who-for.test.ts`. I started no server, watcher or background process. No git command was run, no dev server was touched, no `.env` value was printed.

## Files changed

| file | change |
|---|---|
| `e2e/journeys/landing.spec.ts` | 34 → 43 tests, 1391 → 1759 lines. The header contract, every lane's recorded edit (below), nine new tests, one new describe. |
| `e2e/journeys/auth.spec.ts` | 20 → 21 tests: lane D's `?kind=` test. |
| `docs/ui-rules.md` | §5 gains "Round 4 · landing part 7 records (17 Oct 2026, the audit's fifteen)" before "## 6 · Type": an intro, fifteen bullets in rank order (the lanes' record texts merged), a "Left open" bullet and a "Tests" bullet. Three component-table rows (how, who, closing) name the part 7 changes. |
| `tests/unit/landing/who-for.test.ts` | One stale pin (lane C's file), see "Fixed in a build lane's file". |

Not changed, on purpose:
- `e2e/budgets.ts`: lane A's only note was conditional ("if the census counts footer links"). It does not: `measure()` reads `document.querySelector('main')` (scope `main`), and the footer is outside `<main>`. The new hero lede (11 words, was 7) leaves P01's 60-word prose override far from its limit.
- `docs/connect-list.md`, `tests/unit/messages/**`, `messages/{en,tr}/landing.json`: no lane recorded a need. The JSON is merged (`.generated/messages/*.json` is newer than the sources), and EN and TR have the same keys.
- `app/globals.css`: not mine (lane A's). The stale comment edit lane B asked for is under "Left".

## What I applied to `landing.spec.ts`

**Header contract (comments).**
- `data-landing-link` set: signup · signup · provider · waitlist · fees.
- The how contract: 300svh track, the starts 0 / .2 / .4 / .6, the step links and marks.
- The closing's fees line.
- New hooks: `data-footer-lead`, `[data-landing-track-spacer]`, `[data-landing-index-value]`, `[data-landing-provider-role]`, `html[data-hydrated]`.
- (g) and the part 2 description updated.
- A "part 7" paragraph summarising the audit's effect on the spec.

**Lane A.**
- `expectBackdrop`: the band's foot is the foot of the stage's first screen, `min(stage.bottom, stage.top + vh)`. The "rises into the room: the blend" check only when `vh >= 700`.
- "Four sections in order": the first screen's line is `hero.lede`, and `landing.lede` appears once on the page.
- Consent tile: names the provider by its role and not "Azure AI Foundry" (see the reconciliation below).
- The bento labels (rank 13): the caption holds `hero.figure.series` and `hero.figure.line`, and the quotes tile holds `tiles.quotes.title`. Added by me from the record; lane A did not send it.
- New test: the footer's row starts with Sign in and Price index (hrefs, `data-footer-lead`, no text-decoration), and the login page's footer has none.
- New tests: `data-hydrated` on `<html>`, and the production-only failsafe test (JS chunks blocked, the held `.landing-rise` is at opacity 1 within 10 s).
- The static hero: the bento is laid by its content (not a screen tall, two aligned bands, nothing clipped, the index value at `24px`).
- `/ at 390`: the phone header (Sign in at the right gutter, 44 px, more than 40 px from the lockup).
- New describe `/ at 1000 × 540 (the founder's pane)`: no painted pixel under the never line, and the short window (sticky stage taller than the screen, spacer and travel 90svh, chart in its slot, band one whole, no tile clipped).

**Lane B.**
- Track `300svh` (title and `pin.track` is 3).
- The quarter test is now "each step's share": middles .1 / .3 / .5 / .8, plus the thresholds at .19 / .21 / .39 / .41 / .59 / .61.
- New test: the four links, the zero-height inert marks at the middles, click jumps with no focus and no hash, the Tab tour, the door focused from below pinning step four at .8, the door on the stage ground.
- `expectStaticHow`: no `[data-landing-step-link]` and no `[data-landing-how-mark]`.
- `/ at 390` how: focus on the door never scrolls.

**Lane C.**
- The who doors: hrefs with `?kind=`, `signup · signup · provider`, the `landing-door` class on each, no in-page door (`a[href^="#"], a[data-landing-link="how"]` is 0).
- The drawn press is not the primary fill. The primary is read off a probe element, in the choose poll and in the reduced-motion `ends`.
- The fees link: one in `main`, in the closing, `href` `/method#fees`, no `data-slot`, no `data-landing-cta`. A test clicks it and lands on `#fees`.
- The closing: "Not ready to apply?", the fees line, two link names, the shared door class.
- The closing's geometry: the fees line 24 px under the row, centred, one line from md, two at most on a phone.
- The closing at 1000 × 540: the section is at most 540 and the column at most 396.

**Lane D.**
- `auth.spec.ts`: `?kind=personal` opens on "Just me", and company, an unknown value or none opens on "A company".
- `landing.spec.ts`: one test follows the people and teams doors to the sign-up chooser (merged with lane C's, below).

## Reconciled by reading the code

1. **Lane A's consent-tile assertion was a strict-mode violation.** `hero.locator('[data-landing-tile="consent"]')` resolves to two elements: the grid cell (`Cell`) and the tile root inside it (`ConsentTile`) both carry the attribute. `expect(...).not.toContainText` on two elements throws. Used `grid.locator(':scope > [data-landing-tile="consent"]')`, as the existing first-scroll test already does for the tiles. The provider-role locator is scoped the same way.
2. **Lanes C and D both sent the "sign-up doors open the chooser" test and a DOORS table.** One test, one table. The table keeps lane C's literal `?kind=personal|company`, which is a stronger pin than deriving the expectation from `withQuery`, and imports nothing new (lane D's `withQuery` import is not needed). The assertion is lane D's `[data-kind-option="<kind>"] [role="radio"]` `data-state="checked"`, the selector `auth.spec.ts` already uses, rather than `#signup-kind-<kind>` with `toBeChecked`.
3. **Lane B's door-fill check:** I added `await page.mouse.move(2, 2)` before reading the colours. `.landing-how .landing-door:hover` is another colour, and the last click may have left the pointer over the door.
4. **Prose counts:**
   - Who: 29 words (lane C; the brief said 28). Closing: 13 (4 + 9; the brief said 12). How: 29.
   - The spec only holds "at most 30", so nothing changes there, but the records state the real counts.
5. **`expectBackdrop` (lane A, "only if a short md window is ever measured"):** applied anyway. Today nothing calls it below 700 px tall, but the helper is now right if something does.
6. **Lane A's optional failsafe test (its item 8):** applied. It is production-build only (it blocks `/_next/static/chunks/*.js`, and in dev CSS rides the same path). It is the first test to drop if it proves flaky.

## Fixed in a build lane's file (a stale pin)

`tests/unit/landing/who-for.test.ts` (lane C's file) failed 2 tests on the first run.
- **Cause:** lane A's hydration failsafe in `app/globals.css` is a second `@media (prefers-reduced-motion: no-preference)` block. It names `.landing-rise` and `data-landing-who-anim` selectors, and its comment names `.landing-rise`. The test's "nowhere else" and "every who animation rule lives inside the motion block" checks took everything outside the first no-preference block as "outside the motion".
- **Fix:** the checks now take everything outside the who block and the failsafe block, with comments stripped (a comment is not a rule). The failsafe block is located after `@keyframes landing-failsafe`.
- **New pin:** the failsafe is its own no-preference block. It starts `html:not([data-hydrated]) :is(`, lists the who hold selectors, uses `animation: landing-failsafe 0s linear 6s both`, and each target is a selector the who block holds at `opacity: 0`.
- **Intent kept:** reduced motion still hides and moves nothing. Nothing was loosened.

## Commands (verbatim)

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/unit/auth tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts tests/perimeter/inv-09-gates.test.ts tests/perimeter/menu-budget.test.ts
# first run, before the who-for fix
 ❯ tests/unit/landing/who-for.test.ts (29 tests | 2 failed) 86ms
     × the rows and the h2 rise on landing-enter once lit — only under prefers-reduced-motion: no-preference 5ms
     × every who animation rule lives inside the motion block, so reduced motion shows the end state at once 1ms
 AssertionError: nowhere else: expected true to be false // Object.is equality
 AssertionError: expected '@import "tailwindcss";\n/* tw-animate…' not to match /data-landing-who-anim/
 Test Files  1 failed | 47 passed (48)
      Tests  2 failed | 848 passed | 1 skipped (851)

# after the fix (exit 0)
(!) Your Vite config uses features that are unsupported by `configLoader: 'native'` …  (the existing vitest.config.ts notice)
 RUN  v5.0.0 /Users/cagancaliskan/Desktop/T&E/exchangeof-ai
 Test Files  48 passed (48)
      Tests  851 passed | 1 skipped (852)
   Start at  23:42:10
   Duration  5.02s (tests 56%, import 29%, transform 14%, worker 1%)
   (11 JSON "warn" log lines from tests/unit/auth's mocked failures elided)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing/who-for.test.ts   # after the edit
 Test Files  1 passed (1)
      Tests  30 passed (30)

$ pnpm lint:copy
  lint:copy: clean — 1496 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
exit=0
$ pnpm lint:fmt
  lint:fmt: clean — 1451 files
exit=0
$ pnpm lint:tokens
  lint:tokens: clean — 398 files in app, components/app, components/charts, components/figure
exit=0

$ npx eslint <40 files the five lanes touched: hero-scene, use-scroll-progress, index-chart, chart-geometry, the six hero tiles, landing-header, landing-frame, site-footer, app/[locale]/page.tsx, how-scene, use-section-progress, how-steps, the five how frames, door, who-for, the three who frames, closing, signup/page.tsx, signup-form, and the 8 landing unit tests + personal-forms.test.ts + signup-page.test.ts>
eslint exit=0

$ npx eslint --no-ignore e2e/journeys/landing.spec.ts e2e/journeys/auth.spec.ts
/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/e2e/journeys/auth.spec.ts
  163:19  error  Date.now() is banned outside lib/clock.ts — same reason as new Date(). Use clock().iso()  no-restricted-syntax
  206:19  error  (same)
  227:19  error  (same)
  245:19  error  (same)
✖ 4 problems (4 errors, 0 warnings)
# landing.spec.ts: clean. The four auth.spec.ts errors are the file's own four `Date.now().toString(36)` stamps
# (before/e2e/journeys/auth.spec.ts has the same four); e2e/** is in eslint.config.mjs globalIgnores, so the real gate never reads it.

$ node <ts.transpileModule on both specs>
e2e/journeys/landing.spec.ts diagnostics: 0 emitted bytes: 127133
e2e/journeys/auth.spec.ts diagnostics: 0 emitted bytes: 37929
# a scan of both files for duplicate test titles: none (landing 43, auth 21)
```

Extra, not requested (13 passed, 1 failed):

```
$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/components/auth/personal-forms.test.ts tests/unit/lib/contrast.test.ts tests/unit/lib/cn.test.ts tests/perimeter/{ownership,inv-24-message-keys,client-namespaces,no-third-party-browser,loading-states,connect-list,page-census,e2e-route-map,journey-isolation,no-mock-imports,raw-placeholder-labels}.test.ts
 ❯ tests/perimeter/journey-isolation.test.ts (8 tests | 1 failed) 109ms
     × moves the business clock and the parked clocks, restores them, reads back the WALKTHROUGH offsets 88ms
 PostgresError: new row for relation "report_run" violates check constraint "report_expiry_after_generation"
 Test Files  1 failed | 13 passed (14)
      Tests  1 failed | 262 passed (263)
```

**Disclosure.** I added `journey-isolation.test.ts` to that extra batch without checking that it opens a database connection. One of its eight tests runs a transaction on the database in `.env` (its describe is titled "(rolled back)"; it threw inside the transaction, so nothing was committed). I wrote no data, ran no migration and no seed, and touched nothing else in the database. The failure is the database's clock and report row, not the landing: no file I changed reaches `db/seed/walkthrough.ts`. The perimeter suite will hit the same test; the orchestrator should expect that failure there, independent of part 7. The other 13 files are static.

Standing-rule check: no typecheck, build, Playwright (not even `--list`), full vitest or full perimeter suite. `lsof` after the work shows only ControlCenter (:7000), rapportd, the Figma agent (:44950) and the Docker Postgres (:5432); nothing of mine, nothing to stop.

## Left (for the orchestrator or the founder)

1. **Every new e2e test is unrun.** The riskiest, in order:
   - Lane B's step-link test: Tab and focus into the sticky stage, and the door focused from below. It relies on Chromium dispatching `focusin` before its centre-if-needed scroll, which lets `toStep` run first.
   - The production-only failsafe test.
   - The 1000 × 540 pixel test: it assumes the canvas paints only candles, which `firstScreen()`'s own `candleTop` already assumes.
   - The static-bento and short-window clip checks rest on lane A's arithmetic: ticket about 312, quotes 317, consent 360, audiences 270.
2. **Typecheck.** The specs only passed a syntax transpile. `strict` is on but `noUncheckedIndexedAccess` is not, so `at.consent.top` on an `Object.fromEntries` record type-checks (I wrote the `!` anyway).
3. **`app/globals.css` (lane A's file):** the comment above the how block still says "400svh" and "quarters". Lane B's exact edit: in lines 914–917, replace "…pinned in a 400svh\n   track, the frame changing state as you scroll — linearity's pinned steps (work/landing/references/DIGEST.md §3 M4)\n   without its step marker. components/landing/use-section-progress.ts writes `data-landing-how-step` (0 … 3, the\n   quarters of `--p`)…" with the 300svh / "from the step starts 0, .2, .4, .6 on `--p`: step four the long end" wording. Keep the opening `"How a transfer works" (components/landing/how-scene.tsx` byte for byte, because how-scene.test.ts slices the block from that phrase.
4. **Rank 14, first half, open:** check on `next start` whether the loading skeleton precedes the hero, and if it does give the landing its own route group whose `loading.tsx` paints only the stage ground. Only the flag and the failsafe exist.
5. **Pending the founder's line** (all in the §5 records):
   - rank 2, the shorter how track;
   - rank 7, the 1000 × 540 bento as two bands rather than the five-cell stagger;
   - rank 13, the "Azure provisioned throughput" instrument line that is still in the consent tile and the letter;
   - rank 15, the act's two names: "Sign" in the how frame, "Consent" (`provider.consents.sign`) in the who letter.
6. **Observed by lane A, not fixed:**
   - The scroll tree's bento also clips at 700 px tall and above: at 1440 × 900 the ticket's "Sample" is cut.
   - Lane B's residual, `.landing-how-row:focus-within` raising any focused row (the fix moves one pin in how-scene.test.ts).
7. **Captures and the probe:** any capture that scrolls the how track to quarters, `(n + 0.5) / 4`, or to fixed fractions (part-2b's `how-dark-005 … 085`) is now off by a step. The middles are .1 / .3 / .5 / .8 and the thresholds .2 / .4 / .6.
8. **Typecheck items from lane D:** the optional `initialKind` prop (`exactOptionalPropertyTypes` is off).
9. **21st.dev:** nothing in this lane draws UI (specs, records, one pin), so no catalog search was run.
