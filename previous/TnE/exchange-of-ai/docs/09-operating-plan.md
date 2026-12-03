# T&E — Operating Plan: Org, Hiring & Runbooks

**Prepared:** 26 August 2026
**Companions:** `01-strategy-teardown.md` (why the four layers), `05-prd.md` (what gets built), `06-business-model-and-financials.md` (headcount and cost — every number here traces to it), `04-market-and-contract-specification.md` (the contract the runbooks operate on).
**Model horizon:** M1 = September 2026. All month references are model months.

## How to read this

The financial model already fixes the headcount curve: **2 founders at M1, 11 heads at M12, 37 at M24, 65 at M36, 86 at M48**, at $15.3M of people cost over 48 months. This document says *who those people are, in what order, and what they do on a Tuesday.*

Compensation bands are marked **[EST]** wherever I could not source them. Istanbul bands are fully loaded USD/year including employer SGK, severance accrual and the 13th-month convention where it applies; SF bands are cash base only, excluding equity. The model's implied average fully-loaded cost per head is **~$60k at M13 and ~$126k at M48** — the rise is seniority mix plus TRY repricing, and the bands below are consistent with it. Founders are modelled at **$2,500/month each** until the seed. That is not a typo and it is not a flex; it is what makes a nine-month unmonetised measurement phase survivable.

---

## 1. Org design, months 0–30

### 1.1 The honest version of months 0–9

There is no org in months 0–9. There are two founders and, by month 4, two engineers — **4 heads at M4, 6 at M7, 9 at M10**. Everything not on that list is founder work: sales, the CFTC comment letter, counsel management in two jurisdictions, provider outreach, the Stripe risk conversation, the marketing-constraints policy, hiring, and the first ten design-partner interviews.

That is a feature of the plan. Layer 0 is legally trivial — no credits touched, no money held, no provider permission required — so the only things that can kill it in months 0–9 are building the wrong thing and running out of cash. Both are founder failure modes and neither is fixed by hiring.

Two things must not be delegated in this window, ever:

1. **The design-partner conversations.** The question is not "would you buy cheap tokens." It is *"how much AI commitment do you hold, when does it expire, and can you tell me today how much you'll strand?"* Nobody can answer. A founder has to hear that silence thirty times to build the right product.
2. **The CFTC comment letter (due 20 October 2026).** It is free, permanent, public positioning as infrastructure rather than as a target, and it is the single differentiator on the YC application. Counsel reviews it; the founder writes it.

**Month-one governance artefacts — four documents, and they are month-one precisely because they are almost free now and expensive later.** They are numbered **GOV1–GOV4**, not G1–G4: `04-market-and-contract-specification.md` §2.2 already uses **G1–G4** for the four *capability grades*, and one document cannot carry two meanings for the same token. T&E intends to operate a venue *and* publish the index that prices what trades on it. That is the conflict CFTC Appendix C and IOSCO Principles 3 and 5 both single out (Tension 5 in `01-strategy-teardown.md`; requirements in `04-market-and-contract-specification.md` §8.4.1). Retrofitting governance onto a benchmark already in use is expensive, visible, and reads as remediation — so it gets written while the company is two people and nothing is at stake.

| # | Artefact | Owner | Done by | What it must contain |
|---|---|---|---|---|
| **GOV1** | **Index entity separation plan** | Founder + US counsel | **M1** | The incorporation path for **T&E Benchmark Administration** as a separate legal entity — not a division — with its own accounts, staff, systems and an independent chair, together with the trigger that fires the incorporation: **the first published index point, whichever month that falls in.** A dated plan in month one, an entity before the first **published index point**. **Not before the first print** — under `../diger/01-V3-the-flywheel.md` §6 the first brokered trade closes in week 8, years before anything is published, and no entity is required to broker a deal. |
| **GOV2** | **Oversight committee charter** | Founder + US counsel | **M1** | Composition — **a majority independent of both the venue and the contributor panel** is the requirement doc 04 sets (`04-market-and-contract-specification.md` §8.4 bullet 3); the specific buy-side / sell-side / independent-chair split is this document's own choice of how to satisfy it, not a doc 04 requirement, and the two provisions that make it real rather than decorative: **at least one member with no economic interest in venue volume**, and a **documented right to reject a methodology change**, exercised in writing and minuted whether or not management agrees. |
| **GOV3** | **Information-barrier policy** | Founder, then Risk & Compliance lead (M13) | **M1**, tested annually from the first print | Named roles on each side of the barrier, access-control lists enforced in the systems rather than by convention, a written escalation path for a crossing, and a logged annual test with findings retained. Documented means testable. |
| **GOV4** | **Employee-trading prohibition** | Founder | **M1**, signed on joining thereafter | Covers compute derivatives and **any instrument settling against the T&E Index**, binding on both entities, reaffirmed annually. CFTC Appendix C names *"lock-downs, prohibitions against derivatives trading by employees"* explicitly. It costs a policy document and it is the cheapest credibility asset available before anything is filed with any regulator. |

These sit alongside the marketing-constraints policy (§8 principle 5) as the four one-page documents that a month-one company can write and a month-thirty company cannot write cheaply. **Add GOV1–GOV4 to the M1 milestone; the information-sharing agreement with any listing venue follows later, before a contract settles against a T&E reference rather than during the review that asks for it.**

### 1.2 Three phases

| Phase | Months | Headcount (model) | The company is | Functions that exist | Functions that do not |
|---|---|---|---|---|---|
| **A — Measure** | M1–M9 | 2 → 8 | A FinOps product company with a policy agenda **that is already brokering** | Engineering (connectors, normalisation), founder-sales, **founder-desk (from M0)**, founder-legal | Compliance, finance, marketing, BD, market ops, index |
| **B — Recover** | M10–M18 | 9 → 24 | A software company with a reclamation desk attached | + Desk **as a hired function** (it existed as founder work from M0), Sales/CS, Data/Index, Risk & Compliance (1 head from M13), G&A (1 head from M13), Provider BD | Market ops, index oversight, security engineering |
| **C — Clear** | M19–M30 | 27 → 51 | A venue with an underwriting book | + Market Operations, Surveillance engineering, Financial systems engineering, Security, Index administration, Head of Compliance | A trading desk of our own (never), a market-making book (never) |

**Founder-desk is a Phase A function, not a Phase B one.** `../diger/01-V3-the-flywheel.md` §3 and §6 put one closed brokered trade inside the first eight weeks, and `14-yc-roadmap.md` §0 Fact 5 makes it a definition-of-done item. **A print does not require software, data or a hire — it requires a phone**, a holder of a stranded commitment, a counterparty who needs the capacity, and the provider's written consent for that one deal. What arrives at M7 is the *hired* desk (see hire #3), not the activity. Confusing the two is how the first print slips from week 8 to month ten.

The phase boundaries are not calendar dates, they are **gates**:

- **A → B** requires: 3 design partners live and reporting a stranding number, the comment letter filed and public, and a Layer 1 play executed end to end at least once. **That last item splits, and the split is the point.** The **print** — a closed brokered trade — requires only a counterparty pair and provider consent, and is expected inside the first eight weeks. The **collectable success fee** requires a signed, frozen Register baseline, because the fee is charged against a documented counterfactual and there is nothing to charge against without one. **Gate on the print; invoice on the baseline.** A trade closed before a baseline exists is a real print and a real credential — it is simply brokered for no fee, or for a fixed fee agreed up front, and that is an acceptable price for the first one.
- **B → C** requires: ≥10 paying Register customers, ≥$45M spend under management, ≥1 desk engagement closed with documented recovered value, the venue rulebook drafted, and a KYB programme that a bank would recognise. These are the seed-round gates from the financial model, restated as hiring gates, because they are the same gates.

### 1.3 Where the org sits

Istanbul is the engineering, data, desk and market-operations base. That is the plan, not a talking point: $15.3M of people cost over 48 months for a team reaching 86 heads is roughly what 30 US heads cost, and it is why an eighteen-month unmonetised measurement phase is survivable.

Three roles are exceptions, hired wherever the person is: **provider BD** (counterparties are in San Francisco, Seattle and Mountain View), **head of compliance** (the perimeter is American), and **index administration** (the customers are institutions). Budget the founder onto a plane roughly one week in six from M12; the travel share of the model's $4.63M other-opex line is not optional.

---

## 2. Hiring plan, role by role

### 2.1 The sequence

| # | Role | Hire at | Model line | Why that month |
|---|---|---|---|---|
| 1 | Founding engineer — connectors & normalisation | M2 | Engineering | The connector matrix is the product. Nothing else can start. |
| 2 | Founding engineer — platform & forecast | M4 | Engineering | The stranding forecast must be calibrated before anyone is shown a number. |
| 3 | Desk lead (reclamation) | M7 | Desk | First revenue in the model is M7. Layer 1 is the bridge if YC does not land. |
| 4 | Data/index engineer #1 | M8 | Data/Quant/Index | The price panel starts at M10 and publication is M24–M26 — a 14–16 month lead time that cannot be compressed at the end. |
| 5 | Founding AE / solutions seller | M9 | Sales/CS | Founder-sales caps at ~1.3 effective reps; the model steps to 1.3 at M9. |
| 6 | Connector engineers #3–4 | M7, M10 | Engineering | Deals are won or lost on whether the prospect's connector exists. |
| 7 | Desk consultant #2 | M12 | Desk | 0.8 engagements/month/FTE. The pipeline outruns one person by M12. |
| 8 | Engineering lead / staff platform | M13 | Engineering | Team goes 4 → 8 between M13 and M16. Someone must own the schema. |
| 9 | Risk & Compliance lead | M13 | Risk/Compliance/MktOps | The legal line spikes at M17–20 for rulebook, KYB and MTL analysis. |
| 10 | G&A / finance ops #1 | M13 | G&A | 16 heads, two entities, TRY/USD payroll. |
| 11 | **Financial systems engineer #1** | **M13** | Engineering | The ledger must be reconcilable before the first cleared lot at M19. **M13 is where the model adds the engineering head** (Engineering 4→6 across M11–M13, flat at M14). |
| 12 | **Provider BD lead** | M15 | Sales/CS | 9–18 month cycle. M15 lands consent around Layer 2 GA. |
| 13 | **Surveillance / verification engineer** | **M18** | Data/Quant/Index | Panel hits 150 routes at M18; first seller lists M19. **M18 is where Data/Quant increments 2→3 in the model** (M17 does not). |
| 14 | Market operations manager | **M20** | Risk/Compliance/MktOps | Someone must run the listing committee, and it cannot be an engineer. **M20 is the Risk/Compliance/MktOps increment 2→3**; the three heads the model adds at M19 are two engineering and one G&A. |
| 15 | Financial systems engineer #2 | M20 | Engineering | Settlement and guarantee accounting cannot be one person deep. |
| 16 | Security engineer | M22 | Engineering | Post-Type-II control ownership (the report is in hand at M16) and the first real seller-side attack surface. |
| 17 | Index / benchmark administrator | **M25** | Data/Quant/Index | External assurance starts M29; the administrator predates it. **M25 is the Data/Quant increment 4→5**; M23 is a Risk/Compliance head. |
| 18 | **Head of Compliance** | M25–28 | Risk/Compliance/MktOps | The Series A gate. Compliance stops being the founder's job here. |
| 19 | Controller / head of finance | M25 | G&A | A guarantee reserve and a loss provision are audited numbers now. |

### 2.2 The first five

**1 · Founding engineer, connectors & normalisation (M2).** Owns the connector matrix — OpenAI, Anthropic, GCP BigQuery billing export, AWS CUR, Azure Cost Management, LiteLLM, OpenRouter, CSV drop — idempotent versioned ingest, and the normalised usage model that makes a Bedrock line item comparable to an Anthropic admin-API row. *Profile:* data engineer who has integrated hostile third-party billing APIs before — payments reconciliation, ad-platform spend, telecom mediation, cloud cost tooling. Cares about restatement, backfill and pagination. Does not need ML. *Comp [EST]:* Istanbul $45–62k fully loaded / SF $175–215k base. *Too late:* the founder writes throwaway connectors under demo pressure and the schema — the company's actual asset — gets designed by a deadline.

**2 · Founding engineer, platform & forecast (M4).** Owns the stranding forecast, its calibration and confidence intervals, the four output numbers, and the PDF a CFO can take to audit with methodology version and data-completeness printed on it. *Profile:* backend generalist with real statistical literacy — refuses to ship a point estimate without a band, and understands that a forecast the fee is litigated against must be reproducible from a pinned `model_version`. *Comp [EST]:* $48–65k / $185–230k. *Too early:* no data, so they build a simulator. *Too late:* the first ten reports go out uncalibrated, one is badly wrong, and the frozen baseline a 15% success fee rests on becomes indefensible on the first invoice.

**3 · Desk lead, reclamation (M7).** Owns all six Layer 1 plays — internal reallocation, Azure reservation exchange, Vertex GSU scope change, OpenAI Guaranteed Capacity re-pointing, renegotiation support, provider-consented reassignment — plus the frozen-baseline discipline and the invoice. *Profile:* **not a salesperson.** A cloud procurement or FinOps practitioner who has personally sat on the customer side of an EA renegotiation. Must be able to tell a CTO his reservation-exchange window closes in eleven days — and to know, without looking it up, that Microsoft’s exchange-and-refund policy makes savings-plan-supported reservations non-exchangeable from **1 February 2027 — model month M6** — except for one final exchange if purchased before that date, which means every Azure-holding account in the book has a one-time move with a date on it. **Note what M6 implies for this role:** the Azure limb of the desk expires a month *before* this hire starts, so it is founder-desk work in M1–M6 and this hire inherits the other five plays. *Comp [EST]:* $50–68k + 10–20% variable / $155–195k + variable — **and the variable component is split, not single.** *Too early — and read this precisely, because it is about the **fee**, not the **print**:* no Layer 0 data means no documented counterfactual means no collectable success fee, so a *fee-earning* desk hire before M7 has nothing to invoice against. **It does not mean there is no desk.** Founder-desk runs from M0 (§1.2) and the first print is a week-8 item; a print needs a phone and provider consent for one deal, and neither is a hire. What M7 buys is the ability to run engagements *at a fee, in parallel, without the founder* — capacity and collectability, not the activity itself. *Too late:* first revenue is M7 and unrestricted cash bottoms at $141k in M5 — desk revenue is the bridge if YC does not land, and hiring at M12 removes it.

