# 12 · Source provenance and open questions

**What this document is.** Every other document in this package states facts. This one states how much each fact is worth. It exists because the package's credibility is concentrated in a small number of load-bearing claims, several of which are dated 2026, and because a single fabricated or mis-attributed figure in a federal filing, a YC application or a provider conversation costs more than every correct figure in the package earns.

**How to use it.** Before anything leaves the building — a CFTC filing, an investor deck, a published note, a provider briefing, a pricing page — check every number in that artefact against this table. Anything marked **UNVERIFIED** or flagged in §3 must be re-verified against a primary source, softened to an attributed claim, or cut. Not "probably fine." Cut.

**Status vocabulary.**

| Status | Means | May it be published? |
|---|---|---|
| **VERIFIED** | Confirmed against a primary source — the issuer's own release, a regulatory filing, a statute, a rulebook, a company's own financial statements | Yes, with the citation |
| **SECONDARY** | Credible aggregator, trade press or reference work only; no primary source seen | Yes, **attributed** — "as reported by X" — never stated flat |
| **UNVERIFIED** | Could not confirm at all. Origin is a research digest, a summary, or unknown | **No.** Re-verify or cut |
| **ESTIMATE** | Ours. A modelling assumption or judgement, not an observation | Yes, **labelled as an estimate**, with the method shown |

---

## 1. The CME × Silicon Data listing — VERIFIED, with one condition

This is the strongest externally-sourced claim in the package and the one most often stated too strongly elsewhere in it.

| Claim | Status | Source | How to verify |
|---|---|---|---|
| CME Group is launching **Silicon Data H100 Rental Index Futures** and **Silicon Data B200 Rental Index Futures** | **VERIFIED** | CME Group's own press release | CME Group media centre; the contract pages on cmegroup.com |
| Launch date **5 October 2026** | **VERIFIED** | Same release | Same |
| Listed on **NYMEX** | **VERIFIED** | Same release | Same |
| **"Pending regulatory review"** | **VERIFIED — and load-bearing** | Same release | Same |
| Pete Keavey, Global Head of Energy and Environmental Products, CME Group: *"Compute has become the currency of the AI age, and this innovative market will bring transparency to the current and future costs that AI builders and hyperscalers need to hedge as they grow."* | **VERIFIED** | Same release | Same |
| Carmen Li, **CEO, Silicon Data**: *"For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against."* | **VERIFIED** | Same release | Same |

**The condition matters more than the date.** "Pending regulatory review" means the listing is announced, not final. Every reference to 5 October **in `docs/`** now carries that qualifier — docs 01, 02, 03 §5, 04 §9.3 and §10, 06 §3 and §8, 07 §11 week 6, 08 §1.4, §6 and §10, 10 slide 3 / §1 / §2 / §3, 11 Part 1, Part 3 and Part 5. **Doc 08 §6 previously said "The date is fixed." It is not, and that sentence is gone.**

**The sweep stopped at `docs/`, and the claim must not be stated more broadly than that.** Two research files still give the date bare: `../research/00-digest.md` and `../research/regulatory_memo.md`. They are the files anyone drafting from source material reads first, so an unqualified date there propagates back into the package. Both are on the §3 list below as item **D**.

**Why the Li quote is worth carrying.** It is the counterparty's own CEO, in the exchange's own release, stating the price-dispersion thesis this entire package is built on: identical capacity, wildly different prices, no way to compare. That is independent corroboration of the $2.19–$11.06 H100 dispersion argument from a party with every commercial incentive to describe the market as functioning. Use it in the deck (slide 4), in doc 06 §3, and in the comment letter.

---

## 2. Load-bearing claims by document

### 2.1 Regulatory and legal — the highest-consequence claims in the package

