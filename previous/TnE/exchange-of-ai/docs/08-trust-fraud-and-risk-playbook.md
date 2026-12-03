# T&E — Trust, Fraud & Risk Playbook

**Prepared:** 26 August 2026
**Status:** Internal. Operational — this is what gets built and staffed.
**Companions:** `01-strategy-teardown.md` (L2, L3, L5, Part 7) · `03-legal-and-regulatory-playbook.md` (perimeter) · `04-market-and-contract-specification.md` (grade, imbalance, guarantee mechanics) · `06-business-model-and-financials.md` (the cost lines this document spends).

---

## 0. The thesis

**In this market, trust is the product.**

A compliant venue can never beat a fraud relay on price. Not "will struggle to" — cannot. The Chinese relay market clears at **94–98% off**; one documented sale moved **~$3,333 of Anthropic credit for ~425 RMB (~$59)**. No seller with a real cost basis prices there. That number is only reachable when the cost basis was zero: free-trial abuse, stolen cards, chargeback fraud, denial-of-wallet harvesting, or credentials lifted out of somebody's CI pipeline. Stripe's own figure — **one in six new AI-company signups is fraudulent**, 3.3M risky signups blocked across eight AI companies in one month.

Price competition is over before it starts, which is fine, because price is not what the buyer who matters is buying. The procurement reviewer signing for inference capacity is personally accountable for where it came from. What they need — and what a relay cannot manufacture at any price, because manufacturing it requires an identity, a balance sheet and a jurisdiction — is **enforceable recourse** (somebody who pays on a published clock, without a lawsuit), **auditable provenance** (a chain from delivered capacity back to a named entity that demonstrably owned it), and **legal defensibility** (a DPA, a data class, a named sub-processor, a record that survives audit).

This is StubHub's move, executed precisely: **FanProtect underwrote the trust problem unilaterally rather than asking the issuer for permission**, converting street resale into a managed market at a ~25% combined take. It is also Arbinet's: venue-measured route quality, sellers paid before buyers collected, **~88% of trading revenue credit-covered**, credit lines re-checked **every four hours**.

One operating principle, and it should be uncomfortable: **T&E's job is to refuse most of the available supply.** A venue that maximises listed inventory has already lost, because the marginal listing at the margin of the rules is always the stolen one.

| # | Hard rule | Why absolute |
|---|---|---|
| **R1** | No inventory whose origin T&E cannot attest **at the provider**. No screenshots, no declarations alone | An unattestable listing is an unbounded liability |
| **R2** | No promotional, startup or trial credits, from any provider, ever | Every such programme's terms make them non-transferable and worthless on transfer. Category exclusion, not a risk weight |
| **R3** | A listing 60% below the prevailing index for the same (G,R,D) is stolen — rejected at entry, not reviewed | §2.4 has the arithmetic |
| **R4** | Two independent methods must concur before any sanction touches a seller's livelihood | LLMmap/MET inter-method agreement was **74.1%, κ = 0.512** |
| **R5** | Any officer can halt a market. Restoring takes two, never the officer whose revenue it affects | §11. EU ETS four-eyes, applied to the kill switch |

---

## 1. The threat model

Likelihood is judged at T&E's scale in the first 24 months **assuming these controls are not built**. Impact is judged against the company, not the incident.

### 1.1 Seller-side — where supply comes from

**Label convention.** Threat vectors carry a `T` prefix — **TS** seller-side, **TD** delivery-side, **TB** buyer-side, **TP** platform-side, **TC** counterparty — because bare `S1–S8` and `B1–B5` collide with doc 01's survivors **S1–S13**, `../diger/00-scenarios-overview.md`'s scenarios **S1–S7**, doc 06's model corrections **B1–B10** and IFRS 16's paragraphs **B9–B31**. One package cannot carry three meanings for the same token — the rule `09-operating-plan.md` §1.1 already applies to GOV1–GOV4.

| # | Attack · precedent | L | I | Control |
|---|---|---|---|---|
| **TS1** | **Stolen credentials.** TeamPCP → Trivy CI → backdoored LiteLLM 1.82.7/1.82.8 → provider keys harvested across **~2,488 corporate domains, ~434,000 pipeline runs, ~153 GB exfiltrated** — straight into the relay market | H | H | R1. Attestation comes from a delegated read-only role on the seller's own tenant, never from possession of a key. T&E never accepts, holds or transfers a key |
| **TS2** | **Free-trial abuse at scale.** 105,000+ brute-force signups from 251 bot IPs at one service; **~24,000 fraudulent Anthropic accounts** tied to Chinese labs; "Poison Claude" on Bedrock $100 credits | H | H | R2 + KYB with UBO and incorporation-age scoring + the price floor: trial-sourced lots cannot price above it and stay profitable |
| **TS3** | **Chargeback-funded supply.** Stolen card in, tokens sold immediately, provider eats the reversal | H | H | Price floor · 24h first-settlement hold (§6) · TM6 · 24h attestation re-poll catches a revoked upstream |
| **TS4** | **Denial-of-wallet harvest** from unprotected public chatbots. Some firms lose **>$1M/day** to this | M | H | Cannot survive R1: the harvester has no commitment to attest, because the commitment belongs to the victim |
| **TS5** | **Stolen startup credits.** AWS Activate has issued **>$6B cumulatively, ~$1B/yr**. Broker sites claim "most startup program credits are transferable" — contradicted by every programme's terms | H | M | R2, hard-coded rejection list at intake. Easiest category to police; generates the most complaints |
| **TS6** | **Phantom inventory** — listing capacity the seller intends to source at delivery. RateXchange: *"as many as nine out of ten transactions fail"* | M | H | Listed notional capped at attested notional less already-listed (§2.3) |
| **TS7** | **Double-selling** the same PTU across overlapping windows | M | H | Attestation ledger decrements at **listing**, not delivery; overlap detection at order entry |
| **TS8** | **A relay in a suit** — KYB'd entity fronting relay-sourced supply | M | H | Attestation + price floor + Vectoral integration (§8, *"Vectoral — the sharpest fit"*): relay-shaped upstream traffic is visible to the provider's classifier when invisible to T&E |

### 1.2 Delivery-side

| # | Attack · precedent | L | I | Control |
|---|---|---|---|---|
| **TD1** | **Model substitution.** CISPA audit of 17 relays: **45.83% failed identity verification**. (An additional "+12.50% substantial deviation" figure appeared in an earlier draft; **it is not in any source we can locate and has been struck** — do not reintroduce it, and re-verify the 45.83% itself before it is filed, pitched or published. See `12-source-provenance-and-open-questions.md`.) A "GPT-5" endpoint serving **GLM-4-9B**; a "Gemini-2.5-flash" scoring **37% vs 83.82%** on MedQA | H | H | Continuous KBF sweeps + two-method concurrence + auto-cascade (§3). The threat the venue exists to solve |
| **TD2** | **Quantization downgrade.** Scores shift **up to 16.6 points**; a NeurIPS 2025 result invalidated on replication; **97% of reviewed AI-safety codebases don't pin providers** | H | H | Peer-relative benchmark sampling. Naive benchmarking is confounded — **temperature changes exceed quantization effects** — so floors govern grade membership, peer-relative tests govern sanctions |
| **TD3** | **Silent alias repointing.** OpenAI gives preview models as little as **two weeks'** notice | H | M | Contracts reference dated snapshots and grade bands, never aliases; sweeps catch the repoint within one interval |
| **TD4** | **Throughput starvation** — grade delivered, TPM not. Looks like congestion | H | M | 60s probes (1/5s in-window) + the availability-shortfall branch, which prices idleness rather than excusing it |
| **TD5** | **Prompt/response harvesting** for training-data resale — the documented **second business model** of relays; "Claude Opus 4.6 reasoning outputs with no clear provenance" circulate on HuggingFace | M | H | Data class D is contractual: zero-retention attestation, TEE where available, **immediate suspension** on breach — a regulatory event for the buyer, not a commercial one |
| **TD6** | **Malware / credential exfiltration in responses.** UCSB, 428 router endpoints: **9 injecting malware, 17 exfiltrating AWS credentials, 1 stealing an Ethereum key**; 401 of 440 sessions in auto-execute mode | L (with KYB) | **CRIT** | Response scanning on all probe traffic and a sampled share of delivery traffic under the buyer's DPA; immediate delisting and disclosure |
| **TD7** | **Grade manipulation timed to an index window** | L | H | The join of grade and trade surveillance (§6) — the one test no other venue can run |

