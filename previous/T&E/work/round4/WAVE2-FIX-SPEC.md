# Round 4 · Part 1 · Wave 2 fixes — four lanes (D2 series page, E2 phone overflow, C2 provider buy, R2 registry), two at a time

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. Rules as `/Users/cagancaliskan/Desktop/T&E/work/round4/P1-WAVE2-SPEC.md`
(house rules; MACHINE LIMIT 8 GB: one heavy command at a time, NODE_OPTIONS=--max-old-space-size=3072; NO Playwright and NO
e2e-database reset — the orchestrator runs that slot; prove on a dev server you start on :3000 and STOP; end with
PLAYWRIGHT_FOR_ORCHESTRATOR). Evidence: the slot-2 logs `/Users/cagancaliskan/Desktop/T&E/work/round4/slot2/{en,tr}.log`
and Playwright's `test-results/<test>/error-context.md` in the repo. Touch only your lane's files.

## Lane D2 (opus) — the series page and the index day sheet throw React #441 (TOP PRIORITY)
Smoke: `/en/series/<id>` and `/en/index/series/<id>?sheet=day&date=…` log "Minified React error #441" (EN and TR); the page
then has no visible h1 and no `[data-template]`, so charts.spec tests 1–4, 10, 12–14, 17, index.spec:86
(`[data-public-series="TE.openai_gc.us-east.D2.6-12"]` missing), workspace.spec:358 (`[data-chart]` missing after the
Price chart click) and the strict rows P09 (OUT/BO) + S44 all fail. Wave 2 lane D changed `app/[locale]/series/[id]/**`,
`app/[locale]/(index)/index/series/[id]/**`, `components/charts/**`, `components/index/**` (D6 kind word + revision words,
the headline moved out of `[data-chart]`, A4 act into the header actions, D8 rails closed by default, the day sheet).
Reproduce on a dev server (`pnpm dev` on :3000, port checked; the demo DB has the Azure series): open /en/series/<id> and
the index day sheet with the browser console (dev mode gives the full React message — #441 in React 19 is a hydration-
time/suspense misuse; look for a Server Component value passed to a client boundary, a hook outside a component, a
`use()` of a non-promise, or a `<Suspense>`/`useSyncExternalStore` misuse introduced by the rails/panels state). Fix the
cause, keep D6/D8/A4 intact, and confirm: `section[data-chart="price"][data-mode]` renders, `[data-public-series=…]`
renders, the day sheet renders with its `[data-template="record"]` and a visible sheet title, 0 console errors on both
pages signed out and as index-admin, EN + TR. Unit: `tests/unit/charts/**`, tsc, eslint. PLAYWRIGHT_FOR_ORCHESTRATOR:
charts.spec, index.spec, workspace.spec, smoke rows `series` + `index.series#sheet:day`, BUDGETS_ONLY=P09,P09t,S44,P09l.

## Lane E2 (opus) — sideways scroll at 390 in Register
Strict findings: P15 register.spend ENG 390 "scrolls sideways by 62 px", FO 144 px (TR 120/206); S08 spend#sheet:group and
S09 spend#sheet:rules the same (the page behind the sheet); P15p spend#tab:price FO 390 TR 38 px; P11a
commitments#view:accounting FO 390 4 px; P12 register.commitment OWN/TRD 390 TR 7 px; spend.spec:261 "no sideways scroll
at 390" 62 px. Wave 2 lane E moved the Spend tabs into the header row and reworked the commitments views; lane T gave
DataTable `Column.width` + `table-fixed w-auto max-w-full`. On a dev server at 390×760 (EN and TR), find the overflowing
element on `/register/spend` (as engineer + finance seats), `?view=price`, `/register/commitments?view=accounting` and the
commitment record: use a headless script that walks `document.querySelectorAll('*')` for `getBoundingClientRect().right >
390` and prints the widest offenders; then fix the cause (the header row wraps at 390; the tab strip and view select stack
or scroll inside their own box; the table stacks to rows below md as the other tables do; `min-w-0` where a flex child
refuses to shrink; fixed `Column.width` values must yield below md). `document.scrollingElement.scrollWidth ≤ 391` on every
one of those pages/seats/locales. Unit: register tests; tsc; eslint. PLAYWRIGHT_FOR_ORCHESTRATOR: spend.spec, register.spec,
BUDGETS_ONLY=P11a,P12,P15,P15p,S08,S09 (EN + TR).

