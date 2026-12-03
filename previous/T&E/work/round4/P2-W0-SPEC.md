# Round 4 · Part 2 · W0 — the contracts (C0a code, C0b words), run first, in parallel

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. READ FIRST: the plan file
`/Users/cagancaliskan/.claude/plans/now-we-must-turn-abundant-lollipop.md` "# Round 4 → PART 2" (approved; founder answers
Q1–Q4 = yes) and `/Users/cagancaliskan/Desktop/T&E/work/round4/PART2-PLAN.md` (lane ownership + the per-row table).
Rules: house rules (no coloured edges, no underlines, selection fills, ≤ 15-word sentences, no digits in messages, no
"officer"); migrations by owner range per `docs/ownership.json` (job-kind enums one value per file ≥ 1004 — append after the
highest existing number, in the order listed); EN + TR together then `pnpm merge-messages`; `docs/ownership.json` rows for
new paths; MACHINE LIMIT 8 GB (one heavy command at a time, NODE_OPTIONS=--max-old-space-size=3072); no Playwright, no e2e
DB reset (the orchestrator's); db tests on `testDatabase()` clones one file at a time; no git commits; stop what you start.
Every W1 lane touches only its own files; so the files more than one lane needs are written HERE, once.

## C0a (opus) — the code contracts
1. `package.json` (one `pnpm install`): add `@better-auth/passkey` matching `better-auth` 1.7.4 (if no compatible release
   exists, STOP and report — the passkey lane then uses Better Auth's built-in passkey plugin if present, else is deferred);
   add `pdfjs-dist` as a dev dependency; remove `@dnd-kit/{core,sortable,utilities}` and `@fontsource-variable/newsreader`.
2. Job kinds: append `prices_digest`, `two_step_recovery`, `desk_weekly_snapshot` to `JOB_KIND` (`domain/enums.ts`), the
   Drizzle mirror, and write one migration per value in the I-admin range (next numbers after the highest `10xx` file);
   `vercel.json` crons `prices_digest 0 7 * * 1`, `two_step_recovery 10 * * * *`, `desk_weekly_snapshot 5 0 * * 1`;
   `lib/jobs/registry.ts` entries whose stubs return a zero summary with `detail.pending`; `tests/unit/jobs/crons.test.ts` passes.
3. Drizzle mirrors for every new table/column of Part 2: `auth.passkey` (public-key column named to pass `lint:schema` rule
   14), `core.two_step_recovery`, `core.prices_subscriber`, `desk.weekly_figure`, `market.consent_instrument.{basis,
   carve_out_proposal_id}` — mirrors only; the migrations belong to the lanes (0052, 0109, 0110, 0111, 0112, 0113, 0305,
   0609, 0804, 1007; renumber ONLY if a number is already taken, keeping the order).
4. `lib/routes.ts`: `subscribe(token)`, `unsubscribe(token)`, `register.usageCsv`, `compliance.membersFind`, and
   `index.sheet.*` lifted byte for byte from `components/index/hrefs.ts` (the file itself is deleted by L-INDEX).
5. `lib/nav/types.ts`: `NavItem.visibleIf?: 'provider.briefingCleared'`.
6. Action stubs + registry rows, each throwing `Refused('not_built')` until its lane fills it:
   `public/prices.{subscribe,confirm,unsubscribe}PricesAction`, `auth/passkey.{add,remove,signInOptions,signIn}`,
   `auth/recovery.{start,cancel}TwoStepRecoveryAction`, `transfers/refreeze.refreezeSettledPriceAction`,
   `index/series.publishTodayAction` (the area action registries + `tests/perimeter/action-registry.test.ts` pass).
7. `docs/ownership.json`: a row for every new path named in PART2-PLAN.md (lanes' files) — put each under the owner whose
   globs sit next to it; non-ASCII as \uXXXX; `STRICT_OWNERSHIP=1 npx vitest run --config vitest.config.ts tests/perimeter/ownership.test.ts`.
Proof: tsc, eslint on touched files, `pnpm lint:schema`, `pnpm lint:enums`, the crons/registry/ownership unit tests.

## C0b (sonnet) — the words
Every NEW message key EN + TR for Part 2 (the lanes rewrite only EXISTING keys later): refusals (`authority_review_pending`
with the two-business-day SLA, `personal_texts_pending`, `carve_out_not_covering`, `not_built`), prices (subscribe
sentence, "Check your inbox", confirm/unsubscribe pages' one sentence + one button, the landing closing field + button
"Email me the prices weekly"), passkey (Settings › Security row, add/remove, sign-in button, "Confirm it's you" step),
recovery ("Lost your phone?" state of /mfa, consent tick, started/cancelled/done sentences, cancel link), members search
(label, empty state), the Halts mark ("Past the member notice window"), `market-common.chart.ranges.{quarter,half,year}`
(EN "Quarter · Half year · Year" / TR "Çeyrek · Yarım yıl · Yıl" — if lane C of Part 1 already added them, keep theirs),
desk "Last week" labels, the carve-out sentences ("Recorded under your standing carve-out"), "Publish today's
calculation", the provisional personal texts (Sell tick, own-use pledge, confidentiality — drafted plainly, ≤ 15 words per
sentence, listed in `tests/unit/messages/legal-keys.ts` as provisional). `mail.json`: `prices.confirm`, `prices.weekly`,
`two_step.recovery_{started,done,cancelled}`, `consent.recorded_by_carve_out`, `transfer.*` gains an
`{audience, select, personal {…} other {…}}` branch (#49: personal accounts never read "your company"/"şirketiniz"), the
G-tranche rewrites of `alert.strand_*` (#74). `adapters/mock/templates.ts` catalogue ids for the new mails;
`tests/golden/report/mail.test.ts` expected list + goldens via its documented update flag; `pnpm merge-messages`.
Proof: `tests/unit/messages` (parity, plain words, customer sentences, legal keys), `pnpm test:golden`, `pnpm lint:copy`.
