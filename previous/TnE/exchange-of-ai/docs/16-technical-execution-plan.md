# Zero to T&E Register v0 — the three-week technical plan

**Version:** 1.0
**Prepared:** 26 August 2026
**Status:** Build spec. This is the document you open tomorrow morning.
**Companions:** `05-prd.md` (the 30-month system), `13-resolving-the-open-tensions.md` (why price matters as much as volume), `01-strategy-teardown.md` (why any of this).

**Who this is for.** One technical founder. No engineering team. No code. Twenty-one days to a real number from a real design partner's real data, and eight weeks to something you can demo cold.

**Relationship to the PRD.** Doc 05 is correct and you should not argue with it. It is also a thirty-month document: seven-plus tables, ten connectors, a Monte Carlo forecast with a rolling-origin backtest, a benchmark corpus labelled by external counsel, SOC 2 Type II. Every line of it earns its place *eventually*. This document is the three-week cut, and its job is to say **no** on your behalf so that on day 4 you are not quietly building a matching engine.

Where this plan and the PRD disagree, the PRD wins at month 9 and this plan wins at day 21. Every deliberate divergence is logged in §11 with the trigger that ends it.

---

## 1. The scoping principle

> **v0 exists to produce ONE number, for ONE company, from ONE provider's data, and to be believed when it does.**
>
> Everything that does not serve that sentence is cut.

Read the second clause as hard as the first. The number is easy; being believed is the product. A stranded-value figure a CFO cannot reconcile against their own invoice is worth less than no figure at all, because it costs you the meeting *and* the credibility.

Five things follow mechanically, and they are the whole plan:

**1.1 One number means one customer's data end to end, not a platform.** No multi-tenancy, no self-serve onboarding, no accounts, no roles. You are the operator; the customer's interface is a call with you and a PDF. Tenancy exists as a `tenant_id` column — retrofitting that column is a rewrite — and as nothing else.

**1.2 Being believed means a reconciliation harness before a dashboard.** The highest-value component in v0 is the job that sums your normalized cost over a calendar month and compares it to the customer's invoice. Agree to 0.5% and every downstream number inherits the trust; miss it and nothing else you built matters. Day 6 — before the forecast, before the report.

**1.3 One provider means the *ingest core* is provider-agnostic and exactly one *adapter* exists.** Every connector in this system, forever, compiles down to the same row shape. Write it once and the second adapter is two days rather than two weeks.

**1.4 The most important input is not in any API.** Commitment terms — amount, term, rollover, overage basis, exit cost — live on an Order Form PDF. Not a gap to engineer around; the shape of the problem (§4). v0 is built around a human reading a contract, and that turns out to be a feature.

**1.5 Anything that cannot be finished and *tested* inside 21 days is cut, even if it is correct.** `strand-v1` is a better forecast than anything here, and it cannot be validated with one customer because its ship gate is a backtest over ≥15 real commitments. An unfalsifiable forecast is not progress, it is decoration with a p-value. Ship what you can defend on a whiteboard; log the trigger that earns the better one.

**1.6 The Desk runs in parallel from week one, and almost none of it is in this plan.** Every day counted in §9 is engineering time on the Register. The reclamation desk starts on day one and needs no software at all — a brokered trade needs a phone, an Order Form and the provider's account team, not a product — so it does not compete for any of the twenty-one days below. It matters to this document in exactly one direction: **the eighth-week bar is the first print**, a provider-consented, both-sides-countersigned deal that enters `market_reference` as a **`desk_brokered`** row at rank 1b, full weight (`04-market-and-contract-specification.md` §8.2–8.3, `14-yc-roadmap.md` §0). Capturing that row is the desk's **only** engineering dependency in the whole plan — the enum value in §7 and one INSERT, scheduled day 10 (§9, week 2), well before there is a print to put in it. Nothing else about the desk waits on engineering, and nothing in §9 waits on the desk.

**The failure mode to fear.** Not that you build the wrong thing — that on day 9 the schema is elegant, the connector framework is pluggable, the job queue is generic, and no customer data has ever touched the system. Doc 05 names the same failure at a different scale: *"the single most likely way this fails is that Layer 2 is more fun than Layer 0."* At three weeks the equivalent is that infrastructure is more fun than a spreadsheet reconciliation. Book the day-15 customer call now, before you write a line.

---

## 2. What v0 is, and what it is not

Aggressive by design. "Never" below means never in this form, not never in the company.

| PRD feature | v0 | Rationale |
|---|---|---|
| **Anthropic connector** (Admin Usage + Cost API) | **In** — week 1 (`14-yc-roadmap.md` W1 ships both connectors by Fri 4 Sep) | The one live API. See §4 for why this one. |
| **CSV / export upload** | **In** — day 3, before any connector | The universal fallback and the fastest path to real data (§5). |
| OpenAI connector | **Week 1–2** — the roadmap of record puts both connectors in W1; this document previously said weeks 4–5 | Same shape as Anthropic + one cache-accounting trap. Cheap once the core exists. |
| AWS CUR + Bedrock | Week 7+ | Parquet, S3 role assumption, 3-day restatements, no token counts without invocation logging. Three days of work for data you can get as a CSV in ten minutes. |
| Azure Cost Management + PTU | Week 7+ | Best commitment data in the market (`ReservationUtilizationSummaries` is the *only* real utilization API anywhere). Worst auth: Entra app registration at billing-profile scope, which is a two-week procurement conversation, not a two-hour build. |
| GCP Billing export + Vertex | Week 8+ | Detailed export is **not backfilled**. A partner who enables it today gives you zero history, and history is the product. CSV their existing export instead. |
| LiteLLM / OpenRouter / Portkey / Helicone import | Deferred | These are the *good* data (per-request, cache classes, `served_provider`). They are also the data almost nobody has yet. Take them as CSV if a partner happens to have them. |
| Reference-tokenizer recount (`o200k_base`) | **Deferred** | Requires request/response text, which requires gateway logs, which v0 does not ingest. `qty_reference` stays NULL. |
| Substitution / tokenizer-drift detection | Deferred | Downstream of the recount. |
| dTok normalization | **In**, as `dtok-v0` (§6.1) | Simplified weights, static grade map, several classes folded. |
| Grade differential table | **Never in v0** | Requires a cross-tenant panel. You have one tenant. A differential computed from n=1 is a lie with a decimal point. |
| Stranding forecast | **In**, as `strand-v0` (§6.2) | Closed-form, deterministic, no Monte Carlo. |
| `strand-v1` (Theil–Sen + block bootstrap + jump process) | Deferred to ≥3 tenants × ≥120 days | Its ship gate is a backtest you cannot run. |
| Price-spread engine | **In**, as `spread-v0` (§6.3), **rate-only headline** | Committed realised rate vs published list. Dollar headline suppressed — 100% `posted_rate` basis. |
| `market_reference` table | **In**, empty-ish, seeded with posted rates | Thirty lines now, six months of head start later. The single best "do it anyway" in this plan. |
| Lease classification (`lease-v1`) | **Screen only** (§8, section 7) | A one-line IFRS 16 B20 verdict derived from `commitment.kind`, labelled *draft, unreviewed*. The B9–B31 tree and the counsel-labelled corpus are month 3+. |
| The four output numbers | ①②③④ **all in**, ④ single-tenant only | ④ without a panel is "your blended $/M dTok," not "vs the market." Say so on the page. |
| Alerting (8 alert types) | **Never in v0** | You have one customer and a phone. Alerts are a product for the tenant you cannot call. |
| Weekly digest email | Deferred to week 6 | |
| Web dashboard / SPA | **Never in v0** | The deliverable is one server-rendered HTML page and its PDF. This is the biggest single saving in the plan. |
| Auth, SSO, SCIM, MFA, user accounts | **Never in v0** | One signed expiring URL per report run (§10). There is no login because there is no user table. |
| Multi-tenancy / RLS policies | `tenant_id` column **in**; policies week 4 | The column is non-negotiable; the policies are a 20-line migration you write before tenant #2 exists. |
| KMS envelope encryption | Deferred; secret-store reference instead (§10) | v0 stores a secret *name*, never a value. This satisfies the floor at a fraction of the build. |
| Audit chain (`audit_event`) | **In**, day 1 | Forty lines. Impossible to backfill. Closes enterprise deals. |
| Job queue / workers | **Never in v0** | Cron invoking a CLI. `SELECT … FOR UPDATE SKIP LOCKED` arrives with tenant #3. |
| Real-time anything | **Never** | Billing data is a daily-grain, 8–24h-lagged, restated-for-three-days artefact. There is no real-time signal to be had. Designing for one is inventing a requirement. |
| Table partitioning | Deferred | One tenant is ~100k rows. Partitioning 100k rows is cosplay. |
| Backtest harness | Deferred, **but the output row shape is fixed now** | `report_run` stores enough that a future backtest can grade v0 against v1 on the same table. |
| Marketing-copy lint (`05-prd.md` §0.3 allowlist) | **In**, week 1 — a two-hour job and a W1 item in `14-yc-roadmap.md`; this document previously said day 13 |
| **`fmt-v0` number formatter** (`05-prd.md` §2.11) | **In — day 11**, before the first rendered figure. Ninety minutes. Includes the `tr_TR` locale golden-file test | Cheap now; a full copy re-review later. |

**The one line to argue with.** If your first partner's spend is 80% Azure, "Anthropic first" is wrong for *you* — but the fix is not "build the Azure connector in week 1," it is **CSV**. Take their Cost Management export, normalize it, and build the live connector in week 7 when it is a convenience rather than a blocker. §4 is about which live API to build *first*; §5 is about which data to have *first*. Different questions, different answers.

