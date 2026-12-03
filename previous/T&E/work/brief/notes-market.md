# Notes: Market, Competition, Analogues, Why Now (T&E / Exchange of AI)

Slice owner: market size, competition, analogues, why now. Notes written 13 Oct 2026.

## 0. Sources and how to read these notes

Three files were read completely:

| Short name | File | Date / status |
|---|---|---|
| **02-market** | `docs/02-market-and-competition.md` | Dated **26 August 2026**. Companion to `01-strategy-teardown.md`. Says all figures come from `../research/00-digest.md` (not in this slice), "Estimates flagged inline." |
| **analogues** | `research/analogues.md` | Undated research report. Ten-case title, nine numbered sections (bandwidth and IPv4 share section 5). Contains the author's own "could not verify" flags. |
| **fungibility** | `research/fungibility.md` | Undated research report (mid-2026 sources; cites events to Aug 2026). Parts A to D plus a synthesis and a "gaps flagged" list. |

Provenance convention in these notes. The corpus in my slice does **not** use the [HARD]/[MED]/[SOFT]/[EST] bracket tags. It uses its own words: "ESTIMATE", "Assumption", "Biased sample", "Benchmarked", "No public data exists", and "(Flagged: I could not verify...)". Where I write a tag, it is the corpus's own word. Where the source states a number flatly with no hardness word, I write **untagged**. Where 02-market says a figure comes from "Digest §E" or similar, I record that as the source because the digest itself is outside my slice and I have not seen it.

Time warning for the deck writer. 02-market is 48 days old on 13 Oct 2026. Several "upcoming" items in it have now passed or are days away (see section 17). Do not copy "N days from today" phrases.

---

## 1. The market thesis in T&E's own words

**What T&E says it is (02-market §1.2, boxed statement):** "T&E makes AI compute commitments legible, transferable and enforceable." The measurable market today is "the waste inside enterprise AI commitments"; the market being created is "the clearing and price-formation layer beneath compute derivatives."

**The regulator's gap statement (cited in 02-market §1.2 and §3):** The US CFTC, in Federal Register notice 91 FR 54259 (21 Aug 2026), said that "compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions." (Corpus quotes it; source: 02-market §1.2.) CFTC Release 9286-26, docket CFTC-2026-1850, 19 Aug 2026, names the compute derivatives gap; the notice has 23 questions; comments due **20 Oct 2026**. Chairman Selig is quoted in 02-market §3: "America cannot win the AI race without a robust derivatives market for compute."

**Plain-language version of the problem (derived from 02-market §2.3, §7 point 7, §8 point 7):** Companies buy AI capacity in advance (committed spend, reserved throughput, prepaid credits). They often do not use all of it. Unused value expires, and nobody measures it. The provider that holds the data has no incentive to surface it, because unused commitment is provider revenue ("breakage is revenue, exactly as for gift cards and airline miles", 02-market §8 point 7). The first public sign that this is now visible: Flexera's 2026 finding that 29% of IaaS/PaaS spend is wasted, the first uptick in five years, attributed to AI workloads.

**What T&E sells, in sequence (layers, 02-market §1.2, §6, §9):**

| Layer | Name in 02-market | What it is | Timing in 02-market | Needs provider permission? |
|---|---|---|---|---|
| 0 | T&E Register | Measures AI commitments: what is committed, when it expires, how much will strand | model months 0 to 9 | No |
| 1 | T&E Desk | Recovers stranded value: restructure with provider, reallocate internally, consented reassignment | months 6 to 18 | No for restructure/reallocate; yes for reassignment |
| 2 | T&E Clear | Clears a standardised, verified claim on capacity between parties | months 12 to 30 | Yes, or cash-settled route |
| 3 | T&E Index to exchange | Transaction-anchored benchmark price; licence/settle to exchanges | months 24 to 48 | Not needed; governance-excluded for providers |

"Market" definition rule (02-market §1.2): a market is defined by the budget line the cheque comes from and what changes hands. In market 1 nothing changes hands; in market 2 a commitment changes shape but not owner; in market 3 a claim changes owner.

**Negative definition (what T&E is not), 02-market §1.2:** not the router/gateway market (consolidated, price near zero, incumbent now owned by Stripe); not the grey relay market; not GPU rental (SF Compute and neoclouds; unit is a node); not "an ad exchange for AI tokens" (the canonical intermediated market "destroyed by undetectable fraud and quality substitution").

---

## 2. Why the naive market sizing is rejected (and what to say instead)

02-market §1.1 lists three reasons the headline "inference spend is ~$85B in 2026, $250 to 400B by 2030, we take 10%" pitch is wrong. A deck must not use it.

1. **It is the counterparties' market.** The $85B is revenue booked by providers under direct contracts. About 88% of enterprise LLM API spend sits with three vendors: Anthropic 40%, OpenAI 27%, Google 21% (Dec 2025; source stated as 02-market §1.1, digest). Claiming a share is claiming a share of suppliers' profit and loss.
2. **The intermediation being priced is contractually void.** OpenAI prohibits and does not recognise transfers, sales, gifts or trades of service credits. Anthropic's terms bar paying for, reselling or intermediating Claude usage on end users' behalf. Mistral section 2.2(h) is verbatim identical to OpenAI section 3.3(g). The corpus says **seven of seven providers** wrote a clause voiding the intermediation. A TAM built on that is "a legal exposure with a dollar sign in front of it."
3. **The take-rate shape is wrong.** Where intermediation is permitted the price is already zero: Vercel AI Gateway 0% token markup, Cloudflare free direct, LLM Gateway 0% with your own keys.

Quotable closing line in the source: "The tell that a founder hasn't done the arithmetic is quoting the size of the thing they sit next to."

---

## 3. Market sizing: TAM, SAM, SOM

### 3.1 TAM (02-market §2.1)

| Measure | 2026 value | Corpus source | What it counts | Tag |
|---|---|---|---|---|
| Merchant LLM inference revenue | **$55 to 80B (mid $65B)** | Digest §E | Revenue booked by API sellers | untagged |
| **Total inference economy incl. self-hosted** | **about $85B** | Digest §E | Above plus enterprises running own weights | untagged (the figure the corpus says to use) |
| AI-optimized IaaS | **$42.28B**, up from $21.53B (**+96.4%**) | Gartner, Aug 2026 | Infrastructure only | untagged |
| Enterprise genAI spend | **$37B (2025)**; APIs **$12.5B** | Menlo Ventures | Enterprise buyers only | untagged |

Rule given: **use $85B**, "stranding occurs wherever capacity is committed, and self-hosted reserved capacity strands exactly like API commitments."

Also in 02-market §3: Gartner CY2026 inference $23.3B (55%) vs training $19B (45%), a crossover; and "from 2027 it is 59%" (inference share; source for 59% not named in the file).

### 3.2 SAM, line by line (02-market §2.2)

| Step | Value | Tag in corpus |
|---|---|---|
| TAM (2026 total inference economy) | $85.0B | see above |
| x share pre-committed | **about 30%** | **ESTIMATE** (blended judgement) |
| = committed notional | $25.5B | derived |
| x share of commitment unused | **20 to 30%** | **ESTIMATE** (anchored on Flexera 29%) |
| = stranded committed capacity | **$5.1 to 7.7B** | derived |
| + legally-transferable expiring credits | **about $0.4B** | **ESTIMATE** |
| **= Economic SAM** | **$5.5 to 8.1B (midpoint about $6.8B)** | derived |
| of which legally transferable TODAY | **$0.5 to 1.5B (midpoint about $1.0B)** | derived / estimate |
| Locked by contract, not economics | **$4.0 to 7.6B, about 85% of economic SAM** | derived |

Arithmetic note for the deck writer: the $4.0 to 7.6B range pairs the extremes (5.5 minus 1.5; 8.1 minus 0.5). At midpoints, 6.8 minus 1.0 = 5.8, and 5.8 / 6.8 = about 85%. The ratio holds; the range is the widest pairing.

Supporting facts for the 30% (02-market §2.2): Flexera 2026, 45% of organisations use AWS Reserved Instances and 48% use Google committed-use discounts (organisations, not spend). CoreWeave books **96% of revenue from take-or-pay**. BCG measures **92% of new data-centre capacity pre-committed before construction**, **1% vacancy**. The corpus says commitment share is far higher at the infrastructure layer than the API layer; 30% is a blended judgement.

Supporting facts for the 20 to 30% unused: Flexera 2026, **29% of IaaS/PaaS spend wasted, first uptick in five years, attributed to AI workloads**. Cast.AI observes GPU utilisation **as low as 5%** and the corpus labels this a **biased sample and a floor, "never quote it as an average."** Reserved-throughput products manufacture stranding by design:

- Bedrock Provisioned Throughput bills hourly regardless of use.
- Vertex GSUs charge the full term on early cancellation.
- OCI has a 744-hour floor.
- Azure reservation cancellations refund to the original payment instrument and are capped at **$50,000 per rolling 12 months across all reservations on a billing profile or enrolment** (reservations-wide, not PTU-specific).

**The weakest number, named by the corpus (02-market §2.2, §2.6):** the share of issued credits that expires unused. "No public data exists." Working estimate **40 to 60%**; everything derived inherits that softness. AWS Activate has issued **more than $6B cumulatively, about $1B per year since 2020**; OpenAI and Anthropic disclose nothing.

### 3.3 The gap between economic and legal SAM is the business (02-market §2.3)

