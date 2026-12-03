

<!-- ===== REPORT fix:attestation ===== -->
# Report from package fix:attestation

# Wave-4b fixer ATTEST — report

## 1. Item: MAJOR security — `market.attestation_poll` is author-able by the seller — **fixed**

**The defect, as it stood.** 0020 gave `app_tenant` an INSERT policy (`party_i`) on `market.attestation_poll` for any listing the session owns, and 0023 carried it forward as class P. That row is the only evidence `market.has_fresh_attestation()` reads, and that function is what `g_attested` / `g_listed` (`db/migrations/0007_market.sql`) and their TypeScript mirrors (`lib/actions/lifecycle/guards.ts` `freshPoll`) ask before a listing may be attested or listed. On the live database, as `app_tenant`, `INSERT INTO market.attestation_poll (listing_id, strength, remaining_units, result) VALUES (<own intake listing>, 'strong', 999999, 'ok')` followed by `UPDATE market.listing SET state='attested'` was the seller answering, in its own words, the question the platform asks the provider — 20 §8 threat A1 with the check removed. The same session could stamp `market.listing.attestation_polled_at` / `attestation_strength`, which is the label a buyer reads on the board (20 §2) and the freshness the 24-hour job schedules from.

**Approach chosen: the broker path (`app_staff`), not a SECURITY DEFINER function.** `app_staff` has held INSERT on the relation (0012) and the `staff_w` policy (0020) all along, so nothing new is granted anywhere; the tenant simply loses a privilege. A SECURITY DEFINER function executable by `app_tenant` would have taken `result` as a parameter from a tenant session and so would not have been a smaller hole than the INSERT grant.

**How the FOR UPDATE problem was solved** (the reason the write-side fixer left this open): the re-poll no longer runs inside the tenant transaction that holds `FOR UPDATE` on the listing. It runs *before* that transaction opens. The lock is taken in step 1 of `perform()`; the poll now happens before `inTx`, so the `app_staff` INSERT gets its `FOR KEY SHARE` on `market.listing` through the FK without contention, commits, and the guards then read a committed row with exactly the same query as before. Two cases, both documented in the code:

- the move is already the **broker's own transaction** (`transfers/core/match.ts`, `transfers/core/consent.ts` at `consent_requested`, `desk/pipeline.ts`, `lib/jobs/transfers.ts` — all `systemCtx` → `app_staff`): the poll joins that transaction and stays atomic with the move, as it was;
- the move is the **seller's own** (`listed`, via `advanceListing`; Invariant 10 keeps `listing.transition.*` with the seller's `signing_officer`): the broker records the poll in its own session first.

`opts.tx` callers were checked one by one: the only one targeting a `REPOLL_ON` state is `consent.ts:123`, which is `app_staff`, so it stays in-transaction. No caller combines a tenant session with `opts.tx` and a re-polled target.

### Files

