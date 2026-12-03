# T&E / Exchange of AI — Notes: regulation, trust & risk, CFTC letter, provenance, legal work package

**Slice:** regulation (Turkey, US, EU) · trust, fraud and risk playbook · CFTC comment letter · source provenance and the unverified-claims blocklist · the week-1 legal work package.
**Prepared:** 13 Oct 2026, for the master brief (VC one-pager; decks for investors, public, companies, users, governments/regulators).
**Read in full:**
- `İşler/TnE/exchange-of-ai/docs/03-legal-and-regulatory-playbook.md` (prepared 26 Aug 2026) — cited below as **doc 03**
- `.../docs/08-trust-fraud-and-risk-playbook.md` (26 Aug 2026) — **doc 08**
- `.../docs/11-cftc-comment-letter.md` (26 Aug 2026) — **doc 11**
- `.../docs/12-source-provenance-and-open-questions.md` (undated; package-era, references corrections made to docs 03/08/10/11) — **doc 12**
- `.../research/regulatory_memo.md` (research date 26 Aug 2026) — **memo**
- `.../paket-3-hukuk.md` ("Hafta 1 — hukuk ve marka paketi", week 1 = 31 Aug – 4 Sep 2026) — **paket-3**

**Light supersession check (grep only, not read in full):** `T&E/token-trade/06-v2-transfer-rail-addendum.md` (7 Sep, rev. 14 Sep 2026), `19-provider-integration-scenario.md`, `20-assignment-market-structure.md`, and the app's `content/facts.ts`. Findings are in §16.

**Standing disclaimer the corpus attaches to all of this (doc 03 header, verbatim):** "Research, not legal advice. No lawyer has reviewed it. Parts rest on law that is genuinely unsettled or actively moving; those are flagged." Nothing in my files says any counsel opinion has yet been obtained. Any deck must carry the same posture.

**Tag convention in these notes.** Each figure carries the tag its source gives: doc 12's status words (**VERIFIED / SECONDARY / UNVERIFIED / ESTIMATE**), the corpus brackets (**[EST]**, **[SOFT]**, **[HARD]**), or **untagged**. Where doc 12 rates a figure that another file states untagged, I give both.

**Naming note.** The memo was written for "dit.ai" and paket-3 refers to the "dit-strategy" corpus — that was the earlier working name. The naming decision of 26–27 Aug 2026 (quoted in paket-3 from `15a-naming.md`) set: platform = **Exchange of AI** (`exchangeof.ai`, redirect `exchangeofai.com`); legal entity = **T&E — Token and Exchange**. Treat every "dit.ai" in the memo as superseded naming, not a different company.

---

## 1. The regulatory thesis in plain words (for any audience)

1. **It is a payments problem, not a securities problem.** In Turkey, the US and the EU the decisive question is the same: *"does a balance ever sit in an account T&E controls, and does T&E decide when it moves?"* Answer no, permanently, and "roughly 80% of the exposure here disappears" (doc 03 §1; memo §0 item 1 says "80% of the exposure disappears") — figure **untagged**, it is a judgement, not a measurement.
2. **Do not tokenise.** Turkish Law 7518 and EU MiCA Art. 3(1)(5) both define crypto-assets by "distributed ledger technology or similar technology". A database row is outside both; the same entitlement on a chain is inside a Turkish regime carrying **3–5 years' imprisonment** and an EU CASP licence requirement. Doc 03 calls this the "highest-confidence conclusion in the pack".
3. **Provider terms are enforced by self-help, and the victim is the customer.** Providers terminate accounts instantly; "Anthropic killed the subscription-arbitrage cohort in **48 hours in February 2026**" (doc 03 §1, untagged). The defence is architectural: **nothing transfers, so no clause is engaged.**
4. **The CFTC window** (Docket CFTC-2026-1850) closes **20 October 2026**; filing is "free", permanent, public, and "positions you as infrastructure rather than a target".
5. **Delaware escheatment** is the one legal item that should shape the corporate-structure decision itself, and is cheap to neutralise if decided early.
6. **Export controls outrank most of the above on severity:** US advanced-computing rules reach "remote access to controlled compute by restricted parties"; a lightly-diligenced venue selling H100-hours "is a textbook diversion channel". Own workstream, own counsel.

**The generalisable design pattern (memo Part IV, verbatim — usable as a principle slide):**
> "Separate the ledger from the money. Own the record of who holds what compute. Let a licensed party move every dollar. Take commission, never spread on float. Be the seller's agent, never both sides'. Do not offer leverage, escrow-as-a-feature, or a price you make yourself."

**The four buckets (doc 03 §1):**

| Bucket | Items |
|---|---|
| **Fatal** | Holding credits or funds on your ledger · tokenising · leverage/margin/financing · marketing credits as appreciating · brokering keys or accounts |
| **Manageable** | MASAK · ETBİS · KDV · DST · e-commerce tiers · EU (non-tokenised, no EU entity) · reseller licensing |
| **Needs a lawyer** | Turkish payments perimeter · Turkish withholding characterisation · US money transmission with a New York answer · Delaware escheatment model · the e-money fork · export controls · the CFTC letter |
| **You decide alone, free** | No tokens · no custody · no escrow · no leverage · no stablecoin payouts · the marketing policy · no-expiry/no-fee terms · agent-of-seller-only drafting |

Closing line of doc 03: "Almost everything fatal here is a decision you can make alone, today, for free … What you must buy from lawyers is narrow … Six engagements — plus three thousand dollars of derivatives counsel to review a letter that will still be public in twenty years."

---

## 2. What T&E will never do — the ten prohibitions (doc 03 §2)

| # | Rule | Legal reason (summarised) |
|---|---|---|
| 1 | Never hold credits on T&E's ledger | *CFTC v. Monex*, 931 F.3d 966 (9th Cir. 2019) fact pattern — no "actual delivery", a retail trade becomes an illegal off-exchange future (CEA §4(a)) |
| 2 | Never buy, sell, transfer, broker or hold API keys | OpenAI §3.3(g) and Mistral §2.2(h), "verbatim identical", bar transfers "from, to, or with a third party" — one clause catches seller, buyer and intermediary |
| 3 | Never take custody of funds — no escrow, no float, no settlement account in T&E's name | Federal MSB registration + state MTLs (~$1–3M and 18–36 months for 50 states; New York has no clean agent-of-payee exemption); in Turkey unlicensed payment services prohibited under Law 6493 |
| 4 | Never offer leverage, margin, financing, BNPL, or a holdback past 28 days | CEA §2(c)(2)(D) treats these as futures needing a DCM; the 28-day actual-delivery guidance was withdrawn 10 Dec 2025 with nothing replacing it |
| 5 | Never tokenise | Law 6362 Art. 35/B + Art. 110/A: 3–5 years + 5,000–10,000-day judicial fine; MiCA Arts. 59–60 CASP authorisation |
| 6 | Never pay sellers in stablecoin or crypto | Breaks the FinCEN payment-processor exemption (clearance must be through BSA-regulated institutions — card and ACH qualify, stablecoin does not) → registered MSB |
| 7 | Never let marketing say prices will rise, credits appreciate, or anyone made a return | *In the Matter of Munchee Inc.* (SEC, Dec 2017); Turkish *yatırım sözleşmesi* limb, Law 6362 Art. 109: 2–5 years + 5,000–10,000-day fine |
| 8 | Never appear in the token payment chain | Anthropic: *"Customers may not pay for, resell, or intermediate Claude usage on their end users' behalf."* |
| 9 | Never accept anonymous supply or buy inventory because it is cheap | Grey-market discounts run 94–98%; a listing **60% below the prevailing T&E index for the same (G,R,D)** is stolen. Baseline is the index, never on-demand list (legitimate 1–3 yr prepaid ≈ 0.30 × list) |
| 10 | Never run a pooled fund taking other people's money to buy compute | A security, "probably a 1940 Act investment company" |

---

## 3. The product architecture as legal design (doc 03 §7) — and what has moved since

Doc 03 calls §7 "the most important section". Every major provider prohibits resale/transfer; OpenAI and Groq say *"We prohibit and do not recognize any purported transfers, sales, gifts, or trades of Service Credits"* — a transfer has "no legal effect". **"So the architecture does not try to survive those clauses. It is built so none of them is ever engaged, because nothing ever transfers."**