- About **85%** of economic SAM, **$4.0 to 7.6B**, is stranded for legal, not economic, reasons: the capacity exists, the buyer paid, both sides would trade, and seven providers wrote the same clause.
- Finout (a FinOps vendor) is cited: no AI vendor discloses whether unused committed capacity rolls over or is forfeited; utilisation visibility is broken across every provider.
- Each point of the gap converted from locked to transferable is worth **$40 to 76M of notional**, or **$4.0 to 7.6M of annual revenue at a 10% take**. The corpus says this prices "the Layer 1 provider-consent work."
- IPv4 evidence that conversion is achievable and who captures it: registry policy liberality decides where liquidity migrates. RIPE (24-month hold, no needs test) absorbed **+6.8M addresses in 2025**. LACNIC, which bans leasing, had its **steepest-ever outflow**. The 2024 IPv4 transfer market cleared **752 transactions and about $60.6M**. (Source for these: 02-market §2.3 and analogues §5; the analogues file gives LACNIC outflow as -3M.)

### 3.4 SOM, year three (02-market §2.4)

| Step | Value | Tag |
|---|---|---|
| Economic SAM midpoint | $6.8B | derived |
| x penetration by year 3 | **3.5%** | **Assumption**, "AGGRESSIVE, the model's boldest assumption" |
| = notional cleared | **$238M** | derived |
| x take rate | **10%** | "StubHub-class, not CME-class"; benchmarked |
| = revenue | **about $23.8M** | derived; digest band **$11 to 34M** |

Important internal caveat in the source: the digest band $11 to 34M is "cited from the digest, **not** reproducible from '2 to 5% at 8 to 12%', which gives $10.9 to 40.8M; see `06-business-model-and-financials.md` §3." So two figures are in play: $11 to 34M (digest) and $10.9 to 40.8M (arithmetic from stated inputs). Both are recorded; the later strategy docs (06-v2) should be checked.

Guidance given: "3.5% penetration by year three of a market that does not legally exist today is more aggressive than the TAM, the take rate or the stranding share. Present it as such and you get credit; present it as conservative and you lose the room."

**Why 10% and not 5 basis points (02-market §2.4):** take rate is inversely proportional to standardisation x turnover.

| Benchmark | Take | Basis | Source in corpus |
|---|---|---|---|
| CME | **$0.707 per contract** (about 0.007 bp on rates) | Exposure turns over hundreds of times a year, almost never delivered | 02-market §2.4 |
| StubHub | **20.4%** (FY2024: **$1.771B revenue on $8.68B GMS**) | Seat consumed once | 02-market §2.4 |
| AWS RI Marketplace | **12%** (of upfront price, seller-side) | | 02-market §2.4, analogues §1 |
| SF Compute | **about 10%** | | 02-market §2.4, §4 |
| Soft-number register range for StubHub | "about 19 to 20%" | | 02-market §2.6 (slightly different from 20.4%; the later FY2024 figure is the specific one) |

Delivered inference is "a StubHub asset"; the turnover multiplier "appears only at Layer 3, on a cash-settled contract."

### 3.5 BCG top-down cross-check (02-market §2.5)

- BCG: **$140B per year of "dark value"**; recoverable slice = GPU-hour rental **$22 to 34B** + end-user tokens **$32 to 46B** = **$54 to 80B**. Source tag: BCG; untagged in corpus.
- The bottom-up SAM is about 10% of that, because they measure different things. BCG measures value created system-wide (mostly captured by the holder optimising in place). SAM is notional that **changes hands**, "the only base a take rate applies to."
- Mapping: BCG's $54 to 80B sizes the Layer 0/1 opportunity (a fee on value recovered in place); $5.5 to 8.1B sizes Layer 2 (a take on notional that clears).
- Instruction: "Defend the smaller figure: a skeptic assumes you inflated." Also: CFTC Appendix C's deliverable-supply test excludes supply "committed for long-term agreements."

**Disagreement with the strategy doc (stated inside 02-market §2.5):** the roughly $23M year-3 figure is a Layer 2 number only. It excludes Layer 0 and Layer 1 revenue "by construction." Illustrative extras, none in the $23M:

| Illustration | Arithmetic | Result | Tag |
|---|---|---|---|
| Layer 0 on spend under management | 1% of $25.5B committed notional = **$255M SUM**; at 1 to 2% of SUM | **$2.5 to 5.1M ARR** | "Illustrative only" |
| One Layer 1 account | $8M commitment, 25% stranding, half recovered, 15% fee | **$150k** | "Illustrative" |

### 3.6 Soft-number register (verbatim summary of 02-market §2.6)

| Number | Used | Hardness per corpus |
|---|---|---|
| Share of AI spend pre-committed | ~30% | Estimate, blended judgement |
| Share of commitment unused | 20 to 30% | Estimate, anchored on Flexera 29% |
| Credits expiring unused | 40 to 60% | No public data exists; weakest number in the analysis |
| Legally-transferable expiring credits | ~$0.4B | Estimate |
| Year-3 penetration | 3.5% | Assumption, the most aggressive one |
| Turkish LLM API spend 2026 | **$32 to 80M** | Estimate |
| Affordability gap (Turkey 4 to 8x, India/Nigeria 10 to 20x) | n/a | Estimate |
| Cast.AI 5% GPU utilisation | 5% | Biased sample, a floor, not an average |
| Take rate | 10% | Benchmarked (SF Compute ~10%, AWS RI 12%, StubHub ~19 to 20%) |

### 3.7 Other market datapoints in the slice

| Figure | Value | Where | Tag |
|---|---|---|---|
| Large enterprises spending more than $5M/month on public cloud | **76%** | 02-market §9 (segment B) | untagged |
| Turkish firms with 250+ employees using AI | **24.1%** | 02-market §9 (segment C) | untagged |
| Turkish non-adopters citing legal uncertainty as top barrier | **over 60%** | 02-market §9 | untagged |
| Flexera: organisations using AWS RIs / Google CUDs | **45% / 48%** | 02-market §2.2, §9 | untagged |
| Flexera: wasted IaaS/PaaS spend | **29%** | 02-market §2.2 | untagged |
| H100 one-year contract, Oct 2025 | **$1.70/hr** | 02-market §3 | untagged |
| H100 one-year contract, Mar 2026 | **$2.65/hr (+56% in five months)** | 02-market §3 | untagged |
| H100 observed range, Aug 2026 | **$2.19 to $11.06** (5x on an identical SKU) | 02-market §3 | untagged |
| Stripe: AI-company signups that are fraudulent | **1 in 6** | 02-market §4(b) | untagged |
| Stripe Radar blocked risky signups across eight AI companies in one month | **3.3M** | 02-market §4(b) | untagged |
| Legitimate prepaid acquisition vs on-demand list | about **0.30 x** | 02-market §4(b) | untagged |
| OpenAI preview-model deprecation notice | as little as **2 weeks** | 02-market §5; fungibility A1 | untagged |
| Emerging-market recovery pitch: capacity worth $0 at expiry converted to | **$0.20 to 0.40 on the dollar** | 02-market §9 | part of "estimate" affordability case |

---

## 4. Why now

### 4.1 Timeline table (02-market §3, as of 26 Aug 2026 unless noted)

