# The database, by schema

**Owner:** P1 (schema, migrations, RLS, grants, seed framework).
**Truth:** `db/migrations/00xx_*.sql`. The hand-written SQL is the schema; `lib/db/schema/*.ts`
is a typed mirror of it for reads and writes, and `tests/db/schema-drift.test.ts` fails if the
two diverge. drizzle-kit is configured for `check` and `introspect` only — nothing in this
repository can rewrite the database from TypeScript (`drizzle.config.ts` says so at the top).

**Corpus basis:** 05 §2.3.3 / §2.4–§6 · 16 §7 / §8 / §10 / §11 · 20 §2–§12 · 19 §2–§6 ·
08 §2–§3 / §6 / §11 · 04 §8.2–§8.5 · 03 §4–§5 · 06-v2 §1, read through
`docs/design/panel/integrity.md` §1 and the plan's invariants and ADRs.

---

## How to read this

Three conventions run through every table:

- **Money is `numeric(20,6)` with a sibling `*_currency char(3)`; a rate is `numeric(20,10)`
  and signed** (a seller may pay to get out — 20 §5). `lib/db/numeric.ts` turns both into
  `Decimal` at the Drizzle boundary so no float ever exists. `pnpm lint:schema` fails on a
  money column with no currency beside it.
- **Every business timestamp is `timestamptz` defaulting to `ops.now()`, never `now()`.**
  `ops.now()` reads `ops.clock_override` first, then the transaction-local `app.now` that
  `withSession` sets, then wall time — so `pnpm clock advance` moves SQL and TypeScript
  together (ADR-17). `tests/db/invariants.test.ts` asserts there is no `now()` default on a
  business column; the two exceptions are `ops.schema_migration.applied_at` and
  `ops.clock_override.set_at`, which are infrastructure clocks.
- **Ids are `uuid DEFAULT gen_random_uuid()`.** Seeded rows use uuid v5 from a stable name
  (`db/seed/ids.ts`), so a bookmarked URL survives a re-seed.

---

## Migrations

| File | What it lays down |
|---|---|
| `0001_extensions_schemas.sql` | `btree_gist`, `pgcrypto`; the nine schemas; `ops.clock_override` + its dev-only trigger; `ops.now()`, `ops.today()`, `ops.add_business_days()`; `core.current_tenant/current_user/current_role/current_org_type/current_env`, `core.zero_uuid()` |
| `0002_auth.sql` | Better Auth 1.7.4 tables, uuid ids, our extra columns, the ADR-09 membership trigger |
| `0003_enums.sql` | Every enum, **generated from `domain/enums.ts`** |
| `0004_core.sql` | Tenancy, roles catalogue, waitlist, subscriptions, acknowledgements, documents, staff tags |
| `0005_register.sql` | Layer 0 |
| `0006_desk.sql` | Layer 1 |
| `0007_market.sql` | Layer 2·1, both transition matrices, the guards, `market.print()` |
| `0008_index.sql` | Layer 3 and its governance |
| `0009_compliance.sql` | KYB, sanctions, provenance, TM, the ladder, payout accounts |
| `0010_ledger.sql` | Double entry + `ops.reconciliation_run` |
| `0011_ops.sql` | The audit chain, halts, four-eyes, outbox, idempotency, jobs |
| `0012_grants.sql` | The barrier as a grant; append-only as a REVOKE |
| `0013_rls.sql` | `ENABLE` + `FORCE` and the policy set on every tenant table |
| `0014_views_rules.sql` | Seven materialised views, their tenant wrappers, `ops.refresh_all()`, and the schema-level rule seeds |
| `0022_staff_auth_writes.sql` | The four `auth.*` writes ADR-11's `createTenant()` and the settings actions perform as `app_staff` |

`pnpm db:migrate` applies `db/roles.sql` first (as the superuser, idempotently) and then every
file not yet recorded in `ops.schema_migration(filename, sha256, applied_at)`. A file whose
sha256 changed after it was applied is an error, not a re-run.

---

## `auth` — Better Auth 1.7.4 (0002)

`user · session · account · verification · organization · member · invitation`.

Column names are Better Auth's documented fields in snake_case; the Drizzle adapter maps
camelCase → snake_case (`casing: 'snake_case'` in `lib/db/client.ts`). `lib/db/schema/auth.ts`
exports `authTables`, the map P2 hands to the adapter.

