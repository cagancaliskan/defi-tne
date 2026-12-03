# Drizzle array-parameter sweep — 23 Sep 2026

**Question.** Does any JavaScript ARRAY reach a Drizzle `sql` / `raw` / `dsql` template parameter? Drizzle expands an array parameter into a value list `($1, $2, …)` — a row constructor, not a Postgres array — so an array column write, a jsonb write or `= any(${arr})` fails at runtime. Found 22 Sep in `lib/actions/admin/instruments.ts` (the refused_classes insert).

## Answer

- **No remaining instance of the array class.** The only one was `lib/actions/admin/instruments.ts:91`, fixed 22 Sep; it now has a real-database test (`tests/db/admin-instruments.test.ts`) that fails with the old line put back (mutation-checked).
- **A sibling bug, found and fixed:** four `jsonb_build_object('key', ${value})` calls in `lib/jobs/compliance.ts` passed the value uncast; Drizzle's postgres-js driver sends parameters untyped, so Postgres 17 refuses with 42P18. Three branches crashed their job (sanctions hit → halt, TM7, buyer concentration); TM1 survived only because the client maps bigint to a typed BigInt. All four now carry `::text` / `::bigint` (`tests/db/compliance-jobs.test.ts`, red before, green after).
- **A deeper defect under one of them, recorded not fixed:** with its parameter typed, the sanctions halt insert stops at `ops.halt.halted_by NOT NULL` — a job acts as no person. A compliance decision: debt #36.
- **Noticed in passing:** fifteen `.catch(() => [])` sites turn a failed query into an empty result — debt #37.

## Method

1. **Type-aware scan** (TypeScript compiler API over all 1,290 files in tsconfig): every tagged template whose resolved call returns drizzle-orm `SQL` — 1,283 templates — and every interpolation whose checked type is an array, tuple, readonly array, a union containing one, or `any`/`unknown`. Validated with positive controls (the pre-fix `refused_classes` shape, a readonly array and a tuple were all caught; the join idiom was correctly not). Result: no array-typed interpolation; two `unknown` hits, `lib/jobs/desk.ts:77` `starts_on`/`ends_on`, which are `date` columns (scalars).
2. **Live catalog**: the 11 array columns and 51 json/jsonb columns in the app schemas (below).
3. **Four independent tracers** (workflow `drizzle-array-param-sweep`), each following a different route by which an array could reach a Drizzle parameter at runtime; every candidate went to an adversarial verifier. Plus an orchestrator grep of every `json(b)_build_*` call with an uncast parameter, which found the fourth compliance site (TM1) the tracers had passed.

## Array columns (live catalog)

- `compliance.sanctions_screen.lists` — `compliance.sanctions_list[]`
- `desk.provider_record.carve_outs` — `text[]`
- `index.oversight_decision.rejected_by` — `uuid[]`
- `market.instrument_rule.refused_classes` — `text[]`
- `mock.kyb_case.findings` — `text[]`
- `register.alert_rule.buckets` — `text[]`
- `register.alert_rule.cc_roles` — `text[]`
- `register.commitment.locked_models` — `text[]`
- `register.lease_assessment.precedent` — `text[]`
- `register.lease_assessment_reviewed.precedent` — `text[]`
- `register.provider_account.granted_scopes` — `text[]`

Three correct idioms carry every array write that exists: SQL array literals / scalars inside `array[...]` or `array_append`; `coalesce(string_to_array(nullif(${arr.join(',')}, ''), ','), '{}'::text[])`; and `array(select jsonb_array_elements_text(${JSON.stringify(arr)}::jsonb))`. postgres.js templates (seed, scripts, fixtures, the mock adapters) serialise JS arrays correctly and are not affected.

## Sites checked (169)

### Array columns, part A (sanctions lists, carve-outs, rejected_by, refused_classes) — 26