---

## 3. The stack, opinionated and justified

Four constraints govern every choice: **one developer**, **three weeks**, **financial data that has to be exactly right**, **no ops work**. A fifth is implied: nothing here may become a migration you regret at month nine.

### 3.1 The choices

| Layer | Choice | The one-line case |
|---|---|---|
| Language | **Python 3.12** | The work is numerics-shaped. `numpy`, `scipy`, `pandas`, `tiktoken`, `pyarrow` are all Python-first, and 3.12 has universally mature wheels — you cannot afford an afternoon compiling `scipy` on 3.14. Same pin as the PRD, so there is no fork later. |
| Packaging | **`uv`** + `uv.lock` | Fast enough that you never batch dependency changes, and the lockfile carries integrity hashes, which is half of §10 item 5 for free. |
| Web | **FastAPI + Jinja2, server-rendered** | Perhaps eight routes. No React, no Next.js, no build step, no API client generation, no CORS. |
| DB | **PostgreSQL 17** (Neon) | See below. Non-negotiable. |
| DB access | **`psycopg` 3 + plain SQL + Pydantic row models. No ORM.** | See below. |
| Migrations | **Numbered `.sql` files + a 30-line runner** | The schema *is* the specification here. You want to read it as SQL. |
| Numerics | **`numpy` + `pandas`** | Polars is better and you do not need better at 100k rows. |
| Charts | **`matplotlib` → inline SVG**, rcParams stripped | Renders inside the PDF engine, no browser, no JS. |
| PDF | **WeasyPrint** | Pure Python, deterministic pagination, no 400 MB Chromium layer, no headless-browser flakiness in a cron job. |
| Hosting | **Fly.io**: one web machine, one cron machine, same image | `fly deploy` from a laptop. No Kubernetes, no Terraform, no VPC diagram. |
| Secrets | **Fly secrets** (`fly secrets set`) | Encrypted at rest, injected as env, never in the repo, never in the DB. |
| Errors | **Sentry**, `send_default_pii=False`, `before_send` scrubber | |
| CLI | **Typer** | Your actual UI for three weeks. |
| Lint / types | **`ruff`**, `mypy --strict` **on `T&E/compute/` only** | Deliberate asymmetry (§3.3). |
| Tests | **pytest**, coverage gate on `T&E/compute/` and `T&E/ingest/` only | |

### 3.2 Where I argue

**Postgres, and specifically not anything else.** This is a ledger problem wearing a FinOps hat. `NUMERIC(20,6)` gives exact decimal arithmetic — a float in a money column surfaces as a 0.6% reconciliation break at month four and costs you a week to find. `EXCLUDE USING gist` over `tstzrange` makes overlapping rate-card windows *structurally impossible*, converting a class of silent double-counting into a failed INSERT. `GENERATED … STORED` keeps derived columns where they cannot drift from the code. `REVOKE UPDATE, DELETE` makes append-only a grant, not a convention. RLS waits for you in week 4 with no new infrastructure.

Against the alternatives: SQLite is tempting for a single-tenant v0 and wrong — no `NUMERIC`, no exclusion constraints, no RLS, and you would migrate under deadline pressure exactly when you first have real customer data. A document store discards every invariant above. DuckDB is an analytics engine, not a system of record. TigerBeetle is right at 10⁵ transfers/second and you will not see 10³ for years.

Hosted on **Neon**, for branching (`neon branch create replay-2026-08` before re-running an ingest against real data is worth the subscription), PITR and scale-to-zero. If a partner's procurement demands a named region and a hyperscaler DPA, move to RDS — it is a connection string. Do not let that possibility make you build on RDS today.

**No ORM — a correctness argument, not a speed one.** Every meaningful query here is analytic: window functions over daily series, `GENERATED` columns, range overlaps, `GROUPING SETS` for the rollups. An ORM expresses these badly and you end up reading generated SQL to check it means what you meant. The thing you must be exactly right about is arithmetic over money, so write the arithmetic where you can see it: `psycopg` 3 with `row_factory=class_row(Model)` gives typing without a mapping layer.

**FastAPI without a frontend framework.** The deliverable is a report; a report is a document; documents are HTML. React would add a build pipeline, a dev server, an API contract, a serialisation layer and a second language, for a page with two charts and no interactivity. Next.js is the eventual answer, and the eventual answer is week 10.

**WeasyPrint over Playwright.** Its CSS support stops short of grid subtleties and you will fight it once — but it is a pip install with no browser binary, paginates deterministically, and runs in a 200 MB image inside a cron job. Playwright is the escape hatch when the design outgrows it.

**Cron, not a queue.** Fetch yesterday, normalize, recompute, render, once a day. A queue buys retries and concurrency you do not need and costs a broker, a worker, a dead-letter policy, and debugging you cannot do at 11pm. When you need it, it is `pgmq` on the Postgres you already run.

### 3.3 Where I optimise for speed, out loud

- **`mypy --strict` on `T&E/compute/` only.** The numerics get strict typing because a unit confusion between dollars and dTok is the bug that ends a customer relationship. The renderer does not, because a `None` in a Jinja template is a visible blank, not a silent wrong number.
- **Test coverage is deliberately lopsided.** Near-total on `T&E/compute/` and `T&E/ingest/`; nearly zero on the report renderer. You will look at every page of every report by hand for months.
- **One flat `usage_line` table** instead of the PRD's `usage_event` / `normalized_usage` split, duplicating the raw payload across billing classes (§7).
- **A static model→grade YAML** instead of measured grades.
- **A hand-set autocorrelation constant** in the forecast (§6.2), named and flagged in the output.
- **No queue, no partitioning, no RLS policies, no KMS envelope, no auth.**

### 3.4 Where I refuse

These cost hours, not days, and each is a class of bug you cannot recover from once real numbers have left the building:

1. **`NUMERIC` for every money and quantity column. No floats. Ever.** Including in Python: use `decimal.Decimal` at the boundaries and only convert to `float` inside the forecast, where you are doing statistics rather than accounting.
2. **A currency column beside every money column, from day one**, even though v0 is USD-only. Doc 05 is right that retrofitting currency into a ledger is a rewrite, and the TRY constraint is a hard product requirement later.
3. **Idempotent ingest keyed `(source_id, source_line_id, statement_version)`.** Re-running any window must produce zero new rows and zero cost delta. Restatements insert a new version; nothing ever `UPDATE`s a usage row.
4. **`REVOKE UPDATE, DELETE ON usage_line FROM app_rw`.** Append-only enforced by grant.
5. **The `EXCLUDE USING gist` constraint on `price_point`.** Twelve lines of DDL that make an entire bug class impossible.
6. **The 0.5% reconciliation gate blocks report generation.** Not a warning. The renderer refuses to produce a customer-facing dollar figure if the month's reconciliation is outside tolerance, and prints the delta instead.
7. **Immutable `report_run` rows.** A customer will dispute a number four months from now. You must be able to reproduce exactly what you told them, from stored inputs, without re-fetching anything.
8. **The two cache-accounting fixtures.** Anthropic's `input_tokens` is *exclusive* of the cache fields; OpenAI's is *inclusive*. Getting this backwards mis-bills by exactly the cache size, which on a 100k-token cached prefix is a three-order-of-magnitude error. Two pinned fixture tests, one per provider, that fail CI on a sign flip. Write them on day 5.
9. **No credential in the database, in a log, or in CI (§10).**

---

## 4. The data reality

This is the section most plans skip, and it is why most plans slip. Here is what each provider actually gives you, what it withholds, and what a human therefore has to type.

### 4.1 The honest matrix

| Provider | Auth cost to *the customer* | What the API gives you | What it hides | Commitment terms available programmatically? |
|---|---|---|---|---|
| **Anthropic** | Paste an org-scoped Admin key. Five minutes, on the call. | Usage by API key / workspace / model, daily. `input_tokens`, `cache_creation_input_tokens` **split 5m/1h**, `cache_read_input_tokens`, `output_tokens`. A separate daily **cost** report at the same grain. | Credit balance and expiry are **console-only**. Batch vs standard is inferable only where a service-tier field is present. Reasoning tokens are not separated from output. | **No.** Priority Tier terms and enterprise minimums are contractual. |
| **OpenAI** | Paste an org-scoped Admin key with `api.usage.read`, `api.costs.read`. Five minutes. | Usage buckets hourly/daily by project + model; costs daily. Per-model input/cached/output. | `input_tokens` is **inclusive** of `cached_tokens` — the opposite convention to Anthropic. `reasoning_tokens` appear in response bodies but **not reliably in the usage aggregate**. Cache-write TTL is not exposed. | **No.** Minimum commitment, expiry, and Guaranteed Capacity allocations exist only on the Order Form. |
| **Azure Cost Management + Foundry** | Entra app registration, `Cost Management Reader` at billing-account or MCA-billing-profile scope, plus `Reader` on the Foundry resource. **Days to weeks**, because billing scope needs someone senior. | Daily amortised and actual cost. Reservation order, term, expiry. And uniquely, **`ReservationUtilizationSummaries` — an actual utilization percentage**, the only one in the industry. | Model-level token counts need Foundry diagnostic settings enabled by the customer. | **Partially, and it is the best in the market** — the reservation object carries term and expiry. But the terms that matter commercially do not: the **$50,000 rolling-12-month cancellation cap is reservations-wide across the billing profile**, not PTU-specific, and refunds go to the original payment instrument, not out as credit. Neither fact is in any API. |
| **AWS CUR + Bedrock** | Cross-account IAM role with `ExternalId`, `s3:GetObject`/`ListBucket` on the CUR prefix. Days. | Hourly line items in Parquet, `reservation/*` and `savingsPlan/*` columns, RI/SP amortisation, resource tags. | **Bedrock Provisioned Throughput bills hourly regardless of use — the CUR shows the charge and never the utilization.** Token counts are absent unless Bedrock model-invocation logging is on. Restated for ~3 days. | **No.** EDP terms are contractual. |
| **Google Vertex + Billing export** | Service account or workload identity federation, `roles/billing.viewer` + BigQuery Data Viewer on the **detailed** export dataset. Days, plus a customer action. | Per-SKU, per-day, labels, credits as negative lines. | **The detailed export is not backfilled.** Turn it on today and you have data from today. Token counts are not in billing at all; they come from Vertex request logs if enabled. | **No.** GSU commitments appear as *credits*, not as a commitment object. The term and cancellation penalty are contractual. |

