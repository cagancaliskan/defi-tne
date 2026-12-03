# Notes — Product and market structure in plain words

**Slice:** Register, Desk, the assignment market, the index, dTok and grades, the five-print threshold, the transfer rail.
**Prepared:** 13 Oct 2026, for the T&E / Exchange of AI master brief.
**Sources read completely (five files):**

| Short name | File | Dated | Status of the source |
|---|---|---|---|
| **04** | `İşler/TnE/exchange-of-ai/docs/04-market-and-contract-specification.md` — "Market Design & Contract Specification" | 26 Aug 2026 | Early corpus. Defines the standardised contract, the unit (dTok), grades, index rules. Later partly reframed by 19/20/06-v2 (see §14). |
| **05** | `İşler/TnE/exchange-of-ai/docs/05-prd.md` — "Product Requirements Document", v1.0 | 26 Aug 2026 | Early corpus. §0–§3 read fully; §4–§9 read fully too and business-visible facts kept. Timing superseded by 06-v2. |
| **19** | `T&E/token-trade/19-provider-integration-scenario.md` — "Provider Integration Scenario", Draft v0.2 | 7 Sep 2026, rev. 14 Sep 2026 | Later strategy. Founder decisions D1–D3. |
| **20** | `T&E/token-trade/20-assignment-market-structure.md` — "Assignment Market Structure", Draft v0.2 | 7 Sep 2026, rev. 14 Sep 2026 | Later strategy. Founder decisions D4–D6, D10–D13. |
| **06-v2** | `T&E/token-trade/06-v2-transfer-rail-addendum.md` — "06 v2 addendum — the transfer rail in the financial model", v2.1 | 7 Sep 2026, rev. 14 Sep 2026 | Later strategy. Decisions D7–D9, D14. **States that it supersedes 06 §1, §4, §5, §6, §7 wherever they conflict.** |

**How tags are written here.** The corpus tags some figures **[EST]** (estimate / modelling assumption), **[VERIFY]** (fact to confirm), **[FOUNDER INPUT]** (only founders can supply). None of these five files uses [HARD], [MED] or [SOFT]; 04 and 05 carry almost no tags at all. Every figure below carries its tag or the word **untagged**, plus its source as `file §section`. Untagged ≠ verified: in 04/05 most market facts are cited to a research digest (`../research/00-digest.md`) that is not in this slice — the master brief should treat them as "corpus-cited, not re-verified here".

**Model months.** The corpus counts months from the company's start. 05 §2.1 says "**1 February 2027 is model month M6**"; 19 §9 places M3–M4 in Nov–Dec 2026 and M5–M6 in Jan–Feb 2027. So **M1 ≈ September 2026** and today (13 Oct 2026) is roughly **M2**, week 7 of the 14-week roadmap (19 §9 "W7–W8 · 12–23 Oct").

---

## 1. The whole thing in one page (plain words)

**Names.** The platform is **Exchange of AI** at `exchangeof.ai`. The company is **T&E (Token and Exchange)**, "the holding entity, never marketed" (19 header; 20 header). The company sentence: **"we build the price of compute"** (19 header, quoting the governing strategy doc `01-V3-the-flywheel.md`).

**What problem, in one breath.** Companies sign big prepaid or take-or-pay contracts for AI capacity (with OpenAI, Anthropic, Azure, AWS, Google, GPU clouds). They cannot see clearly how much they will fail to use, they cannot hand the surplus to someone who needs it (provider terms forbid transfers), and nobody can tell them whether the rate they locked in is above or below the market — because there is no trustworthy market price for AI compute.

**What T&E builds, as a ladder** (05 §0.1, re-shaped by 19/20/06-v2):

| Step | Name | What it is, plainly | Why it matters to the next step |
|---|---|---|---|
| Layer 0 | **T&E Register** | Read-only software that connects to a company's AI billing accounts and shows every commitment on one timeline: how much is committed, how much will go unused ("strand"), the date it becomes worthless, whether the locked rate is above market, and whether each contract counts as a lease for accounting. | Turns hidden surplus into a known, dated inventory — the "map of who is long and who is short". |
| Layer 1 | **T&E Desk** | A small human brokerage team that recovers value from stranded commitments: moving surplus inside the company, using provider exchange/re-scope options, and — with the provider's written consent — re-assigning a slice to an unrelated company. Paid a success fee. | Produces the first real, arm's-length prices ("prints"). |
| Layer 2·1 | **Assignment market** (the "transfer rail") | A consent-gated marketplace for one specific slice of one company's commitment at a time. The provider itself moves the capacity and the billing to the buyer; nothing passes through T&E. Priced by phone first, then by a request-for-quote board, then by posted listings. | Every completed transfer is a price print for the index. Starts at **M2** in the model (06-v2 §1). |
| Layer 2·2 | **Standardised venue** (T&E Clear, the `DGT` contract) | A later, deliberate step: standardised graded AI throughput delivered by third-party endpoints, continuously surveilled, with automatic penalties for non-delivery and a venue guarantee. | Entered only when thresholds are met; modelled GA **M31** (06-v2 D14). "Not built" per the founder's project notes. |
| Layer 3 | **T&E Index** | A family of reference prices for AI compute built from real transactions under IOSCO benchmark rules, published by a separately governed entity. | The part "with a turnover multiplier" (20 §1); licensed like the Baltic Exchange. |

**The governing constraint** (04, opening box): "Delivery precedes derivatives, measurement precedes delivery, and liquidity is a consequence of neither."

**What T&E never does** (05 §0.2, 20 §1, §10): never holds provider credits, never transfers or proxies API keys, never holds customer money in escrow (Stripe Connect is the licensed money mover), no crypto/stablecoin payouts, no tokenisation or blockchain "ever", no leverage/margin/financing or holdbacks past 28 days, no pooled fund/yield/market-making, never trades on its own venue, no routing/gateway product sold on price, no anonymous supply.

---

## 2. The problem, as the sources state it

### 2.1 "A token" is not a sellable unit (04 §1; 05 §2.3.1)

- A token of one model is a bundle of **thirteen independently varying attributes** (alias vs snapshot, quantization, inference backend, context tier, cache state, batch vs real-time, throughput, time-to-first-token, latency tail, rate-limit tier, reasoning-token billing, tokenizer, data handling/region) (04 §1.1).
- Published multipliers stack: batch 0.5× × cache read 0.1× = **0.05×**; fast mode 2× × residency 1.1× = **2.2×** → "**The legitimate published price range for one token of one model is 0.05× to 2.2× — a 44× ratio, with zero quality variance and zero fraud.**" (untagged; 04 §1.1; repeated 05 §2.3.1).
- Reasoning tokens are "a meter the counterparty owns": invisible, seller-controlled, billed as output (04 §1.1).
- Same text can be **up to 15×** different token counts across languages; **>4×** even for byte-level tokenizers (untagged; 04 §1.2).
- The underlying evaporates: models are retired on short notice — OpenAI preview models "**as little as 2 weeks**", OpenAI GA ≥6 months, specialised ≥3 months, Anthropic public ≥60 days as a floor (untagged; 04 §1.3). Scheduled retirements: `gpt-3.5-turbo`, `gpt-4`, `gpt-4-turbo`, `o1`, `o1-pro` on **23 Oct 2026**; `gpt-5-2025-08-07`, `o3`, `o3-pro` on **11 Dec 2026**; realtime/audio family **20 Jan 2027**; Anthropic retired `claude-opus-4-1-20250805` on a **61-day** window; "SKUs churn every three to six months" (untagged; 04 §1.3). Line: "**You cannot write a twelve-month forward on a referent with a six-month half-life.**"
- Against the US regulator's own rubric for physically delivered contracts (CFTC Appendix C), "1M tokens of model X" fails **five of five** tests (04 §1.4).
- Competitor units named and rejected: **Touchmark** — "1 billion tokens on a named model with a delivery window"; **Xing's SIT proposal** — "1,000,000 standard inference tokens per lot", graded on MMLU ≥86%, HumanEval ≥67%, GSM8K ≥92% benchmarked to GPT-4-Turbo Jan 2024 — called saturated/contaminated (04 §1, §2.2).

### 2.2 Stranded commitments and the missing price (05 §2; 19 §1)

- "**No AI vendor discloses whether unused committed capacity rolls over or is forfeited**" — Finout's finding (05 §2 epigraph; 19 §1).
- Flexera **29%** provisioning waste (2026, "first uptick in five years, AI-attributed") (untagged; 19 §1).
- The provider-side loop (19 §1): customers size commitments to the *safe* number, not the needed one, because unused commitment is forfeited and transfers are banned; when it runs out they buy at list, leak to a second provider, or defer renewal. Others over-sized and strand.
- **There is no API for any commitment's terms at any provider** (05 §2.2.1) — terms live on Order Forms; T&E captures them by human entry with the document attached, flagged "unverified" until confirmed.
- A fixed-rate commitment above a falling market is "onerous … **at 100% utilisation**" (IAS 37.68) — testing that needs a market price that "does not exist" (05 §2.6). This is called the "price hook", the half of Register that "carries the compulsory demand".

### 2.3 The grey market (04 §2.4, §5; 05 §0.2)

- **45.83%** of relay endpoints failed model-identity verification (CISPA audit) (untagged; 04 §2.4, §5). 05 §4.2 rounds it as "~46%".
- UCSB study of **~428** routers: **9** injecting malware, **17** exfiltrating credentials (untagged; 04 §2.4).
- Stripe: "**one in six** new AI-company signups is fraudulent" (untagged; 05 §0.2).
- "**over 60% of Turkish non-adopters cite legal uncertainty as their top barrier to AI adoption**" (untagged; 04 §2.4).
- Rule: a listing **60% below** the prevailing T&E index for the same (grade, region, data class) "is stolen — decline it" (05 §0.2); in the assignment market, an ask more than 60% below the corridor's reference is refused (20 §5); a slice priced >60% below the reference ends a pilot (19 §6).

---

## 3. T&E Register (Layer 0) — plain words and business-visible facts

**One sentence (05 §0.1):** "Read-only measurement of a company's entire AI commitment position, producing four numbers nobody has today — plus two co-equal modules: the price-spread engine … and the lease-classification module." Window: **months 0–9** (05 §0.1). Epigraph: "*You cannot trade what you cannot measure.*" (05 §2).

**Why it is legally easy:** "no credits touched, no money held, no provider permission required, nothing transfers" (05 §2).

### 3.1 Who it is for — personas (05 §2.1)

| Persona | Role | What they get |
|---|---|---|
| **Deniz** | FinOps / Platform Lead ("Has a spreadsheet") | Connect OpenAI, Anthropic, AWS, GCP, Azure **in under 30 minutes each, read-only**; every commitment on **one expiry timeline**; alert **90 days before** a commitment is projected to strand; spend by team/project; CSV and signed PDF export. |
| **Kerem** | CTO ("Signed the commitments") | Effective realised price per unit of capability across providers; which commitments are model-locked vs portable; blast radius of a provider price change (e.g. Claude Sonnet 5 **$2/$10 → $3/$15 per M on 1 Sept 2026**, untagged); cache hit rate and reasoning-token ratio per workload. |
| **Ayşe** | CFO ("Does not care about tokens") | One number: **projected stranded value with a confidence interval and the date it becomes worthless**; committed vs consumed as a coverage ratio; monthly audit-defensible PDF; proof the vendor reading her billing "cannot become an incident" (scoping, audit log, SOC 2 timeline). |

### 3.2 What it connects to (05 §2.2.1, §2.10)

