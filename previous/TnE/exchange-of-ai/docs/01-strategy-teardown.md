# T&E — Strategy Teardown and Rebuilt Model

**Platform:** **Exchange of AI** · `exchangeof.ai` · `exchangeofai.com` — **Company:** T&E (Token and Exchange), the holding entity, never marketed. Naming architecture: `15a-naming.md` Decision.
**Prepared:** 26 August 2026 · **Revised:** 26 August 2026 (V3)
**Status:** Internal. Brutal by request. Read Part 1 before you read anything else.
**Governing strategy:** Parts 0–2 and 4–9 stand. **Part 3's sequencing is superseded by `../diger/01-V3-the-flywheel.md`** — the four layers are unchanged as *activities*, but they run as a closed loop rather than in strict order, and the company is described externally as one business. Change log at the end of this document.
**Assumption stated up front:** T&E today is a live landing page plus working routing tech, with no real second-hand supply flowing. If that's wrong, tell me — Part 3's sequencing changes.

---

## Part 0 — The verdict in one page

**The business you described cannot be built.** Not "is risky." Cannot be built, in the sense that the thing you propose to sell does not legally exist and the supply you propose to source is, in the overwhelming majority, the proceeds of fraud.

Three sentences of evidence:

1. Every major provider's credit terms say the same thing, and OpenAI and Groq say it in identical words: *"We prohibit and **do not recognize** any purported transfers, sales, gifts, or trades of Service Credits."* Not prohibited — **void**. Your buyer would acquire nothing, with no privity, no recourse, and no claim when the account is terminated mid-production.
2. The observed discount range in the existing second-hand market is 40–98%. Expiring credits cannot clear at 94% off, because a seller with a real cost basis will not sell at 6 cents on the dollar. That price is only possible if the seller's cost basis was approximately zero — stolen cards, industrial free-trial abuse, chargeback fraud, and "denial of wallet" against unprotected public chatbots. Stripe's own number: **one in six new AI-company signups is fraudulent**, and Radar blocked 3.3M risky signups across eight AI companies in a single month.
3. An academic audit of 17 relay services found **45.8% were serving a different model than advertised** — a "GPT-5" endpoint routing to GLM-4-9B; a "Gemini-2.5-flash" endpoint scoring 37% against a genuine 83.8% on a medical benchmark. A marketplace without delivery verification converges on this, because the margin gradient points at substitution and the buyer cannot detect it.

**But the ambition is right, and the timing is extraordinary.** On 19 August 2026 — seven days ago — the CFTC opened a formal rulemaking on compute derivatives and said, in its own words, that the obstacle is that *"compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions"* and that *"certain published compute price series are constructed from posted rates that compute capacity providers themselves administer."* CME has announced compute futures on NYMEX for 5 October, pending regulatory review. **The regulator has publicly named the gap you want to fill, and the comment window closes on 20 October.**

**The rebuild, in one line:** stop trying to trade leftover credits, and become the layer that makes AI compute commitments *legible, transferable, and enforceable*. Measure it, reclaim it, guarantee its delivery, publish its price. The exchange is what that becomes — it is not what you launch.

---

## Part 1 — The teardown

Fourteen structural problems, ranked. Severity is my judgement of whether the problem is fatal to the idea as framed, fatal to a particular implementation, or a cost to be managed.

### L1 · The traded object does not legally exist — **FATAL**

Not a grey area. The clause families have converged across the entire industry, which is itself the finding — this is a sector deliberately closing a door.

| Provider | Operative language |
|---|---|
| **OpenAI** | Services Agreement §3.3(g): may not *"buy, sell, or transfer API keys from, to, or with a third party."* §3.1: *"may not resell or lease access to its Account."* Credit Terms: *"We prohibit and do not recognize any purported transfers, sales, gifts, or trades of Service Credits."* |
| **Anthropic** | Credit Terms: *"Customer may not transfer or sell Credits, whether paid for or provided as part of a promotion, to any other person or entity."* Legal & Compliance: *"Customers may not pay for, resell, or **intermediate** Claude usage on their end users' behalf."* |
| **Google** | APIs ToS §4(a): *"Sublicense an API for use by a third party… you will not create an API Client that functions substantially the same as the APIs and offer it for use by third parties."* Paid Credit Terms §5: *"may not be transferred or sold."* |
| **AWS** | Customer Agreement §6.4: *"neither you nor any End User will… resell the Services."* §2.4 on keys: *"You will not sell, transfer or sublicense them."* Promotional Credit: *"has no intrinsic value… may not be applied to any account other than your own."* |
| **Microsoft** | OSA §1.b: *"You may not rent, lease, lend, resell, transfer, or host the Product."* §1.g(i): *"You may not resell or redistribute the Microsoft Azure Services."* |
| **Mistral** | §2.2(h): *"buy, sell, or transfer API keys or any type of Mistral AI account from, to, or with a third party."* — **verbatim identical to OpenAI §3.3(g).** |
| **Groq** | Credit Terms: near-verbatim identical to OpenAI's, including the 1-year expiry. |

Note what OpenAI §3.3(g) does structurally. It is drafted symmetrically — **"from, to, or with"** — so a single clause catches the seller, the buyer, *and* the intermediary at the same time. There is no side of the trade you can stand on.

And note the phrase **"do not recognize."** That is not a prohibition, it is a declaration that the transfer has no legal effect. Your buyer does not receive a defective right. They receive nothing.

**Universal credit expiry is one year** at OpenAI, Anthropic, Google Paid Credits, and Groq. Non-refundable everywhere except DeepSeek. Forfeited on account closure. These terms are not accidents — providers engineered credits as use-it-or-lose-it prepayment *specifically so that no float, and therefore no secondary market, can form.*

### L2 · The supply story is false, and the real supply is crime — **FATAL**

Run the arithmetic on your own thesis. A company holding $100k of credits expiring in 60 days values them at somewhere between $0 (if it truly cannot consume them) and $100k. It will sell at any positive price, so the floor is low — but a rational seller with real inventory and any negotiating position clears somewhere in the 50–85% band. That is not what the market shows.

Observed: 40–60% off at the Western broker sites; **94–98% off** in the Chinese relay market (documented: ~$3,333 of Anthropic credit for ~$59). Vectoral's Matt Lenhard, who tested this by listing his own credits and emailing brokers, put it plainly: *"a 40% discount is very unlikely unless you are one of the provider's top customers."*

Where the supply actually comes from, per the Cloud Security Alliance, Okta Threat Intelligence, and Anthropic's own disclosures:

- **Industrial free-trial abuse.** One AI video service logged 105,000+ brute-force signup attempts from 251 bot IPs. "Poison Claude" ran on AWS Bedrock $100 signup credits; `ecomagent.in` ran on Google Cloud startup credits.
- **Stolen cards and chargeback fraud.** The provider eats the chargeback; the relay already sold the tokens.
- **Denial-of-wallet.** Flooding unprotected public chatbots wired to model APIs, harvesting the output.
- **Credential harvesting.** The TeamPCP compromise of the Trivy CI pipeline shipped backdoored LiteLLM releases that harvested AI provider keys from CI runners across ~2,488 corporate domains and ~434,000 pipeline runs. Those keys fed straight back into the relay market.
- **Bulk-registered accounts with outsourced KYC.** Anthropic identified ~24,000 fraudulent accounts tied to Chinese labs.

**The implication is not "some of your supply will be dirty."** It is that a liquid venue selects for the cheapest supply, and the cheapest supply is stolen. If T&E builds an efficient market, fraud wins the order book by construction, because fraud is the only inventory that can hit the clearing price.

### L3 · The product is fake roughly half the time — **FATAL as framed**

CISPA Helmholtz audited 17 relay services with LLMmap fingerprinting (60 probe prompts, cosine-distance thresholds): **45.83% failed model-identity verification.** A companion UCSB study of ~428 routers found **9 injecting malware** and **17 exfiltrating credentials.**

This is not a bad-actor problem, it is an incentive-structure problem. If a buyer cannot verify which model served their request, the seller's dominant strategy is substitution, and the equilibrium is a market for lemons. Any exchange in this asset class must make **quality an exchange-measured attribute rather than a seller claim.** (Arbinet solved exactly this for voice minutes and it is the single most transferable design lesson in the research — see Part 3.)

Second-order: your buyers cannot get an Article 28 GDPR data processing agreement with an anonymous relay. The broker is an undisclosed sub-processor. That alone disqualifies you from every enterprise procurement process in Europe, and from most in Turkey given that **over 60% of Turkish non-adopters cite legal uncertainty as their top barrier.**

### L4 · Tokens are not a commodity, and the underlying disappears — **FATAL to the unit, not to the business**

"One million tokens of model X" is a bundle of at least thirteen independently varying attributes: model snapshot vs. mutable alias, quantization (fp8/bf16/int8 — worth up to 16.6 points of benchmark score), context length tier, prompt-cache state, batch vs. real-time, throughput, TTFT, latency percentiles, rate-limit tier, reasoning-token billing, tokenizer (the same text is a different token count across model families, so *a token is not even a consistent unit of work*), data-handling terms, region, and feature availability. The legitimate published price spread for the *same nominal token on the same nominal model* runs about **44×** before any quality variance.

