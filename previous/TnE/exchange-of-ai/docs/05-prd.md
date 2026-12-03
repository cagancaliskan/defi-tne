# T&E — Product Requirements Document

**Version:** 1.0
**Prepared:** 26 August 2026
**Status:** Internal build spec. This is the document an engineer starts from on Monday.
**Companions:** `01-strategy-teardown.md` (why), `03-legal-and-regulatory-playbook.md` (constraints), `04-market-and-contract-specification.md` (the contract itself — Layer 2 defers to it and does not duplicate it).

**Reading order for a new engineer:** §0 (what we are and are not allowed to build) → §1 (the four layers) → §2 (Layer 0, which is nine months of your life) → §8 (the stack). Everything else can wait.

---

## 0. Scope and non-goals

### 0.1 What T&E builds

T&E makes AI compute commitments **legible, transferable, and enforceable**, in that order, over four layers:

| Layer | Name | Window | One sentence |
|---|---|---|---|
| 0 | **T&E Register** | months 0–9 | Read-only measurement of a company's entire AI commitment position, producing four numbers nobody has today — plus two co-equal modules: the **price-spread engine** (§2.6, committed rate vs forward market rate) and the **lease-classification module** (§2.7, IFRS 16 B20 / ASC 842). |
| 1 | **T&E Desk** | months 6–18 | Internal tooling for a reclamation brokerage that recovers stranded commitment value through provider restructuring, internal reallocation, and **provider-consented reassignment between unrelated counterparties** — the last of which is the only category that produces a print (doc 04 §8.2). |
| 2 | **T&E Clear** | months 12–30 | A venue where graded capacity is listed, matched, delivered, surveilled, and settled. |
| 3 | **T&E Index** | months 24–48 | An IOSCO-compliant, transaction-anchored reference price for AI compute, published under a versioned methodology. |

Layer 0 ships first *in software*, and generates the data that makes 1–3 possible. The Desk starts in week one and requires none — a brokered trade needs a phone, not a product. What Layer 0 buys is compounding: every customer of Layer 0 becomes a known, quantified, dated inventory position, which is what removes the cold-start problem at Layer 2, and every normalized usage event is an input to Layer 3's index. So Layer 0 is the first thing engineering builds; it is not the first thing the company does.

### 0.2 Non-goals — and the legal reason for each

These are not "later." These are **prohibited by the architecture**, and any PR that introduces one gets closed. Each is tied to the constraint that produces it so an engineer can reason about the boundary rather than memorising a list.

| Non-goal | Why — the constraint | What we do instead |
|---|---|---|
| **No credit custody.** T&E never holds, controls, or redeems provider credits on a customer's behalf. | *CFTC v. Monex* (9th Cir. 2019) governs "actual delivery" since the CFTC withdrew its interpretive guidance on 10 Dec 2025. Credits sitting in T&E's ledger with T&E controlling redemption **is the Monex fact pattern**, which converts a spot sale into an off-exchange futures contract under CEA §2(c)(2)(D). | Buyer acquires immediate unilateral control at the provider. Physical settlement runs provider → buyer under the buyer's own agreement. |
| **No key transfer.** We never accept, store, forward, or proxy a provider API key belonging to one party for use by another. | OpenAI Services Agreement §3.3(g) — "buy, sell, or transfer API keys **from, to, or with** a third party" — is drafted symmetrically and catches seller, buyer, and intermediary in one clause. Mistral §2.2(h) is verbatim identical. AWS §2.4: "You will not sell, transfer or sublicense them." | BYOK stays with the buyer. The Anthropic carve-out is explicit and is the design target: usage is permitted where "the resulting usage is billed to the key owner under their agreement." |
| **No escrow.** No customer balance ever sits in a T&E-controlled account awaiting a delivery condition. | The moment a balance sits in T&E's name and T&E decides when it moves, T&E is transmitting money. The federal payment-processor exemption (31 CFR 1010.100(ff)(5)(ii)(B)) requires a clearance system admitting only BSA-regulated institutions. A 50-state MTL programme is $1–3M and 18–36 months. | Stripe Connect (NMLS #1280479) is the licensed party and the flow of funds. Agent-of-payee language in seller terms as belt-and-braces. |
| **No stablecoin or crypto payouts.** | A single "pay sellers in USDC" decision forfeits the payment-processor exemption and converts T&E into a registered MSB. | Card and ACH via Stripe Connect only. |
| **No leverage, margin, financing, BNPL, or holdbacks past 28 days.** | CEA §2(c)(2)(D): leveraged/margined/financed commodity transactions with non-ECPs are treated *as if* they were futures and must trade on a DCM. | Prepay or pay-on-delivery, settled inside 28 days, full stop. Enforced as a database constraint, not a policy document (§4.1). |
| **No tokenisation. Ever.** | Turkish Law 7518 and EU MiCA Art. 3(1)(5) both define their perimeter by "distributed ledger technology or similar technology." A plain database record is outside both. Tokenising pulls us inside a Turkish licensing regime carrying **3–5 years' imprisonment**. | Postgres rows. There is no version of the economics that justifies a chain. |
| **No pooled fund, no yield, no buybacks, no market-making with our own capital.** | A pooled vehicle buying compute credits is a security and probably a 1940 Act investment company. Howey's weakest prong against us is "efforts of others" — we protect it by staying out of price-making. | T&E is a venue and a measurement service, never a principal. |
| **No routing/gateway product sold on price.** | The category consolidated in eighteen months. OpenRouter → Stripe at ~$7.5B; Portkey → Palo Alto; Helicone → Mintlify, maintenance mode. Vercel AI Gateway charges 0%. Cloudflare charges 0% direct. The price of the toll is free. | We run a gateway only as a *measurement and surveillance instrument* at Layer 2, never as a margin product. |
| **No anonymous supply, ever.** | 45.83% of audited relay endpoints failed model-identity verification. Stripe: one in six new AI-company signups is fraudulent. A liquid venue selects for the cheapest supply and the cheapest supply is stolen. | KYB on every seller, provenance attestation on every listing. If a listing is **60% below the prevailing T&E index for the same (G,R,D)**, it is stolen — decline it. The comparator is the index, not provider list price. |

### 0.3 The marketing constraint, stated as an engineering requirement

Howey is lost on marketing copy, not on structure (*Munchee*). The product therefore ships with a **binding string allowlist** enforced in CI: any user-facing surface containing "lock in today's price," "appreciate," "returns," "investment," "yield," or "guaranteed savings" fails the build. This is a lint rule in the repo, owned by engineering, not a slide owned by growth.

---

## 1. Product architecture overview

### 1.1 Dependency structure

```mermaid
graph TD
    subgraph L0["LAYER 0 · T&E Register — months 0-9"]
        C[Connectors<br/>OpenAI · Anthropic · GCP+Vertex<br/>AWS CUR+Bedrock · Azure CM+Foundry<br/>gateway log import]
        N[Normalization engine<br/>billing-class decomposition<br/>reference tokenizer recount]
        F[Stranding forecast<br/>trend + seasonality + MC]
        C --> N --> F
    end

    subgraph L1["LAYER 1 · T&E Desk — months 6-18"]
        D[Deal pipeline]
        R[Restructure playbooks<br/>Azure exchange · Vertex scope<br/>OpenAI GC portability · internal realloc]
        FEE[Success-fee calc<br/>frozen baseline]
        D --> R --> FEE
    end

    subgraph L2["LAYER 2 · T&E Clear — months 12-30"]
        RFQ[RFQ + listing]
        SURV[Surveillance service<br/>KBF · MET · perf probes]
        SET[Settlement engine<br/>physical + financial]
        LED[(Double-entry ledger)]
        RFQ --> SET
        SURV --> SET
        SET --> LED
    end

    subgraph L3["LAYER 3 · T&E Index — months 24-48"]
        IDX[Index computation]
        PUB[Publication API]
        OV[Oversight function<br/>+ 5yr audit trail]
        IDX --> PUB
        IDX --> OV
    end

    F -->|"quantified, dated<br/>inventory positions"| D
    F -->|"who is long, who is short,<br/>how much, when it expires"| RFQ
    N -->|"consumption telemetry<br/>(IOSCO P7 input tier 3)"| IDX
    SET -->|"executed transactions<br/>(IOSCO P7 input tier 1)"| IDX
    SURV -->|"grade attestations"| IDX
    LED -->|"reconciled prints"| IDX
```

### 1.2 The three data dependencies, stated plainly

1. **Layer 1 cannot exist without Layer 0's forecast.** The Desk's entire commercial proposition is "you will strand $X by date D, we recover a share of it." Without a defensible, backtested forecast there is no baseline to charge a success fee against, and no way to defend the invoice.
2. **Layer 2 cannot exist without Layer 0's install base.** Liquidity is a consequence, not a cause (Corkish, Holland & Vila, BoE WP 70). The only asset that beats a cold start is a private map of who is long and who is short. Layer 0 *is* that map.
3. **Layer 3 cannot exist without Layers 0 and 2 together.** IOSCO P7 requires input data "anchored by observable transactions entered into at arm's length." Silicon Data and Ornn today build from posted rates that providers administer — criticised by name by the CFTC in 91 FR 54259. Our differentiator is telemetry plus venue prints. Both are required; neither alone is enough.

### 1.3 Deployment shape

Single Postgres primary, one application tier, one worker tier, one isolated connector-runner tier with no inbound route, object storage for raw payloads and the WORM audit trail. That is the whole system for months 0–12. Resist everything else. Detail in §8.

---

## 2. LAYER 0 — T&E Register (months 0–9)

> *You cannot trade what you cannot measure. Right now nobody can measure it — Finout's finding is that **no AI vendor discloses whether unused committed capacity rolls over or is forfeited**, and utilization visibility is broken across every provider.*

Legally this layer is trivial: no credits touched, no money held, no provider permission required, nothing transfers. Nothing in the teardown's fatal list applies. Technically it is the hardest thing in the document, because the normalization problem is genuinely unsolved.

### 2.1 User stories

**Persona A — Deniz, FinOps / Platform Lead.** Owns the cloud bill, reports to the CTO, is measured on unit economics. Has a spreadsheet.

- As a FinOps lead, I connect our OpenAI org, Anthropic org, AWS payer account, GCP billing export and Azure billing scope in **under 30 minutes each, read-only**, so that I can stop maintaining the spreadsheet.
- As a FinOps lead, I see every AI commitment we hold — PTU reservations, Bedrock Provisioned Throughput, Vertex GSUs, prepaid credits, enterprise minimums — on **one expiry timeline**, so that I know what falls off a cliff and when.
- As a FinOps lead, I get an alert **90 days before** a commitment is projected to strand, not on the day it expires, because 90 days is the last point at which an Azure reservation exchange or a Vertex scope change is still practical — and because the Azure exchange right itself expires — Microsoft’s exchange-and-refund policy states that *“Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date”*, and **1 February 2027 is model month M6** — the alert must also fire on the **policy** deadline, not only the commitment's own expiry: a customer holding a pre-1-Feb-2027 Azure reservation has exactly one exchange left and needs to be told before it spends it.
- As a FinOps lead, I can attribute AI spend to team, project and workload, so that when I tell a team they are the strand risk, they cannot argue with the number.
- As a FinOps lead, I can export the whole position as CSV and as a signed PDF, because my CFO does not log into tools.

**Persona B — Kerem, CTO.** Signed the commitments. Cares about whether the platform team is buying the right capacity and whether he is about to be embarrassed.

- As a CTO, I see **effective realised price per unit of capability**, normalized across providers, so that I can answer "are we overpaying?" with a number rather than a vibe.
- As a CTO, I see which of my commitments are model-locked (Bedrock PT, Azure PTU, Anthropic Priority Tier) versus portable (OpenAI Guaranteed Capacity), so that I understand my actual optionality before the next renewal.
- As a CTO, I see the blast radius of a scheduled provider price change — e.g. Claude Sonnet 5 moving $2/$10 → $3/$15 per M on 1 Sept 2026 — against **my** traffic mix, before it lands.
- As a CTO, I can see cache hit rate and reasoning-token ratio per workload, because those two numbers move my bill more than list price does and my engineers do not know that yet.

**Persona C — Ayşe, CFO.** Does not care about tokens. Cares about a write-off she did not forecast.

- As a CFO, I see one number — **projected stranded value with a confidence interval and the date it becomes worthless** — and its movement since last quarter.
- As a CFO, I see committed spend versus consumed spend as a coverage ratio, with the same shape as any other take-or-pay disclosure, so I can put it in a board pack without translation.
- As a CFO, I receive a monthly PDF that is defensible to audit: methodology version, data completeness percentage, and named gaps.
- As a CFO, I need to know that this vendor reading my entire AI billing surface cannot become an incident. Show me the scoping, show me the audit log, show me the SOC 2 timeline.

### 2.2 Data ingestion

Design rule for every connector: **read-only, least-privilege, scope-verified at connect time, and rejected if it carries write capability.** If a customer hands us a credential that can spend money or mutate resources, we refuse it at the UI and tell them exactly which narrower role to create. This is a product feature, not friction — it is the answer to Persona C's last question.

#### 2.2.1 Connector matrix

