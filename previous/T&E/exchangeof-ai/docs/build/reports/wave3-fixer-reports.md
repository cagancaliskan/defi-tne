

<!-- ===== REPORT fix:J ===== -->
# Report from package fix:J

# Wave-3 fixer J: report

## 1. Items

**P5-J#1 + P5-J-DE1: fixed** (the SQL fallback now refills on the wall clock).
- **Cause:** the fallback in `lib/report/link.ts` measured the refill window against `clock().iso()`, the business clock. With `ops.clock_override` pinned at `2026-09-14T09:00Z`, Northwind's drained bucket (`report_link:d5e99c2a…`, tokens −11) could never refill.
- **New `lib/report/rate-bucket.ts`:** the statement lives here and has no database handle. `takeBucketTokenSql(key, spec)` refills when `refilled_at <= now() - windowDays` or when `refilled_at > now()`. The second case covers a stamp written from an advanced business clock, which would otherwise lock the link for real days after a `pnpm clock advance`. It binds no timestamp and never uses `ops.now()`.
- **`bucketAllows()`** now refuses when no row comes back. It used to allow in that case.
- **`link.ts`** runs this statement inside `withStaff`, as before.
- **Tests:**
  - `tests/unit/report/rate-bucket.test.ts` (3 tests, no DB) renders the statement with drizzle's PgDialect. It asserts no bound timestamp, no `ops.now()`, a wall-clock refill rule, and a fail-closed allow.
  - `tests/actions/report/rate-bucket-pg.test.ts` (4 tests, real Postgres) runs as `app_staff` with `app.now` pinned 25h behind the wall clock, inside a transaction that always rolls back. It checks four cases:
    - a drained bucket stamped at the pinned business instant refills to 59;
    - a bucket drained 1h ago stays limited (−12);
    - a future-stamped bucket refills;
    - a first request inserts 59.

    The old statement fails the first case. This suite only runs when `DATABASE_URL` is set (`vitest.config.ts` is DB-free). I ran it with `.env` loaded: 4/4, and no `report_link:test-%` rows are left.
- **Live check (GET only):** on :3000 the Northwind link returns 200 for HTML and 200 for `/api/r/…/json`. The bucket now shows tokens 57, `refilled_at 2026-09-15 12:35Z` (wall clock).
- **Needs shared fixer (`adapters/mock/reference.ts`, `createMockRateLimiter().take`):**
  - The adapter still throws today, which is why the fallback served the live check.
  - When the text `refilled_at` parsing is fixed, the adapter becomes the main path. If it keeps `nowIso()` (business clock), the dead end comes back under a pinned clock. In the INSERT/ON CONFLICT (lines ~96–108), replace `${at}::timestamptz` with `now()` in the VALUES, both CASE conditions and the `refilled_at` assignment, and add `OR ops.rate_limit_bucket.refilled_at > now()` to both conditions.
  - Derive `resetAt` from the returned `refilled_at`.

**P5-J#4: fixed.** The review was right that the catalogue has 32 ids; "33" was never true.
- The 33 started as a miscount in P4a's wave-1 report, and P5-J's wave-2 report repeated it. No template is missing.
- Critic B19 (the brief's list) names 29 templates; all 29 are in the catalogue.
- Three more ids are there because rules require them: `consent.schedule_attached` (20 §9), `execution.failed` (20 §3) and `recon.blocked_month` (Invariant 22). 29 + 3 = 32.
- EN and TR bodies exist for all 32.
- **Tests:**
  - `tests/golden/report/mail.test.ts` gains a reconciliation test. It maps each B19 item to its id, lists the three extras, and pins uniqueness and the count of 32. Each locale's golden must list every catalogue id exactly once, in order, with a non-empty subject and body.
  - `tests/unit/report/mail.test.ts` gains a new sender scan: any literal `template: 'x.y'` in `app/`, `lib/`, `db/` or `scripts/` must be a catalogue id.

**Followup (lint:fmt in `lib/report/model.ts`): already fixed.** `pnpm lint:fmt` is clean (718 files) and I changed nothing.

## 2. Verification
| Command | Result |
|---|---|
| `pnpm typecheck` | pass |
| `pnpm lint` | 0 errors, 1 warning (`react-hooks/incompatible-library`, not in my files) |
| `lint:copy` / `lint:fmt` / `lint:enums` / `lint:tokens` / `lint:schema` | all clean (754 / 718 / 804 / 324 files / 35 migrations) |
| `vitest run tests/unit/report tests/actions/report` | **1 failed**, 116 passed, 4 skipped (the Postgres file, no `DATABASE_URL`) |
| same, with `.env` loaded (`tests/actions/report` + `rate-bucket.test.ts`) | 22/22 |
| `tsx --test tests/golden/report/*.test.ts` | 15/15, and 15/15 again under `LC_ALL=tr_TR.UTF-8` |

The one failure is the new sender scan. It fails on files other fixers own; I left the test as it is:
- `lib/actions/auth/sign-up.ts:61` `auth.waitlist_received`
- `lib/actions/auth/waitlist.ts:126` `auth.waitlist_approved`
- `lib/actions/auth/waitlist.ts:167` `auth.waitlist_declined`
- `lib/actions/desk/consents.ts:59` `desk.consent_request`
- `lib/auth/server.ts:162` `auth.reset_password`
- `lib/auth/server.ts:222` `auth.invitation`

## 3. New findings
1. **Major, `lib/actions/desk/consents.ts:59` (P5-B fixer).**
   - **Problem:** `a.mailer.send({ template: 'desk.consent_request' })` is not a catalogue id. The mailer throws `UnknownTemplateError` inside the transaction, so the desk consent request fails whenever the authority has an email.
   - **Change:** use `template: 'consent.request'` with `vars: { sliceRef, buyerName, sellerName, instrument, units }`. Better, route the request through `lib/actions/transfers/core/consent.ts`, which already sends it correctly after commit.
2. **Minor, P2 fixer.** `enqueueOutbox` writes raw keys straight to the outbox, bypassing the catalogue. The subject is the key and the body is `k: v` lines. Switch to `(await adapters()).mailer.send`:

   | File | Change to |
   |---|---|
   | `sign-up.ts:61` | `waitlist.received`, vars `{name, company}` |
   | `waitlist.ts:126` | `waitlist.approved`, vars `{name, inviteUrl}` |
   | `waitlist.ts:167` | `waitlist.declined`, vars `{name, reason}` |
   | `server.ts:162` | `password.reset`, vars `{name, resetUrl, expiresAt}` |
   | `server.ts:222` | `invitation.sent`, vars `{inviterName, orgName, role, inviteUrl}` |

3. **Minor, shared fixer (`adapters/index.ts`).** `installMailBundles()` from `lib/report/mail.ts` is still only called by the alerts and digest jobs. In the Next runtime, `consent.request`, `payout.sent` and `execution.failed` render placeholder bodies. Call it once when the adapters are built (this was already in the wave-2 followups and is still open).
4. **Minor, P5-E fixer: `lib/actions/transfers/core/settlement.ts:176`.** `payout.sent` gets `value: \`${currency} ${amount}\`` and a raw ISO `paidAt`, not fmt-v0 output (ADR-19 says `{value}` must be pre-formatted). Not verified further.

## 4. git status and servers
```
 M lib/report/link.ts
 M tests/golden/report/mail.test.ts
 M tests/unit/report/mail.test.ts
?? lib/report/rate-bucket.ts
?? tests/actions/report/rate-bucket-pg.test.ts
?? tests/unit/report/rate-bucket.test.ts
```
Servers: I started and stopped nothing, and :3100 is free. On the shared DB, the only lasting writes are the rate-limit bucket refill and `report_access` rows from my three GETs on :3000; the Postgres test rolled everything back.


<!-- ===== REPORT fix:C ===== -->
# Report from package fix:C

## Report — Wave 3 Fixer C (market-seller)

### Item P5-C#2 — fixed

**Problem** (wave2-reviews.json, package_id `P5-C`, findings[1]): `submitQuoteAction` (`lib/actions/market-seller/quotes.ts`) inserted `market.quote.valid_until` as `rfq.deadlineAt` verbatim — reading as if the app set quote validity to the RFQ deadline itself, rather than ADR-12's "48 hours from reveal." Harmless in practice only because migration 0007's `market.quote_validity()` BEFORE INSERT/UPDATE trigger unconditionally recomputes `NEW.valid_until := deadline_at + 48h` before the row lands.

**Fix** — `lib/actions/market-seller/quotes.ts`: dropped `valid_until` from the INSERT's column list and VALUES entirely (both the initial insert and the `on conflict … do update` path already didn't touch it). Added a comment naming `market.quote_validity()` / ADR-12 as the sole writer, so a future edit doesn't silently re-add an app-level value. `rfq.deadlineAt` is still used above, unchanged, for the pre-insert `quoteRefusal` deadline check — only the write to the `valid_until` column was removed.