### 4.2 The recommendation: build the Anthropic connector first

Five reasons, in order of weight.

**1. It is the only provider whose API returns the decomposition dTok actually needs.** Stage 1 of the normalization scheme explodes a usage line into billing classes. Anthropic hands you `input_tokens`, `cache_creation_input_tokens` **with the 5-minute / 1-hour split**, `cache_read_input_tokens`, and `output_tokens` as separate fields. Nobody else splits the cache-write TTL, and the 5m/1h distinction is a **1.25 vs 2.00** weight difference in the dTok table — a 60% error on that class. For Anthropic, Stage 1 is a field mapping. For every other provider it is an estimation problem with a `data_quality` flag attached. Build the connector where the hard part is free, and learn the shape of the problem before you have to estimate around it.

**2. Auth is a paste, not a procurement cycle.** An admin key is a bearer token the platform lead can mint on the call. Azure billing-profile scope and AWS cross-account roles are conversations with someone not in the room, and a partner who must schedule a second meeting to give you data costs you two weeks. Three weeks does not survive a two-week wait.

**3. It ships usage *and* cost at the same grain, on the same objects.** That is what makes the 0.5% harness buildable on day 6 rather than day 16. AWS and GCP give cost and no tokens; Azure gives cost and tokens in two unrelated systems. Anthropic gives both, keyed the same way.

**4. Commitment structure fits the manual-entry model exactly.** Anthropic enterprise deals are Order Form spend minimums plus Priority Tier commitments — both pure `commitment` rows: amount, term, rollover, overage basis. There is no reservation object you are failing to read, because there is none. Manual entry is the native representation here, not a workaround.

**5. Concentration.** Enterprise LLM API spend splits roughly Anthropic 40% / OpenAI 27% / Google 21%. One connector covering the plurality of a typical partner's spend is the difference between a report that says "here is your position" and one that says "here is 30% of your position."

**The counter-arguments, and why they lose at day 21.** Azure has the only genuine utilization API and the dated 1 February 2027 exchange cliff — the sharpest sales hook in the product — but that value is a Layer 1 restructuring play and its auth cost eats the schedule. OpenAI has Guaranteed Capacity, the only portable non-model-locked instrument in existence, but its API is 80% Anthropic's shape, so it is a two-day job in week 4, and it carries the inclusive-cache trap you would rather meet second. AWS and GCP are file-shaped; the CSV path already covers them.

**And the override.** Whatever your first design partner is heaviest on wins the *data* question. If they are an Azure shop, you take their Cost Management export as CSV on day 15 and you still build the Anthropic connector in week 2 — because week 2's job is to prove the live-ingest path works end to end, and Anthropic is the cheapest place to prove it.

### 4.3 The input no API returns

**Commitment terms are not available programmatically anywhere, at any provider, in any form.** Amount, start, end, rollover-vs-forfeit, minimum draw, overage rate basis, true-up rights, model lock, termination fee. All of it lives on a PDF Order Form negotiated by procurement.

This is not a temporary gap. Finout's finding is the sharpest statement of it: **no AI vendor discloses whether unused committed capacity rolls over or is forfeited.** Not "no API exposes it" — *no vendor discloses it*. There is nothing to integrate with.

So the design must invert. The stranding forecast's single most sensitive input — `ends_on` and `rollover` — is human-entered, and every architectural decision downstream follows from accepting that rather than fighting it.

### 4.4 The manual-entry model for v0

**The artefact: one YAML file per commitment, versioned, with the Order Form attached.**

```yaml
# commitments/acme/anthropic-2026-enterprise.yaml
commitment_id: 9d1f0c6e-...        # stable, generated once
tenant: acme
source: anthropic-org-main
kind: spend_minimum                # prepaid_credit | spend_minimum |
                                   # reserved_throughput | guaranteed_capacity |
                                   # cloud_commit | priority_tier
amount: 2400000.00
currency: USD
starts_on: 2026-04-01
ends_on:   2027-03-31
rollover: forfeit                  # forfeit | rollover | partial_rollover | unknown
model_locked: false
locked_models: null
min_draw_per_period: null
overage_rate_basis: list           # list | contracted | unknown
true_up_right: true
early_cancel_terms: "No termination for convenience. Sec 8.2."
termination_fee_usd: null          # unknown -> spread ceiling suppressed
source_document: s3://te-docs/acme/anthropic-orderform-2026-03-18.pdf
source_document_sha256: 4f2a...
clause_refs:
  ends_on:  {page: 1, quote: "Term: twelve (12) months from the Effective Date"}
  rollover: {page: 2, quote: "Unused Committed Spend shall not carry forward"}
data_quality: verified             # unverified until the customer confirms in writing
verified_by: "deniz@acme.example"
verified_at: 2026-09-15T14:20:00Z
```

A Pydantic model validates it; `T&E commitment load <file>` upserts it and writes an `audit_event`. That is the entire commitment subsystem in v0 — no form, no upload widget, no PDF parser.

**Why a file rather than a UI form.** Four hours instead of two days. It diffs, so "the term was extended in July" becomes a reviewable change with a date. And it is reviewable *by the customer*: paste it into the call, they read it, they correct it — and `clause_refs` forces you to quote the sentence you read each term out of. A form cannot do that.

**The intake ritual, which is the actual product in v0.** Ninety minutes with the design partner. Screen-share their Order Forms. Fill the YAML live, reading each clause aloud and pasting the quote. Anything you cannot find in the document gets `unknown`, not a guess. At the end, they confirm the set in writing, and that confirmation *is* PRD §2.10's acceptance criterion 12.

Two things happen that no automated pipeline would produce. You learn what the contracts actually say — the knowledge Layer 1 is built on, and doc 13's reason bilateral-first is the normal path. And you surface the terms nobody at the customer knew: an overage pegged to list rather than the contracted rate, a rollover clause the platform team never read, a minimum draw per quarter rather than per year.

**Why this is acceptable at v0, precisely.** A commitment portfolio is small (three to eight at a typical mid-market enterprise), changes at renewal rather than continuously, and is stable for the life of the contract. Ninety minutes per customer per year is not a scaling problem at ten customers; it is one at two hundred. The alternative — inferring `ends_on` from a drawdown pattern — is exactly the confident wrong number that kills the product.

**What replaces it, and when.** (1) A web form with document attach and the same `clause_refs` discipline, at ~10 tenants — YAML stops being customer-facing once the customer wants to edit it. (2) LLM-assisted extraction producing a *draft* YAML a human confirms clause by clause, at ~25 tenants — draft, never authoritative, `data_quality` stays `unverified` until a person signs off. (3) Never fully automatic: the PRD's rule that the forecast refuses to run on an unverified commitment survives all three stages.

**One structural consequence, build it in now.** Every attested rate entered during an intake is an `observed_bilateral` row for `market_reference` — a real arm's-length contracted price for a real grade in a real region. It is the seed of the index (§6.3), it costs one INSERT inside a workflow you are already running, and there is no way to accumulate it retroactively.

---

## 5. The CSV fallback path — build this first

### 5.1 Why it is day 3 and not day 18

The fastest route to a real number from a real customer is **"email us your last six months of billing exports,"** not "create a service principal scoped to your MCA billing profile."

Five arguments, and the fifth is the one that decides it:

1. **Sales velocity.** "Send me a CSV" is satisfied from a FinOps lead's desk in ten minutes. An admin credential is a security review, and a security review from a pre-SOC-2 vendor is a two-to-six-week conversation you cannot have inside twenty-one days.
2. **History.** Value is proportional to history length, and the API path often cannot give you any — GCP's detailed export is **not backfilled at all**, and usage endpoints paginate over whatever the provider retains. The customer's existing exports already contain twelve months.
3. **Coverage.** One loader covers every provider on the matrix at once, including the ones whose connectors are weeks of work.
4. **Security posture.** A file of aggregate billing lines is far lower-sensitivity than an admin key. It de-risks the first conversation *and* your own exposure — you cannot leak a credential you were never given.
5. **It forces the right architecture.** If the canonical row shape *is* the CSV row shape, every connector you ever write is a function `Provider → Iterable[CanonicalRow]`, and the ingest core, normalizer, reconciler and forecast are written once. Build the connector first and CSV becomes a bolt-on that shares nothing; build CSV first and the connector is a generator function.

The PRD already calls the generic drop *"the escape hatch — every enterprise has a spreadsheet; ingest it rather than losing the deal."* At v0 it is not the escape hatch. It is the front door.

### 5.2 The canonical row

One header, ten columns, and every adapter targets it.