| Source | Auth | Scope (exact) | Mode | Latency / grain | What it exposes | **What it hides** |
|---|---|---|---|---|---|---|
| **OpenAI** | Admin API key, org-scoped | `api.usage.read`, `api.costs.read` only | Poll | Usage buckets hourly/daily by project + model; costs daily | Per-model token counts split into input/cached/output; per-project attribution; cost lines | **Commitment terms are not in the API.** Minimum-commitment amount, expiry, and Guaranteed Capacity allocations exist only on the Order Form. `reasoning_tokens` are reported in the response body but **not always in the usage aggregate** — must be reconstructed from gateway logs where available. |
| **Anthropic** | Admin API key (`sk-ant-admin-…`) | Usage & Cost Admin endpoints, read-only | Poll | Usage by API key / workspace / model, daily granularity; cost report daily | `input_tokens`, `cache_creation_input_tokens` (5m/1h split), `cache_read_input_tokens`, `output_tokens`; workspace attribution | Credit balance and expiry date are **console-only**. Priority Tier commitment terms are contractual. Batch vs standard is inferable from the service tier field where present, otherwise not. |
| **Google Cloud Billing + Vertex** | Service account, workload identity federation preferred | `roles/billing.viewer` + BigQuery `dataViewer` on the **detailed billing export dataset** | Poll BigQuery | Detailed export: per-SKU, per-day, labels, credits | SKU-level Vertex charges, CUD/GSU credits as negative lines, project/label attribution | Detailed export must be **enabled by the customer** and is **not backfilled** — data starts the day it is turned on. GSU commitments appear as credits, not as a commitment object; the term and the cancellation penalty are contractual. Token counts are not in billing; they come from Vertex request logs if the customer enabled them. |
| **AWS Cost & Usage Report + Bedrock** | Cross-account IAM role with `ExternalId`, no user keys | `s3:GetObject`/`ListBucket` on the CUR bucket + `ce:GetCostAndUsage` | Poll S3 (CUR 2.0 Parquet) | Hourly line items, ~8–24h lag, restated up to ~3 days | `lineItem/UsageType` per Bedrock model, `reservation/*` and `savingsPlan/*` columns, RI/SP amortisation, resource tags | **Bedrock Provisioned Throughput bills hourly regardless of use** — the CUR shows the charge, never the utilization. Token counts are absent unless Bedrock model-invocation logging is on (customer-enabled, S3/CloudWatch destination). AWS India excluded from RI Marketplace; irrelevant for reads but relevant to Layer 1 advice. |
| **Azure Cost Management + Foundry/PTU** | Entra ID app registration, client credentials or federated | `Cost Management Reader` at billing-account or MCA-billing-profile scope, plus `Reader` on the Foundry resource | Poll (Exports to a storage account preferred over the query API) | Daily amortised + actual cost; PTU reservation utilization API available | Reservation order, term, expiry, and — uniquely — **`ReservationUtilizationSummaries`, an actual utilization percentage** | Refunds on cancellation go **to the original payment instrument** — the credit card for card purchases, the next invoice for MCA wire purchases — and the **$50,000 rolling-12-month cancellation cap is reservations-wide for the billing profile or enrolment**, not PTU-specific, so it is a *shared* budget across every reservation the customer holds. A contractual fact not in any API, and the shared-budget property is the part customers get wrong. Model-level token counts require Foundry diagnostic settings to be enabled. |
| **LiteLLM** | Import: DB read replica or `/spend/logs` export | Read-only DB user or read-scoped virtual key | Poll or file drop | Per-request | The best source we get: per-request model, provider, token counts by class, latency, cost, custom metadata | Only covers traffic that went through the gateway. Version skew in the spend-log schema is real. |
| **OpenRouter** | Provisioning/activity export | Read-only key | Poll `/activity` + file export | Per-request, daily rollup | Model, provider actually served, native + normalized token counts, cost, cache tokens | The **provider actually served** field is the single most valuable column in the entire ingest surface — it is the only place a customer's own logs reveal routing substitution. |
| **Portkey** | Analytics/logs export | Read-only | File drop / API | Per-request | Virtual-key attribution, cost, latency, guardrail outcomes | Post-acquisition schema stability is a risk; treat as best-effort. |
| **Helicone** | Export (product in maintenance mode) | Read-only | File drop | Per-request | Request/response metadata, token counts, cost | Treat as a one-shot historical import, not a live connector. |
| **Generic CSV/Parquet drop** | Signed upload URL | — | Manual | Any | Whatever the customer has | The escape hatch. Every enterprise has a spreadsheet; ingest it rather than losing the deal. |
| **Commitment terms** | **Human-entered, document-attached** | — | UI form + PDF upload | — | Amount, currency, start, end, rollover treatment, true-up rights, overage rate, model lock, minimum draw | **There is no API for any commitment's terms at any provider.** This is not a gap we can engineer around. Treat it as first-class structured data entry with an attached source document, versioned, with an "unverified" flag until a human confirms against the Order Form. |

#### 2.2.2 Polling, backfill, and rate limits

- **Everything is polled.** No provider offers a usage webhook. Do not design for one.
- **Cadence:** hourly for OpenAI/Anthropic usage; every 4h for AWS CUR (new manifest detection); daily for GCP BigQuery export and Azure exports; every 15 min for gateway log tails. Jitter every schedule by ±10% of the interval to avoid thundering herds against a shared provider tenant.
- **Backfill on connect:** attempt 400 days, degrade gracefully. OpenAI/Anthropic usage endpoints will paginate; AWS CUR gives whatever is in the bucket; **GCP detailed export gives nothing before the day it was enabled** — so the connect flow must detect this and tell the customer immediately, with the exact console steps to enable it, because the value of the product is proportional to history length.
- **Rate limits:** every connector runs behind a per-tenant, per-provider token bucket with configured limits, honours `Retry-After` and `x-ratelimit-*` headers, and backs off exponentially with full jitter. A connector that gets 429'd must never retry into the customer's production quota — treat 429 as a hard stop for the window and alert internally, because a measurement product that degrades a customer's production traffic is a dead product.
- **Restatement:** AWS restates the CUR for up to ~3 days and GCP restates credits. Ingest is therefore **idempotent and versioned**: every ingest run writes rows keyed by `(source_id, source_line_id, statement_version)`, and the normalized layer always reads the highest version. Never `UPDATE` a raw row; insert a new version and let the view pick the winner.

#### 2.2.3 Where the data is genuinely unavailable, and how we estimate around it

Be honest in the UI. Every derived number carries a `data_quality` enum and a completeness percentage, and the PDF prints them.

| Gap | Estimation method | How we label it |
|---|---|---|
| **Bedrock PT utilization** (billed hourly regardless of use) | Utilization = (invoked tokens from model-invocation logs) ÷ (provisioned throughput × hours). If logging is off, we can only report the charge, and we say so. | `estimated` if logs partial; `unmeasurable` if logs absent — and we surface a one-click "here is how to turn on invocation logging" card. |
| **Token counts absent from cloud billing** | Invert the SKU rate: `tokens ≈ cost ÷ rate(model, class, region, date)` from our `price_point` table, split input/output by the tenant's own observed ratio from any source that does report both. | `derived`. Confidence degrades sharply when the tenant's mix is volatile; we show the input/output split as a range. |
| **Cache classification missing** | Estimate cache-read share from the tenant's gateway logs where any exist, else from the panel median for that model family and workload archetype. | `estimated`, and the effective-price number carries a widened band. |
| **Reasoning tokens not itemised** | Where the provider reports only total output, apply the tenant's own measured reasoning ratio from a reporting source; else the panel median for that model at that effort level. Artificial Analysis's convention — assume 2,000 reasoning tokens when unreported — is the fallback of last resort and must be labelled as such. | `estimated`. Flagged as **seller-controlled meter risk** in the CTO view. |
| **Commitment expiry and rollover treatment** | No estimation. A human reads the Order Form. | `unverified` until confirmed, and the forecast refuses to run on an unverified commitment for reporting purposes (it runs internally with a warning). |
| **Committed vs on-demand rate** | If the contracted rate is unknown, back it out: `effective_rate = commitment_amount ÷ contracted_units`, else infer from the observed discount to list across the term. | `derived`. |

---

### 2.3 The normalization problem and the core data model

**One venue, one unit of account.** Layer 0 and Layer 2 do different jobs — Layer 0 normalises *observed historical consumption* so a CFO can compare what was actually spent across six providers, while Layer 2 prices a *forward contract* on capacity that has not been delivered yet — but they use **the same unit of account: the dTok, as defined in `04-market-and-contract-specification.md` §2.1**. That is deliberate, not an accident of reuse. A venue with two units of account cannot produce a coherent index: the historical series that anchors the index and the contract that settles against it would be denominated in different things, every published number would need a conversion factor, and that conversion factor would immediately become the most manipulable parameter in the system. It would also make the IOSCO P7 claim untrue — a benchmark cannot be "anchored by observable transactions" if the transactions are measured in a unit the benchmark is not quoted in. So: doc 04 owns the unit, this document implements it, and any Layer-0 measure that is not the unit of account is labelled a diagnostic and never quoted as a price.

#### 2.3.1 Why "tokens" cannot be the unit

Six independent reasons, each individually sufficient:

1. **Tokenizer non-equivalence.** The same text is a different token count across model families — up to **15× across languages**, and >4× even for byte-level tokenizers on some pairs. A token is not a consistent unit of work.
2. **Prompt caching.** A cache read costs **0.1× base** at OpenAI and Anthropic, and on DeepSeek a hit costs ~3.2% of a miss — **a 31× price ratio on the same nominal token**. Cache hit rate is a property of the *buyer's traffic shape* (Anthropic reports 30–98%), not the seller's capacity.
3. **Batch and modifier stacking.** Multipliers stack multiplicatively: Batch (0.5×) × cache read (0.1×) = **0.05×**; Fast Mode (2×) × residency (1.1×) = **2.2×**. The legitimate range for one token of the same model on the same rate card is **44×**, with zero quality variance and zero fraud.
4. **Reasoning tokens.** Billed as output, invisible to the buyer, adaptively chosen by the model, and their volume is under the *seller's* control. On a token-denominated commitment this is a moral-hazard bomb.
5. **Context-length tiers.** Long context is a step function — Gemini 3.1 Pro doubles above 200k, OpenAI charges 2× on the GPT-5.6 family, Anthropic charges nothing extra. Two buyers drawing the same nominal contract face a 2× cost difference from context distribution alone.
6. **Committed vs on-demand rates.** The same token has two prices for the same buyer in the same hour depending on which bucket it draws from.

**Corollary and reconciliation trap:** Anthropic's `input_tokens` is **exclusive** of cache fields (total input = `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens`); OpenAI's `input_tokens` is **inclusive** of `cached_tokens` and `cache_write_tokens`. Getting this backwards mis-bills by exactly the cache size — a three-order-of-magnitude error on a 100k-token cached prefix. Every provider adapter ships with a round-trip reconciliation test against a recorded fixture, and CI fails if the adapter's reconstructed cost deviates from the provider's own reported cost by more than **0.5%** on the fixture.

#### 2.3.2 The normalization scheme

Three stages. Do them in this order and never skip stage 1.

**Stage 1 — Billing-class decomposition (lossless).** Every raw usage line is exploded into one or more rows of `(billing_class, quantity, unit, modifier_set)`. There are exactly eleven billing classes in v1 and the enum is closed:

`input_uncached · input_cache_write_5m · input_cache_write_1h · input_cache_read · output_visible · output_reasoning · embedding_input · image_input · audio_second · tool_call_metered · container_hour`

with an orthogonal modifier set: `batch ∈ {none, batch}`, `speed ∈ {standard, fast, flex}`, `residency ∈ {default, regional}`, `context_tier ∈ {short, long}`, `rate_basis ∈ {list, committed, promotional}`. This decomposition is the only thing in the system that must be exactly right, because everything downstream is a function of it. It is lossless and reversible: multiplying the decomposition by the applicable `price_point` must reproduce the provider's own charge to within 0.5%.

**Stage 2 — Reference-tokenizer recount.** Where request/response text is available (gateway logs), recount in a single reference tokenizer — `o200k_base`, the same choice Artificial Analysis makes — and store **both** counts. The delta is a first-class metric: a persistent, one-sided drift between provider count and reference count is a substitution or metering-fraud signal. Where text is unavailable (billing-only connectors), apply a per-(model_family, language_mix) calibration ratio learned from tenants who do have gateway logs, and label the result `derived`.

**Stage 3 — The canonical unit: the dTok.**

There is exactly one unit of account in this venue, and it is defined in `04-market-and-contract-specification.md` §2.1, not here. Layer 0 does not get its own unit.

> **dTok** = one normalized token. **dTPM** = normalized tokens per minute. Layer 0 reports and quotes in **$ per million dTok ($/M dTok)**, the same quotation convention as the Layer 2 contract, in methodology version `dtok-v1`.

The weights are doc 04's table, reproduced here because the code implements it and must not drift from it:

| Metered component | dTok |
|---|---|
| Uncached input token, recounted in `o200k_base` | **1.00** |
| Cache read | **0.10** |
| Cache write, 5-minute TTL | **1.25** |
| Cache write, 1-hour TTL | **2.00** |
| Visible output token | **R_out** — grade-specific, frozen at listing: **5.0 (G1, G2), 4.0 (G3), 3.0 (G4)** |
| Reasoning token | **R_out**, counted only up to **ρ = 4.0 ×** visible output; beyond ρ it is metered and reported but does not count against the buyer's draw |
| Any request with context > 200,000 tokens | **×2.00** on all input components of that request |
| Batch / async delivery | **×0.50** |
| Tool-definition system overhead | **1.00**, as uncached input |

The weights are **published, versioned methodology parameters** owned by the Grade Committee under the contract spec, reviewed on the doc 04 cadence, never silently changed and never forked by Layer 0. `dtok-v1` in this document is the same object as the version pin carried in a Layer 2 series. This is the Henry Hub move: denominate in **delivered work (MMBtu)**, not volume (cubic feet).

Two parallel measures, both stored. Only the first is the unit of account:

- **`dtok_consumed`** — the canonical dTok count, computed exactly as the table above: cache reads at **0.10**. This is what the buyer is charged for, what the index is built on, and what a Layer 2 contract is denominated in.
- **`dtok_delivered`** — a **Layer-0 diagnostic only**, never a unit of account: the same count with cache reads re-weighted to **1.00** (full uncached-input weight), because the buyer did get the context in. It never appears in a price, a contract, or the index.

`dtok_delivered / dtok_consumed` is the **cache efficiency ratio**, and it is the single most actionable number the platform produces for an engineering team. Expressing it as a ratio of two dTok counts rather than as a second unit is deliberate: a diagnostic that has its own unit becomes a second currency within a year.

**Grade normalization across model families.** dTok already absorbs the *composition* of a workload — cache mix, batch, context tier, output ratio via R_out. It does not absorb *capability*: an Opus-grade dTok and a Haiku-grade dTok are the same unit of work at different prices. We do not attempt an absolute capability score. We use the Coffee-C pattern: an empirical **grade differential table** measuring the residual price of capability after dTok normalization, computed from our own panel, published and versioned:

```
differential(G, t) = median_{panel, trailing 30d} ( realised $/M dTok at grade G )
                   ÷ median_{panel, trailing 30d} ( realised $/M dTok at grade G2 )

differential(G2, t) ≡ 1.000 by construction
```

Grade `G` is assigned by band on measured attributes (§4.2), never by model name. The reference grade is **G2**, the launch workhorse grade — doc 04 defines grades **G1–G4** and G2 is the deepest band at listing, so it is the only defensible denominator; a differential table based on a thin grade is a table with a noisy denominator. (An earlier draft of this section referenced a grade `G0`, which does not exist in the contract spec. G2 is the reference.) Note that because R_out is itself grade-specific, `differential(G, t)` is a *residual* capability spread, not a re-statement of the output ratio — the two must not be composed twice, and the reference implementation asserts this. This is transaction-anchored by construction, which is exactly what IOSCO P7 asks for and exactly what the posted-rate indices the CFTC criticised are not.

#### 2.3.3 Schemas

Postgres 17. Money is `NUMERIC(20,6)`, never float, and every amount column is accompanied by a currency column. Times are `timestamptz`, stored UTC. Tenancy is enforced by row-level security on `tenant_id`, not by application code.

