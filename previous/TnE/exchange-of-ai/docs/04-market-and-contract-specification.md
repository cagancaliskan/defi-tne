# T&E — Market Design & Contract Specification

**26 August 2026** · Companion to `01-strategy-teardown.md` Part 4 · Primary source `../research/fungibility.md`; analogues from `../research/analogues.md`; all figures from `../research/00-digest.md`.

> **What this document is.** The design of the thing that trades. Not the company, not the roadmap, not the legal architecture — those are documents 01, 02 and 03. This is the rulebook chapter: the unit, the grade, the window, the delivery point, the settlement procedure, the failure remedy, the index, and the market that runs on top of them.
>
> **The governing constraint.** Delivery precedes derivatives, measurement precedes delivery, and liquidity is a consequence of neither. Nothing in Section 9 works unless Sections 2 through 6 are already running.

---

## 1. Why "1M tokens of model X" fails as a contract unit

Touchmark's contract is **1 billion tokens on a named model with a delivery window**. Xing's SIT proposal is **1,000,000 standard inference tokens per lot**. Both are the obvious unit, and both are the wrong unit, for three independent reasons. Any one of them is disqualifying.

### 1.1 The unit is a bundle of thirteen independently varying attributes

| # | Attribute | Variation observed | Who controls it |
|---|---|---|---|
| 1 | Alias vs dated snapshot | An alias is a pointer the seller repoints unilaterally. `gpt-4o` is a mutable referent; `gpt-4o-2024-08-06` is not | Seller |
| 2 | Quantization | `int4 … fp8 … bf16 … fp32`, twelve labels in OpenRouter's own taxonomy, plus `unknown` — included by default. gpt-oss-120b on AIME25: **93.3% vs 36.7%** on the same model name | Seller |
| 3 | Inference backend | ~200 engines in the wild; **backend choice alone shifts benchmark scores by up to 16.6 points** at identical weights and identical sampling parameters | Seller |
| 4 | Context-length tier | Step function, not linear. Gemini 3.1 Pro: $2→$4 in, $12→$18 out above 200k. OpenAI: long context = **2× short**. Anthropic: no premium | Buyer's traffic |
| 5 | Prompt-cache state | Cache read **0.1×**; write 1.25× (5m) or 2× (1h). DeepSeek hit-vs-miss is a **31× price ratio on the same nominal token**. Anthropic reports **30–98%** hit rates by traffic pattern | Buyer's traffic |
| 6 | Batch vs real-time | 50% off at OpenAI, Anthropic, Gemini. Anthropic batch excludes streaming, fast mode, threads and cache pre-warming | Buyer |
| 7 | Throughput | 44 → 1,685 tok/s across 17 providers on one model — **38.3×** | Seller |
| 8 | TTFT | 0.24s → 1.35s — **5.6×**, and *anti-correlated with price*: the cheapest endpoint had the worst TTFT | Seller |
| 9 | Latency percentiles | p50/p75/p90/p99 diverge; tail is where substitution hides | Seller |
| 10 | Rate-limit tier | RPM/TPM/RPD/TPD/IPM, first ceiling wins; long-context models carry *separate* limits | Seller |
| 11 | Reasoning-token billing | Billed as output, **not returned to the user**, adaptive by design | **Seller — this is the meter** |
| 12 | Tokenizer | **Up to 15× token-count difference for the same text across languages**; >4× even for byte-level tokenizers | Model family |
| 13 | Data handling + region | ZDR, training opt-out, residency. Anthropic `inference_geo:"us"` = **1.1×**; OpenAI regional **+10%** | Seller |

The multipliers stack multiplicatively, and Anthropic documents the arithmetic itself: Batch (0.5×) × cache read (0.1×) = **0.05×**; Fast Mode (2×) × residency (1.1×) = **2.2×**. **The legitimate published price range for one token of one model is 0.05× to 2.2× — a 44× ratio, with zero quality variance and zero fraud.** A contract written on "a token" is a contract on a quantity whose economic content varies by a factor of forty-four at the buyer's and seller's joint discretion.

Attribute 11 deserves separate billing. Reasoning tokens are invisible, seller-controlled, and *supposed* to vary. On a prepaid billion-token contract, a provider that quietly raises default reasoning effort drains the buyer's balance faster for identical delivered work, and neither party can audit it. That is not a quality problem — it is a meter the counterparty owns.

### 1.2 A token is not a consistent unit of work

Attribute 12 breaks comparison rather than merely widening it. The same text is a different token count across model families — up to 15× across languages — so "a million tokens" denominates different amounts of delivered work depending on who serves it and what language the buyer writes in. Artificial Analysis's response is instructive: they **discard every model's native tokenizer and recount everything in `tiktoken o200k_base`**, precisely so cross-model comparison is possible at all.

Henry Hub solved this once already. The NYMEX gas contract is denominated in **MMBtu — delivered energy — not cubic feet**, because gas of different composition does different work per unit volume. Volume is what you can see; energy is what you are buying. Section 2.1 executes the analogue.

### 1.3 The underlying evaporates

This is the larger problem and it is fatal on its own. A barrel of WTI in 2026 is the same good as a barrel in 1996. A million Sonnet-5 tokens may not exist in Q2 2027.

| Provider | Deprecation notice |
|---|---|
| OpenAI GA models | ≥6 months |
| OpenAI specialized variants | ≥3 months |
| **OpenAI preview models** | **as little as 2 weeks** |
| Anthropic public models | ≥60 days, published as *"not sooner than"* — a floor, not a guarantee |

Already scheduled: `gpt-3.5-turbo`, `gpt-4`, `gpt-4-turbo`, `o1`, `o1-pro` retire **23 Oct 2026**; `gpt-5-2025-08-07`, `o3`, `o3-pro` on **11 Dec 2026**; the realtime/audio family on **20 Jan 2027**. Anthropic retired `claude-opus-4-1-20250805` on a 61-day window. SKUs churn every three to six months. The API surface deprecates mid-life too: `temperature`, `top_p` and `top_k` now return HTTP 400 on Claude Opus 4.7+ at non-default values, so a contract promising deterministic greedy decoding can become physically unfulfillable without the model changing at all.

**You cannot write a twelve-month forward on a referent with a six-month half-life.** Touchmark's answer — "best-in-class" contracts that resolve into whichever model tops a public benchmark at delivery — is the right instinct and the wrong implementation: it makes the referent a leaderboard position, which is a *rank*, not a *specification*, and it is manipulable by whoever games the leaderboard. Grade bands generalise the same insight correctly.

### 1.4 Scored against CFTC Appendix C

The regulator's own rubric for a physically-delivered contract defines deliverable supply as the *"quantity of the commodity meeting the contract's delivery specifications that reasonably can be expected"* to be *"readily available to short traders and salable by long traders at its market value"* — and states explicitly that **"supply that is committed for long-term agreements would not be available to fulfill delivery obligations."**

Run "1M tokens of model X" against that sentence:

| Appendix C test | "1M tokens of model X" | Verdict |
|---|---|---|
| Terms "reflect the underlying cash market" | The cash market prices a 44× multiplier stack; the contract prices one number | **Fail** |
| Deliverable supply "readily available to short traders" | Every provider's terms make credits and keys non-transferable and *"do not recognize"* purported transfers. The float is not merely committed — it is void | **Fail** |
| "Salable by long traders at its market value" | A long taking delivery holds a revocable expectation on someone else's account | **Fail** |
| Not "committed for long-term agreements" | Reserved-throughput products (PTU, Bedrock PT, Vertex GSU, OCI DAC, OpenAI Guaranteed Capacity) *are* the long-term agreements Appendix C excludes | **Fail** |
| Cash-settlement price "an accurate and reliable indicator" | No transaction-anchored series exists. The CFTC's own words: *"certain published compute price series are constructed from posted rates that compute capacity providers themselves administer"* | **Fail** |

Five of five. The unit has to change.

---

## 2. The unit: G-grade sustained throughput, window W, data class D, region R

> **One lot = 10,000 dTPM of G-grade sustained throughput, delivered ratably across window W, under data class D, at region R.**

Four coordinates and a normalized quantity. Each is specified below. The design is deliberately unoriginal: it is WTI's quality band, Henry Hub's energy denominator and ratable-flow obligation, Nord Pool's time-and-place-are-part-of-the-good, and PJM's availability-not-output — assembled for a good that is non-storable, instantaneously delivered, and continuously measurable.

### 2.1 The quantity: normalized throughput, not total tokens