```csv
occurred_on,provider,account_ref,project_ref,model,billing_class,quantity,unit,cost,currency
2026-08-14,anthropic,org_01abc,platform-api,claude-sonnet-5-20260722,input_uncached,48213904,token,144.64,USD
2026-08-14,anthropic,org_01abc,platform-api,claude-sonnet-5-20260722,input_cache_read,201884430,token,60.57,USD
2026-08-14,anthropic,org_01abc,platform-api,claude-sonnet-5-20260722,input_cache_write_5m,3910228,token,14.66,USD
2026-08-14,anthropic,org_01abc,platform-api,claude-sonnet-5-20260722,output_visible,9944012,token,149.16,USD
```

```python
class CanonicalRow(BaseModel):
    occurred_on:   date
    provider:      ProviderKind
    account_ref:   str                       # org id / payer id / billing profile
    project_ref:   str | None
    model:         str | None                # provider slug, verbatim
    billing_class: BillingClass | None       # None => unclassified, see §5.3
    quantity:      Decimal
    unit:          Literal["token","second","request","hour","usd"]
    cost:          Decimal
    currency:      constr(min_length=3, max_length=3)
```

`billing_class` is the closed eleven-value enum from the PRD. `None` is legal and *load-bearing*: an Azure or GCP export gives you a cost line with no token classification at all, and the honest representation is an unclassified row that the report counts in dollars and excludes from the dTok denominator, with the exclusion printed.

**Adapters shipped in v0**, each a ~60-line function producing `CanonicalRow`s:
`anthropic_console_csv` · `anthropic_admin_api` · `openai_usage_export` · `azure_cost_management_export` · `aws_cur_v2` (columns subset, Parquet via pyarrow) · `gcp_billing_export_csv` · `passthrough` (already canonical).

Adapter selection is manual: `T&E ingest --adapter azure_cm --source acme-azure-mca file.csv`. No sniffing, no auto-detect — guessing wrong about which column is cost is exactly the failure you cannot detect downstream.

### 5.3 Validation — the gate, not a warning

Run in order; the first hard failure stops the load and prints a report.

| # | Check | Soft / Hard |
|---|---|---|
| 1 | Header matches the adapter's expected schema exactly | **Hard** |
| 2 | Every `occurred_on` parses; no future dates; timezone convention declared per adapter | **Hard** |
| 3 | One currency per file | **Hard** — mixed currency means you were handed two accounts |
| 4 | `cost` and `quantity` parse as `Decimal`; negatives allowed (credits) but counted and reported separately | **Hard** on parse, soft on sign |
| 5 | Date coverage is contiguous; gaps enumerated by date range | **Soft**, but printed on the report's completeness line |
| 6 | Duplicate natural keys within the file | **Hard** |
| 7 | Idempotency: re-load produces 0 new rows, 0 cost delta | **Hard**, asserted in CI |
| 8 | `model` resolves to a `price_point` for ≥90% of classified cost | **Soft** below 90%, **hard** below 60% |
| 9 | Classified share: `billing_class IS NOT NULL` for ≥60% of cost | **Soft** — below 60% the dTok figures are `derived` and the report says so |
| 10 | **Month-total reconciliation** vs the customer's stated invoice total: ≤0.5% pass, ≤2% warn, >2% **block report generation** | **Hard at the report boundary** |

Check 10 is the one that matters, and the one that fails on day 17 for reasons that are never the code: tax lines, invoice-level credits, a second account nobody mentioned, a month boundary in the wrong timezone. Budget a full day (§9). A number you cannot tie to an invoice is a number you cannot defend in the room.

---

## 6. The three computations

### 6.1 `dtok-v0` — normalization, minimum viable

A pure function over a row. No database, no I/O, fully unit-testable, versioned.

```python
# T&E/compute/dtok.py     methodology: dtok-v0
R_OUT = {"G1": 5.0, "G2": 5.0, "G3": 4.0, "G4": 3.0}

BASE_WEIGHT = {
    "input_uncached":       1.00,
    "input_cache_read":     0.10,   # 1.00 for the *delivered* diagnostic
    "input_cache_write_5m": 1.25,
    "input_cache_write_1h": 2.00,
    "embedding_input":      1.00,
    "tool_call_metered":    1.00,
    # output_visible / output_reasoning use R_OUT[grade]
    # image_input / audio_second / container_hour: no dTok in v0 (see below)
}

def dtok(cls: str, qty: Decimal, grade: str, *,
         batch: bool = False, long_context: bool = False,
         delivered: bool = False) -> Decimal:
    if cls in ("output_visible", "output_reasoning"):
        w = Decimal(str(R_OUT[grade]))
    elif cls == "input_cache_read" and delivered:
        w = Decimal("1.00")                       # diagnostic measure only
    elif cls in BASE_WEIGHT:
        w = Decimal(str(BASE_WEIGHT[cls]))
    else:
        return Decimal(0)                          # unmetered in v0; cost still counts
    v = qty * w
    if long_context and cls.startswith("input"):
        v *= Decimal("2.00")
    if batch:
        v *= Decimal("0.50")
    return v
```

**What v0 simplifies, and the bias direction of each.**

| Simplification | Consequence | Bias |
|---|---|---|
| Grade from a **static YAML map** (~40 models), not measured | A grade dispute is a config change, not a data problem | none, but it is an opinion |
| **No reference-tokenizer recount**; `qty_reference` is NULL | No substitution detection, no cross-tokenizer comparability | none within a provider |
| **Reasoning tokens folded into `output_visible`** where not separable | The ρ = 4.0 cap can never bind | Overstates visible output; understates nothing |
| **Cache-write TTL defaults to 5m (1.25)** where not exposed | Anthropic is exact; everyone else assumes | **Understates** dTok on 1h-cache workloads by up to 60% of that class |
| **`context_tier` always `short`** — daily aggregates cannot resolve per-request context | The ×2 long-context multiplier never fires | **Understates** dTok for long-context traffic, therefore **overstates** $/M dTok |
| **Image / audio / container-hour carry no dTok** | Their cost counts, their dTok does not | **Overstates** $/M dTok on multimodal workloads — print the excluded-cost share |

Every one of those is printed in the report's method appendix with its direction. A biased number you have declared the sign of is usable; an undeclared one is not.

**Two numbers, both stored.** `dtok_consumed` (cache reads at 0.10) is the unit of account and the denominator of every price. `dtok_delivered` (cache reads at 1.00) is a Layer-0 diagnostic and never appears in a price. Their ratio is the **cache efficiency ratio**, and it is the most actionable single number the product gives an engineering team. It costs one extra column.

**A sanity check to internalise.** With `R_OUT = 5.0`, a model priced at a 5:1 output:input ratio — the modal frontier shape, e.g. $3/$15 per M — yields the *same* $/M dTok regardless of input/output mix. That invariance is why 5.0 is the weight. If your $/M dTok swings wildly with mix on a 5:1 model, you have a bug, not a finding.

### 6.2 `strand-v0` — the forecast one person can build and defend in a week

The PRD's `strand-v1` is Theil–Sen trend, day-of-week factors, stationary block bootstrap, a level-shift jump process, 10,000 Monte Carlo paths, and a rolling-origin backtest over ≥15 real commitments as its ship gate. Right destination; **unbuildable in week 2 and unvalidatable at n=1.** You cannot tell whether it beats a naive baseline until you have a panel, so building it now is unfalsifiable work.

`strand-v0` is a **closed-form normal approximation to cumulative consumption.** No simulation, no seed, deterministic by construction.

```python
# T&E/compute/strand.py    model_version: "strand-v0.1"
L = 5.0          # autocorrelation inflation factor. A HAND-SET CONSTANT. See weaknesses.
Z90 = 1.2815515681605769

def strand_v0(daily: pd.Series, remaining: Decimal, horizon_days: int,
              step_changes: list[StepChange] | None = None) -> StrandResult:
    if len(daily) < 28:
        return StrandResult(quality="insufficient_history", ...)   # refuse, print run rates only

    mu    = float(daily.tail(28).mean())          # $/day
    sigma = float(daily.tail(56).std(ddof=1))     # $/day
    g28   = float(daily.tail(28).mean() / max(daily.tail(56).head(28).mean(), 1e-9))
    g28   = min(max(g28, 0.5), 2.0)               # clamp: a launch spike is not a trend
    gd    = g28 ** (1.0 / 28.0)

    H   = horizon_days
    cum = sum(mu * gd**t for t in range(H))       # trend-adjusted central path
    for sc in (step_changes or []):               # known announced moves, applied deterministically
        cum += sc.delta_over(H, mu, gd)

    sd    = sigma * math.sqrt(H * L)
    p10, p50, p90 = cum - Z90*sd, cum, cum + Z90*sd
    R     = float(remaining)
    return StrandResult(
        expected_stranded = max(0.0, R - p50),
        stranded_p10      = max(0.0, R - p90),    # high consumption -> low stranding
        stranded_p90      = max(0.0, R - p10),
        p_strand          = NormalDist(cum, sd).cdf(R),      # P(cumulative < remaining)
        required_run_rate = R / H,
        observed_run_rate = mu,
        quality           = "medium" if len(daily) >= 90 else "low",
    )
```

**`strand_lock_date`** — the number that sells the product, because it converts an abstraction into a deadline — is a binary search over dates for the first `d` where `p_strand > 0.95`, advancing `remaining` along the p50 path. Twenty closed-form evaluations. **`exhaustion_date_p50`** is the first `d` where the cumulative p50 path reaches `remaining`, else null.

**Known weaknesses, all of which go in the report.**