```sql
-- ============================================================
-- provider_account: one connected billing surface.
-- ============================================================
CREATE TYPE provider_kind AS ENUM (
  'openai','anthropic','google_vertex','aws_bedrock','azure_foundry',
  'mistral','groq','deepseek','together','litellm','openrouter',
  'portkey','helicone','manual_csv');

CREATE TABLE provider_account (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenant(id),
  provider            provider_kind NOT NULL,
  -- provider-side identity: org id, payer account id, billing profile id, project id
  external_account_id text NOT NULL,
  display_name        text NOT NULL,
  -- KMS envelope: ciphertext of the DEK-encrypted credential. Never plaintext.
  credential_ref      uuid REFERENCES connector_credential(id),
  granted_scopes      text[] NOT NULL,
  -- hard gate: connect flow refuses any credential whose verified scopes
  -- intersect the write set. Enforced again here so a bad backfill can't slip through.
  CONSTRAINT read_only_scopes CHECK (
    NOT (granted_scopes && ARRAY['write','admin','billing.write','iam.write','*'])),
  ingest_enabled      boolean NOT NULL DEFAULT true,
  earliest_available  date,        -- e.g. the day GCP detailed export was enabled
  last_success_at     timestamptz,
  last_error          jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, provider, external_account_id)
);

-- ============================================================
-- commitment: the contractual obligation. Mostly human-entered,
-- because no provider exposes commitment terms over an API.
-- ============================================================
CREATE TYPE commitment_kind AS ENUM (
  'prepaid_credit',            -- OpenAI/Anthropic/Google credits, 1-yr expiry
  'spend_minimum',             -- enterprise Order Form minimum
  'reserved_throughput',       -- Azure PTU, Bedrock PT, Vertex GSU, OCI DAC
  'guaranteed_capacity',       -- OpenAI GC: portable, not model-locked
  'cloud_commit',              -- AWS EDP / GCP CUD / Azure MACC
  'priority_tier');            -- Anthropic Priority Tier

CREATE TYPE rollover_treatment AS ENUM ('forfeit','rollover','partial_rollover','unknown');

CREATE TABLE commitment (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenant(id),
  provider_account_id   uuid NOT NULL REFERENCES provider_account(id),
  kind                  commitment_kind NOT NULL,
  amount                numeric(20,6) NOT NULL CHECK (amount > 0),
  currency              char(3) NOT NULL,          -- ISO 4217. TRY is a first-class case.
  amount_usd_ref        numeric(20,6) NOT NULL,    -- at fx_rate_date, for cross-tenant rollups
  fx_rate_date          date NOT NULL,
  starts_on             date NOT NULL,
  ends_on               date NOT NULL,
  CONSTRAINT term_ordered CHECK (ends_on > starts_on),
  rollover              rollover_treatment NOT NULL DEFAULT 'unknown',
  model_locked          boolean NOT NULL DEFAULT false,
  locked_models         text[],                     -- populated iff model_locked
  CONSTRAINT lock_consistent CHECK (
    (model_locked AND locked_models IS NOT NULL) OR
    (NOT model_locked AND locked_models IS NULL)),
  min_draw_per_period   numeric(20,6),              -- take-or-pay floor, if any
  overage_rate_basis    text,                       -- 'list' | 'contracted' | 'unknown'
  true_up_right         boolean,                    -- can the customer true up into the tier?
  early_cancel_terms    text,
  -- restructuring optionality, drives Layer 1 playbook selection
  exchangeable          boolean NOT NULL DEFAULT false,   -- Azure reservation exchange
  -- Azure: reservations for savings-plan-supported services purchased before
  -- 2027-02-01 retain exactly ONE final exchange; purchased on/after, none.
  final_exchange_used   boolean NOT NULL DEFAULT false,
  exchange_policy_cliff date,                              -- 2027-02-01 for Azure
  scope_changeable      boolean NOT NULL DEFAULT false,   -- Vertex GSU scope change
  portable              boolean NOT NULL DEFAULT false,   -- OpenAI Guaranteed Capacity
  source_document_uri   text,                        -- object-store ref to the Order Form
  verified_by           uuid REFERENCES app_user(id),
  verified_at           timestamptz,
  data_quality          text NOT NULL DEFAULT 'unverified'
                        CHECK (data_quality IN ('unverified','verified','derived')),
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON commitment (tenant_id, ends_on);

-- ============================================================
-- usage_event: raw, immutable, append-only, versioned.
-- Partitioned monthly. Never UPDATE. Restatements insert a new
-- statement_version and the normalizer takes MAX.
-- ============================================================
CREATE TABLE usage_event (
  id                  bigint GENERATED ALWAYS AS IDENTITY,
  tenant_id           uuid NOT NULL,
  provider_account_id uuid NOT NULL,
  ingest_run_id       uuid NOT NULL REFERENCES ingest_run(id),
  source_line_id      text NOT NULL,     -- provider's own line/bucket identifier
  statement_version   int  NOT NULL DEFAULT 1,
  occurred_at         timestamptz NOT NULL,
  grain               text NOT NULL CHECK (grain IN ('request','hour','day')),
  model_slug          text,              -- as reported; may be an alias, not a snapshot
  model_snapshot      text,              -- resolved snapshot where determinable
  served_provider     text,              -- from OpenRouter/gateway: who ACTUALLY served
  project_ref         text,
  raw                 jsonb NOT NULL,    -- verbatim provider payload
  reported_cost       numeric(20,6),
  reported_currency   char(3),
  ingested_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, occurred_at, id)
) PARTITION BY RANGE (occurred_at);

CREATE UNIQUE INDEX usage_event_idem
  ON usage_event (tenant_id, provider_account_id, source_line_id, statement_version);
REVOKE UPDATE, DELETE ON usage_event FROM app_rw;   -- append-only, enforced by grant

-- ============================================================
-- normalized_usage: the decomposition. One row per
-- (usage_event, billing_class, modifier_set).
-- ============================================================
CREATE TYPE billing_class AS ENUM (
  'input_uncached','input_cache_write_5m','input_cache_write_1h','input_cache_read',
  'output_visible','output_reasoning','embedding_input','image_input',
  'audio_second','tool_call_metered','container_hour');

CREATE TABLE normalized_usage (
  id                  bigint GENERATED ALWAYS AS IDENTITY,
  tenant_id           uuid NOT NULL,
  usage_event_id      bigint NOT NULL,
  occurred_at         timestamptz NOT NULL,
  commitment_id       uuid REFERENCES commitment(id),   -- null = on-demand
  class               billing_class NOT NULL,
  qty_provider        numeric(20,4) NOT NULL,   -- provider's own count
  qty_reference       numeric(20,4),            -- o200k_base recount; null if unavailable
  tokenizer_delta_pct numeric(8,4)
     GENERATED ALWAYS AS (
       CASE WHEN qty_reference IS NULL OR qty_provider = 0 THEN NULL
            ELSE (qty_reference - qty_provider) / qty_provider * 100 END) STORED,
  batch_flag          boolean NOT NULL DEFAULT false,
  speed_tier          text NOT NULL DEFAULT 'standard',
  residency_flag      text NOT NULL DEFAULT 'default',
  context_tier        text NOT NULL DEFAULT 'short',
  rate_basis          text NOT NULL DEFAULT 'list',
  price_point_id      uuid REFERENCES price_point(id),
  cost                numeric(20,6) NOT NULL,
  currency            char(3) NOT NULL,
  cost_usd_ref        numeric(20,6) NOT NULL,
  dtok_consumed       numeric(20,8) NOT NULL,  -- canonical unit of account (doc 04 §2.1)
  dtok_delivered      numeric(20,8) NOT NULL,  -- Layer-0 diagnostic only; cache reads at 1.00
  dtok_method_version text NOT NULL DEFAULT 'dtok-v1',
  data_quality        text NOT NULL
                      CHECK (data_quality IN ('measured','derived','estimated','unmeasurable')),
  PRIMARY KEY (tenant_id, occurred_at, id)
) PARTITION BY RANGE (occurred_at);
CREATE INDEX ON normalized_usage (tenant_id, commitment_id, occurred_at);

-- ============================================================
-- price_point: bitemporal rate card. Every rate we have ever
-- believed, with the window it applied to and when we learned it.
-- ============================================================
CREATE TABLE price_point (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider          provider_kind NOT NULL,
  model_snapshot    text NOT NULL,
  class             billing_class NOT NULL,
  batch_flag        boolean NOT NULL DEFAULT false,
  speed_tier        text NOT NULL DEFAULT 'standard',
  residency_flag    text NOT NULL DEFAULT 'default',
  context_tier      text NOT NULL DEFAULT 'short',
  region            text NOT NULL DEFAULT 'global',
  rate_basis        text NOT NULL DEFAULT 'list',
  tenant_id         uuid REFERENCES tenant(id),   -- non-null only for contracted rates
  unit              text NOT NULL DEFAULT 'per_million_tokens',
  rate              numeric(20,10) NOT NULL CHECK (rate >= 0),
  currency          char(3) NOT NULL DEFAULT 'USD',
  effective_from    timestamptz NOT NULL,
  effective_to      timestamptz,                   -- null = still in force
  observed_at       timestamptz NOT NULL DEFAULT now(),
  source_uri        text NOT NULL,                 -- rate card URL or Order Form ref
  EXCLUDE USING gist (
    provider WITH =, model_snapshot WITH =, class WITH =,
    batch_flag WITH =, speed_tier WITH =, residency_flag WITH =,
    context_tier WITH =, region WITH =, rate_basis WITH =,
    coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid) WITH =,
    tstzrange(effective_from, effective_to) WITH &&)
);
```

The `EXCLUDE USING gist` constraint is doing real work: it makes overlapping rate windows for the same SKU **impossible at the database level**. A pricing bug that would otherwise silently double-count becomes a failed insert.

```sql
-- ============================================================
-- grade_observation: what the surveillance layer measured.
-- Written by Layer 2, read by Layer 0 (for capability normalization)
-- and by Layer 3 (as an index input). Exists from month 0 with
-- only the tenant's own endpoints in it.
-- ============================================================
CREATE TABLE grade_observation (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  observed_at       timestamptz NOT NULL,
  endpoint_id       uuid NOT NULL REFERENCES endpoint(id),
  probe_suite       text NOT NULL,     -- 'kbf-v3' | 'met-v1' | 'perf-v2' | 'bench-inspect-v4'
  probe_run_id      uuid NOT NULL,
  claimed_model     text NOT NULL,
  identity_pvalue   numeric(10,8),     -- KBF / MET; null for perf-only suites
  identity_verdict  text CHECK (identity_verdict IN ('consistent','anomalous','inconclusive')),
  ttft_ms_p50       int, ttft_ms_p95 int, ttft_ms_p99 int,
  tps_p50           numeric(10,2), tps_p05 numeric(10,2),
  error_rate_429    numeric(6,4), error_rate_5xx numeric(6,4),
  bench_suite       text, bench_score numeric(8,4),
  peer_z            numeric(8,4),      -- peer-relative z-score on the same grade cohort
  assigned_grade    text,              -- band assignment, see 04-market-and-contract-spec
  probe_cost_usd    numeric(12,6) NOT NULL DEFAULT 0,
  UNIQUE (endpoint_id, probe_suite, probe_run_id)
);
CREATE INDEX ON grade_observation (endpoint_id, observed_at DESC);

-- ============================================================
-- stranding_forecast: one row per (commitment, as_of). Immutable.
-- The frozen row at engagement time is the Layer 1 fee baseline,
-- which is why it can never be recomputed in place.
-- ============================================================
CREATE TABLE stranding_forecast (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL,
  commitment_id         uuid NOT NULL REFERENCES commitment(id),
  as_of                 date NOT NULL,
  model_version         text NOT NULL,     -- 'strand-v1.3'
  input_days_observed   int  NOT NULL,
  input_completeness    numeric(5,2) NOT NULL,   -- % of days with 'measured' quality
  consumed_to_date      numeric(20,6) NOT NULL,
  remaining             numeric(20,6) NOT NULL,
  required_run_rate     numeric(20,6) NOT NULL,  -- per day, to consume remainder by ends_on
  observed_run_rate_28d numeric(20,6) NOT NULL,
  p_strand              numeric(6,5) NOT NULL CHECK (p_strand BETWEEN 0 AND 1),
  expected_stranded     numeric(20,6) NOT NULL,
  stranded_p10          numeric(20,6) NOT NULL,
  stranded_p50          numeric(20,6) NOT NULL,
  stranded_p90          numeric(20,6) NOT NULL,
  exhaustion_date_p50   date,              -- null if never exhausted on the p50 path
  strand_lock_date      date,              -- first date P(strand>0) > 0.95
  forecast_quality      text NOT NULL CHECK (forecast_quality IN ('high','medium','low')),
  paths                 int NOT NULL,      -- MC path count actually run
  seed                  bigint NOT NULL,   -- reproducibility: same seed, same numbers
  computed_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (commitment_id, as_of, model_version)
);
```

Every forecast row stores its seed and its model version. Re-running `strand-v1.3` with the same seed on the same input window must reproduce the row bit-for-bit; there is a CI test that asserts this. Reproducibility is not fastidiousness — it is what makes the Layer 1 success-fee baseline defensible when a customer disputes an invoice.

---

### 2.4 The four output numbers

Everything above exists to produce these. Each is a materialised view refreshed nightly and on demand.

**These four are not the whole of Layer 0.** Two further modules run at equal priority off the same ingest and the same `commitment` dataset — the **price-spread engine** (§2.6) and the **lease-classification module** (§2.7). The four numbers below are the *volume* view of a commitment; §2.6 is the *price* view, and it is the one that carries the non-discretionary demand.

**① Total committed spend and its expiry schedule.**
`Σ commitment.amount_usd_ref` over active commitments, bucketed by `ends_on` into 30/60/90/180/365-day bands, split by `kind` and by `model_locked`. Presented as a stacked bar on a time axis with a second series for *already consumed*. The only subtlety is double-counting: a Bedrock PT reservation inside an AWS EDP is committed twice at two levels. Resolve with an explicit `parent_commitment_id` and count only leaves in the total, showing the umbrella separately.

**② Projected consumption against each commitment.**
The p50 cumulative-consumption path from §2.5, in commitment currency, plotted against the linear "required run rate" line. The visual is the product: the moment those two lines diverge is the moment the customer understands what they bought.

**③ Projected stranded value and the date it becomes worthless.**
`expected_stranded` with the p10–p90 band, plus two dates: `exhaustion_date_p50` (when the commitment is projected to be fully drawn) and **`strand_lock_date`** (the first date after which P(strand > 0) exceeds 0.95 — the point past which no realistic acceleration saves it). `strand_lock_date` is the number that sells the product, because it converts an abstraction into a deadline.