| Layer (doc 03 timing) | What it is | Why no provider clause is engaged |
|---|---|---|
| **Layer 0 — Register** (months 0–9) | Read-only measurement of a customer's committed AI capacity | No key leaves the customer's tenancy: delegated provider-native access (AWS cross-account read-only role on Cost Explorer/CUR; Azure billing-reader/Lighthouse; GCP billing viewer). "**You are reading a bill, not holding a key.**" No inference calls, no credits, no money, nothing transferred. Needs a GDPR Art. 28 / KVKK DPA with each customer **plus an express licence to use anonymised aggregated telemetry for index construction** — "nearly impossible to obtain retrospectively". |
| **Layer 1 — Desk** (months 6–18) | Reclamation, not resale: restructure with the provider (Azure reservation exchanges, Vertex GSU scope changes, OpenAI Guaranteed Capacity portability, renegotiated Anthropic Order Forms), reallocate internally across business units, provider-consented reassignment | Customer stays the contracting party; T&E never pays the provider; revenue is a **success fee on value recovered** (professional services). Needs a written **refusal policy**: T&E does not advise on or facilitate any grey-market transfer "even informally, even for free" (Anthropic §D.4 second limb makes *supporting* someone else's attempt a breach). |
| **Layer 2 — Clear** (months 12–30) | Standardise the unit, guarantee delivery. **Physical settlement:** provider delivers to the buyer under the buyer's own agreement (Anthropic BYOK carve-out: usage "billed to the key owner under their agreement with Anthropic … and is not resold or intermediated"). **Financial settlement:** cash-settled against the T&E Index | T&E never holds a credit, never transfers a key, never in the payment chain; invoices commission separately, "Commission, never spread on float". Listing admission standard: (a) provider-originated, (b) sanctioned reseller, or (c) provider-consented reassignment with written evidence — "Everything else is refused." Financial settlement trades provider risk for **CFTC risk**: not from the Turkish entity, not to non-ECPs, never leveraged; bilateral between commercial parties first, exchange product only with/as a DCM. The **venue guarantee** is "a commercial indemnity from T&E's own balance sheet, the FanProtect structure" — never a pool of customer money, never called insurance, never escrow. |
| **Layer 3 — Index** (months 24–48) | Publish the price | Confidentiality of enterprise rates → express licence, aggregation thresholds, published bands; check benchmarking clauses before publishing grade data; probe from T&E's own paid accounts; Rule 180.1 exposure; TEE attestation "cannot bind that hash to a closed-weight commercial model name" — overclaiming verification is a fraud exposure. Governance adopted voluntarily: IOSCO P7, P8, P13, P17, P18, five-year audit trail, contributor code, employee-trading lock-downs; **Baltic Exchange as template** (administrator separate from traders; monetise data and licensing, not flow). |

**Supply sizing used in this section (doc 03 §7, untagged):** "legally-transferable deliverable supply is **$0.5–1.5B** today against a **$5.5–8.1B** economic pool — and why you do not pretend otherwise."

**Superseded / moved (see §16):** the layer timings above are doc 03's 26 Aug view. The 06-v2 addendum (7 Sep, rev. 14 Sep 2026) restates Layer 2 as two forms: **2·1 assignment market from M2** (provider delivers the same service to the buyer; no third-party delivery, no guarantee, no levy) and **2·2 standardised venue at M31** (decision D14, 14 Sep; was M19 in base, M25 in v2.0). Doc 03's Layer 1 "months 6–18" is also overtaken by desk outreach in week 1 and a first brokered trade targeted for weeks 7–8 (doc 03 §11 itself; doc 19).

---

## 4. Turkey (doc 03 §4; memo Part I)

| Regime | Applies? | Threshold / figure | Tag | Action |
|---|---|---|---|---|
| **SPK (Law 6362)** | Not for spot; **yes for forwards** | Unauthorised activity: 2–5 yrs + 5,000–10,000-day fine (Art. 109); SPK can halt, void trades, claw back (Art. 99) | untagged | Spot only from Turkey. Communiqué III-37.1 Art. 3(ö) ("bir mal fiyatına", "ölçüm değerleri") captures a compute-index derivative. Live risk for spot = *yatırım sözleşmesi* (investment contract) — "The trigger is marketing." No SPK precedent found either way. |
| **MASAK (Law 5549)** | Not yet, by any route | Routes in: ETAHS scale (>TRY 10bn net volume), a payments licence, or tokenising. Presidential Decision No. 9305, 25 Dec 2024 (OG 32763) added medium/large/very-large e-commerce marketplaces to obliged parties; officer deadline 25 Mar 2025 | untagged | Build KYB and sanctions screening now: banks push their KYC onto you; "you cannot retrofit KYB onto a live seller base". |
| **Payments / e-money (Law 6493)** | **Yes if you touch money** — regulator is **CBRT (TCMB), not BDDK** (Law 7192, Nov 2019) | Minimum equity (effective 30 June 2025; CBRT communiqué 30 Jan 2025): payment institution bill-payment only **TRY 15,000,000**; other payment institution **TRY 30,000,000**; **EMI TRY 80,000,000** — "maintained, not spent" | doc 12: **SECONDARY**, "check the current figures, they will have moved" | "Never touch the money. A licensed Turkish PSP collects; T&E contracts as a technical/marketplace service provider and invoices commission separately." |
| **E-commerce (Law 6563 / 7416)** | **Yes — ETBİS registration applies now** (not volume-tiered) | Orta >TRY 10bn; Büyük >TRY 30bn + 100k txns (pay sellers within 5 business days); Çok büyük >TRY 60bn + 100k txns (ad caps 2% of first TRY 30bn, 0.3% above; **ban on running financial services alongside the marketplace**). Licence fee from 0.3% of excess over TRY 10bn. TRY 10bn ≈ "USD 250m+ of GMV" (memo) | untagged; memo flags sources disagree, annual revaluation | Register with ETBİS (weeks 2–4); disclosure, order handling, IP takedown, complaints. |
| **KDV (VAT)** | Yes, 20% | Agent: commission only. Principal: full consideration. *Hizmet ihracı* export exemption possible (3065 Arts. 11/1-a, 12/2) | untagged | Stay agent; align tax position with payments position. |
| **DST (Law 7194)** | In scope, practically no | Needs both Turkish revenue > TRY 20M **and** worldwide > EUR 750M. Rate 7.5% (2020–2025) → **5% from 1 Jan 2026** → **2.5% from 2027** (Presidential Decree No. 10767, 25 Dec 2025) | untagged | Nothing; does not disappear by moving to Delaware. |
| **KVK Art. 30 withholding** | **Yes — "highest-probability Turkish tax exposure"** | Commercial/service income **0%**; royalty / *gayrimaddi hak* **20% on gross, non-recoverable**; *serbest meslek* 20%; digital advertising **15%** (treaties do not remove it) | untagged | Draft supplier contracts for the service characterisation; written opinion. "On marketplace margins, 20% gross withholding is fatal." |
| **FX / TRY denomination** | **Yes — architectural** | Decree No. 32 Art. 4(g) + Communiqué 2008-32/34 Art. 8: TR-resident ↔ TR-resident service contracts must be in TRY. Fine TRY 3,000–25,000 (revalued +43.93% for 2025), doubled for repeats | untagged | "A single USD order book cannot lawfully clear a TR-resident-seller → TR-resident-buyer trade." Options, best first: non-resident (Delaware) counterparty; a named exception confirmed by counsel in writing; a segregated TRY book; or simply not matching TR↔TR early ("Turkey is a beachhead and not a TAM"). Doc 20 confirms: a TR↔TR slice never clears in USD. |
| **Crypto (Law 7518, 2 July 2024)** | **No — if you never use a chain** | 3–5 yrs + judicial fine; Communiqués III-35/B.1 and B.2 (13 Mar 2025) | doc 12: Art. 35/B / 110/A penalties **SECONDARY** | "Stay off-chain. Bright line, not a balancing test." |

**The e-money fork (the hardest thing to unwind).** Regulation Art. 3(1)(i): e-money is stored value accepted as payment "by persons other than the issuer". Credits redeemable only against T&E's own service = closed loop, outside. Credits redeemable across many independent sellers = "very likely e-money" → EMI licence, TRY 80M maintained equity. "A marketplace pitching 'one credit, many providers' walks straight into it." **Mitigation:** the unit is an entitlement to a *specific seller's* capacity (a transferable service contract), not general-purpose scrip; the *unit of account* can still be standardised. Same test in EMD2 Art. 2(2). Doc 03 §11 schedules the decision for **week 3** ("freeze the ledger schema around it"). Messaging implication: never say "one credit, many providers".

**Agent-of-the-seller only.** Law 6493 Art. 12(2) *ticari temsilci* (Turkey) and PSD2 Art. 3(b) (EU) both fail if you act for both sides. "Design once for all three: be the seller's agent only." *Ticari temsilci* is a defined Turkish Commercial Code concept — a US-style agent-of-payee clause does not make T&E one. TCMB guidance is adverse to escrow and settlement guarantees. **Unknown:** the TCMB notification article/threshold/deadline for relying on these exemptions — "Our research could not retrieve this; assume nothing is self-executing."

---

## 5. United States (doc 03 §5; memo Part II)

### 5.1 CFTC
- **Compute becomes a "commodity"** under CEA §1a(9) once futures are listed. CME has announced **Silicon Data H100 Rental Index Futures and B200 Rental Index Futures on NYMEX for 5 October 2026, "pending regulatory review"** — doc 12: **VERIFIED** (CME's own release), with the qualifier "load-bearing". ICE + Ornn GPU futures also announced (doc 12: **UNVERIFIED**, 19 May 2026).
- **A spot market is not licensed by the CFTC**, but **Rule 180.1** (adopted 14 July 2011, 76 FR 41398; doc 12 **VERIFIED**) reaches manipulation "in connection with" any commodity sale, and "requires only recklessness". Once a listed future settles against an index T&E's prints influence, wash trading/spoofing/selective reporting on T&E's book is **federal market manipulation** → "Build trade surveillance before you need it." CFTC Appendix C to Part 38 contemplates index providers having "lock-downs, prohibitions against derivatives trading by employees" (doc 12 **VERIFIED** regulatory text; confirm phrasing before quoting).
- **The §2(c)(2)(D) retail commodity trap:** leveraged/margined/financed transactions with non-ECPs are futures; the escape (actual delivery within 28 days) rested on guidance the CFTC **withdrew on 10 December 2025** (doc 12: **UNVERIFIED** — "Load-bearing for the whole Layer 2 legal design"). Governing authority is *Monex*: actual delivery needs "at least some meaningful degree of possession or control by the customer". Hard rules: no leverage, margin, financing, BNPL, lien/clawback past 28 days; **the buyer acquires immediate unilateral control at the provider on purchase**.
- **Forwards:** Brent Interpretation (55 FR 39188, 25 Sep 1990) and EVO test (80 FR 28239, 18 May 2015) require commercial parties on both sides who intend delivery — measured by conduct. "Everything that makes a venue liquid … is the same thing that dissolves the forward exclusion." Memo: "**You cannot have a liquid forward market and stay outside the CEA.**" Paths: spot only, or partner with / become a DCM. "There is no third path."
- **CFTC Chairman Michael S. Selig** quote (memo, untagged, not in doc 12's verified list): *"America cannot win the AI race without a robust derivatives market for compute... we will do the same for the commodity that will power the intelligence economy."* Treat as needing verification before use.
- Analogues (memo): voluntary carbon credit registries (unregulated ledgers; CFTC VCC derivatives listing guidance 15 Oct 2024), RINs (CFTC–EPA MOU March 2016), electricity capacity (CFTC RTO/ISO §4(c)(6) relief — memo: "cited from memory, flagged, not verified"). Pattern: "the ledger/registry function is unregulated; the derivative overlay is regulated; the money movement is done by licensed parties."

### 5.2 SEC / Howey — "low risk, self-inflicted if it goes wrong"
- Best defence: the **"efforts of others"** prong — protect it with **no market-making, no proprietary trading, no buybacks, no yield, no price support**.
- Where you lose: **"expectation of profits", on your own marketing copy** (*Munchee*). Remedy: a **one-page binding marketing-constraints policy**, signed by whoever runs growth, before the first campaign — "worth more than any structural change here".
- **Do not cite TurnKey Jet** (SEC no-action, 3 April 2019; doc 12 **VERIFIED**): its conditions (transfers only to issuer wallets, fixed $1 price, repurchase only at a discount, functionality marketing) are "the precise opposite" of a marketplace. Useful precedent instead: **concert tickets** — transferable, floating price, deep secondary market, nobody calls them securities "because nobody markets them as an investment."
- SEC Commission-level interpretation of **17 March 2026** (five categories; three outside the securities definition) is crypto-framed; a non-tokenised credit is not obviously within it (memo; untagged).
- A **pooled "compute index fund"** would be a security and likely a 1940 Act investment company — "a completely different regulatory project".

### 5.3 FinCEN and state money transmission
- Federal payment-processor exemption: 31 CFR 1010.100(ff)(5)(ii)(B) (doc 12 **VERIFIED** it exists). The **four conditions** (facilitates purchase of goods/services; clearance through a system admitting only BSA-regulated institutions; formal agreement; agreement with the seller) come from **FinCEN administrative rulings, principally FIN-2013-R002**, not the CFR text (doc 12: **SECONDARY — previously mis-attributed**, now corrected in doc 03).
- **No federal agent-of-payee exemption**; state law only, ~**22 states** (~**3 more** case by case); California Financial Code §2010(l); DFPI confirmed chained agency on **16 Oct 2023**; MTMA broadening coverage. **New York is the problem** (no clean exemption). Doc 12: SECONDARY/UNVERIFIED (mixed).
- **50-state MTL programme ≈ $1–3M and 18–36 months** — "Series B, not seed" (doc 12: **ESTIMATE / SECONDARY**, confirm with counsel before a deck).
- **The structure:** Stripe Payments Company (NMLS #1280479, licensed in all 50 states + DC, Guam, PR, USVI) is the licensed party moving money (memo: "Confirmed", citing Stripe's licence page; doc 12: **UNVERIFIED — check NMLS Consumer Access**). Agent-of-payee language in seller terms anyway. Never hold funds in a T&E-controlled account. Escrow = danger zone; buy it from a licensed partner. Memo: revisit only above ~USD 500m GMV.
- **Two caveats:** Stripe Connect's terms were written for goods-and-services marketplaces, not order books with resale → NDA conversation with Stripe risk in **month one**; "a platform that de-risks you at month 18 is worse than one that says no at month 2". And **Stripe now owns OpenRouter** (doc 12: acquisition ~$7.5B, 19 Aug 2026, **UNVERIFIED**) → a named alternative (Adyen for Platforms; Trolley or Payoneer) **tested by month six**.

### 5.4 Gift cards, stored value, escheatment
- Reg E / CARD Act (12 CFR 1005.20) covers instruments issued to a **consumer**; B2B compute credits are outside, but selling to individual developers drifts toward it. **Voluntary posture: no expiration, no dormancy or inactivity fees** — moots Reg E and qualifies for the **37-state** gift-card escheat exemption. Memo: "the rare compliance measure with strictly positive expected value."
- Other memo figures (untagged): 15 jurisdictions require cash redemption below USD 1–10; only Florida and Michigan keep de minimis exemptions (Idaho removed its USD 50 exemption, H.B. 471).

### 5.5 Export controls
"Separate counsel, separate workstream, ranked above most of this document on downside severity." Restricted-party screening on every buyer and seller at onboarding **and continuously**, geographic controls on delivery region, end-use/end-user representations, documented escalation. Screening lists include BIS Entity List / Denied Persons / Unverified / MEU (doc 08 §5). **No specific rule citations are given** in my files — open question for counsel (doc 03 §10 US Q14–15).

---

## 6. European Union (doc 03 §6; memo Part III) — "monitoring, not compliance"

No EU entity, no EU-domiciled activity.
- **MiCA:** non-tokenised = entirely outside (Art. 3(1)(5), doc 12 **VERIFIED**). If tokenised: offer exemptions (<150 persons per Member State; <EUR 1M over 12 months; utility tokens for an operating service) are at **Art. 4(2)** (doc 12 **VERIFIED — corrected**; the memo still says Art. 4(3)) and relieve only white-paper obligations; running a trading platform still needs **CASP authorisation under Arts. 59–60** (VERIFIED). MiCA ART/EMT applied 30 June 2024; full MiCA 30 Dec 2024 (memo).
- **MiFID II:** a cash-settled compute-index contract is readily a **C(10)** derivative. Warning precedent: emission allowances became financial instruments **at spot level** under **C(11) from 3 January 2018**. "A plausible **3–7 year** trajectory for compute" (judgement, untagged). "Do not build EU infrastructure assuming permanent non-regulation."
- **EMD2/PSD2:** same e-money test; limited network exclusion (PSD2 Art. 3(k), EBA/GL/2022/02 of 24 Feb 2022) applied restrictively — a specific-purpose instrument must not "develop into a general-purpose one", which is "exactly what a growing marketplace does". Notification above **EUR 1M** of transactions over 12 months (Art. 37(2)). Art. 3(b) commercial agency fails if acting for both sides. **PSD3/PSR will tighten both.**
- **When an EU/UK entity:** only a later UK or Irish *sales subsidiary* when EU procurement forces it; an EU operating entity "pulls you toward MiFID II, MiCA and PSD2/EMD2".

---

## 7. Corporate structure and the Delaware flip (doc 03 §3)

**Recommendation:** Turkish opco now → **Delaware C-corp holdco at the first institutional round**; Turkish entity becomes a wholly-owned cost-plus service subsidiary. No Cayman (only reason is tokens, which are banned), no Estonia (EU entity pulls in MiFID/MiCA/PSD2), UK/Irish only as a later sales subsidiary.

**Flip triggers (first of):** (a) YC acceptance or a US term sheet — "YC funds Delaware C-corps and US institutions will not take Turkish-law shares"; (b) a US enterprise customer requiring a US contracting entity; (c) the TR↔TR FX constraint becoming live. First institutional round targeted **months 6–9**; "the constraint is the trigger, not the calendar". Don't flip before revenue; don't flip late (cost rises with IP/contracts value; Turkish tax event on share-for-share exchange).

**Cost:** reorganisation fees "in the low tens of thousands USD", compressed by YC's documents — "*estimate — confirm*". Transfer-pricing documentation needed from day one.

**Delaware escheatment, quantified:** *Texas v. New Jersey*, 379 U.S. 674 (1965): unclaimed property goes first to the owner's last-known-address state, second (no address) to the **state of incorporation**. Formula: **Annual accrual ≈ B × b × a** (B = credit balance on T&E's books; b = breakage; a = share with no owner address). Illustrative only: **B = $50M, b = 3%, a = 20% → $300k/year**; a five-year-old company that never modelled it "can face a seven-figure assessment on a low-seven-figure float". **Neutralise:** B = 0 (never issue a stored balance), a ≈ 0 (verified registered address from KYB), entitlement-to-services drafting. Limits: Delaware, DC, Georgia, New Jersey, New York escheat gift cards (Georgia and New York at full face value); B2B exemptions — broad: IL, KS, MD, OH, VA; limited: IN, IA, MA, MI, NC, WI; deferral: AZ, TN, MO — framed around receivable credit balances; "whether a prepaid compute credit is a 'credit balance' or 'stored value' is unresolved and materially outcome-determinative." Line to remember: "escheatment is the cost of a product decision, not an incorporation decision — but if you make that product decision wrongly, Delaware is the worst state in America to have made it in."

**Status today: unknown.** Paket-3 flags: "[FOUNDER INPUT — confirm the legal entity name and whether the Delaware holdco exists yet; the model assumes a Delaware parent over a Turkish operating company.]"

---

## 8. Provider terms and the sanctioned reseller paths (doc 03 §8)

| Path | Cost of entry | What it gives | Speed |
|---|---|---|---|
| **Azure CSP — indirect reseller** | **$1,000 trailing-12-month CSP revenue**, MFA, security contact, MPA acceptance | "The cheapest legitimate resale licence anywhere in this market" | Weeks |
| Azure CSP — direct bill | 12 months indirect **+ $1M** trailing revenue | Direct billing | Year two at earliest |
| Google Cloud Partner Advantage | Application and tiering | GCP Service Specific Terms **§14 "Resold Customers"** — clearest published resale framework | Months |
| Anthropic Authorized Reseller | Selective; via Bedrock (RapidScale, CloudKeeper, 2026). **Claude Partner Network membership is free** | Only sanctioned route to Claude resale — given "**40% enterprise share and 54% of coding workloads**" (untagged here; doc 12 rates the 40/27/21 enterprise split **UNVERIFIED**) | Slow |
| Mistral partner | Recognised Cloud Provider / Reseller | EU supply, data residency | Months |
| OpenAI reseller Order Forms | Services Agreement §6.1/§6.3 mention "Customer's reseller"; **Partner Network launched 14 June 2026** | Path on paper; terms unpublished | Unknown |

**Sequencing:** month 1 join Claude Partner Network; months 1–3 Azure CSP indirect ("holding one legitimate licence changes every provider conversation"); months 6–12 Google Partner Advantage; month 12+ Anthropic/OpenAI reseller terms, approached with the "transferability-raises-commitment" argument, "not with a request".

**Warning:** becoming a reseller flips T&E from agent to principal (KDV on full consideration; payments analysis changes; derivatives analysis changes; inventory and credit risk). "Quarantine it" — separate entity or perimeter, and "the reseller entity is never the venue operator." (Doc 19, grep: T&E never asks for "a resale licence for T&E" from providers; Azure CSP indirect remains the concrete Phase B path.)

**Dated urgency fact (doc 03 §7; doc 12 VERIFIED, Microsoft Learn):** *"Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date"* — **1 Feb 2027 = model month M6**. Also VERIFIED: Azure reservation cancellation refunds go to the original payment instrument; **$50,000 rolling-12-month cancellation cap** is reservations-wide per billing profile/enrolment (corrected from an earlier wrong claim).

---

## 9. Trust, fraud and risk playbook (doc 08)

### 9.1 The thesis — "In this market, trust is the product."
- A compliant venue "can never beat a fraud relay on price". The Chinese relay market clears at **94–98% off**; one documented sale moved **~$3,333 of Anthropic credit for ~425 RMB (~$59)** (untagged). Those prices are only reachable with a zero cost basis: free-trial abuse, stolen cards, chargeback fraud, denial-of-wallet harvesting, stolen CI credentials.
- Stripe: **one in six new AI-company signups is fraudulent; 3.3M risky signups blocked across eight AI companies in one month** (doc 12: **UNVERIFIED**).
- What the procurement reviewer buys, and a relay cannot manufacture: **enforceable recourse** (paid on a published clock, without a lawsuit), **auditable provenance** (chain back to a named owner), **legal defensibility** (a DPA, a data class, a named sub-processor, an audit-surviving record).
- Analogues: StubHub's **FanProtect** — underwrote trust unilaterally, ~**25% combined take**; **Arbinet** — venue-measured route quality, sellers paid before buyers collected, **~88% of trading revenue credit-covered**, credit lines re-checked **every four hours** (doc 12: Arbinet mechanics **UNVERIFIED**; StubHub history SECONDARY/mixed).
- Operating principle: **"T&E's job is to refuse most of the available supply."**

**Five hard rules:**

| # | Rule |
|---|---|
| R1 | No inventory whose origin T&E cannot attest **at the provider** — no screenshots, no declarations alone |
| R2 | No promotional, startup or trial credits, from any provider, ever (category exclusion) |
| R3 | A listing 60% below the prevailing index for the same (G,R,D) is stolen — rejected at entry, not reviewed |
| R4 | Two independent methods must concur before any sanction touches a seller's livelihood (LLMmap/MET agreement **74.1%, κ = 0.512** — doc 12 **UNVERIFIED**) |
| R5 | Any officer can halt a market; restoring takes two, never the officer whose revenue it affects (EU ETS four-eyes) |

### 9.2 Threat model — the evidence base for "why trust matters" (figures and their status)

| Threat | Key figure(s) | Status |
|---|---|---|
| TS1 Stolen credentials (TeamPCP → Trivy CI → backdoored LiteLLM 1.82.7/1.82.8) | ~2,488 corporate domains, ~434,000 pipeline runs, ~153 GB exfiltrated | untagged; not in doc 12 |
| TS2 Free-trial abuse | 105,000+ signups from 251 bot IPs; ~24,000 fraudulent Anthropic accounts tied to Chinese labs; "Poison Claude" on Bedrock $100 credits | untagged |
| TS4 Denial-of-wallet | some firms lose >$1M/day | doc 12: **UNVERIFIED** (Vectoral) |
| TS5 Stolen startup credits | AWS Activate >$6B cumulative, ~$1B/yr | untagged |
| TS6 Phantom inventory | RateXchange: "as many as nine out of ten transactions fail" | doc 12: **UNVERIFIED** |
| TD1 Model substitution | CISPA audit of 17 relays: **45.83%** failed identity verification; "GPT-5" endpoint serving GLM-4-9B; "Gemini-2.5-flash" 37% vs 83.82% on MedQA | doc 12: **UNVERIFIED**; the "+12.50% substantial deviation" figure is **struck** (no source) |
| TD2 Quantization downgrade | scores shift up to 16.6 points; 97% of reviewed AI-safety codebases don't pin providers | untagged |
| TD3 Silent alias repointing | OpenAI preview models: as little as two weeks' notice | doc 12: deprecation facts **UNVERIFIED** |
| TD6 Malware/credential theft in responses | UCSB, 428 router endpoints: 9 injecting malware, 17 exfiltrating AWS credentials, 1 stealing an Ethereum key; 401 of 440 sessions auto-execute | doc 12: **UNVERIFIED** |
| TB5 Disintermediation ("what killed Arbinet") | members +74% (2005→2006) while minutes +6% | doc 12: **UNVERIFIED** |
| TC2 Provider revocation | Anthropic Feb 2026 ban killed OpenClaw/OpenCode/Pi Agent; OpenRouter March 2026 purge "practically killed hundreds of services in a day" | untagged |
| TP4 Manipulation | CME listing 5 Oct 2026, pending review | **VERIFIED** |

Controls highlighted for decks: attestation via delegated read-only role (never key possession); KYB with UBO; price floor; 24h first-settlement hold; listing cap (listed ≤ attested − already-listed − delivered) making phantom/double-selling "mechanically impossible"; concentration caps **35% of open guaranteed notional per provider, 20% per seller** (ours/design).

### 9.3 Supply provenance
- **KYB tiers:** T0 Reader (Register customer) → T1 Desk → **T2 Seller** (UBOs ≥25% with sanctions/PEP, incorporation date, accounts, bank account in the entity's own name and jurisdiction, D-U-N-S, video liveness, adverse media; event-driven refresh) → T3 Contributor (code of conduct, position disclosure). "The T2 bank-account requirement eliminates most of the relay population on its own." Incorporation age is a risk input (a 30-day-old company enters with lower cap and 25% collateral until 90 clean days).
- **Proof of commitment ownership:** a delegated read-only role on the seller's own provider tenant. "A screenshot is not evidence. Possession of an API key is *anti*-evidence." Strong for Azure PTU, AWS Bedrock PT, Google Vertex GSU/CUD; **weak–moderate** for OpenAI Guaranteed Capacity and Anthropic Priority Tier (no read-only capacity API → 25% collateral, lower cap). Promotional credits: none, rejected.
- **Source-of-inventory declaration** per listing, signed, retained **eight years**; "acquired from a credit broker" = automatic rejection.
- **Price-floor circuit breaker** (published as a product feature):

| Term | Value | Tag |
|---|---|---|
| Cheapest legitimate acquisition c | ≈ 0.30 × on-demand list (Azure PTU "up to 70% savings") | untagged |
| Restructuring recovery ρ | ≈ 0.35–0.55 of remaining committed value; decays on the Azure limb after 1 Feb 2027 (M6) | **[EST]** |
| Seller frictions | ≈ 6–8% of gross | untagged |
| Distressed floor | ~0.45–0.55 × c | untagged |
| Green | P ≥ 0.65 I — clears | design |
| Amber | 0.45 I ≤ P < 0.65 I — held; distress attestation; collateral 10% → 25%; labelled *distressed*; human review within 4 business hours; ≤20% of trailing-90-day attested notional | design |
| Red | P < 0.45 I, or < 0.45 × seller's own attested rate — rejected at entry; 3 attempts in 30 days → re-audit; 5 → suspension | design |

"This rule **destroys liquidity on purpose** … that is the product, not a side effect." Vectoral's Matt Lenhard: *"a 40% discount is very unlikely unless you are one of the provider's top customers"* (doc 12: **UNVERIFIED — verify character by character**). AWS RI Marketplace "clears the remaining prepaid upfront at a 12% take" (doc 12: SECONDARY).
- **Re-verification cadence:** attestation re-poll 24h; sanctions/PEP delta nightly ("costs a few dollars a day"); full sanctions monthly; KYB annual; event-driven re-KYB.

### 9.4 Delivery verification
- Prober fleet in every delivery region (USE, EUW, TRC at launch), indistinguishable from a buyer; synthetic probes, decoy buyer accounts, consented in-band sampling.
- **Probe cost (budget ceiling):** identity fingerprint $1.008 + benchmark floor $0.564 + throughput/latency $0.562 = **$2.134/route/day ≈ $65/route/month**; panel **739 routes at M48, $48,040/month, $911k over 48 months, from month 10**; index publication modelled at **M24–M26** (first Layer 3 revenue M26). Control panel of first-party endpoints: ≥3 per grade, ~24 routes, **$1,560/month**. All untagged in doc 08 (ours). Doc 12 gives the canonical-cadence probe cost as **$0.39–$1.04/endpoint/day** (**ESTIMATE**).
- **Statistics of fairness:** KBF published zero false positives (0/30 controls, 60/60 detections — doc 12 **UNVERIFIED**); by the rule of three that bounds FPR only at ε ≤ 0.10 → ~42 to ~74 false flags/day at ~420 tests/day. After 90 days of control panel, n ≈ 8,640 sweeps, ε ≤ 0.00035; working ε ≤ 0.0028 → 1 concurring sweep ~1.2 false events/day; 2 consecutive both-method ~1 every 300 days; 3 consecutive ~1 every 297 years. **Rule: 1 flag = investigate · 2 = derank · 3 = suspend.** Peer-relative tests only (honest endpoints vary up to 9% accuracy and 9,000 tokens). No sanction during a documented upstream incident.
- **Escalation ladder:** Observation → Warning → Provisional (public) → Deranked (auto-cascade to next qualifying seller) → Suspended → Delisted (collateral seized) → Clawback.
- **Appeals:** written within 10 business days; seller gets raw probe data under NDA; challenge audit at own expense, refunded if it passes (NYMEX convention); Grade Committee + one independent external reviewer for suspension and above (~$1.5k/hearing, **[EST]**); decision in 10 business days, published either way; retroactive restoration and fee credit. "Reversals are a healthy number — publish them."

### 9.5 The delivery guarantee (Layer 2·2 — timing superseded, see §16)
- Claims are **venue-computed**, not buyer-filed (5-minute shortfall → hourly statement → daily netting → one instruction to the licensed processor). Buyer files only substitution claims and data-class breaches.
- **Payout SLA: 2 business days**, whether or not the seller pays; **publish realised p50/p95 payout latency monthly**. "A guarantee whose latency is unpublished is a marketing claim; one whose latency is published is a control."
- **Per-buyer cap:** the lesser of **$250,000 or 15% of the published Fund balance** per calendar month (doc 12: **ESTIMATE**, ours; corrected from a flat $250k). Until the Fund exceeds **$2,000,000 (base case ~M42)** the Fund balance and cap must be published prominently, and **the guarantee must never be marketed as uncapped or unlimited**.
- **Reserve sources:** levy **40 bps of notional on both sides of every trade** (doc 12 ESTIMATE; 06-v2 refers to an "80 bps levy" — see §16); seller collateral **10% of open sell-side notional, min $5,000** (25% amber/new/weak attestation); third-party facility sized to the top three sellers; balance-sheet reserve **$5M is a target, not a Series A line item** — funded at 8% of trailing-three-month cleared notional: **$174,944 at M28**, **$4,232,277 at M48**, $5M ~**M50**; Clear Watch every four hours; 85% utilisation auto-suspends.
- The Fund is **T&E's own capital and retained fees**, not buyer funds — "that is escrow, and escrow is money transmission".
- **Provisioning (judgement, doc 12 ESTIMATE):** failure rate 3.8% at launch → 1.6% by M42; imbalance multiple 1.18×; seller recovery 55% → provision **2.02% of notional → 0.85%**; **$1.48M over 48 months; $1.18M in Y4 = 9.7% of Layer 2 revenue**. At 0% recovery the provision rises **2.22×** and Y4 Layer 2 gross margin falls **71.3% → 59.4%**. Collections at 20–35% of face at 25–40% commission **[EST]**; litigation never economic below ~$150k. These 48-month figures sit on the base model's M19 venue GA and are **likely superseded** by 06-v2's M31.

### 9.6 AML/KYC operations
- **Turkey:** not yet a MASAK obliged party; build anyway; on trigger: compliance officer notified to MASAK, STR (*şüpheli işlem bildirimi*), **8-year retention**.
- **US:** not an MSB while Stripe is the licensed party; runs a financial-crime function anyway because **OFAC is strict liability with no de minimis**, export controls bind, and Stripe Connect obligations flow down. T&E does not file SARs while not an MSB — escalates to Stripe and documents it ("do not claim to file what you cannot file").
- **Screening lists:** OFAC (SDN/SSI/NS-MBS), EU consolidated, UK OFSI, UN, Turkish freeze lists (Laws 6415/7262), BIS Entity List / Denied Persons / Unverified / MEU — at onboarding, on change, nightly.
- **Ten typologies TM1–TM10** (e.g., TM2 rapid round trip: buyer resells ≥60% within 72h at a loss ≥10% — "the loss is the laundering fee"; TM3 entity <90 days listing >$50k; TM5 one buyer >70% of a seller's volume; TM10 claim rate >3× median). 2-business-day triage SLA; quarterly tuning.
- **Vendor costs [EST]:** KYB $25–60/entity; screening $1–4/name/yr; device intelligence $0.01–0.05/event; case management $1.5–4k/mo (only above ~40 cases/month). At **122 sellers and 194 Register customers by M48**, vendor line ~**$4–8k/month**.
- **Trust & Safety staffing [EST]:** M1–12 0.25 FTE (a founder, ~$25k); M13–21 1.0 FTE (~$110k/yr); M22–35 2.0 (~$270k/yr); M36–48 4–6 (~$480k/yr). Must be "a named line, not buried in G&A".

### 9.7 Market surveillance — "built before it is needed"
Wash/self-trade prevention at account and beneficial-owner level; spoofing (order-to-trade >20:1 with >60% of cancels inside 500ms); self-dealing (>40% reciprocal volume or shared UBO/bank/device); banging the close (>25% of final-session volume or >3-tick move); contributor manipulation; **grade manipulation timed to an assessment window — "the one test only T&E can run, because only T&E holds both datasets."**
**EU ETS controls adopted as a template:** trusted payout lists; **24-hour hold on the first settlement to any new payout instrument** ("converts an irreversible theft into a reversible one" — "Pound for pound the highest-value control in this document"); four-eyes on payout changes, guarantee payments >$25k, lifting suspensions, index overrides; **a standing read-only regulator/auditor role built before anyone asks** (Europol holds one on the EU Union Registry) — offering it unprompted is "free credibility". Plus employee-trading prohibition and index lock-downs (CFTC Appendix C). Staffing 0.5 FTE at Layer 2 launch → 1.5 by M48; 5-year order-lifecycle retention (IOSCO P18).
*(The app plan of 24 Sep 2026 already has a read-only Regulator page — "Regulator sees participants by name, every transfer state and exit … no forms" — seen via grep only.)*

### 9.8 Platform security — "written against TeamPCP"
"A tool that reads provider credentials, ships through a package ecosystem, and executes inside customer environments — **that is T&E Register.**" Controls: hash-pinned dependencies, SHA-pinned CI actions, signed artifacts/SBOM, **72-hour soak with human diff review** on credential-touching packages, **no tenant credentials in any build environment, ever**; prefer delegated roles over stored keys; per-tenant KMS envelope keys ("a shared key means one compromise is 194 compromises"); read-only verified at connect time by attempting a benign write that must fail; forced rotation at **180 days**; **global kill switch tested quarterly in production** ("An untested kill switch is a slide."). Audit logs append-only/WORM, **8 years**.
- **SOC 2:** Type I at **month 9**, Type II observation months 9–15, report by **month 16**, before Layer 2 GA; cost **$25–45k audit, $15–30k/yr platform, ~0.3 FTE for a quarter [EST]**; pen test annually and before each GA, **$15–30k**. ISO 27001 only on European demand. (Doc 14 via paket-3: "No SOC 2" in the first eight weeks — "Name a start date in month five if a bank asks.")
- **Incident clocks:** customer notice **24 hours** ("write 24 into your own DPA"); KVKK **72 hours**; GDPR Art. 33 **72 hours**; post-incident review within **10 business days**. Tabletop twice a year.

### 9.9 The three "adversaries" as allies (Stripe Radar, Okta/Auth0, Vectoral)
If T&E's supply is fraudulent, they "are existential adversaries and they win"; if attested-legitimate, "all three become distribution and proof". Their classifiers have only negative labels; **"T&E supplies the missing positive class; they supply the third-party attestation T&E cannot credibly issue about itself."**
- Stripe: offer a low-chargeback KYB'd marketplace + aggregated provenance-rejection statistics; want a written AUP position and Radar custom rules; keep an alternative live-tested by month six.
- Okta/Auth0 de-anonymised "Poison Claude" (881 users leaked) and `ecomagent.in` in August 2026 (untagged). "Mostly a vendor relationship … overclaiming a partnership here is exactly what this document exists to prevent."
- **Vectoral** (30ms classification) — proposal: **allowlist-by-attestation**: a signed machine-readable attestation per delivery route so T&E's legitimate flow is not flagged; returns independent third-party confirmation, early warning, and a route to providers. Approach "as the counter-example their classifier needs, never as a member of the category they are hunting." **These are proposals, not partnerships — must not be presented as existing relationships.**

### 9.10 Reputation and transparency
- "One fraud incident kills a venue" — category presumed dirty. Four counsel-reviewed incident templates (credential compromise; fraudulent seller admitted; substitution on a live contract; guarantee payout failure); one spokesperson (CEO); **holding statement within 4 hours; update within 24 hours; written report within 10 business days**; never apportion blame (even to a seller); never say "no evidence of" unless logs support it.
- **Transparency asymmetry:** *Process* — publish in full, day one (provenance rules, rejection categories, price-floor formula, escalation ladder, appeals, guarantee terms and caps). *Outcomes* — quarterly, one-quarter lag, venue level only, from the first full quarter after Layer 2 GA. *Thresholds* — never.
- BOTS Act lesson: the primary issuer and legitimate secondary jointly criminalised the illegitimate secondary.
- **Pricing posture:** T&E is "more expensive than a relay by construction"; **never run a price-led campaign**; "The competitive claim is a risk claim, never a price claim."

### 9.11 Risk register (32 rows) — the residual-risk rows a deck should own
Owners: CEO, CTO, HTS (Head of T&S, from M13), CCO (from M25), IA (Index Administrator, separate entity, from M25), Fin, Growth. Rows with residual **M or H after controls** (doc 08 says six are "business risks rather than control failures, and three are not fully mitigable"):
- #13 **Disintermediation (the Arbinet death)** — residual M.
- #20 **Provider C&D or revocation mid-contract** — residual M (CRIT impact).
- #21 **Stripe de-risks T&E** — residual M (CRIT).
- #28 **Touchmark or Silicon Data wins the index** — residual **H**; control: CFTC comment by 20 Oct, two named anchor institutions before v1, transaction-and-telemetry anchoring.
- #29 **2027 Rubin stranding does not materialise** — residual **H**; "The bear case is still a ~$10M-ARR business"; at M48 bear, Clear and Index annualise to **$4.00M, 39.4% of the bear run-rate** (citing doc 06 §7).
- #32 **One fraud incident ends the venue's name** — residual M (CRIT).
Others of note: #27 Howey exposure via marketing copy (Growth owns; signed policy); #30 exchange built before Layer 0 ships ("Layer 0 ships first, no exceptions; board-level gate"); #31 still pre-revenue at M18 (Layer 1 desk revenue from M7).

### 9.12 Circuit breakers (what would shut a market)
CB1 two+ sellers in a grade fail identity within 7 days → halt the grade · CB2 losses >1.5× provision → suspend new listings in grade · CB3 Fund <3× trailing-90-day p99 → halt new guaranteed notional · CB4 provider C&D or revocation affecting **>20% of open notional** → halt that provider's grades, notify buyers within 4 hours · CB5 upheld manipulation → suspend index point · CB6 processor termination → halt new trades within 24 hours, "**Do not attempt to route around it**" · CB7 credential store compromise → global kill switch · CB8 counsel advises a live perimeter breach → halt same day · CB9 three flagged days on an index point → suspend; 20 business days → de-list.
"Any single named officer can halt. Restoring takes two — and never the officer whose revenue the halt affects." **What does not trigger a halt:** a single seller failure, an isolated provider outage, a bad press cycle, a competitor launch, a missed-revenue quarter, a large customer asking for an exception to R1.

---

## 10. The CFTC comment letter (doc 11; doc 03 §9; memo Q7)

### 10.1 The proceeding
- **CFTC Release 9286-26 (19 Aug 2026)**, *Request for Comment on the Listing of Compute Derivatives Contracts*, **91 FR 54259 (21 Aug 2026)**, **Docket CFTC-2026-1850**, **RIN 3038-AF77**, document ID **CFTC-2026-1850-0001**; **comments must be received by 20 October 2026** (receipt, not postmark — doc 11).
- **23 lettered questions** in four sections: cash markets 1(a)–(g) = 7; market oversight and manipulation 2(a)–(i) = 9; customer protection 3(a)–(e) = 5; perpetual futures 4(a)–(b) = 2. (Earlier "eighteen questions" was wrong and corrected.) ~fifty distinct sub-asks.
- **Provenance conflict:** doc 11 says the press release, FR notice and full FR text were "retrieved and read in full" and questions "retrieved verbatim"; doc 12 rates the docket facts and the two CFTC quotes **UNVERIFIED — re-verify before the filing**; the app's `content/facts.ts` carries the 20 Oct deadline as **UNVERIFIED** and the 13 Oct filing target as **SOFT**.
- CFTC language quoted across the corpus (doc 12: **UNVERIFIED — re-verify verbatim**): *"Compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions"*; compute *"may not yet exhibit certain of the characteristics of commodities that typically underlie a commodity derivatives market, including fungibility, standardization, and sufficient liquidity"*; *"certain published compute price series are constructed in whole or in part from posted or listed rates that the compute capacity providers themselves administer"*; *"The majority of compute derivatives initially would be cash-settled…"* (memo). Q2(g) asks whether any cash price series could serve as a reference price — "an open question about the exact artefact Layer 3 is designed to produce."

### 10.2 Why file (doc 11 Part 1)
Free and permanent; positions T&E "as infrastructure rather than as a target"; the Commission named the gap; may shape standards T&E would otherwise retrofit to; credibility for YC and provider BD (the "S6 flip": arrive as a party who understands the industry's problem, not one asking for something); defensive — Touchmark's regulatory design is by Tölt Strategies, "founded by the former Director of the CFTC's Division of Market Oversight" (doc 12: Touchmark/Tölt/DeWitt attribution **UNVERIFIED** — "verify it or do not make it"). "An empty chair is a choice."

### 10.3 What NOT to do (binding on any public or government-facing material)
1. **Do not ask for anything** — no no-action, exemptive relief or safe harbour. Only permitted "ask" is an **offer to supply data**.
2. **Do not describe a product that sounds like it needs registration** — describe measurement, verification and price formation, not the trading venue. Never describe derivative activity from the Turkish entity.
3. **Do not claim to operate a market you don't operate.** "Every verb in the statement of interest must be true on **13 October 2026, the filing date**." "We are building." "We are developing." "We have measured." Never "we operate," "we clear," "we publish an index," or "our members." — "the single highest-consequence error available".
4. **Do not overstate size or data** — "we hold **no proprietary transaction dataset**. Say so." Every number with sample size, date and method.
5. **Not a marketing document** — no product name in substance, no "our platform", no "revolutionary/first/unique", no logo.
6. Also: no customer-identifying data; **do not attack Silicon Data, Ornn or Touchmark by name** (critique methodology categories); do not contradict own terms/marketing policy/YC application; there is no meaningful retraction.

### 10.4 The draft letter's positions (Part 3 — "DRAFT — NOT FOR FILING" until counsel review)
Letterhead: **"Token and Exchange"** (the entity), *not* "Exchange of AI" — "A federal filing headed 'Exchange of AI' asserts operation of a venue that does not exist."
**Statement of interest (draft, verbatim):** "T&E is an early-stage company developing measurement and verification infrastructure for inference compute capacity. Our present work is instrumentation: reading a purchaser's committed AI capacity across providers, measuring consumption against it, and verifying what is delivered at an inference endpoint. We do not operate a trading venue, we do not publish a price index, we are not registered with the Commission in any capacity, and we seek no relief, interpretation, or determination in this proceeding. We hold no proprietary transaction dataset…"
**Pre-filing check:** the first brokered trade was planned for week 7 (12–18 Oct), the same week as filing — if any trade has closed, amend to state precisely what is held (number of bilateral brokered transactions), never call it a dataset/index/benchmark.

**Six positions:** (1) inference capacity is not fungible along at least **thirteen** independently varying dimensions; legitimate published price range for one nominal unit spans roughly **44×**; (2) "tokens" is unsuitable as a unit — the referent has a **three-to-six-month half-life**; (3) ~**5×** dispersion on an identical GPU in one month and disagreement between published series evidence an absence of price formation; (4) Q1(f) identifies the central conflict — those who supply capacity also administer the posted rates; (5) a transaction-anchored reference price consistent with IOSCO P7 is achievable if decomposed (grade, window, data class, region) and labelled an assessment until data-sufficient; (6) **"The operative customer protection is verification of delivery, not disclosure."**

**Figures in the draft letter:**

| Figure | Value | Status (doc 12) |
|---|---|---|
| Attributes that defeat fungibility | 13 (alias vs snapshot; precision; backend; context tier; cache state; batch vs real-time; throughput; TTFT; latency; rate-limit tier; reasoning-token billing; tokenizer; data-handling/region) | ESTIMATE (ours) / SECONDARY |
| Legitimate price spread, same token, same model, same provider | ~44× (batch 0.5 × cache read 0.1 = 0.05; priority 2 × residency 1.1 = 2.2) | ESTIMATE (ours) / SECONDARY — "Publish the arithmetic, not just the number" |
| Same model at different quantizations | 93.3% vs 36.7% on the same evaluation | untagged |
| Backend effect | up to 16.6 points | untagged |
| Throughput across 17 providers serving one model | 44 to 1,685 tokens/s (38×); TTFT 0.24s–1.35s, anti-correlated with price | untagged |
| Deprecation notice | 6 months (GA), 3 months (specialised), as little as 2 weeks (preview); one policy "not sooner than" 60 days | UNVERIFIED (dates move) |
| H100 hourly rental, Aug 2026 | **$2.19–$11.06 per GPU-hour**; neocloud median ~$4.17; hyperscaler median ~$7.89 | **UNVERIFIED — "the deck's headline number"**; "This one we can and must own" — rebuild from observations; corroborated in substance by the VERIFIED Carmen Li quote |
| Two published series disagree on same GPU same day | "materially" (Ornn vs Silicon Data) | **UNVERIFIED — core Layer 3 argument; verifiable by us directly** |
| IOSCO danger zone | below ~5 transactions per window; proposed + 3 unrelated pairs, 30% single-contributor cap | untagged |
| Fingerprinting detects rerouting of | as little as 5–10% of traffic | untagged |
| CISPA relay audit | ~46% (45.83%) of 17 services failed identity; 37% vs ~84% on a medical benchmark | **UNVERIFIED** |
| WTI grade analogy | sulphur ≤0.42%, API gravity 37–42° | **UNVERIFIED** — check CME NYMEX rulebook Ch. 200; "staff will know the spec" |
| BIFFEX delisted | around 2002 | UNVERIFIED (keep the hedge) |

Draft length: **~2,900 words**, "about 400 words over the 2,500 ceiling" (target 1,500–2,500); footnotes "missing and not optional".

**Verified quotes usable now (doc 12 §1, CME's own release):**
- Pete Keavey, Global Head of Energy and Environmental Products, CME Group: *"Compute has become the currency of the AI age, and this innovative market will bring transparency to the current and future costs that AI builders and hyperscalers need to hedge as they grow."*
- Carmen Li, CEO, Silicon Data: *"For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against."* (Note: doc 12's §2.1 table still lists this quote as UNVERIFIED — internal inconsistency; §1 and §3 say VERIFIED.)

### 10.5 Filing mechanics and timeline
File via **Regulations.gov** (or the FR page's "Submit A Public Comment"; mail/hand delivery to Christopher Kirkpatrick, Secretary of the Commission, Three Lafayette Centre, 1155 21st Street NW, Washington, DC 20581). Reference the title and RIN 3038-AF77; English; signed PDF on letterhead + short summary in the comment box. **Everything becomes public, verbatim, permanently** — business address, role mailbox. Confidential treatment (17 CFR 145.9) exists but defeats the purpose.
Timeline (doc 11): counsel engaged by 1 Sep; source table W1–W4; draft v1 + source table Fri 2 Oct; to counsel **Mon 5 Oct** with three questions (registration/§2(c)(2)(D)/forward-exclusion prejudice; overstatement of status or data; defamation/unfair-competition exposure); comments 7–9 Oct; signing entity + public address confirmed **Fri 9 Oct**; **file Tue 13 Oct** (four clear business days of margin); confirm posting 14–16 Oct; deadline 20 Oct. Cost: "a few thousand dollars"; doc 03: "three thousand dollars".

### 10.6 How it is used afterwards (doc 11 Part 5)
Publish on the site linking to the **regulations.gov permalink**, with a 3–4-sentence non-selling introduction; consider a companion source table updated quarterly. Provider BD opener (post-filing, verbatim): *"We filed the analysis of compute price formation in the CFTC's compute derivatives docket. Your commitment products are inside the deliverable-supply question the Commission is asking. Here is what we found."* YC: one sentence with link — *"We filed the substantive market-structure analysis in the CFTC's compute derivatives proceeding (Docket CFTC-2026-1850); it is at [permalink]."* Request a DMO staff meeting **after 20 Oct**, asking for nothing; bring data not a deck. Watch the docket (Touchmark's and administrators' filings).
**For a government/regulator deck:** the letter's register is the model — measurement and verification, IOSCO-aligned governance, Baltic-style separation, a standing read-only regulator role, an offer of data, no asks.

---

## 11. Source provenance and the unverified-claims blocklist (doc 12)

**Status vocabulary:** VERIFIED (primary source; publish with citation) · SECONDARY (publish **attributed** only — "as reported by X") · UNVERIFIED (**do not publish** — re-verify or cut) · ESTIMATE (ours; publish labelled, method shown).

**Standing rules (doc 12 §4):** (1) a number without a source does not go in a filing; (2) **[HARD] is a claim about provenance, not confidence** — several doc 06 [HARD] items are SECONDARY/UNVERIFIED here, and doc 12 governs; (3) quotes are verbatim with citation or unquoted paraphrase — "There is no third option"; (4) verify by primary source, not search summaries; (5) re-verify anything dated ("shelf life measured in weeks"); (6) keep doc 12 current, and when a claim cannot be verified cut it everywhere and record the cut.

### 11.1 VERIFIED — safe to state with citation
CME × Silicon Data H100 and B200 Rental Index Futures, NYMEX, 5 Oct 2026, **pending regulatory review**, plus the Keavey and Li quotes · *CFTC v. Monex*, 931 F.3d 966 (9th Cir. 2019) · CEA §1a(9), §2(c)(2)(D), §4(a), §6(c)(1); Rule 180.1 (76 FR 41398) · CFTC Appendix C to Part 38 (confirm phrasing) · 31 CFR 1010.100(ff)(5)(ii)(B) exists · IAS 37.68 onerous-contract text · IFRS 16.59(b)(iv) and B20 · MiCA Art. 3(1)(5); Art. 4(2) thresholds; Arts. 59–60 · SEC TurnKey Jet (3 Apr 2019) · IOSCO Principles (confirm P7 wording) · Microsoft "February 1, 2027" exchange policy and the $50,000 cancellation cap.

### 11.2 SECONDARY — attribute, never state flat (selection)
US GAAP has no general onerous-contract model (Deloitte; re-verify verbatim) · March 2019 IFRIC SaaS decision · FinCEN four-condition test (administrative rulings) · Turkish Law 7518 penalties · Turkish TRY 30M / TRY 80M equity · Enron ~300 bandwidth trades in 2000 · Deborah Black: 64% of financial futures launched 1975–1982 failed (16 of 25) · Silber 1981; Gray 1966; Petzel 2001 · Bank of England "liquidity is a consequence rather than a cause of contract success" · Baltic Exchange history/SGX acquisition (Nov 2016, ~£77M) · ICE Coffee "C" · PJM RPM · EPİAŞ sequencing · EU ETS facts · AWS RI Marketplace 12% and $50k lifetime cap · StubHub FY2024 $1.771B on $8.68B GMS (~20.4%) · CME $0.707 per contract (doc 06 wrongly tags it [HARD]) · ICE FY2025 revenue $9.931B, net income $3.315B · provider rate-card multipliers · Menlo $11.5B → $37B enterprise genAI spend 2024→2025 · Flexera 2026: 29% of IaaS/PaaS spend wasted (**provisioning waste, not commitment forfeiture**) · Cast.AI GPU utilisation as low as 5% (**a floor, never an average**) · BCG: 92% of new data-centre capacity pre-committed, 1% vacancy, $2.3T AI compute market 2030.

### 11.3 UNVERIFIED — the blocklist (nothing here may be filed, pitched or published as-is)
**A · The entire 2026 competitive set:** Stripe acquires OpenRouter (~$7.5B, 19 Aug 2026; $113M Series B at $1.3B, 82 days prior) · OpenRouter ~$140M annualised, 5–5.5% on top-ups, 8–10M developers, ~$2.5–2.8B routed · Touchmark (YC S26, launched 14 Aug 2026; founders Ilia Bolgov, Roman Yanushevskyi; Tölt Strategies / Dorothy DeWitt) · Portkey → Palo Alto Networks (30 Apr 2026; $15M Series A; 500B tokens/day; **$180M+ annualised spend under management** — anchors the Layer 0 bps argument; 24,000 orgs) · Vectoral / Lenhard quote / ">$1M/day" · CISPA 45.83% · UCSB ~428 routers · CoreWeave (+25% list July 2026; 96% take-or-pay; $104B backlog; "effectively sold out") · Nebius Q2 2026 $582.3M (+454%), $20–25M revenue per MW · ICE × Ornn OCPI (19 May 2026; CEO Kush Bavaria) · **Ornn vs Silicon Data disagreement** · Silicon Data $4.7M seed (DRW, Jump), tickers, coverage figures · SF Compute ($40M Series A ~$300M Nov 2025; ~10% take; 13× growth; "this-or-better" language) · Stripe "one in six" / 3.3M · **Finout: no AI commitment instrument discloses rollover treatment** ("the single most exploitable claim in the package … and it is uncited") · Requesty ~$1.5M ARR, $3M seed, 25,000 devs.
**B · Institutional/historical facts:** Stripe NMLS #1280479 scope · Arbinet 2003 (320 members, 8.0B minutes, $34.0M fee revenue, $8.2M EBITDA) · **14 bandwidth vs 320 voice trial members** ("THE KILLER FACT") · Arbinet mechanics and Primus acquisition ($28M stock, 2010) · **RateXchange FY2000 revenue $91,223 vs $44.7M net loss** · ARIN 2024: 752 transfers, ~$60.6M; RIPE +6.8M addresses 2025 (the provider-flip argument) · Nord Pool €30,000 minimum collateral · NYMEX WTI spec and Henry Hub wording · BIFFEX ~2002 · Dry FFA 2,524,271 lots in 2021 · Global Crossing 10-K line · Baltic ~£18–20M revenue (tagged [SOFT] in doc 06).
**C · The CFTC docket facts themselves** (docket, RIN, FR cite, deadline, the two quoted sentences) — "Verify them first".
**Also UNVERIFIED:** CFTC withdrawal of actual-delivery guidance on 10 Dec 2025 · "No public company has recognised an onerous-contract provision on unused AI capacity" (say "we are not aware of one") · **Microsoft $329.1bn leases not yet commenced (FY2026 10-K); Meta $278.99bn + $349.31bn non-cancelable commitments, $53.52bn due 2026 (10-Q 30 Jun 2026); CoreWeave $60.7bn RPO up from $15.1bn** — "the package's hardest top-down market anchor", quoted "to the hundred-million" · KBF (~$22 enrolment, $0.39 to audit 16 models, 155/155, 0/30) · MET (77.4% power; 74.1%, κ = 0.512) · Artificial Analysis Index v4.1.1; Endpoint Accuracy 70%–101% · model deprecation dates (23 Oct 2026; 11 Dec 2026; 20 Jan 2027; 61-day window) · **H100 $2.19–$11.06, medians $4.17 / $7.89** · enterprise LLM API share Anthropic 40% / OpenAI 27% / Google 21% · Turkey ">60% of non-adopters cite legal uncertainty" · YC deal $125k/7% + $375k MFN.
**D · Correction still outstanding:** `research/00-digest.md` and `research/regulatory_memo.md` still state the 5 Oct CME date without "pending regulatory review" (memo §0 item 3 and the CEA §1a(9) passage — confirmed by my read). Anyone drafting from the memo must add the qualifier.

### 11.4 ESTIMATE — ours, publish only labelled with method
Layer 0 scan-to-paid conversion **24.5%** ("the weakest number in the model") · Layer 2 take **9.2% → 8.2%**, published schedule **6% / 3%** · failure 3.8% → 1.6%, 1.18×, 55% recovery · levy **40 bps per side** · per-buyer cap lesser of $250k or 15% of Fund · seller-stranding decay 30%/yr · Layer 1 → 2 substitution ~⅓ (band 25–50%) · ~32% of modelled buyers already acquired (122 sellers, 378.2 buyers vs 194.2 paying Register customers at M48) · two-sided coverage ≥60% / ≥80% · probe cost $0.39–$1.04/endpoint/day · grade floors (dCI ≥55/42/28/15) · dTok weights (5.0/5.0/4.0/3.0), ρ = 4.0, mix band 35% · α = 0.15, A_floor $0.25/M dTok · ρ 0.35–0.55 · collections 20–35% at 25–40% · all Layer 3 pricing ([SOFT], "No comparable was checked") · Baltic ~2 bps ratio ("an unverified ratio").

---

## 12. The legal work package — week 1 (paket-3; 31 Aug – 4 Sep 2026)

Owner **CF** (one of two founders; the other is referred to as **Ç**). Items CF3–CF6. "CF4 her şeyi kilitliyor" — the marketing policy must be signed before any outreach: "O politika imzalanmadan CF2'nin 40 maili ve CF7'nin 15 desk maili gönderilemez. Yirmi dakika, iki imza, tarih."

- **CF3 — retain two counsel engagements, both in week 1.** (a) Turkish counsel: Law 6493 payments/e-money perimeter, MASAK, and **which entity signs a US federal filing**; 16-question brief (15 from doc 03 §10 + the signing-entity question). Fee structure: **not specified**. (b) US derivatives firm, **"defined scope, fixed fee"**, for the comment-letter review; single qualifying question: *"Can you turn a five-page review in five business days in the first week of October?"* — "If no, that firm is wrong however good. Keep a named second firm warm." Engagement-letter question: *"what must be true before we can offer a cash-settled contract, and when must the Delaware entity exist?"*
- **Legal budget (paket-3 quoting docs 06 and 09):** **$2.03M of legal and compliance over 48 months**, $5k/mo → $56k/mo, spikes at **M2–3** (the letter), **M17–20** (rulebook, KYB, 50-state MTL analysis), **M25–27** (benchmark administration, EU BMR). "The one place not to economise." (Untagged in my files; doc 06 not in my slice; 06-v2 may have restated timing.)
- **CF4 — the marketing-constraints policy** (text in doc 07 §7.3 — "do not improve it"): one page, both signatures, dated, binding on every channel including private messages; audited monthly (doc 09). See §13 for the full word lists.
- **CF5 — the standard legal pack, ready before the first bank conversation:** mutual NDA (offered, not required; "A signed NDA with no credentials is zero"), read-only credential request with exact per-provider scopes, one-page DPA (GDPR Art. 28 / KVKK + anonymised-aggregate telemetry licence + 24-hour notice), named sub-processor list. **Gaps flagged:** NDA clause content, DPA clause list and the sub-processor list are not drafted anywhere in the corpus (stack that would populate it: Neon PostgreSQL, Fly.io, Sentry — per doc 16).
- **Per-provider read-only scope (business summary):** OpenAI and Anthropic admin keys limited to usage/cost read; Google billing viewer + read of the billing export; AWS cross-account role with external ID, CUR read + cost-and-usage read only; Azure Cost Management Reader + Reader; gateways (LiteLLM, OpenRouter, Portkey, Helicone) read-only exports; CSV/Parquet drop; commitment terms human-entered with the Order Form attached ("There is no API for any commitment's terms at any provider"). **"We never accept a request-path inference key"** — pasted keys are detected, refused and deleted unstored. Write-capable credentials are refused.
- **CF6 — the signing-entity question:** put to Turkish counsel on Monday of week 1 "because it has a week-7 deadline"; letterhead and signature block read **"Token and Exchange"**; confirm entity and **public business address** with counsel Fri 9 Oct; "no home address; use a role mailbox". Consequence if unowned (atama.md, Turkish): "7. haftada imzalayacak kimse olmadığı anlaşılır. Geri dönüşü yok."
- **Also on CF's plate, weeks 1–2:** the **desk legal pack** (refusal policy; advisory-mandate template; per-transaction provider-consent instrument; brokerage terms — "broker, never dealer"); NDA conversation with Stripe risk (week 2); join Claude Partner Network; begin Azure CSP indirect onboarding; ETBİS registration (weeks 2–4); adopt **no-expiry, no-fee** credit terms; e-money fork decision (week 3).
- **Inbound offers to sell credits (doc 17 §8.5 via paket-3):** "Log every inbound offer to sell credits, and decline in writing … Never reply informally, never on WhatsApp, never 'not right now.'"
- **Month-one governance one-pagers (doc 09 via paket-3):** GOV1–GOV4 — index entity separation plan, oversight committee charter, information-barrier policy, employee-trading prohibition — "almost free now and expensive later".

### 12.1 Compliance calendar, first 12 months (doc 03 §11, condensed)
W1 read docket, retain counsel, marketing policy, no-expiry/no-fee · W1–2 desk legal pack (first brokered trade targeted W7–8) · W2 Stripe risk NDA, Claude Partner Network, Azure CSP · W2–4 ETBİS; Register v0 (week 3) against partner #1 (three connected partners is the week-8 bar) · W3 e-money fork · W4 first provider conversation · W5–7 letter draft/review/**file 13 Oct**; commission Turkish withholding opinion · M3 restricted-party screening designed, KYB vendor chosen, export-controls counsel, DPAs (note: doc 03 says the first seller lists at **M19**, Risk & Compliance lead hired **M13**, programme funded **M17–20** — superseded by the assignment market from M2, see §16) · M4–6 US money-transmission opinion with a New York answer; test Adyen/Trolley · M6 desk review; start trade-surveillance design · M6–9 **Delaware escheatment model before reincorporation**; flip at first institutional round · M9 Google Partner Advantage; benchmarking-clause diligence · M9–12 index governance framework · Quarterly: re-read provider terms, MASAK/ETAHS thresholds, PSD3/PSR, MiFID C(11).

---

## 13. Guardrails for every deck, one-pager and public page

### 13.1 Claim rules
- **Status verbs:** "We are building." "We are developing." "We have measured." Never "we operate," "we clear," "we publish an index," "our members" (doc 11 Part 2.3). As of 13 Oct 2026 none of my files records that a venue, index or clearing function is live.
- **"Exchange of AI" is a proper noun, never a description.** Permitted: *"Exchange of AI measures your committed capacity."* Forbidden: *"our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity."* T&E (Token and Exchange) appears in exactly three places: legal-entity field of the YC form, cap table, CFTC signature block (doc 10 via paket-3). Use full "Token and Exchange" on first mention in finance-facing material ("T&E" = "Travel & Entertainment" to finance teams).
- **Broker, never dealer:** "We will put your RFQ to the panel and route the quotes back." Never "we'll quote you a price".
- **The guarantee is never "uncapped", "unlimited" or "full" cover.**
- **Competitive claim is a risk claim, never a price claim.** Never a price-led campaign.
- **Partnerships:** do not overclaim (Okta/Auth0 "mostly a vendor relationship"; Vectoral allowlist is a proposal).
- **Data:** never present a sample as a census; every number with source, date, sample.
- **Never name/attack Touchmark, Silicon Data or Ornn** in public (answer factual corrections once).
- **Never cite TurnKey Jet as comfort; never say "an ad exchange, but for AI tokens"** — "That was the wrong analogy and we retired it. Here is what we found when we read the terms."
- **Never publish an index, a price, or anything called a benchmark** prematurely ("Nine prints from a two-person company is an assessment pretending to be a benchmark").
- **Azure cliff is the only permitted urgency argument**, and only for Azure reservations; do not stretch it to Vertex GSU, OpenAI GC or internal reallocation.
- **Flexera 29%** = provisioning waste, not forfeiture; **Cast.AI 5%** = a floor, never an average.

### 13.2 Banned words and phrases (doc 07 §7.3 + doc 17 §8.1, via paket-3)

| Never | Say instead / why |
|---|---|
| "Lock in today's price" | "Contract a specified capability grade for a specified delivery window" |
| "Your credits appreciate" | "Capacity you already paid for either gets used or expires" |
| "Returns," "yield," "ROI on your credits," "traders on T&E made X%" | "Value recovered against a documented counterfactual" |
| "Investment," "asset class," "portfolio," "position value" | "Commitment," "contracted capacity," "exposure" |
| "We buy / resell credits" | "We measure, restructure and reallocate commitments; where capacity clears, the provider delivers to the buyer under the buyer's own agreement" |
| "Save 30–70%" or any savings percentage | Nothing — show the customer's own number from their own data, with method |
| "We'll quote you a price" / "our price is X" | "We will put your RFQ to the panel and route the quotes back." |
| "Your auditor will require this" | "When your committed rate goes above market this becomes a provision question, and you will need a defensible number. There is no market price today. We publish one." |
| "credits" as something T&E touches | T&E measures **commitments** and **contracted capacity** |
| "marketplace," "exchange," "secondary market," "second-hand," "resale," "surplus," "excess capacity" (public copy, in the first eight weeks) | Relay-site vocabulary; venue is 12–30 months away (pre-06-v2 timing) |
| "cheap," "discount," "% off," "wholesale," "bulk," "arbitrage," "spread capture," "savings" | Relay register |
| "unused API credits," "expiring credits," "startup credits" as inventory | Broker-site SEO phrases |
| "guaranteed," "risk-free," "instant," "no KYC," "anonymous" | "Trust vocabulary used by parties who have none" |

**CI lint denylist** (doc 14, Ç item 5): `lock in`, `appreciate`, `returns`, `yield`, `investment`, `guaranteed savings`, `save 30`, `auditor will require` — build fails on match; the exact string `Exchange of AI` is allowed.
**Also forbidden in distribution (doc 17 §9):** paid ads, Product Hunt, Show HN launch, growth hacking/DM bots, scraped lists, booths, Discord/community, weekly newsletter, publishing internal documents (~177,000-word corpus), "building in public" with metrics, hiring for marketing, a logo/design-system budget (early weeks).

**Note for the deck generator:** some banned words collide with standard VC-deck vocabulary ("marketplace", "exchange", "asset class", "savings", "ROI", "guaranteed"). The corpus's ban list was written for public/customer copy in the first eight weeks; whether an investor-only deck may describe the long-run venue as a "market" is **not stated** in my files (open question). The safest reading: describe the "assignment market"/"venue" as future, use "we are building", and never pair it with price-appreciation or savings language.

---

## 14. Proposed copy found in my slice (verbatim)

**Thesis / hero candidates**
- "In this market, trust is the product." (doc 08 §0)
- "T&E's job is to refuse most of the available supply." (doc 08 §0)
- "If it's 60% below our own published index for the same grade, region and data class, we rejected it — and here is how many listings we rejected last quarter." (doc 08 §9 — future-tense only; no index is published yet)
- "The competitive claim is a risk claim, never a price claim." (doc 08 §9)
- "You are reading a bill, not holding a key." (doc 03 §7)
- "Nothing transfers, so nothing can be revoked." (doc 03 §7)
- "Separate the ledger from the money." (memo Part IV)
- "The company that publishes the fraud data is not the company you suspect of being part of it." (doc 17 §8.4 via paket-3)
- "The operative customer protection is verification of delivery, not disclosure." (doc 11 draft, position 6)
- "Being small is fine. The letter's authority comes from its evidence, not from the filer's size." (doc 11 Part 2.3 — internal, usable for a regulator deck tone)
- "we build the price of compute" — the "one-sentence company" named in doc 19's header (seen via grep; outside my slice).

**The four replacement sentences — "used verbatim, everywhere" (doc 17 §8.2)**
- "We read your own billing data, read-only, and tell you what you committed to and what expires."
- "No credits move. No keys move. We never hold your money and we are never in the payment chain."
- "Where capacity does clear, the provider delivers to the buyer under the buyer's own agreement."
- "We measure, we publish the method, and we name what we cannot measure."

**Three public commitments (doc 17 §8.4)**
1. "We do not buy, sell, broker or hold provider credits or API keys, and we never will under this business model."
2. "We refuse inventory we cannot trace." (KYB on every seller, provenance attestation on every listing, no anonymous supply, a listing more than 60% below the prevailing reference for the same grade, region and data class presumed stolen — "State the baseline every time".)
3. "Publish the grey market's own numbers, in public, with sources."

**Customer-facing sentences**
- Security objection answer (doc 07 §7.4 obj. 6): "Read-only, scoped credentials, revocable in one click, no write access anywhere. We hold no funds and no keys. DPA, named sub-processors, storage in your region. If we disappear you export everything and you've lost a monthly fee."
- Outreach line (doc 14 §5): "Free. Read-only, scoped, revocable in one click. No obligation. Mutual NDA if you want one."
- The promise (doc 14 §1): "four numbers, in writing, in thirty days, free, read-only, revocable in one click."
- The one permitted urgency line (doc 07 §7.3): "If you're holding an Azure reservation bought before February, you have one exchange left. Do you know what you'd spend it on? We can tell you in thirty days, read-only, for free — and that is worth more before you spend it than after."
- Auditor reframing (doc 07 §7.3): "When your committed rate goes above market this becomes a provision question, and you will need a defensible number. There is no market price today. We publish one." (Note: the last sentence is future-facing — only true once an index exists; check against §13.1 status-verb rule.)

**Regulator/government-facing**
- Statement of interest (doc 11 §I, quoted in §10.4).
- Provider BD opener post-filing (doc 11 Part 5, quoted in §10.6).
- YC line post-filing (doc 11 Part 5, quoted in §10.6).

---

## 15. Objections and answers available from my slice

| Objection | Answer (sources) |
|---|---|
| "Isn't reselling API credits against the providers' terms?" | Yes — and T&E never does it. No credits, keys or money move through T&E; Register reads bills via delegated read-only roles; the Desk restructures inside the customer's own contract; where capacity clears, the provider delivers to the buyer under the buyer's own agreement (Anthropic's BYOK text), or via provider-originated/sanctioned-reseller/provider-consented supply. "There is no transfer for them to catch." (doc 03 §7) |
| "Are you a securities exchange / is this an investment product?" | No market-making, proprietary trading, buybacks, yield or price support; commission only; a binding marketing policy bans appreciation/returns language (Munchee lesson); concert-ticket analogy. (doc 03 §5; memo Q9) |
| "Are you a money transmitter / do you hold funds?" | No custody, no escrow, no float; a licensed processor (Stripe Connect) moves money; agent-of-the-seller only; no stablecoin payouts. US 50-state MTL route ($1–3M, 18–36 months, ESTIMATE) not needed while this holds. In Turkey a licensed PSP collects. (doc 03 §§2, 4, 5) |
| "What happens when the CFTC regulates compute?" | "We are in the docket" (if filed) — spot venues are not CFTC-licensed but Rule 180.1 applies, so surveillance, employee-trading bans and index lock-downs are adopted before needed; derivatives only with or as a DCM, never to retail, never leveraged, never from Turkey. (doc 11 Part 5; doc 03 §5) |
| "Isn't the grey market cheaper?" | Yes, 94–98% off — because the cost basis was zero (stolen/trial/chargeback). T&E is "more expensive than a relay by construction"; the delta is recourse, provenance and legal defensibility. (doc 08 §0, §9) |
| "How do you know what's delivered is the model claimed?" | Continuous identity fingerprinting with two independent methods, peer-relative benchmarks, a first-party control panel for false-positive rates, published appeals with raw evidence. (doc 08 §3) — Note: in the 2·1 assignment market the **provider** delivers, so substitution largely disappears (doc 20, grep). |
| "Why Turkey? Isn't that a regulatory risk?" | Turkey is "a beachhead and not a TAM"; spot only from Turkey; TR↔TR FX constraint handled by non-resident counterparty or not matching TR↔TR early; Delaware holdco at first institutional round. (doc 03 §§3–4) |
| "What if Stripe de-risks you?" | NDA conversation with Stripe risk in month one; named alternative (Adyen for Platforms; Trolley/Payoneer) tested by month six; CB6: halt rather than route around it. Residual risk M. (doc 08 §10–11) |
| "What if a provider cuts you off?" | T&E holds no credits or keys, so there is nothing to revoke from T&E; provider→buyer settlement; CB4 halts and notifies buyers within 4 hours. Residual M. (doc 08 TC2, CB4) |
| "Export controls?" | Restricted-party screening at onboarding and nightly (incl. BIS lists), delivery-region controls, end-use representations; separate counsel. (doc 03 §5; doc 08 §5) — specifics not yet defined. |
| "Who wins the index — Touchmark / Silicon Data?" | Doc 08 rates this residual **H**. Differentiator: transaction-and-telemetry anchoring, verified delivery joined to trades, IOSCO/Baltic governance, CFTC filing, two named anchors before v1. |

---

## 16. Conflicts, corrections and supersessions

**Supersessions from later documents (grep-level check):**
1. **Layer 2 timing and shape.** Doc 03/08 (26 Aug): Layer 2 GA **M19**, first seller lists at **M19**, Fund/guarantee timeline from M19 (Fund < $2M until ~M42; reserve $174,944 at M28, $4,232,277 at M48; provision $1.48M over 48 months). **06-v2 (7 Sep, rev. 14 Sep 2026)** splits Layer 2 into **2·1 assignment market from M2** (provider delivers, no guarantee, no levy; 2·1 revenue zero until M8; 8 slices by M12) and **2·2 standardised venue at M31** (D14; v2.0 had M25). The doc 08 guarantee/provisioning figures are therefore built on a superseded GA month. Later = 06-v2.
2. **Series A gate.** 06-v2: the base gate's venue line (≥$3M T12M notional, ≥28% fill) is "retired by D14"; replaced by ≥$10M trailing-12-month executed face value on the assignment market and ≥1 standing provider carve-out. YC M6 gate includes "CFTC letter filed and public".
3. **KYB / screening timing.** Doc 03 §11 puts screening live before the first seller at M19 and the Risk & Compliance lead at M13; doc 20 requires T2 seller KYB (≤5 business days, CF with a KYB vendor) for every assignment-market slice from M2. Screening/KYB is needed months earlier than doc 03/08 assume.
4. **Desk timing.** Doc 03 §7 Layer 1 "months 6–18" vs doc 03 §11 desk outreach from week 1 and first brokered trade W7–8; doc 19 W7–W8 (12–23 Oct): "CFTC letter filed 13 Oct … Pilot 2 both sides named, consent requested — CF. First print or a dated reason why not."
5. **Guarantee levy.** Doc 08: **40 bps of notional on both sides**; 06-v2: "net of the **80 bps** guarantee levy (06 correction A1, now applied)" on the 2·2 line. Probably the same thing (40 × 2 sides) but the basis is not stated; confirm before quoting.
6. **Naming.** Memo's "dit.ai" and paket-3's "dit-strategy" superseded by Exchange of AI / T&E (27 Aug 2026).
7. **Legal budget** $2.03M/48 months comes from doc 06/09 (via paket-3); 06-v2 supersedes doc 06 §§1, 4–7 "wherever they conflict" — whether the legal line moved is not visible in my files.

**Internal corrections the corpus already made (do not reintroduce):**
8. "Eighteen questions" → **23** (doc 11).
9. MiCA exemptions at **Art. 4(2)**, not 4(3) (doc 03/12) — **the memo still says Art. 4(3)**.
10. FinCEN four conditions attributed to **administrative rulings (FIN-2013-R002)**, not CFR text — **the memo still presents them as the regulation's requirements**.
11. CME date must carry "pending regulatory review" — **memo §0 item 3 and the CEA §1a(9) passage still state it bare** (doc 12 item D, outstanding).
12. "+12.50% substantial deviation" relay figure **struck** (no source).
13. Doc 08 §6 "The date is fixed" removed.
14. Guarantee cap: flat $250,000 → lesser of $250,000 or 15% of Fund.
15. SOC 2 timing corrected from M14–18 / M22–26 to Type I M9, report M16.
16. False-positive arithmetic re-run at ~420 tests/day (was 2,956/day).
17. Azure PTU refunds: earlier claim ("as Azure credit, never cash, capped at $50k", PTU-specific) "wrong twice"; corrected.
18. Baltic Exchange "outlived every exchange built on top of it" corrected — it was bought by SGX.
19. Y4 Layer 2 gross margin at 0% recovery: 71.3% → 59.4% ("5.6 points worse than an earlier draft").

**Unresolved conflicts between sources:**
20. **CFTC docket verification:** doc 11 (read in full from primary sources) vs doc 12 and app `facts.ts` (UNVERIFIED). Neither is clearly later; doc 12 governs by its own rule 2.
21. **Carmen Li quote:** VERIFIED in doc 12 §1/§3 but UNVERIFIED in doc 12 §2.1 table.
22. **Stripe NMLS #1280479 / 50-state scope:** memo "Confirmed" (Stripe licence page) vs doc 12 UNVERIFIED (check NMLS directly).
23. **FIN-2013-R002 date:** doc 03 says **28 Nov 2013**; memo cites **13 Nov 2013**.
24. ***Monex* case caption:** "CFTC v. Monex Credit Co." (memo) vs "CFTC v. Monex Deposit Co." (doc 12) vs "CFTC v. Monex" (doc 03); citation 931 F.3d 966 is consistent.
25. **Comment-letter length:** doc 03 §9 "Ten to fifteen pages"; doc 11 target 1,500–2,500 words (draft ~2,900); doc 14 "five-page review".
26. **Comment-letter timeline:** doc 03 §9 "Draft week 6, review week 7, file week 8" vs doc 03 §11 and doc 11 "draft W5, review W6, file 13 Oct (W7), W8 buffer".
27. **Post-incident report:** doc 08 written report within **10 business days**; doc 05 (via paket-3) "Public post-incident report within **7 days**".
28. **Probe cost:** doc 08 $2.134/route/day (budget ceiling) vs doc 12 $0.39–$1.04/endpoint/day (canonical cadence, ESTIMATE) — deliberate per doc 08, but decks must pick one and label it.
29. **SOC 2:** doc 08 Type I M9 vs doc 14 "No SOC 2" in the first eight weeks (name a start in month five if asked) — staged, not contradictory, but wording differs.
30. **Azure cliff wording drift:** Microsoft's text says reservations "become **non-exchangeable** except for one final exchange"; the app's `facts.ts` note paraphrases it as "non-**transferable**". Quote Microsoft verbatim.
31. **Anthropic share:** doc 03 §8 states "40% enterprise share and 54% of coding workloads" flat; doc 12 rates the 40/27/21 split UNVERIFIED (and in §2.4 SECONDARY — "re-verify").
32. **Price-floor thresholds:** R3 "60% below = stolen" vs the breaker biting at 55% below index (0.45 I) — deliberate margin, explained in doc 08 §2.4; decks should say "60%" in public commitments (doc 17) and not mix the two.

---

## 17. Open questions — what a deck needs that my sources do not answer

1. **Was the CFTC comment letter filed today (13 Oct 2026)?** No tracking number, permalink, final text, or counsel sign-off is recorded in my files. Until confirmed, no deck may say "we filed" — only "we are filing / intend to file by 20 October". Also unknown: whether the docket facts and CFTC quotes were re-verified (doc 12 item C).
2. **Did any brokered trade close in week 7** (the pre-filing check)? Affects the "no proprietary transaction dataset" sentence and any traction claim.
3. **Exact legal entity name, jurisdiction and whether the Delaware holdco exists**; the public business address.
4. **Which counsel were retained** (Turkish payments; US derivatives; second firm) and **which opinions exist** — Turkish payments perimeter, withholding (0% vs 20%), e-money fork in writing, New York money-transmission answer, Delaware escheatment model, export controls. None is recorded as obtained.
5. **Is the marketing-constraints policy signed**, and does the CI lint exist? (Week-1 items; status not in my files.)
6. **Stripe:** outcome of the risk-team AUP conversation; is an alternative PSP (Adyen/Trolley/Payoneer) tested?
7. **ETBİS registration** done? Claude Partner Network joined? Azure CSP indirect status?
8. **Did the CME Silicon Data futures actually list on 5 Oct 2026** (it was "pending regulatory review")? Any listed contract settling against a T&E print? (Rule 180.1 trigger.)
9. **Export-control programme specifics** — which rules (no citations in my files), screening vendor, delivery-region policy.
10. **KYB vendor** selected? T2 KYB is required for assignment-market slices from M2.
11. **Re-verification status of the blocklist** (H100 range, CISPA 45.83%, Microsoft/Meta/CoreWeave filings, Portkey $180M, Touchmark/DeWitt, Ornn vs Silicon Data divergence, WTI spec, Arbinet/RateXchange figures, ARIN statistics). Doc 12 says assign owners and dates before CFTC filing, YC application and seed deck — no owners/dates recorded.
12. **Team and governance names:** CF and Ç are referenced only by initials; who is CEO, who signs the letter; when HTS, CCO and the separate Index Administrator entity arrive under the 06-v2 timeline.
13. **Index administrator separation** — is a separate entity planned and when (doc 08 says IA from M25; 06-v2 timing may move it)?
14. **Insurance, EU GDPR representative, data residency regions** — not addressed in my files beyond "storage in your region" and DPA references.
15. **Whether investor decks may use "marketplace/exchange/market" vocabulary** — the ban list is framed for public copy in the first eight weeks; no rule for investor-only material.
16. **Turkish figures currency:** TRY 30M/80M equity, ETAHS thresholds and FX fines are subject to revaluation — current values not confirmed.
17. **TCMB notification requirement** for the commercial-agent / limited-network exemptions — explicitly unknown.
18. **Doc 06 legal & compliance line after 06-v2** — whether $2.03M / M2–3, M17–20, M25–27 still holds with the venue at M31.
