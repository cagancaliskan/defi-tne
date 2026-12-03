# Wave-2 orchestrator follow-ups (collected as reports arrive; apply at the wave commit or route to wave 3)

## From P5-E (Transfers)
- [x] `domain/enums.ts` JOB_KIND += execution_window, recon, settlement_run (applied during the wave, 15 Sep).
- [ ] `domain/audit/actions.ts` (P3e): slice transition actions templated from SLICE_STATE; `signature.settled_price`.
- [ ] ownership.json: E += components/transfers/**, lib/ledger/**, lib/jobs/transfers.ts, tests/db/transfers.test.ts, e2e/journeys/market-happy.spec.ts (listed under C). Resolve who owns `/desk/reconciliation` (B wrote it; E's in ownership) and `market/{settlements,invoices,evidence}` (E in ownership, D's brief) — nobody built the latter three → wave-3 gap.
- [ ] P5-B `/desk/reconciliation` prints raw `{r.maxBreakAbs}` without Figure/Money → use E's `ReconciliationTable`/`reconciliationRuns`.
- [ ] **P5-B `lib/actions/desk/{consents,executions,matching}.ts` call `transitionSlice` directly** — must call E's `createMatch`, `sendConsentRequest`, `recordProviderResponse`, `recordExecution` (lib/actions/transfers/core/*), otherwise no funding/fees/settlement/documents/provider-billing. (blocker for the walkthrough)
- [ ] P5-B seed: inactive `consent_authority:anthropic` vs E's active one for the refused exhibit — reconcile with the "Anthropic unknown" instrument exhibit.
- [ ] P5-D: NDA check reads `core.document kind='buyer_nda'` — confirm; wire `retryFundingAction` on `/market/matches/[id]`.
- [ ] P5-F: intake must call `enterPrintAction`/`enterPrint`; refusal codes `not_settled`, `ubo_overlap_not_a_print`. E's seed prints 4 vertex_gsu slices (Series A stays one short).
- [ ] P5-G: use `recordProviderResponseAction`/`recordExecutionAction`/`reportExecutionFailureAction`; only the named authority user may sign (`actor_not_authority`).
- [ ] P5-I: register `TRANSFER_JOBS`/`TRANSFER_JOB_ORDER` from `lib/jobs/transfers.ts` in the runner.
- [ ] P1 open: strict `consented_at < executed_at` CHECK vs frozen demo clock (consent and execution at the same instant refused) — the walkthrough advances the clock between them; confirm no seed does both at one instant.
- [ ] P1 open: `index.market_reference` has no tenor-bucket column (series key needs it per ADR-13) — only on evidence_pack.
- [ ] Architecture: `lib/actions/registry.ts` barrel imports action modules, so one package's compile error 500s other packages' pages → registry should import metadata fragments only.

## From P5-D (Market buyer + RFQ)
- [x] **Incident:** P5-D ran `rm -rf .next` during `pnpm build` retries, killing the live `next dev`; it restarted one itself outside the preview manager. Orchestrator stopped that process and restarted the managed preview (15 Sep); COMMON.md rule 11 now forbids touching `.next` or starting a dev server.
- [x] `playwright.config.ts`: webServer ran `pnpm ports 3000 && pnpm build && pnpm start` (binds 3000, polls 3100) → now `pnpm ports 3100 && pnpm build && pnpm start -p 3100` with `PORT` in env.
- [ ] **Possible P2 regression:** signing in as `lakeshore-buyer@lakeshore.example` in the live UI shows `auth.genericError` although `POST /api/auth/sign-in/email` returns 200 — check `lib/actions/auth/sign-in.ts` / its guard (P2). Orchestrator check 15 Sep: all 25 audit chains intact (519 events, 0 breaks), 10 `auth.sign_in` ok rows, no failed/locked rows — likely the attempts hit the crashed/restarting dev server. Verify in wave 3's auth + full-lifecycle journeys.
- [ ] NDA: `market.listing.buyer_nda_accepted_at` (P1 0007) vs `market.buyer_nda_acceptance` (P5-D 0501) — reconcile; P5-E reads `core.document kind='buyer_nda'` → three representations of one fact.
- [ ] `browse.ts`/`rfq.ts` duplicate `acceptQuoteAndMatch`/`createMatch` pending E's `createMatch` → switch to `lib/actions/transfers/core/*`.
- [ ] `e2e/journeys/rfq.spec.ts` checks seeded exhibits per state rather than driving create → deadline → reveal → accept live → P6 full-lifecycle must drive it.
- [ ] Brief/ownership overlap: D reports owning "matches/settlements views"; nobody built `/market/{settlements,invoices,evidence/[packId]}` (see P5-E section) → wave-3 gap.

## From P5-B (Desk)
- [ ] **Desk duplicates of transfers operations** — `lib/actions/desk/{matching,consents,executions}.ts` implement match/consent/execution against the DB (E's core didn't exist when B built them). E's `lib/actions/transfers/core/*` now exists → desk must call `createMatch`/`sendConsentRequest`/`recordProviderResponse`/`recordExecution` and delete its own. `fundOnConsent` (ADR-04) lives in E; desk's `recordConsentResponseAction` stops at "accepted, pending funding". (walkthrough blocker)
- [ ] **Migration ledger surgery:** B deleted `ops.schema_migration` rows for its own already-applied 0300/0301 and re-applied edited files. Dev-only, but wave 3 must prove every migration applies from scratch (`pnpm db:reset` on a clean DB / the test template DB) — P6's reset covers it.
- [ ] `lib/routes.ts` (P0): add `desk.providers: '/desk/providers'`; replace B's literal in `lib/nav/desk.ts` and its `revalidatePath`.
- [ ] `domain/audit/actions.ts` (P3e): add B's ~35 `desk.*` actions (list in B's report §3.2) — together with E's slice transitions and P5-A/C/F/G/H/I/J additions; the perimeter sweep needs them.
- [ ] `desk.deal.baseline_before_engagement` CHECK (P1) requires a baseline on `closed_lost` (enum order) while `domain/desk-fee.canAdvance` allows `qualified → closed_lost` without one → decide (corpus PRD §3: a lost deal before engagement has no baseline) — likely fix the CHECK to exclude `closed_lost`.
- [ ] ownership: B added DDL (0300/0301/0303) but has no `tests/db/**` carve-out → wave 3 adds `tests/db/desk.test.ts`.
- [ ] `domain/fees.feeDesk` (P3c) duplicates `domain/desk-fee.deskFee` (P3f) → one re-exports the other.
- [ ] Leaked server check at the wave commit: a `next start -p 3100` (parent `… next build && next start -p 3100`) was up with no owner claiming it.

## From P5-C (Market seller) — 75/75 action tests, 963/963 repo tests, build green, its journey 8/8 en+tr under a corrected config
- [x] **Incident: Postgres connections exhausted** (`max_connections=100`, 92 idle app_login/app_auth held by `next dev`): `lib/db/client.ts` kept pools in module scope, one per compiled route bundle. Pools now cached on `globalThis` (orchestrator, 15 Sep).
- [x] `playwright.config.ts`: `APP_ENV: 'test'` (mocks refused under NODE_ENV=production otherwise) and `BETTER_AUTH_URL: HOST` with HOST on `localhost` (Better Auth refused sign-in from 127.0.0.1:3100).
- [ ] P2 `e2e/journeys/auth.spec.ts:32` (and specs copying it): `getByLabel('Password', {exact:true})` no longer matches (required-field `*` in the label) → use `getByLabel(/^Password/)` or a test id.
- [ ] `domain/audit/actions.ts`: add C's actions — `listing.wizard.commitment`, `listing.create`, `listing.provenance.declare`, `attestation.probe_receipt`, `screen.distress_attestation`, `listing.wizard.precheck`, `listing.schedule.sign`, `listing.delivery_start.request`, `listing.withdraw`, `listing.ask.update`, `signature.sign`.
- [ ] ownership.json C += `app/[locale]/(customer)/market/page.tsx`, `market/_components/**`, `components/market/{listing-wizard,listing-timeline,corridor-preview,exits-panel,declaration-form,quote-form}.tsx`, `messages/*/{market-seller,market-common}.json`, `e2e/journeys/market-seller.spec.ts`; move `e2e/journeys/market-happy.spec.ts` to E; drop `messages/*/market.json`.
- [ ] P5-I `db/migrations/1000_admin_flags.sql` has a column named `key` → `lint:schema` fails (rename, e.g. `flag`).
- [ ] Data hygiene before P6's reset: Northwind stray 1-unit `intake` draft `46b85d82-eba4-4a1e-881c-18238be29d90` (reduces Azure PTU cap by 1), two withdrawn 1-unit listings and an extra `future_delivery_request_log` row from C's e2e — all wiped by `pnpm db:reset --scenario=walkthrough`.
- [ ] Not e2e-covered: withdraw from `matched` with buyer costs (`withdrawSlice`) → P6 exits journey.
- [ ] `pnpm db:seed --only <area>` appears to run every seed file → check `scripts/seed.ts` `--only` handling (P1).
- [ ] A stray `pnpm test:e2e -- <file>` ran all 78 journeys for a few seconds (file filter ignored by the pnpm arg passing) → document `pnpm exec playwright test <file>` in COMMON/WAVE2-COMMON.

## From P5-G (Provider portal) — 44/44 action tests, 963/963 repo tests; build and e2e not run (seed blocked, concurrent build)
- [x] **Seed pipeline blocked:** `db/seed/market-buyer.ts:170` decremented `units_available` by 5000 on every run; after a dozen full seeds by different packages the listing hit 0 and `listing_units_available_band` refused → every seed after market-buyer (transfers, index-area, provider, compliance, admin, report) stopped running. Orchestrator made it absolute (`units − Σ live slice units`), 15 Sep.
- [x] Connection exhaustion (same root cause as P5-C's incident): G terminated 92 idle backends to proceed; pools now on globalThis.
- [ ] `scripts/seed.ts` has **no `--only` flag** (WAVE2-COMMON and several reports assume one) → add it (P1/P0) or fix the docs.
- [ ] G's later seed exhibits (`seller02-consented`, the signed carve-out, stranding-forecast rows) and `e2e/journeys/provider.spec.ts` are unexercised against a live DB → wave 3 runs them.
- [ ] P5-B: apply a signed carve-out — set `market.carve_out_proposal.applied_at` and `market.instrument_rule.consent_status='standing'` (G pages the desk with `provider.carve_out.signed`).
- [ ] P5-J: `/provider/briefing` PDF export waits on `lib/report`/`generateReport()` (A hit the same gap).
- [ ] ownership.json G += `components/provider/**` (same `components/<area>/**` gap flagged by B, D, E) → add `components/<area>/**` to every area row.
- [x] Orchestrator re-ran the full seed after the fix: every seed file completes (reference → tenants → auth → compliance → register → desk → market-seller → market-buyer → transfers → provider → index-area → admin), exit 0.

## From P5-A (Register) — 45/45 action tests, 10/10 DB tests, 21 routes × 2 locales 200, journey 14/14 en+tr against dev (prod build blocked by P5-I)
- [x] `lib/db/client.ts`: `idle_timeout: 20` added to the pools (with the globalThis cache).
- [ ] P1 mirror `lib/db/schema/register.ts`: add 0201 columns `commitment.{economic_structure, instrument, region, data_class}` + table `register.commitment_reference` → `tests/db/schema-drift.test.ts` fails today (other packages' columns too → regenerate every mirror by introspection in wave 3).
- [ ] **P5-I `lib/actions/admin/users.ts:21`** exports a non-async value from a "use server" file → `next build` fails → blocks every production-build journey (A, C saw it).
- [ ] P5-G `messages/*/provider.json`: `provider.nav.{inbox,carveOuts,record,briefing}` missing → errors on every shell render.
- [ ] P5-J: `/r/[id]` + `/api/r/[id]/{pdf,csv,json}` do not exist; A's `generateReportAction` writes `report_run` itself with token `sha256(REPORT_TOKEN_PEPPER + token)` (`lib/queries/register/reports.ts#hashReportToken`) → J's verifier must match or A switches to J's `generateReport()`. Alerts: 0 `register.alert` rows until J's engine runs.
- [ ] `domain/audit/actions.ts`: add `REGISTER_AUDIT_ACTIONS` (from `lib/actions/register/registry.ts`) incl. `.request` rows.
- [ ] ownership A += `components/register/**`, `lib/jobs/register.ts`, `tests/db/register.test.ts`, `tests/actions/register/**`.
- [ ] Seed data: several seeded commitments lack an `ends_on` clause quote (e.g. Northwind Azure pay-as-you-go) → editing them in the demo is refused `clause_ref_required`; seed should carry the quote or mark unknown.
- [ ] Journey residue in `seller-05` (3 e2e commitments, 3 revoked report links, 6 connector refusals, 1 CSV load) → cleared by P6's reset.

