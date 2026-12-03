# T&E — Market & Competitive Analysis

**26 August 2026** · Companion to `01-strategy-teardown.md` · All figures from `../research/00-digest.md`. Estimates flagged inline.

---

## 1. Market definition

### 1.1 The naive definition, and why it gets punished

The naive pitch: *inference spend is ~$85B in 2026, $250–400B by 2030; we take 10% of what flows through us.* Every number is real. The sentence is still wrong three ways, and a YC partner finds two of them in ninety seconds.

**It is the counterparties' market.** That $85B is revenue booked by providers under direct contracts; ~88% of enterprise LLM API spend sits with three vendors (Anthropic 40%, OpenAI 27%, Google 21%, Dec 2025). Claiming a share of it is claiming a share of your suppliers' P&L.

**The intermediation being priced is contractually void.** OpenAI: *"We prohibit and do not recognize any purported transfers, sales, gifts, or trades of Service Credits."* Anthropic: customers *"may not pay for, resell, or intermediate Claude usage on their end users' behalf."* Mistral §2.2(h) is verbatim identical to OpenAI §3.3(g). A TAM built on intermediating spend that seven of seven providers wrote a clause to void is a legal exposure with a dollar sign in front of it.

**The take-rate shape is wrong.** Where intermediation *is* permitted the price is already zero — Vercel AI Gateway 0% token markup, Cloudflare free direct, LLM Gateway 0% with your own keys.

The tell that a founder hasn't done the arithmetic is quoting the size of the thing they sit next to.

### 1.2 The actual market

Three adjacent markets, sequenced. Different buyer, budget line, and unit of account in each.

| # | Market | What is bought | Budget line | Unit of account |
|---|---|---|---|---|
| **1** | AI compute commitment management | Committed spend, projected consumption, projected stranded value and its expiry date | FinOps / cloud cost | Spend under management |
| **2** | Stranded-capacity recovery | Value recovered from commitments that would expire — restructured, reallocated, reassigned with consent | Procurement / cost avoidance | Value recovered × fee |
| **3** | Inference capacity clearing and price formation | A standardised, verified, enforceable claim on capacity, and the price it settles against | Trading / risk / market data | Notional × take; index licences |

**A market is defined by the budget line the cheque comes from and by what changes hands.** In market 1 nothing changes hands; in market 2 a commitment changes shape but not owner; in market 3 a claim changes owner.

**Negative definition.** Not the router/gateway market (consolidated, price ≈ 0, incumbent owned by Stripe). Not the grey relay market (§4b). Not GPU rental (SF Compute and the neoclouds; unit is a node). Not "an ad exchange for AI tokens" — the canonical intermediated market destroyed by undetectable fraud and quality substitution.

> **T&E makes AI compute commitments legible, transferable and enforceable.** The measurable market today is the waste inside enterprise AI commitments; the market being created is the clearing and price-formation layer beneath compute derivatives. The CFTC already named the gap: *"compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions"* (91 FR 54259, 21 Aug 2026).

---

## 2. TAM / SAM / SOM

### 2.1 TAM

| Measure | 2026 | Source | Counts |
|---|---|---|---|
| Merchant LLM inference revenue | $55–80B (mid $65B) | Digest §E | Revenue booked by API sellers |
| **Total inference economy incl. self-hosted** | **≈ $85B** | Digest §E | Above + enterprises running own weights |
| AI-optimized IaaS | $42.28B (from $21.53B, +96.4%) | Gartner, Aug 2026 | Infrastructure only |
| Enterprise genAI spend | $37B (2025), APIs $12.5B | Menlo Ventures | Enterprise buyers only |

**Use $85B**: stranding occurs wherever capacity is *committed*, and self-hosted reserved capacity strands exactly like API commitments.

### 2.2 SAM, line by line

Only committed capacity can strand.

```
  TAM                                        $85.0B    2026 total inference economy
  × share pre-committed                       ~30%     ESTIMATE
  = committed notional                       $25.5B
  × share of commitment unused                20–30%   ESTIMATE
  = stranded committed capacity           $5.1–7.7B
  + legally-transferable expiring credits    ~$0.4B    ESTIMATE
  ──────────────────────────────────────────────────
  = ECONOMIC SAM                          $5.5–8.1B    (midpoint ~$6.8B)
    of which legally transferable TODAY   $0.5–1.5B    (midpoint ~$1.0B)
  ──────────────────────────────────────────────────
  LOCKED BY CONTRACT, NOT ECONOMICS       $4.0–7.6B    ≈ 85% of economic SAM
```

**~30% pre-committed is an estimate.** Flexera 2026: 45% of *organisations* use AWS RIs, 48% Google CUDs — orgs, not spend. CoreWeave books **96% of revenue from take-or-pay**; BCG measures **92% of new data-centre capacity pre-committed before construction**, 1% vacancy. Commitment share is far higher at the infrastructure layer than the API layer; 30% is a blended judgement.

**20–30% unused is an estimate.** Flexera 2026: **29% of IaaS/PaaS spend wasted, first uptick in five years, attributed to AI workloads.** Cast.AI observes GPU utilization **as low as 5%** — a biased sample and a floor, never quote it as an average. Reserved-throughput products manufacture stranding by design: Bedrock Provisioned Throughput bills hourly regardless of use, Vertex GSUs charge the full term on early cancellation, OCI has a 744-hour floor, Azure reservation cancellations refund to the original payment instrument (card, or the next invoice on MCA wire) and are capped at **$50,000 per rolling 12 months across all reservations on a billing profile or enrolment** — reservations-wide, not PTU-specific.