**The desk compensation design, and the failure mode it exists to prevent.** The obvious plan — pay the desk a percentage of gross recovered value — is the wrong one, and it is wrong in a way that does not show up for two years. **Every dollar Layer 1 successfully restructures or reallocates in place is a dollar that never clears on Layer 2.** The desk recovers roughly 55% of stranded exposure bilaterally; the venue only ever sees what the desk could not fix. So a desk paid **purely** on bilateral recoveries has a standing, rational, individually-correct incentive to keep flow off the venue — to work a deal a little longer rather than route it — and **that is precisely how a broker-owned exchange dies.** The desk does not have to be disloyal for this to happen; it only has to be paid the way brokers are normally paid. See Tension 6 in `01-strategy-teardown.md` and `13-resolving-the-open-tensions.md`.

**The rule: split the variable component between recovered value and venue-routed volume, so the desk is indifferent to where a deal clears.** Three design constraints on that split.

1. **Both limbs pay, and pay comparably per dollar of customer value.** If routing a deal to the venue earns the desk consultant meaningfully less than working it bilaterally, the split is decorative and the incentive is unchanged. The point of the second limb is indifference, not a gesture toward it.
2. **The routing rule is non-discretionary, so the split is not a judgement call under commission pressure.** Commitments whose **volume** is the problem go to the desk, which can restructure them. Commitments whose **price** has moved against the holder go to the venue, because the desk cannot fix a bad price — only a hedge can. The `routing_signal` field on `commitment_spread` (doc 05 §2.6) is the machine-readable form of that rule, and it is set before the deal is worked, not after.
3. **Introduce the venue limb before the venue exists.** From Layer 2 alpha (~M20) the second limb is live even while routed volume is near zero, so the desk's comp plan never has to be renegotiated at the exact moment the venue needs its cooperation. Renegotiating a commission plan downward in the quarter you need someone's goodwill is a fight you lose.

**The cost consequence, so it is not discovered in the model.** This raises the blended cost of the Layer 1 revenue line — a variable component that previously attached only to recoveries now also attaches to routed notional — while shrinking the Layer 2 substitution haircut by whatever the split actually recovers. **Model the two together or the second looks like pure cost:** correction **A6** against **A4** in `06-business-model-and-financials.md`. Both are unquantified until the first five desk engagements produce a real close rate on each limb; **the desk lead's plan is written with the split from the M7 offer letter**, not amended into it later.

**4 · Data/index engineer #1 (M8).** Owns the `price_point` history, effective realised price per unit of capability, cross-provider normalisation that survives tokenizer differences, and from M10 the index panel's route selection. *Profile:* quantitative data engineer; commodity or energy market-data background ideal — someone who has maintained a curve. Must understand why a composite index dies the way BIFFEX died and a route-specific one lives. *Comp [EST]:* $55–75k / $200–255k. *Too late:* probing starts M10, publication is ~M26, and **probe data cannot be backfilled.** Every month of delay is a month permanently missing from the series.

**5 · Founding AE / solutions seller (M9).** Owns stranding scans (3.4 per rep per month in the model), scan-to-paid conversion, and the instrumentation of that funnel — the weakest assumption in the entire financial model at 24.5% **[SOFT]**. *Profile:* enterprise seller who runs technical discovery unaided, because the discovery *is* the demo. Turkish market first. *Comp [EST]:* $40–55k base + roughly equal variable / $135–165k + equal variable. *Too early:* they burn the Turkish enterprise list on a product that cannot yet produce a number — there are perhaps sixty companies in Turkey with a meaningful AI commitment and you get one first call at each.

### 2.3 The financial systems engineer — M13, second at M20

SF Compute hires **"financial systems engineers"** alongside kernel engineers. That phrase is the most useful piece of org design in the research base, and copying it is not cargo-culting: it is the recognition that a compute venue is a **fintech with an inference problem**, not an infrastructure company with a billing screen.

**Owns.** The double-entry ledger — append-only journal entries with `SUM(debit) = SUM(credit)` enforced by a deferred constraint trigger at commit rather than in application code; idempotency keys on every posting; the daily three-way reconciliation of ledger ↔ Stripe balance transactions ↔ provider billing observed through Layer 0, where a break over $0.01 opens a Sev-2 and blocks the next settlement run. Imbalance arithmetic, the guarantee provision and its release, and the `CHECK` constraint enforcing `settlement_due_at ≤ trade_at + interval '28 days'`.

**Why this staffing split *is* the thesis.** Everything above Layer 0 is a promise about money moving correctly under adversarial conditions.

- **The guarantee is an underwriting book.** The model provisions 2.02% of notional falling to 0.85%, against a 3.8% → 1.6% failure rate and 55% seller recovery — all **[SOFT]**. Metric 11, *guarantee losses ÷ provision*, kills the company if unwatched. You cannot watch it if the ledger does not tie out, and you cannot distinguish a modelling miss from a reconciliation bug if nobody owns the reconciliation.
- **The compliance perimeter is a schema.** "We never take custody" is a constraint on where funds sit, enforced against Stripe Connect. "No leverage, no margin, no financing" is not a policy sentence either: under CEA §2(c)(2)(D) and *CFTC v. Monex*, credits sitting in T&E's ledger with T&E controlling redemption **is** the fact pattern that converts a spot trade into an illegal off-exchange future. The defence is that no such field exists in the schema, and someone has to be the person who refuses to add it.
- **The index needs a five-year audit trail** (IOSCO P18) and a reconciled transaction record (P7). An index anchored to prints you cannot reconcile is a blog.
- **Escheatment and the e-money question both turn on ledger drafting** — no expiry, no dormancy fees, owner addresses captured, credits drafted as a contractual entitlement to services rather than stored monetary value. Three exposures mitigated by one set of columns.

**Why a normal backend hire fails here.** A good backend engineer models a balance as a column and mutates it. It works for eighteen months. Then a Stripe webhook is redelivered, a settlement run is replayed after a partial failure, an FX conversion crosses inside one journal entry, and a seller's imbalance debit posts twice. Nothing 500s. Nothing pages. The books drift a few hundred dollars a month and the drift surfaces at audit — at which point you cannot prove to an auditor, a counterparty, or yourself whether you were robbed, refunded, or wrong. In a venue that underwrites delivery, "we are not sure what we owe" is the end of the venue. The failure mode is a **slow, silent, compounding misstatement**, and people who have built ledgers know that in their bones while people who have built CRUD apps generally have not.