## From P5-F (Index) — 73/73 action tests, 874/874 unit, test:db 304/305 (schema-drift only), all 17 routes × 2 locales 200, **index journey 10/10 en+tr on the production build**
- [x] `db/seed/market-buyer.ts:190` inserted the `venue_quote` reference without an id → a duplicate per seed run (6 identical rows). Stable id added; the 6 duplicates deleted from the dev DB (orchestrator, 15 Sep; the next seed re-creates exactly one).
- [ ] `lib/jobs/rfq.ts:78` (P5-D) writes `index.market_reference` directly as a non-index role → refused by the barrier and silently "deferred" → must call `insertMarketReference()` (`lib/index/reference.ts`).
- [ ] ownership: rename `lib/nav/index-area.ts` → `lib/nav/index_area.ts` (gen-barrels turns the filename into an identifier); F += `lib/index/**`, `components/index/**`.
- [ ] `lib/routes.ts`: add `index.seriesList: '/index/series'` (page exists, no nav entry).
- [ ] P1 mirror: `index.intake_decision` (0702).
- [ ] `domain/audit/actions.ts`: `INDEX_AUDIT_ACTIONS_REQUESTED` (`lib/actions/index/registry.ts:31`) + `index.access_denied`, `methodology.accept`, `methodology.reject`.
- [ ] `quarterly_review` is not an `ops.job_kind` → add (enum + migration) or schedule under an existing kind (P5-I runner).
- [ ] P5-A data: one `observed_bilateral` Azure PTU row at 6450.0 vs ~145 for the rest — a total entered as a per-unit rate (`register.record_observed_bilateral`) → validate unit/rate at the action and fix the seed row.
- [ ] **Walkthrough condition for Series A 5/5 (P6):** the Northwind→Lakeshore Azure PTU print must be `westeurope`/`D2`, its listing `expires_on` 180–365 days after settlement (`inTenorBucket`), and land within 30 days of the seeded A prints (epoch −20…−5 d).
- [ ] Journey residue: Series A drafts per run, 8 methodology proposals and 7 minuted decisions → P6's reset.
- [ ] Public `/series/[id]`: F edited `proxy.ts` to put `series/` under the locale matcher (debt #17) — verify at the wave commit.

## From P5-H (Compliance) — 48 action tests (repo 1011/1011), production build green, 15 pages live with seeded data, 4 live bugs fixed
- [ ] **E2E sign-in failure across every journey** (H's run: first test of each spec timed out at ~30s incl. P2's bare sign-in). P5-F's index journey later passed 10/10 and P5-C passed 8/8 once `APP_ENV`/`BETTER_AUTH_URL` were set, so H's run likely predates that config fix — **wave 3's gate runner must confirm `auth.spec.ts` passes on the production build before anything else**.
- [ ] Late-created tables miss the one-time grant/RLS loops in 0012/0013 (H hit it with `compliance.appeal`, fixed in its own 0901) → wave 3 perimeter test: every table in the nine schemas has the expected grants + FORCE RLS where it has `tenant_id` (catch the same for 02xx–11xx tables).
- [ ] TM rules: only TM1 (structuring) and TM7 (red-rejection link) implemented; TM4/5/6/8/9 need mock fields no adapter exposes (TM2/TM10 gated by brief) → record as debt with triggers, or extend P4a mocks.
- [ ] `lib/jobs/runner.ts` (P5-I) must register `lib/jobs/compliance.ts`'s 7 jobs (+ B's `lib/jobs/desk.ts`, E's `TRANSFER_JOBS`, F's `lib/jobs/index.ts`, A's `lib/jobs/register.ts`, J's alerts/digest).
- [ ] `domain/audit/actions.ts`: H's ~20 `compliance.*` actions.
- [ ] ownership H += `components/compliance/**`; `tests/db/compliance.test.ts` for 0900/0901.
- [ ] `domain/enums.ts` JOB_KIND widened by H (monthly_full_screen, tm_rules, concentration, halt_notices, screen_review_sla) matching 0900 — keep the enum parity test green.
- [ ] `db/seed/admin.ts` (P5-I) has an eslint error.