| Claim | Status | Source / basis | How to verify |
|---|---|---|---|
| CFTC rulemaking on compute derivatives, **Docket CFTC-2026-1850, RIN 3038-AF77, 91 FR 54259**, opened 19 Aug 2026, comments due **20 Oct 2026** | **UNVERIFIED — re-verify before the filing** | Package research digest | regulations.gov docket search; the Federal Register issue itself at federalregister.gov. **Confirm the docket number, the RIN, the FR citation, the comment deadline and whether it is a receipt or postmark deadline.** Everything in doc 07 §11 and doc 11 is dated against this |
| CFTC quotes: *"compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions"*; *"certain published compute price series are constructed from posted rates that compute capacity providers themselves administer"* | **UNVERIFIED — re-verify verbatim** | Package research digest | Read the Federal Register text. **Quoting a regulator inexactly in that regulator's own docket is the single highest-consequence error available in this package** (doc 11 says so itself) |
| *CFTC v. Monex Deposit Co.*, 931 F.3d 966 (9th Cir. 2019) — "actual delivery" requires meaningful possession or control | **VERIFIED** | Published Ninth Circuit opinion | Court listener / Westlaw / the opinion PDF |
| CFTC withdrew its actual-delivery interpretive guidance **10 December 2025** with nothing replacing it | **UNVERIFIED** | Package research digest | CFTC press releases and the Federal Register for Dec 2025. Load-bearing for the whole Layer 2 legal design |
| CEA §1a(9), §2(c)(2)(D), §4(a), §6(c)(1); **Rule 180.1 (76 FR 41398)** | **VERIFIED** | Statute and the CFTC's adopting release | eCFR 17 CFR 180.1; the 2011 adopting release |
| CFTC **Appendix C to Part 38** contemplates index-provider "lock-downs, prohibitions against derivatives trading by employees" | **VERIFIED** (regulatory text) | eCFR | eCFR 17 CFR Part 38, Appendix C. Confirm the exact phrasing before quoting |
| **31 CFR 1010.100(ff)(5)(ii)(B)** payment-processor exclusion exists | **VERIFIED** | eCFR | eCFR |
| **IAS 37.68** — onerous contract is one where *"the unavoidable costs of meeting the obligations under the contract exceed the economic benefits expected to be received under it"*; provision capped at the *"least net cost of exiting"* | **VERIFIED** (standard text) | IFRS Foundation | Read IAS 37 itself before quoting. **Load-bearing for the whole price-spread argument** (doc 13 Tension 3; doc 05 §2.6; doc 10 §2 item 6) |
| **US GAAP has no general onerous-contract model**; Deloitte: *"generally inappropriate to accrue for a loss related to a firmly committed executory contract"* | **SECONDARY — re-verify verbatim** | Deloitte technical guidance | Deloitte Roadmap / ASC 450-20. **This is the claim that removes Microsoft, Meta, Amazon, Alphabet and Oracle from the hook. If it is wrong, the framing in doc 10 §2 item 6 changes.** Verify before it is said to anyone who audits filers |
| **No public company under either framework has recognised an onerous-contract provision or impairment specifically on unused cloud or AI capacity** | **UNVERIFIED — a negative claim, and the hardest kind to stand behind** | Package research | EDGAR full-text search across large filers' 10-K/10-Q/20-F for onerous-contract and capacity-commitment language. **State it as "we are not aware of one," never as "there has never been one"** |
| **IFRS 16.59(b)(iv)** requires disclosure of *"leases not yet commenced to which the lessee is committed"*; **IFRS 16 B20** — a capacity portion that is not physically distinct is not an identified asset | **VERIFIED** (standard text) | IFRS Foundation | Read IFRS 16 and its application guidance. Load-bearing for doc 01 S13 and the doc 05 §2.7 product line |
| **March 2019 IFRIC agenda decision** — cloud-hosted (SaaS) software is a service contract, because the customer cannot direct the use | **SECONDARY — re-verify** | IFRIC agenda decision archive | ifrs.org IFRIC agenda decisions, March 2019. Confirm the date and the wording before citing it as precedent in a customer-facing classification |
| **Microsoft $329.1bn** of leases not yet commenced (FY2026 10-K, commencing FY2027–FY2033); **Meta $278.99bn** of leases not yet commenced plus **$349.31bn** of non-cancelable contractual commitments incl. third-party cloud capacity, **$53.52bn** due 2026 (10-Q, 30 Jun 2026); **CoreWeave $60.7bn** of RPO, up from $15.1bn, ~5-yr weighted-average term (FY2025 10-K) | **UNVERIFIED — re-verify against the filings themselves before the pitch** | Package research digest | **EDGAR.** These are now the package's hardest top-down market anchor (doc 01 S13, doc 10 slide 7 and FAQ 14) and they are quoted to the hundred-million. Read each filing, confirm the figure, the period and the exact caption. **A wrong figure here is worse than no figure, because it is the one number in the deck that is supposed to be checkable** |
| **Carmen Li (CEO, Silicon Data) quote** in CME Group's launch release — *"For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against."* | **UNVERIFIED — re-verify verbatim** | Package research digest | CME Group press-release archive. Used in doc 01 S1, doc 07 §8.1 as the opening BD argument, and doc 13 Tension 3 Channel 5. **Not** in doc 10 — slide 4 carries the H100 dispersion figure instead. **Standing rule 3 applies: verbatim with a citation, or rewritten as an unquoted paraphrase** |
| The **four-condition** payment-processor test | **SECONDARY — and previously mis-attributed.** The four conditions are **FinCEN administrative-ruling interpretation (FIN-2013-R002 and related), not the text of the CFR.** Doc 03 §5 now cites it that way | FinCEN administrative rulings | fincen.gov administrative rulings index; read FIN-2013-R002. **Confirm the current ruling line — interpretive conditions can move without the CFR moving** |
| No **federal** agent-of-payee exemption; state-law only, ~22 states; **California Financial Code §2010(l)**; DFPI confirmation 16 Oct 2023; **New York has no clean exemption** | **SECONDARY / UNVERIFIED (mixed)** | Package research digest | CSBS state-by-state; California Financial Code text; the DFPI opinion letter itself. Counsel question, not a founder question |
| 50-state MTL programme ≈ **$1–3M and 18–36 months** | **ESTIMATE / SECONDARY** | Industry convention | A range quoted by counsel; confirm with C-US before it appears in a deck |
| **MiCA Art. 3(1)(5)** — "distributed ledger technology or similar technology" | **VERIFIED** | Regulation (EU) 2023/1114 | EUR-Lex |
| MiCA offer-exemption thresholds (<150 persons per Member State; <EUR 1M/12 months; utility tokens for an operating service) sit at **Art. 4(2)** | **VERIFIED — corrected.** Doc 03 §6 previously cited **Art. 4(3)**, which is wrong | EUR-Lex | EUR-Lex, Regulation (EU) 2023/1114, Art. 4 |
| MiCA **Arts. 59–60** require CASP authorisation regardless of any white-paper exemption | **VERIFIED** | EUR-Lex | EUR-Lex |
| Turkish **Law 6362 Art. 35/B and Art. 110/A** (inserted by Law 7518): 3–5 years plus 5,000–10,000-day judicial fine | **SECONDARY** | Package research digest | Resmî Gazete text of Law 7518; confirm with C-TR |
| Turkish **Law 6493 / Law 7192** payments perimeter; payment institution **TRY 30M**, EMI **TRY 80M** minimum equity; CBRT not BDDK | **SECONDARY** | Package research digest | CBRT regulations; C-TR. Amounts are periodically revised — **check the current figures, they will have moved** |
| **SEC TurnKey Jet** no-action letter, 3 April 2019, and its conditions | **VERIFIED** | SEC no-action letter | sec.gov |
| **Stripe Payments Company NMLS #1280479**, licensed in **all 50 states plus DC, Guam, PR, USVI** | **UNVERIFIED — see §3** | Package research digest | **NMLS Consumer Access (nmlsconsumeraccess.org)** — search the ID, read the licence list state by state. Licence scope changes; a stale scope claim in a legal memo is a real problem |