**Profile.** Has built a ledger, payouts system or reconciliation engine in production — payments, brokerage, lending, exchange, or telco billing. Stripe/Adyen/Modern Treasury/Ramp/Wise/Block, or in Istanbul the digital-payments cohort: İyzico, Papara, Param, Paycell, Craftgate, or a bank's core-banking team. **Ex-Borsa İstanbul or Takasbank settlement engineering is the ideal profile and it exists locally.**

**Interview signal — ask exactly these five.** How do you make a webhook handler idempotent without a distributed lock? Where does FX cross in a double-entry system? What breaks if you allow `UPDATE` on a journal table? How do you reconcile against a source that restates for three days? What is your close process, and what blocks it? Specifics on all five is the hire; "we'd use a transaction" is not.

**Comp [EST].** Istanbul $60–88k fully loaded — a deliberate ~30% premium over a general backend engineer, because the pool is small and the banks pay. SF $215–285k base.

**Too early:** at M8 there is no money movement and they abstract for imagined flows. **Too late — the one to fear:** if the first cleared lots at M19 run on a `balance` column, you discover it somewhere between the first guarantee payout and the first audit, and the remediation is migrating live financial state under regulatory scrutiny. M13 gives six months before the first trade. Do not compress it.

### 2.4 Data & connector engineering — M2, M7, M10, M13, M16 (to 8 heads)

One track because it is one problem: **there is no API for any commitment's terms at any provider**, and every billing surface hides something different. Bedrock Provisioned Throughput bills hourly and never reports utilization; GCP's detailed export is not backfilled before the day it was enabled; Azure uniquely exposes reservation utilization; Anthropic keeps credit balance and expiry console-only. The team's job is to be honest about all of it — every derived number carrying a `data_quality` enum and a completeness percentage — and to ship the cards that convert an `unmeasurable` into an `estimated`.

*Profile:* deliberately unglamorous. Someone who finds a sign error in cache accounting satisfying. The anti-signal is a candidate who wants to work on the exchange. *Comp [EST]:* $42–60k / $170–210k. *Rate:* one connector per engineer per quarter at steady state, sequenced by pipeline and never by tidiness.

**The commercial point most plans miss:** in a FinOps product, **building connectors is customer acquisition.** Deals are won or lost on whether the prospect's billing stack is supported — which is why the model's CAC is flattering at $23.2k in Y3 and becomes $26.1k with 20% of engineering loaded in. Use the loaded number externally. *Too late:* every under-hired quarter is lost deals you never see, because the prospect says "you don't support our stack" and does not call back.

### 2.5 Surveillance / verification engineer — M18

**Owns** the prober, on the cadence in **`04-market-and-contract-specification.md` §2.2 — the single source of truth for probe cadence for the whole package**, implemented by `05-prd.md` §4.2 and priced by the financial model. Cadence is a contract term, not an engineering preference: it defines what "surveilled" means for a listed grade, so it is not set here and not varied here.

| Tier | Signal | Cadence (doc 04 §2.2) |
|---|---|---|
| **T1** | Model identity (KBF) | **daily** per endpoint for capability grades **G1–G2**, **weekly** for **G3–G4**, jittered within the period |
| **T1b** | Model Equality Testing (MET) | **weekly** — the second independent method, because LLMmap/MET agreement is only 74.1% |
| **T2** | Throughput, TTFT, latency percentiles, error class | **rolling 5 minutes**, p50/p75/p90/p95/p99 |
| **T3** | Grade-floor battery (dCI + dCI-HO) | **weekly** scheduled, plus **random unannounced** at a Poisson rate of **~2/week**, so an endpoint cannot detect-and-reroute the audit |
| **T4** | Forensic | on dispute |

**An earlier draft of this section specified identity every 15 minutes and the benchmark battery daily. That schedule costs $6.80–$12.68 per seller-endpoint per day and breaches the $8/day hard cap at the top of its range** (`05-prd.md` §4.2, which carries the arithmetic). **The canonical cadence costs $0.39–$1.04 per endpoint per day steady state** — G1 $1.043 · G2 $0.606 · G3 $0.390 · G4 $0.791 — rising to $1.71/day for G1 including amortised forensics. Also owned: the peer-relative statistical thresholds; the sanction ladder from `watched` to `delisted`; and the published 0–100 rating.

**Why the role exists.** An audit of 17 relay services found **45.83% failed model-identity verification** — a "GPT-5" endpoint routing to GLM-4-9B, a "Gemini-2.5-flash" endpoint scoring 37% against a genuine 83.8%. That is not a bad-actor problem, it is an equilibrium: if buyers cannot verify what served their request, substitution is the seller's dominant strategy. Arbinet's one transferable design lesson is that the **venue** measures quality and matches on quality-then-price. Nobody in this market runs that as an exchange function. It is the product.

*Profile:* ML engineer with an adversarial instinct, statistically careful — the difference between a venue and a witch-hunt is a group-sequential rule with a controlled family-wise error rate, and a false delisting is a lawsuit. Cost-disciplined: hard cap $8 per seller-endpoint per day and ≤0.5% of that seller's trailing-7-day notional, against $911k of probe inference across 48 months. *Comp [EST]:* $58–82k / $205–265k.

*Too early:* at M10 there are no sellers and the prober becomes a benchmark side project; the panel's first 50 routes can run on the data engineer's hands. *Too late:* the panel hits 150 routes at M18 and the first seller lists at M19. A venue that opens without working surveillance has published a price that means nothing, and the first substitution incident is unrecoverable.

### 2.6 Provider BD lead — M15, and it is a different animal from sales

**Owns** the relationships with Microsoft/Azure, AWS, Google Cloud, OpenAI, Anthropic and the neoclouds; the Azure CSP indirect-reseller path (**$1,000 of trailing-12-month CSP revenue** — the cheapest legitimate resale licence in existence, secure it early); provider-consented reassignment terms; and eventually the thing everything is for — a provider that makes commitments transferable.

**Why it is not sales.** A salesperson optimises for a signature this quarter. This role closes a *policy change* at an organisation whose written position today is that transfers are void. The cycle is 9–18 months, the first six meetings produce nothing, and the only argument that has ever worked in an analogous market is the IPv4 one, delivered as revenue rather than as a plea:

> *"Transferability is not a leak in your commitment product. It is the feature that makes customers willing to sign a bigger one. RIPE — 24-month hold, no needs test — absorbed 6.8 million addresses in 2025. LACNIC, which bans leasing, had its steepest-ever outflow. Whichever of you makes commitments transferable first will win the commitment demand."*

And the position to deliver it from is Layer 1: you arrive as **the party that raises their renewal rate**, holding data on how much of their customers' committed spend is about to strand — never as the party reselling their product. That is the whole reason Layer 1 precedes Layer 2.

*Profile:* ex-provider commercial, VP or senior director, who ran a partner programme, co-sell motion or marketplace P&L from *inside* a hyperscaler or large neocloud — and therefore knows which VP owns the decision, what their quota is measured on, and why "we'd like a policy exception" dies in legal unless a revenue owner is already carrying it. Second-best: a telecoms wholesale interconnect commercial lead, structurally the same job. *Comp [EST]:* hire wherever they are; US $180–225k base + $80–140k variable, weighted to milestones (partner status, consent terms signed) rather than revenue, because there is no revenue to weight to for a year.