**④ Effective realised price per unit of capability.**
```
effective_price(grade G, window) =
    Σ cost_usd_ref   over normalized_usage at grade G
  ÷ ( Σ dtok_consumed over normalized_usage at grade G ÷ 1,000,000 )
                                        → $ per million dTok
```
The denominator is `dtok_consumed`, the unit of account — never `dtok_delivered`, which would understate the realised price by the cache-efficiency ratio. Then cross-grade-comparable via `differential(G, t)` from §2.3.2, which is referenced to **G2**. Reported per provider, per model family, per team, and blended. Alongside it, always, three diagnostics: cache efficiency ratio, reasoning ratio, and the share of spend drawing on committed versus on-demand rate. A CTO who sees a blended $/M dTok 40% above the panel median and a 12% cache hit rate now knows what to do on Monday.

### 2.5 The stranding forecast algorithm

Start simple, ship it, backtest it, then earn the right to complicate it. `strand-v1` is deliberately unfashionable.

**Inputs.** Commitment `(amount, currency, starts_on, ends_on, rollover, min_draw, model_locked)`; daily attributed spend series `s_1..s_n` for that commitment; a calendar of business days and holidays for the tenant's primary jurisdiction (TR and US both matter); known scheduled step-changes (announced provider price moves, e.g. Sonnet 5 $2/$10 → $3/$15 on 1 Sept 2026; customer-declared launches); the panel prior for cold start.

**Method.**

1. **Attribute and aggregate.** Roll `normalized_usage` to daily spend per commitment. Where attribution is ambiguous (usage that could draw on either of two commitments), apply the provider's own drawdown ordering; where unknown, allocate pro-rata and mark `data_quality = 'derived'`.
2. **Decompose in log space.** `y_t = log(s_t + ε)`, ε = 1% of the trailing median. Trend: **Theil–Sen slope** over the trailing 56 days — chosen over OLS because it is robust to the launch spikes and outage troughs that dominate this data. Weekly seasonality: multiplicative day-of-week factors as the median ratio of `s_t` to its centred 7-day mean, over the trailing 12 weeks. Residual `r_t = y_t − trend_t − dow_t`.
3. **Monte Carlo, 10,000 paths, fixed seed.** For each path:
   - Draw a trend slope from the Theil–Sen 90% confidence interval (uniform over the interval is adequate and honest).
   - Simulate residuals by **stationary block bootstrap** with mean block length 7 days, preserving the autocorrelation that daily API traffic obviously has.
   - Apply a **level-shift jump process**: with probability `p_j = 0.08` per remaining month, multiply the level by a factor drawn from the empirical distribution of month-over-month level shifts observed across the whole customer panel for that provider. This is what captures "the team shipped a new product" and "the provider raised prices 50%," and it is the term that makes the intervals honest rather than decoratively narrow.
   - Apply known scheduled step-changes deterministically on their announced dates.
4. **Cumulate and clip.** Cumulative consumption per path, capped at `amount`. `stranded_path = max(0, amount − cumulative_at_expiry)`. For `rollover = 'rollover'`, stranded is zero by definition and we report *deferred* value instead; for `'unknown'`, run both and report the forfeit case as the headline with the rollover case as the optimistic bound — and flag that the ambiguity itself is the finding.
5. **Outputs.** `p_strand = mean(stranded_path > tol)` with `tol = 0.5%` of amount; `expected_stranded = mean(stranded_path)`; p10/p50/p90; `exhaustion_date_p50`; and `strand_lock_date` by binary search over dates `d` for the first `d` where the forecast re-run from `d` yields `p_strand > 0.95`.

**Cold start (< 28 days of history).** Hierarchical shrinkage: pool by `(provider, commitment_size_bucket, kind)` across tenants, shrink the tenant's observed run rate toward the pooled median with weight `n/(n+21)`. Widen intervals, set `forecast_quality = 'low'`, and **suppress the customer-facing dollar alert** until `n ≥ 28`. Never show a CFO a number we cannot defend.

**Backtest — the gate for shipping v1.** Rolling-origin evaluation over every commitment in the panel with ≥120 days of history. Cut at T−30, T−60, T−90, T−120 days before expiry; forecast forward; compare to realised.

| Metric | Definition | Ship gate |
|---|---|---|
| **CRPS** | Continuous ranked probability score on stranded value, vs two baselines: (a) naive — trailing-28d mean run rate extrapolated linearly; (b) drift-free random walk | ≥ **15% improvement** over the better baseline at every horizon |
| **PIT calibration** | Realised stranded value's quantile in the predictive distribution should be U(0,1); Kolmogorov–Smirnov test | KS p > 0.05 |
| **80% interval coverage** | Fraction of realised values inside p10–p90 | in **[0.72, 0.88]** |
| **Brier score + reliability** | On the binary `strand > 0`, with a decile reliability plot | Brier < 0.18, no decile off the diagonal by > 0.15 |
| **`strand_lock_date` precision** | Of commitments where we declared lock, fraction that actually stranded | ≥ **0.90** — this alert must almost never be wrong, because it is the one that triggers a Layer 1 engagement |

If the panel is too small at month 6 to backtest honestly, say so in the UI and run the forecast in shadow mode. A miscalibrated forecast shipped early destroys the only asset this company has, which is being the party whose numbers are true.

### 2.6 The price-spread engine — `spread-v1`

**Equal priority to `strand-v1`, and built alongside it rather than after it.** The stranding forecast answers *how much of this commitment will you fail to consume*. The spread engine answers *is the rate you are locked into above the market*, and that is the half of Layer 0 that carries the compulsory demand. A multi-year fixed-rate capacity commitment sitting above a falling forward market is onerous under IAS 37.68 **at 100% utilisation** — the cost exceeds the benefit not because the buyer wasted anything but because capacity got cheaper. Testing that requires comparing committed rate to forward market rate over the remaining term, which requires a market price, which does not exist. See `13-resolving-the-open-tensions.md`, Tension 3.

**The framing constraint, and it is an engineering requirement as much as a marketing one (§0.3).** The UI, the PDF and the API must never assert that an auditor requires this number, and must never label a spread a "provision." US GAAP has no general onerous-contract model; IFRS 37.66 imposes an *assessment* obligation, not a *measurement* one; IAS 37.68 caps any provision at the least net cost of exiting. The permitted claim is *"your committed rate is above market by $X over the remaining term; this is the input to a provision question, and here is how the number was derived."* Enforced by the same copy-review gate as the Howey constraints.

**Inputs.**

| Input | Source | Notes |
|---|---|---|
| Committed effective rate | `commitment` + `price_point` where `rate_basis = 'committed'`, plus realised `normalized_usage` | The *effective* rate, not the headline: amortise fees, minimums, true-up and overage bands over the committed volume. Where a commitment is a spend minimum rather than a rate, derive the implied rate from the drawdown schedule and mark `data_quality = 'derived'`. |
| Equivalence key | `(grade, region, data_class)` per doc 04 §2 | The same decomposition that makes cross-provider comparison possible in §2.3.2. A spread computed against a non-equivalent grade is worse than no spread. |
| Forward market rate | `market_reference` (below), by tenor bucket across the remaining term | Basis hierarchy: cleared venue print > binding unfilled quote > panel contribution > attested bilateral > posted rate > modelled. Publish the mix, never the blended number alone. |
| Remaining term and remaining units | `commitment.ends_on`, `strand-v1`'s p50 consumption path | The spread applies to units the buyer will actually take **plus** units they are obliged to pay for regardless — the two are different and both are reported. |
| Termination / exit cost | `commitment` exit terms, human-entered from the Order Form | IAS 37.68's *"least net cost of exiting"*. This is the cap, and omitting it is the single most likely way to produce an indefensible number. |

**Outputs**, one immutable row per `(commitment, as_of, model_version)`:

- **Committed effective rate** and **forward market rate** per tenor bucket, in `$/M dTok`, both carrying their `reference_basis` mix and completeness percentage.
- **Spread per unit**, and **spread in currency** across the remaining term, with a p10/p50/p90 band inherited from the forward curve's own uncertainty — never a point estimate.
- **The provision-relevant figure:** `LEAST(spread_total, termination_fee)` — explicitly labelled as the IAS 37.68 ceiling, with both components shown. If the exit cost is unknown, the figure is suppressed and the gap named, exactly as §2.2.3 handles unmeasurable usage.
- **`onerous_indicated`** — a boolean with a reason string, never a conclusion. It flags that a discussion is warranted; it does not assert an accounting outcome.
- **The Layer 1/Layer 2 routing signal.** A commitment whose *volume* is the problem goes to the desk, which can restructure it. A commitment whose *price* has moved against the holder goes to the venue, because a desk cannot fix a bad price — only a hedge can (Tension 6). This field is the non-discretionary form of that rule.

**Data model.**

```sql
-- ============================================================
-- market_reference: the forward rate for an equivalent
-- (grade, region, data_class) at a tenor. Same bitemporal
-- discipline as price_point, but keyed on the tradeable unit
-- rather than on a provider SKU. This is the table T&E Index
-- (§5) is eventually published from; spread-v1 is its first
-- consumer and exists long before the index does.
-- ============================================================
CREATE TYPE reference_basis AS ENUM (
  'venue_print',         -- cleared T&E Clear lot. Strongest.
  'desk_brokered',       -- T&E Desk-brokered bilateral deal: provider-consented,
                         -- both sides countersigned. Rank 1b, doc 04 §8.2 —
                         -- FULL WEIGHT, equal to venue_print. This is the
                         -- primary source before the venue exists. Requires
                         -- consent_instrument_ref AND countersignature_ref.
                         -- T&E must be broker, never principal (doc 04 §8.4).
  'venue_quote',         -- binding RFQ quote, unfilled
  'panel_contributed',   -- contributor code of conduct applies
  'observed_bilateral',  -- customer-attested Order Form rate
  'posted_rate',         -- provider rate card. Weakest; always flagged.
  'modelled');           -- interpolated. Never a headline number.

CREATE TABLE market_reference (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grade               text NOT NULL,           -- G1..G4, doc 04 §2
  region              text NOT NULL,
  data_class          text NOT NULL,           -- residency / processing class
  tenor_start         date NOT NULL,
  tenor_end           date NOT NULL,
  basis               reference_basis NOT NULL,
  unit                text NOT NULL DEFAULT 'per_million_dtok',
  rate                numeric(20,10) NOT NULL CHECK (rate >= 0),
  rate_p10            numeric(20,10),
  rate_p90            numeric(20,10),
  currency            char(3) NOT NULL DEFAULT 'USD',
  n_inputs            int NOT NULL,
  input_hhi           numeric(6,5),            -- concentration of contributors
  methodology_version text NOT NULL,           -- 'ref-v1.0'
  effective_from      timestamptz NOT NULL,
  effective_to        timestamptz,
  observed_at         timestamptz NOT NULL DEFAULT now(),
  -- Rank 1b evidence (doc 04 §8.2). Mandatory for basis='desk_brokered':
  -- a desk print takes full weight only because the administrator holds
  -- more about it than about a venue print.
  consent_instrument_ref  text,                -- provider written-consent instrument (doc id + content hash)
  countersignature_ref    text,                -- both-sides countersigned deal record (doc id + content hash)
  desk_principal          boolean NOT NULL DEFAULT false,  -- must stay false; true = related-party, excluded
  CHECK (tenor_end > tenor_start),
  CHECK (basis <> 'desk_brokered' OR (
           consent_instrument_ref IS NOT NULL
       AND countersignature_ref  IS NOT NULL
       AND desk_principal IS FALSE)),
  EXCLUDE USING gist (
    grade WITH =, region WITH =, data_class WITH =, basis WITH =,
    daterange(tenor_start, tenor_end) WITH &&,
    tstzrange(effective_from, effective_to) WITH &&)
);
CREATE INDEX ON market_reference (grade, region, data_class, tenor_start);

-- ============================================================
-- commitment_spread: one row per (commitment, as_of). Immutable,
-- for the same reason stranding_forecast is: a customer takes
-- this number to their auditor, and it must be reproducible
-- from (seed, model_version, input window) years later.
-- ============================================================
CREATE TABLE commitment_spread (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                uuid NOT NULL,
  commitment_id            uuid NOT NULL REFERENCES commitment(id),
  as_of                    date NOT NULL,
  model_version            text NOT NULL,          -- 'spread-v1.0'
  reference_methodology    text NOT NULL,          -- 'ref-v1.0'
  grade                    text NOT NULL,
  region                   text NOT NULL,
  data_class               text NOT NULL,
  remaining_days           int  NOT NULL,
  committed_rate           numeric(20,10) NOT NULL, -- effective, per M dTok
  committed_rate_basis     text NOT NULL,           -- 'stated' | 'derived'
  market_rate_p50          numeric(20,10) NOT NULL,
  market_rate_p10          numeric(20,10) NOT NULL,
  market_rate_p90          numeric(20,10) NOT NULL,
  reference_basis_mix      jsonb NOT NULL,          -- {venue_print: 0.4, ...}
  spread_per_unit          numeric(20,10) NOT NULL, -- committed − market_p50
  obliged_units_remaining  numeric(20,6)  NOT NULL, -- payable regardless of use
  spread_total_p50         numeric(20,6)  NOT NULL,
  spread_total_p10         numeric(20,6)  NOT NULL,
  spread_total_p90         numeric(20,6)  NOT NULL,
  termination_fee_usd      numeric(20,6),           -- IAS 37.68 exit-cost cap
  provision_relevant_usd   numeric(20,6),           -- LEAST(spread, exit); null if exit unknown
  onerous_indicated        boolean NOT NULL DEFAULT false,
  onerous_reason           text,
  routing_signal           text CHECK (routing_signal IN ('desk','venue','none')),
  input_completeness       numeric(5,2) NOT NULL,
  data_quality             text NOT NULL CHECK (data_quality IN ('measured','derived','estimated','unmeasurable')),
  seed                     bigint NOT NULL,
  computed_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (commitment_id, as_of, model_version)
);
CREATE INDEX ON commitment_spread (tenant_id, as_of DESC);
```

**Validation — the same discipline as §2.5, because it is the same kind of promise.** Reproducible bit-for-bit from `(seed, model_version, input window)`, asserted in CI. Then a rolling-origin backtest, where the thing being predicted is the **realised effective rate for the equivalent `(G, R, D)` at the end of each tenor bucket**, evaluated at T−90/180/365 days.

| Metric | Definition | Ship gate |
|---|---|---|
| **CRPS on the forward rate** | Against two baselines: (a) random walk — today's rate persists; (b) provider posted-rate trajectory | ≥ **10% improvement** over the better baseline at every horizon. Lower than `strand-v1`'s 15% gate on purpose: a forward curve built on thin prints should not be claimed to beat a random walk by much, and asserting otherwise is how index credibility dies. |
| **PIT calibration** | Realised rate's quantile in the predictive distribution, KS test | KS p > 0.05 |
| **80% interval coverage** | Fraction of realised rates inside p10–p90 | in **[0.72, 0.88]** |
| **Sign accuracy on `onerous_indicated`** | Of commitments flagged above market, fraction still above market at the next reporting date | ≥ **0.85** — a false positive here is a customer taking a wrong number into an audit conversation |
| **Basis honesty** | Share of spread rows whose `reference_basis_mix` is ≥ 50% `posted_rate` or `modelled` | Displayed on every row, and **the headline dollar figure is suppressed above 80%**. A spread computed against provider list price is a comparison to the thing the customer is trying to escape. |