But fungibility is the smaller problem. **The larger one is that the underlying evaporates.** A barrel of WTI in 2026 is identical to a barrel in 1996. A million Sonnet-5 tokens may not exist in Q2 2027 — SKUs churn every three to six months, and OpenAI gives preview models as little as **two weeks'** deprecation notice. You cannot write a twelve-month forward on a referent that has a six-month half-life.

This kills "tokens" as the traded unit. It does not kill the business, because there is a durable unit hiding underneath it — see Part 4.

### L5 · You would be fighting three better-funded adversaries whose entire product is killing your supply — **SEVERE**

- **Stripe Radar** at the payment layer — and Stripe now owns OpenRouter.
- **Okta / Auth0** at the signup layer — they publicly de-anonymized Poison Claude and ecomagent.in in August.
- **Vectoral** at the inference layer — a security product that fingerprints and blocks token-resale traffic on providers' own endpoints, 30ms classification, request-graph clustering, sold as an abuse-intelligence feed *to the providers*.

Plus provider-side KYC: Anthropic moved to government ID and biometric verification at Pro/Max checkout on 8 July 2026.

Your supply chain is literally three other companies' threat model. That is not a competitive dynamic you win.

### L6 · The routing business you currently have is a commodity toll that just got bought — **SEVERE**

Your landing page positions T&E as "an ad exchange, but for AI tokens," promising 30–70% savings through multi-provider routing. Two problems.

First, the savings claim is either the grey-market claim (L2) or it is arithmetic on model substitution — routing a request to a cheaper model and calling it savings. Neither survives an enterprise procurement review, and the ad-exchange analogy is actively bad: ad exchanges are the canonical example of an intermediated market destroyed by undetectable fraud and quality substitution.

Second, and worse, **the category consolidated out in eighteen months:**

| Company | Outcome |
|---|---|
| OpenRouter | **Acquired by Stripe, ~$7.5B, 19 Aug 2026** — 82 days after a $113M Series B at a $1.3B valuation |
| Portkey | Acquired by Palo Alto Networks |
| Helicone | Acquired by Mintlify; product in maintenance mode |
| Unify (Deep Ivy) | Dead as a router; reverted to the Ivy transpiler |
| Martian | Pivoted to interpretability research; $9M from NEA/GC abandoned the thesis |
| LiteLLM | $6–7M ARR, profitable, open-source — and suffered a supply-chain breach |

Every surviving gateway converged on the same number: **5–5.5% on credit purchases, zero markup on tokens.** Vercel AI Gateway charges **0%**. Cloudflare AI Gateway charges **0%** direct. LLM Gateway is AGPL self-hostable at 0% with your own keys. You would be entering a market where the price is free, the incumbent is owned by Stripe, and the switching cost is one environment variable.

Note what Stripe actually bought: not a take rate, but **position in the flow of funds**. That is the correct read of this category, and it tells you the routing layer is a payments business, not a marketplace business.

### L7 · The closest structural analogue is the one market that can never exist — **SEVERE, and it defines the constraint**

Airline miles. Structurally identical demand (obvious), structurally identical supply (stranded balances), and **no legitimate exchange has ever existed or ever will.** The decisive feature is not the terms of service. It is that **the issuer holds unilateral, costless, in-flight revocation at the point of consumption.** An airline can void an award booking the day before departure. A ticket at the gate is a bearer instrument; an award booking is not.

A provider can revoke an API key mid-request. **That is the miles situation, not the tickets situation.** A buyer therefore cannot obtain title — only a revocable expectation. No amount of platform trust manufactures title that the issuer refuses to grant.

This gives you exactly two escapes, and they define the rest of this document:

- **(a)** Obtain contractual, irrevocable transferability from providers. Hard, slow, and requires a reason for them to say yes (Part 3 supplies one).
- **(b)** Make the traded object a claim that **never requires anything to transfer** — cash-settled against an index, or delivered by the provider directly to the buyer under the buyer's own agreement. This is what AWS permits (only the prepaid balance moves), and what Forward Freight Agreements do (nothing moves; the index settles).

### L8 · The closest *technical* analogue also failed, and failed at the hands of the best operator in the space — **SEVERE**

Bandwidth. 1999–2002. Enron, RateXchange, Williams, Dynegy, El Paso, Global Crossing. It failed completely and has never come back, and the fraud is not why.

RateXchange, the pure-play exchange, disclosed in its own S-1 that **fulfillment cycles averaged 60–90 days against a one-month contract**, and that **as many as nine out of ten transactions failed.** Delivery took longer than the contract's tenor — a commodity market cannot exist under that condition. Its revenue was **$91,223 for full-year 2000** against a $44.7M net loss.

Enron's bandwidth desk did **just over 300 trades in all of 2000** — roughly 1.2 per business day. Its Broadband gross margin went *negative* in Q2 2001, six months before bankruptcy and before the accounting scandal broke. The trading business was dead on its own merits.

And the cleanest evidence of all: **Arbinet**, the best-designed, credit-intermediated telecom exchange ever built, with 320 members and 8 billion minutes traded on voice, tried to extend into bandwidth. As of 31 May 2004 it had **fourteen members on a trial basis.** Same company, same hubs, same clearing, same members. The failure was product-intrinsic.

Why voice worked and bandwidth did not is the entire lesson, and it maps directly onto your problem:

| | Voice minutes (worked) | Bandwidth (failed) |
|---|---|---|
| Delivery | Instantaneous, switch-mediated; one interconnection reached everyone | 60–90 days, bilateral, 90% failure rate |
| Unit | Genuinely fungible, consumed on delivery | An N² grid of city-pairs × capacities × QoS × path-diversity |
| Quality | **Independently measured by the venue**, matched on quality-then-price | Asserted by the seller, never standardized |
| Credit | **Venue paid sellers regardless of buyer collection** | Counterparty collapse |
| Price direction | Two-sided | Secular −61%/yr — nothing to hedge |

### L9 · The "prices only go down" objection — **RESOLVED, and this is genuinely good news**

This was the strongest theoretical objection to any AI capacity market as recently as twelve months ago, and it has flipped. Two-directional volatility now demonstrably exists:

| Event | Move | Date |
|---|---|---|
| Claude Sonnet 5 introductory → standard | $2/$10 → **$3/$15 per M (+50%)** | Scheduled 1 Sept 2026 |
| DeepSeek announces "significant increase" | Guidance to model at 2–3× current rates | Notice 6 Aug 2026 |
| GPT-5.4 vs GPT-4.1 flagship | $2.00 → **$2.50 (+25%)** | Mar 2026 |
| Gemini 3.1 Pro long-context tier | **$2→$4 in / $12→$18 out** above 200k ctx | 2026 |
| CoreWeave list price | **+25% across the product line**, "effectively sold out" | July 2026 |
| H100 one-year contract rate | $1.70 → **$2.65/hr (+56% in five months)** | Oct 2025 → Mar 2026 |
| H100 spot | **+10% in four weeks** — largest short-term move since mid-2025 | 2026 |

The distinction that matters: **price per unit of capability** falls monotonically forever — a fixed benchmark score gets cheaper every quarter. **Price of a specific SKU** does not. It is sticky, tiered by context length, subject to scheduled step-increases, and has now moved *up* at OpenAI, Google, Anthropic, DeepSeek and CoreWeave in the same quarter.

**A contract on "frontier capability" is unhedgeable. A contract on a specified capability grade in a specified delivery window is hedgeable.** Write the second.

### L10 · A YC company launched approximately this market twelve days ago — **SEVERE, and it changes your entry point**

**Touchmark** (YC S26, launched 14 August 2026) is a forward market for inference tokens. Contract unit: **1 billion tokens on a named model with a delivery window.** Up to 30% off spot, deeper for earlier commitment. An **RFQ board** where buyers post model/volume/window/throughput requirements and providers compete. **A secondary market where buyers resell unused capacity.** And the genuinely clever piece: **"best-in-class" contracts that resolve into whichever model tops a public benchmark at delivery** — which is the only credible answer to "why would I prepay for a model that will be obsolete in four months."

Founders: Ilia Bolgov (Imperial maths/finance, ex-Revolut) and Roman Yanushevskyi (IOI gold medallist, ex-Citadel Securities quant). Regulatory design by **Tölt Strategies, founded by Dorothy DeWitt, former Director of the CFTC's Division of Market Oversight.** They hired a former CFTC market-oversight director *before launching.*

They source supply from Wafer and from model providers monetizing idle GPU time, skewed toward Chinese open-weight models (Kimi, GLM, Qwen).

Read this correctly. It is not "the idea is taken." It is: **the forward-contract layer now has a well-designed, well-advised, YC-backed occupant with supply-side inventory.** Attacking it head-on with a worse version of the same contract, from Istanbul, with no CFTC counsel, is how you lose. Part 3 and Part 5 propose a different entry.

