# `tests/fixtures/usage/` — CSV shapes for the P4b parsers

Small, deterministic fixtures. Column names are held stable on purpose — P4b's real CSV
adapters (`adapters/csv/*`) target exactly these shapes, so a column rename here is a
breaking change for that package, not a free edit.

## `passthrough.csv`

Already canonical — the ten-column shape from `domain/ingest/canonical.ts`
(`CANONICAL_HEADER`), verbatim from the worked example in corpus `16-technical-execution-
plan.md` §5.2:

```
occurred_on,provider,account_ref,project_ref,model,billing_class,quantity,unit,cost,currency
```

`billing_class` is `input_uncached | input_cache_read | input_cache_write_5m |
input_cache_write_1h | output_visible | output_reasoning | embedding_input | image_input |
audio_second | tool_call_metered | container_hour | ` (empty = unclassified, legal). The
`passthrough` adapter is the identity function: parse each row with
`domain/ingest.CanonicalRowSchema` directly, no mapping.

## `anthropic_console.csv`

Shaped like an export from the Anthropic Console's Usage tab (05 §2.2.1: "Usage by API
key / workspace / model, daily granularity; cost report daily"), one row per
`(date, workspace, model)` bucket, pre-joined against the cost report so every token class
carries its own cost — this is what `domain/ingest.anthropicToCanonical` (which takes the
same shape as a JSON `AnthropicUsageReport`) expects the CSV parser to produce before
mapping:

```
date,organization_id,workspace_id,model,service_tier,uncached_input_tokens,
cache_creation_5m_input_tokens,cache_creation_1h_input_tokens,cache_read_input_tokens,
output_tokens,input_uncached_cost_usd,cache_write_5m_cost_usd,cache_write_1h_cost_usd,
cache_read_cost_usd,output_cost_usd
```

**`uncached_input_tokens` is EXCLUSIVE of every cache field** — the reconciliation trap
(05 §2.3.1 corollary; 16 §3.4 item 8). A parser that sums `uncached_input_tokens +
cache_creation_5m_input_tokens + …` to get "total input" is doing the right thing; a
parser that folds the cache counts INTO `uncached_input_tokens` before this file is built
would double-count on the way out.

## `openai_usage_export.csv`

Shaped like OpenAI's organization Usage + Costs export (05 §2.2.1), one row per
`(date, project, model)` bucket:

```
date,org_id,project_id,model,input_tokens,input_cached_tokens,output_tokens,
input_cost_usd,output_cost_usd
```

**`input_tokens` is INCLUSIVE of `input_cached_tokens`** — the other direction of the same
trap. `domain/ingest.openaiToCanonical` derives `uncached = input_tokens -
input_cached_tokens` and splits `input_cost_usd` between the two classes (see that
module's comment for the split method — OpenAI's cost line is blended, not itemised by
class the way Anthropic's is).

## `azure_cm_export.csv`

A column SUBSET of a real Azure Cost Management export (the full export carries far more
columns; 16 §5.2 calls this adapter `azure_cost_management_export`, columns subset):

```
Date,SubscriptionId,ResourceGroupName,ResourceId,MeterCategory,MeterSubCategory,
MeterName,UnitOfMeasure,Quantity,CostInBillingCurrency,BillingCurrencyCode
```

Deliberately carries **no token classification** — this is 16 §5.2's documented gap
verbatim: "an Azure or GCP export gives you a cost line with no token classification at
all, and the honest representation is an unclassified row." A parser targeting this shape
maps every row to `billing_class: null`, `unit: 'usd'` (Azure PTU reservation hours are a
capacity charge, not a token count), `quantity` = `Quantity`, `cost` = `CostInBillingCurrency`,
`currency` = `BillingCurrencyCode`. `account_ref` = `SubscriptionId`, `project_ref` =
`ResourceId` (or `ResourceGroupName` — P4b's call; either is a defensible project-level
dimension and the corpus does not choose between them for Azure specifically).

## Deterministic by construction

Every fixture is hand-built, not sampled — same three dates (2026-08-14/15/16), same
account/project identifiers reused across files so a cross-provider attribution fixture
can join on them later if a package needs one. None of these numbers are real customer
data; the Anthropic bucket's numbers are the corpus's own worked example (16 §5.2).