### 1.3 Buyer-side

| # | Attack | L | I | Control |
|---|---|---|---|---|
| **TB1** | Chargeback abuse on a consumed, non-returnable digital good | M | M | ACH-first mix (70/30) · KYB above a notional threshold · delivery telemetry as the representment evidence pack · card buyers capped at $25k/month until 90 clean days |
| **TB2** | Laundering fraudulent spend — dirty card in, clean capacity out | M | H | TM2 round-trip and TM4 payout-mismatch rules; first-settlement hold. **The loss on the round trip is the laundering fee**, which makes it detectable by shape, not identity |
| **TB3** | The buyer is itself a relay | M | H | Mirror intermediation ban in buyer terms; buyer org ID at the provider is part of the physical-settlement attestation, so downstream resale is visible in provider telemetry; TM5 |
| **TB4** | Guarantee claim farming | L | M | Imbalance claims are venue-computed, not buyer-asserted; traffic outside the mix band or reasoning cap is excluded from cover; TM10 |
| **TB5** | **Disintermediation** — discovery on-venue, contracting off it | H | H | **This is what killed Arbinet**: members **+74% (2005→2006) while minutes grew +6%**. Not fixable contractually — only structurally: guarantee, surveillance and index exist only on-venue. Track the members-vs-volume tell as a standing board metric |

### 1.4 Platform-side

| # | Attack | L | I | Control |
|---|---|---|---|---|
| **TP1** | **Supply-chain compromise of T&E.** The TeamPCP victim shape — a tool that reads provider credentials, shipped through a package ecosystem, executing in customer environments — **is T&E Register's shape** | M | **CRIT** | §7, *"Supply chain"* |
| **TP2** | **Credential theft from T&E Register** — read-only billing credentials across every enterprise customer | M | **CRIT** | §7, *"Register credentials"* |
| **TP3** | **Insider risk** — trading ahead of prints, leaking a sanction, exfiltrating the seller book | L | H | Employee trading prohibition · index lock-downs (both contemplated by CFTC Appendix C) · four-eyes · administrator separation, no shared personnel |
| **TP4** | **Market manipulation on the venue.** Becomes **federal manipulation under CEA §6(c)(1) / Rule 180.1** the moment a listed future settles against a T&E print. CME listing announced for NYMEX **5 October 2026**, pending regulatory review | M | **CRIT** | §6, built before it is needed |
| **TP5** | **Index compromise / selective reporting.** The CFTC's named failure: *"published compute price series constructed from posted rates that compute capacity providers themselves administer"* | L | **CRIT** | Baltic-model separation · published input hierarchy · contributor code · 5-year trail · annual independent audit · one revision within 48h, never after settlement |

### 1.5 Counterparty

| # | Risk | L | I | Control |
|---|---|---|---|---|
| **TC1** | Seller insolvency mid-window | M | H | 10–25% performance collateral · Clear Watch 4-hourly · auto-cascade · guarantee pays regardless |
| **TC2** | **Provider revocation mid-contract** — the airline-miles risk: unilateral, costless, in-flight revocation. Anthropic's Feb 2026 intermediation ban killed OpenClaw/OpenCode/Pi Agent; OpenRouter's March 2026 purge "practically killed hundreds of services in a day" | M | **CRIT** | Physical settlement runs **provider → buyer under the buyer's own agreement**; T&E holds no credit or key, so there is nothing to revoke from T&E. Financial settlement is the full escape — nothing transfers, so nothing can be revoked |
| **TC3** | **Processor de-risking** | M | **CRIT** | NDA conversation with Stripe risk **month one**; named alternative (Adyen for Platforms; Trolley/Payoneer) **live-tested by month six**. Stripe owns OpenRouter — treat the conflict as real |
| **TC4** | **Concentration** — one provider outage or one seller taking out a disproportionate share of guaranteed notional | H | H | **35% of open guaranteed notional per underlying provider, 20% per seller** (§4, *"Concentration limits"*). The line missing from the contract spec, and the one that decides whether the guarantee survives a bad day |

---

## 2. Supply provenance — the hard rule

> **T&E accepts only inventory whose origin it can attest at the provider, against a legal entity it has verified.**

No exceptions, no pilots, no strategic sellers, and no override authority below the two-officer standard in §11.

### 2.1 KYB tiers

| Tier | Who | Collected | Refresh |
|---|---|---|---|
| **T0 Reader** | Register customer, cannot list | Entity, registration number, corporate-domain email with DNS control proof, entity sanctions screen | Annual + nightly delta |
| **T1 Desk** | Layer 1 engagement | T0 + registered extract, directors, signing authority, tax ID | Annual + event |
| **T2 Seller** | Anyone listing | T1 + **UBOs ≥25% with sanctions and PEP screening on each**, incorporation date, accounts, **bank account in the entity's own name and jurisdiction**, D-U-N-S, video liveness on the signing officer, adverse media | Annual + **event-driven on UBO change, payout change, jurisdiction change, any chargeback** |
| **T3 Contributor** | Off-venue price contributors | T2 + named accountable submitter, countersigned code of conduct, position-disclosure undertaking | Annual + quarterly attestation |

Two deliberate choices. **The T2 bank-account requirement eliminates most of the relay population on its own** — relay operators do not hold banked corporate identities in the jurisdiction they claim. And **incorporation age is a risk input, not a gate**: a 30-day-old company can be legitimate, but enters with a lower listing cap and 25% collateral until 90 clean days.

### 2.2 Proof of commitment ownership

The attestation must be a **delegated read-only role on the seller's own provider tenant, re-pollable without the seller's involvement.** A screenshot is not evidence. Possession of an API key is *anti*-evidence — keys are the stolen-goods vector, and holding one is the exact fact pattern every provider's §3.3(g)-family clause targets.

| Instrument | Required attestation | Strength |
|---|---|---|
| **Azure PTU / OpenAI-on-Azure** | Entra app registration in the seller's tenant with `Cost Management Reader` + `Reader`; T&E reads `Microsoft.Capacity/reservationOrders` (order, term, rate) and `Microsoft.CognitiveServices/accounts/deployments` (PTU SKU, provisioned capacity); tenant ID matched to the KYB'd entity | **Strong** |
| **AWS Bedrock Provisioned Throughput** | Cross-account IAM role with external ID scoped to `bedrock:ListProvisionedModelThroughputs`, `bedrock:GetProvisionedModelThroughput`, `ce:GetCostAndUsage`; account mapped via the payer account | **Strong** |
| **Google Vertex GSU / CUD** | Service account with `roles/billing.viewer` at billing-account level; commitments listed via the Cloud Billing API; org ID matched | **Strong** |
| **OpenAI Guaranteed Capacity** | No read-only capacity API exists, so **all four**: countersigned Order Form with term/TPM/dates visible (price may be redacted) · org ID · **a live probe from the seller's own key returning `x-ratelimit-limit-tokens` consistent with the claimed reservation** · account-team confirmation where obtainable | **Weak–moderate** |
| **Anthropic Priority Tier** | Countersigned Order Form + org ID + live rate-limit probe | **Weak–moderate** |
| **Reseller / CSP** | Partner ID, MPA acceptance, underlying customer consent. The **Azure CSP indirect-reseller path is the cheapest legitimate resale licence anywhere: $1,000 of trailing-12-month CSP revenue** | **Strong** where verifiable with the provider |
| **Promotional / startup / trial credits** | **None — rejected as a category (R2)** | n/a |