### L11 · Money handling is the actual regulatory trap — **MANAGEABLE, but it constrains the product**

The securities question is the one founders worry about and it is the smaller risk. The real trigger is payments.

- **Escrow is the danger zone.** "Hold buyer funds until the compute is delivered" is exactly what a trading venue wants and exactly what makes you a money transmitter. The moment a balance sits in T&E's name and T&E decides when it moves, you are transmitting money regardless of what the contract says.
- The federal **payment-processor exemption** (31 CFR 1010.100(ff)(5)(ii)(B)) requires operating through a clearance system admitting **only BSA-regulated institutions**. Card and ACH qualify. **Stablecoin payouts do not** — a single "pay sellers in USDC" product decision converts you into a registered MSB.
- **"Agent of the payee"** is state law only, exists in roughly 22 states, and **New York has no clean version.** A 50-state MTL programme is realistically **$1–3M and 18–36 months.** That is a Series B decision, not a seed decision.
- **Answer:** Stripe Connect (NMLS #1280479, licensed in all 50 states plus DC, Guam, PR, USVI) is the licensed party. T&E never takes custody. Layer agent-of-payee language into seller terms anyway; it's free. **But have the conversation with Stripe's risk team under NDA before you build on the assumption they'll support an order book.** A platform that de-risks you at month 18 is worse than one that says no at month 2 — and Stripe now owns your nearest competitor.

**Two more, both underrated:**

- **CEA §2(c)(2)(D).** If you offer commodity transactions to non-eligible-contract-participants on a **leveraged, margined, or financed** basis, they are treated *as if* they were futures and must trade on a DCM. The escape is "actual delivery" within 28 days — and the CFTC **withdrew its interpretive guidance on actual delivery on 10 December 2025 with nothing replacing it.** The governing authority is now *CFTC v. Monex* (9th Cir. 2019): actual delivery requires "at least some meaningful degree of possession or control by the customer," not book-entry arrangements where the seller retains control. **Credits sitting in T&E's ledger, with T&E controlling redemption, is the Monex fact pattern.** Hard product rules: no leverage, no margin, no financing, no BNPL, no holdbacks past 28 days, and the buyer must acquire immediate unilateral control at the provider.
- **Marketing is the Howey risk, not structure.** The weakest prong against you is "efforts of others" — if credit prices move on GPU supply and model release cycles and T&E does nothing entrepreneurial to make them appreciate, you're fine. **You lose this on your own marketing copy.** Every "lock in today's price," "your credits appreciate," "traders on T&E returned X%" is Howey evidence your growth team manufactured. *Munchee* is the case. Write a binding marketing-constraints policy now; it is worth more than any structural change.
- And do **not** cite TurnKey Jet at anyone as comfort. The SEC's no-action position there was expressly conditioned on the tokens being **non-transferable** and **fixed at $1**. Free transferability at a floating price is the opposite of the safe harbour.

### L12 · Turkey creates two specific product constraints — **MANAGEABLE, but design around them now**

- **TRY denomination.** Turkish-resident-to-Turkish-resident service contracts must be denominated in TRY. A single USD-denominated global order book **cannot lawfully clear a TR↔TR trade** without fitting an exception. Design multi-currency settlement from day one, or segregate the TR book.
- **Delaware escheatment.** Under *Texas v. New Jersey* priority rules, unclaimed property with no recorded owner address escheats to the **state of incorporation**. Delaware is the most aggressive unclaimed-property jurisdiction in the US. If credits sit unredeemed on your ledger, the Delaware holdco creates a liability the Turkish entity does not. Mitigation is cheap and triple-purpose: **no expiration, no dormancy fees** (qualifies for the 37-state exemption *and* moots Reg E), capture owner addresses (pushes to first-priority states), and **draft credits as a contractual entitlement to services rather than stored monetary value** (also helps on the Turkish e-money question).
- **Do not tokenise.** Both Turkish Law 7518 and EU MiCA define their perimeter by *distributed ledger or similar technology*. A plain database record is outside both. Putting the same credit on a chain pulls you inside a licensing regime carrying **3–5 years' imprisonment** in Turkey. There is no version of the economics that justifies this.

### L13 · Turkey is not a market — **STRATEGIC, not fatal**

Turkey's entire 2026 LLM API spend is roughly **$32–80M**. One hundred percent capture is a ~$50M GMV business, which at a 10% take is $5M of revenue. Meanwhile: only **7.5% of Turkish companies use AI** (24.1% among 250+ employee firms), and **over 60% of non-adopters cite legal uncertainty** as the barrier.

Turkey is a beachhead and a proving ground. It is not a TAM, and a YC application that presents it as one will be read as a founder who hasn't done the arithmetic. (Part 3 gives you the correct framing, which is genuinely strong.)

### L14 · Exchange economics don't work without a financial layer — **STRUCTURAL, and it dictates the roadmap**

CME earns about **$0.71 per contract** — on rates products that's roughly **0.007 basis points of notional**. It works because the same exposure turns over hundreds of times a year and is almost never delivered. StubHub earns **~19%** because a seat at a specific game is consumed exactly once. AWS's RI Marketplace earns **12%**, once.

**Delivered compute is a StubHub asset, not a CME asset.** It is heterogeneous, perishable, delivered once, and trust-intensive. So your take rate is 5–15%, not 5 basis points — and your revenue is capped at (notional traded × 10%) with no turnover multiplier.

Economic SAM for stranded committed AI capacity is roughly **$5.5–8.1B**; the *legally transferable today* subset is **$0.5–1.5B**. A top-down cut — 3.5% penetration of the economic SAM by year three at a 10% take — gives **~$23M**. The bottom-up model in `06-business-model-and-financials.md` builds the same layer from seller acquisition and gets **$2.25M of Layer 2 revenue in year three**, because the top-down number runs roughly eighteen to twenty-four months ahead of what the seller funnel can actually deliver.

**Take the bottom-up number.** Total base-case company revenue in year three is **$7.85M** across all four layers, reaching a **$43.5M run-rate by month 48** — and note that most of that is *not* Layer 2. Which is the point: the venue is the smallest of the four revenue lines inside the horizon. Venture-scale, but not category-defining — *unless* you build the layer that trades repeatedly without delivery. That is the index, and it is why Part 3 sequences toward it rather than away from it.

And note the sobering precedent: AWS runs the only provider-sanctioned secondary market in this shape, and **deliberately throttled it into irrelevance** — 12% take, $50,000 lifetime seller cap that "can't be increased," US bank account required, AWS India excluded, discounted RIs barred entirely, and third-party RI/Savings Plan transfers banned outright effective June 2025. Assume every model provider would do the same or refuse.

---

## Part 2 — What survives

Strip out everything fatal and this is what is left standing. These are real, they are load-bearing, and most of them are unoccupied.

**S1 · The market has no price discovery, and the regulator has said so in the Federal Register.** In August 2026 the observed H100 spot range was **$2.19 to $11.06** — a 5× spread on an identical SKU. Two published indices (Silicon Data and Ornn) **disagree materially on the same GPU on the same day.** The CFTC's characterisation is directly quotable: *"price formation primarily occurs in opaque bilateral transactions."* Persistent dispersion of that magnitude on an identical good is the textbook signature of a market where an intermediary has a job to do. **And the thesis is now corroborated by the party with the most incentive to deny it** — Carmen Li, CEO of Silicon Data, in CME Group's own release announcing the 5 October NYMEX listing (pending regulatory review): *“For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against.”* Two companies, identical capacity, wildly different prices, no way to compare — that is our slide, written by our nearest competitor's CEO and published by an exchange.

**S2 · Nobody can measure their own AI commitment utilization — not even the vendors.** Finout's finding is the single most exploitable fact in this entire research: **no AI vendor discloses whether unused committed capacity rolls over or is forfeited**, and utilization visibility is broken across every provider. Bedrock Provisioned Throughput bills hourly regardless of use. Vertex charges the full term on early cancellation. OCI has a 744-hour floor. Azure reservation refunds are capped at **$50,000 of cancellations per rolling 12 months across all reservations on a billing profile or enrolment** — a shared budget, not a PTU-specific one, and the refund itself goes back to the original payment instrument (card, or next invoice for MCA wire), not out as Azure credit. Either way the cap is a hard ceiling on how much of a mistake can be unwound with money. **You cannot trade what you cannot measure — and right now nobody can measure it.**

**S3 · The stranded capacity is held by buyers, not sellers.** This inverts the naive thesis and it is good news. Neoclouds are *sold out*: 1% data-centre vacancy, 92% of new capacity pre-committed before construction, CoreWeave raised prices 25% in July and reports 96% of revenue from take-or-pay contracts. Meanwhile Flexera measures **29% of cloud spend wasted** (2026, the first uptick in five years, AI-attributed) and Cast.AI observes enterprise GPU cluster utilization **as low as 5%**. **State the bridge whenever you use the 29%:** Flexera measures general IaaS/PaaS provisioning waste — idle, oversized and orphaned resources — **not prepaid-commitment forfeiture.** Committed AI capacity is the fastest-growing slice of that spend, and Finout's finding that no AI vendor discloses rollover treatment is what connects the two. Without the bridge the 29% is a borrowed number that a FinOps buyer will take apart in one question. The waste is entirely downstream. Your supply is not CoreWeave — it is CoreWeave's customers.

**S4 · The 2027–29 stranded pool is enormous and on a clock.** NVIDIA Rubin delivers up to 10× lower cost-per-token versus Blackwell. Contracted Hopper fleets become uneconomic while the **dollar commitments survive**. Every enterprise that signed a three-year take-or-pay in 2025 is holding an obligation that will be worth a fraction of face by 2028. That is the inventory, and it does not exist yet — which means the venue that is already operating when it arrives wins it.

**S5 · One instrument is already exchange-compatible.** **OpenAI's Guaranteed Capacity** — up to 1B tokens/minute, one to three year terms, **not model-locked, portable across model families and clouds.** It is the only "Savings Plan for AI" structure in existence and the only commitment vehicle whose design does not obviously prevent transfer. If anything trades first, it is this.

**S6 · The IPv4 lesson gives you the argument that flips a provider from hostile to cooperative.** ARIN and the RIRs chose to *legitimize* transfers rather than fight them, and the market works: 752 transactions, ~$60.6M, in 2024. And crucially, **registry policy liberality determines where liquidity migrates.** RIPE — 24-month hold, no needs test — absorbed +6.8M addresses in 2025. LACNIC, which bans leasing, had its steepest-ever outflow. AFRINIC, which permits no inter-RIR transfers, is effectively isolated.

Translated into the sentence you say to a provider's VP of Revenue: **"Transferability is not a leak in your commitment product. It is the feature that makes customers willing to sign a bigger one. Whichever of you makes commitments transferable first will win the commitment demand."** That is a revenue argument, not a plea, and it is the only version of this conversation that has ever worked in any analogous market.

**S7 · Arbinet's actual innovation is available off the shelf.** Arbinet made a non-fungible good tradeable by **independently measuring route quality for every seller** and matching on quality-then-price. The equivalent primitives for inference now exist: **LLMmap** and **KBF (Knowledge Boundary as Fingerprint)** for model identity, continuous throughput/TTFT/latency probing, benchmark-floor grading, and **TEE attestation** (NVIDIA H100 confidential computing) where the provider supports it. Nobody in this market is running them as an exchange function.

**S8 · StubHub's trust move is available too, and it is the thing the grey market structurally cannot copy.** FanProtect — delivery guaranteed by the venue, refund for invalid tickets — is what converted resale from street sales to a managed market. **StubHub underwrote the trust problem itself rather than asking the issuer for permission.** A compliant venue can never beat a fraud relay on price. It can only sell what the relay cannot: enforceable recourse for non-delivery, auditable provenance for procurement, and legal defensibility.

**S9 · Nord Pool's imbalance settlement is the most transferable mechanism in the research.** Failure to deliver has an **automatic financial consequence at a published imbalance price, rather than a lawsuit.** That single design choice is what makes a non-storable good tradeable without litigation, and it is directly implementable in software.

**S10 · EPİAŞ is a sequencing template that a Turkish founder can point at.** Balancing mechanism 2006 → hourly day-ahead 2009/2011 → **intraday 2015** → gas spot 2018 → **futures 2021**. Physical spot first, financial derivatives six years later, never the reverse — and EXIST provides counterparty guarantee. Every successful exchange in the research took this path. None started with the derivative.

**S11 · The CFTC comment window is the highest-leverage free action available to you, and it closes in 55 days.** Docket **CFTC-2026-1850**, RIN 3038-AF77, 91 FR 54259. Comments due **20 October 2026**. Twenty-three lettered questions on cash markets, market oversight, customer protection, and perpetual futures. The Commission has publicly stated that the absence of a transparent standardized spot market is the obstacle — and Chairman Selig said *"America cannot win the AI race without a robust derivatives market for compute."* A well-drafted comment letter describing a price-formation and standardization methodology costs nothing, is permanently public, positions T&E as infrastructure rather than as a target, and may shape the index standards you would otherwise have to retrofit to.

**S12 · Emerging-market demand is a genuine surplus, correctly framed.** It converts capacity worth **$0 at expiry** into **$0.20–0.40 on the dollar**. That is the easiest sale in the world to a seller — "recover something from a total loss" beats "get a better price" every time. And the demand is real: Turkey needs roughly 4–8× cheaper to reach US-equivalent affordability, India and Nigeria 10–20×. Providers have already conceded the principle by shipping cheap regional **consumer** tiers — they have simply never extended it to the API layer. That gap is the arbitrage, and it is legitimate when the capacity is legitimately sourced.

**S13 · The lease-classification obligation is genuinely mandatory, and the population is filing-verified and enormous.** Unlike the onerous-contract test, this one is not arguable. **IFRS 16.59(b)(iv) requires disclosure of "leases not yet commenced to which the lessee is committed"** — the most reliably enforced measurement-and-disclosure obligation anywhere in this area. **Microsoft disclosed $329.1bn** of additional leases, primarily datacentres, not yet commenced, commencing FY2027–FY2033 (FY2026 10-K). **Meta disclosed $278.99bn** of operating and finance leases not yet commenced, and **separately $349.31bn of non-cancelable contractual commitments including third-party cloud capacity, with $53.52bn falling due in 2026 alone** (10-Q, 30 Jun 2026). And the anchor that deserves its own sentence: **CoreWeave's $60.7bn of remaining performance obligations is, by definition, $60.7bn of purchase obligations sitting in customers' footnotes** — up from $15.1bn a year earlier, ~5-year weighted-average term, take-or-pay (FY2025 10-K). That is a top-down, filing-verified anchor for the committed-capacity market, **far harder than any bottom-up estimate in this package** — use it in preference to them. The product this implies is a classification tool: IFRS 16 B20 / ASC 842 identified-asset and right-to-direct-use tests over a portfolio of compute contracts, producing the uncommenced-lease disclosure. Mandatory, auditable, recurring annually, and it needs exactly the contract-terms dataset T&E Register already ingests. Specified as a named Layer 0 product line in `05-prd.md`.

---

## Part 3 — The rebuilt company

> **T&E builds the price of compute.**

**That sentence is the company, and externally it is the only sentence.** Everything below is *how* — the method, not the product line. An earlier draft of this section described four sequential products, and that framing invites the objection it should be pre-empting: nobody funds a two-person team that says it is doing four things. Stripe says *"payments infrastructure"* and does not recite its API, dashboard, fraud, lending and banking products, although it has all of them. Same discipline here.

| | Not a | But |
|---|---|---|
| **Register** | product line | **how we get the data** — nobody publishes commitment terms, so we read them |
| **Desk** | business unit | **how we get the prints** — a market's first trades are always brokered by people |
| **Index** | separate company | **the output.** The thing being built |
| **Venue** | a second product | **what the Index becomes** once enough counterparties repeat |

**Externally: one sentence. Internally: three activities.** The enumeration below is operating detail and belongs in an operating conversation. It does not belong on a slide, in an application answer, or in a first meeting.

**And the four are a flywheel, not a queue.** The original plan ran Register → Desk → Clear → Index strictly in order. That is wrong, and `../diger/01-V3-the-flywheel.md` §2 supersedes it: each activity supplies the scarce input to the next, and the loop closes. **Exposure data → brokered trades → prints → index credibility → venue flow → more prints.** The months attached to each layer below are the point at which it carries revenue, not a gate on when work on it may start.

**The unlock that makes the loop turnable without a venue** (V3 §3): **the Desk generates index-grade prints without a venue and without financial settlement.** A brokered bilateral deal — a stranded Azure PTU commitment restructured or reassigned with Microsoft's consent, at a price both sides agreed — is an arm's-length transaction in the physical market, which is exactly what IOSCO Principle 8 puts at the top of its data hierarchy: *concluded and reported transactions.* So **you do not need provider consent for a marketplace in order to start.** You need consent for **one deal at a time**, which is a normal commercial conversation, not a policy change. The venue comes later, when repeat counterparties make routing them through a book cheaper than phoning them.

The governing principle from the Bank of England still holds and still constrains this: liquidity is a consequence, not a cause. The flywheel does not seed an order book — it manufactures hedging demand and real prints first, which is the input the evidence says actually compounds. This is the Nord Pool / EPİAŞ / EU ETS sequence, compressed and closed into a loop.

The governing principle comes from Corkish, Holland & Vila at the Bank of England, and you should tattoo it somewhere: **"Liquidity is a consequence rather than a cause of contract success."** You cannot subsidise your way to a market. What compounds is *hedging demand*; liquidity follows it. Any plan whose first move is "seed the order book" is asserting a causal arrow that a century of evidence says runs the other way.

### Layer 0 — **T&E Register**  ·  months 0–9  ·  *you cannot trade what you cannot measure*

**Product.** A read-only integration across a customer's AI spend — provider billing APIs, gateway logs, cloud cost exports, PTU/Provisioned Throughput/GSU reservations — producing four numbers that literally nobody has today:

1. Total committed AI spend and its expiry schedule
2. Projected consumption against that commitment
3. **Projected stranded value, and the date it becomes worthless**
4. Effective realised price per unit of capability, normalised across providers

**And the half that carries the compulsory demand: the price-spread engine — committed effective rate versus forward market rate for equivalent grade, region and data class across the remaining term.** The stranding forecast answers *how much capacity will you fail to consume*; the spread engine answers *is what you are paying above the market*, and it is the latter that turns a fixed-rate commitment sitting above a falling market into an IAS 37.68 provision question **at 100% utilisation, with no waste at all** (Part 9, Tension 3). **Build it alongside the stranding forecast, not after it** — same ingest, same contract-terms dataset, and it is the number that points the customer at Layer 3 rather than at a cost-savings report. This changes the Layer 0 priority order in `05-prd.md`.

**Why it sells on day one.** 29% of cloud spend wasted and rising for the first time in five years. 30% of organisations cite cost unpredictability. Every AI commitment instrument in existence manufactures stranded inventory, and *no vendor discloses whether it rolls over*. This is a FinOps product with an obvious buyer, an obvious ROI, and no competitor who has specialised.

**Why it is legally trivial.** No credits touched. No money held. No provider permission required. No transfer of anything. Nothing in Part 1 applies.

**Why it is strategically the whole company.** Three reasons, and this is the part to get right:

- **It manufactures the hedging demand.** Every customer becomes a known, quantified, dated exposure — who is long capacity, who is short, how much, and when it expires. This is *not* the same as an order book, and an earlier draft of this document overclaimed when it said it was: a Register customer's stranded PTU is inventory that cannot be listed without provider consent (see Part 9, Tension 1). What Layer 0 produces is the **exposure register** — and per Corkish, Holland & Vila, hedging demand is the *input* and liquidity is the *output*. Manufacturing the input is the correct thing to build first. The AWS RI Marketplace had both sides from day one because AWS already owned them; T&E assembles one side privately and earns the other.
- **It is the MRV layer, and the EU ETS lesson says you build MRV *before* the market.** Phase I of the ETS was explicitly a test period to "establish the necessary infrastructure for monitoring, reporting and verification." Every synthetic commodity that reached liquidity built verification first.
- **It produces the transaction-anchored price series** that IOSCO Principle 7 requires of any credible benchmark: data *"anchored by observable transactions entered into at arm's length."* Silicon Data and Ornn are today building indices from **posted rates that providers themselves administer** — which the CFTC criticised by name in the Federal Register. An index anchored in real consumption telemetry plus real venue prints is materially better than what exists.

**Revenue.** SaaS plus basis points on spend under management. Portkey reached $180M+ of spend under management before being acquired; that is the shape.

### Layer 1 — **T&E Desk**  ·  months 6–18  ·  *reclamation, not resale*

Once you can see stranded commitments, the first trade is not peer-to-peer. It is:

**(a) Restructure with the provider.** Azure reservations can be exchanged (region, term, deployment type, payment option) — **but not indefinitely.** **The cliff is dated:** microsoft's exchange-and-refund policy states that *“starting february 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date”* — and **1 february 2027 is model month m6, not m18**. So the Azure exchange play is a **wasting asset**, not a permanent Layer 1 line: after M6 it degrades to one final exchange for pre-cliff purchases and nothing for the rest. That is a reason to sell it hard now, not a reason to drop it. Vertex GSU scope can change. OpenAI's Guaranteed Capacity is portable across model families and clouds. Anthropic enterprise Order Forms are negotiated — and procurement advisors already recommend contracting the overage rate explicitly and securing "the right to true up into the committed tier." **All of this is legal, all of it is service work, and none of it requires anyone's permission.**

**(b) Reallocate internally.** Move surplus commitment across the customer's own business units, subsidiaries and workloads. Zero legal risk, immediate measurable value, and it is only possible because Layer 0 made the surplus visible.

**(c) Provider-consented reassignment,** where you have negotiated it — which is what Layer 1 is really for.

**The strategic point.** This is where you build the provider relationships, and you arrive in the room as **the party that increases their commitment renewal rate**, not as the party reselling their product. That is the flip described in S6. The Ticketmaster arc — sue, then co-opt (MLB made StubHub its official reseller in 2007), then compete-and-capture — is the pattern for how issuers move, and the trigger is always the same: the issuer realises the secondary market is *creating* primary demand rather than cannibalising it.

**Revenue.** Success fee on value recovered, 10–20%. No inventory, no custody, no principal risk, high margin. This is also the honest answer to "what do you do for eighteen months while you have no liquidity" — you run a desk, exactly as Arbinet ran Amerex and exactly as SF Compute brokered deals before building the order book.

### Layer 2 — **T&E Clear**  ·  months 12–30  ·  *standardise the unit and guarantee delivery*

Now you define what trades, and you underwrite it. Full specification in Part 4 and in the separate Market & Contract Specification document. The four mechanisms:

1. **A graded contract unit** — reserved throughput over a delivery window at a measured capability grade, not "tokens of model X."
2. **Venue-measured quality** — continuous fingerprinting and benchmarking as an *exchange function*, not a buyer function. This is Arbinet's route-quality rating, rebuilt for inference.
3. **Automatic imbalance settlement** — non-delivery resolves at a published imbalance price, not in court. This is Nord Pool.
4. **A venue delivery guarantee** — T&E makes the buyer whole on grade or delivery failure and pursues the seller. This is FanProtect, and it is the one thing a fraud relay structurally cannot offer.

### Layer 3 — **T&E Index**, then the exchange  ·  months 24–48

Publish the reference price. IOSCO-compliant: transaction-anchored inputs, published methodology, documented hierarchy of inputs, an oversight function with genuine challenge, a cessation policy, a five-year audit trail, and a code of conduct for contributors.

**Monetise the data and the licensing, not the flow.** This is the Baltic Exchange model, and it is why the Baltic survived 280 years while the exchanges built on top of it changed hands repeatedly. It is also a business with a **turnover multiplier** — the one thing L14 says the delivered-capacity business lacks. CME's H100 futures need an index. So do ICE's. So does every enterprise trying to benchmark procurement.

The exchange follows the index. Never the reverse.

### The Turkey story, framed correctly

Do not pitch Turkey as a market. Pitch it as three things it genuinely is:

1. **The demand aggregation beachhead.** The buy side that converts $0-at-expiry into $0.20–0.40. Turkey, then MENA, India, SEA — 180M developers globally, India adding 5.2M in one year, Turkey named among the fastest-growing. Providers already conceded regional pricing at the consumer tier.
2. **A regulatory proving ground with a template.** EPİAŞ is a state-sponsored exchange that sequenced spot → intraday → futures over fifteen years, provides counterparty guarantee, and is understood by every Turkish institution you will need. You can build and test clearing mechanics in a jurisdiction you understand before you touch the CFTC perimeter.
3. **A cost structure that makes an eighteen-month unmonetised measurement phase survivable.** This is a real advantage and YC understands it.

---

## Part 4 — What actually trades

The single most important design decision in the company. Get it wrong and nothing else matters — see L8, where a well-designed *contract* on a badly-chosen *good* killed an entire category.

**Reject: "1M tokens of model X."** Fails fungibility (13 attributes, 44× spread). Fails durability (the referent evaporates in 3–6 months). Fails CFTC Appendix C's deliverable-supply test, which explicitly excludes supply *"committed for long-term agreements."*

**The unit:**

> **G-grade sustained throughput, delivered in window W, under data class D, in region R.**

Where:

- **G (grade)** is a *measured capability band*, defined by benchmark floors and continuously re-measured by the venue — not a model name. This is exactly how crude oil is graded (WTI: sulphur ≤0.42%, API gravity 37–42°) and it is what makes a barrel from any of a dozen fields deliverable against one contract. Grade-referencing rather than model-referencing is what survives SKU churn. Touchmark's "best-in-class" contract is the same insight; grade bands generalise it.
- **W (window)** is the delivery period. Perishability is *absorbed into the contract definition*, exactly as electricity does it: "1 MW delivered continuously during hour 14:00–15:00 CET in bidding zone NO2" is a commodity; "an MWh" is not.
- **D (data class)** covers zero-retention, training opt-out, residency, and certification. This is not a footnote — it is what makes the contract sellable into enterprise procurement, and it is the axis on which the grey market cannot compete at all.
- **R (region)** is the delivery point, the analogue of Henry Hub or a nodal LMP.

**Two settlement modes, and you need both:**

- **Physical.** The provider delivers to the buyer under the buyer's own agreement. T&E never holds the credit, never transfers a key, never appears in the token payment chain. This is the Anthropic BYOK carve-out, which is written down: usage is permitted where *"the resulting usage is billed to the key owner under their agreement with Anthropic… and is not resold or intermediated."* The discriminator is the billing relationship, not the architecture.
- **Financial.** Cash-settled against the T&E Index. **Nothing transfers, so nothing can be revoked** — this is the escape hatch from L7 (airline miles), and it is exactly what Forward Freight Agreements do.

**And the three enforcement mechanisms, which are the actual product:**

1. **Continuous grade surveillance.** LLMmap/KBF fingerprinting, throughput and TTFT probes, benchmark sampling — run by the venue on every seller, continuously, with results public. Arbinet's *"we independently monitor and update the route quality rating of our sellers."*
2. **Imbalance settlement.** Grade or delivery failure resolves automatically at a published imbalance price. No lawsuit, no arbitration, no relationship damage.
3. **Venue guarantee.** T&E makes the buyer whole and pursues the seller. Arbinet paid sellers before collecting from buyers and covered ~88% of trading revenue with third-party credit facilities; StubHub built FanProtect. Both worked, and both were unilateral — neither asked the issuer for permission.

---

## Part 5 — Competitive position

| Player | What they own | Where you fit |
|---|---|---|
| **OpenRouter / Stripe** ($7.5B) | Demand aggregation, 8–10M developers, the rankings dataset, the stealth-model launch channel, and now the flow of funds | Do not compete. The toll is 0% at Vercel and Cloudflare. You are not a router. |
| **Touchmark** (YC S26, 12 days old) | The forward contract, an RFQ board, supply-side inventory, ex-CFTC counsel | **They need an index to settle against and a way to verify delivery.** So does CME. So does ICE. Be the layer beneath, not a worse version of the same layer. |
| **Silicon Data / CME** (futures announced 5 Oct, pending regulatory review) | GPU rental indices on Bloomberg tickers, an LLM Token Expenditure Index (SDLLMTK), a listed-futures partnership | Their indices are built from **posted rates providers administer** — criticised by the CFTC in the Federal Register. Yours would be transaction- and telemetry-anchored. That is a real, defensible difference. |
| **Ornn / ICE** | A transaction-printed compute index | Same. And note Ornn and Silicon Data **disagree materially on the same GPU on the same day** — benchmark convergence has not happened, and settlement risk is currently unmanageable. That is an opening. |
| **Vectoral** | Fingerprinting and blocking resale traffic, sold to providers | **A potential partner, not a competitor** — if your inventory is legitimate, their attestation is your quality guarantee. Talk to them. |
| **SF Compute** ($40M, ~$300M) | A working continuous limit order book for GPU nodes, physical delivery, resaleable positions, ~10% take | The proof the model works, and the source of the best operating lessons. Different asset (nodes, not inference). |
| **Grey relays** | Price | Cannot offer recourse, provenance, or a DPA. You will never beat them on price and must never try. |
| **FinOps incumbents** (Finout, Vantage, CloudZero) | Cloud cost visibility | They have not specialised in AI commitment stranding. Finout literally published the gap. Layer 0 is a land-grab with a closing window. |

---

## Part 6 — Scored against the formal criteria

The base rate is brutal: **64% of financial futures contracts launched 1975–1982 failed** (Deborah Black, 1985 — not Fischer Black). Ten gates; a zero on gates 1–5 is fatal on its own. Bandwidth-2001 scored zero on five of them.

| # | Gate | T&E as originally framed | T&E rebuilt |
|---|---|---|---|
| 1 | **Fungibility** | **0** — 13 attributes, 44× spread, no grading | **2** — grade bands + venue measurement, the crude-oil solution |
| 2 | **Delivery inside the tenor** | **1** — instant technically, but 45.83% of audited relay endpoints failing model-identity verification | **2** — instant delivery, continuous verification, imbalance settlement |
| 3 | **Two-sided hedging demand** | **1** — was 0 a year ago | **2** — Sonnet 5 +50%, DeepSeek increase, H100 1-yr +56%, CoreWeave +25% |
| 4 | **Deliverable supply** | **0** — non-transferable by contract; Appendix C excludes committed supply | **1** — small today ($0.5–1.5B legal), large and dated from 2027 (Rubin/Hopper) |
| 5 | **Competitive cash market** | **0** — three vendors are ~88% of enterprise spend | **1 at the family level — but this gate scores *per grade*, and G1 scores 0** (G3/G4: **2**). ~88% of enterprise spend sits with three vendors, so the frontier independent-family count is three against a population rule requiring five. **G1 therefore does not launch.** Improves as open-weight hosting fragments the sell side |
| 6 | **Transaction-anchored price series** | **0** — none exists | **1 → 2**. Layer 0 manufactures exactly the right input, but nine points on five prints each is an **assessment**, not a transaction index, and doc 04 §8.3 requires it labelled as one. **A 2 only once the index clears its data-sufficiency threshold without escalation, sustainably** — earned, not assumed |
| 7 | **Better than the cross-hedge** | n/a | **Unscored until demonstrated.** No substitute instrument exists today, and from the CME listing a crude one does. The defence — that token price embeds model-efficiency gains, the largest term and wholly absent from a GPU-rental index — **must be demonstrated empirically before this gate is claimed.** Silber's commercial-paper futures, killed by T-bill cross-hedging, is the warning |
| 8 | **Speculator economics** | **0** | **1** — improves once CME/ICE contracts give a correlated neighbour for spreads (CME's listing is announced for 5 Oct 2026, pending regulatory review) |
| 9 | **Seller-side incentive alignment** | **0** — providers actively hostile | **1** — the IPv4/RIPE argument gives them a revenue reason to say yes |
| 10 | **Institutional readiness** | **0** | **2** — Stripe Connect, IOSCO-compliant index, CFTC comment on record |

The original framing fails five fatal gates. **The rebuild carries no fatal zero at the family level — but it carries one at the grade level: gate 5 scores 0 for G1, and G1 therefore does not launch.** That is not a rounding note. A zero on gates 1–5 is fatal on its own, and the honest statement is that the frontier grade fails the fatal band today and lists only when its population rule passes. G2 is the launch workhorse; G3 and G4 pass gate 5 comfortably; G1 is specified so the ladder is complete and so the population test has something to fail against.

Two further scores are earned rather than claimed. **Gate 6 is a 1, not a 2**, until the index clears its data-sufficiency threshold without escalation for a sustained period — until then it is an assessment and must be labelled one. **Gate 7 is unscored**, because the argument that token price embeds model-efficiency gains absent from a GPU-rental index is a hypothesis with a testable prediction, and it has not been tested. Score it when the data says so.

**Aggregate: 13 of 18.** Nine gates carry a score and gate 7 does not, so the denominator is 18 rather than 20. Gate 7 is excluded rather than zeroed — an untested defence is not the same as a failed one — and it must not be folded into the total until the empirical test has run. Reporting 15/20 by scoring gate 7 a 2 claims the very thing the note under it says must be demonstrated first.

Otherwise the rebuild is weakest exactly where the timeline says it should be weak — deliverable supply (gate 4) is small until 2027, which is why Layers 0 and 1 have to pay the bills until then. **Doc 04 §10 carries the authoritative grade-level scoring; this table must not diverge from it. The two were reconciled on 26 August 2026 — gate 7 unscored, aggregate 13 of 18 — and the reconciled figures are the ones above.**

---

## Part 7 — Pre-mortem: how this dies

Write these on the wall.

1. **You build the exchange first because it's the exciting part.** You spend eighteen months on matching engines, launch to an empty book, and discover that liquidity is a consequence, not a cause. *Mitigation: Layer 0 ships first, no exceptions.*
2. **A provider sends a cease-and-desist and your customers' production traffic stops.** Enforcement in this market is self-help — instant, unappealable, and it hits your customers, not you. *Mitigation: never hold credits, never transfer keys, never appear in the token payment chain. Physical settlement goes provider→buyer under the buyer's own agreement.*
3. **Your growth team writes "lock in today's prices before they rise" and you've manufactured Howey evidence.** *Mitigation: binding marketing-constraints policy, signed by whoever runs growth, before the first campaign.*
4. **Stripe de-risks you at month eighteen.** They own your nearest competitor and their AUP was not written for order books. *Mitigation: NDA conversation with Stripe risk in month one, and a named alternative (Adyen for Platforms, Trolley) tested by month six.*
5. **Fraud enters through the seller side and destroys the venue's name in one incident.** *Mitigation: KYB on every seller, provenance attestation on every listing, no anonymous supply ever, and the discipline to refuse cheap inventory. If a listing is **60% below the prevailing T&E index for the same (G,R,D)**, it is stolen. State the baseline every time: "60% off" against a provider's on-demand list price is not a signal at all, because doc 08 §2.4 puts legitimate prepaid acquisition at roughly **0.30 × on-demand list**.*
6. **Touchmark or Silicon Data ships the index first and yours never gets adopted.** An index nobody settles against is a blog. *Mitigation: file the CFTC comment by 20 October; get two named anchor institutions to reference the methodology before you publish v1.*
7. **You are still pre-revenue at month eighteen because Layer 0 was harder to sell than it looked.** *Mitigation: Layer 1 desk revenue starts at month six and is services-shaped — it should carry the company.*
8. **The 2027 Rubin stranding doesn't materialise** because providers absorb it through renegotiation. *Mitigation: this is the real thesis risk and it is not fully mitigable. Watch it quarterly. If commitments get renegotiated rather than stranded, T&E Register is still a business and the exchange thesis has to be re-underwritten.*

---

## Part 8 — What to do in the next 55 days

The CFTC window closes 20 October. Everything below is dated against it.

| By | Action |
|---|---|
| **Week 1** | Read Docket CFTC-2026-1850 (91 FR 54259) end to end — all 23 questions. Decide which you can answer with data. |
| **Week 1** | Retain Turkish counsel on payments/e-money perimeter, and a US firm on CEA §2(c)(2)(D) and the comment letter. This is the one place not to economise. |
| **Week 2** | NDA conversation with Stripe risk. Ask directly whether an order book with resale of previously-purchased capacity is inside their AUP. |
| **Week 2–3** | Build and ship T&E Register v0 — read-only, **partner #1 only** (`14-yc-roadmap.md` W3). **Three connected partners is the week-8 bar, not a week-4 deliverable**; #2 and #3 keys land in W3–W5. Turkish enterprises with existing Azure/AWS/GCP AI commitments are the easiest first call. |
| **Week 1** | Write and sign the marketing-constraints policy. One page. Binding. **Before a single outreach message leaves the building** — week 1 sends 55 emails, and a policy written in week 3 polices none of them (`07-go-to-market.md` §11 W1). |
| **Week 4** | First conversation with a provider — Azure CSP is the cheapest legitimate path in existence (**$1,000 of trailing 12-month CSP revenue** for indirect-reseller status). Lead with the S6 argument, not with a request. |
| **Week 5** | Draft the CFTC comment letter and finish the source table. |
| **Week 6** | Counsel review returned and resolved. |
| **Week 7 (target Tue 13 Oct)** | **File it.** Publish it. This is free, permanent, public positioning as infrastructure. **20 October is the receipt deadline, not the target** — filing on the 19th or 20th leaves a one-to-two-day margin on the only unrepeatable asset on this calendar. Week 8 is buffer. |
| **Ongoing** | Ten design-partner conversations. The question is not "would you buy cheap tokens." It is *"how much AI commitment do you hold, when does it expire, and can you tell me today how much you'll strand?"* Nobody can answer. That silence is the product. |

---

## Part 9 — The tensions this plan has not resolved — two now resolved, two more found underneath

An adversarial pass over this package found **four** places where the argument does not close; working them surfaced **two more** underneath, for six in total. They are here rather than buried, because a YC partner will find all six and the founder should get there first.

**Status as of 26 August 2026.** Tensions 1 and 2 were resolved in this document. **Tensions 3 and 4 have since been resolved in `13-resolving-the-open-tensions.md`** — and working them surfaced two further tensions that were hiding underneath, added below as **Tension 5** (venue/benchmark conflict) and **Tension 6** (the desk cannibalises the venue). The original statement of each problem is left intact, because naming them is the point; the resolution is appended, not substituted.

### Tension 1 — The cold-start claim was doing work it cannot do

**The problem.** The compliance architecture admits a listing onto the venue only if it is (a) provider-originated, (b) originated by a sanctioned reseller, or (c) a provider-consented reassignment with written evidence. A Register customer's stranded Azure PTU, Bedrock Provisioned Throughput, Vertex GSU or OpenAI Order Form commitment is category (c) and nothing else — it needs per-transaction consent from a provider that has not agreed to give it. So "Layer 0 is the order book" was false: Layer 0 assembles inventory the venue's own rulebook refuses.

**The resolution, and it is a better plan than the one it replaces.** Separate the two problems that were being conflated.

- **Stranding recovery is a services problem, not a venue problem.** It is inherently bilateral and provider-mediated, and it stays at Layer 1 — the desk — until a provider consents. That is fine. It carries a 10–20% success fee, needs no liquidity, needs no permission, and it is the BD engine that eventually earns the consent.
- **Price-risk transfer is a venue problem, and it needs no provider at all.** A cash-settled forward between two T&E members referencing the T&E Index involves no transfer, no credit, no key, and therefore nothing a provider can revoke. This is escape hatch (b) from L7, and it means **Layer 2 launches financially settled and eligible-counterparty-only, not physically settled.** Physical delivery opens later, when Layer 1 has produced the consent that makes it lawful.

**Be honest about what this costs.** Cash settlement hedges the *price* of stranding; it does not *recover* the stranded capacity. A holder who sells forward still strands the physical capacity — they have only fixed what it was worth. Recovery still requires a physical transfer, which still requires consent. So the sequencing is: **Layer 1 recovers value bilaterally, Layer 2 transfers price risk financially, and only the union of the two — once providers say yes — becomes the market that was originally described.** Anyone who tells you the venue solves stranding on day one has not read the terms.

The consequence for the model: Layer 2's launch supply is not the Register book. It is providers and sophisticated counterparties taking the short side of a financial contract. That is a harder sale and it should be underwritten as such.

**Strengthened, 26 Aug 2026 — `../diger/01-V3-the-flywheel.md` §3.** The resolution above is correct and is now materially stronger than when it was written, because it was still treating provider consent as a gate on the *index* as well as on the venue. It is not. **A deal the T&E Desk brokers bilaterally, with the provider's written consent for that transaction, is a concluded arm's-length transaction — and therefore an index-grade print, with no venue and no financial settlement anywhere in the picture.** IOSCO Principle 8 ranks concluded transactions at the top of the input hierarchy; nothing in it requires the transaction to have occurred on a venue. So the sentence "Layer 0 assembles inventory the venue's rulebook refuses" remains true and remains the right correction, but it no longer implies the index has to wait. **Consent is needed one deal at a time, which is a commercial conversation, not a policy change** — and each of those conversations produces a print. That is the whole bootstrap: see `04-market-and-contract-specification.md` §8.3.

### Tension 2 — Supply cannot be both tight enough and loose enough

**The problem.** The thesis leans on the sell side being sold out — 1% vacancy, 92% pre-committed, CoreWeave up 25%. But if capacity is that scarce, a holder with surplus commitment has a *better* outside option than discounted resale: consume it, or roll it, because a capacity-constrained provider actively wants that renewal. And when Rubin loosens supply in 2027–29, the surplus becomes abundant precisely when it is worth least, because buyers can simply buy fresh capacity cheaply. That is the gift-card failure mode — *the spread is capped by a visible substitute* — arriving on schedule.

**The resolution.** The two regimes are sequential, and they call for two different products. The company should be designed to survive the transition rather than to bet on either state.

| | Tight regime (now → ~2027) | Loose regime (2027 →) |
|---|---|---|
| What is scarce | Capacity | **Certainty** |
| What T&E sells | **Information** — you are about to strand money, and the provider will renegotiate if you ask | **Price certainty** — a forward price for capacity you will need |
| Layer | 0 and 1 | 2 and 3 |
| Revenue shape | SaaS + success fee | Take rate + index licensing |
| Needs liquidity? | No | Yes |
| Needs provider consent? | No | No (financial settlement) |

The move that matters: **in the loose regime the product is not a discount, it is a forward price.** Forward Freight Agreements do not trade at a discount to spot freight — they trade at a forward price, and the venue earns on risk transfer rather than on arbitrage. A forward price has no visible substitute to be capped by, which is exactly why the gift-card ceiling does not apply to it and does apply to discounted resale.

Which produces the sharpest conclusion in this document: **the discount-resale business — the original idea — is the one product that works in neither regime.** In the tight regime holders have a better option than selling cheap. In the loose regime the spread compresses to nothing. That is not a coincidence; it is why the market has never formed, and it retroactively justifies every page of Part 1.

### Tension 3 — Every sequencing precedent had a legal mandate. T&E has none.

> **Status: RESOLVED — see `13-resolving-the-open-tensions.md`, Tension 3.** Five private substitutes for a statute, and the strongest is not the one assumed below.

**The problem.** Nord Pool, EPİAŞ and the EU ETS are cited throughout as the template — physical spot first, derivatives later. All three worked because a government manufactured compulsory demand: unbundling statutes, state sponsorship, a surrender obligation backed by a €100/tCO₂ penalty. T&E copies the sequence from three markets whose sequencing worked because of the one ingredient it cannot replicate. And T&E's own gap between physical and index is eighteen months, not six years.

**The partial resolution — three private substitutes, none as strong as a statute.**

1. **Anchor buyers contracting into the standard.** Get three to five named enterprises to write "priced against the T&E Index" into a real procurement contract. Private compulsory demand, and the only one of the three that is fully in your control.
2. **A listed derivative settling against your index.** If CME or ICE ever settles a contract against the T&E Index, every participant in that contract is compelled to care about your methodology. This is why the CFTC comment letter matters out of all proportion to its cost — it is the cheapest possible step toward being the reference someone else settles against.
3. **The free-inventory move.** The EU ETS's fastest bootstrap was giving away the initial stock. The private analogue is giving away the measurement: the compulsory thing is not the trade, it is the **reporting standard**. If every enterprise's board pack reports committed AI spend in T&E's normalised unit, the index has demand before it has volume.

**And the honest risk, stated plainly:** none of these approaches the force of a statutory obligation. If the standard is not adopted, Layer 3 never happens, and T&E is a good FinOps company with a good desk attached. That is a real, survivable, unexciting outcome — a $30–50M-revenue business rather than a category — and it should be named in front of investors rather than discovered by them.

**The resolution, in three sentences.** The three substitutes above were extended to five and re-ranked, and the ranking inverted: the strongest private compulsion is the **onerous-contract *price* test under IAS 37.68** — a multi-year fixed-rate commitment sitting above a falling market is onerous **at 100% utilisation**, and testing it requires comparing committed rate to forward market rate, which requires a market price that does not exist. **Compulsory demand therefore attaches to T&E Index, not to T&E Register**, joined by the genuinely mandatory IFRS 16.59(b)(iv) uncommenced-lease disclosure (see **S13**). **Never say "your auditor will require this"** — US GAAP has no general onerous-contract model, IFRS demands an assessment rather than a measurement, IAS 37.68 caps any provision at the termination fee, and no public company has ever taken such a charge on AI capacity — say instead *"when your committed rate goes above market this becomes a provision question, and you will need a defensible number; there is no market price today, and we publish one."* The residual risk stated above is unchanged and stays in every investor conversation.

### Tension 4 — The buy side is asserted, not built

> **Status: RESOLVED — see `13-resolving-the-open-tensions.md`, Tension 4.** The two-sided book was hiding inside the Register the whole time.

**The problem.** Layer 0 originates one side of the market: commitment holders, who are structurally long. The financial model hard-codes buyers at a fixed 3.1× multiple of sellers with no funnel, no CAC and no channel, and the GTM plan is entirely sell-side. This is the mirror image of the critique this package levels at Touchmark.

**Where the buy side actually comes from, ranked by how much I believe each:**

1. **The same Register customers, on the other side of a different grade.** A company long on Claude commitment and short on cheap open-weight throughput is both a seller and a buyer. Cross-grade exposure is the most credible source because the customer is already acquired. **This should be modelled explicitly and is not.**
2. **Providers and neoclouds as natural shorts** in the financial market — they hold the capacity and have every reason to sell certainty. This is also the BD conversation, so it compounds.
3. **Emerging-market demand aggregation** — the $0-at-expiry to $0.20–0.40 conversion. Real, and the strongest *moral* argument in the business, but it is the weakest-evidenced and it needs physical delivery, which needs consent.

**Action:** a buy-side GTM has to exist before Layer 2 GA, and does not today. Treat that as a gap in this package, not as something the package solved.

**The resolution, in three sentences.** The exposure register is *already* two-sided: nobody is simply "long capacity" — enterprise LLM spend splits roughly Anthropic 40% / OpenAI 27% / Google 21% and almost nobody commits to all three, so the typical Register customer is **long a committed grade and short an uncommitted one simultaneously**, and the product reveals both legs on the same screen at ~zero incremental CAC. That makes sources 1 and 2 a **consumer-hedger and a producer-hedger** — the classic commodity pairing — which means T&E's early market is not speculator-dependent, a point the package currently under-claims. Two operational rules follow: the RFQ quote panel is a **broker function and never a dealer one** (T&E solicits, routes, and never quotes as principal), and the metric that predicts whether the venue lives is **two-sided coverage** — the share of RFQs receiving two or more independent quotes — because Arbinet's members grew 74% while volume grew 6%, and rising membership against flat coverage is the signature of a venue being disintermediated by its own users. Full ranking and the buy-side motion: doc 13, Tension 4, and `07-go-to-market.md`.

### Tension 5 — You cannot credibly run both the venue and the benchmark

> **Status: NEWLY IDENTIFIED, RESOLVED STRUCTURALLY — see `13-resolving-the-open-tensions.md`, Tension 5, for the full argument.**

**The problem.** T&E intends to operate a venue *and* publish the index that prices what trades on it — precisely the conflict both governing rulebooks single out. **CFTC Appendix C to Part 38** requires a listing venue to verify that an index provider *"utilizes business practices that minimize the opportunity or incentive to manipulate the cash-settlement price series,"* naming employee derivatives-trading prohibitions as the example. **IOSCO P3** requires conflicts be managed, mitigated **or avoided**; **P5** requires an oversight function that can *"review and provide challenge."* This gets more expensive to fix the longer it runs.

**The resolution, and it costs almost nothing if done early.** A separate legal entity for the index from first publication, not a division. An oversight committee with at least one member holding **no economic interest in venue volume** and a documented right to reject a methodology change. Documented, testable information barriers. A written employee-trading prohibition covering compute derivatives and anything settling against the index. The **Baltic Exchange** proves the shape works: its panel trades the physical market but is **not counterparty to the derivative**, and the administrator is separate from the traders. **Build-by date: before Layer 3 publishes anything, not when a regulator asks** — retrofitting reads as remediation. Requirements in `04-market-and-contract-specification.md` §8.4.1; month-one artefacts in `09-operating-plan.md`.

### Tension 6 — The desk cannibalises the venue

> **Status: NEWLY IDENTIFIED, RESOLVED BY DESIGN — see `13-resolving-the-open-tensions.md`, Tension 6.** The model and the comp plan both have to change.

**The problem.** Every dollar Layer 1 restructures or reallocates in place is a dollar that never clears on Layer 2. The desk recovers roughly 55% of stranded value bilaterally and the venue only ever sees what the desk could not fix, yet the financial model grows both lines in parallel with **zero substitution**. Worse, a desk compensated purely on gross recovered value has a standing incentive to keep flow off the venue — which is how a broker-owned exchange dies.

**The resolution.** The sequencing is still correct: the desk is not a competing revenue line, it is how you learn what the contracts say and which providers will engage, and you cannot design a tradeable contract without that. Arbinet ran a brokerage desk before an exchange; SF Compute brokered before it built a book. **Bilateral first is the normal path, not a detour.** Three changes follow. **(1)** Layer 2 notional is modelled **net of Layer 1 recoveries** (`06-business-model-and-financials.md`, correction A4). **(2)** Split the desk's variable comp between recovered value **and** venue-routed volume, so it is indifferent to where a deal clears (`09-operating-plan.md`). **(3)** Route by contract type, not preference: commitments whose **volume** is the problem go to the desk; commitments whose **price** has moved go to the venue, because a desk cannot fix a bad price — only a hedge can. That rule is non-discretionary, and it maps exactly onto the price-versus-volume distinction that resolved Tension 3.

---

## Appendix — The three sentences that should replace your current positioning

**Current:** *"An ad exchange, but for AI tokens."* — The ad-exchange analogy invites exactly the comparison you cannot survive: an intermediated market destroyed by undetectable fraud and quality substitution.

**Replace with:**

> **T&E is the clearing layer for AI compute.**
>
> Every enterprise now signs take-or-pay contracts for AI capacity it cannot forecast. Twenty-nine percent of it is wasted, and no vendor — not one — will tell you whether unused capacity rolls over or is forfeited. We measure it, we recover it, and we are building the venue where it clears.
>
> The regulator has already named the gap: *"compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions."* We are building the price formation.

---

## Change log — 26 Aug 2026

Four decisions taken on this date, each propagated across the package rather than recorded only here.

| # | Change | Where it lands |
|---|---|---|
| **1** | **The V3 flywheel is adopted as the governing strategy.** Register → Desk → Index → Venue is a closed loop in which each activity supplies the next's scarce input, not a strict queue. Part 3's sequencing is superseded by `../diger/01-V3-the-flywheel.md`; the layers survive as activities and as the revenue calendar. | Part 3 · Part 9 Tension 1 · `04` §8.2–8.3 · `13` summary · `14` §0 |
| **2** | **One business, not four layers.** Externally the company is one sentence — **T&E builds the price of compute** — with three activities that are the method, not the product line. The four-product enumeration moves out of every external surface and into operating detail. | Part 3 · `07` §1 and §7.1 · `10` throughout (application, deck, FAQ) |
| **3** | **The 8-week definition of done gains a fifth item: one closed brokered trade — the first print.** Desk outreach starts in **week 1**, before any product exists, because a print does not require software. This is the fact that changes the pitch from *"we measure things"* to *"we cleared a trade and published the price."* | `14` §0, §2 W1, §3, §8 · `10` traction answers and Slide 10 |
| **4** | **The name and domains are chosen: T&E — Token and Exchange, on `exchangeof.ai` and `exchangeofai.com`.** `exchangeofai.com` was RDAP-verified available on 26 Aug 2026. One documented risk carried forward: "T&E" is the standard finance-department abbreviation for Travel & Entertainment, and the named buyers in this package are CFOs and FinOps leads. | Front matter here, in `10` and in `14` · `15a-naming.md` closing section |

**Not changed, and deliberately so:** the teardown in Part 1, the survivals in Part 2, the contract unit in Part 4, and the regulatory perimeter throughout. V3 changes the order and the framing of the work, not the findings underneath it.