| Date | Event | Significance stated in corpus |
|---|---|---|
| Oct 2025 | H100 one-year contract $1.70/hr | Baseline for the reversal |
| **10 Dec 2025** | CFTC withdraws actual-delivery guidance; nothing replaces it | CFTC v. Monex now governs; product rules change |
| Mar 2026 | Helicone acquired by Mintlify; OpenRouter reseller purge (Gemini/Claude 403'd downstream) | Gateway consolidation; resale actively enforced against |
| **Mar 2026** | **H100 one-year $2.65/hr, +56% in five months** | "Prices only go down" starts dying |
| **19 May 2026** | **ICE x Ornn GPU Compute Futures on OCPI announced** | Second exchange commits to a compute benchmark |
| **Jul 2026** | **CoreWeave +25% list price, "effectively sold out," 96% take-or-pay** | Supply tight; stranding is downstream at buyers |
| 19 Jul 2026 | Forward curve in backwardation across B200/H100/A100 | A term structure exists to trade |
| 23 Jul 2026 | Unpinned OpenRouter routing serves different quantizations; up to 16.6 benchmark points; a NeurIPS 2025 result invalidated | Verification is now a documented public problem |
| **6 Aug 2026** | **DeepSeek announces "significant increase," guidance 2 to 3x** | Increases are industry-wide |
| **14 Aug 2026** | **Touchmark launches (YC S26)** | The forward layer has an occupant |
| Aug 2026 | Okta de-anonymises Poison Claude and ecomagent.in; OpenAI sub2api crackdown; H100 range $2.19 to $11.06 | Grey supply dismantled; dispersion extreme |
| **19 Aug 2026** | **CFTC Release 9286-26, docket CFTC-2026-1850** | Regulator names the gap in writing |
| **19 Aug 2026** | **Stripe acquires OpenRouter for about $7.5B**, 82 days after a **$113M Series B at a $1.3B valuation** | Routing layer settled; "it is payments" |
| 21 Aug 2026 | 91 FR 54259; 23 questions; **comments due 20 Oct** | |
| **1 Sep 2026** | **Sonnet 5: $2/$10 to $3/$15 per M tokens (+50%)** | Scheduled step increase |
| **5 Oct 2026** | **CME x Silicon Data H100/B200 Rental Index Futures to list on NYMEX**; announced by CME, **pending regulatory review** | Compute becomes a commodity in practice |
| **20 Oct 2026** | **CFTC comment window closes** | "Highest-leverage free action available" |
| **CY2026** | Gartner: inference $23.3B (55%) vs training $19B (45%) | Workload flips capex-shaped to opex-shaped |
| **2027 to 2029** | **Rubin: up to 10x lower cost-per-token vs Blackwell.** Hopper fleets uneconomic, dollar commitments survive | The inventory arrives on a schedule |

### 4.2 The four clocks (02-market §3)

- **Demand clock.** 2026 is the crossover year. Training is capex-shaped and lumpy; inference is opex-shaped and continuous. A non-storable commodity needs hedging demand from a flow (a party with a fixed-price obligation against a floating exposure). That flow does not exist while spend is training-dominated; from 2027 inference share is 59%.
- **Price clock.** "The strongest objection died in nine months." A year ago the objection was Odlyzko's bandwidth finding: IP transit fell about **61% per year** and nobody hedges a price that only goes down. Now: Sonnet 5 +50%, DeepSeek 2 to 3x, GPT-5.4 +25%, Gemini 3.1 Pro long-context $2 to $4 input / $12 to $18 output, CoreWeave +25%, H100 one-year +56% in five months, spot +10% in four weeks. Discipline stated: "price per unit of capability falls forever; price of a specific SKU does not."
- **Regulatory clock.** Open, shuts 20 October. The CFTC says compute "may not yet exhibit certain of the characteristics of commodities" (fungibility, standardisation, liquidity) and, "the sentence to build a company around," that certain published compute price series are built from posted rates that capacity providers themselves administer.
- **Supply clock.** Set for 2027 to 2029, not yet fired. Rubin strands Hopper economics while dollar obligations survive. "The inventory does not exist yet": the argument for measuring now and clearing later, and against waiting, "because the venue already operating when the pool arrives wins it."

### 4.3 Why not two years ago, why not two years from now (02-market §3)

- **Two years ago:** prices fell monotonically; inference was a minority of spend; no exchange had listed a compute contract; no docket existed; routing was an unresolved land grab with ten entrants.
- **Two years from now:** CME and ICE will be settling against somebody's index; the standardisation vocabulary will be set; and the Rubin stranding will be absorbed by whoever is already measuring it. Line in source: "An index nobody settles against is a blog."

### 4.4 Why the problem stayed undone (02-market §8 point 7)

The value of measuring stranded commitment accrues to the buyer while the data sits with the provider, who has no incentive to surface it. It becomes purchasable only when the waste is visible; Flexera's 29% is "the year it became visible."

---

## 5. Competitive landscape

### 5.1 Tiers (02-market §4)

| Tier | Player | What they own | Economics | Status (as of 26 Aug 2026) |
|---|---|---|---|---|
| **A. Routers** | **OpenRouter, now Stripe** | 8 to 10M developers, 10T+ tokens/day, 400+ models, 80+ providers, rankings dataset, stealth-launch channel | 5.5% on top-ups, **0% on tokens**; about **$140M annualised (Sacra estimate)** | Acquired about $7.5B, 19 Aug 2026 |
| | Portkey | 500B tokens/day, $180M+ spend under management, 24k orgs | n/a | Bought by Palo Alto, 30 Apr 2026 |
| | Helicone, Unify, Martian | Helicone 14.2T tokens lifetime | n/a | Absorbed or dead |
| | LiteLLM | Open source, 17 FTE | **$6 to 7M ARR, profitable** | Alive; hit by TeamPCP breach |
| | Requesty, Not Diamond | 25k developers / coding-agent routing | 5% / $0.05 per M | Niche |
| | Vercel, Cloudflare, LLM Gateway | Distribution | **0%** | "The price of routing is zero" |
| **B. Grey relays** | Chinese relay stations (one-api / new-api) | 3.6M monthly visits, top 10 | 94 to 98% off | Growing, under attack |
| | aicredits.co, AICreditMart, getaiperks | Western broker sites | 40 to 60% off | "Transferability claims are false" |
| **C. Forward / derivatives** | **Touchmark** (YC S26) | 1B-token forwards, RFQ board, secondary market, "best-in-class" resolution, ex-CFTC counsel | Undisclosed; up to 30% off spot | Launched 14 Aug 2026 |
| | **SF Compute** | Central limit order book, node unit (8 x GPU), resaleable positions | **about 10% take**; **$40M Series A, about $300M valuation** | Working; **13x revenue growth** |
| | **Silicon Data to CME** | Indices on Bloomberg, forward curve, **95% neocloud coverage**; also 100% hyperscalers and 80% of the global rental market (§4c) | **$4.7M seed (DRW, Jump)** | Futures announced 5 Oct, pending regulatory review |
| | **Ornn to ICE** | OCPI, "first index from printed transactions only" | n/a | Announced 19 May |
| | Xing "SIT" | Paper design: 1M SIT per contract, MMLU/HumanEval/GSM8K floors | n/a | Targets 2027 to 2028 |
| **D. FinOps** | Finout, Vantage, CloudZero, Flexera | Cloud cost visibility; Finout published the AI-commitment gap | SaaS | Live; own the adjacent wedge |
| **E. Providers** | AWS | RI Marketplace, the only provider-sanctioned market in this shape | **12% of upfront**, seller-side | Live, deliberately capped |
| | OpenAI, Anthropic, Google, Microsoft | The underlying service and the clause voiding transfer | n/a | "Hostile to transfer" |
| **F. Anti-market** | **Vectoral** | Fingerprints and blocks resale traffic on provider endpoints, 30 ms classification | Abuse feed sold to providers | "Partner, not competitor" |

All figures above are untagged in the corpus except where noted (Sacra estimate).

### 5.2 Reading each tier (02-market §4 a to e)

**(a) Routers consolidated out because routing is a feature.** In 18 months, ten-plus simultaneous launches (Payments Dive) and by August 2026: one $7.5B acquisition, two absorptions, two deaths, one profitable open-source survivor at $6 to 7M ARR. Every survivor converged on 5 to 5.5% on top-ups and zero markup on tokens; three funded operators undercut at 0%. Switching cost is one environment variable. The only durable asset in the category was a **byproduct**: OpenRouter's public rankings dataset and stealth-model launch channel. Reading of the Stripe deal: Stripe "bought position in the flow of funds plus the one dataset that compounds." Corpus line: "That is Layer 0's thesis stated as a competitor's post-mortem."

**(b) Grey relays are a fraud channel, not a competitor.** Their supply is criminal. Evidence listed:

- 105,000+ brute-force signups from 251 bot IPs at one service.
- TeamPCP's Trivy compromise shipped backdoored LiteLLM builds harvesting provider keys across about **2,488 corporate domains and about 434,000 pipeline runs**.
- Stripe: one in six new AI-company signups is fraudulent; Radar blocked 3.3M risky signups across eight AI companies in one month.
- About **$3,333 of Anthropic credit for about $59** is documented ("no seller with a real cost basis clears at 6 cents").
- CISPA Helmholtz audit of 17 relays using LLMmap: **45.83% failed model-identity verification** (a "GPT-5" endpoint routing to GLM-4-9B).
- UCSB audit of about **428 routers: 9 injecting malware, 17 exfiltrating credentials**.
- Okta, Stripe Radar, Vectoral and provider KYC are dismantling them.

Their one competitive effect: **anchoring the buyer's reference price** (Arbinet partly lost to this). T&E's answer: sell what they structurally cannot: "enforceable recourse, auditable provenance, an Article 28 GDPR DPA, legal defensibility." Rule: a listing **60% below the prevailing T&E index for the same (G,R,D)** is treated as stolen; the baseline is the index, "never provider list."

**(c) The forward and derivatives layer has a hole exactly where T&E proposes to stand.**

- CME announced Silicon Data H100 and B200 Rental Index Futures for NYMEX on **5 October**, **pending regulatory review**; cash-settled to Silicon Data hourly indices; one contract = one month of GPU rental.
- Ornn/ICE announced OCPI futures on 19 May; methodologically better because built only from printed transactions.
- Two facts "break the tier open": the CFTC criticised construction of published compute price series by name in the Federal Register; and **Ornn and Silicon Data disagree materially on the same GPU on the same day**, so settlement risk on either contract is "currently unmanageable."
- The Baltic Exchange model: a daily panel of about **42 shipbrokers**, participants in the physical market but **not counterparties to the derivative**; administrator separate from traders. IOSCO Principle 7 requires inputs "anchored by observable transactions entered into at arm's length." CFTC Appendix C requires third-party index safeguards, including lock-downs and bans on derivatives trading by employees.
- BIFFEX (composite index) died around 2002 while route-specific freight forwards thrived. Lesson: "a single 'AI compute index' fails the way a composite freight index failed." Decompose to **grade x window x data class x region**. (analogues §6 flags the BIFFEX death as "could not verify in-session ... design logic, not sourced fact.")
- SF Compute supplies operating lessons: UEFI firmware standardisation, automated LINPACK burn-in, "this-or-better" specs, automated SLA refunds on hardware failure. **Caveat: fungibility C5 could not find "this-or-better" language in SF Compute's public docs and calls it unconfirmed; 02-market states it as fact.** Treat as unverified.

**(d) FinOps incumbents own the adjacent wedge and the buyer.** Finout, Vantage, CloudZero, Flexera are "the most likely party to ship a competing Layer 0" and "the reason Layer 0 is a land-grab with a closing window." Three reasons they may be slow: billing-shaped data model (AI commitments live in Order Forms, PTU reservations, GSU consoles, where expiry dates never appear in a billing export); a different buyer (cloud FinOps team, not whoever signed the Anthropic Order Form); projected stranded value needs consumption forecasting against a commitment. The corpus: "This is the thinnest defensive claim in the document — do not oversell it."

**(e) The providers are the largest competitive risk.** They built this once and capped it deliberately (AWS RI Marketplace): 12% take, **$50,000 and 5,000-unit lifetime caps that "can't be increased,"** US bank account required, AWS India excluded, Standard RIs only, volume-discounted RIs barred since Jan 2024, third-party RI/Savings Plan transfers banned outright effective **1 June 2025**. Issuer arc, applied from tickets: hostile (Ticketmaster sued 2007, Yankees sued 2013), then co-opt (MLB made StubHub official reseller 2007), then compete-and-capture (TM+, Verified Fan, non-transferable tickets, dynamic pricing). "Assume the same arc, and that step three is where the money goes." Counter-point: **a provider cannot credibly publish the price of its own product**, so "the largest potential competitors are excluded by governance from the one asset that compounds." One provider instrument is already exchange-compatible: **OpenAI Guaranteed Capacity**, up to 1B tokens per minute, 1 to 3 year terms, not model-locked, portable across model families and clouds. "If anything trades first, it is this."

---

## 6. Touchmark (closest competitor), 02-market §5 plus fungibility C1

**Facts (02-market §5; fungibility C1 agrees):** YC S26, launched **14 August 2026** (fungibility: "week of Aug 14"). Unit: **1 billion tokens on a named model with a delivery window**; up to **30% off spot**, deeper for earlier commitment (fungibility: deeper for large orders via direct quote). RFQ board where buyers post model/volume/window/throughput and providers compete. Secondary market where buyers resell unused capacity. "Best-in-class" contracts resolve into whichever model tops a public benchmark at delivery. Supply from **Wafer** and providers monetising idle GPU, skewed to Chinese open-weight (Kimi, GLM, Qwen). Founders **Ilia Bolgov** (Imperial, ex-Revolut) and **Roman Yanushevskyi** (IOI gold, ex-Citadel Securities quant). Trading-rule design by **Tölt Strategies**, founded by **Dorothy DeWitt**, former Director of the CFTC's Division of Market Oversight. Take rate undisclosed. Fungibility C1 adds: two-person team; instrument is a prepaid forward, not a futures contract; eligibility limited to commercial producers and commercial end users in the wholesale capacity market; no published price index.

**What is smart (02-market §5):** (1) supply-side sourcing dissolves the legal problem (a provider selling its own idle capacity has full title); (2) "best-in-class" resolution answers SKU churn; (3) hired CFTC market-oversight leadership before launching; (4) RFQ board is the right cold-start mechanic (one-sided liquidity is enough to print a price); (5) 1B-token size filters out retail and grey supply.

**What is exposed (02-market §5):** (1) supply mix carries the highest identity-verification burden and no venue-measured verification has been published; buyers with data-residency, export-control or procurement constraints cannot take Chinese-hosted capacity; (2) a named-model contract inherits at least **thirteen independently varying attributes** and a legitimate published price spread of about **44x** on the same nominal token (see section 12); (3) no index; (4) secondary leg carries the same legal problem (reselling a buyer's unused capacity is the transfer providers declare void, unless consent was granted at issuance); (5) deliverable-supply test: their idle GPU inventory passes, T&E's committed inventory does not, "which is why the cash-settled route matters more for T&E."

Fungibility C1's "critical gaps in the published design": no verification or attestation mechanism, no quality specification beyond model name, no context-length or cache-rate terms, no throughput floor, no grade-substitution table on deprecation, undisclosed resale mechanics.

**Comparison table (02-market §5):**

| | Touchmark | T&E |
|---|---|---|
| Inventory originates | Supply side: provider idle GPU, Wafer | Demand side: buyers' stranded commitments |
| Natural short | A provider with unsold capacity | An enterprise holding a take-or-pay it will strand |
| Customer's problem | "I want capacity cheaper" | "I am wasting money I already spent" |
| Buyer persona | Head of AI Platform / Infra | FinOps lead, procurement, CFO, then platform |
| Legal problem | Solved at origination | The entire business (what Layers 0/1 convert) |
| First product | A forward contract | A measurement product |

**Candid statements about head-on competition (02-market §5):** "Head-on competition loses — say it out loud." T&E would lose on every axis available today: they launched first, have supply, their contract is legal by construction, they have a former CFTC DMO Director writing trading rules, and their team pairs a Citadel quant with a Revolut operator. "From Istanbul, pre-revenue, with no counsel and no supply, a worse forward contract is not a strategy. The only winning entry is beneath them." (These team/status facts are as of 26 Aug.)

**Co-existence case:** Touchmark lacks (a) a settlement and marking reference that is not a third-party leaderboard; (b) independent delivery verification for its supply mix (LLMmap, KBF, Model Equality Testing, continuous throughput/TTFT probing, TEE attestation where supported, run as a venue function on every seller); (c) demand-side inventory (T&E's Layer 0 book is demand-side inventory). Line: "Treat Touchmark as the first named anchor for the T&E Index methodology, not as a target."

---

## 7. Positioning maps (02-market §6)

The discriminating axes: how far along the market-formation chain a player operates (**measure, recover, clear, price/settle**) and whether anything is physically delivered.

- Top row (financial, nothing transfers, cash settles): Silicon Data (posted-rate inputs), Ornn (printed transactions), CME x Silicon Data, ICE x Ornn, Xing SIT (paper), and T&E Index (Layer 3, months 24 to 48).
- Bottom row (physical delivery): T&E Register (months 0 to 9), T&E Desk (6 to 18), T&E Clear (12 to 30), with FinOps tools (Finout, Vantage, CloudZero, Flexera) adjacent at MEASURE and Touchmark, SF Compute, AWS RI Marketplace, grey relays, OpenRouter/Stripe at CLEAR.
- "The bottom-left cell is empty and cheapest to occupy": nobody measures AI commitments today; it needs no provider permission, holds no funds, transfers nothing. "The RECOVER column is entirely unoccupied": "no company between 'here is your cloud bill' and 'here is a forward contract'," and it is a services business with no inventory risk. "Everything in the top row has a benchmark problem; everything bottom-right has a verification problem."
- Sequence mirrors Turkey's energy exchange EPİAŞ: balancing 2006, day-ahead 2009/2011, intraday 2015, gas spot 2018, futures 2021. "Physical spot first, derivatives six years later, never the reverse. No successful exchange in the research started with the derivative."

**Second map (principal vs agent; supply-side vs demand-side origination):** everyone except AWS originates from the supply side. "T&E is one of two demand-side originators and the other is a provider's capped feature." The warning is the vertical axis (holding inventory risk): Raise (gift cards; about 12% cut, about $1B valuation 2016, retreated from consumer resale), Enron's broadband desk (about 300 trades in all of 2000; negative gross margin Q2 2001), grey relays. Cardpool was Blackhawk Network's gift-card exchange, **not** Raise's; "Do not merge them; anyone who knows the category will notice." Arbinet is the reference for absorbing credit risk (paying sellers before collecting from buyers, about 88% of trading revenue credit-covered) without absorbing inventory risk.

---

## 8. Moats, barriers, honest counter-barriers

### 8.1 Moats ranked (02-market §7): "Two are real, three are head starts, two are not moats at all."

1. **Telemetry dataset: strongest, and it compounds.** Every Layer 0 integration yields per-customer, per-provider, per-model realised price, actual utilisation against commitment, and dated expiry. Nobody else can assemble it (providers see one slice, FinOps tools see billing, routers see only routed traffic). It is the IOSCO P7 input that Silicon Data and Ornn structurally lack. Precedents: OpenRouter's rankings dataset (Stripe paid about $7.5B for a company whose token take rate was zero); the Baltic Exchange monetises data subscriptions and licensing rather than flow. Action: "Settle aggregated, anonymised telemetry rights in the standard contract on day one."
2. **Benchmark administrator status once adopted: binary, and a race.** An index is worth the notional that settles against it. "No provider and no trading venue can credibly administer this price." Action: "File the CFTC comment by 20 October; secure two named anchors before publishing v1."
3. **Verification layer: real, narrower than it looks.** Primitives are public (LLMmap about 60 probe prompts, KBF, Model Equality Testing). TEE attestation cannot bind a weights hash to a closed-weight model name. Defensible part: the reference corpus of fingerprints accumulated over time, plus running it continuously as a venue function (Arbinet did; nobody in inference does).
4. **Provider consent where obtained:** highest value, lowest structure. "Structural only if exclusive." Cheapest entry point: **Azure CSP indirect reseller status at $1,000 of trailing-twelve-month CSP revenue.**
5. **Regulatory position: a filter, not a wall.** Touchmark already has more of this than T&E.
6. **Integration switching cost: modest.** What matters is position in the flow of information (parallel to Stripe buying position in the flow of funds).
7. **Not moats:** routing; a matching engine; liquidity subsidies (Bank of England WP 70: "liquidity is a consequence rather than a cause of contract success").

### 8.2 Barriers to entry (02-market §8)

1. Measurement work is unglamorous and slow: no clean API for "how much did you commit and when does it expire"; data lives in Order Forms, PTU reservations, Vertex GSU consoles, Bedrock hourly billing, OCI 744-hour floor, PDFs.
2. You are asking a CFO to show you negotiated rates.
3. Legal work is expensive and specific: CEA section 2(c)(2)(D) and the post-Monex actual-delivery question; Howey (lose on marketing copy, Munchee); money transmission (**50-state MTL programme $1 to 3M and 18 to 36 months**, no federal agent-of-payee exemption); Turkish FX rules requiring TRY denomination on TR-to-TR service contracts; Delaware escheatment (Texas v. New Jersey). "Touchmark hired a former CFTC DMO Director before launch; that is the going rate."
4. Provider relationships earned, not bought: resellers got the OpenRouter treatment in March 2026, which "practically killed hundred of services in a day" (quoted in the corpus).
5. Index credibility cannot be shipped in a quarter: IOSCO needs a published methodology, hierarchy of inputs, oversight function, cessation policy, independent audit and a **five-year audit trail**.
6. **Honest counter-barriers:** Finout/Vantage/CloudZero can ship AI commitment tracking; Touchmark can add demand-side origination; any provider can bless its own capped venue; OpenRouter sits inside Stripe with 8 to 10M developers. "None of that is blocked by anything above. At seed stage the defensibility is an eighteen-month head start on a compounding dataset and a sequence nobody else is running — not a structural barrier. A founder who claims a moat and is wrong loses more credibility than one who claims a head start and is right."

---

## 9. Customer segments (market side, 02-market §9)

| Layer | Segment | Profile | AI spend | Titles | Pricing |
|---|---|---|---|---|---|
| 0 | A. AI-native scale-ups | 50 to 500 FTE, Series B/C, inference is COGS | $200k to 2M per year | Head of Platform/Infrastructure, VP Engineering, first Finance Ops hire | **$1 to 4k/month (estimate)** or bps on spend under management; cycle in weeks |
| 0 | B. Committed enterprises | The 76% of large enterprises spending more than $5M/month on cloud; 45% use AWS RIs, 48% Google CUDs | $1M to 50M per year AI-attributable | FinOps Lead / Director of Cloud Economics, Head of Cloud CoE, CTO office, Category Manager | SaaS + bps on SUM; cycle 3 to 6 months |
| 0 | C. Turkey / MENA beachhead | Firms with existing Azure/AWS/GCP commitments; 24.1% of 250+ employee Turkish firms use AI | **$100k to 5M per year (estimate)** | CTO, CIO, Finance Director | Discounted; design partners |
| 1 | Whoever signed the take-or-pay | Same accounts, different signatory | $5M+ commitments | VP Procurement, CFO/FP&A, Head of Platform | **10 to 20% success fee on value recovered** |
| 2 | Sellers, structurally long | CoreWeave's customers (not CoreWeave); from 2027 Hopper-commitment holders | n/a | Head of Infrastructure, CFO | Take on notional |
| 2 | Buyers, structurally short | Spiky-demand AI natives, agencies, under-committed enterprises, emerging markets | n/a | Head of AI Platform / Infra; founders in emerging markets | Take on notional |
| 3 | Index licensees and traders | CME, ICE, any DCM listing compute; procurement teams; neoclouds; prop firms | n/a | Head of Market Data, Head of Procurement, PM/trader | Subscription + licensing |

Notes from the text:

- B is the revenue segment, C the learning segment. C buys an audit-shaped product rather than a marketplace-shaped one because over 60% of Turkish non-adopters cite legal uncertainty as top barrier.
- **"Individual developers are explicitly out"** of Layer 0 in 02-market (no commitment to measure, no budget line, consumer sales drift toward Reg E / CARD Act perimeter). **Possible supersession:** project memory (outside my slice) records a later founder decision about "personal users" and "tiny companies with no officers" needing a simple path. Verify against the app plan files before using this line in any deck.
- The qualifying question is also the demo: "How much AI commitment do you hold, when does it expire, and how much will you strand?" Nobody can answer. "That silence is the wedge."
- **Layer 1 triggers:** renewal dates, quarter-end true-ups, a model deprecation orphaning a model-locked PTU/Provisioned Throughput reservation, M&A duplicating commitments, and from 2027 Rubin-driven repricing. Services needing nobody's permission: restructure with provider (Azure reservations exchange across region, term, deployment type and payment option), internal reallocation across business units, provider-consented reassignment. **Dated cliff:** Microsoft's exchange policy says that starting **1 Feb 2027** reservations for services supported by savings plans become non-exchangeable except one final exchange if purchased before that date. 02-market notes 1 Feb 2027 is model month M6, so "the Azure limb of this play is a wasting asset." Cloud MSPs and resellers are distribution, not competition.
- **Layer 2:** the cleanest sale is the emerging-market buy side: affordability gap **4 to 8x for Turkey and 10 to 20x for India and Nigeria (estimate)**; it converts capacity worth $0 at expiry into $0.20 to 0.40 on the dollar. "Recover something from a total loss beats get a better price every time." Clip size must filter retail and grey supply; Touchmark chose 1B tokens; T&E's unit "should be reserved throughput over a delivery window at a measured capability grade, not tokens."
- **Layer 3:** both listed contracts settle to indices that disagree with each other (the argument for a second reference). **DRW and Jump Trading co-led Silicon Data's seed** (trading interest demonstrated). Segment that never trades but pays: enterprises whose treasury policy prohibits derivatives, using the index as a procurement benchmark: "a data subscription, which per the Baltic is the better business anyway."

---

## 10. What would falsify the thesis (02-market §10)

1. The 2027 to 2029 Rubin stranding does not materialise because providers renegotiate rather than strand. "Core thesis risk, not fully mitigable — T&E Register survives, the exchange thesis does not."
2. Price increases reverse into monotonic decline (watch whether the 1 Sep Sonnet 5 increase and the DeepSeek repricing hold).
3. Ornn and Silicon Data converge, closing the benchmark opening.
4. A FinOps incumbent ships commitment stranding as a first-class feature ("fastest-moving of the four").

---

## 11. Analogues (analogues.md): what each precedent proves

Overall caveat from the file: the "canonical monograph on futures-contract success conditions" is by **Deborah G. Black** (NYU Salomon Center, 1986) paired with William Silber (1981/1985), **not Fischer Black**. Cite Black (1985)/(1986) correctly.

### 11.1 AWS EC2 Reserved Instance Marketplace: a provider-sanctioned market designed not to scale

- What trades: only the remaining prepaid upfront balance of a Standard RI; buyer inherits seller's configuration; AWS keeps recurring hourly revenue.
- Clearing: AWS is sole clearer; fills lowest-upfront-first; settlement by ACH to a US bank account, 1 to 3 days.
- Take: **12% of total upfront price**, seller-side.
- Caps: lifetime (not annual) **$50,000 or 5,000 RIs**, non-increasable; Convertible RIs ineligible; volume-discounted RIs ineligible; 30-day seasoning; one-month minimum remaining term; no GovCloud; no AWS India sellers; cancel-and-relist only. Seller's legal name is disclosed to the buyer; IRS W-9/W-8 required.
- Why AWS allowed it: (a) the secondary market is a sales tool for the primary; (b) pre-empts demands for cancellation rights; (c) 12% on a zero-delivery-cost transaction plus new committed customer.
- 1 June 2025: AWS banned third-party sharing of RIs/SPs across end customers and vendor-owned accounts (named in coverage: Pump, DoiT, Archera). The Marketplace itself still operates.
- Lesson: a provider will bless a secondary market that trades only a financial claim, leaves recurring revenue untouched, never reveals negotiated discounts, and is capped so hard no intermediary can build a business. "Read the caps to learn whether you are being offered a business or a feature."

### 11.2 Electricity (Nord Pool, PJM, EPİAŞ): how a non-storable good becomes tradeable

- Core trick: time and location become part of the commodity's identity (not "an MWh" but a defined MW in a named hour and zone). Markets run in a sequence of horizons.
- Nord Pool: Norway Energy Act 1991; Statnett Marked 1993; Sweden 1 Jan 1996 made it **the world's first international power exchange**; Finland 1998; W Denmark Jan 1999; E Denmark Oct 2000. Euronext bought 66% in 2019 to 2020 (about **EUR 200M**). **1,150 TWh traded in 2024**, 360+ companies, 20 countries, 300+ daily participants, about 2,000 orders/day. Collateral minimum **EUR 30,000** for all members. Imbalance settlement means failure to deliver has "an automatic financial consequence ... rather than a lawsuit," called the "single most transferable feature."
- PJM capacity market (direct analogue for reserved throughput): buys availability, not output; auction three years forward; product priced in $/MW-day; downward-sloping demand curve anchored on Net CONE. Early results: about **14,500 MW** attracted or retained by 2008; prices **$41 to $237/MW-day**. The 2026 PJM report: 2027/28 auction cleared about **134,478 MW** at a **14.4% reserve margin vs a 20% target (about 6,517 MW deficit)**, price collar **$333.44/MW-day**; data-centre load growth "fastest rate in almost half a century"; "credibility trap" concept. These PJM figures come from the PJM report of May 2026 as cited.
- EPİAŞ (EXIST): established **18 March 2015** (Electricity Market Law 6446), licensed 1 Sept 2015; balancing 2006, day-ahead 2009/2011, intraday 1 July 2015, gas spot Sept 2018, **power futures and YEK-G guarantees of origin 1 June 2021**, gas futures Oct 2021; offers counterparty guarantee. "Physical spot first, financial derivatives six years later — never the reverse."
- Limiting condition (honest): power markets rely on a monopoly network operator and legal unbundling. T&E has neither and must build an independent measurement/settlement layer and commercial agreements privately.

### 11.3 EU ETS: a synthetic commodity created by law

- Unit: one EUA = right to emit 1 tonne CO2e; title defined as existence in a registry account; fungible by design.
- Four bootstrapping moves: (1) manufacture compulsory demand (surrender by 31 March; **EUR 100/tCO2** penalty); (2) give away the initial stock (more than 90% free in Phase I): "the fastest known way to create two-sided flow"; (3) build monitoring/reporting/verification before the market; (4) let a derivatives venue form on top (European Climate Exchange, over 80% of exchange-traded volume; ICE bought parent April 2010).
- Numbers: 2005 volume **362 Mt, EUR 7.2bn**; price EUR 19 to 30 by April 2006, then **-54% in one week (EUR 29.20 to 13.35)**; EUR 0.10 to 1.20 in 2007 (no banking); EUR 2.81 record low Jan 2013; about EUR 57 July 2021; about EUR 70 in 2023.
- Registry fraud defences: trusted account lists, **26-hour** transfer delay, two-factor auth, four-eyes, permanent Europol read-only access.
- Lesson: synthetic commodity needs compulsory demand, verification, a title registry, supply that binds, and banking. With no regulator, anchor buyers contracting into the standard play the compulsory-demand role and the exchange builds the verification itself.

### 11.4 Arbinet (telecom minutes): the closest analogue, and it lost

- Design: anonymous buy/sell with price and quality; matching **every four hours**; Arbinet independently measured route quality per seller; auto-cascade on failure; full central counterparty; paid sellers before collecting from buyers; credit re-checked every **four hours**; about **88% of 2006 trading revenue** credit-covered (GMAC, Silicon Valley Bank, 43%).
- Volumes: 10.5bn minutes / 360 members (2004); 11.9bn / 399 (2005); **12.6bn / 693 (2006)**. Members **+74%**, minutes **+6%**. Net income **$7.7M (2004), $9.7M (2005), -$0.4M (2006)**; cumulative deficit about **$90M** at end 2006. IPO **16 Dec 2004 at $17.50**, closed $29.50 first day, about **$7** by 2006. Acquired by **Primus in 2010 for $28M in stock**.
- Five failure mechanisms: (1) the exchange taught members to bypass it; (2) adverse selection (Tier-1 incumbents stayed out); (3) per-unit fee on a deflating commodity; (4) enrolment friction up to 12+ months; (5) the grey market undercut the legitimate one (SIM boxes; international settlement rates $0.10 to $2/minute).
- Lesson for T&E: grey token relays are SIM boxes; "A compliant exchange can never win on price against a party not paying the compliance and quality cost." Sell recourse, provenance, legal defensibility.

### 11.5 Bandwidth vs IPv4: the sharpest contrast

- Bandwidth spot markets never formed after Enron's collapse (RateXchange abandoned; Global Crossing bankrupt Feb 2002).
- IPv4 transfers succeeded because a block is a registry-defined right, fungible, zero marginal delivery cost, and the governing bodies legitimised transfers. ARIN: transfer completes within two business days; Qualified Facilitator broker programme; flat admin fee, not a percentage.
- 2024 data: **752 transactions, 1.82M addresses, about $60.6M, weighted average $33.09/IP (-12.2% YoY)**, median $32, range $26 to $50.12; /24 blocks at $38 to 50 vs /16 at $26 to 32. Price history: $7 to 12 (2011), $55+ (2021 to 22), about $33 (2024). Buy-vs-lease breakeven about **56.5 months**; leasing yields about **21.2% per year**.
- Governance lesson: liquidity migrates to the liberal registry (RIPE +6.8M addresses 2025; LACNIC -3M). Translation: "whichever inference provider makes its commitments transferable will attract the commitment demand. That is your single strongest pitch to a provider."

### 11.6 Baltic Exchange and freight forwards: how to build a credible index

- 1744 coffee house; first daily freight index Jan 1985; Baltic Dry Index from 1 Nov 1999; about 650 member companies; acquired by Singapore Exchange in 2016; FCA-authorised administrator.
- Method: panel of about **42 shipbrokers** assess routes daily; BDI covers 20 routes, weighted 40/30/30; the panel are not counterparties to the derivative. Monetises data subscriptions and licensing, "not transaction flow."
- Contract: forward freight agreements cash-settled against the arithmetic average of the spot index over the month (anti-manipulation); cleared at CME, EEX, ICE, SGX. 2021 volumes: **dry 2,524,271 lots (+61%)**; tanker 553,535 (-16%).
- Lesson: decompose indices to the level where exposure is carried (BIFFEX point, flagged unverified).

### 11.7 Gift-card resale: why it failed as a venture business

- Market makers, not exchanges. Raise: launched 2013 (George Bousis); **$18M Bessemer 2013, $56M NEA 2015**; about **$1bn valuation (2016, per NYT)**; **12% cut**; Slide acquired June 2016; CEO change late 2018. Cardpool no longer resolves (Blackhawk-owned). The 2019 layoffs could not be sourced (flagged).
- Five structural killers: spread capped by a visible substitute; supply constrained and adversely selected; fraud structural (a card number is a bearer credential the original holder still knows); permanent issuer hostility; aggregators compress margin to basis points.
- Mapping: "A 'token credit' that is merely a bearer credential on someone else's platform inherits every one of these." "Do not build the gift-card version of a token exchange."

### 11.8 Airline miles: where no legitimate exchange can exist

- Issuer holds unilateral, costless, in-flight revocation (balance confiscation; award tickets cancelled days before travel). Buyer obtains "only a revocable expectation." Miles are also a price-discrimination instrument; breakage is revenue; real product is the co-brand card sale to banks.
- Mapping: "A provider can revoke an API key mid-request. That is the miles situation, not the tickets situation." So: obtain contractual irrevocable transferability, or **make the traded object a cash-settled financial claim that never requires anything to transfer**, "the safer default" (what AWS permits and what freight forwards do).

### 11.9 Ticket resale: the canonical grey-to-legitimate transition

- Legal groundwork: 1927 Supreme Court decision; New York repealed strict limits 2007; **48 states** permitted resale at any price by 2025.
- StubHub: incorporated March 2000; $600k seed by Aug 2000; supply from season-ticket holders (structurally stranded inventory); cash-flow positive 2005 on about $200M GMV / $50M revenue; **sold to eBay in 2007 for $310M**; about $5bn GMV by 2008. Take **10% buyer + 15% seller (about 25% combined)** in the early period (Viagogo 15/10). Note: 02-market gives the later FY2024 figure of 20.4%. Trust solved unilaterally: FanProtect guarantee, "StubHub underwrote the trust problem itself rather than asking the issuer for permission."
- Issuer arc: hostile (Patriots sued 2006, Ticketmaster 2007, Yankees 2013), co-opt (MLB 2007), compete-and-capture (TM+, Verified Fan, dynamic pricing; MLB teams up to +6.9% revenue).
- BOTS Act signed **14 Dec 2016**; FTC about $16,000 per violation; bots took about 40% of Hamilton tickets. "The primary issuer and the legitimate secondary jointly criminalised the illegitimate secondary."

### 11.10 One-sentence analogue map for slides

| Analogue | What it proves for T&E |
|---|---|
| AWS RI Marketplace | Providers will sanction a capped secondary market; caps tell you whether it is a business or a feature |
| Nord Pool / PJM / EPİAŞ | Non-storable goods trade once time and place are in the contract; spot first, derivatives later |
| EU ETS | Synthetic commodities need compulsory demand, verification and a title registry |
| Arbinet | Best design, still lost to disintermediation and grey routes; verify quality, avoid per-unit fees on a deflating good |
| IPv4 | Liquidity follows the liberal registry |
| Baltic | A credible index is an independent panel; sell data, not flow |
| Gift cards | Do not build a bearer-credential resale business |
| Airline miles | Revocable title means no exchange; use cash settlement |
| Ticket resale | Underwrite trust yourself; issuers go hostile, then co-opt, then compete |

---

## 12. Why a token is not a commodity (fungibility.md): the specification and verification problem

Bottom line from the file: "1M tokens of model X" is a bundle of **at least 13 independently varying attributes**; the legitimate price spread for the same nominal token on the same nominal model runs **0.05x to 2.2x (about 44x)** from published rate cards alone; about **46%** of resold endpoints fail model-identity fingerprinting.

### 12.1 Key facts (each with source heading)

| Fact | Value | Source (fungibility.md section) |
|---|---|---|
| OpenAI GA model deprecation notice | at least 6 months | A1 |
| OpenAI specialised variants | at least 3 months | A1 |
| OpenAI preview models | as little as 2 weeks | A1 |
| Anthropic public models | at least 60 days (retirement dates published as "not sooner than") | A1 |
| Scheduled OpenAI shutdowns | gpt-3.5-turbo, gpt-4, gpt-4-turbo, o1, o1-pro on **23 Oct 2026**; gpt-5-2025-08-07, o3 variants on **11 Dec 2026**; realtime/audio family **20 Jan 2027** | A1 |
| Anthropic retirement | claude-opus-4-1-20250805 retired 5 Aug 2026 (deprecated 5 Jun 2026, a 61-day window) | A1 |
| gpt-oss-120b AIME25 across providers | **93.3% vs 36.7%** (56.6-point spread, same model name) | A2 |
| Backend choice alone shifts benchmark scores | **up to 16.6 percentage points**; survey identifies 200 distinct engines | A2 (arXiv:2605.19537) |
| Hardware/batch nondeterminism, greedy decoding | **up to 9% accuracy variation, up to 9,000-token length differences** | A2 (arXiv:2506.09501) |
| Controlled quantization study (500,000+ evaluations) | FP8/INT8 about 99.75% recovery; W4A16 about 99.36% | A2 (arXiv:2411.02355) |
| CodeLlama-7b jailbreak success | 18.21% unquantized to 69.52% at 2-bit | A2 |
| Long-context pricing step | Gemini 3.1 Pro: $2.00 to $4.00 in, $12.00 to $18.00 out above 200k; OpenAI 2x; Anthropic none | A3 |
| DeepSeek cache hit vs miss | $0.007 to 0.022 vs $0.22 to 0.66 per M (about 31x) | A4 |
| Anthropic cache hit rates | 30 to 98% depending on traffic | A4 |
| Batch discount | 50% (OpenAI, Anthropic, Gemini); DeepSeek off-peak 50% | A5 |
| Fast Mode | 2x; data residency +10% | A5 |
| Stacking | Batch 0.5 x cache read 0.1 = **0.05x**; Fast 2 x residency 1.1 = **2.2x** | A5 |
| gpt-oss-120b provider spread | price 19.5x; speed 38.3x (44 to 1,685 t/s); TTFT 5.6x; Endpoint Accuracy Index **70% to 101%** | A6 |
| 1B-token contract with a 200k TPM ceiling | minimum about **3.5 days** continuous saturation | A7 |
| Tokenizer count difference across languages | up to **15x** | A9 |
| ZDR + US-resident token | priced about **10% higher** | A10 |

Narrative points: reasoning tokens are seller-controlled and invisible to buyers (a "moral-hazard bomb" for token-denominated contracts); Anthropic's `input_tokens` is exclusive of cache fields while OpenAI's is inclusive, so metering needs per-provider adapters; Together AI itself says inference services "are not fungible".

### 12.2 Verification evidence

| Item | Figure | Source |
|---|---|---|
| LLMmap | as few as 8 interactions; **over 95% accuracy across 42 LLM versions**; USENIX Security '25 | B1 |
| CISPA shadow API audit | 17 shadow APIs; **45.83% failed fingerprint verification**; further **12.50%** deviating; about 58% anomalous; medical accuracy **83.82% to 36.95%**; **116 papers** cited compromised endpoints; re-verification **$115k to 140k per paper** | B1 |
| UCSB router study | 428 endpoints; 9 injecting malware; 17 exfiltrating AWS credentials; 1 stealing an Ethereum key | B1 |
| CSA research note | relay market **3.6M monthly visits across 10 operators**; $3,333 of Anthropic credit for about 425 RMB (about $59), 97.8% discount | B1 |
| Model Equality Testing | median 77.4% power; **11 of 31 endpoints (35%)** differed from Meta's reference | B1 |
| KBF (best cost/performance) | enrolment about **$22 one-time**; audit **$0.39 for all 16 models**; flags all **155** substitutions, **zero false positives**; detects 5 to 10% rerouting | B1 |
| What does NOT work | text classifiers (about 50%), identity prompting, naive benchmarking, log-probs (agreement under 5%) | B2 |
| TEE attestation | H100 confidential computing overhead; 70B model about -0.13% throughput; small models about 4.6 to 6.9% | B4 |
| zkLLM | 13B inference proof under 15 minutes, proof under 200 kB: usable for sampled audits only | B5 |
| GateScope audit | 10 commercial gateways: silent substitution, billing deviations | A12 |

Critical limitation: TEE attestation proves which weights digest ran, but closed-weight frontier labs do not publish digests, so **TEE delivery is achievable for open-weight grades and structurally unavailable for closed-weight frontier grades**. Do not build settlement on optimistic (fraud-proof) verification, because honest sellers on different hardware legitimately disagree.

### 12.3 Contract-design synthesis the file recommends (for "how it works" slides)

1. Do not denominate in tokens alone. Use a reference tokenizer or, for reasoning models, task or visible-output units (Henry Hub analogy: energy delivered, not volume).
2. Grade on measured endpoint behaviour, not declared model name. Working precedents: Artificial Analysis Endpoint Accuracy Index; OpenRouter's peer-relative outlier test (re-evaluated every 5 minutes; verified good / insufficient data / deranked).
3. Two-track architecture: **attested track (open-weight, TEE)** and **surveilled track (closed-weight, continuous KBF + Model Equality Testing + peer benchmarking, with delisting sanctions)**.
4. Fix the Xing SIT proposal's holes (see below).
5. Trade hubs, hedge basis (electricity: liquid hub plus separate basis instrument).
6. Settle to a transaction-based, reproducible, auditable index (Ornn OCPI model; not Silicon Data SDLLMTK).
7. Budget surveillance as a core operating cost; "The exchange that runs it becomes the price-discovery venue by default."

### 12.4 Reference designs by other parties (fungibility C)

**Xing "SIT" futures proposal (arXiv:2603.21690):** Standard Inference Token benchmarked to GPT-4-Turbo as of Jan 2024 (MMLU at least 86%, HumanEval at least 67%, GSM8K at least 92%); lot = **1,000,000 SIT**; tick **$0.01 per M**; 6 consecutive monthly + 4 nearest quarterly contracts; cash settlement; index with **30% single-provider weight cap**; initial margin alpha about 3; maintenance margin 75% of initial; price limits +/-15% and +/-25%; designated market-maker minimum **$50M net capital**, quotes at least 80% of trading hours. Missing: context length rules, throughput SLA, quantization treatment, grade tiers, definition of the quality-normalisation term, audit protocol, benchmark update procedure. The benchmarks are "saturated and heavily contaminated in 2026."

**Silicon Data SDLLMTK:** expenditure-weighted token price index, **200+ open and 120+ proprietary models, 20+ price/volume sources**, daily, on Bloomberg; decomposed into Pricing / Mix / Composition. Not reproducible, a cost-of-consumption indicator: "Do not settle to it."

**Ornn OCPI:** transaction-based, "not scraped offers, not surveys, not estimates"; covers H100 (about $1.80 to 1.90/hr shown), H200, B200, B300, A100, RTX 5090; 400+ data-centre operators, investors and AI companies; Bloomberg Terminal; ICE futures pending regulatory approval; **$33M Series A led by a16z**. Verdict: "follow OCPI's methodology posture."

**SF Compute:** unit node-hour, SKU like `ams-1-h100`; key move: ownership decoupled from delivery ("the buyer owns a claim on capacity, not a session"); resale via standing orders minus a variable platform fee. (Note a mismatch on take rate: 02-market says about 10%; fungibility says "variable platform fee".)

**Commodity-exchange patterns worth stealing (C6):** WTI (grade = a band on multiple measured attributes; named delivery point; ratable delivery; requesting party pays inspection); Henry Hub (quality by incorporation-by-reference to a third party's standard; unit = energy, not volume); electricity LMP (hubs plus basis instrument); Coffee "C" (par grade plus differential table for substitutes; flagged unverified).

**Gateway architecture (D)** in brief, for a technical appendix only: OpenAI-compatible API is the de facto delivery interface but a lossy one (drops cache breakpoints, residency, thinking-block structure), so grade-material parameters need an extension namespace; OpenRouter's routing parameters (quantizations, ZDR, data collection, price caps, throughput/latency percentiles) are "effectively a machine-readable contract grade specification." BYOK (bring your own key) means the buyer bears provider-side spend and the exchange only brokers and verifies. Security note: LiteLLM supply-chain compromise March 2026.

---

## 13. Proposed copy and quotable lines found in my slice (verbatim from the corpus)

These are drafts or phrasings in the source documents. None is marked "approved." Check the brand/copy documents (outside my slice) for the approved set.

1. "T&E makes AI compute commitments legible, transferable and enforceable." (02-market §1.2)
2. "The measurable market today is the waste inside enterprise AI commitments; the market being created is the clearing and price-formation layer beneath compute derivatives." (02-market §1.2)
3. "How much AI commitment do you hold, when does it expire, and how much will you strand?" (02-market §9, the qualifying question and the demo)
4. "That silence is the wedge." (02-market §9)
5. "Recover something from a total loss beats get a better price every time." (02-market §9)
6. "I want capacity cheaper" versus "I am wasting money I already spent." (02-market §5 table: Touchmark vs T&E customer problem)
7. "Physical spot first, derivatives six years later, never the reverse." (02-market §6)
8. "The only winning entry is beneath them." (02-market §5; internal framing, not for public copy)
9. "Read the caps to learn whether you are being offered a business or a feature." (analogues §1)
10. "Liquidity is a consequence rather than a cause of contract success." (Bank of England WP 70, quoted in 02-market §7)
11. "An index nobody settles against is a blog." (02-market §3)
12. "A provider cannot credibly publish the price of its own product." (02-market §4(e))
13. "Do not build the gift-card version of a token exchange." (analogues §7, internal)
14. "Grey token relays are SIM boxes." (analogues §4)
15. "Settle to a transaction-based, reproducible, auditable index." (fungibility synthesis 6)
16. "Price per unit of capability falls forever; price of a specific SKU does not." (02-market §3)

---

## 14. Guardrails found in my slice

**Claim-discipline rules the corpus sets (apply to every deck):**

- Present the 3.5% year-three penetration as **aggressive, not conservative**; present the **smaller** SAM ($5.5 to 8.1B), not BCG's $54 to 80B or the $85B TAM, as the serviceable market.
- Never use the naive "10% of $85B" pitch.
- Never quote the Cast.AI 5% GPU utilisation as an average; it is a biased-sample floor.
- Label the 30%, 20 to 30%, 40 to 60%, about $0.4B and 3.5% figures as estimates or assumptions; state that the credits-expiring-unused share has "no public data."
- Claim a **head start, not a moat**: "A founder who claims a moat and is wrong loses more credibility than one who claims a head start and is right." Do not oversell the FinOps-incumbent defensive claim ("thinnest defensive claim").
- Do not describe Raise and Cardpool as the same company.
- Do not describe grey relays as competitors; they are a fraud channel. Do not describe Vectoral as a competitor; it is a partner.
- Do not say a token is fungible; the corpus's whole design assumes it is not.
- Do not imply the CME x Silicon Data futures have launched; as of the source they were "announced, pending regulatory review." Verify current status before use.
- Do not use provider list price as the baseline for fraud screens; the baseline is the T&E index (legitimate prepaid runs about 0.30 x on-demand list).
- Treat TEE verification as unavailable for closed-weight frontier models (do not claim attested delivery for them).
- Treat "this-or-better" SF Compute spec, BIFFEX death, Coffee C details, PJM nodal details and CME May 2026 reference as **unverified** (see fungibility "Gaps flagged" and analogues flags).
- The corpus says to sell to buyers as "the party that raises their commitment renewal rate," not as a reseller (02-market §8 point 4).
- Positioning discipline: T&E must not hold inventory risk (principal); Arbinet-style credit risk is acceptable, inventory risk is not (02-market §6).

**Banned words / "we are building" vs "we operate" rules / unverified-claims blocklist:** my three files do not contain a banned-word list, a "we are building yes, we operate no" rule, or a named unverified-claims blocklist. Those must come from other slices (the founder guardrail documents). The nearest equivalents in my slice are the claim-discipline bullets above and the "unverified" flags listed.

---

## 15. Conflicts, supersessions and staleness

| # | Issue | Detail | Which is later / what to do |
|---|---|---|---|
| 1 | Year-3 revenue band | 02-market uses digest band **$11 to 34M**, notes the stated inputs (2 to 5% penetration at 8 to 12%) give **$10.9 to 40.8M**; central case **about $23.8M** | 02-market (26 Aug) defers to `06-business-model-and-financials.md` §3; check 06-v2 (later) |
| 2 | Layer 2 only | 02-market §2.5 says the $23M excludes Layer 0/1 revenue and "disagrees with the strategy doc" | Check 01-strategy-teardown and later docs 19, 20, 06-v2 for the reconciled revenue model |
| 3 | StubHub take rate | 02-market: 20.4% (FY2024) and "about 19 to 20%"; analogues: 10% buyer + 15% seller (about 25%) in its early era | Use 20.4% FY2024 for take-rate benchmarking; the 25% is historical |
| 4 | SF Compute fees | 02-market: about 10% take; fungibility: resale minus "a variable platform fee" | Use "about 10%" only with the 02-market attribution |
| 5 | SF Compute "this-or-better" | 02-market states it as a lesson; fungibility C5 says unconfirmed in public docs | Treat as unverified |
| 6 | CME compute futures date | 02-market: CME x Silicon Data announced **5 Oct 2026**, ICE x Ornn **19 May 2026**. fungibility C6/gaps: "CME compute futures ... announced in May 2026 alongside ICE," primary source 404 | Probable conflation; the 02-market dates are more specific and later. Verify |
| 7 | Black attribution | analogues header: monograph is Deborah G. Black, not Fischer Black | Use Black (1985/86) / Silber |
| 8 | "Ten cases" | analogues title says ten; nine numbered sections (bandwidth and IPv4 combined) | Cosmetic |
| 9 | Failure-rate figure | fungibility: "about 46%" and 45.83%; plus 12.50% = about 58% anomalous; 02-market says "fake roughly half the time" | Use 45.83% (failed) and cite 58% only as total anomalous |
| 10 | Date-relative statements | 02-market (26 Aug): "comments due 20 Oct, 55 days from today"; "Sonnet 5 +50% ... six days away"; "CME listing on 5 Oct"; "Azure cliff 1 Feb 2027 is M6" | As of **13 Oct 2026**: CFTC deadline is **7 days away**; the 1 Sep Sonnet 5 increase has happened (verify whether it held); the CME listing date has passed (verify listing/approval status); the Touchmark, Ornn, Silicon Data status needs a fresh check |
| 11 | Individual developers | 02-market §9: "Individual developers are explicitly out" of Layer 0. Project memory (outside my slice) records later founder decisions on personal users and tiny companies with no officers (Sep to Oct 2026) | Likely superseded for the product; verify in the app plan files |
| 12 | Product naming | 02-market uses layer names T&E Register / Desk / Clear / Index; the live product is "Exchange of AI" | Check brand docs for current names |
| 13 | Layer timeline | Month ranges (0 to 9, 6 to 18, 12 to 30, 24 to 48) are 26 Aug plans | Later docs 19, 20, 06-v2 may change; verify |
| 14 | Azure exchange cliff | Not a conflict but time-critical: 1 Feb 2027 is about 3.5 months from 13 Oct 2026 | The Azure recovery play is a wasting asset |
| 15 | OpenAI shutdown date | gpt-3.5-turbo, gpt-4, o1 etc. scheduled to shut down **23 Oct 2026**, 10 days after today | Useful live "why now" example; verify still scheduled |

---

## 16. Open questions: what a deck needs that my sources do not answer

1. **Current status (Oct 2026) of the CME x Silicon Data futures** (approved? listed? volume?) and of ICE x Ornn. Source ends 26 Aug.
2. **Outcome of the CFTC comment** (filed? by whom? on what date) and any change after 20 Oct.
3. **Did the 1 Sep Sonnet 5 price increase take effect and hold**, and have DeepSeek increases held?
4. **Any named design partner, anchor customer, pilot or letter of intent.** 02-market only says "secure two named anchors before publishing v1" and names Touchmark as a possible anchor; no customer evidence is in my slice.
5. **Revenue, traction, users, pipeline.** The source says T&E is "pre-revenue" (as of 26 Aug). No current numbers.
6. **Share of credits expiring unused.** The weakest number; "no public data exists." Is a survey or customer-data collection planned?
7. **The digest (`00-digest.md`) primary sources** behind every market figure ($85B, $55 to 80B, 88% concentration, BCG $140B, Menlo, Gartner) are not in my slice; the deck writer needs the digest tags before labelling them [HARD] or [MED].
8. **The 59% inference share for 2027**: no source named.
9. **Turkey market**: $32 to 80M LLM API spend is an estimate with no method shown in my slice; no total Turkish AI market, no regulator view beyond FX/TRY denomination and the legal-uncertainty survey.
10. **Government and regulator audience content**: the slice covers the US CFTC and IOSCO, the EU ETS and Turkey's EPİAŞ as precedent, but nothing on Turkish regulators (SPK, BDDK, MASAK, KVKK, Competition Authority), EU AI Act, or GDPR beyond an "Article 28 GDPR DPA" mention. Not answered here.
11. **Public-audience or user-facing market story** (consumer, small company): not covered; the slice is institution-focused.
12. **Pricing for T&E products at current stage**: only ranges ($1 to 4k/month estimate; 10 to 20% success fee; bps on spend under management; 10% clearing take). No final price list.
13. **Team, funding raise amount, valuation, use of proceeds**: none in my slice.
14. **Which competitor facts are still current**: acquisitions (Portkey to Palo Alto 30 Apr 2026; Helicone to Mintlify; OpenRouter to Stripe) are as of 26 Aug.
15. **Whether FinOps incumbents (Finout, Vantage, CloudZero, Flexera) have shipped AI commitment tracking since 26 Aug.** The falsifier list says this is the fastest-moving risk.

---

## 17. Quick-use fact sheet for one-pager and decks (all figures with tag and source above)

- Problem: companies pre-commit to AI capacity and strand part of it; nobody measures it; providers' terms bar transfer.
- Size: total inference economy about **$85B (2026)**; economic serviceable market **$5.5 to 8.1B** (estimate); about **85%** locked by contract not economics; legally transferable today **$0.5 to 1.5B**.
- Year-3 illustrative revenue: about **$23.8M** from **3.5%** penetration (assumption, "aggressive") and **10%** take, Layer 2 only.
- Timing: CFTC docket open, comments close **20 Oct 2026**; ICE x Ornn (19 May) and CME x Silicon Data (5 Oct, pending review) both signal compute is becoming a traded commodity; prices turned (H100 one-year **$1.70 to $2.65/hr**, +56%); inference overtaking training in 2026; Rubin (2027 to 2029) strands Hopper-era commitments.
- Competitors: routers consolidated (Stripe/OpenRouter about **$7.5B**); grey relays are fraud; forward market just opened (Touchmark, 14 Aug); indices disagree (Ornn vs Silicon Data); FinOps adjacent; providers capped and hostile.
- Differentiator: demand-side origination, measurement first, no provider permission needed for Layers 0 and 1, administrator position for an independent transaction-anchored index.
- Honest defensibility: an **eighteen-month head start** on a compounding dataset and a sequence nobody else runs; not a structural moat.
- Why a token is not a commodity: 13+ attributes; **44x** legitimate price spread; **45.83%** of audited relay endpoints failed model identity; cheap continuous auditing exists (**$0.39** per audit sweep).
- Precedent summary: AWS RI marketplace (12%, $50,000 cap) shows providers cap secondary markets; Nord Pool/EPİAŞ show sequencing; Arbinet shows quality measurement and also how exchanges lose; IPv4 shows liquidity follows liberal registries; Baltic shows data beats flow; gift cards and miles show what not to build; StubHub shows underwriting trust yourself.