**Rejected: total tokens.** A total-token contract is an unpriced option granted by the seller to the buyer: the right to draw the whole obligation in any shape — all at once, all output, all cache-miss, all long-context — against capacity the seller committed to an unknown demand curve. The tell is in the rate limits: a 1B-token contract against a 200k TPM ceiling takes **a minimum of ~3.5 days of continuous saturation** to draw down, so a "30-day, 1B token" contract silently contains a delivery-rate term nobody wrote down. Physical commodity contracts solve this with a flow obligation. WTI requires delivery *"ratable"* over the month; Henry Hub requires *"as uniform an hourly and daily rate of flow over the course of the delivery month as is possible"*; PJM's capacity market buys **availability, not output**, in $/MW-day.

**Chosen: sustained throughput, quoted as a rate.** The buyer buys a rate they may draw at any time in the window; the seller stands ready at that rate. Undrawn capacity is not refunded and not carried forward — perishability is absorbed into the window. Delivery failure is measured against *availability*, not the buyer's traffic (Section 6).

**dTPM** = normalized tokens per minute; **dTok** = one normalized token. The normalization is where the 44× stack collapses, and it is the load-bearing table of this document. It works as MMBtu works: it counts delivered *work*, not delivered *volume*, using multipliers the providers already publish themselves.

| Metered component | Counted as (dTok) | Source of the multiplier |
|---|---|---|
| Uncached input token, recounted in `o200k_base` | **1.00** | Reference tokenizer, per Artificial Analysis convention |
| Cache read | **0.10** | Anthropic and OpenAI both price cache reads at 0.1× |
| Cache write, 5-minute TTL | **1.25** | Anthropic/OpenAI published write premium |
| Cache write, 1-hour TTL | **2.00** | Anthropic published 1h write premium |
| Visible output token | **R_out** (grade-specific; frozen at listing) | Observed output/input ratio, 4–8× in 2026 |
| Reasoning token | **R_out**, but only up to ρ × visible output | See below |
| Any request with context > 200,000 tokens | **×2.00** on all input components of that request | OpenAI long-context = 2× short; Gemini step function |
| Batch / async delivery | **×0.50** | 50% batch discount at OpenAI, Anthropic, Gemini |
| Tool-definition system overhead | **1.00**, as uncached input | Anthropic publishes it: 286–406 tok (Opus 5) to 6,600 tok (Browser Use) |

Two mechanisms in that table do real work:

**The reasoning cap ρ.** Reasoning tokens count against the buyer's draw only up to **ρ = 4.0 × visible output**. Beyond it they are metered, separately reported, and **do not reduce the seller's remaining obligation** — so a seller who inflates reasoning effort burns their own capacity, not the buyer's balance. It is the one term that exists purely to defeat a counterparty-controlled meter.

**The reference-tokenizer delta.** Every request is counted twice — provider-reported usage and an `o200k_base` recount — and the delta is a first-class surveillance metric. Persistent one-sided drift is a substitution or metering-fraud signal, and it costs nothing to compute.

**R_out is frozen at listing** from the trailing 90-day median observed ratio, per grade, immutable for the series. Launch values: **5.0 (G1, G2), 4.0 (G3), 3.0 (G4).** A frozen ratio creates an arbitrage if the market ratio moves, so the contract carries a **mix band**: output-derived dTok ≤ **35%** of the buyer's draw per interval, excess settled at the spot output differential. Ratable-flow-plus-imbalance from gas, applied to composition instead of time.

**Rejected: task-denominated units** ("one completed agentic task") — theoretically the cleanest answer to reasoning tokens, unworkable in 2026. No task taxonomy commands enough agreement to grade against, and it would make the exchange the arbiter of whether work was completed. Revisit when agentic evals are stable enough to define a unit rather than rank models.

### 2.2 Grade (G) — capability bands, continuously re-measured

**The crude-oil parallel, precisely.** NYMEX Light Sweet Crude (Rulebook Ch. 200) does not deliver "Exxon oil." It delivers any stream meeting **sulphur ≤0.42% by weight** and **API gravity ≥37° and ≤42°**, plus bands on viscosity, Reid vapour pressure, sediment and water, pour point, carbon residue, acid number, nickel and vanadium — from three named originators (Enterprise, Enbridge, Plains). The producer's identity is irrelevant; the *envelope* is the contract. That is what makes a barrel from a dozen fields deliverable against one instrument, and it is the move that survives SKU churn: when a model retires, the grade does not.

Note that API gravity is a **band, not a floor** — crude that is too light is rejected as firmly as crude that is too heavy. The inference analogue is real: a frontier reasoning model delivered against a low-latency grade fails the buyer just as a weak model does. T&E grades therefore carry **capability floors and speed floors simultaneously**, and the two move in opposite directions across the ladder.

**The benchmark selection problem.** The SIT proposal anchors its grade to **MMLU ≥86%, HumanEval ≥67%, GSM8K ≥92%**, benchmarked to GPT-4-Turbo of January 2024. All three are saturated and heavily contaminated in 2026; the top grade would be trivially satisfiable by models a buyer would consider unusable. Floors must sit on evals that are (a) unsaturated, (b) contamination-resistant, and (c) *maintained by someone else*.

Point (c) is the Henry Hub move: that contract does not restate the gas spec, it incorporates by reference *"the specifications set forth in the FERC-approved tariff of Sabine Pipe Line LLC"* — so the rulebook needs no amendment when the standard evolves. T&E does the same:

- **Primary composite: the Artificial Analysis Intelligence Index**, incorporated by reference at a pinned version (v4.1.1 at listing), with its published weights — Agents 34% (GDPval-AA v2, τ³-Banking), Coding 24% (Terminal-Bench v2.1, SciCode), Scientific Reasoning 24% (HLE, GPQA Diamond, CritPt), General 18% (AA-LCR, AA-Omniscience). Reported 95% CI < ±1% on the composite.
- **Held-out supplement: dCI-HO**, a T&E-maintained private suite of ≥400 items refreshed quarterly with ≥25% turnover, never published, run under the **UK AI Safety Institute's Inspect** framework via Groq's **OpenBench** harness — the stack OpenRouter already uses in production for Exacto. It exists solely to detect contamination of the public composite: a seller whose public and held-out scores diverge by more than 2σ of the peer distribution is flagged regardless of absolute level.
- **dCI** = the pinned public composite, with the held-out suite acting as a veto rather than a weight.

**The four grades.**

| | **G1 Frontier** | **G2 Workhorse** | **G3 Efficient** | **G4 Utility** |
|---|---|---|---|---|
| dCI floor | **≥ 55** | **≥ 42** | **≥ 28** | **≥ 15** |
| Endpoint Accuracy Index floor (share of reference-model accuracy preserved by the endpoint) | **≥ 98%** | **≥ 97%** | **≥ 96%** | **≥ 95%** |
| Tool-call JSON validity / schema compliance | ≥ 99.0% / ≥ 97% | ≥ 98.5% / ≥ 95% | ≥ 97.0% / ≥ 92% | ≥ 95.0% / n/a |
| Output speed, p50 (tok/s) | **≥ 40** | **≥ 60** | **≥ 150** | **≥ 400** |
| TTFT, p95 | ≤ 2.00 s | ≤ 1.20 s | ≤ 0.60 s | ≤ 0.35 s |
| Minimum context served at par | 200k | 128k | 64k | 32k |
| Availability (rolling 30d, excluding buyer-side 429s) | ≥ 99.5% | ≥ 99.5% | ≥ 99.0% | ≥ 99.0% |
| Identity surveillance cadence | KBF daily + MET weekly | KBF daily | KBF weekly | MET weekly |
| Attestation track | Surveilled | Surveilled or Attested | Attested preferred | Attested |

The Endpoint Accuracy Index row is the most important, and it is not hypothetical: Artificial Analysis publishes it, and the observed range on a **single** model across providers is **70% (Cloudflare) to 101% (Amazon Bedrock)** — a 31-point spread in how much of a model's accuracy the endpoint preserves. That is already a delivered-quality grade; T&E adopts it rather than inventing one.

Note the deliberate inversion: **higher grades carry lower speed floors and higher latency ceilings.** Frontier reasoning models are slower, and pretending otherwise makes G1 undeliverable. This is API gravity 37–42° again — the band exists because both directions are defects relative to a use case.

**Re-measurement cadence — canonical for the whole package.** Grade is a state, not a certificate. This table and the *Identity surveillance cadence* row of the grade table above are the **single source of truth for probe cadence**; the PRD (`05-prd.md` §4.2) implements them and the financial model prices them. Cadence is a contract term, not an engineering preference — it defines what "surveilled" means for a listed grade, so it cannot be set in three places.