**The honest weakness:** the two most exchange-compatible instruments — OpenAI Guaranteed Capacity (**not model-locked, portable across model families and clouds**) and Anthropic Priority Tier — have the weakest programmatic attestation. That is an argument for the Layer 1 provider conversations, not for relaxing R1. Until a read-only capacity API exists, both carry **25% collateral** and a lower concentration cap.

### 2.3 Source-of-inventory declaration

Per listing, signed by the KYB'd officer, retained eight years, legally operative: the instrument and its attestation reference · acquisition date, channel and counterparty · whether any part was promotional, granted or third-party-acquired (**any "yes" routes to manual review; "acquired from a credit broker" is an automatic rejection**) · no outstanding chargeback, dispute or provider notice · the seller's provider agreement permits delivery in the contracted mode · the capacity is not listed or encumbered elsewhere.

**Listing cap, enforced at order entry:** listed ≤ attested − already-listed − delivered. This makes TS6 and TS7 mechanically impossible rather than contractually discouraged.

### 2.4 The price-floor circuit breaker

**If a listing is 60% below the prevailing T&E index for the same (G,R,D), it is stolen.** The baseline is always the index, never a provider's on-demand list — against list, a legitimate prepaid commitment is already ~0.30 × and would fail the test. The arithmetic that makes that a rule rather than an intuition:

| Term | Value | Basis |
|---|---|---|
| Cheapest legitimate acquisition `c` | ≈ **0.30 × on-demand list** | A 1–3 year prepaid reserved commitment. Azure PTU is documented at **up to 70% savings**. Nothing is cheaper |
| Restructuring recovery `ρ` | ≈ **0.35–0.55 of remaining committed value** [EST] | Real: Azure reservations exchange across region/term/deployment/payment option — **but the exchange right is dated — from 1 February 2027 (model month M6) reservations for savings-plan-supported services become non-exchangeable except for one final exchange if purchased before that date, so ρ on the Azure limb decays after M6**; Vertex GSU scope changes; OpenAI GC is portable; AWS's own RI Marketplace clears the remaining prepaid upfront at a 12% take. **Layer 1 exists because ρ > 0** |
| Seller frictions | ≈ **6–8% of gross** | Seller-side take, the 40 bps guarantee levy, opportunity cost on 10% collateral, tax |

A seller clears when `P ≥ max(own-use value, ρ) / (1 − frictions)`. On a genuinely stranded lot inside its final 30 days — own-use value gone, restructuring exhausted — that bottoms out near **0.45–0.55 × c**. Against the prevailing T&E Index `I` for the same (G, R, D, W):

```
I − 0%  to I − 35%    normal clearing, ordinary inventory
I − 35% to I − 55%    distressed: genuinely stranded, expiry inside 30 days
below I − 55%         no legitimate seller exists at this price
```

Below `I − 55%` the seller is offering capacity beneath the cheapest price at which anyone can lawfully acquire it. Either the cost basis was zero or the inventory does not exist. The market data confirms the shape: the grey market is not the deep tail of one distribution, it is a **separate** distribution at **94–98% off with almost no mass in between**. Vectoral's Matt Lenhard marked the other boundary from the inside: *"a 40% discount is very unlikely unless you are one of the provider's top customers."*

| Band | Condition | Action |
|---|---|---|
| **Green** | `P ≥ 0.65 I` | Clears |
| **Amber** | `0.45 I ≤ P < 0.65 I` | **Held.** Distress attestation required (expiry inside the window, attestation re-polled live) · collateral **10% → 25%** · publicly labelled *distressed* · human review inside **4 business hours** · seller capped at **20% of trailing-90-day attested notional** in this band |
| **Red** | `P < 0.45 I` **or** `P < 0.45 ×` the seller's own attested commitment rate | **Rejected at entry.** Not queued, not reviewed, not overridable by a salesperson. Machine-readable reason code; logged as a provenance event. **3 attempts in 30 days → provenance re-audit; 5 → suspension** |

Note that the breaker bites at **55% below index**, five points inside R3's "60% off is stolen" — deliberately, so the rule is caught with margin rather than at the boundary. And the second limb of Red does the real work, possible only because §2.2 gives T&E the seller's *actual rate*: **a seller offering below its own attested cost basis is lying about one or the other.** No other venue can run that test, because no other venue has the attestation.

This rule **destroys liquidity on purpose** — it rejects listings, annoys sellers, and makes T&E visibly dearer than any relay; that is the product, not a side effect. And **publish the formula**: a published floor deters the attempt rather than merely catching it. The cost is that a sophisticated adversary prices at `0.66 I` — fine, because at that price they are no longer competing with the relay market, and the levy, collateral and surveillance costs are all still on them.

### 2.5 Continuous re-verification

| Check | Cadence | Failure action |
|---|---|---|
| Commitment attestation re-poll | **24h** per resource | Hard fail → listings suspended within one cycle; open contracts run to window end under imbalance |
| Sanctions/PEP delta screen, whole book | **Nightly** | Settlement frozen pending disposition |
| Full sanctions + adverse media | Monthly | Escalation to compliance |
| Full KYB refresh | Annual | Listings suspended at prior verification expiry |
| Event-driven re-KYB | UBO / payout / jurisdiction change · chargeback · Red-band cluster | Listings held |
| Provider-account health where exposed | Daily | Auto-suspend |

The nightly delta screen is the control most companies this size skip, and the one that catches a designation added *after* onboarding. It costs a few dollars a day.

---

## 3. Delivery verification — the surveillance regime

Contract mechanics are in doc 04 §5–6. This is the operating side.

### 3.1 The prober fleet

Hosts in every delivery region (USE, EUW, TRC at launch) with **independent egress IP pools on non-attributable ASNs**, rotating TLS fingerprints, header ordering, user agents and pacing. The critical property: **the prober must be indistinguishable from a buyer** — the rank-based uniformity test is explicitly designed to avoid detectable query patterns for exactly this reason, and a seller who identifies the prober will detect-and-reroute. Three layers: **synthetic probes** on a Poisson-jittered schedule, so cadence is unlearnable; **decoy buyer accounts** onboarded through the ordinary path; and **consented in-band sampling** of real buyer traffic under the buyer's DPA with a fee rebate — the only source that sees what a seller does with *production* traffic.

### 3.2 Cadence and cost

| Probe | Frequency | Cost/route/day |
|---|---|---|
| Identity fingerprint (LLMmap-style, 60 probes) | 4×/day | **$1.008** |
| Benchmark-floor sample (40 items) | 1×/day | **$0.564** |
| Throughput / TTFT / latency | 60s (1/5s in-window) | **$0.562** |
| | **Total** | **$2.134/day ≈ $65/route/month** |

**These are budget rates, not the sanction cadence — the two are deliberately different and §3.3 uses the other one.** The canonical identity-test cadence that governs *evidence* is doc 04 §2.2: **KBF daily for G1–G2, weekly for G3**, which blends to ~420 identity tests/day across 739 routes rather than the 2,956 that 4×/day would imply. The table above is retained at the higher rate because probe budget is provisioned at the ceiling, not the mean: the marginal cost of a spare sweep is $0.252 and the marginal cost of being unable to run one during a live investigation is a sanction that cannot be defended. **Read it as headroom.** Anything that turns a probe into an accusation is priced in §3.3, and §3.3 governs.

