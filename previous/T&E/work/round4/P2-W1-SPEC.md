# Round 4 · Part 2 · W1 — the register lanes (two at a time)

Repo `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. READ FIRST: the plan file "# Round 4 → PART 2" and
`/Users/cagancaliskan/Desktop/T&E/work/round4/PART2-PLAN.md` — your lane's section there IS your file list and your rows'
actions; the per-row table gives the proof each row needs. W0 already landed the contracts (deps, job kinds, mirrors,
routes, nav types, action stubs, new message keys). Rules as in `P2-W0-SPEC.md` (house, machine limit, no Playwright/e2e
reset — end with PLAYWRIGHT_FOR_ORCHESTRATOR; db tests on clones one at a time; EN+TR together; ownership rows; no git).
Customer message files (account, alerts, auth, charts, common, market-*, onboarding, provider, register, settings,
transfers) belong to L-COPY after W0; other lanes may add keys only to compliance, desk, index, admin. One writer per shared
file: `tests/perimeter/house-style.test.ts` = L-MONO-DEAD; `lib/queries/staff-reads.ts` + `staff-reach.golden.json` = L-DESK;
`next.config.ts` = L-REGISTER; `components/app/shell-data.ts` = L-PROVIDER; `e2e/{routes,budgets}.ts` = L-GATE (W2).
Every row you close: strike it in `docs/debt-register.md`? NO — L-DOCS (W3) rewrites the register; you report the row
numbers you closed with the citation (file:line or test) in your `contracts`.

## DATABASE TESTS — ONE AT A TIME, THROUGH THE WRAPPER (binding, 12 Oct 2026)
`pnpm test:db` drops and rebuilds the shared template `exchangeof_ai_tpl` and drops every clone it thinks abandoned, so two
runs at once destroy each other. A lane NEVER calls `pnpm test:db`, `vitest --config vitest.db.config.ts` or a clone
directly. It runs its db test files ONLY through
`"/Users/cagancaliskan/Desktop/T&E/work/round4/dbtest.sh" tests/db/<file>.test.ts [...]`
(one invocation per lane per run, all its files at once; the wrapper waits for the lock — up to 40 minutes — then runs
them serially; exit 2 means it gave up: report that under `unfinished` with the file list, do not retry in a loop).
Unit and perimeter tests (`npx vitest run --config vitest.config.ts …`) need no lock. The e2e database and Playwright
stay the orchestrator's (PLAYWRIGHT_FOR_ORCHESTRATOR). Keep every heavy command alone: NODE_OPTIONS=--max-old-space-size=3072.
Contracts already landed by W0 are in `/Users/cagancaliskan/Desktop/T&E/work/round4/P2-W0-CONTRACTS.md` — read it: the
message keys, refusal codes, mail ids and vars you bind to are named there exactly.

Lanes (model): L-AUTH (opus) · L-AUTHORITY (opus) · L-ADMIN-SEC (opus) · L-COMPLY (opus) · L-TRANSFERS (opus) ·
L-PROVIDER (opus) · L-INDEX (opus) · L-REGISTER (opus) · L-DESK (sonnet) · L-MONO-DEAD (sonnet) · L-UI-CORE (sonnet) ·
L-REPORT (sonnet) · L-INGEST (opus) · L-PRICES (opus) · L-COPY (sonnet) · L-SEED-TEST (sonnet) · L-BENCH (sonnet).
Each lane: read its PART2-PLAN section + the plan file's "Designs" for its heavier rows (carve-out as consent; outbox interim;
prices email; two-step recovery; TM scans); build; targeted tests named per row; tsc; eslint; `pnpm lint:copy`; report
`unfinished`, `contracts` (incl. closed row numbers + citations), and PLAYWRIGHT_FOR_ORCHESTRATOR.

Decisions already taken (do not re-ask): Q1 provisional personal texts on mocks; Q2 authority-after-T1 waits (0113 backstop);
Q3 the three C3 words replaced; Q4 a passkey is two-step on its own; #9/#16/#20/#21/#27/#30/#31/#66/#71/#78/#86/#87 per
the plan; TM thresholds from the corpus (TM5 = 70 % of a seller's 30-day volume) or `[EST]` with a source; #50 erasure
revokes grants with reason `member_erased`; #56 own-origin chunked uploads only (route handler now; the >4.5 MB path is a
CONNECT LIST row); #79 interim (true link reaches `Mailer.send`, the mock masks on write); departments stay a label.
If a lane hits a decision the plan does not cover: take the safer default, record it in `contracts` as "orchestrator
decision, pending the founder's line", and continue — never stop on a question.