OpenAI, Anthropic, Google Cloud Billing + Vertex, AWS Cost & Usage Report + Bedrock, Azure Cost Management + Foundry/PTU, LiteLLM, OpenRouter, Portkey, Helicone (one-shot import; "product in maintenance mode"), generic CSV/Parquet, and human-entered commitment terms with the Order Form attached. Every connector is "**read-only, least-privilege, scope-verified at connect time, and rejected if it carries write capability**" — presented as "a product feature, not friction". Everything is polled ("No provider offers a usage webhook"). Backfill attempts **400 days** (untagged; 05 §2.2.2).

Notable provider facts surfaced to customers (05 §2.2.1): Bedrock Provisioned Throughput "bills hourly regardless of use"; Azure's **$50,000 rolling-12-month cancellation cap** is reservations-wide, not PTU-specific (untagged); Azure exchange policy cliff — "*Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date*" (quoted Microsoft policy; 05 §2.1).

### 3.3 The four output numbers (05 §2.4)

1. **Total committed spend and its expiry schedule** — bucketed 30/60/90/180/365 days. "The expiry wall alone closes conversations." (05 §7)
2. **Projected consumption against each commitment** — "The visual is the product: the moment those two lines diverge is the moment the customer understands what they bought."
3. **Projected stranded value and the date it becomes worthless** — p10–p90 band, the projected exhaustion date, and the **strand-lock date** (first date after which the probability of stranding exceeds 0.95). "**`strand_lock_date` is the number that sells the product, because it converts an abstraction into a deadline.**"
4. **Effective realised price per unit of capability**, in **$ per million dTok**, comparable across grades, with three diagnostics (cache efficiency, reasoning ratio, committed vs on-demand share). Example copy: "A CTO who sees a blended $/M dTok 40% above the panel median and a 12% cache hit rate now knows what to do on Monday." (illustrative; 05 §2.4)

### 3.4 The stranding forecast (05 §2.5) — business-visible facts only

- Monte Carlo **10,000 paths**, fixed seed, reproducible "bit-for-bit" — because the frozen forecast is the Desk's fee baseline and must survive an invoice dispute.
- Cold start (<28 days of history): dollar alert to the customer is **suppressed** until 28 days. "**Never show a CFO a number we cannot defend.**"
- Ship gate (backtest): ≥**15%** better than the better naive baseline (CRPS); 80% interval coverage in **[0.72, 0.88]**; Brier < **0.18**; strand-lock precision ≥ **0.90** (untagged; 05 §2.5). If the panel is too small at month 6, "say so in the UI and run the forecast in shadow mode."

### 3.5 Price-spread engine — "committed rate vs market rate" (05 §2.6)

- Built **alongside** the forecast, not after it (05 §2.6, §7 — "The Layer 0 priority order changed, and this is the change").
- Answers "is the rate you are locked into above the market". Market reference hierarchy: cleared venue print > **Desk-brokered deal (full weight)** > binding unfilled quote > panel contribution > customer-attested Order Form rate > posted provider rate (weakest) > modelled.
- Output includes a routing signal: **volume problem → Desk**; **price problem → venue/hedge** ("a desk cannot fix a bad price — only a hedge can").
- Ship gate: ≥**10%** better than baselines on the forward rate; sign accuracy ≥ **0.85**; the dollar headline is **suppressed when >80%** of the basis is posted rates or modelled (untagged; 05 §2.6). **Shadow mode is the default** until the basis mix improves.
- **Claim rule:** "The UI, the PDF and the API must never assert that an auditor requires this number, and must never label a spread a 'provision.'" Permitted claim: "*your committed rate is above market by $X over the remaining term; this is the input to a provision question, and here is how the number was derived.*" (05 §2.6)

### 3.6 Lease-classification module (05 §2.7)

- "A named Layer 0 product line, not a feature." IFRS 16.59(b)(iv) requires disclosure of leases not yet commenced; also ASC 842.
- Verdict per contract: **lease / service / judgement required**. Token-rate, PTU and GSU reservations are **not** leases (IFRS 16 B20; IFRIC March 2019 SaaS decision); named racks, dedicated cages, reserved physical GPUs frequently **are**.
- Size of the disclosed population (untagged; 05 §2.7): Microsoft **$329.1bn**; Meta **$278.99bn** plus **$349.31bn** of non-cancelable commitments incl. third-party cloud capacity with **$53.52bn** due in 2026; CoreWeave **$60.7bn** RPO.
- Gate: ≥**0.95** agreement with external technical accounting counsel on a corpus of ≥**40** real contracts; every machine verdict is a draft until a human reviews it.
- Strategic note: "the most defensible non-discretionary demand in the analysis, it recurs annually without a renewal conversation".

### 3.7 Alerts, trust and acceptance (05 §2.8–§2.11)

- Eight alert types, including "strand lock imminent" (highest priority), "price change detected" with "your blast radius is $X/month", and a "substitution signal" when a provider's token counts drift from T&E's recount.
- Security story (business-visible): read-only scopes; T&E refuses inference keys ("If the customer pastes one, we detect the prefix, refuse, and delete it without storing"); tamper-evident audit log visible to the customer "from day one; it closes enterprise deals"; 5-year retention. Threat cited: **TeamPCP** compromised a CI pipeline, shipped backdoored LiteLLM, harvested keys across **~2,488** corporate domains and **~434,000** pipeline runs, **~153 GB** exfiltrated (untagged; 05 §2.9).
- **SOC 2:** Type I audit at **month 9**; Type II window months 9–15; report **by month 16** (untagged plan; 05 §2.9).
- **Acceptance for Register v1** includes: ≤30-minute connect flows; reconciliation within **0.5%** of the provider's own bill; ≥**95%** of spend attributed; **three paying design partners each with ≥ $500k of annual AI spend connected** (05 §2.10).
- **Languages / number formats:** every figure is tested to render identically under US English and Turkish locale ("The build machine is Turkish and the buyer is not") (05 §2.11). [Project notes: the app is built in English and Turkish.]
- **Number presentation rules that are also trust copy** (05 §2.11.1): unit always present; timestamp and timezone beside every published figure; **sample count beside every published price** ("*Based on 7 transactions from 4 counterparties.*" — illustrative); "**Never round in a way that flatters**"; zero / null / unmeasured visibly distinct. "*for a benchmark company the identity is how you set a price table.*"
- Dates are written `26 Aug 2026`; thousands comma, decimal period (05 §2.11.4).

### 3.8 Register timing and revenue (05 §7; 06-v2)

- First Register revenue **M4 ($723)**, **$12,865/month by M7** (untagged; 05 §7, citing 06). Register GA ≈ M7–9 (05 §7).
- Layer 0 revenue (Scenario A): Y1 **$129,834**; Y2 **$961,556**; Y3 **$3,269,313**; Y4 **$7,865,631** (06-v2 §5; values from the model, untagged; the model as a whole carries [EST] inputs). Layer 0 platform 48-month: **$10.90M** (A) vs **$5.67M** (B) (06-v2 §3).

---

## 4. T&E Desk (Layer 1) — plain words (05 §3; 05 §7)

**One sentence (05 §0.1):** internal tooling for "a reclamation brokerage that recovers stranded commitment value through provider restructuring, internal reallocation, and provider-consented reassignment between unrelated counterparties — the last of which is the only category that produces a print". Window **months 6–18** in 05, but "The Desk starts in week one and requires none — a brokered trade needs a phone, not a product" (05 §0.1). "Build it ugly and build it fast — this is the revenue that carries the company until Layer 2 exists." (05 §3)

**The plays** (05 §3 — the heading says "four plays" but the table lists six):

| Play | What happens | Typical cycle (untagged) |
|---|---|---|
| Internal reallocation | Move surplus across the customer's own business units | 2–4 weeks — "Zero legal risk … Start here every time." |
| Azure reservation exchange | Change region/term/deployment/payment on a PTU reservation | 4–8 weeks — watch the **1 Feb 2027** one-final-exchange cliff |
| Vertex GSU scope change | Change scope instead of cancelling | 6–10 weeks |
| OpenAI Guaranteed Capacity re-pointing | GC is **1–3 year, up to 1B tokens/min, not model-locked, portable** — "the only Savings-Plan-shaped instrument in existence" | 4–8 weeks — "The highest-value play and the one that most often works." |
| Contract renegotiation support | Overage rate, true-up rights, anniversary | 8–16 weeks — "Advisory, not intermediation." |
| Provider-consented reassignment | Where negotiated | — "Arrive as the party that raises their renewal rate … never as the party reselling their product." |

**Success fee** (05 §3): fee = rate × value recovered against a **baseline frozen and countersigned by the customer before engagement**; fee rate allowed between **5% and 25%** (schema bound, untagged); independent recompute before every invoice, >1% discrepancy blocks the invoice. "**T&E never touches the recovered value itself**, only bills a fee against it." Intra-group reallocation fee in later docs: **15% of documented value recovered** against a frozen Register baseline (20 §6, citing 07 §3.2; untagged there). Corpus fee band "**5–15%**" (20 §6, citing 01 L14).

**Timing:** Desk revenue months 8–9 (05 §7); 06-v2 says "Layer 1 from M7" (06-v2 §5). Layer 1 revenue (Scenario A): Y1 **$59,583**; Y2 **$468,547**; Y3 **$1,614,461**; Y4 **$3,834,465** (06-v2 §5). First provider path: Azure CSP indirect reseller — "**$1,000** trailing-12-month CSP revenue is the cheapest legitimate resale licence in existence" (untagged; 05 §7; 19 §3).

**Internal reallocation is not a print**: moving surplus inside one customer "is real Desk revenue and produces no arm's-length price, because there are not two parties" (04 §8.2).

---

## 5. The transfer rail — how a slice of a commitment moves (19)

### 5.1 The object: a "usage-right slice" (19 §2; founder decision D2, 7 Sep 2026)

A **slice** is a defined quantity of a seller's existing commitment — in the commitment's own unit (PTU-months, GSU-months, TPM for a window, GPU-hours, prepaid dollars) and with its constraints inherited (model lock, region, data class, expiry) — that **the provider provisions to the buyer's own account and bills to the buyer under the buyer's own agreement at the seller's committed rate, while reducing the seller's remaining obligation by the same amount.**

"**The contract does not move. The counterparty does not change. Nothing passes through T&E.**" (19 §2). Novation (moving the whole contract) is "held in reserve" — only if a provider asks.

**Three operations at the provider** make a slice real: (1) re-point provisioning to the buyer's tenant; (2) re-attribute billing to the buyer; (3) net the seller's obligation, in writing (19 §2).

**Money:** transfer price moves buyer → seller through **Stripe Connect** as the licensed party; T&E invoices its fee separately, "never as a spread and never on float"; no escrow; no holdback past 28 days (19 §2).

### 5.2 Prices can be negative (19 §2; 20 §5)

- Slice from a **prepaid** commitment: buyer pays seller for units already paid; seller recovers something from a total loss; provider cash-neutral, loses breakage.
- Slice from a **take-or-pay** commitment: provider invoices the buyer at the committed rate. "**If the committed rate is below market, the buyer pays the seller for the privilege. If the committed rate is above market … the seller pays the buyer to take the obligation.**"
- "**A venue that admits only positive prices cannot clear the inventory wave this company is built for.**" (20 §5) — the wave being "the 2027 Hopper inventory".
- "**Every closed slice, at whichever sign, is an arm's-length print**" and enters the index at the top rank (19 §2).

### 5.3 Per-instrument feasibility today (19 §2)

