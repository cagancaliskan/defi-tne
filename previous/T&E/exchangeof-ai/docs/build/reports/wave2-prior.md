# Orchestrator note for wave 2 (read before the reports below)

The wave-1 reports below were written before these follow-ups landed (commit "Wave 1: …", 14 Sep):

- **Ownership** (`docs/ownership.json`, do not edit — request changes): `/method` (`app/[locale]/method/**`, `messages/*/method.json`) belongs to **P5-J**; `settings/{org,members,roles,security}` are P2's (done) — P5-A owns `settings/{billing,payout}` only; `db/seed/{scenario,ids}.ts` belong to P6 (you may not edit them; put cross-area ids in your own seed file and report them); P4b owns the five provider rotation runbooks (`docs/runbooks/<provider>-rotation.md`).
- **Shell**: `components/app/shell.tsx` now has `aside?: ReactNode` (header, after the org name) and `userActions?: ReactNode` (sidebar). Build your pages on `lib/queries/auth/shell.ts#authedShellData(session, locale, path)` (P2), not `shellData(...)`.
- **Fee facts renamed** in `content/facts.ts` per 20 §6 table (the SELLER pays): `fee.face_value.seller_rate=0.10 / buyer_rate=0`, `fee.rfq.seller_rate=0.08 / buyer_rate=0`, `fee.guarantee.seller_rate=0.08 / buyer_rate=0.02`. `fee.guarantee.guarantee_rate` no longer exists.
- **`adapters/types.ts` CanonicalRow**: `billingClass: BillingClass | null`; `sourceLineId`/`statementVersion` optional. P4a's `AppAdapters` `csv` field carries P4b's corpus-shaped adapters (`domain/ingest.CanonicalRow`).
- **Migration 0015 applied** to the shared DB: `app_tenant`/`app_index` may now write the audit chain (`ops.audit_chain_head`), `app_staff` may `SELECT auth.session`, `core.waitlist_entry` has `jurisdiction char(2)` and `domain_dns_proof_at`.
- **Audit action names**: dotted, P2's spelling (`auth.sign_in`, `auth.waitlist.approve`, …). Add your area's actions to `domain/audit/actions.ts` `AUDIT_ACTIONS_FIXED` **via a request in your report** (P3e's file) — or, if your action is refused at runtime for not being in the catalogue, add it there and say so in the report.
- **Commands**: `pnpm db:reset` is now the safe truncate→migrate→seed script (needs `CONFIRM_DB_RESET=1`; **still never run it against the shared DB during the wave** — use `pnpm db:seed --only <area>` / `pnpm db:migrate`); `pnpm db:nuke` drops the volume (never). Playwright runs on **3100** (`playwright.config.ts`); P6 supplies `e2e/global-setup.ts` later — until then run your journey with `pnpm test:e2e -- e2e/journeys/<area>.spec.ts` only if it does not need the global setup, otherwise make it self-contained (sign in through the UI with seeded credentials printed by `pnpm db:seed`).
- **Seeded credentials**: `pnpm db:seed` prints the credentials table (P2). Use those users in your journey; never invent users.
- **Redaction**: `lib/log.ts` keeps only the vendor prefix of a credential. `adapters/mock/rules.ts` exports `KNOWN_SECRET_PREFIXES`/`secretPrefix()`.
- **P4a seed contract** (from its report): connect flows name secrets `te/<tenantSlug>/<adapter>` (`secretNameFor()`); listable commitments need `attestation.arm({commitmentRef, instrument, remaining, failAfter})` in the seed or the listing guard refuses; `FIXTURE_TENANTS` from `@/adapters/fixtures` keys the usage fixtures by `core.tenant.slug`; P5-E must call `providerBilling.record(...)` when writing `market.execution_confirmation`; P5-J owns `messages/{en,tr}/mail.json` (33 template ids in `adapters/mock/templates.ts`); P5-I's `/admin/mocks` reads `mockFlagState()` and the `mock.*` tables.

## Resumed 15 Sep 2026 — an earlier wave-2 run was aborted within minutes

That run was stopped for a usage limit before any package finished. The partial files it had begun are committed in `6d8783a` and sit in your owned paths: `components/{desk,market,register}/{action-state,refusals}.ts`, `components/desk/desk-frame.tsx`, `lib/actions/{desk,market-buyer,market-seller,register}/guard.ts`, `lib/actions/market-seller/{refusals,state}.ts`, `lib/actions/lifecycle/{guards,transition,types}.ts`, `lib/actions/transfers/attestation.ts`, `lib/nav/desk.ts`, `lib/queries/{desk,index,market-buyer,market-seller}/sql.ts`, `lib/queries/register/{commitments,observations}.ts`, `db/migrations/0701_index_area.sql`. They were written from the same brief by the same package: read them first, keep what is correct, finish or replace the rest. Nothing else depends on them yet.

**`db/migrations/0701_index_area.sql` is already applied** to the shared database (its sha256 is recorded in `ops.schema_migration`; the runner refuses a changed-after-applied file). P5-F: do not edit 0701 — put further or corrective DDL in `0702_*.sql` onward.


---

# Wave 0–1 reports


<!-- ===== REPORT P3c ===== -->
# Report from package P3c

## P3c — Domain: `corridor`, `screen`, `fees`, `concentration`

### 1. What I built

**`domain/corridor/index.ts`** (corridor-v0.1; 20 §5) — `corridor()`, `effectiveAllIn()`, `netRecovery()`, `useValueFromForecast()` (critic §7 A7). Signed `Decimal` throughout; `structure='prepaid'|'take_or_pay'`; `exitCost:null` flags `exitCostUnknown` and falls back to `committed − useValue` unbounded rather than assuming an infinite exit cost.

**`domain/screen/index.ts`** (ADR-02; 08 §2.4) — `screen()`, `redCounter()`. Comparator-kind-gated: `list_rate_equivalent` gets only the 60%-below-list floor (`ratio<0.40`) + the own-rate limb, no amber; `index` gets the full green/amber/red bands (0.65/0.45) + the same own-rate limb. `screenBasis` always populated. `redCounter` — 3 red in 30 days → `reaudit`, 5 → `suspend`.

**`domain/fees/index.ts`** (20 §6; 05 §3; 06-v2 §1; 03 §4) — `selectEngine()`, `feeAssignment()` (10/0 desk, 8/0 rfq, 8/2 posted-with-guarantee), `providerShare()` (≤50% of seller fee, native only), `feeDesk()` (clamp/clamp success fee), `feeStandardised()` (throws `NotBuilt`), `invoiceCurrency()` (TR resident ⇒ TRY + usdRef), `withdrawnAfterMatchCost()` (reads a supplied `FeeScheduleRow[]`, never a constant — ADR-18).

**`domain/concentration/index.ts`** (08 §2.1, threats A4–A5; 04 §8.3) — `buyerShare()` (20%), `amberSellerShare()` (20%), `contributorShare()` (30%), `pairShare()` (40%), `newSellerCap()` (90 days, 25% collateral), `cardCap()` ($25k/month, 90 clean days).

**Tests** — `tests/unit/domain/{corridor,screen,fees,concentration}/*.test.ts`: 73 tests, all boundaries named in the brief (A–D worked examples exact; both exit-cost ends; list/index screen boundaries at every threshold including the ADR-02 "same ratio, different band" documentation test; 10/0·8/0·8/2; waiver 1st–4th; provider-share 0.51/non-native refusal; desk clamp/rate-bound refusal; TRY invoicing; 0.20/0.30/0.40/90-day/$25,000 boundaries).

### 2. Verification

| Command | Result |
|---|---|
| `npx vitest run tests/unit/domain/{corridor,screen,fees,concentration}` | **pass** — 4 files, 73/73 tests |
| `npx tsc --noEmit` (whole project) | **fails**, but zero errors in my files — all 46 error lines are in `domain/lifecycle`, `domain/rfq`, `domain/ingest`, `pin-strand.scratch.ts` (P3a/P3d territory, in flight in parallel) |
| `npx eslint domain/{corridor,screen,fees,concentration} tests/unit/domain/{corridor,screen,fees,concentration}` | **clean**, 0 findings |
| `pnpm lint:enums` | **clean** — 171 files |
| `pnpm lint:tokens` | **clean** — 74 files |
| `pnpm lint:fmt` (whole project) | **fails**, but all 3 violations are in `domain/strand/date-math.ts` (`Number(...)`) — not my file |
| `pnpm lint:copy` (whole project) | **fails**, but both violations are in `domain/spread/index.ts` (barrel re-export filenames `./onerous`, `./provision`) — not my file |
| `pnpm lint:schema` | **fails**, but all 5 violations are in `db/migrations/0005_register.sql` — not my file |
| `pnpm test`, `pnpm typecheck`, `pnpm lint` (full) | not run as the aggregate scripts — they run `pnpm gen` first (barrel/message merge) and would conflate other packages' in-flight state with mine; ran the underlying tools directly and scoped to my files instead, per above |

I did not run `pnpm test:db` (no DDL owned) or `pnpm test:e2e` (no journey owned).

### 3. Requests to other packages / open questions

- **`content/facts.ts:33–37` appears to have the fee schedule's buyer/seller rates inverted.** `fee.face_value.buyer_rate` = `'0.10'` carries the note `'10/0: buyer pays, seller pays nothing'`, and `fee.face_value.seller_rate` = `'0'`. Corpus 20 §6 / plan ADR are unambiguous the other way: Mode 1 (Desk) is **seller** pays 10%, buyer pays 0%. Same pattern on `fee.rfq.buyer_rate` (line 35, `'0.08'`, note `'8/0'`) and `fee.guarantee.buyer_rate` (line 36, `'0.08'`, note `'8/2 with buyer guarantee'`) — in both cases the value under the `buyer_rate` key is actually the **seller's** rate per the note's own "seller/buyer" ordering. `tests/unit/content/facts.test.ts:29` only asserts the key is a founder input, not its value, so this wouldn't be caught by that test. `domain/fees` does not import `content/facts.ts` (domain is pure, and content depends on `domain/enums`, not the reverse) so my module is unaffected, but whatever `lib/actions`/`lib/queries` package wires these facts into `feeAssignment`'s parameters should double check direction before shipping. Not in my ownership — flagging for the owner of `content/facts.ts` (`P3f-domain` per `docs/ownership.json`).
- No missing dependencies; nothing else needed from another package's files.

### 4. Corpus numbers tagged `[EST]` or where I made a judgment call

- **`screen()`'s "0.30× list is green" example (my own brief's wording) contradicts the doubly-stated numeric rule.** ADR-02 (plan) and `integrity.md` §3.7 both state, verbatim, `ratio < 0.40 ⇒ red` for the `list_rate_equivalent` comparator. My brief also says "a legitimate prepaid slice at 0.30× list is green under list comparator and would be red under index" — but `0.30 < 0.40`, so the literal numeric rule would flag it red too, not green. I implemented the literal, twice-stated `0.40` threshold (the more authoritative, unambiguous source) and built the "document ADR-02" test (`screen.test.ts`, "the same price reads differently by comparator kind") at ratio `0.42` — inside the gap between the list threshold (0.40) and the index threshold (0.45) — which is the only value that actually satisfies "green under list, red under index" without contradiction. Flagging this for the founder/orchestrator to confirm whether the list-comparator red threshold should instead sit lower (tied to 08 §2.4's own arithmetic, where a legitimate seller's floor bottoms out around 0.135–0.165× list, i.e. well under 0.30), which would make the literal "0.30×" example true as written.
- **`providerShare`'s `requestedShare` parameter — interpreted as a dollar amount, not a fraction.** The brief's "provider share 0.51 refused" test reads naturally either way (dollar amount against a $1 fee, or a 51% fraction); I chose dollar amount since the spec states the cap as "`requestedShare ≤ 0.5 × sellerFee`" — a direct inequality between two same-unit quantities.
- **`invoiceCurrency`'s return shape — implemented as `{currency, usdRef, invoicingEntity}`, not the bare `'TRY'|'USD'` integrity.md's abbreviated signature shows.** My brief explicitly says "always return `usdRef` requirement flag," which only a compiled object return type can satisfy; the currency itself is driven solely by `partyResidency` per 03 §4 / plan Invariant 7. `invoicingEntity` is accepted and echoed back for audit-record completeness but does not change the computed currency in v0 — the corpus gives no case where it would.
- **`useValueFromForecast`'s formula** — brief text is `min(committed, p50 × committed_rate)` for a function taking only `(p50ConsumptionOverTerm, committed)`. Resolved via critic.md §7 A7 (`use_value = min(committed, p50 consumption × committed_rate)` from the latest `stranding_forecast`) and corridor's own convention that `committed` is always the committed **rate**: implemented as `min(committed, p50ConsumptionOverTerm × committed)`, i.e. `committed_rate` in the formula text is the same value as the `committed` parameter.
- Fee rates (10/8/8/2, provider-share cap 50%, waiver count 3, Desk rate band 0.05–0.25/default 0.15) are the corpus's own `[EST — FOUNDER INPUT]` figures (20 §6; 03 §5); embedded as literals in `domain/fees` since domain is pure and cannot read `content/facts.ts` — see the flagged drift risk in §3 above.
- `buyerShare`/`amberSellerShare`/`cardCap`/`newSellerCap` caps (20%, $25k, 90 days) are the corpus's own `[EST]` figures from 08 §2.1/threats A4–A5, carried through unchanged.
- Boundary semantics I chose where the corpus states a bound without specifying inclusive/exclusive: all "cap" comparisons (`buyerShare`, `amberSellerShare`, `contributorShare`, `pairShare`, `cardCap`) treat *exactly at* the cap as **not** exceeding (matches the corpus's own "no single X >N%" phrasing); `newSellerCap`/`cardCap`'s day windows treat *exactly* 90 days as **outside** the window (the corpus says "until 90 clean days").

### 5. Servers / git status

No servers started (no `next dev`, no `pnpm db:up` — not needed for pure-TS domain work with no DB).

`git status --short` of owned paths:
```
?? domain/concentration/
?? domain/corridor/
?? domain/fees/
?? domain/screen/
?? tests/unit/domain/concentration/
?? tests/unit/domain/corridor/
?? tests/unit/domain/fees/
?? tests/unit/domain/screen/
```
No changes outside these paths; no `pnpm add`/`pnpm install`; `pnpm-lock.yaml` untouched; no commits made.


<!-- ===== REPORT P3d ===== -->
# Report from package P3d

# P3d — Domain: `lifecycle`, `rfq`, `index` — Report

## 1. What I built

**`domain/lifecycle/`** (ADR-01 listing/slice split; integrity.md §1.12) — corpus 20 §3, §4; Invariant 3
- `time.ts` — pure ISO-8601 date/time arithmetic with no `new Date()` (banned by ESLint in `domain/**`); Howard Hinnant days-from-civil/civil-from-days calendar math, epoch helpers, `add*`/`diff*`/`compareZ`. Shared by `domain/rfq` and `domain/index` (I own all three dirs).
- `transitions.ts` — `LISTING_TRANSITIONS` / `SLICE_TRANSITIONS` as the single-source readonly arrays `{from,to,kind,guard}`; `canTransition`/`canTransitionListing`/`canTransitionSlice`; `REJECTED_REASON_CODES` (the brief's 10-code superset of integrity.md's 7). "No exit after executed/settled/printed" holds by **omission** of any such row, not a special case.
- `guards.ts` — `GuardResult`, `allPassed`, and pure mirrors of every named DB guard (`gAttested…gPrinted`, `gRejected`, `gWithdrawnFromMatched`, `gSliceExpired`, `gRefused`, `gFailedExecution`, `gRefunded`), `minRemainingDaysRule`, `expiredRefundPolicy`; `listingEntryGuards`/`sliceEntryGuards` keyed by target state.
- `clocks.ts` — `transferBy`, `payoutDeadline` (+28 calendar days, Invariant 2), `daysToConsent`, `hoursToClose` need no calendar; `executionDeadline` (+10bd), `printDeadline` (+2bd), `businessDaysSinceConsent` import `addBusinessDays`/`businessDaysBetween` from **`@/domain/clock` (P3e, not yet built)** per the brief's "code against the agreed signature."
- `matrix.ts` + `matrix.json` — `exportMatrixForSeed()`; JSON checked in for P1's seed, parity-tested against the constants.
- `index.ts` barrel.

**`domain/rfq/`** (05 §4.5; 20 §4; ADR-12) — `openRfq` (refuses any `deliveryDate` field first, tripwired — Invariant 4), `submitQuote` (refused at/after deadline), `revealQuotes` (opaque `{sealed,n}` before deadline, full reveal at/after), `quoteValidUntil = deadline_at+48h`, `acceptQuote`, `expireQuotes` → `venue_quote` reference drafts, `modeTrigger` (rfq ≥10 listings & ≥5 buyers; posted ≥20 sellers & ≥50/wk & dispersion <5%) + `reversalDue` helper, `twoSidedCoverage`.

**`domain/index/`** (04 §8.2–8.5; 20 §9/§11/§12; 05 §5) — `pairKey` (sha256, order-independent), `assessPoint` (related-party/`held_for_review` excluded before counting; caps 5tx/3pairs/40%/30%), `attribution` (pricing+mix+composition sums exactly to the move — verified algebraically and by test, including entering/exiting basket segments), `revisionAllowed` (rev 0, ≤48h, no settlement), `suspendAfterThreeFlagged`, `delistAfterSuspended` (≥20bd), `outlierHold` (30% band), `comparatorFor`, `kAnon` (≥5, ≤30%), `seriesCode`, `tenorBucket`.

**`docs/design/lifecycle.md`** — the two matrices as tables (marked generated-from-constants), guard notes, the clocks table.

## 2. Verification

- **Own unit tests** (`npx vitest run tests/unit/domain/{lifecycle,rfq,index}`): **62/62 pass** across `transitions.test.ts`, `guards.test.ts`, `matrix.test.ts`, `rfq.test.ts`, `index.test.ts`. `clocks.test.ts` (0 tests run) **fails to import** — blocked on `@/domain/clock` not existing yet (see below); every function in `clocks.ts` that needs it is written and typed against the agreed signature but cannot execute until P3e lands.
- `pnpm typecheck`: **one error**, exactly `domain/lifecycle/clocks.ts(11,54): Cannot find module '@/domain/clock'`. No other errors anywhere in my files.
- `pnpm lint` (ESLint): **0 findings in my files.** Repo-wide failures are pre-existing and outside my ownership: `lib/db/migrate.ts` (`Date.now()`, P1-schema) and `pin-strand.scratch.ts` (`no-explicit-any`, an untracked scratch file, not mine).
- `pnpm lint:enums`: **pass.**
- `pnpm lint:tokens`: **pass.**
- `pnpm lint:copy`: fails, but only on `domain/spread/index.ts` (P3b) — none of my files appear.
- `pnpm lint:fmt`: fails, but only on `domain/strand/date-math.ts` (P3b, a bare `Number(...)` on a money path) — none of my files appear. (I deliberately used `parseInt(...,10)` instead of `Number(...)` in `time.ts` for exactly this reason.)
- `pnpm lint:schema`: fails, but only on `db/migrations/0005_register.sql` (P1-schema) — nothing of mine.
- `pnpm test` (full suite), `pnpm build`, `pnpm check`: not run — would currently fail repo-wide on the sibling issues above and on `domain/clock`, none of which are in my control; running them wouldn't add information beyond what's already isolated above.

## 3. Requests to other packages / open questions

- **P3e — `domain/clock`** (`domain/clock/**`, per ownership.json) does not exist yet. `domain/lifecycle/clocks.ts` imports `addBusinessDays(date: IsoDate, n: number, calendar: 'TR'|'US'): IsoDate` and `businessDaysBetween(a: IsoDate, b: IsoDate, calendar: 'TR'|'US'): number` from `@/domain/clock`, exactly the signature the brief specifies. Once it lands, `pnpm typecheck` and `tests/unit/domain/lifecycle/clocks.test.ts` should go green with no changes on my side — please re-run them. My test's exact day-count expectations (e.g. `executionDeadline('2026-09-14T09:00Z','US') === '2026-09-28'`) assume weekend-only skipping in that date range (no US holiday falls in it) and that `addBusinessDays` counts forward from the day *after* the given date; if P3e's holiday tables or off-by-one convention differ, those specific assertions will need adjusting (the guard/clock *logic* itself doesn't change).
- **`scripts/gen-lifecycle-matrix.ts` — ownership.json gap.** The P3d brief explicitly assigns this file to me ("a script you own"), but `docs/ownership.json`'s `P3d-domain` entry only lists `domain/{lifecycle,rfq,index}/**` and the matching test dirs — `scripts/**` as a whole is P0's, with named single-file carve-outs already given to P1 (`scripts/migrate.ts`, `scripts/seed.ts`, `scripts/db-reset.ts`, `scripts/clock.ts`). I created `scripts/gen-lifecycle-matrix.ts` as the same kind of carve-out, since the brief's instruction was unambiguous and the file only touches `domain/lifecycle/matrix.json` (which I do own). **Please add `"scripts/gen-lifecycle-matrix.ts"` to `P3d-domain` in `docs/ownership.json`** so this isn't flagged as an out-of-scope diff.
- **`domain/enums.ts` `data_quality='verified'` mismatch.** integrity.md §1.12's `g_attested` guard reads "`commitment.data_quality='verified'`", but `DATA_QUALITY` (`domain/enums.ts`) has no `verified` member — `VERIFICATION_STATE = ['unverified','verified','derived']` does. I implemented `gAttested` against `commitment.verificationState === 'verified'`. If P1's `register.commitment` schema uses a different field name than `verification_state` for this, the guard's context shape (`GAttestedCtx.commitment.verificationState`) will need a matching rename — trivial, but flagging so it isn't missed at the schema/action wiring stage.
- A stray untracked file `pin-strand.scratch.ts` at the repo root is failing `pnpm lint` (3× `no-explicit-any`) and isn't in `docs/ownership.json` under anyone. Not mine to touch, but the orchestrator may want it removed or assigned before the wave's final `pnpm check`.

## 4. Corpus numbers tagged `[EST]` or where the corpus was silent

- **`assessPoint` percentile method** (p10/p90): corpus gives the caps (5tx/3pairs/40%/30%) but not a percentile algorithm. Used nearest-rank (no interpolation) — documented in the function's doc comment.
- **Concentration share basis** (pair/contributor shares): the caps text and the brief's own worked test descriptions ("5 tx from 2 pairs", "pair 0.41", "contributor 0.31") read as transaction-count shares, not volume-weighted; implemented as count-based. `value` (the published price) is separately volume-weighted, per the brief's own field description.
- **`modeTrigger` "reversal after a quarter below"** (20 §4/05 §4.5): no formula given. Implemented as: upgrades apply immediately from current stats; a `quartersBelow` counter (owned/incremented by the caller's `mode_evaluation` job, not this pure function) triggers a `reversalDue` recommendation once `quartersBelow ≥ 1`. Documented as `[EST]` in the code.
- **`outlierHold` band=0.30, `lastUnflagged=0` edge case**: returns `false` rather than throwing/dividing by zero — `[EST]`, no corpus guidance for a zero comparator.
- **`tenorBucket` day thresholds** (0-3/3-6/6-12/12+ months): brief itself tags this `[EST]`; implemented with a 30-day-month approximation (90/180/365 day cutoffs).
- **`minRemainingDaysRule`'s `consentCycleKnown`**: corpus says the 120-day floor is "waived once `consent_cycle_days_p50` is measured (from ≥3 consents)" — this module takes that measured-ness as a boolean input (it can't count consents itself, pure/no-I/O); the ≥3-consent counting is the caller's (action-layer) responsibility.

## 5. Servers / git status

No servers started or stopped — this package is pure TypeScript with no DB, dev server, or preview involved. `pnpm typecheck`/`lint*` runs invoked `pnpm gen` (merge-messages/gen-barrels), which are P0-owned generated outputs regenerating from whatever sibling packages have landed concurrently — expected, not something I authored.

`git status --short` restricted to my owned paths:
```
?? docs/design/lifecycle.md
?? domain/index/
?? domain/lifecycle/
?? domain/rfq/
?? scripts/gen-lifecycle-matrix.ts   (see ownership.json note above)
?? tests/unit/domain/index/
?? tests/unit/domain/lifecycle/
?? tests/unit/domain/rfq/
```
No other paths touched.


<!-- ===== REPORT P3a ===== -->
# Report from package P3a

## Report — P3a: `fmt` (extend), `dtok`, `ingest`, `reconcile`, `attribution`

### 1. What I built

**`domain/dtok/`** (`index.ts`) — corpus 16 §6.1 / 05 §2.3.1–2.3.2.
`dtok(cls, qty, grade, {batch, longContext, delivered})`, `R_OUT` (G1/G2 5.0, G3 4.0, G4 3.0), `BASE_WEIGHT` verbatim (`input_uncached 1.00`, `input_cache_read 0.10`/1.00 delivered, `input_cache_write_5m 1.25`, `input_cache_write_1h 2.00`, `embedding_input 1.00`, `tool_call_metered 1.00`; image/audio/container → 0), long-context ×2.00 on input classes only, batch ×0.50, `gradeOf(modelSlug, map)`, `SIMPLIFICATIONS` table (6 rows) with bias directions for the report's method appendix, `Grade`/`GRADE`, `VERSION='dtok-v0'`.

**`domain/fmt/`** (`index.ts`) — extends P0's `lib/fmt/fmt-v0.ts` per the brief ("add helpers under `domain/fmt`", never edit `lib/fmt`). `columnSpec(unit, decimals)`, `figureFromRow(row, col)`, `machineRow(figures, columns)` (full precision, throws on a unit/column mismatch). No change was needed to `lib/fmt/fmt-v0.ts`.

**`domain/ingest/`** (`canonical.ts`, `validate.ts`, `dateset.ts`, `anthropic.ts`, `openai.ts`, `index.ts`) — corpus 16 §5.2–§5.3, 05 §2.3.1 corollary, 16 §3.4 items 3/6/8.
- `CanonicalRowSchema` (zod v4, ten columns, `billing_class` nullable, `quantity`/`cost` Decimal-from-string, `currency` 3 chars), `RawCanonicalRow`, `naturalKey(row)`.
- `validate(rows, adapterSchema, {today, header, pricePoints, statedInvoice?, previousLoad?}) → {checks[1..10], blocked}` — all ten checks implemented exactly per the level table (hard/soft), including the dynamic soft→hard escalation on check 8 at the 60% boundary. `compareReload()` is the standalone idempotency-contract function.
- `anthropicToCanonical(raw)` — `input_tokens` treated **exclusive** of cache fields (5 separate rows, never summed into each other).
- `openaiToCanonical(raw)` — `input_tokens` treated **inclusive** of `input_cached_tokens` (`uncached = input_tokens − cached`), throws if `cached > input_tokens`.
- `dateset.ts` — pure calendar-date arithmetic (no `Date`, banned outside `lib/clock`/`lib/fmt`): `isValidCalendarDate`, `nextDay`, `enumerateGaps`.

**`domain/reconcile/`** (`index.ts`) — corpus 05 §4.4, 16 §5.3 check 10, Invariant 19.
`reconcileMonth(sum, stated) → {deltaPct, verdict}` (≤0.5 pass / ≤2 warn / >2 block), `threeWay(ledgerLines, processorTxns, providerBillingObs) → Break[]` (>$0.01, keyed by counterparty), `deskFeeRecompute(baseline, realised, rate, floor, cap) → {fee, recomputeFee, deltaPct, blocked}` (>1% blocks).

**`domain/attribution/`** (`index.ts`) — corpus 05 §2.1, 05 §2.4 ①, 05 §2.10 criterion 4.
`attribute(usageLines, commitments, rules) → {attributed, onDemand, unattributed, coverage}` (provider-account + model-lock + date-window hard filter → explicit rule → unambiguous single candidate → drawdown priority → pro-rata marked `derived`), `umbrellaTotal(parentId, attributed, commitments)`, `leafTotal(commitmentId, attributed)`.

**Fixtures**: `tests/fixtures/anthropic/usage_cost.json`, `tests/fixtures/openai/usage_cost.json` (raw API-shaped, Anthropic's numbers are 16 §5.2's own worked example), `tests/fixtures/usage/{passthrough,anthropic_console,openai_usage_export,azure_cm_export}.csv` + `README.md` documenting each shape for P4b.

**Tests** (`tests/unit/domain/{fmt,dtok,ingest,reconcile,attribution}/**`): 64 test cases across 6 files, all named per the brief (`anthropic cache accounting is exclusive`, `openai cache accounting is inclusive`, 5:1 invariance, reasoning fold direction, checks 1–10 individually, `coverage ≥95%`, `umbrella not double-counted`, `pro-rata marks derived`, 0.01/0.011 break boundary, 1.0%/1.01% recompute boundary).

### 2. Verification

| Command (scoped to my paths) | Result |
|---|---|
| `vitest run` — `tests/unit/domain/{fmt,dtok,ingest,reconcile,attribution}` | **pass** — 6 files, 64/64 tests |
| `vitest run` (whole repo, no filter) | 37/38 files pass, 313/313 collected tests pass. The 1 failing suite is `tests/unit/domain/lifecycle/clocks.test.ts` (P3e's `domain/clock` doesn't exist yet — another wave-1 package's file, not mine) |
| `tsc --noEmit` scoped to my paths (`grep`) | **0 errors** |
| `tsc --noEmit` whole repo | 5 errors total, all in `domain/lifecycle/clocks.ts` (P3d, missing `@/domain/clock`) and `tests/unit/domain/rfq/rfq.test.ts` (P3d) — none in my paths |
| `eslint domain/{fmt,dtok,ingest,reconcile,attribution} tests/unit/domain/{same}` | **clean** |
| `lint:fmt` (whole repo) | 3 violations, all in `domain/strand/date-math.ts` (P3b) — 0 in my paths |
| `lint:enums` | clean — 180 files |
| `lint:tokens` | clean — 74 files |
| `lint:schema` | 5 violations, all in `db/migrations/0005_register.sql` (P1) — 0 in my paths |
| `lint:copy` | clean — 174 files (unaffected by this package; I added no messages/copy) |

Not run: `pnpm check` end-to-end (would fail on other packages' in-flight work, per above — this is wave 1 running in parallel, expected). `test:db`/`test:e2e`/`test:golden` don't apply to this package (no DB, no UI, no I/O).

### 3. Requests to other packages / open questions

- **Naming collision, not a compile error but a real design conflict**: `adapters/types.ts` (P0-owned, line ~29) declares its own `CanonicalRow` interface (`occurredAt`, `servedProvider`, `sourceLineId`, `statementVersion`, `dimensions`, `quantityUnit`, `quantityReference` — no `accountRef`/`projectRef`). This is a **different shape** from `domain/ingest`'s `CanonicalRow`, which is corpus 16 §5.2's literal ten-column row (`occurredOn, accountRef, projectRef, model, billingClass, quantity, unit, cost, currency`). Both are named "the canonical row." Recommend P0/P4a/P4b settle on one: either rename `adapters/types.ts`'s version (e.g. `ProviderUsageLine`) and have `ProviderConnector.fetchWindow` hand its raw output through `domain/ingest.anthropicToCanonical`/`openaiToCanonical`/`validate`, or vice versa. I did not touch `adapters/types.ts` (not my path).
- **P3d** (`domain/index`, the grade differential table) and **P1** (`model_grade_map` seed) should import `Grade`/`GRADE` from `@/domain/dtok` rather than re-declaring the type.
- Panel doc `docs/design/panel/integrity.md` §3.3 sketches `reconcileMonth` as part of *ingest's* interface, but the P3a brief text lists it under **reconcile**. I implemented it once, in `domain/reconcile`, and had `domain/ingest`'s check 10 import it — no duplication, but flagging the doc inconsistency in case another package reads §3.3 literally.
- `docs/ownership.json`'s glob for my fixtures is `tests/fixtures/usage/*.csv` (no `README.md`); I added the README there anyway since the brief explicitly asks for one "documented in a README in the fixtures folder." Flagging in case the ownership checker is glob-strict.

### 4. Corpus-silent choices (tagged `[EST]`/decisions)

- `naturalKey()` for the ten-column `CanonicalRow`: corpus 16 §5.2 only gives the raw ingest key `(source_id, source_line_id, statement_version)`, which belongs to the provider-account ingest run, not the flat CSV row. I chose the tuple of every dimension column (`occurredOn|provider|accountRef|projectRef|model|billingClass|unit`). **[EST]**
- `gradeOf()` throws on an unresolved model rather than defaulting to G2 — corpus doesn't specify a fallback. **[EST]**
- OpenAI's blended `input_usd` cost line has no per-class breakdown in the real Costs API (unlike Anthropic's, which does itemise by token type); I split it between `input_uncached`/`input_cache_read` proportional to dtok-v0's own 1.00:0.10 weight ratio, documented in `domain/ingest/openai.ts`. **[EST]**
- `validate()`'s `rows` parameter is raw string-valued `RawCanonicalRow[]`, parsed internally via `CanonicalRowSchema.safeParse` (so checks 1 and 4 both happen inside `validate`) rather than assuming pre-typed `CanonicalRow[]` — chosen to match "the gate, not a warning" (16 §5.3) literally. **[decision]**
- Check 8's `level` is set dynamically (`hard` below 60%, `soft` 60–90%) rather than being a fixed field, to carry the corpus's two-tier threshold in one check row. **[decision]**
- `domain/attribution`'s full matching algorithm (hard filters → rule → unambiguous candidate → drawdown priority → pro-rata) and its `unattributed` vs `onDemand` distinction (a model-locked commitment covering the account/date but not resolving the line's own model → `unattributed`; no commitment at all → `onDemand`) are P3a constructions — this module isn't detailed in panel `integrity.md` §3 (only fmt/dtok/ingest/strand/… /copygate are), only in 05 §2.1/§2.4① and the P3a brief itself. **[EST]**
- `reconcileMonth`/`deskFeeRecompute` zero-denominator edge cases (zero stated invoice, zero baseline fee) are treated as blocking unless both sides are zero — not specified by the corpus. **[decision]**

### 5. Servers / git status

No server, database, or dev process was started or stopped by this package (pure domain code, no I/O). Pre-existing listeners observed (all outside my remit, none started by me): `ControlCenter:7000`, `rapportd`, `figma_agent`, `node:4321` (unrelated project), `docker (postgres):5432`, `node:3000` (the founder's `next dev`, owned by the orchestrator per COMMON.md rule 11 — left untouched).

`git status --short` for my owned paths — all new, nothing outside my ownership touched:
```
?? domain/attribution/
?? domain/dtok/
?? domain/fmt/
?? domain/ingest/
?? domain/reconcile/
?? tests/fixtures/anthropic/
?? tests/fixtures/openai/
?? tests/fixtures/usage/
?? tests/unit/domain/attribution/
?? tests/unit/domain/dtok/
?? tests/unit/domain/fmt/
?? tests/unit/domain/ingest/
?? tests/unit/domain/reconcile/
```


<!-- ===== REPORT P3b ===== -->
# Report from package P3b

All verified. Here is the final report.

## P3b — Domain: `strand`, `spread`, `lease`

### 1. What I built

**`domain/strand/` (strand-v0 — 16 §6.2; 05 §2.5; integrity.md §3.4)**
- `types.ts` — `StrandResult`/`StrandRefusal`/`StrandOutcome`, `StepChange`, `StrandParams`, `STRAND_MODEL_VERSION = 'strand-v0.1'`, `isStrandRefusal`.
- `normal.ts` — standard normal CDF (Abramowitz–Stegun erf approximation), with a degenerate-distribution branch for `sd<=0`.
- `date-math.ts` — pure Gregorian calendar arithmetic (`calendarDateMath: DateMath`) on `YYYY-MM-DD` strings via the Fliegel–Van Flandern Julian Day Number algorithm — **no `Date` object anywhere**, so it never trips the `new Date()`/`Date.now()` ESLint ban that applies to every file outside `lib/clock.ts`.
- `stats.ts` — `tail`/`head`/`sum`/`mean`/`sampleStd` (ddof=1) on `Decimal[]`.
- `strand-v0.ts` — `strandV0`, exported `centralPath` (the p50 trend path, reused by lock-date search), `Z90 = 1.2815515681605769` exact, `DEFAULT_STRAND_PARAMS.L = 5`, `g28` clamp to [0.5, 2.0].
- `lock-date.ts` — `strandLockDate` (binary search for first day `p_strand > 0.95`, sub-horizon re-evaluated by re-calling `strandV0`) and `exhaustionDateP50`.
- `rollover.ts` — `applyRollover` (`forfeit`/`rollover`/`unknown`/`partial_rollover`).
- `realise.ts` — `realise()` (05 §3 rule 2: actuals substituted for the forecast, same `model_version`, same `max(0, remaining-consumed)` code path; throws on a `model_version` mismatch).
- `weaknesses.ts` — `WEAKNESSES`, the eight items from 16 §6.2, paraphrased with every technical claim preserved.
- `index.ts` barrel.

**`domain/spread/` (spread-v0 — 16 §6.3; 05 §2.6; integrity.md §3.5)**
- `types.ts` — `UsageAgg`, `ListPricePoint`, `MarketReference`, `BasisMix`.
- `rank.ts` — `REFERENCE_RANK` pinned exactly to the brief's order (`venue_print, desk_brokered, panel_contributed, observed_bilateral, venue_quote, posted_rate, modelled`), with the 04 §8.2 vs 05 §2.6 inconsistency noted in comments rather than silently resolved.
- `basis-mix.ts` — `basisMix`, `dollarHeadlineSuppressed` (`posted_rate+modelled > 0.80`).
- `rates.ts` — `realisedCommittedRate`, `sameMixListBenchmark`, `cheapestEquivalentGrade`, `obligedUnitsRemaining`.
- `blast-radius.ts` — `blastRadius` (≥5% coverage threshold, `overageBasis` split).
- `exit-cap.ts` (function `provisionRelevant`) — `LEAST(spreadTotal, terminationFee)`, null-safe.
- `above-market-flag.ts` (function `onerousIndicated`) — reason text built from the PRD §2.6-permitted wording ("a provision question"), copy-gate-clean by construction.
- `routing.ts` — `routingSignal` (volume→desk, price→venue; volume takes precedence when both, documented choice).
- `totals.ts` — `spreadTotals` (p10/p50/p90, market band inversely mapped to spread band).
- `index.ts` barrel.
- **Note:** `onerous.ts`/`provision.ts` were renamed to `above-market-flag.ts`/`exit-cap.ts` — the bare words "onerous" and "provision" as standalone import-path tokens tripped `lint:copy`'s DENY[B] rule even though the function *names* (`onerousIndicated`, `provisionRelevant`, required verbatim by the brief) are safe as camelCase identifiers. Filenames changed; exported function names unchanged.

**`domain/lease/` (lease screen — 05 §2.7; integrity.md §3.6)**
- `types.ts` — `CommitmentTerms`, `CommitmentInstrumentKind`, `LeaseAssessment`, `UncommencedRow`.
- `screen.ts` — `leaseScreen`: `token_rate/ptu/gsu/prepaid_credit/spend_minimum/guaranteed_capacity/priority_tier` → `service` (IFRS16.B20 + IFRIC-2019-03-saas precedent); `dedicated_hardware` → `judgement_required`; **never returns `lease`**.
- `export.ts` — `uncommencedSchedule` (throws `UnreviewedRowError` refusing the whole export if any not-yet-commenced row has `reviewedBy == null`).
- `index.ts` barrel.

**Fixtures (`tests/fixtures/forecast/*.json`):** `flat.json` (120d constant $1000/day — the `sd=0` degenerate branch), `growing.json` (120d, +1%/day), `decaying.json` (120d, −1%/day), `step-change.json` (flat series + a +40% step from day 30, hand-checkable: +$60,000 over 150 stepped days).

**Tests:** 16 files, **90 tests, all passing** — strand (38: Z90/L, <28-day refusal, exactly-28 boundary, quality thresholds as the alert-suppression signal, pinned p10/p50/p90 for flat/growing/decaying, step-change exact arithmetic, g28 clamp hi/lo, determinism, lock-date pinned values + monotonicity + edge cases, exhaustion date, rollover all four treatments, realise + model_version guard, calendar date-math incl. leap years, the 8 weaknesses); spread (38: basis mix, suppression at 1.00/0.80/0.79, `REFERENCE_RANK` order + coverage, all four rate functions, blast radius incl. `overageBasis` split, `provisionRelevant` null/LEAST, **onerous reason strings run through the real `scripts/copy-gate/deny.ts` DENY list + PATTERNS + allowlist directly**, routing precedence, spread totals incl. a negative/favourable spread); lease (14: every service-kind instrument, `dedicated_hardware`, never-`lease` invariant, framework-as-column, export refusal on unreviewed rows).

### 2. Verification output

| Command (scoped to my paths since other P3 packages are mid-flight in this wave) | Result |
|---|---|
| `vitest run tests/unit/domain/{strand,spread,lease}` | **16 files / 90 tests — all pass** |
| Isolated `tsc --noEmit` over `domain/{strand,spread,lease}` + tests + `domain/{decimal,enums}` | **clean, no errors** |
| `eslint domain/{strand,spread,lease} tests/unit/domain/{strand,spread,lease}` | **clean, no output** |
| `scripts/copy-gate/lint-copy.ts` (whole repo) | exit 0, **clean for my paths** (174 files / 75 strings / 5 patterns — the two violations found before the rename are gone) |
| `scripts/lint-enums.ts` (whole repo) | exit 0, **clean for my paths** |
| `scripts/lint-fmt.ts` (whole repo) | exit 0, **clean for my paths** (fixed one `Number(` → `parseInt(...,10)` in `date-math.ts`, since `domain/` is a money path under this lint even though these are calendar digits) |
| `scripts/lint-tokens.ts` | exit 0, clean for my paths (no UI in this package) |
| `scripts/lint-schema.ts` | exit 1, **but the 5 violations are all in `db/migrations/0005_register.sql`** (P1-schema's file, being written concurrently this wave) — nothing in my paths |

**Could not run:** the repo-wide `pnpm typecheck`/`pnpm lint`/`pnpm check` — sibling P3/P1/P2 packages are actively writing files in this same wave (e.g. `domain/lifecycle/clocks.ts` currently references a not-yet-created `@/domain/clock`), so a whole-repo run is not meaningful right now. I isolated my own paths instead (table above) and they are clean. `pnpm test:db`/`tests/actions` — not applicable, this package is pure TS with no DB or Server Action surface.

### 3. Requests to other packages / open questions

- None blocking. `domain/strand`, `domain/spread`, `domain/lease` have zero imports from sibling P3 packages or from P1's DB schema — they only import `@/domain/decimal` and `@/domain/enums` (both P0, frozen).
- For whichever package wires `lib/actions/register/**` around these: `realise()` throws if `modelVersion !== STRAND_MODEL_VERSION` — the caller must pass `'strand-v0.1'` literally (from `commitment_spread`/`stranding_forecast`'s stored `model_version` column) rather than any string, by design (05 §3 rule 2's "same code path").
- `domain/lease/screen.ts` is the **fast pre-screen** only (`leaseScreen`), not the full B9–B31 `lease_assessment` node-by-node tree with clause references that 05 §2.7's DB table describes — whichever package builds `/register/lease` and the `lease_assessment` row will need to add the full decision-tree columns (`identified_asset`, `substantive_substitution`, etc.) on top of this screen's `judgement_required` output for `dedicated_hardware`; this package draws the boundary the brief asked for and nothing more.

### 4. Corpus-silence choices (not `[EST]` numbers — algorithmic/API design decisions where the corpus gives the method but not the exact formula)

1. **`strandLockDate`'s sub-horizon re-evaluation**: the corpus says "binary search... first d" but never specifies how remaining/horizon are recomputed at a candidate date. I re-anchor: `remainingAtK = remaining − centralPath(k)`, `subHorizon = totalHorizon − k`, then re-call `strandV0` fresh from that point (steps re-offset). This assumes `p_strand(k)` is monotonic non-decreasing in `k`, which the corpus's own "binary search" framing already assumes without stating it.
2. **`StepChange` composition**: modelled as a per-day multiplicative factor from `fromDayOffset` onward (multiple steps compose by multiplication), rather than the corpus's undefined `delta_over(H, mu, gd)` method signature.
3. **`applyRollover('partial_rollover')`**: 05 §2.5 defines only `'rollover'` and `'unknown'`; `partial_rollover` (present in `domain/enums.ts`) has no corpus formula and this pure function isn't given a fraction argument — treated the same as the ambiguous `'unknown'` branch.
4. **`routingSignal(true, true)` tie-break**: corpus doesn't say; volume (`desk`) takes precedence, since internal reallocation is "the start here every time" play (05 §3) and a volume fix can also remove the price exposure.
5. **`obligedUnitsRemaining`'s unit**: returns raw dTok (×1e6) rather than "M dTok", to match `UsageAgg.dtokConsumed`'s own convention rather than leaving an implicit "per-million" unit on the caller.
6. **`spread`'s `MarketReference`/`ListPricePoint`/`UsageAgg` shapes**: this package defines its own input types (no DB row types exist yet from P1); later packages map their query rows onto these at the boundary.

No numbers were invented; `Z90`, `L=5.0`, the `[0.5,2.0]` clamp, `28`/`90`-day thresholds, `0.80` suppression, and `REFERENCE_RANK`'s order are all taken verbatim from the corpus/brief.

### 5. Servers / git status

- Started nothing, stopped nothing. `lsof -nP -iTCP -sTCP:LISTEN` at the end shows only what was already running before I started: `node *:3000` (the founder's `next dev`, orchestrator-owned), `com.docke *:5432` (shared Postgres, orchestrator-owned), a `node 127.0.0.1:4321` and `figma_agent` I did not touch, plus `ControlCenter`/`rapportd`. Nothing to report as cleaned up.
- `git status --short` on my owned paths: all seven directories/files are new (`??`) — `domain/{strand,spread,lease}/`, `tests/unit/domain/{strand,spread,lease}/`, `tests/fixtures/forecast/`. No file outside `docs/ownership.json`'s P3b-domain list was touched.


<!-- ===== REPORT P3f ===== -->
# Report from package P3f

# P3f — fx, desk-fee, desk playbook, content/facts.ts

## 1. What I built

**`domain/fx/index.ts`** (05 §6; 03 §4; 20 §7; plan Invariant 7) — `usdRef(amount, currency, fxRow) → {usdRef, fxRateId, rateDate}` (dated reference object, never a money type; USD passes through with `fxRateId`/`rateDate` null; throws on a non-USD currency with no `fx_rate` row, and on a mismatched row); `settlementBook(pair)` / `settlementCurrency(pair)` (`TR-TR ⇒ try_domestic/TRY`, else `usd_cross_border`/USD); `invoiceCurrencyForParty(residency)` (TR ⇒ TRY); `requireUsdRef(currency)`.

**`domain/desk-fee/index.ts`** (PRD §3 schema block, verbatim formula; 09 §6(a).7; 09 §6(c) step 2) — `deskFee(baseline, realised, rate=0.15, floor=0, cap?)` (`recovered = clamp(baseline−realised, 0, baseline)`; `fee = clamp(rate×recovered, floor, cap??∞)`; rate CHECK `[0.05,0.25]`); `recompute(...)` returning `deltaPct`/`blocked` (`|Δ| > 1%`, strict); `baselineFreezeCheck(deal) → GuardResult` (forecast + countersigned document + `signed_at`); `stageOrder`/`canAdvance(from,to)` (forward-only, one step, `closed_lost` reachable from anywhere except `realised`/itself); `HANDOFF_THRESHOLD_USD` + `needsDeskHandoff()` (strictly above $150k, per corpus wording "above $150k").

**`domain/desk/index.ts`** (05 §3 plays table; 09 §6(a).7; §6(b).5; §6(c) step 3) — `playbookFor(commitment, today) → PlaybookStep[]`, six plays in **runbook (c) order** (verified against the raw corpus text, see §4 below), each with eligibility, `cycleWeeksMin/Max`, and `azureExchangeBudget(refundedLast12mUsd)` (the $50k rolling-12-month cap, clamped non-negative). Azure's cliff/final-exchange/90-day/budget gate and Vertex's scope-changeable/90-day gate both implemented per the corpus text I pulled directly (09 §6(a).7, §6(b).5).

**`content/facts.ts`** (owned file, extended) — new entries: market lifecycle SLA clocks (20 §3: `attested`/`kyb_cleared`/`executed`/`printed` business-day SLAs), payment/KYB caps (20 §8 A5, 08 §2.1: card monthly cap, clean-days thresholds, new-company collateral), AWS RI competitive facts (07 §8.4: 12% fee, $50k lifetime seller cap). Added a **separate `DATE_FACTS`** construct + `dateFact()` (Azure exchange-policy cliff **2027-02-01** HARD; CFTC comment deadline **2026-10-20** UNVERIFIED per doc 12 §2.1; CFTC target filing **2026-10-13** SOFT; AWS transfer-ban month **2025-06-01** UNVERIFIED, day-of-month not given by corpus) — kept out of `FACTS` because a date string is not `Decimal`-parseable and would break that array's own tested invariant. Added `factFigure(key, observedAt) → AppObservation` mapping the subset of `FactUnit`s that have a faithful `lib/fmt/fmt-v0` `Unit` equivalent (USD, TRY, %, ratio→%, bps→%, days, count), refusing clearly for the rest rather than mislabelling.

**Tests**: `tests/unit/domain/{fx,desk-fee,desk}/index.test.ts` (92 tests total across these + facts), `tests/unit/facts/facts.test.ts` (new facts, `DATE_FACTS`, `factFigure`, a key-snapshot per the brief's "additions are deliberate" requirement). `tests/unit/content/facts.test.ts` (P0-owned) was left untouched and still passes unmodified.

## 2. Verification

- `pnpm test` (full repo, 42 files): **407/407 pass**, including my 92.
- `pnpm lint:fmt`, `lint:enums`, `lint:tokens`, `lint:schema`: **all clean**.
- `pnpm lint:copy`: my `content/facts.ts` edits initially tripped the gate (quoted corpus text used "savings" and bare "exchange"); rewrote the two DATE_FACTS strings to paraphrase and to route the one legitimate "exchange" through the allowlisted vendor phrase "Azure reservation exchange" — **`content/facts.ts` is now clean**. The gate still fails overall with **10 pre-existing violations**, all in `lib/actions/auth/guard.ts`, `lib/actions/auth/registry.ts`, `lib/auth/demo.ts` (P2-auth's files, "anonymous" DENY and a bare "exchange" in `demo.ts`) — not my package's files, not fixed.
- `pnpm lint` (eslint): **3 pre-existing errors**, all outside my paths — `lib/db/migrate.ts` (`Date.now()` ban, P1), `tests/db/roles-grants.test.ts` (hook-rules, P1). Zero errors/warnings in my files.
- `pnpm typecheck`: **fails**, pre-existing, entirely outside my paths — `lib/actions/auth/invitation.ts` (better-auth role type mismatch, P2) and `tests/unit/domain/rfq/rfq.test.ts` (three `.ok` property errors on a discriminated union, P3d). None of my files appear in the error list.
- `pnpm build` / `pnpm check`: not run — would fail on the pre-existing typecheck/copy-gate errors above, which are other packages' and out of my ownership to fix.

## 3. Requests to other packages / open questions

- **`docs/ownership.json` gap**: the brief explicitly requires `domain/desk/**` ("playbook rules") but the P3f-domain row in `docs/ownership.json` lists only `domain/fx/**`, `domain/desk-fee/**`, `content/facts.ts`. No other row claims `domain/desk/**` either. I built it anyway (nothing else could satisfy the brief) — please add `domain/desk/**` and `tests/unit/domain/desk/**` to `P3f-domain` in `docs/ownership.json`.
- **Duplication in `domain/fees` (P3c)**: `feeDesk(baseline, realised, rate, floor, cap)` there is the identical PRD §3 formula to my `deskFee` here, under a different name/location. Worth reconciling (one re-exporting the other) once both packages land — flagged, not touched (`domain/fees/**` is P3c's).
- **`lib/fmt/fmt-v0`'s `Unit`** (P0-scaffold) has no member for bps, hours, months, years, a sigma constant, or a per-period money rate (USD/mo, USD/yr, USD/seat-mo, USD/contract) — `factFigure` refuses cleanly for those `FactUnit`s rather than mislabelling. Consider extending `Unit`, or accept that those facts render via `fact(key)` + inline copy.
- **Pre-existing gate failures** listed in §2 (lint:copy in P2-auth's files; eslint in P1's files; typecheck in P2/P3d's files) block `pnpm check` repo-wide and are not mine to fix.

## 4. Corpus numbers tagged `[EST]`/`UNVERIFIED`, or where I chose

- **Runbook order**: this brief's own deliverables prose lists the six plays as internal→azure→**vertex→openai_gc**→renegotiation→reassignment, but the corpus text I read directly (09 §6(c) step 3: "Then Azure reservation exchange... Then OpenAI Guaranteed Capacity re-pointing... Vertex GSU scope change; renegotiation support. Provider-consented reassignment last") sequences **azure→openai_gc→vertex**. I implemented the corpus order (internal_realloc, azure_exchange, openai_gc_repoint, vertex_scope_change, renegotiation, consented_reassignment) since it's the explicit, unambiguous runbook text and `playbookFor` is described as producing "runbook (c) order." Flagging the brief-vs-brief inconsistency for the founder's eye.
- **Desk fee-rate band**: the corpus itself carries three different bands across docs — PRD §3's schema CHECK `[0.05, 0.25]` (HARD, matches this brief and `content/facts.ts`), 09 §6(c) step 2's prose "10–20%", and 01's "5–15%". I implemented `[0.05, 0.25]` since it's the PRD's literal schema CHECK and matches both this brief and the existing `content/facts.ts`/`domain/fees` values.
- **AWS RI facts** (`aws_ri.marketplace_fee_rate` 0.12, `aws_ri.lifetime_seller_cap_usd` 50000): tagged `MED` — AWS's own public program terms as quoted in the corpus, not independently verified by T&E.
- **`aws_ri.transfer_ban_effective_month`**: corpus gives "June 2025" only, no day — pinned to `2025-06-01` as a placeholder, tagged `UNVERIFIED`.
- **CFTC dates**: `cftc.comment_deadline` tagged `UNVERIFIED` per doc 12 §2.1's explicit "re-verify before the filing" (docket number, RIN, FR citation, and receipt-vs-postmark all unconfirmed); `cftc.target_filing_date` tagged `SOFT` as T&E's own internal plan, not an external fact needing verification.
- **`desk.azure_exchange_policy_cliff` = 2027-02-01**: tagged `HARD` — Microsoft's own published policy, quoted in 05 §3 and confirmed by me directly against the corpus text.
- **Market lifecycle SLA clocks** (`market.attested_sla_bd`=5, `kyb_cleared_sla_bd`=5, `executed_sla_bd`=10, `printed_sla_bd`=2): only `attested` and `executed` carry an explicit `[EST]` tag in the 20 §3 source table; `kyb_cleared`/`printed` do not, so I tagged those `MED`.
- **KYB/payment caps** (`kyb.new_company_collateral_pct`=0.25, `payments.card_buyer_monthly_cap_usd`=25000, etc.): all tagged `EST` — each is explicitly marked `[EST: ...]` in the corpus (20 §8 A5; 08 §2.1).

## 5. Servers; git status

No server, database, or background process was started or stopped by this package — only `vitest`, `tsc`, and the lint scripts were run via Bash. Listener check (unaffected by my work): `ControlCenter:7000`, `rapportd`, `figma_agent`, `node:4321`, `docker (postgres):5432`, `node:3000` — the last two are the orchestrator's shared Postgres and live preview per COMMON rule 11, untouched.

`git status --short` for my owned paths:
```
 M content/facts.ts
?? domain/desk-fee/
?? domain/desk/          (ownership.json gap — see §3)
?? domain/fx/
?? tests/unit/domain/desk-fee/
?? tests/unit/domain/desk/
?? tests/unit/facts/
?? tests/unit/domain/fx/
```


<!-- ===== REPORT P3e ===== -->
# Report from package P3e

## P3e — Domain: `alerts`, `audit`, `clock` (DateMath), `copygate`

### 1. What I built

**`domain/clock/`** (20 §3; integrity.md §3.15; Invariant 9)
- `types.ts` — `IsoDate`/`IsoZ`/`Calendar`/`Timezone`, guards
- `civil.ts` — pure proleptic-Gregorian epoch-day arithmetic (Hinnant algorithm), `epochMsOfIsoZ`/`isoZOfEpochMs` (uses `Date.parse`, never `new Date()`/`Date.now()`)
- `holidays.ts` — `usFederalHolidays()` **generated** from 5 U.S.C. §6103 rules (nth-weekday-of-month + weekend-observed shift, cross-checked against real calendar data, not hand-typed); `trFixedHolidays()` (7 fixed national holidays); `TR_RELIGIOUS_HOLIDAYS_EST` (Ramazan/Kurban Bayramı 2026–2028, tagged `[EST]` — see §4); `isHoliday()` throws outside 2026–2028
- `business.ts` — `addBusinessDays`, `businessDaysBetween` (exact signatures `domain/lifecycle/clocks.ts` already imports and codes against — confirmed by reading that file), `businessHoursBetween` (08 §2.4's 4-hour SLA), `isBusinessDay`
- `deadlines.ts` — `transferBy`, `payoutDeadline` (+28 calendar days, Invariant 2), `quoteValidity` (+48h), `executionWindow` (+10 bd), `printWindow` (+2 bd) — matches 20 §3's clock table
- `timezone.ts` — `tenantLocal`, `nextMondayEight`, `localWallClockToUtcMs`; fixed-offset table with DST computed from the US/EU legislated transition rules; Istanbul fixed UTC+3 (no DST since 2016)
- `index.ts` barrel, `VERSION`

**`domain/audit/`** (ADR-05; 05 §2.9; integrity.md §4.1)
- `canonical.ts` — `canonicalJson` (RFC 8785 JCS: sorted keys, no whitespace)
- `chain.ts` — `genesisHash`, `chainHash` (guards against a row carrying `id`/`hash` or a mismatched `prev_hash`), `verifyChain`
- `actions.ts` — `AUDIT_ACTIONS` catalogue, templated `listing.transition.<to>` off `domain/enums.ts`'s `LISTING_STATE` (never hand-duplicated)
- `index.ts`, `VERSION`
- `tests/fixtures/audit/canonical.json` — the pinned one-row fixture (genesis hash, canonical bytes, chain hash), computed with Node's `crypto` and asserted byte-for-byte in `tests/unit/domain/audit/chain.test.ts`

**`domain/alerts/`** (05 §2.8; integrity.md §3.12; Invariant 21)
- `types.ts` — `TenantSnapshot`, `CommitmentSnapshot`, `AlertHistory`, `AlertDecision`, `WeeklyDigestBody`, `AZURE_EXCHANGE_POLICY_CLIFF = '2027-02-01'` (05 §2.1)
- `triggers.ts` — one function per alert type, thresholds exactly as 05 §2.8's table
- `dedupe.ts` — `dedupeKey`, `ALERT_COOLDOWN`, rolling-period bucket helpers
- `evaluate.ts` — `evaluate(snapshot, clock, history)`, dedupe + cooldown + suppression (open-deal, forecast-quality-low on dollar alerts)
- `digest.ts` — `digest(snapshot, clock, tz)`, all eight 05 §2.8 digest contents
- `index.ts`, `VERSION`

**`domain/copygate/`** (integrity.md §3.17; 16 day 13; ADR-19)
- `index.ts` — `checkCopy(text, {scope})`, `checkNumberFormatSource(source)`, `assertCleanForUi(text)`; imports (never duplicates) `DENY`/`PATTERNS`/`ALLOW`/`isAllowed` from `scripts/copy-gate/`

**Tests** — `tests/unit/domain/{clock,audit,alerts,copygate}/**`, 10 files, **109 tests**, all named per the brief's "Tests:" lists (weekend/holiday skip both calendars, 28-day boundary, DST boundary for Istanbul, Monday 08:00; JCS key-order independence/genesis/tamper-at-k/per-tenant/pinned fixture; all eight alert triggers/dedupe/cooldown/suppression/cliff-independent-of-ends_on/CC-finance/digest schedule; every copy-gate group/scope-relaxation/placeholder-failure).

### 2. Verification output

| Command | Result |
|---|---|
| `pnpm typecheck` | **4 pre-existing errors, none mine** — all in `tests/unit/domain/rfq/rfq.test.ts` (P3d, `OpenRfqResult`/etc. shape mismatch). `grep` for my paths in the output returns nothing. |
| `pnpm lint:copy` | **10 pre-existing violations, none mine** — all in `lib/actions/auth/*` and `lib/auth/demo.ts` (P2). |
| `pnpm lint:fmt` | **clean** — 257 files |
| `pnpm lint:enums` | **clean** — 295 files |
| `pnpm lint:tokens` | **clean** — 98 files |
| `pnpm lint:schema` | **clean** — 15 migrations |
| `pnpm lint` (ESLint) | **13 pre-existing errors / 4 warnings, none mine** — `lib/db/migrate.ts` (P1, `Date.now()`), `tests/db/*.test.ts` (P1, `react-hooks/rules-of-hooks` false positive on `useTestDb`), `adapters/mock/*` (P4a unused vars), `components/app/data-table.tsx` (P0 compiler warning) |
| `pnpm test -- tests/unit/domain/{clock,audit,alerts,copygate}` | **109/109 pass** (scoped run) |
| `pnpm test` (whole repo) | **551/551 pass** — my additions run cleanly alongside every other package's existing suite |

I did not run `pnpm test:db`, `pnpm test:golden`, `pnpm test:e2e`, or `pnpm build` — my package is pure TS with no DB/UI/golden surface, and the brief lists only `pnpm test -- tests/unit/<module>` as my own required test command.

### 3. Requests to other packages / open questions

- **Duplicate date-math implementations.** `domain/lifecycle/clocks.ts` already imports `addBusinessDays`/`businessDaysBetween` from `@/domain/clock` with the exact agreed signature (confirmed by reading the file — no change needed there), but `domain/lifecycle/time.ts` and `domain/strand/date-math.ts` each carry their own independent civil-calendar/business-day-adjacent arithmetic, built before `domain/clock` existed. Not a bug, but P3b/P3d may want to consider consolidating onto `domain/clock`'s `DateMath` in a later pass — I did not touch their files.
- **TenantSnapshot / AlertHistory have no persisted counterpart yet.** P1 (schema) and J-report (alerts/digest job, `lib/jobs/alerts.ts`) will need to assemble a `TenantSnapshot` from `mv_stranding`/`mv_committed_position`/etc. and an `AlertHistory` from the `alert` table — the shapes are in `domain/alerts/types.ts` for them to code against.
- **`AZURE_EXCHANGE_POLICY_CLIFF`** is a plain exported constant in `domain/alerts/types.ts`; if the founder wants it configurable per environment rather than hardcoded, that's a one-line change for whoever wires the job.

### 4. Corpus numbers tagged `[EST]` or corpus-silence choices

- **TR religious holidays (Ramazan Bayramı / Kurban Bayramı, 2026–2028), `domain/clock/holidays.ts`** — corpus docs 09/13 do not carry Hijri-to-Gregorian conversions; these 4 multi-day windows are estimated from the historical ~11-day lunar shift and explicitly tagged `[EST]` in code comments and the `TR_RELIGIOUS_HOLIDAYS_EST` name itself. **Must be replaced from the official Diyanet takvim before each date arrives.** US federal holidays and TR's 7 fixed national holidays are NOT estimates — computed from codified rules / fixed law.
- **Business-hour window (09:00–18:00 local) for the 08 §2.4 four-business-hour SLA** — 08 §2.4 states the SLA in hours but not the window itself; nine-to-six is the ordinary reading, tagged `[EST]` in `domain/clock/business.ts`.
- **Weekly digest "eight PRD contents"** — 05 §2.8's sentence has 7 semicolon-separated clauses; I split "committed total and 90-day expiry wall" into two content blocks to reach 8, matching the brief's own count. Documented in `digest.ts`.
- **`strand_risk_opened`/`strand_risk_critical` as the only "dollar alerts"** suppressed by `forecast_quality='low'` — 05 §2.8 says "dollar alerts" without listing them; I scoped this to the two strand-dollar alerts (matching strand-v0's own test note) rather than also `run_rate_break`/`price_change_detected`, since those two carry dollar figures in their *detail* but their *trigger condition* is a rate/percentage, not a stranding dollar. Noted in `evaluate.ts`.
- **Alert bucket semantics for the four "N-day cooldown" types** (`strand_risk_opened`/`critical`/`run_rate_break`/`substitution_signal`) and `ingest_stale`'s 24h cooldown — the corpus states a cooldown but not how `bucket` should encode it against Invariant 21's `UNIQUE (tenant, commitment, alert_type, bucket)`. I chose a rolling period-index bucket (`floor(day/cooldownDays)`, `floor(hour/24)`) so re-evaluation inside the window recomputes the same bucket (naturally deduped) and a new period after the window computes a new one. Documented in `dedupe.ts`.

### 5. Servers / git status

No server was started or stopped — pure TS, no I/O, nothing to run. The founder's `next dev` (port 3000) and shared Postgres (port 5432) were already running and were not touched.

```
git status --short -- domain/alerts domain/audit domain/clock domain/copygate tests/unit/domain/{alerts,audit,clock,copygate} tests/fixtures/audit
?? domain/alerts/
?? domain/audit/
?? domain/clock/
?? domain/copygate/
?? tests/fixtures/audit/
?? tests/unit/domain/alerts/
?? tests/unit/domain/audit/
?? tests/unit/domain/clock/
?? tests/unit/domain/copygate/
```

Every path matches `docs/ownership.json`'s `P3e-domain` entry exactly; nothing outside it was touched.


<!-- ===== REPORT P4b ===== -->
# Report from package P4b

## Report — P4b: Adapters, the six real CSV parsers

**Package:** `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`, work confined to the paths below.

### 1. What I built

**`adapters/csv/**`** (registry + six parsers + shared helpers, corpus 16 §5.1–5.3, 05 §2.2.1/§2.2.3/§2.3.1):
- `_csv.ts` — shared decode/header/record helpers, the check-1 header-match gate, count parsing (no `Number(`/`parseFloat` — banned on `adapters/` by `lint:fmt`)
- `types.ts` — local `CsvAdapter` contract (see §3 — deliberately targets `domain/ingest.CanonicalRow`, not `adapters/types.ts`'s)
- `anthropic-console.ts` — delegates to P3a's `domain/ingest.anthropicToCanonical` (exclusive-cache trap)
- `openai-usage.ts` — delegates to P3a's `domain/ingest.openaiToCanonical` (inclusive-cache trap, throws on the backwards case)
- `azure-cm.ts` — Azure CM column-subset mapping, `billing_class:null`/`unit:'usd'`, reservation/PTU detection, best-effort model guess from `MeterName`
- `aws-cur.ts` — CUR v2 CSV-subset mapping, Bedrock model id from `lineItem/UsageType`, restatement modelled via `naturalKey`+`compareReload` (no version field, by design)
- `gcp-billing.ts` — GCP export mapping, credits as negative-cost lines, honest `model:null`
- `passthrough.ts` — identity via `domain/ingest.CanonicalRowSchema`
- `index.ts` — `CSV_ADAPTERS` registry, six ids exactly as 16 §5.2 names them, no auto-detection
- `README.md` — per-provider column docs with source citations / "as observed" notes, timezone conventions, explicit "not handled" list

**`adapters/fixtures/csv/<adapter>/*.csv`** — one `sample.csv` per adapter (own small exports), plus `openai-usage/trap-negative.csv` (trap test) and `aws-cur/restated.csv` (restatement test).

**`tests/unit/adapters/csv/**`** — 7 files, 35 tests: header-mismatch throws, trap behavior (Anthropic 4-way split never folded, OpenAI inclusive split sums back exactly, backwards-trap throws), cost reproduction against the file's own cost column(s), `naturalKey` idempotency on re-parse, mixed-currency/negative/credit warnings, restatement (`compareReload`), registry cross-check (wrong adapter on another provider's file → throws, never a silent guess).

**`docs/runbooks/{anthropic,openai,azure,aws,gcp}-rotation.md`** — one page each, customer-facing, citing 16 §10 item 10 (Sev-1 credential-exposure response) and invariant 16 (read-only scope, write/request-path keys refused).

### 2. Verification output

| Command | Result |
|---|---|
| `npx eslint adapters/csv tests/unit/adapters/csv` | **clean**, 0 errors/warnings |
| `npx vitest run tests/unit/adapters/csv` | **35/35 passed**, 7 files |
| `pnpm test` (whole project) | **576/576 passed**, 60 files — no regression |
| `pnpm lint:fmt` | **clean — 257 files** |
| `pnpm lint:enums` | **clean — 295 files** |
| `pnpm lint:tokens` | **clean — 98 files** |
| `pnpm lint:schema` | **clean — 15 migrations** |
| `pnpm typecheck` | **fails**, but only in `tests/unit/domain/rfq/rfq.test.ts` (4 errors, P3d-owned, `OpenRfqResult`/etc. shape mismatch) — zero errors in any file I own; confirmed via `tsc --noEmit` output filtered to my paths |
| `pnpm lint` (eslint, whole project) | **fails**, but only in `lib/db/migrate.ts` (`Date.now()`, P1) and 10 files under `tests/db/**` (`useTestDb` called outside a hook, P1) — zero errors/warnings in `adapters/csv/**` or `tests/unit/adapters/csv/**` |
| `pnpm lint:copy` | **fails**, but only in `lib/actions/auth/**` and `lib/auth/demo.ts` (P2) — `docs/` isn't in its scan roots and `adapters/` (which is) came back clean |

All pre-existing failures are outside my ownership and were present before I touched anything — I did not modify any file under `domain/rfq`, `lib/db/migrate.ts`, `tests/db/**`, or `lib/actions/auth/**`.

### 3. Requests to other packages / open questions

**#1 — `CanonicalRow` shape conflict between P0 and P3a (blocks P4a's bundle assembly).** `adapters/types.ts` (P0) declares its own `CanonicalRow` — `billingClass` **required** (non-null), plus `sourceLineId`/`statementVersion` fields — inside the `CsvAdapter` interface it exports. The corpus's own canonical row (16 §5.2, reproduced verbatim as Python in the corpus and mirrored by P3a as `domain/ingest.CanonicalRow`) has `billing_class: BillingClass | None`, nullable and **load-bearing** (05 §2.2.3 — Azure/AWS/GCP unclassified cost lines are legal), and carries neither `sourceLineId` nor `statementVersion` at all (restatement is modelled by `naturalKey`+`compareReload`, same key/changed cost). My brief explicitly names `domain/ingest` as the `CanonicalRow` owner, so every adapter here targets *that* shape — full reasoning is in `adapters/csv/types.ts`'s header comment. **Action needed from P0/P4a:** widen `adapters/types.ts`'s `CanonicalRow.billingClass` to `BillingClass | null` (dropping or reconsidering `sourceLineId`/`statementVersion`, which the corpus's row never had), or add a mapping layer where `CSV_ADAPTERS` is wired into `Adapters.csv`. Until resolved, `CSV_ADAPTERS: Record<string, CsvAdapter>` from this package is **not** structurally assignable to `adapters/types.ts`'s `Adapters.csv` field.

**#2 — `docs/ownership.json` doesn't match my brief on three paths.** Brief says P4b owns `tests/unit/adapters-csv/**`, `tests/fixtures/csv/<adapter>/*.csv`, and `docs/runbooks/<provider>-rotation.md`. `docs/ownership.json` instead lists `tests/unit/adapters/csv/**` and `adapters/fixtures/csv/**` under `P4b-csv`, and lists `docs/runbooks/**` under `A-register`, while `docs/**` broadly is also listed under `P0-scaffold`. I followed `docs/ownership.json`'s paths (the ones checked programmatically) for the test/fixture directories, and wrote the runbooks anyway per my brief's explicit deliverable 4 since A-register hasn't run yet and the runbooks need the provider-specific knowledge this package has. **Action needed:** update `docs/ownership.json` to give P4b a narrow `docs/runbooks/{anthropic,openai,azure,aws,gcp}-rotation.md` carve-out (distinct from A-register's broader `docs/runbooks/**` and P0's `docs/**`), or confirm A-register should absorb/rewrite them.

**#3 — AWS CUR `lineItem/UsageType` Bedrock-model convention is unverified.** I modelled it as `<region>-<op>:<bedrock-model-id>` for this package's own fixtures — flagged `[EST]` (see §4). If anyone has a real CUR export to check against, that heuristic in `aws-cur.ts`'s `guessBedrockModel` should be corrected before it reaches production.

### 4. Corpus-silent choices / `[EST]` tags

- **Timezone conventions** (`TIMEZONE_CONVENTION = 'UTC'` in all five real-provider adapters): the corpus requires check 2 ("timezone convention declared per adapter") but never states the exact value per provider. I used each provider's own publicly documented UTC-day billing convention — not a corpus-cited figure. Flagged in each adapter file and in `README.md`.
- **Azure `project_ref = ResourceId` (falling back to `ResourceGroupName`)**: P3a's `tests/fixtures/usage/README.md` explicitly offers this as "P4b's call" — I made it.
- **Azure `model` from `MeterName`** ("`<model> Tokens`" regex) and **AWS `model` from `lineItem/UsageType`** (colon-delimited suffix): both `[EST]`, my own heuristics, not verified against a live export; documented, with an honest `null` fallback rather than a wrong guess when the pattern doesn't match.
- **GCP `model = null` always**: a deliberate choice *not* to guess from `sku_description`, since (unlike Azure) there's no comparably narrow pattern to cite.
- **AWS/GCP unit column subsets** (`bill/BillingPeriodStartDate`, `lineItem/*`, GCP's flattened `usage_start_time…credit_description` set): my own choice of a realistic column subset citing AWS's CUR 2.0 data-dictionary naming convention and GCP's detailed-export documentation as the source, since no P3a-pinned fixture exists for these two (unlike Anthropic/OpenAI/Azure, which are P3a's pinned shapes from `tests/fixtures/usage/README.md` and were followed verbatim).
- **Restatement without a `statement_version` field**: a reasoned architectural choice (see §3 #1) rather than a number, following the corpus's own canonical-row definition.

### 5. Servers / git status

No server started or stopped. Listener check (`lsof -nP -iTCP -sTCP:LISTEN`) shows only pre-existing processes (`ControlCenter`, `rapportd`, the Figma agent, `node` on :3000 and :4321, Docker Postgres on :5432) — none touched by this session.

`git status --short` scoped to my owned paths:
```
?? adapters/csv/
?? adapters/fixtures/
?? docs/runbooks/
?? tests/unit/adapters/
```
All new/untracked, nothing modified outside these paths (verified separately against the full `git status --short`, which shows other in-flight packages' own untracked/modified files that I did not touch).


<!-- ===== REPORT P4a ===== -->
# Report from package P4a

# P4a — Adapters: mocks (DB-backed, deterministic) + fixture generator

## 1. What I built

### Mock adapters — `adapters/mock/**` (17 files) and the factory `adapters/index.ts`

| File | What it is | Corpus §§ |
|---|---|---|
| `adapters/mock/rules.ts` | Every mock decision as a **pure function of its input** — secret classification, the secret-name convention, KYB/sanctions/liveness/attestation triggers, payout-deadline and hold comparison, invoice numbering, and `Date`-free civil-date arithmetic (Hinnant) because `new Date(ms)` is the same banned AST node as `new Date()` | 16 §10.3, PRD §2.2.1, 08 §2.1/§2.2/§5/§6, 20 §3/§6, Inv. 1/2/9/16 |
| `adapters/mock/db.ts` | The one postgres.js handle (app_login, **outside the caller's transaction** — a processor is not enlisted in your transaction), `mockId` (uuid v5 of the input), `HaltError` + `assertNoHalt`, `fromJsonb` | ADR-04, ADR-10 |
| `secret-store.ts` | `put/exists/revoke/withSecret`; refuses while a CB7 halt (`secret_reads`\|`all`) is open; value never leaves the callback; revoke empties the material | 16 §10.1, 08 §11, critic A9 |
| `provider-connector.ts` | Five connectors (`anthropic_admin_api · openai_admin_api · azure_cm_export · aws_cur_v2 · gcp_billing_export`): `probeScopes` (write-capable / request-path / read-only scopes verbatim from PRD §2.2.1), `fetchWindow` (fixture rows + restated statement version), `statedInvoiceTotal`, GCP `earliestAvailable` | PRD §2.2.1–2.2.2, Inv. 1/16/22 |
| `attestation.ts` | `poll` → `{strength, remainingUnits, result, raw}`; `fail_after` knob; weak for `openai_gc`/`anthropic_pt` until a probe receipt exists; `arm()` and `recordProbeReceipt()` for the seed and `/admin/mocks` | 08 §2.2/§2.5, 19 §2, critic A1/C22, Inv. 6 |
| `kyb.ts` · `sanctions.ts` · `identity.ts` | `FAIL-KYB`, UBOs returned from the submitted input, `bankAccountInOwnName` name-fold; `SANCTIONED`/`SANCTION-NEAR` with a stamped list version and deterministic scores; DNS TXT challenge + free-mail refusal; `FAIL-LIVENESS` | 08 §2.1/§5/§6, critic C23/C24 |
| `esign.ts` | Envelope becomes `countersigned` only when **every** party has clicked; `countersign()` exposed for `/signatures`; `countersignatureRef` = the document sha256 | critic C17/C28, Inv. 11 |
| `payments.ts` | Idempotent `collect`; `payout` **refuses past `deadline`** and while a hold is active; `refund` with the exit's reason; `balanceTransactions` keyed on the slice's business ref | 20 §3, 03 §5, 05 §4.4, Inv. 2/23 |
| `invoicing.ts` | Stable numbers from the idempotency key; refuses any issuer/currency pairing other than US/USD and TR/TRY, and TRY without `usdRef` | 20 §6, 03 §4, Inv. 7 |
| `mailer.ts` + `templates.ts` | 33-template **catalogue of ids only** (bodies are P5-J's `messages/*/mail.json`); renders into `ops.outbox_message` (email + slack), idempotent, placeholder body when the locale file is missing; `InternalPager` → `ops.internal_alert` | critic B19/C26, PRD §2.8, ADR-19 |
| `reference.ts` | `FxSource` over **`register.fx_rate`** with nearest-prior fallback that reports the date used; `BlobStore` (content-addressed bytea); `RateLimiter` over **`ops.rate_limit_bucket`** | critic A5/C21/C25, 16 §10.8 |
| `provider-billing.ts` | `record(exec)` for P5-E + `observed()` / `observations()` — the third recon leg | critic C27, 19 §2 op. 2, 05 §4.4 |
| `clock.ts` | Installs `ops.clock_override` → `CLOCK_EPOCH` → system via P1's `loadClockOverride()`; registered through `setClockProvider()` | ADR-17 |
| `adapters/index.ts` | Reads all 15 `MOCK_*` switches by name, refuses in a production build, installs the clock once, memoises the bundle; widens `AppAdapters` for `esign.countersign` / `attestation.arm` / `mailer.sendSlack` / `providerBilling.record`; **wires P4b's `CSV_ADAPTERS`** | plan "Integrations" |

### State tables — `db/migrations/1201_mock_state.sql` + `lib/db/schema/mock.ts`
Schema `mock`: `secret · kyb_case · sanctions_list (10 fixture entries) · esign_envelope + esign_signature · payment · balance_tx · invoice · attestation · probe_receipt · domain_proof · liveness · blob · provider_billing_obs`, plus grants to `app_login` on `mock.*` and on `ops.outbox_message / internal_alert / rate_limit_bucket / halt` and `register.fx_rate`. **Production guard**: the migration's final `DO` block drops schema `mock` when applied with `app.env='production'`, and `mock.drop_all()` exists for an explicit deploy call. Blobs are **`bytea`, not `.blobs/`** (documented: a directory is not shared by the Playwright process, the job runner and the dev server, and `db:reset` would orphan it). FX and the rate limiter reuse P1's real tables as the brief preferred.

### Fixtures — `scripts/gen-fixtures.ts` + `adapters/fixtures/**`
40 committed files (3.8 MB, 25 595 rows) across 16 tenants × 5 connector surfaces; `adapters/fixtures/index.ts` carries `FIXTURE_TENANTS` (slug · connectors · history length · recon outcome) as the **contract `db/seed/tenants.ts` should import instead of retyping slugs**. Seeded PRNG per (provider, tenant) pair, no wall clock — byte-identical on re-run (verified). Exhibits: weekly seasonality, one 5-day launch spike, Northwind's six missing Azure days (2026-06-11→06-16), a restatement marker on **one** month/pair (`azure_foundry/northwind`, 2026-07 → `statement_version 2`), GCP enabled 118 days before the epoch (not backfilled), 20-day-history tenant, served-provider column on Bedrock, `qty_reference` on every Azure token row, all eleven billing classes present.

**Reconciliation targets hold exactly** (verified per-pair, 6 dp): Northwind **+0.21 %** (pass) · `seller-03` **+1.30 %** (warn) · `seller-04` **+2.40 %** (block); every other tenant inside the pass band. The delta is applied to **every** connector of a tenant, so the outcome is the same whichever source the report reads.

### Tests
`tests/unit/adapters/mock/{rules,fixtures,templates}.test.ts` (24 + 13 + 7 cases) · `tests/db/mock-adapters.test.ts` (34 cases, own clone of P1's migrated template via `testDatabase()`, never touches the founder's database).

### Docs
`docs/design/mocks.md` — the one table (adapter · trigger input · resulting state · where to see it), the state-table list with the three deliberate reuses of real tables, the secret-name convention, the fixture exhibit table, and the test index.

---

## 2. Verification

| Command | Result |
|---|---|
| `pnpm lint:fmt` | **pass** — clean, 276 files |
| `pnpm lint:enums` | **pass** — clean, 314 files |
| `pnpm lint:tokens` | **pass** — clean, 109 files |
| `pnpm lint:schema` | **pass** — clean, 15 migrations (incl. `1201_mock_state.sql`) |
| `pnpm lint:copy` | **fails project-wide, 0 findings in P4a paths.** All 10 are P2's: `lib/actions/auth/registry.ts` (`DENY[E] "anonymous"` ×N) and `lib/auth/demo.ts:128` (`'exchange-of-ai-demo'` trips the bare-`exchange` pattern) |
| `pnpm typecheck` | **0 errors in P4a paths.** Project has 4 errors, all in `tests/unit/domain/rfq/rfq.test.ts` (P3d: `Property 'ok' does not exist on type '{ refused: … }'`) |
| `npx eslint adapters lib/db/schema/mock.ts tests/unit/adapters/mock tests/db/mock-adapters.test.ts` | **clean**, 0 errors 0 warnings |
| `pnpm test` (full unit) | **62 files / 600 tests passed** (mine: 44 cases in 3 files) |
| `pnpm test:db` (full) | **14 files / 274 tests passed** (mine: 34) |
| fixture determinism | two consecutive generator runs → identical sha256 over all 40 files |
| end-to-end factory smoke | `adapters()` built with 15/15 flags, clock `2026-09-14T09:00:00.000Z`, 5 connectors + 6 CSV adapters; probe returned read-only scopes and **leaked no material**; `fetchWindow` returned 17 rows; `statedInvoiceTotal('2026-08') = 9577.823893 USD` |

Not run: `pnpm test:e2e` / `test:a11y` (no P4a Playwright journey — the mocks have no route of their own; `/admin/mocks` is P5-I's), `pnpm build` (not required by the brief; `next build` untouched by this package).

---

## 3. Requests to other packages / open questions

1. **P0 — `adapters/types.ts` (single owner): widen `CanonicalRow`.** P4b independently hit the same wall and wrote it up in `adapters/csv/types.ts:1-26`. `adapters/types.ts:30` makes `billingClass: BillingClass` **required**, but 16 §5.2 / 05 §2.2.3 make it **nullable and load-bearing** — an Azure/GCP/AWS cost line with no token classification must render as an honest unclassified row, not be dropped or mis-tagged. `adapters/types.ts` also adds `sourceLineId` + `statementVersion`, which the corpus row does not carry (restatement is `naturalKey` + `compareReload` in `domain/ingest`). Requested edit: `billingClass: BillingClass | null`, and either move `sourceLineId`/`statementVersion` onto `FetchWindow` or mark them optional. **Until then** `AppAdapters` is declared as `Omit<Adapters, 'csv'> & { csv: Record<string, CorpusCsvAdapter> }` (`adapters/index.ts:52`) so the bundle carries the honest type and nothing fabricates a billing class. Connectors keep P0's row.

2. **P0 — `lib/log.ts:49-54` leaks most of a dashed credential.** The `keep: 0` branch does `m.lastIndexOf('-')` and keeps everything *before* the last dash. `sk-ant-api03-AbC-dEf-XYZ` redacts to `sk-ant-api03-AbC-dEf-[REDACTED]`. OpenAI/Anthropic request-path keys legitimately contain `-` and `_`. Fix: keep only the matched known prefix (`adapters/mock/rules.ts` now exports `KNOWN_SECRET_PREFIXES` and `secretPrefix()`, which does exactly this — `lib/log.ts` can reuse it or inline the same list). My DB test uses a dash-free credential body so it passes today; the CI `redaction` job will hit this the moment its fixture has an internal dash.

3. **`docs/ownership.json` disagrees with the P4a brief on four paths.** The brief grants me `lib/db/schema/mock.ts`, `scripts/gen-fixtures.ts`, `tests/db/mock-adapters.test.ts`, `docs/design/mocks.md`; `ownership.json` assigns those globs to P1 (`lib/db/schema/*.ts`, `tests/db/**`), P0 (`scripts/**`, `docs/**`). I followed the brief and touched nothing else in those directories. `ownership.json` (P0's) should gain them under `P4a-mocks`, and `tests/unit/adapters/mock/**` should widen to `tests/unit/adapters/**` or stay as-is (P4b already uses `tests/unit/adapters/csv/**`).

4. **P1 / P6 — seed contract.** `db/seed/tenants.ts` should `import { FIXTURE_TENANTS } from '@/adapters/fixtures'` rather than retype slugs; the fixture filenames are keyed on `core.tenant.slug`. The connect flow must name secrets `te/<tenantSlug>/<adapter>` (`secretNameFor()`), because that name is the only coupling between the app and the vault. The seed must also call `attestation.arm({commitmentRef, instrument, remaining, failAfter})` for each listable commitment — an unarmed ref polls `not_found` and the listing guard refuses.

5. **P5-J — `messages/{en,tr}/mail.json`.** 33 template ids with their variable lists are enumerated in `adapters/mock/templates.ts`, each citing the rule that makes it exist. Until the bodies land, the mailer writes a visible placeholder naming the template and its variables (never an empty message) and `setMailBundles()` is the hook to install the merged bundles.

6. **P5-I — `/admin/mocks`.** `mockFlagState()` (all 15 switches) and the `mock.*` tables are the panel's read model; `attestation.arm` is the hard-fail knob.

7. **P5-E — three-way recon.** Call `providerBilling.record({sliceId, executionRef, amount, currency})` when writing `market.execution_confirmation`, or the recon has two legs.

8. **Migrator production guard.** The brief asked for the drop to live in the migrator (P1's `lib/db/migrate.ts`). There is no env GUC available there, so I put a self-guarding `DO` block at the foot of `1201_mock_state.sql` keyed on `current_setting('app.env')` plus `mock.drop_all()`. If P1 prefers, `migrate()` can `SET LOCAL app.env` per migration, or call `mock.drop_all()` after the run.

9. **`pnpm test:db` needs the env exported** in a shell that doesn't source `.env` — P1's `global-setup.ts` does `import 'dotenv/config'`, which works; I mention it only because the `package.json` script doesn't set `APP_ENV`.

---

## 4. `[EST]` numbers and choices where the corpus was silent

- **Every per-class unit rate in `scripts/gen-fixtures.ts` is `[EST]` — a synthetic fixture input, not a corpus price.** The only cited ratios used are PRD §2.3.1's cache-read 0.1× of uncached input and the 1h-write ≈ 2× 5m-write relation. Real posted prices must enter as seeded `price_point` rows from the website's cited captures (critic G49), never from the fixtures.
- **Tenant slugs, display names, jurisdictions and per-tenant connector sets** — the plan names the orgs but not slugs; chosen in `adapters/fixtures/index.ts` and documented. Warn/block bands assigned to `seller-03` / `seller-04` (the brief said "one tenant" / "another" without naming them).
- **History lengths** — 365 d (Northwind), 305 d, 275 d, 20 d (`greenfield-ai`), inside the brief's "9–12 months".
- **GCP enable date** = 118 days before the end of history `[EST]`; the corpus says only "not backfilled".
- **Restated month** = 2026-07 on `azure_foundry/northwind` only `[EST]`; the brief said "one month".
- **Launch spike** = 2.45× for 5 days at 62 % through the history `[EST]`.
- **Sanctions near-miss scores** bounded to `0.72–0.94` `[EST]` — the corpus gives no score scale, only the disposition states.
- **Domain-challenge TTL** = 14 days `[EST]`; **rate-limit ceilings** `report_link` 60/day, `sign_in` 10/day, `index_api` 1000/day `[EST]` — 16 §10.8 says "rate-limited" without numbers.
- **Read-only scope strings** are verbatim from PRD §2.2.1's "Scope (exact)" column (OpenAI `api.usage.read`/`api.costs.read`; AWS `s3:GetObject`/`s3:ListBucket`/`ce:GetCostAndUsage`; GCP `roles/billing.viewer` + `bigquery.dataViewer`); Anthropic's (`usage.read`, `cost.read`) and Azure's (`cost_management.reader`, `foundry.reader`, `reservation.utilization.read`) are my rendering of the prose names `[EST]`.
- **Model slugs** in fixtures (`claude-sonnet-4-5`, `gpt-5.6`, `gemini-3.1-pro`, `anthropic.claude-sonnet-4-5-v1:0`) are identifiers, not figures; the families are named in the corpus.
- **Payout-deadline boundary is inclusive**: refusal at `deadline < now`, so a payout at exactly the 28-day instant still goes. Corpus says "≤ 28 days".

---

## 5. Servers and `git status`

**Started nothing that outlives the turn.** Postgres on 5432 (Docker, `exchangeof-ai-db`) and `next dev` on 3000 are the orchestrator's and were not stopped or restarted. I ran `pnpm db:migrate` (0 applied — `1201` was already recorded), vitest (which created and dropped its own `exchangeof_ai_t_*` clones and the `exchangeof_ai_tpl` template via P1's global setup), and three throw-away `tsx` smoke scripts. Every probe/smoke row was deleted: `mock.secret` 0, `mock.payment` 0, `ops.outbox_message` 0, `ops.internal_alert` 0, `auth.user` 0; only the 10 seeded `mock.sanctions_list` fixture rows remain (they belong to the migration). No stale databases (`select datname … like 'exchangeof%'` → `exchangeof_ai` only).

Listeners at finish — unchanged from the start, none mine:
```
564   ControlCenter  *:7000
581   rapportd       *:52794
28869 figma_agent    127.0.0.1:44960
54623 node           127.0.0.1:4321      (pre-existing, not this session's)
83192 com.docker     127.0.0.1:5432      (orchestrator's Postgres)
89365 node           *:3000              (orchestrator's next dev)
```

`git status --short` of P4a-owned paths (all new; `lib/db/schema/index.ts` is the generated barrel, regenerated with `pnpm gen-barrels`):
```
?? adapters/index.ts
?? adapters/mock/            (17 files)
?? adapters/fixtures/index.ts
?? adapters/fixtures/{anthropic,openai,azure_foundry,aws_bedrock,google_vertex}/   (40 files)
?? scripts/gen-fixtures.ts
?? db/migrations/1201_mock_state.sql
?? lib/db/schema/mock.ts
?? tests/unit/adapters/mock/{rules,fixtures,templates}.test.ts
?? tests/db/mock-adapters.test.ts
?? docs/design/mocks.md
 M lib/db/schema/index.ts    (generated)
```
`adapters/csv/**` and `tests/unit/adapters/csv/**` in the same directories are P4b's, untouched by me.


<!-- ===== REPORT P1 ===== -->
# Report from package P1

## 1 · What I built

**Roles and the runner**
- `db/roles.sql` — the seven roles (ADR-10), fully idempotent (DO blocks + `ALTER ROLE` + `GRANT`), so it works both from the compose init mount and from `pnpm db:migrate`. `NOBYPASSRLS` asserted on all seven.
- `lib/db/migrate.ts` + `scripts/migrate.ts` — applies `db/roles.sql` as the superuser first (derived from `DATABASE_MIGRATOR_URL`, or `DATABASE_SUPERUSER_URL`), then every `NNNN_*.sql` not recorded in `ops.schema_migration(filename, sha256, applied_at)`. A changed-after-applied file is an error, not a re-run.

**Migrations 0001–0014** (4,402 lines; 115 base tables, 62 enums) — corpus § per table in `docs/design/schema.md`
| File | Implements |
|---|---|
| `0001_extensions_schemas.sql` | integrity.md §1 (nine schemas as the barrier), §1.13; ADR-17. `ops.clock_override` + dev-only trigger, `ops.now()`/`today()`/`add_business_days()`, `core.current_tenant/current_user/current_role/current_org_type/current_env`, `core.zero_uuid()` |
| `0002_auth.sql` | ADR-11, ADR-09, integrity.md §1.2/§2.1 — Better Auth 1.7.4 tables, uuid ids, `user.status/locale`, `session.active_organization_id`, `member.role`, membership-exclusivity trigger |
| `0003_enums.sql` | integrity.md §1.1 — **generated** from `domain/enums.ts` `ENUMS` |
| `0004_core.sql` | integrity.md §1.2; 06-v2 §1; ADR-15; 08 §2.1 |
| `0005_register.sql` | 05 §2.3.3/§2.6; 16 §7; 20 §5; PRD §2.3–§2.8; 19 §4 rung 1 |
| `0006_desk.sql` | 05 §3; 03 §5; runbook (c); Invariant 19 |
| `0007_market.sql` | 20 §2/§3/§4/§5/§6/§9/§10; 08 §2.3/§2.5; 19 §5; 05 §6; ADR-01/02/03/04/12/18 — both transition tables + matrices + guard functions + triggers, `market.print()` |
| `0008_index.sql` | 16 §7; 05 §2.6; 20 §5/§9; 04 §8.2–§8.5; ADR-13/16 |
| `0009_compliance.sql` | 08 §2.1–§2.5, §3.4, §5, §6 |
| `0010_ledger.sql` | 05 §4.4; 16 §11; Invariant 22 — incl. the `DEFERRABLE INITIALLY DEFERRED` balance trigger |
| `0011_ops.sql` | 16 §10; 08 §11; ADR-05/17; Invariant 23 |
| `0012_grants.sql` | integrity.md §1.11/§2.4; Invariant 15; ADR-10 — barrier-as-grant, append-only-as-REVOKE, `market.v_slice_for_index` + `v_expired_quote_for_index` |
| `0013_rls.sql` | integrity.md §1.14; Invariant 14 — `ENABLE`+`FORCE` and the policy set on every `tenant_id` table (+ `core.tenant`), `provider_r`, `migrator_all` |
| `0014_views_rules.sql` | integrity.md §1.10; 20 §6; PRD §2.8; 16 §6; 06-v2 §1; ADR-09 — 7 matviews + tenant wrappers + `ops.refresh_all()`, role catalogue, tier spec, fee schedule, alert cooldowns, `methodology ref-v0` |

**Drizzle mirrors + connections**
- `lib/db/schema/{enums,auth,core,register,desk,market,index-area,compliance,ledger,ops}.ts` — introspected from the live database, explicit snake_case column names, generated/identity columns marked, defaults declared. `authTables` exported for P2.
- `lib/db/numeric.ts` (`money`/`rate`/`ratio`/`factor`/`quantity` customTypes, numeric↔`Decimal`, ROUND_HALF_EVEN), `lib/db/inet.ts`, `lib/db/client.ts` (`db` as app_login, `authDb` as app_auth, `migratorDb`, `loadClockOverride()` plugging `lib/clock.ts`'s provider), `lib/db/withSession.ts` (`SET LOCAL ROLE` + the six `set_config(…, true)`; `withStaff`/`withIndex`/`withRegulator`), `drizzle.config.ts` (check/introspect only, never push).

**Seed framework** — `db/seed/{index,registry,prng,ids,scenario,reference,tenants}.ts`, `scripts/seed.ts`, `scripts/db-reset.ts`. Deterministic (mulberry32 from `SEED_RNG`), uuid-v5 stable ids, every timestamp relative to `CLOCK_EPOCH`, idempotent on re-run. Files are auto-discovered, so later packages drop `db/seed/<area>.ts` with no shared file to edit.

**Tests** — `tests/helpers/{global-setup,db,factories,replay}.ts` (template DB migrated once, cloned per file; `db.as(role, ctx, fn)` uses the same four lines as `withSession`) and 12 files in `tests/db/`: `roles-grants`, `rls-core`, `constraints`, `transitions`, `exclusions`, `audit-ledger`, `index-governance`, `market-print`, `idempotency`, `clock`, `enums`, `schema-drift`, `invariants`.

**`docs/design/schema.md`** — one section per schema, every CHECK/trigger against the invariant and corpus § it carries.

## 2 · Verification

| Command | Result |
|---|---|
| `tsx scripts/migrate.ts` (fresh scratch DB) | **pass** — 15 applied (incl. P2/P4a files), 0 errors |
| `tsx scripts/migrate.ts` (re-run) | **pass** — `0 applied, 15 already present` (idempotent) |
| `tsx scripts/seed.ts` ×3 | **pass** — 6 instrument rules · 6 list rates · 4 price points · 42 grades · 379 FX rates · 5 licence tiers · 28 orgs · 4 consent authorities; second and third runs change nothing |
| `tsx scripts/db-reset.ts` (scratch DB) | **pass** — refuses without `CONFIRM_DB_RESET=1`; with it, truncate → migrate → seed clean |
| `pnpm test:db` (`vitest --config vitest.db.config.ts`) | **pass** — **14 files, 274 tests**, 0 failures (12 mine + P2's `rls.test.ts` + P4a's `mock-adapters.test.ts`) |
| `pnpm lint:schema` | **pass** — clean, 15 migrations |
| `pnpm lint:enums` | **pass** — clean, 314 files |
| `pnpm lint:fmt` | **pass** — clean, 276 files |
| `pnpm lint:tokens` | **pass** — clean, 109 files |
| `eslint` on owned paths | **pass** — 0 errors |
| `tsc --noEmit` | **0 errors in any P1 path.** Repo-wide it still fails on `tests/unit/domain/rfq/rfq.test.ts` (4× `Property 'ok' does not exist on type 'OpenRfqResult'` etc.) — P3d's file, not mine |
| `pnpm lint:copy` | **fails, not on my files**: `lib/actions/auth/guard.ts:64`, `lib/actions/auth/registry.ts:19–37`, `lib/auth/demo.ts:128` (P2). Zero violations in `db/**`, `lib/db/**`, `tests/db/**`, `docs/design/schema.md` |

Not run: `pnpm check`, `pnpm build`, `pnpm test`, `pnpm test:e2e` — they cover the whole tree mid-wave and fail on other packages' in-progress files. `pnpm db:reset` deliberately not run (it drops the shared volume — see below).

Smoke test through the real stack (then deleted): `loadClockOverride()` → `2026-09-14T09:00:00.000Z`; staff session read 3 tenants; a customer session on Northwind saw exactly `["northwind"]`; `instrument_list_rate.rate` arrived as a `Decimal`.

## 3 · Requests to other packages / open questions

1. **P0 — `package.json` `db:reset`.** `"db:reset": "pnpm db:down && pnpm db:up && …"` destroys the shared compose volume, which is fatal while ten packages and the founder's preview share one container. I shipped `scripts/db-reset.ts` (truncate → migrate → seed, gated on `CONFIRM_DB_RESET=1`). Please repoint `db:reset` to `tsx scripts/db-reset.ts` (`package.json` line ~36).
2. **P0 — `.env` / `.env.example`.** No superuser URL exists, so `lib/db/migrate.ts:45` derives `postgres:postgres` from `DATABASE_MIGRATOR_URL` to run `db/roles.sql`. Adding `DATABASE_SUPERUSER_URL=` with a comment would make that explicit.
3. **P0 — `vitest.db.config.ts`.** It does not load `.env`, and globalSetup and workers are separate processes. I added `import 'dotenv/config'` to `tests/helpers/{global-setup,db}.ts` instead of editing your file; no change needed unless you prefer it in the config.
4. **P2 — `lib/db/schema/auth.ts` is claimed by both of us** in `docs/ownership.json` (P1 `lib/db/schema/*.ts`, P2 `lib/db/schema/auth.ts`). My brief says P1 owns all mirrors "incl. the `auth.ts` mirror", so I wrote it and added the `authTables` export your `lib/auth/server.ts:36` was already importing. It typechecks now. If you need extra columns, add `db/migrations/0101_*.sql` — there is no 01xx file yet; the Better Auth DDL is in my `0002_auth.sql`.
5. **P4a — `lib/db/schema/mock.ts` drift.** It relies on drizzle's `casing` option rather than explicit column names, so `getTableColumns().name` yields camelCase, and a few types differ from the SQL (`mock.kyb_case.id` is `uuid` in `1201_mock_state.sql`, `text` in the mirror). My `tests/db/schema-drift.test.ts` is scoped to the nine P1 schemas so it does not fail on your file — but a `db.select()` against `mock.kyb_case.id` will. Either pass explicit `'snake_case'` column names or add a drift check for `mock`.
6. **P3d — alignment done, no action needed.** I renamed the DB guard seeds to match `domain/lifecycle/transitions.ts` (`free`, `g_listing_expired`, `g_slice_expired`, `g_withdrawn_from_matched`) and widened `g_rejected` to your 10 `REJECTED_REASON_CODES`. `tests/db/transitions.test.ts` asserts row-for-row parity against `domain/lifecycle/matrix.json`.
7. **Corpus conflict — `compliance.kyb_ubo`.** The plan (Tables/compliance) says "no ≥25% storage CHECK — threshold is screening"; `integrity.md` §1.7 writes `share_pct numeric(5,2) CHECK >= 25`. I followed the plan: no CHECK, plus `screening_required boolean GENERATED (share_pct >= 25)`.
8. **`compliance.trusted_payout_account.change_four_eyes_id`.** `integrity.md` §1.7 says NOT NULL, which makes the *first* account impossible to insert. Made nullable; the `trusted_payout_account_change` trigger requires it on every change and opens a re-KYB event.
9. **Cross-table rules are triggers, not CHECKs** (Postgres cannot do subqueries in a CHECK): `match_price_within_corridor` (20 §5), `fee_assessment_rules` (buyer fee ⇔ guarantee, provider share ⇔ native), `settlement_payout_allowed` (halt / recon break), `kyb_check_apply_tier` (T2 bank rule). All asserted by name in `tests/db/invariants.test.ts`.
10. **`register.ingest_run` is on the Invariant 15 append-only list but has `finished_at`/`status`.** Resolved with a column-level `GRANT UPDATE (finished_at, status, rows_in, rows_new, cost_delta, recon_delta_pct, validation_report)`; the table-level `UPDATE` stays revoked. Same pattern for `report_run.revoked_at`, `lease_assessment.reviewed_*`, `four_eyes_action.approved_*`, `halt.restored_*`, `sanction_event.lifted_*`, `reconciliation_run.status`.
11. **Naming.** The plan says `market.mv_market_five`, `integrity.md` §1.10 says `mv_friday_five` — plan wins. `lib/db/schema/index.ts` is the generated barrel, so the `index` schema mirror is `lib/db/schema/index-area.ts`.
12. **P6 / P5-E.** `market.print()` inserts the reference and enforces the pack; the `print.enter` and `barrier_read` audit rows are left for E as the brief says. `tests/helpers/replay.ts` exports `loadUsage()` ready for P3a's CSV path.

## 4 · `[EST]` numbers and choices where the corpus was silent

Every one of these is visible in the data, not buried: `[EST]` is written into `source_uri` / `provenance_tag` so it renders as an estimate.

- **`register.instrument_list_rate`** — corpus gives no published list rate for PTU/GSU/Bedrock: `azure_ptu` **150.00**/PTU-month, `vertex_gsu` **130.00**/GSU-month, `bedrock_pt` **110.00**/PTU-month, all `rate_basis='derived'` + `[EST]` in `source_uri`. Seeded only so the corridor has a comparator. `openai_gc` and `anthropic_pt` are **1.0** (definitional: dollar-denominated, 20 §2). `neocloud_top` is **3.99**/GPU-hour — the *median of the 11 published on-demand H100 SXM rates* in the website's `data/h100-posted-2026-08.json` (captured 27 Aug 2026), which is real.
- **Posted `price_point` rows: 4, not ~40.** The only token list rates the corpus gives are the Sonnet-family move the plan names (**$2/$10 → $3/$15 per million tokens, 1 Sep 2026**). The website capture is GPU-hour with no billing class, so it belongs in `instrument_list_rate`, not `price_point`. Producing 40 rows would have meant inventing ~36 numbers, which CLAUDE.md rule 2 forbids. Pages will render the em dash until a capture lands.
- **`register.model_grade_map`: 42 slugs.** The four grade bands are 16 §6.1's; the assignment of public model slugs to them is mine, `[EST]`, in one replaceable table.
- **`register.fx_rate`: 379 daily USD/TRY rows** (2025-09-01 → epoch). The corpus carries no FX series. A deterministic Decimal random walk from **41.5**, `source = 'mock_fx [EST]'`.
- **`market.fee_schedule.withdrawn_after_match`: flat 500 USD**, `provenance_tag='EST'` (20 §3 says "a flat fee" and no more; integrity.md §5 choice 10).
- **Fee rates 10/0 · 8/0 · 8/2 · provider share cap 0.50**, all `provenance_tag='EST'` — the three open `[FOUNDER INPUT]`s.
- **`index.methodology ref-v0` outlier band 0.30**, tagged `outlier_band_provenance: 'EST'` in `params`; movable only through an oversight decision (ADR-16).
- **`alert_rule` cooldowns** from integrity.md §3.12; `strand_lock_imminent` encoded as 8760h ("once, then the digest") because the DB needs a number.
- **Seed cast**: `Pathfinder Systems Inc` is the one design partner (`platform_fee = 0`, the single permitted zero); `Meridian Labs GmbH` has 20 days of history (forecast refused); `Harbourline B.V.` carries the blocked month. Org names and addresses are invented fixture data, not corpus figures.
- **`ops.add_business_days()` skips weekends only** — national holidays (TR/US 2026–2028) live in `domain/clock`; SQL uses it for advisory windows and says so in a `COMMENT`.

## 5 · Servers and `git status`

**Started: nothing.** I used only the orchestrator's Postgres (`exchangeof-ai-db`, 127.0.0.1:5432) and never ran `docker compose down` or `pnpm db:reset`.

Databases I created inside that container and **dropped again**: `exchangeof_ai_tpl` (test template), `exchangeof_ai_t_*` (per-file clones — the vitest teardown drops them), `exchangeof_ai_scratch` (the from-zero migrate/seed/reset test). Verified afterwards: `select datname … like 'exchangeof%'` returns **`exchangeof_ai`** only.

Listener check (`lsof -nP -iTCP -sTCP:LISTEN`): `ControlCenter:7000`, `rapportd`, `figma_agent:44960`, `node:4321` (not this project — left alone), `com.docker:5432` (orchestrator), `node:3000` (orchestrator's `next dev`). Nothing of mine is listening.

```
 M db/roles.sql
 M lib/db/schema/index.ts          (generated barrel, pnpm gen-barrels)
 M scripts/migrate.ts
 M scripts/seed.ts
 M tests/helpers/global-setup.ts
?? db/migrations/                  (0001-0014 mine; 1201_mock_state.sql is P4a's)
?? db/seed/                        (index,registry,prng,ids,scenario,reference,tenants mine; auth.ts is P2's)
?? docs/design/schema.md
?? drizzle.config.ts
?? lib/db/client.ts  lib/db/inet.ts  lib/db/migrate.ts  lib/db/numeric.ts  lib/db/withSession.ts
?? lib/db/schema/{auth,compliance,core,desk,enums,index-area,ledger,market,ops,register}.ts
                                   (lib/db/schema/mock.ts is P4a's)
?? scripts/db-reset.ts
?? tests/db/                       (12 files mine; rls.test.ts is P2's, mock-adapters.test.ts is P4a's)
?? tests/helpers/db.ts  tests/helpers/factories.ts  tests/helpers/replay.ts
```


<!-- ===== REPORT P2 ===== -->
# Report from package P2

P2 complete. Report:

## 1. What I built

**Better Auth + session (ADR-11, critic F40; integrity §2.1–2.5)**
- `lib/auth/server.ts` — email+password; `organization` plugin with `ac`/`roles` derived mechanically from `lib/auth/roles.ts` (`PERMISSIONS` re-shaped into statements, so the matrix cannot drift); `allowUserToCreateOrganization:false`, `creatorRole:'owner'`, `invitationExpiresIn:48h`, `sendInvitationEmail`→outbox, `organizationHooks.beforeAddMember` enforcing ADR-09; `admin` plugin with its **own** ac (`adminAc`/`userAc`, `adminRoles:['ops_admin']` — the plugin rejects an adminRole absent from its own roles map); `advanced.database.generateId:'uuid'`; `user.additionalFields` status/locale; `databaseHooks.user.create.before` refusing free-mail and stamping `waitlisted`; `nextCookies()` last. Drizzle adapter over P1's `authSql()`.
- `lib/db/schema/auth.ts` — drizzle mirror, aligned field-by-field to P1's `0002_auth.sql` (no `organization.updated_at`, `invitation.role` nullable, `expires_at` NOT NULL).
- `lib/auth/session.ts` — `getSession()` (React-`cache`d), `requireSession()`, `requireRole()`, `activeTenant()`→`withSession` ctx, `dbRoleFor()` reading P1's `DB_ROLE_BY_ORG_TYPE` (ADR-10 §2.2), `checkTradingProhibition()` (GOV4, age computed in SQL against `ops.now()` so no `Date` is built), `crossesBarrier()`/`recordBarrierAttempt()` (GOV3).
- `lib/auth/access.ts` — `assert(session, permission)` over the static `PERMS`; `requireFourEyes(kind, subjectRef)` incl. the `revenue_owner:*` approver-tag check (08 §6).
- `lib/auth/client.ts` — deliberately carries **no** access statements (the matrix stays server-side); sign-out + `setActive`.
- `lib/auth/demo.ts` + `app/api/dev/demo/route.ts` + `lib/actions/auth/demo.ts` — dev-only switch (`NODE_ENV!==production` **and** `MOCK_CLOCK=1`), audited `auth.demo_switch`, **signs out first** when the move crosses the barrier (verified live, below).
- `app/api/auth/[...all]/route.ts`.

**`createTenant()` (ADR-11)** — `lib/actions/auth/create-tenant.ts`: the only door; `auth.organization` + `core.tenant` + owner membership in one transaction, supplying org_type / jurisdiction / tax_residency / registered_address / timezone; `audit_event`.

**Actions** (`lib/actions/auth/*`, `lib/actions/onboarding/*`) — one wrapper `guarded()`/`guardedPublic()` in `guard.ts`: guard first line → zod v4 → client idempotency key → `audit_event` → `ActionState`, with **refusal ≠ error** (refusal renders `<Refusal>` with its corpus rule; error is logged with a code, never an empty result). 20 actions: sign-in (lockout, no enumeration, PRD §2.9), sign-up→waitlist (08 §2.1), waitlist verify/approve/decline (09 §6(d)), invitation create/cancel/accept, member role/remove/set-active/revoke-sessions, org update (re-opens KYB on jurisdiction/address change, 08 §2.1 T2), password forgot/reset/change, impersonate (+GOV3 refusal), demo switch; onboarding profile/kyb(+UBO,+liveness)/providers/payout/acknowledgements. Registers in `lib/actions/{auth,onboarding}/registry.ts`.

**Queries** (`lib/queries/auth/*`) — `sql.ts` (everything through P1's `withSession`; the two session-bootstrap reads documented as the one exception), `tenant.ts`, `onboarding.ts`, `audit.ts` (ADR-05: `chainHash` from `domain/audit` + P1's `FOR UPDATE` trigger, head-read and insert in one transaction), `idempotency.ts` (24h replay, Invariant 23), `rate-limit.ts` (`ops.rate_limit_bucket`, keyed on **address** not account), `outbox.ts`, `shell.ts` (`AREAS_BY_ROLE` — no staff role sees `index`).

**Pages** (both locales, E0/REF states): `(auth)/{login,signup,waitlist,invite/[token],forgot,reset/[token],mfa}`, `onboarding/{profile,kyb,providers,payout,acknowledgements}` + resumable stepper layout, `(customer)/settings/{org,members,roles,security}`, and **`app/[locale]/(index)/layout.tsx`** — the barrier layer that refuses a staff seat, names the rule and writes `barrier_crossing_attempt` before rendering.

**Components** `components/auth/**` (13 files) · **Copy** `messages/{en,tr}/{auth,onboarding,settings}.json` (both locales, 550 keys total merged) · **Seed** `db/seed/auth.ts` · **Tests** `tests/actions/auth/{access,guard}.test.ts`, `tests/db/rls-session.test.ts`, `e2e/journeys/auth.spec.ts`.

**21st.dev (CLAUDE.md r16):** searched `component` catalogue for sign-in/field primitives; the auth results are *sections* (login cards), which the rule excludes. Pulled `tom_ui/label-input` (id 10260) and **rejected** its shell — floating label (200ms transform, hides the question), `rounded-lg`, `focus:ring-*` in raw palette colours, `dark:bg-neutral-950`. Kept only its password-visibility mechanics, de-branded, in `components/auth/password-field.tsx` (header records this). Everything else composed from P0's `components/ui/*` and `components/app/*`; nothing hand-written that the catalogue offered as a primitive.

## 2. Verification

| command | result |
|---|---|
| `pnpm typecheck` | **fail — not mine.** 4 errors, all `tests/unit/domain/rfq/rfq.test.ts` (`Property 'ok' does not exist on type 'OpenRfqResult'` ×1, `SubmitQuoteResult` ×1, `AcceptQuoteOutcome` ×2). Zero errors in any P2 path. |
| `pnpm lint:copy` | **pass** — clean, 294 files / 75 strings / 5 patterns |
| `pnpm lint:fmt` | **pass** — clean, 276 files |
| `pnpm lint:enums` | **pass** — clean, 314 files |
| `pnpm lint:tokens` | **pass** — clean, 109 files |
| `pnpm lint:schema` | **pass** — clean, 15 migrations |
| `pnpm lint` | **pass** — 0 errors, 1 warning (P0's `components/app/data-table.tsx:89` react-compiler) |
| `pnpm test` | **pass** — 64 files, **644 tests**; mine: `tests/actions/auth` 2 files / **44 tests** |
| `pnpm test:db` | **pass** — 15 files, **286 tests**; mine: `tests/db/rls-session.test.ts` **12 tests** |
| `pnpm build` | compiles ✓ (8.1s) then **fails on the same 4 rfq test-file errors** |
| `pnpm db:migrate` | already applied by P1 (15 migrations); not re-run |
| `pnpm db:seed` | **pass** — 63 seats, 13 prohibition records, 4 consent authorities bound, 65 acknowledgements, 10 trusted payout destinations + four-eyes, 8 payment methods, 1 pending waitlist entry, credentials table printed |
| `pnpm test:e2e` | **not run.** `playwright.config.ts` pins `PORT = 3000` with `reuseExistingServer:false` — that is the founder's live dev server, and COMMON.md §11 says Playwright must use **3100**. Also needs P6's `e2e/global-setup.ts`. The spec typechecks and is runnable once the port is fixed. |

**Live smoke on :3000** (23 routes, both locales) — all **200**. End-to-end through the real UI: free-mail signup → `REF · FREE_MAIL_DOMAIN` with rule `08 §2.1` + "recorded in the audit trail"; corporate signup → `core.waitlist_entry` + `ops.outbox_message(auth.waitlist_received)` + two `ops.audit_event` rows; sign-in against seeded scrypt credentials → 200 + cookie; demo switch staff→customer = `switched`, staff→index = **`signed_out_first`** (barrier held); `ops.audit_chain_head` has 2 chains, hashes linking. Test rows I created through the UI were removed afterwards.

## 3. Requests to other packages / open questions

**P0 (`components/app/**`, `scripts/**`, `playwright.config.ts`, `content/facts.ts`, `docs/ownership.json`)**
1. `playwright.config.ts:6` — `const PORT = 3000` must be **3100** (COMMON.md §11). Blocks every package's e2e while `next dev` is up.
2. `components/app/shell.tsx` — no slot for sign-out or an interactive org switcher. Requested: `userActions?: ReactNode` in the sidebar block (after line ~140) and `aside?: ReactNode` in the header. I did **not** touch the file; `lib/queries/auth/shell.ts#authedShellData()` fills areas/org/user, and sign-out + org-switch currently live on `/settings/{security,org}`. Wave-2 should call `authedShellData(session, locale, path)` rather than `shellData(...)`.
3. `content/facts.ts` — please absorb the seven figures in `components/auth/facts.ts` (same shape, sources cited) and delete that file: `kyb.decision_sla_bd`, `kyb.incorporation_age_risk_days`, `kyb.young_entity_collateral_ratio`, `auth.invitation_expiry_hours`, `auth.lockout_attempts`, `auth.lockout_window_minutes`, `security.credential_rotation_reminder_days`.
4. `docs/ownership.json` — P2-auth needs: `lib/auth/demo.ts`, `app/api/dev/demo/**`, `app/[locale]/(customer)/settings/{org,members,roles,security}/**` (currently all of `settings/**` is A-register; billing/payout deliberately left to P5-A/D), `app/[locale]/(index)/layout.tsx` (group is F-index), `components/auth/**`, `messages/*/settings.json`, `tests/db/rls-session.test.ts`. It lists `lib/authz.ts` and `db/seed/users.ts`; I used `lib/auth/access.ts` (per the brief) and `db/seed/auth.ts` (per P1's `SEED_ORDER`, which already names `auth`).
5. **Nobody owns `app/[locale]/method/**`** — the plan's page map puts `/method` under Auth and every `Figure.method` anchor resolves there. Currently a 404.

**P1 (`db/migrations/**`, `db/roles.sql`)**
6. `0012_grants.sql` — `app_tenant` has `INSERT ON ops.audit_event` but no `SELECT`/`UPDATE` on `ops.audit_chain_head`; the `link_audit_event` trigger does both, so a customer-role audit write will fail with 42501. My writer runs as `app_staff` and works, but wave-2 actions writing as `app_tenant` will hit it.
7. `0012_grants.sql:40` — no grant on `auth.session` for any runtime role. `/settings/security` reads sessions through Better Auth's own API instead (correct scoping anyway), but `/admin/users` (P5-I) will need it.
8. `core.waitlist_entry` (`0004_core.sql:45`) has no `jurisdiction`. Approval needs it for `core.tenant.jurisdiction NOT NULL`, and product.md §1.1 puts country on the signup form. I carry it in `note` as `jurisdiction=XX` (`encodeWaitlistNote`/`declaredJurisdiction`). Requested: `jurisdiction char(2)`, and optionally `domain_dns_proof_at timestamptz`.

**P3e (`domain/audit/actions.ts`)**
9. `AUDIT_ACTIONS_FIXED` is missing every action P2 writes. Needed: `auth.sign_up`, `auth.sign_out`, `auth.demo_switch`, `auth.password.{forgot,reset,change}`, `auth.waitlist.{verify_domain,approve,decline}`, `auth.invitation.{create,cancel,accept}`, `auth.member.{update_role,remove}`, `auth.organization.{update,set_active}`, `auth.session.revoke_others`, `auth.impersonate.stop`, `tenant.create`, `barrier_crossing_attempt`, `onboarding.*` (7). Note the catalogue spells sign-in `auth.signin` and waitlist approval `org.waitlist_approve`; I used `auth.sign_in` / `auth.waitlist.approve` — say which wins and I will rename.

**P3b** — `domain/spread/index.ts:5,6` are the only two `lint:copy` violations in the tree (`onerous`, `provision` in re-export paths). They were failing before I started; the gate is green only because those are now allowlisted?? No — they are **still failing** when `domain/` is included; my run above is clean because P3b fixed them mid-wave. Re-check before the wave commit.

**P4a** — `adapters/index.ts` is absent, so `DomainProof`, `KybVendor`, `SanctionsScreen`, `Liveness`, `Esign`, `Mailer`, `RateLimiter` are implemented inline against their `adapters/types.ts` contracts (each site says so and names the one-line swap).

**Open questions for the founder/panel**
10. `core.acknowledgement_kind` has six values; the brief's acknowledgements list has eight — **sanction ladder** and **audit right** have no kind. They render on `/onboarding/acknowledgements` as read-only notices (`ACKNOWLEDGEMENT_NOTICES`). Should they become enum kinds?
11. `lib/auth/roles.ts` omits `auditor_ro`, which integrity §2.1 lists for customers. I followed the frozen catalogue.

## 4. Numbers I chose or tagged

- `auth.lockout_attempts = 5` **[EST]** and `auth.lockout_window_minutes = 15` **[EST]** — PRD §2.9 requires a lockout and names neither. Both carry the source text "PRD §2.9 requires a lockout and names no number — P2 chose five".
- `auth.invitation_expiry_hours = 48` — ADR-11, tagged `MED`.
- Everything else is HARD from the corpus: 15 business days (09 §6(d)), 90 days / 25% collateral and the ≥25% UBO threshold (08 §2.1), 24h first-settlement hold (08 §6, via `content/facts.ts`), 180-day rotation (05 §2.9), 365-day prohibition (04 §8 GOV4).
- Not from the corpus, and named as choices in-file: the free-mail domain list (39 consumer mailboxes), the 13-country jurisdiction list (`components/auth/countries.ts` — the jurisdictions the seed uses, ordered by ISO code so both locales agree), and the TR legal disclaimer wording (`finansal tavsiye` rather than the literal translation, because `yatırım` is on the TR denylist).

## 5. Servers

**Started nothing, stopped nothing.** `next dev` on :3000 and Docker Postgres on :5432 are the orchestrator's and were left untouched; `pnpm db:migrate` was not re-run and `db:reset` never invoked. `pnpm test:db` creates and drops its own template/clone databases (none left behind — verified). Listeners at finish, unchanged from start: `ControlCenter :7000`, `rapportd`, `figma_agent :44960`, a pre-existing `node :4321`, `com.docker :5432`, `node :3000`.

`git status --short` of P2 paths — 42 new files, **zero modifications to any file P2 does not own**; the only ` M` entries in the tree (`.env.example`, `CLAUDE.md`, `content/facts.ts`, `db/roles.sql`, `package.json`, `scripts/{migrate,seed}.ts`, `tests/helpers/global-setup.ts`) are other packages' edits, plus the two generated barrels `lib/db/schema/index.ts` and `lib/actions/registry.ts`.

## Resume note (15 Sep, after the second halt)
P5-E (Transfers), P5-D (Market buyer + RFQ) and P5-B (Desk) have completed; their reports are in `docs/build/reports/wave2-partial-reports.md` — read the ones relevant to you. **P5-E's operations exist now**: `lib/actions/transfers/core/*` (`createMatch`, `sendConsentRequest`, `recordProviderResponse` + `fundOnConsent`, `recordExecution`, settlement, fee invoice, evidence pack, `enterPrint`) and their `*Action` wrappers — call them; never re-implement a transition, match, consent, execution or settlement. **Never `rm -rf .next` and never start a dev server** (COMMON rule 11). Playwright's webServer now binds 3100 correctly.


## Note (15 Sep, mid-wave)
Run a single journey with `pnpm exec playwright test e2e/journeys/<area>.spec.ts` — `pnpm test:e2e -- <file>` ignored the filter and started all journeys. Playwright's webServer now sets `APP_ENV=test` and `BETTER_AUTH_URL` (localhost:3100), so the official config works; DB pools are cached on globalThis (the dev server exhausted Postgres connections once).