**The weakest number, named:** *what share of issued credits expires unused* — **no public data exists.** Working estimate 40–60%; everything derived inherits that softness. AWS Activate has issued **>$6B cumulatively, ~$1B/yr since 2020**; OpenAI and Anthropic disclose nothing.

### 2.3 The gap between economic and legal SAM *is* the business

**~85% of the economic SAM — $4.0–7.6B — is stranded for legal reasons, not economic ones.** The capacity exists, the buyer paid, both sides would trade, and seven providers wrote the same clause. Finout closes the loop: **no AI vendor discloses whether unused committed capacity rolls over or is forfeited**, and utilization visibility is broken across every provider.

Each point of that gap converted from locked to transferable is worth **$40–76M of notional**, or **$4.0–7.6M of annual revenue at a 10% take**. That is the Layer 1 provider-consent work, priced. IPv4 says conversion is achievable and says who captures it: **registry policy liberality determines where liquidity migrates** — RIPE (24-month hold, no needs test) absorbed +6.8M addresses in 2025; LACNIC, which bans leasing, had its steepest-ever outflow. The 2024 transfer market cleared 752 transactions and ~$60.6M.

### 2.4 SOM — year three

```
  Economic SAM midpoint     $6.8B
  × penetration by year 3    3.5%   AGGRESSIVE — the model's boldest assumption
  = notional cleared        $238M
  × take rate                 10%   StubHub-class, not CME-class
  = revenue               ~$23.8M   (digest band $11–34M — cited from the digest, **not** reproducible from "2–5% at 8–12%", which gives $10.9–40.8M; see `06-business-model-and-financials.md` §3)
```

**3.5% penetration by year three of a market that does not legally exist today is more aggressive than the TAM, the take rate or the stranding share.** Present it as such and you get credit; present it as conservative and you lose the room.

**Why 10% and not 5bp.** Take rate is inversely proportional to standardisation × turnover. CME earns **$0.707/contract** (~0.007bp on rates) because the exposure turns over hundreds of times a year and is almost never delivered. StubHub earns **20.4%** (FY2024: $1.771B on $8.68B GMS) because a seat is consumed once. AWS RI Marketplace 12%; SF Compute ~10%. Delivered inference is a StubHub asset. The turnover multiplier appears only at Layer 3, on a cash-settled contract.

### 2.5 BCG top-down cross-check — defend the smaller number

BCG: **$140B/yr of "dark value"**, recoverable slice = GPU-hour rental **$22–34B** + end-user tokens **$32–46B** = **$54–80B**. Bottom-up SAM is ~10% of that, because they measure different things: **BCG measures value created system-wide**, most of it captured by the holder optimising in place, so nothing changes hands. **SAM must be notional that changes hands** — the only base a take rate applies to. BCG's $54–80B therefore sizes the **Layer 0/1** opportunity (a fee on value recovered in place); $5.5–8.1B sizes **Layer 2** (a take on notional that clears). Defend the smaller figure: a skeptic assumes you inflated, and CFTC Appendix C's deliverable-supply test explicitly excludes supply *"committed for long-term agreements."*

**Consequence — and a disagreement with the strategy doc.** The ~$23M year-3 figure is a *Layer 2* number. It applies a clearing take to cleared notional and so excludes Layer 0 and Layer 1 revenue by construction — the two lines addressing the $4.0–7.6B of legally-locked SAM. Illustrative only: 1% of $25.5B committed notional under measurement = **$255M SUM**, at 1–2% of SUM = **$2.5–5.1M ARR**, with no transfer, custody or permission. A Layer 1 account: $8M commitment, 25% stranding, half recovered, 15% fee = **$150k**. Neither is in the $23M.

### 2.6 Soft-number register

| Number | Used | Hardness |
|---|---|---|
| Share of AI spend pre-committed | ~30% | **Estimate** — blended judgement |
| Share of commitment unused | 20–30% | **Estimate** — anchored on Flexera 29% |
| Credits expiring unused | 40–60% | **No public data exists.** Weakest number in the analysis |
| Legally-transferable expiring credits | ~$0.4B | **Estimate** |
| Year-3 penetration | 3.5% | **Assumption**, the most aggressive one |
| Turkish LLM API spend 2026 | $32–80M | **Estimate** |
| Affordability gap (TR 4–8×, IN/NG 10–20×) | — | **Estimate** |
| Cast.AI 5% GPU utilization | 5% | **Biased sample** — floor, not average |
| Take rate | 10% | Benchmarked (SF Compute ~10%, AWS RI 12%, StubHub ~19–20%) |

---

## 3. Market timing