### 2.2 The 2026 competitive set — **the whole block requires re-verification**

Every row here is dated 2026, none of it is confirmable from the package's own materials, and it is the block most likely to be checked by the people it is shown to. See §3.

| Claim | Status | How to verify |
|---|---|---|
| **Stripe acquires OpenRouter, ~$7.5B, 19 Aug 2026**, 82 days after a $113M Series B at a $1.3B valuation | **UNVERIFIED** | Stripe newsroom; OpenRouter's own announcement; primary trade press with named sourcing. Confirm the price, the date and the Series B terms separately — three claims, not one |
| OpenRouter ~**$140M annualized**, 5–5.5% on top-ups, zero token markup, 8–10M developers, ~$2.5–2.8B routed spend | **UNVERIFIED** | OpenRouter's published pricing page for the take; the revenue and volume figures need a named primary source or must be dropped |
| **Touchmark**, YC S26, launched **14 Aug 2026**; 1-billion-token contracts on a named model; "best-in-class" contracts; RFQ board; founders Ilia Bolgov and Roman Yanushevskyi; regulatory design by **Tölt Strategies**, founded by **Dorothy DeWitt**, former Director of the CFTC's Division of Market Oversight | **UNVERIFIED** | YC's S26 batch directory; Touchmark's own site and docs; Tölt Strategies' site; DeWitt's CFTC tenure via CFTC press archives. **The DeWitt attribution is a claim about a named individual — verify it or do not make it** |
| **Portkey acquired by Palo Alto Networks**, announced 30 Apr 2026; $15M Series A; 500B tokens/day; **$180M+ annualized spend under management**; 24,000 orgs | **UNVERIFIED** | Palo Alto Networks investor relations and press releases; Portkey's announcement. **The $180M SUM figure is the anchor for the entire Layer 0 bps argument in doc 06 §1** — if it is wrong, that argument changes |
| **Vectoral**; Matt Lenhard, *"Who Are the Token Brokers?"*; *"a 40% discount is very unlikely unless you are one of the provider's top customers"*; "some companies lose >$1M/day" | **UNVERIFIED** | The original post; Vectoral's site. The Lenhard quote is used verbatim in docs 01, 02 and 10 — **verify the wording character by character before publishing it** |
| **CISPA Helmholtz audit of 17 relays: 45.83% failed model-identity verification**; a "GPT-5" endpoint serving GLM-4-9B; a "Gemini-2.5-flash" scoring 37% vs 83.82% | **UNVERIFIED** | The CISPA paper itself — find it on arXiv or CISPA's publications page, confirm the sample size, the methodology and the percentage. **An additional "+12.50% substantial deviation" figure appeared in doc 08 §2 D1, matched no source, and has been struck. Do not reintroduce it.** The 45.83% appears in docs 02, 04, 05, 08 and 10 |
| **UCSB study, ~428 routers: 9 injecting malware, 17 exfiltrating credentials** | **UNVERIFIED** | The paper. Same treatment as the CISPA figure |
| **CoreWeave**: list prices +25% July 2026; 96% of revenue take-or-pay; **$104B backlog**; near-term capacity "effectively sold out" | **UNVERIFIED** | CoreWeave's 10-Q / earnings release / earnings call transcript. **A public company's financials are the easiest thing in this table to verify and the most embarrassing to get wrong** |
| **Nebius Q2 2026 revenue $582.3M (+454% YoY); $20–25M revenue per MW** | **UNVERIFIED** | Nebius investor relations |
| **ICE × Ornn GPU Compute Futures on the OCPI**, announced 19 May 2026; first index built only from printed transactions; CEO Kush Bavaria | **UNVERIFIED** | ICE press releases; Ornn's own site. Contrast with the CME listing, which **is** verified |
| **Ornn and Silicon Data disagree materially on the same GPU on the same day** | **UNVERIFIED — and it is the core Layer 3 argument** | Pull both published series for the same GPU on the same dates and compute the divergence yourself. **This is verifiable by us directly, and it should be, with the workings kept.** It appears in docs 01, 02, 06, 10 and 11 |
| **Silicon Data**: $4.7M seed co-led **DRW and Jump Trading**; Bloomberg tickers SDH100RT…SDLLMTK; 95% neocloud / 100% hyperscaler / 80% global rental coverage; SDLLMTK expenditure-weighted and not independently reproducible | **UNVERIFIED** (the CME listing itself is VERIFIED — see §1) | Silicon Data's site and methodology documents; Bloomberg ticker lookup; the funding round via the investors' own announcements |
| **SF Compute**: $40M Series A ~$300M valuation Nov 2025; ~10% take; 13× revenue growth from July 2025; UEFI firmware standardisation; automated LINPACK burn-in; **"this-or-better" specification language**; automated SLA refunds | **UNVERIFIED** | SF Compute's docs and public rulebook for the spec language; the round via the lead investors. **The "this-or-better" phrasing is quoted as a design precedent in docs 02 and 04 — confirm they actually use those words** |
| **Stripe: one in six new AI-company signups is fraudulent; Radar blocked 3.3M risky signups across 8 AI companies in one month** | **UNVERIFIED** | Stripe's own published report or blog post |
| **Finout**: no AI commitment instrument discloses rollover treatment; utilization visibility broken across every vendor | **UNVERIFIED** | Finout's published research. **This is the single most exploitable claim in the package (doc 10 §2 point 2) and it is uncited** |
| **Flexera 2026: 29% of IaaS/PaaS spend wasted, first uptick in five years, AI-attributed** | **SECONDARY** | Flexera State of the Cloud Report. **And note the bridge, now stated in docs 01, 07 and 10: Flexera measures provisioning waste — idle, oversized, orphaned resources — not prepaid-commitment forfeiture.** Using it as a forfeiture number is the error a FinOps buyer will catch |
| **Cast.AI: enterprise GPU cluster utilization as low as 5%** | **SECONDARY** | Cast.AI's report. **A biased sample and a floor — never quote it as an average** (doc 02 §2.2 already says this; the others must too) |
| **Requesty ~$1.5M ARR on a $3M seed, 25,000 devs** | **UNVERIFIED** | Primary announcement |