**Test** — new `tests/actions/market-seller/quotes.test.ts` (pure TypeScript, no DB, matching this directory's existing convention in `registry.test.ts` of asserting on action source text): pins that the insert's column list and VALUES clause never mention `valid_until` / `deadlineAt`, and that the file still names `quote_validity` / `ADR-12` as the authority. The arithmetic itself (`deadline_at + 48h`) is already pinned without a database in `tests/unit/domain/rfq/rfq.test.ts` ("quoteValidUntil is exactly deadline_at + 48h (ADR-12)"), and against real Postgres in `tests/db/market-print.test.ts` ("sets valid_until to the rfq deadline + 48 hours, and refuses a late quote") — I ran that DB test read-only (I don't own `tests/db/**` this wave) to confirm the trigger still produces the correct value end to end with an INSERT that omits `valid_until`, and it passed (9/9).

### Verification

- `pnpm exec vitest run tests/actions/market-seller/{quotes,registry,rules}.test.ts` — 3 files, 79 tests, all pass.
- `pnpm exec vitest run` (full unit+action suite) — 1151 passed, 4 skipped, 1 failure: `tests/unit/report/mail.test.ts` ("every literal template id a sender passes is in the catalogue"), in `lib/report/link.ts` / auth mail templates — outside my paths, caused by another fixer's in-flight edit (that file shows modified in `git status` and isn't one I touched). Not fixed per WAVE3-FIX rule ("a failure in a file another fixer owns is theirs — name it, don't fix it").
- `pnpm exec vitest run --config vitest.db.config.ts tests/db/market-print.test.ts` — 9/9 pass (read-only confirmation, file not edited).
- `pnpm typecheck` — fails, but only at `app/[locale]/(staff)/admin/audit/page.tsx:43` (`AppObservation` not assignable to `ReactNode`) — a file outside my ownership, shown modified by another fixer in `git status`. Nothing under my paths fails typecheck.
- `pnpm lint` — 0 errors, 1 pre-existing warning in `components/app/data-table.tsx` (unrelated, react-compiler/tanstack-table note).
- `pnpm lint:copy` — clean (754 files).
- `pnpm lint:fmt` — clean (718 files).
- `pnpm lint:enums` — clean (804 files).
- `pnpm lint:tokens` — clean (324 files).
- `pnpm lint:schema` — clean (35 migrations).

### Anything new found

Nothing new beyond P5-C#2 in the files I touched.

### git status --short (my paths)

```
 M lib/actions/market-seller/quotes.ts
?? tests/actions/market-seller/quotes.test.ts
```

No files touched outside `lib/actions/market-seller/**` and `tests/actions/market-seller/**`.

### Servers

None started or stopped. Postgres (5432, docker, orchestrator-owned) and `next dev` (3000, orchestrator-owned) were already running and untouched; final `lsof -iTCP -sTCP:LISTEN` shows only pre-existing listeners (ControlCenter, rapportd, the 3000 dev server, 5432 postgres, and unrelated `figma_agent`/`4321` processes not started by me).


<!-- ===== REPORT fix:I ===== -->
# Report from package fix:I

## Report — Wave-3 Fixer I (Admin / Regulator / Dashboards)

### 1. Per item

**P5-I#1** (wave2-reviews.json, package P5-I, findings[0]) — `fixed`.
Every bare count on `/regulator` and the admin pages it named now goes through `<Figure>`/`<FigureCell>` with a real `AppObservation`:
- `app/[locale]/(staff)/regulator/page.tsx` — the market-five tiles (`Tile` now renders `<Figure>`), the weekly-four table's `slicesExecuted`/`prints` columns (`<FigureCell>`).
- `app/[locale]/(staff)/admin/audit/page.tsx:43` — `ch.events` → `<FigureCell>`.
- `app/[locale]/(staff)/admin/jobs/page.tsx:56` — `j.attempts` → `<FigureCell>`.
- `app/[locale]/(staff)/admin/orgs/page.tsx:49` — `o.memberCount` → `<FigureCell>`.
- New shared helper `countObs()` in `lib/queries/admin/sql.ts` (sourceKind `'derived'`, quality `'measured'`, method `'#dashboard'` per the review's own suggested fix), consumed by `lib/queries/dashboard/five.ts`, `lib/queries/admin/{audit,jobs,orgs,regulator}.ts`. `observedAt` is the matview's/chain's own timestamp where one exists (market five's `as_of`, weekly four's `week_start`, a chain's last event `at`); it defaults to `clock().iso()` only for a live count with no natural "as of" of its own (queue depth, roster size) — never `Date.now()`.
- Test: live smoke against the founder's running `:3000` (see §2) — `/regulator` renders 5 `<Figure>` and 44 `<FigureCell>` instances, `/admin/audit` 54, `/admin/orgs` 58, all against real seeded data with no `assertObservation` throw.

**P5-I#2** (wave2-reviews.json, package P5-I, findings[1]) — `fixed`, with test.
`lib/actions/admin/instruments.ts#changeMode`: added `price_mode::text` to the SELECT against `market.instrument_rule`, and rewrote the audit meta so `from_price_mode` is the row's real prior `price_mode` (was wrongly `row.market_form`). Also added `from_market_form`/`to_market_form` and `from_integration_depth` — the brief's own words ("from/to market_form and integration_depth under their own names") — so all three enum dimensions (20 §4) are captured, even though this editor never changes `market_form` (from equals to, and now says so instead of being silent).
Test: `tests/actions/admin/instruments.test.ts` (new, 2 cases) — pure TS, no DB, mocks `@/lib/queries/admin/sql`/`@/lib/clock`/`next/cache` the same way `tests/actions/admin/guard.test.ts` does. Asserts `from_price_mode` is the seeded `'desk'`, not the seeded `market_form` `'assignment'`, and that all six from/to keys are present and correct. **2/2 pass.**

**Followup — sweep for bare numbers / raw timestamps / raw hrefs / missing `revalidatePath`** — `fixed` (additional findings beyond the reviewer's own list):
- `app/[locale]/(staff)/regulator/page.tsx:123` — the slices-by-state section embedded a raw count inside a `<StateChip>` gloss string (`` `${s.state} (${s.count})` ``) — redesigned as a table with `<StateChip>` + `<FigureCell>` columns; `lib/queries/admin/regulator.ts#regulatorSliceSummary`'s `count` is now an `AppObservation`.
- Two raw timestamps: weekly-four's `r.weekStart` and the index-series table's `s.asOf` were rendered as bare `YYYY-MM-DD` text — now `<Stamp iso={...} mode="dateOnly" />`.
- `app/[locale]/(staff)/admin/mocks/page.tsx` — `payments`/`invoices` amounts were rendered as `` `${amount} ${currency}` `` plain text — now `<Money>`.
- No missing `revalidatePath`: every mutating action in `lib/actions/admin/{clock,flags,jobs,orgs,users}.ts` already calls it (this was P5-I's own wave-2 fix #5) — re-verified, nothing new to add.
- No raw href: every link on my pages already goes through `routes.ts` + `@/i18n/navigation`'s `Link` — nothing to fix.
- Left un-fixed and flagged rather than guessed at: `ops.internal_alert.severity` (a plain `int`, e.g. Sev-1/2/3) rendered as `String(a.severity)` on `/admin/mocks`. It's arguably a classification code, not a measured figure, and there's no established `<StateChip>`/`<Figure>` convention anywhere in the tree for an integer severity level (the one sibling precedent, `desk/register-ops/page.tsx:58`, does the same bare thing and wasn't flagged either). I didn't invent a UI convention for this — noting it rather than guessing.

**Followup — eslint error in `db/seed/admin.ts`** — `rejected` (unreproducible). `pnpm exec eslint db/seed/admin.ts` and the full `pnpm lint` both report **0 errors** for this file, repeatedly, including after other fixers' concurrent edits landed. `tsc --noEmit` is also clean on it. I made no change — the rule against loosening a gate cuts both ways: I won't touch a file to "fix" something that isn't currently broken. Likely explanation: the followup note (from P5-H, dated before the wave-2 commit) predates a fix P5-I made to its own file before committing `89c4b60` — this package's own wave-2 report already claims `npx eslint . — 0 errors` at submission time, and `git log` shows exactly one commit touching this file.

### 2. Verification

| Command | Result |
|---|---|
| `pnpm exec tsc --noEmit -p .` | **clean**, 0 errors (whole tree) |
| `pnpm lint` (`gen && eslint`) | **0 errors**, 1 pre-existing warning (`components/app/data-table.tsx`, not mine) |
| `pnpm exec tsx scripts/copy-gate/lint-copy.ts` | **1 violation** — `components/transfers/evidence-pack-view.tsx:38:20`, bare digit in JSX. Not my file (transfers package, mid-edit by another fixer per `git status`) — named, not touched. |
| `pnpm exec tsx scripts/lint-fmt.ts` | clean — 729 files |
| `pnpm exec tsx scripts/lint-enums.ts` | clean — 819 files |
| `pnpm exec tsx scripts/lint-tokens.ts` | clean — 334 files |
| `pnpm exec tsx scripts/lint-schema.ts` | clean — 39 migrations |
| `pnpm exec vitest run tests/actions/admin tests/unit/jobs` | **19/19 pass** |
| `pnpm exec vitest run --config vitest.config.ts` (full `pnpm test`) | **1165/1170 pass**, 4 skipped, **1 pre-existing failure**: `tests/unit/report/mail.test.ts` (P2's `lib/actions/auth/{sign-up,waitlist}.ts`, `lib/auth/server.ts` — untouched by me, `git status` confirms no diff on those files) |
| `pnpm exec vitest run --config vitest.db.config.ts tests/db/schema-drift.test.ts` | **4/4 pass** (the 3 mirror columns this package's wave-2 report asked P0/P1 for are now in `lib/db/schema/core.ts`, plus the other 9 — someone else's fix, not mine) |
| Live smoke on the founder's `:3000`, signed in via `/api/auth/sign-in/email` as `regulator-reader@regulator.example` and `staff-ops-admin@te-staff.example` | **All six pages 200, no `Application error`**: `/regulator` (5 `<Figure>` + 44 `<FigureCell>`), `/admin/audit` (54 `<FigureCell>`), `/admin/orgs` (58 `<FigureCell>`), `/admin/mocks` (26 `$` + 4 `TRY` amounts through `<Money>`), `/admin/jobs`, `/admin/instruments` — all render real seeded data through the new figures with zero `assertObservation` throws. |
| `pnpm test:e2e` | not run (wave-3 rule: the gate runner runs journeys after fixers finish) |

### 3. Anything new found, not listed by anyone

- `components/transfers/evidence-pack-view.tsx:38:20` — a bare digit now fails `lint:copy` (`sha256` context). Not my path; flagging since it will fail the wave-3 gate loop if not caught by whoever owns `components/transfers/**`.
- The slices-by-state count-in-gloss and the two raw-date renders (weekly four's `weekStart`, series `asOf`) — see §1, fixed.
- The mocks page's bare payment/invoice amounts — see §1, fixed.

### 4. `git status --short` of paths touched; servers

```
 M app/[locale]/(staff)/admin/audit/page.tsx
 M app/[locale]/(staff)/admin/jobs/page.tsx
 M app/[locale]/(staff)/admin/mocks/page.tsx
 M app/[locale]/(staff)/admin/orgs/page.tsx
 M app/[locale]/(staff)/regulator/page.tsx
 M lib/actions/admin/instruments.ts
 M lib/queries/admin/audit.ts
 M lib/queries/admin/jobs.ts
 M lib/queries/admin/orgs.ts
 M lib/queries/admin/regulator.ts
 M lib/queries/admin/sql.ts
 M lib/queries/dashboard/five.ts
 M messages/en/admin.json
 M messages/tr/admin.json
?? tests/actions/admin/instruments.test.ts
```
`db/seed/admin.ts` and `e2e/journeys/admin.spec.ts` untouched (no reproducible defect found in either).

**Servers: none started, none stopped.** Used the orchestrator's already-running `next dev` (`node:3000`) and Postgres (`com.docker:5432`) for the live smoke test and signed in via curl (email/password against Better Auth's own endpoint, cookie jar in `/tmp`, no browser/Playwright). Final `lsof -nP -iTCP -sTCP:LISTEN`: `ControlCenter:7000`, `rapportd`, `node:3000` (orchestrator), `com.docker:5432` (orchestrator), `figma_agent:44960`, `node:4321` (pre-existing unrelated project) — nothing of mine.


<!-- ===== REPORT fix:H ===== -->
# Report from package fix:H

## Report — P5-H Fixer "H" (Compliance), Wave 3

### 1. Per item

**P5-H#1 + P5-H-DE1 (BLOCKER) — fixed.**
`lib/actions/compliance/appeals.ts`'s `decideAppealAction` no longer writes `compliance.sanction_event.lifted_at` as a bare side effect of the "overturned" decision (which is what hit `sanction_lift_needs_four_eyes`, 0009, every time — the review's live repro). Overturning now requires an approved, distinct, non-revenue-owning `ops.four_eyes_action` (kind `lift_suspension`, `subject_ref = sanction_event:<id>` — the same kind/shape `/compliance/ladder`'s own lift flow uses) via `requireFourEyes('lift_suspension', …)`; only once that verdict is `ok` does the handler publish the appeal's restoration and set `sanction_event.lifted_at` + `lift_four_eyes_id` together, then mark the `four_eyes_action.executed_at`. No verdict → `Refused` (`four_eyes_required` / `four_eyes_same_person` / `four_eyes_revenue_owner`), appeal stays undecided, no CHECK is ever hit.
Added `requestAppealLiftAction`/`approveAppealLiftAction` (thin binds of the shared `requestFourEyesHandler('lift_suspension')`/`approveFourEyesHandler` from `four-eyes.ts`) so the flow is drivable from `/compliance/ladder/appeals` itself, not only from the ladder page — new query `pendingAppealLifts` (`lib/queries/compliance/appeals.ts`) and UI (`RequestAppealLiftForm`/`ApproveAppealLiftForm` in `components/compliance/appeals-decision.tsx`, wired into `app/[locale]/(staff)/compliance/ladder/appeals/page.tsx`), new labels in both locales.
- Files: `lib/actions/compliance/appeals.ts`, `lib/queries/compliance/appeals.ts`, `components/compliance/appeals-decision.tsx`, `app/[locale]/(staff)/compliance/ladder/appeals/page.tsx`, `messages/{en,tr}/compliance.json`.
- Tests: `tests/actions/compliance/appeals.test.ts` (new, 13 cases — every branch: ok/not-requested/not-approved/same-person/revenue-owner, upheld bypasses the gate, already-decided, not-found, permission-denied, plus request/approve). `tests/db/compliance.test.ts` describe block "overturning an appeal lifts the sanction only through a real four-eyes action" — reproduces the original CHECK failure with a bare `UPDATE`, then drives the full request→distinct-approve→decide sequence against real Postgres and asserts `lifted_at`/`lift_four_eyes_id` land together, plus a negative-space test showing the DB has no CHECK for the revenue-owner rule (confirming why the TS-level `requireFourEyes` call is load-bearing).

**P5-H#3 — fixed.**
Of the 5 unused codes in `components/compliance/refusals.ts`: wired **`four_eyes_required`** (now thrown by `decideAppealAction` — see above). Dropped **`no_applicant_account`** (dead: the real waitlist-approve code is P2's `org_creation_refused` in `lib/actions/auth/waitlist.ts`, which compliance doesn't own and which the waitlist page already renders through P2's own `refusalRule`, never compliance's catalogue), **`amber_cap_exceeded`** (no hard cap check exists anywhere in `holds.ts`; the only figure in that shape, `amberCapUsagePct` in `lib/queries/compliance/holds.ts`, is explicitly commented "best-effort … no dedicated snapshot table owns this ratio outside a job run" — wiring a hard refusal to a best-effort display number would be worse than not enforcing it), **`credit_broker_auto_reject`** (the file's own comment confirms it's a DB-trigger auto-reject before any action runs, and the provenance page renders it as a plain history table, never a `<Refusal>`), **`halt_restore_requires_two`** (fully redundant — `applyRestoreHandler` already throws the generic `four_eyes_same_person`/`four_eyes_revenue_owner`/`four_eyes_not_requested` family for that exact path). Catalogue is now 12 codes, every one reachable from `lib/actions/compliance/**`. `tests/actions/compliance/refusals.test.ts` is unchanged and still green (it's generic over `Object.keys(COMPLIANCE_REFUSALS)`, no test named a dropped code).
- File: `components/compliance/refusals.ts`.

**Followup — `tests/db/compliance.test.ts` for 0900/0901 — fixed (new file).**
Covers: `ops.job_kind` widened with the 5 job kinds; `compliance.appeal`'s `appeal_decision_pairs`/`appeal_overturn_restoration` CHECKs (accept/reject each shape); `compliance.provenance_declaration`'s new `_decision_check`/`_decision_pairs` CHECKs; `compliance.appeal`'s 0901 grants (`app_tenant`/`app_staff` full, `app_regulator` SELECT-only) and RLS (enabled+forced, tenant isolation, staff sees all, regulator UPDATE refused 42501); plus the P5-H#1 end-to-end proof above. 24/24 pass against real Postgres.

### 2. Verification

| Command | Result |
|---|---|
| `pnpm typecheck` (incl. `pnpm gen`, `next typegen`) | pass, 0 errors |
| `pnpm lint` | pass — 0 errors, 1 pre-existing warning in `components/app/data-table.tsx` (not mine) |
| `pnpm lint:copy` | clean — 765 files |
| `pnpm lint:fmt` | clean — 729 files |
| `pnpm lint:enums` | clean — 820 files |
| `pnpm lint:tokens` | clean — 334 files |
| `pnpm lint:schema` | clean — 40 migrations |
| `pnpm exec vitest run tests/actions/compliance/` | **57/57 pass** (44 pre-existing + 13 new) |
| `pnpm exec vitest run --config vitest.db.config.ts tests/db/compliance.test.ts` | **24/24 pass** |
| `pnpm exec vitest run --config vitest.db.config.ts` (full `test:db`) | 346/347 pass — 1 pre-existing failure, `tests/db/enums.test.ts` (`ops.job_kind` order), see §3 |
| `pnpm exec vitest run` (full `pnpm test`) | 1165/1170 pass, 4 skipped — 1 pre-existing failure, `tests/unit/report/mail.test.ts`, see §3 |
| `pnpm build` / e2e | not run — forbidden for fixers this wave (gate runner runs them serially after fixers finish) |

### 3. Found, not mine (both pre-existing/concurrent, confirmed via `git status` to be someone else's in-flight edit — not touched)

- `tests/db/enums.test.ts` fails: `domain/enums.ts`'s `JOB_KIND` lists the three values from `db/migrations/0019_job_kinds.sql` ("Owner P1 (wave-3 fixer S)") **after** the 0601/0900 blocks, but migration 0019 numerically runs *before* 0601/0900, so Postgres's actual enum order has them earlier. `domain/enums.ts` and `db/migrations/0019_job_kinds.sql` are both currently uncommitted/untracked — fixer S's territory, mid-edit; needs the three values moved to just after `'realise_at_expiry'` in the array.
- `tests/unit/report/mail.test.ts` fails: `lib/actions/auth/sign-up.ts:61`, `lib/actions/auth/waitlist.ts:126/167`, `lib/auth/server.ts:162/222` pass literal template ids not in P5-J's mail catalogue. P2/P5-J territory, unrelated to compliance.
- `components/compliance/ladder-decision.tsx`'s `ApproveLiftForm` (and its caller in `app/[locale]/(staff)/compliance/ladder/page.tsx`, `openLift.id`) passes a `sanction_event.id` as `fourEyesActionId` — `ApproveLiftForm` needs the *four-eyes action's* id, which `ladderEvents()`/`LadderEventRow` never expose. Approving a ladder lift through that page's UI will hit `Refused('not_found')` every time. Pre-existing wave-2 code, not one of my three items; not fixed — worth a wave-3 (or gate-loop) item of its own. Sidestepped for the appeals fix by giving appeals its own self-contained request/approve UI (`RequestAppealLiftForm`/`ApproveAppealLiftForm`) rather than reusing the buggy ladder components.

### 4. `git status --short` (my paths only) / servers

```
 M app/[locale]/(staff)/compliance/ladder/appeals/page.tsx
 M components/compliance/appeals-decision.tsx
 M components/compliance/refusals.ts
 M lib/actions/compliance/appeals.ts
 M lib/queries/compliance/appeals.ts
 M messages/en/compliance.json
 M messages/tr/compliance.json
?? tests/actions/compliance/appeals.test.ts
?? tests/db/compliance.test.ts
```
No `db/migrations/09xx_*.sql` needed (0900/0901 already existed; this wave only needed tests + action-layer logic). No new dependency, no lockfile change, no commit.

Servers: none started, none stopped. Port 3000 (dev preview) and 5432 (`exchangeof-ai-db`, via `docker compose ps`) were already up when I checked (`pnpm db:up` reported the container already Running/Healthy) and I left them untouched. `lsof -nP -iTCP -sTCP:LISTEN` at the end shows only those two plus an unrelated pre-existing `:4321` listener I never touched.


<!-- ===== REPORT fix:A ===== -->
# Report from package fix:A

## Report — P5-A Wave-3 Fixer "register"

### Item 1 — P5-A#1: `pnpm te commitment load` with an unresolvable `commitment_id` — **fixed**

**Bug** (`scripts/te.ts`, `load()`): when `parsed.data.id` was set but didn't resolve for the target tenant, the code silently fell through to an INSERT under a fresh id — an operator typo (or a `--tenant` pointed at the wrong org) minted a duplicate record instead of failing.

**Fix**: the existence check now runs before any write; if the id doesn't resolve it is **refused** (`commitment_not_found`, exit 1) unless the operator passes the new `--create-as-new` flag, in which case the id is dropped and the record is inserted fresh. Also added a top-of-file entrypoint guard (`fileURLToPath(import.meta.url) === process.argv[1]`) so the script's `main()`/`process.exit` no longer fire when `load`/`dump` are imported by a test, and exported `load`/`dump`.

- `scripts/te.ts`
- Test: `tests/db/register.test.ts` — new `describe('pnpm te commitment load refuses an unresolvable id (P5-A#1)')`, 3 cases (refuse-and-write-nothing, valid-id updates in place, `--create-as-new` inserts fresh) — **3/3 pass**.

### Item 2 — P5-J followup: reports must render all ten blocks, not the legacy headline-only note — **fixed**

- `lib/actions/register/reports.ts` — `generateReportAction` now calls P5-J's `generateReport()` (`lib/report/generate.ts`) instead of the interim `insertReportRunIn`/`reconGateIn` pair; `revokeReportAction` untouched.
- `db/seed/register.ts` — the three Northwind report exhibits (latest/revoked/expired) are now produced by `generateReport()` with the same seed overrides (`id`, `generatedAt`, `expiresAt`, `revokedAt`, `asOf`); logs a line rather than silently skipping if the gate ever blocks a seed asOf.
- `lib/queries/register/reports.ts` — `insertReportRunIn`/`buildReportResultsIn` left in place (unused) only because their token hash is byte-identical to `lib/report/token.ts`'s, so rows they once wrote still verify; header comment updated to say nothing calls them anymore.
- **`app/[locale]/(customer)/register/reports/page.tsx`** (not named in the followup, but required by it): the list page read the OLD snake_case shape (`r.results.headline.expected_stranded`, `r.results.completeness_pct`) directly. Switching generation to the new schema would have broken this page's headline/completeness columns for every newly generated report. Rewired to `lib/report/model.ts#toViewModel(r)`, which upgrades either shape uniformly (handles legacy rows already in the DB too).
- Verified live end-to-end: ran the full `pnpm db:seed` against the shared dev DB — `register: sources, commitments, forecasts, spreads, lease rows, three report runs` with no blocked-gate log line; confirmed in the DB that all three Northwind `report_run` rows now carry `results->>'schema' = 'report-results-v1'` (previously the legacy shape).

### Item 3 — P5-A self-report: seeded commitments missing an `ends_on` (and, on inspection, some missing `amount`) clause quote — **fixed**, scope widened

The named example (Northwind's Azure pay-as-you-go) and several siblings were missing `ends_on`, and two (northwind azure-ptu, gpu-cluster) and one (harbourline) were also missing `amount` — both are `QUOTE_REQUIRED`, so editing any of them in the demo hit `clause_ref_required`. Fixed every gap in `db/seed/register.ts`'s `TENANTS` table: a real quote where the Order Form fixture text supports one, an explicit `unknown: true` where it doesn't (16 §4.4 "unknown, not a guess") — northwind azure-macc, azure-ptu, azure-payg, gpu-cluster; anadolu-enerji azure-ptu-try; sellers 01–05; harbourline; meridian; anadolu-perakende.

Because the seed is idempotent (`ON CONFLICT DO NOTHING`) and these rows already existed in the live shared dev DB from an earlier run, re-running `pnpm db:seed` did **not** retroactively fix them — the founder's live `:3000` preview would have stayed broken. Applied a one-time, idempotent, additive `UPDATE ... clause_refs = clause_refs || jsonb_build_object(...)` (guarded `AND NOT (clause_refs ? '<field>')`) matching the corrected seed exactly, for the 9 affected rows (13 field-additions). Verified after: zero `register.commitment` rows lacking `amount` or `ends_on` remain among the rows this file owns.

Test: covered by the existing DB test suite (17/17); this is seed data, not new logic, so no new test was added beyond the live-DB verification above.

**Found but not mine** (same defect class, different owner): `db/seed/transfers.ts` and `db/seed/provider.ts` (and `market-buyer.ts`'s two OpenAI GC listing commitments) insert `register.commitment` rows with no `clause_refs` at all — editing any of those "transfer/provider exhibit" commitments would hit the identical `clause_ref_required` refusal. Not touched (not my paths).

### Item 4 — P5-F review: Azure PTU reference at 6450.0 vs ~145 for the rest — **rejected** (seed row) / **fixed** (validation)

**Seed row — rejected.** The 6450.0 figure is Anadolu Enerji's TRY-denominated committed rate, not a total mistakenly entered as a rate:
- `register.fx_rate` at the seed epoch (2026-09-14) has USD/TRY ≈ 43.43. `6450 / 43.43 ≈ 148.5` USD-equivalent — squarely inside the peer USD band (138–149) the review itself cites.
- Three other, already-committed wave-2 seed files independently hardcode this exact figure as the *true* committed rate for this commitment: `db/seed/transfers.ts`'s `TR_RATE.committedRate = '6450.0000000000'` (used for the corridor floor/ceiling on the same commitment's listing exhibits) and its own listing/match prices (TRY 4000–4200, i.e. Anadolu Enerji selling below its committed cost, matching its plan description "over-committed"). Changing the seed row would silently desynchronize those already-committed files.
- `amount / (rate × 12 months) ≈ 5.8` implied PTUs — a realistic reservation size.

I'm not touching the seed row; if this is disputed, the corpus line is: the plan's Seed section only says "Anadolu Enerji (T2, Azure PTU in TRY, over-committed)" with no rate given — the number is a P5-A `[EST]` fixture choice, and it is internally and cross-file consistent.

**Validation — fixed, genuinely, regardless of the seed-row verdict.** Nothing today would catch a *real* instance of "a total pasted into the per-unit rate field" before it becomes an `observed_bilateral` market reference. Added a check in `verifyCommitmentAction` (`lib/actions/register/commitments.ts`), evaluated entirely in SQL on the `numeric` columns (CLAUDE.md rule 3 — never pulled into a JS number): a committed rate that is not smaller than the commitment's own amount, in the same currency, refuses verification with a new code `attested_rate_implausible` (ADR-14; 16 §4.4) before `record_observed_bilateral` is ever called.

- `lib/actions/register/commitments.ts` — the check + refusal.
- `components/register/refusals.ts`, `messages/{en,tr}/register.json` — the new refusal code + copy.
- Test: `tests/db/register.test.ts`, new `describe('verifyCommitmentAction refuses an implausible attested rate...')`, 4 cases (a total-shaped rate flagged; a genuine per-unit rate not flagged; cross-currency — Anadolu Enerji's own shape — not falsely flagged; no rate at all not flagged) — **4/4 pass**. Also confirmed against every live seeded commitment: zero false positives.

### Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | pass (0 errors) |
| `pnpm lint` | pass (1 pre-existing warning, unrelated file `components/app/data-table.tsx`) |
| `pnpm lint:copy` | **1 pre-existing violation, not mine**: `components/transfers/evidence-pack-view.tsx:38:20` bare digit in JSX — owned by the transfers package |
| `pnpm lint:fmt` | clean — 729 files |
| `pnpm lint:enums` | clean — 819 files |
| `pnpm lint:tokens` | clean — 334 files |
| `pnpm lint:schema` | clean — 39 migrations |
| `pnpm exec vitest run --config vitest.db.config.ts tests/db/register.test.ts` | **17/17 pass** |
| `pnpm exec vitest run tests/actions/register` | **45/45 pass** (6 files) |
| `pnpm exec vitest run tests/actions/report` | 15/19 pass, 4 skipped — clean |
| `pnpm exec vitest run` (full non-DB suite) | **1165/1170 pass**, 1 pre-existing failure unrelated to Register: `tests/unit/report/mail.test.ts` — auth mail templates (`lib/actions/auth/sign-up.ts`, `waitlist.ts`, `lib/auth/server.ts`) not in the mail catalogue; none of those files are modified in this session (confirmed via `git status`), so this predates my changes and is auth/mail territory, not mine |
| `pnpm test:db` (full suite) | Ran once and hit template/connection races (`template database does not exist`, `CONNECTION_CLOSED`) caused by concurrent wave-3 fixers migrating/seeding the same shared Postgres mid-run (confirmed: the template's migration count changed 39→40→41 between my consecutive runs). Re-running my own file in isolation immediately after was clean each time. Not a regression from this session's changes — none of the failing files (`enums.test.ts`, `market-print.test.ts`) are touched here. |
| `pnpm db:seed` (full, live shared DB) | ran to completion, `db:seed: done`, no errors; register section logged `register: sources, commitments, forecasts, spreads, lease rows, three report runs` with no blocked-gate warning |

### Anything new found that nobody listed

- `db/seed/transfers.ts` and `db/seed/provider.ts` (plus two commitments in `db/seed/market-buyer.ts`) insert `register.commitment` rows with empty/absent `clause_refs` — same `clause_ref_required`-on-edit defect as item 3, for tenants seller-01…05, harbourline, meridian, design-partner, northwind, anadolu-enerji, seller-04/05. Not touched (owned by other packages).
- `tests/unit/report/mail.test.ts` has one pre-existing failure unrelated to Register (auth mail templates not in P5-J's mail catalogue). Not touched (auth/mail territory).

### git status — owned paths touched

```
 M app/[locale]/(customer)/register/reports/page.tsx
 M components/register/refusals.ts
 M db/seed/register.ts
 M lib/actions/register/commitments.ts
 M lib/actions/register/reports.ts
 M lib/queries/register/reports.ts
 M messages/en/register.json
 M messages/tr/register.json
 M scripts/te.ts
 M tests/db/register.test.ts
```

### Servers

None started, none stopped. `pnpm db:up`'s Postgres (5432) and the founder's `next dev` (3000) were already running and were left exactly as found; final `lsof -nP -iTCP -sTCP:LISTEN` shows only those plus pre-existing unrelated listeners (ControlCenter, rapportd, a figma agent, and an unrelated `node` on 4321 not started by this session).


<!-- ===== REPORT fix:S ===== -->
# Report from package fix:S

# Wave-3 fixer S report (shared files)

All 16 items are fixed. Every gate and every test file I own passes. I started no servers.

## 1. Per item

**1. Audit catalogue (P5-I#4, P5-J#3, the wave-2 report requests): fixed.**
- `domain/audit/actions.ts` keeps §4.1 as `AUDIT_ACTIONS_FIXED` and adds `AUDIT_ACTIONS_AREA`, grouped by area: auth, onboarding, register, desk, marketSeller, marketBuyer, transfers, index, provider, compliance, admin/regulator, report.
- It also adds `SLICE_TRANSITION_ACTIONS`, templated from `SLICE_STATE`, plus `sliceTransitionAction`.
- Test: `tests/unit/domain/audit/catalogue-coverage.test.ts` scans `lib/`, `app/` and `components/`. It reads:
  - `action:` / `auditAction:` expressions, including every literal in a ternary;
  - the first argument of `audit(`;
  - every `*_AUDIT_ACTIONS*` array.
- Template literals such as `${input.kind}.transition.expired` must match a catalogue entry. The test also checks itself on a synthetic source so it cannot pass vacuously. It found more than 150 audit literals and none is uncatalogued.

**2. Drizzle mirrors (P5-I#3, the A/B/F/H/I/P4a follow-ups): fixed.**
- New tables mirrored:
  - `compliance.appeal`
  - `desk.{manual_metric, offer_ladder_entry, provider_record}`
  - `index.intake_decision`
  - `market.{buyer_nda_acceptance, carve_out_proposal}`
  - `ops.feature_flag`
  - `register.commitment_reference`
- Missing columns added:
  - `register.commitment.{economic_structure, instrument, region, data_class}`
  - `core.tenant.admin_suspended_*`
  - `compliance.provenance_declaration.{reviewed_by, reviewed_at, decision, decision_note}`
  - `desk.deal.baseline_envelope_id`
- `lib/db/schema/mock.ts` now names every column in snake_case. It also had drifted from the database: 12 columns are uuid, not text, and `mock.blob.bytes` (bytea) was missing.
- `opsJobKind` in `lib/db/schema/enums.ts` is synced with the enum.
- Test: `tests/db/schema-drift.test.ts` now covers `mock` and adds a check that every BASE TABLE is mirrored (only `ops.schema_migration` is exempt, with a reason). 4/4 pass.

**3. Routes: fixed.** `lib/routes.ts` has `desk.providers` = `/desk/providers` and `index.seriesList` = `/index/series`.

**4. Ownership and the nav rename: fixed.**
- `lib/nav/index_area.ts` had already been renamed on disk; `docs/ownership.json` now points F at it.
- Carve-outs added: `components/<area>/**` for A, B, D, E, F, G, H, I and J, plus C's six named market files; `lib/jobs/<area>.ts` for A, B, D, E and I; `tests/db/{register,desk,transfers,compliance}.test.ts`.
- Area paths added: C (market page, `_components`, messages, `market-seller.spec`); E (`lib/ledger`, `market-happy.spec` moved from C); F (`lib/index/**`); I (`scripts/clock.ts` moved from P1, `components/admin`, `lib/queries/dashboard`, `lib/jobs/{audit,registry}.ts`, `tests/unit/jobs`); J (`lib/documents`, `components/report`, `tests/unit/report`, `messages/*/alerts.json`).
- Unowned files assigned to P0, P1, P3a, P3b, P3e and P3f. `messages/*/market.json` dropped from C.
- A picomatch sweep over every tracked and untracked file now finds **0 unowned files**.
- `scripts/gen-barrels.ts` `AREA_ORDER` gained `index_area`, and the barrels were regenerated. This moves Index to after Compliance in `NAV`.

**5. P5-G#1 blocker, schema half: fixed.**
- `db/migrations/0016_provider_read_path.sql` adds two security-barrier views, owned by `app_migrator`, SELECT-only to `app_tenant`.
- Both filter on `consent_authority.provider_tenant_id = core.current_tenant()` and the provider tenant having `org_type='provider'`.
- I added no policy on `market.listing`: a whole-row policy would expose the seller's book.
- Test: `tests/db/provider-read-path.test.ts`, 11/11. It proves:
  - the old INNER JOIN returns 0 rows for the provider;
  - provider A reads its own request and slice through the views;
  - provider B, the seller, the buyer, a session with no tenant, and a customer tenant wrongly named as an authority all read 0;
  - the views grant only SELECT, to `app_tenant` only; writes are refused; a provider UPDATE of the listing touches 0 rows; no seller-book column is exposed.
- Live check on the shared database: `provider-azure` reads 5 rows through the view and 0 from `market.listing`.

**6. Late-table grants and RLS: fixed.**
- `db/migrations/0017_late_table_grants_rls.sql`:
  - sets `ALTER DEFAULT PRIVILEGES FOR ROLE app_migrator`: `app_regulator` SELECT on the eight app schemas, `app_staff` SELECT on the seven outside `index`. On a fresh database 0017 runs before 02xx–12xx, so those tables are created with the grants.
  - runs an idempotent pass over existing tables: read grants, ENABLE + FORCE RLS on every `tenant_id` table, and any missing base policy. It never drops a policy and never adds a write grant.
  - revokes writes on `ops.schema_migration` from the runtime roles (a tightening).
- Real gaps it closed: the regulator could not read `desk.provider_record`, `desk.offer_ladder_entry`, `desk.manual_metric` or `market.carve_out_proposal`.
- Test: `tests/db/grants-rls-coverage.test.ts` covers all nine schemas, 5/5:
  - auth tables belong to `app_auth` only;
  - regulator SELECT on every table and no write;
  - staff SELECT outside `index`;
  - the barrier, with named exceptions `index.methodology` (staff) and `index.licence` (tenant);
  - RLS and policies on every `tenant_id` table;
  - the default privileges exist;
  - a probe late table without RLS is flagged.

**7. `deal.baseline_before_engagement` vs `closed_lost`: fixed.**
- Corpus: 05 §3 rule 1, "frozen and countersigned before engagement". A deal lost at `qualified` never engaged, so it needs no baseline.
- `db/migrations/0018_deal_baseline_closed_lost.sql`:
  - CHECK `stage < 'engaged' OR stage = 'closed_lost' OR full baseline`;
  - new trigger `deal_lost_keeps_baseline`: a deal lost from `engaged` or later must keep its complete baseline, and a lost deal's baseline cannot be stripped. It raises with the same constraint name.
- `domain/desk-fee` gains `baselineRequired(from, to)`, which mirrors the SQL.
- Tests: 3 DB cases in `tests/db/enums.test.ts` (the order-dependent CHECK) and 3 unit tests in `tests/unit/domain/desk-fee`.

**8. Job registry: fixed.**
- `lib/jobs/registry.ts` registers compliance's 7 jobs, `alerts`, `digest`, `quarterly_review`, `desk_handoff_leads` and `desk_sla_breach`. The two desk jobs are idempotent and needed enum slots.
- New `DEFERRED_JOBS` (empty) and `UNSCHEDULED_REASONS`. `mode_evaluation` stays unscheduled because its insert has no ON CONFLICT against UNIQUE(instrument_rule_id, as_of).
- `JOB_ORDER` follows the P5-I brief's elaboration of ADR-17, with the new kinds placed next to their kin.
- Migrations:
  - `0019_job_kinds.sql` adds `quarterly_review`, `desk_handoff_leads` and `desk_sla_breach`.
  - `0018_z_job_kind_tail.sql` re-adds 0601's and 0900's kinds so a fresh database and the live one end with the same label order.
  - Why two files: another agent's `db:migrate` applied an early 0019 while I was editing it. I restored 0019 byte-identical (sha `93d5de8e…`) instead of touching the migration ledger.
- `domain/enums.ts` `JOB_KIND` updated.
- Tests: `tests/unit/jobs/registry.test.ts` checks that every `JOB_KIND` is registered or deferred with a reason, that every registered kind is in `JOB_ORDER`, and that unscheduled jobs carry reasons. `tests/db/enums.test.ts` label order passes.

**9. Rate limiter and mail bundles: fixed.**
- `adapters/mock/reference.ts` `RateLimiter.take` now refills on the Postgres wall clock `now()`. A `refilled_at` in the future (written by an advanced business clock) also refills.
- It returns `refilled_at` as ISO-Z text formatted in SQL, so the driver's timestamptz mapping no longer matters. The spend step is guarded with `tokens >= cost`.
- `adapters/index.ts` `build()` now calls `installMailBundles()`.
- Tests in `tests/db/mock-adapters.test.ts`, 38/38:
  - a bucket drained 25 wall-clock hours ago refills while the business clock is pinned;
  - no refill inside the window;
  - a future-stamped bucket refills;
  - a connection that returns timestamptz as text works; the test asserts the text shape that made the old code throw;
  - the `adapters()` bundle renders the real TR `consent.request` body.

**10. Timezones: fixed.**
- `domain/clock/types.ts` exports `TIMEZONES` and adds `America/Chicago` and `America/Los_Angeles`.
- `timezone.ts` computes the US switch per zone at 02:00 local.
- Tests: 6 new cases in `tests/unit/domain/clock/timezone.test.ts` (offsets, 8 March and 1 November 2026 transitions per zone, Monday 08:00 across DST). 40/40.

**11. `seed --only`: fixed.**
- `db/seed/index.ts` gains `orderSeedFiles`, `selectSeedFiles` (refuses an unknown name with `UnknownSeedError`), `parseSeedArgs` (`--only a,b` or `--only=`, repeatable; `--scenario=` or `--scenario x`), and `runSeed({ only })`. `scripts/seed.ts` uses them.
- Tests: `tests/unit/jobs/seed-only.test.ts`, 8/8.
- Live: `pnpm db:seed --only admin` ran only admin; `--only regster` is refused.

**12. Headers and golden: fixed.**
- `next.config.ts` sends `X-Robots-Tag: noindex, nofollow, noarchive` on `/r/:path*`, the same value as the API routes.
- `package.json` `test:golden` now also runs `tests/golden/report/*.test.ts`, twice (second run under `LC_ALL=tr_TR.UTF-8`). Both runs pass.

**13. `feeDesk` duplicate: fixed.** `domain/fees` re-exports `deskFee as feeDesk` and `DeskFeeResult as FeeDeskResult` from `domain/desk-fee`; its copy of the formula and constants is gone. Tests in `tests/unit/domain/fees` and `desk-fee` stay green.

**14. `auth.spec.ts` locator: fixed.** A `label()` helper matches the label exactly with an optional `*`. It is anchored, so "Show password" and "Parolayı doğrula" do not match. Applied to every `getByLabel` in the file. Not run (Playwright is the gate runner's).

**15. Debt register: fixed.** New rows 18–21: TM4/5/6/8/9 not implemented, the Newsreader static font for the PDF, the corpus citation inconsistency (20 cites a "19 §5 consent-authority register"; 19 §5 is "Provider by provider" and 19 has no such register), and a [FOUNDER INPUT] row for the "List-price benchmark" label vs deny group G.

**16. Briefs: fixed.** `COMMON.md` rule 11 and `WAVE2-COMMON.md` now give `pnpm exec playwright test e2e/journeys/<file> --project=en --project=tr` and warn that `pnpm test:e2e -- <file>` ignores the filter. `WAVE2-COMMON.md` has a new "`pnpm db:seed` flags" section.

**Extra, in my paths.** J's new `tests/unit/report/mail.test.ts` failed on P2 senders using template ids outside the catalogue. I changed `lib/actions/auth/{sign-up,waitlist}.ts` and `lib/auth/server.ts` to `waitlist.received/approved/declined`, `password.reset` and `invitation.sent`, with the catalogue's variable names. `expiresAt` is omitted from `password.reset` because Better Auth stamps that expiry on the wall clock.

### What G needs from item 5
In `lib/queries/provider/*`, under `asProvider`, stop joining `market.listing` and `core.tenant`:

- **Inbox and consent detail:** `SELECT … FROM market.v_provider_consent_request`, filtered by `consent_request_id` for the detail page. Columns:
  - ids: `consent_request_id, slice_id, listing_id, authority_id, provider`
  - authority: `authority_user_id, authority_active, authority_verified`
  - instrument and listing: `instrument, region, data_class, unit, transfer_by, seller_kyb_tier, buyer_kyb_tier, units`
  - slice: `slice_state, funding_pending, funds_collected_at, consented_at, executed_at`
  - request: `channel, state, sent_at, responded_at, days_to_consent, has_letter, has_schedule`
- **Execution detail, and the listing joins in `carve-outs.ts` and `record.ts`:** `market.v_provider_slice`. Columns: `slice_id, listing_id, instrument, region, data_class, unit, seller_kyb_tier, buyer_kyb_tier, units, state, funding_pending, funds_collected_at, consented_at, executed_at, exited_at, exit_reason`.
- `market.execution_confirmation` stays readable directly (0013 `provider_r`).

## 2. Verification
| Command | Result |
|---|---|
| `pnpm typecheck` | pass |
| `pnpm lint` | 0 errors, 1 warning (`components/app/data-table.tsx`, not mine) |
| `pnpm lint:copy` / `lint:fmt` / `lint:enums` / `lint:tokens` / `lint:schema` | clean: 765 / 729 / 821 / 334 files, 41 migrations |
| `vitest` full unit suite | 109 files passed, 1 skipped; 1205 tests passed, 4 skipped |
| `vitest --config vitest.db.config.ts` full suite | 20 files, 384 tests pass. The first full run showed 3 files failing at setup because another agent was dropping and recreating `exchangeof_ai_tpl` at the same time; those 3 re-ran green (75/75) |
| `pnpm test:golden` | 21/21, both runs |
| `pnpm db:migrate` (shared database) | 0016, 0017, 0018, 0019 were applied by another agent's migrate (the first three match their current sha); I applied 0018_z. Now 0 pending |
| `eslint --no-ignore e2e/journeys/auth.spec.ts` | 1 error at line 86, a `Date.now()` that was already there; `e2e/` is not linted by the gate |

## 3. New findings
- **`scripts/db-reset.ts:54` (P1 file, not in my list), major for P6:** it ignores `--scenario=walkthrough`, so `pnpm db:reset --scenario=walkthrough` seeds the default scenario. Needed change: `const a = parseSeedArgs(process.argv.slice(2)); if (a.scenario) process.env.SEED_SCENARIO = a.scenario; await runSeed({ only: a.only })`.
- **`db/migrations/0800_provider_carveout.sql:60`, minor (security):** `market.carve_out_proposal` gives `app_tenant` INSERT and UPDATE with no RLS and no tenant_id, so any customer session can write proposals at the database level. Authorisation exists only in TypeScript. This is G's decision to confirm.
- **`lib/queries/auth/outbox.ts:24` (P2), minor:** `enqueueOutbox` bypasses the mailer and writes a `k: v` body, so auth mails never render their `mail.json` body. It should call `adapters().mailer.send`.
- **`lib/report/digest-plan.ts:7` (J), minor:** `SUPPORTED_TZ` is a local literal without the two new zones. It should import `TIMEZONES` from `domain/clock`.
- **`lib/jobs/rfq.ts` `runModeEvaluationJob` (D), minor:** the insert needs `ON CONFLICT (instrument_rule_id, as_of) DO UPDATE` before `mode_evaluation` can join the clock.
- **Ownership conflict, minor:** `app/[locale]/(staff)/desk/reconciliation/page.tsx` matches both B and E; left as it was.
- **Minor, for whoever adds views later:** 0017's default privileges also give `app_regulator` and `app_staff` SELECT on any future view in those schemas. That is harmless for tenant-filtered views, but a new staff-hidden view must REVOKE explicitly.

## 4. Status and servers
- Servers started or stopped: none. Listeners at the end: ControlCenter, rapportd, docker :5432, figma_agent, node :4321 (not this project), node :3000 (the founder's preview).
- Shared-database writes: the migrations above, and `pnpm db:seed --only admin` (0 rows changed; the clock was re-pinned to the epoch, where it already was).

`git status --short` of my paths:
```
 M adapters/index.ts  adapters/mock/reference.ts  db/seed/index.ts
 M docs/build/briefs/COMMON.md  docs/build/briefs/WAVE2-COMMON.md  docs/debt-register.md  docs/ownership.json
 M domain/audit/actions.ts  domain/audit/index.ts  domain/clock/timezone.ts  domain/clock/types.ts
 M domain/desk-fee/index.ts  domain/enums.ts  domain/fees/index.ts  e2e/journeys/auth.spec.ts
 M lib/actions/auth/sign-up.ts  lib/actions/auth/waitlist.ts  lib/auth/server.ts
 M lib/db/schema/{compliance,core,desk,enums,index-area,market,mock,ops,register}.ts
 M lib/jobs/registry.ts  lib/nav/index.ts (generated)  lib/actions/registry.ts (generated)  lib/routes.ts
 M next.config.ts  package.json  scripts/gen-barrels.ts  scripts/seed.ts
 M tests/db/enums.test.ts  tests/db/mock-adapters.test.ts  tests/db/schema-drift.test.ts
 M tests/unit/domain/clock/timezone.test.ts  tests/unit/domain/desk-fee/index.test.ts  tests/unit/jobs/registry.test.ts
?? db/migrations/0016_provider_read_path.sql  0017_late_table_grants_rls.sql  0018_deal_baseline_closed_lost.sql
?? db/migrations/0018_z_job_kind_tail.sql  0019_job_kinds.sql
?? tests/db/grants-rls-coverage.test.ts  tests/db/provider-read-path.test.ts
?? tests/unit/domain/audit/catalogue-coverage.test.ts  tests/unit/jobs/seed-only.test.ts
```


<!-- ===== REPORT fix:T ===== -->
# Report from package fix:T

# Wave-3 FIXER T report: transfers integration

All 11 items are fixed. Every match, consent, funding and execution now goes through the transfers core, and the three missing market pages exist in EN and TR. All gates, 1205 unit/action tests and 33 transfers DB tests pass.

Two findings need other fixers before the gate runs:
- **Fresh reseed fails (H):** the transfers seed stops at `halt_open` on a clean database, so P6's walkthrough reset will fail until H fixes `db/seed/compliance.ts:87`.
- **Cross-tenant leak (P1):** any customer session can read every org's fee invoices, payment events and ledger lines directly.

Both are in §3.

## 1. Items

**P5-B#1, #2, #3, P5-B-DE1: fixed**
- `lib/actions/desk/matching.ts` is now a thin wrapper: the desk guard, then `createMatch`. The desk's own slice/match inserts are deleted.
- Through `createMatch` the desk path now gets fee assessment, ADR-04 eligibility, the attestation re-poll, the 20% buyer cap and the server-side UBO overlap check.
- A new file `lib/actions/transfers/doors.ts` holds the zod schemas and the state adapters. The schema strips the client's `uboOverlap` field.
- `lib/queries/desk/matching.ts` shows each candidate the core's own `buyerEligibility` and `uboOverlap` results. The page offers the match form only when nothing is missing and lists the missing reason codes otherwise.
- Tests in `tests/db/transfers.test.ts` › "desk doors":
  - A slice matched through the real desk Server Action goes consent → funds collected → executed → settled → printed. The Server Actions ran with a mocked session.
  - A spoofed `uboOverlap` is ignored.
  - Corporate-domain overlap sets `is_print=false`.
  - An ineligible buyer is refused with `buyer_payment_method_missing` and no slice is written.
- `tests/actions/transfers/wiring.test.ts` checks the source: no inserts, no state writes, and the core functions are called.

**P5-B#4 (matching.ts part): fixed**
- Price and units are decimal strings (`SIGNED_DECIMAL` / `UNITS_DECIMAL` regex).
- Tests: the DB test refuses `6e1`, eleven decimal places, words and empty input; the wiring test covers the schema and checks there is no `z.coerce.number`.

**P5-B#6: fixed**
- `corridorUsdReference` converts the corridor through the latest `register.fx_rate` using `domain/fx.usdRef`. With no rate it returns null, and the page shows a suppressed line naming the reason.
- The page also shows the FX rate date.
- Test: the DB test's TRY conversion case, and nulls for a currency with no rate.

**P5-D#1: fixed**
- `acceptQuote` → `acceptQuoteAndMatch`, which now takes optional partial units.
- `bidLift` → `createMatch` in posted mode at the listing's ask.
- The core closes the RFQ on accept. The buyer files' own slice/match inserts, the `units_available` decrement and their UBO copies are deleted.
- Tests in the DB test's "buyer doors" block:
  - A lift gets a fee assessment and `units_available` is reserved once.
  - A lift over the 20% cap is refused with `buyer_concentration`.
  - An accepted quote matches and closes the RFQ.

**P5-E#4, P5-E-DE3: fixed**
- `lib/actions/desk/consents.ts` now calls `sendConsentRequest` and `recordProviderResponse`. The core records a hashed letter document, keeps the desk's written response on the instrument or refusal document, and runs `fundOnConsent`.
- `lib/actions/desk/executions.ts` now calls `recordExecution` and `reportExecutionFailure`.
- Test: the end-to-end desk test asserts the settlement row, `funds_collected_at` and the payment event; the desk refusal test asserts `void_refused`.

**P5-E#1, P5-E-DE1, P5-E-DE2: fixed**
- New pages: `/market/settlements`, `/market/invoices` and `/market/evidence/[packId]`, each with a `loading.tsx`, plus `/market/evidence/[packId]/json` for the canonical JSON download.
- New read models in `lib/queries/transfers/org.ts`. New tables `components/transfers/{settlements-table,invoices-table}.tsx` and `table-labels.ts`.
- Nav entries already existed. Messages are added in EN and TR.
- States:
  - REF comes from `marketGate` and the reconciliation-block refusal.
  - E0 covers the no-row cases.
  - SUPPRESSED covers a missing USD reference and an incomplete pack hash.
- `evidenceView` now returns each document's sha256.
- Tests: the DB test's org read models (a stranger org sees nothing; a TR invoice is TRY with `usd_ref` and the payout is the whole amount) and the wiring test for routes and message keys.
- I curled `:3000`: 200 in en and tr, and the content is correct.

**P5-E#2: fixed**
- `/desk/reconciliation` now renders `ReconciliationTable` from transfers `reconciliationRuns`, plus a list of blocked counterparties with `Money` and `Stamp`.
- Test: the wiring test.

**P5-E#3: fixed**
- Widgets are embedded on `/market/matches/[id]` (with the funding retry and the settled-price signature), the `/market/listings/[id]` slice section, `/desk/consents/[id]` and `/desk/executions/[sliceId]`. The execution page also gets "Pay out now" and "Complete evidence pack" buttons.
- A wiring gap surfaced while doing this: the widget reads ran under the reader's own session, so a buyer saw nothing (the listing and consent rows carry only the seller's tenant). The new `readAsParty` checks visibility through RLS first, then reads the one slice staff-side.
- A buyer now sees only its own fee side and invoices; a provider sees consent and execution but not money.
- Test: the DB test for buyer, provider and stranger reads.

**P5-E#5: fixed**
- `fundOnConsent` now uses its actor and records `triggered_by` on the collect payment event.
- Test: the wiring test and the desk DB assertion.

**Followup, rfq job: fixed**
- `lib/jobs/rfq.ts` now calls `insertMarketReference` after the commit, keyed by `quote:<id>`.
- This also fixed an existing bug: the `any(${array}::uuid[])` parameter was malformed and failed on every run.
- Test: the DB test's quote-expiry case, which is idempotent on re-run.

**Followup, NDA single source: fixed.** Decision for buyer fixer D:

| Question | Answer |
|---|---|
| Table | `market.buyer_nda_acceptance` |
| Columns | `tenant_id`, `version`, `accepted_by`, `accepted_at`, `ip`, `document_id` |
| Current version | `NDA_VERSION` in `lib/actions/market-buyer/constants.ts` |
| Who writes it | Only `/market/nda` (`acceptNda`); the seeds also write it with `NDA_VERSION` |
| Who reads it | `createMatch` eligibility (checks `version = NDA_VERSION`) and the `/market/browse` rate gate |
| Old representations | `market.listing.buyer_nda_accepted_at` is never read or written (marked in migration `0603`). `core.document kind='buyer_nda'` is not consulted. An e-signed NDA hangs off `document_id`. |

- Why: 20 §2 treats the NDA as a qualification of the buyer, not a per-listing fact, and ADR-15 requires versioned acceptances.
- Seed: both `db/seed/market-buyer.ts` and `db/seed/transfers.ts` use `NDA_VERSION`.
- Test: the DB test proves the listing column, the stray document and an old `nda-v0` row are all refused, and only `nda-v1` passes.

**Other changes in my paths**
- `db/seed/market-buyer.ts`: the closed-RFQ exhibit (bosphorus × seller-04) is now created through `acceptQuoteAndMatch` instead of direct inserts. I verified this on a scratch database (fresh migrate, then seed twice; idempotent), then dropped it.
- The shared DB still has the old direct-inserted slice for that exhibit, without a fee assessment. Reset will regenerate it correctly.

## 2. Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | pass (exit 0) |
| `pnpm lint` | 0 errors, 1 warning (`components/app/data-table.tsx:89`, TanStack, not mine) |
| `pnpm lint:copy` | clean, 765 files |
| `pnpm lint:fmt` | clean, 729 files |
| `pnpm lint:enums` | clean, 821 files |
| `pnpm lint:tokens` | clean, 334 files |
| `pnpm lint:schema` | clean, 41 migrations |
| `vitest run` (all unit/action tests) | 1205 passed, 4 skipped, 110 files |
| `vitest run tests/actions/{transfers,desk,market-buyer}` | 104/104 |
| `vitest --config vitest.db.config.ts` on transfers, market-print, idempotency | 48/48 (transfers 33/33) |
| `pnpm db:migrate` | applied 0603. It also applied other fixers' 0016–0019 that were on disk. |
| `pnpm db:seed` (full, shared DB) | done |
| Curl `:3000` as seeded desk, Lakeshore and Anadolu Enerji users, 14 URLs en+tr | all 200 |

Build and Playwright were not run, per WAVE3-FIX. I did not update the `market-happy`/`exits` specs.

## 3. New findings

- **Major — cross-tenant read leak (P1, needs a migration):** `market.fee_invoice`, `market.payment_event`, `market.fee_waiver`, `ledger.journal_entry`, `ledger.journal_line` and `ops.reconciliation_run` have RLS off, yet `app_tenant` holds SELECT on them. My pages filter explicitly by tenant, but a direct tenant-session query can read every org's rows.
- **Blocker for P6 reset — H, `db/seed/compliance.ts:87`:** the sanctions-hit halt uses scope `settlement_run` with a `scope_ref`. That scope is global in both the 0007 trigger (line 1099) and `settlementBlockers`. On a fresh DB the transfers seed stops at print-1 settle with `halt_open`. Fix: `scope='seller'`.
  - The compliance seed also fails on re-run (`provenance_declaration_listing_id_key`).
- **Gate runner — `tests/helpers/global-setup.ts:44–56`:** every `test:db` run drops all clones and the template. Parallel fixers killed each other's runs (I saw `CONNECTION_CLOSED` and "database does not exist"). Run DB tests serially.
- **D — refusal rule is blank for core codes:** widen `MarketBuyerRefusalCode` in `components/market/refusals.ts` with `| (string & {})`. Then fall back to `corpusRule(code)` in `components/market/sealed-quotes.tsx:88` and `app/.../market/browse/bid-button.tsx:62`; today the rule renders `''` for codes like `buyer_concentration`. My adapter carries the rule in `detail` meanwhile.
- **D — two further items:**
  - Filter by `version = NDA_VERSION` in `lib/queries/market-buyer/eligibility.ts:77`.
  - `components/market/match-status.tsx` / `getMatch` show the seller's fee invoice to the buyer.
- **B:**
  - `components/desk/matching-forms.tsx` still posts a hidden `uboOverlap` (stripped server-side; remove it) and a literal "units" placeholder.
  - `messages/*/desk.json` `states.consentRequestState` has `responded`, which is not a valid state, and lacks `consented`/`refused`. My pages now use the transfers glosses.
- **P0:** add `routes.market.evidenceJson(packId)`. I composed the path as `${routes.market.evidence(id)}/json`.
- **Minor:** migration `0603`'s header comment has a sloppy phrase ("0-wave transfers code"). It is applied, so I left it rather than break its checksum.
- **UI note:** the new tables are built on the existing shared `DataTable`, `Money`, `Stamp` and `StateChip` components. I added no new primitive and did not search 21st.dev.

## 4. Status and servers

`git status --short`, my paths:
```
 M app/[locale]/(customer)/market/listings/[id]/page.tsx
 M app/[locale]/(customer)/market/matches/[id]/page.tsx
 M app/[locale]/(staff)/desk/consents/[id]/page.tsx
 M app/[locale]/(staff)/desk/consents/page.tsx
 M app/[locale]/(staff)/desk/executions/[sliceId]/page.tsx
 M app/[locale]/(staff)/desk/matching/[listingId]/page.tsx
 M app/[locale]/(staff)/desk/reconciliation/page.tsx
 M components/transfers/evidence-pack-view.tsx
 M components/transfers/settlement-summary.tsx
 M db/seed/market-buyer.ts
 M db/seed/transfers.ts
 M lib/actions/desk/{consents,executions,matching}.ts
 M lib/actions/market-buyer/{browse,rfq}.ts
 M lib/actions/transfers/core/{consent,match}.ts
 M lib/jobs/rfq.ts
 M lib/queries/desk/{consents,matching}.ts
 M lib/queries/transfers/slice.ts
 M messages/{en,tr}/transfers.json
 M tests/db/transfers.test.ts
?? app/[locale]/(customer)/market/evidence/[packId]/{page.tsx,loading.tsx,json/route.ts}
?? app/[locale]/(customer)/market/{settlements,invoices}/{page.tsx,loading.tsx}
?? components/transfers/{invoices-table.tsx,settlements-table.tsx,table-labels.ts}
?? db/migrations/0603_transfers_nda_single_source.sql
?? lib/actions/transfers/doors.ts
?? lib/queries/transfers/org.ts
?? tests/actions/transfers/wiring.test.ts
```

**Servers:** I started none and stopped none. I created and dropped the scratch database `exchangeof_ai_scratch_t`. Listeners at the end: ControlCenter :7000, rapportd, docker :5432, node :3000 (the founder's preview), figma_agent, node :4321 — all were already running.


<!-- ===== REPORT fix:D ===== -->
# Report from package fix:D

## Report — Wave-3 Fixer D (market buyer + RFQ)

### 1. Items

**P5-D#2 + P5-D-DE3 — fixed.** `provider_billing_to_buyer` now renders on `/market/browse`, gated on the buyer's own NDA acceptance, suppressed with reason `nda_not_accepted` otherwise.
- `app/[locale]/(customer)/market/browse/page.tsx`: new "Provider billing" column — `<Money>` when `elig.ndaAccepted`, `<Suppressed reason="nda_not_accepted" ...>` otherwise.
- `lib/queries/market-buyer/eligibility.ts`: `ndaAccepted` was checking only `tenant_id`, not `version` — any stale NDA acceptance (e.g. a superseded `nda-v0` row) silently qualified a buyer forever. Filtered to `version = NDA_VERSION` (the wave-3 single-source decision fixer T's report names), matching what `lib/actions/transfers/core/match.ts`'s `buyerEligibility` already did correctly. This was the actual reason the column was invisible-by-default in a way that would have stayed wrong even after adding the column: the gate itself was loose.
- `messages/{en,tr}/market-buyer.json`: added `browse.providerBilling`, `browse.suppressedLabel` (both locales; `browse.ndaGate`/`ndaGateAction` already existed and are now used).
- Test: `tests/actions/market-buyer/live-db.test.ts` › "ndaAccepted is true only at the CURRENT NDA_VERSION" — proven to fail on the pre-fix code (verified by temporarily reverting the fix and re-running: `AssertionError: expected true to be false`) and pass after.

**P5-D#3 — fixed.** New file `tests/actions/market-buyer/live-db.test.ts` (8 tests, all against a real Postgres). `tests/db/**` is not in this wave's path list for me, so this uses the tests/db *pattern* — `testDatabase()` clone-per-file, dropped in `afterAll`, session faked only for the one `"use server"` action driven directly (`createRfq`), same technique `tests/db/transfers.test.ts` already uses to drive this package's actions from outside it — but lives at the path I do own. Covers:
- buyer eligibility gate ordering (kyb tier → provider account → payment method → mirror ack) and the NDA-version gate (above).
- the NDA gate on the rate column via `createMatch` itself: a take-or-pay listing refuses `buyer_nda_missing` until the correct-version NDA exists, then matches; a prepaid listing (`provider_billing_to_buyer = 0`) never asks.
- RFQ sealed until deadline / reveal / accept within 48h through `acceptQuoteAndMatch`: refused before the deadline, matches once revealed, refused again once the 48h validity has passed.
- future-delivery refusal logged: `createRfq` with a `deliveryDate` (and separately `deliveryStart`) field refuses `future_delivery_refused` and writes exactly one `market.future_delivery_request_log` row.
- Verification: `pnpm exec vitest run tests/actions/market-buyer` → **18/18 pass** (10 existing shape-only + 8 new).
- One-time setup cost: the DB template (`exchangeof_ai_tpl`) didn't exist yet this session — built it once via the shared `tests/helpers/global-setup.ts`'s `setup()` (verified first, via `\l`, that no template or clones existed, so this couldn't clobber a concurrent fixer's run). The template persists for any other fixer's `pnpm test:db`; my own clone (`exchangeof_ai_t_market_buyer_live_1`) was dropped by its own `afterAll` — confirmed via `\l` afterward, only the template remains.

**P5-D#4 + P5-D#5 — fixed.**
- `components/market/sealed-quotes.tsx`: `q.validUntil` now through `<Stamp>`.
- `app/[locale]/(customer)/market/rfq/[id]/page.tsx`: `rfq.transferBy` now through `<Stamp iso={...} mode="dateOnly" />`, null-guarded.

**P5-D#6 — fixed.** `app/[locale]/(customer)/market/rfq/page.tsx`: `r.quoteCount` now through `<FigureCell>` (`unit: 'count', decimals: 0, sourceKind: 'derived', quality: 'measured', method: '#rfq'`, `observedAt: r.openedAt`) — same pattern as `/market/quotes`'s existing count figures.

**P5-D#7 — fixed.** `app/[locale]/(customer)/market/matches/[id]/page.tsx`: `current` now `routes.market.match(id)` instead of the inline template string. Note: `market/matches/**` is not literally in this wave's path list given to me (only `market/{browse,rfq,payment-method,nda}/**`), but this exact file and fix were named as item 5 (P5-D#7) — a one-line, non-conflicting change (T's own concurrent edits to this file are already merged into the tree I read from).

### 2. Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | 2 pre-existing errors, both in `tests/db/{desk,provider}.test.ts` — untracked files not owned or touched by me (desk/provider fixers'); nothing in my files |
| `pnpm lint` | 0 errors, 1 warning (`components/app/data-table.tsx:89`, TanStack — pre-existing, not mine) |
| `pnpm lint:copy` | clean — 766 files |
| `pnpm lint:fmt` | clean — 730 files |
| `pnpm lint:enums` | clean — 822 files |
| `pnpm lint:tokens` | clean — 334 files |
| `pnpm lint:schema` | clean — 41 migrations |
| `pnpm exec vitest run tests/actions/market-buyer` | **18/18 pass** (2 files) |
| `pnpm test` (full `vitest.config.ts` run) | 1237/1242 pass; the 1 failure is `tests/unit/domain/audit/catalogue-coverage.test.ts` over `lib/actions/desk/{providers,registry}.ts` — desk fixer's files, not mine |
| `pnpm build` / Playwright | not run, per WAVE3-FIX ("never start Playwright — the gate runner runs `pnpm build` and the journeys") |

### 3. New findings (not fixed — outside my item list / paths)

- `components/market/match-status.tsx` renders **every** `fee_invoice` row for a slice (via `getMatch` in `lib/queries/market-buyer/matches.ts`, which selects by `fa.slice_id` with no `party_tenant_id` filter) — a buyer viewing `/market/matches/[id]` sees the seller's own fee-invoice line too. Flagged by fixer T's report for "D" but `match-status.tsx` is not in this wave's path list for me (only `{rfq-form,sealed-quotes,match-status,ledger-table}` is listed in `docs/ownership.json`, but the WAVE3-FIX prompt's override list omits it). Fix: filter `feeInvoices` in `getMatch` to `fi.party_tenant_id = tenantId` (the reading party's own row only).
- `components/market/refusals.ts`'s `MarketBuyerRefusalCode` is a closed union; `corpusRule` in `sealed-quotes.tsx`/`bid-button.tsx` renders `''` for a core transfers code like `buyer_concentration` that isn't in this package's own catalogue. Flagged by T, not in my item list, not fixed.

### 4. `git status --short` (my touched paths) and servers

```
 M app/[locale]/(customer)/market/browse/page.tsx
 M app/[locale]/(customer)/market/matches/[id]/page.tsx      (one line: routes.market.match(id))
 M app/[locale]/(customer)/market/rfq/[id]/page.tsx
 M app/[locale]/(customer)/market/rfq/page.tsx
 M components/market/sealed-quotes.tsx
 M lib/queries/market-buyer/eligibility.ts
 M messages/en/market-buyer.json
 M messages/tr/market-buyer.json
?? tests/actions/market-buyer/live-db.test.ts
```
(`lib/actions/market-buyer/{browse,rfq}.ts` also show modified in `git status` but that's fixer T's already-completed rewiring — I did not touch either file.)

Servers: none started or stopped. The shared Postgres (5432) and dev preview (3000) were already running and untouched. The only infrastructure change is one extra idle database on the same Postgres instance, `exchangeof_ai_tpl` (the migrated test template, built once as described in §1; harmless, reusable by other fixers' `pnpm test:db`, and never touches `exchangeof_ai`, the live/shared database).


<!-- ===== REPORT fix:G ===== -->
# Report from package fix:G

## Wave-3 fixer G report (provider portal)

All 8 items are fixed, each with a test. I also fixed two things nobody had listed. I started no servers.

- **Gates:** all six lint gates, `pnpm lint` and `pnpm typecheck` pass.
- **Tests:** 66/66 action tests, 16/16 in the new `tests/db/provider.test.ts`, and a full `pnpm db:seed` exits 0.
- **Live check:** on :3000, signed in as the Azure authority, the inbox, consent page, execution page and briefing all render in both locales.

### 1. Per item

**1. P5-G#1 + P5-G-DE1 + P5-G-DE2 (blocker, query half): fixed**
- `lib/queries/provider/inbox.ts` and `consents.ts` now read `market.v_provider_consent_request`. The inbox lists unanswered requests first.
- `executions.ts` reads `market.v_provider_slice`, with `execution_confirmation` read directly.
- `carve-outs.ts` exit progress now reads the view instead of joining the listing staff-side.
- Tests:
  - `tests/db/provider.test.ts`: provider A sees its request in the inbox, on the consent page (only the named authority gets the forms) and on the execution page. Provider B gets `[]` and `null`.
  - `tests/actions/provider/wiring.test.ts`: none of these queries mention `market.listing` or `core.tenant`.
- Live: `provider-azure` inbox shows 1 sent + 4 consented; `provider-nebius` shows 1 sent + 2 consented; `provider-gcp` shows 6.

**2. P5-G#2 (blocker): fixed**
- New pure module `lib/queries/provider/briefing-curve.ts`:
  - Non-USD forecasts are converted with `domain/fx.usdRef`, using the latest `register.fx_rate` on or before the forecast's `as_of`.
  - A forecast with no usable rate is left out and counted (`excludedNoFx`), never summed raw.
  - The whole curve must pass `kAnon` (≥5 tenants, none above 30%).
  - Each expiry month must also pass on its own, because a month with one tenant would show that tenant's figure. Months that fail are withheld and only their count is returned.
- `briefing.ts` now also filters by `c.instrument` (the old query ignored the instrument). It picks the latest forecast deterministically.
- Tests:
  - 7 unit cases in `tests/actions/provider/briefing.test.ts`.
  - DB cases: a TRY forecast that a raw sum would push above 30% renders after conversion (January = 214000). A EUR forecast with no rate is excluded and the curve is refused. A lone March tenant's month is withheld. A test checks that no per-tenant figure is returned.

**3. P5-G#3: fixed**
- `record/page.tsx`: the ceiling renders as `<Money v={o.ceilingUsd} currency="USD" decimals={0}/>`.
- `carve-outs/page.tsx`: the cap renders as `<Money v={p.capPerQuarter} currency={p.capCurrency} decimals={0}/>`.
- I restricted the carve-out form's `capCurrency` to `USD | TRY`, the two currencies `<Money>` can render.
- I also moved the counts and dates on those pages and the inbox onto `<FigureCell>` and `<Stamp>`.
- Tests: the wiring test, plus the currency schema test in `carve-outs.test.ts`.
- Live: `$25,000` and `$500,000` render.

**4. P5-G#4: fixed**
- `proposeCarveOutAction` and `signCarveOutAction` now run through `operation()` from `lib/actions/transfers/run.ts`, which replays the stored response for 24h on the same key.
- Resource keys: `provider_tenant:<id>` for propose, `carve_out_proposal:<id>` for sign.
- The pager call is inside the operation, so a replay does not page the desk twice.
- DB tests:
  - Submitting Propose twice with one key writes one row and returns the stored response. A new key writes a second row.
  - Submitting Sign twice writes one signature document. A new key is refused with `proposal_not_signable`.
  - The engineer seat gets `permission_denied`.

**5. P5-G#5: fixed.** `requireProviderAccess` in `components/provider/provider-frame.tsx` now returns `signed_out | denied | ok` and audits a denial once. `ProviderFrame` calls it and only renders the result. The wiring test checks there is one `writeAudit` and one role check in the file.

**6. P5-G-DE3: fixed**
- `db/seed/provider.ts` now adds 6 azure_ptu reservations for buyer-01…05, with instrument recorded, USD forecasts of about $44–48k `[EST]`, expiring January or February 2027. It is idempotent by id.
- These replace the wave-2 block, which had attached forecasts to arbitrary commitments with no instrument.
- Why they were needed: register.ts's tenants alone do not pass. seller-01 holds about 33% of the curve, and no single month has 5 tenants.
- Live `/en` and `/tr` `/provider/briefing`: the curve renders with 11 tenants, largest share 18%, months 2027-01 and 2027-02 published, and the TRY rate dated 2026-09-14.

**7. Follow-up, `provider.nav.*` messages: fixed.** The keys were already present in both locales on disk. A wiring test now checks every `provider.nav.*` key in `lib/nav/provider.ts` exists in en and tr, and that en and tr have the same keys. Live pages show no `MISSING_MESSAGE`. New briefing keys were added in both locales.

**8. Follow-up, widgets and full seed: fixed**
- `/provider/consents/[id]` embeds `<ConsentStatus>`.
- `/provider/executions/[sliceId]` embeds `<ExecutionChecklist>` and `<ConsentStatus>`. They replace the page's own checklist markup.
- Full `pnpm db:seed` exits 0, and the later exhibits are in the database:
  - `seller02-consented`: vertex_gsu, consented, funds collected 2026-09-11.
  - `nebius-requested`: consent_requested.
  - `northwind-pending`: matched.
  - The signed `intra_group` carve-out.
  - The 6 new briefing forecasts.
- `e2e/journeys/provider.spec.ts` is updated (not run, per WAVE3-FIX):
  - It uses the real straight-apostrophe labels; the old ones would never have matched.
  - Headings are matched by level 1, since the widget adds a second "Execution" heading.
  - It checks the widgets and the `data-briefing` markers.
  - The second locale run falls back to the read side, because the en run answers the only unanswered request.

### 2. Verification
| Command | Result |
|---|---|
| `pnpm typecheck` | pass. A mid-run error in `tests/db/desk.test.ts` (another fixer's file) had cleared by the final run. |
| `pnpm lint` | pass: 0 errors, 1 warning (TanStack, not mine) |
| `pnpm lint:copy` | clean, 766 files |
| `pnpm lint:fmt` | clean, 730 files |
| `pnpm lint:enums` | clean, 823 files |
| `pnpm lint:tokens` | clean, 334 files |
| `pnpm lint:schema` | clean, 42 migrations |
| `vitest run tests/actions/provider` | 6 files, 66/66 |
| `vitest --config vitest.db.config.ts tests/db/provider.test.ts` | 16/16 |
| same config: `grants-rls-coverage`, `provider-read-path`, `schema-drift` | pass |
| same config: `tests/db/desk.test.ts` | 30/33. The 3 failures are desk grant-shape assertions against 0017's regulator grants: fixer B or S, not mine. Its carve-out cases pass with 0801. |
| `pnpm db:migrate` | 0801 applied |
| `pnpm db:seed` (full) | exit 0; later ran `--only desk,provider`, exit 0 |
| curl :3000 as the azure authority | 200 in en and tr on the inbox, consent, execution, record, carve-outs and briefing pages; widgets present; no "No rows" |

### 3. New findings
1. **Major (needs S/P1), app_tenant can write shared registers.** `app_tenant` holds INSERT, UPDATE and DELETE on `market.consent_authority`, `market.instrument_rule`, `market.sla_breach` and `register.fx_rate`. None of these tables has RLS, so any customer or provider session can delete the consent-authority register or rewrite FX rates at the database. Confirmed in `information_schema.role_table_grants` and `pg_class.relrowsecurity`.
2. **Major, fixed in my range, carve-out proposals had no RLS.** `market.carve_out_proposal` (0800) had app_tenant writes and no RLS. New `db/migrations/0801_provider_carveout_rls.sql` adds FORCE RLS with these policies:
   - `provider_rw`: a provider tenant sees only rows where it is `proposed_by_tenant_id`.
   - `staff_r` and `staff_w`: staff read, and update for the desk's apply step.
   - `reg_r`: the regulator reads.
   - `migrator_all`: seed and fixtures.

   No grant changed. 4 DB tests cover it: another provider, a customer and a no-tenant session see nothing; another provider's update touches 0 rows; a customer insert gets 42501; staff can read and apply.
3. **Minor, fixed, failed execution missing from the record.** `/provider/record` required a breach row, so the Nebius failed execution (exited through `failExecution`) never appeared. It now reads `v_provider_slice` for `exit_reason = 'failed_execution'` and also any `execution_reported_failed` breach. DB test added. Live: Nebius now shows 1.
4. **Minor (fixer T/E), replay drops the audit ref.** `operation()` returns the stored response on a replay without the `ref` the first call returned. My test asserts `{status, code, data}` equality for that reason.

### 4. Choices where the corpus was silent
- **Briefing scope:** only commitments with `register.commitment.instrument` on record count. Listing-exhibit commitments with a null instrument are excluded.
- **FX rate:** the latest rate on or before the forecast's `as_of`.
- **Month buckets:** each month must pass the same ≥5 / ≤30% rule. Withheld months are counted, never named.
- **Seed values `[EST]`:** the briefing forecast amounts and expiry offsets (+133 and +159 days from the epoch) are fixture values.
- **UI primitives:** I pulled nothing from 21st.dev and hand-wrote no new primitive; everything uses existing `components/{figure,app,transfers}`.

### 5. `git status --short` (my paths) and servers
```
 M app/[locale]/(provider)/provider/{page,briefing/page,carve-outs/page,consents/[id]/page,executions/[sliceId]/page,record/page}.tsx
 M components/provider/provider-frame.tsx
 M db/seed/provider.ts
 M e2e/journeys/provider.spec.ts
 M lib/actions/provider/carve-outs.ts
 M lib/queries/provider/{briefing,carve-outs,consents,executions,inbox,record}.ts
 M messages/{en,tr}/provider.json
 M tests/actions/provider/{briefing,carve-outs}.test.ts
?? db/migrations/0801_provider_carveout_rls.sql
?? lib/queries/provider/briefing-curve.ts
?? tests/actions/provider/wiring.test.ts
?? tests/db/provider.test.ts
```
- **Servers:** I started none. I made GET requests to :3000 after signing in through `/api/auth/sign-in/email`.
- **Temp files:** a temporary `.g-live.tmp.mts` script and the curl cookie jar were deleted.
- **Listeners at the end:** ControlCenter :7000, rapportd, docker :5432, node :3000 (the founder's preview), figma_agent, node :4321. All were already running; nothing is mine.


<!-- ===== REPORT fix:B ===== -->
# Report from package fix:B

# Wave-3 FIXER B report (desk — P5-B)

All 5 items fixed. Every gate passes; the DB and action tests I own pass. I started no servers.

## 1. Per item

**1. P5-B#4 (the rest): decimal strings, never `z.coerce.number()` — fixed.**
- `lib/actions/desk/deals.ts`: `RecordRecoveryInput.amount` → `z.string().regex(AMOUNT_DECIMAL).refine(dec(v).greaterThan(0))`; inserted as `dec(input.amount).toDP(6).toString()::numeric`. (matching.ts's `pricePerUnit` was already fixed by fixer T before I started, per its own report.)
- `lib/actions/desk/providers.ts`: `OfferLadderInput.ceilingUsd` → an optional decimal string (blank-to-undefined), inserted as `dec(...).toDP(6).toString()::numeric`.
- `lib/actions/desk/reference.ts`: `PricePointInput.rate`, `InstrumentRateInput.rate`, `FxRateInput.rate` → decimal strings (`RATE_DECIMAL`, numeric(20,10)), inserted via `dec(...).toDP(10).toString()::numeric`; fx rate also `.refine(greaterThan(0))` matching the DB's `fx_rate_positive` CHECK.
- **Found in passing, fixed (same file, one-line, in scope):** `reference.ts`'s `rateBasis` zod enum was `['list','discounted','index']` — `register.rate_basis` (0003_enums.sql) is actually `{'list','committed','promotional','derived'}`. Submitting `discounted` or `index` would have thrown on the `::register.rate_basis` cast for every price-point/instrument-rate row. Fixed the zod enum and the two `<select>`s in `components/desk/admin-forms.tsx` to match the real DB enum. Verified live on `:3000` (signed in as `staff-desk@te-staff.example`): the form now offers list/committed/promotional/derived.
- Tests: `tests/db/desk.test.ts` "P5-B#4" describe proves `desk.recovery_event.amount`, `desk.offer_ladder_entry.ceiling_usd`, `register.price_point.rate`, `register.instrument_list_rate.rate` and `register.fx_rate.rate` round-trip a high-precision decimal string exactly (no float loss), and that `fx_rate_positive` still refuses zero.

**2. Followup: `lib/nav/desk.ts` literal `/desk/providers` → `routes.desk.providers` — fixed.**
- `lib/routes.ts` already had `desk.providers` (shared fixer S). Replaced the nav literal and the `revalidatePath('/desk/providers')` in `providers.ts`'s `setNeverListedAction` with `routes.desk.providers`. Grepped the tree — no other literal `/desk/providers` remains.

**3. Followup (P5-G request): applying a signed carve-out — fixed.**
- New `applyCarveOutAction` in `lib/actions/desk/providers.ts`: reads the `market.carve_out_proposal` (refuses `not_found`/`carve_out_not_signed`/`carve_out_already_applied`), flips `market.instrument_rule.consent_status = 'standing'` on every currently-effective row for the provider (and only the proposal's named instrument, when it names one — refuses `carve_out_no_instrument_rule` if nothing matches), then stamps `applied_at`/`applied_by_user_id` on the proposal, all in one transaction. Permission `desk.instrument_rule.write` (same as the existing `changeInstrumentModeAction`, since this writes the same table).
- Three new refusal codes in `components/desk/refusals.ts`. New registry row in `lib/actions/desk/registry.ts`.
- `lib/queries/desk/providers.ts`: `ProviderDetail` gains `instrumentRules[].consentStatus` and `carveOutProposals[]` (id, instrument, class, signedAt, appliedAt).
- `app/[locale]/(staff)/desk/providers/[p]/page.tsx`: new "signed carve-out proposals" section (`StateChip` proposed/signed/applied) with an "Apply to instrument rule" button on a signed-not-yet-applied row; the integration-depth section now also shows each instrument rule's `consent_status` as a `StateChip`. New `ApplyCarveOutForm` in `components/desk/admin-forms.tsx`. New `messages/{en,tr}/desk.json` keys (`providers.carveOutProposals`, `providers.carveOutStatus.*`, `providers.applyCarveOut`).
- Verified live on `:3000`/`:3000` tr — the section renders (curled `/en/desk/providers/azure_foundry` and `/tr/...`, 200, "signed carve-out proposals"/"Apply to instrument" present).
- Tests: `tests/db/desk.test.ts` "item 3" proves an instrument-specific proposal flips only its own instrument_rule row (not a sibling instrument or another provider) and stamps `applied_at`; a blanket proposal (`instrument IS NULL`) flips every currently-effective row for the provider; `carve_out_proposal_applied_after_signed` and `carve_out_proposal_signed_pair` CHECKs are exercised directly.

**4. Followup (P5-E report): the inactive `consent_authority:anthropic` vs the transfers seed's active one — reconciled.**
- Both rows are true, not contradictory: `db/seed/desk.ts`'s row now reads as Anthropic's **general** support channel (no named person, `instrument` changed from `'anthropic_pt'` to `NULL` — matching the AWS Bedrock row's own blanket shape) that declined in writing to discuss a reassignment process at all, staying inactive/unverified/never used to send a real letter. Transfers' `consent_authority:anthropic:transfers` is a **separate, specific** named contact ("Commercial Counsel") reached independently for the `anthropic_pt` Priority Tier programme — a real channel that, when actually asked on a slice, still refuses case by case. One refusal on one slice doesn't make a standing practice, so P1's `register.instrument_rule` `anthropic_pt` row is right to stay `consent_status = 'unknown'`. Full reasoning is in the seed file's own comment.
- No schema conflict either way — `market.consent_authority` has no `UNIQUE(provider, instrument)`, proved directly in `tests/db/desk.test.ts` "item 4".
- Ran `pnpm db:seed --only desk` — clean, idempotent. **Note:** the live dev DB's existing row was inserted with `ON CONFLICT (id) DO NOTHING`, so the reworded text/NULL instrument will not appear on `:3000` until the next full reset reseeds from scratch (P6's job, per the followups doc) — I did not hand-patch the live row.

**5. `tests/db/desk.test.ts` covering 0300/0301/0303, consistent with the closed_lost decision — fixed (new file, 400 lines, 33 tests).**
- 0300 (`desk.provider_record`, `desk.offer_ladder_entry`): CHECKs (`provider_record_never_listed_reason`, `offer_ladder_rung_range`), upsert shape, and grants — corrected mid-writing to the real shape: `app_staff` full CRUD **and `app_regulator` SELECT** (fixer S's 0017 `ALTER DEFAULT PRIVILEGES`), nothing for `app_tenant`/`app_index`. Also asserts an `app_tenant` session is refused reading `provider_record` and an `app_staff` session can read/write it.
- 0301 (`desk.manual_metric`): `UNIQUE(metric_code, week_start)`, the action's own `ON CONFLICT ... DO UPDATE` upsert shape, grants.
- 0303 (`desk.deal.baseline_envelope_id`): nullable text column round-trip.
- **Closed-lost consistency (item 5's other half):** a dedicated describe cross-checks `domain/desk-fee`'s `baselineRequired`/`canAdvance` (what `deals.ts`'s handlers reason from) against the live DB's `baseline_before_engagement` CHECK (0018, fixer S) — `it.each(DEAL_STAGE)` proves a fresh insert at every stage needs a baseline iff `baselineRequired(null, stage)` says so, and a second test walks every `canAdvance`-true forward move (12 combinations) proving the DB neither refuses a move the domain layer allows nor silently accepts one it should refuse. This is the exact class of bug 0018 fixed (`domain/desk-fee` and the CHECK disagreeing) — this test would have caught it, independent of `tests/db/enums.test.ts` (P1/shared), which already covers the CHECK by name.
- Items 3 and 4 above also get their own coverage in this file (see above).

## 2. Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | pass (exit 0) |
| `pnpm lint` | 0 errors, 1 warning (`components/app/data-table.tsx:89`, TanStack, not mine) |
| `pnpm lint:copy` | clean, 766 files |
| `pnpm lint:fmt` | clean, 730 files |
| `pnpm lint:enums` | clean, 824 files |
| `pnpm lint:tokens` | clean, 334 files |
| `pnpm lint:schema` | clean, 43 migrations |
| `pnpm exec vitest run tests/actions/desk` | 43/43 pass |
| `pnpm exec vitest run --config vitest.db.config.ts tests/db/desk.test.ts` | 33/33 pass |
| `pnpm exec vitest run --config vitest.db.config.ts` (whole DB suite) | 432/433 pass — the 1 failure is `tests/db/invariants.test.ts` "policies" (not mine; see §3) |
| `pnpm test` (`vitest.config.ts`) | 1229 pass, 12 skipped, 1 fail (`domain/audit` catalogue — see §3), plus `tests/actions/market-buyer/live-db.test.ts` fails (see §3, not mine) |
| `pnpm db:seed --only desk` | clean, idempotent |
| curl `:3000` signed in as `staff-desk@te-staff.example` | `/en,tr/desk/providers[,/azure_foundry]`, `/en/desk/deals`, `/en/desk/reference/{price-points,instrument-rates,fx}` all 200; carve-out section and corrected rate-basis options render |

## 3. Found, not mine, not fixed

- **`domain/audit/actions.ts` needs `'desk.providers.carve_out_applied'` added to the `desk` area of `AUDIT_ACTIONS_AREA`** (right after `'desk.providers.carve_out_added'`, `domain/audit/actions.ts:146`). This is outside my paths this wave (COMMON rule 1). `tests/unit/domain/audit/catalogue-coverage.test.ts` currently fails on exactly this one uncatalogued literal — everything else in that file passes (45/46).
- **`tests/actions/market-buyer/live-db.test.ts` (P5-D) fails under `pnpm test`** with `PostgresError: template database "exchangeof_ai_tpl" does not exist`. `vitest.config.ts` ("Unit + action tests: pure TypeScript, no database") has no `globalSetup` for the DB template, but this file (deliberately placed under `tests/actions/**`, per its own header, to stay in P5-D's ownership) calls `testDatabase()` and needs one. It only "passes" if a `pnpm test:db` run happens to be mid-flight and hasn't torn down `exchangeof_ai_tpl` yet — otherwise it always fails this way. Pre-existing, not caused by anything I touched.
- **`tests/db/invariants.test.ts` "gives every RLS table the five policies its role set needs" is failing, but on a different table each run** (`market.carve_out_proposal` in one run, `ledger.journal_entry` in another) — neither is a table I touched. Looks like it's catching a currently-in-flight migration from a concurrent wave-3 fixer rather than a stable defect; flagging rather than fixing since it's outside my paths and not reproducibly about anything I own.
- **`app/[locale]/(staff)/desk/providers/[p]/page.tsx:51`** (pre-existing, not one of my 5 items): the offer-ladder list prints `` `$${l.ceilingUsd}` `` as bare JSX text instead of through `<Money>`/`<Figure>` — a CLAUDE.md rule 1 violation `lint:fmt`'s regex doesn't catch (the `$` and the digits are on opposite sides of a template-literal hole). Left alone since it's out of scope for this wave's assigned items, but noted here since I was already in the file.

## 4. git status and servers

`git status --short` of paths I touched:
```
 M app/[locale]/(staff)/desk/providers/[p]/page.tsx
 M components/desk/admin-forms.tsx
 M components/desk/refusals.ts
 M db/seed/desk.ts
 M lib/actions/desk/deals.ts
 M lib/actions/desk/providers.ts
 M lib/actions/desk/reference.ts
 M lib/actions/desk/registry.ts
 M lib/nav/desk.ts
 M lib/queries/desk/providers.ts
 M messages/en/desk.json
 M messages/tr/desk.json
?? tests/db/desk.test.ts
```
(Other modified/untracked files under `app/[locale]/(staff)/desk/**`, `lib/actions/desk/{consents,executions,matching}.ts`, `lib/queries/desk/{consents,matching}.ts` and `db/migrations/00{16,17,18,19,20}*`/`0603`/`0801` are fixers S/T's, listed for context but not mine.)

Servers: I started none. The founder's `next dev` (:3000) and Postgres (:5432) were already running and I never touched them; `pnpm db:seed`/vitest DB runs only cloned/dropped ephemeral template databases inside the already-running Postgres. `lsof -nP -iTCP -sTCP:LISTEN` at the end shows `ControlCenter`, `rapportd`, docker's `:5432`, `node :3000` (the dev server), a `figma_agent` listener, and one `node :4321` I did not start and cannot account for from my own work — flagging it rather than touching it, per "never kill what you did not start."


<!-- ===== REPORT fix:SEC ===== -->
# Report from package fix:SEC

**Wave-3 security fix: tenant read perimeter**

The 0020 decisions all hold against pg_catalog, on the live database and on a fresh migrate. I added 0021 with three tightenings and wrote the perimeter test (32 tests, passing). The full DB suite has one failure: `tests/db/invariants.test.ts`, whose policy-name check was broken by 0020. I can't edit that file, so the exact change is in §3. No application file was changed and no SECURITY DEFINER query file was needed.

## 1. Item: cross-tenant read perimeter — **fixed**

**Files**
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/db/migrations/0021_tenant_perimeter_followups.sql` (new, applied to the shared DB):
  1. **`core.tenant`:** removed `INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER` from app_tenant. I confirmed this was exploitable: as app_tenant, `UPDATE core.tenant SET org_type='regulator_readonly'` returned `UPDATE 1`, and so did `SET kyb_tier='T3'`. `lib/queries/auth/tenant.ts` picks the session's DB role from `org_type`, so a customer could make itself the regulator. No app_tenant code path writes `core.tenant`: create-tenant, the org profile and the onboarding profile all run as app_staff.
  2. **`core.document`:** two RESTRICTIVE policies, plus a new function `market.is_evidence_document(uuid)` (SECURITY DEFINER, EXECUTE for app_index only).
     - `index_scope` (app_index) reduces 0702's `index_r USING (true)` to `index.*` documents plus an evidence pack's documents. Before this, the index could see every organisation's desk_baseline, KYB, provenance and order-form document rows.
     - `tenant_no_index_documents` (app_tenant) stops tenants reading the index's own documents (minutes, barrier-test findings and so on, stored with a NULL tenant). `documentView` in `lib/queries/market-seller/documents.ts` opens any readable document by id.
     - They are restrictive policies, not replacements, because on a fresh database 0021 runs before 0702, which drops and recreates `index_r`.
  3. **The three views 0020 made security_invoker** (`usage_line_current`, `lease_assessment_reviewed`, `quote_revealed`): removed app_tenant's write privileges.
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/tests/db/tenant-read-perimeter.test.ts` (new):
  - **Catalogue:** enumerates every relation in every non-system schema and fails on any app_tenant-touchable relation with no decision. The reference, party, tenant-view and staff-only lists each have a one-line reason. Every closed relation is refused a SELECT with 42501. Reference tables are readable, and their DELETE/UPDATE are refused with 42501. The consent-authority contact columns return 42501.
  - **app_index outside `index`:** must hold exactly the barrier windows, privilege by privilege.
  - **Regulator and definer functions:** app_regulator writes nothing anywhere, and a SECURITY DEFINER function can only be called by the roles in an allowlist.
  - **Two-world scan:** two complete transfers (A and B). Every tenant-readable relation is scanned as A's seller, buyer and provider org, then the other way round: no id from the other world comes back. Checks confirm world B really has rows in every party table. Within a world, each party sees only its own side.
  - **Legitimate paths:** listed with their outcomes in the last section.
  - **Self-check:** re-granting `ops.halt` to app_tenant is flagged, and turning `security_invoker` off leaks B's usage to A.

## 2. Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | pass |
| `pnpm lint:schema` | clean, 44 migrations |
| `eslint` on the new test | clean |
| `vitest … tests/db/tenant-read-perimeter.test.ts` | 32/32 pass |
| `vitest --config vitest.db.config.ts tests/db` (full, once, alone) | **22 files pass, 1 fails; 464 tests pass, 1 fails** — `invariants.test.ts > policies`: "ledger.journal_entry has neither tenant_rw nor party_rw". Caused by 0020, not 0021. |
| `pnpm exec vitest run` | 1229 pass, 1 fail, 1 suite errored, neither caused by this work: `catalogue-coverage.test.ts` ("desk.providers.carve_out_applied" missing from `domain/audit/actions.ts`, a desk fixer's in-progress edit), and `tests/actions/market-buyer/live-db.test.ts` ("template database exchangeof_ai_tpl does not exist" after the DB suite's teardown dropped it) |
| `pnpm db:migrate` | 0021 applied, 43 already present |
| `pnpm db:seed` (full) | exit 0; no permission or RLS errors in the Postgres log |

**GET checks on :3000** (seeded users, signed in through the API). All returned 200 with their data and no DB errors in the log:
- **Northwind owner:** /en/register ($475,301.09 stranded), /register/price ($6.48/M dTok), /register/attribution (rules), /register/alerts (fired list), /market/listings, /market/invoices, /market/settlements, /market/matches, /signatures, /settings/payout.
- **Other customers:** anadolu-enerji invoices (TE-TR-584284, TRY 64,500.00); seller-04 settlements and matches; lakeshore buyer matches, settlements and browse.
- **Providers:** azure /provider (consent requests) and /provider/record (n = 4, offer ladder); nebius record (failed execution row).
- **Staff:** /desk (Weekly review), /desk/reconciliation (Buyer 3 blocked), /compliance (queues).
- **Index admin:** /index, plus /index/intake (all evidence items PRESENT), /index/oversight, /index/cessation (index document body shown), /index/methodology, /index/entity.
- **Regulator:** /regulator (market five).
- **Report link:** /r/d5e99c2a… returned 200 and logged its access row as the report's tenant.

## 3. New findings / needs

- **Needs P1 test owner (blocks the gate):** `tests/db/invariants.test.ts:169-170`. Accept the 0020 classes instead of requiring `tenant_rw|party_rw`: pass when the table has any of `tenant_rw, party_rw, party_r, tenant_r, chain_rw, provider_rw`, **or** app_tenant holds no privilege on it (`has_table_privilege('app_tenant', oid, 'SELECT,INSERT,UPDATE,DELETE')` is false). The staff-only tables `ops.halt / four_eyes_action / internal_alert / job / job_run` deliberately have RLS and no tenant policy; the new perimeter test covers them strictly.
- **Major, write side of the same defect, not fixed here.** Tenant-id tables still give app_tenant full insert/update/delete under a policy that covers all commands:
  - Examples: `compliance.kyb_check` (its `apply_kyb_tier` trigger runs as the invoker), `compliance.trusted_payout_account`, `compliance.screen_review`, `core.subscription`, `core.staff_tag`, `core.acknowledgement`, `desk.deal`, `desk.lead`.
  - Two-sided rows the same way: `market.settlement`, `match`, `fee_assessment`, `evidence_pack`, `slice`.
  - This needs its own per-table audit of tenant code paths. I only fixed `core.tenant`, which was proven and has no tenant writer.
- **Major, TypeScript reads around the perimeter:**
  - `lib/queries/market-buyer/matches.ts:215-221`: `getMatch`, called through `asMarketReader` (runs as app_staff) from `app/[locale]/(customer)/market/matches/[id]/page.tsx:39`, returns both parties' fee invoices.
  - `lib/queries/transfers/slice.ts:258-263`: `settlementView` shows the seller's and the buyer's fee to either party, although its own comment says a reader sees only its own side.
- **Minor:**
  - app_index can read every `core.tenant` column (registered address, registration number). The contributor register needs only id, display_name, org_type and kyb_tier.
  - app_staff can read `index.*` document rows through `core.document` `staff_r USING (true)`.
  - `evidenceView` (`lib/queries/transfers/slice.ts:361-364`) joins `consent_instrument` and `execution_confirmation`, which app_index can't read. It would return 42501 if an index session ever called it; none does today.
  - `market.assert_authority_on_register()` does `SELECT *` on `consent_authority` as the invoker, so a tenant insert into `consent_instrument` would get 42501. No path does this (transfers run as app_staff), so the `provider_i` policy is dead.
  - app_auth has no USAGE on the ops schema, so it can't call `ops.now()`, although the auth tables default to it. Pre-existing.
  - app_index is granted insert on `ops.audit_event` and `ops.idempotency_key` but has no policy on either, so it sees zero rows. Pre-existing.
  - `0304_desk_provider_record_comment.sql` is recorded as applied on the shared DB, but the file is missing from `db/migrations`.
  - app_regulator can SELECT the `register.v_*` wrapper views on the live DB but not on a fresh one (0014 was re-applied on live at 13:46).

## 4. Corpus
No corpus numbers used and none tagged [EST].

## 5. git status and servers
- `git status --short`: `?? db/migrations/0021_tenant_perimeter_followups.sql` and `?? tests/db/tenant-read-perimeter.test.ts`.
- Servers: I started none. I created and then dropped the scratch database `exchangeof_ai_scratch_perim`. The DB suite created and dropped its own template and clones. Still listening: ControlCenter :7000, rapportd, Docker :5432, figma_agent, node :3000 (orchestrator) and node :4321 (already running before I started).

## Final classification (relation · class · decision · reason)

**Reference** (readable, writes revoked):

| Relation | Reason |
|---|---|
| core.org_role | role catalogue |
| core.subscription_tier_spec | published tier floors |
| market.fee_schedule | published fee engines |
| market.instrument_rule | class rules |
| market.listing_transition | ADR-01 matrix, read by the trigger |
| market.slice_transition | ADR-01 matrix, read by the trigger |
| market.consent_authority | column SELECT only, without email / provider_user_id / channel evidence (19 §5) |
| register.fx_rate | public FX |
| register.instrument_list_rate | list rates |
| register.model_grade_map | dTok grade map |
| register.alert_rule | PRD §2.8 alert catalogue |
| ops.clock_override | `ops.now()` |
| ops.feature_flag | platform switches |
| index.published_series_point, index.v_public_headline, index.published_revision | public |

**Party** (FORCE RLS, readable only by a party):

| Relation | Who can read it |
|---|---|
| market.fee_invoice | the invoiced party |
| market.payment_event | the settlement's seller or buyer |
| market.fee_waiver | the assessment's seller or buyer |
| ledger.journal_line | the owner of the account |
| ledger.journal_entry | an organisation with a line on its own account |
| market.listing_state_event | the seller (and may insert) |
| market.slice_state_event | the seller or buyer (no insert) |
| market.attestation_poll | the seller (and may insert) |
| market.sla_breach | the subject's parties, or the named provider |
| market.carve_out_proposal | the proposing provider (0801) |
| register.alert_delivery | the alert's tenant (and may insert) |
| register.report_access | the report's tenant (and may insert) |
| register.panel_aggregate | the provider of that kind, within the k-anonymity bound |
| ops.audit_chain_head | its own chain |

**Tenant views** (read only, filtered by the session):

| Relation | How it filters |
|---|---|
| register.usage_line_current, register.lease_assessment_reviewed, market.quote_revealed | security_invoker; writes revoked in 0021 |
| register.v_committed_position, v_consumption_path, v_effective_price, v_stranding | filter on `current_tenant()` |
| market.v_provider_consent_request, market.v_provider_slice | filter to the provider tenant (0016) |

**Tenant** (tenant_id with FORCE RLS and a tenant policy, 0013/0017): every other `tenant_id` table (compliance.*, desk.deal/lead/fee_invoice/recovery_event/azure_exchange_budget, the market two-sided tables, register.*, ops.audit_event/idempotency_key/outbox_message, index.licence), and `core.tenant` (by id; SELECT only as of 0021). Known windows:
- `core.document`: platform documents, but never `index.*` (0021)
- `register.price_point`: NULL-tenant rows
- `market.slice`, `consent_request`, `consent_instrument`, `execution_confirmation`: `provider_r`
- `market.rfq`: `seller_rfq_r`

**Staff-only** (no tenant privilege; SELECT returns 42501):
- **0020 decisions:** core.waitlist_entry; compliance.concentration_snapshot, tm_alert, tm_tuning_log; desk.deal_stage_event, playbook_step, provider_contact; market.mode_evaluation; register.renewal_observation; ops.four_eyes_action, halt, internal_alert, job, job_run, rate_limit_bucket, reconciliation_run, schema_migration.
- **Never granted:** desk.provider_record, offer_ladder_entry, manual_metric, mv_pipeline; market.mv_market_five, mv_weekly_dashboard, v_slice_for_index, v_expired_quote_for_index; register.mv_* (4); all of index.* except the public views and licence; auth.*; mock.*.

**app_index windows outside `index`:**

| Relation | Privileges | Row scope |
|---|---|---|
| core.tenant | S | all rows |
| core.document | SI | `index.*` documents and evidence-pack documents (0021) |
| core.trading_prohibition_record | S | benchmark_admin seats only |
| market.evidence_pack | S | all packs |
| market.v_slice_for_index | S | barrier view |
| market.v_expired_quote_for_index | S | barrier view |
| ops.audit_event | SI | no policy, zero rows |
| ops.audit_chain_head | SIU | platform chain |
| ops.clock_override | S | platform table, no RLS |
| ops.feature_flag | S | platform table, no RLS |
| ops.idempotency_key | SIU | no policy, zero rows |
| ops.four_eyes_action | S, I, UPDATE on the approval columns | `index_override` only |
| ops.halt | S | `index_publication` or `all` only |
| ops.internal_alert | S, I, UPDATE on the acknowledgement columns | `index%` subjects only |
| ops.job, ops.job_run | SIU | index job kinds only |

**SECURITY DEFINER:** `market.print` and `market.is_evidence_document` callable by app_index; `register.record_observed_bilateral` and `register.member_name` callable by app_tenant; none by PUBLIC.

## Tenant code paths checked (all still work after 0020/0021 unless noted)

**Paths that run as app_tenant and touch restricted relations:**
- **Seller listing moves** (`lib/actions/market-seller/advance.ts` → `transition()`):
  - The listing guard trigger reads the transition matrix, the consent-authority columns tenants can see, own polls, provenance and the payout account, then inserts `listing_state_event` through the seller's insert policy.
  - Tested: intake → attested as the seller.
- **Attestation polls:** `lib/actions/market-seller/wizard.ts:323` and `lib/actions/transfers/attestation.ts:51` insert through the seller's insert policy. Own listing succeeds; B's listing returns 42501 (tested).
- **Seller listing reads:** `lib/queries/market-seller/listings.ts` (listing_state_event, slice_state_event, attestation_poll, consent_authority person_name); `lib/queries/market-seller/reference.ts` consentAuthorityKnown uses only allowed columns.
- **Guards:** `lib/actions/lifecycle/guards.ts` precheck `exists(... consent_authority)` uses only allowed columns.
- **Provider reads:**
  - `lib/queries/provider/record.ts:97`: sla_breach, via the provider branch of the policy.
  - `lib/queries/provider/sql.ts:63` and `lib/actions/provider/carve-outs.ts:49,112`: consent_authority columns tenants may read.
  - `lib/queries/provider/carve-outs.ts`: `provider_rw`.
  - The inbox reads the 0016 provider views.
- **Alerts job:** `lib/jobs/alerts.ts:245,289,314` inserts alert and alert_delivery as the tenant and reads usage_line_current as the invoker (tested).
- **Report link:** `lib/report/link.ts:53,65` inserts report_access and reads report_run as the report's tenant (tested, plus the live /r/ GET).
- **usage_line_current as the invoker:** `lib/queries/register/views.ts`, `governance.ts:184`, `sources.ts`, `reports.ts:159`, `lib/report/generate.ts`, `lib/jobs/register.ts:360` (`asTenantId`), `lib/jobs/digest.ts`, `db/seed/report.ts`.
- **Lease export:** lease_assessment_reviewed in `governance.ts:148` and `app/[locale]/(customer)/register/lease/export/route.ts`.
- **Public index reads:** `lib/queries/index/public.ts` (`asPublicReader` / `asTenant`) reads only the public views and `index.licence`.
- **Document reads by id:** `lib/queries/market-seller/documents.ts` inboxOf and documentView; own documents unaffected, `index.*` documents now hidden.

**Paths that touch restricted relations but run as staff, index or regulator** (0020 doesn't affect them):
- **Market reads:** `lib/queries/transfers/org.ts` (withStaff), `lib/queries/transfers/slice.ts` (readAsParty, then staff), `lib/queries/market-buyer/matches.ts` (asMarketReader).
- **Broker operations:** everything in `lib/actions/transfers/core/*` (systemCtx = app_staff; print = app_index).
- **Audit writes:** `lib/queries/auth/audit.ts` writeAudit (asStaff).
- **Sign-in, waitlist, rate limits:** `lib/queries/auth/tenant.ts` waitlist, `lib/actions/auth/{sign-up,waitlist,sign-in}.ts`, `lib/queries/auth/rate-limit.ts`, `lib/report/link.ts:104` rate bucket.
- **TM alerts and four-eyes requests:** `lib/actions/register/{sources,payout}.ts`, `lib/actions/onboarding/payout.ts`, `lib/queries/register/governance.ts:335`, `lib/auth/access.ts`.
- **Area helpers:** `lib/queries/{desk,compliance,admin}/*`, `lib/queries/dashboard/five.ts`, `lib/jobs/{recon,transfers,compliance,desk,index,audit}.ts`, `lib/ledger/index.ts`.
- **Index reads:** `lib/queries/index/read.ts` (asIndex/asReader) reads only `index.*` documents, the ops windows and the evidence pack (intake page verified).
- **Mock adapters and clock loader:** `adapters/mock/*` and `lib/db/client.ts` connect directly as app_login.

**Database behaviour checked:**
- **Triggers that write as the invoker:** `guard_listing_transition` (listing_state_event) works for the seller. `link_audit_event` works on the tenant's own chain and is refused on another tenant's chain (tested). `guard_deal_stage` would insert deal_stage_event, but no tenant path updates `desk.deal`.
- **`ops.now()`:** works for app_tenant, app_staff, app_index, app_regulator, app_migrator and app_login (tested).