1. **Gaussian tails on a right-skewed quantity.** Daily spend is roughly log-normal; a normal approximation understates upside consumption and so **overstates stranding on fast-growing accounts**. The bias runs in the direction that flatters the sales pitch, which is exactly why it must be printed.
2. **`L = 5` is a hand-set constant** standing in for the block bootstrap's autocorrelation structure — a weekly cycle, roughly a five-day effective block. First thing to replace: at ≥3 tenants × ≥120 days, estimate per tenant as `L = 1 + 2·Σ_{k=1..14} ρ_k`. Ten lines.
3. **`p_strand` saturates.** The gap between `remaining` and `H·μ` grows linearly in H while `sd` grows as √H, so `p_strand` sits within a whisker of 0 or 1 for most real commitments. Arithmetic, not a bug — and the reason **`expected_stranded` and `strand_lock_date` are the headline outputs and `p_strand` is not.**
4. **No weekly seasonality.** Harmless for H ≥ 28; material below H ≈ 21, where the forecast is suppressed anyway.
5. **No jump process.** A launch or a price move is not modelled. The substitute is a **manual `step_changes` input** entered at intake (`+40% from 2026-10-01`), which covers the cases you actually know about — most of them, at one customer.
6. **No cold-start pooling.** Below 28 days, refuse: print observed and required run rate side by side, no dollar figure.
7. **Attribution is assumed.** One commitment per source. Multi-commitment drawdown ordering is week 5.
8. **It is unbacktested.** Say so on the page, in that word.

**Upgrade trigger for `strand-v1`:** ≥8 commitments with ≥120 days of history across ≥3 tenants — the point at which the rolling-origin backtest in PRD §2.5 can actually run and tell you whether v1 earns its complexity. `strand-v0` writes the same output row shape, so the backtest grades both on the same table.

### 6.3 `spread-v0` — committed rate vs list, honestly labelled

Doc 13's finding is that the compulsory demand attaches to **price**, not volume: a fixed-rate commitment sitting above a falling market is onerous under IAS 37.68 **at 100% utilisation, with no waste at all.** Testing that needs a forward market rate. **There isn't one.** That is the whole company, and it is also the reason v0 cannot print the number the thesis is built on.

**What v0 computes, all from the customer's own data plus published rate cards:**

1. **Realised committed rate.** `Σ cost_usd where rate_basis='committed' ÷ (Σ dtok_consumed ÷ 1e6)` over the trailing 90 days. In `$/M dTok`. This is a fact, not a forecast.
2. **Same-mix list benchmark.** Replay the identical trailing-90-day usage against today's published list `price_point` rows for the same models. Answers: *is the discount you negotiated still a discount?*
3. **Cheapest-equivalent-grade list benchmark.** The minimum `$/M dTok` at the same grade across all providers in `price_point`, at list, today. Answers: *could you buy this capability cheaper somewhere else right now?*
4. **Obliged units remaining.** `remaining_commitment_usd ÷ realised_committed_rate` — the dTok you will pay for whether or not you draw them.
5. **Blast radius of announced price changes.** Any `price_point` with a future `effective_from` covering ≥5% of trailing-30-day spend, applied to the customer's own mix. Split by committed vs on-demand share, because whether a list move touches you at all depends on `overage_rate_basis` — a contract term from the YAML, not from an API. This is the number that most often surprises a CTO.

**The hard part, on the page rather than buried.** Every reference rate in v0 is `reference_basis = 'posted_rate'` — provider list price. The PRD's own rule suppresses **the dollar headline above an 80% posted-or-modelled basis mix**, because *"a spread computed against provider list price is a comparison to the thing the customer is trying to escape."* v0 is at 100%. So:

- The spread ships as a **rate comparison in `$/M dTok`**, prominent.
- The **dollar total is rendered greyed, in the method appendix**, immediately beside the literal string `reference_basis_mix: {posted_rate: 1.00}` and the sentence *"List-price benchmark, not a market index."*
- The words **"provision," "onerous," "your auditor requires," "guaranteed savings," "lock in"** appear nowhere. That is enforced by the CI lint (§9, day 13), not by memory.

**How posted rate gets replaced.** Three steps with triggers, and the first is free:

| Step | Basis | Trigger |
|---|---|---|
| 0 | **`desk_brokered`** — a provider-consented, both-sides-countersigned Desk deal. **Rank 1b, full weight** (doc 04 §8.2), not a proxy for a print: it *is* a concluded arm's-length transaction. The primary non-posted source until Layer 2 exists | **Week 1–2.** DDL and the INSERT path land day 10, ahead of the first close; the desk itself starts day one and needs no software. |
| 1 | `observed_bilateral` — every attested Order Form rate captured during intake becomes a `market_reference` row | **Now.** One INSERT inside a workflow you already run. |
| 2 | `panel_contributed` — k-anonymised medians per (grade, region, tenor) | ≥5 contributing tenants, no contributor >30% of weight (PRD §6) |
| 3 | `venue_quote` → `venue_print` | Layer 2 |

**Un-suppress the dollar headline** when a (grade, region) tenor bucket's basis mix falls to ≤80% posted/modelled — in practice around five independent `observed_bilateral` rows. Write `market_reference` from day one even though v0 only reads posted rates out of it. Thirty lines of DDL and one INSERT per intake buys six months of accumulated reference data, and there is no way to buy it retroactively.

**And the headline decision this forces.** Doc 13 says price is the stronger hook; this plan puts *volume* at the top of the v0 report. Not a disagreement — a sequencing fact. The stranding number is defensible from one customer's own data; the spread number is not defensible until the reference table carries non-posted basis. Lead with what you can defend, say the price argument out loud in the meeting where it belongs, and put it on the page when the basis mix earns it.

---

## 7. The schema for v0

The PRD specifies sixteen-ish tables across Layer 0. v0 has **six core plus two you build anyway because they cost an hour each and cannot be retrofitted.**