### 2.3 Historical analogues — the package's rhetorical backbone

These are the arguments that make the strategy sound like it was written by someone who has read history. They are also the ones nobody in the room can check live, which is exactly why they must be right.

| Claim | Status | How to verify |
|---|---|---|
| **Arbinet 2003: 320 members, 8.0B minutes, $34.0M fee revenue, $8.2M EBITDA** | **UNVERIFIED — see §3** | Arbinet-theXchange's **SEC filings** (S-1, 10-K). It IPO'd, so the numbers are on EDGAR. **Verifiable in twenty minutes and currently unverified** |
| **Arbinet got 14 trial members for bandwidth vs 320 for voice** — "THE KILLER FACT" of doc 01's bandwidth analysis | **UNVERIFIED — see §3** | Arbinet's SEC filings and contemporaneous trade press. **This single number carries the entire "product-intrinsic failure" argument.** If it cannot be sourced, the argument must be rewritten around the RateXchange fulfilment data, which is at least in an S-1 |
| **Arbinet mechanics**: matching every four hours, independently measured route quality, auto-cascade, paid sellers before collecting, ~88% of trading revenue credit-covered (GMAC Commercial Finance and SVB at 43%), "CreditWatch" every four hours | **UNVERIFIED** | Same filings. These mechanics are copied wholesale into doc 04 §7 and doc 08 §4 (Clear Watch) — **if the precedent is wrong, the design is still fine, but the justification is not** |
| Arbinet acquired by Primus 2010 for **$28M in stock**; member count +74% (2005→2006) while minutes +6% | **UNVERIFIED** | Primus/Arbinet merger filings on EDGAR |
| **RateXchange full-year 2000 revenue $91,223** against a $44.7M net loss; fulfilment cycles 60–90 days against a one-month contract; "as many as nine out of ten transactions fail" | **UNVERIFIED — see §3** | **RateXchange's S-1 / 10-K on EDGAR.** The $91,223 is quoted in docs 01, 05 (twice) and 10 as the killer argument against building a matching engine first. It is a precise number from a public filing — get the filing |
| **Enron: just over 300 bandwidth trades in all of 2000 (~1.2/business day); Broadband gross margin negative Q2 2001** | **SECONDARY** | Enron's own filings pre-bankruptcy; the Powers Report; academic post-mortems |
| **Global Crossing 10-K** says carriers wanted a sales channel, not a market | **UNVERIFIED** | EDGAR. If quoting, quote the sentence |
| **64% of financial futures contracts launched 1975–1982 failed** (Deborah Black, 1985; 16 of 25 gone by 1985) | **SECONDARY** | Black, *Success and Failure of Futures Contracts: Theory and Empirical Evidence* (1985). Get the monograph; confirm the percentage and the sample. Doc 01 already corrects the common mis-attribution to Fischer Black — keep that correction |
| **Silber (1981)** on new-contract failure; commercial paper futures killed by T-bill cross-hedging | **SECONDARY** | Silber, "Innovation, Competition, and New Contract Design in Futures Markets," *Journal of Futures Markets* |
| **Gray (1966)** on speculator entry; **Petzel (2001)** on correlated liquid neighbours | **SECONDARY** | The original papers |
| **Bank of England: "liquidity is a consequence rather than a cause of contract success"** (Corkish, Holland & Vila) | **SECONDARY** | BoE Quarterly Bulletin / working paper. **Quoted verbatim in doc 10 §5 — verify the wording** |
| **Baltic Exchange**: traces to a London coffee house **1744**; **BFI 1985**, reconstituted as **BDI 1999**; panel of ~42 shipbrokers; BDI = 20 routes, Capesize 5 / Panamax 5 / Supramax 10, weighted 40/30/30; **acquired by Singapore Exchange November 2016 for ~£77M**; revenue ~£18–20M/yr pre-acquisition | **Mixed: the SGX acquisition is SECONDARY-strong; the revenue figure is UNVERIFIED** | SGX's own acquisition announcement and annual reports; the Baltic Exchange's published methodology for the panel and route weights. **Doc 10 slide 12 previously claimed the Baltic "outlived every exchange built on top of it" — it was bought by one, and the slide is corrected.** The ~£18–20M revenue figure is tagged [SOFT] in doc 06 and must not be published without a source |
| **BIFFEX delisted around 2002**; route-specific FFAs thrived | **UNVERIFIED — see §3** | Baltic Exchange history; academic literature on freight derivatives. The year is stated as "around 2002" throughout, which is the right hedge until it is confirmed |
| **Dry FFA volumes 2,524,271 lots in 2021** | **UNVERIFIED — see §3** | FIS / Baltic Exchange / Clarksons annual volume statistics. **A six-significant-figure number with no source is worse than a rounded one with a source** — either source it or write "over 2.5 million lots" and attribute |
| **NYMEX Light Sweet Crude (Rulebook Ch. 200): sulphur ≤0.42% by weight, API gravity ≥37° and ≤42°**, plus the other bands; three named originators (Enterprise, Enbridge, Plains) | **UNVERIFIED — see §3** | **CME's own published NYMEX rulebook, Chapter 200.** It is a public PDF. This spec is the central analogy of doc 04 §2.2, doc 03 §7, doc 10 slide 5 and doc 11 — **it appears in the CFTC comment letter, where a wrong spec would be checked by staff who know it** |
| **Henry Hub incorporates by reference "the specifications set forth in the FERC-approved tariff of Sabine Pipe Line LLC"** | **UNVERIFIED** | The NYMEX NG rulebook chapter. Same treatment — it is quoted in doc 04 §2.2 |
| **ICE Coffee "C"** par grade with a differential table for named substitutes | **SECONDARY** | ICE's coffee rulebook |
| **Nord Pool**: Euphemia uniform-price implicit auction; CCP by automatic novation; **€30,000 minimum collateral for all members** | **UNVERIFIED — see §3** | Nord Pool's published membership and collateral requirements. **The €30,000 figure is quoted as precedent for T&E's own collateral design** |
| **PJM RPM**: UCAP in $/MW-day, Base Residual Auction three years forward, downward-sloping VRR curve anchored on Net CONE | **SECONDARY** | PJM's manuals |
| **EPİAŞ sequencing**: balancing 2006 → day-ahead 2009/2011 → intraday 2015 → gas spot 2018 → futures 2021 | **SECONDARY** | EPİAŞ / EXIST published history |
| **EU ETS**: >90% free allocation in Phase I; €100/tCO₂ penalty cumulative with still owing allowances; Phase I explicitly to "establish the necessary infrastructure for monitoring, reporting and verification"; €0.10–1.20 in 2007; Trusted Account Lists, 26-hour transfer delay, four-eyes authorisation, Europol read-only access | **SECONDARY** | The ETS Directive and Commission registry regulations. The quoted phrase should be checked against the Directive's recitals before it is quoted |
| **ARIN / RIR IPv4 transfers: 752 transactions, ~$60.6M in 2024**; RIPE 24-month hold and no needs test absorbed **+6.8M addresses in 2025**; LACNIC's leasing ban produced its steepest-ever outflow; AFRINIC isolated | **UNVERIFIED — see §3** | **ARIN's published transfer statistics** (arin.net) and the equivalent RIPE NCC and LACNIC statistics. **This is the S6 provider-flip argument — the single most important persuasion asset for the provider conversation in doc 07 §8 — and it is currently unsourced.** All four registry facts must be checked separately |
| **AWS RI Marketplace: 12% of upfront, $50k lifetime cap per seller** | **SECONDARY** | AWS's own documentation. Easy to verify; do it |
| **StubHub FY2024: $1.771B on $8.68B GMS (~20.4%)**; $600k seed 2000; cash-flow positive 2005 on ~$200M GMV; $310M exit 2007; ~25% combined take; FanProtect | **SECONDARY / mixed** | StubHub's F-1 / 10-K for the FY2024 figures; contemporaneous press for the 2000s history |
| **CME: $0.707 per contract; ~0.007 bps rates, 0.024 equity index, 0.11 WTI** | **SECONDARY** | CME's 10-K (average rate per contract) and published fee schedules. **Directly checkable — and doc 06 §1 tags it [HARD], which it is not until someone opens the 10-K** |
| **ICE FY2025: revenue $9.931B, net income $3.315B** | **SECONDARY** | ICE's 10-K |
| **KBF (Knowledge Boundary as Fingerprint)**: ~$22 one-time enrolment, $0.39 to audit 16 models, 155/155 economically relevant substitutions detected at p<0.05, 0/30 false positives across six deployment variations | **UNVERIFIED** | The KBF paper. The **rule-of-three** correction in doc 08 §3 (zero failures in 30 controls bounds the FPR only at ε ≤ 0.10) is **ours and is arithmetically sound** — that part needs no external source |
| **MET (Model Equality Testing)**: MMD with string kernel, ~10 samples/prompt, median 77.4% power; **LLMmap/MET agreement 74.1%, κ = 0.512** | **UNVERIFIED** | The papers |
| **Artificial Analysis Intelligence Index v4.1.1** and its component weights; **Endpoint Accuracy Index range 70% (Cloudflare) to 101% (Amazon Bedrock)** | **UNVERIFIED** | artificialanalysis.ai methodology page. **Doc 04 §2.2 incorporates this index by reference into the contract spec — a rulebook cannot incorporate a version that does not exist.** Pin the version only after confirming it |
| **IOSCO Principles for Financial Benchmarks**, esp. **P7** *"anchored by observable transactions entered into at arm's length"*, P5, P8 | **VERIFIED** (published standard) | IOSCO FR07/13. Confirm the P7 wording verbatim before quoting it in the CFTC letter |
| **Model deprecation dates**: gpt-3.5-turbo / gpt-4 / gpt-4-turbo / o1 / o1-pro **23 Oct 2026**; gpt-5-2025-08-07 / o3 / o3-pro **11 Dec 2026**; realtime/audio **20 Jan 2027**; Anthropic's 61-day window on claude-opus-4-1; OpenAI preview models as little as two weeks' notice | **UNVERIFIED** | OpenAI's and Anthropic's published deprecation pages. **These change; re-check before any dated claim is published** |
| **Provider rate-card multipliers**: cache read 0.1×, cache write 1.25×/2.00×, batch 0.5×, long context 2×, DeepSeek cache hit ~3.2% of a miss, tool-definition overhead 286–406 to 6,600 tokens | **SECONDARY** | The providers' own pricing pages. **These are the dTok weights in doc 04 §2.1 — the unit of account depends on them, doc 04 §10 gate 1 already flags this as the residual risk, and they must be re-checked at every series listing** |
| **Enterprise LLM API share: Anthropic 40%, OpenAI 27%, Google 21%** | **UNVERIFIED** | Menlo Ventures or equivalent. **This is what makes G1 fail its population rule and not launch** (doc 04 §2.2, doc 01 Part 6 gate 5) — a load-bearing number for a launch decision |
| **Menlo: $11.5B → $37B enterprise genAI spend 2024→2025** | **SECONDARY** | Menlo Ventures' published report |
| **Microsoft exchange policy: "Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date"** | **VERIFIED** (Microsoft Learn, exchange-and-refund policy) | learn.microsoft.com — the Azure reservations exchange-and-refund policy page. **Re-check before every customer conversation that relies on it; Microsoft revises these pages** |
| **Azure reservation cancellation: refund to the original payment instrument (card, or next invoice for MCA wire); $50,000 rolling-12-month cancellation cap is reservations-wide for a billing profile or enrolment** | **VERIFIED** (Microsoft Learn) | Same page. **Corrected from the package's earlier claim that PTU refunds return "as Azure credit, never cash, capped at $50k" PTU-specific — wrong twice** |
| **Bedrock Provisioned Throughput bills hourly regardless of use; Vertex charges the full term on early cancellation; OCI 744-hour floor** | **SECONDARY** | Each provider's own documentation and order-form terms |
| **H100 observed spot range $2.19–$11.06 per GPU-hour, August 2026; neocloud median $4.17, hyperscaler median $7.89** | **UNVERIFIED — and it is the deck's headline number** | **This one we can and must own.** Rebuild it from the underlying observations, publish the method, keep the workings, and state the sample and its date. It is used in docs 01, 02, 03, 10 (slide 4 carrier) and 11 §1. **Corroborated in substance by Carmen Li's CME quote (§1), which is a strong independent second** |
| **~44× legitimate published price spread on the same nominal token; thirteen independently varying attributes; 15× tokenizer variance across languages** | **ESTIMATE (ours) / SECONDARY** | Ours to reproduce from rate cards. Show the stack: batch 0.5 × cache read 0.1 = 0.05, fast 2 × residency 1.1 = 2.2, ratio 44×. **Publish the arithmetic, not just the number** |
| **Turkey: >60% of non-adopters cite legal uncertainty as the top AI barrier** | **UNVERIFIED** | The underlying survey |
| **BCG: 92% of new data-centre capacity pre-committed before construction; 1% vacancy; $2.3T AI compute market 2030** | **SECONDARY** | BCG's published reports |