Route count scales with **grades × providers × regions**, not volume, and dead cells must still be probed or the index has holes. The panel rises to 600 routes plus 0.6 per active listing — **739 routes at M48, $48,040/month, $911k over 48 months**, from **month 10** — 14–16 months before publication, which the model puts at **M24–M26** (first Layer 3 revenue is M26). It is a fixed cost of *being* an index, which is why the index must carry subscription revenue.

**Plus the control panel — the cheapest credibility purchase here.** The identical battery runs against **first-party endpoints bought directly from providers at list price: ≥3 per grade, ~24 routes, $1,560/month.** Its only job is to generate the false-positive denominator that makes §3.3 defensible.

### 3.3 How many probes before you can end someone's business

The published KBF result is *zero* false positives on same-model controls (0/30 across six deployment variations, 60/60 detections). Zero failures is not zero rate: by the rule of three, 30 controls bound the per-sweep FPR only at **ε ≤ 0.10** — which even on the canonical cadence (doc 04 §2.2: KBF **daily** for G1–G2, **weekly** for G3) is **~420 identity tests/day** across 739 routes, and at most **739/day** if every route were G1–G2 — **~42 to ~74 false flags a day.** An earlier draft priced this at 4 sweeps/route/day (2,956 tests, ~296 false flags); the cadence correction cuts the number by 4–7× and changes nothing about the conclusion. Useless for a sanction.

That is what the control panel buys. After 90 days at 24 control routes × 4 sweeps, **n ≈ 8,640** sweeps; zero failures bounds **ε ≤ 0.00035**. On a conservative working **ε ≤ 0.0028**:

| Rule | FP probability | Expected false events, whole fleet |
|---|---|---|
| 1 concurring sweep | 2.8 × 10⁻³ | ~1.2/day |
| **2 consecutive, both methods concurring** | 7.8 × 10⁻⁶ | ~1 every 300 days |
| **3 consecutive, both methods concurring** | 2.2 × 10⁻⁸ | ~1 every 297 years |

**The fleet column is on the canonical ~420 identity tests/day, not the retired 4×/day figure** — an earlier draft ran it at 2,956/day and reported ~8/day, ~1 every 43 days and ~1 every 42 years, all 7× too pessimistic. **So: 1 flag = investigate · 2 = derank · 3 = suspend.** Layered on: Benjamini-Hochberg FDR control at q = 0.01 across each daily sweep, and R4 — two independent methods, because LLMmap/MET agreement was only **74.1%, κ = 0.512**.

**Performance and benchmark tests are peer-relative, never absolute.** Varying only GPU count, type and batch size at bf16 greedy decoding produces **up to 9% accuracy variance and 9,000-token length differences** between two honest endpoints, so an absolute threshold flags the whole population the moment a shared upstream changes. Floors govern **grade membership**; peer-relative outlier tests govern **sanctions** — OpenRouter's Exacto design, and it is right.

**Three named false-positive guards:** the control panel · no sanction from a single method · **no sanction during a documented upstream incident**, with provider status feeds subscribed and population-wide drift inside a 6-hour window suppressing sanctions automatically.

### 3.4 Escalation ladder

| Step | Trigger | Public | Authority | Effect | Reversal |
|---|---|---|---|---|---|
| **Observation** | 1 flag, any method | No | Automated | Case opened, probe rate doubled | Auto-closes on 7 clean days |
| **Warning** | 1 concurring flag, or 3 imbalance events in 30 days | No | T&S analyst | Written notice, 5 business days to respond | 14 clean days |
| **Provisional** | 2 concurring flags, or availability <98% over 30 days | **Yes** | T&S analyst | No new allocations at par; delivers only on explicit buyer opt-in | 30 clean days |
| **Deranked** | 2 concurring identity flags, or an upheld floor breach | **Yes** | Head of T&S | No new allocations; **open contracts auto-cascade to the next qualifying seller** | 60 clean days + passed challenge audit |
| **Suspended** | 3 concurring flags · D-class breach · 5 Red attempts · attestation hard-fail · sanctions hit | **Yes** | HTS + one officer | No new listings; open contracts run to window end under imbalance; settlements held | Grade Committee only |
| **Delisted** | Suspension upheld, or fraud established | **Yes, with reason code** | Two officers | Removed; collateral seized | Only on successful appeal |
| **Clawback** | Delisting with unrecovered losses | Yes | CEO + HTS | Collateral → setoff → 60-day cure at the adder rate → assignment of the claim | n/a |

### 3.5 Appeals

A sanction on undisclosed evidence is not appealable and will not survive a competent lawyer. Written appeal within **10 business days**; the seller receives **the raw probe data — prompts, responses, timestamps, method, thresholds — under NDA**, and may demand a **challenge audit at its own expense, refunded in full if it passes** (the NYMEX inspection convention, which prevents both frivolous challenges and socialised verification cost). Heard by the **Grade Committee**, excluding the analyst who raised the flag, with **one independent external reviewer for suspension and above** [~$1.5k/hearing, EST]. Decision in **10 business days**, published either way. A seller cleared on appeal is restored **retroactively**, gets a fee credit equal to any imbalance it paid, and the reversal is published. Reversals are a healthy number — publish them.

---

## 4. The delivery guarantee, operationally

Cover, caps and the recovery waterfall are in doc 04 §7. This is how it is run.

**Claims.** The buyer does not file an imbalance claim — **the venue computes it.** Shortfall per 5-minute interval → hourly statement visible to both parties → daily netting across all contracts between the pair → one instruction to the licensed processor. No notice, no cure period, no arbitration. Only two things are buyer-filed: a **substitution claim**, which opens a 10-business-day investigation and settles **retroactively to the last clean identity sweep**; and a **data-class breach**, which suspends the seller on filing, because a D-class breach is a regulatory event for the buyer rather than a commercial one.

**SLA.** Payout within **2 business days** of the window settlement statement, whether or not the seller pays — and **publish realised p50/p95 payout latency monthly.** A guarantee whose latency is unpublished is a marketing claim; one whose latency is published is a control.

**Caps, and the honest version of them.** Doc 04 §7 sets the per-buyer cap at **the lesser of $250,000 or 15% of the published Fund balance per calendar month**, revised from a flat $250,000 because a flat cap is incoherent against a small Fund: from Layer 2 GA (**M19**) to roughly **M30** the entire Fund is smaller than one buyer's monthly cap, so the flat number promised cover the venue could not pay twice in the same month. **Until the Fund exceeds $2,000,000 — base case ~M42 — the current Fund balance and the resulting per-buyer cap must be published prominently, and the guarantee must never be marketed as uncapped or unlimited.** Operationally that is a number on the status page, refreshed with each monthly reserve posting, and a hard rule in the marketing-constraints policy (§10). The disclosure is also the cheapest defence available: a published cap that a buyer accepted before trading is a term; an unpublished one discovered at claim time is a dispute.

| Reserve source | Size |
|---|---|
| Levy | **40 bps of notional on both sides of every trade** |
| Seller collateral | **10% of open sell-side notional, min $5,000** — **25%** in the amber band, under 90 days, or on weak-attestation instruments |
| Third-party facility | Sized to the aggregate open notional of the **top three sellers** (Arbinet covered **~88% of trading revenue** this way) |
| Balance-sheet reserve | **$5M is a target, not a Series A line item.** The model funds the reserve at **8% of trailing-three-month cleared notional**, which is **$174,944 at M28** (the Series A month) and **$4,232,277 at M48**; it reaches $5M at roughly **M50** on base-case volumes. The Series A raises the *standing* to run a guarantee, not a $5M cash reserve on day one |
| Credit surveillance | **Clear Watch** re-tests collateral adequacy and line utilisation **every four hours**; 85% utilisation auto-suspends new sell-side open interest |