```sql
-- 001_core.sql  ── Postgres 17
-- Assumes: CREATE ROLE app_rw;  the application connects as app_rw.

CREATE TYPE provider_kind AS ENUM (
  'openai','anthropic','google_vertex','aws_bedrock','azure_foundry','manual_csv');

CREATE TYPE billing_class AS ENUM (
  'input_uncached','input_cache_write_5m','input_cache_write_1h','input_cache_read',
  'output_visible','output_reasoning','embedding_input','image_input',
  'audio_second','tool_call_metered','container_hour');

CREATE TYPE commitment_kind AS ENUM (
  'prepaid_credit','spend_minimum','reserved_throughput',
  'guaranteed_capacity','cloud_commit','priority_tier');

CREATE TYPE rollover_treatment AS ENUM ('forfeit','rollover','partial_rollover','unknown');

CREATE TABLE tenant (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug        text NOT NULL UNIQUE,
  display_name text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- source replaces PRD provider_account + connector_credential.
-- NOTE: secret_name is a POINTER into the platform secret store. Never a value.
CREATE TABLE source (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenant(id),
  provider            provider_kind NOT NULL,
  external_account_id text NOT NULL,
  display_name        text NOT NULL,
  adapter             text NOT NULL,           -- 'anthropic_admin_api', 'azure_cm_export', ...
  secret_name         text,                    -- e.g. 'ANTHROPIC_ADMIN_ACME'. NEVER ciphertext, NEVER plaintext.
  granted_scopes      text[] NOT NULL DEFAULT '{}',
  CONSTRAINT read_only_scopes CHECK (
    NOT (granted_scopes && ARRAY['write','admin','billing.write','iam.write','*'])),
  earliest_available  date,
  last_success_at     timestamptz,
  last_error          jsonb,
  UNIQUE (tenant_id, provider, external_account_id)
);

CREATE TABLE commitment (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenant(id),
  source_id           uuid NOT NULL REFERENCES source(id),
  kind                commitment_kind NOT NULL,
  amount              numeric(20,6) NOT NULL CHECK (amount > 0),
  currency            char(3) NOT NULL,
  starts_on           date NOT NULL,
  ends_on             date NOT NULL,
  CONSTRAINT term_ordered CHECK (ends_on > starts_on),
  rollover            rollover_treatment NOT NULL DEFAULT 'unknown',
  model_locked        boolean NOT NULL DEFAULT false,
  locked_models       text[],
  min_draw_per_period numeric(20,6),
  overage_rate_basis  text,                      -- 'list' | 'contracted' | 'unknown'
  true_up_right       boolean,
  termination_fee     numeric(20,6),             -- IAS 37.68 exit-cost cap; null => spread ceiling suppressed
  exchangeable        boolean NOT NULL DEFAULT false,
  exchange_policy_cliff date,                    -- 2027-02-01 for Azure reservations
  portable            boolean NOT NULL DEFAULT false,   -- OpenAI Guaranteed Capacity
  source_document_uri text,
  source_document_sha256 text,
  clause_refs         jsonb NOT NULL DEFAULT '{}'::jsonb,
  data_quality        text NOT NULL DEFAULT 'unverified'
                      CHECK (data_quality IN ('unverified','verified','derived')),
  verified_by         text,
  verified_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON commitment (tenant_id, ends_on);

CREATE TABLE price_point (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider       provider_kind NOT NULL,
  model_snapshot text NOT NULL,
  class          billing_class NOT NULL,
  batch_flag     boolean NOT NULL DEFAULT false,
  context_tier   text NOT NULL DEFAULT 'short',
  region         text NOT NULL DEFAULT 'global',
  rate_basis     text NOT NULL DEFAULT 'list',
  tenant_id      uuid REFERENCES tenant(id),      -- non-null only for a contracted rate
  unit           text NOT NULL DEFAULT 'per_million_tokens',
  rate           numeric(20,10) NOT NULL CHECK (rate >= 0),
  currency       char(3) NOT NULL DEFAULT 'USD',
  effective_from timestamptz NOT NULL,
  effective_to   timestamptz,
  source_uri     text NOT NULL,
  EXCLUDE USING gist (
    provider WITH =, model_snapshot WITH =, class WITH =, batch_flag WITH =,
    context_tier WITH =, region WITH =, rate_basis WITH =,
    coalesce(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid) WITH =,
    tstzrange(effective_from, effective_to) WITH &&)
);

-- usage_line MERGES the PRD's usage_event + normalized_usage.
-- One row per (source line, billing class). Append-only, versioned, idempotent.
CREATE TABLE usage_line (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id         uuid NOT NULL REFERENCES tenant(id),
  source_id         uuid NOT NULL REFERENCES source(id),
  commitment_id     uuid REFERENCES commitment(id),      -- null = on-demand
  source_line_id    text NOT NULL,
  statement_version int  NOT NULL DEFAULT 1,
  occurred_on       date NOT NULL,
  model_slug        text,
  grade             text,                                 -- from the static map, at ingest time
  project_ref       text,
  class             billing_class,                        -- null = unclassified cost line
  qty               numeric(20,4) NOT NULL DEFAULT 0,
  batch_flag        boolean NOT NULL DEFAULT false,
  context_tier      text NOT NULL DEFAULT 'short',
  rate_basis        text NOT NULL DEFAULT 'list',          -- 'list' | 'committed' | 'promotional'
  price_point_id    uuid REFERENCES price_point(id),
  cost              numeric(20,6) NOT NULL,
  currency          char(3) NOT NULL,
  dtok_consumed     numeric(20,8) NOT NULL DEFAULT 0,      -- unit of account
  dtok_delivered    numeric(20,8) NOT NULL DEFAULT 0,      -- diagnostic only
  dtok_method       text NOT NULL DEFAULT 'dtok-v0',
  data_quality      text NOT NULL
                    CHECK (data_quality IN ('measured','derived','estimated','unmeasurable')),
  raw               jsonb,
  ingested_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX usage_line_idem
  ON usage_line (tenant_id, source_id, source_line_id, statement_version, class);
CREATE INDEX ON usage_line (tenant_id, commitment_id, occurred_on);
REVOKE UPDATE, DELETE ON usage_line FROM app_rw;


-- report_run REPLACES stranding_forecast + commitment_spread. Immutable.
CREATE TABLE report_run (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          uuid NOT NULL REFERENCES tenant(id),
  as_of              date NOT NULL,
  strand_version     text NOT NULL DEFAULT 'strand-v0.1',
  spread_version     text NOT NULL DEFAULT 'spread-v0.1',
  dtok_version       text NOT NULL DEFAULT 'dtok-v0',
  input_window_start date NOT NULL,
  input_window_end   date NOT NULL,
  input_hash         text NOT NULL,     -- sha256 over the ordered input rows: reproducibility
  completeness_pct   numeric(5,2) NOT NULL,
  recon_delta_pct    numeric(8,4),      -- vs the customer's invoice. NULL blocks the dollar headline.
  headline_stranded  numeric(20,6),
  headline_currency  char(3) NOT NULL DEFAULT 'USD',
  results            jsonb NOT NULL,    -- per-commitment strand + spread rows, verbatim
  url_token_sha256   text NOT NULL,     -- signed-URL token, hashed
  expires_at         timestamptz NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now()
);
REVOKE UPDATE, DELETE ON report_run FROM app_rw;

-- The two that cost an hour and cannot be retrofitted.
CREATE TABLE market_reference (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grade       text NOT NULL, region text NOT NULL, data_class text NOT NULL DEFAULT 'default',
  tenor_start date NOT NULL, tenor_end date NOT NULL,
  basis       text NOT NULL CHECK (basis IN
              ('venue_print','desk_brokered','venue_quote','panel_contributed','observed_bilateral','posted_rate','modelled')),
  -- desk_brokered = rank 1b (doc 04 §8.2): a Desk-brokered bilateral deal,
  -- provider-consented and countersigned by both sides. FULL WEIGHT, equal
  -- to venue_print, and the primary source before the venue exists.
  -- Both evidence refs are mandatory for it and T&E must never be principal.
  consent_instrument_ref text,   -- provider written-consent instrument (doc id + content hash)
  countersignature_ref   text,   -- both-sides countersigned deal record (doc id + content hash)
  desk_principal         boolean NOT NULL DEFAULT false,  -- must stay false; true = related-party, excluded
  rate        numeric(20,10) NOT NULL CHECK (rate >= 0),
  currency    char(3) NOT NULL DEFAULT 'USD',
  unit        text NOT NULL DEFAULT 'per_million_dtok',
  n_inputs    int NOT NULL DEFAULT 1,
  methodology_version text NOT NULL DEFAULT 'ref-v0',
  observed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (tenor_end > tenor_start),
  CHECK (basis <> 'desk_brokered' OR (
           consent_instrument_ref IS NOT NULL
       AND countersignature_ref  IS NOT NULL
       AND desk_principal IS FALSE))
);

CREATE TABLE audit_event (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid,
  actor     text NOT NULL,
  action    text NOT NULL,        -- 'ingest','secret_read','report_generate','commitment_load'
  resource  text NOT NULL,
  detail    jsonb NOT NULL DEFAULT '{}'::jsonb,
  at        timestamptz NOT NULL DEFAULT now(),
  prev_hash text NOT NULL,
  hash      text NOT NULL         -- sha256(prev_hash || canonical_json(row))
);
REVOKE UPDATE, DELETE ON audit_event FROM app_rw;
```

**What was dropped, and why it is safe.**

| PRD table | Fate |
|---|---|
| `usage_event` + `normalized_usage` | **Merged** into `usage_line`. Costs a duplicated `raw` payload across classes — nothing at 100k rows/month. Split at 5M rows for one tenant. |
| `connector_credential` | **Gone.** Credentials live in the platform secret store; the DB holds a name. |
| `stranding_forecast`, `commitment_spread` | **Folded** into `report_run.results`. The property that matters — an immutable frozen row that is the Layer 1 fee baseline — is preserved by making `report_run` immutable. Break them back out when the desk starts invoicing against a baseline. |
| `lease_assessment` | **Gone.** The v0 lease screen is computed at render time from `commitment.kind`, and nothing unreviewed may be stored as a verdict. |
| `grade_observation`, `endpoint` | **Gone.** No prober exists. Grade comes from the static map. |
| `app_user`, `fx_rate` | **Gone.** No users; USD only. The currency *columns* stay everywhere. |
| `ingest_run` | **Folded** into `audit_event` rows with `action='ingest'`. |
| Partitioning on usage tables | **Dropped.** Trigger: 20M rows, or the first tenant above $5M/yr. |
| RLS policies | **Deferred to week 4.** `tenant_id NOT NULL` is present from day one; the policies are a 20-line migration. Trigger: **before tenant #2's data lands** — not after. |

---

## 8. The output artefact

One HTML page, one PDF, one signed URL. It is simultaneously the demo, the sales tool and the product, so design it as a **document a CFO forwards**, not as a dashboard someone logs into.

**Structure — ten blocks (0–9), in this order:**

| # | Block | Contains |
|---|---|---|
| 0 | **The one number** | Projected stranded value, its band, and the date it locks. Nothing else on the page. |
| 1 | **What we measured** | Sources, date range, completeness %, reconciliation delta, method versions. Second, not in an appendix — a CFO's first question is "where is this from." |
| 2 | **Your commitment position** | Every commitment as entered, with the clause quote it came from, `data_quality`, and a confirm-back block. Expiry-wall chart. |
| 3 | **Consumption vs required run rate** | The two-line chart. The moment those lines diverge is the moment they understand what they bought. |
| 4 | **The stranding forecast** | Per commitment: p10/p50/p90, exhaustion date, lock date, method, named weaknesses. |
| 5 | **Effective realised price** | Blended and per-family `$/M dTok`, cache efficiency ratio, committed vs on-demand share. |
| 6 | **Price position** | Realised committed rate vs same-mix list and cheapest-equivalent-grade list. Blast radius. Basis label. |
| 7 | **Accounting screen (draft, unreviewed)** | IFRS 16 B20 lease/service line per commitment, plus the uncommenced-commitment schedule shape. |
| 8 | **What we could not measure** | The named gaps. Never omitted, never softened. This section is the integrity of the product. |
| 9 | **Method appendix** | dTok weights, `strand-v0` formula, bias directions, `input_hash`, versions, the greyed spread dollar figure with its basis mix. |

### Mocked example — ILLUSTRATIVE NUMBERS, NOT REAL DATA

**Blocks 3 and 9 are omitted from this mock and are not optional in the artefact.** Block 3 (consumption vs required run rate) is the two-line chart, which does not render usefully in prose, and block 9 (the method appendix) is two pages of weights, formulae, bias directions and hashes. Both ship in every real report; the renderer emits all ten.

> ### $517,000 of committed AI spend is projected to expire unused.
> **Range $347,000 – $698,000 (p10–p90).** Two of your three commitments are already past the last date on which increased consumption could have saved them — that date was **2 August 2026**, three weeks before this report. The third, **$204,000 of OpenAI prepaid credits expiring 31 May 2027**, is still recoverable on consumption alone and needs **+$31/day** from today.
>
> *Acme Teknoloji A.Ş. · as of 15 September 2026 · `strand-v0.1` · `dtok-v0` · unbacktested*

**1 · What we measured.** 3 sources · 168 days (2026-04-01 → 2026-09-15) · completeness **97.2%** · month-total reconciliation vs invoices **+0.21%** (pass, ≤0.5%) · 6 days missing from the Azure export (2026-06-11 → 2026-06-16), excluded and not interpolated.

**2 · Commitment position**