| Field (JS) | Column | Note |
|---|---|---|
| `emailVerified` | `email_verified` | |
| `activeOrganizationId` | `active_organization_id` | **the RLS tenant** (ADR-08) |
| `impersonatedBy` | `impersonated_by` | admin plugin; refused for index orgs in TS (GOV3) |
| `accessToken` / `refreshToken` / `idToken` | same, snake_case | Better Auth's columns. Always NULL: the app ships email+password only. Exempted in `lint:schema` with that reason. |

Our additions: `user.status ('waitlisted','active','suspended')`, `user.locale ('en','tr')`,
`member.role text` (the canonical role slug — never translated).

**Trigger `member_barrier_exclusivity`** — ADR-09/GOV3: a user may not be a member of both the
`te_staff` org and the `benchmark_admin` org. Better Auth's `beforeAddMember` hook refuses it
politely; this makes it impossible, including from the seed and from psql.

**Trigger `organization_requires_tenant`** (deferred, on `auth.organization`) — ADR-11: an
organization without a `core.tenant` row would be an org outside every RLS boundary.

---

## `core` — tenancy (0004)

| Table | The rule it carries | Source |
|---|---|---|
| `tenant` | `id` **is** `auth.organization.id`. `CHECK tenant_tier_is_for_customers` — only customers climb KYB tiers. Partial unique indexes: exactly one `te_staff` org and one `benchmark_admin` org. | integrity.md §1.2, §5 choice 19; ADR-09 |
| `org_role` | The role catalogue, seeded in 0014; `lib/auth/roles.ts` is the TypeScript mirror | ADR-09 |
| `waitlist_entry` | Open signup lands here, not in an org; `CHECK waitlist_one_outcome` | founder decision |
| `subscription` | `CHECK subscription_never_below_floor` (`platform_fee >= core.tier_floor(tier) OR design_partner`); trigger `subscription_design_partner_cap` ≤ 6 | 06-v2 §1; integrity.md §5 choice 23 |
| `subscription_tier_spec` | The tier numbers as data (0014): scan 0 · team 1,500 · business 3,500 + 12 bps · enterprise 8,500 + 8 bps, min 150,000/yr | 06-v2 §1 |
| `trading_prohibition_record` | Every staff and index member signs; middleware refuses a session older than 365 days | GOV4 |
| `acknowledgement` | Versioned; `g_matched` reads `mirror_intermediation_ban` | ADR-15, ADR-04 |
| `document` | **Every** evidence reference in the system is an FK to here; `CHECK document_sha256_is_hex`. Append-only. | integrity.md §4.2 |
| `staff_tag` | `revenue_owner:{desk,settlement,index}` for the halt-restore rule | integrity.md §5 choice 21 |

---

## `register` — Layer 0 (0005)