**The Fund is T&E's own capital and retained fees, held as a loss reserve in T&E's own name.** It is not buyer funds held pending delivery — that is escrow, and escrow is money transmission regardless of what the contract calls it. Trade cash moves buyer → seller at execution through the licensed processor; the Fund pays from the balance sheet and subrogates.

**Provisioning.**

```
provision = cleared notional
          × failure rate on cleared lots     3.8% at launch → 1.6% by M42
          × imbalance price / contract price  1.18×
          × (1 − recovery from seller)        1 − 0.55
```

= **2.02% of notional at launch → 0.85%**; **$1.48M over 48 months**; **$1.18M in Y4 = 9.7% of Layer 2 revenue.** Reviewed monthly. Once ≥100 realised events exist, adequacy is tested at the **99th percentile of a bootstrapped loss distribution**; before that, provision × 3, because there is no distribution and pretending otherwise is how reserves fail. **Two triggers, in this order — note the take rate is the last lever, not the first:** trailing-90-day losses **>1.5× provision** raises collateral rates and lowers the per-buyer cap; Fund balance **<3× trailing-90-day p99** halts all new guaranteed notional (§11).

The 55% recovery assumption is a guess. Levers ranked by realised speed: collateral seizure (T+0, ~10% of notional) → setoff against unpaid settlement receivables (T+0–30) → 60-day cure with interest → delisting with publication → assignment to a collections agent (**20–35% of face at 25–40% commission** [EST]) → litigation, never economic below ~$150k of claim. **At 0% recovery the provision rises 2.22× (1/0.45), not 2×, and Y4 Layer 2 gross margin falls 71.3% → 59.4%** — survivable, and 5.6 points worse than an earlier draft of this line said. A 3× miss on the failure rate is not.

**Concentration limits — the line missing from the contract spec.** The guarantee does not die from a bad seller; it dies from **correlated failure**, when one provider outage takes out every seller on that provider and the Fund pays them all in the same hour. **No more than 35% of open guaranteed notional against a single underlying provider; no more than 20% against a single seller. Force majeure at the provider settles at replacement cost with no adder** — the adder punishes a seller who *chose* non-delivery, and an outage is not a choice. These three lines are worth more than the entire recovery waterfall.

---

## 5. AML/KYC operations

**Turkey.** T&E is **not yet an obliged party** (*yükümlü*) under Law 5549 by any route; the three routes in are ETAHS-scale e-commerce intermediation (>TRY 10bn net volume), a payments licence, or tokenising. Build the programme now regardless, for three reasons unrelated to obligation: the PSP and banking partners *are* obliged parties and will push their KYC onto T&E contractually; **KYB cannot be retrofitted onto a live seller base**; and an MSB-shaped fact pattern can appear faster than a programme can be stood up. On trigger: a compliance officer notified to MASAK, a written programme, risk-based classification, ongoing monitoring, training, internal audit, STR (*şüpheli işlem bildirimi*) filing, **8-year retention**.

**US.** Not an MSB while Stripe is the licensed party and T&E never takes custody. It runs a financial-crime function anyway, because three things bind regardless of licensing: **OFAC is strict liability with no de minimis**; **export controls reach remote access to controlled compute by restricted parties**; and Stripe Connect's platform obligations flow down.

**Screening.** Every entity, every UBO ≥25%, every director, every payout bank, every delivery region — against OFAC (SDN/SSI/NS-MBS), EU consolidated, UK OFSI, UN, Turkish domestic freeze lists (Laws 6415/7262), and **BIS Entity List / Denied Persons / Unverified / MEU** for the export limb. At onboarding, on material change, and **nightly against list deltas**. Fuzzy matching at a tuned threshold with a written false-positive disposition log — the log is what an examiner reads, not the tool.

| # | Typology | Fires when |
|---|---|---|
| **TM1** | Structuring under review thresholds | ≥3 listings by one seller or UBO in 7 days, each just under the amber notional cap |
| **TM2** | Rapid round trip | Buyer resells ≥60% of the same (G,R,D,W) within 72h at a loss ≥10% — **the loss is the laundering fee** |
| **TM3** | New-entity velocity | Entity <90 days old listing >$50k, or a first listing >3× attested commitment |
| **TM4** | Payout mismatch | Payout jurisdiction ≠ entity jurisdiction ≠ delivery region; or payout account changed within 30 days of a large settlement |
| **TM5** | Counterparty concentration | One buyer >70% of a seller's 30-day volume |
| **TM6** | Chargeback-linked supply | Any dispute or provider notice on an attested upstream account |
| **TM7** | Price outlier | Any Red-band rejection, auto-linked to the case file |
| **TM8** | Sanctions near-miss cluster | ≥2 fuzzy hits across connected parties |
| **TM9** | Identity reuse | One device fingerprint or egress ASN across ≥3 nominally unrelated sellers |
| **TM10** | Claim farming | Buyer claim rate >3× population median over 60 days |

Every rule has a named owner, a **2-business-day level-1 triage SLA**, and a quarterly tuning review with FP rates recorded. A rule nobody tunes becomes a rule everybody suppresses.

**Filing and records.** Analyst → compliance officer → filing decision inside the statutory clock, with an annually-trained **no-tipping-off** rule. STR to MASAK once obliged. **In the US T&E does not file SARs while it is not an MSB** — it escalates to Stripe under the Connect platform obligations and documents the escalation. That documentation is the record that matters on examination; do not claim to file what you cannot file. Retention: **8 years applied to everything**, which subsumes the 5-year IOSCO P18 trail and the CFTC-aligned order lifecycle. WORM-stored.

**Build vs. buy.** *Run in-house*, because nobody sells them: source-of-inventory adjudication, attestation polling, the TM rules, the case file, the disposition log, the price-floor breaker. *Buy*: KYB with UBO resolution and TR/EU/US registry coverage; sanctions/PEP/adverse-media screening with a delta-feed API; device and network intelligence; payment-fraud and chargeback management (**Stripe Radar arrives with the processor — the highest-value bundled control available, see §8.1**); AML case management **only above ~40 cases/month**, below which a ticketing tool with a strict schema is better and far cheaper; outside counsel for filing decisions. Indicative [EST]: KYB $25–60/entity · screening $1–4/name/yr · device intelligence $0.01–0.05/event · case management $1.5–4k/mo. At 122 sellers and 194 Register customers by M48 the **vendor line is ~$4–8k/month.** Vendors are cheap; people are the cost:

| | M1–12 | M13–21 | M22–35 | M36–48 |
|---|---|---|---|---|
| T&S FTE | 0.25 (a founder) | 1.0 (KYB/provenance analyst) | 2.0 (+ surveillance ops) | 4–6 (+ compliance officer, + market-surveillance analyst) |
| Fully loaded [EST] | ~$25k | ~$110k/yr | ~$270k/yr | ~$480k/yr |

That fits the doc 06 opex envelope at Istanbul cost, but it must be a **named line, not buried in G&A** — the day it gets cut is the day §0 stops being true.

---

## 6. Market surveillance — built before it is needed

**The date is set, but the listing is not yet final.** CME Group has announced Silicon Data H100 Rental Index Futures and Silicon Data B200 Rental Index Futures for launch on **5 October 2026**, listed on **NYMEX** — **pending regulatory review**. Treat the date as a planning assumption with a real probability of slipping, not as a certainty: surveillance must be live before the listing, and a slipped listing does not buy back the time. The trigger is not the calendar date, it is the first listed contract that settles against a T&E print. The moment any listed contract settles against a T&E print, manipulating that print is **federal market manipulation under CEA §6(c)(1) / Rule 180.1** — which reaches conduct *"in connection with"* a contract of sale of any commodity, requires only recklessness, and does not care that T&E's spot venue is itself unregulated. Detection rules are in doc 04 §9.3; this is the operating function.