## From P5-I (Admin, jobs runner, clock, mocks panel, regulator) — repo 1028/1028 unit, test:db 314/315 (schema-drift), 11 pages live incl. suspend/restore and flag round-trips; e2e not run
- [x] `lib/actions/admin/users.ts` "use server" re-export (the build blocker A and C hit) — fixed by I.
- [ ] **Job registry covers 16 of 25 kinds**: `lib/jobs/registry.ts` wires audit, desk, index, register, rfq, transfers; **not** `lib/jobs/compliance.ts` (7 jobs, landed after I built), nor J's `alerts`/`digest` → register them (and `quarterly_review` per F) so `pnpm clock advance` runs every due job in the ADR-17 order.
- [ ] Seed: I saw `db/seed/provider.ts` refuse `price_outside_corridor` mid-pipeline; the orchestrator's later full seed passed → re-run the full seed at the wave commit and confirm.
- [ ] `/admin/orgs/[id]` suspend uses new `core.tenant.admin_suspended_{at,by,reason}` (1001), deliberately separate from CB4 `ops.halt` (whose restore needs four-eyes) → confirm with ADR-09/08 §11 in review; add the P1 mirror columns.
- [ ] `domain/audit/actions.ts`: `admin.orgs.{suspend,restore}`, `admin.users.set_status`, `admin.instruments.mode_changed`, `admin.flags.set`, `admin.clock.{advance,reset,set}`, `admin.jobs.run_now`, `admin.access_denied`, `regulator.access_denied`.
- [ ] ownership I += `scripts/clock.ts`, `components/admin/**`, `lib/queries/dashboard/**`, `lib/jobs/{audit,registry}.ts`, `tests/unit/jobs/**`.
- [ ] `e2e/journeys/admin.spec.ts` unexecuted → wave 3.
- [ ] I noted it may have missed raw-number spots and `revalidatePath` calls → reviewer / perimeter sweep (bare digits outside `<Figure>` in the DOM; stale page after a mutation).
- [ ] `lib/report/model.ts` (P5-J) has a `lint:fmt` finding (J still running).