| Commitment | Amount | Term ends | Rollover | Consumed | Remaining | Quality |
|---|---|---|---|---|---|---|
| Anthropic enterprise minimum | $2,400,000 | 2027-03-31 | forfeit | $1,031,000 | $1,369,000 | verified |
| Azure PTU reservation (Foundry) | $780,000 | 2027-06-30 | forfeit | $118,000 | $662,000 | verified |
| OpenAI prepaid credits | $300,000 | 2027-05-31 | forfeit | $96,000 | $204,000 | verified |

**4 · Stranding forecast**

| Commitment | Required $/day | Observed $/day (28d) | p50 stranded | p10–p90 | Lock date |
|---|---|---|---|---|---|
| Anthropic minimum | $6,949 | $4,880 | **$409,000** | $283k – $534k | **2026-08-02 (passed)** |
| Azure PTU | $2,299 | $1,950 | **$100,000** | $63k – $137k | **2026-09-09 (passed)** |
| OpenAI credits | $791 | $760 | **$8,000** | $0 – $27k | **2027-05-04** |

**5 · Effective realised price.** Blended **$2.61 / M dTok**. Cache efficiency ratio **1.34×**. Committed-rate share of spend **78%**, on-demand **22%**. Largest single lever: cache-read share on the Sonnet-family workload is 31% — every 10 points adds roughly 0.09× to the ratio.