### 2.4 Ours — estimates, not observations

Everything in this block is T&E's own judgement. It may be published, labelled, with the method shown. None of it should ever be tagged [HARD].

| Estimate | Where | Basis |
|---|---|---|
| Layer 0 scan-to-paid conversion **24.5%** | doc 06 §7 driver 1 | Pure judgement. **The weakest number in the model**, and the first thirty scans replace it |
| Layer 2 take **9.2% → 8.2%**; published schedule 6% / 3% | doc 06 §1 | Benchmarked against AWS 12%, SF Compute 10%, StubHub ~20% |
| Failure rate 3.8% → 1.6%; imbalance multiple 1.18×; seller recovery 55% | doc 06 §2, doc 08 §4 | Judgement. Over-provision (×3) until 100 realised events exist |
| Guarantee levy **40 bps per side**, diverted from the take | doc 04 §7, doc 08 §4, doc 06 §1 | Ours. **Absent from the CSV — see doc 06 "Known model corrections" A1** |
| Per-buyer guarantee cap **lesser of $250k or 15% of Fund balance** | doc 04 §7, doc 08 §4 | Ours, and a correction to a flat $250k that was incoherent against a small Fund |
| Seller-stranding decay **30%/yr after year one** | doc 06 §7 driver 4 | Ours, illustrative. The point is that the CSV's growing-annuity treatment is wrong, not that 30% is right |
| Layer 1 → Layer 2 **substitution at ~⅓ of recovered value** (band 25–50%) | doc 06 "Known model corrections" **A4** | Ours, illustrative and directional. The point is that the CSV models **zero** substitution while both lines draw on the same book, not that one third is right |
| **~32% of the modelled buyer count is already-acquired** cross-grade Register customers | doc 06 **A5**, doc 07 §3.4, doc 10 FAQ 17 | Ours, derived from the CSV's own rows: 122 sellers and 378.2 buyers against 194.2 paying Register customers at M48. The arithmetic is checkable; the behavioural assumption that a cross-grade seller converts to a buyer is not |
| Enterprise LLM API spend split **Anthropic ~40% / OpenAI ~27% / Google ~21%** | doc 07 §3.4, doc 10 FAQ 17 | **SECONDARY — re-verify.** Third-party survey data, and it moves quarterly. Load-bearing for the cross-grade buy-side argument, so label it as a snapshot with its date whenever it is used |
| **Two-sided coverage targets: ≥60% by month three of RFQ activity, ≥80% at Layer 2 GA** | doc 07 §12 metric 13 | Ours. No comparable exists for this market; the targets are set to be falsifiable, not benchmarked. The **Arbinet 74% members / 6% volume** contrast behind the metric is itself SECONDARY and sits in §2.3 |
| Probe cost **$0.39–$1.04/endpoint/day** at the canonical cadence | doc 05 §4.2, doc 06 §2 | Ours, arithmetic shown line by line from published token prices |
| Grade floors (dCI ≥55/42/28/15, speed, TTFT, availability, tool-call validity) | doc 04 §2.2 | Ours. Calibrated against public benchmark distributions, **not** externally validated |
| dTok weights and R_out (5.0/5.0/4.0/3.0), ρ = 4.0, mix band 35% | doc 04 §2.1 | Ours, **built on provider rate cards that are SECONDARY and moving** |
| α = 0.15, A_floor $0.25/M dTok | doc 04 §6 | Ours. Doc 04 §10 already names this as a falsification watch item |
| Restructuring recovery ρ ≈ 0.35–0.55 | doc 08 §2 | Ours [EST], already labelled |
| Collections at 20–35% of face at 25–40% commission | doc 08 §4 | Ours [EST], already labelled |
| All Layer 3 pricing (terminal seat, data feed, redistribution, settlement licence, royalty) | doc 06 §1 | Ours [SOFT]. **No comparable was checked** — the first five paid data conversations replace it |
| Baltic ratio of ~2 bps of the underlying physical market | doc 06 §3 | Ours, derived from a Baltic revenue figure that is itself [SOFT] and unverified. **A ratio built on an unverified numerator is an unverified ratio** |
| YC standard deal $125k/7% + $375k MFN | doc 06 §5 | **[UNVERIFIED] and already labelled as such.** ycombinator.com/deal |