| Behaviour | Data | Alert / disposition |
|---|---|---|
| **Wash & self-trading** | Pre-trade self-match prevention at account **and beneficial-owner** level; post-trade clustering on payout instrument, device fingerprint, ASN, UBO, corporate domain, settlement bank | Auto-block pre-trade; clusters reviewed in 2 business days. **The clustering graph is the provenance graph** — build once, use twice |
| **Spoofing / layering** | Full order lifecycle, microsecond timestamps | Order-to-trade >20:1 in a session with >60% of cancels inside 500ms of an opposing print; asymmetric depth in the 15 minutes before auction close |
| **Self-dealing** | The same graph | Any pair with >40% reciprocal volume, or sharing a UBO, bank or device |
| **Banging the close** | Auction volume and price impact per participant | >25% of final-session executed volume, or a >3-tick move favouring an existing position |
| **Contributor manipulation** | Submissions vs. the contributor's own executed prints | Outliers; position-disclosure cross-check |
| **Grade manipulation timed to an assessment window** | **Grade surveillance joined to trade surveillance** | The one test only T&E can run, because only T&E holds both datasets |

**The EU ETS control set, adopted as a template** — the Union Registry was rebuilt after large-scale allowance theft and its four surviving controls transfer almost verbatim:

| EU ETS | T&E |
|---|---|
| Trusted Account Lists | Per-member whitelist of settlement destinations; adding one requires re-verification |
| **26-hour transfer delay to non-trusted accounts** | **24-hour hold on the first settlement to any newly-added payout instrument**, and on any settlement off the trusted list. Costs an honest seller one day, once — and **converts an irreversible theft into a reversible one.** Pound for pound the highest-value control in this document |
| Four-eyes authorisation | Two named individuals to change a payout destination, release a guarantee payment >$25k, lift a suspension, or publish an index override |
| Permanent regulator read-only access | A standing read-only regulator/auditor role built **before anyone asks** — Europol holds one on the Union Registry. Offering it unprompted in the CFTC comment letter is free credibility, and it forces the discipline of an audit trail that is actually queryable |

Plus, day one and costing only a signed policy: an **employee trading prohibition** and index **lock-downs**, both expressly contemplated by CFTC Appendix C for third-party index providers. Staffing **0.5 FTE at Layer 2 launch → 1.5 by M48**, plus alerting, which is engineering. Five-year full order-lifecycle retention (IOSCO P18).

---

## 7. Platform security — written against TeamPCP

Read the incident precisely, because T&E is the victim shape, not the bystander. TeamPCP compromised the **Trivy CI pipeline**, shipped **backdoored LiteLLM 1.82.7 and 1.82.8**, and harvested provider keys from CI runners across **~2,488 corporate domains and ~434,000 pipeline runs, ~153 GB exfiltrated**. A tool that reads provider credentials, ships through a package ecosystem, and executes inside customer environments — **that is T&E Register.**

**Supply chain.** Hash-pinned dependencies including transitive, no floating ranges anywhere, and a private artifact mirror so a yanked-and-republished upstream cannot change underneath you. **SHA-pinned CI actions — never `@v4`**; a tag is a mutable pointer and mutable pointers are how this attack class lands. Signed artifacts and build provenance (Sigstore/cosign, SLSA-style attestation), reproducible container builds from a pinned base digest, an SBOM per release. **A mandatory 72-hour soak with human diff review on any new release of a package that touches credentials** — both malicious LiteLLM versions were caught in the wild within days, and a soak plus a diff stops both. And **no tenant credentials in any build environment, ever**: CI holds no KMS key, no production database credential, no provider key, and integration tests run against a sandbox tenant with synthetic keys. That single rule is the difference between a CI compromise and a customer-data breach.

**Register credentials.** **Prefer a delegated role over a stored key in every case** — an Entra app registration with `Cost Management Reader`, an AWS cross-account role with an external ID, a GCP service account with `roles/billing.viewer`. A permission the customer can revoke beats a secret you must defend. Where a key is unavoidable: **KMS envelope encryption with a per-tenant data key** (a shared key means one compromise is 194 compromises); decryption only inside a narrowly-scoped service with **no inbound network path**, every decryption logged with principal, tenant and correlation ID; **per-tenant isolation** of storage and compute identity; plaintext never in application logs or error reports, enforced by a redaction filter *and tested for*; **read-only least privilege verified programmatically at connect time by attempting a benign write and requiring it to fail** — a customer handing over an over-scoped key is a liability and the correct response is to refuse the connection and say why; rotation customer-initiated on demand, **forced at 180 days**, immediate and re-consented after any T&E incident; and **a pre-built global kill switch** disabling all credential decryption platform-wide, **tested quarterly in production against a synthetic tenant**. An untested kill switch is a slide.

**Secrets, logging, assurance.** No long-lived cloud credentials; workload identity federation for CI; dynamic short-lived credentials from a secrets manager; secret scanning on every push **and across full history**; a documented break-glass account on hardware MFA that alerts on use. Audit logs **append-only, WORM, 8 years** — auth, credential decryptions, listing and order lifecycle, guarantee payments, sanction decisions with evidence, index inputs and overrides — written to a store the application identity can write but cannot delete or modify. **SOC 2 is a sales gate for the FinOps buyer and a precondition for the index: Type I at month 9, Type II observation window months 9–15, report in hand by month 16** — per `05-prd.md` §6 (`16-technical-execution-plan.md` carries the Type I date only), and comfortably before Layer 2 GA at M19. An earlier draft of this line said M14–18 / M22–26, which is later than the build plan and lands *after* the GA it claimed to precede. Cost **$25–45k audit, $15–30k/yr automation platform, ~0.3 FTE engineering for a quarter** [EST]. ISO 27001 only when a European enterprise demands it. Pen test annually and before every layer GA, **$15–30k**.

**Incident response: Detect → Declare → Contain → Preserve → Assess → Notify → Remediate → Review.** A named incident commander from an on-call rotation, one channel, one timeline document. Contain means revoke, rotate, isolate — and for a credential incident, **pull the kill switch first and argue about blast radius second.** Preserve evidence before remediating; the instinct to clean up destroys the forensics that determine whether you must notify.

| Clock | Requirement |
|---|---|
| Customer notice | **24 hours** from declaration — write 24 into your own DPA, because you will be held to whatever you signed |
| KVKK (Turkey) | **72 hours** to the Kurum; data subjects in the shortest reasonable time |
| GDPR Art. 33 | **72 hours** where any EU data subject is affected |
| Forced rotation | Every credential in scope, before closure |
| Post-incident review | Written, blameless, **within 10 business days**, published per §9 |

Tabletop **twice a year**; test the kill switch **quarterly**. Both are calendar items with owners, not intentions.

---

## 8. The three adversaries — and why they are allies

Stripe Radar at the payment layer, Okta/Auth0 at signup, and Vectoral at the inference layer are all building products whose purpose is destroying fraudulent AI supply. The teardown is right: **if T&E's supply is fraudulent, these three are existential adversaries and they win**, being better funded and better positioned.

The conditional is the whole argument. **If T&E's inventory is attested-legitimate, all three become distribution and proof** — and the reason is a property of their own products. They are classifiers trained on a negative class. Nobody in this market produces a **positive** label: *this capacity is attested, its owner is KYB'd, its cost basis is known, here is the machine-readable evidence.* A classifier with only negative labels has a false-positive problem, and its false positives are legitimate enterprises — exactly T&E's customers. **That is the trade: T&E supplies the missing positive class; they supply the third-party attestation T&E cannot credibly issue about itself.**

