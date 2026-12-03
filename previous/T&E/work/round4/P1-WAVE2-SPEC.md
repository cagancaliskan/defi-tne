# Round 4 · Part 1 · Wave 2 — five area lanes (C Market, D charts/series/index, E register, F settings/account, G staff/provider), two at a time

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. READ FIRST: the plan file
`/Users/cagancaliskan/.claude/plans/now-we-must-turn-abundant-lollipop.md` "# Round 4 → PART 1" and
`/Users/cagancaliskan/Desktop/T&E/work/round4/PART1-PLAN.md`, then the Wave 1 checker's remaining-rows list at
`/Users/cagancaliskan/Desktop/T&E/work/round4/WAVE1-REMAINING.md` (strict budgets findings verbatim after Wave 1 — your
rows are there). Wave 1 landed: the shell header is outside <main>; the measure skips `[data-delta]` and treats
`[data-sheet-footer]` as docked; the phone bar only on owned pages; the polish tokens and shared components (type roles in
@theme, radius tiers, unboxed WorkList/DataTable/EmptyState/KeyValueList, light location fill, FoldChevron, the sheet
`status` + footer slots, grey progress chips, DataTable `Column.width`); the one-screen phone sign-up; the landing
refinements; the source-kind words; the gate seed rows. Build on them; read the current files before editing; never revert
another lane's change. Touch only your lane's files. House rules, the MACHINE LIMIT (8 GB: tsc/vitest/eslint/builds one at
a time with NODE_OPTIONS=--max-old-space-size=3072, builds 4096; no dev server during a Playwright run; stop what you start)
and the ONE Playwright slot are as in Wave 1, except the lock is now `/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock`
(mkdir/rmdir) and the reset script `/Users/cagancaliskan/Desktop/T&E/work/round3-gate/reset-e2e.ts`. Apply the polish
system inside your area (role tokens where you touch a class; radius tiers; one hairline; chips into the sheet `status`
slot; acts into the sheet footer; fields per §1.11; tables per §1.12) — no codemod of untouched files (lane Y's).

## PLAYWRIGHT PROOFS ARE THE ORCHESTRATOR'S (binding)
Subagents are DENIED the e2e database (`pnpm db:e2e:create`, the reset script, any `playwright test`) by the permission
classifier. Do NOT try them, do NOT take the slot lock. Instead: finish your code, run your unit/perimeter/db-clone tests,
prove page-level work on a dev server you start on :3000 (port checked free; stopped before you report), and end your
report with a block `PLAYWRIGHT_FOR_ORCHESTRATOR:` listing the exact `BUDGETS_ONLY=` row ids and the journey files you want
run in EN and TR. The orchestrator runs them in one slot and returns the findings. A strict budgets failure found that way
comes back to the lane that owns the row as a Fix-phase item.

## Lane C (opus) — Market
Files: `app/[locale]/(customer)/market/**`, `components/market/**`, `components/app/{blotter,view-select,more-menu,
market-layout,instrument-select}.tsx`, `messages/{en,tr}/{market,market-common}.json`, the Blotter section of
`tests/unit/components/app/workspace-kit.test.ts`, specs workspace, solo (chart link inside ⋯), market-*, activity, rfq,
wants, buyer-confirm, try-book. FIRST, a regression from Wave 1 (blocks three journeys): the Buy sheet's root no longer carries `[data-buy="<listingId>"]` / `data-buy-current` inside the dialog (full-lifecycle.spec:288 step 3, index.spec:405, market-happy.spec:233 — `sheet.locator('[data-buy="<id>"]')` not found; market-happy also expects `data-buy-current='confirm'` and `input[name="listingId"]`). Read `app/[locale]/(customer)/market/_sheets/buy.tsx` + `components/market/buy-sheet-form.tsx`/`bid-button.tsx` and the route-sheet `status`/footer refactor; restore the attributes on the element the journeys target (the sheet's form root), keeping the one-press Buy. Prove with `tests/unit/components/market/buy-sheet.test.ts` + a dev-server open of the sheet; list the three journeys under PLAYWRIGHT_FOR_ORCHESTRATOR. S07b strict is probably the same cause.
Then: D7 (Open/History/Money → ViewSelect; Activity + Price chart → one ⋯; Follow into the
⋯ of "Your transfers"; the charts journey still reaches the chart in ≤ 2 clicks); P18 the picker becomes a GET form with a
filled Continue (works without JS); S04 the request sheet measured on the new gate row; S05 the activity range tabs read
"Quarter · Half year · Year" / "Çeyrek · Yarım yıl · Yıl" (new keys `market-common.chart.ranges.*`; the old `chart.range`
key goes); the Sell screen: KeyValueList rows aligned with the form, field widths unified (`max-w-[28rem]`), label weights
consistent; "Your transfers" rows stop repeating the instrument name; the Offers table gets `Column.width`; sheet title
chips → `status`, acts → the footer. Proof: workspace-kit Blotter section + market unit tests; in the slot
`BUDGETS_ONLY=P17,P17h,P17m,P18,S04,S05,S07,S07b` strict EN+TR, then workspace, solo, market-happy, activity, rfq, wants,
buyer-confirm, try-book, charts specs (EN); screenshots `work/round4/shots/C/`.

