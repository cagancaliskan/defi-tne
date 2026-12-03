# T&E — CFTC Comment Letter: strategy, draft, and filing guide

**Prepared:** 26 August 2026
**Subject proceeding:** CFTC Release 9286-26 (19 Aug 2026), *Request for Comment on the Listing of Compute Derivatives Contracts*, **91 FR 54259** (21 Aug 2026), **Docket CFTC-2026-1850**, **RIN 3038-AF77**
**Comments due:** **20 October 2026** — 55 days from today
**Status:** Internal working document. Part 3 is a draft. **It must not be filed until derivatives counsel has reviewed it.** See Part 4.

---

## Research note — what was verified, and one correction to our own files

The primary sources were retrieved and read in full: the [CFTC press release](https://www.cftc.gov/PressRoom/PressReleases/9286-26), the [Federal Register notice](https://www.federalregister.gov/documents/2026/08/21/2026-17163/request-for-comment-on-the-listing-of-compute-derivatives-contracts), and the [full FR text](https://www.federalregister.gov/documents/full_text/text/2026/08/21/2026-17163.txt). **The numbered questions were retrieved verbatim.** Part 3's responses are keyed to their actual numbering.

**Correction to `../research/00-digest.md` §G and `03-legal-and-regulatory-playbook.md` §9.** Both previously said "eighteen questions." That was wrong, and it was wrong in a way that would have been visible from our own text: the four category counts we had already recorded — cash markets 7, market oversight 9, customer protection 5, perpetual futures 2 — sum to **23**, not 18. The notice contains **23 lettered questions in four sections** — 1(a)–(g) = 7, 2(a)–(i) = 9, 3(a)–(e) = 5, 4(a)–(b) = 2:

| Section | Heading | Questions |
|---|---|---|
| 1 | Compute Cash Markets: Size, Liquidity, and Other Considerations | 1(a) – 1(g) — **7** |
| 2 | Market Oversight and Susceptibility to Manipulation | 2(a) – 2(i) — **9** |
| 3 | Customer Protection of Market Participants | 3(a) – 3(e) — **5** |
| 4 | Perpetual Compute Futures | 4(a) – 4(b) — **2** |

Several questions carry multiple sub-parts inside a single letter — 1(e) alone enumerates five characteristics (i)–(v) — so the *number of distinct things asked* is closer to fifty. Our category counts were right; the total was not. **Both files have been corrected.**

**Two other things the primary text gave us that our summaries did not:**

- **Question 1(a) asks for a specific taxonomy we should adopt in our own language:** *"please distinguish between on-demand, spot, reserved, committed purchase modes, and state for each the volume transacted, the number of distinct counterparties transacting, and whether any transaction price is published."* That is the Commission telling the industry how it wants compute cash markets described. Use its words.
- **Question 1(f) asks a question that is, in substance, our thesis:** *"How should the Commission consider whether the parties best positioned to influence the reference price are the same parties that supply capacity or contribute transactions or posted rates from which price is computed?"* The Commission has already framed the conflict. We do not need to argue it — only to evidence it and propose the remedy.

**Comments already filed: not retrievable.** regulations.gov renders its docket pages client-side and returned no content; the public API rate-limited an unauthenticated request; the CFTC's own comment-file list on cftc.gov has not been updated past June 2026 and does not carry this proceeding. Note also that the notice's ADDRESSES section names **only** regulations.gov, mail, and hand delivery — **not** the CFTC's legacy comments portal, which is where an earlier generation of CFTC comment files lived and which the notice does not offer as a channel. Practically: the docket opened five days ago, and substantive comments in a 60-day CFTC window overwhelmingly arrive in the final fortnight. Assume the field is close to empty now and crowded on 19–20 October. Check the docket again in early October to see who has moved.

---

## Part 1 — Why file

**One page. The case is strong and it does not depend on optimism.**

**It is free and it is permanent.** The only costs are drafting time and a few thousand dollars of counsel review. The output is a document that sits in a federal docket, cited by its own permalink, for as long as the docket exists. There is no other action available to a pre-revenue company that produces a durable, citable, government-hosted artefact of its own expertise.

**It positions T&E as infrastructure rather than as a target.** This is the whole game. A company operating at the edge of a market the CFTC has just opened a proceeding on has two available identities: an object of eventual supervision, or a participant in the record. The difference is not cosmetic. When Division of Market Oversight staff later encounter T&E — through a DCM's index submission, a listing review, or an inquiry — the first impression is either a company they have never heard of, or a filed comment with a name on it. The second is materially better and costs nothing to obtain.

**The Commission has publicly named the gap we propose to fill.** Its own words in the notice: compute markets are *"fragmented and price formation primarily occurs in opaque bilateral transactions"*; compute *"may not yet exhibit certain of the characteristics of commodities that typically underlie a commodity derivatives market, including fungibility, standardization, and sufficient liquidity"*; and *"certain published compute price series are constructed in whole or in part from posted or listed rates that the compute capacity providers themselves administer."* Question 2(g) asks, in terms: *"Is there a cash price series for compute cash markets that could serve as a reference price that satisfies those criteria?... What steps should the Commission take, if any, if no such cash price series is available?"* That is an open question about the exact artefact Layer 3 is designed to produce. It will be answered by whoever answers it.

**It may shape standards we would otherwise have to retrofit to.** CME has announced that Silicon Data H100 and B200 Rental Index Futures will list on NYMEX on 5 October 2026, **pending regulatory review**; ICE follows with Ornn. Even on the announcement alone the point holds, and CME's own release states the thesis this letter is built on — Carmen Li, CEO of Silicon Data, in CME’s own launch release: *“For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against.”* Whatever the Commission concludes about data sufficiency, contributor concentration, deliverable-supply methodology, and index governance will govern what a compute benchmark has to look like to be settled against. Retrofitting a benchmark to a standard set without you is expensive. Contributing to the record while the standard is being formed is not.

**It is a credibility asset for YC and for provider BD.** For YC: "we filed the substantive analysis in the CFTC's compute derivatives docket" is a verifiable, third-party-hosted claim about depth, and it is a category of evidence almost no seed-stage applicant can produce. For provider business development: it converts the opening line from *"we would like to talk about your commitment terms"* into *"we filed the analysis of compute price formation in the CFTC proceeding; here is what we found about your market."* That is the S6 flip — arriving as a party who understands the industry's problem, not as a party asking for something.

**And there is a defensive reason.** Touchmark's regulatory design is by Tölt Strategies, founded by the former Director of the CFTC's Division of Market Oversight. They will almost certainly file. So will Silicon Data, Ornn, CME and ICE. The record on what a compute index should be will be written in this docket in the next eight weeks, largely by parties whose commercial interest is in the adequacy of the price series they already publish. An empty chair is a choice.

---

## Part 2 — What NOT to do

**This part matters more than Part 3.** A comment letter is unretractable, permanently public, attributed, and read by people who read hundreds of them. The failure modes are specific and each one is self-inflicted.

### 1. Do not ask for anything

No no-action request. No exemptive relief. No safe harbour. No request for the Commission to confirm that some product is or is not within its jurisdiction. Not a hint of one.

**Why.** A request for comment is a solicitation for information. A letter that supplies information is read as expertise and filed in the substantive pile. A letter that asks for something is read as a petition — it triggers a different internal reading posture, it invites the reader to evaluate the requester's motive rather than the analysis, and it discounts everything analytical in the letter as advocacy in service of the ask. There is also a procedural point: relief requests have their own channels (Part 140 petitions, staff letters), and routing one through a public comment file reads as either ignorance of process or an attempt to obtain by publicity what should be obtained by application. Both are bad first impressions.

The only "ask" permitted anywhere in the letter is an **offer**: to supply underlying data on request. An offer costs nothing and inverts the posture.

### 2. Do not describe a product that sounds like it needs registration

Nothing that reads as an order book in futures or forwards. Nothing leveraged, margined, or financed. Nothing offered to retail on those terms. No description of netting, close-out, or position transfer among third parties on a T&E-operated venue.

**Why.** The letter is a dated, signed, public description of intent, written by the company itself, sitting in a CFTC docket. If T&E's design later turns out to sit close to a jurisdictional line, this document is the first thing anyone reads, and the company's own words are the strongest available evidence of what it meant to build. Our own regulatory memo already reaches the conclusion that matters here: standardisation plus transferability plus a public price is what dissolves the forward exclusion, and *"you cannot have a liquid forward market and stay outside the CEA."* The letter should therefore describe **measurement, verification, and price formation** — which are unambiguously outside the perimeter — and should not describe the trading venue's mechanics at all. That is not concealment; it is relevance. The Commission asked about cash markets and reference prices, not about our roadmap.

Related and equally binding: **do not describe derivative activity as being conducted from the Turkish entity.** Do not describe it as being conducted anywhere, because it is not being conducted.

### 3. Do not claim to operate a market you don't operate

Every verb in the statement of interest must be true on **13 October 2026, the filing date** — not on the 20 October receipt deadline, and not on the day it was drafted. "We are building." "We are developing." "We have measured." Never "we operate," "we clear," "we publish an index," or "our members."

**Why.** Two reasons, one severe. The severe one: an overstatement of operational status in a federal filing is a public, dated, attributable misstatement, and there is no version of that which is worth the marginal credibility. It is the single highest-consequence error available in this document. The second: the Commission's staff talk to the market. Silicon Data, Ornn, CME, ICE and the neoclouds are all in this docket. A claim to operate a venue nobody in the industry has heard of is checkable in one phone call, and being caught inflating is worse than being small.

Being small is fine. The letter's authority comes from its evidence, not from the filer's size.

### 4. Do not overstate the company's size or data

Do not imply a customer base we do not have. Do not present a sample as a census. Do not use a measurement of 17 endpoints as a statement about the market. Every number in the letter must carry its sample size, its date, and its method, and every estimate must be labelled an estimate.

**Why.** Question 1(d) asks specifically whether *"audits, studies, or independent verifications"* of compute transaction data have been conducted "and if so, what did they conclude." The Commission is explicitly probing the provenance of numbers. A letter that hands over well-sourced, bounded, honestly-caveated data in a docket full of unsourced assertion becomes the letter staff return to. A letter that inflates gets read once and discounted permanently — and the discount attaches to the filer's name, not to the individual number. Our strongest asset in this proceeding is that our figures are traceable. Spending that to sound bigger is a bad trade at any price.

Specifically: we hold **no proprietary transaction dataset**. Say so. The observations we contribute are of published rates, published indices, published benchmark measurements, and published academic work. That is still more than most of this docket will contain, and claiming otherwise is the one thing that would destroy its value.

### 5. Do not make it a marketing document

No product name in the substance. No claim that T&E solves the problem. No "our platform." No adjectives — "revolutionary," "first," "unique." No logo. No link to the landing page in the body.

**Why.** Commission staff read hundreds of comment letters per proceeding and have a well-developed filter for the ones written by a communications team. Once that filter trips, the analytical content is discounted along with the promotion, because the reader now has to assume every fact was selected for its commercial usefulness. The cruel arithmetic is that a sales pitch does not merely fail to persuade — it retroactively devalues the genuine analysis it is attached to.

The correct move is that the letter's substance *is* the positioning. If T&E contributes the clearest account in the docket of why inference capacity is not fungible and what a transaction-anchored benchmark would require, nobody needs to be told what T&E does. The one-paragraph statement of interest is the only place the company describes itself, and it should be flat, factual and short.

### 6. Four more, briefly

- **Do not include customer-identifying data, or any third party's confidential information.** The notice is explicit: comments *"will be published without review for, and without removal of, any personal identifying information or information your business may consider confidential."* There is no takeback. Confidential-treatment procedures exist under 17 CFR 145.9, but invoking them defeats the point of filing.
- **Do not attack Silicon Data, Ornn or Touchmark by name.** Critique the *methodology category* — administered-rate inputs versus transaction-anchored inputs — which is the criticism the Commission itself made in question 2(b). Naming competitors converts an analytical letter into a commercial complaint and hands them a reason to respond in the same docket.
- **Do not contradict our own documents.** The letter must be consistent with T&E's published terms, the marketing-constraints policy, the YC application, and anything said to a provider. All of these are discoverable; the comment letter is the one that is already public.
- **Do not treat it as a draft.** There is no meaningful retraction. Filing a correction is possible and looks exactly like what it is.

---

## Part 3 — The draft comment letter

> **DRAFT — NOT FOR FILING.** Derivatives counsel must review this in full before submission. See Part 4 for the review timeline. Bracketed items must be completed or resolved by counsel before filing, including the identity of the signing legal entity and the address that will appear publicly.

---

**[LETTERHEAD — the ENTITY name, "Token and Exchange," not the platform name. A federal filing headed "Exchange of AI" asserts operation of a venue that does not exist and walks straight into Part 2.3. Exact legal entity name to be confirmed by counsel.]**
**[Address]**

13 October 2026

Christopher Kirkpatrick
Secretary of the Commission
Commodity Futures Trading Commission
Three Lafayette Centre
1155 21st Street NW
Washington, DC 20581

**Re: Request for Comment on the Listing of Compute Derivatives Contracts — RIN 3038-AF77; Docket No. CFTC-2026-1850; 91 FR 54259 (21 August 2026)**

Dear Mr. Kirkpatrick:

**I. Statement of interest**

T&E is an early-stage company developing measurement and verification infrastructure for inference compute capacity. Our present work is instrumentation: reading a purchaser's committed AI capacity across providers, measuring consumption against it, and verifying what is delivered at an inference endpoint. We do not operate a trading venue, we do not publish a price index, we are not registered with the Commission in any capacity, and we seek no relief, interpretation, or determination in this proceeding. We hold no proprietary transaction dataset; the observations below are drawn from published rates, published price series, published performance measurement, and academic work, each cited so the Commission can evaluate it directly. We write to add specificity to two of the Commission's questions: what prevents fungibility in inference capacity, and what a reference price for it would have to satisfy.

> **[PRE-FILING CHECK — verify on the filing date, not on the drafting date.** Two clauses in the paragraph above are statements of fact about the company on the day the letter is filed: *"we do not publish a price index"* and *"we hold no proprietary transaction dataset."* Both were true when this was drafted on 26 August 2026. Neither is guaranteed to be true on **13 October**, because the roadmap closes the first brokered trade in **week 7 (12–18 October)** — the same week as the filing — and a closed trade produces a transaction record the company holds. Before the PDF is signed: confirm with the desk whether any trade has closed.
>
> **If none has closed,** the sentence stands exactly as written.
>
> **If one or more has closed,** amend it to state precisely what is held and nothing more — the number of transactions, that they were bilateral and brokered by the company, and that they are records of its own arranged trades. Do not call that a dataset, an index, a price series or a benchmark; a handful of brokered deals is none of those, and Part 2.4's instruction to state that we hold no proprietary transaction dataset is subject to this same check. Equally, do not leave the original sentence standing once it is false: an unamended misstatement of operational status in a federal filing is the Part 2.3 error, and it is the highest-consequence one available in this document. Both failure modes are overclaiming — one about our data, one about our honesty.]

**II. Summary of positions**

1. Inference capacity is not fungible along at least thirteen independently varying dimensions, and the legitimate published price range for one nominal unit of one nominal model spans roughly 44×. A unit that does not specify those dimensions has not specified a good.
2. "Tokens" is additionally unsuitable, because the referent it names has a three-to-six-month half-life.
3. Dispersion of roughly 5× on an identical GPU SKU within one month, and material disagreement between independently published price series on the same instrument on the same day, evidence an absence of price formation.
4. Question 1(f) identifies the central problem: the parties best positioned to influence a compute reference price are the same parties who supply the capacity and administer the posted rates from which it is computed.
5. A transaction-anchored reference price consistent with IOSCO Principle 7 is achievable, but only if decomposed to the level at which purchasers carry exposure, and labelled an assessment until it meets a data-sufficiency threshold.
6. The operative customer protection is verification of delivery, not disclosure.

**III. Compute cash markets — questions 1(a), 1(c), 1(e), 1(f) and 1(g)**

*Fungibility (1(e)(iv)).* A unit described as "one million tokens of model X" is a bundle of at least thirteen attributes that vary independently and are mostly seller-controlled: mutable alias versus dated snapshot; numerical precision; inference backend; context-length tier; prompt-cache state; batch versus real-time execution; sustained throughput; time-to-first-token; latency distribution; rate-limit tier; reasoning-token billing; tokenizer; and data-handling and region terms. Three, quantified publicly, make the point. One model name served at differing quantizations has produced 93.3% and 36.7% on the same evaluation. Inference-backend choice alone shifts benchmark scores by up to 16.6 points at identical weights and sampling parameters. Across seventeen providers serving one model, sustained throughput ranged from 44 to 1,685 tokens per second — 38× — while time-to-first-token ranged from 0.24s to 1.35s and was *anti-correlated with price*.

These multipliers compose. On one provider's own published schedule, batch execution (0.5×) with cache reads (0.1×) yields 0.05×, while priority execution (2×) with a residency requirement (1.1×) yields 2.2×. **The legitimate published price range for one token of one model from one provider is therefore approximately 44×, with no quality variance and no misconduct of any kind.** Reasoning tokens deserve separate mention: billed as output, not returned to the purchaser, varying at the provider's discretion. One side holds the meter.

*Why "tokens" cannot be the unit.* A token is not even a consistent measure of work: the same text tokenizes differently across model families, so a token-denominated contract must specify a reference tokenizer or it has not specified a quantity — the problem NYMEX solved for gas by denominating in MMBtu of delivered energy rather than cubic feet. The decisive objection, though, is that **the referent evaporates.** Published deprecation policies give as little as six months' notice for generally-available models, three months for specialised variants, and in one policy as little as two weeks for preview models; another commits only to a 60-day floor expressed as "not sooner than." SKUs turn over every three to six months, and retirements already scheduled within five months affect names that are today among the most heavily transacted. A commodity contract requires a referent that outlives its tenor; no drafting fixes a referent that ceases to exist.

*Price dispersion (1(a), 1(c)).* In August 2026 the observed range for hourly rental of a single identical GPU SKU — the NVIDIA H100 — spanned approximately **$2.19 to $11.06 per GPU-hour**, with a neocloud median near $4.17 and a hyperscaler median near $7.89. Sustained dispersion of roughly 5× on a physically identical good is not the signature of a wide market, but of one in which participants cannot observe each other's prices. The Commission need not take that characterisation from us. CME Group, announcing the launch of Silicon Data H100 and B200 Rental Index Futures on NYMEX for 5 October 2026 (pending regulatory review), quotes Carmen Li, Chief Executive Officer of Silicon Data: *“For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against.”* An index administrator whose commercial interest lies in the adequacy of existing price information describes the same condition the Commission describes in the notice, and describes it as the reason a benchmark is needed.

Separately, two independently published compute price series covering the same GPU have, on the same day, produced materially different levels; we can supply the paired series to staff on request. We raise this not to criticise either administrator — both work from what the cash market makes available — but because it answers 2(g). Where two competent administrators applying published methodologies to the same instrument disagree materially, the disagreement is diagnostic of the input population, not of the methodologies.

On the taxonomy requested in 1(a): most economic value moves through **committed** and **reserved** modes — multi-year take-or-pay agreements and reserved-throughput products, individually negotiated and unpublished. **On-demand** list rates are published but are administered by the provider rather than transacted at, and no volume need clear at them. A genuine **spot** market — unrelated counterparties transacting observable quantities at observable prices — exists today only for GPU node capacity and only at small scale. Inference capacity has none.

*The structural conflict (1(f)).* The Commission's question states the problem correctly. The remedy is not to exclude providers, which would leave nothing to measure, but to constrain them structurally: an input hierarchy that never permits an administered rate to be the top-ranked input; per-contributor and per-pair concentration caps; separation of the benchmark administrator from any entity holding positions in the derivative; and an oversight function with a genuine challenge mandate. These are IOSCO's answers rather than ours, and Appendix C already contemplates two for third-party index providers: employee trading prohibitions and index lock-downs.

*Deliverable supply (1(g), 2(h)).* Appendix C states that supply committed for long-term agreements would not be available to fulfil delivery obligations. Applied here that is close to dispositive: the reserved-throughput products holding most committed inference capacity **are** long-term agreements in that sense, and every major provider's terms prohibit transfer of credits or API keys, at least two stating that they "do not recognize" purported transfers — language making a transfer void rather than defective. **An estimate of installed or contracted capacity is therefore not an estimate of deliverable supply**, and the gap is very large. A defensible methodology would begin from capacity that is contractually transferable, or that a provider will deliver directly to a third party under that party's own agreement, and exclude the rest.

**IV. Market oversight and manipulation — questions 2(a), 2(b), 2(d), 2(f) and 2(g)**

*Is there a qualifying cash price series today (2(g))?* In our assessment, no — not for inference capacity, and not yet at the data density Appendix C contemplates for GPU rental. What one would require, at minimum:

- **An input hierarchy** — concluded arm's-length transactions, then transactions confirmed by *both* counterparties with terms disclosed to the administrator, then adjacent-market transactions converted at published differentials, then firm executable quotes, then documented expert judgment — each rank used only after the rank above fails a published threshold.
- **A data-sufficiency floor**, below which a point publishes *flagged* rather than silently assessed. IOSCO's price-reporting-agency work places the danger zone below roughly five transactions per window; a workable rule would add three unrelated counterparty pairs and a 30% single-contributor cap.
- **A suspension rule, and a cessation and transition policy published before the first print.**
- **A five-year audit trail** of every input, weight, adjustment and judgment, with its author.

Two further design points, learned from analogous markets.

**Decompose the index.** BIFFEX, written on a composite freight index, was delisted around 2002 while route-specific forward freight agreements thrived, for the reason that governs here: a composite is a poor hedge for any individual exposure, so no party with a real position uses it, and a contract no hedger uses generates no hedging demand to convert into liquidity. Compute exposure is carried at the level of a capability grade, delivery window, data-handling class and region. We would also caution against one construction now in this market: an *expenditure-weighted* index of what purchasers spend on inference falls when consumption merely shifts toward cheaper models even if every rate is unchanged — a useful statistic, an unusable settlement price.

**Settle Asian-style.** Averaging the reference price over the delivery window, as forward freight agreements do, is the anti-manipulation device, and it is load-bearing where an index rests on few transactions per window. Moving a thirty-observation average by ε requires moving every window by ε, or one window by 30ε; because the cost of trading into adverse depth is convex, 30ε costs far more than thirty times ε. That converts a cheap point attack into an expensive sustained one, visible to surveillance throughout.

*What a venue can practically surveil (2(d), 2(f)).* Most of the manipulation surface is conventional — wash trades and matched orders manufacturing prints into an assessment window; marking the close; withholding transactions from observable venues during an observation window, which question 2(b) identifies precisely; serving a derivative position with a small trade in a much thinner cash market — and conventional controls address it: order-lifecycle audit trail with beneficial-owner identification, self-trade prevention, common-ownership clustering, closing-window concentration alerts, plus the information-sharing arrangement contemplated in 2(d) — which we would support treating as necessary rather than optional.

**One vector, however, has no analogue in the markets the Commission customarily regulates.** Because delivered quality is not observable by the purchaser, a seller can degrade what is delivered — a smaller model, a lower numerical precision, a different backend, reduced throughput — while the transaction prints at an unchanged price. The economic content of the unit falls; the observed price does not. The reference price is thereby manipulated **without any trade appearing anomalous**, and no trade-surveillance system can detect it, because nothing about the trade is unusual. Detection requires independent, continuous measurement of what is actually served, joined to the trade record. That measurement is feasible today — model-identity fingerprinting methods reported in the literature detect substitution at high statistical power and low cost, including partial rerouting of as little as 5–10% of traffic — but it is not a trading control, and no existing compute price series incorporates it. In evaluating any compute reference price under Core Principle 3, we would encourage the Commission to ask not only how the price was computed, but **how the administrator knows the units transacted at that price were the units the contract specifies.**

*Toward standardisation (2(a), 1(e)(iv)).* If fungibility is the obstacle, grading is the historical solution. West Texas Intermediate is deliverable not because every barrel is identical but because the contract specifies sulphur of not more than 0.42% and API gravity of 37–42 degrees, making crude from a dozen fields deliverable against one contract. The analogous specification for inference capacity has four coordinates:

- **Grade** — a *measured capability band* defined by benchmark and delivered-quality floors, continuously re-measured, referenced by band rather than by model name. Grade-referencing is what survives a referent with a six-month half-life, because a band persists while its members turn over.
- **Delivery window** — the electricity markets absorb non-storability into the contract definition rather than being defeated by it: "1 MW delivered continuously during hour 14:00–15:00 in bidding zone NO2" is a commodity; "an MWh" is not.
- **Data class** — retention, training-use, residency and certification terms, which materially change both price and the population able to transact at all.
- **Region** — the delivery point, the analogue of a pipeline hub or a nodal price.

We do not suggest the Commission specify grade thresholds — only that a compute contract which does not specify capability grade, delivery window, data class and delivery point has not specified its underlying, and that this, rather than anything inherent to compute, is why it currently fails the fungibility and standardization tests the notice identifies.

**V. Customer protection — questions 3(c) and 3(d)**

One observation shapes the answer to both questions: **the purchaser generally cannot verify what was delivered.** An inference endpoint returns text. It does not return proof of which model produced it, at what precision, on what backend.

An academic audit at the CISPA Helmholtz Center for Information Security applied model-identity fingerprinting to seventeen resold inference services and found that **approximately 46% (45.83%) failed model-identity verification** — endpoints advertised as one model demonstrably serving another; in one documented instance an endpoint sold as a frontier model scored 37% on a medical benchmark against roughly 84% for the genuine model. We cite this with its limits: seventeen services is a small sample from the informal resale market, not from primary providers. It is, however, the only systematic evidence of this failure mode we are aware of responsive to question 1(d).

**Disclosure is not the operative protection here**, because disclosure operates on information the purchaser can act on, and telling a purchaser that an endpoint should serve model X at precision Y does not assist a purchaser who cannot determine whether it did. Where quality is unobservable at the point of consumption and the seller's margin gradient points toward substitution, disclosure regimes reliably fail and the market converges on adverse selection. The protection that works is **verification of delivery performed by the venue rather than by the buyer** — the design by which an international voice-termination exchange made a continuously varying, non-fungible good tradeable, by independently rating every seller's route quality and matching on quality first, price second.

Accordingly: (i) the idiosyncratic risks appropriate for contract terms under 3(c) are the substitution risks enumerated in Part III — model identity, numerical precision, inference backend, sustained throughput and time-to-first-token — being the dimensions along which delivered value can diverge from contracted value with no price signal; and (ii) under 3(d), a cash-settled contract whose reference price is computed from a market in which roughly half of a sampled resale population misrepresented the good is not made safe by a risk disclosure. It is made safe by computing the reference price only from transactions in verified capacity.

We take no position on questions 4(a)–(b).

**VI. Conclusion**

We think the Commission has diagnosed this market accurately: compute is not yet fungible or standardized, and price formation does occur largely in opaque bilateral transactions. Neither condition is permanent. Both were true of other commodities before grading standards and transaction-anchored benchmarks were built, and the specification problem here — grade, window, data class, delivery point — is tractable.

The measurements and sources above are available to Commission staff in full, including the paired index series described in Part III. We would be glad to provide them, or to answer questions on any point, at the staff's convenience.

Respectfully submitted,

**[Name]**
**[Title]**
**[Entity]**
**[Email] · [Telephone]**

---

*[End of draft. **~2,900 words in the letter body** (Re: line through "Respectfully submitted", markdown stripped) — **about 400 words over the 2,500 ceiling this document sets, and the cut is an action item before counsel sees it, not after.** Cut in this order: the voice-exchange comparison in Part V first, then the tokenizer sentence in Part III, then tighten Part IV, which is the longest section at ~900 words.]*

> **Two drafting notes before this becomes a filing.**
>
> **Footnotes are missing and are not optional.** Every quantified claim above must carry a footnote naming the source, the date accessed, and — where it is a study — the sample size. That work is the source-table step in Part 4's timeline, and it is what converts this from an assertion document into the letter staff return to. A letter of this shape with no citations is worse than not filing.
>
> **Numbers to re-verify immediately before filing, because they move.** The H100 range and the two medians; the throughput and TTFT spreads; the composed-multiplier arithmetic; the deprecation notice periods and the scheduled retirement dates (the "within five months" phrasing must be recalculated against the October filing date, not against August); and whether the two published index series still disagree on a recent common date. If any of these has changed, change the letter rather than the claim.

---

## Part 4 — Filing mechanics

### The deadline

**Comments must be received on or before 20 October 2026.** The DATES paragraph is unqualified — it is a receipt deadline, not a postmark deadline. Treat 20 October as the last possible day; the timeline below targets **13 October**, which leaves four clear business days of margin (Wed 14, Thu 15, Fri 16, Mon 19).

### Exact filing steps

**Method 1 — Regulations.gov (use this).** The notice's own instructions:

1. Go to `https://www.regulations.gov` and press **Search**.
2. Under *Refine Documents Results*, check **"Only show documents open for comment."**
3. Under *Agency*, select **See More**, check **"Commodity Futures Trading Commission,"** press **Apply**.
4. Find *Request for Comment on the Listing of Compute Derivatives Contracts* in the list, press **Comment**, and complete the form.

The document identifier is **CFTC-2026-1850-0001**; the docket is **CFTC-2026-1850**. Searching the identifier directly is faster than the four-step filter, but the four steps above are what the Commission published, so use them if the direct search misbehaves.

**Method 1b — via Federal Register.** From the [FR page](https://www.federalregister.gov/documents/2026/08/21/2026-17163/request-for-comment-on-the-listing-of-compute-derivatives-contracts), press **"Submit A Public Comment"** at the top. Same destination.

**Method 2 — Mail.** Christopher Kirkpatrick, Secretary of the Commission, Commodity Futures Trading Commission, Three Lafayette Centre, 1155 21st Street NW, Washington, DC 20581.

**Method 3 — Hand delivery / courier.** CFTC Comment Submission, Attn: Christopher Kirkpatrick, Secretary of the Commission, same address.

**Do not file via the CFTC's legacy comments portal.** The notice does not name it. The three channels above — regulations.gov, mail, hand delivery — are the only ones its ADDRESSES section gives, and regulations.gov is the one to use.

### Format requirements

- **The submission must specifically reference** the title *"Request for Comment on the Listing of Compute Derivatives Contracts"* **and RIN 3038-AF77.** Put both in the subject line of the regulations.gov form *and* in the letter's Re: line.
- **English, or accompanied by an English translation.**
- Attach the letter as a **PDF** and paste a short summary into the comment box. PDF is the convention for substantive letters and preserves formatting; the box text ensures the substance is machine-searchable in the docket.
- Signed, on letterhead, with a named individual, title, entity and contact details.
- Keep every citation resolvable. If a source is a preprint or a vendor publication, say so in the citation. Footnotes or inline parentheticals both work; be consistent.

### What becomes public

Everything, verbatim, permanently, unredacted. The notice states that comments *"will be published without review for, and without removal of, any personal identifying information or information your business may consider confidential."*

That means: the signatory's name; the entity name; the address and phone number on the letterhead; every factual claim; every characterisation of any third party. It will be indexed by search engines and it is quotable by anyone, including competitors, journalists, providers, and future counterparties. Confidential treatment under FOIA is available by contacting Commission personnel *before* submission (17 CFR 145.9), but a confidential comment achieves none of the objectives in Part 1 and should not be pursued.

**Practical consequences:** use a business address, not a home address. Use a role mailbox where possible. Assume a provider's legal team will read it. Assume Touchmark will read it. Assume a YC partner may read it.

### Recommended timeline, working backwards from 20 October

| Date | Action | Owner |
|---|---|---|
| **Now — 1 Sept** | Engage US derivatives counsel for a defined-scope review of this letter. Small scope, fixed fee. Confirm they can turn a review in five business days in early October. | Founder |
| **W1–W4 · 31 Aug–25 Sept** | Verify every factual claim in Part 3 against its primary source and build a **source table** — claim, figure, source, URL, date accessed, sample size. This table is the letter's real asset and will be reused in BD and the YC application. Kill any claim whose source will not survive a hostile read. | Founder |
| **W5 · 28 Sept–2 Oct** | Rewrite Part 3 from the source table. Draft v1 and the complete source table both ship Friday 2 October (`14-yc-roadmap.md` W5). First draft is a starting point, not a text to edit. Confirm the word count lands in 1,500–2,500. | Founder |
| **W5 · Fri 2 Oct** | Internal read by someone who has not seen it. The test: does it read as analysis or as a pitch? If any reader mentions the product, cut more. | — |
| **W6 · Mon 5 Oct** | **Send to counsel.** Ask three specific questions, not "please review": (1) does anything in this letter describe activity that would require registration, or prejudice our position under CEA §2(c)(2)(D) or the forward exclusion; (2) does anything overstate our operational status or our data; (3) does anything create defamation or unfair-competition exposure as to a named or identifiable third party. | Founder |
| **W6 · 7–9 Oct** | Counsel comments returned. Resolve. Do not accept edits that convert the letter into a petition — if counsel proposes an ask, decline and explain Part 2.1. | Founder + counsel |
| **W6 · Fri 9 Oct** | Confirm the signing entity and the public address with counsel. Final PDF produced. | Founder |
| **W7 · 13 Oct (Tue)** | **File.** Four clear business days before the deadline (Wed 14, Thu 15, Fri 16, Mon 19). Capture the regulations.gov **comment tracking number** immediately and store it. | Founder |
| **14–16 Oct** | Confirm the comment has posted to the docket and capture its permalink. Posting can lag submission by several days; the tracking number is the receipt in the interim. | Founder |
| **W8 · 20 Oct** | Deadline. Check the docket to see what else was filed and by whom — this is competitive intelligence of a quality not otherwise obtainable. | Founder |

**One dependency to start now:** counsel engagement. Everything else can compress; a lawyer who cannot schedule the review cannot be conjured in October. `03` §10 already lists this as US derivatives counsel question 9 — fold the comment-letter review into that engagement rather than opening a second one.

> **Counsel review is not optional and is not a formality.** This document is a signed, dated, permanent, public statement by the company inside a live federal proceeding on the company's own market. The cost of review is a rounding error against the cost of a sentence that later has to be explained.

---

## Part 5 — How to use it afterwards

The filing is the beginning of the asset's life, not the end.

### 1. Publish it, in the right register

Within a week of the comment posting, publish it on T&E — as the letter itself plus a short, plain introduction. **Link to the regulations.gov permalink, not to a self-hosted PDF.** The government URL is the credential; a PDF on your own site is a blog post.

The introduction should be three or four sentences and should not sell anything: what the proceeding is, what the Commission asked, what we contributed, and where to read the underlying sources. The letter's authority comes from where it sits. Framing it as a marketing win destroys the thing that makes it worth having.

**Consider a companion piece** — the source table from the Part 4 timeline, published as a standalone reference on compute price dispersion and inference fungibility, with methodology. That is the artefact that gets cited, and it can be updated quarterly. The letter is fixed forever; the reference page is the living version.

### 2. Cite it in provider BD

This is the highest-value downstream use. It changes the opening move of every provider conversation.

The current opening is a request — some version of *"we would like to discuss transferability of your commitment products,"* which positions T&E as a party asking a large company for a favour it has no reason to grant. The post-filing opening is an offer: *"We filed the analysis of compute price formation in the CFTC's compute derivatives docket. Your commitment products are inside the deliverable-supply question the Commission is asking. Here is what we found."*

That is the S6 flip executed with evidence. It gets a meeting with a revenue or strategy function rather than a legal one, because it is framed around a market-structure question the provider also has to answer — CME's listing is announced for 5 October (pending regulatory review), and every provider whose posted rates feed a settlement index now has a regulatory interest in how that index is constructed, whether or not they have noticed yet. Most have not. Being the party that tells them is worth more than being the party that asks them for something.

**Use it the same way with the index administrators and the exchanges.** Silicon Data, Ornn, CME and ICE all need what the letter describes — a verification layer under a compute benchmark. The letter is the introduction, and it is one they cannot dismiss as vendor outreach because it is in the Commission's own docket.

### 3. Reference it in the YC application

One sentence, with the link. Not a paragraph — a sentence. Something in the shape of: *"We filed the substantive market-structure analysis in the CFTC's compute derivatives proceeding (Docket CFTC-2026-1850); it is at [permalink]."*

Its value is as **evidence of a class of work almost no applicant can fabricate.** It demonstrates that the founders understand the regulatory surface of their own market well enough to contribute to it, that they can produce work at a professional standard, and that they act on non-obvious opportunities within a deadline. Overwriting it with explanation weakens it — the link does the work. Put the letter itself in the application's supporting materials if there is a field for it.

It also pre-empts the obvious partner question. "What happens when this gets regulated?" is answered by "we are in the docket," which is a stronger answer than any forecast.

### 4. Request a meeting with Division of Market Oversight staff

**Timing: after the comment closes on 20 October, not before.** During an open comment period, staff generally prefer input through the record; a meeting request beforehand looks like an attempt to route around the process.

After close, an emailed request to DMO — referencing the filed comment by docket and permalink, offering to walk through the underlying measurements, and explicitly stating that no relief or determination is sought — is a normal and unremarkable request. Market participants do this routinely. The offer to supply data is already in the letter's conclusion, which makes the follow-up a continuation rather than an approach.

**What it is worth.** Not a decision, and nothing that could be characterised as guidance. What it is worth is (a) understanding what staff actually found persuasive in the docket, which shapes where the eventual standard lands; (b) being a known name before there is ever a reason for T&E to be a known name; and (c) the ability to say, truthfully, that the company has discussed its methodology with Commission staff. That last one is load-bearing with exchanges and index administrators.

**Rules for the meeting, if it happens.** Bring the data and not the deck. Take no position on anything the Commission has not asked about. Ask for nothing. If staff ask what T&E is building, describe it in the same terms the letter used, and no further. Assume everything said is minuted and could become part of the record. Counsel should attend or at minimum brief the attendee beforehand.

### 5. Watch the docket

Set a recurring check. The other comments are the single best available map of who is serious about this market, what index methodology the exchanges intend to defend, and where the Commission's eventual standard will land. Read every substantive filing after 20 October, and read Touchmark's and the index administrators' filings twice. If the Commission issues follow-on guidance or a proposed rule, having filed in the antecedent proceeding makes a second filing natural and cheap.

---

## Appendix — The 23 questions, as filed

Reproduced in the Commission's own enumeration for reference when drafting. Full text at [91 FR 54259](https://www.federalregister.gov/documents/full_text/text/2026/08/21/2026-17163.txt).

**§1 — Compute Cash Markets: Size, Liquidity, and Other Considerations (7)**
**1(a)** Price behaviour vs. customarily-regulated cash markets; distinguish on-demand / spot / reserved / committed, with volume, counterparty count, and whether price is published; comparable commodity markets. · **1(b)** Data sources and methods for market size, liquidity, volume, participant types, supplier concentration; public vs. private bilateral data; how to treat the fact that private bilateral agreements carry most economic value. · **1(c)** Proportion of transactions at publicly disclosed prices; voluntary vs. obligatory disclosure; whether a contract may settle to a price the Commission cannot observe, verify or surveil. · **1(d)** Any audits, studies or independent verifications of that transaction data, and their conclusions. · **1(e)** How compute cash markets differ from customarily-regulated ones, addressing (i) storability, (ii) public transaction record and its coverage, (iii) producer count and concentration, (iv) fungibility across producers and necessary grade adjustments, (v) existence of a price reporting agency or enforced standardized methodology. · **1(f)** Effects on the cash market from listing compute derivatives; whether a listed contract changes provider incentives on posted rates, bilateral pricing, utilization disclosure and capacity allocation; how to consider that the parties best positioned to influence the reference price are the same parties supplying capacity. · **1(g)** Core Principle 5 — appropriate deliverable-supply estimation methodology for position limits or accountability levels.

**§2 — Market Oversight and Susceptibility to Manipulation (9)**
**2(a)** Core Principle 3 — what a contract cash-settling to an index over predominantly bilateral, privately priced transactions must demonstrate, consistent with Appendix C. · **2(b)** Protections against a compute provider manipulating a settlement index by adjusting posted rates, directing capacity onto or away from an input venue, or executing/declining to execute during an observation window. · **2(c)** Volume, transaction-frequency and contributor-concentration characteristics of the reference-price population; appropriate thresholds. · **2(d)** Core Principle 4 — necessary surveillance capabilities, their feasibility, and whether a DCM should maintain information-sharing arrangements with each compute venue and provider feeding the settlement price. · **2(e)** Recalibration of safeguards, risk controls and liquidity protections to keep price formation representative and prevent thin-liquidity runaway moves. · **2(f)** Trader or intermediary conduct patterns observed in compute cash markets warranting close monitoring; comparison to mature markets. · **2(g)** Whether any compute cash price series meets Appendix C's reliable / acceptable / publicly available / timely test; describe methodology, governance, venues and volumes; what the Commission should do if none exists. · **2(h)** Estimated deliverable supply at the relevant pricing point(s), how measured, with data. · **2(i)** Any other Core Principle considerations.

**§3 — Customer Protection of Market Participants (5)**
**3(a)** Heightened AML/KYC concerns vs. mature commodity markets; BSA/AML challenges for IBs, FCMs and intermediaries. · **3(b)** Customer-protection and disclosure considerations for a contract settling against a geopolitically sensitive commodity, including for retail; comparison to e.g. oil. · **3(c)** Whether contract terms should include specified idiosyncratic risks, and what they are. · **3(d)** Unique protections and prophylactic measures for retail users. · **3(e)** Trader or intermediary conduct particular to compute cash and derivative markets that may require Commission action.

**§4 — Perpetual Compute Futures (2)**
**4(a)** Advantages of perpetual over fixed-date compute futures; commercial risk-management features not met by existing products. · **4(b)** Unique risks; additional protections or safeguards.

**§III — General.** The Commission requests comment on all aspects and *"particularly encourages commenters to provide empirical and data-driven input."* That sentence is the brief for Part 3.
