# `adapters/csv/` — the eight real CSV parsers

Corpus: 16 §5.1–5.3 (why CSV is the front door, the canonical row, the validation gate),
05 §2.2.1 (what each source exposes and hides), 05 §2.3.1 (cache-accounting conventions),
05 §2.2.3 (unclassified cost lines are legal). Plan: `docs/design/panel/*`, ADRs in
`docs/adr/`.

Every adapter here implements the local `CsvAdapter` contract in `types.ts` —
`{ adapter; parse(file: Uint8Array, opts: { timezone: string }) → { rows, header,
warnings } }` — and produces `domain/ingest.CanonicalRow[]`, the corpus's own ten-column
canonical row (16 §5.2), **not** `adapters/types.ts`'s richer connector-oriented row. See
`types.ts`'s header comment for why, and the P4b report's "Requests to other packages" for
what needs to change before `adapters/index.ts` (P4a) can wire this registry into the
`Adapters` bundle without a type error.

**Adapter selection is manual, no sniffing** (16 §5.2): nothing in this package guesses
which adapter a file needs. `requireExactHeader` (in `_csv.ts`) throws on any header
mismatch — the whole point is that guessing wrong about which column is cost is exactly
the failure you cannot detect downstream.

## The eight adapters

| id | source | header pinned by | token classification |
|---|---|---|---|
| `anthropic_console_csv` | Anthropic Console Usage tab (05 §2.2.1) | `tests/fixtures/usage/README.md` (P3a) | yes — 5-way split, see the trap below |
| `openai_usage_export` | OpenAI org Usage + Costs export (05 §2.2.1) | `tests/fixtures/usage/README.md` (P3a) | yes — 2-way split (blended cost apportioned) |
| `azure_cost_management_export` | Azure Cost Management export, column subset (16 §5.2) | `tests/fixtures/usage/README.md` (P3a) | no — `billing_class: null` always |
| `aws_cur_v2` | AWS Cost and Usage Report 2.0, CSV subset (Parquet deferred) | P4b (this package), citing AWS's CUR 2.0 data dictionary | no — `billing_class: null` always |
| `gcp_billing_export_csv` | GCP detailed billing export, flattened to CSV | P4b (this package), citing GCP's BigQuery export schema docs | no — `billing_class: null` always |
| `litellm_spend_logs` | LiteLLM proxy `LiteLLM_SpendLogs`, one row per request (debt row 8) | Round 4 · Part 2 (L-INGEST), citing LiteLLM's `schema.prisma` and docs — below | no — `billing_class: null` always (prompt_tokens mixes cache hits and misses) |
| `openrouter_activity` | OpenRouter `GET /activity` items, one row per (day × endpoint) (debt row 8) | Round 4 · Part 2 (L-INGEST), citing OpenRouter's API reference — below | tokens yes (4-way), cost no (one figure per row) |
| `passthrough` | already canonical | `domain/ingest.CANONICAL_HEADER` | whatever the file says (nullable) |

### `anthropic_console_csv`

```
date,organization_id,workspace_id,model,service_tier,uncached_input_tokens,
cache_creation_5m_input_tokens,cache_creation_1h_input_tokens,cache_read_input_tokens,
output_tokens,input_uncached_cost_usd,cache_write_5m_cost_usd,cache_write_1h_cost_usd,
cache_read_cost_usd,output_cost_usd
```

**THE TRAP** (05 §2.3.1 corollary, 16 §3.4 item 8): `uncached_input_tokens` is EXCLUSIVE of
every cache field. Delegates to `domain/ingest.anthropicToCanonical` (P3a, already tested)
rather than re-deriving the split. Timezone: UTC, the provider's own Usage & Cost API
convention (docs.anthropic.com) — not corpus-cited, flagged in the P4b report.

### `openai_usage_export`

```
date,org_id,project_id,model,input_tokens,input_cached_tokens,output_tokens,
input_cost_usd,output_cost_usd
```