*Too early:* you walk in with nothing to trade, get categorised as a reseller, and burn the introduction — there is one first meeting per provider. *Too late:* at a 9–18 month cycle, hiring at M24 means consent lands after Layer 2 has had to launch without it. Survivable (physical settlement is provider→buyer under the buyer's own agreement and needs nobody's permission) but it puts the bull case out of reach.

### 2.7 Compliance — when it stops being the founder's job

Twice, and for different reasons.

**M13 — Risk & Compliance lead.** The founder stops doing *execution*. This person owns the KYB programme and its vendor, MASAK AML obligations, sanctions and PEP screening, the venue rulebook draft, the marketing-constraints policy as an enforced control rather than a document, and the SOC 2 evidence trail. They own the machine, not the perimeter. *Profile:* fintech or exchange compliance officer, 4–8 years — the Turkish pool exists because of the Law 6493 payments-licensing wave. *Comp [EST]:* $58–80k / $195–255k. *Too early:* policy nobody reads, and product decisions blocked on hypotheticals. *Too late:* the legal line spikes at M17–20 for the rulebook, KYB and the 50-state MTL analysis; arriving after that spend is arriving after the decisions.

**M25–M28 — Head of Compliance.** The founder stops being *accountable*, and the trigger is structural rather than headcount: it is the month the company starts publishing a benchmark third parties settle against and underwriting delivery from a reserve. The surface becomes CEA §6(c)(1)/Rule 180.1 anti-manipulation, IOSCO benchmark administration, EU BMR and a 50-state MTL analysis — and "the founder reads the statute" stops being a defensible governance answer to a Series A investor, an anchor institution, or a regulator. External index assurance starts at $10.5k/month from M29; this hire predates it by a quarter. *Profile:* ex-regulator, ex-exchange, or ex-benchmark-administrator — someone who has been on the receiving end of an information request. *Comp [EST]:* $95–135k / $250–330k. *Too late:* you file a methodology, sign a settlement licence or take a regulator's call with no accountable officer, and the anchor institution you need walks. That is not a fine; that is the Layer 3 thesis dying quietly.

### 2.8 The rest, in brief

| Role | Month | Owns | IST / SF [EST] | Failure if mistimed |
|---|---|---|---|---|
| Engineering lead / staff platform | M13 | Schema ownership, review discipline, on-call | $70–95k / $230–290k | Eight engineers and no owner of the data model. The schema *is* the asset. |
| G&A / finance ops #1 | M13 | Two entities, TRY/USD payroll, vendors, tools | $38–52k / $130–165k | Founders lose a day a week to payroll while closing the seed. |
| Market operations manager | M20 | Listing committee secretariat, seller queue, dispute intake, delisting | $45–65k / $140–180k | Too early: nothing to operate. Too late: engineers run the listing committee, and engineers approve listings. |
| Security engineer | M22 | Post-Type-II control ownership (the report is in hand at M16), key management, credential blast radius | $58–82k / $205–255k | We hold read-only credentials into every customer's billing surface. One incident ends Layer 0. |
| Index / benchmark administrator | M25 | Methodology, cell coverage, oversight papers, cessation policy | $72–98k / $205–265k | Publishing without an administrator fails IOSCO P5 on day one. |
| Controller / head of finance | M25 | Audited statements, guarantee reserve, revenue recognition, **FX** | $52–72k / $175–215k | The reserve and the provision become Series A diligence findings. |

**The FX gap, named.** The financial model does not attempt an FX exposure model despite a TRY cost base against USD revenue, and calls it the biggest omission on the cost side. It belongs to the controller from M25 with a written policy, and to the founder as a quarterly agenda item until then. A 25% TRY move against an unhedged people line that is **68% of operating expense** ($15.30M ÷ $22.64M) and **48% of total 48-month spend** ($15.30M ÷ $31.76M) is a larger number than the entire delivery-guarantee provision.

---

## 3. Outsource versus hire

The test: **outsource anything whose failure mode is a cost; hire anything whose failure mode is the company.**

