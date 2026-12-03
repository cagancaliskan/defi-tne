# Notes — Thesis, strategy and the chosen scenario (T&E / Exchange of AI)

Prepared 13 Oct 2026 for the master brief (VC one-pager + decks for investors, public, companies, users, governments). Slice: thesis, strategy, the chosen scenario.

**Files read in full:**
- `Desktop/T&E/PROJECT-BRIEF.md` (synthesised 14 Sep 2026; summarises later docs 19, 20, 06-v2 v2.1) — cited **[BRIEF §n]**
- `İşler/TnE/exchange-of-ai/INDEX.md` (27 Aug 2026, Turkish) — **[INDEX]**
- `docs/01-strategy-teardown.md` (26 Aug 2026, V3 revision) — **[01 Part/§]**
- `docs/13-resolving-the-open-tensions.md` (26 Aug 2026) — **[13 §]**
- `diger/00-scenarios-overview.md` (undated; pre-4 Sep; S1–S7) — **[00-SC]**
- `diger/01-V3-the-flywheel.md` (26 Aug 2026, "Selected direction") — **[V3 §n]**
- `diger/02-S8-open-weight-network-plan.md` (4 Sep 2026, Turkish, v0.1 draft for approval) — **[S8 §n]**
- `research/00-digest.md` (26 Aug 2026) — **[DIG §letter]**

**Checked for supersession only (not in my slice, skimmed headers/decision blocks):** the app plan files `~/.claude/plans/build-the-whole-system-silly-seahorse.md` (v4.1, 22 Sep) and `now-we-must-turn-abundant-lollipop.md` (9–11 Oct), and the build-state memory notes. Cited **[PLAN-22Sep]**, **[PLAN-9Oct]**, **[PLAN-11Oct]**, **[MEM]**. Other agents probably hold the full reading of those.

**Provenance tags.** The corpus uses `[HARD]` (verified from a primary source), `[MED]`, `[SOFT]`, `[EST]`, `[VERIFY]`, `UNVERIFIED`, `FLAG` (a decision left to the founder). Most figures in docs 01/13/V3/digest carry **no inline tag**. They are written as verified facts, and the digest calls itself "facts every document must be consistent with". I mark those **untagged** and name the source. INDEX lists six figures as "[HARD] or primary-sourced" safe for a public page; they are marked **[HARD per INDEX]**. Before any figure goes public, the corpus requires it to pass doc 12's blocklist (not in my slice).

---

## 0. Supersession map (read first)