## From P5-J (Report, alerts, digest, mail, /method) — repo 1141/1141 unit, golden 6/6 ×2 + report golden 14/14 ×2 (en_US, tr_TR), build green, **report journey 12/12 en+tr on the production build**, /r links + PDF/CSV/JSON 200, revoked/expired 404
- [ ] P5-A: `lib/actions/register/reports.ts:26` and `db/seed/register.ts:502-504` must call J's `generateReport()` and use `lib/report/token.ts` (today A's rows render headline-only with a legacy note).
- [ ] P4a `adapters/mock/reference.ts:113,121`: `RateLimiter.take` throws in the Next runtime (`refilled_at` arrives as text, `normaliseZ` rejects) — J falls back to SQL and logs `report.rate_limiter_adapter_failed`. Also call `installMailBundles()` in `adapters/index.ts` build so every package's mail renders real bodies, not placeholders.
- [ ] P0 `next.config.ts`: `X-Robots-Tag: noindex` header for `/r/:path*` (API routes send it; the page only has the meta tag).
- [ ] P0 `package.json` `test:golden`: include `tests/golden/report/*.test.ts` (run twice, second under `LC_ALL=tr_TR.UTF-8`).
- [ ] PDF display face: needs a static Newsreader TTF (Plex Sans substituted) → P0 vendors the font.
- [ ] **Founder input:** block 6 label per 16 §6.3 is "List-price benchmark, not a market index" — "benchmark" hits deny group G outside index/desk. J shipped "List-price comparison…". An allowlist row citing 16 §6.3 would restore the corpus wording.
- [ ] `lib/jobs/registry.ts`: `alerts: runAlerts`, `digest: runDigest`.
- [ ] `domain/audit/actions.ts`: `digest.send`. `domain/clock` Timezone lacks `America/Chicago`/`America/Los_Angeles` → buyer-01/04, seller-01/04 and the design partner fall back to UTC (the digest body says so) → add the zones.
- [ ] ownership J += `lib/documents/**`, `components/report/**`, `tests/unit/report/**`, `messages/*/alerts.json`.
- [ ] J's scratch outputs under the old session scratchpad `p5j/` — not needed.