| Instrument | Today | Notes |
|---|---|---|
| Azure PTU reservation | Exchange & scope change exist; cross-customer needs provider action or the CSP book | 1 Feb 2027 cliff = "A dated demand wave" |
| OpenAI Guaranteed Capacity | Portable by design; needs Order Form amendment both sides | "If anything moves first, this." Weakest attestation (no read-only capacity API) |
| AWS Bedrock PT | None | **AWS banned third-party transfers June 2025**; "Do not propose a slice here in 2026" — data briefing only |
| Google Vertex GSU | Scope change via account team | GCP Service Specific Terms §14 "Resold Customers" is a published framework |
| Anthropic Priority Tier / minimums | None; BYOK carve-out written down | "Stage 0 only, for a long time" |
| Neoclouds (CoreWeave, Nebius, Lambda, Together, Crusoe) | Bilateral — everything is an amendment | "**96%** of CoreWeave's revenue is take-or-pay and it is sold out" (untagged). "**The first real consent conversation.**" |

### 5.4 Three depths of provider integration (19 §3; decision D1 — "target is native")

| Phase | Who performs the three operations | Provider changes | Timing | Exit criterion |
|---|---|---|---|---|
| **A — Consented reassignment, deal by deal** | Provider's account team by hand; T&E finds counterparty, prices, KYB, paperwork; provider countersigns a one-page consent per deal | No policy | "available today" | **Three closed slices with two different providers**, each with consent instrument and index-grade evidence pack |
| **B — Partner channel** | T&E (or a partner) inside a partner "book" (Azure CSP indirect reseller; Google Partner Advantage + §14) | No policy; applies partner programme | months 3–12 **[EST]** | A provider's commercial team cites T&E's data in its own case **and** one provider grants a **standing carve-out** for a class of transfers |
| **C — Native** | Provider, as a console/billing-API feature; T&E is the registry, KYB, matching, price, surveillance, print behind it | Transfers permitted through a designated party | months 12–24+ **[EST]** | First listed derivative settling against a T&E series containing native-transfer prints |

Analogy used: "Ticketmaster naming StubHub the official reseller … the AWS RI Marketplace with the cap removed and the administrator external" (19 §3 C). What T&E asks a provider to build in Phase C is minimal: an entitlement object, a re-attribution call, a read-only listing hook. **Never asked:** a resale licence for T&E, custody of keys/credits, exclusivity.

**Compete-and-capture** (19 §3 C): "A provider that reaches Phase C has also learned enough to build the closed version itself. **Assume it does.**" The defence: the cross-provider layer ("a customer long PTU and short Bedrock cannot be served by either provider's own venue") and the price a provider cannot publish of its own product.

### 5.5 What providers are offered — the ladder with ceilings (19 §4; decision D3)

| Rung | Offer | Ceiling / rule |
|---|---|---|
| 1 | Anonymised stranding curve for their own instrument | Aggregated ≥5 tenants; "**Always first.**" |
| 2 | Co-sell evidence — "*commitments we have measured renew larger; here are three*" | Only with customer consent, only against a control |
| 3 | Joint anti-grey-market posture (KYB, provenance, shared abuse feed) | Signals, never identities without consent |
| 4 | A named seat on the index oversight committee | One seat per provider; providers never a majority; cannot administer their own price |
| 5 | Share of the transfer fee on their instrument | **Phase C only**; capped at **[50%] of the transfer fee** on their instrument **[EST — FOUNDER INPUT]**; reference: AWS keeps **12%** of upfront on its own marketplace |
| ✗ | Exclusivity · custody · a discount % on their product · resale licence · price-floor/cap administration by the provider | **Never** |

Rule: "We never quote a discount percentage on a provider's product to that provider's commercial team. The slice price is a market outcome we publish; it is not a discount we grant." (19 §4)

### 5.6 Provider by provider (19 §5)

| # | Provider | Phase A by | Phase B by | Phase C plausible? |
|---|---|---|---|---|
| 1 | Microsoft / Azure (PTU) | Week 6–10 **[EST]** — one consented scope move, intra-group | Month 3–6 via CSP book | Yes — "the most plausible Phase C target" |
| 2 | Neoclouds (take-or-pay GPU) | Month 2–4 — "the first real arm's-length consent" | n/a | Yes, fastest |
| 3 | OpenAI (GC) | Month 6–12 | n/a | Yes |
| 4 | Google Cloud (Vertex GSU) | Month 6–12 | Month 9–15 | Possible |
| 5 | AWS (Bedrock PT) | Not in 2026 | No | Not while the June 2025 ban stands |
| 6 | Anthropic | Month 12+ | No | Not in this horizon |

OpenAI's Partner Network "launched **14 June 2026**" (untagged; 19 §3 B).

### 5.7 Pilots (19 §6)

- **Pilot 1 — intra-group (weeks 3–8):** one Turkish holding, two subsidiaries, one provider (Azure natural first). Proves the mechanics and paperwork; "It is Desk revenue and not a print."
- **Pilot 2 — two unrelated customers (weeks 6–12):** "**the first print**". "Take the smallest one that closes." T&E broker, never principal.
- **Pilot 3 — standing carve-out (months 6–12):** e.g. "*transfers of Instrument X between KYB'd T&E members, up to Y per quarter, with T&E's evidence pack as the consent record.*"
- **Ends a pilot immediately:** provider asks T&E to hold keys/credits; asks T&E to quote a discount; counterparty fails KYB; slice priced >60% below reference.

### 5.8 The provider's business case — formula with one unknown (19 §7)

ΔProvider = uplift (U × margin) + spillover recaptured + renewal change × lifetime value + fee share − breakage forgone − on-demand premium forgone − operating/fraud cost. "**The term that decides the sign is U, and U is the one number nobody has.**"

**Illustrative only — "never show this table to a provider with these numbers in it" [EST]:** a provider with **$100M** annual commitment revenue on one instrument, breakage **20% ($20M)**, uplift **15%** at **60%** contribution margin → **$9M** of uplift margin vs **$20M** breakage forgone: **negative**; at **35%** uplift roughly break-even (19 §7).

Pitch to a provider: "*here is B measured, here is how we measure U, here is how O stays small, and here is your seat at the table where the price is set.*" (19 §7)

**Evidence status — "state this in every room before anyone asks"** (19 §1): the uplift mechanism is documented in IPv4 (RIPE **+6.8M** addresses in 2025; LACNIC, which bans leasing, its steepest-ever outflow) and ticketing (MLB/StubHub **2007**). "**It has not been demonstrated for AI commitments.**" AWS RI Marketplace capped its secondary (**12%** take, **$50,000** lifetime seller cap) and banned third-party RI/Savings Plan transfers in **June 2025** — "evidence *against* the uplift, or evidence that RI transfers carried fraud". "**It is a hypothesis.**" Test: renewal delta vs a control group from customer one (07 §12 metric 11), which "cannot be backfilled".

### 5.9 Risks on the rail (19 §8) — summary

R1 provider says no repeatedly → other instruments; Register needs no consent; financial settlement needs no provider. R2 consent slower than commitment's remaining life → only work commitments with **≥120 days** remaining until cycle time is known. R3 compete-and-capture — expected. R4 **being read as a reseller** — trigger is any provider communication using "resale", "reseller" or "intermediation" about T&E. R5 1 Feb 2027 Azure cliff passes with no slice. R6 CSP book cannot legally move a reservation between customers. R7 the market drifts into a forward market. R8 provider builds a closed version alongside — "Fine. Theirs is single-provider; ours is not. Publish the price of both."

### 5.10 Twelve-month provider plan (19 §9) — milestones a deck may cite as *plan*, not fact

| Period | Planned "fact that defines done" |
|---|---|
| W2 · 7–11 Sep | Holding pilot named; warm paths mapped |
| W3 · 14–18 Sep | Counsel's written answer on the conditional-search question |
| W4 · 21–25 Sep | **Azure partner-development-manager meeting held**; pilot 1 consent requested in writing |
| W5–W6 · 28 Sep–9 Oct | Neocloud briefing with first stranding curve (≥3 tenants); pilot 1 consent received or refused; reaction to CME 5 Oct listing |
| **W7–W8 · 12–23 Oct** | **CFTC letter filed 13 Oct** ("describes measurement and price formation, **never the transfer venue**"); pilot 2 named; "**First print or a dated reason why not.**" |
| M3–M4 · Nov–Dec 2026 | Three closed slices across two providers → Phase A exit; CSP status **[EST]** |
| M5–M6 · Jan–Feb 2027 | Azure cliff 1 Feb; YC (M6) |
| M7–M9 · Mar–May 2027 | First standing carve-out requested |
| M10–M12 · Jun–Aug 2027 | Carve-out signed or refused; index oversight committee constituted with first provider seat |

Provider metric line: "*consent requests sent · consents received · days-to-consent (median) · closed slices · providers with a closed slice.*" (19 §9)

**None of my sources records whether any of these happened.** See §15.

---

## 6. The assignment market (Layer 2·1) — structure in plain words (20)

**One sentence (20 header):** "This is a **spot market in the assignment of specific, provider-consented usage-right slices** — each listing is one company's one commitment, non-fungible by construction, delivered by the provider itself, priced bilaterally at first and on a request-for-quote board later".

### 6.1 What kind of market (20 §1)

- "**It is a StubHub-shaped market, not a CME-shaped one.**" Take rate is percentage-of-value, not basis points; what compounds is the **prints**, which feed the index — "the only part of the company with a turnover multiplier".
- Physical **spot**: the entitlement is delivered at once into the buyer's own account (consumption can run over the term). **[VERIFY with counsel]** that this counts as "actual delivery" under *CFTC v. Monex*.
- **Delivered by the provider**, so nothing can be substituted → no grade surveillance, no probe fleet, no imbalance settlement, no guarantee on grade. "The assignment form costs a fraction of the standardised form and can be run by **two people with a spreadsheet, a ledger and counsel**."
- **Consent-gated**: "A market that lists first and asks later is the grey market with better fonts."
- **It is not:** credit resale, a forward market, a derivative, or a dealer market ("T&E never quotes as principal, never holds inventory, never takes a position").

### 6.2 The three axes (20 *Terminology*; decision D13, 14 Sep 2026)

| Axis | Values | Note |
|---|---|---|
| Provider integration depth | Phase **A** consented → **B** partner → **C** native | per provider (doc 19) |
| Price-formation mode | **Mode 1** desk-brokered → **Mode 2** RFQ board → **Mode 3** posted listings, then a book | per instrument; **reversible** |
| Market form | **2·1 assignment** (specific slice, provider-delivered) → **2·2 standardised** (`DGT`, third-party-delivered) | entered "deliberately, never by drift" |

"A sentence that says 'phase' without a letter, a mode number or a form name is ambiguous and should be rewritten." (20 Terminology) — a copy rule for decks.

### 6.3 A listing (20 §2; decision D4)

Each listing = one specific slice of one specific commitment, carrying provider, instrument, constraints (model lock, region, data class), unit and quantity, minimum lot, remaining term / expiry / last date a transfer can still be consented ("transfer by"), economic structure (prepaid or take-or-pay), the computed **price corridor** and whether it is open or empty, a signed ask (Mode 3 only; "may be negative"), consent status (standing / obtainable / unknown), attestation strength, seller KYB tier. "Two listings are never interchangeable." Nothing is free text. The seller's contracted rate is shown to qualified buyers only, under NDA.

**Never a listing:** promotional, startup, trial or grant credits; anything the seller cannot attest at the provider; any instrument whose provider has refused consent in writing for this class (20 §2).

**Finality:** "an executed slice is final — there is no reversal at the provider, so there is none here."

### 6.4 Lifecycle — intake to print (20 §3; decision D12)