| Signal | Cadence | Basis |
|---|---|---|
| Throughput, TTFT, latency percentiles, error class | **rolling 5 minutes**, p50/p75/p90/p95/p99 | OpenRouter re-evaluates every 5 minutes; routing excludes any provider with a significant outage in the last 30 seconds |
| Model identity (KBF) | **daily** per endpoint, G1–G2 | KBF: ~$22 one-time enrolment, **$0.39 to audit all 16 tested models**; flags all 155 economically relevant substitutions at p<0.05, zero false positives |
| Model equality (MET) | **weekly** | MMD with string kernel, ~10 samples/prompt, median 77.4% power |
| Grade-floor battery (dCI + dCI-HO) | **weekly** scheduled, plus **random unannounced** at a Poisson rate of ~2/week | Rank-based uniformity probes are query-efficient and designed to avoid detectable query patterns, so an endpoint cannot detect-and-reroute the audit |
| Grade committee review of the floors themselves | **quarterly** | See below |

**Grade inflation, and how it is handled.** Models improve monotonically per unit of capability; a fixed floor therefore migrates downward through the population until G1 admits everything. Two designs were considered:

- *Relative floors* — each grade as a percentile of the live population (G1 = top decile). **Rejected:** it makes the referent move under the hedger, the exact defect that killed "1M tokens of model X." A hedger who bought G2 in January and finds G2 means something else in June has not hedged anything.
- *Absolute floors, frozen per series, re-based per listing.* **Chosen.** Floors are fixed at listing and immutable for the life of every contract in that series; new series list quarterly against re-based floors published 90 days ahead. This is how crude works — the WTI spec is frozen and the market re-lists; nobody amends the barrel.

Consequence: grades drift down the capability ladder, and `G2-2027Q1` is a materially different good from `G2-2026Q4`. The series code is part of the ticker. Cross-series spreads are an expected trade, and they are where "price per unit of capability falls forever" becomes a tradeable curve rather than a directional certainty nobody takes the other side of.

**Population rules.** A grade is only a commodity if enough independent things fit inside it. Each listed grade must maintain, on a rolling 30-day basis:

- **≥ 3 independent model families** meeting the floors (families, not SKUs — two snapshots of the same model are one family), and
- **≥ 5 unaffiliated sellers** with live, surveilled endpoints, and
- **no single seller > 40%** of surveilled qualifying throughput.

Failure for 20 consecutive business days makes the grade **unrepresentative**: new listings suspended, existing contracts settle normally, index continues under the Section 8 assessment hierarchy with a published flag. Failure for 60 days terminates open contracts by cash settlement at the last unflagged print.

This rule is why **G1 does not launch.** Enterprise LLM API share is Anthropic 40%, OpenAI 27%, Google 21% — ~88% across three vendors — so at the frontier the independent-family count is three, not five. G1 is specified so the ladder is complete and the population test has something to fail against. It lists when it passes, not before.

### 2.3 Window (W) — the delivery period

Electricity is the model. "An MWh" is not a commodity. **"1 MW delivered continuously during hour 14:00–15:00 CET in bidding zone NO2"** is. Non-storability is not solved in a power market; it is *absorbed into the contract definition*, which is why power runs a sequence of markets at different horizons instead of one spot market. Inference is the same good: non-storable, delivered continuously, location-dependent.

| Code | Window | Ratable interval | Status at launch |
|---|---|---|---|
| **H** | One clock hour, UTC | 5 minutes | **Not listed.** Balancing/imbalance reference only — it is the price the imbalance formula settles against |
| **D** | 00:00–24:00 UTC, one calendar day | 5 minutes | **Listed** (G2, G3 only) |
| **W** | Mon 00:00 – Sun 24:00 UTC | 15 minutes | Not listed at launch |
| **M** | Calendar month, UTC | 15 minutes | **Listed** (G2, G3, G4) |
| **Q** | Calendar quarter, UTC | 60 minutes | Not listed at launch |

Launching with D and M, not W, is deliberate. They are the two horizons at which buyers already hold exposure: D matches burst and batch workloads and gives the index a daily transaction anchor; M matches the billing, commitment and FinOps reporting cycles that Layer 0 already instruments. W is deferred because of a specific empirical finding that should govern the whole curve.

**Term structure is not monotonic for a perishable.** SF Compute — the only operator running a live continuous order book on physical compute — reports that **1-week contracts sometimes price above both 1-day and 1-month.** Evan Conrad's framing is *"compute is perishable, like dairy."* This has three hard consequences for the spec:

1. **Never construct a curve point by interpolation.** Each window is its own contract with its own index. There is no T&E forward curve derived from a T&E spot.
2. **Do not assume calendar spreads mean-revert.** A W-vs-M spread here is a bet on a non-monotonic surface, not a carry trade. There is no cost of carry because there is no storage — Working's framework for storable commodities does not apply, and the hedging demand must be *flow* demand: a fixed-price obligation against a floating exposure.
3. **List W only when D and M both quote two-sided on ≥60% of sessions over 60 consecutive sessions.** A third tenor in a thin surface fragments the liquidity the index needs.

### 2.4 Data class (D) — the axis the grey market cannot compete on

This is not a footnote and it is not a compliance checkbox. It is a grade dimension with an observable price, and it is the only axis on which a compliant venue has a structural advantage rather than a structural disadvantage.

| Class | Retention | Training | Residency | Certification | Contractual |
|---|---|---|---|---|---|
| **D0 Open** | Provider default | Provider default | Any | KYB only | Venue T&Cs |
| **D1 No-Train** | ≤30 days abuse monitoring | Contractual opt-out, evidenced | Any | KYB + provider account attestation | Buyer DPA optional |
| **D2 ZDR** | **Zero retention on the delivery endpoint** | Prohibited | Any | SOC 2 Type II | **Article 28 DPA executed; provider named as sub-processor** |
| **D3 ZDR + Resident + Certified** | Zero retention | Prohibited | **Named region enforced at the endpoint** (`inference_geo` or regional endpoint) | SOC 2 Type II **and** ISO/IEC 27001 | Art. 28 DPA + SCCs where applicable; audit rights |

The differential is observable, not asserted: **Anthropic charges 1.1× for `inference_geo:"us"`** (on input, output, cache writes and cache reads) and **OpenAI charges +10% for regional processing**. That gives D3 a natural ~10% published differential over D2, sourced from the counterparties' own rate cards — which is how a differential table should be built.

**Why the grey market cannot compete here at all.** A relay cannot sign an Article 28 DPA, because it cannot name its sub-processor without naming the account it is abusing. It cannot pass a SOC 2 vendor review, survive a procurement questionnaire, or offer audit rights. Meanwhile the CISPA audit found **45.83% of relay endpoints failed model-identity verification**, and a UCSB study of ~428 routers found **9 injecting malware and 17 exfiltrating credentials** — the buyer's data is not merely unprotected, it is an input to a second business. And **over 60% of Turkish non-adopters cite legal uncertainty as their top barrier to AI adoption.** D2 and D3 are the product for that buyer. You will never beat a fraud relay on price; you can sell a good it cannot manufacture.

Named honestly: **the data-class axis is simultaneously the best moat and the worst supply constraint here.** Every step up the D ladder shrinks deliverable supply at exactly the gate where supply is already binding. Section 10 scores it.

### 2.5 Region (R) — the delivery point

Henry Hub is one physical location: Sabine Pipe Line facilities near Erath, Louisiana. WTI is FOB any pipeline or storage facility **in Cushing, Oklahoma** with access to three named systems. One named point collapses logistics heterogeneity into a single term and makes the counterparty's identity irrelevant.

Electricity gives the version to copy. Nodal LMP settles at thousands of pricing nodes; **hubs are defined aggregates of nodes** used as liquid trading points; and a **separate basis instrument (the FTR) hedges the node-to-hub difference.** Liquidity concentrates at the hub; heterogeneity is priced as basis.

| Type | Codes | Role |
|---|---|---|
| **Hubs (listed)** | `USE` (US East), `EUW` (EU West, EEA + CH) | Where contracts trade and indices are published |
| **Hub (listed, segregated book)** | `TRC` (Türkiye) | TRY-denominated, separate book — TR-resident-to-TR-resident service contracts must be TRY-denominated, so a single USD order book cannot lawfully clear a TR↔TR trade |
| **Nodes (basis only)** | `USW`, `UKS`, `APS`, `JPE`, `INW`, `AUE`, `CAC`, `KRS`, `UAE` | Assessed as a differential to the nearest hub; deliverable only by mutual consent at the published basis |

Region substitution is **not** permitted unilaterally. A seller delivering `EUW` against a `USE` contract has broken the data class as well as the delivery point, and for a D3 buyer it is a regulatory event, not a logistics one.

**Rejected alternative: a single global delivery point.** It is what a routing product would do and it is what makes a routing product legally and commercially fragile. Delivery point is a contract term because for half the buyers it is the reason they are buying.