## Wave 3 — orchestrator notes
- [x] `scripts/db-reset.ts` ignored `--scenario`/`--only` (fixer S finding, major for P6) → now passes them through like `pnpm db:seed` (orchestrator, 15 Sep, before P6).
- [ ] `db/migrations/0800_provider_carveout.sql:60`: `market.carve_out_proposal` grants app_tenant INSERT/UPDATE with no tenant_id and no RLS → any customer session can write proposals at the DB level (authorisation only in TS). Security minor → gate loop / G.
- [ ] `lib/queries/auth/outbox.ts:24` (P2): `enqueueOutbox` bypasses the mailer → auth mails never render their mail.json body → call `adapters().mailer.send`.
- [ ] `lib/report/digest-plan.ts:7` (J): local `SUPPORTED_TZ` lacks the two new US zones → import `TIMEZONES` from domain/clock.
- [ ] `lib/jobs/rfq.ts runModeEvaluationJob` (D): needs `ON CONFLICT (instrument_rule_id, as_of) DO UPDATE` to be re-runnable by the clock.
- [ ] 0017 default privileges give app_regulator/app_staff SELECT on future views in those schemas → a staff-hidden view must REVOKE explicitly (note for later DDL).
- [x] **P6 reset blocker (fixer T finding):** `db/seed/compliance.ts` sanctions-hit halt used global scope `settlement_run` → on a fresh DB the transfers seed stopped at `halt_open`. Now scope `seller` + scope_ref; the live row updated (orchestrator, 15 Sep).
- [ ] **Cross-tenant read perimeter (fixer T finding, major security):** app_tenant holds SELECT (0012 schema-wide grants on core/register/desk/market/compliance + ledger/ops) on tables with RLS off and no tenant_id — fee_invoice, payment_event, fee_waiver, ledger journal_entry/journal_line, ops reconciliation_run/four_eyes_action/halt/internal_alert/job/job_run, core.waitlist_entry (emails), compliance tm_alert/tm_tuning_log/concentration_snapshot, desk deal_stage_event/provider_contact, state-event tables, register alert_delivery/report_access, market carve_out_proposal … → dedicated security agent launched 15 Sep (migration 0020 + perimeter DB test).
- [ ] `tests/helpers/global-setup.ts:44–56` drops all clones and the template on every test:db run → parallel DB test runs kill each other → run test:db serially (gate runner) or give each run its own template name.
- [ ] D: `MarketBuyerRefusalCode` should accept core codes (`| (string & {})`) and fall back to `corpusRule(code)` in sealed-quotes.tsx:88 and browse/bid-button.tsx:62 (rule renders '' for `buyer_concentration`).
- [ ] P0: `routes.market.evidenceJson(packId)` (T composed the path by hand).