**6 · Price position — list-price benchmark, not a market index.** Realised committed rate **$2.61/M dTok** vs same-mix list today **$3.15** (you are 17% below your provider's card — the discount is still real) vs cheapest equivalent G2 at list across providers **$2.44** (you are **$0.17/M dTok above** the cheapest equivalent capability available today). Announced blast radius: the 1 Sept 2026 Sonnet-family list move (+50%) touches your **22% on-demand share** at roughly **+$26,000/month**; because `overage_rate_basis = list` on the Anthropic Order Form, overage beyond the minimum is exposed at the new rate too. *A price increase reduces projected stranding and increases cost — both effects are shown, and they are not the same decision.*
> `reference_basis_mix: {posted_rate: 1.00}` · dollar total suppressed, see appendix.

**7 · Accounting screen — DRAFT, UNREVIEWED, not an accounting conclusion.** All three commitments screen as **service contracts** under IFRS 16 B20: capacity portions that are not physically distinct and do not represent substantially all of the asset's capacity (supporting: IFRIC agenda decision, March 2019, cloud-hosted software). No dedicated or named hardware appears in any of the three Order Forms. Uncommenced-commitment schedule (undiscounted): FY2027 $1,847,000 · FY2028 $388,000.

**8 · What we could not measure.** Azure token counts (Foundry diagnostic settings are off — utilization is inferred from cost ÷ list rate, `derived`). Reasoning-token share (not itemised by any of the three sources; folded into visible output, which understates nothing and overstates visible output). Long-context share (daily aggregates cannot resolve per-request context; the ×2 multiplier never fires, which understates dTok and therefore overstates your $/M dTok). Anthropic cache-write TTL split is exact; OpenAI and Azure assume 5-minute. Six days of Azure data are missing.

**Implementation.** Jinja2 → one HTML file → WeasyPrint → PDF, two matplotlib SVGs. Served at `/r/{report_id}?t={token}`: 32 bytes of `secrets.token_urlsafe`, stored hashed, 14-day expiry, one per `report_run`, revocable by clearing the row's token hash. The renderer **refuses to emit any dollar figure** when `recon_delta_pct` is NULL or above 0.5%, and prints the delta instead.

---

## 9. Twenty-one days

### Week 1 — the spine, on synthetic data

**Day 1.** Repo, `uv`, Fly app + Neon DB, migration runner, `001_core.sql` through `commitment`, Typer CLI skeleton, `audit_event` with the hash chain. CI: `uv lock --frozen`, GitHub Actions pinned by commit SHA, secret scanning with AI-key patterns. Half a day of security scaffolding you will never come back and do.
**Day 2.** `usage_line` + `price_point` with the `EXCLUDE` constraint. Rate-card loader. Hand-enter current published rates for ~40 models across five providers into `rates/*.yaml`. Unglamorous, load-bearing, and it is the day you learn the pricing surface.
**Day 3.** `CanonicalRow`, the ingest core, the natural-key idempotency, validation checks 1–7. `T&E ingest --adapter passthrough`.
**Day 4.** Adapters: `anthropic_console_csv`, `openai_usage_export`, `azure_cm_export`. Fixture files for each. Round-trip tests.
**Day 5.** `dtok-v0`: the pure function, the weights, the model→grade YAML. **The two cache-accounting fixtures** — Anthropic exclusive, OpenAI inclusive — as named failing-then-passing tests.
**Day 6.** The reconciliation harness. Monthly cost sum vs a stated invoice total, 0.5% gate, and the block that prints it. **This is the day that decides whether anyone believes the product.**
**Day 7.** Buffer. Do not schedule work here. If you somehow do not need it, read the Anthropic Admin API docs and write the adapter signature.

### Week 2 — the computations and the artefact

**Day 8.** `strand-v0` core. `report_run` DDL, immutability, `input_hash`.
**Day 9.** `strand_lock_date` binary search, `exhaustion_date_p50`, the <28-day refusal path. Tests against three synthetic commitments: flat, growing, decaying.
**Day 10.** `spread-v0`: realised committed rate, same-mix list replay, cheapest-equivalent-grade, blast radius. `market_reference` DDL + posted-rate seeding — **and the `desk_brokered` basis value with its two evidence columns and the CHECK that makes them mandatory (§7).** It is the desk's only engineering dependency and it is thirty lines; build it now, months before the first print needs somewhere to land, because there is no way to accumulate this table retroactively.
**Day 11.** **`fmt-v0` first, then the renderer.** The formatter is ninety minutes and it is the only place a number is ever formatted — web, PDF, CSV and JSON all call it (PRD §2.11). Build it before the first figure reaches a human, because retrofitting a formatter means re-reading every template you have written. Then: report renderer, Jinja2 template, all ten blocks, WeasyPrint, the signed-URL route. Ugly, complete. **Every number in it carries its unit, its column precision, and — for any published price — its sample count.**
**Day 12.** The two charts. Print stylesheet. Make it look like a document, not a webpage.
**Day 13.** Block 8 ("what we could not measure"), data-quality propagation end to end, and **two lints in CI**. First the **copy-constraint lint** — the string allowlist from PRD §0.3 plus "provision," "onerous," "your auditor." Second the **number-format lint**: reject any numeric formatting outside `fmt-v0` (no `%.2f`, no `toLocaleString`, no format spec on a `Decimal`), and **run the golden-file test a second time under `LC_ALL=tr_TR.UTF-8`.** Your machine is Turkish and your buyer is not — `$2,19` in a price table is invisible in Istanbul and fatal in San Francisco. Do both now: every string and every figure you write after today is one you would otherwise re-review.
**Day 14.** Full synthetic tenant: generate a fake nine-month billing history for three commitments, run the entire pipeline, produce the PDF. **This artefact is both your demo and your regression fixture.** Commit the fixture.

### Week 3 — the real customer, where the plan bends

**Day 15.** The intake ritual. Ninety minutes with the design partner. Screen-share the Order Forms, fill the commitment YAML live, collect the exports. **Write no code today.** Book this on day 1.
**Day 16.** Ingest their files. Everything breaks: column names differ, there are credit lines, the currency is not what they said, a month is missing, model slugs carry suffixes you have never seen. Fix the adapters, not the data.
**Day 17.** Reconciliation. Their invoice total will not match your sum. It is almost always one of four things: tax lines, invoice-level credits, a second account nobody mentioned, or a month boundary in the wrong timezone. **Do not proceed until you are inside 0.5% or can name the delta in one sentence.**
**Day 18.** Price-point gaps. Their mix contains models you did not seed and rates you did not have. Add them, re-run, re-reconcile.
**Day 19.** Run the forecast for real. Check every number by hand in a spreadsheet. If p50 stranding looks implausible, the bug is in **attribution**, not in the arithmetic — check which usage is drawing on which commitment.
**Day 20.** Generate the report. Read it as the CFO. Cut two sections. Rewrite the headline sentence five times until it is one sentence with one number and one date.
**Day 21.** **Deliver it live, on a call, not by email.** Walk them through it, write down every question you cannot answer, and get the written confirmation that the committed-spend total matches their records. That confirmation is the acceptance test (PRD §2.10 criterion 12), and the unanswered questions are your week-4 backlog.

**The honest note about week 3.** It looks light on code and it is the hardest week in the plan. Days 16–18 overrun — every time, at every company, in every data product. If the schedule has to give, it gives in week 2: one chart instead of two, or blocks 6 and 7 omitted. Do not compress week 3 and do not move day 15 later to buy build time. Real data found on day 15 changes what you build on day 16; real data found on day 19 changes nothing except your weekend.

---

## 10. Security minimums, non-negotiable at v0

This product reads a company's entire AI billing surface. **The threat model is not abstract.** TeamPCP compromised a Trivy CI pipeline, shipped backdoored LiteLLM 1.82.7 and 1.82.8, and harvested AI provider keys across ~2,488 corporate domains and ~434,000 pipeline runs, exfiltrating ~153 GB. Note the mechanism: **the build pipeline was the attack surface.** Every rule below exists so that you are not the next sentence in that paragraph.

**The floor. None of these is deferrable, and together they are about a day of work.**

1. **No customer credential in the database, in any form — not plaintext, not ciphertext.** v0 stores a *name* (`source.secret_name`) pointing at the platform secret store, one secret per source. Smaller attack surface than an envelope-encryption scheme you cannot properly test at n=1, and it satisfies the same property: a database dump contains no credentials.
2. **No customer credential in any build or CI environment, for any reason, including debugging.** This is the rule that would have blunted TeamPCP. CI has no cloud credentials, no production DB access, and an egress allowlist. If you need to debug against real data, do it in a shell on the production machine, not by copying data or keys to your laptop.
3. **Read-only scope, refused at the boundary if not.** Verify at connect by calling a probe endpoint and asserting the returned scope set. The `read_only_scopes` CHECK constraint enforces it a second time so a bad backfill cannot slip past. **Never accept a request-path inference key** — detect the prefix, refuse, and do not store or log the value.
4. **Nothing sensitive in a log, ever.** One formatter with a redaction filter over a deny-list (`sk-`, `sk-ant-`, `AIza`, `gsk_`, `AKIA`, `ASIA`, bearer headers, connection strings). Sentry with `send_default_pii=False` and a `before_send` scrubber. **A CI test that runs the app against a fixture credential and greps the captured logs for it** — that test is what makes the rule real rather than aspirational.
5. **Hash-pinned dependencies, SHA-pinned CI actions.** `uv lock` with integrity hashes, `uv sync --frozen` in CI and in the image, no floating ranges, no runtime `pip install`. Actions referenced by commit SHA, never by tag — a tag is mutable, and that is precisely how supply-chain compromise arrives.
6. **No production data in any development environment, ever.** You will be tempted on day 17. The answer is a read-only session on the server, or a redaction script that hashes account identifiers — not a CSV in your Downloads folder.
7. **Append-only, hash-chained `audit_event` from day one.** Every ingest, secret read, report generation and commitment load. Forty lines, impossible to backfill, and it is what closes an enterprise security review.
8. **The report URL is the entire authentication perimeter — treat it like a credential.** 32 bytes of entropy, stored hashed, 14-day expiry, one per `report_run`, revocable, rate-limited, `X-Robots-Tag: noindex`. A shared secret is acceptable at v0 *only* because there is exactly one per report and it expires.
9. **TLS everywhere, including to the database** (`sslmode=verify-full`). Verify rather than assume.
10. **Sev-1 is any suspected credential exposure.** Within one hour: revoke the secret, disable ingest, tell the customer. You cannot rotate their key for them, so write the customer-side rotation runbook **before** you need it — one page per provider, in the repo.

**What is deferred, and exactly what you say about it.** KMS envelope encryption (trigger: self-serve connect, or tenant #3). RLS policies (trigger: **before tenant #2's data lands**). SSO/SCIM/MFA (trigger: the first tenant with more than one named user). Penetration test (trigger: the first *paid* enterprise contract, per PRD §2.9). SOC 2 Type I (month 9, Type II report month 16).

Say this to a design partner, in these words, and do not improve on it:

> *"We are one person and we are not SOC 2 certified — Type I is scheduled for month nine and I will put that date in the agreement. Here is exactly what we read: read-only billing and usage endpoints, nothing that can spend money or change a resource. Your credential lives in our platform secret store and never touches our database or our build system. Here is the audit log, and you can see it. If you would rather not give us a credential at all, send CSV exports instead — the product works identically and it is what I would choose in your position."*

A design partner who is oversold on security is the incident. The last sentence is also the best sales line in the document, because it makes the security answer *their* choice.

---

## 11. Technical debt register

Every row is a knowing choice. The trigger column is the contract with your future self — put these in the issue tracker on day 1 with the trigger in the title.

| # | What is knowingly wrong | Why acceptable now | Trigger to fix |
|---|---|---|---|
| 1 | `usage_line` merges raw and normalized; `raw` duplicated per class | ~100k rows/month for one tenant | 5M rows for a single tenant |
| 2 | No table partitioning | Same | 20M rows, or first tenant >$5M/yr spend |
| 3 | `tenant_id` column but **no RLS policies** | One tenant; RLS at n=1 is untestable theatre | **Before tenant #2's data lands.** 20-line migration. |
| 4 | Secret-store pointer instead of KMS envelope + per-tenant DEK | Smaller surface than an untested crypto layer | Self-serve connect, or tenant #3 |
| 5 | No queue; cron invokes a CLI | Once-daily single-tenant batch | Any job >10 min, or tenant #3 |
| 6 | `L = 5.0` autocorrelation constant in `strand-v0` | Named and printed in the report | 3 tenants × 120 days → estimate per tenant |
| 7 | Gaussian approximation to a skewed cumulative | Bias direction known and printed | Same as #6 → `strand-v1` block bootstrap |
| 8 | `strand-v0` **unbacktested** | Labelled as such on the page | ≥8 commitments × ≥120 days across ≥3 tenants |
| 9 | Static model→grade YAML | A grade dispute is a config change | First customer grade dispute, or Layer 2 |
| 10 | No reference-tokenizer recount; no substitution detection | No gateway logs in v0 | First LiteLLM / OpenRouter connector |
| 11 | `context_tier` always `short` | Overstates $/M dTok; printed | First tenant with >20% long-context traffic |
| 12 | Reasoning folded into `output_visible` | Cannot separate from daily aggregates | First reasoning-heavy tenant where reconciliation breaks >0.5% |
| 13 | Cache-write TTL assumed 5m outside Anthropic | Understates that class by up to 60% | First OpenAI/Azure tenant with heavy 1h caching |
| 14 | 100% `posted_rate` market reference; dollar spread suppressed | Honest, and it is the PRD's own rule | ≤80% posted/modelled per (grade, region) tenor bucket |
| 15 | USD only (currency columns present, no `fx_rate`) | No non-USD commitment yet | First TRY or EUR commitment — **this one is a hard product requirement, not a nicety** |
| 16 | No auth beyond a signed expiring URL | One report, one recipient, 14 days | First tenant with >1 named user, or first enterprise security review |
| 17 | Commitments in YAML, not a UI | Better for review; four hours vs two days | ~10 tenants |
| 18 | Lease screen derived at render, not stored | Nothing unreviewed should be stored as a verdict | `lease-v1` proper, with the counsel-labelled corpus |
| 19 | `mypy --strict` on `T&E/compute/` only | Deliberate asymmetry | Second engineer joins |
| 20 | WeasyPrint CSS limits | Two charts and a table | The first report design it cannot render |

**The two that will actually bite.** #3 (RLS): the day tenant #2 arrives you will be busy, and a cross-tenant read ends the company faster than a credential leak. And #14 (posted-rate basis): the temptation to print the dollar spread headline will be enormous, a customer will ask for it, and doing it against list price is precisely how index credibility dies before the index exists.

---

## 12. What weeks 4–8 add

Four themes, in dependency order. Everything here assumes v0 shipped and one customer has confirmed their number in writing.

**Weeks 4–5 · Hardening the connectors, and the third one.** Anthropic and OpenAI both land in week 1 per `14-yc-roadmap.md`; what lives here is the reconciliation harness against real partner data, and the third connector — same auth shape, same daily grain, plus the inclusive-cache trap that already has a fixture waiting. Two providers gives the first genuinely cross-provider `$/M dTok` comparison: the CTO number, and the first thing in the product a spreadsheet cannot do. Also non-negotiable in this window: **RLS policies before partner #2's data lands**, and multi-commitment attribution with provider drawdown ordering (with one commitment per source everything attributes trivially; with two it does not).

**Week 6 · The report becomes a product.** History and diffing (*"projected stranding moved $80k since last month, and here is why"* — movement sells better than a level). The weekly digest. A commitment form replacing the YAML. `market_reference` seeded with the `observed_bilateral` rates from every intake so far — by three partners you have the beginning of a real reference curve, and it is the only asset here that cannot be bought later.

**Week 7 · The connector your pipeline demands, not the one on the roadmap.** **Azure** if your partners are Azure-heavy: it is the only provider with a genuine utilization API, and the **1 February 2027 exchange cliff** — after which reservations for savings-plan-supported services become non-exchangeable except for one final exchange if purchased before that date — is the sharpest dated hook in the entire product and a direct bridge to Layer 1. **AWS CUR** if that is what is in front of you. Let the deals choose.

**Week 8 · The demo path.** A permanently maintained synthetic tenant — "Northwind Systems," twelve months of history, three commitments, one already locked and one still saveable — with a finished report and a ten-minute walkthrough script. It doubles as the end-to-end regression fixture, so it stays current for free. Ship it behind the same signed-URL mechanism as a real report, so demo and product are one code path.

**One calendar warning.** This document counts weeks from **26 August**; `14-yc-roadmap.md` counts from **Monday 31 August** and governs — on the roadmap's clock the sprint ends **Friday 23 October**. The CFTC comment deadline for docket CFTC-2026-1850 is **20 October 2026**. That letter is not engineering work, but it competes for the only scarce resource in this plan, which is the founder's attention, and it is described in doc 01 as the highest-leverage free action available. Block the week of 13 October — **roadmap week 7, not week 8** — for it now, and let the demo slip rather than the filing.

---

**Last word.** This plan contains exactly one irreversible decision: the canonical row shape in §5.2, because every connector, the normalizer, the reconciler, the forecast and the report are written against it. Get it right on day 3 and the rest of this document is a schedule. Everything else is a corner deliberately cut, logged in §11, with the date it gets uncut.

The discipline that makes it work is doc 13's: **every load-bearing claim gets verified before it gets said.** Here that means the reconciliation gate on day 6, the bias directions in block 9, the word `unbacktested` on the forecast, and the basis label on the spread. A measurement company's only asset is being the party whose numbers are true — protect it in v0, when it costs nothing, because it cannot be recovered later at any price.