| site | value | verdict | why |
|---|---|---|---|
| lib/actions/admin/instruments.ts:82-91 (insert into market.instrument_rule, refused_classes) | row.refused_classes (JS string[] read back from text[] at :57-65) interpolated as ${row.refused_classes.join(',')} inside coalesce(string_to_array(nullif(...,''),','),'{}'::text[]) | ok | Already fixed (22 Sep): one text param, cast to text[] in SQL; all other params in the insert are scalars (strings/booleans/number/null). |
| lib/actions/admin/instruments.ts:79 (update market.instrument_rule set effective_to) | ${now} (clock ISO string), ${input.ruleId} (zod uuid string) | ok | Scalars only; refused_classes not touched. |
| lib/actions/admin/instruments.ts:57-65 (read of refused_classes) | select ... refused_classes typed string[] | ok | Only re-enters SQL via the .join(',') idiom above; no other consumer. |
| lib/actions/desk/instruments.ts:25 (update market.instrument_rule set price_mode) | ${input.priceMode}, ${input.instrumentRuleId} | ok | Scalars from zod; refused_classes not written (in-place update keeps it). |
| lib/actions/desk/providers.ts:146-151 (update market.instrument_rule set consent_status) | ${proposal.provider}, ${proposal.instrument} (text columns selected ::text from carve_out_proposal) | ok | Scalar text/null values; refused_classes not written. |
| lib/queries/provider/record.ts:111-134 (read refused_classes) | rows<{refused_classes: string[]}> | ok | Display-only (app/[locale]/(provider)/provider/record/page.tsx:113-121); never re-interpolated into SQL. |
| db/seed/reference.ts:176 (INSERT market.instrument_rule) | postgres.js sql (SeedContext.sql = postgres(url)); refused_classes not in column list (DB default) | ok | Not Drizzle; no array param. |
| tests/helpers/factories.ts:93, tests/db/exclusions.test.ts:64, tests/db/desk.test.ts:299/320, tests/db/market-instruments.test.ts:253/264 | postgres.js db.migrator/tx templates; refused_classes not written | ok | Not Drizzle; column left to default. |
| lib/actions/desk/providers.ts:112 (update desk.provider_record set carve_outs = array_append(carve_outs, ${input.carveOut}) ... not (${input.carveOut} = any(carve_outs))) | input.carveOut: z.string().min(1).max(300) | ok | zod guarantees a scalar string (desk guard formToObject -> schema.safeParse rejects an array); array_append/any take the scalar element, the array side is the column. |
| lib/actions/desk/providers.ts:22 (insert desk.provider_record (provider)) | ${provider} string | ok | carve_outs uses DB default '{}'. |
| lib/actions/desk/providers.ts:81-82, :97 (updates of desk.provider_record phase-exit / never_listed) | input.evidence/reason strings, booleans, nested raw`ops.now()` | ok | carve_outs not touched; scalars only. |
| lib/queries/desk/providers.ts:68-94 (read carve_outs) | rows<{carve_outs: string[]}> | ok | Display-only (desk/providers/[p]/page.tsx:165 .join(', ')); never written back. |
| db/seed/desk.ts:266 (INSERT desk.provider_record carve_outs) | literal ARRAY['...'] in a postgres.js template | ok | SQL literal, no param; postgres.js not Drizzle. |
| tests/db/desk.test.ts:39-89 (INSERT desk.provider_record) | postgres.js; carve_outs not written | ok | Not Drizzle; default used. |
| lib/actions/index/oversight.ts:42-46 (insert index.oversight_decision rejected_by) | ${input.outcome === 'rejected' ? `{${session.userId}}` : '{}'}::uuid[] | ok | A JS template-literal STRING (Postgres array literal text) as one param, cast ::uuid[]; session.userId is a uuid string so the literal is well-formed. |
| lib/actions/index/series.ts:147 (insert index.oversight_decision) | rejected_by not in the column list | ok | DB default '{}'::uuid[]. |
| db/seed/index-area.ts:253 (INSERT index.oversight_decision rejected_by) | sql.array([chair, user(...)], 2950) — postgres.js | ok | postgres.js typed array (oid 2950 = uuid[]), not Drizzle. |
| tests/db/index-governance.test.ts:148 | postgres.js insert without rejected_by | ok | Not Drizzle; default used. |
| lib/actions/onboarding/kyb.ts:118-123 (insert compliance.sanctions_screen lists) | literal ARRAY['OFAC',...,'BIS']::compliance.sanctions_list[] | ok | SQL literal inside the Drizzle template; params are scalar tenantId/nameHash/result. |
| lib/jobs/compliance.ts:84-85 sanctionsDelta (insert compliance.sanctions_screen lists) | array[${h.list}]::compliance.sanctions_list[] | ok | h.list is a scalar SanctionsList string (adapters/types.ts:143; mock reads list::text from mock.sanctions_list whose list column is the scalar enum sanctions_list), so array[$1] builds a 1-element array. |
| lib/jobs/compliance.ts:159-161 monthlyFullScreen (insert compliance.sanctions_screen lists) | nested raw`array[${result.hits[0].list}]::compliance.sanctions_list[]` or raw`array[]::compliance.sanctions_list[]` | ok | Same scalar h.list; empty case is a typed SQL literal, no param. |
| lib/actions/compliance/sanctions.ts:23, :32-35 (read/update compliance.sanctions_screen) | ${input.disposition}, ${session.userId}, ${input.screenId} | ok | lists neither read nor written; scalars only. |
| lib/queries/auth/tenant.ts:285 and lib/queries/compliance/sanctions.ts:67 (read lists::text[]) | rows<{lists: string[]}> | ok | Display-only (waitlist/page.tsx:169-172, compliance/sanctions/page.tsx:131 .join); never re-interpolated. |
| db/seed/compliance.ts:101, :111; db/seed/auth.ts:294 (INSERT compliance.sanctions_screen lists) | literal ARRAY[...]::compliance.sanctions_list[] in postgres.js | ok | SQL literal; postgres.js. |
| db/migrations/*.sql and live pg_proc (functions referencing the four columns) | only ops.apply_tenant_write_perimeter mentions compliance.sanctions_screen (grant table list) | ok | No SQL function writes these array columns from app-supplied params. |
| Drizzle query-builder usage of marketInstrumentRule / deskProviderRecord / indexOversightDecision / complianceSanctionsScreen | none outside lib/db/schema | ok | No db.insert/update(...).values({col: arr}) paths exist for these tables. |

### Array columns, part B (kyb findings, alert buckets/cc_roles, locked_models, precedent, granted_scopes) — 33

| site | value | verdict | why |
|---|---|---|---|
| adapters/mock/kyb.ts:48-58 | mock.kyb_case.findings <- ${kybFindings(input.legalName, tier)}::text[] (a JS string[]) | ok | Built by mockSql() = runtimeSql() = postgres.js (adapters/mock/db.ts:24, lib/db/client.ts:55), not Drizzle; postgres.js sends a real text[]. Exercised by tests/db/mock-adapters.test.ts:228-263 (findings contain ubo_register_checked / registry_record_not_found). |
| adapters/mock/kyb.ts:66-84 | read of mock.kyb_case.findings (postgres.js) returned as KybPoll.findings | ok | Read only; KybVendor.poll/startCase have no consumer in lib/** or app/** (only tests), so the value is never written back through a Drizzle template. |
| lib/actions/register/commitment-core.ts:199,219 | register.commitment.locked_models (UPDATE) <- array(select jsonb_array_elements_text(${JSON.stringify(t.modelLocked ? t.lockedModels : [])}::jsonb)) | ok | Drizzle raw, but the parameter is a JSON string; lockedModels comes from zod z.string().transform(split) (line 86-89) so it is always string[], and the jsonb idiom gives '{}' for []. Verified read-only: array(select jsonb_array_elements_text('[]'::jsonb)) -> {} of type text[]. |
| lib/actions/register/commitment-core.ts:239-256 | register.commitment.locked_models (INSERT) <- same array(select jsonb_array_elements_text(${locked}::jsonb)) | ok | Same JSON-string parameter as the UPDATE path. |
| lib/actions/register/commitment-yaml.ts:265-279 | doc.locked_models (YAML, possibly an array) -> lockedModels | ok | Array is joined to a comma string (.join(',')) and handed to the same zod string schema, then written via commitment-core's jsonb idiom; no array reaches a template. |
| lib/actions/register/sources.ts:93-104 | register.provider_account.granted_scopes (INSERT ... ON CONFLICT DO UPDATE) <- array(select jsonb_array_elements_text(${JSON.stringify(scopes)}::jsonb)); probe_result <- ${JSON.stringify({...probe.scopes...})}::jsonb | ok | Drizzle raw with JSON-string parameters; scopes is ProbeResult.scopes: string[] (adapters/types.ts:58; mock returns arrays in adapters/mock/rules.ts:51-53), so JSON.stringify always yields a JSON array. excluded.granted_scopes is SQL-side. |
| lib/actions/register/sources.ts:109,161 | update register.provider_account set secret_name / revoked_at | ok | Scalar string/uuid parameters only; no array column touched. |
| lib/actions/onboarding/providers.ts:73-77 | register.provider_account.granted_scopes <- ARRAY[]::text[] literal | ok | No interpolation into the array column; other params are strings. |
| lib/actions/onboarding/providers.ts:107-110 | update register.provider_account set revoked_at | ok | Scalar uuid params only. |
| lib/jobs/register.ts:208,240-244 | update register.provider_account set last_error / earliest_available | ok | JSON.stringify of an object and a date string; no array param. |
| lib/jobs/register.ts:672-675 | register.lease_assessment.precedent <- array(select jsonb_array_elements_text(${JSON.stringify([...screen.precedent])}::jsonb)) | ok | Drizzle raw with a JSON-string parameter; screen.precedent is readonly string[] from domain/lease/screen.ts (LEASE_SCREEN_PRECEDENT). Live DB: 15/15 lease rows have non-empty precedent. |
| lib/actions/register/lease.ts:29 | update register.lease_assessment set reviewed_by/reviewed_at | ok | Scalar uuid param; precedent not touched. |
| lib/actions/register/commitments.ts:110 | update register.commitment set data_quality='verified', verified_by | ok | Scalar uuid param; locked_models not touched. |
| lib/actions/market-seller/wizard.ts:195-214 | c.lockedModels (read from register.commitment.locked_models) -> market.listing.constraints via ${JSON.stringify(constraints)}::jsonb | ok | The array is nested inside an object and JSON-stringified before interpolation. |
| lib/queries/market-seller/listings.ts:105,124,136 | read of c.locked_models -> lockedModels: string[] | ok | Read; only downstream write is wizard.ts JSON.stringify (above). |
| lib/queries/register/views.ts:192-201 | read of c.locked_models -> modelLock | ok | Consumed only by domain/attribution/index.ts:77-78 (.includes in JS); never re-enters SQL. |
| lib/jobs/register.ts:332,349,454 | read of locked_models -> ComputeCommitment.lockedModels -> modelLock | ok | Consumed by domain attribution in JS only; no SQL write-back. |
| lib/queries/register/commitments.ts:71,101 | read of c.locked_models -> lockedModels | ok | Rendered (join(', ')) in app pages / commitment-labels.ts:96 form default (string); form re-submission goes through zod string path. |
| lib/queries/register/sources.ts:82,128 | read of pa.granted_scopes -> grantedScopes | ok | Rendered only (sources/page.tsx:85 join); never written back. |
| lib/queries/register/computations.ts:185,198 | read of l.precedent -> precedent: string[] | ok | Flows to report model/present/json (lib/report/*) and lease page join; no SQL write-back. |
| lib/queries/register/governance.ts:142-163 | read of register.lease_assessment_reviewed (view) | ok | Selects no array column (precedent not selected); read-only view, nothing written back. |
| lib/queries/register/governance.ts:211-230 | read of register.alert_rule buckets, cc_roles | ok | Read-only, rendered on register/alerts page; register.alert_rule has no app write path (seeded only by db/migrations/0014_views_rules.sql:221 SQL literal). |
| lib/jobs/alerts.ts:242-251 | d.ccRoles (domain string[]) inside payload -> ${JSON.stringify(payload)}::jsonb; d.bucket -> ${d.bucket} | ok | ccRoles nested and JSON-stringified; bucket is typed and built as string (domain/alerts/types.ts:114,130,147). |
| lib/jobs/alerts.ts:299 | select alert_type, severity_default from register.alert_rule | ok | No parameters, no array column read. |
| db/seed/register.ts:405-414 | register.provider_account.granted_scopes <- ${[...(probe?.scopes ?? READ_ONLY_SCOPES[...])]}::text[] | ok | `sql` is ctx.sql = postgres.js (db/seed/index.ts:24, register.ts:358); postgres.js serialises a JS array as a Postgres array. Live DB: 25/41 accounts have non-empty scopes. |
| db/seed/register.ts:440-450 | register.commitment.locked_models <- ${c.lockedModels ?? []}::text[] | ok | postgres.js template (ctx.sql), not Drizzle. Live DB: 8/44 commitments carry locked models. |
| db/seed/register.ts:546,599-600 | dsql`select register.record_observed_bilateral(${commitmentId}::uuid)` | ok | The only Drizzle template in the seed; scalar uuid string. |
| db/seed/register.ts:553-556 | UPDATE register.lease_assessment SET reviewed_by/reviewed_at | ok | postgres.js, scalar params; precedent untouched. |
| db/seed/market-seller.ts:160-161,220,~235 | read of locked_models -> constraints.model_lock -> ${sql.json(constraints)} | ok | postgres.js template with sql.json; array nested in a JSON object. |
| db/seed/provider.ts:132,188,326; db/seed/market-buyer.ts:42,84,166; db/seed/transfers.ts:138,208; db/seed/compliance.ts:174; db/seed/market-seller.ts:116,133 | INSERTs into register.provider_account / register.commitment | ok | Column lists omit granted_scopes/locked_models (defaults '{}'); postgres.js regardless. |
| adapters/mock/db.ts:65 | scope::text = ANY(${scopes as string[]}) (mock.halt, not an in-scope column) | ok | Noted in passing: postgres.js (mockSql), where a JS array is sent as a real array, so = ANY works. |
| lib/actions/index/governance.ts:92-93 / lib/queries/index/read.ts:553 | index.barrier_test_log.findings (jsonb, not the text[] kyb findings) | ok | Name collision only; written as ${JSON.stringify({result, document_sha256})}::jsonb, an object. |
| Drizzle query builder (registerAlertRule, mockKybCase, registerCommitment, registerProviderAccount, registerLeaseAssessment) | db.insert/update on the schema tables | ok | grep finds no query-builder usage of these tables outside lib/db/schema; all writes are the raw/postgres.js sites above. |

### json / jsonb values (51 columns) — 64

| site | value | verdict | why |
|---|---|---|---|
| node_modules/drizzle-orm/sql/sql.js:93-102,137-152,187-190 (buildQueryFromSourceParams) | mechanism | ok | Verified with PgDialect.sqlToQuery: a JS array renders as a paren list, e.g. [{a:1},{b:2}] → ($1, $2)::jsonb (PG: 'cannot cast type record to jsonb'), [] → ()::jsonb (syntax error), and [{a:1}] → ($1)::jsonb, which silently stores the object rather than the array. A plain object becomes one untyped param ($1) with the object as the value, and a string from JSON.stringify(...) becomes one text param, which is safe. JSON.stringify(undefined) makes the chunk undefined, which renders as nothing ('values (::jsonb)'). |
| node_modules/drizzle-orm/postgres-js/driver.js:21-22 + postgres@3.4.9 connection.js:958-961, bytes.js:22 | mechanism | ok | Drizzle makes the shared runtimeSql() client's json (114) and jsonb (3802) serializers transparent. The param goes over the wire as OID 0, describe-first resolves it to jsonb, and the transparent serializer hands the raw value to Buffer.byteLength, so a JS object throws a TypeError. Only strings are safe for jsonb params, on both Drizzle templates and postgres.js templates on runtimeSql(). |
| lib/queries/auth/audit.ts:80 | JSON.stringify(row.detail)::jsonb, detail = input.meta ?? {} (Record) | ok | Always a JSON string. The ?? {} guard means it is never undefined. |
| lib/queries/auth/idempotency.ts:78 | ${body}::jsonb, body = JSON.stringify(value ?? null) | ok | Always a string. A top-level array return value is stored as a jsonb array. |
| lib/jobs/runner.ts:130 | ${payload}::jsonb, payload = JSON.stringify(input.payload ?? {}) | ok | String. |
| lib/jobs/runner.ts:67 | '{}'::jsonb literal | ok | No param. |
| lib/jobs/runner.ts:76 | JSON.stringify(detail)::jsonb (JobResult \| {error}) | ok | String. |
| lib/actions/register/commitment-core.ts:219,247 | array(select jsonb_array_elements_text(${locked}::jsonb)), locked = JSON.stringify(t.modelLocked ? t.lockedModels : []) | ok | JSON-string array, expanded on the server into locked_models text[]. An empty list gives '[]', which becomes an empty array. |
| lib/actions/register/commitment-core.ts:226,251 | ${refs}::jsonb, refs = JSON.stringify(clauseRefsJson(...)) | ok | String. |
| lib/actions/register/ingest.ts:250,258,361 | JSON.stringify(checks)::jsonb → validation_report | ok | String, even though checks is a top-level array. |
| lib/actions/register/ingest.ts:301,335 | jsonb_to_recordset(${chunk}::jsonb), chunk = JSON.stringify(payload.slice(...)) | ok | A JSON-string array. This is the correct way to pass a row set. |
| lib/actions/register/sources.ts:59 | JSON.stringify(r.detail)::jsonb → register.connector_refusal.detail | ok | String. |
| lib/actions/register/sources.ts:72 | JSON.stringify({signal,...})::jsonb → compliance.tm_alert.evidence | ok | String of an object literal. |
| lib/actions/register/sources.ts:97-98 | array(select jsonb_array_elements_text(${JSON.stringify(scopes)}::jsonb)) → granted_scopes text[], JSON.stringify({scopes,...})::jsonb → probe_result | ok | Both params are strings. The text[] is built on the server. |
| lib/jobs/register.ts:674 | array(select jsonb_array_elements_text(${JSON.stringify([...screen.precedent])}::jsonb)) → lease_assessment.precedent text[] | ok | String. |
| lib/jobs/register.ts:208 | JSON.stringify({code, at})::jsonb → provider_account.last_error | ok | String. |
| lib/jobs/register.ts:240 | last_error = null | ok | No jsonb param. |
| lib/jobs/register.ts:593 | JSON.stringify(params)::jsonb → stranding_forecast.params | ok | String. |
| lib/jobs/register.ts:652 | JSON.stringify(mixJson)::jsonb → commitment_spread.reference_basis_mix | ok | String. |
| lib/jobs/register.ts:708 | JSON.stringify(breaks)::jsonb → ops.reconciliation_run.breaks | ok | String, even though breaks is a top-level array. |
| lib/jobs/recon.ts:136 | '[]'::jsonb literal | ok | No param. |
| lib/jobs/recon.ts:155 | JSON.stringify(e.detail)::jsonb → reconciliation_run.breaks | ok | String. |
| lib/jobs/alerts.ts:250 | JSON.stringify(payload)::jsonb → register.alert.payload | ok | String. |
| lib/jobs/digest.ts:171 | JSON.stringify(body)::jsonb → register.weekly_digest.body | ok | String. |
| lib/jobs/index.ts:425,434 | JSON.stringify(p.body)::jsonb → register.panel_aggregate.body | ok | String. |
| lib/jobs/transfers.ts:122 | JSON.stringify({rule, slice})::jsonb → market.payment_event.raw | ok | String. |
| lib/queries/index/write.ts:96-97 | JSON.stringify(compositionJson(d))::jsonb, JSON.stringify(w.attribution)::jsonb → index.series_point | ok | Strings. |
| lib/actions/index/publication.ts:53 | insert … select basis_composition, attribution from index.series_point | ok | Copied on the server. No JS jsonb param. |
| lib/actions/index/oversight.ts:61 | JSON.stringify(body.params)::jsonb → index.methodology.params | ok | String. |
| lib/actions/index/governance.ts:93 | JSON.stringify({result, document_sha256})::jsonb → index.barrier_test_log.findings | ok | String. |
| lib/queries/register/reports.ts:216 | JSON.stringify({as_of, recon_month})::jsonb, JSON.stringify(results)::jsonb → register.report_run | ok | Strings. |
| lib/report/generate.ts:97-98 | JSON.stringify({...})::jsonb, JSON.stringify(results)::jsonb → register.report_run | ok | Strings. |
| lib/actions/auth/create-tenant.ts:100 | JSON.stringify(input.registeredAddress)::jsonb → core.tenant.registered_address | ok | String. AddressInput is required. |
| lib/actions/auth/organization.ts:65 | JSON.stringify(address)::jsonb | ok | String of an object literal. |
| lib/actions/onboarding/profile.ts:60 | JSON.stringify(address)::jsonb | ok | String of an object literal. |
| lib/actions/onboarding/kyb.ts:59 | registered_address->>'line1' read; ${tenantId}::uuid | ok | Scalar param. |
| lib/actions/compliance/tm.ts:63 | JSON.stringify(asJson(input.before/after))::jsonb, asJson = JSON.parse (unknown, can be a top-level array) | ok | A runtime array from JSON.parse can reach this point, but it is re-stringified, so the param is a string and a valid jsonb array is stored. |
| lib/actions/compliance/kyb.ts:49,68,83 | collected \|\| jsonb_build_object('…', ${input.note ?? …}::text) | ok | Scalar string with an explicit ::text. |
| lib/actions/compliance/sanctions.ts:49-50 | jsonb_build_object('sanctions_screen_id', ${input.screenId}::text) → ops.halt.evidence | ok | Scalar string with ::text. |
| lib/actions/market-seller/wizard.ts:213 | JSON.stringify(constraints)::jsonb → market.listing.constraints | ok | String. |
| lib/actions/market-seller/wizard.ts:358 | JSON.stringify(headroom)::jsonb, headroom = parseProbeReceipt(input.receipt) | ok | String, whatever shape the receipt has. |
| lib/actions/market-seller/wizard.ts:468 | corridor_reference_basis = ${JSON.stringify(built.basis)} | ok | The column is text (checked in the catalog), and the param is a string. |
| lib/actions/market-seller/wizard.ts:534 | JSON.stringify(basis)::jsonb → market.listing.screen_basis | ok | String. |
| lib/actions/market-seller/wizard.ts:562 | JSON.stringify({rule, listing_id, reds_in_30_days})::jsonb → compliance.sanction_event.evidence | ok | String. |
| lib/actions/register/attribution.ts:63 | JSON.stringify({[input.field]: input.value})::jsonb → register.attribution_rule.match | ok | String. |
| lib/actions/register/payout.ts:63 | JSON.stringify({holder, jurisdiction, note}) → ops.four_eyes_action.note | ok | The column is text (checked in the catalog), and the param is a string. |
| lib/actions/transfers/attestation.ts:94 | JSON.stringify(reading.raw)::jsonb → market.attestation_poll.raw | ok | String. |
| lib/actions/transfers/attestation.ts:189 | JSON.stringify({listingId, status, rule})::jsonb → sanction_event.evidence | ok | String. |
| lib/actions/transfers/core/consent.ts:361,370 | JSON.stringify({...})::jsonb → market.payment_event.raw | ok | Strings. |
| lib/actions/transfers/core/settlement.ts:138,270 | JSON.stringify({...})::jsonb → market.payment_event.raw | ok | Strings. |
| lib/actions/transfers/core/evidence.ts:162,164,165 | JSON.stringify(items.constraints ?? {}), JSON.stringify(items.corridor_snapshot ?? {}), JSON.stringify({corridor_reference_basis}) → market.evidence_pack | ok | Strings. items are jsonb read-backs, but they are re-stringified. |
| lib/actions/transfers/core/match.ts:312 | JSON.stringify(snapshot)::jsonb → market.match.corridor_snapshot | ok | String. |
| lib/db/request-error.ts:125 | detail->>'digest' = ${digest} | ok | Scalar string compared as text. |
| lib/actions/desk/providers.ts:81-82 | ${input.evidence} → desk.provider_record.phase_exit_*_evidence | ok | The column is text, and zod gives z.string(). |
| lib/jobs/audit.ts:60, lib/jobs/index.ts:75 | ${a.body} → ops.internal_alert.body | ok | The column is text (not in the jsonb catalog), and the value is typed string. |
| lib/jobs/compliance.ts:194 | jsonb_build_object('listings_7d', ${s.n}), s.n = count(*) int8 | ok | Not an array. The client parses int8 as BigInt, and postgres.js infers OID 20 for a BigInt, so the param is typed. |
| lib/jobs/compliance.ts:97 | jsonb_build_object('sanctions_screen_id', ${inserted[0]?.id}) | broken → fixed (42P18, not array-class) | NOT array-class: an untyped string param inside jsonb_build_object. PG17 fails with 42P18 'could not determine data type of parameter' (reproduced in psql with PREPARE ... jsonb_build_object('a',$1)). |
| lib/jobs/compliance.ts:215 | jsonb_build_object('listing_id', ${r.id}) | broken → fixed (42P18, not array-class) | NOT array-class: untyped string param, fails with the same 42P18. |
| lib/jobs/compliance.ts:258 | jsonb_build_object('tenantId', ${r.tenant_id}, 'instrument', ${r.instrument}) | broken → fixed (42P18, not array-class) | NOT array-class: untyped string params, fails with the same 42P18. |
| lib/jobs/compliance.ts:282 | '{}'::jsonb literal → concentration_snapshot.detail | ok | No param. |
| lib/actions/transfers/core/common.ts:61 / exits.ts:74 | reads corridor_snapshot / match | ok | No jsonb param is written. |
| lib/queries/market-seller/documents.ts:165 (rawSql(), postgres.js) | signers @> ${JSON.stringify([{userId}])}::jsonb | ok | postgres.js, not Drizzle, and the value is passed as a string, which the transparent jsonb serializer handles. |
| adapters/mock/{kyb.ts:51,55, esign.ts:47, invoicing.ts:46, attestation.ts:102,117, provider-billing.ts:51} (mockSql(), postgres.js) | JSON.stringify(...)::jsonb → mock.* jsonb | ok | postgres.js, and every value is stringified. This matters because Drizzle made the shared client's jsonb serializer transparent, so a raw object here would throw. |
| db/seed/register.ts:600 | dsql`select register.record_observed_bilateral(${commitmentId}::uuid)` | ok | The only Drizzle template in the seed. Scalar uuid. |

### Runtime arrays behind non-array TypeScript types — 46

| site | value | verdict | why |
|---|---|---|---|
| (whole repo) TypeScript-compiler scan of every Drizzle tagged template, own script | 1,282 templates / 1,795 interpolations (lib 1,267, app 5, scripts 8, tests 2), flagging static any/unknown/object/type-param/array/tuple or any union/intersection containing one | ok | The only hits are lib/jobs/desk.ts:77 (the two known date columns) and tests/db/admin-instruments.test.ts:170. The test hit is a deliberate negative control that expects the array to throw. scripts/clock.ts raw is a dynamic-import alias; its values arg and nextAt are strings. |
| lib/actions/admin/instruments.ts:91 | row.refused_classes (text[] read as string[] at :58) -> insert market.instrument_rule.refused_classes | ok | Already fixed with coalesce(string_to_array(nullif(join,''),','),'{}'::text[]). This is the only place where a DB-read array is written back through a Drizzle template. |
| lib/actions/onboarding/providers.ts:73-75 | register.provider_account.granted_scopes insert | ok | Literal ARRAY[]::text[]. No JS value is interpolated into the array column. |
| lib/actions/register/sources.ts:94-102 | granted_scopes = array(select jsonb_array_elements_text(${JSON.stringify(scopes)}::jsonb)) | ok | The array travels as one JSON string. The empty case gives '{}' (checked in psql). |
| lib/actions/index/oversight.ts:42-44 | rejected_by = ${outcome==='rejected' ? `{${session.userId}}` : '{}'}::uuid[] | ok | The value is a single string array literal cast to uuid[], not a JS array. The literal form '{uuid}'::uuid[] works in psql. |
| lib/actions/index/series.ts:147 | insert index.oversight_decision without rejected_by | ok | The column falls back to its '{}' default. Nothing is interpolated. |
| lib/actions/onboarding/kyb.ts:118-120 | compliance.sanctions_screen.lists insert | ok | Literal ARRAY['OFAC',...]::compliance.sanctions_list[]. No interpolation. |
| lib/jobs/compliance.ts:85 | array[${h.list}]::compliance.sanctions_list[] | ok | h.list is a scalar: postgres.js reads it from mock.sanctions_list.list (adapters/mock/sanctions.ts:23, `list::text`), a non-array column according to the catalog. The array[$1]::enum[] form checked fine in psql. |
| lib/jobs/compliance.ts:159-160 | array[${result.hits[0].list}] / array[]::compliance.sanctions_list[] | ok | Same scalar list value. The empty branch is a literal. |
| lib/actions/desk/providers.ts:112 | carve_outs = array_append(carve_outs, ${input.carveOut}) ... ${input.carveOut} = any(carve_outs) | ok | carveOut is z.string().min(1).max(300). A repeated form key becomes an array in formToObject, which z.string rejects. The array side is the column itself. |
| lib/actions/register/commitment-core.ts:199,219,247 | locked_models = array(select jsonb_array_elements_text(${JSON.stringify(lockedModels)}::jsonb)) | ok | lockedModels is z.string().transform(split) (line 86), so it is always a JS array and JSON.stringify always gives a JSON array. A repeated form field fails z.string. |
| lib/jobs/register.ts:672-674 | lease_assessment.precedent = array(select jsonb_array_elements_text(${JSON.stringify([...screen.precedent])}::jsonb)) | ok | JSON-string idiom. |
| adapters/mock/kyb.ts:48-54 | ${kybFindings(...)}::text[] into mock.kyb_case.findings | ok | This uses mockSql(), which is postgres.js (adapters/mock/db.ts -> runtimeSql). It serialises a JS array as a real array, so this is out of the bug class. |
| lib/queries/market-seller/documents.ts:164 | document_sha256 = ANY(${shas}::text[]) | ok | Uses rawSql(), which is postgres.js runtimeSql (lib/queries/auth/sql.ts:32), not Drizzle. |
| lib/queries/thread.ts:183 | coalesce(string_to_array(nullif(${sliceIds.join(',')},''),',')::uuid[], '{}'::uuid[]) | ok | House idiom. |
| lib/queries/transfers/org.ts:116 | any(string_to_array(${ids.join(',')}, ',')::uuid[]) | ok | Idiom, guarded by ids.length. |
| lib/jobs/rfq.ts:78 | any(string_to_array(${quotes.map(q=>q.quote_id).join(',')}, ',')::uuid[]) | ok | Idiom. |
| lib/queries/market-seller/documents.ts:131; lib/queries/market-buyer/instruments.ts:122,133,238,243 | = any(string_to_array(${CONST.join(',')}, ',')) | ok | Idiom over constant lists. |
| lib/queries/auth/tenant.ts:283-293 | lists::text[] typed string[] -> entityScreenFor -> app/(auth)/waitlist/page.tsx:169-172 | ok | Typed correctly and only rendered. Never interpolated again. |
| lib/queries/compliance/sanctions.ts:39-67 | s.lists::text[] typed string[] | ok | Only rendered, in app/(staff)/compliance/sanctions/page.tsx:131. |
| lib/queries/register/governance.ts:211-230 | buckets, cc_roles via Record<string,unknown> then cast to string[] | ok | Read for display. No write path to register.alert_rule exists in lib/app (seed only). |
| lib/jobs/alerts.ts:242-251 | payload { cc_roles: d.ccRoles, channels, ... } into register.alert.payload | ok | Written as ${JSON.stringify(payload)}::jsonb. |
| lib/queries/register/commitments.ts:71,101 | locked_models -> lockedModels string[] | ok | Consumers are commitment-labels.ts:96 (join for the form), commitment-yaml dump, and wizard.ts:196. None interpolates the array raw. |
| lib/actions/market-seller/wizard.ts:196,213 | constraints.model_lock = c.lockedModels -> market.listing.constraints | ok | Written as ${JSON.stringify(constraints)}::jsonb. |
| lib/queries/register/views.ts:192-201 | locked_models typed string[] -> modelLock | ok | Used by in-memory attribution only. Never interpolated. |
| lib/jobs/register.ts:332,349,454 | locked_models -> ComputeCommitment.lockedModels -> modelLock | ok | In-memory attribution only. The static type is string[], so the scan would have caught any interpolation. |
| lib/queries/market-seller/listings.ts:105,124,136 | locked_models typed string[]\|null | ok | Display only. |
| lib/queries/register/computations.ts:185,198 | lease_assessment.precedent cast to string[] | ok | Flows to lib/report/generate.ts:273, json.ts:27 and present.ts:275, where it is joined or JSON-serialised. Never interpolated. |
| lib/queries/register/sources.ts:82,128 | granted_scopes cast to string[] | ok | Rendered with join in app/(customer)/register/sources/page.tsx:85. |
| lib/queries/provider/record.ts:111-134 | refused_classes typed string[] | ok | Rendered in provider/record/page.tsx:113-121 only. |
| lib/queries/desk/providers.ts:68-94 | carve_outs typed string[] | ok | Rendered with join in desk/providers/[p]/page.tsx:165. |
| lib/queries/desk/providers.ts:20-34 | array_agg(distinct integration_depth) as depths typed string[] | ok | Rendered only. |
| lib/queries/provider/record.ts:72-83 | array_agg(days_to_consent) as days typed number[]\|null | ok | Mapped to Number and sorted in JS for statistics only. |
| lib/auth/access.ts:134-149 | array(select tag ...) as approver_tags typed string[]\|null | ok | Only the .some() check in JS reads it. |
| lib/queries/index/read.ts:547-553 | index.barrier_test_log.findings (jsonb, Record) | ok | Read-only in index/coi/page.tsx:160. The write in lib/actions/index/governance.ts:89-92 stores a z.string document body. |
| lib/queries/transfers/sql.ts:38; lib/actions/lifecycle/guards.ts:98-102,441-445; lib/queries/market-seller/quotes.ts:57 (select *) | market.listing / market.slice rows (ListingRow, SliceRow) | ok | Neither table has an array column. Their jsonb columns (constraints, screen_basis) are not declared on the row types and never re-interpolated. |
| lib/queries/transfers/slice.ts:470-479 | ops.reconciliation_run.breaks (jsonb top-level array, typed unknown) | ok | Parsed in JS to slice ids for display. Never interpolated. |
| All `${...}::jsonb` interpolations not wrapped in JSON.stringify (lib/queries/auth/idempotency.ts:78, commitment-core.ts:219/226/247/251, ingest.ts:301/335, jobs/runner.ts:130) | body / locked / refs / chunk / payload | ok | Each is a local produced by JSON.stringify a few lines above. |
| lib/actions/index/oversight.ts:55-61 | JSON.parse(text) as MethodologyProposal -> ${body.version}, ${JSON.stringify(body.params)}, ${body.material ? n : 0} | ok | The proposal body is written by lib/actions/index/methodology.ts from zod strings. Params are re-stringified and the others are scalars. |
| lib/queries/index/write.ts:97 | ${w.params.version} | ok | methodologyParams(version,...) takes version from the index.methodology.version text column (lib/index/assessment.ts:83-92). |
| Other JSON.parse sites (lib/queries/market-seller/documents.ts:255, listings.ts:377, actions/market-seller/rules.ts:284,621, actions/compliance/tm.ts:53, actions/index/methodology.ts:39) | parsed JSON | ok | Values are narrowed with typeof/Array.isArray, or re-stringified via JSON.stringify(asJson(...)) before any template. None reaches a Drizzle parameter as an array. |
| FormData -> formToObject in lib/actions/{desk,auth,market-seller,market-buyer,admin,compliance,register,index}/guard.ts and transfers/form.ts | repeated form keys become JS arrays | ok | Every schema field that reaches a template is z.string/enum/uuid/regex/preprocess(string) or z.unknown().transform(checkbox) returning boolean, so an array fails validation. The only z.array (commitment-core stepChanges) is iterated per element. The static-type scan found no array- or unknown-typed input reaching a template. |
| app/[locale]/(customer)/market/transfers/new/page.tsx:85,130-131,234 | searchParams typed { step?: string; listing?: string; commitment?: string } (a runtime string[] is possible) | ok | listing and commitment pass an anchored UUID regex. Next only yields an array for 2+ repeats, which stringify as 'a,b' and fail the regex. step goes through an includes() whitelist. |
| All other pages using PageProps searchParams / lib/queries/market/workspace.ts RawSearch | string \| string[] | ok | Typed as unions containing string[], so the scan would flag any direct interpolation (none found). workspace.ts one() takes typeof === 'string' only. |
| lib/actions/market-seller/wizard.ts:535 | ${s.screenBasis.comparatorKind}::market.comparator_kind | ok | A scalar enum string from the screen computation. |
| lib/actions/transfers/core/settlement.ts:238 | people as unknown as {...}[] | ok | Scalar fields are mapped to a JS signer list. Nothing is interpolated. |

### Orchestrator additions

| site | value | verdict | why |
|---|---|---|---|
| lib/jobs/compliance.ts:194 (TM1 → compliance.tm_alert.evidence) | jsonb_build_object('listings_7d', ${s.n}) | ok by accident → cast `::bigint` | s.n is a BigInt (client maps bigint → BigInt; postgres.js types int8). A JS number or string fails 42P18 (reproduced). |
| lib/jobs/desk.ts:77 | ${row.starts_on}, ${row.ends_on} (`unknown`) | ok | date columns, scalars |