## Wave 3 — security fixer (SEC) results and what is still open
- [x] 0020 decisions verified against pg_catalog (live + fresh migrate); **0021** adds: app_tenant loses INSERT/UPDATE/DELETE on `core.tenant` (**proven privilege escalation**: a customer session could `UPDATE core.tenant SET org_type='regulator_readonly'` and the session role follows org_type), RESTRICTIVE `core.document` policies for app_index/staff scope, and more. `tests/db/tenant-read-perimeter.test.ts` 32/32 (two-world scan, pg_catalog enumeration, self-check).
- [ ] **BLOCKS GATE — `tests/db/invariants.test.ts:169-170`** (P1): accept the 0020 classes — pass when the table has any of `tenant_rw, party_rw, party_r, tenant_r, chain_rw, provider_rw`, or app_tenant holds no privilege on it.
- [ ] **MAJOR SECURITY — write side not fixed:** tenant_id tables give app_tenant INSERT/UPDATE/DELETE under all-command policies, so a customer can write fields only staff/brokers may: `compliance.kyb_check` (its apply_kyb_tier trigger runs as the invoker → self-approved KYB tier), `compliance.trusted_payout_account`, `compliance.screen_review`, `core.subscription`, `core.staff_tag`, `core.acknowledgement`, `desk.deal`, `desk.lead`; two-sided rows `market.settlement`, `match`, `fee_assessment`, `evidence_pack`, `slice`. Needs a per-table audit of tenant write paths → split policies per command (SELECT vs INSERT/UPDATE/DELETE), column-level UPDATE grants where a tenant legitimately writes, and a write-side perimeter test.
- [ ] **MAJOR — TypeScript reads around the perimeter:** `lib/queries/market-buyer/matches.ts:215-221 getMatch` (via `asMarketReader` = app_staff) returns both parties' fee invoices on `/market/matches/[id]`; `lib/queries/transfers/slice.ts:258-263 settlementView` shows seller and buyer fees to either party.
- [ ] Minor: app_index reads every `core.tenant` column (needs id, display_name, org_type, kyb_tier only); app_staff reads `index.*` documents via `core.document staff_r`; `evidenceView` joins tables app_index can't read; `market.assert_authority_on_register()` SELECT * as invoker makes `provider_i` dead; app_auth lacks USAGE on ops (ops.now()); app_index insert grants without policies on audit_event/idempotency_key; **`0304_desk_provider_record_comment.sql` is recorded as applied but missing from db/migrations**; app_regulator `register.v_*` differs live vs fresh (0014 re-applied on live).

