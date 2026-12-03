# T&E — Business Model, Unit Economics & Financial Model

**Prepared:** 26 August 2026
**Companion file:** `financial-model.csv` — 48 monthly columns, values only, opens anywhere.
**Model horizon:** M1 = September 2026. Y1 = M1–M12, Y2 = M13–M24, Y3 = M25–M36, Y4 = M37–M48.
**Consistency:** every sourced figure traces to `../research/00-digest.md`. The layer architecture is from `01-strategy-teardown.md` Part 3.

## How to read this

Every assumption carries a tag:

**[HARD]** = sourced in the digest. **[MED]** = derived by arithmetic from [HARD] facts. **[SOFT]** = my estimate, no source I could verify — a guess, to be replaced with observed data by the tenth customer.

The base case is deliberately unexciting: **$7.85M of revenue in year 3**, a **$43.5M run-rate at month 48**, on **$21.4M raised**, peak burn **$307k/month**. Roughly a third of what a deck would claim. Why it is smaller than the top-down SOM is §3 — the most important section here.

---

## 1. Revenue architecture — one business, four revenue mechanics

One business, four revenue mechanics. Layer 0 pays the bills while Layer 2 is illiquid — the answer to pre-mortem risk #7.

| Layer | Product | Revenue model | Gross margin at scale | Scales with |
|---|---|---|---|---|
| **0** | T&E Register | Platform SaaS + bps on spend under management | **83%** | Customers |
| **1** | T&E Desk | Success fee on value recovered | **69%** | Consultants × deal size |
| **2** | T&E Clear | Take rate on cleared notional + membership | **71%** | Physical flow (once) |
| **3** | T&E Index | Data subscriptions + settlement licensing + royalty | **92%** | Subscribers, then **turnover** |

### Layer 0 — T&E Register: SaaS plus basis points

| Tier | Platform fee | Spend under management (SUM) ceiling | bps on SUM | Included |
|---|---|---|---|---|
| **Stranding Scan** | $0 one-off | — | — | 30-day read-only scan, one written stranding report. Top of funnel, not a product. |
| **Register Team** | $1,500/mo | ≤$750k/yr | — | 3 connectors, weekly refresh, expiry calendar |
| **Register Business** | $3,500/mo | ≤$5M/yr | 12 bps above $5M | All connectors, daily refresh, reallocation modelling, normalised price-per-capability |
| **Register Enterprise** | $8,500/mo floor | unlimited | 8 bps, min $150k/yr | SSO/SCIM, DPA, BU chargeback, API, index panel contribution, quarterly commitment review |

Blended realised ACV: **$38.6k at M24, $46.4k at M36, $55.3k at M48** [MED — a funnel output, not an input].

**Benchmarking the price.** FinOps pricing is quote-based almost everywhere; the convention I have seen is **1–3% of cloud spend under management**, entry pricing around $500–1,000/mo **[SOFT — not in the digest; get a live Vantage / CloudZero / Finout quote before publishing a price list]**. Register Business at $42k/yr against a $5M AI budget is **0.84% of spend** — deliberately below convention, because Register measures one budget line, not the whole estate, and must not read as a tax.

**Benchmarking the bps.** Portkey reached **$180M+ of annualized spend under management** across 24,000 orgs before Palo Alto acquired it [HARD]. Run the arithmetic that kills the naive version of this model: **at 10 bps, $180M of SUM is $180,000 a year.** Not $18M. A pure bps model needs a billion dollars of SUM to make a million, and Register does not reach $1B until **month 44**. Write the conclusion on the wall: **Layer 0 is a platform SaaS business with a basis-point kicker, not a basis-point business.** At M36 **platform SaaS is $367,010/mo** and bps is **$45,268/mo** — bps is **11%** of Layer 0. ($412,278 is *total* Layer 0 revenue at M36, platform plus bps; do not label it the platform fee.) The bps line earns its place for two non-revenue reasons: it expands the contract automatically with the customer's AI budget (most of the 111% NRR), and it aligns the pricing narrative with the venue.

One number to be honest about: **$1.26B of SUM at M48 across 194 customers**, seven times Portkey's. Defensible only because Register observes *committed budget across the whole estate*, not *routed gateway traffic*. Reject the distinction and you halve the SUM line. That is **not** $5.4M: the *entire* 48-month bps-on-SUM line is **$1,330,494**, so halving it costs **~$665k of cumulative revenue** — about 1.8% of the $37.7M total. Nothing else changes. The SUM number is a credibility exposure, not a revenue exposure, and that is the honest way to present it.

### Layer 1 — T&E Desk: success fee on value recovered

Not resale. Reclamation: restructure with the provider, reallocate internally, provider-consented reassignment where negotiated.

| Parameter | Value | Tag |
|---|---|---|
| Success fee on value recovered | **15%** (band 10–20%) | [MED] |
| Value recovered per engagement | $380k (M7) → **$750k** (M48) | [SOFT] |
| Fee per engagement | $57k → **$113k** | [MED] |
| Attach rate, Register customers per year | **19%** | [SOFT] |
| Non-Register deal multiplier | **1.25×** | [SOFT] |
| Cycle time, scan to fee | **10–16 weeks** (4–6 diagnosis, 4–8 negotiation, 2 invoice) | [SOFT] |
| Consultant capacity | **0.8 engagements/month/FTE** | [SOFT] |

The 15% is collectable because value is measured against a documented counterfactual — the stranding number Layer 0 published *before* the engagement began. That is why Layer 1 cannot exist without Layer 0. A $5M commitment with 22% projected stranding is $1.1M of exposure; recovering 55% books $605k of value and a $91k fee. Base model: **18 engagements in year 3 producing $1.61M**, rising to **$3.83M in year 4**.

**The Layer 1 revenue line is exposed to a dated policy cliff.** Microsoft's exchange-and-refund policy states that *“Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date.”* **That is model month M6** — and Azure reservation exchange is one of the six Layer 1 plays, running in the model to M48. The model does **not** decay it. After M6 the Azure limb narrows to a single final exchange for pre-cliff purchases and disappears entirely for anything bought after, so the recovery rate ρ on Azure-heavy engagements falls and the play stops being a repeatable annual motion. Two consequences, both real: the **$5.98M of cumulative Layer 1 revenue is optimistic to the extent it is Azure-weighted**, and the **pre-M6 window is worth more than the model says — but it is only five months wide, and it closes before the desk lead is hired at M7** — which is a GTM instruction (doc 07), not just a haircut. The other five plays (internal reallocation, Vertex GSU scope change, OpenAI Guaranteed Capacity re-pointing, renegotiation support, provider-consented reassignment) are unaffected, and internal reallocation — the largest single recovery in most accounts — has no policy dependency at all.

The uncomfortable part: Layer 1 is a **services business at 69% gross margin** and investors will discount it. Keep it — it is the *bridge* revenue between month 7 and month 22 — not the only revenue, which an earlier draft of this line claimed: Layer 0 starts at M4 and is 2.1× larger than Layer 1 across exactly that window ($816,545 vs $396,575), and it is how you enter the provider's room as the party raising their renewal rate.

### Layer 2 — T&E Clear: take rate on cleared notional

**The number: 9.2% blended at launch, declining to 8.2% by M48** (CSV row *ASM Layer2 — take rate on cleared notional*: 0.0920 at M19 → 0.0820 at M48) — against a **published schedule of 6% buyer / 3% seller = 9.0% gross**. The two differ because early lots skew to the buyer-fee side of the mix. **Both are gross of the guarantee levy** — see the levy reconciliation below and §Known model corrections.

Justification against the digest's benchmark set, and the governing law that **take rate is inversely proportional to standardization × turnover** [HARD]:

| Venue | Take | Standardization × turnover | Read-across |
|---|---|---|---|
| CME | $0.707/contract ≈ **0.007 bps** rates, 0.024 equity index, 0.11 WTI [HARD] | Total × hundreds of turns/yr, rarely delivered | Not our regime, not close |
| StubHub | **~19–20%** of GMS [HARD] | None × once | Our regime, but consumer, small ticket, no substitute |
| Vast.ai | implied **~20–25%** [HARD] | Low × once | Consumer, adverse-selected supply |
| AWS RI Marketplace | **12% of upfront** [HARD] | High × once | Closest sanctioned comp — deliberately throttled |
| SF Compute | **~10%** [HARD] | High (firmware + LINPACK burn-in) × once, resaleable | **The template** |

Delivered inference capacity is a StubHub asset dragged toward the SF Compute end by grading. Four forces push us **below** StubHub's 19%: **ticket size** (a $138k lot, not a $180 seat); **a visible substitute** (the buyer can call the provider directly, and Layer 1 taught them how — the gift-card failure mode, where the spread is capped by a visible substitute [HARD]); **enterprise procurement**, which will not pass a 19% fee on a visible underlying; and **AWS's 12% anchor** on the only provider-sanctioned market in this shape.

One force pushes it **above** SF Compute's 10%: they do not underwrite delivery, we do. The guarantee, the surveillance and the imbalance settlement are the product and they cost real money (§2). **9% is 10%, minus a point of procurement reality, plus the guarantee.**