**THE TRAP, the other direction:** `input_tokens` is INCLUSIVE of `input_cached_tokens`.
Delegates to `domain/ingest.openaiToCanonical`, which throws if `input_cached_tokens >
input_tokens` for any bucket (`openai-usage.test.ts`'s `trap-negative.csv` fixture exercises
this). Timezone: UTC (OpenAI's Usage API convention, platform.openai.com/docs) — not
corpus-cited, flagged in the report.

### `azure_cost_management_export`

```
Date,SubscriptionId,ResourceGroupName,ResourceId,MeterCategory,MeterSubCategory,
MeterName,UnitOfMeasure,Quantity,CostInBillingCurrency,BillingCurrencyCode
```

No token classification (05 §2.2.3's documented gap). Every row: `billing_class: null`,
`unit: 'usd'` — `Quantity`'s meaning is mixed across meters (PTU reservation-hours vs. PAYG
token counts), so `unit='usd'` is the honest signal that `quantity` is not a token count
here; `cost`/`currency` remain authoritative. `account_ref = SubscriptionId`, `project_ref
= ResourceId` (falls back to `ResourceGroupName` when `ResourceId` is empty — P4b's call,
either is a defensible project-level dimension per `tests/fixtures/usage/README.md`).
`model` is a best-effort regex against `MeterName` for PAYG token meters ("`<model>
Tokens`" → `<model>`); a PTU/reservation meter name does not match and `model` stays
`null` rather than guessing — flagged `[EST]`, P4b's own heuristic.

**Amortised vs. actual cost** (brief deliverable): this pinned column subset carries only
`CostInBillingCurrency`, the actual/as-billed cost. Azure's amortised view needs a second
export scope (`EffectiveCost` under "Amortized Cost"), which this column subset does not
carry — not fabricated here. See `docs/runbooks/azure-rotation.md`.

**Reservation/PTU lines**: flagged via `MeterSubCategory` matching
`/provisioned throughput|reservation/i`; the export gives the charge, never the
utilisation (05 §2.2.1: `ReservationUtilizationSummaries` is a separate API).

### `aws_cur_v2`

```
bill/BillingPeriodStartDate,lineItem/UsageStartDate,lineItem/UsageAccountId,
lineItem/ProductCode,lineItem/UsageType,lineItem/ResourceId,lineItem/LineItemType,
lineItem/UsageAmount,lineItem/UnblendedCost,lineItem/CurrencyCode,
reservation/ReservationARN
```

CSV subset of CUR 2.0 (docs.aws.amazon.com/cur — data dictionary); real CUR is Parquet on
S3, deferred per this build's deviation table (`docs/debt-register.md`) — a customer can
export CSV from the CUR console or convert their Parquet objects before sending. No token
classification; `billing_class: null`, `unit: 'usd'`, same convention as Azure/GCP.

**Bedrock model mapping**: `lineItem/UsageType` is modelled as
`<region>-<op>:<bedrock-model-id>` — P4b's own convention for this package's fixtures,
**flagged `[EST]`** (not verified against a live CUR export). No `':'` → `model: null`.

**Restatement** (05 §2.2.2: "AWS restates the CUR for up to ~3 days... Ingest is therefore
idempotent and versioned"): this adapter carries **no `statement_version` field** — the
corpus's own canonical row (16 §5.2) has none. `domain/ingest.naturalKey` +
`domain/ingest.compareReload` already model a restatement as the SAME natural key with a
CHANGED cost; `aws-cur.test.ts` parses `sample.csv` and `restated.csv` (same dimensions,
one row's `UnblendedCost` changed) and asserts identical keys, non-zero cost delta.

### `gcp_billing_export_csv`

```
usage_start_time,usage_end_time,billing_account_id,project_id,service_description,
sku_description,location_region,usage_amount,usage_unit,cost,currency,credit_amount,
credit_description
```

Flattened subset of GCP's detailed billing export
(cloud.google.com/billing/docs/how-to/export-data-bigquery-tables/detailed-usage), which
nests `credits` as a repeated field per usage row — this CSV shape represents each credit
as its own row instead. No token classification, and (deliberately) **no model guess**:
`model` is always `null` — `sku_description` free text has no comparably narrow, defensible
pattern to key off the way Azure's "`<model> Tokens`" meter name does; an honest `null`
beats a wrong regex (16 §5.2's discipline). `billing_class: null`, `unit: 'usd'`.

**Credits as negative lines** (16 §5.2): a row whose `credit_amount` is non-zero IS a
credit line — its canonical `cost` is `-abs(credit_amount)`, regardless of the sign GCP
reports (credit magnitudes are positive "amount credited" figures). The sample fixture's
credit row carries an empty `project_id` (GCP CUD/SUD credits are commonly
billing-account-level, not project-scoped) so its `naturalKey` never collides with a usage
row for the same project/day.

`earliest_available` (05 §2.2.2: "GCP detailed export gives nothing before the day it was
enabled") is a connector-level fact (`FetchWindow.earliestAvailable`,
`adapters/types.ts`) — a CSV file cannot assert this about itself. Flagged in
`docs/runbooks/gcp-rotation.md` as a customer-communication concern, not adapter logic.

## Gateways (debt-register row 8)

A gateway sits between the customer and the provider. Its export is a second view of usage
the provider also reports, so three rules hold for both adapters below:

1. **The gateway is `provider`** (`litellm`, `openrouter` — `PROVIDER_KIND` carries both), and
   the upstream that served the request goes to `usage_line.served_provider` verbatim, as the
   gateway names it (`custom_llm_provider`, `provider_name`); null when one bucket was served
   by more than one. `account_ref` is a constant (`litellm`, `openrouter`): neither export
   names a provider account, and a constant keeps the upload's
   `source_id = csv:<adapter>:<account_ref>` (`lib/actions/register/csv.ts`) stable across
   files, so an overlapping reload dedupes rather than loading the same day twice.
2. **Native token counts are preferred; the gateway's normalised count goes to
   `qty_reference`; nothing is ever recounted without the text.** Each row carries
   `qtyReference` (`types.ts` `GatewayRow`), which `IngestLine` writes to
   `usage_line.qty_reference` and `tokenizer_delta_pct` reads. Neither pinned export carries
   a second, normalised count beside the provider's own, so `qtyReference` is null on every
   row today. Nothing in this package has the request text, so nothing here tokenises
   (`tests/unit/adapters/csv/index.test.ts` fails on a tokenizer import). OpenRouter's
   per-generation record does carry both (`native_tokens_prompt` beside `tokens_prompt`,
   API reference `GET /generation`), but it is fetched one id at a time and has no
   documented export of many records at once, so no adapter reads it.
3. **A cost that the export does not split by class rides an unclassified line**
   (05 §2.2.3). Token lines that cannot all be classified are not classified at all: a whole
   day's money over a partial dTok would inflate `mv_effective_price`'s rate. Check 9
   ("classified for ≥60% of cost", soft) therefore reads 'derived' on every gateway file,
   which is true.

Neither vendor documents a ready-made CSV of these records (LiteLLM: none; OpenRouter: the
Activity page's "Export to… CSV" exists but its columns are not documented). Each adapter
therefore pins the vendor's DOCUMENTED record — a table or an API item — written out as CSV
under exactly the vendor's field names. No column below is ours.

### `litellm_spend_logs`

```
request_id,startTime,model,model_group,custom_llm_provider,team_id,prompt_tokens,
completion_tokens,total_tokens,spend,cache_hit
```

**Cited from** (read 12 Oct 2026):

- `schema.prisma`, `model LiteLLM_SpendLogs` — github.com/BerriAI/litellm at commit
  `d36b66e19ebd2cfc2728ac6e50cacee3e902fbd0` (9 Oct 2026). Every column above is a column
  of that table, spelled as the table spells it (`startTime` is camelCase there).
- docs.litellm.ai/docs/proxy/cost_tracking ("Spend Tracking"): the spend-log entry lists
  `team_id`, `model_group`, `spend` ("Spend in $"), `total_tokens`, `completion_tokens`,
  `prompt_tokens`; spend comes from LiteLLM's model cost map ("LiteLLM automatically tracks
  spend for all known models").
- docs.litellm.ai/docs/completion/prompt_caching: `prompt_tokens` are "all prompt tokens
  including cache-miss and cache-hit input tokens".
- docs.litellm.ai/docs/proxy/logging_spec (StandardLoggingPayload): `model` is the "Model
  name sent in request", `model_group` the group it was routed through, `cache_hit`
  "Whether cache was hit".

**How to produce the file:** the table, or `/spend/logs/v2` rows (same names), written as
CSV with this header — e.g. `\copy (select request_id, "startTime", model, model_group,
custom_llm_provider, team_id, prompt_tokens, completion_tokens, total_tokens, spend,
cache_hit from "LiteLLM_SpendLogs" where …) to 'spend.csv' csv header`.

**Mapping.** Buckets are the UTC day of `startTime` × `team_id` (→ `project_ref`) × `model`
(else `model_group`); per-request rows are summed (check 6 refuses a duplicate natural key,
which the per-request shape would be). One line per bucket, `billing_class: null`:
`unit: 'token'`, quantity = Σ(prompt_tokens + completion_tokens) of requests that reached a
provider, cost = Σ spend; a bucket of priced cache hits alone is a `unit: 'usd'` line.

- **No classification.** The columns cannot separate cache reads from uncached input, and
  classifying the output alone would put the day's spend over a partial dTok.
- **LiteLLM cache hits** (`cache_hit` true) never reached a provider: their tokens are left
  out, their spend (whatever LiteLLM recorded) kept. `cache_hit` is text in the table;
  `true`/`false`/`none`/empty are read, anything else is refused.
- **Spend is LiteLLM's estimate**, priced from its own cost map, not the provider's invoice.
  Every parse says so in `warnings`, and that loading this file and the same provider's own
  export for one window counts the usage twice.
- **Time.** `startTime` is a Prisma `DateTime`, held in UTC. `T` or a space, an optional
  fraction and an optional UTC designator (`Z`, `+00`, `+00:00`) are read as a string
  split; any other offset is refused, never shifted. **[EST]** — the UTC storage is the
  ORM's convention, not a sentence in LiteLLM's docs.
- Refused outright: a `request_id` seen twice (a doubled export doubles its spend), a
  negative or non-finite `spend`, a count that is not a non-negative integer.
- `total_tokens ≠ prompt_tokens + completion_tokens` is counted in `warnings`; the two
  parts are what is summed.
- **Not read:** `metadata` (where the proxy keeps the provider's raw usage object, cache
  splits included) — its keys are not documented, so reading them would be inventing
  columns. A LiteLLM recount (the proxy tokenises locally when a provider sends no usage)
  is not distinguishable in these columns; the docs do not say which rows it applies to.

### `openrouter_activity`

```
date,model,model_permaslug,endpoint_id,provider_name,usage,byok_usage_inference,
requests,prompt_tokens,completion_tokens,reasoning_tokens,cached_tokens
```

**Cited from** (read 12 Oct 2026):

- openrouter.ai/docs/api/api-reference/analytics/get-user-activity — `GET /activity`,
  activity "grouped by endpoint for the last 30 (completed) UTC days";
  management key required. The header is the `ActivityItem` required list in the
  reference's order. `usage` is "Total cost in USD (OpenRouter credits spent)";
  `byok_usage_inference` "BYOK inference cost in USD (external credits spent)";
  `cached_tokens` "Total prompt tokens read from the provider prompt cache (cache hits)",
  generally a subset of `prompt_tokens` but able to exceed it for replayed response-cache
  hits. `workspace_id` appears only with `group_by=workspace` and is not in this header (a
  file with it fails check 1).
- openrouter.ai/docs/guides/administration/activity-export: reasoning tokens are "included
  in completion tokens for billing"; BYOK spend is "estimated from market rates".
- openrouter.ai/docs/guides/administration/usage-accounting: "Token counts are calculated
  using the model's native tokenizer".

**How to produce the file:** the `/activity` response's `data` items written as CSV with
this header. The Activity page's own CSV export is **not** accepted: its columns are not
documented, so pinning them would be guessing.

**Mapping.** Buckets are `date` × `model` (OpenRouter's slug, verbatim — never rewritten
into another catalogue's name, so `price_point` and `model_grade_map` resolve it only when
they carry the slug); the per-endpoint rows of one model on one day are summed. A bucket
becomes `input_uncached` (prompt − cached), `input_cache_read` (cached), `output_visible`
(completion − reasoning) and `output_reasoning` (reasoning) token lines at cost 0, plus one
unclassified `unit: 'usd'` line carrying Σ `usage`. The four token lines add back to
Σ(prompt + completion) exactly.

- **Withheld split.** A bucket with any row where cached > prompt or reasoning >
  completion, or with any BYOK spend, is one unclassified `unit: 'token'` line carrying
  its tokens and its cost — no partial dTok under the whole day's money.
- **BYOK.** `byok_usage_inference` is never cost: it estimates money paid to another
  provider, whose own export carries it. `cost` is `usage`, what OpenRouter charged; the
  file's BYOK total is stated in `warnings`.
- **Refused outright:** an `endpoint_id` twice on one `date`, a negative or non-finite
  amount, a count that is not a non-negative integer, an empty `model`,
  `model_permaslug` or `endpoint_id`, a date that is not a calendar day.
- `requests` is checked for shape and not stored (no `unit: 'request'` line).

### `passthrough`

The file IS the ten-column canonical CSV (`domain/ingest.CANONICAL_HEADER`). Identity
function: each row goes through `domain/ingest.CanonicalRowSchema.safeParse` directly, no
mapping. An empty cell in a nullable column (`project_ref`/`model`/`billing_class`) becomes
`null`, never the literal string `""`.

## Timezone convention

Every real-provider adapter declares a fixed `TIMEZONE_CONVENTION` (all `'UTC'` in v0,
each provider's own daily-bucket boundary per its own usage/billing API documentation —
**not** a figure the corpus states; flagged `[EST]`/documented-choice in the P4b report).
`opts.timezone` is accepted for `CsvAdapter` interface compliance and recorded in
`warnings` when it differs from the declared convention, but does not shift `occurred_on` —
these sources already commit to a day boundary before the export is generated. Only
`passthrough` is inert to `opts.timezone` in a different sense: the file already carries
`occurred_on` as an explicit date, chosen by whoever built the export.

## What is NOT handled here (said out loud)

- **Parquet** for `aws_cur_v2` — CSV subset only, per this build's deviation table.
- **Azure amortised cost** — a second export scope this column subset does not carry.
- **GCP model attribution** — no billing-only signal reliable enough to key off.
- **Gateway class splits** — LiteLLM's cache split lives in undocumented `metadata` keys;
  OpenRouter reports one cost per row. Both stay unclassified where the export is silent.
- **OpenRouter's Activity-page CSV** and **per-generation records** — the first has no
  documented columns, the second no documented export of many records at once.
- Multi-currency **conversion** — check 3 (one currency per file) is enforced as a warning
  here; the corpus's Hard block for "check 3" fires downstream, when `domain/ingest.validate`
  runs over the ingest window with full context (`today`, `pricePoints`, `previousLoad`,
  `statedInvoice`) that a bare `CsvAdapter.parse(file, opts)` call does not receive.
