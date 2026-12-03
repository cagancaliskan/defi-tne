# T&E — Legal & Regulatory Playbook

**Prepared:** 26 August 2026 · **For:** the founder — technical, Istanbul, not a lawyer. Turkish opco now, Delaware holdco later, YC in view.
**Companions:** `01-strategy-teardown.md` · `../research/regulatory_memo.md` · `../research/00-digest.md`

> **STANDING DISCLAIMER.** Research, not legal advice. No lawyer has reviewed it. Parts rest on law that is genuinely unsettled or actively moving; those are flagged. Use it to arrive at counsel meetings prepared — not instead of the six opinions Section 10 says you must buy.

---

## 1. The one-page summary

**1. This is a payments problem, not a securities problem.** Founders worry about the SEC and the SPK. The triggers that bite at your stage are money-transmission triggers. In all three jurisdictions the decisive question is identical: *does a balance ever sit in an account T&E controls, and does T&E decide when it moves?* Answer no, permanently, and roughly 80% of the exposure here disappears.

**2. Do not tokenise.** Turkish Law 7518 and EU MiCA Art. 3(1)(5) both draw their perimeter with the words *"distributed ledger technology or similar technology."* A PostgreSQL row is outside both. The same entitlement as an ERC-20 is inside a Turkish regime carrying 3–5 years' imprisonment and an EU CASP licence requirement. Highest-confidence conclusion in the pack.

**3. Provider terms are enforced by self-help, and the victim is your customer.** Nobody has ever sued a credit broker. They terminate accounts instantly, unappealably, mid-production — Anthropic killed the subscription-arbitrage cohort in 48 hours in February 2026. The defence is not better contracts. It is an architecture where **nothing transfers**, so no clause is engaged (Section 7).

**4. The CFTC window closes 20 October 2026 and it is free.** The Commission has named your gap in the Federal Register. A comment letter is permanent, public, costs a few thousand dollars of review, and positions you as infrastructure rather than a target (Section 9).

**5. Delaware escheatment is the one legal item that should influence the structure decision itself** — and it is cheap to neutralise if you decide now (Section 3).

**Plus one nobody asked about that outranks most of these on severity: export controls.** US advanced-computing rules reach *remote access to controlled compute by restricted parties*. A venue selling lightly-diligenced buyers H100-hours is a textbook diversion channel. Own workstream, own counsel.

| | |
|---|---|
| **Fatal** | Holding credits or funds on your ledger · tokenising · leverage/margin/financing · marketing credits as appreciating · brokering keys or accounts |
| **Manageable** | MASAK · ETBİS · KDV · DST · e-commerce tiers · EU (non-tokenised, no EU entity) · reseller licensing |
| **Needs a lawyer** | Turkish payments perimeter · Turkish withholding characterisation · US money transmission with a New York answer · Delaware escheatment model · the e-money fork · export controls · the CFTC letter |
| **You decide alone, free** | No tokens · no custody · no escrow · no leverage · no stablecoin payouts · the marketing policy · no-expiry/no-fee terms · agent-of-seller-only drafting |

---

## 2. What you must never do

| # | Rule | The consequence |
|---|---|---|
| 1 | **Never hold credits on T&E's ledger.** | Credits in your ledger with you controlling redemption is the *CFTC v. Monex* (931 F.3d 966, 9th Cir. 2019) fact pattern — no "actual delivery," so a retail trade becomes a futures contract that must trade on a DCM, and off-exchange futures are illegal under CEA §4(a). |
| 2 | **Never buy, sell, transfer, broker or hold API keys.** | OpenAI §3.3(g) and Mistral §2.2(h) — verbatim identical — bar transferring keys *"from, to, or with a third party,"* drafted symmetrically so one clause catches seller, buyer and intermediary at once, enforced by instant termination of your customer's production account. |
| 3 | **Never take custody of funds — no escrow, no float, no settlement account in your name.** | Federal MSB registration under 31 CFR 1010.100(ff) plus state MTLs (~$1–3M and 18–36 months for 50 states, **New York having no clean agent-of-payee exemption**), and in Turkey unlicensed provision of payment services is prohibited outright under Law 6493. |
| 4 | **Never offer leverage, margin, financing, BNPL, or a holdback past 28 days.** | CEA §2(c)(2)(D) treats leveraged, margined or financed commodity transactions with non-eligible-contract-participants *as if* they were futures requiring a DCM, and the only escape — actual delivery in 28 days — rests on guidance the CFTC **withdrew on 10 December 2025 with nothing replacing it**. |
| 5 | **Never tokenise.** | Law 6362 Art. 35/B (inserted by Law 7518) makes unauthorised crypto-asset trading, custody or transfer punishable under Art. 110/A by **3–5 years' imprisonment plus a 5,000–10,000-day judicial fine**, and MiCA Arts. 59–60 require CASP authorisation to run a trading platform regardless of any white-paper exemption. |
| 6 | **Never pay sellers in stablecoin or crypto.** | The FinCEN payment-processor exemption (31 CFR 1010.100(ff)(5)(ii)(B), as interpreted by FinCEN administrative rulings including FIN-2013-R002) requires clearance through a system admitting only BSA-regulated institutions — card and ACH qualify, stablecoin does not — so one product decision makes you a registered MSB with AML, SAR and recordkeeping duties. |
| 7 | **Never let marketing say prices will rise, that credits appreciate, or that anyone made a return.** | *In the Matter of Munchee Inc.* (settled SEC administrative order, Dec 2017) (Dec. 2017) turned an otherwise-consumptive instrument into a security substantially because of how it was marketed, and the mirror risk is Turkey's *yatırım sözleşmesi* limb, where unauthorised capital-markets activity carries 2–5 years plus a 5,000–10,000-day fine under Law 6362 Art. 109. |