**Shadow mode is the default until the mix improves.** Before Layer 2 produces prints, the primary source is **`desk_brokered`** — provider-consented, both-sides-countersigned Desk deals, which take **full weight** as rank 1b (doc 04 §8.2) because they are concluded arm's-length transactions in the physical market, not proxies for one. `observed_bilateral` and `posted_rate` fill the cells the Desk has not printed yet, and the honest posture is to show the spread with its basis mix prominent and its dollar headline muted. The engine's value compounds as the venue fills the reference table — which is exactly the pull that takes a Layer 0 customer to Layer 3.

---

### 2.7 The lease-classification module — `lease-v1`

**A named Layer 0 product line, not a feature.** Unlike the onerous-contract test this obligation is not arguable: **IFRS 16.59(b)(iv) requires disclosure of "leases not yet commenced to which the lessee is committed,"** and the disclosed population is enormous and filing-verified — Microsoft **$329.1bn**, Meta **$278.99bn** plus **$349.31bn** of non-cancelable contractual commitments including third-party cloud capacity with **$53.52bn** due in 2026, and CoreWeave's **$60.7bn** of RPO which is by definition $60.7bn of purchase obligations sitting in its customers' footnotes. It is mandatory, auditable, recurs annually, and it needs exactly the contract-terms dataset `commitment` already carries.

**The classification, and the boundary is the product.**

- **Token-rate, PTU and GSU reservations are NOT leases.** IFRS 16 **B20**: a capacity portion of an asset that is **not physically distinct** is not an identified asset unless it represents substantially all of the asset's capacity. A share of a shared GPU fleet expressed as tokens-per-minute fails that test. These are **service contracts**.
- **Named racks, dedicated cages and reserved physical GPUs frequently ARE leases** — specific, identifiable hardware satisfying both the identified-asset test and the right-to-direct-use test.
- **The supporting precedent:** the **March 2019 IFRIC agenda decision** on cloud-hosted software held that a SaaS arrangement is a **service contract**, because the customer does not control the software and cannot direct its use. The same reasoning is what puts a token-rate reservation on the service side of the line, and citing it is what makes the tool's output defensible rather than merely opinionated.

**Test sequence, implemented as an explicit decision tree with every node recorded.** (1) Is there an identified asset — specified explicitly or implicitly, and does the supplier hold a **substantive substitution right** (practical ability to substitute *and* economic benefit from doing so)? (2) If capacity-based: is the portion **physically distinct**, or does it represent substantially all capacity? (3) Does the customer obtain **substantially all economic benefits** from use throughout the period? (4) Does the customer have the **right to direct the use** — deciding how and for what purpose the asset is used — or, where use is predetermined, did it design the asset or does it operate it? Verdict, plus the four answers, plus the clause reference that drove each one.

**Outputs.** A per-contract verdict with its evidence chain; a portfolio roll-up split lease / service / judgement-required; and the **uncommenced-lease disclosure schedule** — undiscounted committed amounts by expected commencement year, in the shape IFRS 16.59(b)(iv) is presented in, exportable as the signed PDF Persona C already receives. Under ASC 842 the same tree runs with the US labels and the disclosure differs; the framework is a column, not a fork.

**Data model.**

```sql
-- ============================================================
-- lease_assessment: one immutable row per (commitment, as_of,
-- framework). Human-reviewable by construction — every node of
-- the test carries the clause it was decided from, because the
-- customer's auditor will ask "on what basis" for each one.
-- ============================================================
CREATE TYPE lease_verdict AS ENUM ('lease','service','judgement_required');
CREATE TYPE lease_framework AS ENUM ('ifrs16','asc842');

CREATE TABLE lease_assessment (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 uuid NOT NULL,
  commitment_id             uuid NOT NULL REFERENCES commitment(id),
  as_of                     date NOT NULL,
  framework                 lease_framework NOT NULL,
  model_version             text NOT NULL,        -- 'lease-v1.0'
  -- B9-B31 decision tree, one column per node, each nullable
  -- only while the assessment is incomplete
  identified_asset          boolean,
  asset_specified_how       text CHECK (asset_specified_how IN ('explicit','implicit','none')),
  substantive_substitution  boolean,              -- true ⇒ no identified asset
  capacity_portion          boolean,              -- B20 path
  physically_distinct       boolean,              -- B20: false ⇒ not identified
  substantially_all_capacity boolean,             -- B20 escape hatch
  economic_benefits         boolean,              -- substantially all, throughout term
  right_to_direct_use       boolean,              -- how and for what purpose
  predetermined_use_carveout text CHECK (predetermined_use_carveout IN ('designed','operates','neither')),
  verdict                   lease_verdict NOT NULL,
  verdict_rationale         text NOT NULL,
  precedent_cited           text[],               -- e.g. '{IFRS16.B20,IFRIC-2019-03-saas}'
  clause_refs               jsonb NOT NULL,       -- node → {document_id, page, quote}
  -- 59(b)(iv) disclosure inputs
  not_yet_commenced         boolean NOT NULL DEFAULT false,
  expected_commencement     date,
  committed_undiscounted    numeric(20,6),
  currency                  char(3) NOT NULL DEFAULT 'USD',
  reviewed_by               uuid REFERENCES app_user(id),   -- null = machine-only draft
  reviewed_at               timestamptz,
  data_quality              text NOT NULL CHECK (data_quality IN ('measured','derived','estimated','unmeasurable')),
  computed_at               timestamptz NOT NULL DEFAULT now(),
  UNIQUE (commitment_id, as_of, framework, model_version)
);
CREATE INDEX ON lease_assessment (tenant_id, framework, not_yet_commenced);
```

**Validation.** There is no distribution to backtest here, so the gate is a different one: a **labelled corpus of ≥ 40 real compute contracts** classified independently by external technical accounting counsel, against which `lease-v1` must reach **≥ 0.95 agreement on the lease/service split** and must never silently return `lease` or `service` where counsel returned `judgement_required` — the tool's failure mode is false confidence, so the third verdict is a first-class output and is expected to be common. Every machine verdict is a **draft until `reviewed_by` is set**; nothing exports to a disclosure schedule unreviewed. Regression suite pins the corpus, and any change to the tree that moves a corpus verdict fails CI until relabelled.

**The strategic note, so nobody deprioritises this.** It is the most defensible non-discretionary demand in the analysis, it recurs annually without a renewal conversation, and it lands with the same buyer (Persona C) as the spread engine — which is why it belongs in Layer 0 rather than in a later roadmap slot.

---

### 2.8 Alerting and reporting

| Alert | Trigger | Channel | Cooldown |
|---|---|---|---|
| `strand_risk_opened` | `p_strand` crosses 0.50 **and** `expected_stranded ≥ max($10k, 5% of amount)` | email + in-app + Slack | 14d per commitment |
| `strand_risk_critical` | `p_strand > 0.80` **and** `days_to_expiry ≤ 90` | email + Slack, CC finance role | 7d |
| **`strand_lock_imminent`** | `strand_lock_date ≤ today + 14` | email + in-app, **highest priority** | once, then daily digest |
| `commitment_expiring` | T−90 / T−60 / T−30 / T−14 / T−7 | email | per milestone |
| `run_rate_break` | 7-day run rate deviates from the forecast band by > 3σ in either direction | in-app + Slack | 3d |
| `price_change_detected` | a `price_point` covering ≥5% of the tenant's trailing-30d spend changes by ≥5% | email with a "your blast radius is $X/month" calculation | per event |
| `ingest_stale` | a `provider_account` contributing >5% of spend has no successful run in 48h | internal PagerDuty **and** customer in-app | 24h |
| `substitution_signal` | `tokenizer_delta_pct` for a (model, provider) drifts one-sided by >3% over 7 days, or `served_provider` diverges from `model_slug` expectations | in-app, flagged to CTO persona | 7d |

**Weekly digest** (Monday 08:00 tenant-local): committed total and 90-day expiry wall; this week's spend vs forecast band; top 3 commitments by `expected_stranded` with `strand_lock_date`; blended $/M dTok with WoW delta and panel-decile position; cache efficiency and reasoning ratio with the largest mover; ingest health line with completeness %; one concrete recommended action.

**Alert hygiene:** every alert has a stable dedupe key `(tenant, commitment, alert_type, bucket)`, and all commitment alerts are suppressed while an open Layer 1 engagement exists on that commitment — the Desk is already talking to them.

### 2.9 Security requirements

This product reads billing credentials covering a company's entire AI spend. The threat model is not abstract: **TeamPCP compromised the Trivy CI pipeline, shipped backdoored LiteLLM 1.82.7/1.82.8, and harvested AI provider keys across ~2,488 corporate domains and ~434,000 pipeline runs, exfiltrating ~153 GB.** That is precisely the shape of incident that ends this company. Every control below exists to make us not that.

**Credential storage.** KMS envelope encryption, no exceptions. Per-tenant data encryption key, wrapped by a per-environment KMS CMK with a key policy that grants `Decrypt` **only** to the connector-runner role. Ciphertext in `connector_credential.ciphertext`; AAD = `tenant_id || connector_id || key_version` so a ciphertext stolen from one tenant's row cannot be replayed into another's. Plaintext exists only in the connector-runner's process memory, for the life of one request, and is never logged, never in an exception payload, never in a queue message. Rotation is customer-initiated and one-click; forced rotation reminder at 180 days.

**Scoping.** Least privilege per connector, verified at connect time by calling a probe endpoint and asserting the returned scope set. AWS: cross-account role with `ExternalId`, `s3:GetObject`/`ListBucket` on the CUR prefix plus `ce:GetCostAndUsage`, and nothing else. GCP: workload identity federation preferred over a downloaded key, `roles/billing.viewer` + BigQuery Data Viewer on the export dataset only. Azure: `Cost Management Reader` at billing scope, `Reader` on the Foundry resource. OpenAI/Anthropic: Admin API keys with usage/cost read scopes. **We never accept a request-path inference key.** If the customer pastes one, we detect the prefix, refuse, and delete it without storing.

**Tenancy isolation.** Postgres row-level security with `FORCE ROW LEVEL SECURITY` on every tenant-scoped table, policy keyed on `current_setting('app.tenant_id')`, set per transaction from a verified JWT claim by a middleware that cannot be bypassed. The application role has no `BYPASSRLS`. Object storage: one prefix per tenant, one KMS key per tenant, bucket policy denying cross-prefix reads. Schema-per-tenant with a dedicated database available as an enterprise tier when a deal requires it.

**Audit logging.** Append-only `audit_event` table: `(tenant_id, actor, action, resource, ip, at, prev_hash, hash)` where `hash = sha256(prev_hash || canonical_json(row))`, producing a tamper-evident chain per tenant. Every credential decrypt, every connector run, every export, every admin impersonation, every forecast recompute. Shipped hourly to object storage with **Object Lock in compliance mode**, retention 5 years (which also satisfies IOSCO P18 at Layer 3). Customer-visible audit view from day one; it closes enterprise deals.

**Supply chain — the specific TeamPCP countermeasures.** Fully hash-pinned dependencies (`--require-hashes` / lockfile with integrity hashes, no floating ranges). All CI actions pinned by commit SHA, never by tag. Builds in an ephemeral runner with **no long-lived cloud credentials** and an egress allowlist. Artifacts signed with cosign; deploy verifies the signature and refuses unsigned images. SBOM generated per build and diffed; any new transitive dependency requires human approval. **Hard rule: no tenant credential is ever present in any CI or build environment, for any reason, including debugging.** Dependency advisories affecting the connector-runner trigger the rotation runbook within 24h.

**Additional controls.** MFA/SSO (SAML + SCIM) mandatory for all tenant admins from GA. Secrets scanning on every commit, extended with AI-provider key patterns (`sk-`, `sk-ant-`, `AIza`, `gsk_`). Quarterly access review. Annual third-party penetration test, first one before the first enterprise contract. No production data in any non-production environment, ever — seed with synthetic fixtures.

**SOC 2 readiness.** Controls instrumented from month 0 via a compliance automation vendor (do not build this): change management with PR review, access provisioning/deprovisioning tied to the identity provider, vendor register, BCDR test annually, incident-response plan tested by tabletop quarterly. **Type I audit at month 9; Type II observation window months 9–15; report in hand by month 16.** Enterprise procurement will ask at month 10.

**Incident response.** Sev-1 = any suspected credential exposure. Clock starts at detection. Within 1h: revoke all DEKs for affected tenants, disable connector runs, page the founder. Within 4h: scope determined from the hash-chained audit log. Within 24h: notify every affected tenant with the exact `provider_account` rows, the exact scopes granted, and provider-specific rotation instructions — we cannot rotate their keys for them, so the runbook is written from their side. Public post-incident report within 7 days. GDPR Art. 33 assessment runs in parallel; a DPA with sub-processor list is standard on every enterprise contract, because Persona C's counsel will ask.

### 2.10 Acceptance criteria — Layer 0 v1

Ship when **all** of these hold, not before:

1. **Connectors.** OpenAI, Anthropic, AWS (CUR + Bedrock), Azure (Cost Management + Foundry), GCP (Billing export + Vertex), plus LiteLLM and OpenRouter log import, plus CSV. Each completes a connect flow in **≤ 30 minutes** with published step-by-step scoping instructions, and refuses over-scoped credentials.
2. **Reconciliation.** For each connector, the sum of `normalized_usage.cost` over any calendar month is within **0.5%** of the provider's own reported cost for that month, verified nightly by an automated job that opens a ticket on breach. Anthropic-exclusive and OpenAI-inclusive cache accounting each have a passing round-trip fixture test.
3. **Idempotency.** Re-running any ingest window produces zero new `normalized_usage` rows and zero cost delta. Restatements are absorbed via `statement_version` with no double-count. Proven by a chaos test that replays a month three times with injected duplicates and restatements.
4. **Coverage.** ≥ **95%** of the tenant's AI spend is attributed to a `commitment` or explicitly to on-demand; the residual is displayed, not hidden.
5. **The four numbers** render for a tenant with ≥ 60 days of history, each carrying a data-quality label and completeness percentage.
6. **Forecast.** `strand-v1` passes every gate in §2.5's backtest table on a panel of ≥ 15 real commitments. Reproducible bit-for-bit from `(seed, model_version, input window)`.
7. **Spread engine.** `spread-v1` passes every gate in §2.6's backtest table. Reproducible bit-for-bit from `(seed, model_version, input window)`. Every spread row renders its `reference_basis_mix`, and the dollar headline is suppressed where that mix is >80% `posted_rate`/`modelled`. Copy review confirms **no surface anywhere asserts auditor compulsion or labels a spread a "provision."**
8. **Lease classification.** `lease-v1` reaches ≥ 0.95 agreement with external technical accounting counsel on the lease/service split over a pinned corpus of ≥ 40 real compute contracts, never downgrades a counsel `judgement_required` to a definite verdict, and exports a 59(b)(iv) uncommenced-lease schedule for a tenant with ≥ 5 assessed commitments. No unreviewed machine verdict reaches a disclosure export.
9. **Alerts.** All eight alert types fire correctly against a synthetic fixture suite; no duplicate fires within cooldown.
10. **Security.** No plaintext credential anywhere outside connector-runner process memory (verified by a memory-and-log scan in CI). RLS proven by a test that attempts cross-tenant reads with a valid session and fails closed. Audit chain verifies end to end. Pen test findings at high or above: zero open.
11. **Performance.** Dashboard p95 < 1.5s for a tenant with 50M `normalized_usage` rows. Nightly pipeline for a $10M/yr tenant completes in < 30 min.
12. **Design partners.** Three paying tenants, each with ≥ $500k of annual AI spend connected, each having confirmed in writing that the committed-spend total matches their own records.
13. **Number presentation.** Every rendered figure passes §2.11. The golden-file test renders one fixture figure set through all four surfaces — web, PDF, CSV, JSON — and asserts the formatting contract holds identically, **with the suite also running under `LC_ALL=tr_TR.UTF-8`**. Zero bare numbers, zero mixed precision within a column, zero published price without its sample count.

---

### 2.11 Number presentation — the formatting contract

**This is not styling and it does not wait for a design system.** `18-visual-identity.md` puts it first in the build order, ahead of type, colour and the wordmark, for one reason: *for a benchmark company the identity is how you set a price table.* A customer decides whether to believe the number in the second before they read it. Everything in this section ships inside the product, on the day the first figure renders for a human.

**One module, `fmt-v0`, and no number is ever formatted anywhere else.** Not in a Jinja template, not in an f-string, not in the CSV writer. A number formatted inline is a number that will drift from its twin on another surface, and the two surfaces will eventually be in the same meeting.

#### 2.11.1 The eight rules

| # | Rule | Failure it prevents |
|---|---|---|
| 1 | **Tabular numerals wherever digits align.** `font-variant-numeric: tabular-nums` on every table cell; IBM Plex Mono for all data | Proportional figures in a price column is the single fastest way to look amateur to a market participant |
| 2 | **Precision is a property of the column, not the value.** `$2.19` beside `$11.06`, never `$2.190` beside `$11.1` | A ragged column reads as a spreadsheet someone typed |
| 3 | **The unit is always present.** `$/M dTok`, `$/GPU-hr`, `dTPM`, `%`. Never a bare number | A number without a unit cannot be quoted, cited, or checked |
| 4 | **Timestamp and timezone beside every published figure.** `26 Aug 2026 14:00 UTC` | A price without a time is not a price |
| 5 | **Sample count beside every published price.** *"Based on 7 transactions from 4 counterparties."* | **IOSCO Principle 7 requires it and almost nobody does it** — the cheapest trust signal available, and it is free |
| 6 | **Never round in a way that flatters.** Below the §8.3 threshold the figure is labelled an assessment, not an index | One flattering round is the whole credibility of the series |
| 7 | **Zero, null and unmeasured are visually distinct.** `0` · `—` · `n/a`, never all rendered as `0` | A measured zero and an unmeasured field mean opposite things to a CFO |
| 8 | **Presentation never mutates the stored value.** Money stays `NUMERIC(20,6)`; rounding happens at the last moment, on the way out | A rounded value that gets re-aggregated is a reconciliation bug that surfaces months later |

#### 2.11.2 Four surfaces, one contract

`fmt-v0` serves the **web UI**, the **PDF report** (WeasyPrint), the **CSV export** and the **JSON API** from the same code path — but not with the same output, and the difference is the point:

- **Human surfaces** (web, PDF) get the display form: rounded to column precision, unit attached, thousands separated.
- **Machine surfaces** (CSV, JSON) get the full stored precision, unrounded, with the unit in a **separate column or field** — `value: 2.190000`, `unit: "USD/M dTok"`. A CSV that carries `"$2.19"` in a cell is a CSV nobody can compute with, and the finance analyst who receives it will not ask twice.

#### 2.11.3 The locale trap — read this one twice

**The build machine is Turkish and the buyer is not.** Turkish locale renders `2.190,50` where a US CFO expects `2,190.50`. Any code path that reaches for the ambient locale — `Intl.NumberFormat()` with no locale argument, Python `locale.format_string`, `toLocaleString()` — will silently produce a correct-looking number that reads as wrong, or worse, as a hundredfold error. `$2,19` in a price table costs more credibility than a missing feature.

**The rule: no formatting call may ever read the ambient locale.** Every call passes `en-US` explicitly. The CI suite runs the golden-file test a second time under `LC_ALL=tr_TR.UTF-8` and fails on any byte difference. This is thirty minutes of work now and it is a class of bug that is invisible in Istanbul and obvious in San Francisco.

#### 2.11.4 Conventions, fixed once

- **Negatives:** leading minus with a fixed-width glyph (`−`, U+2212), never parentheses, never red-as-the-only-signal. Colour is `--critical` and colour is never the sole carrier of meaning.
- **Thousands:** comma, always. **Decimal:** period, always.
- **Percentages:** one decimal place by default, unit attached, and never a percentage where an absolute number would be checkable.
- **Dates:** `26 Aug 2026`, unambiguous across US and EU readers. Never `08/26/26`.
- **Large money:** full figures in tables (`$1,175,111`), abbreviated only in prose headlines (`$1.18M`), and never both forms for the same figure in one document.
- **The data-quality label and completeness percentage travel with the figure**, not in a footnote (§2.4).

#### 2.11.5 Acceptance

A single golden-file fixture — one figure set covering money, rates, percentages, counts, zeroes, nulls and unmeasured fields — rendered through all four surfaces and diffed byte-for-byte against a committed expectation, run twice per CI job under `en_US.UTF-8` and `tr_TR.UTF-8`. A CI lint rejects any numeric formatting outside `fmt-v0`: no f-string containing a format spec applied to a `Decimal`, no `toLocaleString`, no `%.2f` outside the module.


---

## 3. LAYER 1 — T&E Desk (months 6–18)

Internal tooling for a reclamation brokerage. Not a customer-facing product; a CRM plus a playbook engine plus an invoicing calculator, used by two or three humans. Build it ugly and build it fast — this is the revenue that carries the company until Layer 2 exists.

**The four plays**, in order of legal safety and speed to cash:

| Play | Mechanism | Typical cycle | Notes |
|---|---|---|---|
| **Internal reallocation** | Move surplus commitment across the customer's own BUs, subsidiaries, workloads. | 2–4 weeks | Zero legal risk. Only possible because Layer 0 made the surplus visible. Start here every time. |
| **Azure reservation exchange** | Exchange region / term / deployment type / payment option on a PTU reservation. | 4–8 weeks | Two constraints. (1) Azure reservation cancellations are refunded **to the original payment instrument** — back to the credit card for card purchases, and as a credit on the next invoice for MCA wire purchases — **not as Azure credit**; and the **$50,000 rolling-12-month cap is a reservations-wide cap on a billing profile or enrolment, not a PTU-specific one**. (2) **From 1 February 2027 (model month M6), reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date** — so check `exchange_policy_cliff` and `final_exchange_used` before proposing this play. |
| **Vertex GSU scope change** | Change the scope of a Google commitment rather than cancel it (early cancellation still bills the full term). | 6–10 weeks | Requires the customer's Google account team; we prepare, they sign. |
| **OpenAI Guaranteed Capacity re-pointing** | GC is 1–3 year, up to 1B tokens/min, **not model-locked, portable across model families and clouds** — the only Savings-Plan-shaped instrument in existence. Re-point it at the workload that will actually consume it. | 4–8 weeks | The highest-value play and the one that most often works. |
| **Contract renegotiation support** | Contract the overage rate explicitly; secure the right to true up into the committed tier; move the anniversary. | 8–16 weeks | Service work. Advisory, not intermediation. |
| **Provider-consented reassignment** | Where we have negotiated it. | — | This is what the provider relationships are *for*. Arrive as the party that raises their renewal rate (the IPv4/RIPE argument), never as the party reselling their product. |

```sql
CREATE TYPE deal_stage AS ENUM (
  'identified','qualified','baseline_frozen','engaged','provider_submitted',
  'provider_approved','realised','closed_lost');

CREATE TABLE deal (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenant(id),
  commitment_id         uuid NOT NULL REFERENCES commitment(id),
  play                  text NOT NULL,        -- 'internal_realloc' | 'azure_exchange' | ...
  stage                 deal_stage NOT NULL DEFAULT 'identified',
  owner_user_id         uuid NOT NULL REFERENCES app_user(id),
  -- THE FEE BASELINE. Frozen at engagement, immutable, countersigned by the customer.
  baseline_forecast_id  uuid REFERENCES stranding_forecast(id),
  baseline_stranded     numeric(20,6),
  baseline_signed_at    timestamptz,
  baseline_signed_by    text,
  fee_rate              numeric(5,4) NOT NULL CHECK (fee_rate BETWEEN 0.05 AND 0.25),
  fee_floor             numeric(20,6) NOT NULL DEFAULT 0,
  fee_cap               numeric(20,6),
  realised_stranded     numeric(20,6),        -- measured at commitment expiry
  measured_at           timestamptz,
  currency              char(3) NOT NULL,
  CONSTRAINT baseline_before_engagement CHECK (
    stage < 'engaged' OR baseline_signed_at IS NOT NULL)
);

CREATE TABLE deal_stage_event (          -- append-only audit of the pipeline
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id uuid NOT NULL REFERENCES deal(id),
  from_stage deal_stage, to_stage deal_stage NOT NULL,
  at timestamptz NOT NULL DEFAULT now(), actor uuid, note text);

CREATE TABLE recovery_event (            -- the atoms that add up to "value recovered"
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id uuid NOT NULL REFERENCES deal(id),
  kind text NOT NULL,      -- 'reallocated' | 'exchanged' | 'scope_changed' | 'repointed'
  amount numeric(20,6) NOT NULL, currency char(3) NOT NULL,
  evidence_uri text NOT NULL,            -- provider confirmation document. Required.
  occurred_on date NOT NULL,
  CONSTRAINT evidence_required CHECK (length(evidence_uri) > 0));

CREATE TABLE provider_contact (          -- the relationship CRM
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider provider_kind NOT NULL, org_unit text, person_name text NOT NULL,
  role text, email text, relationship_strength int CHECK (relationship_strength BETWEEN 1 AND 5),
  last_contact_at timestamptz, notes text);
```

**Success-fee calculation.**
```
recovered   = clamp(baseline_stranded − realised_stranded, 0, baseline_stranded)
fee         = clamp(fee_rate × recovered, fee_floor, coalesce(fee_cap, ∞))
```
Three non-negotiable rules. (1) **The baseline is frozen and countersigned before engagement** — otherwise we are grading our own homework and the invoice is indefensible. (2) `realised_stranded` is computed at expiry by the same `model_version` that produced the baseline, from the same code path, with the actuals substituted for the forecast. (3) An independent recompute runs before every invoice and any discrepancy > 1% blocks issuance. Invoicing via Stripe Invoicing; **T&E never touches the recovered value itself**, only bills a fee against it — recovered value is credit at the provider, in the customer's own account, which is exactly why this layer sits outside every constraint in §0.2.

---

## 4. LAYER 2 — T&E Clear (months 12–30)

### 4.1 Listing and order entry

The contract unit — **G-grade sustained throughput, delivered in window W, under data class D, in region R** — is specified in full in **`04-market-and-contract-specification.md`**. This PRD does not restate it. What the software must do:

- A **listing** references a `contract_spec_id` and never free-text terms. If a seller wants terms outside the spec, they cannot list; that is the point of a spec.
- Every listing requires, before it becomes visible: completed **KYB** on the seller, a **provenance attestation** (how this capacity was acquired, with documentary evidence), a registered `endpoint` that has passed a baseline surveillance sweep, and a signed acknowledgement of the imbalance-settlement terms.
- Order entry validates against §0.2 at the database level: no leverage, no margin, no financing field exists in the schema, and a `CHECK` constraint enforces `settlement_due_at ≤ trade_at + interval '28 days'`. The constraint is the compliance control; the policy document merely explains it.
- Buyers see the seller's **public rating** (§4.2) next to every price. Matching is on **quality-then-price**, never price alone. This is Arbinet's single transferable design lesson and it is not optional.

### 4.2 The surveillance service

A continuously running prober is not a feature of this venue; it is the venue. At ~46% relay substitution rates, the exchange that measures grade is the only one whose prices mean anything.

**Probe tiers and schedule** (per registered endpoint). **The cadence is not set here.** `04-market-and-contract-specification.md` §2.2 ("Re-measurement cadence" and the grade table's *Identity surveillance cadence* row) is canonical, because cadence is a contract term — it defines what "surveilled" means for a listed grade — and a PRD that sets its own cadence produces a venue whose rulebook and whose prober disagree. This table implements doc 04:

| Tier | Suite | Cadence — **canonical, from doc 04 §2.2** | Purpose | Cost/sweep |
|---|---|---|---|---|
| T1 identity | **KBF** (Knowledge Boundary as Fingerprint) — adaptive frontier probes over 15 numerical domains | **daily** per endpoint for **G1–G2**; **weekly** for **G3**; jittered within the period | Detects full substitution *and* partial rerouting at 5–10% of traffic | ~$0.25 at the model's 24k-in/15k-out probe payload (~$0.02–0.05 at KBF's own published enrolment economics) |
| T1b identity | **MET** (Model Equality Testing) — MMD with string kernel, ~10 samples/prompt | **weekly** for **G1** (alongside daily KBF) and for **G4** | Second independent method — R4 requires two, because LLMmap/MET agreement is only 74.1%, κ = 0.512 | ~$3.06 [EST] at ~300k-in/180k-out |
| T2 performance | Synthetic latency/throughput ping; TTFT to **first reasoning token**, TPS over the **last 80% of chunks** (AA convention) | **rolling 5 minutes**, p50/p75/p90/p95/p99 — OpenRouter's own cadence | Throughput/latency percentiles, 429 vs 5xx split | ~$0.0004 at a 50-in/20-out ping |
| T3 grade floor | Benchmark sample (dCI + dCI-HO) under **UK AISI Inspect / OpenBench**, fixed harness, no manual tuning between runs | **weekly scheduled, plus random unannounced at a Poisson rate of ~2/week** (≈3 runs/week), plus on grade-band change | Confirms the endpoint still clears its grade floor; the unannounced runs are what stop detect-and-reroute | ~$0.56 at 60k-in/32k-out |
| T4 forensic | Full KBF enrolment + **MET** + sampled **zkML** proof where the seller supports it | on dispute or on two consecutive T1 flags | Evidence for delisting and for imbalance disputes | ~$25–60 |