## Lane D (opus) — charts, series, index
Files: `app/[locale]/series/**`, `app/[locale]/(index)/**`, `components/charts/**`, `components/index/**`, the index and
charts messages, `charts.spec.ts`, `index.spec.ts`, `tests/unit/charts/**`. Work: D8 (rails closed by default, opened from
Draw / Panel; report the measured 1440 control count for P09t); the `openai_gc` text node on the technical workspace → a
word; D6 (kind word first in the meta line, revision as words, no chips — P09, S44); A4 the act "Record today's
calculation"/"Publish…" into the header actions; P35 "New series" outline; P37 `<p>` → `<div>`; S30 the pack sheet on the
gate-pack row; the Prices list: a muted sans ticker line (no mono), fixed Value/Change/Status widths. Proof: charts unit
tests; in the slot `BUDGETS_ONLY=P09,P09t,A4,S44,P35,P37,P36,P38,S30,P09l` strict EN+TR, then charts + index specs (EN);
screenshots `work/round4/shots/D/`.

## Lane E (sonnet) — register
Files: `app/[locale]/(customer)/register/**`, `components/register/**` except `term-value.tsx`, `messages/{en,tr}/
register.json`, specs register, commitment-form, spend, reports, report, terms-check. Work: P11 (fold `internalRule`; chart
basis + readout out of `<p>` into the chart figure); P11a (one sentence ≤ 20 words, the rest folded; table within 200 px);
P13 (drop "The Order Form is optional."); P14 (the Order Form drop into "More details"; if still > 9 controls, report the
count); P15/P15p (tabs into the header row; table within 200 px); the csv-form fold gets the chevron; sheet chips →
`status`. Proof: register unit tests; in the slot `BUDGETS_ONLY=P10,P11,P11a,P12,P13,P14,P14t,P15,P15p,P16` strict EN+TR,
then register, commitment-form, spend, reports specs (EN); screenshots `work/round4/shots/E/`.

## Lane F (sonnet) — settings + account
Files: `app/[locale]/(customer)/settings/**`, `app/[locale]/account/**`, `components/{settings,account}/**`,
`messages/{en,tr}/{settings,account}.json`, specs settings, account-security, authority. Work: S13e (fold the optional
fields address line 2 / domain / timezone; dock Save at 390 in the sheet footer); S16e (Rename's submit is the one filled
act; Archive stays in its Fold); S22 (the payout submit into the sheet footer; prose above it folded); A2 (the trading
prohibition as `data-legal-act` if its key is in `legal-keys.ts`, else a Fold); P20s (audit resource type →
`settings.security.resource.*` words, EN+TR); settings rows take the KeyValueList grammar; the People header: one outline
"Invite someone" + a ⋯ for "What each role can do" and "Departments" if the budget asks. Proof: settings unit tests; in the
slot `BUDGETS_ONLY=P20,P20c,P20p,P20n,P20m,P20a,P20s,S13e,S14,S15,S16,S16d,S16e,S17,S18,S22,A2,A3` strict EN+TR, then
settings + account-security + authority specs (EN); screenshots `work/round4/shots/F/`.

## Lane G (sonnet) — staff + provider
Files: `app/[locale]/(staff)/**`, `app/[locale]/(provider)/**`, `components/{staff,desk,compliance,admin,provider}/**`,
their messages, specs desk*, compliance, admin, provider, halt, bootstrap, staff-header. FIRST, a regression from Wave 1: /desk/transfers (page, ?view=open, ?sheet=transfer…) fails smoke with "a relative date outside <time datetime>": the text "sent yesterday" is rendered twice outside a `<time dateTime>` (the staff rows' when column or the consent "sent …" line). Wrap the relative date in the house `<Stamp>`/`<time dateTime>` so the smoke rule holds; check P22's strict finding in WAVE1-REMAINING.md too. List smoke desk.transfers under PLAYWRIGHT_FOR_ORCHESTRATOR.
Then: P26 (the weekly-four table →
3 columns or a Fold); P31/P31p ("Create organisation" outline; AdminSearch's Search submit `sr-only`, Enter submits); P32
("Add instrument rule" outline); P40 (h1 "Briefing" EN/TR = the menu word); S31/S31a ("Record delivery" into the sheet
footer); S27a/S27b/S29 measured on the gate rows; the provider-record and consent-documents folds get the chevron; sheet
chips → `status`. Proof: staff unit tests; in the slot `BUDGETS_ONLY=P21,P22,P23,P23e,P24,P24p,P25,P26,P27,P29,P30,P31,P31p,
P32,P33,P34,P36,P38,P39,P40,P41,P42,S27a,S27b,S29,S31,S31a,S33e` strict EN+TR, then desk, desk-enquiries, compliance, admin,
provider, halt, staff-header specs (EN); screenshots `work/round4/shots/G/`.

## Checker (opus) — after the five lanes
In the slot: the STRICT budgets journey for EVERY row in EN and TR; a11y.spec; the specs the lanes name (EN). Then one at a
time: the perimeter suite; `pnpm test:golden`; tsc; eslint; `pnpm lint:copy`; `pnpm lint:tokens`; `pnpm lint:fmt`.
Screenshots into `work/round4/shots/check2/` and LOOK at them. Report every failing budget row verbatim (now ALL are
findings) with the owning lane; the P09t count and the P14 count for R2.