**The guarantee levy comes out of the take, not on top of it.** Doc 04 §7 and doc 08 §4 both fund the Delivery Assurance Fund with **40 bps of notional on both sides of every trade — 80 bps in total**. That levy is **diverted from the take, not charged on top of it**: published pricing stays **6% buyer / 3% seller**, and a buyer or seller never sees a separate line item. The consequence is arithmetic and unavoidable — **net take to T&E is 8.2% at launch against the 9.0% published schedule, not 9.0%** (8.4% net against the model's 9.2% realised blend), falling to **7.4% net** by M48 against the model's 8.2%. Over 48 months the levy diverts **$1,246,343** of cleared-notional value into the Fund — **9.5% of the $13.08M cumulative Layer 2 take line**, and **$1,064,276 in year 4 alone (9.6% of Y4 take)**. It appears nowhere in `financial-model.csv`, so **the CSV's Layer 2 revenue is approximately 9.5% optimistic** for the whole horizon. It is not a new cost — it is revenue re-labelled as reserve, which is why it never showed up as a cost line — but it is revenue T&E does not keep, and the reserve build in §5 depends on it.

Membership and KYB fees — **$4,000/yr seller, $2,400/yr buyer** — are the anti-adverse-selection device, not a rounding line: a fraud relay will not pay $4,000 and submit to KYB to list stolen inventory. In Y2 membership is **27% of Layer 2 revenue**; by Y4, 8%.

### Layer 3 — T&E Index: data subscriptions and settlement licensing

The Baltic Exchange model, exactly: **monetise data subscriptions and licensing, not transaction flow — which is why the Baltic survived while the exchanges built on it changed hands repeatedly** [HARD].

| Product | Price | Tag |
|---|---|---|
| Index Terminal, per seat | **$1,400/mo** | [SOFT] |
| Enterprise data feed — API, full history, grade × region × window | **$45,000/yr** | [SOFT] |
| Redistribution licence (terminal vendors, data resellers) | **$180,000/yr** | [SOFT] |
| **Settlement licence** — right to cash-settle a listed contract to a T&E benchmark | **$420,000/yr + $0.035/contract royalty** | [SOFT] |
| Procurement benchmarking report, quarterly | **$12,000/yr** | [SOFT] |

Blended subscription ACV **$38k → $48k**; base case reaches **110 subscribers and 4 settlement licences by M48**, a **$7.05M** Layer 3 run-rate ($587,700 in M48 × 12 = **$7,052,400**). The settlement royalty is the only line in the model that scales with **turnover rather than delivery**. It is worth $0 today and it is the reason the company is worth building. §3 quantifies it.

---

## 2. Unit economics, per layer

| | Layer 0 Register | Layer 1 Desk | Layer 2 Clear | Layer 3 Index |
|---|---|---|---|---|
| Y2 revenue | $962k | $469k | $100k | — |
| Y3 revenue | $3.27M | $1.61M | $2.25M | $719k |
| Y4 revenue | $7.87M | $3.83M | $12.10M | $4.34M |
| **Y3 gross margin** | **81.0%** | **65.7%** | **66.9%** | **72.1%** |
| **Y4 gross margin** | **82.9%** | **69.3%** | **71.3%** | **91.5%** |
| Blended company GM, Y4 | | | | **77.4%** |

### Cost of revenue, by layer, showing the arithmetic

**Layer 0.** Infrastructure = `$3,000/mo + $55 per customer per month` [MED — billing-API polling, backfill, warehouse and cross-provider normalisation are genuinely per-tenant expensive]. Plus 40% of Sales/CS cost as support and 1.1% payments. **Y4: 82.9%.**

**Layer 1.** Consultant cost is COGS at **$50k/yr fully loaded rising to $95k**, plus 12% of fees in variable delivery. **Y4: 69.3%** — the number that keeps blended margin below 80%, and no presentation fixes it.

**Layer 2 — the three costs most marketplace models omit.**

*(a) The surveillance prober. It is not free, and here is what it costs.* Continuous venue-run grade surveillance (strategy doc Part 4, mechanism 1) requires, per monitored route:

| Probe | Frequency | Tokens per run | Cost per day |
|---|---|---|---|
| LLMmap-style identity fingerprint (60 probe prompts [HARD]) | 4×/day | 24,000 in / 15,000 out | **$1.008** |
| Benchmark-floor sample (40 items) | 1×/day | 60,000 in / 32,000 out | **$0.564** |
| Throughput / TTFT / latency probe | every 60s | 72,000 in / 28,800 out | **$0.562** |
| | | **Total** | **$2.134/day** |

At blended $3/M input and $12/M output [MED — grade bands reference frontier SKUs; Sonnet 5 goes to $15/M output on 1 Sept 2026 and Gemini 3.1 Pro long-context to $18, so this is conservative-to-fair], that is **$64.96 ≈ $65 per monitored route per month** (30.44-day month; the model carries a flat $65.00).

**Cadence reconciliation — the model is now conservative, deliberately.** The table above prices a cadence (identity 4×/day, benchmark daily, throughput every 60s) that **doc 04 §2.2 supersedes**. The canonical cadence is identity **daily** for G1–G2 and **weekly** for G3–G4, performance **rolling 5 minutes**, and the grade-floor battery **weekly plus ~2 unannounced/week**. Priced on the same token assumptions, that costs **$0.39–$1.04 per endpoint per day** steady-state (G3 $0.390 · G2 $0.606 · G4 $0.791 · G1 $1.043) and **$0.67–$1.71/day** including T4 forensic escalation amortised at one per endpoint per quarter — see `05-prd.md` §4.2 for the line-by-line arithmetic. **The $2.134/day in this model is therefore 1.2×–5.5× the canonical cost, not an understatement.** The $911k, 48-month surveillance line is left standing as a conservative envelope: it absorbs the T4 escalations, the decoy-buyer accounts, the multi-region egress pools of doc 08 §3, and the dead-cell panel routes that must be probed whether or not anything trades in them. Do not cut this line to the canonical number — it is the only cost line in the model with genuine slack, and a surveillance budget with slack is the point.

The load-bearing point: **route count scales with grades × providers × regions, not with volume.** An IOSCO-credible index needs multiple observations per cell across roughly four grades (G1–G4, doc 04 §2.2) × 6 providers × 4 regions, and dead cells must still be probed or the series has holes. The model carries a panel rising to **600 routes** plus 0.6 routes per active listing — **739 monitored routes at M48, $48,040/month, $911k over 48 months.** It starts **month 10**, a 14–16 month lead time before publication at M24–M26, because you cannot publish a benchmark with no price history. It is a fixed cost of *being* an index, which is why the index must carry subscription revenue.

*(b) Payment processing.* Stripe Connect: card ~2.9% + $0.30, ACH 0.8% capped at $5, Connect payout 0.25% + $0.25, cross-border FX ~0.9% [SOFT — Stripe's published schedule, not in the digest; confirm in the risk-team NDA conversation]. At a **70% ACH-and-wire / 30% card** buy-side mix, blended venue cost is **1.6% of cleared notional** [MED] — **18% of Layer 2 gross revenue, $2.13M in year 4.** Every point of card mix you fail to move to ACH costs ~0.2% of notional. Give this line a named owner.

*(c) The delivery-guarantee loss provision — the line most models omit entirely.* T&E makes the buyer whole on grade or delivery failure and pursues the seller (strategy doc Part 4, mechanism 3; FanProtect). That is a real, recurring, volume-linked cost:

```
provision = cleared notional
          × failure rate on cleared lots        3.8% at launch → 1.6% by M42   [SOFT]
          × imbalance price / contract price    1.18×                          [SOFT]
          × (1 − recovery from seller)          1 − 0.55                       [SOFT]
```

= **2.02% of notional at launch, falling to 0.85%.** Over 48 months: **$1.48M.** In year 4: **$1.18M — 9.7% of Layer 2 revenue.**

The recovery assumption does a lot of work and it is a guess: it presumes a **10% performance bond at listing** plus collection against a KYB'd, contractually-bound counterparty, with Nord Pool-style automatic imbalance settlement rather than litigation [HARD]. At 0% recovery the provision does not merely double — it rises by 1/0.45 = **2.22×**, adding $1,436,247 of Y4 cost on $12,099,716 of Y4 Layer 2 revenue, so **Y4 Layer 2 margin falls 71.3% → 59.4%, not to ~65% as an earlier draft of this line claimed.** Still survivable, and still not the thing that kills you. A 3× miss on the failure rate is not.

**The honest headline: a guaranteed marketplace at a 9% take has a ~71% gross margin, not a 90% software margin.** Payments take 18% of gross revenue, the guarantee 10%, surveillance ~1%.

**Layer 3.** 65% of surveillance plus payments. **91.5% in Y4** — though IOSCO oversight and external assurance ($10.5k/mo from M29) sits in opex, so fully loaded it is nearer 88%.

### CAC, payback, retention

S&M = 60% of Sales/CS people cost + all marketing + 40% of travel.

| | Y2 | Y3 | Y4 |
|---|---|---|---|
| S&M spend | $627k | $1.72M | $3.01M |
| New logos | 36.8 | 74.0 | 110.1 |
| **CAC** | **$17.0k** | **$23.2k** | **$27.3k** |
| Exit blended ACV | $38.6k | $46.4k | $55.3k |
| CAC / ACV | 0.44 | 0.50 | 0.49 |
| **Gross-margin payback** *(flat 75% GM — see note)* | **7.1 mo** | **8.0 mo** | **7.9 mo** |

*The payback row uses a flat 75% gross margin, not the model's blended GM by year (64.9% / 73.0% / 77.4%). At the model's own margins the Y2 figure is **8.2 months**, not 7.1; Y3 and Y4 move by a quarter of a month. Metric 6 in §6 defines payback as CAC ÷ (ACV × GM ÷ 12) and does not name a constant — that is the gap.*

**This CAC is flattering, and here is why.** It excludes engineering, but in a FinOps product building connectors *is* customer acquisition — deals are won or lost on whether the connector for the prospect's billing stack exists. Loading 20% of engineering moves Y3 CAC from **$23.2k to $26.1k** and payback from **8.0 to 9.0 months**. Use the loaded number externally; you will be asked.

**Net revenue retention: 111%** [SOFT], from 1.65%/mo gross expansion against 0.75%/mo revenue churn — (1.009)¹² = 111.4%, so the 112% an earlier draft carried was a third of a point generous. The expansion is largely automatic — the bps line grows with the customer's AI budget, and those budgets are growing fast [HARD: Menlo, $11.5B → $37B enterprise genAI spend 2024→2025]. Logo churn falls from 2.0%/mo to 1.3%, roughly **14% annually at maturity**.

---

## 3. The structural point: Layer 2 has a ceiling, and Layer 3 is the only thing that breaks it

This section determines whether T&E is a $200M company or a $2B one.

**Strategy doc L14: delivered capacity trades once.** CME earns $0.707 per contract, ~0.007 bps of notional on rates, because the same exposure turns over hundreds of times a year and is almost never delivered [HARD]. StubHub earns ~19–20% because a seat is consumed exactly once [HARD]. Layer 2 revenue is `notional × 9%`, collected once. **There is no turnover multiplier.**

Two top-down derivations circulate in this package and they are not the same calculation, so run each one through cleanly. **At 3.5% penetration of a $5.5–8.1B economic SAM, the notional is $193–284M, and a 10% take on that is $19.3–28.4M of year-3 revenue.** The **$11–34M** band is doc 02 §2.4's digest band. **Its stated gloss — 2–5% penetration at an 8–12% take — does not reproduce it:** 2% × 8% × $6.8B = $10.9M ✓, but 5% × 12% × $6.8B = **$40.8M**, not $34M. $34M needs 5% × 10%, or 5% × 12% of the $5.5B floor. The band came from the digest without a derivation, and the gloss is a failed back-derivation; treat it as a cited range, not as arithmetic. Both are arithmetic on a penetration assumption I cannot source, so neither is [HARD]; quoting $193–284M of notional alongside $11–34M of revenue mixes the two and is simply wrong. **My bottom-up says $2.25M on $22.0M of cleared notional.** I will not reconcile that by adjusting the model upward. The gap is the finding:

| | Top-down SOM | This model |
|---|---|---|
| Y3 cleared notional | $193–284M | **$22.0M** |
| Y3 Layer 2 revenue | $19.3–28.4M at 3.5% × 10%; $11–34M on the digest band | **$2.25M** |
| Y4 cleared notional | — | **$133M** |
| **Penetration of the legally-transferable pool ($0.5–1.5B)** — *the number that binds* | — | **1.5%–4.4% at Y3; 8.9%–26.6% at Y4** |
| Penetration of economic SAM ($5.5–8.1B) — *the flattering number* | 3.5% at Y3 | **0.27%–0.40% at Y3** (Y3 revenue $21.95M against the range; midpoint 0.32%), **1.9% at Y4** |

**Report the harder denominator first, and lead with it.** "1.9% of economic SAM at Y4" is the wrong denominator for a venue that can only clear what is *legally transferable*. Most of the $5.5–8.1B economic SAM is locked by non-assignment clauses; the transferable pool today is **$0.5–1.5B**. Against that pool, Y4's $133M of cleared notional is **8.9% at the top of the range and 26.6% at the bottom** — and clearing a quarter of the legally-transferable pool in year four is an aggressive assumption that depends on provider consent expanding the legal pool faster than the model assumes it does. If the transferable pool does not grow, the Y4 volume plan is arithmetically capped well before the seller-onboarding curve runs out, and the binding constraint is a contract clause, not a sales motion.

The top-down number needs ~200 sellers routing a quarter of a billion dollars through a two-year-old venue that underwrites every lot. The bottom-up arithmetic — 50 KYB'd sellers at M36, 122 at M48, 1.6 listings each per month, 36% fill — will not produce it. **The top-down SOM runs eighteen months to two years ahead of the bottom-up build.** Treat $11–34M as the *year 4–5 ceiling*, not the year 3 base.

**And the ceiling is the problem, not the target.** Suppose Layer 2 does reach $34M. To make it $68M you must double the physical flow — sellers, lot size, or fill rate. There is no other lever: the take rate is capped from above by a visible substitute (the buyer can call the provider directly, and Layer 1 taught them how) and from below by a 71% margin that payments and the guarantee already eat 28 points out of. **Revenue linear in the once-only physical delivery of a good is a good business and a bounded one.**

### What Layer 3 changes

Three revenue lines, none bounded by physical flow:

1. **Subscriptions scale with the number of people who need the price** — procurement, CFOs, traders, providers benchmarking their own posted rates. An order of magnitude more people than trade.
2. **Settlement licensing scales with the number of venues that settle to you.** CME has announced that Silicon Data H100/B200 Rental Index Futures will list on NYMEX on 5 Oct 2026, **pending regulatory review** [HARD]; ICE's settle to Ornn's OCPI [HARD]. A slipped listing delays the first settlement-licensing revenue; it does not change the thesis, which CME states itself — Carmen Li, CEO of Silicon Data, in CME’s own launch release: *“For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against.”* **The two disagree materially on the same GPU on the same day** [HARD] — convergence has not happened, and a transaction-and-telemetry-anchored series answers the CFTC's own complaint that *"certain published compute price series are constructed from posted rates that compute capacity providers themselves administer"* [HARD].
3. **The settlement royalty scales with turnover** — the only multiplier in the model.

### Quantifying it honestly

**By the Baltic ratio.** The Baltic runs a ~42-broker panel across 20 benchmark routes and monetises subscriptions and licensing, not flow [HARD]. Revenue was roughly **£18–20M/yr before SGX acquired it for ~£77M in 2016** [SOFT — general knowledge, not the digest; verify]. Against a $100B+ seaborne dry-bulk market, that is **~2 basis points of the underlying physical market captured as index revenue.**

Applied to compute:

| Underlying market | Size | Index revenue at 2 bps |
|---|---|---|
| Merchant LLM inference, CY2026 | **$65B** (mid) [HARD] | **~$13M/yr** |
| Total inference economy incl. self-hosted | **~$85B** [HARD] | ~$17M/yr |
| 2030 inference market | **$250–400B** [HARD] | **$50–80M/yr** |
| Whole AI compute market 2030 (BCG) | **$2.3T** [HARD] | $460M/yr (ceiling, not forecast) |

Layer 3 reaches a **$7.05M run-rate at M48** ($7,052,400) — **1.1 bps of the 2026 merchant inference market**, *below* the Baltic ratio, which is the right place for a four-year-old benchmark. The Baltic number — $13M against today's market, $50–80M against 2030's — is the credible medium-term target. Platts / S&P Global Commodity Insights at roughly $1.2B [SOFT] is what this becomes if the benchmark becomes the industry standard across the whole complex: a fifteen-to-twenty-year outcome, quoted only to show the shape of the ceiling.

**By the turnover multiplier — the sobering arithmetic.** At $0.035 per licensed contract, the royalty equals Layer 2's year-4 revenue of $12.1M only at **346 million contracts a year, ~1.37M a day**, roughly CME WTI scale. At a plausible early scale of 10,000 contracts/day it is **$88k/year**; at 120,000/day — exactly 12× — it is **$1.06M/year**, not the $1.5M an earlier draft carried (that figure silently switched to a 365-day year mid-sentence).

State the conclusion precisely, because the sloppy version is wrong: **the turnover multiplier does not pay the bills inside the model horizon. The subscription and licensing business does.** That is why the Baltic model is the right one and why "monetise data and licensing, not flow" is the instruction. The royalty is a cheap call option on the compute derivatives complex actually forming — $0 today, $15M+/yr if compute futures reach a tenth of WTI's volume, and nearly free to hold because the index must exist for Layer 2's imbalance settlement anyway.

**The competitive fact not to soft-pedal:** Silicon Data raised $4.7M co-led by **DRW and Jump Trading**, with daily indices on **Bloomberg tickers** and a CME listing [HARD]. Two of the largest prop firms in the world have already funded this exact business. T&E's edge is not speed — it is that Layer 0 manufactures a **transaction- and telemetry-anchored** input series satisfying IOSCO P7's requirement that data be *"anchored by observable transactions entered into at arm's length"* [HARD], which posted-rate indices structurally cannot.

---

## 4. The financial model

Built bottom-up in `financial-model.csv` — 48 months, values only, assumptions in section 1 of the file.

### Base case — annual summary (USD)

| | Y1 (M1–12) | Y2 (M13–24) | **Y3 (M25–36)** | Y4 (M37–48) |
|---|---|---|---|---|
| Layer 0 T&E Register | 129,834 | 961,557 | **3,269,311** | 7,865,630 |
| Layer 1 T&E Desk | 59,582 | 468,549 | **1,614,460** | 3,834,466 |
| Layer 2 T&E Clear | — | 99,825 | **2,251,082** | 12,099,716 |
| Layer 3 T&E Index | — | — | **719,025** | 4,344,494 |
| **Total revenue** | **189,416** | **1,529,931** | **7,853,878** | **28,144,305** |
| Gross profit | 93,375 | 993,450 | 5,731,530 | 21,777,179 |
| Gross margin | 49.3% | 64.9% | **73.0%** | **77.4%** |
| Operating expense | 803,720 | 3,369,128 | 7,169,296 | 11,294,672 |
| **EBITDA** | **(710,345)** | **(2,375,678)** | **(1,437,766)** | **10,482,507** |
| Cleared notional | — | 805,911 | **21,952,535** | 133,034,483 |
| Headcount, end of year | 11 | 37 | 65 | 86 |

**Key monthly waypoints (base):**

| | M12 | M18 | M24 | M30 | M36 | M48 |
|---|---|---|---|---|---|---|
| Paying Register customers | 11 | 24 | 44 | 72 | 107 | 194 |
| Spend under management | $44.8M | $104M | $210M | $375M | $604M | $1.26B |
| Monthly revenue | $43.6k | $104k | $245k | $558k | $1.15M | $3.63M |
| Monthly EBITDA | ($91k) | ($241k) | ($192k) | ($184k) | **+$106k** | +$1.77M |
| Unrestricted cash | $6.69M | $5.69M | $4.26M | $16.6M | $16.0M | $23.1M |
| Runway (months) | 84.6 | 28.7 | 21.2 | 87.4 | profitable | profitable |

**Peak monthly burn: $307,107 in M25.** **First EBITDA-positive month: M34.** **48-month cumulative: $37.7M revenue, $9.1M cost of revenue, $22.6M opex, +$5.96M cumulative EBITDA.**

### Where the money goes, 48 months (base)

| Cost line | 48-month total | Note |
|---|---|---|
| People, all functions incl. founders | **$15.30M** | **48% of total 48-month spend** ($15.30M ÷ $31.76M). It is **68% of *operating expense*** ($15.30M ÷ $22.64M) — that is the number to use when talking about opex discipline, and it is not the same number. The Turkey cost base is why this works. |
| Legal and compliance | **$2.03M** | $5k/mo → $56k/mo, with spikes for the CFTC letter (M2–3), venue rulebook + KYB + 50-state MTL analysis (M17–20), benchmark administration + EU BMR (M25–27). The one place not to economise. |
| Payment processing | **$2.75M** | $2.49M of it is 1.6% of cleared notional. |
| Surveillance prober inference | **$911k** | $65/route/mo × up to 739 routes, from M10. |
| Delivery-guarantee loss provision | **$1.48M** | 2.02% → 0.85% of notional. |
| Marketing | $2.38M | |
| Audit, accounting, insurance (tech E&O, D&O, crime) | $1.24M | A guarantee business needs real coverage. |
| Platform infrastructure + variable desk delivery | $1.03M | |
| Travel, offices, tools, recruiting, partner BD, index assurance | $4.63M | |
| **Total 48-month spend** | **$31.76M** | Against $37.72M of revenue. |

### Three scenarios

| | **Bear** | **Base** | **Bull** |
|---|---|---|---|
| Layer 0 scan-to-paid conversion | 13.5% | 24.5% | 32.5% |
| Net revenue retention | 96% | 111% | 128% |
| Layer 2 GA | M26 (7-mo slip) | M19 | M16 |
| Layer 2 sellers at M48 | 34 | 122 | 226 |
| Y1 revenue | $85,662 | $189,416 | $272,399 |
| Y2 revenue | $596,098 | $1,529,931 | $2,811,172 |
| **Y3 revenue** | **$2,242,570** | **$7,853,878** | **$17,463,164** |
| Y4 revenue | $6,771,134 | $28,144,305 | $65,740,626 |
| M48 run-rate | $10.2M | **$43.5M** | $96.5M |
| Peak monthly burn | $290,462 (M19) | **$307,107 (M25)** | $269,812 (M19) |
| First EBITDA-positive month | M48 | **M34** | M28 |
| **Total capital raised** | **$11.6M** | **$21.4M** | **$34.9M** |
| Headcount at M48 | 42 | 86 | 101 |

**Bear** = Layer 0 sells slower *and* the 2027 stranding does not materialise (pre-mortem risk #8): sellers at 28% of plan, lots 28% smaller, GA slips seven months. The modelled response is the one you would actually take — hiring throttled to 68% of plan at M14 and 48% at M24, index panel halved, legal and marketing cut ~40%. The company survives on $11.6M and ends at a **$10.2M run-rate that still contains all four revenue mechanics**: at M48 Register is $357,538/mo and Desk $155,112/mo — $6.15M annualised — while Clear is $167,637/mo and Index $165,900/mo, a further $4.00M. **39% of the bear run-rate is venue and index revenue.** The venue and the index arrive late and small in the bear case; they do not disappear, and describing the bear as a Layer 0 + Layer 1 business understates it by two fifths. **That is not a failure case. It is a $10M-ARR business with a working desk, a live venue and a published index, all re-underwritten on a slower clock** — and the fact that the bear case is still a real company is the strongest structural argument for the sequence.

**Bull** = a provider partners early (the S6 / IPv4 argument lands), legal SAM expands, sellers at 1.85× plan, take rate holds at 9.3%. Layer 2 reaches **$8.0M in year 3** and touches the top-down $11–34M band only in year 4, at $38.3M.

---

## 5. Funding plan

| Round | When | Amount | What it buys | Metrics that must be true first |
|---|---|---|---|---|
| **Pre-seed** | M1 (Sep 2026) | **$400k** | Months 1–7, four heads at Istanbul cost, Turkish + US counsel, the CFTC comment letter, Register v0 on three design partners | Nothing. Founder capital, Turkish angels, a TÜBİTAK/KOSGEB-style grant, provider credits. |
| **YC** | M6 (Feb 2027) | **$500k** | Batch, network, US legitimacy a Turkish founder cannot buy otherwise | 3 design partners live and reporting a stranding number; **the CFTC comment letter filed and public by 20 Oct 2026** — the application's differentiator; 2 paying customers or 5 LOIs |
| **Seed** | M12 (Aug 2027) | **$6.5M** at ~$28–34M post [SOFT] | 24 months to Layer 2 GA; engineering and data team; venue rulebook and KYB programme | ≥10 customers (model: 11.3), **≥$45M spend under management (model: $44.8M)**, **≥1 desk engagement closed with documented recovered value (model cumulative at M12: 0.97)**, ≥$500k revenue run-rate (model: $523k), NRR ≥110%. **These gates previously read ≥$150M SUM and ≥6 engagements — 3.4× and 6.2× the model on this same page, levels the base case does not reach until M21 and M23.** Raise the gates only by raising the model, comment letter cited by a third party, 2 providers in commercial conversation |
| **Series A** | M28 (Dec 2028) | **$14M** at ~$110–150M post [SOFT] | Guarantee-reserve capacity (**the $5M figure in doc 08 §4 is a target reached ~M50 on base-case volumes, not a Series A cash line** — the modelled reserve is $174,944 at M28 and $4.23M at M48 at 8% of trailing-three-month notional), US/EU index credibility, regulatory build-out, first settlement licences | ≥60 customers (model: 61.6 at M28, 65 at M29), ≥$5M revenue run-rate (model: $5.18M), Layer 2 live at **≥$3M trailing-12-month notional (model: $3.39M; $8M does not arrive until M33)** and ≥28% fill (the base case is 28.7% at M28 and crosses 30% at M30 — metric 9), **zero guarantee losses above provision**, index v1 published with ≥2 named anchor institutions, ≥1 settlement licence signed or in LOI |

**Total: $21.4M.**

**On the YC deal terms — I am not going to guess.** The last terms I can verify are the deal in place since the W22 batch: **$125,000 for 7% on a post-money SAFE, plus $375,000 on an uncapped MFN SAFE — $500,000 total.** YC has changed this before (it was $150,000 for 7% before January 2022). **I cannot confirm the standard deal as of the 2026 batches. Check ycombinator.com/deal before modelling dilution.** The model uses $500k at M6 purely as a cash-flow assumption and takes no position on the equity.

**Say this in the Series A pitch: the base model never needs it to survive.** Peak burn is $307k/month and the company is EBITDA-positive at M34 on the seed alone. The A is a **balance-sheet and credibility raise** — the guarantee reserve (**$174,944 at M28, reaching $4,232,277 by M48** at 8% of trailing-three-month notional, and **$5M at roughly M50**) and the standing to be what an exchange settles against. Say the $5M is a *target on a trajectory*, not a use-of-proceeds line; and note that until the Fund passes $2M (~M42) the per-buyer monthly cap is **15% of the Fund balance**, published, and the guarantee is never marketed as uncapped. An $8M A covers the reserve; the extra $6M buys speed and larger lots.

Two structural notes. The Turkey cost base is the plan, not a talking point: $15.3M of people cost over 48 months for a team reaching 86 heads is roughly what 30 US heads cost. And the pre-seed is tight — unrestricted cash bottoms at **$141k in M5**, one month before YC. If YC does not land, the bridge is Layer 1 revenue from M7, which is the whole reason Layer 1 exists.

---

## 6. Key metrics dashboard — twelve numbers, weekly

| # | Metric | Definition | Target |
|---|---|---|---|
| 1 | **Stranding scans delivered** | Completed read-only scans producing a written stranded-value number | 6/mo by M12, 17/mo by M24, 30/mo by M36 |
| 2 | **Scan-to-paid conversion** | Paid conversions ÷ scans, 90-day cohort | ≥20% (model uses 24.5%) |
| 3 | **Paying Register customers** | Logos on an active paid contract | 11 / 44 / 107 at M12 / M24 / M36 |
| 4 | **Spend under management** | Annualised AI spend observed read-only across connected customers | $210M at M24, $604M at M36 |
| 5 | **Net revenue retention** | Trailing 12 months, existing cohort only | ≥110% |
| 6 | **Gross-margin CAC payback** | Loaded CAC ÷ (ACV × GM ÷ 12), loaded with 20% of engineering | ≤12 months |
| 7 | **Desk pipeline value** | Engagements in flight × documented recoverable value | ≥5× trailing-quarter desk revenue |
| 8 | **Cleared notional** | Notional of lots cleared and delivered, weekly | $22.0M in Y3, $133M in Y4 |
| 9 | **Fill rate** | Cleared ÷ listed notional | ≥30% by M30, ≥45% by M45 — the base case gives 28.7% at M28 and 42.2% at M42, so these are the model's own dates, not stretch targets |
| 10 | **Grade-failure rate** | Lots failing surveillance grade or delivery ÷ lots cleared | <3.8% at launch, <1.6% by M42 |
| 11 | **Guarantee losses vs provision** | Cumulative actual make-whole ÷ cumulative provision | **<1.0, always.** Above 1.0 for two quarters = stop listing new sellers |
| 12 | **Index cell coverage** | Grade × region × window cells published **unflagged** — doc 04 §8.3 is canonical: the assessment window contains **≥5 arm's-length transactions from ≥3 unrelated counterparty pairs**, with **no single contributor >30%** of assessed volume and **no single pair >40%**. Below threshold the cell publishes **flagged**, with its hierarchy rank and reason code | ≥85% of published cells unflagged — IOSCO P7, a publication gate not a KPI |

Plus the one that governs everything: **runway** = unrestricted cash ÷ trailing-3-month net burn, never below 12 months outside a signed term sheet. Metric 11 kills the company if unwatched. Metric 12 decides whether the index is credible or a blog.

---

## 7. Sensitivity — the three assumptions the model hinges on

Each driver at 0.5× and 2.0× of plan, one at a time, funding held at $21.4M. **Baseline: Y3 $7.85M, 48-month cumulative EBITDA +$5.96M.**

| Driver | 0.5× Y3 rev | 0.5× cum. EBITDA | 2.0× Y3 rev | 2.0× cum. EBITDA |
|---|---|---|---|---|
| **Layer 0 scan-to-paid conversion** [SOFT] | $5.48M | **−$2.37M** | $12.59M | +$22.61M |
| **Layer 2 take rate** [MED] | $6.90M | **−$0.58M** | $9.77M | +$19.04M |
| **Layer 2 seller onboarding** (2027 stranding thesis) [SOFT] | $6.73M | +$0.77M | $10.10M | +$16.34M |
| Layer 1 desk attach [SOFT] | $7.05M | +$3.36M | $9.47M | +$11.15M |
| Layer 3 index adoption [SOFT] | $7.58M | +$4.09M | $8.39M | +$9.69M |
| Delivery failure rate [SOFT] | — | +$6.70M | — | +$4.48M (Y4 GM 77.4% → 73.2%) |
| Payment cost on notional [MED] | — | — | — | +$3.47M (Y4 GM → 69.8%) |

**1 — Layer 0 conversion at 24.5%.** Largest swing, weakest evidence: a pure [SOFT] guess with no comparable I trust. Halving it turns four cumulatively profitable years into a **−$2.37M** hole requiring a bridge. The first thirty scans must replace this with data, and it must be instrumented before a line of the venue is written.

**2 — Layer 2 take rate at 9%.** Halving it barely dents year 3 (Layer 2 is only 29% of Y3 revenue) but swings cumulative EBITDA by **$6.5M**, because Layer 2 is 43% of year 4. The downside pressure is named: procurement can see the underlying, and the buyer's substitute is calling the provider. Defend it with the guarantee, not the matching engine.

**3 — Layer 2 seller onboarding.** The 2027 Rubin/Hopper stranding thesis, which pre-mortem risk #8 says is not fully mitigable. Halving it costs $10M of M48 run-rate; the bear case is the fuller version.

**4 — Seller stranding is modelled as an annuity, and it is an event.** This is a structural flaw in the model, not a parameter to flex. The CSV applies **listings per seller per month rising from 1.20 to 1.90** and **average lot notional rising from $85,000 to $175,000** uniformly to every seller, **regardless of tenure** — a seller onboarded at M19 and one onboarded at M47 list at the same rate in M48. At the M48 parameters that is **1.90 × $175,000 × 12 = $3.99M of stranded capacity listed per seller per year, and it never decays**. It is not merely an annuity; it is a *growing* annuity. Stranding is not a perpetuity. It is an **event per commitment tranche**: an enterprise discovers it over-committed on a specific 1–3 year contract, lists the overhang, and then either renegotiates the renewal, right-sizes the next commitment, or churns off the venue. The same seller does not strand the same amount again next year unless it keeps making the same procurement mistake — and one of T&E's own products, Layer 1, exists precisely to stop it doing that. **Layer 0 and Layer 1 are, by design, a decay function on Layer 2's per-seller volume.** That tension is not currently anywhere in the model.

Modelled directionally — **listings per seller decaying 30% per year after the seller's first twelve months**, everything else held (seller onboarding curve, lot size, fill rate, take rate):

| | Base (annuity) | 30%/yr decay | Delta |
|---|---|---|---|
| 48-month cumulative cleared notional | $155.8M | **$149.4M** | **−4.1%** |
| Y4 cleared notional | $133.0M | **$126.8M** | **−4.7%** |
| Y4 Layer 2 revenue — **take only** (§2 and §4 give $12.10M, which is take **plus** membership and KYB) | $11.09M | **~$10.57M** | **−$521k** |
| M48 listed notional (monthly) | $40.6M | **$37.7M** | **−7%** |
| M60 listed notional, extrapolated | $64.5M | **$54.2M** | **−16%** |
| M72 listed notional, extrapolated | $88.4M | **$65.5M** | **−26%** |

**Read that table the right way round.** Inside the 48-month window the damage is small — about 4–5% of cleared notional and roughly half a million dollars of year-4 Layer 2 revenue — and the reason is not that the assumption is safe: it is that **the seller base is too young for the flaw to have bitten yet.** Most sellers in the model are onboarded in years 3 and 4, so few cohorts are past their first twelve months by M48. The error compounds exactly where it does the most damage — in the **terminal value and the M48 run-rate that the Series B story is told off**, where the gap widens to 16% by M60 and 26% by M72. Under decay, a seller's *lifetime* listing capacity is bounded at roughly **76 lots, ~$13.3M of listed notional**, not an unbounded annuity.

The mitigation is a product decision, not a modelling one: **seller lifetime value in a stranding venue has to be renewed by new tranches, not by the same tranche recurring.** That means the seller pipeline is a continuous acquisition motion for the life of the company, seller CAC never amortises the way Layer 0 CAC does, and the 2027 Rubin/Hopper wave is a **cohort of tranches**, not a permanent step-change in run-rate. Rebuild the CSV on a per-tranche cohort basis before the Series A; do not present the M48 Layer 2 run-rate as a steady state until you have.

**What is *not* sensitive, and this is the counterintuitive result.** Doubling the delivery failure rate to 7.6% costs **$1.48M cumulative and 4.2 points of Y4 gross margin**. Doubling payment cost on notional costs **$2.49M and 7.6 points**. Both survivable. **The model is far more sensitive to demand formation than to the two cost lines a marketplace operator worries about most.** Size the provision and the payment rails properly, then spend your attention on conversion.

---

## 8. Trajectory against comparable businesses

| Company | Trajectory | Read-across |
|---|---|---|
| **OpenRouter** | $0 → **~$140M annualized** → **$7.5B exit in ~3 years** [HARD]; 5–5.5% on top-ups, zero token markup, 8–10M devs | **Not the model.** Self-serve PLG, no sales motion, a payments take on ~$2.5–2.8B of routed spend. Register is an enterprise sale with a billing integration and a 10–16 week Layer 1 cycle. Any plan asserting this curve is lying. What it proves: **flow-of-funds position in AI compute is worth $7.5B to a payments company** — the exit logic for Layer 3, not a revenue forecast. |
| **SF Compute** | **13× revenue growth from July 2025** [HARD]; $40M A at ~$300M; ~10% take | Closest structural comp for Layer 2. T&E grows Layer 2 **22.5× Y2→Y3 and 5.4× Y3→Y4** off a smaller base — plausible against their curve. They made GPU-hours fungible with firmware standardization and LINPACK burn-in; our equivalent is grade bands and surveillance, and it is harder. |
| **Portkey** | $15M A → **$180M+ SUM**, 24,000 orgs → Palo Alto [HARD] | The SUM benchmark. Register passes $180M around **M23**, $1.26B by M48. Halve it if you reject the observed-budget-vs-routed-traffic distinction. |
| **Requesty** | **~$1.5M ARR on a $3M seed**, 25,000 devs [HARD] | T&E reaches a $1.5M run-rate at **M20, on $7.4M raised** (M19 annualises to $1,494,175, just under the line; M20 is $1,684,346) — more capital per dollar of early ARR, because legal, the index panel and surveillance all start before revenue. The honest cost of building an institution rather than a gateway. |
| **StubHub** | $600k seed 2000 → **cash-flow positive 2005 on ~$200M GMV** → $310M exit 2007 [HARD]; ~25% take | Five years, needing $200M of GMV at 25%. T&E is EBITDA-positive at **M34 (~2.8 yrs) on an $11.4M annualised revenue run-rate and only $14.9M of trailing-12-month notional**, because ~56% of revenue is SaaS and services rather than a GMV take at M34 — 69% if the Index subscription line counts as SaaS, which is the reading that gets you to the "~60%" an earlier draft asserted flatly. **That single comparison is the entire payoff of the sequence.** |
| **Baltic Exchange** | ~£18–20M revenue → ~£77M to SGX 2016 [SOFT] | The Layer 3 template and its ceiling at the Baltic ratio: ~$13M/yr against today's inference market, $50–80M against 2030's. |
| **Silicon Data** | $4.7M seed co-led **DRW and Jump**; Bloomberg tickers; CME futures announced for 5 Oct 2026, pending regulatory review [HARD] | The direct Layer 3 competitor, already funded by two major prop firms. Our edge is input quality (IOSCO P7), not speed. |

**A realistic T&E trajectory:** $0.19M → $1.53M → $7.85M → $28.1M, EBITDA-positive at month 34, a $43.5M run-rate at month 48 on $21.4M raised. That is not an OpenRouter curve and must never be pitched as one. It is a **StubHub curve arriving two years earlier because the first two layers are software and services**, with a Baltic-shaped option attached. On $21.4M raised at 77% gross margin that is a credible Series B at $400–700M — and a multi-billion outcome *only* through Layer 3.

---

## Appendix — assumption register: where I am guessing

Ranked by damage done if wrong.

| Assumption | Value | Tag | How to replace it |
|---|---|---|---|
| Layer 0 scan-to-paid conversion | 24.5% | **[SOFT]** | The first 30 scans. Instrument from scan #1. |
| Layer 2 seller onboarding curve | 2 → 122 sellers, M19–M48 | **[SOFT]** | First 10 KYB'd sellers; quarterly tracking of whether 2027 commitments strand or get renegotiated. |
| Failure rate / imbalance multiple / seller recovery | 3.8%→1.6% / 1.18× / 55% | **[SOFT]** | First 50 cleared lots. Over-provision until then. |
| Fill rate | 20% → 48% | **[SOFT]** | First 90 days of the book. Arbinet and SF Compute both had low early fill. |
| Value recovered per desk engagement | $380k → $750k | **[SOFT]** | First 5 engagements. You will know this fast. |
| Layer 3 subscribers and ACV | 110 subs at $48k | **[SOFT]** | First 5 paid data conversations. |
| FinOps comparable pricing (1–3% of spend) | — | **[SOFT]** | Get a live Vantage / CloudZero / Finout quote. Not in the digest. |
| Stripe Connect blended cost | 1.6% of notional | **[SOFT→MED]** | The Stripe risk NDA conversation, month 1. |
| Baltic revenue / SGX price | ~£20M / ~£77M | **[SOFT]** | General knowledge, unverified. Check before quoting externally. |
| YC standard deal, 2026 | $125k/7% + $375k MFN | **[UNVERIFIED]** | ycombinator.com/deal. **Do not model dilution on my number.** |
| Turkish fully-loaded salaries | $50–62k/yr | **[SOFT]** | Two real offers. |
| Probe token pricing ($3/M in, $12/M out) | — | **[MED]** | Published frontier rates; rises if grade bands reference $15–18/M output SKUs. |
| Revenue per head at M48 ($506k) | — | **[SOFT]** | Flagged optimistic. At $350k, M48 headcount is ~124 and people cost rises ~$4M. |

**Three things this model does not attempt.** No FX exposure model, despite a TRY cost base against USD revenue — a material omission for a Turkish company and the biggest gap on the cost side. No working-capital or receivables timing, which for a services business on 30–60 day enterprise terms understates the cash need by roughly one month of revenue at any point. And no catastrophic guarantee event: a single $2M make-whole would consume the entire year-4 provision and half the reserve — which is exactly what the reserve is for, and exactly why metric 11 is watched weekly.

---

## Known model corrections

**Read this before quoting any number in this document, and before rebuilding `financial-model.csv`.** These are errors found in an adversarial audit of the package. Each is corrected in the prose above; **none of them has been rebuilt into the CSV.** The CSV is therefore known-wrong in the specific, bounded ways listed here, and the corrected figures below govern wherever they conflict with it.

### A. Structural — the CSV overstates Layer 2 revenue, and misstates both sides of the book

| # | Correction | Effect |
|---|---|---|
| **A1** | **The guarantee levy is missing entirely.** Doc 04 §7 and doc 08 §4 both fund the Delivery Assurance Fund with **40 bps of notional on both sides of every trade (80 bps total)**, **diverted from the take rather than charged on top** — published pricing stays 6% buyer / 3% seller. The CSV has no levy line. | **Net take to T&E is 8.2% at launch against the 9.0% published schedule, not 9.0%** (8.4% against the model's 9.2% realised blend), falling to **7.4% net** at M48. Over 48 months the levy diverts **$1,246,343** — **9.5% of the $13,084,497 cumulative Layer 2 take line**, and **$1,064,276 in Y4 (9.6% of Y4 take)**. **The CSV's Layer 2 revenue line is ~9.5% optimistic across the whole horizon.** |
| **A2** | **Seller stranding is modelled as a growing annuity.** Listings per seller per month rise 1.20 → 1.90 and lot notional $85k → $175k, applied to every seller regardless of tenure, forever. Stranding is an event per commitment tranche. | At **30%/yr decay after a seller's first twelve months**: 48-month cleared notional **$155.8M → $149.4M (−4.1%)**; Y4 notional **$133.0M → $126.8M (−4.7%)**; Y4 Layer 2 revenue **−$521k**. The damage inside the window is small only because the seller base is young; extrapolated, the gap is **−16% at M60 and −26% at M72**, which is where the terminal value lives. See §7 driver 4. |
| **A3** | **The Layer 1 revenue line is exposed to a dated policy cliff.** Microsoft: from **1 February 2027 = model month M6**, reservations for savings-plan-supported services become non-exchangeable except for one final exchange if purchased before that date. Azure reservation exchange is one of six Layer 1 plays and runs in the model to M48 undecayed. | Cumulative Layer 1 revenue of **$5,977,056** is optimistic to the extent it is Azure-weighted. The pre-M6 window is worth **more** than modelled — and it is five months long, not seventeen, so the undecayed M7–M48 Azure line is optimistic across the entire modelled period rather than its back half. Not quantified — the Azure share of engagements is unknown until the first five close. |
| **A4** | **Layer 2 notional is modelled gross, with zero substitution from Layer 1.** Every dollar the desk restructures, re-scopes or reallocates in place is a dollar that never clears on the venue — the desk recovers ~55% of stranded exposure bilaterally, and **Layer 2 only ever sees what the desk could not fix.** The CSV grows both lines in parallel as if they draw on disjoint inventory. They draw on the same book. See `13-resolving-the-open-tensions.md`, Tension 6. | **Directionally, and this is an estimate rather than a rebuild.** Cumulative Layer 1 revenue of **$5,977,056** at a 15% success fee implies **~$39.9M of recovered value** over 48 months. If one third of that would otherwise have listed and cleared, Layer 2 loses **~$13.2M of notional against the modelled $155.8M — an ~8.4% haircut**, worth **~$1.10M of cumulative take (~8.4% of the $13.08M Layer 2 take line)**. Bounding it: **25% overlap ≈ −$10.0M notional / −$0.84M take (−6.4%); 50% overlap ≈ −$19.9M / −$1.67M (−12.8%)**. And the timing is worse than the average implies — the overlap peaks around **M19–M30**, when the desk book is mature and the venue book is new, so the substitution lands precisely in the window the venue is trying to prove liquidity in. **Layer 2 notional should be modelled net of Layer 1 recoveries, with the routing rule doing the split:** commitments whose *volume* is the problem go to the desk, commitments whose *price* has moved go to the venue, because a desk cannot fix a bad price. Belongs in §7 alongside driver 4 (seller decay). |
| **A5** | **Cross-grade Register customers count on *both* sides of the book, and the model counts them on neither properly.** Buyers are hard-coded at **3.1× sellers** (CSV rows 20–21: 2.0/6.2 at M19, 122.0/378.2 at M48) as an independent population with no funnel, no CAC and no channel. But nobody is simply "long capacity": enterprise LLM spend splits roughly Anthropic 40% / OpenAI 27% / Google 21% and almost nobody commits to all three, so the typical Register customer is **long a committed grade and short an uncommitted one simultaneously** — and the Register report reveals both legs on the same screen. See `13-resolving-the-open-tensions.md`, Tension 4. | **Two errors in opposite directions, and they do not cancel.** *(i) The buy side from the existing base is understated:* the model credits Layer 0 customers as sellers only, so the ~zero-CAC buyer population — the strongest source of buy-side flow in the analysis — appears nowhere. *(ii) The separate buy-side funnel is overstated:* at M48 the model needs **378.2 buyers** against a paying Register base of **194.2**, of which **122** are already counted as sellers. If cross-grade conversion supplies even the seller cohort as buyers, **~32% of the modelled buyer count is already acquired**, and the net-new buy-side funnel is **~256 rather than 378** — with the residual, not the total, carrying acquisition cost. The fix is to decompose the buyer line into **cross-grade conversions (≈zero CAC) and net-new acquired buyers (real CAC)**, and to stop deriving buyers from a fixed multiple of sellers. Revenue impact is small — buyer membership is $2,400/yr — but the **S&M line and the fill-rate plausibility both move materially**, and fill rate is what §7 driver 2 is most sensitive to. |
| **A6** | **Desk compensation is modelled as a single incentive on recovered value.** A desk paid only on bilateral recoveries has a standing incentive to keep flow off the venue — **which is exactly how a broker-owned exchange dies**, and it is the mechanism behind A4 rather than an unrelated governance point. | **A cost-line change, not a revenue one.** Desk comp must be **split between recovered value and venue-routed volume**, so the desk is indifferent to where a deal clears. Expect the blended cost of the Layer 1 revenue line to rise — a variable component that previously attached only to the ~$39.9M of recoveries now also attaches to routed notional — while the A4 haircut shrinks by whatever the split actually recovers. **These two corrections must be modelled together or the second looks like pure cost.** Design in `09-operating-plan.md`; unquantified until the first five desk engagements produce a real close rate on each limb. |

### B. Arithmetic and labelling — corrected in the prose above

| # | Was | Is |
|---|---|---|
| **B1** | People cost "$15.30M — **68% of spend**" against a $31.76M table | **48% of total spend** ($15.30M ÷ $31.76M). 68% is people as a share of **operating expense** ($15.30M ÷ $22.64M). Both are true of different denominators; the table's denominator is total spend. Propagated fix in `09-operating-plan.md` §2. |
| **B2** | Rejecting the SUM distinction "halves the SUM line — **$5.4M** of cumulative revenue" | The **entire** 48-month bps-on-SUM line is **$1,330,494**. Halving it costs **~$665k**, ~1.8% of total revenue. |
| **B3** | "At M36 the **platform fee** is $412k/mo" | **$412,278 is total Layer 0 revenue** at M36. **Platform SaaS is $367,010**; bps is **$45,268**. |
| **B4** | Layer 3 "**$7.35M** run-rate" at M48 (two occurrences) | **$7,052,400** ($587,700 in M48 × 12). |
| **B5** | Layer 2 "**9.0%** blended at launch" | **9.2%** (CSV row *ASM Layer2 — take rate on cleared notional*: 0.0920 at M19 → 0.0820 at M48). The **9.0%** figure is the *published fee schedule* (6% + 3%), not the modelled blend. Both are gross of the A1 levy. |
| **B6** | "T&E reaches a $1.5M run-rate at **M19**" | Crosses at **M20**. M19 annualises to **$1,494,175** — *below* $1.5M. **M20 ($1,684,346) is the first month above the line.** |
| **B7** | Y4 penetration reported only as "**1.9% of economic SAM**" | Against the **legally-transferable pool ($0.5–1.5B)** — the denominator that actually binds — Y4's $133M of cleared notional is **8.9%–26.6%**. Lead with that; the economic-SAM figure is the flattering one. |
| **B8** | Guarantee reserve: "**$5M** funded at Series A (M28)" | **$5M is a target reached ~M50** on base-case volumes. The modelled reserve at 8% of trailing-three-month notional is **$174,944 at M28** and **$4,232,277 at M48**. Corrected in doc 08 §4. (Doc 04 §7 carries no $5M figure — do not cite it for this.) |
| **B9** | Per-buyer guarantee cap: flat **$250,000/month** against an aggregate cap of the Fund balance | **The lesser of $250,000 or 15% of the published Fund balance.** From Layer 2 GA (M19) to ~M30 the whole Fund is smaller than one buyer's old flat cap. Until the Fund exceeds **$2M (~M42)** the cap must be published prominently and the guarantee never marketed as uncapped. |
| **B10** | Surveillance priced at identity 4×/day, benchmark daily, throughput every 60s → **$2.134/route/day** | The canonical cadence (doc 04 §2.2) costs **$0.39–$1.04/endpoint/day** steady-state, **$0.67–$1.71** with forensics amortised. **The $2.134/day and the $911k, 48-month line are left standing as a conservative envelope** — see §2 cost-of-revenue (a). This is the one correction that makes the model *more* conservative, not less. |

### C. Net effect, stated plainly

The corrections that move money move it **against** the model: **A1 is a ~9.5% haircut to Layer 2 revenue across the horizon**, A2 is a further ~4–5% inside the window and materially more beyond it, **A4 is a further ~6–13% on the same line and is worst in the M19–M30 window**, A3 is an unquantified haircut to Layer 1, and **A6 raises the cost of Layer 1 revenue**. A1, A2 and A4 all bite the same Layer 2 take line and are broadly additive: on the mid case that stacks to roughly **a fifth off the modelled Layer 2 take**. B10 is the only one that moves the other way, and it moves a cost line worth $911k. **A5 is the only correction that is not simply a haircut** — it moves the buy side in both directions at once and mostly changes S&M and fill-rate plausibility rather than revenue. **A rebuilt CSV should be expected to come out below the figures in §4, not above them** — do not present §4's base case as audited until the levy, the per-tranche seller cohort model, the Layer 1→Layer 2 substitution and the decomposed buyer line are in it. Nothing here changes the shape of the business or the bear-case conclusion: the sequence still produces a real company on $11.6M in the bear case.