---

## 3. The re-verification list — nothing here may be filed, pitched or published as-is

**This is the operative section.** Each item below is load-bearing somewhere in the package and unconfirmed. Assign each an owner and a date before the CFTC filing, the YC application and the seed deck — whichever comes first.

**A · The entire 2026 competitive set.** Every row of §2.2 without exception:

1. **OpenRouter → Stripe, ~$7.5B** (and the $113M Series B at $1.3B, 82 days prior)
2. **Touchmark** — YC S26 status, 14 Aug 2026 launch, contract design, founders, and the **Tölt Strategies / Dorothy DeWitt** regulatory-design attribution
3. **Portkey → Palo Alto Networks** — the acquisition, and the **$180M+ SUM** figure that anchors doc 06's Layer 0 bps argument
4. **Vectoral** — the company, the Lenhard post, and the *"a 40% discount is very unlikely…"* quote verbatim
5. **The CISPA 45.83% relay audit** — the paper, the sample, the methodology. (The "+12.50% substantial deviation" figure has already been struck as unsourced.)
6. **CoreWeave and Nebius Q2 2026 figures** — +25% list, 96% take-or-pay, $104B backlog; Nebius $582.3M and +454%. These are public-company numbers; there is no excuse
7. **Ornn / ICE** — the 19 May 2026 announcement, the OCPI, and above all **the claim that Ornn and Silicon Data disagree materially on the same GPU on the same day**, which we can and should demonstrate ourselves with the workings kept