intake → attested → KYB cleared → consent pre-check → listed → matched → consent requested → **consented** (buyer's funds collected here; 28-day payout clock starts) → **executed** (provider confirms all three operations in writing) → settled (transfer price paid buyer→seller via Stripe; T&E fee invoiced separately) → **printed** (evidence pack complete; enters the index reference table).

Clocks: attestation ≤5 business days **[EST]**; KYB ≤5 business days (untagged); execution ≤10 business days from consent **[EST]**; payout never later than 28 days after funds are collected (hard rule); print ≤2 business days (untagged).

Exits with money rules: rejected (nothing collected); withdrawn unmatched (free) / after match (seller pays buyer's documented costs **[EST: a flat fee]**); expired (full refund, no fee); provider refused (no fee); failed execution (buyer refunded in full; seller pays no fee; logged against the provider). "There is no exit from executed, settled or printed."

"The trend line on intake → printed across deals is the only answer to *'isn't this consulting?'* that is a measurement rather than an argument." (20 §3)

### 6.5 Price formation — three modes, three triggers (20 §4; decision D5)

| Mode | How | Trigger to enter |
|---|---|---|
| **1 · Desk-brokered** | Desk holds a seller list and a buyer list, introduces them inside the corridor by phone/email; writes the agreed price into the slice schedule. Does not recommend a price; shows both sides the corridor. | From week 1 |
| **2 · RFQ board** | Buyer posts a request; sellers with matching attested slices quote a signed price binding **48 hours [EST]**; buyer accepts one or none; unfilled quotes kept as index inputs | **≥10 attested listings on one instrument AND ≥5 KYB'd buyers active on it [EST]** |
| **3 · Posted listings, then a book** | Sellers post signed asks; buyers bid or lift; still a book of specific assignments | Per instrument-region pair: **≥20 active sellers, ≥50 RFQs per week, median quote dispersion <5%** (same thresholds as 05 §4.5's order-book gate) |

"The first prints are made by phone. An order book is not built until it is cheaper than a phone call." (20 §0 D5). Why RFQ before posted asks: "the buy side is the scarce side". Modes can go backwards if volume falls below the trigger for a quarter.

### 6.6 The pricing corridor — a price range before any price exists (20 §5; decision D10)

- **Buyer's ceiling** = what the buyer would pay at list for equivalent units, minus what the provider will bill them, minus any buyer fee.
- **Seller's floor** = T&E's seller fee + the seller's best alternative (zero if prepaid — forfeiture costs nothing more; for take-or-pay, minus the cheaper of fulfilling or paying to exit — IAS 37.68's "least net cost of exiting").
- **Empty corridor** (floor above ceiling): the listing is **refused with a reason**, and the gap is shown — "not cleared at the seller's expense". v0.1 had the floor inverted; fixed 14 Sep (D10).

Worked example (20 §5) — one unit, seller fee 10% of committed rate, no buyer fee (illustrative numbers, untagged):

| | Structure | List | Committed | Exit cost | Ceiling | Floor | Corridor |
|---|---|---|---|---|---|---|---|
| A | prepaid | 10.00 | 8.00 | — | 10.00 | 0.80 | open — buyer pays seller 0.80 to 10.00 |
| B | take-or-pay, below list, no exit | 10.00 | 8.00 | 8.00 | 2.00 | −7.20 | open — from seller paying 7.20 to buyer paying 2.00 |
| C | take-or-pay, onerous, no exit | 6.00 | 8.00 | 8.00 | −2.00 | −7.20 | open — **seller pays buyer** 2.00 to 7.20 |
| D | take-or-pay, onerous, cheap exit | 6.00 | 8.00 | 1.00 | −2.00 | −0.20 | **empty** (gap 1.80) — seller should pay the termination fee |

Display: to the buyer, **effective all-in $/unit**; to the seller, **net recovery** (negative when the seller pays). Every corridor publishes its reference basis.

Limits: stolen-inventory floor (>60% below reference → refused); outlier hold — a cleared price outside **±[30%] [EST]** of the last unflagged print is held for administrator review (still settles).

### 6.7 Fees — "a schedule, not a negotiation" (20 §6; decision D6)

Base = **face value of the slice at the committed rate** (units × committed rate), not the transfer price — because it works for negative prices, the provider can verify it, and it does not fall to zero when the desk worked hardest. AWS's 12%-of-upfront logic cited.

| Mode | Seller pays | Buyer pays | Provider share |
|---|---|---|---|
| 1 · Desk | **[10%]** of face value, success-only | 0 | 0 |
| 2 · RFQ | **[8%]** | 0 | 0 |
| 3 · Posted / book | **[8%]** | **[2%]**, only with a buyer-facing benefit (execution guarantee, faster consent) | 0 |
| Native (Phase C), any mode | as above | as above | **≤ [50%] of the seller fee** on that provider's instrument |
| Intra-group reallocation | Desk fee — 15% of documented value recovered vs frozen baseline (not a print) | — | — |

All bracketed rates **[EST — FOUNDER INPUT]**; corpus band **5–15%**. First three prints may be fee-waived **[FOUNDER INPUT]** (logged either way). Fees invoiced separately, never netted from the price, never a spread; to Turkish residents from the Turkish entity, invoiced in **TRY**. "The fee is never discounted to win a listing."

### 6.8 Participants and admission (20 §7)

- **Seller:** holder of an attested, unconsumed commitment; KYB tier T2 (owners ≥25%, sanctions/PEP, bank account in own name/jurisdiction) + delegated read-only attestation + signed acknowledgement of finality.
- **Buyer:** entity with its own provider account on that instrument; KYB T1 + verified account ownership + payment verification; **mirror ban on reselling** ("a buyer that resells is delisted").
- **Provider consent authority:** named people per provider/instrument; consent from an unlisted name "is treated as verbal comfort — i.e., as nothing".
- **Index administrator:** separately governed entity.
- **Payments:** Stripe Connect; alternative tested by M6.
- **Turkish FX rule:** a transfer price between two Turkish-resident entities **must be in TRY**; cross-border clears in USD. **[VERIFY]** exception for a USD-denominated underlying.

### 6.9 Trust and fraud — the reduced surface (20 §8)

Because the provider delivers, model-substitution fraud disappears. Remaining threats and controls: seller does not own what it lists (attestation re-polled at listing, match and consent; "Possession of an API key is anti-evidence"); forged consent (authority register + provider's execution confirmation as second factor); double listing; buyer is a relay (mirror ban, buyer concentration cap **[EST: 20% of quarterly transferred units]**); payment fraud (ACH/wire first; card buyers capped **[EST: $25k/month until 90 clean days]**); wash/collusive prints (index thresholds + owner-overlap check); provider fails to execute (full refund); **disintermediation** — "Arbinet died of this"; answer is structural: "the consent template, the evidence pack, the KYB and the print exist only through us".

### 6.10 The print and what is published (20 §9)

- **Evidence pack:** both signed slice schedules, provider consent instrument, provider execution confirmation, settled price (signed), currency/FX, units/instrument/constraints/term bucket, corridor at match, hours-to-close, owner-overlap check, broker-not-principal attestation.
- **Nothing about a single print is published** ("one print identifies the seller"). Prints are published only as **series points** once the five-print thresholds are met for an (instrument, region, data class, tenor bucket) series — value as effective all-in $/unit, contributor count, rank composition, methodology version. **Party names, contracted rates and individual prices are never published.**
- Conflict named: "The desk's own hunger for prints is a conflict" → separate administrator from month one, desk staff barred from trading.

### 6.11 Legal perimeter and "the tripwire" (20 §10)

Properties by construction: nothing passes through T&E; consent before anything moves; spot delivery **[VERIFY]**; no leverage/margin/deferred payment, 28-day limit as a database rule; non-fungible by construction; **no cash-settled instrument** (financial leg only "with or as a DCM, never from the Turkish entity" — a cash-settled claim on a compute price is a derivative, "*türev araç*"); TRY for TR↔TR; money held by the licensed party; no tokens/DLT (Turkish Law 7518, MiCA); no price-appreciation language.

**The tripwire:** the market becomes a forward market when three things are true at once — listings interchangeable, transfers dated forward, a public price series. "**That day is chosen, with counsel, as the entry into `04` — it is never arrived at by drift.**" Trigger that forces the conversation: "**any request to list a slice for delivery at a future date.** The answer today is no."

### 6.12 Metrics (20 §11)

Friday sheet line: "**listings attested · matched · consented · executed · printed.**" Monthly: days-to-consent, fill rate (base model assumes **28.7% at M28**; "this market starts far below it"), time-to-fill, buy/sell ratio (model "hard-codes **3.1×** and has no funnel"), corridor position, quote dispersion, prints per series per window, hours-to-close and cost-to-onboard trend, members-vs-volume ("The Arbinet tell").

### 6.13 Moving to the standardised form (20 §12)

Only when **all** hold for an instrument-region pair: Mode 3 thresholds held two consecutive quarters; standing carve-out at ≥2 providers or provider-originated supply; ≥**30%** of executed units between repeat counterparties **[EST]**; counsel sign-off; the index series has published unflagged for a quarter. Earliest on the model's dates: **M31** (06-v2 D14).

---

## 7. The standardised venue (Layer 2·2, "T&E Clear", the `DGT` contract) (04; 05 §4)

*Status: designed, not built; GA modelled M31 (06-v2). The master brief should present it as the later form, not the current product.*

### 7.1 The unit — one lot (04 §2)

> "**One lot = 10,000 dTPM of G-grade sustained throughput, delivered ratably across window W, under data class D, at region R.**"

"The design is deliberately unoriginal": WTI's quality band, Henry Hub's energy denominator and ratable flow, Nord Pool's time-and-place, PJM's availability-not-output (04 §2). The buyer buys a **rate they may draw any time in the window**; unused capacity is neither refunded nor carried forward; failure is measured against availability, not the buyer's traffic.

### 7.2 dTok — the normalised token (04 §2.1; 05 §2.3.2)

**Plain words:** a dTok is one "normalised token" that counts delivered *work*, not raw token volume — the way natural gas trades in energy (MMBtu), not cubic feet. **dTPM** = dToks per minute. Prices are quoted in **USD per million dTok ($/M dTok)**; the Turkish book in **TRY per million dTok**. "There is exactly one unit of account in this venue" — Register reports in it too (05 §2.3), methodology version `dtok-v1`.

| Metered component | Counts as (dTok) | Source |
|---|---|---|
| Uncached input token (recounted in the `o200k_base` reference tokenizer) | **1.00** | Artificial Analysis convention |
| Cache read | **0.10** | Anthropic and OpenAI price cache reads at 0.1× |
| Cache write, 5-minute | **1.25** | published write premium |
| Cache write, 1-hour | **2.00** | Anthropic 1h premium |
| Visible output token | **R_out**, frozen at listing: **5.0 (G1, G2), 4.0 (G3), 3.0 (G4)** | observed output/input ratio "4–8× in 2026" |
| Reasoning token | R_out, counted only up to **ρ = 4.0 × visible output** | anti-gaming cap |
| Any request with context > 200,000 tokens | **×2.00** on input components | OpenAI long-context = 2× |
| Batch / async | **×0.50** | 50% batch discount at OpenAI, Anthropic, Gemini |
| Tool-definition overhead | **1.00** as uncached input | Anthropic publishes 286–406 tok (Opus 5) to 6,600 tok (Browser Use) |

(All untagged; 04 §2.1; reproduced in 05 §2.3.2.)

Two protective rules: the **reasoning cap** ("a seller who inflates reasoning effort burns their own capacity, not the buyer's balance") and the **reference-tokenizer delta** (every request counted twice; drift is a fraud signal "and it costs nothing to compute"). **Mix band:** output-derived dTok ≤ **35%** of the buyer's draw per interval. Task-based units ("one completed agentic task") rejected for 2026.

Register adds a diagnostic **cache efficiency ratio** (dTok with cache reads at full weight ÷ canonical dTok) — "the single most actionable number the platform produces for an engineering team" (05 §2.3.2).

### 7.3 Grades — capability bands, like crude-oil quality bands (04 §2.2)

**Plain words:** instead of "tokens of GPT-X", the contract delivers *any* endpoint that meets a published quality-and-speed envelope — like crude oil delivered from any field meeting sulphur and gravity specs. "When a model retires, the grade does not." Floors reference an outside index (the **Artificial Analysis Intelligence Index**, pinned at **v4.1.1** at listing) plus a private held-out test suite (**dCI-HO**, ≥400 items, refreshed quarterly with ≥25% turnover) used only as a contamination veto.

| | **G1 Frontier** | **G2 Workhorse** | **G3 Efficient** | **G4 Utility** |
|---|---|---|---|---|
| Capability floor (dCI) | ≥ 55 | ≥ 42 | ≥ 28 | ≥ 15 |
| Endpoint Accuracy Index floor | ≥ 98% | ≥ 97% | ≥ 96% | ≥ 95% |
| Tool-call JSON validity / schema | ≥ 99.0% / ≥ 97% | ≥ 98.5% / ≥ 95% | ≥ 97.0% / ≥ 92% | ≥ 95.0% / n/a |
| Output speed p50 (tok/s) | ≥ 40 | ≥ 60 | ≥ 150 | ≥ 400 |
| TTFT p95 | ≤ 2.00 s | ≤ 1.20 s | ≤ 0.60 s | ≤ 0.35 s |
| Min context at par | 200k | 128k | 64k | 32k |
| Availability (30d) | ≥ 99.5% | ≥ 99.5% | ≥ 99.0% | ≥ 99.0% |
| Identity checks | KBF daily + MET weekly | KBF daily | KBF weekly | MET weekly |
| Track | Surveilled | Surveilled or Attested | Attested preferred | Attested |

(Untagged; 04 §2.2.) Higher grades deliberately have **lower** speed floors ("Frontier reasoning models are slower"). Endpoint Accuracy Index observed range on one model across providers: **70% (Cloudflare) to 101% (Amazon Bedrock)** (untagged; 04 §2.2).

- **Grade is "a state, not a certificate"**: re-measured every 5 minutes (speed/latency), daily/weekly (identity), weekly + ~2 unannounced/week (capability), quarterly committee review.
- **Floors frozen per series**, re-based quarterly, published 90 days ahead; series code is in the ticker (`G2-2027Q1` ≠ `G2-2026Q4`); cross-series spreads make "price per unit of capability falls forever" a tradeable curve.
- **Population rule (a grade is only a commodity if enough independent things fit):** ≥**3** independent model families, ≥**5** unaffiliated sellers, no seller >**40%** — rolling 30 days. Failure 20 business days → grade "unrepresentative"; 60 days → open contracts cash-settled.
- "**This rule is why G1 does not launch.**" Enterprise LLM API share **Anthropic 40%, OpenAI 27%, Google 21% — ~88% across three vendors** (untagged; 04 §2.2).
- Benchmark-administration stack: UK AI Safety Institute's **Inspect** via Groq's **OpenBench** — "the stack OpenRouter already uses in production for Exacto" (04 §2.2).

### 7.4 Windows, data classes, regions (04 §2.3–§2.5)

- **Windows:** H (hour, reference only), **D (day — listed, G2/G3)**, W (week, not at launch), **M (month — listed, G2/G3/G4)**, Q (quarter, not at launch). SF Compute: 1-week contracts sometimes price **above** both 1-day and 1-month; "*compute is perishable, like dairy*" (Evan Conrad). Rule: never build a curve point by interpolation.
- **Data classes** — "the axis the grey market cannot compete on": **D0 Open**; **D1 No-Train**; **D2 ZDR** (zero retention, SOC 2 Type II, Article 28 DPA, provider named sub-processor); **D3 ZDR + Resident + Certified** (named region enforced, SOC 2 Type II + ISO 27001, audit rights). D3 premium ~**10%** from providers' own rate cards (Anthropic **1.1×** for US-only inference; OpenAI **+10%** regional) (untagged). Line: "**You will never beat a fraud relay on price; you can sell a good it cannot manufacture.**" Named honestly: data class is "simultaneously the best moat and the worst supply constraint".
- **Regions:** hubs **USE** (US East), **EUW** (EU West, EEA + CH); **TRC (Türkiye)** — a segregated TRY book because TR↔TR contracts must be in TRY; nodes (USW, UKS, APS, JPE, INW, AUE, CAC, KRS, UAE) are basis-only. A single global delivery point is rejected: "Delivery point is a contract term because for half the buyers it is the reason they are buying."

### 7.5 The contract card (04 §3) — business-visible terms

Ticker example `DGT.G2.EUW.D2.M.2026Q4`; lot 10,000 dTPM; minimum order 1 lot (M, Q) / 5 (W) / 10 (D); tick **$0.005/M dTok** (G1–G2), **$0.001** (G3–G4); tick value of an M-window G2 lot **$2.16**; one M-window G2 lot "only ~**$1.3k** of notional"; 24×5 trading; physical (default) or financial settlement; delivery under the buyer's own provider agreement (BYOK); failure → automatic imbalance settlement, "**No arbitration, no cure period, no notice requirement**"; seller collateral **10%** of open sell-side notional, **minimum $5,000** (effective minimum ~**$50,000** open notional); position accountability **25%**; spot-window limit **20%** of deliverable supply; **leverage/margin/financing prohibited by rule**. All untagged.

A second instrument, the **T&E Index Swap (`DIS`)**, is cash-settled against the index average — eligible counterparties only (04 §3). 20 §10 later says no cash-settled instrument is offered except "with or as a DCM".

### 7.6 Settlement and verification (04 §4–§5; 05 §4.2–§4.3)

- **Physical:** "T&E never holds a credit, never transfers a key, never appears in the token payment chain." Anthropic's own text permits BYOK where "*the resulting usage is billed to the key owner under their agreement*" — "**The discriminator is the billing relationship, not the architecture.**" Money moves buyer→seller on execution via **Stripe Connect (NMLS #1280479)**; T&E's fee is a platform fee; "T&E is never merchant of record for tokens".
- **Financial:** settles against the **arithmetic average** of the index over the window (Forward Freight Agreement convention) — "**Averaging is the anti-manipulation device.**"
- **Verification is the product:** "**Verification is not a trust feature bolted onto a marketplace. It is the marketplace.**" (04 §5). Lesson from **Arbinet** (quality-rated voice minutes: **320** members, **8bn** minutes, **$34.0M** fee revenue in 2003) vs bandwidth on the same hubs: **fourteen** trial members (untagged).
- Identity methods: **KBF** (~**$22** enrolment, **$0.39** to audit all 16 tested models; flagged all **155** economically relevant substitutions at p<0.05, zero false positives; detects 5–10% partial rerouting); **LLMmap** (as few as **8** interactions, >**95%** accuracy across **42** versions); **Model Equality Testing** (median **77.4%** power; found **11 of 31** endpoints, **35%**, serving altered distributions); agreement between methods **74.1%, κ = 0.512** → sanctions need **two independent methods** (all untagged; 04 §5.1).
- Two tracks, permanently: **Attested** (open weights; hardware enclave proof — overhead **6.85%** on Llama-3.1-8B, **4.58%** Phi-3-14B, **−0.13%** Llama-3.1-70B; TTFT **+18–19%** on small models) and **Surveilled** (closed frontier models; statistical; sanctions are delisting, "never 'proof'"). Reason: closed labs do not publish weight digests (04 §5.4).
- Things that do **not** work and will not be built: embedding classifiers (~50%), asking the model who it is, naive benchmarking, log-prob comparison, fraud proofs (up to **9%** accuracy variance from hardware alone), zkML per request (13B proof in <15 minutes), watermarking (04 §5.1, §5.4).
- **Public rating 0–100** = 40% identity + 25% availability + 20% performance + 15% grade accuracy; any anomalous identity verdict in 7 days caps the rating at 60 (05 §4.2). Sanction ladder: watched → warned → deranked → suspended → delisted, all published. Matching is **"quality-then-price, never price alone"** (05 §4.1).
- **Surveillance cost** per seller-endpoint per day: G1 **$1.043**, G2 **$0.606**, G3 **$0.390**, G4 **$0.791**; worst case with forensics **$1.71**; hard cap **$8/day** and ≤**0.5%** of the seller's 7-day notional; financial-model line **$2.134/day**, **$911k** over 48 months (untagged; MET sweep **~$3.06 [EST]**) (05 §4.2).

### 7.7 Imbalance settlement — "a published price, not a lawsuit" (04 §6)

"**failure to deliver has an automatic financial consequence at a published imbalance price, rather than a lawsuit**" (Nord Pool design). Penalty = replacement cost (spot above contract) + an adder of max(**15%** of spot, **$0.25/M dTok**) — "without an adder, a seller facing collapsed spot defaults for free". Grade failure settles at the grade differential + adder; data-class failure at the class differential + **immediate suspension**. Flow: 5-minute computation → hourly statement → daily netting → one settlement instruction. 85% collateral utilisation auto-suspends new selling. Bandwidth precedent: RateXchange "**as many as nine out of ten transactions failed**", 60–90-day fulfilment (untagged).

### 7.8 T&E Delivery Assurance — the venue guarantee (04 §7)

- Buyer receives the imbalance amount **within 2 business days** "whether or not the seller pays"; full refund + adder if two methods find a substituted model.
- Not covered: buyer's own 429s, buyer traffic outside mix band/reasoning cap, consented region substitution, provider force majeure (replacement cost, no adder).
- **Caps:** 100% of notional per contract; **the lesser of $250,000 or 15% of the published Fund balance, per buyer per month**; the Fund in aggregate.
- **Funded by** **40 bps** of notional on **both** sides of every trade (06-v2 calls it the "80 bps guarantee levy"), seller collateral, and a third-party credit facility. Credit re-tested every **four hours** ("Clear Watch", after Arbinet's "CreditWatch").
- **Disclosure rule:** until the Fund exceeds **$2,000,000**, publish the balance and per-buyer cap prominently and **never market the guarantee as "uncapped, unlimited, or 'full' cover"**. Fund timing figures (Fund **$174,944 at M28**; $250k limb binds above ~**$1.67M** around **M41**; $2M around **M42**) were computed on the old **M19** venue launch → **stale under 06-v2's M31** (see §14).
- Precedents: StubHub FanProtect (~**25%** combined take); Arbinet paid sellers before collecting, **~88%** of trading revenue credit-covered, GMAC/SVB at **43%** (untagged).
- Copy: "It sells enforceable recourse, auditable provenance and legal defensibility — three goods that require an identity, a balance sheet and a jurisdiction." (04 §7)

### 7.9 Microstructure (04 §9; 05 §4.5)

"**Liquidity is a consequence rather than a cause of contract success**" (Corkish, Holland & Vila, Bank of England WP 70, 1997). **64%** of financial futures launched 1975–1982 failed; **16 of 25** gone by 1985 (untagged). Sequence for the venue (04 §9.1): **RFQ** with mandatory print within 15 minutes (months 12–24) → **daily call auction** (months 18–36; gate closure 14:00 UTC, results 14:15) → **continuous order book** per qualifying point (months 30+). Order book is "theatre" below 20 sellers / 50 RFQs a week / <5% dispersion (05 §4.5). Precedents: RateXchange **$91,223** revenue in 2000 with a matching engine; Enron bandwidth ~**1.2** trades per business day; Nord Pool day-ahead on **1,150 TWh**; EPİAŞ balancing 2006 → day-ahead 2009/2011 → intraday 2015 → futures 2021 — "**Physical spot first, derivatives six years later, never the reverse.**"

Anti-manipulation unique to this asset: **grade manipulation** (degrading quality during an assessment window) — "No other venue in this market can run this test" (04 §9.3).

### 7.10 Self-scoring against ten gates (04 §10)

Aggregate **13 of 18** (gate 7 excluded until demonstrated). Fungibility 2; delivery inside tenor 2; two-sided hedging demand 2 (not proven in size); **deliverable supply 1** (legally transferable float **$0.5–1.5B**, untagged; improves "from 2027 as Rubin strands contracted Hopper fleets"); competitive cash market 1 (G3/G4: 2; **G1: 0**); transaction-anchored price 1→2 ("an assessment, not a transaction index"); **better than the cross-hedge: UNSCORED** ("must be demonstrated empirically before this gate is claimed"); speculator economics 1; seller-side incentives 1 ("**no provider has said yes**"); institutional readiness 2 (no benchmark-administrator authorisation anywhere; EU BMR path unbudgeted).

**Three falsifiers to watch quarterly:** the mix band or reasoning cap proves gameable; α = 0.15 is wrong; "**The 2027 stranding is renegotiated rather than stranded**" — then the venue must be re-underwritten "as a services business with an index attached".

Hedging-demand evidence cited (04 §10 gate 3, untagged): "Sonnet 5 +50% on 1 Sept, DeepSeek guided to 2–3×, H100 1-year +56% in five months, CoreWeave +25%."

---

## 8. The T&E Index and the five-print threshold

### 8.1 Plain words

The index is a set of reference prices for AI compute, built **only from real deals** (not from providers' posted list prices), published under international benchmark rules (IOSCO Principles), by an entity kept separate from the trading business. It is a **family**, one series per exposure people actually carry — never one composite "AI compute index" to settle against: "**A single 'AI compute index' will fail exactly as a composite freight index failed.**" (04 §8.1; BIFFEX delisted ~2002 while route-specific freight agreements reached **2,524,271** lots in 2021, untagged).

- Series key in 04: `TE.<Grade>.<Region>.<DataClass>.<Window>`; launch family of **nine points** (G2/G3 × USE/EUW × D2 × M; G4 × USE × D2 × M; G2/G3 × USE × D2 × D; G3 × TRC × D2 × M; G2 × USE × D3 × M). Everything else is an "assessed differential", labelled an assessment.
- Series key in 20 (for assignment prints): `(instrument, region, data class, tenor bucket)`, value as **effective all-in $/unit** (20 §9). See §14 — two keyings.
- Each daily print explains itself: **Pricing / Mix / Composition** decomposition (borrowed from Silicon Data) (04 §8.5). A point may be revised **once, within 48 hours**, for a data error; never after a contract settled on it.
- Commentary-only headline composite allowed, "explicitly **not settleable**" (05 §5).
- Revenue model: "Monetise the data and the licensing, not the flow — the Baltic Exchange model" (05 §5). Free tier for the day's headline; licensed feed for history, ticks, redistribution (05 §5).

### 8.2 Where prices come from — the input ranking (04 §8.2)

| Rank | Input | Weight |
|---|---|---|
| 1a | Concluded arm's-length trades on the T&E venue | full |
| **1b** | **Concluded arm's-length deals brokered by the T&E Desk** — provider-consented, both sides countersigned | **full** |
| 2 | Off-venue trades confirmed by both sides | 0.75, capped |
| 3 | Related-market trades (adjacent grade/region/class) | 0.5, flagged |
| 4 | Firm bids/offers at the close | 0.25 (mid), flagged |
| 5 | Expert judgment under published rules | flagged, minuted |

"**Rank 1b is the bootstrap, and it is the reason this index can exist before the venue does.**" Conditions: T&E must be **broker, never principal**, or the print is excluded; internal reallocations are not prints. Register usage telemetry is a **volume weight only, never a price input** (the "SDLLMTK error"). 20 §13 redefines rank 1b as "**an executed slice with a complete evidence pack**".

### 8.3 The five-print threshold (04 §8.3) — exact rule

An index point is published **unflagged** only if its window contains **≥ 5 arm's-length transactions from ≥ 3 unrelated counterparty pairs**, with **no single contributor > 30%** of volume and **no single pair > 40%**. "Five is a floor, not a target." Below threshold: published **flagged** with rank and reason. **Three consecutive flagged days suspend** the point; **twenty business days suspended de-lists** it (contracts cash-settle at the last unflagged print). (All untagged; 04 §8.3; restated 20 §8 A6.)

**How it is reached — "the Desk is"** (04 §8.3): five closed brokered deals across three distinct pairings; "needs no order book, no matching engine, no financial settlement and no provider policy change — it needs provider consent **one deal at a time**". Two consequences: "**deal selection is index selection**" (five deals with the same two parties fail the pair test) and "**the pipeline is the index roadmap**".

**Labelling rule:** "**at launch the T&E Index is an assessment, and must be labelled one.** Calling a five-print assessment a transaction index is how a benchmark loses its authorisation" (04 §8.3). Rule 6 of number presentation repeats: below threshold "the figure is labelled an assessment, not an index" (05 §2.11.1).

Related aggregation floor for Register-based panels: no aggregate published with fewer than **5** contributing tenants; no tenant >**30%** (05 §6). Provider concentration cap **30%** in the index (05 §5, per the SIT proposal).

### 8.4 Governance — the separation of venue and benchmark (04 §8.4, §8.4.1)

- Baltic Exchange model: panel of ~**42** shipbrokers who trade the physical market but not the derivative; administrator separate; revenue from data and licensing; survived "**280 years**" (untagged).
- **T&E Benchmark Administration** — a separate legal entity "in place from the first publication"; own accounts, staff, systems, independent chair.
- Oversight committee with real challenge: ≥1 member with no economic interest in venue volume; documented right to **reject a methodology change**.
- Tested information barriers; written **employee-trading prohibition** (signed on joining, reaffirmed annually); information-sharing agreement with any listing venue.
- "**T&E does not trade on its own venue.** No principal positions, no market-making, no buybacks, no yield."
- Methodology changes: oversight approval + **60-day public consultation** for material changes (05 §5). Five-year audit trail; annual independent audit.
- Build-by date: "**before Layer 3 publishes anything — not when a regulator asks.**" Month-one governance artefacts GOV1–GOV4 (05 §7).
- "The strong version": put the index into a structure T&E does not wholly control — "market infrastructure is the thing nobody can route around" (04 §8.4.1).
- Regulatory context (04 §9.3): CME announced **Silicon Data H100 and B200 Rental Index Futures** to list on NYMEX on **5 October 2026**, "pending regulatory review" — once any listed future settles near T&E's index, manipulation rules bite. CFTC withdrew its actual-delivery guidance on **10 December 2025**; *CFTC v. Monex* governs. CFTC criticised posted-rate indices (91 FR 54259).

### 8.5 Index revenue (06-v2 §5)

Layer 3 Index revenue (Scenario A): Y1 —; Y2 —; Y3 **$719,025**; Y4 **$4,344,493**.

---

## 9. Financial figures in this slice (06-v2, v2.1, 14 Sep 2026)

*All model outputs; inputs carry [EST]/[FOUNDER INPUT] tags as noted. The file itself warns: "A full rebuild on a per-tranche cohort basis … is still owed before the Series A, and it should be expected to come out below these figures."*

### 9.1 Two forms of Layer 2 (06-v2 §1)

| Form | Revenue mechanic | Starts | Gross margin at scale |
|---|---|---|---|
| 2·1 Assignment market | Fee on face value — seller 10% (Mode 1), 8% (Modes 2–3), buyer 2% from Mode 3; first three waived [FOUNDER INPUT] | **M2** | **~95%** on direct costs |
| 2·2 Standardised venue | Take on cleared notional (base **9.2% → 8.2%**) less the **80 bps** levy; membership | **M31** default (base: M19; v2.0: M25) | **71%** |

### 9.2 2·1 drivers [EST] (06-v2 §2)

Productivity **0.3 → 1.5 slices per desk FTE per month**; face value per slice **$200k → $500k** ("the largest single unknown in 2·1. Ten slices replace it."); repeat participants **10% → 40%**; provider fee share **50%** on native instruments from **M24**, native share ramping to **60%** over twelve months; counsel's templates **$15k in M3**.

### 9.3 2·1 results, Scenario A (06-v2 §2)

| | Y1 | Y2 | Y3 | Y4 | 48-mo | M48 run-rate |
|---|---|---|---|---|---|---|
| Slices executed | 8.3 | 26.3 | 68.7 | 130 | **233** | 13.5 / month |
| Executed face value | $2.06M | $8.42M | $27.0M | $60.7M | **$98.2M** | $81.0M |
| 2·1 revenue | $146k | $673k | $2.70M | $6.07M | **$9.59M** | $8.10M |
| Provider fee share (opex) | — | $2k | $451k | $1.46M | $1.91M | — |

Cumulative slices **8 by M12, 35 by M24, 103 by M36**. 2·1 revenue is **zero until M8** (first three waived; waiver costs **$59k** on 2.6 slices). Y4 face value ~$61M = **4–12%** of the legally-transferable pool ($0.5–1.5B).

### 9.4 Company base case — Scenario A (06-v2 §5)

| | Y1 | Y2 | Y3 | Y4 |
|---|---|---|---|---|
| Layer 0 Register | 129,834 | 961,556 | 3,269,313 | 7,865,631 |
| Layer 1 Desk | 59,583 | 468,547 | 1,614,461 | 3,834,465 |
| Layer 2·1 Assignment | 146,451 | 673,323 | 2,702,678 | 6,071,328 |
| Layer 2·2 Venue (net of levy) | — | — | 93,380 | 2,075,464 |
| Layer 3 Index | — | — | 719,025 | 4,344,493 |
| **Total revenue (USD)** | **335,868** | **2,103,426** | **8,398,857** | **24,191,381** |
| Gross margin | 67.5% | 73.5% | 80.4% | 83.4% |
| **EBITDA (USD)** | **(592,051)** | **(1,824,997)** | **(871,799)** | **7,433,722** |

48-month revenue **$35.03M**; cumulative EBITDA **+$4.14M**; first EBITDA-positive month **M33** (marginally: +$1k, then +$8k M34, +$107k M35); peak monthly burn **$227k (M19)**; minimum unrestricted cash **$125k (M5)**; M48 run-rate **$35.4M**.

Versus the 26 Aug base: 48-month revenue $35.03M vs **$37.72M**; cumulative EBITDA +$4.14M vs **+$5.96M**; EBITDA-positive M33 vs **M34**; peak burn $227k vs **$307k (M25)**; run-rate $35.4M vs **$43.5M**. Venue contributes **$2.2M** in-window (vs $5.8M in v2.0, "$9M-plus" in base).

Waypoints (A): monthly revenue M12 **$89k**, M18 **$157k**, M24 **$307k**, M30 **$609k**, M36 **$1.14M**, M48 **$2.95M**; monthly EBITDA M36 **+$94k**, M48 **+$1.27M**; unrestricted cash M12 **$6.81M**, M18 $6.01M, M24 $4.98M, M30 $18.0M, M36 $18.1M, M48 $24.7M.

### 9.5 Scenario B and the uplift hypothesis (06-v2 §3–§4)

- **Scenario B** (cheap measurement: platform fee ×0.40, customers ×1.30, slices ×1.20 [EST]): 48-mo revenue **$33.94M**, EBITDA **+$2.07M**, EBITDA-positive **M35**, peak burn $247k (M25). Break-even customer multiplier **~1.5×** (scan-to-paid **~37%** vs base **24.5%**). **Decision rule: "Run A."** Switch to B only if first thirty scans convert ≥37%, or a provider makes attested inventory the thing that closes Phase C. "**do not present B as the financially better path, because on these inputs it is not.**"
- **U (commitment uplift)** — not in base (decision D9): U = 15% → 48-mo revenue $36.39M, EBITDA +$5.18M; U = 35% → $38.20M, +$6.56M. "*U* is not the company's engine; slice volume and Layer 0 conversion are." Moves into base only when renewal delta reads on ≥10 renewals.
- **Slice-productivity sensitivity:** at 0.5× → 2·1 revenue **$4.8M**, cumulative EBITDA **+$0.5M**, EBITDA-positive **M37**; at 2.0× → **$19.3M**, **+$11.4M**, EBITDA-positive **M28**. "This driver is the model's expression of doc 19's whole thesis."

### 9.6 Funding gates with the rail (06-v2 §6)

| Round | Gate added by the rail | Model (A) |
|---|---|---|
| **YC, M6** | **One closed slice with a complete evidence pack** | ~2 cumulative by M6 (1.8; fee-waived) |
| **Seed, M12** | ≥5 executed slices, ≥2 providers consenting, days-to-consent measured (base gate also: ≥10 customers; ≥$45M SUM; ≥1 desk engagement; ≥$500k run-rate; NRR ≥110%) | 8.3 slices; providers [FOUNDER INPUT] |
| **Series A, M28** | ≥1 standing provider carve-out; ≥50 slices cumulative; first index series published unflagged from slice prints; **≥$10M trailing-12-month executed face value** (replaces the retired venue line ≥$3M notional / ≥28% fill) | 52 slices at M28; T12M face value $13.2M |

Seed size referenced: "**the same $6.5M** now carries the company past EBITDA-positive at M33 without the Series A — total cash never falls below **$3.9M** from M28 on with the A removed". "**Do not shrink the seed ask**" on the lower burn. (Raise terms beyond this are outside this slice.)

---

## 10. Who it serves (from this slice)

| Audience | What the product is to them | Source |
|---|---|---|
| **Enterprise FinOps / CTO / CFO** with AI commitments | Register: one timeline, stranding forecast with a deadline, above-market rate check, lease vs service classification; Desk: recover value | 05 §2.1, §3 |
| **Sellers** — companies holding commitments they will not consume (PTU, GSU, GC, take-or-pay GPU) | A consented way to recover value — or pay to exit an above-market obligation — with fees only on success | 19 §2; 20 §6–§7 |
| **Buyers** — companies with on-demand spend on the same instrument | Below-list access under their own provider agreement; not taxed in Modes 1–2 ("the buy side is scarce") | 20 §4, §6 |
| **Providers** (Azure, OpenAI, Google, neoclouds; AWS/Anthropic as data briefings) | Bigger commitments, less spillover, renewal evidence, anti-grey-market posture, a seat on the index committee, eventually a fee share | 19 §1, §4 |
| **Capacity holders / inference providers** (later, standardised venue) | Sell graded throughput with collateral and surveillance | 04 §4.1 |
| **Index users** (finance, auditors, future listed derivatives) | Transaction-anchored reference prices, licensed | 04 §8; 05 §5 |
| **Regulators** | A venue designed outside the forward/derivatives/money-transmission/crypto perimeters by construction; governance separated early; CFTC comment letter | 04 §8.4; 20 §10 |
| **Turkey** | Beachhead, TRY book, first ten design partners — "**Never as a TAM.**" Turkey's 2026 LLM API spend "~**$32–80M**" (untagged) | 05 §9; 04 §2.5 |

---

## 11. Competitors and analogues named in this slice

| Name | How the sources use it |
|---|---|
| **Touchmark** | Competitor; contract of 1B tokens on a named model; "best-in-class" leaderboard-resolved contracts ("the right instinct and the wrong implementation"); "already runs an RFQ board and is well-advised" (04 §1.3; 05 §4.5) |
| **Xing / SIT proposal** | Competing unit (1M standard inference tokens) and saturated benchmarks; source of the 30% concentration cap (04 §2.2; 05 §5) |
| **Silicon Data (SDLLMTK; H100/B200 rental indices)** | Expenditure-weighted index — "A macro indicator. **Do not settle to it.**"; CME futures on its rental indices announced for 5 Oct 2026 pending review; its CEO said in CME's release that CFOs cannot defend commitments without a benchmark (04 §8.1, §9.3; 19 §1) |
| **Ornn** | Index posture to copy: "*not scraped offers, not surveys, not estimates*" (04 §8.1) |
| **SF Compute** | Only live continuous order book on physical compute; homogeneous SKU; non-monotonic term structure; "financial systems engineers" (04 §2.3, §9.1; 05 §4.4) |
| **OpenRouter** (→ Stripe at ~**$7.5B**), **Portkey** (→ Palo Alto), **Helicone** (→ Mintlify, maintenance mode), **Vercel AI Gateway** (0%), **Cloudflare** (0%) | Router/gateway category consolidated — "**The price of the toll is free.**" T&E will not sell routing on price (05 §0.2) |
| **Artificial Analysis** | Capability index incorporated by reference; Endpoint Accuracy Index (04 §2.2) |
| **AWS RI Marketplace** | Capped (12% take, $50k lifetime seller cap), banned third-party transfers June 2025 (19 §1) |
| Analogues | WTI/NYMEX crude, Henry Hub gas, Nord Pool power, PJM capacity, EPİAŞ, Baltic Exchange/FFAs, BIFFEX, ICE Coffee "C", Arbinet, RateXchange, Enron bandwidth, StubHub/FanProtect, MLB 2007, IPv4 (RIPE vs LACNIC), EU ETS "MRV before market" (04; 05 §7; 19 §1) |

---

## 12. Proposed copy, one-liners and lines the corpus drafts (verbatim)

**Company / category**
- "*we build the price of compute*" (19 header, from 01-V3)
- "T&E makes AI compute commitments **legible, transferable, and enforceable**, in that order" (05 §0.1)
- "Delivery precedes derivatives, measurement precedes delivery, and liquidity is a consequence of neither." (04)
- "*You cannot trade what you cannot measure.*" (05 §2)

**Problem lines**
- "The legitimate published price range for one token of one model is 0.05× to 2.2× — a 44× ratio, with zero quality variance and zero fraud." (04 §1.1)
- "You cannot write a twelve-month forward on a referent with a six-month half-life." (04 §1.3)
- "a meter the counterparty owns" (reasoning tokens; 04 §1.1)

**Register**
- "`strand_lock_date` is the number that sells the product, because it converts an abstraction into a deadline." (05 §2.4)
- "The visual is the product: the moment those two lines diverge is the moment the customer understands what they bought." (05 §2.4)
- "The expiry wall alone closes conversations." (05 §7)
- "Never show a CFO a number we cannot defend." (05 §2.5)
- "for a benchmark company the identity is how you set a price table." (05 §2.11)
- Sample-count copy: "*Based on 7 transactions from 4 counterparties.*" (05 §2.11.1, illustrative)
- Permitted spread claim: "*your committed rate is above market by $X over the remaining term; this is the input to a provision question, and here is how the number was derived.*" (05 §2.6)

**Transfer rail / providers**
- "**transferability is not a leak in your commitment product; it is the feature that makes customers willing to sign a bigger one.**" (19 §1, from 07 §8.1 — "The sentence to the provider's VP of revenue")
- "The contract does not move. The counterparty does not change. Nothing passes through T&E." (19 §2)
- "The slice price is a market outcome we publish; it is not a discount we grant." (19 §4)
- "*commitments we have measured renew larger; here are three*" (19 §4 rung 2 — usable only once measured against a control)
- "Theirs is single-provider; ours is not. Publish the price of both." (19 §8 R8)

**Assignment market**
- "It is a StubHub-shaped market, not a CME-shaped one." (20 §1)
- "A market that lists first and asks later is the grey market with better fonts." (20 §1)
- "A venue that admits only positive prices cannot clear the inventory wave this company is built for." (20 §5)
- "The first prints are made by phone. An order book is not built until it is cheaper than a phone call." (20 §0)
- "can be run by two people with a spreadsheet, a ledger and counsel" (20 §1)

**Trust / venue**
- "Verification is not a trust feature bolted onto a marketplace. It is the marketplace." (04 §5)
- "You will never beat a fraud relay on price; you can sell a good it cannot manufacture." (04 §2.4)
- "failure to deliver has an automatic financial consequence at a published imbalance price, rather than a lawsuit" (04 §6)
- "It sells enforceable recourse, auditable provenance and legal defensibility — three goods that require an identity, a balance sheet and a jurisdiction." (04 §7)
- "Physical spot first, derivatives six years later, never the reverse." (04 §9.1)
- "Liquidity is a consequence rather than a cause of contract success." (Bank of England WP 70, quoted 04 §9)

**Index**
- "Rank 1b is the bootstrap, and it is the reason this index can exist before the venue does." (04 §8.2)
- "deal selection is index selection" / "the pipeline is the index roadmap" (04 §8.3)
- "A single 'AI compute index' will fail exactly as a composite freight index failed." (04 §8.1)
- "market infrastructure is the thing nobody can route around" (04 §8.4.1)

**Pitch guidance (06-v2 §9; 19 §10)**
- "**233 consented transfers by M48**" is "a stronger line than '$133M cleared notional' and it is a smaller number." "Do not quote a venue-notional figure for the Series A."
- "The transfer frame is the VC-facing headline where the audience thinks in marketplaces (per the 7 Sep pitch note); price remains the second beat." (19 §10)
- "Which provider said yes" gets "the phase-specific answer" (19 §10).
- Turkish copy: none drafted in these five files (only the legal term "*türev araç*" — derivative instrument, 20 §10).

---

## 13. Guardrails — words, claims and blocklists

**Banned strings (enforced in CI on every user-facing surface)** (05 §0.3): "**lock in today's price**," "**appreciate**," "**returns**," "**investment**," "**yield**," "**guaranteed savings**". Rationale: securities law (Howey) "is lost on marketing copy, not on structure (*Munchee*)". 20 §10: "No price-appreciation language anywhere … The words themselves are the evidence."

**Claim rules found in this slice**
1. Never assert an auditor requires the spread number; never call a spread a "**provision**" (05 §2.6, §2.10 item 7).
2. Below the five-print threshold the index is an "**assessment**", not an index (04 §8.3; 05 §2.11.1). "Never round in a way that flatters."
3. Never market Delivery Assurance as "**uncapped, unlimited, or 'full' cover**"; publish the Fund balance and per-buyer cap until the Fund exceeds $2,000,000 (04 §7).
4. Never describe T&E with "**resale**", "**reseller**" or "**intermediation**" — a provider using those words is the R4 risk signal; T&E's structural defences must be said first (19 §8 R4). "Advisory, not intermediation." (05 §3)
5. Never quote a **discount percentage** on a provider's product to that provider (19 §4, §6).
6. The uplift (U) is "**a hypothesis**" — "It has not been demonstrated for AI commitments"; state evidence status "in every room before anyone asks" (19 §1).
7. "**No provider has said yes**" (04 §10 gate 9, as of 26 Aug). Do not imply provider partnerships. Phase timings are **[EST]**.
8. Gate 7 (better than the GPU-rental cross-hedge) "must be demonstrated empirically before this gate is claimed" (04 §10).
9. The CFTC letter "describes measurement and price formation, **never the transfer venue**" (19 §9).
10. The illustrative provider P&L "**never show this table to a provider with these numbers in it**" (19 §7).
11. Scenario B must not be presented as the better financial path (06-v2 §3); do not shrink the seed ask on lower burn (06-v2 §6).
12. Never present Turkey as the TAM (05 §9).
13. T&E (the holding) is "**never marketed**"; the marketed name is **Exchange of AI** (19, 20 headers).
14. Never say "phase" without a letter (A/B/C), a mode number (1/2/3) or a form name (2·1/2·2) (20 Terminology).
15. Every published price carries unit, timestamp/timezone and sample count (05 §2.11.1).
16. Register is "read-only"; T&E "never accept[s] a request-path inference key" (05 §2.9).
17. Rule 1 posture: T&E is "broker, never principal"; a print with T&E as party is excluded (04 §8.2; 20 §4).

**"We are building" vs "we operate":** these five files do not state this rule in those words; it belongs to another slice. The files' own status language: Register, Desk and venue are described as plans with months; the assignment market's first print was targeted for W7–W8 (12–23 Oct 2026) — no file confirms it occurred.

---

## 14. Conflicts and supersessions found in this slice

| # | Topic | Earlier position | Later position | Which governs |
|---|---|---|---|---|
| S1 | **Venue timing** | 05 §0.1/§7 (26 Aug): Clear months 12–30, "**First live trade by M19**"; RFQ alpha ~5 sellers | 06-v2 D7/D14 (14 Sep): Layer 2 has two forms; **2·1 assignment from M2**; standardised venue GA **M31** (v2.0 had M25) | **06-v2 (later)** supersedes 05's Layer 2 timing |
| S2 | **Delivery Assurance Fund timings** | 04 §7: Fund smaller than one buyer's cap from **M19** to ~**M30**; **$174,944 at M28**; $250k limb binds ~**M41**; $2M ~**M42** | Venue now opens M31 (06-v2) | 04 figures are **stale** (built on M19 GA); rule text stands, month figures do not |
| S3 | **Index input hierarchy** | 04 §8.2: venue (1a) and **Desk-brokered (1b, full weight)**; Register telemetry is "**a volume weight only, never as a price input**" | 05 §5 (same date, 26 Aug): Tier 2 = "**Layer 0 telemetry: realised $/M dTok … at contracted rates**"; no rank 1b; 05 §1.1 diagram calls telemetry "tier 3" | **Internal contradiction between 04 and 05 on the same date.** 05 §2.6 itself follows 04 (desk_brokered = full weight), and 05 says Layer 2 "defers to" 04. Treat **04 + 20 §13** as governing |
| S4 | **Definition of rank 1b** | 04 §8.2: Desk-brokered bilateral, provider-consented, countersigned deal | 20 §13: "an executed slice with a complete evidence pack" | 20 (later) refines |
| S5 | **What an index series is keyed on / its unit** | 04: `TE.<G>.<R>.<D>.<W>`, quoted in **$/M dTok** | 20 §9: series `(instrument, region, data class, tenor bucket)`, value "**effective all-in $/unit**" in the instrument's own unit | **Unresolved** — two keyings coexist (assignment prints vs standardised grades). A deck should not claim the first index is in $/M dTok |
| S6 | **Index timing** | 05 §0.1: Index months **24–48** | 04 §8.3 and 06-v2 §6: index bootstraps from desk/slice prints; Series A gate (M28) = first series published **unflagged from slice prints**; index revenue from Y3 | Later docs pull the index earlier in practice |
| S7 | **Market sequence** | 04 §9.1 (standardised venue): RFQ → daily call auction → continuous book | 20 §4 (assignment): desk → RFQ → posted listings then a book (no auction step) | Not a contradiction — two forms; but decks should name which form |
| S8 | **Who pays / fee levels** | 05 §3 Desk fee rate allowed 5–25%; 06 base venue take 9.2% → 8.2% plus 40 bps per side guarantee | 20 §6 / 06-v2: assignment seller 10% / 8% / 8%, buyer 0 / 0 / 2%, provider ≤50% of seller fee (Phase C) — all **[EST — FOUNDER INPUT]**; intra-group 15% | Later (20) is the operative schedule, still unconfirmed by founder in these files |
| S9 | **Probe cadence** | An "earlier draft" (in 05 §4.2) had identity every 15 min, benchmarks daily ($6.80–$12.68/endpoint/day) | 04 §2.2 canonical cadence ($0.39–$1.71/day) | 04 governs — stated inside 05 |
| S10 | **Reference grade** | Earlier draft of 05 §2.3.2 referenced "G0" | G2 is the reference grade | Stated inside 05 |
| S11 | **Minimum unrestricted cash** | 05 §7: bottoms at **$141k in M5** (citing 06 §8) | 06-v2 §5: base **$142k**, v2.1 **$125k in M5** | 06-v2 (later). Note the $141k vs $142k discrepancy for the *same* base model |
| S12 | **Desk start** | 05 §0.1 Desk months 6–18; Desk revenue months 8–9 | 05 §0.1 also "The Desk starts in week one"; 06-v2: Layer 1 from M7, 2·1 fees from M8 | Consistent in substance; dates differ by source |
| S13 | **"Four plays"** | 05 §3 heading says four | Table lists six | Editorial inconsistency |
| S14 | **Phase/mode/form naming** | Before 14 Sep "phase" meant three things | D13: three axes, three enums | 20 governs |
| S15 | **Corridor floor** | v0.1 floor `−(committed − exit_cost)` "inverted at both ends and ignored the fee" | D10 (14 Sep): floor = fee + best alternative; empty corridor refused | 20 v0.2 governs |
| S16 | **Cash-settled instrument** | 04 §3 Chapter 2: `DIS` index swap, eligible counterparties | 20 §10: none offered; financial leg only "with or as a DCM, never from the Turkish entity" | 20 (later) is more restrictive |
| S17 | **Index naming vs labelling (outside this slice, flag only)** | 04 §8.3 / 05 §2.11: below threshold must be labelled "assessment" | Founder's build notes (11 Oct 2026, in the project memory, not in my files): "keep 'Index'"; "Demo index publishes 'Index' on the seeded history (11 trades), not 'Assessment'" — recorded as pending the founder's line | **Verify with the app-plan slice.** For any public deck, the 04 rule (assessment below threshold) is the safe line |
| S18 | **Paperwork (outside this slice, flag only)** | 19/20: consent letter, slice schedule, evidence pack prepared by the desk | Founder's build notes (Round 3, 10 Oct 2026): "no paperwork (sell = one screen 'Put it on offer', buy = ONE press 'Agree and buy'/'Buy', auto consent letter, auto proof pack, 90-day broker statement)" | Product UX supersedes manual flow in the app; legal substance (consent before execution) unchanged — verify with the app-plan slice |

---

## 15. Open questions — what a deck needs that these sources do not answer

1. **Has anything actually happened?** As of 13 Oct 2026 these files give no record of: the Azure meeting (planned W4), pilot 1 consent (W5–W6), pilot 2 / **first print** (target W7–W8), the CFTC letter filing (planned **13 Oct**; 05 says due **20 Oct 2026**, docket CFTC-2026-1850), CSP status, any provider consent. The deck must not imply any of these occurred without another source.
2. **Did CME list the Silicon Data H100/B200 futures on 5 Oct 2026?** Sources say "pending regulatory review". Outcome unknown here.
3. **Fee rates are unconfirmed** — 10/8/8+2 and the 50% provider share are **[EST — FOUNDER INPUT]**; first-three waiver undecided; whether buyers are ever taxed before Mode 3 undecided (20 §14).
4. **Legal [VERIFY] items open:** *Monex* actual delivery for an entitlement consumed over time; the conditional counterparty-search question (Anthropic §D.4-family clauses); slice vs novation treatment (Turkish and Delaware law); TRY denomination when the underlying commitment is USD; whether a CSP indirect reseller can move a reservation between two customers in its book; per-instrument minimum lots; confidentiality of committed rates.
5. **Market size:** this slice gives only the legally transferable float (**$0.5–1.5B**, untagged), Turkey's LLM API spend (**~$32–80M**, untagged), the disclosed lease/commitment populations, and ~88% vendor concentration. No TAM/SAM/SOM figure here — needs the market slice.
6. **Team, governance names, raise terms:** only "CF (commercial)" and "Ç (technical)" appear as owners; seed "$6.5M" appears without terms or instrument; YC at M6 is a plan. No names, cap table or use of funds in this slice.
7. **Which pilots/holding/providers are real relationships?** 19 §11 lists warm paths and the pilot holding as **[FOUNDER INPUT]** — unanswered in these files.
8. **Uplift U is unmeasured** — the provider pitch's core term; renewal-delta instrument needs ≥10 renewals.
9. **The unit of the first published index** (S5): $/M dTok by grade, or effective all-in $/unit by instrument? Needs a founder line before any public chart.
10. **"Assessment" vs "Index" naming** (S17) — needs the founder's line for public copy.
11. **Register pricing** (platform fee level, scan-to-paid 24.5%) is referenced but not specified in these files.
12. **Slice face value ($200k → $500k) and productivity** are the largest unknowns; "Ten slices replace it."
13. **Why AWS capped and banned RI transfers** (fraud vs no uplift) — named as "the most valuable interview"; unanswered.
14. **Data class D3 supply** — "almost no float"; no quantity given.
15. **Benchmark-administrator authorisation** (FCA/EU BMR path) is "unbudgeted" (04 §10 gate 10).

---

## 16. Glossary (plain words)

| Term | Plain meaning |
|---|---|
| **Commitment** | A prepaid or take-or-pay contract for AI capacity (credits, PTU, GSU, Guaranteed Capacity, GPU-hours). |
| **Strand / stranded value** | The part of a commitment that will expire unused. |
| **Strand-lock date** | The date after which stranding is >95% certain — the deadline to act. |
| **Slice** | A piece of one company's commitment that the provider moves to another company's account and bills to them. |
| **Listing** | The offer of a slice on the assignment market. |
| **Corridor** | The computed range of fair transfer prices (buyer's ceiling, seller's floor), which can be negative. |
| **Print** | One completed, arm's-length, evidenced transaction that can feed the index. |
| **Evidence pack** | The bundle of signatures, provider consent, execution confirmation and price that makes a print. |
| **Five-print threshold** | ≥5 prints from ≥3 unrelated pairs (no contributor >30%, no pair >40%) before an index point is published unflagged. |
| **Assessment** | What an index point must be called before it meets the threshold. |
| **dTok / dTPM** | Normalised token / normalised tokens per minute — the single unit of account. |
| **Grade (G1–G4)** | A published band of capability and speed any qualifying endpoint can deliver against. |
| **Data class (D0–D3)** | Data-handling level: open → no-train → zero retention → zero retention + residency + certified. |
| **Hub (USE, EUW, TRC)** | Named delivery regions; TRC is the Türkiye book in TRY. |
| **Phase A/B/C** | How deeply a provider is integrated (consent per deal → partner book → native feature). |
| **Mode 1/2/3** | How prices form (desk by phone → RFQ board → posted listings/book). |
| **2·1 / 2·2** | Assignment market (specific slices, provider-delivered) / standardised venue (graded throughput, third-party delivered). |
| **BYOK** | "Bring your own key" — usage billed to the key owner under their own provider agreement; the legal discriminator T&E's design rests on. |
| **Imbalance settlement** | Automatic, published-price payment when a seller under-delivers — instead of a lawsuit. |
| **Delivery Assurance** | T&E's capped guarantee that pays the buyer within 2 business days and pursues the seller. |