**Stripe.** This relationship exists whether cultivated or not — Stripe Connect is the licensed party moving T&E's money, and **Stripe owns OpenRouter**, so treat the conflict as real rather than diplomatic. *T&E offers:* a low-chargeback marketplace with KYB'd sellers and a published price floor, plus aggregated non-PII **provenance-rejection statistics** — which entities failed attestation and on what signal — directly useful to Radar's AI-signup model, given Stripe's own published problem is that **one in six new AI-company signups is fraudulent**. T&E sees that population from the seller side at higher resolution than a processor can. *T&E wants:* an explicit written AUP position on an order book with resale (**pre-mortem #4, month one, under NDA**); Radar for Fraud Teams with custom rules wired to T&E's own signals; and not to be de-risked at month 18. *Framed as their interest:* OpenRouter's structural problem is supply legitimacy, and T&E is the attestation layer OpenRouter would otherwise have to build. *Regardless of how warm it goes:* a named alternative live-tested by month six.

**Okta / Auth0.** They de-anonymised **"Poison Claude" (881 users leaked via an exposed metrics endpoint)** and **`ecomagent.in` (running on Google Cloud startup credits)** in August 2026. Be honest about the size: this is mostly a vendor relationship with an intelligence component, and overclaiming a partnership here is exactly what this document exists to prevent. *T&E offers:* seller-side labels — an entity failing provenance attestation is a high-confidence threat-intelligence signal — plus T&E as a paying enterprise-identity customer. *T&E wants:* device-bound MFA with no SMS and step-up on payout-destination changes (the §6 four-eyes control is, in implementation, an identity product); their threat-intelligence feed for onboarding screening; and one co-authored piece of research, worth more in credibility than in leads.

**Vectoral — the sharpest fit.** They fingerprint and block token-resale traffic on providers' own endpoints at **30ms classification with request-graph clustering**, sold as an abuse-intelligence feed **to the providers**. The awkward fact first: their founder wrote the piece that de-legitimises the entire broker category. **Approach as the counter-example their classifier needs, never as a member of the category they are hunting.** The structural fit is exact: T&E's physical settlement runs **provider → buyer under the buyer's own agreement**, so T&E's legitimate flow *should* classify as not-resale — and if it does not, T&E needs to know before a provider does.

**The concrete proposal: allowlist-by-attestation.** T&E publishes a signed, machine-readable attestation per delivery route — seller entity, commitment-attestation reference, contract ID, buyer org ID at the provider. Vectoral consumes it as a positive signal and suppresses a false positive; the provider gets a cleaner classifier; T&E's customers stop being flagged. What T&E gets back is worth more than what it gives: **(1)** an independent third party stating T&E's flow is not resale abuse — worth more to a procurement reviewer than anything T&E says about itself; **(2)** an early-warning channel when a T&E seller's endpoint shows resale-shaped traffic, a delivery-side threat T&E cannot observe from outside; **(3)** a route to the providers, because Vectoral is already in the room, and the IPv4/RIPE transferability argument — *whichever provider makes commitments transferable first wins the commitment demand* — lands far better with a security vendor's corroboration than as a cold pitch.

**The general posture:** be their easiest customer and their best label source, never their evasion problem. Every control here is deliberately legible to them. That is the point, and it is why §2 says publish the provenance regime.

---

## 9. Reputational risk

**One fraud incident kills a venue** — and T&E launches into a category the market already presumes is dirty: **45.83% substitution, malware injection, credential exfiltration** are the published facts about this asset class. The burden of proof starts on T&E, which cuts both ways: the first incident lands on prepared ground, and the preparation is the only thing that stops it being terminal.

**Incident communication.** Four scenario templates drafted and counsel-reviewed *now*, sitting in the runbook: credential compromise · a fraudulent seller admitted · substitution on a live contract · guarantee payout failure. One spokesperson — the CEO. **Holding statement within 4 hours of declaration; factual update within 24 hours; written post-incident report within 10 business days.** Customers hear it from T&E before anyone else, without exception; the alternative is a customer learning their own exposure from a researcher's blog. Three rules that matter more than the templates: **answer the buyer's actual question first** — never "what happened," always "was my data in it and what do I do in the next hour"; **never apportion blame**, including to a seller, including when it is entirely the seller's fault, because the venue guaranteed delivery and owns the outcome; and **never say "no evidence of" unless the logging supports it** — §7 is what makes that sentence true rather than a liability.

**Transparency, both sides.** *For:* it is the only asymmetric weapon T&E has. A relay cannot publish a failure rate because it does not measure one, or a provenance-rejection rate because it would be 100%. Publishing converts trust from a claim into an audited series, which is also what IOSCO P9 expects of an administrator. And the BOTS Act lesson from ticket resale is instructive — **the primary issuer and the legitimate secondary jointly criminalised the illegitimate secondary**, a coalition available only to a secondary market whose conduct is visibly measurable. *Against:* a published failure rate is a stick handed to competitors; early numbers are statistically meaningless and get misquoted permanently; a published surveillance statistic tells a sophisticated cheat where the detection floor sits; and once a series exists you cannot stop publishing it without the stop becoming the story — IOSCO P13's cessation problem applied to a marketing artifact.

**Recommendation — a deliberate asymmetry:**

| Layer | Policy |
|---|---|
| **Process** | **Publish in full, day one.** Provenance rules, rejection categories, the price-floor formula, the escalation ladder, appeals, guarantee terms and caps. A relay structurally cannot copy this, so publishing is pure upside |
| **Outcomes** | **Quarterly, on a one-quarter lag, venue level only**, from the first full quarter after Layer 2 GA: imbalance events as a share of cleared lots, claims paid, median payout latency, identity flags raised and upheld on appeal, Red-band rejections, sellers rejected at onboarding and why. Lagged and aggregated buys the credibility without handing an adversary a live scoreboard |
| **Thresholds** | **Never.** Detection thresholds, probe schedules, and per-seller failure rates outside the seller's already-public grade state. Pure downside |

**Adopt this in writing before the first bad quarter.** A transparency policy adopted after a bad number is worth nothing.

**"We refuse cheap inventory" is the marketing.** The price floor is a published product feature, not an internal control. The line is: **"If it's 60% below our own published index for the same grade, region and data class, we rejected it — and here is how many listings we rejected last quarter."** It is aimed at exactly one person: the procurement reviewer personally accountable for having bought inference from a broker. Which sets the pricing posture — T&E is **more expensive than a relay by construction**, and the delta is the guarantee, the DPA and the audit trail. **Never run a price-led campaign.** It invites the only comparison T&E loses, and it is also the Howey exposure: the weakest prong is "efforts of others," and it is lost on marketing copy (*Munchee*). **The competitive claim is a risk claim, never a price claim** — put that in the one-page binding marketing-constraints policy, signed by whoever runs growth before the first campaign.

---

## 10. Risk register

Owners: **CEO · CTO · HTS** (Head of Trust & Safety, from M13) · **CCO** (Compliance Officer, from M25) · **IA** (Index Administrator, separate entity, from M25) · **Fin** · **Growth**. Until M13 the CEO and CTO hold nine of these lines between them; that is survivable only because the register says so.

| # | Risk | Cat | L | I | Owner | Control | Residual | Review |
|---|---|---|---|---|---|---|---|---|
| 1 | Stolen-credential inventory admitted | Seller | H | H | HTS | R1, delegated-role attestation, no keys held | M | Weekly |
| 2 | Trial/promo-credit inventory admitted | Seller | H | H | HTS | R2 category exclusion, KYB, price floor | L | Weekly |
| 3 | Chargeback-funded supply | Seller | H | H | HTS | Price floor, 24h first-settlement hold, TM6 | M | Weekly |
| 4 | Phantom or double-sold inventory | Seller | M | H | CTO | Attestation ledger decremented at listing | L | Monthly |
| 5 | Model substitution on a live contract | Delivery | H | H | HTS | KBF+MET concurrence, cascade, guarantee | M | Daily |
| 6 | Quantization downgrade | Delivery | H | H | HTS | Peer-relative benchmark sampling | M | Daily |
| 7 | Throughput starvation | Delivery | H | M | CTO | 60s probes, availability-shortfall branch | L | Daily |
| 8 | Prompt harvesting (D-class breach) | Delivery | M | H | HTS | Contractual data class, TEE where available, instant suspension | M | Monthly |
| 9 | Malware / credential exfil in responses | Delivery | L | **CRIT** | CTO | Response scanning on probe + sampled delivery traffic | L | Weekly |
| 10 | Buyer chargeback abuse | Buyer | M | M | Fin | ACH-first mix, delivery telemetry as evidence, card caps | L | Monthly |
| 11 | Venue used to launder fraudulent spend | Buyer | M | H | CCO | TM2/TM4, first-settlement hold | M | Monthly |
| 12 | Buyer is itself a relay | Buyer | M | H | HTS | Mirror intermediation ban, provider org ID, Vectoral feed | M | Monthly |
| 13 | **Disintermediation (the Arbinet death)** | Strategic | H | H | CEO | Guarantee, surveillance and index exist only on-venue; members-vs-volume tracked monthly | **M** | Monthly |
| 14 | Supply-chain compromise of T&E | Platform | M | **CRIT** | CTO | Hash pinning, SHA-pinned actions, signed artifacts, 72h soak, no tenant creds in CI | L | Monthly |
| 15 | Register credential theft | Platform | M | **CRIT** | CTO | Delegated roles, per-tenant KMS envelope, kill switch, forced rotation | L | Monthly |
| 16 | Insider trading or leak | Platform | L | H | CEO | Trading prohibition, index lock-downs, four-eyes | L | Quarterly |
| 17 | Manipulation on the venue (Rule 180.1) | Platform | M | **CRIT** | IA | §6 surveillance live before the CME listing (announced 5 Oct 2026, pending regulatory review) | M | Weekly |
| 18 | Index compromise / selective reporting | Platform | L | **CRIT** | IA | Baltic separation, published hierarchy, 5-yr trail, annual audit | L | Quarterly |
| 19 | Seller insolvency | Counterparty | M | H | Fin | 10–25% collateral, Clear Watch 4-hourly, cascade | M | Weekly |
| 20 | **Provider C&D or revocation mid-contract** | Strategic | M | **CRIT** | CEO | Hold no credits or keys; provider→buyer settlement; financial settlement as the escape | **M** | Monthly |
| 21 | **Stripe de-risks T&E** | Strategic | M | **CRIT** | CEO | NDA conversation month 1; alternative PSP live-tested by month 6 | **M** | Quarterly |
| 22 | Concentration: one provider or seller | Counterparty | H | H | Fin | 35% provider / 20% seller caps on open guaranteed notional | L | Weekly |
| 23 | Guarantee losses exceed provision | Financial | M | H | Fin | Monthly provisioning; 1.5× and 3×p99 triggers; collateral moves before the take rate | M | Monthly |
| 24 | False positive destroys an honest seller | Operational | M | H | HTS | Control panel, two-method rule, peer-relative tests, funded appeals | L | Monthly |
| 25 | Sanctions or export-control breach | Compliance | L | **CRIT** | CCO | Nightly delta screening, restricted-party and region controls | L | Monthly |
| 26 | Money-transmission / MASAK perimeter breach | Compliance | L | **CRIT** | CCO | Never touch funds; Stripe as licensed party; no stablecoin payouts; no escrow | L | Quarterly |
| 27 | **Howey exposure created by marketing copy** | Strategic | M | H | Growth | Binding one-page marketing-constraints policy, signed pre-campaign | L | Quarterly |
| 28 | **Touchmark or Silicon Data wins the index** | Strategic | H | H | CEO | CFTC comment filed by 20 Oct; two named anchor institutions before v1; transaction-and-telemetry anchoring as the differentiator | **H** | Monthly |
| 29 | **2027 Rubin stranding does not materialise** | Strategic | M | H | CEO | Not fully mitigable. Watch quarterly. The bear case is still a ~$10M-ARR business — and per `06-business-model-and-financials.md` §7, calling it *Layer 0+1* understates it by two fifths: at M48 bear, Clear and Index annualise to $4.00M, 39.4% of the bear run-rate | **H** | Quarterly |
| 30 | **Exchange built before Layer 0 ships** | Strategic | M | H | CEO | Layer 0 ships first, no exceptions; board-level gate | L | Quarterly |
| 31 | Still pre-revenue at M18 | Financial | M | H | CEO | Layer 1 desk revenue from M7, services-shaped | M | Monthly |
| 32 | **One fraud incident ends the venue's name** | Reputational | M | **CRIT** | CEO | Everything above, plus §9's pre-drafted comms and published process | **M** | Monthly |

Rows 13, 20, 21, 28, 29 and 32 carry residual **M or H after controls**. That is not a gap in the register — it is the honest statement that six of these are business risks rather than control failures, and three are not fully mitigable by anything T&E can build.

---

## 11. What would make us shut down a market

A circuit breaker that fires on noise gets switched off, so both halves matter: what trips it, and what deliberately does not.

| # | Condition | Action | Who can pull |
|---|---|---|---|
| **CB1** | **Two or more sellers in the same grade fail identity with concurring methods inside 7 days** | Halt **the grade**, not just the sellers — correlated substitution means the grade definition or a shared upstream is compromised | HTS |
| **CB2** | Trailing-90-day realised guarantee losses **>1.5× provision** | Suspend new listings in the affected grade until collateral is re-rated | Fin |
| **CB3** | Fund balance **<3× trailing-90-day p99 loss** | Halt all new **guaranteed** notional; unguaranteed RFQ may continue, prominently disclosed | Fin |
| **CB4** | A provider issues a C&D, or revokes access affecting **>20% of open notional** | Halt new listings on that provider's grades; run open contracts to window end under imbalance; **notify every affected buyer within 4 hours** | CEO |
| **CB5** | An upheld manipulation finding, or an uncurable contributor-concentration breach | Suspend the index point; notify settlement licensees under the P13 cessation policy | IA |
| **CB6** | The processor gives notice of termination or restricts the account | Halt new trades within 24 hours. **Do not attempt to route around it** | CEO |
| **CB7** | Confirmed compromise of the credential store or a signing key | Global kill switch on credential decryption; halt all trading; notify within 4 hours | CTO |
| **CB8** | Counsel advises a live perimeter breach (money transmission, SPK derivative, e-money) | Halt the affected activity **same day** | CEO or CCO |
| **CB9** | Three consecutive flagged days on an index point | Suspend the point; 20 business days suspended de-lists it and the series cash-settles at the last unflagged print | IA |

**Authority. Any single named officer can halt. Restoring takes two — and never the officer whose revenue the halt affects.** Concretely: the CEO cannot unilaterally restore a market halted by Trust & Safety, and the Head of Trust & Safety cannot restore one halted on legal advice. This is the EU ETS four-eyes control applied to the kill switch, and it is precisely why halt authority can safely be pushed *down* to the people who see the problem first. Every halt is logged with trigger, evidence, author and restoration decision, retained eight years, and disclosed to affected members within four hours. Put the delegation of authority in writing, signed by every named officer, **before Layer 2 GA** — the moment to agree who can stop the business is not the moment somebody needs to.

**What does not trigger a halt:** a single seller failure · an isolated provider outage · a bad press cycle · a competitor launch · a quarter of missed revenue · a large customer asking for an exception to R1.

**If any of those trips a breaker, the breaker is miscalibrated and will be switched off within a month — and then it will not be there on the day it is needed.**
