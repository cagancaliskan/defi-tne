# Round 4 · Part 2 · W2 (L-GATE, L-EMAIL, L-PROVIDER follow-up, Integrator) and W3 (L-DOCS)

## DATABASE TESTS — ONE AT A TIME, THROUGH THE WRAPPER (binding, 12 Oct 2026)
A lane never calls `pnpm test:db` or `vitest --config vitest.db.config.ts` directly (the template is dropped and rebuilt
per run; two runs destroy each other). Run db test files only through
`"/Users/cagancaliskan/Desktop/T&E/work/round4/dbtest.sh" tests/db/<file>.test.ts [...]` — one invocation, all files at
once; it waits for the lock (up to 40 minutes) and runs them serially; exit 2 = it gave up: report under `unfinished`.
Unit/perimeter tests need no lock. Playwright and the e2e database stay the orchestrator's (PLAYWRIGHT_FOR_ORCHESTRATOR).
W0's contracts: `/Users/cagancaliskan/Desktop/T&E/work/round4/P2-W0-CONTRACTS.md`; W1's: `P2-W1-CONTRACTS.md` (read both).


Rules and sources as `P2-W1-SPEC.md`. Read the W1 lanes' `contracts` (the orchestrator pastes them into
`/Users/cagancaliskan/Desktop/T&E/work/round4/P2-W1-CONTRACTS.md`) before editing.