## Wave 4 — write-side security fixer results (17 Sep) and what it left open
- [x] `0023_tenant_write_perimeter.sql`: no app_tenant policy is FOR ALL; per-command policies with WITH CHECK on core.current_tenant(); no tenant DELETE; column-level grants on mixed relations; decisions in `ops.apply_tenant_write_perimeter()` re-run by a trigger on `ops.schema_migration` so later migrations (0501, 0800/0801, 0901) can't re-grant. Fresh migrate and live DB produce identical privileges. Fee visibility fixed (`tests/db/fee-visibility.test.ts` 7/7). Rerouted: `lib/actions/market-seller/wizard.ts` (corridor/screen/sanction/screen_review as staff after the seller's computation) and three others. Walked 8+ tenant write paths over HTTP as seeded users.
- [ ] **Gate (tests asserting the old defect):** `tests/db/compliance.test.ts:170` should expect app_tenant `['SELECT']` on `compliance.appeal`; `tests/db/provider-read-path.test.ts:165-171` should accept 42501 or count 0 for a provider's `UPDATE market.listing SET ask`.
- [ ] **MAJOR security — `market.attestation_poll`:** a seller session can insert an `ok` poll that the `g_attested`/`g_listed` guards trust. Moving the write to staff needs `transition.ts` restructured (the re-poll runs inside the tenant transaction holding FOR UPDATE on the listing; a separate staff session would block on the FK check).
- [ ] **MAJOR security — second-person verification only in TS:** `register.commitment.data_quality='verified'` then feeds `record_observed_bilateral` (SECURITY DEFINER → `index.market_reference`). Add a DB trigger: `verified_by = core.current_user()` and ≠ the last saver.
- [ ] **MAJOR bug:** `lib/actions/onboarding/providers.ts` inserts `register.provider_account` as staff; app_staff has no INSERT → 42501. Run it as the tenant.
- [ ] **MAJOR seed:** `core.tenant.registered_address` seeded as a JSON *string* for 19 customers → `->>'line1'` null → onboarding KYB submit refuses `profile_incomplete` for every seeded customer.
- [ ] Minor security: register engine outputs (forecast, spread, lease verdict, alert) written by jobs as the tenant → a tenant can insert its own (desk baselines point at forecast rows); tenant can update `register.provider_account.secret_name`; `ops.audit_chain_head` chain_u lets a tenant move its own chain head.
- [ ] Minor UI: `/provider/carve-outs` empty optional selects and the unchecked `evidencePackAsConsentRecord` checkbox fail validation; `cancelRfq` has no UI.