## Lane C2 (opus) — provider.spec:299 buys first and the Buy sheet is blocked
provider.spec:299 ("the azure authority refuses a request in writing") first buys as a buyer: `buySheet.locator('[data-buy="06be0dec…"]')`
is not found in the dialog (20 s). The three other Buy journeys pass since the gate-pack seed move, so this is a second
case: read `e2e/journeys/provider.spec.ts:299-330` (which seat buys which listing), the error-context
`test-results/journeys-provider-provider-3f7ac-ting-the-reason-asked-first-en/error-context.md` (what the sheet shows: the
`buyer_concentration` sentence? another blocker? a different sheet state?), `lib/queries/market-buyer/eligibility.ts`
`buyLimitsFor`/`buyerQuarterOf`, `domain/concentration`, and the gate seed (`db/seed/transfers.ts` GATE_EXHIBITS,
`db/seed/provider.ts`). Fix the CAUSE with the smallest honest change: if the gate seed's quarter still holds too many
slices of that instrument, move/trim the exhibit (gate scenario only; keep S30's pack); if the blocker is right but the
journey's premise is stale, update the journey; never weaken the concentration rule. Prove with a db test on a clone that
the journey's buyer can buy that listing under the gate seed (`tests/db/market-buy-concentration.test.ts` pattern), tsc,
eslint. PLAYWRIGHT_FOR_ORCHESTRATOR: provider.spec, market-happy.spec, full-lifecycle.spec (EN).

## Lane R2 (sonnet) — `e2e/budgets.ts` final numbers
P09t override `controls.max` = **27** (measured in slot 2: "controls 27 > 14"); why: X4 + D8 (rails closed; the count is
the measured one with Draw/Panels closed). Apply the TOTALS ratchet hints printed at the end of slot 2's EN budgets run
(see the orchestrator's note in this file's header or grep "lower TOTALS" in slot2/en.log; lower only), set `measuredOn`
and `measured`. `BUDGET_DEBT` must be empty; the 6 overrides stand; `registryProblems()` returns []. Proof:
`npx vitest run --config vitest.config.ts tests/perimeter/page-census.test.ts tests/perimeter/sheets-swept.test.ts
tests/perimeter/boxes-and-charts.test.ts tests/perimeter/menu-budget.test.ts`, `--list` budgets.spec, tsc.

## Checker (opus)
On a dev server (started by you, stopped after): the series page + day sheet render with 0 console errors (EN/TR, signed out
and index-admin); Spend/commitments pages at 390 measure `scrollWidth ≤ 391` for the seats named; the provider journey's
buyer can open the Buy sheet's form on the gate seed (reason by db test if the dev DB differs); then one at a time: perimeter
suite, `pnpm test:golden`, tests/unit/charts tests/unit/components tests/unit/queries, tsc, eslint, `pnpm lint:copy`,
`pnpm lint:tokens`, `pnpm lint:fmt`. List PLAYWRIGHT_FOR_ORCHESTRATOR as the union.

## Orchestrator's notes for the lanes
- R2: the slot-2 EN ratchet hints were: `lower TOTALS.ceilings.chips to 93 (measured 88, ceiling 400)`, `lower
  TOTALS.ceilings.controls to 355 (measured 338, ceiling 500)`, `lower TOTALS.ceilings.words to 4986 (measured 4748, ceiling 6500)`.
- C2: Playwright's `test-results/` for the provider test was cleared by the later TR run; reproduce from the journey's
  code + a db clone instead (which seat, which listing, the quarter's slices under the gate seed).
- Everyone: the slot-2 logs are in `/Users/cagancaliskan/Desktop/T&E/work/round4/slot2/` (en.log, tr.log).