**B · Named institutional facts.**

8. **Stripe's NMLS #1280479 and its claimed 50-state-plus-territories scope** — check NMLS Consumer Access directly; the scope claim sits in a legal memo (doc 03 §5) and a PRD constraint (doc 05 §1)
9. **Arbinet's 2003 figures** (320 members, 8.0B minutes, $34.0M fee revenue, $8.2M EBITDA) — SEC filings on EDGAR
10. **The 14 bandwidth trial members vs 320 voice members** — the load-bearing "product-intrinsic failure" fact of doc 01. If it cannot be sourced, rewrite the argument around the RateXchange fulfilment disclosures
11. **RateXchange's $91,223 full-year 2000 revenue** — the S-1/10-K on EDGAR. Quoted three times in the package as the reason not to build a matching engine first
12. **ARIN's 2024 transfer statistics** (752 transactions, ~$60.6M) and the RIPE +6.8M / LACNIC / AFRINIC claims — the S6 provider-flip argument depends entirely on these
13. **Nord Pool's €30,000 minimum member collateral** — precedent for our own collateral design
14. **The NYMEX WTI sulphur ≤0.42% / API gravity 37–42° specification** (and the Henry Hub / Sabine Pipe Line incorporation-by-reference wording) — CME's own public rulebook. **This appears in the CFTC comment letter, where staff will know the spec**
15. **SF Compute's "this-or-better" specification language** — confirm they use those words before citing them as a design precedent
16. **The BIFFEX delisting (~2002)** — confirm the year, or keep the hedge
17. **"Dry FFA volumes 2,524,271 lots in 2021"** — six significant figures with no source. Source it or round it and attribute it