---

## 3. The contract specification

**Rulebook Chapter 1 — T&E Graded Throughput (`DGT`), physically delivered.**

| Term | Specification |
|---|---|
| **Ticker** | `DGT.<G>.<R>.<D>.<W>.<series>` — e.g. `DGT.G2.EUW.D2.M.2026Q4` |
| **Contract unit** | **10,000 dTPM** (normalized tokens per minute) sustained for the whole of window W, per Section 2.1 normalization table, version-pinned in the series |
| **Minimum order** | 1 lot (M, Q) · 5 lots (W) · **10 lots (D)** — sized so tick value stays economic on short windows. **This is a per-order minimum, not an account minimum.** A single M-window G2 lot is only ~$1.3k of notional, which is deliberately small so a buyer can size a first trade honestly; but a **seller** cannot open a position at all without meeting the **$5,000 minimum performance collateral** below, and buyers face the membership and KYB fee. Read as an account minimum, the two lines look contradictory; read correctly, the order minimum governs *granularity* and the collateral minimum governs *admission*. |
| **Deliverable grade** | Any endpoint meeting **all** floors of grade G continuously through the window (Section 2.2). Higher grade deliverable at par provided the grade's **speed and TTFT floors are also met**. Lower grade is not deliverable — it settles as grade failure (Section 6) |
| **Deliverable data class** | Class D **or higher**. D3 delivers against D2 at par; D2 against D3 is a class failure |
| **Delivery point** | The hub named in the ticker. Node delivery only by mutual consent at the published basis |
| **Delivery obligation** | **Ratable.** In each ratable interval (5 min for D, 15 min for M) the seller must stand ready at ≥ 100% of contract dTPM. Buyer under-draw does not reduce the obligation and is not carried forward |
| **Mix band** | Output-derived dTok ≤ **35%** of the buyer's draw per interval; excess settles at the spot output differential |
| **Reasoning cap** | ρ = **4.0** × visible output. Over-cap reasoning tokens do not reduce the seller's remaining obligation |
| **Price quotation** | **USD per million dTok** ($/M dTok). TRC book quotes in **TRY per million dTok** |
| **Minimum tick** | **$0.005/M dTok** (G1, G2) · **$0.001/M dTok** (G3, G4). Reviewed quarterly against a target of 0.1–0.5% of the prevailing index level |
| **Tick value** | Unit × window minutes × tick ÷ 10⁶. M-window G2 lot: 10,000 × 43,200 × $0.005 ÷ 10⁶ = **$2.16** |
| **Trading hours** | Continuous submission, 24×5. Auction sessions per Section 9 |
| **Last trading** | D: 16:00 UTC on the preceding business day. M: 16:00 UTC on the third-to-last business day of the preceding month |
| **Settlement method** | **Physical** (default) or **Financial** at trade capture — Section 4. A physical trade may not be converted to financial after capture |
| **Delivery procedure** | Provider → buyer under the **buyer's own** provider agreement, BYOK. T&E issues routing credentials scoped to the contract; the token payment chain never touches T&E — Section 4.1 |
| **Verification** | Continuous, exchange-run, exchange-funded from the take. Challenge audits per Section 5.6, requesting party pays, refunded by a failing seller (WTI inspection convention) |
| **Failure remedy** | Automatic imbalance settlement at the published imbalance price — Section 6. **No arbitration, no cure period, no notice requirement** |
| **Venue guarantee** | T&E Delivery Assurance — Section 7 |
| **Seller collateral** | 10% of open sell-side notional, **minimum $5,000 — an account-admission minimum, not a per-order one.** A seller posts it before its first listing and it does not scale down with a small order; the effective minimum viable sell-side account is therefore ~$50,000 of open notional before collateral stops being the binding constraint. Re-tested every four hours |
| **Position accountability** | 25% of listed open interest in any single index point |
| **Spot-window position limit** | 20% of assessed deliverable supply for that (G, R, D) |
| **Leverage / margin / financing** | **None. Prohibited by rule.** Full prepayment or delivery-versus-payment only |

**Rulebook Chapter 2 — T&E Index Swap (`DIS`), cash settled.** Identical grade, region, data class and window coordinates; unit is 10,000 dTPM-equivalent notional; settlement is the arithmetic average of the corresponding T&E Index over the window (Section 4.2); no delivery, no collateral posted to a seller, no routing credential issued. Eligible counterparties only.

Two rules exist purely to stay outside CEA §2(c)(2)(D): **no leverage, margin, financing or deferred payment on any physical contract**, and **no holdback of buyer funds past 28 days**. The governing authority since the CFTC withdrew its actual-delivery guidance on 10 December 2025 is *CFTC v. Monex*: actual delivery requires *"at least some meaningful degree of possession or control by the customer."* Book-entry arrangements where the seller retains control are the fact pattern that loses.

---

## 4. Settlement

Two modes, and the venue needs both for the same reason a power exchange needs a physical spot and a financial forward: they serve different exposures and one of them is legally available when the other is not.

### 4.1 Physical — provider to buyer, under the buyer's own agreement

**The rule, absolutely: T&E never holds a credit, never transfers a key, never appears in the token payment chain.** OpenAI §3.3(g) is drafted symmetrically — *"from, to, or with"* a third party — so one clause catches seller, buyer and intermediary at once. The only architecture that survives is one where **nothing transfers**, so no clause is engaged.

The carve-out is written down. Anthropic's Claude Code Legal & Compliance page bans intermediation — *"Customers may not pay for, resell, or intermediate Claude usage on their end users' behalf"* — and then permits BYOK expressly:

> *"provided the resulting usage is billed to the key owner under their agreement with Anthropic (or the applicable provider) and is not resold or intermediated as described above."*

**The discriminator is the billing relationship, not the architecture.** Read that sentence again before designing anything: it does not care whether a gateway sits in the path. It cares who is billed.

Mechanics, in order:

1. **Buyer holds their own provider account** and their own commercial terms, including their own DPA. T&E never sees the buyer's provider credentials in plaintext beyond a scoped virtual-key mint (the Portkey/Bifrost pattern), and holds no provider account of its own for delivery.
2. **Seller is a capacity holder** — an enterprise with a PTU/GSU/Provisioned Throughput/Guaranteed Capacity reservation, or an inference provider with idle fleet — who has KYB'd, posted collateral, and enrolled endpoints into surveillance.
3. **On execution**, T&E issues the buyer a **contract-scoped routing credential** carrying (grade, region, data class, window, dTPM ceiling, mix band, reasoning cap). It is a policy object, not a key.
4. **Traffic flows buyer → seller endpoint.** The seller's provider bills the *seller* under the *seller's* agreement for capacity the seller already paid for. Where the buyer supplies their own upstream key, the provider bills the **buyer** under the **buyer's** agreement — the BYOK case above, and the preferred one.
5. **Money moves buyer → seller on execution**, through Stripe Connect (NMLS #1280479) as the licensed party. **No escrow**: a balance sitting in T&E's name while T&E decides when it moves is money transmission regardless of what the contract calls it. T&E's fee is a platform fee taken by the processor; T&E is never merchant of record for tokens.
6. **Metering is dual-sourced** — venue gateway telemetry and the seller's provider usage records — reconciled daily, with the reference-tokenizer recount as a third leg. Anthropic's `input_tokens` is *exclusive* of cache fields; OpenAI's is *inclusive*. Getting that backwards mis-bills by exactly the cache size — on a 100k cached prefix, a three-order-of-magnitude error. Per-provider adapters with round-trip reconciliation tests are not optional.

### 4.2 Financial — cash settled against the T&E Index

Nothing transfers, so nothing can be revoked. This is the escape from the airline-miles problem: an issuer holding unilateral, costless, in-flight revocation at the point of consumption can void a delivery but cannot void an index. A buyer of `DIS` never acquires a revocable expectation on someone else's account, because they never acquire anything except a payment obligation.

**Settlement is Asian-style against the arithmetic average of the T&E Index over the window** — the Forward Freight Agreement convention exactly. An FFA settles against the arithmetic average of the underlying spot Baltic index across the settlement month, and the averaging is not a convenience. **Averaging is the anti-manipulation device.**

The arithmetic is the whole reason for the choice. To move a single-day settlement by ε, a manipulator moves one assessment window. To move a 30-observation average by the same ε, they must move every window by ε, or one window by 30ε — and the cost of pushing against increasingly adverse depth is convex, so 30ε costs far more than thirty times ε. Averaging converts a cheap point attack into an expensive sustained one, and a sustained one is visible to surveillance for its whole duration. For an index initially resting on **five transactions per window** (Section 8), that is not a refinement — it is the load-bearing defence.

Settlement price for window W = arithmetic mean of every published index point for the contract's coordinates across W, **excluding flagged points** (Section 8.3), rounded to the tick. If more than 25% of the window's points are flagged, settlement falls to the Section 8 fallback waterfall and the outcome is published with a reason code.

---

## 5. Verification and grade surveillance — the actual product

**The Arbinet lesson.** Arbinet made a non-fungible good tradeable by one move: *"we independently monitor and update the route quality rating of our sellers."* Quality became an **exchange-measured attribute matched on quality-then-price**, not a seller claim. That is why voice minutes worked (320 members, 8bn minutes, $34.0M fee revenue in 2003) and bandwidth, on the same hubs with the same clearing and the same members, got **fourteen trial members**. In a market where the margin gradient points at substitution and the buyer cannot detect it, the seller's dominant strategy is substitution and the equilibrium is a market for lemons. **45.83% of relay endpoints already fail model-identity verification.** Verification is not a trust feature bolted onto a marketplace. It is the marketplace.

### 5.1 Model identity

| Method | What it does | Cost / power | Role at T&E |
|---|---|---|---|
| **KBF** (Knowledge Boundary as Fingerprint) | Exploits stable, often *wrong*, numerical recall at the edge of a model's knowledge | **~$22 enrolment; $0.39 to audit all 16 tested models.** Flags all 155 economically relevant substitutions at p<0.05, **zero false positives**; detects **5–10% partial rerouting**; 0/30 false positives and 60/60 detections across 6 deployment variations | **Primary continuous sweep.** Daily G1–G2, weekly G3 |
| **LLMmap** | Active probing, crafted prompts, cosine distance to reference | **As few as 8 interactions; >95% accuracy across 42 LLM versions.** Robust to unknown system prompts, sampling hyperparameters, RAG/CoT wrappers | Enrolment fingerprint and dispute forensics |
| **Model Equality Testing** | MMD two-sample test with a string kernel; black-box, no logits | ~10 samples/prompt; **median 77.4% power**; found 11 of 31 endpoints (35%) serving distributions differing from reference weights | Weekly cross-check; second opinion on a KBF flag |
| **Rank-based uniformity** | Behavioural equality vs a locally deployed authentic model; no weights, no logits | Query-efficient; **explicitly designed to avoid detectable query patterns** | Unannounced audits — the endpoint must not be able to detect-and-reroute |

Inter-method agreement between LLMmap and MET in the CISPA audit was **74.1%, Cohen's κ = 0.512** — which is why sanctions require **two independent methods to concur**, and a single flag opens an investigation rather than triggering a penalty.

**What does not work, and must not be built:** text classification on embeddings (**~50% — random guessing**); identity prompting (models lack self-knowledge; defeated by a system prompt); naive benchmarking (**temperature changes produce shifts larger than quantization effects**); log-probability comparison (**inter-provider agreement for identical models drops below 5%**). And **no optimistic-verification or fraud-proof scheme can work here at all**: varying only GPU count/type and batch size at bf16 greedy decoding produces **up to 9% accuracy variance and 9,000-token length differences**, so an honest challenger re-executing on different hardware legitimately disagrees with an honest seller. Fraud proofs need bitwise reproducibility, which needs pinned GPU SKU, count, batch size, precision and engine version — which pins away the seller's cost advantage and with it the trade.

### 5.2 Performance probing

Synthetic probes against every enrolled endpoint, from the hub region, independent of buyer traffic. **TTFT** = send → first token, and for reasoning models the first *reasoning* token. **Output speed** = mean tok/s after first token, over the **last 80% of chunks** for reasoning models. **E2E** = input processing + reasoning + generation. Reported at p50/p75/p90/p95/p99 on **rolling 5-minute windows** for grade state and **trailing 72 hours** for published ratings. Error rates separated by class — 429 (capacity), 5xx (reliability), timeout, malformed — because they price differently. Probe rate ≥1/60s baseline, 1/5s during a live delivery window, plus Poisson-distributed unannounced bursts so the schedule is not learnable. Exchange-funded from the take.

### 5.3 Benchmark sampling against grade floors

Weekly scheduled dCI battery plus ~2 unannounced runs/week, under Inspect/OpenBench with fixed configuration and no manual adjustment between runs. Scoring is **peer-relative, not absolute**: a seller is flagged only when it is a statistical outlier against its peers *on the same model*. OpenRouter's Exacto uses exactly this test, and the reason is important — a peer-relative test survives model-wide capability drift, whereas an absolute threshold flags the entire population the moment a shared upstream changes. Absolute floors govern **grade membership**; peer-relative outlier tests govern **sanctions**.

### 5.4 TEE attestation, and its critical limitation

Where the seller supports confidential computing, delivery carries cryptographic proof: an **Intel TDX quote** for the CPU VM plus an **NVIDIA H100 CC-mode attestation report** for the GPU, SPDM-authenticated, combined into one report containing hashes of the loaded model code, CUDA kernel binaries and GPU firmware, bound to a fresh enclave key — with **every response signed** over a hash of (request, response). Throughput overhead shrinks with scale — **6.85% on Llama-3.1-8B, 4.58% on Phi-3-14B, −0.13% on Llama-3.1-70B** — because the bottleneck is CPU↔GPU PCIe transfer through encrypted bounce buffers, not GPU compute. The real cost is TTFT: **+18–19%** on smaller models.

**The limitation is structural and it drives the whole architecture.** TEE attestation proves *which binary and which weights digest executed inside the enclave*. **It does not prove that digest corresponds to "gpt-5.6."** That binding requires the model owner to publish a signed weights digest. Open-weight models do this trivially (a HuggingFace repo revision SHA). **Closed-weight frontier labs do not publish weight digests and have no commercial incentive to.**

Therefore: **two tracks, permanently.**

| Track | Applies to | Verification | Sanction basis |
|---|---|---|---|
| **Attested** | Open-weight grades (G3, G4, and G2 where the seller runs open weights) | TEE quote + signed weights digest + per-response signature | Cryptographic proof; failure is dispositive |
| **Surveilled** | Closed-weight frontier (G1, most G2) | KBF + MET + peer-relative benchmark + performance probes | Statistical; sanctions are delisting and deranking, never "proof" |

A grade's contract terms name which track applies. Selling a surveilled endpoint as attested is itself a delistable offence.

**zkML is not a settlement layer.** zkLLM proves a 13B inference in **under 15 minutes** with a **<200 kB** proof — ~10³–10⁴× real-time. Per-request settlement is out of the question. Its one use is **sampled forensics** on disputed volume, at a rate set so expected penalty exceeds expected gain from cheating.

**Watermarking is not an option.** SynthID-Text works, but it proves *a watermarked generator*, not *which model at what quantization*; it requires the cooperation of the party being audited; and it is distribution-modifying by construction, so Model Equality Testing flags a watermarked endpoint as altered. Watermarking and equality testing are in direct tension. Provenance tool, not a delivery-verification tool.

### 5.5 From measurement to public rating

Every enrolled endpoint carries a published record, updated continuously and retained five years:

`GRADE STATE` (Qualified / Provisional / Deranked / Suspended) · `dCI` and held-out delta · Endpoint Accuracy Index · p50/p95 output speed and TTFT · 30-day availability · tool-call validity · **identity sweep result and date** · attestation track · **imbalance events in the last 90 days and their settled value** · reference-tokenizer drift.

**Qualified** endpoints deliver at par. **Provisional** (insufficient data, or <30 days enrolled) deliver only on explicit buyer opt-in. **Deranked** endpoints receive no new allocations and existing contracts auto-route to the next qualifying seller — Arbinet's cascade, the mechanism that made a quality-graded exchange operable rather than merely honest.

**Cost allocation follows WTI:** routine surveillance is exchange-funded from the take; **challenge audits are paid by the requesting party** and refunded in full by a seller that fails. The NYMEX inspection convention prevents both frivolous challenges and socialised verification cost.

---

## 6. Imbalance settlement

Nord Pool's design is the most transferable mechanism in the entire research file, and it is one sentence long: **failure to deliver has an automatic financial consequence at a published imbalance price, rather than a lawsuit.** That single choice is what makes a non-storable good tradeable without litigation. It is also the exact thing bandwidth lacked — RateXchange disclosed that **as many as nine out of ten transactions failed**, each one resolved bilaterally, against fulfilment cycles of 60–90 days on a one-month contract.

### 6.1 Measuring the shortfall

Per ratable interval *t*, for each contract:

- `Q_sched(t)` = contract dTPM × interval minutes.
- `Q_req(t)` = normalized tokens the buyer actually requested (capped at `Q_sched`).
- `Q_del(t)` = normalized tokens delivered **at contract grade or better, in the contract region and data class**.
- **Traffic shortfall** `S_traffic(t) = max(0, min(Q_sched, Q_req) − Q_del)`.
- **Availability shortfall.** The seller sells availability, not output, so buyer under-draw is never seller shortfall — but idleness cannot be a hiding place. When `Q_req(t) < 0.05 × Q_sched(t)`, the venue's synthetic probe governs: a probe failure or a floor breach in the interval sets `S_avail(t) = Q_sched(t) − Q_del(t)`.
- `S(t) = max(S_traffic, S_avail)`.

**Grade failure** is a separate trigger: delivery that is complete but below floor moves the interval's whole delivered quantity into the grade-failure branch below.

### 6.2 The imbalance price

For interval *t*, let `P_spot(t)` be the H-window T&E Index for the contract's (G, R, D), and `P_k` the contract price.

```
A(t)   = max( α · P_spot(t) , A_floor )            imbalance adder
IP(t)  = max( 0 , P_spot(t) − P_k ) + A(t)         $ per M dTok
Pay(t) = S(t) / 10^6 · IP(t)                       seller → buyer
```

Launch parameters: **α = 0.15**, **A_floor = $0.25/M dTok**, reviewed quarterly by the Grade Committee and published 30 days before any change.

Both terms are necessary. The first makes the buyer whole for **replacement cost**. The second is why the mechanism works at all: **without an adder, a seller facing collapsed spot defaults for free.** In a market where price per unit of capability falls monotonically forever, spot below contract is the *normal* case, so a pure replacement-cost remedy leaves non-delivery costless in most states of the world. This is the Nordic two-price logic, and α is the parameter most likely to be wrong at launch.

**Grade failure** settles at `(D_G→G′ + A(t))` per M dTok on the delivered quantity, where `D_G→G′` is the daily-published spread between the contracted and delivered grade indices. This is ICE Coffee "C" — a par grade with an explicit differential table for named substitutes — the mechanism the SIT proposal is missing entirely. **Data-class failure** settles the same way against the published class differential (indicative D3–D2 ≈ 10%, from provider residency uplifts) **plus immediate suspension**, because a D3 breach is a regulatory event for the buyer, not a commercial one.

### 6.3 Flow

5-minute computation → hourly imbalance statement visible to both parties → daily netting across all contracts between the pair → one settlement instruction through the licensed processor. No notice, no cure period, no arbitration, no relationship damage. Seller liability accrues against posted collateral in real time; 85% utilisation auto-suspends new sell-side open interest.

---

## 7. The venue delivery guarantee

Two precedents, both unilateral, neither of which asked the issuer for permission.

**StubHub's FanProtect** — delivery guaranteed by the venue, refunds for late or invalid tickets — converted resale from unregulated street sales into a managed market on a ~25% combined take. **Arbinet's credit intermediation** went further: it **paid sellers before collecting from buyers**, with **~88% of trading revenue credit-covered** by third-party facilities (GMAC Commercial Finance and Silicon Valley Bank at 43%) plus netting, prepayments and cash collateral, and a **"CreditWatch" system re-checking every member's credit line every four hours.**

**T&E Delivery Assurance.**

| | |
|---|---|
| **Guaranteed** | The buyer receives the Section 6 imbalance amount in full within **2 business days** of the window settlement statement, whether or not the seller pays |
| **Also guaranteed** | Full refund plus the adder where a delivered endpoint is found by two concurring methods to have served a different model than contracted, retroactive to the last clean identity sweep |
| **Not guaranteed** | Buyer-side 429s from the buyer's own upstream tier · buyer traffic outside the mix band or reasoning cap · consented region substitution · force majeure at the underlying provider, which settles at replacement cost with **no adder** |
| **Caps** | 100% of contract notional per contract · **the lesser of $250,000 or 15% of the published Fund balance, per buyer per calendar month** · the published Fund balance in aggregate |
| **Funded by** | (a) **40 bps of notional on both sides of every trade**, diverted to the Fund; (b) seller performance collateral (10% of open sell-side notional, min $5,000); (c) a third-party credit facility sized to the aggregate open notional of the top three sellers |
| **Recovery waterfall** | Seller collateral → setoff against the seller's unpaid settlement receivables → 60-day cure with interest at the imbalance adder rate → delisting with publication → assignment of the claim |
| **Credit surveillance** | **Clear Watch** — collateral adequacy and credit-line utilisation re-tested **every four hours**, exactly as Arbinet did it |

**Why the per-buyer cap is expressed as a percentage and not a flat number.** A flat $250,000 cap against an aggregate cap of "the published Fund balance" is incoherent while the Fund is small: from Layer 2 GA (**M19**) until roughly **M30** the entire Fund is smaller than one buyer's monthly cap — $174,944 at M28 on base-case volumes — so a single buyer could exhaust the aggregate cap and the second claimant that month would receive nothing, with no rule on the page telling them so. Binding the per-buyer cap to **15% of the published Fund balance** makes the guarantee proportionate by construction and keeps at least six concurrent claimants inside cover at any Fund size. The $250,000 limb only starts to bind once the Fund exceeds ~$1.67M, around **M41** on base-case volumes; before that, the 15% limb is the operative one.

**Disclosure obligation while the Fund is small.** Until the published Fund balance exceeds **$2,000,000** (base case: ~**M42**), the venue **must publish the current Fund balance and the resulting per-buyer monthly cap prominently** — on the guarantee page, in the rulebook, and in the pre-trade disclosure a buyer sees before its first cleared lot — and **may not market the guarantee as uncapped, unlimited, or "full" cover** in any channel. The marketing-constraints policy names this explicitly. A guarantee whose real cap is a hundredth of its advertised one is a misrepresentation claim, and on a venue with a listed contract settling nearby it is a worse one than that.

**The Fund is T&E's own capital and retained fee revenue, held as a loss reserve in T&E's own name.** It is emphatically *not* buyer funds held pending delivery — that is escrow, and escrow is money transmission regardless of what the contract calls it. Trade cash moves buyer to seller at execution through the licensed processor; the Fund pays from the venue's balance sheet and subrogates to the buyer's claim.

This is the one thing a fraud relay structurally cannot copy. A compliant venue never beats a relay on price and must never try. It sells enforceable recourse, auditable provenance and legal defensibility — three goods that require an identity, a balance sheet and a jurisdiction.

---

## 8. The T&E Index

### 8.1 Decompose, or die the way BIFFEX died

**BIFFEX was written on a composite freight index and was delisted around 2002, while route-specific FFAs thrived** — dry FFA volumes reached 2,524,271 lots in 2021. The reason is the only one that matters: a composite is a poor hedge for any individual exposure, so nobody with a real position uses it, and a contract nobody with a real position uses has no hedging demand to convert into liquidity. Appendix C makes the same point about representativeness. Silicon Data's **SDLLMTK** repeats the error in this asset class: an *expenditure-weighted cost-of-consumption* index that **falls when usage merely shifts to cheaper models even if every list price is flat**, and explicitly not independently reproducible. A macro indicator. **Do not settle to it.**

**A single "AI compute index" will fail exactly as a composite freight index failed.** T&E publishes a *family*, decomposed to the level at which people actually carry exposure: `TE.<G>.<R>.<D>.<W>`.

**Launch family — nine points, deliberately.** `G2`/`G3` × `USE`/`EUW` × `D2` × `M` (4) · `G4` × `USE` × `D2` × `M` · `G2`/`G3` × `USE` × `D2` × `D` (2) · `G3` × `TRC` × `D2` × `M` · `G2` × `USE` × `D3` × `M`. Everything else — G1, D0/D1, all nodes, W and Q — is published as an **assessed differential to the nearest index point**, labelled an assessment and not an index, until it independently meets the threshold below. Ornn's posture is the model: transaction-based, *"not scraped offers, not surveys, not estimates,"* with published filters and aggregation steps making it reproducible and auditable.

### 8.2 Hierarchy of data inputs (IOSCO P8)

| Rank | Input | Treatment |
|---|---|---|
| 1a | **Concluded arm's-length transactions on the T&E venue** | Volume-weighted, full weight |
| 1b | **Concluded arm's-length transactions brokered by the T&E Desk** — bilateral, provider-consented, both sides countersigned, full contract terms held by the administrator | Volume-weighted, **full weight** |
| 2 | **Reported off-venue transactions**, confirmed by **both** counterparties with contract terms disclosed to the administrator | Volume-weighted, 0.75 weight, contributor-capped |
| 3 | **Related-market transactions** — adjacent grade, region or class — converted at the published differential | 0.5 weight, flagged |
| 4 | **Firm, executable bids and offers** resting at the assessment close | Mid, 0.25 weight, flagged |
| 5 | **Expert judgment** by the assessment panel under documented, published rules | Flagged, reasoned, minuted |

**Rank 1b is the bootstrap, and it is the reason this index can exist before the venue does.** A deal the Desk brokers — a stranded commitment restructured or reassigned with the provider's written consent, at a price two unrelated parties agreed — is a **concluded transaction entered into at arm's length in the physical market.** IOSCO Principle 8 ranks concluded transactions at the top of the hierarchy and says nothing that requires them to have occurred on a venue; what it requires is that they be real, arm's-length, and evidenced. A brokered deal is all three, and the administrator holds *more* about it than it would about a venue print — both signatures, the provider's consent instrument, the grade, the window and the terms. It therefore takes full weight, subject to the same contributor and pair caps in §8.3 and to one additional condition: **T&E must be broker and never principal on the transaction** (§8.4), or the print is a related-party transaction and is excluded outright.

The distinction that keeps 1b honest: **an internal reallocation is not a print.** Moving surplus commitment between a single customer's own business units is real Desk revenue and produces no arm's-length price, because there are not two parties. Only category-(c) transfers — provider-consented reassignment between unrelated counterparties, per `01-strategy-teardown.md` Part 9, Tension 1 — enter the hierarchy at all.

Weights are the maximum admissible; a lower rank is used **only** after the rank above fails its threshold. T&E Register consumption telemetry enters as a **volume weight only, never as a price input** — telemetry tells you how much was consumed, not what it cleared at, and confusing those two is precisely the SDLLMTK error.

### 8.3 Data sufficiency and flagging (IOSCO P7)

An index point is published **unflagged** only if the assessment window contains **≥5 arm's-length transactions from ≥3 unrelated counterparty pairs**, with **no single contributor >30%** of assessed volume and **no single pair >40%**. IOSCO's PRA principles put the danger zone at fewer than roughly five transactions per window, which becomes judgment-driven and manipulable; five is a floor, not a target. Below threshold, the point is published **flagged** with its hierarchy rank and the reason code. **Three consecutive flagged days suspend the point**; twenty business days suspended de-lists it and the corresponding contract series terminates by cash settlement at the last unflagged print.

**How the threshold is actually reached — the bootstrap, stated plainly.** The venue is not the route to the first five prints; the Desk is. Five prints from three unrelated counterparty pairs is **five closed brokered deals across three distinct pairings**, which needs no order book, no matching engine, no financial settlement and no provider policy change — it needs provider consent **one deal at a time**, which is a commercial conversation with the account team that owns the renewal (`../diger/01-V3-the-flywheel.md` §3). Two operational consequences follow and both are non-obvious. **First, deal selection is index selection:** five deals with the same two counterparties clear the count and fail the pair test, so the desk must deliberately spread across counterparties even where that is the harder deal to close. **Second, the pipeline is the index roadmap** — the launch family in §8.1 should be published in the order the desk can actually print it, not in the order that looks tidiest. Every closed deal is instrumented for this from deal one; the eight-week bar in `14-yc-roadmap.md` §0 makes print number one a hard fact.

The honest consequence: **at launch the T&E Index is an assessment, and must be labelled one.** Calling a five-print assessment a transaction index is how a benchmark loses its authorisation, and the CFTC has already put the industry on notice about *"published compute price series constructed from posted rates that compute capacity providers themselves administer."*

### 8.4 Governance

The Baltic Exchange model, adopted deliberately: a daily panel of ~42 shipbrokers who are **participants in the physical market but not counterparties to the derivative**, an **administrator separate from the traders**, and revenue from **data subscriptions and licensing rather than transaction flow**. That separation is why the Baltic survived 280 years while the exchanges built on it changed hands repeatedly.

- **T&E Benchmark Administration** is a separate entity with its own accounts, its own staff and its own systems from the trading venue. No shared personnel.
- **T&E does not trade on its own venue.** No principal positions, no market-making, no buybacks, no yield. This is also the Howey defence: the weakest prong is "efforts of others," and it is lost by acting entrepreneurially on price.
- **Oversight function** with a genuine challenge mandate and a majority of members independent of both the venue and the contributor panel; minutes retained.
- **Employee trading prohibition** and index **"lock-downs"** — both are explicit Appendix C requirements for third-party index providers.
- **Contributor code of conduct**: submission standards, record retention, an internal challenge process, a named accountable submitter per contributor, and mandatory disclosure of positions that would benefit from a submission.
- **Cessation and transition policy (P13)** published before the first print, naming the fallback for every listed contract.
- **Five-year audit trail (P18)** of every input, weight, adjustment, judgment and its author. **Independent audit (P17)** annually.
- **Periodic review (P10)** quarterly against the population rules in Section 2.2.

#### 8.4.1 Separation of venue and benchmark — a structural requirement with a build-by date

**The conflict, named before anyone else names it.** T&E intends to operate a venue *and* publish the index that prices what trades on it. That is precisely the conflict both governing rulebooks single out, and it is the one that becomes more expensive the longer it runs unaddressed. This is Tension 5 in `01-strategy-teardown.md` Part 9; the resolution is in `13-resolving-the-open-tensions.md`.

- **CFTC Appendix C to Part 38** requires a listing venue to verify that a third-party index provider *"utilizes business practices that minimize the opportunity or incentive to manipulate the cash-settlement price series,"* naming *"lock-downs, prohibitions against derivatives trading by employees"* as the examples, and expects an **information-sharing agreement** between the listing venue and the index provider.
- **IOSCO Principle 3** requires conflicts of interest to be identified, disclosed, managed, mitigated **or avoided** — the last verb is the one that matters here, because some conflicts cannot be managed into acceptability. **Principle 5** requires an oversight function able to *"review and provide challenge on all aspects of the Benchmark determination process."*
- **The Baltic model is the proof it can be done:** the panel are participants in the physical market but **not counterparties to the derivative**, and the administrator is separate from the traders. That separation is the reason the benchmark outlived every venue built on top of it.

**Five requirements. Each is a document or an entity, not a system, which is why the cost of doing them early is close to zero.**

1. **A separate legal entity for the index, in place from the first publication.** Not a division, not a Chinese wall inside one company — **T&E Benchmark Administration** as a subsidiary with its own accounts, its own staff, its own systems and its own independent chair. Incorporation precedes the first published print; there is no interim arrangement.
2. **An oversight committee with genuine challenge authority**, which means two specific things beyond the general P5 mandate: **at least one member with no economic interest in venue volume** — not an employee, not an equity holder, not compensated on flow — and a **documented right to reject a methodology change**, exercised in writing, minuted, with the rejection recorded whether or not management agrees.
3. **Documented information barriers between venue operations and index determination**, and documented means testable: named roles on each side, access-control lists enforced in the systems themselves, a written escalation path for a crossing, and a logged annual test of the barrier with findings retained.
4. **A written employee-trading prohibition** covering compute derivatives and **any instrument that settles against the T&E Index**, binding on both entities, signed on joining, and reaffirmed annually. Adopt it voluntarily — it costs a policy document and it is the cheapest credibility asset available before anything is filed with any regulator.
5. **An information-sharing agreement with any listing venue**, in the shape Appendix C contemplates, executed before a contract settles against a T&E reference rather than during the review that asks for it.

**The strong version, for when a listed contract is actually in prospect:** put the index into a governance structure T&E does not wholly control — an independent administrator, or a contributor-governed committee. That converts the index from a company asset into market infrastructure, and market infrastructure is the thing nobody can route around.

**Build-by date: before Layer 3 publishes anything — not when a regulator asks.** Retrofitting governance onto a benchmark already in use is expensive, visible, and reads as remediation; and the party who notices first is a counterparty deciding whether to settle against your print. The month-one artefacts (entity separation plan, oversight committee charter, information-barrier policy, employee-trading prohibition) are scheduled in `09-operating-plan.md`.

### 8.5 Reporting

Every daily publication carries the **Pricing / Mix / Composition** attribution decomposition — how much of the move came from underlying price changes, from usage shifting between models of different cost, and from models entering or leaving the basket. Silicon Data's one genuinely reusable contribution, and it turns an index print into an explanation.

Revisions: an index point may be revised **once**, within 48 hours, only for a data error, with the reason published. **No revision after a contract has settled against it, ever** — the settlement uses the print as it stood.

---

## 9. Market microstructure

**The governing sentence is Corkish, Holland & Vila (Bank of England WP 70, 1997): "Liquidity is a consequence rather than a cause of contract success."** Every microstructure decision below follows from taking that literally. What compounds is hedging demand; liquidity follows it. A venue that launches a matching engine and then goes looking for flow has asserted a causal arrow that a century of evidence says runs the other way — and the base rate is unforgiving: **64% of financial futures contracts launched 1975–1982 failed.**

### 9.1 The sequence

| Phase | Mechanism | Gate to the next phase |
|---|---|---|
| **1 · months 12–24** | **RFQ**, disclosed, bilateral quotes, **mandatory post-trade print to the administrator within 15 minutes** | ≥5 prints/day on ≥2 index points for 30 consecutive sessions |
| **2 · months 18–36** | **Daily periodic call auction**, uniform clearing price per index point. Order submission continuous; gate closure **14:00 UTC**, results **14:15 UTC** | An index point clears ≥5 trades on ≥80% of sessions for 60 consecutive sessions |
| **3 · months 30+** | **Continuous limit order book**, per qualifying index point only. Auction retained as the daily settlement event | — |

**Rejected: launching with a CLOB.** SF Compute runs one successfully, but on a homogeneous SKU (`ams-1-h100`) with one clearing dimension and an asset that is already fungible. A CLOB on a nine-point family in year one publishes an empty book at every point — worse than no quote, because a wide two-sided quote is negative information, and the Bank of England paper identifies a threshold below which tightening spreads buys no volume at all.

**Rejected: RFQ with no print obligation.** That is the status quo the CFTC named in the Federal Register — *"price formation primarily occurs in opaque bilateral transactions."* Reproducing it forfeits the only thing the venue is for.

**Why a periodic auction is the right middle phase.** It concentrates liquidity in time instead of spreading it thin across a session — the correct answer at a handful of trades a day. **Arbinet matched every four hours** at 320 members and 8 billion minutes, not continuously. Nord Pool's day-ahead is **one uniform-price implicit auction** (gate closure 12:00 CET, results ~12:45) on a 1,150 TWh market; continuous intraday arrived six years after founding. EPİAŞ: balancing 2006 → day-ahead 2009/2011 → intraday 2015 → futures 2021. **Physical spot first, derivatives six years later, never the reverse.**

### 9.2 Orders and ticks

At launch: **limit, all-or-none, minimum-quantity, good-till-cancel, and auction-only market orders.** Ticks per Section 3, reviewed quarterly against 0.1–0.5% of the prevailing index level.

**Rejected at launch: hidden and iceberg orders.** In a thin book, hidden size removes information without adding usable depth, and it materially complicates every manipulation case the venue would later have to make. Add them when a point reaches phase 3.

### 9.3 Anti-manipulation surveillance

The exposure is specific and dated. **Spot markets in physical commodities are not CFTC-licensed, but CEA §6(c)(1) / Rule 180.1 reaches conduct "in connection with" a futures contract.** The moment CME or ICE lists a contract settling against the T&E Index — CME has announced that Silicon Data H100 and B200 Rental Index Futures will list on NYMEX on **5 October 2026**, **pending regulatory review** — manipulating the T&E Index becomes manipulation in connection with a listed future. **Build the surveillance before you need it, not after the first inquiry.**

| Behaviour | Detection rule |
|---|---|
| **Banging the close / marking the settlement** | Flag any participant exceeding **25% of executed volume in the final auction session** of a settlement period, or whose final-session trades move the clearing price **>3 ticks** in the direction favouring their existing position |
| **Wash and self-trading** | Automated self-match prevention at account **and beneficial-owner** level; post-trade clustering across related accounts |
| **Spoofing / layering** | Order-to-trade ratio thresholds; cancel-within-N-ms clustering; asymmetric depth placement ahead of an auction |
| **Contributor manipulation** | Submission outliers vs the contributor's own executed prints; position disclosure cross-check |
| **Grade manipulation** — unique to this asset | A seller degrading grade during an assessment window to move the index. Detectable **only because grade surveillance and trade surveillance are independent datasets that get joined.** No other venue in this market can run this test |

Full order-lifecycle audit trail, five-year retention, aligned with IOSCO P18. Position accountability and spot-window limits per Section 3.

---

## 10. Scored against the ten gates

Deborah Black's base rate — **64% of contracts launched 1975–1982 failed**, 16 of 25 gone by 1985 — is the prior. A zero on gates 1–5 is fatal alone; bandwidth-2001 scored zero on five.

| # | Gate | Score | Honest reading |
|---|---|---|---|
| 1 | **Fungibility** | **2** | Grade band + dTok normalization is the crude-oil solution executed rather than gestured at. **Residual:** the multipliers (0.1× cache read, R_out, 2× long context) come from provider rate cards, so the unit of account depends on parties who are not members. If a provider re-prices cache reads, the unit moves. Freezing per series mitigates; it does not eliminate |
| 2 | **Delivery inside the tenor** | **2** | The strongest gate here. Delivery is instantaneous, the window *is* the tenor, imbalance resolves in 5 minutes. Precisely the gate on which bandwidth scored zero — 60–90 day fulfilment against a one-month contract, nine of ten transactions failing |
| 3 | **Two-sided hedging demand** | **2** | Sonnet 5 +50% on 1 Sept, DeepSeek guided to 2–3×, H100 1-year +56% in five months, CoreWeave +25%. **Caveat:** Working requires *flow* hedging demand for a non-storable. Every seat-priced AI product company is that party; it is not yet proven **in size**, and proving it is a launch precondition, not a marketing claim |
| 4 | **Deliverable supply** | **1** | Legally transferable float is $0.5–1.5B; Appendix C excludes supply *"committed for long-term agreements,"* which is what every reserved-throughput product is. **This document makes it worse:** each step up the data-class ladder shrinks supply at the binding gate. D2 launches because D3 has almost no float. Large and dated from 2027 as Rubin strands contracted Hopper fleets |
| 5 | **Competitive cash market** | **1** (G3/G4: **2** · G1: **0**) | The most useful finding here: **this gate scores per grade, not per family.** ~88% of enterprise spend sits with three vendors, so the frontier independent-family count is three, not five, and G1 fails its own population rule. G3/G4, where open-weight hosting fragments the sell side, pass comfortably. **Therefore G1 does not launch** |
| 6 | **Transaction-anchored price series** | **1 → 2** | Methodology is IOSCO-compliant by construction, but nine points on five prints each is an **assessment**, not a transaction index, and §8.3 requires it labelled as one. A 2 only after the threshold is met without escalation for a sustained period |
| 7 | **Better than the cross-hedge** | **UNSCORED** | Not scored, and deliberately so: a gate whose defence has not yet been demonstrated cannot carry a score. No substitute exists today; from the CME listing (announced for 5 October, pending regulatory review) a crude one does. Silber's canonical failure (commercial paper futures, killed by T-bill cross-hedging) is the warning. The defence — token price embeds model-efficiency gains, the largest term and wholly absent from a GPU-rental index — **must be demonstrated empirically before this gate is claimed** |
| 8 | **Speculator economics** | **1** | Gray (1966): speculators come where fluctuations are supply-side — chip generations, build-out, exactly this. Petzel (2001): they need a correlated liquid neighbour for spreads, which CME/ICE supply from the announced October listing (pending regulatory review). Not a 2: no market-maker regime, no clearing, no margin |
| 9 | **Seller-side incentive alignment** | **1** | Improved by design, not argument: nothing transfers, no credit or key moves, the provider keeps the billing relationship under BYOK, and physical settlement *increases* metered provider revenue. IPv4 supplies the revenue argument — **RIPE's 24-month hold and no needs test absorbed +6.8M addresses in 2025 while LACNIC's leasing ban produced its steepest-ever outflow.** Still a 1: no provider has said yes |
| 10 | **Institutional readiness** | **2** | Stripe Connect as licensed party, Baltic-model administrator separation, Appendix C lock-downs, a CFTC comment on record by 20 October. **Deduction:** no benchmark-administrator authorisation anywhere — the Baltic is FCA-authorised, T&E is not — and the EU BMR Annex II path is unbudgeted |

**Aggregate 13 of 18 — gate 7 is excluded from both the numerator and the denominator until it is demonstrated — with no fatal zero at the family level and one at the grade level.** The design fails nowhere it is not supposed to, and is weakest exactly where the calendar says: deliverable supply is small until the 2027 Hopper stranding, and price formation is an assessment until the venue has prints. Both are cured by operating and by nothing else.

**Three things would falsify this specification. Watch them quarterly.**

1. **The mix band or the reasoning cap proves gameable in production.** They are the two terms defending against counterparty-controlled meters, and neither has run in a live market.
2. **α = 0.15 is wrong.** Too low and non-delivery is rational in a falling market; too high and no seller posts collateral. Re-set it from observed default behaviour, not theory.
3. **The 2027 stranding is renegotiated rather than stranded.** If providers absorb the Hopper overhang through restructuring, gate 4 never improves and the physical venue must be re-underwritten as a services business with an index attached.
