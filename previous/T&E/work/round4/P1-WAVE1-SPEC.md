# Round 4 · Part 1 · Wave 1 — six lanes (A, T, S, L, B, R1), two at a time

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. READ FIRST, whole: the plan file
`/Users/cagancaliskan/.claude/plans/now-we-must-turn-abundant-lollipop.md` section "# Round 4" → "PART 1" (decisions D1–D8
are TAKEN; the polish system; the sign-up arithmetic; the landing refinements; the measure/registry/seed changes; the budget
fix list; the lanes) and `/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/round4/PART1-PLAN.md`
(the planner's exact wording incl. the shell wrap for lane A; a durable copy is at `/Users/cagancaliskan/Desktop/T&E/work/round4/PART1-PLAN.md`).
Your lane's files are listed there; touch NOTHING else (another lane owns it). Read `docs/ui-rules.md` and the perimeter
tests that pin visuals before changing a class. **Other lanes may already have landed their work on disk: read the current
file before editing; never revert another lane's change.**

**Founder's bar:** every page budget passes in STRICT mode (the budgets journey with `BUDGETS_REPORT` unset), in the most
professional, Apple-like register (calm, precise, restrained, typographic); the phone sign-up fits one screen, no scrolling.
House rules stay: never a coloured container edge; never an underline or a line as a marker (a 1 px neutral hairline between
regions is structure); selection = solid neutral fill for VALUES, the light location fill (D2) for NAVIGATION; radical
simplicity; ≤ 5 menu entries; digits only through figures; amber only for transacted; --up/--down only for deltas; ≥ 12 px;
no uppercase; Geist; sentences ≤ 15 words; no "officer"; catalog files unmodified except recorded deviations; CSP zero
third-party; EN + TR together then `pnpm merge-messages`; `docs/ownership.json` rows for new paths; migrations by owner
range; no git commits.

**MACHINE LIMIT (binding):** this Mac has 8 GB of RAM. Run tsc, vitest, eslint and any build ONE AT A TIME, never two in
parallel, each with `NODE_OPTIONS=--max-old-space-size=3072` (a `next build` may use 4096). Never run a dev server while a
Playwright run (which builds and starts :3100) is in progress. Stop every process you start before you report. If a
command is killed or the machine stalls, wait a minute and retry once, then report instead of looping.

**Running things:** Docker Postgres on :5432 (never stop it). NO dev server is running; start one only if your proof needs
it (`pnpm dev` on :3000 after `lsof -nP -iTCP:3000 -sTCP:LISTEN` shows it free; it reads `.env` = the DEMO database on the
real date) and STOP it before you report (say so). The e2e database `exchangeof_ai_e2e` + port 3100 are the ONE shared
Playwright slot: before a targeted journey run (`BUDGETS_ONLY=…` strict rows, a11y, a spec) create
`/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/round4/e2e-slot.lock`
atomically with `mkdir` (retry every 60 s while it exists; `rmdir` it when done); inside the slot: `pnpm db:e2e:create`,
reset with `npx tsx /private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/round3/gate/reset-e2e.ts`
(durable copy `/Users/cagancaliskan/Desktop/T&E/work/round3-gate/reset-e2e.ts`), then `npx playwright test --project=en
--project=tr <spec> [--grep …]` (Playwright builds and starts :3100 itself; `BUDGETS_ONLY` scopes the budgets journey). Unit,
perimeter and db tests (clones) run without the slot, one at a time. Full suites never. Every lane: tsc, eslint on touched
files, `pnpm lint:copy`, `pnpm lint:tokens`, `pnpm lint:fmt`, the vitest files named for your lane, then your strict rows.

## Lane A (opus) — chrome out of <main>, the measure, the phone bar (D1), the delta skip, P42
Files: `components/app/{shell,bottom-bar,command-palette,inbox-sheet (trigger only),session-actions}.tsx`,
`lib/nav/regulator.ts`, `e2e/fixtures/measure.ts`, `e2e/journeys/{budgets,a11y}.spec.ts`,
`tests/perimeter/menu-budget.test.ts`, `tests/unit/components/app/impersonation-notice.test.ts`.
1. Shell: the header leaves `<main>` (PART1-PLAN §6 wrap; `SidebarInset` renders `<main>`; keep `const BOTTOM_BAR_MAX = 5`
   literally; `bottomBar` drawn only when a rail item is current (D1); fit well `p-4 md:px-6`; the impersonation strip
   `role="region"` + aria-label; the `fit` height model keeps working: the Market "holds the fold" check in viewport.spec).
2. Bell trigger `ghost`; CommandPalette trigger = stock `Button variant="ghost" size="icon"` (`md:w-auto md:px-2.5`, label +
   ⌘K kbd from md).
3. measure.ts: `chromeInScope` metric + finding; `hueMarks` skips `[data-delta]` (+ `FIXTURE_DELTA_HTML` self-test in
   budgets.spec); sheet scope: covered bar not a limit, `docked()` stops at the sheet root, `[data-sheet-footer]` docked;
   phone finding "a dead end"; header comments for D1.
4. Regulator: `paletteOnly: true` on its one item (menu-budget: delete the MENU_DEBT regulator row).
5. a11y.spec: keep the bar tests on register/market; add a 390 `/settings` test as owner (no bar, back link visible, axe clean).
6. Proof (in the slot): `BUDGETS_ONLY` on P10, P16, P21, P30, P34, P39, P42, A3, P20, P20s, S13e in EN; viewport.spec;
   a11y.spec; staff-header + home specs. Report every finding verbatim.

## Lane T (opus) — tokens + shared components (the polish system)
Files: `app/globals.css`, `components/app/{page-header,nav-group,toolbar,fold,refusal,empty-state,key-value-list,work-list,
work-item,data-table,route-sheet}.tsx`, `components/figure/state-chip.tsx`, tests `tests/unit/lib/contrast.test.ts`,
`tests/unit/components/app/{workspace-kit,fold,work-item}.test.ts`, `tests/unit/settings/settings-layout.test.ts`.
Work: §1.1 role tokens DEFINED in `@theme` (applied by lane Y later; use them in your own files); §1.2 radius tiers in your
files; §1.3 hairlines (WorkList unboxed + fills the well, DataTable non-fill unboxed, EmptyState unboxed, KeyValueList
`bordered=false` default with `divide-y px-0`); §1.4 D2 tokens + nav-group `data-active:font-medium` + toolbar ChipLink;
§1.6 the fold marker (`FoldChevron`); §1.7 alignment in WorkList/rows; §1.9 the sheet `status` + footer slots
(`[data-sheet-footer]`), body padding; §1.10 `STATE_PAINT.progress = undefined`; §1.11 field rules only where your files draw
them; §1.12 DataTable `Column.width` + `table-fixed w-auto max-w-full` when every column declares one; DOCK class →
`max-md:bottom-[calc(var(--bottom-bar-h,3.5rem)+env(safe-area-inset-bottom)+0.5rem)]`. Re-pin workspace-kit hashes with the
documented proof; contrast.test.ts per §1.4. Goldens are lane B's and Y's — if your change moves `tests/golden`, STOP and
report which markup. Proof: the unit tests named; no-coloured-edges, no-underlines, house-style, quiet-pass; screenshots of
Home, Market, a sheet, Settings on a dev server at 1440/390 light/dark into `/Users/cagancaliskan/Desktop/T&E/work/round4/shots/T/`; STOP the server.

## Lane S (opus) — the one-screen phone sign-up (D3)
Files: `components/auth/{signup-form,auth-card,field,password-field,form-parts,lead-form}.tsx`,
`app/[locale]/(auth)/signup/page.tsx`, `messages/{en,tr}/auth.json`, `tests/unit/components/auth/personal-forms.test.ts`,
`e2e/journeys/auth.spec.ts`. Work: PART1-PLAN §2 exactly (CSS-only; all `max-md:`; `phoneHint`; `freeMailNote`; arithmetic
578/524/599 ≤ 617). The contact form gets the unboxed flow card too. Proof: personal-forms test; a headless 390×844 and 390×760
measurement on a dev server of `/en/signup` and `/tr/signup` for company (corporate + free-mail) and personal:
`document.scrollingElement.scrollHeight ≤ innerHeight + 1` and the submit's bottom ≤ 726; the same for `/contact` and `/login`;
screenshots into `work/round4/shots/S/`; in the slot `BUDGETS_ONLY=P02,P03,P05,P06,P07,P07v,P09c,P09cw,P09cp` strict EN+TR;
`--list` the auth journey; STOP the server.

## Lane L (opus) — the landing refinements (D4)
Files: `components/landing/*.tsx`, `e2e/journeys/landing.spec.ts`, `messages/{en,tr}/landing.json` (only if a word is
needed). Work: PART1-PLAN §3. Proof: landing-truth + no-coloured-edges + no-underlines + house-style; headless screenshots on
a dev server → `work/round4/shots/L/` at 1440/390 light/dark EN/TR; in the slot `BUDGETS_ONLY=P01` strict +
`landing.spec.ts`; STOP the server.

## Lane B (sonnet) — figures, codes, words
Files: `components/figure/{figure,labels}.tsx` + the server builder of figure labels (add `sourceKinds`),
`components/register/term-value.tsx`, `components/app/work-rows.tsx`, `lib/ui/labels.ts`, `messages/{en,tr}/common.json`
(`common.figure.sourceKind.*`), `tests/perimeter/house-style.test.ts` (TRACKING_ALLOW only), `tests/golden/**`.
Work: S10/A4 uppercase → the source-kind word in sans on screen, `print:` only for uppercase/tracking/mono, tag box
`print:border`; P10/P17/S25 `work-rows.tsx:203` documentKindLabel (raw title in `title=`); P12 `rateUnitLabel` (unknown →
`<Word code>`). `UPDATE_GOLDEN=1 pnpm test:golden`: the diff must be limited to the full row and the quiet tag — paste the
diff summary in your report. Proof: house-style, golden (EN+TR), inv-17-figures, the labels unit tests; in the slot
`BUDGETS_ONLY=S10,A4,P12,P10` strict EN (A4 may still fail on the act position — lane D's — say so).

## Lane R1 (opus) — registry, routes, gate seed
Files: `e2e/budgets.ts`, `e2e/routes.ts`, `db/seed/{tenants,market-buyer,compliance,transfers,desk,walkthrough}.ts`,
`tests/db/*` you must touch, `tests/perimeter/page-census.test.ts` if a count moves. Work: PART1-PLAN §4 (budgets.ts edits
incl. deleting the 8 BUDGET_DEBT rows + SEED_ROUND; routes.ts skips removed; the six gate-only seed rows + walkthrough.ts
checks). Proof: the `pnpm test:db` files that cover seeds (seed-idempotent, the compliance/halt/desk db tests), the
journey-isolation perimeter test; page-census; sheets-swept; then in the slot: rfq, wants, market-happy, compliance, halt,
desk-enquiries, admin, index, smoke, full-lifecycle (EN only) and `BUDGETS_REPORT=1 BUDGETS_ONLY=S04,S27a,S27b,S29,S30,P23e,S33e`
(paste the measurement verbatim for the Wave 2 lanes). Watch: halt.spec "the list leads with it" (the new halt must be
newer than the seeded one); admin's Organisations count (+1 tenant); Anadolu's buyer now has an open request.

## Checker (opus) — one pass after the six lanes
In the slot, run the strict budgets journey for EVERY row in EN (and the rows the lanes name in TR), `a11y.spec`,
`viewport.spec`, `landing.spec`, `auth.spec`, `home.spec`, `smoke.spec`; then one at a time: the perimeter suite,
`pnpm test:golden`, tsc, eslint, `pnpm lint:copy`; screenshots (Home, Market, a sheet, Settings, sign-up at 390, landing)
into `work/round4/shots/check1/` and LOOK at them against the polish system (no boxes around lists, one hairline, light
location fill, ghost header controls, chevrons, aligned edges, the sign-up on one phone screen). List every remaining
failing budget row with its finding verbatim — those are Wave 2's input unless a Wave 1 lane owned the row.