| Function | Decision | Detail |
|---|---|---|
| **Legal — US regulatory** | Outsource permanently | CEA §2(c)(2)(D), *Monex* actual delivery, Howey, the CFTC comment letter. The model carries $2.03M of legal and compliance over 48 months with named spikes at M2–3 (the letter), M17–20 (rulebook, KYB, 50-state MTL analysis) and M25–27 (benchmark administration, EU BMR). The one place not to economise. |
| **Legal — Turkish** | Outsource, retained from M1 | Law 6493 payments/e-money perimeter (CBRT, not BDDK), MASAK AML, Law 6563/7416 marketplace obligations, TRY denomination on TR↔TR contracts, KVK Art. 30 withholding. |
| **Legal — commercial** | Outsource to ~M30 | MSAs, DPAs, seller terms. Templated after the first twenty, then in-house counsel. |
| **Compliance operations** | **Hybrid — buy the tooling, hire the accountable person** | KYB/AML tooling and screening feeds are bought. The Risk & Compliance lead (M13) and Head of Compliance (M25–28) are hired. You cannot outsource an accountable officer to a vendor. |
| **Accounting & payroll** | Outsource | Turkish YMM for statutory books and payroll; a US firm for Delaware franchise, federal filings, 83(b)/409A hygiene. Controller at M25 owns the reserve, the provision, revenue recognition and FX — not the bookkeeping. |
| **Audit** | Outsource | Reviewed statements from the seed, audited from the Series A. |
| **Index oversight** | **Must be external — structurally** | CFTC Appendix C expects third-party index providers to carry safeguards including lock-downs and bans on employee derivatives trading; IOSCO P5 requires an oversight function with genuine challenge. A committee of employees is not a committee. Build one with a **majority of external members** — one buy-side, one sell-side, one independent chair — plus external assurance at $10.5k/month from M29. |
| **Benchmark harness** | Outsource the evals | Grade-floor sampling runs under **UK AISI Inspect via OpenBench**. This is the Henry Hub incorporation-by-reference pattern, and it insulates the index from the charge that we grade to our own book. |
| **Security audit** | Outsource, annually | External pen test from M12; SOC 2 Type II observation window months 9–15, report in hand by month 16, with Vanta/Drata (`05-prd.md` §6, `16-technical-execution-plan.md`); bug bounty from Layer 2 GA. The M22 security engineer owns the response, never the audit. |
| **Payments** | **Outsource. Permanently.** | Stripe Connect (NMLS #1280479). Building it means a 50-state MTL programme at $1–3M and 18–36 months. If Stripe's risk team declines an order book under NDA, the answer is Adyen for Platforms or Trolley — not a licence programme. Test the alternative by month six. |

---

## 4. The advisory board

Five profiles. Recruit for the **unblock**, not the logo; pay in advisor equity on a two-year vest with a one-year cliff, not cash. Two in place before the seed, all five before the Series A.

**1 · A commodity exchange market-design person.** Has designed or run product at a physical or financial commodity venue — energy, freight, metals, agriculture — and has personally lived through a contract launch that failed. *Unblocks:* the ten-gate self-assessment, grade-band definition, imbalance-price calibration, and the answer to "why is this not one of the 64% of futures contracts launched 1975–82 that failed." *Approach:* do not ask for advice. Send the contract specification with one line — *"we scored this against Appendix C and Silber and got a 1 on deliverable supply; tell me where else we are fooling ourselves."* People who have designed contracts cannot resist a scored specification.

**2 · An ex-provider commercial / partnerships leader.** VP or senior director from AWS, Azure, Google Cloud or a large neocloud who owned a partner programme or marketplace P&L. *Unblocks:* who actually owns the transferability decision, what that person's quota is measured on, why the request dies in legal without a revenue owner carrying it, and introductions worth six months. Also validates the Azure CSP path. *Approach:* through the Layer 1 desk. Once you hold data on how much of a provider's committed spend is about to strand across your customer base, you are interesting in a way a pre-product founder is not. Lead with the finding, not the ask.

**3 · A payments / money-transmission lawyer.** US, fintech-native, has taken a platform through the agent-of-payee analysis and knows why New York has no clean version. *Unblocks:* the Stripe AUP conversation, the never-take-custody architecture review, the 28-day constraint as a code-level control, and the honest answer to "at what volume do we actually need licences." *Approach:* retain the firm and ask the individual partner to advise. The advisory relationship is what gets you a call on a Sunday when a C&D lands.

**4 · A Turkish regulatory advisor.** Ex-CBRT, ex-SPK, ex-EPİAŞ/EXIST, or a former payments-institution compliance head. *Unblocks:* the e-money perimeter, TRY denomination against a multi-currency book, MASAK registration — and the underrated one, the EPİAŞ sequencing story told by someone institutions already recognise. With over 60% of Turkish non-adopters citing legal uncertainty as their top barrier, an advisor who can say "this sits outside the licensing perimeter, and here is why" is a sales asset, not just a compliance one. *Approach:* the technoparks and the payments-association circuit; this alumni pool is unusually reachable and unusually underused.

**5 · A FinOps practitioner.** Not a vendor — the person who owns a $50M+ cloud and AI budget at a real company. *Unblocks:* whether the four output numbers are the right four, what a CFO actually accepts in a board pack, and the 24.5% **[SOFT]** scan-to-paid assumption that is the model's weakest input. *Approach:* run the free stranding scan on their estate. The scan is the pitch — nobody has ever been shown their own stranded-value number before, and it converts practitioners into advocates faster than any deck.

**Deliberately not on the list:** a celebrity AI-lab name (manufactures the appearance of provider endorsement we do not have and cannot claim), and anyone who trades compute for their own account (an index administrator with a trading advisor is an IOSCO P5 finding waiting to happen).

---

## 5. Operating cadence

**Decision rights, stated once.** Founder/CEO: pricing, hiring, the perimeter, anything with a regulator on the other end. Founder/CTO: schema, architecture, what does not get built. Risk & Compliance lead: **unilateral authority to suspend a seller or block a settlement run** — never consensus, never overridable by revenue. Head of Compliance from M25: unilateral authority to halt index publication. Listing Committee admits sellers. Index Oversight Committee, external majority, owns methodology and cessation. **Nobody** has authority to add a field to the ledger that creates leverage, margin, financing, or a holdback past 28 days.

| Rhythm | Forum | Reviewed | Decisions |
|---|---|---|---|
| Daily (Layer 2 live) | Settlement stand-up, 15 min — financial systems eng + market ops | Reconciliation breaks, failed runs, imbalance postings, overnight surveillance flags | Block or release the settlement run |
| Weekly | Metrics review, 60 min — leadership | **The twelve metrics**, in order. Metric 11 (guarantee losses ÷ provision) read aloud every week. Runway = cash ÷ trailing-3-month net burn | Anything under $25k |
| Weekly | Listing Committee, 30 min — risk lead (chair), market ops, surveillance eng | New sellers, provenance attestations, sanction-ladder transitions | Admit, defer, reject, delist |
| Weekly | Pipeline, 45 min — sales/CS + desk lead | Scans booked and delivered, scan-to-paid cohort, desk pipeline value (≥5× trailing-quarter desk revenue) | Deal pricing within band |
| Monthly | Business review, 2 h — leadership + board observer | Financials vs model, **loaded** CAC and gross-margin payback, NRR, index cell coverage, connector roadmap vs pipeline | Hiring plan, budget reallocation |
| Monthly | Risk & Compliance review, 90 min — risk lead, founders, counsel quarterly | Provision adequacy, seller concentration, KYB exceptions, sanctions hits, **marketing-copy audit against the constraints policy**, incident log | Provision reset, seller caps |
| Quarterly | Board | The above, plus the thesis watch | Layer sequencing |
| Quarterly | Index Oversight Committee — external majority | Methodology, data sufficiency, complaints, contributor conduct, cessation readiness | Methodology changes, publication halts |
| Quarterly | Pre-mortem re-read, 60 min — whole company | The eight pre-mortem risks, scored red/amber/green against last quarter's evidence | What to stop doing |

**The thesis watch — quarterly, one slide.** Pre-mortem risk #8 is that the 2027 Rubin/Hopper stranding never arrives because providers absorb it through renegotiation; it is the one risk that is *not fully mitigable.* Track four observables: renewal terms across the Register base (renegotiated or stranded?), provider public pricing moves, neocloud utilization and pre-commitment rates, and the ratio of Layer 1 plays ending in restructure versus write-off. If three of four move against the thesis for two consecutive quarters, the exchange thesis is re-underwritten at board level and Layer 2 hiring throttles to the bear curve. Register and Desk remain a real company at a $10.2M run-rate. That is the bear case, and it is not a failure case.

---

## 6. Runbooks

Format is fixed: **trigger · owner · SLA · steps · escalation.** Versioned in the repo, re-read each quarter. A step never executed is deleted; a step executed from memory is not a runbook.

### (a) Onboarding a Layer 0 customer
**Trigger** countersigned order form · **Owner** assigned solutions engineer · **SLA** first stranding number within **10 business days** of kickoff · **Escalation** day 8 no connector live → engineering lead; day 15 → founder.

1. **Kickoff (d0–1).** Confirm the estate — providers, billing scopes, credential owners. Name the human who will upload the commitment documents.
2. **Scope credentials (d1–2).** Read-only, least-privilege, scope-verified at connect. **A credential carrying write capability is refused at the UI**, with the exact narrower role to create returned to the customer. This is the answer to the CFO's security question, and it sells.
3. **Connect (d2–5),** in pipeline order. Flag on the call — never in a footnote — if GCP detailed billing export was never enabled: there is no backfill and history starts today.
4. **Backfill and reconcile (d3–7).** Attempt 400 days, degrade gracefully. Reconcile against the customer's own invoice for the last closed month; **a break over 2% blocks the report.**
5. **Enter commitment terms (d4–8).** No provider exposes these via API. A human reads the Order Form — amount, currency, start, end, rollover treatment, true-up rights, overage rate, model lock, minimum draw — attaches the source PDF, and marks it `unverified` until a second human confirms.
6. **Deliver the four numbers (d8–10)** with `data_quality` labels, completeness percentage and methodology version printed on the PDF.
7. **Set the 90-day alert** on every commitment; hand to the desk lead above $150k of projected stranding.

### (b) Running a stranding assessment end to end
**Trigger** free Stranding Scan booked, or a quarterly commitment review · **Owner** AE, forecast engineer reviews · **SLA** **15 business days** · **Escalation** completeness below 70% at day 10 → founder decides deliver-with-caveats or withdraw.

1. **Qualify (d0).** No dated commitment means no stranding and no product. Say so and stop — protecting the scan's meaning matters more than the logo.
2. **Connect read-only (d1–5)** per runbook (a).
3. **Baseline consumption (d5–8).** Trailing 90 days, decomposed by workload, with cache-hit rate and reasoning-token ratio isolated — those two move the bill more than list price and the customer's engineers usually do not know it.
4. **Forecast (d8–10)** on a pinned `model_version`: stranded value **with a confidence interval and a date**, plus base / growth-continues / workload-migrates scenarios.
5. **Map plays (d10–12).** Each at-risk commitment to a Layer 1 play and the deadline that actually binds — an Azure exchange or Vertex scope change is impractical inside 90 days of expiry.
6. **Independent recompute (d12–14).** Discrepancy over 1% blocks delivery.
7. **Present (d15):** one number to the CFO, the timeline to FinOps, price-per-capability to the CTO. **Log the outcome against the scan-to-paid cohort** — instrumenting this funnel is the point.

### (c) Executing a Layer 1 reclamation deal
**Trigger** scan showing recoverable stranding · **Owner** desk consultant · **SLA** **10–16 weeks** to invoice · **Escalation** provider silence past 15 business days → provider BD lead; any request to touch credits, keys or funds → founder and counsel immediately.

1. **Qualify** the commitment is real, dated, and has a play with a live window.
2. **Freeze the baseline.** Forecast frozen, **countersigned by the customer**, immutable; fee rate inside the 10–20% band. The schema refuses engagement without it — otherwise we are grading our own homework and the invoice is indefensible.
3. **Sequence by legal safety and speed.** Internal reallocation always first (2–4 weeks, zero legal risk, only visible because of Layer 0). Then Azure reservation exchange — **front-load this one, and note how soon it expires:** Microsoft's exchange-and-refund policy states that *“Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date”* — and **1 February 2027 is model month M6, not M18** — so the Azure play must be worked through the whole book before **M6**, and is a wasting asset afterwards. **Read that consequence honestly:** at M6 the company has four people and roughly four customers, so “the whole book” is small and this is founder-desk work, not something the M7 desk lead can inherit. Then OpenAI Guaranteed Capacity re-pointing (highest value, most often works, not model-locked); Vertex GSU scope change; renegotiation support. Provider-consented reassignment last, and only where already negotiated.
4. **We draft, the customer signs.** Their name is on every provider-facing document. Advisory, never intermediation.
5. **Capture evidence.** Every `recovery_event` requires a provider confirmation document; the schema rejects an empty evidence URI.
6. **Measure at expiry** by the same code path and `model_version` that produced the baseline. Independent recompute before invoicing; over 1% discrepancy blocks issuance.
7. **Invoice** via Stripe Invoicing. **T&E never touches the recovered value** — it is credit at the provider in the customer's own account, which is exactly why this layer sits outside every constraint in the teardown.

### (d) Onboarding a seller onto the venue — KYB and provenance
**Trigger** seller application · **Owner** market operations manager; Risk & Compliance lead chairs · **SLA** **15 business days** to decision · **Escalation** provenance ambiguity → Listing Committee; sanctions or adverse-media hit → Head of Compliance and the application stops.

1. **Membership first.** $4,000/year, paid before diligence. Not a revenue line — the **anti-adverse-selection device.** A fraud relay will not pay $4,000 and submit to KYB to list stolen inventory.
2. **KYB.** Registry extract, UBOs, directors, sanctions and PEP screening, adverse media, bank account in the entity's own name. A seller who cannot produce a registry extract is not a seller.
3. **Provenance attestation — the load-bearing step.** For every unit: how acquired, under what agreement, evidence attached. Accepted — a direct provider contract, a reseller agreement, owned or leased hardware. **Not accepted** — promotional or startup credits of any kind, capacity from an intermediary that cannot be named, anything the seller will not put in writing.
4. **The price screen.** Compare **to the prevailing T&E index for the same (G,R,D)** — and to that alone. **Do not compare to provider list price:** doc 08 §2.4 establishes that legitimate acquisition (a 1–3 year prepaid reserved commitment; Azure PTU is documented at up to 70% savings) can be ~**0.30 × on-demand list**, so a list-price comparison would reject the cheapest *honest* supply in the market. **A listing 60% below the prevailing T&E index for the same (G,R,D) is stolen inventory.** The observed 40–98% grey-market band is only possible where the seller's cost basis was approximately zero. Deep discount is a rejection reason on its own and needs no further evidence.
5. **Technical enrolment.** Register the endpoint, baseline surveillance sweep, KBF reference enrolment, grade-floor confirmation under the fixed harness — before any listing is visible.
6. **Terms.** Signed acknowledgement of imbalance settlement, the sanction ladder, the 10% performance bond, the audit right.
7. **Listing Committee decides** — admit, defer with conditions, or reject — with reasons written to the append-only audit chain. **Every seller starts capped:** a low notional ceiling for 90 days, raised on clean surveillance history.

### (e) Responding to a provider cease-and-desist
**Trigger** any written allegation of terms breach, or an unexplained account action hitting a customer or seller · **Owner** founder/CEO · **SLA** internal acknowledgement 2 hours; substantive reply within 5 business days or the stated deadline · **Escalation** immediate — there is no tier below the founder.

1. **Do not reply, do not post, do not call the provider.** The first response is internal.
2. **Preserve.** Litigation hold on correspondence, listings, surveillance records and ledger entries touching the named parties.
3. **Notify counsel** within 2 hours — US firm, plus Turkish counsel if the Turkish entity is named.
4. **Establish the facts against the four structural defences,** in writing, before drafting anything: we never hold credits (physical settlement is provider→buyer under the buyer's own agreement — the BYOK carve-out, where the discriminator is the billing relationship); we never transfer keys; we never appear in the token payment chain; Layer 1 is advisory and the customer signs.
5. **Assess customer blast radius.** Enforcement here is self-help — instant, unappealable termination, landing on customers rather than on us. If any customer's production traffic is at risk, **tell them before the provider does**, same day, with options.
6. **Reply through counsel:** factual, narrow, no admissions, no rhetoric, offer a call.
7. **Convert if possible.** The issuer arc runs hostile → co-opt → compete-and-capture, and the trigger is always the issuer realising the secondary market creates primary demand. Hand the file to provider BD once counsel clears it.
8. **Board note within 5 business days;** update seller and customer terms if the letter exposed a gap. **Never** promise a product change without counsel, and never let anyone but the founder speak.

### (f) Responding to a delivery-failure claim
**Trigger** imbalance settlement fires at window close, or a buyer opens a claim · **Owner** market operations manager · **SLA** automatic settlement **T+1**, guarantee make-whole **5 business days**, forensic resolution **15 business days** · **Escalation** any claim over $100k, or two claims against one seller in 30 days → Risk & Compliance lead, who may suspend unilaterally.

1. **Settle first, argue later.** Shortfall computed from the buyer's own Layer 0 connector reconciled against probe evidence, priced at the published imbalance price, debited from the seller and credited to the buyer **with no human in the loop and no dispute step by default.** This is the Nord Pool mechanism and it is what makes a non-storable good tradeable without litigation.
2. **Apply the guarantee** where imbalance settlement does not make the buyer whole — from the provision — then pursue the seller against the 10% bond and the KYB'd entity behind it. The buyer's experience ends here. A fraud relay can offer price; it structurally cannot offer recourse.
3. **Post to the ledger against the provision, not revenue.** Update metric 11 the same day.
4. **T4 forensic on dispute** — full KBF enrolment, Model Equality Testing, sampled proof where supported. **Inspection cost falls on the losing party** (the WTI pattern).
5. **Move the seller down the sanction ladder** and publish it. The ladder is public because the deterrent is the publication.
6. **Weekly review** of claims, provision consumption and failure rate against the modelled 3.8% → 1.6%. **If cumulative losses exceed cumulative provision for two consecutive quarters, stop listing new sellers** — a standing decision taken now, not a judgement call taken later under pressure.

### (g) Security incident
**Trigger** suspected credential exposure, unauthorised access, anomalous egress, a vulnerability in a shipped dependency, or a customer reporting suspicious activity · **Owner** security engineer (founder/CTO before M22) · **SLA** triage 1 hour; customer notification within 24 hours of confirming exposure; KVKK/GDPR clocks as statute requires · **Escalation** Sev-1 pages founders immediately.

1. **Declare and assign an incident commander** who does not also do hands-on remediation.
2. **Contain — revoke and rotate.** Remember the real blast radius: T&E holds **read-only credentials into the billing surface of every customer.** That is the crown jewel, and the reason write capability is refused at the UI.
3. **Preserve** logs and the append-only audit chain before touching anything.
4. **Assess** accessible versus accessed, and whether any settlement state is affected. If settlement state is in doubt, **block the next settlement run** — the financial systems engineer holds that switch.
5. **Notify customers within 24 hours of confirmation,** with facts and required actions. Never soft-pedal: their own provider relationships may be at risk and they need to rotate too.
6. **Treat the supply chain as the live threat.** A compromised CI pipeline shipped backdoored gateway releases that harvested AI provider keys across ~2,488 corporate domains and ~434,000 pipeline runs. Pin and verify dependencies, sign builds, treat any AI-tooling dependency as hostile by default.
7. **Blameless review within 5 business days,** written, with named owners and dates; board notification for material incidents.

## 7. Tooling stack

Chosen for one reason: a small team cannot afford to operate two of anything.

| Layer | Choice | Note |
|---|---|---|
| Backend | **Python 3.12 + FastAPI**, `mypy --strict`, Pydantic | One backend language. The work is numerics-shaped. |
| Frontend | TypeScript / Next.js consuming a generated OpenAPI client | The only place TypeScript appears. |
| Database | **PostgreSQL 17, one primary** | Deferred constraint triggers for debits-equal-credits, `EXCLUDE USING gist` on price windows, exact `NUMERIC`, row-level security, append-only grants. Revisit TigerBeetle only above ~1,000 transfers/sec. |
| Queue | Postgres, `FOR UPDATE SKIP LOCKED` | **Do not run Kafka.** A nightly-batch problem wearing a costume. |
| Telemetry store | Postgres + TimescaleDB → ClickHouse above ~10⁹ rows | A real threshold, not a vibe. |
| Payments | **Stripe Connect** | Never build. Named alternative tested by month six. |
| Evals | **UK AISI Inspect via OpenBench** | Third-party harness, deliberately. |
| SSO/SCIM | WorkOS or Auth0 | |
| Compliance evidence | Vanta or Drata | SOC 2 Type II observation window months 9–15; report month 16. |
| Observability | Sentry, Grafana Cloud | |
| CRM / desk | HubSpot for pipeline; the `deal` schema in our own DB is the system of record for baselines and fees | The fee baseline never lives in a CRM. |
| Docs / decisions | Git-versioned Markdown in the product repo | Runbooks, the marketing-constraints policy and the rulebook live where they can be diffed. |
| Comms | Slack, with a `#settlement`, `#surveillance` and `#incidents` channel that page | |

---

## 8. Operating principles

Six. Each one is load-bearing for *this* business and would be wrong advice for most others.

**1 · We refuse cheap inventory.** A liquid venue selects for the cheapest supply, and in this market the cheapest supply is stolen — the observed 40–98% discount band is only possible where the seller's cost basis was approximately zero. So the rule is inverted from every marketplace you have worked at: **a deep discount is a rejection reason, not a win.** We will never beat a fraud relay on price and must never try. We sell what a relay structurally cannot: recourse, provenance, and a data processing agreement.

**2 · Liquidity is a consequence, not a cause.** We do not subsidise a market into existence, seed an order book, make markets, or hold principal inventory. What compounds is hedging demand; liquidity follows it. Every plan whose first move is "get volume on the venue" is asserting a causal arrow a century of evidence says runs the other way — and it is also how we would manufacture the Howey exposure we currently do not have.

**3 · Measure before you trade.** Nothing gets listed that is not instrumented. Every synthetic commodity that ever reached liquidity built monitoring, reporting and verification *before* the market. That is why Layer 0 ships first, no exceptions, and why the calendar's most likely betrayal — Layer 2 being more fun than Layer 0 — is a named risk with a named owner.

**4 · Never touch the money, never touch the key.** These are one-way doors. The moment a balance sits in T&E's name and T&E decides when it moves, we are a money transmitter; the moment we hold a credit or pass a key, we are the intermediary the terms of service were written to void. Both constraints are enforced in the schema, not in a policy document, and no revenue justifies an exception.

**5 · Write every sentence as if the regulator reads it.** We lose the Howey analysis on our own marketing copy, not on our structure. No "lock in today's price," no "your credits appreciate," no returns, no yield, no performance of other participants. The marketing-constraints policy is one page, binding, signed by whoever runs growth, and audited monthly. It costs nothing and it is worth more than any structural change we could make.

**6 · Failure is a price, not a lawsuit.** When delivery fails, the imbalance settles automatically at a published price, the guarantee makes the buyer whole, and the seller is pursued afterwards. No arbitration, no relationship damage, no buyer left holding a dispute. And the corollary that makes it credible: **we publish the misses.** The sanction ladder is public, the surveillance rating is public, the methodology is public, and the failure rate is in the weekly numbers. An institution's credibility is cumulative and is built entirely out of things it published before it had to.