- **`/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/db/migrations/0031_attestation_poll_is_the_brokers.sql`** (new). 0023's decisions live in `ops.apply_tenant_write_perimeter()`, which an `AFTER INSERT` trigger on `ops.schema_migration` re-runs inside every later migration's transaction — so that function is the only place a write decision can be changed, and 0023 is applied and immutable. This file replaces the function with 0023's body and exactly two edited decisions:
  - `market.attestation_poll`: `'P'` → `'S'` (no INSERT/UPDATE/DELETE, `party_i` dropped; `party_r` SELECT untouched — the seller still reads its own listing's polls);
  - `market.listing`: tenant UPDATE columns `{state, exit_reason, transfer_by, attestation_polled_at, attestation_strength}` → `{state, exit_reason, transfer_by}`.
  The header carries the defect, the reproduction, the decision and the lock-ordering reason.
- **`lib/actions/transfers/attestation.ts`** — rewritten around one writer. New exports: `AttestationReading`, `readingOf(snap)` (the adapter's answer and only the adapter's answer: `polledAt`, `strength`, `remainingUnits`, `result`, `raw` — no caller composes one), `recordAttestationPoll(listingId, reading, tx?)` (joins `tx` when it is already an `app_staff` transaction, otherwise opens the broker's own via `asStaff`), and `repollAttestationAsBroker(kind, id)` for a tenant-driven move. `repollAttestation(tx, listingId)` keeps its signature for the existing broker callers. `suspendOnHardFail` unchanged.
- **`lib/actions/lifecycle/transition.ts`** — step 4 split into 4a (broker session, before the lock, for a tenant-driven move) and 4b (on this transaction, when `ctx.orgType === 'te_staff'`). The failure handling is unchanged: a poll that cannot run leaves the previous row and the guard fails on staleness, never a silent pass. The repoll sits inside `perform()`, so an idempotency replay still does not re-poll.
- **`lib/actions/market-seller/wizard.ts`** — the private `insertPoll` is gone. `pollAttestationAction` and `uploadProbeReceiptAction` compute the verdict in the seller's own session and then hand `readingOf(snap)` to `recordAttestationPoll`, the same pattern the write-side fixer used for the corridor and screen writes. The row is written whatever the verdict — a hard fail is evidence.
- **`adapters/mock/attestation.ts` — unchanged and not needed.** The mock already returns exactly the snapshot; `readingOf` is now the single translator from snapshot to stored row, so there was nothing to rewire.

### Tests (the proof)

`tests/db/tenant-write-perimeter.test.ts`:
- `DECISIONS['market.attestation_poll']` is now `cls: 'S'`, so the generic catalog block (privileges held == decision, no tenant write policy) and the generic ATTEMPTS block (every INSERT/UPDATE/DELETE on a staff-authored relation is 42501, as seller, buyer and provider) cover it; `market.listing`'s `upd` lost the two attestation columns, so the generic block now demands 42501 on them.
- New, named: **“a seller cannot author the attestation its own listing guard reads”** — 8 statements (an `ok` INSERT for its own listing, a copy of an existing row, three UPDATEs, a DELETE, and both listing stamps) all 42501, plus an assertion that the only `app_tenant` policy left on the relation is `party_r` (SELECT).
- New, named: **“the broker records the poll, and the seller's own move then reads that row — a hard fail holds the listing (Invariant 6)”** — `app_staff` records a `fail` poll, the seller's `intake → attested` is refused with `23514: reason=attestation_stale`; `app_staff` records `ok`, the same move succeeds and stamps `attested_at`; the seller then reads both polls (2) and its own state event (1).

`tests/db/tenant-read-perimeter.test.ts`: the “legitimate paths” case asserted the defect (a seller inserting its own poll). Rewritten to the stronger shape — the broker inserts, the seller's move still works and still writes its state event as the invoker, the seller reads its own poll, and the seller's INSERT is 42501 **for its own listing as well as** the other world's (it previously only checked the other world's).

## 2. Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | pass (exit 0) |
| `pnpm lint` | pass — 0 errors, 1 warning (pre-existing, `components/app/data-table.tsx:89`) |
| `pnpm lint:copy` / `lint:fmt` / `lint:enums` / `lint:tokens` / `lint:schema` | all pass |
| `pnpm exec vitest run` | 155 files passed, 1 failed, 1 skipped; **1733 passed, 1 failed**, 4 skipped |
| `pnpm exec vitest run --config vitest.db.config.ts tests/db` | **28/28 files, 611/611 tests pass** |
| `pnpm db:migrate` | `0031_attestation_poll_is_the_brokers.sql` applied; 50 migrations present; re-run clean (`0 applied, 50 already present`) |
| `pnpm db:seed` | done; **all 14 walkthrough preconditions ok** |
| Listing wizard on `http://localhost:3000` | walked once, all 8 steps → `listed` (below) |

**The one remaining `vitest run` failure is not mine:** `tests/perimeter/inv-23-idempotency.test.ts` names `lib/actions/provider/carve-outs.ts` as missing an idempotency key — that file and its new `lib/actions/provider/carve-out-input.ts` are mid-edit by the provider/carve-out fixer.

Two runs earlier in the session showed more failures; both were collisions, and both are named so nobody re-chases them: (a) `tests/db` clone-database names collide when two fixers run vitest at once (`database "exchangeof_ai_t_tenant_write_perimeter_1" does not exist` mid-run); (b) `tests/perimeter/inv-*` read the **live** database, so running `pnpm db:seed` while they are running fails ~15 of them. Both re-ran clean in isolation.

**Walkthrough (HTTP, as the seeded seller).** Signed in with `POST /api/auth/sign-in/email` as `seller-02-signing@seller-02.example` (no password typed into a browser; no Playwright). Drove all eight wizard actions against `/en/market/listings/new` through Next's progressive-enhancement form encoding (`$ACTION_REF_1` / `$ACTION_1:0` / `$ACTION_1:1`), on commitment `aa84e304…` (Azure PTU), 10 units:

```
chooseCommitment → createSlice → declareProvenance → pollAttestation
  → computeCorridor → runScreen → precheck → signAndSubmit     all 200
```
Result in the database: `state=listed`, `corridor_status=open`, `screen_band=green`, `transfer_by=2026-12-30`, `attestation_strength=strong`, `attestation_polled_at` stamped; **two `market.attestation_poll` rows**, both `strong / 1600.000000 / ok` — the wizard's step-4 poll and the `listed` re-poll, both written by `app_staff` (a tenant session holds no INSERT, so a failure would have surfaced as a refusal and the listing would have held at `attestation_stale`); four state events `intake → attested → kyb_cleared → consent_precheck → listed`.

**Probe rows removed afterwards as superuser:** the probe listing (cascading its poll rows, state events and provenance declaration) and its two `core.document` rows. `seller-02` is back to its six seeded listings; `market.listing` 33, `market.attestation_poll` 41 — no probe row left. Audit rows were kept: the chain is append-only.

*Not exercised over HTTP:* the probe-receipt re-poll (`uploadProbeReceiptAction`). It needs a weak instrument at `intake`; Northwind's Anthropic commitment was refused at `createSlice` and I did not want to consume a seeded weak-instrument listing. It is the same one call (`recordAttestationPoll`) as the step-4 poll that was proved, and it typechecks.

## 3. Requests / notes to other packages

- **None blocking.** The two fixers whose migrations landed alongside mine already carried my decision forward correctly: `0040_provider_account_secret_pointer.sql` replaces `ops.apply_tenant_write_perimeter()` and keeps the `market.attestation_poll → 'S'` row verbatim, and `0033_register_verification_and_engine_outputs.sql` deliberately does not replace that function. I verified on the live database after all three were applied: `app_tenant` holds only `SELECT` on `market.attestation_poll`, and only `{state, exit_reason, transfer_by}` UPDATE on `market.listing`.
- **Warning for whoever adds the next perimeter migration:** three files now CREATE OR REPLACE the same function (0023 → 0031 → 0040). The next one must start from **0040's** copy, not 0023's, or two decisions are silently reverted. Worth a line in the migration-ownership notes.
- `tests/db/tenant-write-perimeter.test.ts` is being edited by three fixers at once (mine, 0033's `jobOnly`, 0040's `register.provider_account`). The file on disk holds all three and the whole `tests/db` suite is green, but the orchestrator should diff it once before committing.

## 4. Anything new I found

- **Minor, behaviour change worth knowing:** the poll row now commits independently of the transition that triggered it for a seller-driven move. This is the honest direction — a poll is a record of what the provider said at an instant, and a hard-fail poll that used to vanish with the refused transaction now stays as evidence for `lib/queries/compliance/reverification.ts`'s 24-hour hard-fail list. `market.has_fresh_attestation()` and the TypeScript `freshPoll` are unchanged, so the refusal wording and Invariant 6's "within one cycle" are unchanged.
- **Pre-existing, not fixed (outside this item):** `market.has_fresh_attestation()` asks only whether *an* `ok` poll exists in the 24-hour window, so a `fail` re-poll a minute after a successful wizard poll does not by itself refuse the DB guard — it is the TypeScript guard (`freshPoll` reads the *latest* poll and requires `result='ok'`) that catches it, plus `suspendOnHardFail` in the 24-hour job. Both halves now read a row the seller cannot write, so the asymmetry is no longer exploitable, but the two guards are not literally the same predicate. Worth a look if anyone hardens 0007's guard functions.
- `db/seed/market-seller.ts:272` inserts `market.attestation_poll` as the migrator — unaffected.

## 5. Corpus numbers

None used. No `[EST]` figures; every rule cited is a corpus line (08 §2.5, 19 §2, 20 §2/§8 A1, Invariants 6/10/14/15, ADR-01).

## 6. `git status --short` (my paths) and servers

```
 M lib/actions/lifecycle/transition.ts
 M lib/actions/market-seller/wizard.ts
 M lib/actions/transfers/attestation.ts
 M tests/db/tenant-read-perimeter.test.ts
 M tests/db/tenant-write-perimeter.test.ts
?? db/migrations/0031_attestation_poll_is_the_brokers.sql
```

**Servers: I started none and stopped none.** Still listening, none of it mine: `ControlCenter` :7000, `rapportd` :56705, Docker Postgres :5432, node :3100 (the gate runner's), the Figma agent :44960, node :4321, and the founder's `next dev` :3000. Scratch files (the walkthrough driver, the extracted SQL) live only in the session scratchpad; nothing temporary was left in the repository.


<!-- ===== REPORT fix:verify-rule ===== -->
# Report from package fix:verify-rule

## Wave 4b · security fixer VERIFY: report

### 1. Items

**MAJOR security — `register.commitment.data_quality = 'verified'` enforced only in TypeScript: fixed.**

New migration `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/db/migrations/0033_register_verification_and_engine_outputs.sql` (applied live and on a fresh template). Its header carries the corpus: 16 §4.4, ADR-14 / 0201, 05 §3 (1)(2), Invariants 15 / 18 / 19, ADR-10 + `db/roles.sql`, and 0023/0024/0031.

The defect is worse than "a self-verified row": `register.record_observed_bilateral()` is EXECUTE-granted to `app_tenant` and is idempotent **per commitment version**, not per row. So one user could also re-price a record a second human had verified and call the function again for a *new* `index.market_reference`. Three rules now live in the database, in `register.assert_second_person_verification()` (BEFORE INSERT OR UPDATE on `register.commitment`):

- **(a)** a commitment inserted already `verified` is refused (`verification_not_at_intake`) — verification is a second *act* on a saved row;
- **(b)** when `data_quality` becomes `verified`, or `verified_by`/`verified_at` is re-stamped: `verified_by = core.current_user()` (`verification_not_the_session`), `verified_at = ops.now()` (`verification_clock`, ADR-17 — this value becomes `observed_at`/`effective_from` on the index reference), and `verified_by` ≠ the user who last saved the row (`verifier_must_differ`);
- **(c)** a term change on a verified record must re-open it (`verification_reopens`, 16 §4.4). Without (c), (a) and (b) are bypassable in a single UPDATE; this is the rule that actually closes the index-input path.

`app_migrator` is exempt (`pg_has_role(current_user,'app_migrator','MEMBER')`) because `db/roles.sql` says it is "NEVER a runtime connection" — the seed and the test factories write verified rows directly.

**Who last saved the row.** `register.commitment` has no `saved_by` column and `lib/db/schema/register.ts` (the Drizzle mirror `tests/db/schema-drift.test.ts` enforces) is outside my paths, so adding one would have gone red in a file I may not edit. Instead the answer comes from the ledger the corpus already gives it: 0005's `snapshot_commitment` writes `commitment_revision` version `OLD.version` with `changed_by`, so for a row at version V the last saver wrote revision V−1 — a lookup independent of trigger firing order. A row at version 1 had no such row, so 0033 adds `register.record_commitment_creator()` (AFTER INSERT) writing **revision version 0** with the creator, backfills the 44 existing rows from their first `register.commitment.save` audit event, and `listRevisions` filters `version > 0` so the page's diff list is unchanged. `commitment_revision` is INSERT-only for the tenant and `UNIQUE (commitment_id, version)`, so a marker can be neither rewritten nor displaced.

The action keeps its check and its `verifier_must_differ` message. `enteredByIn` (`lib/queries/register/computations.ts`) now reads **the same row the trigger reads**, with the audit event as the fallback, so the action refuses cleanly instead of the user meeting a raw 42501.

**MINOR security — the register engine's outputs: decided and fixed.**

**Decision: they stay tenant-role rows, with the INSERT policy pinned to the job's own run.** From the plan: Invariant 15's mechanism for these four tables is the *grant*, not a role move; Invariant 19 makes `desk.deal.baseline_forecast_id` → `register.stranding_forecast` the Desk's frozen fee baseline, and 05 §3 rule (1) says a baseline the engaged party authored makes the invoice indefensible, rule (2) pins `realised_stranded` to the same `model_version` from the same code path. Moving the write to `app_staff` would split `computeTenant`'s per-tenant transaction (it reads usage under RLS and writes the result in the same breath) and put the row outside the boundary that owns it, for no gain.

`ops.apply_register_engine_write_pin()` rewrites `tenant_i` on `register.stranding_forecast`, `commitment_spread`, `lease_assessment` and `alert` to
`WITH CHECK (tenant_id = core.current_tenant() AND core.current_user() IS NULL)`.
A job transaction leaves `app.user_id` empty (`lib/queries/register/sql.ts` `asTenantId`; `lib/jobs/alerts.ts`), a signed-in session never does. The UPDATE halves are deliberately **not** pinned — acknowledging an alert (PRD §2.8) and reviewing a lease verdict (Invariant 18) are human acts. `core.current_tenant()` still names every check, so 0023's catalog rule holds.

I did **not** replace `ops.apply_tenant_write_perimeter()` (0024 and 0031 each replaced it wholesale, and 0031 silently reverted 0024's `provider_account.secret_name` narrowing — see §3). The pin is its own idempotent function and `ops.reapply_tenant_write_perimeter()` now runs both, in order, so it survives every later migration. Idempotency is by policy **oid**, not just by expression: re-running changes nothing.

`lib/jobs/register.ts` needed no change — `computeTenant` already runs through `asTenantId`, so "Run now" (`runForecastAction`) still works.

**Note on the file I applied twice.** My first version of the pin used `LIKE '%current_user() IS NULL%'`, which never matches because `pg_get_expr` deparses `core."current_user"()` with quotes — the function was correct but re-created the four policies on every migration. I rolled 0033 back cleanly on the shared database in one transaction (dropped both triggers and both functions, deleted the 44 genesis rows, restored 0023's `reapply` body, re-ran `apply_tenant_write_perimeter()` to put the four unpinned policies back, deleted the `ops.schema_migration` row), fixed the predicate and re-applied. No other migration had run in between; the file on disk is the applied one.

### 2. Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | **pass** (exit 0) |
| `pnpm lint` | **pass** — 0 errors, 1 pre-existing warning (`components/app/data-table.tsx:89`) |
| `pnpm lint:copy` / `lint:fmt` / `lint:enums` / `lint:tokens` / `lint:schema` | **pass**, all five |
| `pnpm exec vitest run --config vitest.db.config.ts tests/db` | **pass — 28 files, 611 tests** (was 26/588 before the wave; `register.test.ts` 32/32, `tenant-write-perimeter.test.ts` 83/83) |
| `pnpm exec vitest run` | 154 files passed, 1 skipped; **1728 passed, 1 failed, 9 skipped** — the failures are other fixers', see below |
| `pnpm db:migrate` | `0033` applied; 50 migrations present, 0 pending |
| `pnpm db:seed` (full) | done; walkthrough preconditions **13 of 14 ok** (the one FAIL is the Azure consent request, a known consumed-fixture item, not mine) |
| HTTP on :3000, two seeded users | see below |

**Not mine, in the full `vitest run`:**
- `tests/perimeter/action-registry.test.ts` and `tests/perimeter/inv-23-idempotency.test.ts` — `lib/actions/provider/carve-out-input.ts` is not in the generated barrel and `lib/actions/provider/carve-outs.ts` takes no `idempotencyKey`. The provider/carve-outs fixer's in-flight files.
- `tests/perimeter/seed-idempotent.test.ts` — a postgres.js socket teardown crash under 157 parallel workers. **Passes alone: 5/5**, which is also the proof that the seed is idempotent with 0033's triggers.
- `tests/unit/domain/strand/lock-date.test.ts` — 5 s timeout on a pure-domain test under load. **Passes alone: 8/8.**

**HTTP, `http://localhost:3000`, signed in through `/api/auth/sign-in/email` as two seeded Northwind users** (`northwind-finops`, role `finops` — holds `register.commitment.write`; `northwind-signing`, role `signing_officer` — holds `register.commitment.verify`), driving the real Server Actions:

| Step | Result |
|---|---|
| `POST /en/register/commitments/new` as **finops** | 200; row created `unverified` v1; `commitment_revision` v0 `changed_by = finops`; audit `register.commitment.save` |
| `GET …/verify` as **signing** | 200, renders "entered by Marcus Reed" — `enteredByIn` reading the new marker |
| `POST …/verify` as **signing** | 200; `verified`, `verified_by = signing`, `verified_at = 2026-09-14T09:00Z`, v2; revision v1 `changed_by = signing`; audit `register.commitment.verify` with `entered_by = finops`; **one** `index.market_reference` written, `basis = observed_bilateral`, rate `132.0000000000`, `openai_gc` |

So the second-person path still works end to end. The **negative** over HTTP could not be exercised through the UI, and for a good reason: no customer role holds both `register.commitment.write` and `register.commitment.verify` (`lib/auth/roles.ts` — `owner`/`admin`/`finops` write, `signing_officer` verifies), so one person cannot reach both verbs. The refusals are proved instead against the real session door (`SET LOCAL ROLE app_tenant` + the `app.*` GUCs), both in `tests/db/register.test.ts` and by hand on the live database:

```
self-verify (enterer = verifier)      → 42501 verifier_must_differ
re-price a verified record            → 42501 verification_reopens
INSERT … data_quality = 'verified'    → 42501 verification_not_at_intake
INSERT stranding_forecast as a person → new row violates row-level security policy
INSERT stranding_forecast as the job  → ok
second-person verify by another user  → ok
```

Probe rows: my HTTP probe commitment, its revisions and its `index.market_reference` are gone (something else on the shared database removed them mid-run twice — see §3). Final state: 44 commitments, 44 genesis rows, 0 rows labelled `W4B%`.

### 3. New findings

- **Resolved while I worked, worth recording.** `0031_attestation_poll_is_the_brokers.sql` replaced `ops.apply_tenant_write_perimeter()` with a body based on 0023 and thereby **reverted** `0024_provider_account_secret_pointer.sql`'s narrowing of `register.provider_account` back to whole-row UPDATE — both were applied live in that order. That fixer has since renumbered their file to `0040_…`, and the live function now carries both decisions. The general hazard stands: **two fixers replacing the same function in the same wave silently overwrite each other's decision table.** This is why 0033 adds a separate function rather than a fourth copy of that one. If a later migration replaces `ops.reapply_tenant_write_perimeter()` with 0023's two-line body, the engine pin stops being re-applied (the policies stay, they just stop being repaired).
- **`lib/actions/register/sources.ts` was modified by another fixer** (the 0040 secret-pointer work) although it is on my path list. I did not touch it. Shared-path collision for the orchestrator to note; the same is true of `tests/db/tenant-write-perimeter.test.ts`, which both the attestation-poll fixer and I had on our lists — my edits there are additive (a `jobOnly` flag on four decisions, the engine-pin function in the function-privilege assertion, a dedicated unverified commitment fixture, and the commitment edit written in the app's re-opening shape).
- **Something is deleting rows on the shared database mid-run.** My HTTP probe commitment vanished twice within a minute of being created (and its `ops.audit_event` rows with it, which should be append-only). Probably another fixer's probe cleanup running `DELETE` by label or a broad superuser sweep. Harmless to me, but an append-only chain that loses rows is worth someone checking.
- **Seeded commitments predating 0033 have no named enterer** (38 of 44 genesis rows have `changed_by = NULL`, because `db/seed/register.ts` writes a `register.commitment.save` audit event for the Northwind commitments only). For those the DB cannot identify a last saver and falls back to permitting — exactly as the existing TypeScript check already did, so this is not a regression. Every commitment created *through the app* is covered. Closing it properly needs `db/seed/**` (not on my paths) to write the enterer.
- **Still open in the same area, not routed to me:** `register.weekly_digest` and `register.alert_delivery` are also job-authored as the tenant and are not pinned — the same one-line decision would cover them (`ops.apply_register_engine_write_pin()` is the place). `register.record_observed_bilateral()` remains EXECUTE-granted to `app_tenant` and callable directly; with 0033 it can no longer be fed a self-verified or a post-verification-edited row, which was the actual hole.

### 4. `git status --short` (my paths) and servers

```
?? db/migrations/0033_register_verification_and_engine_outputs.sql
 M lib/queries/register/commitments.ts
 M lib/queries/register/computations.ts
 M tests/db/register.test.ts
 M tests/db/tenant-write-perimeter.test.ts
```
`lib/actions/register/sources.ts` also shows as modified — that is the 0040 fixer's change, not mine. `lib/jobs/register.ts` and `lib/actions/register/**` needed no edit from me.

**Servers: I started none and stopped none.** I opened a Browser-pane tab against the founder's `next dev` and closed it again. Still listening, all pre-existing: `ControlCenter` :7000, `rapportd` :56705, Docker Postgres 127.0.0.1:5432, the figma agent :44960, `node` :4321 (not this project's), and the founder's `next dev` :3000. No Playwright was run; nothing bound :3100.


<!-- ===== REPORT fix:journeys ===== -->
# Report from package fix:journeys

All 12 journey failures are fixed and verified green in both locales. Final report:

---

# Wave 4b · journeys fixer (compliance ×5, provider ×1): report

## 1. Per item

### compliance.spec.ts — "approve the seeded waitlist entry" (en + tr) — **fixed (seed defect; the product was right)**
The page said it out loud in the trace: `REF · org_creation_refused · rule ADR-11`, and `ops.audit_event` carried `{"reason":"org_creation_refused","outcome":"refused"}`. `approveWaitlistEntryAction` refuses `'the applicant has no account'` (`/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/actions/auth/waitlist.ts:118`) because the approval makes that account the new organisation's owner. `db/seed/compliance.ts` seeded the exhibit as a bare `core.waitlist_entry` with no `auth."user"` — a shape the product cannot produce (`signUpAction` writes the waitlisted user **and** the entry in one step), so the Approve button on that card could only ever refuse.

Not a test defect and not a product defect: **the exhibit was malformed**. `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/db/seed/compliance.ts` now seeds the applicant's `auth."user"` (`status='waitlisted'`) + `auth.account` with the entry, the same three rows `db/seed/auth.ts` gives its own `waitlist:cartwright` exhibit (which the compliance journey must not use — `full-lifecycle.spec.ts:441` owns that one).
Proof: the journey, plus `tests/perimeter/seed-idempotent.test.ts` (builds the scenario from nothing, re-runs without changing a row count) — 5/5.

### compliance.spec.ts — "approve a pending KYB tier so the queue closes" (en + tr) — **fixed (product defect)**
Clicking Approve did nothing at all: the check stayed `pending`, nothing rendered, and there was **no `compliance.kyb.decide` audit row** — the action was never reached. Cause: an HTML form posts every field it renders, so the untouched bank-jurisdiction box posts `''`, and `bankJurisdiction: z.string().length(2).optional()` rejects `''` → `guarded()` returned `invalid` before the handler → `<Banner>` rendered nothing for `invalid`. A silent no-op, which COMMON §9 forbids ("errors never turned into an empty result"). P2 had already met and fixed this exact thing on `/compliance/waitlist` (`override()` in `lib/actions/auth/waitlist.ts:68`).

- New `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/actions/compliance/input.ts` — `blank(schema)`, a pure-zod module (no DB import, so an action test can import the real rule instead of copying it).
- Applied to every optional form-fed field: `kyb.ts` (bankJurisdiction, note), `payouts.ts` (newBankJurisdiction), `appeals.ts` (note, feeCreditAmount, feeCreditCurrency), `halts.ts` (scopeRef), `holds.ts`, `provenance.ts`, `tm.ts`, `four-eyes.ts` (note). The `.length(n)` ones were hard failures; the rest were storing `''` where the column means NULL. **No rule was loosened** — a value that IS given is still held to `length(2)`/`length(3)`.
- `components/compliance/compliance-form.tsx` and `components/compliance/waitlist-decision.tsx` now render `status === 'invalid'` (same shape as `components/provider/provider-form.tsx:105`), so a refused input can never again be silence.
- Test: `tests/actions/compliance/schemas.test.ts` — new describe "a blank optional field is ABSENT, not the empty string", 7 cases built from the exact FormData each form posts, including "a required field is NOT made optional by the same helper". 64/64.

### compliance.spec.ts — amber hold release · payout second signer · halt request/approve/restore (en + tr) — **fixed (the tests asserted the wrong thing)**
The actions were working all along: `compliance.holds.decided → ok`, `compliance.four_eyes.approved → ok`, `compliance.four_eyes.requested → ok` are all in `ops.audit_event` from the failing run, with the rows changed. Each test asserted a **client-side success line** (`"Labelled distressed"`, `"Approved."`, `"Requested."`) rendered by the form's parent — and every one of these actions calls `revalidatePath`, so the server re-renders the queue the decision just changed and **replaces the card that line lives in**: the released hold leaves "Open" for "Decided", the approved payout change swaps its Approve form for the Apply one, the requested restore swaps its Request button for the second signer's. The assertion was waiting on a frame that correctly no longer exists.

What the corpus asks for (08 §2.4 / §6 / §11) is the decision: the row changed and the queue closed. `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/e2e/journeys/compliance.spec.ts` now asserts that, in the page **and after a reload** (a confirmation that does not survive a reload was never written), plus the row itself via `readDb` — `screen_review.outcome='approved'` with its reviewer, `four_eyes_action.approved_by ≠ requested_by`, `halt.restored_at` with its `restore_four_eyes_id`. Strictly stronger than what it replaced.

Two more things in that file:
- **Every exhibit here is one-shot**, and `en`/`tr` run the file twice against one database; the seeds are `ON CONFLICT DO NOTHING`, so re-seeding does not re-open a spent exhibit. That is why tests 13–15 failed differently in `tr` in the baseline. The file now resets the walkthrough scenario in `beforeAll`/`afterAll` exactly as `full-lifecycle.spec.ts` does, and calls `isolateJourney(test)`.
- Button names now come from `msg(locale,'compliance',…)` rather than retyped strings, and a failed step reports the refusal banner instead of a bare timeout.

### provider.spec.ts:133 — "the azure authority consents; the engineer confirms execution" (en + tr) — **fixed (test); the transfer operation is NOT wrong**
The refusal was `moments_out_of_order` — `slice_consent_before_execution CHECK (consented_at < executed_at)`, `db/migrations/0007_market.sql:244`, Invariant 3, **strictly** less-than. The demo clock is pinned (`MOCK_CLOCK` + `CLOCK_EPOCH`; `ops.now()` reads `ops.clock_override` first), so a journey that consents and then confirms writes the *same instant* into both columns. `lib/actions/transfers/core/execution.ts` and `consent.ts` are correct and I did not touch them: they stamp `ops.now()`, and the CHECK is the invariant. In production the clock ticks; only the frozen demo clock collapses the two moments.

The walkthrough already solves this by narrating the days that pass (`full-lifecycle.spec.ts` step 6 advances the clock four days between its consent and its execution). `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/e2e/journeys/provider.spec.ts` now does the smaller true thing: the authority consents four hours **earlier** in the same business day, the engineer provisions at the walkthrough's "now". The clock only ever moves backward from the epoch and is put back before the execution step, so no row this file writes carries a future timestamp; `ops.clock_override` is written as the superuser under `app.env='dev'` (what `db/seed/index.ts` and `e2e/fixtures/isolation.ts` already do — nothing loosened), then P6's `syncServerClock()` makes the server re-read it. `isolateJourney(test)` added, so the clocks are restored around the file either way. No jobs are run, so nothing else moves.

## 2. Verification

| Command | Result |
|---|---|
| `pnpm exec playwright test e2e/journeys/compliance.spec.ts e2e/journeys/provider.spec.ts --project=en --project=tr` | **18 passed, 0 failed (5.9m)** — all 12 failures gone; both projects took the *write* branch of the provider test, so the clock gap + execution confirm ran twice |
| the same command, before any change (baseline, freshly reset DB) | 11 failed, 7 passed — reproduced every reported failure |
| `pnpm typecheck` | pass |
| `pnpm lint` | 0 errors, 1 warning (`data-table.tsx`, pre-existing) |
| `pnpm lint:copy` / `lint:fmt` / `lint:enums` / `lint:tokens` / `lint:schema` | all clean (50 migrations) |
| `pnpm exec vitest run` | 155/157 files, **1729 passed, 9 skipped, 0 failed** on the final run; one file (`seed-idempotent`) flaky under concurrent DB load, see below |
| `pnpm exec vitest run tests/actions/compliance` | 4 files, 64/64 |
| `pnpm exec vitest run tests/perimeter/{action-registry,inv-23-idempotency,journey-isolation}.test.ts` | 18/18 |
| `pnpm exec vitest run tests/perimeter/seed-idempotent.test.ts` (alone) | 5/5 (55s) — proves the seed change builds from nothing and re-runs without adding a row |
| `pnpm exec vitest run --config vitest.db.config.ts tests/db/compliance.test.ts` | 29/29 (the `compliance.appeal` grant item the write-side fixer left open is already green — nothing needed from me) |
| `pnpm db:seed` (full, shared DB) | done; one precondition warning, see §4 |

## 3. Edits outside my literal path list (all named, none silent)

- **`db/seed/compliance.ts`** — H-compliance's own seed, the file my journey is written against; the waitlist exhibit cannot be fixed anywhere else (§1). Adds the applicant's user + account only.
- **`tests/perimeter/journey-isolation.test.ts`** — removed `compliance.spec.ts` and `provider.spec.ts` from `PENDING`. The test itself demands this (`"now calls isolateJourney; remove it from PENDING"`); the list is shrink-only, so this tightens it.
- **`tests/db/tenant-read-perimeter.test.ts`** — **this was blocking the whole gate.** `A.user` at line 668 (migration-0031 fixer's new test) did not exist on `World`, so `tsc` failed, so `pnpm build` failed, so `webServer` never started and *no journey could run*. `buildWorld` already creates that user; I added `user: string` to the type and to the returned object (2 lines, no behaviour change). Owner should confirm they meant that user and not `staffUser`.
- `lib/actions/registry.ts` is generated (`pnpm gen`) and was stale against another agent's rename; regenerated, never hand-edited.

## 4. New findings (nobody listed these)

- **Another agent is editing this tree right now.** During my run `lib/actions/provider/carve-out-input.ts` was renamed to `carve-out-form.ts` (22:33) and `lib/actions/provider/carve-outs.ts` changed — both in my path list, neither touched by me. Their earlier state failed `tests/perimeter/inv-23-idempotency.test.ts` and `action-registry.test.ts`; both are green after `pnpm gen`.
- **`tests/perimeter/seed-idempotent.test.ts` is flaky under concurrent database work** — `write CONNECTION_CLOSED 127.0.0.1:5432` and `database "exchangeof_ai_perimeter_seed" does not exist`, while another agent's `exchangeof_ai_scratch_p5a` existed and `pnpm gen` was running. Passes alone, twice. Re-run it when the tree is quiet; not attributable to any code change.
- **Walkthrough precondition after a provider journey run (pre-existing, not a regression):** `pnpm db:seed` reports `FAIL Azure account_owner: an unanswered consent request in the inbox — 0 sent`. `provider.spec.ts` consumes the seeded `sent` consent request and an incremental seed cannot re-open it. Only `pnpm db:reset --scenario=walkthrough` (which the journeys' own global-setup runs) restores it. If the founder's preview must be demo-ready after every gate run, `provider.spec.ts` needs the same `afterAll` reset `compliance.spec.ts` now has (≈45s per reset).
- **`approveWaitlistEntryAction` never revalidates `/compliance/waitlist`** (`lib/actions/auth/waitlist.ts`, P2's): the approved entry stays on the officer's screen until a manual reload, unlike every other compliance queue. The journey now reloads and asserts the queue closed, so it is covered — but `needs P2`: a `revalidatePath(routes.compliance.waitlist)` after the approval/decline, or the `<AuthForm>` route refresh `<ProviderForm>` already does.
- **`lib/actions/compliance/input.ts` is the third copy of the same blank-field rule** (after `lib/actions/auth/waitlist.ts`'s `override()` and `lib/actions/provider/carve-out-form.ts`'s `blankToUndefined`). Three packages have now hit it independently; it belongs in one shared pure module. Not mine to create this wave.

## 5. Servers, ports, git status

Started: Playwright's own `webServer` on **3100** twice, stopped by Playwright both times (`lsof -nP -iTCP:3100` empty). Nothing else started; nothing killed. Still listening, all pre-existing: `ControlCenter :7000`, `rapportd`, Docker Postgres `:5432`, the figma agent, `node :4321` (not this project), and the founder's `next dev` on **:3000** — untouched. The shared database is back on the walkthrough scenario (clock `2026-09-14T09:00:00Z`, 1 pending KYB, 1 open amber hold, 2 open halts, 2 pending waitlist entries).

```
 M components/compliance/compliance-form.tsx
 M components/compliance/waitlist-decision.tsx
 M db/seed/compliance.ts
 M e2e/journeys/compliance.spec.ts
 M e2e/journeys/provider.spec.ts
 M lib/actions/compliance/appeals.ts
 M lib/actions/compliance/four-eyes.ts
 M lib/actions/compliance/halts.ts
 M lib/actions/compliance/holds.ts
 M lib/actions/compliance/kyb.ts
 M lib/actions/compliance/payouts.ts
 M lib/actions/compliance/provenance.ts
 M lib/actions/compliance/tm.ts
 M tests/actions/compliance/schemas.test.ts
 M tests/db/tenant-read-perimeter.test.ts        (unblocks pnpm build — §3)
 M tests/perimeter/journey-isolation.test.ts     (PENDING shrink, demanded by the test — §3)
 M lib/actions/registry.ts                       (generated by pnpm gen)
?? lib/actions/compliance/input.ts
```
`lib/actions/provider/carve-outs.ts` and `lib/actions/provider/carve-out-form.ts` also show as changed in my path list — those are the other active agent's, not mine.


<!-- ===== REPORT fix:onboarding-seed ===== -->
# Report from package fix:onboarding-seed

All items are done and every gate is green. Final report:

---

# Wave 4b — onboarding / seed / secret-pointer / carve-outs + RFQ cancel

## 1 · Items

### Item 1 — `lib/actions/onboarding/providers.ts` inserted as staff (MAJOR bug) · **fixed**

**The defect, confirmed.** `0012_grants.sql:34-39` gives `app_staff` SELECT on all of `register`, and INSERT/UPDATE on seven **named** register tables — `provider_account` is not one of them. So `asStaff` → 42501 on every submit of onboarding step 3, and the step could not be completed at all. It is not a missing grant: the account **is** the tenant's (16 §10.1; 0023 classifies `register.provider_account` tenant-authored and gives `app_tenant` the INSERT and UPDATE), which is also how P5-A's own connect flow writes it.

**The whole action, not just the insert.** `removeProviderAccountAction` had the same bug — `update … set revoked_at` as staff, same 42501. Both now run through `asTenant(tenantOf(session))`, built from `activeTenant(session)` so the org type picks the database role the same way every other tenant path does.

- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/actions/onboarding/providers.ts`

**The secret-store call and the probe path:** this step has neither, by design, and the test now pins that (`no secret store, no probe, no key column`). No credential is collected here — the shape check (`CREDENTIAL_SHAPE`) refuses one and records the prefix only. The secret store and the probe live in `lib/actions/register/sources.ts` + `connect-core.ts`, which item 3 covers.

**The test that would have caught it** — `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/tests/actions/onboarding/providers.test.ts`, 6 tests. A schema test could not catch this (the input never changed), so it is two halves:
- **source** — the file opens no staff transaction, and for each of the two `register.provider_account` statements the nearest preceding transaction opener must be `asTenant`;
- **probe** (`describeDb`, always rolled back) — the INSERT is `42501` as `app_staff` and succeeds as the tenant; a row naming another organisation is `42501`; the revoke is accepted as the tenant and `42501` as staff.

**Proven over HTTP** on :3000 as `buyer-04-owner`: account row created with the tenant's id, `secret_name` null, `ops.audit_event → onboarding.provider_account.add / outcome ok`. Probe row removed afterwards.

### Item 2 — `core.tenant.registered_address` seeded as a JSON string (MAJOR seed) · **fixed**

**Cause.** `db/seed/tenants.ts:120` passed `${JSON.stringify(address)}::jsonb`. postgres.js resolves the parameter's type from the cast, sees jsonb, and serialises the value it was given with `JSON.stringify` — so a string that already held JSON was stored as a jsonb **string**, `"{\"line1\":…}"`. `jsonb_typeof` = `string`, `->>'line1'` = null, so `lib/queries/auth/onboarding.ts:195` never ticked the profile step and `lib/actions/onboarding/kyb.ts` refused `profile_incomplete` for every seeded organisation. Live DB before the fix: **28 string, 2 object** (the two objects are `db/seed/compliance.ts`'s exhibit tenants, which have always used `sql.json()` — the correct call).

**Fix.** `registeredAddress(o)` helper + `sql.json(...)`, and the conflict clause repairs rows the seed cannot otherwise touch:

```sql
ON CONFLICT (id) DO UPDATE
  SET registered_address = EXCLUDED.registered_address
  WHERE jsonb_typeof(core.tenant.registered_address) IS DISTINCT FROM 'object'
```

Still idempotent (after the first pass the shape is `object`, so the WHERE never fires again) and it never overwrites an address a person edited through `/onboarding/profile`, which always writes an object. `_` in a timezone-derived city is now a space (`New_York` → `New York`). **No postal code is invented** (CLAUDE.md §2) — the three fields are the ones this seed has always carried; the profile form asks for a postcode the first time it is edited.

- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/db/seed/tenants.ts`

**Checked against the schema:** `registered_address` is the only `jsonb` column in `core.tenant`, and the only column in this seed whose shape could be wrong. The other seed file that writes `core.tenant` (`db/seed/compliance.ts`) was already correct.

**Re-seeded and verified over HTTP** (`pnpm db:seed --only tenants`, then a full `pnpm db:seed`): 30/30 tenants `object`. As `buyer-04-owner` on :3000 — `/onboarding/profile` now pre-fills `addressLine1` / `addressCity` from the seed (blank before), `saveProfileAction` → `ok`, then `submitKybTierAction` → `ok` with a real `compliance.kyb_check` row (`T2`, `pending`) and no `profile_incomplete`. Probe rows removed, `buyer-04` restored to its seeded shape.

### Item 3 — a tenant could update `register.provider_account.secret_name` (MINOR) · **fixed**

**Migration `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/db/migrations/0040_provider_account_secret_pointer.sql`.** `register.provider_account` moves from class T to M: `app_tenant` keeps INSERT/UPDATE on every column its own paths write and holds **neither INSERT nor UPDATE** on `secret_name`; `app_staff` gets `GRANT UPDATE (secret_name)` and a `staff_secret_u` policy (it gains no INSERT and no other column).

I closed **INSERT as well as UPDATE**, which is stronger than the item asked, because the escalation is the same either way: the store is keyed `te/<tenant slug>/<adapter>` for every tenant at once, so a session that can name the pointer can point its own account at another organisation's credential and have `lib/jobs/register.ts#refreshAccount` pull that organisation's usage into its own register.

**Code.** `lib/actions/register/sources.ts` — the connect flow (the only path that ever holds a credential) now writes the account in the tenant's own session and attaches the pointer immediately after in its own `asRegisterStaff` transaction, by the account's id. The old `on conflict … do update set secret_name = excluded.secret_name` is gone. Writing it by id rather than in the upsert is also what makes the two flows **compose**: `/onboarding/providers` records an account with no pointer, and a later connect attaches one to the same row — the case a naive column revoke would have silently broken (the account would exist with `secret_name` null and never ingest). Verified over HTTP, both orders.

**Why the migration replaces the whole perimeter function, and why it also installs a second guard:** 0023's decisions live in `ops.apply_tenant_write_perimeter()`, re-run by the `tenant_write_perimeter` trigger after every later migration, so a plain REVOKE would be undone by the next migration. 0040 therefore carries **0031's** version of that function forward with one row of its decision table changed. Because that function has now been replaced twice in one wave by two packages, 0040 also installs `ops.revoke_tenant_secret_pointer()` on its own `tenant_write_perimeter_z_secret` trigger (triggers fire in name order) — a no-op whenever the perimeter is already correct, which re-asserts this one column if a later migration replaces the perimeter with a version that forgets it.

**Tests** in `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/tests/db/tenant-write-perimeter.test.ts` (now 84 tests, all pass):
- the `DECISIONS` row for `register.provider_account` becomes M with the two column lists, so the file's own catalog enumeration and its column-by-column INSERT/UPDATE attempts judge it;
- a new escalation test — as a seller, `UPDATE … SET secret_name = 'te/<world B>/openai_admin_api'`, the identity update of the same column, and an INSERT naming the column are all `42501`, while `display_name` still moves the own row and `tenant_id` still cannot be moved to world B; and as `app_staff`, the pointer write succeeds while `display_name` and INSERT are `42501`;
- a new "survives later migrations" test — `GRANT INSERT, UPDATE ON register.provider_account TO app_tenant` plus the next `ops.schema_migration` row leaves the perimeter snapshot byte-identical and `secret_name` out of both grants.

**Fresh = live:** a fresh database (template0 → all 50 migrations) and the live database produce an identical ACL on this relation, column for column.

### Item 4a — `/provider/carve-outs` validation (MINOR UI) · **fixed**

All four failures reproduced exactly as reported, and one more: the `capCurrency` field is a free-text input, not a select, so a lower-case code was refused too.

The schemas moved out of the `'use server'` module to `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/actions/provider/carve-out-form.ts` and are now imported by both the action and the test. That is the real fix: `tests/actions/provider/carve-outs.test.ts` kept a hand-written **copy** of the schema whose own header said "a drift here is caught by the real form failing validation in a live smoke test, not by this file" — and there was no drift. The copy agreed with the original and both were wrong about what a browser posts, so the test passed while the form could not be submitted. A copy of a schema cannot catch a mistake it is a copy of.

- blank `<select>` / blank text input → `z.preprocess(blankToUndefined, …)` (the pattern `lib/actions/desk/providers.ts` and `lib/actions/transfers/doors.ts` already use);
- unticked checkbox → `z.unknown().optional().transform(checkboxValue)` (`z.unknown()` is *not* optional in zod v4: `expected nonoptional, received undefined`);
- `capCurrency` is trimmed and upper-cased before the enum — an ISO code is the same code in either locale, and `try` is `TRY`. `EUR` is still refused.

The file is named `carve-out-form.ts` rather than `-input.ts` because it is this area's form boundary and where the client `idempotencyKey` is required, which is the shape `tests/perimeter/inv-23-idempotency.test.ts` looks for beside a `'use server'` module (it failed on the first naming — Invariant 23's gate is intact, not loosened).

Test: `tests/actions/provider/carve-outs.test.ts`, now 15 tests, importing the real schemas, with a new block that parses exactly what the untouched form posts and asserts each blank optional comes back `undefined` rather than `''`.

### Item 4b — `cancelRfq` had no UI · **built, on `/market/rfq/[id]`**

**The brief decides it.** `cancelRfq` has existed in `lib/actions/market-buyer/rfq.ts` since P5-D, registered with the `rfq.cancel` permission, that permission is in `buyer_officer`'s role, `messages/{en,tr}/market-buyer.json` has carried `rfq.cancel` / `rfq.cancelling` / `rfq.cancelled` in both locales all along, and 0023's write perimeter admits exactly one tenant UPDATE on `market.rfq` — `open → cancelled` and nothing else. Every layer except the button was already built for it; a registered verb with no surface is a dead end (WAVE4.md). So it is built, not booked as debt — no `docs/debt-register.md` row.

- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/app/[locale]/(customer)/market/rfq/[id]/cancel-request.tsx` (new)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/app/[locale]/(customer)/market/rfq/[id]/page.tsx`

Rendered **only while the request is open** — after the deadline the quotes are the sellers' binding prices and closing is the broker's move; a submit anyway refuses `rfq_not_open` and that refusal renders with its rule. `router.refresh()` after `ok` for the same reason the provider forms do it (wave-4 E11): the action revalidates no path, so the state chip would otherwise still read `open`.

Verified over HTTP: the form renders on Lakeshore's **open** RFQ and is absent on Bosphorus's **closed** one (both locales — `Cancel` / `İptal et`); as `buyer-04-buyer` (`buyer_officer`) a throwaway request went `open → cancelled` with `closed_at` set and `market_buyer.rfq.cancel / outcome ok`; as the `owner` seat (which does not hold `rfq.cancel`) it renders the audited `permission_denied` refusal through `<Refusal>`, the same way the carve-out forms do. Nothing was submitted against the walkthrough's Lakeshore RFQ; the throwaway row is gone.

## 2 · Verification

| Command | Result |
|---|---|
| `pnpm typecheck` | pass |
| `pnpm lint` | pass — 0 errors, 1 warning (`components/app/data-table.tsx:89`, pre-existing) |
| `pnpm lint:copy` | clean — 895 files |
| `pnpm lint:fmt` | clean — 860 files |
| `pnpm lint:enums` | clean — 961 files |
| `pnpm lint:tokens` | clean — 457 files |
| `pnpm lint:schema` | clean — 50 migrations |
| `pnpm exec vitest run` | **156 files passed, 1 skipped · 1734 passed, 4 skipped** |
| `pnpm exec vitest run --config vitest.db.config.ts tests/db` | **28 files, 612 tests, all pass** |
| `… tests/db/tenant-write-perimeter.test.ts` alone | 84 pass |
| `pnpm db:migrate` | `0040_provider_account_secret_pointer.sql` applied (live) |
| `pnpm db:seed` (full) and `--only tenants` | done; 30/30 tenants `registered_address` = object |
| fresh database | template0 → 50 migrations → full walkthrough seed → **second full seed changes no row count**, and every `register.provider_account` ACL matches the live database exactly |
| HTTP on :3000 | profile save → KYB submit (`ok`, `kyb_check` written), provider-account add, connect (new account and onto an onboarding row), RFQ cancel, both locales |

Playwright was not run.

**Two failures I hit and their cause (both transient, both cross-fixer, both green now):** `tests/perimeter/seed-idempotent.test.ts` failed three times with `database "exchangeof_ai_perimeter_seed" does not exist` / `CONNECTION_CLOSED` — a second fixer running the same file dropped that database under mine (`DROP DATABASE … WITH (FORCE)` in its `beforeAll`), the same class as the open followup about `tests/helpers/global-setup.ts`. It passes in the clean full run above, and I reproduced its substance by hand on a private database. `tests/unit/domain/strand/lock-date.test.ts` timed out once at 5s under 14 concurrent vitest workers; it passes alone and in the clean run.

## 3 · New findings

- **Migration-number collision, this wave, needs the orchestrator to serialise.** Three fixers are replacing `ops.apply_tenant_write_perimeter()` at once. I first wrote `0024`, which `0031_attestation_poll_is_the_brokers.sql` then overwrote (it replaces the same function). I deleted 0024, removed its row from `ops.schema_migration`, and re-issued as **0040**, built on 0031's function text so the attestation decision is carried forward. **`0033_register_verification_and_engine_outputs.sql` (lines 24, 100, 279) still cites "0024"** — its owner should change those three references to 0040. `0033` composes cleanly otherwise: it adds `ops.apply_register_engine_write_pin()` and extends `ops.reapply_tenant_write_perimeter()`, and neither 0031 nor 0040 touches those. **If any fixer lands a migration numbered above 0040 that replaces the perimeter function, it must carry 0040's `register.provider_account` row forward** — the one-column guard in 0040 will correct the grant on the next migration either way, but the decision table should not silently disagree with itself.
- **Walkthrough precondition broken on the live database, not by me: `Azure account_owner: an unanswered consent request in the inbox — 0 sent`.** Slice `ba4627c3-ef17-48f6-a1d5-918e04ac2971` is still `consent_requested` while its request `9156a20d-5152-44cb-a1b0-0138c71f85b3` reads `consented` with `responded_at = 2026-09-13 09:00:00+00` — an inconsistent pair, and exactly what the wave-4 write-side fixer warned would happen if anyone answered the demo's only pending Azure request over HTTP. The seed cannot restore it (`ON CONFLICT (id) DO NOTHING`). One-line repair, for whoever owns `lib/actions/transfers/**` to confirm is safe: `UPDATE market.consent_request SET state = 'sent', responded_at = NULL WHERE id = '9156a20d-5152-44cb-a1b0-0138c71f85b3';`. I did not run it — another fixer may be mid-verification on that row. (The other two preconditions that failed mid-wave — the amber hold and the payout second signer — recovered on their own.)
- **`removeProviderAccountAction` has no UI either** (`app/[locale]/onboarding/providers/page.tsx` renders the add form and a read-only table; the same dead-end shape as `cancelRfq` was). Its 42501 is fixed and the DB test covers the UPDATE, but the verb is still unreachable. Not in my items — either a remove button on that table or a `docs/debt-register.md` row with its trigger. Owner: P2-auth / onboarding.
- **`db/seed/admin.ts:64` has the same double-encoded jsonb as the tenant seed** — `${JSON.stringify({ seeded: true })}::jsonb` into `ops.job_run.detail`, and `jsonb_typeof(detail)` is `string` for all 25 seeded rows. Harmless today (nothing reads a key out of it), same one-character class of fix (`sql.json(...)`). Outside my path list — owner: P5-I / admin. `db/seed/transfers.ts:367` (`reconciliation_run`) is the same shape and worth the same look.
- `tests/actions/provider/carve-outs.test.ts` was not the only hand-kept schema copy of this kind; the header it carried names `tests/actions/desk/deals.test.ts` and `tests/actions/auth/guard.test.ts` as following the same pattern. Both are outside my paths and neither is known to be wrong — but the same failure mode (a copy that agrees with the original and is wrong with it) is available to both.

## 4 · Paths touched, servers, scratch

```
 M app/[locale]/(customer)/market/rfq/[id]/page.tsx
 M db/seed/tenants.ts
 M lib/actions/onboarding/providers.ts
 M lib/actions/provider/carve-outs.ts
 M lib/actions/register/sources.ts
 M tests/actions/provider/carve-outs.test.ts
 M tests/db/tenant-write-perimeter.test.ts
?? app/[locale]/(customer)/market/rfq/[id]/cancel-request.tsx
?? db/migrations/0040_provider_account_secret_pointer.sql
?? lib/actions/provider/carve-out-form.ts
?? tests/actions/onboarding/providers.test.ts
```

(`lib/actions/registry.ts` is regenerated by `pnpm gen`; the rest of `git status` belongs to the other fixers running concurrently.)

**Servers: I started none and stopped none.** Still listening, all pre-existing: `ControlCenter` :7000, `rapportd`, Docker :5432 (the orchestrator's Postgres), the figma agent, `node` :4321 (not this project's), and the founder's `next dev` :3000.

**Scratch removed:** databases `exchangeof_ai_w4b` and `exchangeof_ai_w4b_seed` (created for the fresh-migrate and seed-idempotency checks) are dropped; only `exchangeof_ai`, `exchangeof_ai_tpl` and the pre-existing `exchangeof_ai_scratch_p5a` remain. Every HTTP probe row on the live database was removed afterwards (the provider accounts and their ingest runs/usage lines, the KYB check, the throwaway RFQ, the `w4b-*` idempotency keys, the probe secret in `mock.secret`); `buyer-04`'s `corporate_domain` and `registered_address` are back to their seeded values and the one mock secret my connect probe overwrote is restored to its seeded material. Audit rows were kept — the chain is append-only.


<!-- ===== REPORT gate:4b ===== -->
# Report from package gate:4b

{
  "green": true,
  "commands": [
    {
      "command": "CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough (initial)",
      "pass": true,
      "summary": "All 14 walkthrough preconditions 'ok' (clock pinned to CLOCK_EPOCH, amber hold 2h, Lakeshore RFQ 30h, report link 13 days, first-payout hold 6h, Series A 4/0 prints, Northwind Azure PTU verified, Lakeshore eligibility rows, Azure consent inbox, waitlist 1 pending, payout second-signer pending, Anadolu Enerji kyb_cleared, TR\u2194TR match, Northwind listing at listed)."
    },
    {
      "command": "pnpm typecheck",
      "pass": true,
      "summary": "pnpm gen + next typegen + tsc --noEmit: clean, exit 0."
    },
    {
      "command": "pnpm lint",
      "pass": true,
      "summary": "0 errors, 1 pre-existing eslint warning (react-hooks/incompatible-library in components/app/data-table.tsx re: TanStack Table useReactTable) \u2014 not a new finding."
    },
    {
      "command": "pnpm lint:copy",
      "pass": true,
      "summary": "clean \u2014 895 files, 75 strings, 5 patterns, 26 allowlist rows."
    },
    {
      "command": "pnpm lint:fmt",
      "pass": true,
      "summary": "clean \u2014 860 files."
    },
    {
      "command": "pnpm lint:enums",
      "pass": true,
      "summary": "clean \u2014 961 files."
    },
    {
      "command": "pnpm lint:tokens",
      "pass": true,
      "summary": "clean \u2014 457 files."
    },
    {
      "command": "pnpm lint:schema",
      "pass": true,
      "summary": "clean \u2014 50 migrations."
    },
    {
      "command": "pnpm test",
      "pass": true,
      "summary": "156 test files passed, 1 skipped (DB-gated describeDb block, expected under vitest.config.ts with no DB env); 1734 tests passed, 4 skipped. Error-level log lines in output are expected negative-path assertions (redaction, missing-idempotency-key tests), not failures."
    },
    {
      "command": "pnpm test:db",
      "pass": true,
      "summary": "28 test files passed, 612 tests passed, 0 failed."
    },
    {
      "command": "pnpm test:golden",
      "pass": true,
      "summary": "22/22 passed on the plain run and 22/22 again under LC_ALL=tr_TR.UTF-8 (44 total assertions) \u2014 includes the report byte-fixture and mail-catalogue checks that a prior wave-4 run had reported failing; now clean."
    },
    {
      "command": "pnpm test:perimeter",
      "pass": true,
      "summary": "30 test files passed, 338 tests passed, 0 failed \u2014 includes tests/perimeter/loading-states.test.ts, which now carries app/r/[id]/page.tsx in its EXEMPT map with a documented reason (no loading.tsx by design, to avoid committing 200 before token validation) rather than failing."
    },
    {
      "command": "pnpm build",
      "pass": true,
      "summary": "next build (Turbopack) compiled successfully, typechecked, generated all ~140 routes; only warnings were expected Better Auth dev-secret-strength notices."
    },
    {
      "command": "pnpm exec playwright test --project=en --project=tr",
      "pass": true,
      "summary": "524 tests: 502 passed, 22 skipped (route entries with no seeded seat or no page of their own, e.g. onboarding.root/settings.root/dev-only/outside APIs \u2014 by design in e2e/routes.ts), 0 failed. Runtime 26.7 minutes, one worker. Includes full-lifecycle.spec.ts's 14 sub-steps (the walkthrough as an E2E journey) passing in both locales, the full a11y/keyboard sweep passing (previously-reported axe violations on /login, the report link, /index/oversight, /desk/consents/new no longer reproduce), and every previously-reported failure cluster (compliance.spec.ts sign-in race, admin demo-switch env check, waitlist self-refusal, malformed-invitation 500) now passing."
    },
    {
      "command": "pnpm walkthrough",
      "pass": true,
      "summary": "Printed the current page order against the freshly-reset DB; all 4 parked clocks and Series A prints/published counts matched the seeded walkthrough baseline, confirming the DB was back in pristine state after the Playwright run (full-lifecycle.spec.ts's own before/after resets did their job)."
    },
    {
      "command": "GET-crawl of all 18 walkthrough steps (both /en and /tr) plus the malformed-invitation known-gap check, signed in per step via POST /api/auth/sign-in/email with the seeded password",
      "pass": true,
      "summary": "76 requests total (38 URLs \u00d7 2 locales): every one answered 200 with no refusal banner (role=\"alert\" text) in the rendered body. A batch of 8 requests hit transient curl connection errors (status 000, not server errors) on the first pass; retried individually and all returned 200 \u2014 not a server-side dead end."
    },
    {
      "command": "CONFIRM_DB_RESET=1 pnpm db:reset --scenario=walkthrough (final)",
      "pass": true,
      "summary": "All 14 walkthrough preconditions 'ok' again, DB left in the walkthrough scenario as required."
    }
  ],
  "failing": [],
  "walkthrough_dead_ends": [],
  "servers_left_running": [
    "3000 (node/next-server, founder's live next dev \u2014 pre-existing at session start, untouched; the child next-server worker PID changed mid-session, which is normal Next.js dev hot-restart behavior, but the parent 'next dev --port 3000' process (started 5:19PM, before this session) is the same one throughout)",
    "5432 (com.docker, Postgres \u2014 pre-existing, untouched)",
    "4321 (node, founder's unrelated preview \u2014 pre-existing, untouched, per task description)",
    "7000 (ControlCenter \u2014 macOS system listener, pre-existing)",
    "56705 (rapportd \u2014 macOS system listener, pre-existing)",
    "44960 (figma_agent \u2014 pre-existing, unrelated to this task)"
  ]
}