**What changed and why.** An earlier draft of this section specified **identity every 15 minutes, performance every 5 minutes and the benchmark battery daily**. Priced at the model's blended **$3/M input and $12/M output**, that schedule costs **$6.80–$12.68 per seller-endpoint per day** — 96 identity sweeps ($1.92–$4.80) + 288 performance sweeps ($2.88) + one benchmark battery ($2.00–$5.00) — which **breaches this section's own $8/day hard cap at the top of the range and runs 3–6× the financial model's $2.134/day**. Three documents carried three different cadences for one function. Doc 04's is canonical; this is now the only cadence in the package.

**The cost arithmetic under the canonical cadence,** per seller-endpoint per day, at $3/M input and $12/M output:

| Component | Runs/day | Tokens/run | $/run | $/day |
|---|---|---|---|---|
| T1 KBF, G1–G2 | 1 | 24,000 in / 15,000 out | $0.252 | **$0.252** |
| T1 KBF, G3 (weekly) | 0.143 | 24,000 in / 15,000 out | $0.252 | **$0.036** |
| T1b MET, G1 and G4 (weekly) | 0.143 | ~300,000 in / 180,000 out | $3.060 | **$0.437** |
| T2 performance | 288 | 50 in / 20 out | $0.00039 | **$0.112** |
| T3 grade-floor battery (≈3/week) | 0.429 | 60,000 in / 32,000 out | $0.564 | **$0.242** |

Totalled per grade: **G1 $1.043 · G2 $0.606 · G3 $0.390 · G4 $0.791 per endpoint per day.** Add T4 forensic escalation amortised at roughly one per endpoint per quarter ($25–60 ÷ 90 days = $0.28–$0.67/day) and the worst case — G1, escalating quarterly — is **$1.71/day.**

**Both tests pass.** Against the **$8/day hard cap**: 4.7×–20× of headroom. Against the financial model's **$2.134/day** (doc 06, cost-of-revenue §(a)): the canonical cadence costs **$0.39–$1.04/day steady state, $0.67–$1.71/day including amortised forensics** — *below* the modelled figure, so the model's $911k, 48-month surveillance line is now a **conservative envelope** rather than an understatement. That headroom is deliberate and is where the T4 escalations, the decoy-buyer accounts and dead-cell panel routes are paid for.

**Cost budget.** Hard cap of **$8 per seller-endpoint per day**, and additionally ≤ **0.5% of that seller's trailing-7-day notional**. On the canonical cadence the cap should never bind; if it does, that is a signal that forensic escalations are running hot, not that routine surveillance is expensive. When the budget binds, T3 throttles to weekly-scheduled-only (the unannounced Poisson runs are the last thing to cut, because they are the only ones a seller cannot anticipate); **T1 and T2 never throttle** — identity and availability are the two things we can never stop watching. Budget consumed is written to `grade_observation.probe_cost_usd` and reported to the seller, because a seller who can see the surveillance cost stops arguing about it.

**Statistical thresholds — peer-relative, never absolute.** Copy OpenRouter's discipline: *a provider is flagged only if it is a statistical outlier relative to its peers on the same model/grade.* An absolute threshold breaks the first time the whole market's capability drifts.

- **Identity:** KBF returns a p-value against the enrolled reference distribution. KBF's published calibration is zero false positives with all 155 economically relevant substitutions detected at p < 0.05; we run tighter. `anomalous` at **p < 0.001** in a single window, or **p < 0.01 in two consecutive windows** (a group-sequential rule with family-wise α = 0.01 over the day's windows). Never delist on one marginal window.
- **Performance:** grade failure declared when the endpoint's TPS p05 or TTFT p95 breaches the grade floor in ≥ 3 of 5 consecutive 5-minute windows **and** its peer-cohort z-score exceeds 3.0. Both conditions, always.
- **Benchmark:** T3 score below the grade floor with the floor outside the score's 95% CI, on **two consecutive T3 runs** — which under the canonical cadence means two runs out of the ~3 per week, scheduled or unannounced, not two consecutive days.

**Sanction ladder:** `watched` → `warned` (seller notified, 24h to respond) → `deranked` (drops below all clean sellers in matching, price unchanged) → `suspended` (no new fills; open contracts settle at the imbalance price) → `delisted` (KYB revoked, referred). Every transition writes to the tamper-evident audit chain and is published; the ladder itself is public, because the deterrent is the publication.

**Public rating** (0–100, published, recomputed hourly, 30-day exponentially-decayed window with 7-day half-life):

```
rating = 100 × (0.40·identity + 0.25·availability + 0.20·performance + 0.15·grade_accuracy)

identity      = 1 − (flagged windows / total windows)                     [0..1]
availability  = 1 − (429_rate + 5xx_rate), floored at 0
performance   = mean over metrics of clamp(observed / grade_floor, 0, 1.2) / 1.2
grade_accuracy= mean(T3 score / grade floor score), clamped to [0, 1.2] / 1.2
```
Weights are published and versioned alongside the index methodology. A seller with any `anomalous` identity verdict in the trailing 7 days is capped at 60 regardless of the arithmetic.

### 4.3 The settlement engine

**Physical settlement.** The provider delivers to the buyer **under the buyer's own agreement**. T&E never holds a credit, never transfers a key, never appears in the token payment chain. Mechanically: the seller commits to keeping the buyer's account provisioned at the contracted rate ceiling; the buyer draws with **their own credentials**; T&E observes delivery through the buyer's Layer 0 connector plus its own surveillance probes, and never through custody. This is the Anthropic BYOK carve-out read literally — the discriminator is the billing relationship, not the architecture.

**Financial settlement.** Cash-settled against the T&E Index (Layer 3). Nothing transfers, so nothing can be revoked — this is the escape hatch from the airline-miles problem, and it is exactly what Forward Freight Agreements do. Cash movement runs on Stripe Connect; T&E is never the account of record.

**Imbalance calculation — the Nord Pool move, and the most transferable mechanism in the whole research base.** Failure to deliver has an automatic financial consequence at a published imbalance price, not a lawsuit.

```
delivered_dtok  = Σ dtok_consumed attributable to the contract in window W
                  (from the buyer's own connector, reconciled with probe evidence)
contracted_dtok = contract dTPM × minutes in window W
shortfall_dtok  = max(0, contracted_dtok − delivered_dtok)
grade_shortfall = Σ over sub-windows where assigned_grade < contracted_grade
                  of delivered_dtok × differential_gap
imbalance_price = published index for grade G, window W, region R ($/M dTok),
                  plus the imbalance adder
imbalance_amt   = (shortfall_dtok + grade_shortfall) ÷ 1,000,000 × imbalance_price
```
Settled automatically at window close, T+1, debited from the seller and credited to the buyer with no human in the loop and no dispute step by default. Disputes are post-settlement and are resolved on T4 forensic evidence, with the inspection cost allocated to the losing party (the WTI pattern). **On top of that sits the venue guarantee** — T&E makes the buyer whole on grade or delivery failure and pursues the seller. That is FanProtect, it is unilateral, it requires nobody's permission, and it is the one thing a fraud relay structurally cannot offer.

### 4.4 The ledger

Double-entry, immutable, reconcilable against provider billing. Not negotiable, and not something to improvise.

- **Accounts** by `(tenant, counterparty, currency, account_type)`; entries in balanced `journal_entry` groups. `INSERT` only; `UPDATE`/`DELETE` revoked at the grant level. Corrections are reversing entries with a link to the original.
- Balance enforced by a `CONSTRAINT TRIGGER ... DEFERRABLE INITIALLY DEFERRED` asserting `SUM(debit) = SUM(credit)` per `journal_entry_id` at commit. Amounts `NUMERIC(20,6)`, currency on every row, **no cross-currency entry inside a single journal entry** — FX crosses through an explicit FX account.
- Every entry carries `external_ref` and a **unique idempotency key**, so a retried webhook or a replayed settlement run cannot double-post.
- **Daily three-way reconciliation:** ledger ↔ Stripe balance transactions ↔ provider billing as observed through Layer 0. Any break > $0.01 opens a Sev-2 and blocks the next settlement run for the affected counterparty. Reconciliation is a first-class scheduled job with its own dashboard, not a script someone runs.
- **Hiring note, stated plainly because it is a real budget line:** this is where you hire **financial systems engineers**, SF Compute's phrase, rather than only backend engineers. The failure mode here is not a 500; it is a slow, silent, compounding misstatement that surfaces at audit. People who have built ledgers know that; people who have built CRUD apps generally have not.

### 4.5 Matching engine requirements — RFQ, not a CLOB

**Start with RFQ. Do not build a central limit order book.** The reasons are empirical, not aesthetic:

1. **Liquidity is a consequence, not a cause** (Corkish, Holland & Vila). A CLOB launched into an empty book is a public advertisement that nothing trades here.
2. The instrument is heterogeneous at launch — grade × window × data class × region. A CLOB fragments thin liquidity across hundreds of near-identical books; RFQ aggregates it into one conversation.
3. **64% of financial futures contracts launched 1975–82 failed.** RateXchange did $91,223 of revenue in the year 2000 with a matching engine. Enron's bandwidth desk did ~1.2 trades per business day. Building the engine first is the single most reliable way to die.
4. Touchmark already runs an RFQ board and is well-advised. RFQ is the demonstrated entry form for this asset.

**What RFQ actually needs:** a structured request `(grade, dTok volume, window, data class, region, min throughput in dTPM, delivery start)` validated against the contract spec; a seller-notification fan-out with a response deadline; sealed quotes until the deadline (prevents last-look and quote-fading); a buyer accept/decline with a hold on the quote; automatic contract instantiation and ledger posting on accept; and a **full RFQ audit trail** — every request, every quote, every decline — because that trail is both the trade-surveillance substrate for CEA §6(c)(1)/Rule 180.1 exposure and the tier-4 input for the index under IOSCO P8.

**Revisit a CLOB when, and only when:** ≥ 20 active sellers on a single grade/region pair, ≥ 50 RFQs per week on that pair, and median quote dispersion < 5%. Below that, an order book is theatre.

---

## 5. LAYER 3 — T&E Index (months 24–48)

The reference price. Monetise the data and the licensing, not the flow — the Baltic Exchange model, and the only part of this business with a turnover multiplier.

**Index computation service.** A deterministic batch job, run on a fixed schedule, with a strict input hierarchy per **IOSCO P8**:

| Tier | Input | Source |
|---|---|---|
| 1 | Concluded arm's-length transactions on T&E Clear | `trade` + `ledger` prints, reconciled |
| 2 | Reported observed transactions off-venue | Layer 0 telemetry: realised `$/M dTok` from `normalized_usage` at contracted rates — the same unit the contract is quoted in, which is why Tier 1 and Tier 2 can be blended at all |
| 3 | Related-market transactions | GPU rental indices, adjacent grade prints |
| 4 | Firm bids and offers | Unfilled RFQ quotes, timestamped |
| 5 | Expert judgment | Oversight-committee determination, individually documented and published |

**Decompose the index; never publish a single composite as the settlement reference.** BIFFEX, written on a composite freight index, died around 2002 while route-specific FFAs thrived, precisely because a composite is a poor hedge for any individual exposure. The T&E Index is therefore a **family**: one series per `(grade, region, data class, tenor)`, with a headline composite published for commentary only and explicitly **not settleable**. Settlement uses Asian-style averaging over the delivery window — averaging is the anti-manipulation device.

Steal Silicon Data's attribution structure wholesale — decompose every move into **Pricing / Mix / Composition** — while rejecting their methodology posture: SDLLMTK is expenditure-weighted and not independently reproducible, which makes it a macro indicator, not a settlement benchmark. Follow **Ornn's posture instead: transaction-based, published filters, reproducible, auditable.** Concentration cap of 30% on any single provider's weight, per the SIT proposal.

**Publication API.** Versioned REST: `GET /v1/index/{series_id}/{date}` returning value, tier composition percentages, contributor count, and `methodology_version`; `GET /v1/index/{series_id}/history`; a **restatement feed** (`GET /v1/index/restatements`) because a benchmark that silently restates is not a benchmark. Free tier for the current day's headline; licensed feed for history, tick data, and redistribution rights. Every response carries the methodology version that produced it.

**Methodology versioning.** Every parameter — the dTok weights and R_out (owned by the Grade Committee under doc 04 §2.1 and mirrored, never forked, here), grade differentials referenced to G2, the concentration cap, tier weights, the averaging window — lives in a versioned, signed `methodology` record. Recomputation of any historic value must be possible from `(methodology_version, input snapshot)` alone; there is a nightly job that reproduces the trailing 30 days from cold storage and alerts on any divergence. Changes require oversight-committee approval, a **60-day public consultation** for material changes, and a published impact analysis.

**Audit trail — IOSCO P18, five years.** Every input datum, every filter decision, every exclusion, every expert-judgment determination with its rationale and the individual who made it, retained five years in WORM storage with the hash chain from §2.9. This is the same infrastructure, not a second system.

**Oversight-function tooling.** A real oversight committee with genuine challenge, and software that makes challenge possible: a review queue of every expert-judgment input and every exclusion; a contributor code of conduct with attestation tracking; conflict-of-interest register; a **cessation and transition policy** (P13) with a modelled impact assessment; and hard controls the CFTC's Appendix C names explicitly for third-party index providers — **employee trading lock-downs and a prohibition on derivatives trading by anyone with pre-publication access**, enforced in the identity provider, not on paper. Annual independent audit (P17).

---

## 6. Cross-cutting requirements

**Multi-currency — and the TRY constraint is a hard product requirement, not a nice-to-have.** Turkish-resident-to-Turkish-resident service contracts must be **denominated in TRY**. A single USD order book cannot lawfully clear a TR↔TR trade. Design for it now, because retrofitting currency into a ledger is a rewrite:

- Every monetary column carries its own currency column. There is no "default currency" anywhere in the schema.
- `usd_ref` columns exist **only** for cross-tenant analytics and index inputs, computed at a dated reference rate stored in `fx_rate (base, quote, rate, rate_date, source)`. They are never the basis of an obligation.
- Contracts carry `settlement_currency` and a **jurisdiction pair**; a validation rule rejects a non-TRY settlement currency when both counterparties are TR-resident. The rule lives next to the constraint that enforces the 28-day settlement limit.
- The venue supports **segregated books by settlement currency**. TR↔TR is a separate book, not a converted trade.