**Three more for the same wall. 8.** Never appear in the token payment chain — Anthropic: *"Customers may not pay for, resell, or intermediate Claude usage on their end users' behalf."* **9.** Never accept anonymous supply or buy inventory because it is cheap; grey-market discounts run 94–98%, and a seller with a real cost basis does not clear at six cents on the dollar — if a listing is **60% below the prevailing T&E index for the same (G,R,D)**, it is stolen. The baseline matters: measured against provider on-demand list the test is meaningless, because a legitimate 1–3 year prepaid commitment already clears at ~0.30 × list (doc 08 §2.4). **10.** Never run a pooled fund that takes other people's money to buy compute; that is a security and probably a 1940 Act investment company.

---

## 3. The corporate structure decision

**Recommendation: Turkish opco now. Delaware C-corp holdco at your first institutional round — not before, not much after. Turkish entity becomes a wholly-owned cost-plus service subsidiary. No Cayman, no Estonia; a UK or Irish sales entity only when EU procurement forces it.**

**When to flip.** On the first of: **(a)** YC acceptance or a US term sheet — YC funds Delaware C-corps and US institutions will not take Turkish-law shares; **(b)** a US enterprise customer requiring a US contracting entity; **(c)** the TR↔TR FX constraint becoming a live product problem, since a non-resident counterparty is the cleanest exception.

**"Not before" means not before the trigger — it does not name a month.** On the current plan the first institutional round is targeted for **months 6–9** (§11), so a flip in month 6 is on schedule, not early: the constraint is the trigger, not the calendar. If trigger (a), (b) or (c) fires in month 6, flip in month 6. What "not before" forbids is flipping speculatively, with no trigger and no round in sight.

**Do not flip before revenue** — it costs money, starts US filings and 409A cycles, buys nothing yet. **Do not flip late either.** The cost of the flip rises with the value of what the Turkish entity owns: the later you go, the more IP, contracts and goodwill must be valued and migrated, and the bigger the Turkish tax event. The window is narrow and sits at the first institutional round.

**What it costs legally.** Reorganisation fees in the low tens of thousands USD, compressed by YC's standard documents (*estimate — confirm*). Turkish tax on the founders' share-for-share exchange, which can be a realised gain — ask before, not after. IP migration and transfer pricing, needing contemporaneous documentation from day one: cheap prospectively, expensive to reconstruct. Permanent dual compliance. And escheatment.

### Delaware escheatment, quantified

Under *Texas v. New Jersey*, 379 U.S. 674 (1965), unclaimed property escheats **first** to the state of the owner's last known address in your records, and **second — where no address is recorded — to the state of incorporation.** Delaware is the most aggressive unclaimed-property jurisdiction in the US, with a mature audit industry and long look-backs.

> **Annual accrual ≈ B × b × a** — **B** = credit balance sold onto T&E's own books that year; **b** = breakage (never redeemed by end of dormancy); **a** = fraction with no owner address recorded.

Illustrative only: at B = $50M, b = 3%, a = 20% you accrue **$300k/year**. Delaware's estimation methodology grosses unfilled years up across the look-back with interest, so a five-year-old company that never modelled this can face a seven-figure assessment on a low-seven-figure float.

**Every term is a product decision, not a legal fact.** **Set B = 0** — never issue a stored balance; the Layer 0–3 architecture does not require one, and with no balance on your books the exposure is structurally zero. **Set a ≈ 0** — you are doing KYB anyway, so capture a verified registered address for every counterparty; that pushes property to first-priority states, and **37 states exempt gift cards that do not expire and carry no fees.** **Draft credits as a contractual entitlement to services, not stored monetary value** — the same drafting helps the Turkish e-money question. **Know the limits:** Delaware, DC, Georgia, New Jersey and New York all escheat gift cards, **Georgia and New York at full face value**; and the B2B exemptions (broad: IL, KS, MD, OH, VA; limited: IN, IA, MA, MI, NC, WI; deferral: AZ, TN, MO) are framed around receivable credit balances, so **whether a prepaid compute credit is a "credit balance" or "stored value" is unresolved and materially outcome-determinative.**

**The line to remember: escheatment is the cost of a product decision, not an incorporation decision — but if you make that product decision wrongly, Delaware is the worst state in America to have made it in.** Model it before the reincorporation.

**The alternatives.** *Cayman* is standard for token issuance and funds, but you have banned tokenisation — which removes the only real reason — and YC and US VCs push you to Delaware anyway, so you pay for the flip twice. *Estonia OÜ* is cheap and EU-domiciled, but an EU operating entity pulls you toward MiFID II, MiCA and PSD2/EMD2 — the exact perimeters you are staying outside. *UK Ltd* is credible for EU/UK procurement, but the FCA's payments perimeter is as tight as the EU's and US investors still want Delaware on top: **a later sales subsidiary, not a holdco.**

---

## 4. Turkey compliance checklist