| Earlier position | Later position | Which governs |
|---|---|---|
| 01 Part 3: four layers run in strict order (Register → Desk → Clear → Index) | V3 flywheel (26 Aug): one closed loop. Desk outreach starts in week 1; index starts as a governance shell | **V3** (01's own header says Part 3 sequencing is superseded) |
| 01 Appendix positioning: *"T&E is the clearing layer for AI compute."* | 01 change log #2 (26 Aug): *"T&E builds the price of compute."* is the only external sentence | **"builds the price of compute"** |
| Old landing positioning: *"an ad exchange, but for AI tokens"*, "30–70% savings through multi-provider routing" [01 L6] | Retired by the teardown | **Retired. Never use** |
| 01 Tension 1 / V3 §5: Layer 2 launches *financially settled*, ECP-only (cash-settled forwards), from a Delaware C-corp at month 6–9 | BRIEF (14 Sep, docs 19/20/06-v2): Layer 2·1 = **consent-gated assignment market** of physical "slices" from **M2**. Layer 2·2 = standardised `DGT` venue from **M31**. "No cash-settled instruments from this entity". CFTC letter is "measurement only, **never the transfer venue**" | **BRIEF** (later) |
| 01 Layer 2 "T&E Clear", months 12–30 | 2·1 from M2; 2·2 from M31 (v2.1; was M25 in v2.0) | **BRIEF** |
| 01 Layer 1 Desk, months 6–18; pre-mortem 7 says "desk revenue starts at month six" | V3: desk outreach week 1. BRIEF pilot 1 weeks 3–8. First print by 23 Oct 2026 (M2) | **V3/BRIEF** |
| 01 Layer 1 desk success fee 10–20% | BRIEF §1/§7: desk fee **15%** of documented value recovered; market seller fee 10% (Mode 1) / 8% (Modes 2–3) + 2% buyer (Mode 3) | **BRIEF** |
| 01 L14 financials: Y3 total revenue **$7.85M**, **$43.5M run-rate by M48**, Layer 2 Y3 **$2.25M** (from original doc 06, 26 Aug) | BRIEF §11 model v2.1: Y3 **$8.40M**, 48-month revenue **$35.03M**, EBITDA **+$4.14M** | **BRIEF v2.1** |
| Contract unit: 01 Part 4 "G-grade sustained throughput, delivered in window W, under data class D, in region R". INDEX calls doc 04's unit **dTok** | BRIEF: venue instrument is **`DGT`** graded throughput | Naming conflict, see §25. **`DGT` is the later name** |
| 01 pre-mortem 5: stolen if ≥60% below "the prevailing T&E index for the same (G,R,D)" | BRIEF §6: refuse any listing whose ask is >60% below the **corridor reference**; this check runs first | **BRIEF** |
| BRIEF §6 Mode 1: desk matches sellers and buyers by hand by phone or email | PLAN-9Oct founder decision: "desk matching by hand → posted offers, buyer presses Buy". Paperwork digitised, "mostly full-autonomous" | **Founder 9 Oct** for the product (the market-structure docs were not re-written, see §25) |
| BRIEF §13 open: "whether an empty corridor may be opened by a desk-discretion waiver" | PLAN-11Oct "#16 strike (no desk waiver; an empty corridor refuses, ADR-18)", decided under standing authority, reversible | **No waiver** (provisional) |
| Corpus customer = enterprise FinOps/CFO/procurement | Founder 25 Sep [MEM]: "we will also have personal users, or companies with a few people". PLAN-9Oct: four experiences "Personal · Just me · Team · Departments" | **Founder**: personal users and tiny firms are in scope for the product |
| BRIEF §1/§3: Stripe Connect is the licensed party | PLAN-11Oct: payment model = "marketplace split, T&E instructs" (processor safeguards funds; collect on consent, hold, release ≤28 days, refund; fee invoiced apart, never netted). Stripe and iyzico handlers built | **Founder 11 Oct**; same perimeter, processor not fixed to Stripe alone |
| V3 §5: Turkish opco now, Delaware C-corp month 6–9, index subsidiary | PLAN-11Oct: entities "globally; be prepared for everything" (TR→US, US→TR, TR→TR, US→US). "**nothing incorporated yet**" | **11 Oct**: no entity exists yet |
| S8 open-weight network (4 Sep): proposed as an added scenario | Not mentioned in BRIEF (14 Sep) or the app plans | **Status unknown.** Probably not adopted. Do not present it as company strategy (§7.3) |

---

## 1. Identity and naming

- **Company:** **T&E (Token and Exchange)**. It is the holding entity and "is never marketed" [01 front matter; V3 header; BRIEF §1; INDEX "holding tüzel kişiliği, pazarlanmaz"].
- **Platform brand:** **Exchange of AI**. Domains: `exchangeof.ai` and `exchangeofai.com` [01 front matter; V3]. BRIEF lists only `exchangeof.ai`. `exchangeofai.com` was "RDAP-verified available on 26 Aug 2026" [01 change log #4]. Whether it was later registered is not stated (open question).
- **Naming risk, carried forward:** "T&E" is the standard finance-department abbreviation for *Travel & Entertainment*, and the named buyers are CFOs and FinOps leads [01 change log #4].
- **Jurisdictions:** "There's a Turkish entity plus Delaware exposure" [BRIEF §1]. V3 §5 plans a Turkish opco now, a Delaware C-corp before the first cash-settled contract (target month 6–9), and a separate index entity. **Superseded/clarified 11 Oct: "nothing incorporated yet"** [PLAN-11Oct]. The founder wants to be ready for every direction between TR and US.
- **Languages:** the app is built in **English and Turkish** (next-intl EN/TR) [MEM token-trade-project; PLAN-9Oct].
- **The single external sentence:** **"T&E builds the price of compute."** [01 Part 3; V3 §9; BRIEF §1 "we build the price of compute"].

---

## 2. The thesis

**V3 thesis line (verbatim):** *"Compute is becoming the largest commodity market on earth and it has no price. Build the venue and the benchmark together, so that each one solves the other's bootstrap problem."* [V3 header]

**The rebuild in one line (verbatim):** *"stop trying to trade leftover credits, and become the layer that makes AI compute commitments legible, transferable, and enforceable. Measure it, reclaim it, guarantee its delivery, publish its price. The exchange is what that becomes — it is not what you launch."* [01 Part 0]

**The regulator has named the gap.** CFTC, 19 Aug 2026 (quoted verbatim in 01 Part 0, DIG §G): *"compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions"* and *"certain published compute price series are constructed from posted rates that compute capacity providers themselves administer."* Chairman Michael S. Selig: *"America cannot win the AI race without a robust derivatives market for compute."* [DIG §G; 01 S11]

**A competitor's CEO corroborates it.** Carmen Li, CEO of Silicon Data, in CME Group's release for the 5 Oct NYMEX listing (pending regulatory review), said that two companies buying "the exact same GPU capacity could pay wildly different prices" and had no way to compare. The full quote is in 01 Part 2 S1 and 13 Channel 5. The corpus calls it "our slide, written by our nearest competitor's CEO and published by an exchange." [01 S1; 13 Channel 5]

**The core insight chain (from the teardown):**
1. Reselling leftover AI credits cannot be built. The object is legally void, the supply is mostly fraud, and the product is fake about half the time [01 L1–L3].
2. What can be built is a measurement, recovery and price layer over **enterprise AI commitments**. That means take-or-pay or prepaid reserved capacity, which cannot be transferred and is forfeited when unused [BRIEF §1].
3. The commitment that most often hurts is not wasted volume but a **fixed rate sitting above a falling market**. That is onerous under IAS 37.68 *at 100% utilisation*, and testing it needs a market price that does not exist. **Compulsory demand therefore attaches to the index, not to the measurement product** [13 Channel 1].
4. A brokered, provider-consented deal is an arm's-length transaction, so it produces an **index-grade print with no venue**. The flywheel can turn one consented deal at a time [V3 §3; 13 Tension 1].
5. **Delivered compute is "a StubHub asset, not a CME asset"**: 5–15% take, delivered once, no turnover multiplier. The turnover multiplier only comes with an index and a financial layer [01 L14; DIG §L].

---

## 3. The problem

### 3.1 The problem in the current (Sep 2026) framing [BRIEF §1]
"Enterprise AI commitments can't be transferred." Examples: Azure PTU reservations, OpenAI Guaranteed Capacity, Vertex GSU, Bedrock Provisioned Throughput, Anthropic Priority Tier, and neocloud take-or-pay contracts. Anything unused is forfeited. Companies are left with two bad choices:
- commit to the *safe* number and spill over into list-price spend, or
- over-commit and strand capacity (Flexera: **29%** waste, 2026).

### 3.2 Nobody can measure it [01 S2; DIG §E]
- **Finout:** "no AI commitment clearly discloses whether unused capacity rolls over or is forfeited, and utilization visibility is broken across all vendors." Untagged [DIG §E].
- Bedrock Provisioned Throughput bills **hourly regardless of use**. Vertex charges the full term on early cancellation. OCI has a **744-hour** floor [DIG §E; 01 S2].
- **Azure** reservation refunds are capped at **$50,000** of cancellations per rolling 12 months, across all reservations on a billing profile or enrolment. The refund goes back to the original payment instrument [01 S2]. Untagged.
- The corpus's line for this: *"You cannot trade what you cannot measure — and right now nobody can measure it."* [01 S2]

### 3.3 Who suffers
- **Commitment holders** (enterprise buyers of AI capacity), not the sellers. Neoclouds are sold out; "the waste is entirely downstream. Your supply is not CoreWeave — it is CoreWeave's customers." [01 S3]
- **CFOs** who have to justify a large commitment to a board with no benchmark [13 Channel 5].
- **Providers**, whose enterprise sales cycles slow because buyers cannot defend the number internally [13 Channel 5].
- **Emerging-market developers** who face a 5–10× effective price premium [DIG §K; 01 S12].
- **Regulators and exchanges.** CME and ICE futures settle against indices built from posted rates, and the CFTC criticised those by name [V3 §8; DIG §G].

### 3.4 The original idea and why it was killed (teardown summary) [01 Part 1]
The founder's first idea was a second-hand marketplace for AI credits and tokens ("an ad exchange, but for AI tokens"). Fourteen findings:

| # | Finding | Severity |
|---|---|---|
| L1 | The traded object does not legally exist. Every major provider bans credit/key transfer. OpenAI and Groq: *"We prohibit and do not recognize any purported transfers…"*, so the transfer is void | FATAL |
| L2 | The supply is crime. Grey-market discounts are 40–60% (Western brokers) and **94–98%** (Chinese relays). Only a near-zero cost basis (fraud) clears there | FATAL |
| L3 | The product is fake about half the time: **45.83%** of 17 audited relays failed model-identity verification (CISPA) | FATAL as framed |
| L4 | Tokens are not a commodity: 13 attributes, **~44×** legitimate price spread, SKUs churn every 3–6 months | FATAL to the unit, not the business |
| L5 | Three funded adversaries (Stripe Radar, Okta/Auth0, Vectoral) exist to kill grey supply | SEVERE |
| L6 | Routing is a commodity toll that just got bought (OpenRouter → Stripe ~$7.5B). Gateways converged on 5–5.5% on credit purchases and 0% on tokens | SEVERE |
| L7 | The closest analogue is airline miles: the issuer can revoke at the point of consumption, so no title passes | SEVERE; defines the constraint |
| L8 | Bandwidth trading failed (RateXchange: 60–90 day fulfilment, up to 9 of 10 trades failed) | SEVERE |
| L9 | "Prices only go down" no longer holds. Two-way volatility now exists | **RESOLVED (good news)** |
| L10 | Touchmark (YC S26) launched a forward market for inference tokens on 14 Aug 2026 | SEVERE; changes the entry point |
| L11 | Money handling is the regulatory trap (escrow = money transmission; *Monex* actual delivery; Howey lost on marketing copy) | MANAGEABLE |
| L12 | Turkey constraints: TRY for TR↔TR, Delaware escheatment, no tokenisation (Law 7518 / MiCA) | MANAGEABLE |
| L13 | Turkey is not a market (2026 LLM API spend ~$32–80M) | STRATEGIC |
| L14 | Exchange economics need a financial layer (StubHub-shaped take; no turnover multiplier without an index) | STRUCTURAL |

Sharpest conclusion: *"the discount-resale business — the original idea — is the one product that works in neither regime."* [01 Tension 2]

---

## 4. Why now

| Fact | Value / date | Tag | Source |
|---|---|---|---|
| CFTC Request for Comment on listing compute derivatives | Release 9286-26, **19 Aug 2026**; 91 FR 54259 (21 Aug 2026); Docket **CFTC-2026-1850**; RIN 3038-AF77; **23 questions**; comments due **20 Oct 2026** | [HARD per INDEX] for docket and deadline | DIG §G; 01 S11; INDEX |
| CME × Silicon Data H100/B200 Rental Index Futures on NYMEX | **5 Oct 2026**, "pending regulatory review" (INDEX: never drop that phrase). Cash-settled to Silicon Data hourly indices; one contract = one month of GPU rental | [HARD per INDEX] | DIG §D; INDEX |
| ICE × Ornn GPU Compute Futures (OCPI) | announced **19 May 2026** | untagged | DIG §D |
| Ornn and Silicon Data disagree materially on the same GPU on the same day | — | untagged | DIG §D; 01 S1 |
| H100 spot range, Aug 2026 | **$2.19–$11.06**/hr; "5× spread" (01) / **5.05× spread** (INDEX); neocloud median **$4.17**, hyperscaler median **$7.89** | [HARD per INDEX] for the range | DIG §F; INDEX |
| Azure reservation exchange cliff | **1 Feb 2027**: reservations become non-exchangeable except one final exchange if bought before then. That is model month **M6** | [HARD per INDEX] | 01 Layer 1(a); BRIEF §3; INDEX |
| Stranded pool on a clock | NVIDIA Rubin "up to 10× lower cost-per-token versus Blackwell". Hopper fleets on 2025 three-year take-or-pay contracts become uneconomic in 2027–29 while the dollar commitments survive | untagged | 01 S4 |
| OpenRouter acquired by Stripe | **~$7.5B, 19 Aug 2026**, 82 days after a $113M Series B at $1.3B | untagged | DIG §D; 01 L6 |
| Touchmark launch | 14 Aug 2026 | untagged | DIG §D |
| Anthropic KYC tightened | government ID + biometric from **8 July 2026** | untagged | DIG §B; 01 L5 |

**Prices now move both ways (L9)** [01 L9; DIG §F; all untagged]:

| Event | Move | Date |
|---|---|---|
| Claude Sonnet 5 introductory → standard | $2/$10 → **$3/$15 per M (+50%)** | effective 1 Sept 2026 |
| DeepSeek "significant increase" | guidance to model at 2–3× current rates | notice 6 Aug 2026 |
| GPT-5.4 vs GPT-4.1 | $2.00 → **$2.50 (+25%)** | Mar 2026 |
| Gemini 3.1 Pro long-context tier | $2→$4 in / $12→$18 out above 200k ctx | 2026 |
| CoreWeave list price | **+25%**, "effectively sold out" | July 2026 |
| H100 one-year contract | $1.70 → **$2.65/hr (+56% in five months)** | Oct 2025 → Mar 2026 |
| H100 spot | **+10% in four weeks** | 2026 |
| DeepSeek R1 vs V3 (reasoning tier) | $0.14 → $0.55 (+293%) | DIG §F only |
| Gemini 2.0 Flash vs 1.5 Flash | $0.075 → $0.10 (+33%) | DIG §F only |

The key distinction (verbatim): *"price per unit of capability falls monotonically forever… Price of a specific SKU does not."* *"A contract on 'frontier capability' is unhedgeable. A contract on a specified capability grade in a specified delivery window is hedgeable."* [01 L9]

Forward curve, 19 July 2026, all in backwardation: B200 spot ~$5.62 → 36-mo ~$5.17 (−8%); H100 ~$2.72 → ~$2.38 (−13%); A100 ~$1.65 → ~$1.40 (−15%). Untagged [DIG §D].

---

## 5. What survives the teardown — S1–S13 [01 Part 2]

These are the load-bearing facts for any deck.

- **S1 No price discovery.** H100 spread $2.19–$11.06. Two published indices disagree. The CFTC says so. Carmen Li's quote corroborates it.
- **S2 Nobody can measure AI commitment use**, not even the vendors (Finout).
- **S3 The stranded capacity sits with buyers, not sellers.** BCG: **1%** data-centre vacancy; **92%** of new capacity pre-committed before construction. CoreWeave: **96%** of revenue from take-or-pay. Flexera: **29%** waste. Cast.AI: enterprise GPU utilisation **as low as 5%** (DIG: "biased sample — floor observation, not fleet average"). **Bridge rule:** whenever you use the 29%, say that Flexera measures general IaaS/PaaS provisioning waste, **not** prepaid-commitment forfeiture. INDEX gives the same caveat in Turkish.
- **S4 The 2027–29 stranded pool** (Rubin vs Hopper) is enormous and on a clock. "the venue that is already operating when it arrives wins it."
- **S5 OpenAI Guaranteed Capacity** is the one exchange-compatible instrument: up to **1B tokens/minute**, 1–3 year terms, not model-locked, portable across model families and clouds. *"If anything trades first, it is this."*
- **S6 The IPv4 lesson** turns a provider from hostile to cooperative. ARIN 2024: **752 transactions, ~$60.6M**. RIPE absorbed **+6.8M** addresses in 2025. Line for the provider: *"Transferability is not a leak in your commitment product. It is the feature that makes customers willing to sign a bigger one. Whichever of you makes commitments transferable first will win the commitment demand."*
- **S7 Arbinet's venue-measured quality** is now buildable for inference (LLMmap, KBF, TEE).
- **S8 StubHub FanProtect.** The venue underwrites trust itself. A compliant venue can never beat a fraud relay on price. It sells recourse, provenance and legal defensibility.
- **S9 Nord Pool imbalance settlement.** Failure to deliver triggers an automatic financial consequence instead of a lawsuit.
- **S10 EPİAŞ sequencing**, which a Turkish founder can point at: balancing 2006 → day-ahead 2009/2011 → intraday 2015 → gas spot 2018 → futures 2021. Physical spot first, derivatives later.
- **S11 The CFTC comment window** is the highest-leverage free action.
- **S12 Emerging-market demand.** It turns capacity worth **$0 at expiry** into **$0.20–0.40 on the dollar**. Turkey needs ~4–8× cheaper, India/Nigeria 10–20× (estimate per DIG §K).
- **S13 Lease classification is mandatory** (IFRS 16.59(b)(iv)) and the filing evidence is huge: Microsoft **$329.1bn** of leases not yet commenced (FY2026 10-K); Meta **$278.99bn**, plus **$349.31bn** of non-cancelable commitments with **$53.52bn** due in 2026 (10-Q, 30 Jun 2026); CoreWeave **$60.7bn** RPO, up from **$15.1bn**, ~5-year weighted-average term (FY2025 10-K). *"$60.7bn of RPO is, by definition, $60.7bn of purchase obligations sitting in customers' footnotes"*. The corpus calls this the **hard top-down market anchor**, to be preferred over bottom-up estimates. Untagged but filing-cited.

---

## 6. The chosen strategy: V3, "The Flywheel"

**Status:** "Selected direction, 26 August 2026. Supersedes the sequential plan in 01 Part 3 — same four layers, materially more aggressive timing and an explicit US-entity path." [V3 header] INDEX also labels `01-V3-the-flywheel.md` "**seçilen strateji**" (the chosen strategy). In Sep 2026 the BRIEF re-expressed the layers (Register / Desk / Assignment market / Standardised venue / Index) with the same flywheel: "slices → prints → reference price → index → derivatives. Prints are the part that compounds." [BRIEF §1]

### 6.1 Why the alternatives fail alone [V3 §1]
- **V1, venue first:** dies on the cold start. *"Liquidity is a consequence rather than a cause of contract success."* (Corkish, Holland & Vila, Bank of England WP 70, 1997)
- **V2, index first:** dies on adoption. *"An index nobody settles against is a blog with a chart."*
- **V3, both as one system:** the index gives the venue a reason to trade there, and the venue gives the index arm's-length prints (IOSCO P7).

### 6.2 The loop, mechanically [V3 §2]
1. **REGISTER.** Read-only access into enterprise AI billing produces the **exposure register**: who is long which grade, who is short, how much, expiring when. This is "Pre-trade transparency that exists nowhere else."
2. **DESK.** Turns visible exposure into bilateral trades "with the provider in the room", for a success fee. Every closed deal is a **print**.
3. **INDEX.** Prints anchor the assessment. *"Ten real prints beat ten thousand posted rates."*
4. **VENUE.** People trade where the price forms, which brings more flow and more prints.
5. **SETTLEMENT.** A listed contract settles against the index. That is *"statutory-grade forcing, delivered privately — and it is the moat."*

**The threshold that matters most:** **five prints from three unrelated counterparty pairs**. Below it the output is an *assessment* and must be labelled one (doc 04 §8) [V3 §2]. BRIEF §8 later tightens the publication rule: an unflagged series point needs **≥5 arm's-length transactions from ≥3 unrelated pairs, no pair >40%, no contributor >30%** [EST].

### 6.3 The bootstrap unlock [V3 §3; 13 Tension 1]
*"The desk generates index-grade prints without a venue and without financial settlement."* A brokered deal with the provider's written consent for that one transaction is a concluded arm's-length transaction, which IOSCO Principle 8 ranks at the top. It enters the hierarchy at **rank 1b, full weight**. So *"you do not need provider consent for a marketplace… You need provider consent for one deal at a time, which is a normal commercial conversation, not a policy change."* "The gate stops being institutional and becomes a sales cycle." *"Five prints from three unrelated counterparty pairs is therefore reachable by a two-person desk with a phone."*
- **Limit:** an internal reallocation across one customer's own business units is **not a print**. It is desk revenue with no arm's-length price [13 Tension 1; BRIEF pilot 1 "desk revenue, not a print"].
- **Pitch consequence:** one print changes the story from *"we measure things"* to *"we cleared a trade and published the price."* [V3 §3; 01 change log #3]

### 6.4 One business, three activities [V3 §9; 01 Part 3]
Externally there is one sentence: **"T&E builds the price of compute."** Stripe says "payments infrastructure" and doesn't list its products, and T&E follows the same discipline.

| | Not a | But |
|---|---|---|
| Register | product line | how we get the data: nobody publishes commitment terms, so we read them |
| Desk | business unit | how we get the prints: a market's first trades are always brokered by people |
| Index | a second company *to sell* | **the output**, the thing being built. A separate administration entity in law, never a second pitch in the room |
| Venue | a second product | what the Index becomes once enough counterparties repeat |

*"Externally: one sentence. Internally: three activities."* The four-product list belongs only in operating detail, never on a slide or in a first meeting. **Tension for the deck brief:** the user wants presentations for many audiences. The corpus forbids the layer list on external surfaces, but companies and users will need to know what they can do. This is unresolved (§26).

### 6.5 Two price regimes, two products [01 Tension 2]

| | Tight regime (now → ~2027) | Loose regime (2027 →) |
|---|---|---|
| What is scarce | Capacity | **Certainty** |
| What T&E sells | **Information**: you are about to strand money, and the provider will renegotiate if you ask | **Price certainty**: a forward price for capacity you will need |
| Layer | 0 and 1 | 2 and 3 |
| Revenue shape | SaaS + success fee | Take rate + index licensing |
| Needs liquidity? | No | Yes |
| Needs provider consent? | No | No (financial settlement) |

Note: the "Needs provider consent? No (financial settlement)" line for the loose regime rests on cash settlement, which BRIEF §9 later moves out of this entity ("with or as a DCM"). **Partly superseded.**

### 6.6 Why go company by company [V3 §10]
1. No other way exists to get the data. Commitment terms live in PDFs and negotiated documents.
2. The first prints need a human (Arbinet ran Amerex; SF Compute brokered by hand; StubHub started with season-ticket holders).
3. It is a signal, not a weakness (Airbnb, Stripe, *Do Things That Don't Scale*).

**The test that separates this from consulting:** *"Does the tenth deal close cheaper than the first?"* Track hours-to-close and cost-to-onboard per deal, and put the trend in every investor update. BRIEF §5 builds this in: `hours_to_close`, `cost_to_onboard` and `days_to_consent` are derived from transition timestamps "from deal 1".

**The manual phase ends** when (a) the Register can ingest a commitment without a conversation and (b) repeat counterparties make a book cheaper than a phone call.

### 6.7 Beating Touchmark [V3 §4]

| | Touchmark | V3 |
|---|---|---|
| Inventory origin | Supply side: Wafer and providers with idle GPU, skewed to Chinese open-weight | **Demand side**: buyers' stranded commitments |
| Customer | Providers and large buyers | Enterprises with committed spend |
| Price data | Its own venue's prints only | Venue prints **+ Register telemetry across many buyers** |
| Index | None | The whole thesis |
| Eligibility | ECP carve-out for "commercial producers and commercial end users" that "excludes the entire long tail" | The tail is available |
| RFQ | Launch post says "launching", not running | Open |

The read: *"they are downstream of you, not ahead of you."* A single-venue index is what CFTC Appendix C flags as manipulable. Their trades should print into the T&E index: *"Do not attack their supply. Take the demand side and the reference layer, and let them become a contributor."*

### 6.8 Corporate structure and regulatory path in V3 [V3 §5] (partly superseded, see §0)

| Entity | Does | When |
|---|---|---|
| Turkish opco | Register (software), Desk (brokerage, advisory), engineering | Now |
| Delaware C-corp | Financial contracts, ECP-only, the venue | Before the first cash-settled contract, target month 6–9 |
| Index entity (holdco subsidiary) | Publishes the benchmark. Separate board seat, independent oversight member, information barriers, employee-trading prohibition | **Before the index publishes anything** |

V3 hard rules: no leverage, margin, financing, custody of funds, tokenisation or stablecoin payouts, and no marketing that says prices will rise.

### 6.9 What must be true in eight weeks [V3 §6] (W1 = 31 Aug 2026 per S8 §9)
1. **Three design partners** with the Register connected and real data flowing.
2. **The number:** *"we measured N companies and found $X of committed AI capacity they cannot consume, expiring on date D."* **N ≥ 6**, suppressed if under ~$1M.
3. **The CFTC letter filed and published**, with the company named.
4. **One closed brokered trade**, any size. The first print.
5. **A working product a stranger can operate in 90 seconds.**

Delaware is *not* on this bar. Doc 14 §0 governs operationally (not in my slice). 01 Part 8 adds that "Three connected partners is the week-8 bar". The week-8 date is **~23–26 Oct 2026**: BRIEF puts the "first print by 23 Oct 2026 (M2)" and INDEX gives the roadmap span as "31 Ağu → 23 Eki".

### 6.10 The pitch in one breath [V3 §8] (verbatim, see §20 for guardrail problems)
> *"Compute is on track to be a two-trillion-dollar market and it has no price. CME and ICE are both about to list futures — and both will settle against indices built from rates the providers themselves publish, which the CFTC criticised by name last week. We measure what enterprises have actually committed, we broker what they're about to strand, and every one of those trades is a real transaction print. Whoever anchors the reference price in real transactions owns the settlement layer of the whole market. We're filing our methodology with the CFTC in October."*

Note: "two-trillion-dollar" maps to BCG's **$2.3T (2030)** for the whole AI compute market [DIG §E]. "last week" was true on 26 Aug and is now stale.

---

## 7. Scenarios considered and how the choice was made

### 7.1 Seven scenarios [00-SC]
Shared inputs: credit resale is void; 29% waste; no rollover disclosure; H100 $2.19–$11.06; 45.83% fake endpoints; CFTC docket; Touchmark.

| | One line | First customer | First revenue | Reg. surface | Ceiling | Kills it |
|---|---|---|---|---|---|---|
| **S1 Index** (the plan) | Measure, recover, publish the reference price; a loop | FinOps/platform lead at an enterprise with AI commitments | Month 3–4 (measurement SaaS) | Low at first; Rule 180.1 later | Very high: "benchmark businesses are 60%+ margin" (untagged) | The standard is never adopted |
| S2 Marketplace | The original instinct, legalised: consented supply, venue-guaranteed delivery | Providers, then buyers | Month 12–18 | High | High but capped (AWS $50k lifetime cap) | No provider says yes; Touchmark first |
| S3 Measurement | Stop at Layer 0; system of record for AI commitment spend | Same as S1 | Month 2–3 | ~Zero | **$30–60M revenue**; "a good acquisition, not a category" | FinOps incumbents ship the module |
| S4 Verifier | Proof-of-model attestation | Enterprise AI platform teams, then providers | Month 4–6 | Zero | Medium-high | Vectoral |
| S5 Reseller | Azure CSP indirect ($1,000 trailing-12-month revenue) | Turkish/regional Azure OpenAI buyers | **Month 1–2** | Low | Low-medium | Never gets big; eats time |
| S6 EM Distributor | Buy legitimately in bulk, sell locally (TRY etc.) | TR/MENA startups and SMEs | Month 2–4 | Medium | Medium | Providers ship regional API pricing |
| S7 Desk | Two people, a phone, a spreadsheet | Anyone with a stranded commitment | **Month 1** | Low | Low alone, high as a *route* | Doesn't scale; not venture-fundable alone |

Comparison: S1 is **YC-fundable: Yes**, time to first revenue 3–4 months, very high ceiling, medium regulatory risk, no provider "yes" needed (financial settlement). Combinations considered: **S7 → S1** ("the historically normal path and the current plan already contains it"), S3 + S4, S5 → S6. The deciding question: *"Which constraint is actually binding for you — time to revenue, or size of outcome?"*

**Outcome:** V3 = **S1 with S7 as the route in** (desk from week 1) [V3; 01 change log #1]. The Sep docs then made the "S2-like" consented assignment market (2·1) part of the plan from M2, delivered by the provider with no custody (BRIEF). In effect the current strategy is **S7 → S1, with a consented S2 element**, and S3 is the named fallback outcome.

### 7.2 Recorded fallback
*"if none of these five achieves adoption, Layer 3 never happens and T&E is a good FinOps company with a good desk attached. That is survivable and unexciting, and it should be named rather than discovered."* That outcome is sized at "**a $30–50M-revenue business rather than a category**" [01 Tension 3; 13 Tension 3]. Note 00-SC sizes S3 at **$30–60M**. The two are similar ranges from different documents, so keep them distinct.

### 7.3 S8 — "THE NETWORK": open-weight P2P inference market (4 Sep 2026, draft for approval)
**Status: "PLAN — build yok"** (no build until the §13 decisions are made). I found **no evidence it was approved**. It is absent from BRIEF (14 Sep) and from the app plans. Treat it as **not part of the company story** unless the founder says otherwise (open question).
- **What:** a network that buys verified inference capacity per token from operators running open-weight models (DeepSeek, Qwen, GLM, Kimi, gpt-oss, Gemma class) on their own GPUs. Buyers get *our* API key, one OpenAI-compatible endpoint, **TRY invoicing** and proof of model identity. No provider contract is breached because the supply is the operator's own hardware plus licence-permitted weights.
- **Why buildable:** with open weights, model identity = a hash of the weight files. Logprob fingerprinting against our own reference node makes verification an engineering job ("Korpusun 'yapısal olarak kapalı modelde mümkün değil' dediği şey, açık ağırlıkta bir mühendislik işidir").
- **Honest limit:** not "cheap AI" below closed frontier models. It sells the same open-weight model at **equal or cheaper** prices than central providers, plus TRY invoice, provable identity and optional data in Turkey. The buyer uses it "instead of DeepInfra/Together/OpenRouter", not "instead of Claude".
- **Role: principal** (dealer). This is a **logged deviation** from the corpus rule "broker never dealer", and the reason S8 would need a **separate brand** and later a separate legal entity, so it does not taint index neutrality (K-6, R10).
- **Figures (all [EST] unless noted):** first revenue **8–12 weeks**; opening take **25–35%** (recommended 30%), target scale 15–20%; tier price multipliers Standard 1.0×, TR-only 1.1–1.2×, Confidential 1.5–2.0×; SLO ≥99.0% monthly availability, TTFT p95 ≤2.0 s; guarantee fund **2–3% of GMV**; reference nodes ~$1,500–2,500/month (K-9 recommends $2k); break-even **~$9k GMV/month**; unit-economics table: $5,000 GMV → −$1,050; $20,000 → +$2,400; $100,000 → +$21,000. Operator classes: S (1× consumer GPU) ~$70–290/month gross; M ~$300–1,500; L (8× H100/H200/B200) ~$3,000–15,000. Central open-weight providers price $0.05–0.30/M input and $0.20–0.90/M output **[SOFT]**.
- **Proposed Turkish copy (S8 §2.6):** use "GPU'nu kirala; **teslim ettiğin** token başına ödeme al" instead of "pasif gelir". Use "Dağıtık operatör ağı" instead of "merkeziyetsiz/DePIN/token". To a gamer, sell "ayda $100–200 cep harçlığı" ("a $100–200 a month pocket money"), never "iş" (a job).
- **Kill rule:** if the verification gate fails, "ürün yoktur — kapanır" (there is no product; it shuts).
- **Decision 0 (sequencing):** the author recommended **(c)**: advance S8 for 4 weeks with commercial/legal prep only, no code, and decide at W5. The memo itself warns: *"the single most likely way this fails is that Layer 2 is more fun than Layer 0"* and *"S8, Layer 0'dan daha eğlenceli olan şeydir."*

---

## 8. The product in plain words (current form, Sep–Oct 2026)

### 8.1 The layers [BRIEF §1 table]

| Layer | Product | Revenue |
|---|---|---|
| **0 · Register** | Measurement software over a customer's commitments; produces stranding curves and a telemetry licence | Platform fee (e.g. **Register Business $3,500/mo**) + bps on spend under management. Untagged |
| **1 · Desk** | Advisory recovery engagements (**10–16 weeks**) | Success fee: **15%** of documented value recovered against a frozen Register baseline |
| **2·1 · Assignment market** (doc 20) | Consent-gated transfer of specific usage-right slices, delivered by the provider | Fee on slice face value. From **M2** |
| **2·2 · Standardised venue** (doc 04) | `DGT` graded throughput, delivered by third parties, surveilled, guaranteed | Take on cleared notional (**9.2%→8.2%**) minus an **80 bps** guarantee levy, plus membership. From **M31** (v2.1; was M25) |
| **3 · Index** | Price series built from prints, run by a separately governed administrator | Licensing. End state: listed derivatives settle against T&E series (with or through a DCM) |

**Register: the four numbers "that literally nobody has today"** [01 Layer 0]
1. Total committed AI spend and its expiry schedule
2. Projected consumption against that commitment
3. **Projected stranded value, and the date it becomes worthless**
4. Effective realised price per unit of capability, normalised across providers

Plus **the price-spread engine**: committed effective rate vs forward market rate for equivalent grade, region and data class over the remaining term. 13 says to build it "alongside the stranding forecast, not after it". Plus a **lease-classification module** (IFRS 16 B20 / ASC 842) as a named Layer 0 product line [01 S13; 13 Channel 2].
Why it sells: "No credits touched. No money held. No provider permission required." [01 Layer 0]
The exposure register is **two-sided**. Example phrasing: *"you are long $2M of G2 capacity expiring in March and short roughly $400k a month of G1."* [13 Tension 4] (illustrative, not data)

**Desk, three plays** [01 Layer 1]: (a) restructure with the provider (Azure exchange is "a wasting asset" after the 1 Feb 2027 cliff); (b) reallocate internally across business units; (c) provider-consented reassignment. *"reclamation, not resale."*

### 8.2 The slice: what is actually transferred [BRIEF §3]
A **slice** is a defined quantity of a seller's existing commitment, in the commitment's own unit. It inherits every constraint. The provider provisions it to the **buyer's own tenant** and bills it **under the buyer's own agreement** at the seller's committed rate, then reduces the seller's obligation by the same amount. *"The contract doesn't move, the counterparty doesn't change, and nothing passes through T&E."* Novation is held in reserve.
- Two economic structures: `prepaid` (buyer pays seller ≥0) and `take_or_pay` (in the **onerous** case the **seller pays the buyer**, so prices can go negative).
- Money: the transfer price goes buyer → seller through a licensed processor. T&E's fee is invoiced separately, never a spread, never earned on float, no escrow, no holdback beyond 28 days. Buyer funds are collected on entry to `consented`.

**Instrument readiness** [BRIEF §3]: Azure PTU (provider action or a CSP book; most plausible Phase C target); OpenAI Guaranteed Capacity (Order Form amendment, built to be portable); **AWS Bedrock PT: No**, third-party transfers banned June 2025 (data briefing only); Google Vertex GSU (provider action; "Resold Customers" §14 exists); Anthropic (most restrictive; §D.4; "Stage 0 only"); **neoclouds (CoreWeave, Nebius, Lambda, Together, Crusoe): "First real consent conversation"**, pitched on RPO quality and renewal, not margin.

### 8.3 How a transfer works, step by step (plain words) [BRIEF §5]
intake → **attested** (read-only proof the seller owns the commitment) → **KYB cleared** → consent pre-check → **listed** → **matched** (units reserved) → **consent requested** from a named provider authority → **consented** (buyer funds collected; 28-day payout clock starts) → **executed** (the provider confirms all three operations: re-point provisioning, re-attribute billing, net the seller's obligation) → **settled** (payout ≤28 days after collection) → **printed** (evidence pack complete; enters the price series). Exits: rejected, withdrawn, expired, refused, failed_execution → refunded. "No exit after executed." Clocks are [EST].
**Founder simplification, 9 Oct [PLAN-9Oct; MEM]:** sell is one screen, "Put it on offer". Buy is ONE press, "Agree and buy"/"Buy". The consent letter and proof pack are automatic. The second-person commitment check is automatic.

### 8.4 The three axes [BRIEF §2] (vocabulary for decks)
- Provider integration depth: **Phase A** consented → **B** partner → **C** native (per provider).
- Price formation: **Mode 1** desk → **Mode 2** RFQ → **Mode 3** posted/book (per instrument; reversible).
- Market form: **2·1** assignment → **2·2** standardised.
Rule: never write "phase" without a letter.

### 8.5 Customer-facing word changes, 11 Oct [PLAN-11Oct]
"corridor" → **"allowed price range"**; "desk-brokered" → **"arranged by the T&E desk"**; "mirror intermediation" → **"own-use pledge"**. Role names on screen: Owner, Admin, Seller, Buyer, Trader, Finance, FinOps, Engineer, Viewer. "**No 'officer' anywhere**" [PLAN-9Oct].

---

## 9. Market size

| Figure | Value | Tag | Source |
|---|---|---|---|
| Working TAM: global merchant LLM inference revenue CY2026 | **$55–80B (mid $65B)** | untagged | DIG §E |
| Total inference economy incl. self-hosted | **≈ $85B** (INDEX: "TAM $85B") | untagged | DIG §E; INDEX |
| Inference 2030 | **$250–400B** | untagged | DIG §E |
| BCG whole AI compute market | **$360B (2025) → $2.3T (2030)** | untagged | DIG §E |
| Economic SAM (stranded committed capacity) | **$5.5–8.1B** | untagged | DIG §E; 01 L14 |
| Legally transferable today | **$0.5–1.5B** | untagged | DIG §E; 01 L14 |
| SAM arithmetic | $85B × ~30% pre-committed = $25.5B notional; × 20–30% unused = **$5.1–7.7B** stranded; + ~**$0.4B** legally transferable expiring credits | untagged | DIG §E |
| SOM yr3 (top-down) | 3.5% penetration × 10% take ≈ **$23M** (band **$11–34M**) | untagged | DIG §E; 01 L14 (01 says take the bottom-up number instead) |
| BCG "dark value" cross-check | **$140B/yr**; recoverable $54–80B (GPU rental $22–34B + tokens $32–46B). Bottom-up SAM is ~10% of BCG's; "defend the smaller number" | untagged | DIG §E |
| Menlo enterprise genAI spend | $1.7B (2023) → $11.5B (2024) → **$37B (2025)**; foundation-model APIs **$12.5B** | untagged | DIG §E |
| Gartner AI-optimised IaaS | $21.53B (2025) → **$42.28B (2026)** (+96.4%) → $66.1B (2027). 2026 crossover: inference $23.3B (55%) vs training $19B (45%) | untagged | DIG §E |
| Provider run-rates | OpenAI $20B (Dec 2025) → **$40B (Aug 2026)**; Anthropic $9B → **$65B (end July 2026)**; Anthropic Q1 2026 $4.73B → Q2 2026 $11.5B (+140% QoQ) | untagged | DIG §E |
| Enterprise LLM API share, Dec 2025 | Anthropic **40%**, OpenAI **27%**, Google **21%**, others 12%; "~88%" in three vendors (INDEX: **snapshot, use with date**) | [HARD per INDEX] for ~88% | DIG §E; INDEX |
| Open-weight share | falling 19% → 13% → 11% | untagged | DIG §E |
| Flexera 2026 waste | **29%** of IaaS/PaaS spend, first uptick in 5 years, AI-attributed; 76% of large enterprises spend >$5M/mo on public cloud | [HARD per INDEX] + mandatory bridge caveat | DIG §E; INDEX |
| CoreWeave | Q2 2026 revenue $2.575B (from $1.212B); ~$104B backlog + >$25B signed early Q3; 96% take-or-pay; ~70% breakeven utilisation; RPO **$60.7bn** (FY2025 10-K) | untagged | DIG §E; 01 S13 |
| Nebius | Q2 2026 revenue $582.3M (+454% YoY) | untagged | DIG §E |
| Reserved-throughput product facts | Azure PTU ~$2,400/mo min, up to 70% savings; Bedrock PT billed hourly; Vertex GSU full term on early cancel; OCI 744-hour minimum; OpenAI GC up to 1B tokens/min, 1–3 yr; Anthropic Priority Tier 99.5% uptime SLA | untagged | DIG §E |
| Unused credits share | "**NO PUBLIC DATA EXISTS**"; working estimate 40–60%, "weakest number in the analysis" | [EST] by statement | DIG §E |
| AWS Activate | >$6B cumulative, ~$1B/year since 2020 | untagged | DIG §E |

**Turkey (beachhead, not TAM)** [DIG §K; 01 L13]: ICT $38B (2026) → $58B (2031); AI market >$1.6B (2025); government DC/AI allocation 2026 $3B, seeking $10B private; 1GW DC target by 2030; 114 technoparks, 13,000+ startups, 1,700+ R&D centres; Q1 2026 startup funding $559M (>7× Q1 2025); Google Cloud 10-year $2B commitment. **Only 7.5%** of Turkish companies use AI (24.1% among 250+ employees, from 2.7% in 2021). 19.2% of the population uses genAI (39.4% of 16–24s). **Over 60% of non-adopters cite legal uncertainty.** Turkish LLM API spend 2026 **≈ $32–80M (estimate)**; 100% capture ≈ $50M GMV, which is $5M revenue at 10% take [01 L13].
**Developers:** 180M+ globally (+36M in 2025); India 21.9M (+5.2M; → 57.5M by 2030); Brazil 6.89M; Indonesia 4.37M; **1.13M** public repos import LLM SDKs (+178% YoY) [DIG §K].

---

## 10. Competitors and analogues

### 10.1 Competitive position [01 Part 5; DIG §D]

| Player | What they own | T&E stance |
|---|---|---|
| OpenRouter / Stripe ($7.5B) | Demand aggregation, 8–10M developers, rankings dataset, flow of funds; ~$140M annualised revenue (Sacra est.); fee 5.5% on card top-ups, zero token markup | **Do not compete. "You are not a router."** |
| Touchmark (YC S26) | Forward contract (1B tokens on a named model with a delivery window), up to 30% off spot, RFQ board, secondary market, "best-in-class" contracts; ex-CFTC DMO director Dorothy DeWitt (Tölt Strategies) advising; founders Ilia Bolgov, Roman Yanushevskyi | **Be the layer beneath**: they need an index and delivery verification |
| Silicon Data / CME | $4.7M seed (DRW, Jump); Bloomberg tickers SDH100RT, SDA100RT, SDB200RT, MI300X, **SDLLMTK** (LLM Token Expenditure Index, $1.05); futures from 5 Oct | Their indices use **posted rates**, which the CFTC criticised. T&E is transaction- and telemetry-anchored |
| Ornn / ICE | Transaction-printed compute index (OCPI) | Disagrees with Silicon Data, so settlement risk is unmanageable. "That is an opening." |
| Vectoral | Fingerprinting and blocking resale traffic, sold to providers | **Potential partner**: "their attestation is your quality guarantee" |
| SF Compute ($40M Series A, ~$300M valuation) | Order book for GPU nodes, ~10% take | Proof the model works; different asset |
| Grey relays | Price | "You will never beat them on price and must never try." |
| FinOps incumbents (Finout, Vantage, CloudZero) | Cloud cost visibility | Not specialised in AI commitment stranding. "Layer 0 is a land-grab with a closing window." |

Router consolidation [01 L6]: Portkey → Palo Alto Networks; Helicone → Mintlify (maintenance mode); Unify dead; Martian pivoted; LiteLLM $6–7M ARR, profitable, breached. Vercel AI Gateway 0%; Cloudflare 0% direct.

### 10.2 Analogues used in the narrative [DIG §I; 01]
- **StubHub:** trust underwritten unilaterally (FanProtect). Take FY2024 **20.4%** on $8.68B GMS; FY2025 ~18.5–19% on $9.2B. Issuer arc: hostile → co-opt (MLB official reseller 2007) → compete-and-capture.
- **Arbinet:** venue-measured quality, paid sellers before collecting. 2003: 320 members, 8.0B minutes, $34.0M fee revenue. Members grew **+74%** while minutes grew **+6%**, the signature of disintermediation. Bandwidth trial: **14 members** vs 320 for voice.
- **Baltic Exchange / FFAs:** ~42 brokers on the panel; "monetises data subscriptions and licensing, not transaction flow". Survived 280 years. A composite index fails (BIFFEX), so decompose to where exposure sits.
- **Nord Pool / PJM / EPİAŞ:** non-storability absorbed into the contract definition; imbalance settlement; physical first, futures later.
- **EU ETS:** compulsory demand; give away the initial stock; MRV before the market.
- **IPv4:** registries legitimised transfers; liquidity migrates to the liberal registry.
- **AWS RI Marketplace:** the provider-sanctioned market "designed NOT to scale" (12% take, $50,000 lifetime cap, transfers banned June 2025).
- **Bandwidth 1999–2002:** the failure case (RateXchange revenue **$91,223** in 2000 vs $44.7M net loss; Enron ~300 trades in 2000).
- **Airline miles:** no title possible.
- **Gift cards:** the spread is capped by a visible substitute.
- **Exchange economics** [DIG §L]: CME FY2025 $0.707 per contract (~0.007 bps rates); StubHub 20.4%; AWS RI 12%; SF Compute ~10%; Vast.ai ~20–25%. Law: *"take rate is inversely proportional to standardization × turnover."*

---

## 11. Business model and fees

**Market fees (2·1)** [BRIEF §7]. Fee base = **face value = units × committed_rate**, independent of price sign.

| Mode | Seller | Buyer | Provider share |
|---|---|---|---|
| 1 · Desk | **10%**, success-only | 0 | 0 |
| 2 · RFQ | **8%** | 0 | 0 |
| 3 · Posted | **8%** | **2%** (only alongside a buyer-facing guarantee) | 0 |
| Native (Phase C) | as above | as above | **≤50% of the seller fee** on that provider's instrument; never a share of Register or index revenue |
| Intra-group reallocation (pilot 1) | Desk fee **15%** of documented value recovered | — | not a print |

All rates are **[EST/FOUNDER INPUT] within a 5–15% band**. "The first three prints may be fee-waived, but the fee that would have applied is logged." No discounting to win a listing. A Turkish resident is invoiced in TRY by the Turkish entity.
Venue 2·2: take on cleared notional 9.2% → 8.2% minus an 80 bps guarantee levy, plus membership. Index: licensing (the Baltic model, "Monetise the data and the licensing, not the flow") [01 Layer 3].
Register: **$3,500/mo** (Register Business) platform fee + bps on spend under management [BRIEF §1]. 01 Layer 0's revenue shape: "Portkey reached $180M+ of spend under management before being acquired; that is the shape."

**Superseded fee positions:** 01 Layer 1 desk 10–20%; 01 L14 "your take rate is 5–15%"; DIG SOM uses a 10% take.

---

## 12. Financial figures

### 12.1 Current model: v2.1 (14 Sep 2026) [BRIEF §11], "all verified; model_v2.py is the source". M1 = Sep 2026 … M48 = Aug 2030.

| | **A (base)** | B |
|---|---|---|
| Revenue Y1 / Y2 / Y3 / Y4 | **$336k / $2.10M / $8.40M / $24.19M** | $357k / $2.00M / $8.14M / $23.44M |
| 48-month revenue / EBITDA | **$35.03M / +$4.14M** | $33.94M / +$2.07M |
| 2·1 revenue, 48 months | **$9.59M** (233 slices, **$98.2M** face) | $11.54M (280 slices) |
| 2·2 revenue, 48 months | **$2.17M** (18 months of the base curve) | same |
| First sustained EBITDA-positive month · peak burn | **M33** (+$1k; +$107k by M35) · **$227k (M19)** | M35 · $247k (M25) |
| Minimum unrestricted cash | **$125k at M5** | $123k at M5 |
| Minimum cash M28–48 without the Series A | **$3.9M** (survives without the A) | $3.4M |
| vs v2.0 (GA M25) | −$3.65M revenue, −$2.57M EBITDA, +1 month to EBITDA-positive, all from venue timing | |

Sensitivities (A): *U* (renewal uplift) 15% → $36.39M / +$5.18M; 35% → $38.20M / +$6.56M. Scenario B break-even ≈ 1.5× customers (≈37% conversion); 2.0× → +$8.92M, EBITDA-positive M32. Slice productivity 0.5× → 2·1 $4.8M, EBITDA +$0.5M, positive M37; 2.0× → $19.3M, +$11.4M, M28.
Model inputs worth quoting: face value per slice ramps **$200k → $500k**; seller rate 10% (t<13) then 8%; buyer rate 2% from M25; guarantee reserve 8% of trailing-3-month 2·2 notional.
**Decision rule:** run A. Switch to B only if the first 30 scans convert to paid at ≥37%, or if attested inventory is what closes Phase C with a provider.
Open model issues (BRIEF §12 #10): A2 stranding annuity, A5 buyer multiple, A6 desk comp, slices crowding out Layer 1. "per-tranche rebuild owed before the Series A".

### 12.2 Superseded earlier figures (26 Aug, original doc 06 via 01 L14)
Y3 total revenue **$7.85M**; **$43.5M run-rate by month 48**; Layer 2 Y3 **$2.25M**. INDEX (27 Aug) also lists doc 06 peak burn **$307,107** ("tepe yakım $307.107") and a "149×49 financial model". **Do not use these. v2.1 governs.**

---

## 13. The raise, funding gates, milestones

**Capital plan in the model** [BRIEF §11]: **$400k M1** (Sep 2026) · **$500k M6** (YC, Feb 2027) · **$6.5M M12** (seed, Aug 2027) · **$14M M28** (Series A, Dec 2028). Who provided or will provide the $400k M1 is not stated (open question).

**Funding gates (v2.1)** [BRIEF §11]:
- **YC:** 1 closed slice with a full evidence pack (model has ~2 by M6).
- **Seed:** ≥5 slices, ≥2 providers consenting, `days_to_consent` measured (model: 8.3).
- **Series A:** ≥1 standing carve-out, ≥50 slices (model: 52), an unflagged index series, **≥$10M T12M executed face value** (model: 13.2M).

**Key dates** [BRIEF §10]: W3 14–18 Sep (counsel's §D.4 answer; slice data model) · W4 21–25 Sep (Azure PDM meeting; pilot 1 consent request) · 5 Oct (CME listing) · **13 Oct (CFTC letter)** · **first print by 23 Oct 2026 (M2)** · 20 Oct (CFTC receipt deadline; 01 Part 8 says file by Tue 13 Oct) · 1 Feb 2027 (Azure cliff) · M6 Feb 2027 (YC) · M12 Aug 2027 (seed) · M28 Dec 2028 (Series A).
**Provider phase exits:** A→B = 3 closed slices with 2 providers. B→C = a provider cites our data in its own case **and** one grants a standing carve-out. C done = the first listed derivative settles against a T&E series containing native-transfer prints.
**Pilots:** 1 intra-group holding (Azure, weeks 3–8; desk revenue, not a print) · 2 two unrelated parties (weeks 6–12; **the first print**) · 3 standing carve-out (months 6–12).

---

## 14. Go-to-market

- **First call:** *"how much AI commitment do you hold, when does it expire, and can you tell me today how much you'll strand?"* *"Nobody can answer. That silence is the product."* [01 Part 8]
- **Turkey framing** [01 Part 3]. Do not pitch Turkey as a market. Pitch it as (1) the demand-aggregation beachhead (Turkey → MENA, India, SEA), (2) a regulatory proving ground with the EPİAŞ template, and (3) a cost structure that makes an 18-month measurement phase survivable. "Turkish enterprises with existing Azure/AWS/GCP AI commitments are the easiest first call." [01 Part 8]
- **Buy side** [13 Tension 4]. Ranked sources: (1) cross-grade Register customers, ~zero CAC, **High** confidence; (2) providers and neoclouds as natural shorts ("Offtake is the most important word in all of AI"), **High**; (3) CFO hedging demand, **Medium**; (4) emerging-market physical demand, **Low: "do not build GTM on it yet"**; (5) RFQ quote panel, a mechanism and not a source; **broker, never dealer**. Sources 1 + 2 form a consumer-hedger / producer-hedger pair, so the early market is **"not speculator-dependent"**.
- **The metric that predicts the venue lives:** **two-sided coverage**, the % of RFQs with ≥2 independent quotes. Rising membership with flat coverage is an alarm [13].
- **Provider conversation** [13 Channel 5]. Lead with the second argument: *"A public reference price shortens your enterprise sales cycle, because your customer's CFO can finally justify the commitment to their board."* Then the first: transferability makes commitments easier to sign. **Provider offer ladder** [BRIEF §10]: anonymised stranding curve (≥5 tenants) → co-sell renewal evidence → joint anti-grey-market posture → a seat on the index oversight committee (providers never a majority) → fee share (Phase C only, ≤50%). **Never:** exclusivity, custody, discount percentages, a resale licence, provider-administered price floors or caps. **Provider order:** Azure → neoclouds (first arm's-length print, M2–4) → OpenAI GC → Google → AWS (data only) → Anthropic (stage 0).
- **Provider's business case** [BRIEF §10]: `ΔProvider = U·m + S·r_c + ΔR·L + F − B − P·(r_l − r_c) − O`. The deciding unknown is ***U*** (renewal delta vs a control group, measured from customer one; "can't be backfilled").
- **Anchor clause** [13 Channel 4]: get 3–5 enterprises to write a price-reference clause into real procurement contracts (*"Where the Committed Rate exceeds the applicable T&E Index reference… by more than X% averaged over any calendar quarter, the parties shall meet to review pricing."*). The first signer is a mid-market over-committer. This is a **month-18 activity**.
- **Compulsory-demand channels, ranked** [13 Tension 3]: (1) the IAS 37.68 onerous-contract **price** test; (2) IFRS 16.59(b)(iv) lease disclosure (genuinely mandatory); (3) a listed derivative settling against the index; (4) anchor-buyer clauses; (5) making the provider want the index. Catalysts to watch: sustained SKU price deflation against long commitments; the first visible onerous charge on AI capacity at a large IFRS filer; ESMA naming AI/cloud commitments in its European Common Enforcement Priorities (published each October).
- **S8-only deviation:** PLG as the main engine for developers (corpus doc 07 §4 says "PLG does not work here" for the Register) [S8 §7.1].
- **Weekly "Friday sheet"** [BRIEF §10]: consent requests sent, consents received, median days-to-consent, closed slices, providers with a closed slice; listings attested/matched/consented/executed/printed.

---

## 15. Regulation and trust (strategy-level)

**Hard perimeter (invariants)** [BRIEF §9]: (1) never hold credits or keys, no own provider account, never in the token payment chain; (2) ordering consented < executed < settled; (3) no leverage, margin, financing or deferred payment; payout ≤28 days after collection; (4) non-fungible by construction, and any request for future-dated delivery is refused (the **forward-market tripwire**: standardisation × forward dating × a public price series = a forward market); (5) no cash-settled instruments from this entity; (6) TRY for TR↔TR; (7) **no tokens and no DLT** (Law 7518, MiCA; tokenising risks **3–5 years' imprisonment** in Turkey [DIG §G]); (8) no price-appreciation language; no discount percentages quoted to providers; (9) T&E never principal; related-party prints excluded.
**Legal anchors** [01 L11; DIG §G]: payment-processor exemption (stablecoin payouts forfeit it); 50-state MTL ≈ **$1–3M and 18–36 months** ("a Series B decision"); *CFTC v. Monex* (9th Cir. 2019) after the CFTC withdrew actual-delivery guidance on **10 Dec 2025**; Howey lost on marketing copy (*Munchee*); TurnKey Jet is no comfort; Delaware escheatment (*Texas v. New Jersey*); Anthropic BYOK carve-out: usage permitted where *"billed to the key owner under their agreement… and is not resold or intermediated."*
**Fraud and trust controls** [BRIEF §8]: KYB T2 sellers / T1 buyers; consent-authority register; buyer concentration cap **20%** of quarterly units per instrument; card cap **$25k/month until 90 clean days**; stolen-inventory floor (>60% below reference); outlier hold ±30% [EST]; never publish a single print, party names, contracted rates or individual prices. Pilot kill switches: a provider asks us to hold keys or credits, or to quote a discount; a counterparty fails KYB; a slice priced >60% below reference. **Only work commitments with ≥120 days remaining.**
**Index governance (Tension 5)** [13; 01 Part 9]: a separate legal entity from first publication (BRIEF: "from month one"); an oversight committee with ≥1 member with no economic interest in venue volume and a documented right to reject a methodology change; information barriers; a written employee-trading prohibition; the "strong version" is an independent or contributor-governed administrator before any listed contract settles. *"Retrofitting reads as remediation."* The Baltic Exchange is the model. Standards cited: CFTC Appendix C to Part 38; IOSCO P3, P5, P6, P7, P8, P9, P10, P13, P17, P18; EU BMR 2016/1011.
**For a government/regulator audience:** the CFTC letter is "free, permanent, public positioning as infrastructure rather than as a target" [01 S11]. BRIEF: the letter covers **measurement only, never the transfer venue**. Turkey: 60%+ of non-adopters cite legal uncertainty, so a compliant, auditable venue addresses adoption [01 L3; DIG §K]. EPİAŞ is the template a Turkish institution already understands [01 S10].

---

## 16. Scored against the formal criteria [01 Part 6]

Base rate: **64%** of financial futures contracts launched 1975–1982 failed (Deborah Black, 1985; "NOT Fischer Black").

| # | Gate | Original framing | Rebuilt |
|---|---|---|---|
| 1 | Fungibility | 0 | 2 |
| 2 | Delivery inside the tenor | 1 | 2 |
| 3 | Two-sided hedging demand | 1 | 2 |
| 4 | Deliverable supply | 0 | 1 |
| 5 | Competitive cash market | 0 | 1 at family level; **G1 scores 0 → G1 does not launch**; G3/G4: 2 |
| 6 | Transaction-anchored price series | 0 | 1 → 2 (a 2 only once the index clears its data-sufficiency threshold sustainably) |
| 7 | Better than the cross-hedge | n/a | **Unscored until demonstrated** |
| 8 | Speculator economics | 0 | 1 |
| 9 | Seller-side incentive alignment | 0 | 1 |
| 10 | Institutional readiness | 0 | 2 |

**Aggregate: 13 of 18** (gate 7 excluded, not zeroed). Reconciled with doc 04 §10 on 26 Aug 2026. *"Reporting 15/20 by scoring gate 7 a 2 claims the very thing the note under it says must be demonstrated first."* Use 13/18 only.

---

## 17. Risks

**Pre-mortem: how this dies** [01 Part 7]
1. Building the exchange first. *Mitigation: Layer 0 ships first.* (V3 reframes this as a loop with the desk from week 1.)
2. A provider cease-and-desist stops customers' traffic. *Mitigation: never hold credits or keys; provider → buyer delivery.*
3. Growth copy creates Howey evidence. *Mitigation: binding marketing-constraints policy before the first campaign.*
4. Stripe de-risks at month 18 (it owns OpenRouter). *Mitigation: NDA conversation month one; named alternative (Adyen for Platforms, Trolley) tested by month six.*
5. Seller-side fraud destroys the venue's name. *Mitigation: KYB, attestation, refuse cheap inventory.* Legitimate prepaid acquisition is ~**0.30 × on-demand list** (doc 08 §2.4).
6. Touchmark or Silicon Data ships the index first. *Mitigation: CFTC letter; two named anchor institutions reference the methodology before v1.*
7. Still pre-revenue at month 18. *Mitigation: desk revenue.*
8. **The 2027 Rubin stranding doesn't materialise** because providers absorb it through renegotiation. *"the real thesis risk and it is not fully mitigable. Watch it quarterly."*

**What kills V3** [V3 §7]: no print by week 8; the index is never adopted; a conflict of interest (venue + index) kills credibility; Touchmark ships an index first; providers say no repeatedly ("Financial settlement needs no provider consent. The physical leg waits." Partly superseded, see §0); **focus**: three activities, two people.
**Desk cannibalises the venue (Tension 6)** [13]: the desk recovers "roughly 55%" of stranded value bilaterally (untagged). Fixes: model Layer 2 net of Layer 1; split desk pay between recovered value and venue-routed volume; route by contract type (volume problem → desk; price problem → venue).
**Supply tight vs loose (Tension 2):** the business is designed to survive the transition, not bet on either state.
**Accounting hook limits** [13 Channel 1]: US GAAP has no general onerous-contract model; IFRS requires an assessment, not a measurement; IAS 37.68 caps provisions at the least net cost of exiting; "no public company… appears ever to have recognised an onerous contract provision… on unused cloud or AI capacity"; no IFRIC/IASB/ESMA push today.
**S8-specific risks** (if ever pursued): supply quality, central-provider price pressure, a verification arms race, KVKK leaks, founder attention ("R7 … Y/Y", high likelihood and impact).

---

## 18. Team and governance

- **Two people.** Owners in all plans: **CF** (commercial) and **Ç** (technical) [BRIEF §1; S8]. Memory identifies **Ç = Çağan** (Cagan Caliskan, the founder; technical) [MEM token-trade-project]. **CF's full name and both founders' backgrounds are not in my files** (open question).
- The corpus describes the team as "a two-person team" and "a two-person company from Istanbul" [V3 §5, §9; 01 L10].
- Governance artefacts planned for month one: index entity separation, oversight committee, employee-trading prohibition (Tension 5), and a desk legal pack in weeks 1–2 (refusal policy, advisory-mandate template, per-transaction consent instrument, brokerage terms with "broker, never dealer") [13 "What changes"]. Doc 09 has GOV1–GOV4 and a 19-role hiring order (INDEX). Not in my slice.
- Standing company rule [13 Appendix]: *"every load-bearing claim gets verified before it gets said, and the ones that fail verification are worth more than the ones that pass — because what replaces them is usually the real business."*

---

## 19. Status as of 13 Oct 2026 (from build memory and plans, not my core files)

- The corpus (docs 01–18) was written 26 Aug–4 Sep. Docs 19/20/06-v2 (v2.1) and the BRIEF date from 14 Sep. Build plan approved 14 Sep [MEM].
- **App built** at `Desktop/T&E/exchangeof-ai` (Next.js, Postgres, EN/TR). Round 3 complete on **10 Oct**: real date, one demo organisation per account type (8 orgs / 20 people), four experiences, Seller/Buyer/Trader, Prices page and charts, no-paperwork transfer, contact + **waitlist** + provider enrolment at `/contact`, "capacities I want" follow, **landing page live** in the app, user guide ed. 2. Round 4 ("no debt left behind, then the real platform") ran 11–13 Oct. Stage A of real-vendor integration was built against sandboxes [MEM].
- **External services are still mocked** (payments, KYB/ID, email, providers). "Mocks stay for dev/tests" and the real-vendor stage comes later. Vendors chosen: **Vercel + Neon** hosting, **Sumsub** identity, first-party e-signature, payment processor marketplace split (Stripe and iyzico handlers) [PLAN-9Oct; PLAN-11Oct; MEM].
- **The demo index publishes "Index" on seeded history (11 trades), not "Assessment"** [MEM]. A deck must not present seeded demo trades as real prints.
- **Unknown from my sources** whether any of these happened: Azure PDM meeting (W4), pilot 1 consent request, counsel's §D.4 answer, the CFTC letter filing (target 13 Oct = today), the first real print (target 23 Oct), design partners, "the number", the YC application.

---

## 20. Proposed copy drafted by the corpus (verbatim)

**The one sentence (governing):**
- **"T&E builds the price of compute."** [01 Part 3; V3 §9] / "we build the price of compute." [BRIEF §1]

**Thesis / hero candidates:**
- "Compute is becoming the largest commodity market on earth and it has no price." [V3 header]
- "You cannot trade what you cannot measure." [01 Layer 0 heading; S2]
- "reclamation, not resale" [01 Layer 1 heading]
- "standardise the unit and guarantee delivery" [01 Layer 2 heading]
- "Ten real prints beat ten thousand posted rates." [V3 §2]
- "we cleared a trade and published the price." [V3 §3]
- "The exchange follows the index. Never the reverse." [01 Layer 3]
- "The exchange is what that becomes — it is not what you launch." [01 Part 0]
- "Liquidity is a consequence rather than a cause of contract success." (Bank of England; to be quoted with attribution) [01; V3]
- "measure it, reclaim it, guarantee its delivery, publish its price" [01 Part 0]

**Retired positioning (do not use as the lead; 01 Appendix, superseded by change log #2, but contains reusable lines):**
> "**T&E is the clearing layer for AI compute.** Every enterprise now signs take-or-pay contracts for AI capacity it cannot forecast. Twenty-nine percent of it is wasted, and no vendor — not one — will tell you whether unused capacity rolls over or is forfeited. We measure it, we recover it, and we are building the venue where it clears. The regulator has already named the gap: *'compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions.'* We are building the price formation."
Caveat: "Twenty-nine percent of *it* is wasted" attaches Flexera's 29% to AI commitments, which **breaks the bridge rule** (§5 S3). Rewrite before reuse.

**Pitch in one breath** (V3 §8, quoted in §6.10). Caveats: "last week" is stale; "We're filing our methodology with the CFTC in October" needs the filing status (open); "owns the settlement layer of the whole market" sits close to claim-rule limits.

**Provider lines:**
- *"Transferability is not a leak in your commitment product. It is the feature that makes customers willing to sign a bigger one. Whichever of you makes commitments transferable first will win the commitment demand."* [01 S6]
- *"A public reference price shortens your enterprise sales cycle, because your customer's CFO can finally justify the commitment to their board."* (13 Channel 5, paraphrased into a line; lead with this one)
- "the party that increases their commitment renewal rate, not … the party reselling their product." [01 Layer 1]

**CFO / accounting line (the only permitted form):**
- *"when your committed rate goes above market, this becomes a provision question, and you will need a defensible number. There is no market price today. We publish one."* [13 Channel 1; 01 Tension 3] Note "We publish one" conflicts with the claim rule "we publish an index" = **no** (INDEX). Use "we are building one" until an index is published.

**Seller line:** "recover something from a total loss" beats "get a better price" every time [01 S12].
**Discovery question:** "how much AI commitment do you hold, when does it expire, and can you tell me today how much you'll strand?" [01 Part 8]

**S8 Turkish copy** (only if S8 is ever adopted): "GPU'nu kirala; teslim ettiğin token başına ödeme al"; "Dağıtık operatör ağı"; "ayda $100–200 cep harçlığı" [S8 §2.6, §4.1].

---

## 21. Guardrails

**Claim rule** [INDEX ⚠ 3, from doc 11 Part 2.3]: *"we are building", "we have measured"* = **yes**. *"we operate", "we clear", "we publish an index", "our members"* = **no**. "Index henüz yok; sayfada da yokmuş gibi görünmeli" (the index does not exist yet; the page must show it that way).

**Banned words:** the binding list is **doc 07 §7.3 + doc 17 §9, 26 strings combined** [INDEX ⚠ 2]. **Those lists are not in my files** (another agent's slice). INDEX gives the reason: *Munchee*, "the structure was defensible; the text convicted." Items visible in my files:
- No price-appreciation language: "lock in today's price", "your credits appreciate", "traders on T&E returned X%", "lock in today's prices before they rise" [01 L11, Part 7 #3; BRIEF §9 #8; V3 §5 "no marketing that says prices will rise"].
- No savings percentages; no "yield"; no competitor names [S8 §2.6 restating doc 07 §7.3].
- S8 additions: never "pasif gelir", "GPU'n sana para kazandırsın", "yatırım", "Claude/GPT'den %X ucuz", any closed product name, "merkeziyetsiz", "DePIN", "token" (crypto sense), "garantili kullanılabilirlik" without measurement.
- **Never say "your auditor will require this."** [13 Channel 1; 01 Tension 3]
- Never "recommend" a price to market parties; show the corridor and its basis, never either side's reservation value [BRIEF §6].
- No discount percentages quoted to providers [BRIEF §9 #8].
- Never use the ad-exchange analogy [01 L6, Appendix].
- Never present Turkey as a TAM [01 L13].
- Never claim "Layer 0 is the order book" [01 Tension 1].
- Never list the four layers or products on external surfaces [V3 §9].
- Never cite TurnKey Jet as comfort [01 L11].
- Do not call Touchmark "ahead"; they are "downstream" [V3 §4].

**Figure rules:**
- Every figure carries its **unit, timestamp with time zone, and number of observations** (doc 18 §Numbers; IOSCO P7) [INDEX].
- `[SOFT]` figures and doc 12 `UNVERIFIED` items never go on a public page [INDEX ⚠ 1].
- The 29% needs the Flexera bridge.
- ~88% is a dated snapshot.
- CME's listing always says "pending regulatory review".
- Gate score is **13 of 18**, never 15/20.
- A sub-threshold output is an "assessment", never an "index".
- **INDEX's six publishable verified figures:** $2.19–$11.06 (5.05× spread); 29% (with caveat); ~88% (dated); 1 Feb 2027; 20 Oct 2026 / CFTC-2026-1850; 5 Oct 2026 (pending review).

---

## 22. Objections and answers drawn from my files

| Objection | Answer (source) |
|---|---|
| "Isn't reselling AI credits illegal / against ToS?" | Yes. That is why T&E doesn't do it. Slices are delivered by the provider under the buyer's own agreement, with per-deal consent. Nothing passes through T&E [01 L1; BRIEF §3] |
| "The grey market is cheaper." | It is cheaper because its supply is stolen, and about half its endpoints serve the wrong model. T&E sells recourse, provenance and legal defensibility, never a lower price [01 L2–L3, S8] |
| "Prices only go down, so nobody hedges." | Dead objection: SKU prices rose at OpenAI, Google, Anthropic, DeepSeek and CoreWeave in the same quarter. Price per capability falls; price per SKU does not [01 L9] |
| "Tokens aren't a commodity." | Agreed. The unit is graded throughput in a window, data class and region, like WTI grading [01 L4, Part 4] |
| "Without provider consent there's no market." | Consent is needed one deal at a time, a normal sales conversation with the account executive who owns the renewal. Each consented deal is a print [V3 §3; 13 T1] |
| "Why would a provider say yes?" | Renewal rate, a shorter enterprise sales cycle (the CFO can justify the commitment), the IPv4/RIPE precedent [01 S6; 13 Channel 5] |
| "Who is on the buy side?" | The same Register customers on other grades (zero CAC), plus providers/neoclouds as natural shorts. That is a commercial-hedger pairing, not speculator-dependent [13 T4] |
| "Your auditor will make them buy it?" | No, and we never say so. The real hook is IAS 37.68 *price* (onerous at 100% utilisation) plus mandatory IFRS 16 lease disclosure [13 Ch1–2] |
| "You run the venue and the index: conflict." | A separate index entity from first publication, independent oversight, barriers, a trading ban; Baltic Exchange model [13 T5] |
| "The desk cannibalises the venue." | Split comp, route by contract type, model net [13 T6] |
| "Isn't this just consulting?" | Test: does deal 10 close cheaper than deal 1? Instrumented from deal 1 [V3 §10] |
| "Touchmark already did this." | They are supply-side, single-venue, no index, ECP-only; T&E is demand-side + reference layer; their prints can feed our index [V3 §4] |
| "Turkey is too small." | Correct. It is a beachhead, proving ground and cost base, not the TAM [01 L13, Part 3] |
| "What if the index is never adopted?" | Then it is a good FinOps company with a desk ($30–50M revenue). Named up front [13 T3] |
| "What if Rubin stranding doesn't happen?" | The real thesis risk; not fully mitigable; watched quarterly. The Register survives either way [01 Part 7 #8] |
| "Stripe owns your competitor." | Licensed processor, NDA conversation early, named alternatives [01 L11, Part 7 #4]. Founder 11 Oct: marketplace split with Stripe and iyzico handlers |

(The canonical ten objections are in doc 07 §2/§7.4 and the 19 investor questions in doc 10. Neither is in my slice.)

---

## 23. Investor questions the strategy answers (from my files)

- **Why now?** The CFTC docket (19 Aug), CME futures (5 Oct, pending review), ICE/Ornn, two-way price moves, the Azure cliff (1 Feb 2027), the Rubin stranded pool.
- **Why you?** Demand-side data nobody else has (the Register), a two-person desk that can make prints, early index governance, a Turkish cost base, EPİAŞ familiarity, the CFTC letter. Founder backgrounds are not given (open).
- **How big?** Economic SAM $5.5–8.1B; legally transferable today $0.5–1.5B; hard anchor CoreWeave RPO $60.7bn; Microsoft/Meta lease disclosures; inference TAM ~$65B mid / ~$85B.
- **Business model?** Register SaaS ($3,500/mo Business) + desk 15% success fee + market fee on face value (10%/8%/8%+2%) + venue take (from M31) + index licensing.
- **Path to profitability?** First sustained EBITDA-positive month M33 (base), peak burn $227k (M19), minimum cash $125k at M5; survives without the Series A ($3.9M minimum cash).
- **What's the moat?** Transaction-anchored prints plus telemetry. A listed contract settling against the index means "statutory-grade forcing, delivered privately".
- **Biggest risk?** Rubin stranding renegotiated away; index never adopted; focus.
- **What do you need?** Model: $400k M1, $500k YC M6, $6.5M seed M12, $14M Series A M28, with gates per §13.

---

## 24. Conflicts and supersessions (consolidated)

1. **Layer 2 form:** financially settled ECP-only forwards (01 Tension 1, 26 Aug; V3 §5) vs physical consent-gated assignment market from M2 with no cash-settled instruments from this entity (BRIEF, 14 Sep). **BRIEF is later and governs.**
2. **Venue GA:** M25 (v2.0, 7 Sep) → **M31** (v2.1, 14 Sep). 01 had Layer 2 at months 12–30.
3. **Revenue:** Y3 $7.85M / M48 run-rate $43.5M / Layer 2 Y3 $2.25M (01 L14, 26 Aug, original doc 06) vs Y3 **$8.40M**, 48-mo **$35.03M**, EBITDA +$4.14M (v2.1, 14 Sep). Different metrics in places (run-rate vs cumulative). **v2.1 governs.** INDEX's "tepe yakım $307.107" (original doc 06) vs v2.1 peak burn **$227k (M19)**.
4. **Desk fee:** 10–20% (01) vs 15% (BRIEF).
5. **Positioning:** "clearing layer for AI compute" (01 Appendix) superseded by "builds the price of compute" (01 change log, same day 26 Aug).
6. **Sequencing:** strict queue (01 Part 3) superseded by the V3 flywheel (26 Aug); desk from week 1 vs 01's "months 6–18" and pre-mortem #7 "desk revenue starts at month six".
7. **Contract unit naming:** "G-grade sustained throughput" (01 Part 4) / **dTok** (doc 04 per INDEX, 27 Aug) / **`DGT`** (BRIEF, 14 Sep). Later name is `DGT`; whether dTok was renamed is not explained in my files.
8. **Stolen-inventory floor:** ≥60% below the T&E index for (G,R,D) (01) vs >60% below the corridor reference (BRIEF).
9. **Index entity timing:** "before the index publishes anything" (V3 §5; 13 T5) vs "a separate entity from month one" (BRIEF §8). Compatible; BRIEF is stricter.
10. **Entities:** Turkish opco now + Delaware M6–9 (V3) vs "There's a Turkish entity plus Delaware exposure" (BRIEF) vs "**nothing incorporated yet**" (PLAN-11Oct). **The latest says no entity exists.**
11. **Payments:** Stripe Connect as the licensed party (01, BRIEF) vs "marketplace split, T&E instructs" with Stripe/iyzico handlers (founder 11 Oct).
12. **Mode 1 desk matching by hand** (BRIEF §6) vs **posted offers, buyer presses Buy** (founder 9 Oct). The product moved ahead of the market-structure docs; the Mode 3 triggers (≥20 sellers, ≥50 RFQs/week) and the "buyer fee 2% starts at Mode 3" rule may now be inconsistent with the product.
13. **Desk-discretion waiver for an empty corridor:** open in BRIEF §13 vs "no waiver" (11 Oct, reversible, decided under standing authority).
14. **Target customer:** enterprises only (corpus) vs personal users and tiny companies included (founder 25 Sep, 9 Oct).
15. **Fallback size:** "$30–50M-revenue business" (01/13) vs S3 ceiling "$30–60M revenue" (00-SC).
16. **H100 spread multiple:** "5×" (01 S1, DIG) vs "5.05×" (INDEX).
17. **Loose-regime table:** "Needs provider consent? No (financial settlement)" (01 T2) and V3 §7 #5. Partly superseded by BRIEF's no-cash-settlement rule.
18. **8-week bar:** "Three connected partners is the week-8 bar" (01 Part 8) vs V3's five facts with doc 14 §0 governing.
19. **S8:** proposed 4 Sep with a separate brand and a principal role; absent from all later documents, so status is unknown.
20. **Pitch "last week"** (V3 §8, 26 Aug) is stale; the CFTC filing target of 13 Oct is today, status unknown.
21. **Copy conflict:** "We publish one" (13 Channel 1 CFO line) vs the claim rule forbidding "we publish an index" (INDEX).

---

## 25. Open questions (the deck needs these; my sources do not answer them)

1. **Was the CFTC comment letter filed** (target Tue 13 Oct; deadline 20 Oct), and is it published with the company named?
2. **Has any real print or slice closed?** Status of pilot 1 (intra-group Azure), pilot 2 (first arm's-length print, target by 23 Oct), Azure PDM meeting, neocloud conversations.
3. **Design partners and "the number":** how many Register customers or partners, with what measured committed capacity (N, $X, date D)?
4. **Team:** CF's identity; both founders' backgrounds; advisors; counsel retained (Turkish and US)?
5. **The raise:** is a round open now? Amount, instrument, valuation, use of funds? Who funded or will fund the $400k M1? Has a YC application gone in (target M6 Feb 2027)?
6. **Entities:** "nothing incorporated yet" (11 Oct) vs BRIEF's "Turkish entity plus Delaware exposure". What exists legally today?
7. **Counsel answers:** Anthropic §D.4 conditional search; *Monex* delivery; slice vs novation; TRY for USD underlyings; order-form confidentiality.
8. **Is S8 (open-weight network) adopted, shelved or rejected?** If adopted, under what brand?
9. **Personal users:** are individuals a target segment for the decks (product supports them since 25 Sep / 9 Oct), and what is their story given the corpus's enterprise focus?
10. **Unit name:** `DGT` vs dTok. Which is the public name, and what does it stand for?
11. **Register pricing:** only "Register Business $3,500/mo" is in my files. Other tiers and bps rate?
12. **Mode/fees after the 9 Oct "posted offers / Buy" change:** which fee applies today (10% Mode 1 or 8%+2% posted)? Are the first three prints still fee-waived?
13. **Brand risk "T&E" = Travel & Entertainment:** resolved or accepted?
14. **`exchangeofai.com`:** registered?
15. **Government/public audience:** my files offer only the CFTC, EPİAŞ and Turkey adoption angles. No stated asks or policy proposals for Turkish authorities (SPK, TCMB, KVKK board) or the EU. Doc 03/11 may hold more.
16. **CAC, sales cycle, conversion data:** none measured yet; the model's B-scenario trigger is ≥37% scan-to-paid on the first 30 scans.
17. **Index publication status:** the demo index shows "Index" on 11 seeded trades. Is there any real published series, assessment or methodology document?
18. **Market-size sourcing:** BCG's $2.3T and the digest's run-rate figures are untagged. Doc 12 must clear them before public use.
19. **Data residency, security and certifications** for enterprise buyers (DPA, SOC 2, ISO): not addressed in my slice.