**Multi-tenancy.** RLS everywhere, `app.tenant_id` from a verified claim, no `BYPASSRLS` on the application role, per-tenant KMS keys and object-store prefixes. Cross-tenant analytics (panel medians, grade differentials, index inputs) run **only** in a separate aggregation job whose outputs are k-anonymised: no aggregate publishes with fewer than 5 contributing tenants, and no single tenant may exceed 30% of any published aggregate's weight.

**Observability.** The contract-material metric set, instrumented identically in the gateway, the surveillance prober, and the Layer 0 normalizer so that all three are comparable: **TTFT** (send → first token; for reasoning models the first *reasoning* token); **output speed** (mean TPS after first token, over the last 80% of chunks for reasoning models); **E2E response time**; **p50/p75/p90/p99** over rolling 5-minute windows plus p50 over trailing 72h; **error rate separated by class** (429 = capacity, 5xx = reliability — they price differently); **tool-call correctness** across the three failure modes (invalid JSON, wrong tool name, schema mismatch); **cost per request with modifier attribution**; **cache hit rate**; **reasoning ratio**; **reference-tokenizer delta**. Internal service metrics are OpenTelemetry → Prometheus → Grafana; the contract-material metrics live in the database, because they are evidence, not telemetry.

**API design.** Our own API is REST/JSON, versioned in the path, cursor-paginated, with idempotency keys on every mutating call. Where we expose an inference surface at Layer 2 for measurement purposes, it is **OpenAI-compatible** (`/v1/chat/completions`, `/v1/responses`) because every gateway has converged there — but with a documented `x-te-*` extension namespace, because OpenAI-compat is a **lossy** normalization that silently drops exactly the grade-material attributes: Anthropic cache-breakpoint semantics, the 5m/1h TTL split, `inference_geo`, thinking-block structure, structured-output strictness. Contracts written against the bare OpenAI surface drop the attributes that define the grade; the extension namespace is what prevents that.

**Idempotency and reconciliation.** Every external write carries a client-supplied idempotency key stored with the response hash, replayed for 24h. Every ingest is keyed `(source_id, source_line_id, statement_version)`. Every settlement run is keyed by `(contract_id, window_id)` with a unique constraint. Reconciliation jobs — connector↔provider invoice, ledger↔Stripe, index↔recomputation — each run on a schedule, each write a `reconciliation_run` row with a break count, and each block downstream work on unresolved breaks. A system that cannot prove its own arithmetic cannot publish a benchmark.

---

## 7. Build sequence and milestones

**The Layer 0 priority order changed, and this is the change.** The original sequence treated the stranding forecast as the headline and everything else as follow-on. It is now understood that the accounting and compulsion hook for this business is a **price** hook rather than a **volume** hook — a fixed-rate commitment above a falling market is onerous at 100% utilisation, requiring no waste at all, and testing it requires a market price that does not exist (`13-resolving-the-open-tensions.md`, Tension 3). So `spread-v1` is built **alongside** `strand-v1` rather than after it, `market_reference` starts accumulating two months earlier than the forecast needs it, and `lease-v1` enters the Layer 0 window instead of a later roadmap slot. Nothing is removed to make room; the Layer 0 window absorbs it because all three run off the same ingest and the same `commitment` dataset.

| Months | Ships | Unlocks |
|---|---|---|
| **0–1** | Repo, Postgres schema v1 (`tenant`, `provider_account`, `commitment`, `usage_event`, `price_point`), KMS envelope encryption, RLS, audit chain, CI with hash-pinned deps and signed artifacts. **CFTC comment letter drafted** (docket CFTC-2026-1850, due 20 Oct 2026). **Governance artefacts GOV1–GOV4** — index entity separation plan, oversight committee charter, information-barrier policy, employee-trading prohibition (`09-operating-plan.md` §1.1; requirements in doc 04 §8.4.1). NDA conversation with Stripe risk. | The security posture is cheap now and impossible to retrofit. The comment letter is free permanent positioning as infrastructure. **GOV1–GOV4 are four one-page documents now and a remediation exercise later** — the venue/benchmark conflict gets harder to fix the longer the index runs inside the venue. |
| **1–3** | Connectors: OpenAI, Anthropic, AWS CUR+Bedrock. Billing-class decomposition + reconciliation harness at 0.5%. Commitment entry UI with document attach. Number ① (committed total + expiry wall). | First design-partner demo. The expiry wall alone closes conversations. |
| **3–5** | Connectors: Azure, GCP/Vertex, LiteLLM + OpenRouter import, CSV. dTok normalization (`dtok-v1`, per doc 04 §2.1), reference-tokenizer recount. Numbers ② and ④. **`market_reference` schema + bilateral/posted-rate seeding (§2.6)** — the table has to be accumulating before the spread engine can be backtested against anything. | Cross-provider comparison — the CTO number. Panel data starts accumulating, and so does the reference curve. |
| **5–7** | `strand-v1` forecast + backtest harness. Number ③. **`spread-v1` in the same window, not after it (§2.6)** — committed rate vs forward market rate, basis mix on every row, shadow-mode headline until the mix improves. Alerting, weekly digest. | **The product becomes sellable, on two arguments rather than one.** "You will strand $X by date D" *and* "you are $Y above market over the remaining term" — and the second is the one that survives at 100% utilisation. |
| **6–8** | **`lease-v1` classification module (§2.7)** — B9–B31 decision tree, clause-evidence capture, counsel-labelled corpus, 59(b)(iv) uncommenced-lease export. | The only genuinely mandatory, annually recurring obligation in Layer 0. Same buyer, same dataset, no new ingest. |
| **7–9** | Hardening, pen test, SOC 2 Type I, three paying design partners, Layer 0 v1 acceptance criteria (§2.10) all green. | **Layer 0 GA.** Note this is GA, not first revenue — the model books first Register revenue at **M4** ($723) and $12,865/month by M7, and the M4–M6 dollars are load-bearing: unrestricted cash bottoms at $141k in M5 (`06-business-model-and-financials.md` §8). Design-partner revenue precedes GA. |
| **6–10** | T&E Desk: deal pipeline, frozen-baseline mechanics, playbook engine for internal reallocation + Azure exchange. First provider conversation (Azure CSP indirect reseller: **$1,000 trailing-12-month CSP revenue** is the cheapest legitimate resale licence in existence). | **Desk revenue, months 8–9.** This is what carries the company to Layer 2. |
| **10–14** | Vertex scope change + OpenAI GC re-pointing playbooks. Success-fee invoicing via Stripe. Provider-relationship CRM. First provider-consented reassignment attempt. | The IPv4/RIPE argument gets its first real test with a provider. |
| **12–16** | Surveillance service: KBF enrolment, T1/T2 probers, `grade_observation` at scale, public rating. Run it on design partners' own endpoints first. | Grade measurement exists before anything trades on it. This is the EU ETS "MRV before market" lesson, and skipping it is how the venue becomes a lemons market. |
| **14–18** | Double-entry ledger, three-way reconciliation, Stripe Connect onboarding + KYB, contract spec v1 instantiation. T3 benchmark probes. | The plumbing that makes a trade possible — **and it has to be reconcilable before the first cleared lot at M19**, which is why this row moved ahead of the venue row rather than overlapping it. |
| **16–19** | RFQ board, sealed quotes, physical settlement flow, imbalance calculation, venue guarantee terms. **First live trade by M19.** | T&E Clear alpha, invite-only, ~5 sellers. **This row was previously months 20–24, which put the matching engine and guarantee terms a month to five months *after* the model books first cleared notional at M19** (`06` §7, `09-operating-plan.md`: "the ledger must be reconcilable before the first cleared lot at M19"). The build has to precede the revenue. |
| **24–30** | Financial settlement, index v0 running in shadow against real prints, methodology + oversight committee stood up, five-year audit trail live. Trade surveillance for CEA §6(c)(1) exposure. | Index publication readiness. CLOB decision gate (§4.5) evaluated on real numbers, not hope. |

---

## 8. Technology recommendations

Opinionated, because a solo founder cannot afford a debate.

**Language/runtime: Python 3.12 + FastAPI for everything server-side; TypeScript/Next.js for the web app only, consuming a generated OpenAPI client.** One backend language. The work is numerics-shaped — tokenizers, bootstrap resampling, statistical tests, benchmark harnesses — and every library you need (`tiktoken`, `numpy`, `scipy`, `statsmodels`, `arviz`, Inspect) is Python-first. Do not split the backend across two languages to chase throughput you do not have. Type everything with Pydantic and run `mypy --strict`; the schemas in §2.3.3 are the contract and drift between DB and code is the bug class that will hurt most.

**Database: PostgreSQL 17. One primary. This is a ledger problem, and Postgres is the right ledger.** The case, concretely:

- `SERIALIZABLE` isolation available where it matters (settlement runs) and `READ COMMITTED` where it doesn't.
- `DEFERRABLE INITIALLY DEFERRED` constraint triggers — how you enforce "debits equal credits" at commit rather than in application code that can be bypassed.
- `EXCLUDE USING gist` with `tstzrange` — how you make overlapping price windows structurally impossible (§2.3.3).
- `NUMERIC` exact decimal arithmetic. Floats in a ledger are a career-limiting move.
- Row-level security — tenancy as a database property, not an application convention.
- Native range partitioning for `usage_event` / `normalized_usage`, plus grant-level `REVOKE UPDATE, DELETE` for append-only tables.
- Logical replication for read replicas and for a future analytics sink.

**Against the alternatives:** a document store gives up every transactional invariant above and you would reimplement them badly in application code. A purpose-built ledger database (TigerBeetle) is genuinely excellent and genuinely the right answer at ~10⁵ transfers/sec — you will not see 10³/sec for years, and paying an operational-complexity tax for a bottleneck that does not exist is how solo founders die. Revisit at Layer 2 if settlement volume ever approaches 1,000 transfers/sec. Managed cloud ledgers are single-vendor lock-in on a product line with a history of deprecation. Event-sourcing frameworks solve a problem you do not have and create a schema-evolution problem you do.

**Queue: Postgres, via `SELECT ... FOR UPDATE SKIP LOCKED`** (pgmq, or Celery/ARQ with a Postgres broker). One durable store, transactional enqueue with your business writes, no second system to operate or back up. Move to SQS or Redis Streams only when a specific queue exceeds ~1,000 jobs/sec sustained. **Do not run Kafka.** You do not have a streaming problem; you have a nightly-batch problem wearing a costume.

**Time-series store for telemetry: also Postgres, with TimescaleDB hypertables** for `grade_observation` and probe telemetry. Move the probe/telemetry tier to **ClickHouse** when row count exceeds ~10⁹ or dashboard p95 exceeds 2s — a real threshold, not a vibe. Starting on ClickHouse means operating two databases before you have one customer.

**Buy, don't build:** payments and payouts (**Stripe Connect** — explicitly do not build payments; the licensing alone is $1–3M and 18–36 months, and the moment you hold a balance you are a money transmitter); SSO/SCIM (WorkOS or Auth0); KMS (cloud-native); SOC 2 evidence collection (Vanta/Drata); error tracking and dashboards (Sentry, Grafana Cloud); email/Slack delivery; PDF rendering; the benchmark harness (**UK AISI Inspect via OpenBench** — already used in production by OpenRouter, and outsourcing eval maintenance to a named third party is the Henry Hub incorporation-by-reference pattern, which also insulates the index from accusations that we grade to our own book).

**Build, because it is the company:** provider adapters and the billing-class decomposition; the dTok normalizer; the stranding forecast; the surveillance prober and rating; the ledger and reconciliation; the index computation and its audit trail.

**Do not build a matching engine before there is demand.** See §4.5. An RFQ board is a form, a fan-out, a deadline, and an audit log. A CLOB is a year. The gate is 20 sellers / 50 RFQs a week / <5% quote dispersion on a single grade-region pair.

---

## 9. What NOT to build, and when to revisit each

| Do not build | Why not, now | Revisit when |
|---|---|---|
| **Central limit order book** | Liquidity is a consequence, not a cause. RateXchange had an engine and $91,223 of revenue. | ≥20 active sellers, ≥50 RFQ/wk, <5% quote dispersion on one grade×region pair. |
| **Payments, payouts, or any balance we control** | Money transmission is the actual regulatory trap; escrow is the danger zone. | Never. If Stripe declines the AUP conversation, the answer is Adyen for Platforms or Trolley — not a licence programme. |
| **Any chain, token, or DLT component** | Turkish Law 7518 and MiCA both define perimeter by "distributed ledger or similar technology." 3–5 years' imprisonment in Turkey. | Never. |
| **A pooled fund, market-making book, or principal inventory** | Instant Howey and 1940 Act exposure; destroys the "efforts of others" defence that currently protects us. | Never. |
| **A margin/clearing system** | CEA §2(c)(2)(D) treats leveraged commodity transactions with non-ECPs as futures requiring a DCM. | Only with a DCM/DCO path, ECP-only eligibility, and counsel — a Series B decision. |
| **Our own LLM router as a revenue product** | The price of the toll is 0% (Vercel, Cloudflare) and the incumbent is owned by Stripe. | Never as a margin product. Build it only as a surveillance and measurement instrument at Layer 2. |
| **Optimistic / fraud-proof verification of inference** | Structurally broken: GPU count, type, batch size and precision alone produce up to 9% accuracy variance at bf16 greedy decoding. An honest challenger will legitimately disagree with an honest sequencer. | Never in this form. Use statistical fingerprinting (KBF/MET) + TEE for the attested track + zkML for sampled forensics. |
| **Per-request zkML settlement** | ~15 minutes to prove one 13B inference — 10³–10⁴× real time. | Randomised spot audits only, with the sampling rate set so expected penalty > expected cheating gain. |
| **TEE-attested delivery for closed-weight frontier grades** | TEE proves *a weights digest* executed; it cannot bind that digest to "gpt-5.6-sol" because closed labs do not publish weight digests. | Available today for the **open-weight attested track**. Revisit the closed track only if a frontier lab publishes signed digests. |
| **Mobile apps, an agent marketplace, a "chat with your spend" copilot** | None of these move the four numbers. | After Layer 0 has 25 paying tenants. |
| **Multi-region active-active** | One Postgres primary with PITR and a tested restore serves every load in this plan. | When a customer contract requires an RTO our single-region posture cannot meet. |
| **Turkey as the TAM** | Turkey's entire 2026 LLM API spend is ~$32–80M. It is a beachhead, a regulatory proving ground, and a survivable cost base — not a market. | Never as a TAM. Always as the first ten design partners. |

---

**Last word for whoever builds this.** The single most likely way this fails is that Layer 2 is more fun than Layer 0, and the calendar quietly reallocates. Layer 0 is nine months of provider billing adapters, cache-accounting sign errors, and a forecast that has to be honestly calibrated before anyone can be told a number. It is also the only part of this company that nobody else is building, the only part that is legally free, and the thing that makes every later layer possible. Ship it first. No exceptions.