**C · Also unconfirmed, and used in the highest-stakes artefact.** The **CFTC docket number, RIN, Federal Register citation, comment deadline and the two quoted sentences** (§2.1). Doc 11 is written against all five. Verify them first, before anything else on this list.

**D · The two research files that still state 5 October without the "pending regulatory review" qualifier.** Not a verification task — a correction task, and it is outstanding:

18. **`../research/00-digest.md`** — the CME × Silicon Data bullet in §G, and the CEA §1a(9) note in the same section ("once CME lists futures (5 Oct 2026)"). Both give the date flat.
19. **`../research/regulatory_memo.md`** — §1 item 3 ("CME/NYMEX lists Silicon Data H100 and B200 Rental Index futures on 5 October 2026") and the CEA §1a(9) passage under *The spot/derivative line* ("Once CME lists H100 futures on 5 October 2026, that condition is satisfied by its own terms"). The memo's *Market context* entry does carry the qualifier, which is why the omission elsewhere reads as an oversight rather than a position.

Add the qualifier at each occurrence, or every future draft written from these files reintroduces the error that §1 records as fixed. **The CEA §1a(9) sentences matter most:** they make a legal conclusion turn on the listing date, so an unqualified date there is not a loose adjective — it is a conclusion asserted before its own precondition is final.

**What is NOT on this list, because it is verified.** The **CME × Silicon Data listing** — the two contracts, the 5 October 2026 date, NYMEX, the **"pending regulatory review"** condition, and both executive quotes (Pete Keavey of CME Group; **Carmen Li, CEO of Silicon Data**). That is confirmed from CME's own press release and may be stated, quoted and attributed. It is also the only element of the 2026 competitive picture that may be.

---

## 4. Standing rules

1. **A number without a source does not go in a filing.** Not softened, not hedged — out. The CFTC letter is a dated, attributable, permanent public document, and doc 11 §2 already identifies overstatement in it as the highest-consequence error available to this company.
2. **[HARD] is a claim about provenance, not about confidence.** Several items tagged [HARD] in doc 06 are **SECONDARY or UNVERIFIED** here. Where the two disagree, this document governs, and the tag in doc 06 should be corrected as each item is verified.
3. **Quotes are verbatim or they are paraphrases.** Every quoted sentence in this package — the CFTC's two, Lenhard's, Conrad's, the Bank of England's, IOSCO P7's, Appendix C's, Microsoft's exchange policy, and both CME executives' — is either character-for-character correct with a citation, or it is rewritten as an unquoted paraphrase. There is no third option.
4. **Verify by primary source, not by search-result summary.** Every item in §3 names a specific primary artefact: an EDGAR filing, a rulebook chapter, a registry statistics page, a regulator's own release. Read the artefact.
5. **Re-verify anything dated.** Model deprecation schedules, provider rate cards, Microsoft's exchange policy, licence scopes and benchmark index versions all move. Anything in this package with a date on it has a shelf life measured in weeks.
6. **Keep this document current.** When an item is verified, move it up and record the source and the date checked. When one cannot be verified, cut the claim from every document that uses it — and note here that it was cut, so nobody reintroduces it from memory.