| Date | Event | Significance |
|---|---|---|
| Oct 2025 | H100 one-year contract $1.70/hr | Baseline for the reversal |
| **10 Dec 2025** | **CFTC withdraws actual-delivery guidance**, nothing replaces it | *CFTC v. Monex* now governs; product rules change |
| Mar 2026 | Helicone → Mintlify; OpenRouter reseller purge (Gemini/Claude 403'd downstream) | Gateway consolidation; resale actively enforced against |
| **Mar 2026** | **H100 one-year $2.65/hr — +56% in five months** | "Prices only go down" starts dying |
| **19 May 2026** | **ICE × Ornn GPU Compute Futures on OCPI announced** | Second exchange commits to a compute benchmark |
| **Jul 2026** | **CoreWeave +25% list price, "effectively sold out," 96% take-or-pay** | Supply is tight — stranding is downstream, at buyers |
| 19 Jul 2026 | Forward curve in backwardation across B200 / H100 / A100 | A term structure exists to trade |
| 23 Jul 2026 | Unpinned OpenRouter routing serves different quantizations; up to 16.6 benchmark points; a NeurIPS 2025 result invalidated | Verification is now a documented public problem |
| **6 Aug 2026** | **DeepSeek announces "significant increase,"** guidance 2–3× | Increases are industry-wide, not vendor-specific |
| **14 Aug 2026** | **Touchmark launches (YC S26)** | The forward layer has an occupant |
| Aug 2026 | Okta de-anonymises Poison Claude and ecomagent.in; OpenAI sub2api crackdown; **H100 range $2.19–$11.06** (5× on an identical SKU) | Grey supply dismantled; dispersion extreme |
| **19 Aug 2026** | **CFTC Release 9286-26 — compute derivatives docket CFTC-2026-1850** | The regulator names the gap in writing |
| **19 Aug 2026** | **Stripe acquires OpenRouter ~$7.5B**, 82 days after a $113M Series B at a $1.3B valuation | The routing layer is settled — it is payments |
| 21 Aug 2026 | 91 FR 54259; 23 questions; **comments due 20 Oct** | 55 days from today |
| **1 Sep 2026** | **Sonnet 5: $2/$10 → $3/$15 per M (+50%)** | A scheduled step-increase, six days away |
| **5 Oct 2026** | **CME × Silicon Data H100/B200 Rental Index Futures list on NYMEX** — announced by CME, **pending regulatory review** | Compute becomes a commodity in practice |
| **20 Oct 2026** | **CFTC comment window closes** | Highest-leverage free action available |
| **CY2026** | **Gartner: inference $23.3B (55%) vs training $19B (45%) — crossover** | Workload flips capex-shaped → opex-shaped |
| **2027–29** | **Rubin: up to 10× lower cost-per-token vs Blackwell.** Hopper fleets uneconomic, dollar commitments survive | The inventory arrives, on a schedule |

**Demand clock — 2026 is the crossover year.** Training is capex-shaped and lumpy; inference is opex-shaped and continuous. Working's condition for a non-storable commodity is that hedging demand come from a *flow* — a party with a fixed-price obligation against a floating exposure — and that flow does not exist while spend is training-dominated. This year it isn't; from 2027 it is 59%.

**Price clock — the strongest objection died in nine months.** A year ago the killer was Odlyzko's bandwidth finding: IP transit fell ~61%/yr, and *nobody hedges a price that only goes down.* Now: Sonnet 5 +50%, DeepSeek 2–3×, GPT-5.4 +25%, Gemini 3.1 Pro long-context $2→$4 in / $12→$18 out, CoreWeave +25%, H100 one-year +56% in five months, spot +10% in four weeks. Silber's condition — high volatility plus a large cash market — is now satisfiable. The discipline: **price per unit of capability falls forever; price of a specific SKU does not.**

**Regulatory clock — open, shuts 20 October.** The CFTC states compute *"may not yet exhibit certain of the characteristics of commodities... including fungibility, standardization, and sufficient liquidity"* and, the sentence to build a company around, that *"certain published compute price series are constructed from posted rates that compute capacity providers themselves administer."* Chairman Selig: *"America cannot win the AI race without a robust derivatives market for compute."*

**Supply clock — set for 2027–29, not yet fired.** Rubin strands Hopper economics while the dollar obligations survive. **The inventory does not exist yet** — the argument for measuring now and clearing later, and against waiting, because the venue already operating when the pool arrives wins it.

**Why not two years ago:** prices fell monotonically, inference was a minority of spend, no exchange had listed a compute contract, no docket existed, routing was an unresolved landgrab with ten entrants. **Why not two years from now:** CME and ICE will be settling against somebody's index, the standardisation vocabulary will be set, and the Rubin stranding will be absorbed by whoever is already measuring it. An index nobody settles against is a blog.

---

## 4. Competitive landscape

| Tier | Player | What they own | Economics | Status |
|---|---|---|---|---|
| **A. Routers** | **OpenRouter → Stripe** | 8–10M devs, 10T+ tokens/day, 400+ models, 80+ providers, rankings dataset, stealth-launch channel | 5.5% on top-ups, **0% on tokens**; ~$140M annualised (Sacra est.) | Acquired **~$7.5B**, 19 Aug 2026 |
| | Portkey | 500B tokens/day, $180M+ SUM, 24k orgs | — | → Palo Alto, 30 Apr 2026 |
| | Helicone · Unify · Martian | 14.2T tokens lifetime / — / — | — | Absorbed or dead |
| | LiteLLM | Open source, 17 FTE | $6–7M ARR, profitable | Alive; TeamPCP breach |
| | Requesty · Not Diamond | 25k devs / coding-agent routing | 5% / $0.05 per M | Niche |
| | Vercel · Cloudflare · LLM Gateway | Distribution | **0%** | **The price of routing is zero** |
| **B. Grey relays** | Chinese 中转站 (one-api/new-api) | 3.6M monthly visits, top 10 | 94–98% off | Growing, under attack |
| | aicredits.co · AICreditMart · getaiperks | Western broker sites | 40–60% off | Transferability claims are false |
| **C. Forward / derivatives** | **Touchmark** (YC S26) | 1B-token forwards, RFQ board, secondary market, "best-in-class" resolution, ex-CFTC counsel | Undisclosed; up to 30% off spot | Launched 14 Aug 2026 |
| | **SF Compute** | CLOB, node unit (8×GPU), resaleable positions | **~10% take**; $40M A, ~$300M | Working; 13× revenue growth |
| | **Silicon Data → CME** | SDH100RT…SDLLMTK on Bloomberg, forward curve, 95% neocloud coverage | $4.7M seed (DRW, Jump) | Futures announced **5 Oct**, pending regulatory review |
| | **Ornn → ICE** | OCPI — first index from printed transactions only | — | Announced 19 May |
| | Xing "SIT" | Paper design: 1M SIT/contract, MMLU/HumanEval/GSM8K floors | — | Targets 2027–28 |
| **D. FinOps** | **Finout** · Vantage · CloudZero · Flexera | Cloud cost visibility; **Finout published the AI-commitment gap** | SaaS | Live; own the adjacent wedge |
| **E. Providers** | AWS | **RI Marketplace** — the only provider-sanctioned market in this shape | **12% of upfront**, seller-side | Live, deliberately capped |
| | OpenAI · Anthropic · Google · Microsoft | The underlying, and the clause that voids transfer | — | Hostile to transfer |
| **F. Anti-market** | **Vectoral** | Fingerprints and blocks resale traffic on providers' endpoints, 30ms classification | Abuse feed sold to providers | **Partner, not competitor** |

**(a) Routers consolidated out because routing is a feature.** Eighteen months, ten-plus simultaneous launches (Payments Dive), and by August 2026: one $7.5B acquisition, two absorptions, two deaths, one profitable OSS survivor at $6–7M ARR. Every survivor converged on 5–5.5% on credit top-ups and zero markup on tokens; three funded operators undercut even that at 0%. Switching cost is one environment variable, and with no inventory, no credit intermediation and no verification there is nothing to be paid for. The only durable asset built in the category was a **byproduct** — OpenRouter's public rankings dataset and the stealth-model launch channel. Stripe did not buy a take rate; it bought **position in the flow of funds** plus the one dataset that compounds. **That is Layer 0's thesis stated as a competitor's post-mortem.**

**(b) Grey relays are a fraud channel, not a competitor.** Their supply is criminal, so it cannot be competed with, bought, or regulated into legitimacy: industrial free-trial abuse (105,000+ brute-force signups from 251 bot IPs at one service), stolen cards, denial-of-wallet, and credential harvesting at scale — TeamPCP's Trivy compromise shipped backdoored LiteLLM builds harvesting provider keys across ~2,488 corporate domains and ~434,000 pipeline runs. Stripe: **one in six new AI-company signups is fraudulent**; Radar blocked 3.3M risky signups across eight AI companies in one month. The price proves the provenance — ~$3,333 of Anthropic credit for ~$59 is documented, and no seller with a real cost basis clears at 6 cents. The product is also fake roughly half the time: CISPA Helmholtz, 17 relays, LLMmap fingerprinting, **45.83% failed model-identity verification** (a "GPT-5" endpoint routing to GLM-4-9B); UCSB, ~428 routers, **9 injecting malware, 17 exfiltrating credentials.** Stripe Radar, Okta and Vectoral are dismantling them, plus provider KYC. **The one way they compete is by anchoring the buyer's reference price** — Arbinet lost partly to exactly this, since grey routes via SIM boxes undercut the legitimate exchange and a compliant venue can never win on price. Sell what they structurally cannot: enforceable recourse, auditable provenance, an Article 28 GDPR DPA, legal defensibility. If a listing is **60% below the prevailing T&E index for the same (G,R,D)**, it is stolen — the baseline is the index, never provider list, since legitimate prepaid acquisition already runs at ~0.30 × on-demand list.

**(c) The forward and derivatives layer has a hole exactly where T&E proposes to stand.** CME has announced Silicon Data H100 and B200 Rental Index Futures for NYMEX on **5 October**, **pending regulatory review**, cash-settled to Silicon Data hourly indices, one contract = one month of GPU rental, with strong coverage (95% of neoclouds, 100% of hyperscalers, 80% of the global rental market). Ornn / ICE announced OCPI futures on 19 May, methodologically better because it is built only from printed transactions. Two facts break the tier open: the CFTC criticised the construction of published compute price series *by name* in the Federal Register, and **Ornn and Silicon Data disagree materially on the same GPU on the same day** — settlement risk on either contract is currently unmanageable, and both exchanges own that problem. The Baltic solved this with a daily panel of ~42 shipbrokers who are **participants in the physical market but not counterparties to the derivative**, administrator separate from traders; IOSCO P7 requires inputs *"anchored by observable transactions entered into at arm's length"*; Appendix C requires third-party index safeguards including *"lock-downs, prohibitions against derivatives trading by employees."* And **BIFFEX**, written on a composite index, died around 2002 while route-specific FFAs thrived — **a single "AI compute index" fails the way a composite freight index failed.** Decompose to grade × window × data class × region. SF Compute sits in this tier on a different asset (the node, $/node/hr, ~10% take) and supplies the best operating lessons — UEFI firmware standardisation, automated LINPACK burn-in, "this-or-better" specs, automated SLA refunds on hardware failure.

**(d) FinOps incumbents own the adjacent wedge and the buyer.** Finout, Vantage, CloudZero and Flexera hold cloud cost visibility, the practitioner relationship and the billing integrations — the most likely party to ship a competing Layer 0, and the reason Layer 0 is a land-grab with a closing window. **Finout published the gap itself**, which is when the clock started. Three reasons they may be slow, each a head start rather than a barrier: their data model is billing-shaped (resources, tags, accounts) while AI commitments live in Order Forms, PTU reservations and GSU consoles where expiry dates never appear in a billing export; their buyer is the cloud FinOps team, not whoever signed the Anthropic Order Form; and projected stranded value requires consumption forecasting against a commitment, a different product from cost allocation. This is the thinnest defensive claim in the document — do not oversell it.

**(e) The providers are the largest competitive risk, and the one most founders under-model.** They have built this once and capped it deliberately: the AWS RI Marketplace trades only the remaining prepaid upfront balance while AWS keeps the recurring revenue — **12% take, $50,000 and 5,000-unit lifetime caps that "can't be increased," US bank account required, AWS India excluded, Standard RIs only, volume-discounted RIs barred since Jan 2024, third-party RI/Savings Plan transfers banned outright effective 1 June 2025.** Read the caps to learn whether you are being offered a business or a feature. The issuer arc is documented and non-linear: ticket resale ran hostile (Ticketmaster sued 2007, the Yankees sued 2013) → co-opt (MLB made StubHub its official reseller in 2007) → compete-and-capture (TM+, Verified Fan, non-transferable tickets, dynamic pricing to take the resale premium at the primary). Assume the same arc, and that step three is where the money goes. **But one thing no provider can ever do, and it is the foundation of Layer 3: a provider cannot credibly publish the price of its own product** — the CFTC's stated objection to the existing indices, IOSCO P7's arm's-length requirement, and the Baltic's separation of administrator from traders all say so. **The largest potential competitors are excluded by governance from the one asset that compounds.** One provider instrument is already exchange-compatible: **OpenAI Guaranteed Capacity** — up to 1B tokens/minute, 1–3 year terms, **not model-locked, portable across model families and clouds.** If anything trades first, it is this.

---

## 5. Touchmark

**Facts.** YC S26, launched **14 August 2026**. Unit: **1 billion tokens on a named model with a delivery window**, up to 30% off spot, deeper for earlier commitment. An **RFQ board** where buyers post model/volume/window/throughput and providers compete. **A secondary market where buyers resell unused capacity.** **"Best-in-class" contracts resolving into whichever model tops a public benchmark at delivery.** Supply from **Wafer** and providers monetizing idle GPU, skewed to Chinese open-weight (Kimi, GLM, Qwen). Founders Ilia Bolgov (Imperial, ex-Revolut) and Roman Yanushevskyi (IOI gold, ex-Citadel Securities quant). Regulatory and trading-rule design by **Tölt Strategies, founded by Dorothy DeWitt, former Director of the CFTC's Division of Market Oversight.** Take rate undisclosed.

**What is smart.** (1) **Supply-side sourcing dissolves the legal problem** — a provider selling its own idle capacity has full title: no ToS violation, no void transfer, no revocation risk. The best decision in the company, and exactly the one T&E's original framing did not make. (2) **"Best-in-class" resolution is the right answer to SKU churn** — OpenAI gives preview models as little as **two weeks'** deprecation notice, so resolving into whichever model tops a benchmark at delivery is grade-referencing, the insight that lets a barrel from a dozen fields deliver against one WTI contract. (3) **They hired CFTC market-oversight leadership before launching**, the same month the docket opened. (4) **The RFQ board is the right cold-start mechanic** — one-sided liquidity is enough to print a price without a two-sided book, the trap that killed the bandwidth exchanges. (5) **1B tokens filters out retail and grey supply.**

**What is exposed.** (1) **Their supply mix carries the market's highest identity-verification burden and no venue-measured verification has been published** — Chinese open-weight is the exact substitution vector CISPA found in the wild. And buyers with data-residency, export-control or procurement constraints cannot take Chinese-hosted capacity at all, which removes most regulated demand from their addressable set. (2) **A named-model contract inherits every fungibility problem**: "1B tokens of model X" underspecifies at least thirteen independently varying attributes — quantization (up to 16.6 benchmark points), context tier, cache state, batch vs real-time, throughput, TTFT, rate-limit tier, reasoning-token billing, data-handling terms, region — the legitimate published spread on the same nominal token on the same nominal model is **~44×**, and tokenizer differences mean **a token is not a consistent unit of work.** "Best-in-class" fixes durability, not the unit. (3) **They have no index** — "best-in-class" imports a third party's benchmark methodology and its manipulation surface, and nothing transaction-anchored exists to mark a position or settle a dispute. (4) **The secondary leg carries T&E's exact legal problem** — reselling a *buyer's* unused capacity is the transfer providers declare void, unless consent was granted at issuance. (5) **Deliverable supply cuts both ways** — Appendix C excludes supply *"committed for long-term agreements,"* so their idle-GPU inventory passes that gate and T&E's committed inventory does not, which is why the cash-settled route matters more for T&E.

| | **Touchmark** | **T&E** |
|---|---|---|
| Inventory originates | **Supply side** — provider idle GPU, Wafer | **Demand side** — buyers' stranded commitments |
| Natural short | A provider with unsold capacity | An enterprise holding a take-or-pay it will strand |
| Customer's problem | "I want capacity cheaper" | "I am wasting money I already spent" |
| Buyer persona | Head of AI Platform / Infra | FinOps lead, procurement, CFO — then platform |
| Legal problem | Solved at origination | **The entire business** — what Layers 0/1 convert |
| First product | A forward contract | A measurement product |

**Head-on competition loses — say it out loud.** On their ground, a forward contract on inference tokens, T&E loses on every axis available today: they launched first, they have supply, their contract is legal by construction while T&E's original framing was void by construction, they have a former CFTC Division of Market Oversight Director writing their trading rules, and their team pairs a Citadel quant with a Revolut operator. From Istanbul, pre-revenue, with no counsel and no supply, a worse forward contract is not a strategy. **The only winning entry is beneath them.**

**The co-existence case.** They need three things they do not have: a settlement and marking reference that is not a third-party leaderboard; independent delivery verification for the supply mix that most needs it (LLMmap, KBF, Model Equality Testing, continuous throughput/TTFT probing, TEE attestation where supported, run as a venue function on every seller — Arbinet's route-quality rating rebuilt for inference, which nobody in this market runs); and demand-side inventory, without which their secondary market is thin by construction — and T&E's Layer 0 book *is* demand-side inventory. Their ex-CFTC counsel makes them the party most likely to understand why a venue cannot credibly administer the price it trades on. **Treat Touchmark as the first named anchor for the T&E Index methodology, not as a target.**

---

## 6. Positioning map

The discriminating axes are **how far along the market-formation chain a player operates** (measure → recover → clear → price) and **whether anything is physically delivered.**

```
FINANCIAL  ▲
(nothing   │  Silicon Data ●             │                        │  ● CME × Silicon Data
transfers; │  (SDH100RT…SDLLMTK,         │                        │    (NYMEX, 5 Oct 2026, pending reg. review)
cash       │   posted-rate inputs)       │                        │  ● ICE × Ornn (OCPI)
settles)   │  Ornn ●                     │                        │  ● Xing "SIT" (paper)
           │  (printed transactions)     │                        │  ◇ T&E Index → exchange
           │                             │                        │    (Layer 3, mo 24–48)
           ├─────────────────────────────┼────────────────────────┼──────────────────────
           │  ◇ T&E Register (Layer 0)      │  ◇ T&E Desk (Layer 1)  │  ◇ T&E Clear (Layer 2)
           │    mo 0–9                   │    mo 6–18             │    mo 12–30
           │                             │                        │
           │  Finout ●   Vantage ●       │  (restructure with     │  ● Touchmark
           │  CloudZero ● Flexera ●      │   provider; reallocate │  ● SF Compute
           │                             │   internally; consented│  ● AWS RI Marketplace
           │  ── nobody measures AI      │   reassignment)        │  ● grey relays
           │     commitments today ──    │  ── nobody at all ──   │  ● OpenRouter / Stripe
PHYSICAL   │                             │                        │    (routing ≠ clearing)
(capacity  ▼
delivered)
           MEASURE ────────── RECOVER ────────── CLEAR ────────── PRICE / SETTLE  ▶
```

**The bottom-left cell is empty and cheapest to occupy.** FinOps tools sit adjacent but measure billing, not commitments. It needs no provider permission, holds no funds and transfers nothing, so every legal problem in the teardown is irrelevant to it. **The RECOVER column is entirely unoccupied** — there is no company between "here is your cloud bill" and "here is a forward contract," and that column is a services business with no inventory risk. **Everything in the top row has a benchmark problem; everything bottom-right has a verification problem.** T&E runs left-to-right along the bottom, then turns up at the right edge — the EPİAŞ sequence (balancing 2006 → day-ahead 2009/2011 → intraday 2015 → gas spot 2018 → futures 2021). **Physical spot first, derivatives six years later, never the reverse.** No successful exchange in the research started with the derivative.

The second map is the one that separates T&E from Touchmark, and it carries the warning.

```
                    PRINCIPAL — HOLDS INVENTORY RISK
                                  ▲
    grey relays ●                 │              ● Raise (gift-card resale)
    (buy stolen, resell)          │                (~12% cut, ~$1B valuation 2016;
                                  │                 retreated from consumer resale)
                                  │              ● Cardpool — a separate company
                                  │                (Blackhawk Network, not Raise;
                                  │                 cardpool.com no longer resolves)
    SF Compute ◐                  │              ● Enron Broadband desk
    ("we sell GPUs, we rent       │                (~300 trades in ALL of 2000;
      them to you")               │                 gross margin negative Q2 2001)
    ──────────────────────────────┼──────────────────────────────────▶
    SUPPLY-SIDE ORIGINATION       │      DEMAND-SIDE ORIGINATION
    (provider's unsold capacity)  │      (buyer's stranded commitment)
                                  │
    Touchmark ●                   │              ◇ T&E
    OpenRouter / Stripe ●         │              ● AWS RI Marketplace
    Silicon Data ●                │                (12%, $50k lifetime cap —
                                  ▼                 a feature, not a business)
                    AGENT — NO INVENTORY RISK
```

Every player except AWS originates from the supply side. T&E is one of two demand-side originators and the other is a provider's capped feature — an uncontested position, and the AWS precedent proves the origination works, since the RI Marketplace still runs at 12%. **The warning is the vertical axis:** everyone here who moved up it died of it — Raise lost to structural fraud against a thin spread — and **Cardpool is a separate cautionary case, not part of Raise:** it was **Blackhawk Network's** gift-card exchange, not Raise's, and its shutdown is a second independent data point rather than a detail of the first. Do not merge them; anyone who knows the category will notice — grey relays are being dismantled, Enron's broadband desk printed 1.2 trades a business day into a negative gross margin. Arbinet is the reference: it absorbed *credit* risk (paying sellers before collecting from buyers, ~88% of trading revenue credit-covered) without absorbing *inventory* risk.

---

## 7. Moats, ranked

Two are real, three are head starts, two are not moats at all.

**1 · The telemetry dataset — strongest, and it compounds.** Every Layer 0 integration yields per-customer, per-provider, per-model realised price, actual utilization against commitment, and dated expiry. Nobody else can assemble it: providers see one slice, FinOps tools see billing not commitment terms, routers see only routed traffic. It is the IOSCO P7 input — *"anchored by observable transactions entered into at arm's length"* — that Silicon Data and Ornn structurally lack. Two precedents: **OpenRouter's** rankings dataset was a byproduct that became the only asset in its category to survive commoditisation, and Stripe paid ~$7.5B for a company whose token take rate was zero; **the Baltic Exchange** monetises data subscriptions and licensing rather than flow, which is why it outlived the exchanges built on it. *Decay slow. Settle aggregated, anonymised telemetry rights in the standard contract on day one.*

**2 · Benchmark administrator status, once adopted — binary, and a race.** An index is worth exactly the notional that settles against it, and switching costs are measured in re-papering derivative contracts. The structural asset is the exclusion: **no provider and no trading venue can credibly administer this price**, per Appendix C's employee-trading prohibitions, IOSCO P7, and the Baltic's separation of administrator from traders. *No decay once adopted; worthless if someone else is adopted first. File the CFTC comment by 20 October; secure two named anchors before publishing v1.*

**3 · The verification layer — real, but narrower than it looks.** The primitives are public — LLMmap (~60 probe prompts), KBF, Model Equality Testing — and TEE attestation has a hard ceiling: it proves a weights hash ran and **cannot bind that hash to a closed-weight commercial model name.** What is defensible is the **reference corpus** — fingerprints accumulated across providers, versions, quantizations and regions over time, which nobody can backfill — plus the discipline of running it as a venue function continuously, which Arbinet did and nobody in inference does.

**4 · Provider consent, where obtained — highest value, lowest structure.** A relationship rather than a barrier: any provider that grants it to you can grant it to anyone. Structural only if exclusive. Cheapest entry point in existence: **Azure CSP indirect reseller status at $1,000 of trailing-twelve-month CSP revenue.**

**5 · Regulatory position — a filter, not a wall.** A CFTC comment on the permanent record, Turkish counsel, an IOSCO-compliant methodology and a binding marketing-constraints policy raise the cost of a serious entrant but do not stop a funded one. Touchmark already has more of this than T&E does.

**6 · Integration switching cost — modest, and mis-stated if called lock-in.** What matters is **position in the flow of information**, the same read as Stripe buying position in the flow of funds.

**7 · Not moats.** *Routing*: price is 0% at Vercel and Cloudflare, switching cost is one environment variable. *A matching engine*: well-understood software. *Liquidity subsidies*: Corkish, Holland & Vila (Bank of England WP 70) — **"liquidity is a consequence rather than a cause of contract success."**

---

## 8. Barriers to entry

**1 · The measurement work is unglamorous and slow.** There is no clean API for "how much did you commit and when does it expire." The data lives in negotiated Order Forms, PTU reservations, Vertex GSU consoles, Bedrock hourly billing that runs regardless of use, OCI's 744-hour floor, and PDFs. Nine months against non-standard artefacts is a real barrier because it is boring, not because it is hard.

**2 · You are asking a CFO to show you their negotiated rates.** Slow to earn, and what protects you once earned.

**3 · The legal work is expensive and specific.** CEA §2(c)(2)(D) and the post-*Monex* actual-delivery question after the CFTC withdrew its guidance on 10 December 2025. Howey, where you lose on marketing copy (*Munchee*), not structure. Money transmission — a 50-state MTL programme is **$1–3M and 18–36 months**, there is no federal agent-of-payee exemption, and New York has no clean version. Turkish FX rules requiring TRY denomination on TR↔TR service contracts. Delaware escheatment under *Texas v. New Jersey*. Touchmark hired a former CFTC DMO Director before launch; that is the going rate.

**4 · Provider relationships are earned, not bought.** Arrive as the party that raises their commitment renewal rate, or arrive as a reseller — and resellers got the OpenRouter treatment in March 2026, which "practically killed hundred of services in a day."

**5 · Index credibility cannot be shipped in a quarter.** IOSCO requires a published methodology, a documented hierarchy of inputs, an oversight function with genuine challenge, a cessation policy, independent audit and a **five-year audit trail.**

**6 · The honest counter-barriers.** Finout, Vantage or CloudZero can ship AI commitment tracking as a feature. Touchmark can add demand-side origination. Any provider can bless its own capped venue. OpenRouter now sits inside Stripe with the flow of funds and 8–10M developers. **None of that is blocked by anything above.** At seed stage the defensibility is an eighteen-month head start on a compounding dataset and a sequence nobody else is running — not a structural barrier. A founder who claims a moat and is wrong loses more credibility than one who claims a head start and is right.

**7 · Why it has stayed undone.** The value of measuring stranded commitment accrues to the *buyer* while the data sits with the *provider*, who has no incentive to surface it — breakage is revenue, exactly as for gift cards and airline miles. It becomes a purchasable product only when the waste is visible, and Flexera's 29% — **the first uptick in five years, attributed to AI workloads** — is the year it became visible.

---

## 9. Customer segments

| Layer | Segment | Profile | AI spend | Titles | Pricing |
|---|---|---|---|---|---|
| **0** | **A · AI-native scale-ups** | 50–500 FTE, Series B/C, inference is COGS | $200k–2M/yr | Head of Platform / Infrastructure, VP Engineering, first Finance Ops hire | $1–4k/mo *(estimate)* or bps on SUM; cycle in weeks |
| **0** | **B · Committed enterprises** | The **76% of large enterprises spending >$5M/mo on public cloud**; 45% use AWS RIs, 48% Google CUDs | $1M–50M/yr AI-attributable | **FinOps Lead / Director of Cloud Economics**, Head of Cloud CoE, CTO office, Category Manager for cloud & software | SaaS + bps on SUM; cycle 3–6 months |
| **0** | **C · Turkey / MENA beachhead** | Firms with existing Azure/AWS/GCP commitments — **24.1% of 250+ employee Turkish firms use AI** | $100k–5M/yr *(estimate)* | CTO, CIO, Finance Director | Discounted; design partners |
| **1** | Whoever signed the take-or-pay | Same accounts, different signatory | $5M+ commitments | VP Procurement / Category Manager, CFO or FP&A lead, Head of Platform for reallocation | **10–20% success fee on value recovered** |
| **2** | Sellers — structurally long | **CoreWeave's customers, not CoreWeave** (96% of its revenue is take-or-pay, capacity sold out); from 2027, Hopper-commitment holders | — | Head of Infrastructure, CFO | Take on notional |
| **2** | Buyers — structurally short | Spiky-demand AI natives, agencies, under-committed enterprises, emerging markets | — | Head of AI Platform, Head of Infrastructure; founders directly in emerging markets | Take on notional |
| **3** | Index licensees and traders | CME, ICE, any DCM listing compute; procurement teams; neoclouds; prop firms | — | Head of Market Data, Head of Procurement, PM/trader | Subscription + licensing |

**Layer 0.** B is the revenue segment, C the learning segment. C buys an audit-shaped product rather than a marketplace-shaped one because **over 60% of Turkish non-adopters cite legal uncertainty as their top barrier** — measurement answers that objection, a trading venue amplifies it. **Individual developers are explicitly out**: no commitment to measure, no budget line, and consumer sales drift toward the Reg E / CARD Act perimeter that B2B compute credits sit outside. The qualifying question is also the demo: *"How much AI commitment do you hold, when does it expire, and how much will you strand?"* Nobody can answer. That silence is the wedge.

**Layer 1.** Trigger events are the pipeline: renewal dates, quarter-end true-ups, a model deprecation that orphans a model-locked PTU or Provisioned Throughput reservation, an M&A event duplicating commitments, and from 2027 a Rubin-driven repricing. What is sold is service work needing nobody's permission — restructuring with the provider (Azure reservations exchange across region, term, deployment type and payment option — **the cliff is dated:** Microsoft's exchange-and-refund policy states that *“Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date”* — and **1 February 2027 is model month M6, not M18**, so the Azure limb of this play is a wasting asset; Vertex GSU scope can change; OpenAI Guaranteed Capacity is portable across model families and clouds), internal reallocation across business units, and provider-consented reassignment where negotiated. Illustrative: $8M commitment, 25% stranding, half recovered, 15% fee = **$150k from one account.** Cloud MSPs and resellers are distribution, not competition.

**Layer 2.** Sellers are the season-ticket-holder class — **structurally stranded inventory held by people not in the business of selling it.** The cleanest sale is the emerging-market buy side, where the affordability gap is **4–8× for Turkey and 10–20× for India and Nigeria** *(estimate)*: it converts capacity worth **$0 at expiry** into **$0.20–0.40 on the dollar**, and "recover something from a total loss" beats "get a better price" every time. Clip size must filter retail and grey supply — Touchmark chose 1B tokens; T&E's unit should be **reserved throughput over a delivery window at a measured capability grade**, not tokens.

**Layer 3.** Both listed contracts settle to indices that disagree with each other, which is itself the argument for a second reference. Trading interest is demonstrated — **DRW and Jump Trading co-led Silicon Data's seed.** Petzel's condition (a correlated liquid neighbour for spreads) arrives with CME's listing, announced for 5 October and pending regulatory review — so it arrives on that date or shortly after, not necessarily on it; Gray's (fluctuations mostly on the supply side) is supplied by GPU cycles and model release cadence. And the segment that never trades but pays: enterprises whose treasury policy prohibits derivatives, who consume the index as a procurement benchmark — a data subscription, which per the Baltic is the better business anyway.

---

## 10. What would falsify this

1. **The 2027–29 Rubin stranding does not materialise** because providers renegotiate rather than strand. Core thesis risk, not fully mitigable — T&E Register survives, the exchange thesis does not.
2. **Price increases reverse into monotonic decline.** Nobody hedges a price that only goes down; it is why bandwidth failed. Watch whether the 1 September Sonnet 5 increase and the DeepSeek repricing hold.
3. **Ornn and Silicon Data converge.** If the indices reconcile, the benchmark opening closes and Layer 3 loses its reason to exist.
4. **A FinOps incumbent ships commitment stranding as a first-class feature.** Fastest-moving of the four; the clock started when Finout published the gap.

---

*Consistent with `01-strategy-teardown.md` and `../research/00-digest.md` as of 26 August 2026. Estimates are marked. Where the underlying data does not exist — most importantly the share of issued credits that expires unused — it says so.*