| Table | The rule it carries | Source |
|---|---|---|
| `provider_account` | **`CHECK read_only_scopes`** — a connector that can write, administer or bill is refused at the door. `secret_name` is a POINTER into the mock secret store; there is no key column anywhere. | Invariant 1, 16; 16 §10.3 |
| `connector_refusal` | A pasted inference key is recorded here as a PREFIX (`CHECK refusal_prefix_is_short`), the value discarded | 08 §2.2 |
| `ingest_run` | Checks 1–10 in `validation_report`; `recon_delta_pct` decides pass/warn/block | 16 §7; Invariant 22 |
| `commitment` | PRD ∪ 16 §4.4. `CHECK commitment_term`, `commitment_lock_consistent`, `commitment_rate_triplet` (ADR-14's `committed_rate/_unit/_currency` move together), `commitment_verified_has_verifier`. Trigger `commitment_revision_snapshot` versions every UPDATE. | PRD §2.3.3; 16 §4.4; ADR-14 |
| `commitment_step_change` | strand-v0 input (the +40% step) | PRD §2.3.3 |
| `usage_line` | `UNIQUE usage_line_idem (tenant, source, line, statement_version, class)` — the whole of Invariant 22's idempotency. `tokenizer_delta_pct` GENERATED. View `usage_line_current` reports MAX(statement_version). Append-only. | 16 §7 |
| `price_point` | **`EXCLUDE price_point_no_overlap`** over every key column + `coalesce(tenant_id, zero)` + validity. `CHECK price_point_non_negative`. | 05 §2.6; 20 §5 |
| `instrument_list_rate` | `EXCLUDE instrument_list_rate_no_overlap`; `rate_basis='derived'` marks a converted or median rate | 20 §5 |
| `model_grade_map` | The static grade map (the 2·2 hook) | 16 §6.1 |
| `stranding_forecast` | Immutable rows, because `desk.deal.baseline_forecast_id` must point at one that cannot move. `CHECK forecast_seed_unless_v0`. | PRD §2.3.3; integrity.md §5 choice 16 |
| `commitment_spread` | `CHECK spread_provision_iff_fee` — `provision_relevant_usd` is NULL exactly when the termination fee is. `dollar_headline_suppressed` GENERATED from `posted_modelled_share > 0.80`. | Invariant 18; PRD §2.6 |
| `lease_assessment` + `lease_assessment_reviewed` | The view IS the 59(b)(iv) export: reviewed rows only | Invariant 18 |
| `report_run` / `report_access` | 14-day `expires_at`, `revoked_at`, `url_token_sha256`, `report_lang` | 16 §7–§8, §10.8 |
| `alert` | **`UNIQUE alert_dedupe (tenant, coalesce(commitment), type, bucket)`** | Invariant 21 |
| `alert_rule` | Cooldowns and buckets as data, seeded in 0014 (incl. the Azure `cliff-90/30/7` buckets) | PRD §2.8; integrity.md §5 choice 7 |
| `panel_aggregate` | `CHECK panel_aggregate_k_anon` — ≥5 tenants and ≤30% share, or the row cannot exist | 19 §4 rung 1 |
| `fx_rate` | `UNIQUE (base, quote, rate_date)`; the currencies are the pair, which is why `rate` is exempted in `lint:schema` | 03 §4 |

---

## `desk` — Layer 1 (0006)

| Table | The rule it carries | Source |
|---|---|---|
| `deal` | **`CHECK baseline_before_engagement`** — nothing from `engaged` onward without a signed, documented, forecast-backed baseline (the enum's declaration order gives `<` its meaning). `CHECK deal_fee_rate_band` 0.05–0.25. | Invariant 19; 03 §5 |
| `deal_stage_event` | Trigger `deal_stage_forward_only`: stages move forward, except `closed_lost`. Append-only. | 05 §3 |
| `recovery_event` | `CHECK recovery_evidence_uri_present` — a recovery without evidence is an assertion | Invariant 19 |
| `playbook_step` | The runbook (c) order as rows, not a hard-coded list | runbook (c) |
| `azure_exchange_budget` | `CHECK azure_budget_within_cap` — $50,000 rolling 12 months | runbook (c) step 3 |
| `provider_contact` | `CHECK provider_contact_strength` 1–5 | PRD |
| `fee_invoice` | `blocked` GENERATED from `recompute_delta_pct > 1.0`; `CHECK desk_fee_invoice_not_issued_while_blocked` | Invariant 19 |

---

## `market` — Layer 2·1 (0007)

### The two state machines (ADR-01)

`domain/lifecycle/transitions.ts` is the single source; `market.listing_transition` and
`market.slice_transition` are its seed, and `tests/db/transitions.test.ts` asserts row-for-row
parity against `domain/lifecycle/matrix.json`. Guard names are the domain's.

- **listing** `intake → attested → kyb_cleared → consent_precheck → listed`, exits
  `rejected | withdrawn | expired`.
- **slice** `matched → consent_requested → consented → executed → settled → printed`, exits
  `withdrawn | expired | refused | failed_execution → refunded`.

Trigger `listing_transition` / `slice_transition` (BEFORE UPDATE OF state) looks the move up in
the matrix, runs the named guard, stamps `<state>_at := ops.now()`, and writes a
`listing_state_event` / `slice_state_event` row with the guard results. **"No exit after
executed" is true by omission**: the matrix simply has no exit row from `executed`, `settled`
or `printed`, and the trigger raises `no_exit_after_executed` if anyone tries.

Every refusal carries a reason code in the error DETAIL (`attestation_stale`, `kyb_failed`,
`corridor_empty`, `stolen_inventory_red`, `authority_unknown`, `provenance_missing`,
`term_too_short`, `no_exit_after_executed`, `over_reserved`, `mode_one_slice_only`,
`price_outside_corridor`, `halt_open`, `recon_break_open`, …) so the UI can render REF with
the corpus rule beside it.

### Tables

| Table | The rule it carries | Source |
|---|---|---|
| `instrument_rule` | The three enums, never a bare "phase". `EXCLUDE instrument_rule_no_overlap`; `CHECK instrument_rule_standardised_is_posted` (the 2·2 hook). | 19 §2; plan |
| `consent_authority` | `channel_established_independently` is NOT NULL, because a channel we did not establish is not a channel | 19 §5 |
| `listing` | `CHECK listing_try_book` and `listing_book_matches_pair` (Invariant 7), `listing_delivery_is_immediate` (Invariant 4, structural), `listing_desk_never_principal` (Invariant 10), `listing_ask_only_when_posted`, `listing_divisible_not_desk`, `listing_units_available_band`. `provider_billing_to_buyer` GENERATED from the economic structure. Triggers `listing_party_is_customer` (staff cannot trade) and `listing_commitment_listable` (promotional credits never listable, refused-in-writing classes never listable). | 20 §2; 05 §6; Invariants 4, 7, 10; R2 |
| `attestation_poll` | Freshness is 24 hours, read by three guards | 08 §2.5 |
| `slice` | `CHECK slice_consent_before_execution`, `slice_execution_before_settlement` (Invariant 3), `slice_delivery_is_immediate`. Trigger `slice_capacity`: Mode 1 = one slice per indivisible listing, `SUM(reserved) ≤ listing.units`, and the listing may not exceed the attested remaining units. Trigger `slice_units_available` keeps `listing.units_available` true. | ADR-01; 08 §2.3 |
| `match` | `is_print` GENERATED as `NOT ubo_overlap` (Invariant 10). Trigger `match_price_within_corridor` — the corridor is on the listing, so a CHECK cannot see it. `buyer_documented_costs` funds the withdrawn-after-match exit. | 20 §5; ADR-18 |
| `rfq` / `future_delivery_request_log` | There is no delivery-date column anywhere; a future-dated request is logged as a tripwire | Invariant 4; 20 §10 |
| `quote` + view `quote_revealed` | Trigger `quote_validity_from_reveal`: `valid_until = rfq.deadline_at + 48h`, and a quote submitted after the deadline is refused. The buyer's page reads the view, never the table. | ADR-12; 20 §4 |
| `consent_request` | `days_to_consent` GENERATED (epoch difference, not `::date`, so it is immutable) | 19 §5 |
| `consent_instrument` | Trigger `consent_instrument_authority`: the signer must be ACTIVE and verified on the register at receipt. Verbal comfort is not consent. | 19 §5 |
| `execution_confirmation` | `CHECK execution_three_operations` — provisioned AND re-attributed AND netted | 20 §3 |
| `settlement` | `CHECK settlement_payout_within_28_days`, `settlement_payout_never_netted` (`payout_amount = abs(transfer_amount)`), `settlement_payout_after_hold`. Trigger `settlement_payout_allowed` refuses a payout while a halt covers it or a reconciliation break blocks either counterparty. | Invariant 2; 03 §5; 20 §6; Invariant 22 |
| `payment_event` | `UNIQUE idempotency_key` | Invariant 23 |
| `fee_schedule` | `EXCLUDE fee_schedule_no_overlap` on `(code, validity)`. Seeded in 0014: desk 10/0 · rfq 8/0 · posted 8/2 guarantee-required · provider share cap 0.50 · the withdrawn-after-match flat cost (`[EST]`) · two `notional_take` 2·2 hooks. | 20 §6; ADR-18 |
| `fee_assessment` | `CHECK fee_provider_share_cap` (≤ half the seller fee). Trigger `fee_assessment_rules`: a buyer fee only where the buyer guarantee is, a provider share only at native depth. | 20 §6; 19 §4 rung 5 |
| `fee_waiver` | Trigger `fee_waiver_cap`: at most three `launch_first_three` waivers, ever | 20 §6 |
| `evidence_pack` | `complete` GENERATED from the presence of all ten items plus the broker-not-principal attestation and the pack hash — "the pack is complete" is a fact about rows, not a flag | 20 §9 |
| `seller_probe_receipt` | Weak-attestation instruments: the seller uploads a signed rate-limit probe. The app never sees a key. | 08 §2.5 |
| `mode_evaluation` / `sla_breach` | The mode triggers and the SLA clocks as rows | 20 §4, §11 |

### `market.print(slice_id)` — ADR-03

`SECURITY DEFINER`, `EXECUTE` granted to `app_index` and `app_staff` only (revoked from
PUBLIC). It verifies `evidence_pack.complete`, refuses `desk_principal`, and inserts the
`index.market_reference` row with both refs, the pair key (sha256 of the sorted org ids) and
`is_print`. It is the one door through the barrier; P5-E extends it with the `print.enter` and
`barrier_read` audit rows.

---

## `index` — Layer 3, behind the barrier (0008)

| Table | The rule it carries | Source |
|---|---|---|
| `market_reference` | `CHECK market_reference_non_negative_unless_print` — posted/modelled/panel rates are ≥ 0; a **print may be negative**, because a seller paying to get out is a real price. `CHECK market_reference_desk_brokered_evidence` — consent ref AND countersignature AND evidence pack AND `desk_principal=false` AND `is_print`. `EXCLUDE market_reference_no_overlap` **only** for posted/modelled/panel: prints legitimately overlap. `rank` GENERATED: 1 venue_print · 2 desk_brokered · 3 panel/observed · 4 venue_quote · 5 posted/modelled. | ADR-13; Invariant 11; 16 §7; 20 §5 |
| `series` | `code TE.<instrument>.<region>.<data_class>.<tenor>`; the 2·1 key is `(instrument, region, data_class, tenor_bucket)` | 20 §9; integrity.md §5 choice 22 |
| `series_point` + view `published_series_point` | **`CHECK series_point_threshold`**: `flagged OR (n_tx ≥ 5 AND n_pairs ≥ 3 AND max_pair_share ≤ 0.40 AND max_contributor_share ≤ 0.30)`. `CHECK series_point_one_revision`, `series_point_revision_window` (≤48h, before lock), `series_point_flag_has_reason`. Trigger `series_point_three_flagged_days` suspends the series. The public view carries no party field. | Invariant 20; 04 §8.4 |
| `series_point_input` | The 5-year P18 trail of every input and every exclusion | 04 §8 |
| `methodology` | The signed parameter object; seeded as `ref-v0` in 0014 (dTok weights, R_out 5/5/4/3, ρ 4.0, thresholds 5/3/0.40/0.30, outlier band 0.30 `[EST]`, 48h revision, 60-day consultation) | 16 §6; 20 §5 |
| `oversight_member` / `oversight_decision` | Trigger `oversight_decision_composition` (ADR-16/GOV2): a majority independent, ≥1 with no venue volume interest, provider seats under half. A decision taken by an unconstituted committee is not a decision. | 04 §8.3; 19 §4 rung 4 |
| `entity_record` | GOV1: `index.assert_publishable()` refuses the **first unflagged** point of any series until the administrator is a registered entity with an incorporation date and an independent chair. A flagged assessment may still publish. | 04 §8.2 |
| `contributor` / `coi_register` / `barrier_test_log` / `revision` / `licence` | The contributor code, declared interests, the annual barrier test, the restatement feed, the licence tiers (1,400/mo/seat · 45k/yr · 180k/yr · 420k/yr + $0.035 per contract) | 04 §8.4–§8.5 |

---

## `compliance` (0009)

| Table | The rule it carries | Source |
|---|---|---|
| `kyb_check` | Trigger `kyb_check_apply_tier`: T2 requires a bank account in the applicant's **own name** and **own jurisdiction**, and a granted tier writes through to `core.tenant.kyb_tier` | 08 §2.1 |
| `kyb_ubo` | `name_hash` only — the UBO-overlap check at match is a set intersection and does not need the names. `screening_required` GENERATED at ≥25%. **No `share_pct >= 25` CHECK**: 25% is the threshold at which a UBO must be screened, not a rule about what may be recorded (plan, Tables/compliance — integrity.md §1.7 sketches it the other way and the plan wins). | 08 §2.1 |
| `sanctions_screen` | OFAC / EU / UK / UN / TR 6415 / TR 7262 / BIS as an array; nightly delta runs | 08 §2 |
| `provenance_declaration` | `manual_review` GENERATED from the three "any" answers; trigger `provenance_credit_broker` rejects the listing outright. `retain_until` = signed + 8 years. | 08 §2.3 |
| `tm_alert` / `tm_tuning_log` | `triage_due_at` = +2 business days by default | 08 §5 |
| `sanction_event` | `CHECK sanction_lift_needs_four_eyes` | 08 §3.4, §11 |
| `concentration_snapshot` | `breached` GENERATED; caps buyer 0.20 · amber seller 0.20 · contributor 0.30 · pair 0.40 · new seller 90 days | 08 §2 |
| `trusted_payout_account` | `first_settlement_hold_until` GENERATED = added + 24h (through `compliance.hold_24h`, an honestly-IMMUTABLE wrapper — see the note in 0009). Trigger `trusted_payout_account_change` demands a four-eyes id and opens a re-KYB event. `change_four_eyes_id` is nullable on the FIRST account and required on every change: integrity.md §1.7 writes it NOT NULL, which makes the first row impossible. | 08 §6 |
| `distress_attestation` / `screen_review` | The amber band: a signed attestation and a four-business-hour review, both read by `g_listed` | 08 §2.4; ADR-02 |

---

## `ledger` (0010)

`account · journal_entry · journal_line` + `ops.reconciliation_run`.

- `CHECK journal_line_debit_xor_credit` — a line is a debit or a credit, never both.
- Trigger `journal_line_currency` — one currency per entry, and the account's currency must match.
- **`CONSTRAINT TRIGGER journal_balanced … DEFERRABLE INITIALLY DEFERRED`** — an entry is
  written line by line and so is unbalanced in the middle of the transaction; it must balance
  at COMMIT. An immediate trigger would make correct code impossible, and no trigger would
  make an unbalanced ledger possible.
- `ops.reconciliation_run`: `CHECK recon_sev_two_over_a_cent`; a break over $0.01 blocks that
  counterparty's next settlement, which `market.settlement`'s payout trigger reads.

---

## `ops` (0011)

| Table | The rule it carries | Source |
|---|---|---|
| `audit_event` + `audit_chain_head` | ADR-05. The hash is computed in TypeScript (RFC 8785 canonical JSON); the DB guarantees **linkage**: trigger `audit_event_chain` takes `SELECT … FOR UPDATE` on the chain head and asserts `prev_hash = head.last_hash`, with genesis `sha256(chain_key)` (the platform chain key is the zero uuid). `ops.audit_genesis()` exports the genesis hash so the writer and `verifyChain` cannot drift. Append-only for every runtime role. | ADR-05; 16 §10 |
| `clock_override` | Single row by construction; trigger `clock_override_dev_only` refuses every write unless `app.env = 'dev'` — and returns OLD on DELETE, so the clock can still be reset | ADR-17 |
| `halt` | `CHECK halt_restore_needs_four_eyes`; scopes per the CB table | 08 §11 |
| `four_eyes_action` | `CHECK four_eyes_two_people` (`approved_by <> requested_by`), `four_eyes_guarantee_threshold` (> $25,000) | 08 §11 |
| `outbox_message` / `internal_alert` | The mocked mailer and the internal pager | plan |
| `idempotency_key` | 24-hour replay window as a default | Invariant 23 |
| `job` / `job_run` / `rate_limit_bucket` | The Postgres job queue (`FOR UPDATE SKIP LOCKED`) and the DB token bucket | ADR-17; 16 §10.8 |

---

## Roles, grants and RLS (0012, 0013, `db/roles.sql`)

Seven roles: `app_migrator` (owns everything, DDL and the seed, never a runtime connection) ·
`app_login` (the one LOGIN role the app connects as, holding no privileges of its own) ·
`app_tenant` · `app_staff` · `app_index` · `app_regulator` · `app_auth`.
**No role has BYPASSRLS** — `tests/db/roles-grants.test.ts` asserts it against `pg_roles`.

`lib/db/withSession.ts` opens one transaction, does `SET LOCAL ROLE` for the session's
`org_type`, and sets `app.tenant_id / app.user_id / app.role / app.org_type / app.env /
app.now` with `set_config(…, true)`. Nothing else in the application opens a transaction or
sets a GUC.

| org_type | role |
|---|---|
| customer, provider | `app_tenant` |
| te_staff | `app_staff` |
| benchmark_admin | `app_index` |
| regulator_readonly | `app_regulator` |

**The barrier is a grant.** `app_index` has no privilege at all on `desk.*`; on `market.*` it
has `evidence_pack`, `market.v_slice_for_index` and `market.v_expired_quote_for_index` (both
`security_barrier`), and `EXECUTE` on `market.print()`. `app_staff` and `app_tenant` see
exactly two objects out of `index`: `published_series_point` and (staff only) `methodology`.

**`auth.*` is `app_auth`'s, with four exceptions that ADR-11 requires** (0022). `createTenant()`
is the only way an organisation comes into existence, and it writes `auth.organization`,
`core.tenant` and `auth.member` in ONE `app_staff` transaction because the first two share an
id. 0012 gave `app_staff` SELECT and nothing else on `auth.*`, so that door raised 42501 on its
first statement and `/compliance/waitlist`'s Approve set nothing at all while the page still
answered 200. 0022 grants `app_staff` exactly the call sites: `INSERT, UPDATE` on
`auth.organization`, `INSERT, UPDATE, DELETE` on `auth.member`, and **column-level**
`UPDATE (status)` on `auth."user"` — a staff seat may activate or suspend an account, never
create one, delete one, or rewrite the address it signs in with. `auth.account`,
`auth.session` and `auth.verification` stay `app_auth`'s alone, and `app_tenant`/`app_index`
still hold nothing anywhere in `auth`. Net: `tests/db/staff-auth-writes.test.ts`.

**Append-only is a REVOKE**, not a convention: `UPDATE, DELETE` are revoked from all four
runtime roles on the Invariant 15 list. Where a row legitimately moves — a report revoked, an
ingest run closed, a lease reviewed, a four-eyes approved, a halt restored, a sanction lifted,
a recon run resolved — the privilege is granted back on those **columns only**.

**FORCE row-level security** is on every table with a `tenant_id`, plus `core.tenant`. Policies:
`migrator_all` (app_migrator — it is not BYPASSRLS, so the seed and the nightly refresh need
one), `tenant_rw` or `party_rw` (two-tenant market rows admit seller **or** buyer), `staff_r`
(+ `staff_w` on desk/market/compliance/ops), `reg_r`, and `provider_r` on the consent and
execution rows addressed to a provider org's own authority. `core.current_tenant()` uses the
missing_ok form, so a connection that never went through `withSession` has it NULL and every
policy is false: **no session, no rows**.

---

## Views (0014)

Seven materialised views — `register.mv_committed_position`, `mv_consumption_path`,
`mv_stranding`, `mv_effective_price`, `market.mv_market_five`, `market.mv_weekly_dashboard`,
`desk.mv_pipeline` — each carrying `data_quality` and `completeness_pct`. A matview cannot hold
a policy, so tenants read them through `register.v_*` wrappers that filter on
`core.current_tenant()`; the matviews themselves are granted to `app_staff` and `app_regulator`
only. `ops.refresh_all()` is the nightly job's single call.

> The plan's table names this `market.mv_market_five`; integrity.md §1.10 calls the same view
> `mv_friday_five`. The plan wins.

---

## The seed framework (`db/seed`)

`index.ts` runs every `db/seed/<area>.ts` that exports `seed(ctx)`, in `registry.ts`'s
dependency order first and alphabetically after — a package adds a scenario by dropping a
file, with no shared list to edit. The clock is pinned to `CLOCK_EPOCH` before anything else,
so `ops.now()` defaults and TypeScript-computed timestamps agree.

- `prng.ts` — mulberry32 seeded from `SEED_RNG`; no `Math.random` anywhere in the seed.
- `ids.ts` — uuid v5 from a stable name, so re-seeding keeps every id and a bookmarked URL.
- `scenario.ts` — `default` | `walkthrough`, and the only file allowed to construct an instant.
- `reference.ts` — instrument rules, list rates, posted price points, the grade map, daily
  USD/TRY, licence tiers. Every row carries its source; rows the corpus does not give are
  tagged `[EST]` **in `source_uri`**, so the estimate is visible on the page.
- `tenants.ts` — 28 organisations and their subscriptions (users are P2's `auth.ts`), plus the
  four consent authorities.

The seed is idempotent: every insert is keyed on a stable uuid with `ON CONFLICT DO NOTHING`.

---

## Tests (`tests/db`)

`tests/helpers/global-setup.ts` migrates one **template** database (`exchangeof_ai_tpl`) and
each test file clones it (`testDatabase('name')`), so a test may leave anything behind. The
shared project database is never touched. `db.as(role, ctx, fn)` runs a callback through the
same four lines `withSession` runs in production — a test that asserts RLS must go through the
same door the application does.

`tests/db/invariants.test.ts` is the introspection test: 28 named CHECKs, 5 EXCLUDEs, 24
triggers, 9 functions and the policy set, each asserted **by name** with the invariant it
carries. A constraint silently dropped by a later migration fails there.