| Regime | Applies? | Threshold | Cost | Do this |
|---|---|---|---|---|
| **SPK (6362)** | Not for spot; **yes** for forwards | Definitional | 2–5 yrs + 5,000–10,000-day fine (Art. 109); SPK can halt, void trades, claw back assets (Art. 99) | Spot only from Turkey. Never offer forwards or futures from a Turkish entity — Communiqué III-37.1 Art. 3(ö) captures derivatives on *"bir mal fiyatına"* and on measurement values, which a compute index squarely is |
| **MASAK (5549)** | Not yet, by any route | ETAHS scale (>TRY 10bn net volume); a payments licence; or tokenising | Compliance officer + programme once triggered | Build KYB and sanctions screening now anyway — your banking partners are obliged parties and will push their KYC onto you contractually, and you cannot retrofit KYB onto a live seller base |
| **Payments / e-money (6493)** | **Yes if you touch money — and it is the CBRT, not BDDK** (Law 7192, 2019) | Definitional | Payment institution **TRY 30M** minimum equity; **EMI TRY 80M**, maintained not spent | Never touch the money. A licensed Turkish PSP collects; T&E contracts as a technical/marketplace service provider and invoices commission separately |
| **E-commerce (6563/7416)** | **Yes — ETBİS applies now** | ETBİS not volume-tiered. Orta >TRY 10bn; Büyük >TRY 30bn + 100k txns; Çok büyük >TRY 60bn + 100k txns | Licence fee at scale from 0.3% of the excess over TRY 10bn | Register with ETBİS; implement disclosure, order handling, IP takedown, complaints. The *çok büyük* tier bans running financial services alongside the marketplace — a landmine for any Turkish payments ambition |
| **KDV** | Yes, 20% | — | Agent: commission only. Principal: **full consideration** | Stay an agent and align tax with payments; claiming agency for licensing while taking principal margin for tax will not survive scrutiny |
| **DST (7194)** | In scope, practically **no** | Needs **both** TRY 20M Turkish **and** EUR 750M worldwide revenue | 5% from 1 Jan 2026; 2.5% from 2027 | Nothing — but it does not disappear by moving to Delaware |
| **KVK Art. 30 withholding** | **Yes — highest-probability Turkish tax exposure** | Cross-border payments | Commercial income **0%**; royalty/*gayrimaddi hak* **20% on gross, non-recoverable**; digital advertising 15% (treaties do not eliminate it) | Draft supplier contracts to support the **service** characterisation; get a written opinion. On marketplace margins, 20% gross withholding is fatal |
| **FX / TRY** | **Yes — architectural** | TR-resident ↔ TR-resident service contracts | Fine TRY 3,000–25,000, doubled for repeats — trivial. The product constraint is not | Below |
| **Crypto (7518)** | **No — if you never use a chain** | DLT is a definitional gate | 3–5 yrs + judicial fine | Stay off-chain. Bright line, not a balancing test |

**The e-money fork.** Regulation Art. 3(1)(i) defines electronic money as stored value *accepted as a means of payment by persons other than the issuer.* Credits redeemable only against T&E's own service are closed-loop and outside the regime; credits redeemable across many independent third-party sellers are very likely e-money, requiring an EMI licence with **TRY 80M** of maintained equity. A marketplace pitching "one credit, many providers" walks straight into it. **Mitigation:** make the unit an entitlement to a *specific seller's* capacity — a transferable service contract — not general-purpose scrip. The **unit of account** can still be standardised (a graded throughput-hour) without the **credit** being fungible currency across sellers. Hardest thing here to unwind later; resolve it before you write the ledger schema.

The identical test sits in EMD2 Art. 2(2). The identical trap sits in the commercial-agent exclusions of Law 6493 Art. 12(2) (*ticari temsilci*) and PSD2 Art. 3(b) — **both fail if you act for both sides. Design once for all three: be the seller's agent only.** Note *ticari temsilci* is a defined Turkish Commercial Code concept; papering a US-style agent-of-payee clause into Turkish seller terms does not make you one.

**The TRY-denomination constraint.** Decree No. 32 Art. 4(g) and Communiqué 2008-32/34 Art. 8 require contracts between Turkish residents for goods and services to be denominated and paid in TRY, so **a single USD order book cannot lawfully clear a TR-resident-seller → TR-resident-buyer trade.** Four ways out, best first: **(1)** make a non-resident entity the contracting counterparty — if the Delaware holdco is a party the rule does not bite, an independent argument for flipping earlier; **(2)** fit an exception — foreign-currency-earning services, software produced abroad, hardware/software licensing and service contracts, cross-border electronic communications services — but **have counsel name the one you fit, in writing, before relying on it**; **(3)** segregate a TRY book for domestic trades; **(4)** simply do not match TR↔TR pairs early, which costs almost nothing given Turkey is a beachhead and not a TAM. Your own commission invoice to a Turkish customer must also be in TRY.

---

## 5. US compliance checklist

### CFTC

**Rule 180.1 is the real near-term exposure.** Compute becomes a "commodity" under CEA §1a(9) by the statute's own terms once CME lists H100 and B200 index futures on NYMEX. CME has announced Silicon Data H100 Rental Index Futures and Silicon Data B200 Rental Index Futures for **5 October 2026** on NYMEX, **pending regulatory review** — so treat the date as announced-but-not-final; the legal trigger is the listing itself, not the announcement. But being a commodity does not make a spot market regulated — the CFTC does not licence spot markets in physical commodities. What it does hold is anti-fraud and anti-manipulation authority: CEA §6(c)(1) and **Rule 180.1** (76 FR 41398) reach manipulative or deceptive devices *"in connection with"* any contract of sale of any commodity. T&E Index is designed to be a settlement reference, so once listed futures settle against an index your prints influence, wash trading, spoofing, self-dealing or selective reporting on your book is **federal market manipulation**. **Build trade surveillance before you need it** — self-match prevention, wash-trade detection, an audit trail, a written employee-trading prohibition. CFTC Appendix C to Part 38 expressly contemplates index providers having "lock-downs, prohibitions against derivatives trading by employees." Adopt them voluntarily; it costs a policy document and is the cheapest credibility asset you can hold when you file the comment letter.

**The §2(c)(2)(D) retail commodity trap.** Leveraged, margined or financed commodity transactions with non-ECPs are treated as futures requiring a DCM. The escape is actual delivery within 28 days — and the CFTC **withdrew that guidance on 10 December 2025 with nothing replacing it.** The governing authority is now *Monex*: actual delivery requires *"at least some meaningful degree of possession or control by the customer,"* not book-entry arrangements where the seller retains control. **Credits in T&E's ledger with T&E controlling redemption is that fact pattern.** Hard rules: no leverage, no margin, no financing, no BNPL, no lien or clawback past 28 days, and **the buyer acquires immediate unilateral control at the provider on purchase** — entitled at the seller, not holding a claim against you.

**Forwards, briefly.** The Brent Interpretation (55 FR 39188) and the Embedded Volumetric Optionality test (80 FR 28239) require commercial parties on both sides who routinely make actual delivery and intend physical settlement — measured by **conduct**, not contract language. Everything that makes a venue liquid (standardisation, fungibility, easy transfer, price transparency, netting) is the same thing that dissolves the forward exclusion. Spot-only, or partner with / become a DCM. There is no third path.

### SEC / Howey — low risk, self-inflicted if it goes wrong

Your strongest defence is the **"efforts of others"** prong: if credit prices move on GPU supply, model-release cycles and datacentre buildout, and T&E does nothing entrepreneurial to make them appreciate, that prong is genuinely weak — a neutral matching venue taking a commission is not managing an enterprise whose efforts drive returns. **Protect it: no market-making, no proprietary trading, no buybacks, no yield, no price support.** Where you lose is **"expectation of profits," on your own marketing copy**; *Munchee* is the case. Write a **one-page binding marketing-constraints policy**, signed by whoever runs growth, before the first campaign — an afternoon's work, worth more than any structural change here.

**Do not cite TurnKey Jet as comfort.** The SEC's 3 April 2019 no-action position on prepaid air-charter tokens was expressly conditioned on transfers restricted to the issuer's own wallets, a **fixed $1 price throughout the programme**, repurchase only at a discount, and marketing emphasising functionality rather than value. **Free transferability at a floating price is the precise opposite of every one of those conditions.** The useful precedent is duller: concert tickets — freely transferable, floating price, deep secondary market, and nobody argues they are securities, because nobody markets them as an investment.

### FinCEN and state money transmission

The federal payment-processor exemption sits at **31 CFR 1010.100(ff)(5)(ii)(B)**, but **the four-condition test is not the text of the regulation** — the regulation itself is a single short exclusion. The four conditions come from **FinCEN administrative rulings interpreting it**, principally **FIN-2013-R002** (28 Nov 2013) and the related payment-processor rulings, and should be cited that way in any filing or memo. As stated in those rulings, the exemption requires all four of: facilitating the purchase of goods or services; clearance through a **clearance and settlement system that admits only BSA-regulated financial institutions**; operating under a **formal agreement**; and that agreement being with the **seller** (or creditor) that provides the goods or services. Condition two is what breaks — card and ACH qualify, stablecoin does not. **There is no federal agent-of-payee exemption**; that is purely state law, and the confusion is common. It exists in roughly **22 states** (~3 more case by case): the California Financial Code §2010(l) formulation requires a preexisting written contract under which *"delivery of the money to the agent satisfies the payor's obligation to the payee,"* and the DFPI confirmed on 16 October 2023 that chained agency works. The MTMA is broadening coverage. **New York is the problem** — NYDFS licensing, no clean statutory exemption, a regulator disinclined to read one in. A 50-state MTL programme is realistically **$1–3M and 18–36 months**: Series B, not seed.

**The structure.** Stripe Payments Company (NMLS #1280479, licensed in all 50 states plus DC, Guam, PR, USVI) is the licensed party moving money. Layer agent-of-payee language into seller terms anyway; it is free. **Never hold funds in a T&E-controlled account** — the moment a balance sits in your name and you decide when it moves, you are transmitting money regardless of what the contract says. **Escrow is the danger zone**: if you need escrow economics, buy them from a licensed partner rather than build them. **Two caveats:** Stripe Connect's terms were written for goods-and-services marketplaces, not order books with resale and price discovery, so **have the conversation with Stripe risk under NDA in month one** — a platform that de-risks you at month 18 is worse than one that says no at month 2 — and since **Stripe now owns OpenRouter**, have a named alternative (Adyen for Platforms; Trolley or Payoneer) tested by month six.

### Gift card, stored value, escheatment · and export controls

Reg E and the CARD Act (12 CFR 1005.20) apply to instruments issued **to a consumer** for personal, family or household purposes, so B2B compute credits are outside — but selling to individual developers drifts toward the perimeter. **Adopt the consumer-grade posture voluntarily: no expiration, no dormancy or inactivity fees.** It costs nothing, moots Reg E entirely, and qualifies you for the **37-state escheatment exemption**. Combine with the address capture and entitlement-not-stored-value drafting from Section 3.

**Export controls** reach **remote access to controlled compute by restricted parties.** You need restricted-party screening on every buyer and seller at onboarding *and continuously*, geographic controls on delivery region, contractual end-use and end-user representations, and a documented escalation path. Separate counsel, separate workstream, ranked above most of this document on downside severity.

---

## 6. EU — brief

No EU entity, no EU-domiciled activity: monitoring, not compliance.

- **MiCA: non-tokenised means entirely outside.** Art. 3(1)(5) gates on *"distributed ledger technology or similar technology"* — the cleanest answer in the research. If you ever did tokenise, note what people get wrong: the **Art. 4(2)** exemptions (fewer than 150 persons per Member State, under EUR 1M over 12 months, utility tokens for a service already in operation) — **Art. 4(2), not 4(3)**, which is a commonly mis-cited reference and the kind of error that costs a filing its credibility relieve only the **white-paper/offer** obligations. Running a trading platform still needs **CASP authorisation under Arts. 59–60.**
- **MiFID II: the emission-allowance precedent is the warning.** A cash-settled contract on a compute index is readily a C(10) derivative — *"any other assets, rights, obligations, indices and measures... which have the characteristics of other derivative financial instruments."* More importantly, the EU decided emission allowances, not intrinsically financial, should be regulated **at spot level** once financialised: C(11) made spot EUAs financial instruments from 3 January 2018. A plausible 3–7 year trajectory for compute. Not a today problem, but do not build EU infrastructure assuming permanent non-regulation.
- **EMD2/PSD2: the same two traps as Turkey.** The e-money test is identical. The limited network exclusion (PSD2 Art. 3(k), per EBA/GL/2022/02) requires direct agreements with each acceptor, a common brand and technical restrictions, and the EBA says authorities must apply it restrictively so a specific-purpose instrument cannot **develop into a general-purpose one** — exactly what a growing marketplace does. Notification is required above EUR 1M of transactions over 12 months (Art. 37(2)), and Art. 3(b) commercial agency fails if you act for both sides. **PSD3/PSR will tighten both.**

---

## 7. The provider-terms compliance architecture

**This is the most important section.**

Every major provider prohibits resale, transfer and intermediation, and OpenAI and Groq use the words *"We prohibit and do not recognize any purported transfers, sales, gifts, or trades of Service Credits"* — a declaration that a transfer has **no legal effect**, not merely that it is forbidden. OpenAI §3.3(g) is drafted symmetrically (*"from, to, or with a third party"*), so one clause catches seller, buyer and intermediary at once. There is no side of that trade to stand on. **So the architecture does not try to survive those clauses. It is built so none of them is ever engaged, because nothing ever transfers.**

### Layer 0 — T&E Register (months 0–9): read-only measurement

**Clauses potentially in play:** OpenAI §3.3(g) / Mistral §2.2(h) / AWS §2.4 (key transfer), if you ever ask a customer to email you a key; Google APIs ToS §4(a) (no API Client functioning substantially the same as the APIs, offered to third parties).

**Why the design avoids them.** **No key leaves the customer's tenancy** — use provider-native delegated access, never shared secrets: AWS cross-account IAM role scoped read-only to Cost Explorer and CUR; Azure billing-reader or Lighthouse delegation on the customer's EA/MCA; GCP billing-account viewer via a service account inside the customer's own project. **You are reading a bill, not holding a key.** **No API Client** — Register never calls inference endpoints, so §4(a) is not in play. **No credits touched, no money held, no provider permission required, nothing transferred.** What you *do* need: a GDPR Art. 28 / KVKK DPA with each customer, plus an express licence to use anonymised aggregated telemetry for index construction — required at Layer 3 and nearly impossible to obtain retrospectively. Read published billing APIs; do not scrape consoles.

### Layer 1 — T&E Desk (months 6–18): reclamation, not resale

Three plays: **restructure with the provider** (Azure reservation exchanges — **the cliff is dated:** Microsoft's exchange-and-refund policy states that *“Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date”* — and **1 February 2027 is model month M6, not M18**, after which the Azure limb narrows to one final exchange for pre-cliff purchases; Vertex GSU scope changes; OpenAI Guaranteed Capacity, portable across model families and clouds; renegotiated Anthropic Order Forms); **reallocate internally** across the customer's own business units; **provider-consented reassignment** where negotiated.

**Clauses potentially in play:** Anthropic §D.4 — may not *"resell the Services except as expressly approved by Anthropic"* **or** *"support any third party's attempt at any of the conduct restricted"*; Anthropic's *"may not pay for, resell, or intermediate Claude usage on their end users' behalf"*; OpenAI §3.1 (*"may not resell or lease access to its Account"*); Microsoft OSA §1.b and §1.g(i); AWS §6.4.

**Why the design avoids them.** **The customer stays the contracting party with the provider throughout** — every restructuring happens in the customer's own tenant under the customer's own agreement, by the customer or by T&E under a documented advisory mandate, so **T&E never becomes a party to the provider contract and never pays the provider.** **You bill a success fee on value recovered**: professional services revenue, not resale, not intermediation of usage, not payment on an end user's behalf. **Internal reallocation has zero clause surface** — no third party is involved. **Provider-consented reassignment is consented**, in writing, from someone with authority, per transaction; no verbal comfort. And **the §D.4 second limb is why Desk needs a written refusal policy**: T&E does not advise on, facilitate, introduce or document any grey-market transfer, even informally, even for free. *Supporting* someone else's attempt is itself the breach.

### Layer 2 — T&E Clear (months 12–30): standardise the unit, guarantee delivery

**Physical settlement — the provider delivers to the buyer under the buyer's own agreement.** The controlling text is Anthropic's BYOK carve-out, written down; quote it to counsel verbatim. Third-party tooling is permitted:

> *"provided the resulting usage is billed to the key owner under their agreement with Anthropic (or the applicable provider) and is not resold or intermediated as described above."*

**The discriminator is the billing relationship, not the architecture.** T&E **never holds a credit**, never transfers a key, never appears in the token payment chain — which renders Anthropic Credit Terms (*"may not transfer or sell Credits"*), OpenAI §3.3(g), Mistral §2.2(h), AWS §2.4 and §6.4, Microsoft OSA §1.b/§1.g(i), Google GCP ToS §3.3(c) and Together §4(3)(d) all inert: there is no transfer for them to catch. Usage is billed to the buyer, by the provider, under the buyer's own agreement — buyer's key, buyer's account, buyer's invoice. T&E matches, verifies grade, publishes the print, and invoices commission separately. Commission, never spread on float.

**This constrains what may be listed physically, and it goes into the venue rules as a hard admission standard.** A listing qualifies only if it is (a) provider-originated — a neocloud, an open-weight host, or a provider monetising idle capacity; (b) originated by a **sanctioned reseller** under a published resale framework (Section 8); or (c) a **provider-consented reassignment** with written evidence attached. Everything else is refused. This is exactly why legally-transferable deliverable supply is $0.5–1.5B today against a $5.5–8.1B economic pool — and why you do not pretend otherwise.

**Financial settlement — cash-settled against the T&E Index. Nothing transfers, so nothing can be revoked.** The escape from the airline-miles problem: a provider can revoke a key mid-request, but it cannot revoke a cash difference between two counterparties who never touched its service. No provider clause is engaged because no provider is a party.

**But financial settlement trades provider-terms risk for CFTC risk, and you must not make that swap unconsciously.** A cash-settled contract on a compute index is a derivative on any natural reading — a *türev araç* under Communiqué III-37.1 Art. 3(ö), a C(10) instrument in the EU. So: **not offered from the Turkish entity, not offered to non-ECPs, never leveraged or margined**, starting as bilateral contracts between commercial counterparties and becoming an exchange product only with, or as, a DCM.

**The venue guarantee** — making the buyer whole on grade or delivery failure at a published imbalance price — is a **commercial indemnity from T&E's own balance sheet**, the FanProtect structure. Do not fund it from a pool of customer money, do not call it insurance, and never let it become an escrow account, or you have rebuilt every problem this architecture avoids.

### Layer 3 — T&E Index (months 24–48): publish the price

**Exposures and mitigations.** *Confidentiality:* negotiated enterprise rates are typically confidential under the customer's Order Form, so a derived series can breach your customer's NDA and transitively yours — mitigate with an express licence in the Register agreement, aggregation thresholds (no cell with fewer than N independent contributors, no contributor above X% of a cell), and published bands rather than individual prints. *Benchmarking restrictions:* several provider agreements restrict publishing performance results — **read each provider's current terms for a benchmarking clause before publishing any grade measurement.** *Probing under AUP:* LLMmap and KBF fingerprinting sends probes to provider endpoints, so run them from T&E's **own paid accounts**, within rate limits, never with a customer's key. *Rule 180.1:* once listed contracts settle against an index your prints influence, manipulation on your book is federal, and selective reporting is a named IOSCO risk. *Attestation's limit:* TEE attestation can prove a weights hash ran but **cannot bind that hash to a closed-weight commercial model name** — overclaiming a verification capability is a fraud exposure, not just a product one.

**Governance adopted voluntarily, because it is what makes an index adoptable:** IOSCO P7 inputs *"anchored by observable transactions entered into at arm's length"*, P8 hierarchy of inputs, published methodology, an oversight function with genuine challenge, a cessation policy (P13), independent audit (P17), a five-year audit trail (P18), a contributor code of conduct, and Appendix C-style employee trading lock-downs. The Baltic Exchange is the template: the administrator is separate from the traders, panel members are participants in the physical market but **not counterparties to the derivative**, and the business monetises data and licensing rather than flow.

---

## 8. The sanctioned reseller paths

| Path | Cost of entry | What it gives | Speed |
|---|---|---|---|
| **Azure CSP — indirect reseller** | **$1,000 trailing-12-month CSP revenue**, MFA, security contact, MPA acceptance | A real, published contractual right to resell Azure. **The cheapest legitimate resale licence anywhere in this market** | Weeks |
| Azure CSP — direct bill | 12 months as indirect **plus $1M trailing revenue** | Direct billing relationship | Year two at the earliest |
| **Google Cloud Partner Advantage** | Programme application and tiering | GCP Service Specific Terms **§14 "Resold Customers"** — the clearest published resale framework of any provider | Months |
| **Anthropic Authorized Reseller** | Selective; routes through Bedrock (RapidScale, CloudKeeper, 2026). **Claude Partner Network membership is free** | The only sanctioned route to Claude resale — the relationship that matters most given 40% enterprise share and 54% of coding workloads | Slow, relationship-led |
| **Mistral partner** | Recognised Cloud Provider / Reseller types | European supply; useful for EU data-residency contracts | Months |
| **OpenAI reseller Order Forms** | Contemplated in the Services Agreement (§6.1, §6.3 reference *"Customer's reseller"*); Partner Network launched 14 June 2026 | A path exists on paper; terms unpublished, programme co-sell oriented | Unknown |

**Sequencing.** Month 1: **join the Claude Partner Network** — free, and it opens the door that matters most. Months 1–3: **become an Azure CSP indirect reseller.** $1,000 of trailing revenue is a rounding error, and even if you never use the resale right commercially, **holding one legitimate licence changes every provider conversation you have** — you arrive as a partner inside a programme, not as a company asking for an exception. Months 6–12: **Google Partner Advantage** once you have a GCP design partner; read §14 as a model for your own venue rules. Month 12+: **Anthropic and OpenAI reseller terms**, approached at Layer 1/2 with the transferability-raises-commitment argument, not with a request.

**The warning attached to all of them.** Becoming a reseller flips you from agent to principal, changing four things at once: KDV applies to full consideration rather than commission; the payments analysis changes because you transact on your own account; the §2(c)(2)(D) and forward analyses change because you have taken a position; and your balance sheet carries inventory and credit risk. **So quarantine it** — resale sits in a separate entity, or at minimum a separate legal and accounting perimeter with its own P&L, and **the reseller entity is never the venue operator.**

---

## 9. The CFTC comment letter

**Docket CFTC-2026-1850 · RIN 3038-AF77 · 91 FR 54259 (21 Aug 2026) · Release 9286-26 · comments due 20 October 2026.** Twenty-three lettered questions across four sections: cash markets 1(a)–(g), market oversight and manipulation 2(a)–(i), customer protection 3(a)–(e), perpetual futures 4(a)–(b).

**Why it is high-leverage.** The Commission has named your gap in the Federal Register: *"Compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions"*; compute *"may not yet exhibit certain of the characteristics of commodities... including fungibility, standardization, and sufficient liquidity"*; and *"certain published compute price series are constructed from posted rates that compute capacity providers themselves administer."* The filing is permanent and citable, may shape standards you would otherwise retrofit to, repositions you from "startup trading a grey asset" to "participant in a rulemaking," and costs a few thousand dollars of review.

**What to say.** Who you are, one factual paragraph, no marketing adjectives. Agreement with the Commission's diagnosis, quoted back. Then **the empirical contribution, which is what gives the letter weight** — an observed August 2026 H100 spot range of **$2.19–$11.06** (5× on an identical SKU; neocloud median $4.17, hyperscaler median $7.89); two published indices disagreeing materially on the same GPU on the same day; a **~44× legitimate published price spread** for the same nominal token on the same nominal model; the **thirteen independently varying attributes** that defeat fungibility, including that the same text is a different token count across model families, so a token is not even a consistent unit of work; deprecation clocks as short as two weeks. Cite sources, show method. Then **three to five numbered questions answered well, with data** — not twenty-three answered badly. Then **a standardisation proposal**: grade bands defined by measured capability floors and continuously re-measured, explicitly modelled on crude-oil grading (WTI: sulphur ≤0.42%, API gravity 37–42°); delivery windows that absorb perishability into the contract definition, as electricity does; data class and delivery region as contract terms; IOSCO Principle 7 as the standard any compute benchmark should meet. Close with an offer to provide data — an offer, not an ask.

**What NOT to say.** **Do not ask for anything** — no no-action request, no exemptive relief, no plea for a safe harbour; a letter that asks is evaluated as a petition, a letter that contributes is read as expertise. **Do not describe a product that would need registration** — nothing about leveraged or margined retail contracts, an order book in forwards, or anything reading as an undesignated DCM. **Do not describe derivative activity conducted from the Turkish entity.** **Do not overstate what you operate** — describing an unlaunched venue as live is a fraud exposure that is public, dated and unretractable. **Do not attack Silicon Data, Ornn or Touchmark by name**; critique methodology *categories* — administered-rate versus transaction-anchored inputs — since the Commission made that criticism itself. **Do not include customer-identifying data**, or contradict your own terms, marketing policy or YC application.

**Mechanics.** File through Regulations.gov (document ID CFTC-2026-1850-0001) against Docket CFTC-2026-1850, referencing RIN 3038-AF77. Comments are published in full with name and affiliation; confidential-treatment requests exist but defeat the purpose; **you cannot meaningfully retract a comment.** Have derivatives counsel review the final text.

**Structure.** (1) Introduction and interest, ½ page. (2) Summary of positions, 1 page, three or four numbered propositions. (3) The state of compute price formation, 2–3 pages, evidence, cited. (4) Responses to specific numbered questions, 3–5 pages, labelled by question number. (5) A proposed standardisation framework, 2 pages — grade, window, data class, region. (6) Benchmark governance, 1 page — IOSCO P6–P10, P13, P17, P18; administrator/trader separation; employee trading lock-downs. (7) Conclusion, ¼ page — offer of data, no ask. **Ten to fifteen pages. Draft week 6, review week 7, file week 8.**

---

## 10. The lawyer brief

Walk in with the questions written down. You are buying answers, not education.

### Turkish counsel

**Payments and e-money (TCMB) — first, because it constrains product.**
1. Is our exact fund flow a payment service under Law 6493 if a licensed PSP collects and we invoice commission separately? Describe the flow you would consider safe.
2. Is the *ticari temsilci* exemption (Art. 12(2)) available to a two-sided marketplace? If we are agent for sellers only, does that suffice, and must the appointment be registered?
3. **What TCMB notification is required to rely on the commercial-agent or limited-network exemptions — which article, what threshold, by when?** (Our research could not retrieve this; assume nothing is self-executing.)
4. Under Regulation Art. 3(1)(i), is a credit redeemable across multiple independent sellers electronic money? Does defining the unit as an entitlement to a *specific seller's* capacity change the answer? **In writing.**
5. Confirm current minimum equity for a payment institution and an EMI.

**Tax.** 6. Are payments to foreign GPU and model providers a purchase of a service (0% under KVK Art. 30) or *gayrimaddi hak* (20% on gross)? **Written opinion, plus contract language supporting the service characterisation.** 7. Does commission revenue from non-resident customers qualify for the *hizmet ihracı* VAT exemption (3065 Arts. 11/1-a, 12/2)? 8. As an agent, is KDV due on commission only, and what facts cause recharacterisation as principal?

**FX.** 9. Which Decree No. 32 exception, if any, lets a compute contract between two Turkish residents be USD-denominated? Name it, in writing. 10. If the Delaware holdco is the contracting counterparty, does the resident-to-resident rule fall away entirely?

**Corporate and capital markets.** 11. Turkish tax treatment of a founder share-for-share exchange into a Delaware holdco, and the timing that minimises it. 12. What transfer-pricing documentation must exist from day one for the cost-plus service agreement and the IP migration? 13. Confirm the scope of Law 6362 Art. 67 and *"teşkilatlanmış diğer pazar yerleri"* — any reading under which a non-financial matching venue falls inside? 14. Does the *yatırım sözleşmesi* limb reach a consumptive prepaid credit with a secondary market? Any SPK precedent? 15. Confirm ETBİS requirements and current ETAHS tier thresholds after revaluation.

### US counsel — split across payments, derivatives and export controls

**Payments.** 1. On our exact flow, with Stripe Connect as the licensed party and agent-of-payee language in seller terms, are we a money transmitter in any state? **Give a separate specific answer for New York.** 2. Does the FinCEN payment-processor exemption apply as designed, and which of the four conditions **from the administrative rulings (FIN-2013-R002 and its successors)** is closest to failing? Confirm the current ruling line — the conditions are interpretive, not statutory text, and they can move without the CFR moving. 3. Current CSBS state-by-state agent-of-payee list, and which MTMA states changed position in the last 12 months. 4. If we later need escrow economics, what licensed-partner structure keeps us outside custody?

**Derivatives.** 5. Does provider-delivers-to-buyer-under-buyer's-own-agreement constitute actual delivery under *Monex* for §2(c)(2)(D)? What facts would you change? 6. Given the 10 December 2025 withdrawal, how should we document delivery so the record supports us if asked in three years? 7. At what point does a bilateral physically-settled capacity contract lose the §1a(27) / §1a(47)(B)(ii) forward exclusion, and what conduct on our venue erodes it for everyone? 8. What trade-surveillance and employee-trading controls should we adopt voluntarily against Rule 180.1? 9. Review and finalise the comment letter before 20 October 2026.

**Securities.** 10. Review the marketing-constraints policy — what language would you add or prohibit? 11. Confirm that a commission-taking venue with no market-making, buybacks, yield or price support creates no investment contract on these facts.

**Unclaimed property.** 12. Model Delaware exposure under three scenarios — no stored balance; a stored balance with complete address capture; a stored balance with 20% missing addresses — **before the reincorporation.** 13. Is a prepaid compute credit a "credit balance in the ordinary course of business" or "stored value," and what drafting moves the answer?

**Export controls — separate engagement.** 14. Which advanced-computing controls reach remote access by restricted parties, and what screening, geographic controls and end-use representations do we need at onboarding? 15. What is our exposure if a screened buyer later becomes restricted, or resells access downstream?

---

## 11. Compliance calendar — first 12 months

| When | Action |
|---|---|
| **Week 1** | Read Docket CFTC-2026-1850 end to end. Retain Turkish payments counsel and a US derivatives firm — **do not economise here.** Put one question to US derivatives counsel in the engagement letter: **"what must be true before we can offer a cash-settled contract, and when must the Delaware entity exist?"** — the answer sets the flip date and the Layer 2 launch date together, and it is worthless if it arrives in month 6. Write the one-page binding **marketing-constraints policy**. Adopt **no-expiry, no-fee** credit terms and the entitlement-to-services drafting. |
| **Weeks 1–2** | **The desk legal pack. Desk outreach starts in week 1, so the pack cannot sit at month 6.** Four documents: the written **refusal policy** (what the desk will not broker, and who signs off); the **advisory-mandate template** the desk signs with a commitment holder; the **per-transaction provider-consent instrument** — the document that makes a reassignment lawful and makes the trade an index-grade print; and the **brokerage terms**, which must say *broker, never dealer*: T&E solicits and routes quotes and never quotes as principal. The V3 plan closes the first brokered trade in **weeks 7–8**, so this pack is a week-2 deliverable, not a month-6 one. |
| **Week 2** | NDA conversation with Stripe risk: is an order book with resale of previously-purchased capacity inside their AUP? Join the **Claude Partner Network** (free); begin **Azure CSP indirect reseller** onboarding. |
| **Weeks 2–4** | **ETBİS registration.** Ship T&E Register v0 (week 3), read-only, delegated provider access only, **against partner #1** — three connected partners is the week-8 bar (`14-yc-roadmap.md` §0 Fact 1), not a week-4 one. |
| **Week 3** | Decide the **e-money fork** — specific-seller entitlement, not general-purpose scrip — and freeze the ledger schema around it. |
| **Week 4** | First provider conversation. Lead with transferability-raises-commitment, not with a request. |
| **Weeks 5–7** | Draft the comment letter (W5), counsel review (W6), **file and publish on the 13 October target — 20 October is the receipt deadline, and week 8 is buffer** (`11-cftc-comment-letter.md` Part 4). Commission the written Turkish withholding opinion. |
| **Month 3** | Restricted-party screening designed and the KYB vendor selected. **Note the date this actually goes live: the first seller lists at M19** (`06-business-model-and-financials.md` §7, `09-operating-plan.md`), the Risk & Compliance lead is hired M13 and the programme is funded M17–20 — so month 3 is the design decision, not the live system. Screening live before any seller onboards; engage export-controls counsel. GDPR Art. 28 / KVKK DPAs with every Register customer, including the aggregated-telemetry licence needed at Layer 3. |
| **Months 4–6** | US money transmission opinion with a New York answer. Test a named payments alternative (Adyen, Trolley). |
| **Month 6** | Desk at volume. The refusal policy, the mandate template, the consent instrument and the brokerage terms have been in force since week 2; review them against what the first two quarters of deals actually looked like and amend once. Start trade-surveillance design — self-match prevention, wash-trade detection, audit trail, employee trading lock-down. |
| **Months 6–9** | **Delaware escheatment model, before the reincorporation.** Then flip **at the first institutional round**, on the first trigger from Section 3 — targeted for this window, and taken in month 6 if the trigger fires in month 6. The model is the gating item: it takes weeks, so start it the moment a round looks likely rather than the moment it closes. |
| **Month 9** | Google Partner Advantage application. Diligence every provider's terms for benchmarking restrictions before publishing grade data. |
| **Months 9–12** | Draft the index governance framework (IOSCO P6–P10, P13, P17, P18; administrator/trader separation; contributor code of conduct). |
| **Quarterly** | Re-read provider terms — February 2026 showed how fast they move. Re-check MASAK and ETAHS thresholds. Watch PSD3/PSR and any MiFID II C(11) expansion. |

---

Almost everything fatal here is a decision you can make alone, today, for free: no tokens, no custody, no escrow, no leverage, no stablecoin payouts, no key transfers, no marketing that promises appreciation, and a ledger that never holds a balance. What you must buy from lawyers is narrow: the Turkish payments perimeter, the withholding characterisation, a New York answer, a Delaware escheatment model before the flip, the e-money fork in writing, and an export-controls programme. Six engagements — plus three thousand dollars of derivatives counsel to review a letter that will still be public in twenty years.

> *Research, not legal advice. Verify everything material with counsel admitted in the relevant jurisdiction before relying on it.*