## L-GATE (opus) — after Part 1's registry work and W1's seeds
Rows #73 (the 23 `SHEET_DEBT` kinds get VARIANTS ids from `db/seed/gate-exhibits.ts` — gate scenario only, extending the
same `GATE_EXHIBITS` mechanism Part 1 used — plus `PAGE_BUDGETS` rows; `SHEET_DEBT` empty), #90 (already closed by Part 1 —
verify the five rows and the enquiry still seed), the e2e side of #70 (DYNAMIC + VARIANTS rows for the index sheet keys),
S05, P42, and rows for the two prices pages (`/subscribe/[token]`, `/unsubscribe/[token]`: census 49 → 51, `PAGE_CEILING`
45 → 47 with the founder's 11 Oct line). Files: `db/seed/gate-exhibits.ts`, `e2e/routes.ts`, `e2e/budgets.ts`,
`tests/perimeter/{sheets-swept,page-census}.test.ts`. Proof: `pnpm test:db` seed tests (seed-idempotent), page-census,
sheets-swept, `--list` the journeys that open the new sheets; PLAYWRIGHT_FOR_ORCHESTRATOR: smoke (all), the budgets journey
strict for the new rows, the journeys that open the 23 sheets.

## L-EMAIL (opus) — row #60 (after W1: its census covers 36 files W1 edits)
Migration 0110: `app_staff` keeps column grants on everything but `auth."user".email`; definer view `auth.v_user_masked`;
`auth.email_for_mail(id)` callable only by the fenced mail senders; `auth.email_reveal(id)` behind the audit row the reveal
already requires; `lib/queries/admin/users.ts` and every staff read of the email go through the view. Tests:
`tests/db/staff-email-barrier.test.ts`, `tests/perimeter/staff-email-reads.test.ts`, grants-rls-coverage.

## L-PROVIDER follow-up (sonnet)
The sentence on the provider's request sheet for a slice consented under a standing carve-out: "Recorded under your
standing carve-out" (EN/TR; key from C0b), shown where the consent act would be.

## Integrator (sonnet)
Prune orphan keys (`common.thread.*`, `account.pointer.*`, `admin.nav.regulatorLanding`, `anonymise_grants_live`,
`market-common.chart.range`, the old compute/publish buttons), `pnpm gen`, `tests/perimeter/inv-24-message-keys.test.ts`,
`tests/unit/messages`, the `swallowed-reads` guard green (`DEGRADE_ALLOW = 4`), tsc, eslint, `pnpm lint:copy`.

## W3 — L-DOCS (sonnet)
Rewrite `docs/debt-register.md` from the lanes' contracts: every row ends as `~~title~~ *Closed DD Oct 2026 (Round 4 ·
Part 2): <citation>.*` or `**Vendor stage → Part 3 · <section>; connect-list row n.**` or `**Counsel stage**` (row 10
only); the "wall clock" paragraph at line 61 moved out of the table; rows stay 1–90 (+ "found while closing #n" rows only);
`docs/connect-list.md` created with Part 3's columns and rows 1–38 plus Part 2's 39–46 (plan file "PART 2 → L-DOCS");
ADR-0017 section 2 (Part 2 decisions, Q1–Q4, the standing-authority decisions, carve-out as consent, passkeys, provisional
texts) + two ADR-0002 rows (#20 erratum, #15 locale); CLAUDE.md checklist lines (a passkey counts as two-step; a covering
standing carve-out stands as consent); ownership pass; new `tests/perimeter/debt-register.test.ts` (parses the table: every
number once; a struck row names a date + a citation; every connect-list row referenced exists; imports `BUDGET_DEBT`,
`MENU_DEBT`, `SHEET_DEBT`, `SENTENCE_DEBT`, `DEBT_CEILING`, the "debt" entries of `MONO_ALLOW`, `C3_STATUS` and asserts all
empty/zero) + `tests/perimeter/connect-list.test.ts` (the table ↔ the adapter list). Living-docs/build-notes tests pass.


## HAND-OFFS FROM W1a (binding additions; read P2-W1-CONTRACTS.md for the exact text)
**L-GATE:** new `e2e/journeys/passkey.spec.ts` with a Chromium virtual authenticator (CDP WebAuthn.enable +
addVirtualAuthenticator ctap2/internal/resident/userVerified; sign in as a seat with two-step on → /account/confirm →
/account/security#passkeys 'Name this passkey' + data-testid=passkey-add → 'Passkey added.' → sign out → /login
data-testid=passkey-sign-in → the seat's landing with no /mfa step; rpID 'localhost'); budget rows for the new controls
(/login 'or' line + outline 'Sign in with a passkey'; /mfa 'Lost your phone?' link + states ?recovery=1 and ?cancel=<token>;
/account/security Passkeys card; Settings › Security 'Passkeys' row; Compliance › Members search form region; the Halts
'Past the member notice window' chip); e2e/journeys/personal.spec.ts test 3 (edited unrun by L-AUTHORITY: on mocks the
personal account buys and sells on the provisional texts) — run it and tighten to `[data-sell-refusal="tier_required"]`
if the T0 Market renders predictable text; authority.spec.ts header refresh; the market/listings table headers and the
Sell terms row re-measured ('Allowed price range' is longer than 'Corridor').
**Integrator:** remove `@ibm/plex-mono` and `@ibm/plex-sans` from package.json + the two pnpm-workspace.yaml rows (ONE
`pnpm install`), delete public/fonts/plex-*.woff2 + PLEX-LICENSE.txt and the README's 'Leftovers' paragraph; prune orphan
keys (common.thread.* with tests/unit/messages/homonyms.test.ts:52, transfers.recon.sev.*, market-seller.funnelTitle/
funnelLede/funnel.*, account.pointer.*, market-common.chart.range if present) then `pnpm merge-messages`; stale comments
(lib/chain.ts:3, lib/actions/transfers/doors.ts:100, tests/actions/transfers/wiring.test.ts:7, lib/ui/observations.ts:15,
tests/perimeter/charts-marks.test.ts:16-17, tests/perimeter/inv-24-message-keys.test.ts header, docs/ui-rules.md:259 and :327,
lib/actions/auth/guard.ts:162, lib/actions/auth/members.ts:278, tests/db/market-desk-contact.test.ts:4,
app/[locale]/(customer)/market/_regions/capacity.tsx:10 'Desk-brokered.'); delete `approveFourEyesHandler` +
`ApproveFourEyesInput` (no caller) and the comment at lib/queries/compliance/ladder.ts:27; the member sheet's part tabs keep
the search `s` param (compliance/_sheets/member.tsx); re-run `node ../work/round4/gen-tr-review.mjs` at the end; the gate's
db run includes tests/db/clock-coherence.test.ts, audit-ledger, audit-anchor, audit-verify-cut.


## HAND-OFFS FROM W1b (binding; details in P2-W1-CONTRACTS.md "W1b contracts")
**L-PROVIDER follow-up (sonnet):** the carve-out basis on screen. (a) `app/[locale]/(provider)/provider/_sheets/request.tsx`:
for a request whose consent was recorded under a standing carve-out (the consentView read model now carries the basis
and the notice; `lib/queries/provider/consents.ts` whitelistLetter must pass `consent_basis` and `notice` through), show
`requests.sheet.recordedByCarveOut` where the Consent/Refuse act would be, and no answer buttons; the row chip reads
`requests.row.carveOutRecorded`. (b) `components/transfers/consent-status.tsx` (ConsentStatus, used by the desk and the
customer transfer sheets): `transfers.consent.{recordedByCarveOut,basis,basisPerTransaction,basisCarveOut}` and on the desk
`desk.consents.{recordedByCarveOut,carveOutLetterNote}`. Keys exist EN+TR (C0b). Unit tests beside the components.
**L-GATE (opus):** budget rows from the orchestrator's report `work/round4/slot6/budgets-report.log` (BUDGETS_REPORT=1 run
after W1b): the prices pages P07s `/subscribe/[token]` and P07u `/unsubscribe/[token]` (census 49→51 is done by L-PRICES),
/login's outline 'Use a passkey', /mfa's 'Lost your phone?' + `?recovery=1` + `?cancel=<token>` states, /account/security's
Passkeys card, Settings › Security 'Passkeys' row, Compliance › Members search form, Records › Halts chip, the landing
closing section's form (a submit beside 'Request access' — landing.spec (f) already allows it), the index series page's one
'Publish today's calculation' act (index.spec / full-lifecycle already rewritten by W1b's fixer — read them, keep them),
the desk transfer sheet's Re-freeze control (desk lead only; no seeded exhibit). `e2e/journeys/passkey.spec.ts` (virtual
authenticator, spec in P2-W1-CONTRACTS.md L-AUTH) is yours. `tests/perimeter/sheets-swept.test.ts` SOURCE already includes
lib/routes.ts (keep). The 23 SHEET_DEBT kinds get gate-exhibit ids per the plan (#73).
**Integrator:** ALSO prune (if still present) index.series.{prepare,publish,publishConsequence,compute}; the CSV no-JS
journey (validate → 303 → Load) is L-GATE's; stale comments in lib/actions/register/order-form-handler.ts ('26 MB') and
settings/_sheets/upload.tsx ('CsvForm unchanged'); re-run `node ../work/round4/gen-tr-review.mjs` LAST. The `pnpm install`
that removes @ibm/plex-* must NOT run while `work/round4/e2e-slot.lock` exists (a production server is serving from
node_modules): wait for it with `python3 -c 'import time,os; [time.sleep(20) for _ in range(120) if os.path.isdir("/Users/cagancaliskan/Desktop/T&E/work/round4/e2e-slot.lock")]'`-style loop, then install.
**L-EMAIL:** write migration 0110 as `db/migrations/0110_staff_email_barrier.sql.draft` and rename it to `.sql` ONLY after
it applies cleanly on a clone through dbtest.sh — a Playwright slot may be resetting the e2e database while you work, and
every `*.sql` in db/migrations is applied by that reset.
**L-DOCS (W3) CONNECT LIST additions from W1b:** OpenRouter Activity-page CSV header (pin when documented or a customer
file arrives; a generations export would fill qty_reference), LiteLLM `metadata` JSON (cache split) stays unread until
documented; the 50M benchmark on a Neon branch; the `db-tr-locale` CI job needs the founder's first push.
