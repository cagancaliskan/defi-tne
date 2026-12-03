# Hafta 1 — hukuk ve marka paketi

**Hafta 1 · 31 Ağustos – 4 Eylül 2026** · Sahibi: **CF** · Maddeler: CF3 · CF4 · CF5 · CF6

Kaynak: `dit-strategy/` korpusu. Her şey birebir çıkarıldı — SQL, endpoint, scope, mail metni, counsel soruları, yasak kelime listesi. **Kaynak dökümanı açman gerekmiyor.**

**Uydurulmuş hiçbir şey yok.** Korpusun belirtmediği yerler `FLAG` ile işaretli — orada karar senin.

> **CF4 her şeyi kilitliyor.** O politika imzalanmadan CF2'nin 40 maili ve CF7'nin 15 desk maili gönderilemez. Yirmi dakika, iki imza, tarih.

Kim ne yapıyor: `atama.md`. Gün gün sıra: `week-1-checklist.md`.

---

**For CF. Extracted verbatim from `/root/dit/docs/`. Nothing below is invented.**

> **STANDING DISCLAIMER** (copied from `03-legal-and-regulatory-playbook.md`, header): *"Research, not legal advice. No lawyer has reviewed it. Parts rest on law that is genuinely unsettled or actively moving; those are flagged. Use it to arrive at counsel meetings prepared — not instead of the six opinions Section 10 says you must buy."*

**Source map:** CF3 → doc 03 §§10–11, doc 11 Part 4, doc 14 §2 W1, doc 09 §3, doc 06 §"Legal and compliance". CF4 → doc 07 §7.3, doc 17 §8.1–8.5 and §9, doc 10 §"anti-Howey", doc 14 W1 Ç5. CF5 → doc 14 W1 CF5, doc 05 §2.2.1 + §6, doc 03 §7 Layer 0 + §11 M3, doc 07 §7.4 obj. 6, doc 17 §8.3. CF6 → doc 11 Part 2.3 + Part 3 + Part 4, doc 14 W1 CF6 + W6, doc 15a Decision.

---

## 0. Hard rules to know before you talk to anyone

### 0.1 The ten prohibitions — `03-legal-and-regulatory-playbook.md` §2, "What you must never do", copied in full

| # | Rule | The consequence |
|---|---|---|
| 1 | **Never hold credits on T&E's ledger.** | Credits in your ledger with you controlling redemption is the *CFTC v. Monex* (931 F.3d 966, 9th Cir. 2019) fact pattern — no "actual delivery," so a retail trade becomes a futures contract that must trade on a DCM, and off-exchange futures are illegal under CEA §4(a). |
| 2 | **Never buy, sell, transfer, broker or hold API keys.** | OpenAI §3.3(g) and Mistral §2.2(h) — verbatim identical — bar transferring keys *"from, to, or with a third party,"* drafted symmetrically so one clause catches seller, buyer and intermediary at once, enforced by instant termination of your customer's production account. |
| 3 | **Never take custody of funds — no escrow, no float, no settlement account in your name.** | Federal MSB registration under 31 CFR 1010.100(ff) plus state MTLs (~$1–3M and 18–36 months for 50 states, **New York having no clean agent-of-payee exemption**), and in Turkey unlicensed provision of payment services is prohibited outright under Law 6493. |
| 4 | **Never offer leverage, margin, financing, BNPL, or a holdback past 28 days.** | CEA §2(c)(2)(D) treats leveraged, margined or financed commodity transactions with non-eligible-contract-participants *as if* they were futures requiring a DCM, and the only escape — actual delivery in 28 days — rests on guidance the CFTC **withdrew on 10 December 2025 with nothing replacing it**. |
| 5 | **Never tokenise.** | Law 6362 Art. 35/B (inserted by Law 7518) makes unauthorised crypto-asset trading, custody or transfer punishable under Art. 110/A by **3–5 years' imprisonment plus a 5,000–10,000-day judicial fine**, and MiCA Arts. 59–60 require CASP authorisation to run a trading platform regardless of any white-paper exemption. |
| 6 | **Never pay sellers in stablecoin or crypto.** | The FinCEN payment-processor exemption (31 CFR 1010.100(ff)(5)(ii)(B), as interpreted by FinCEN administrative rulings including FIN-2013-R002) requires clearance through a system admitting only BSA-regulated institutions — card and ACH qualify, stablecoin does not — so one product decision makes you a registered MSB with AML, SAR and recordkeeping duties. |
| 7 | **Never let marketing say prices will rise, that credits appreciate, or that anyone made a return.** | *In the Matter of Munchee Inc.* (settled SEC administrative order, Dec 2017) (Dec. 2017) turned an otherwise-consumptive instrument into a security substantially because of how it was marketed, and the mirror risk is Turkey's *yatırım sözleşmesi* limb, where unauthorised capital-markets activity carries 2–5 years plus a 5,000–10,000-day fine under Law 6362 Art. 109. |

Then, verbatim: **"Three more for the same wall. 8.** Never appear in the token payment chain — Anthropic: *"Customers may not pay for, resell, or intermediate Claude usage on their end users' behalf."* **9.** Never accept anonymous supply or buy inventory because it is cheap; grey-market discounts run 94–98%, and a seller with a real cost basis does not clear at six cents on the dollar — if a listing is **60% below the prevailing T&E index for the same (G,R,D)**, it is stolen. The baseline matters: measured against provider on-demand list the test is meaningless, because a legitimate 1–3 year prepaid commitment already clears at ~0.30 × list (doc 08 §2.4). **10.** Never run a pooled fund that takes other people's money to buy compute; that is a security and probably a 1940 Act investment company."

### 0.2 The four buckets — doc 03 §1, copied

| | |
|---|---|
| **Fatal** | Holding credits or funds on your ledger · tokenising · leverage/margin/financing · marketing credits as appreciating · brokering keys or accounts |
| **Manageable** | MASAK · ETBİS · KDV · DST · e-commerce tiers · EU (non-tokenised, no EU entity) · reseller licensing |
| **Needs a lawyer** | Turkish payments perimeter · Turkish withholding characterisation · US money transmission with a New York answer · Delaware escheatment model · the e-money fork · export controls · the CFTC letter |
| **You decide alone, free** | No tokens · no custody · no escrow · no leverage · no stablecoin payouts · the marketing policy · no-expiry/no-fee terms · agent-of-seller-only drafting |

Doc 03 closing line: *"Almost everything fatal here is a decision you can make alone, today, for free: no tokens, no custody, no escrow, no leverage, no stablecoin payouts, no key transfers, no marketing that promises appreciation, and a ledger that never holds a balance."*

### 0.3 What triggers a licence — doc 03 §4, the three gates

- **Payments / e-money (6493):** *"**Yes if you touch money — and it is the CBRT, not BDDK** (Law 7192, 2019)"* · Payment institution **TRY 30M** minimum equity; **EMI TRY 80M**, maintained not spent · Do this: *"Never touch the money. A licensed Turkish PSP collects; T&E contracts as a technical/marketplace service provider and invoices commission separately."*
- **MASAK (5549):** *"Not yet, by any route"* — triggered by ETAHS scale (>TRY 10bn net volume); a payments licence; or tokenising.
- **Crypto (7518):** *"**No — if you never use a chain**"* — *"DLT is a definitional gate… Stay off-chain. Bright line, not a balancing test."*
- **SPK (6362):** *"Not for spot; **yes** for forwards… Spot only from Turkey. Never offer forwards or futures from a Turkish entity."*

**The e-money fork, doc 03 §4, verbatim:** *"Regulation Art. 3(1)(i) defines electronic money as stored value accepted as a means of payment by persons other than the issuer. Credits redeemable only against T&E's own service are closed-loop and outside the regime; credits redeemable across many independent third-party sellers are very likely e-money, requiring an EMI licence with **TRY 80M** of maintained equity. A marketplace pitching 'one credit, many providers' walks straight into it. **Mitigation:** make the unit an entitlement to a *specific seller's* capacity — a transferable service contract — not general-purpose scrip… Hardest thing here to unwind later; resolve it before you write the ledger schema."*

And: *"the commercial-agent exclusions of Law 6493 Art. 12(2) (ticari temsilci) and PSD2 Art. 3(b) — **both fail if you act for both sides. Design once for all three: be the seller's agent only.**"*

### 0.4 What CF must never do — `14-yc-roadmap.md` §1, copied in full

> **CF must never:**
> - **Wait for product to start selling.** The ask is a read-only key and thirty days, deliverable on day one with nothing built. The product fulfils the promise; it does not justify making it. Every week CF waits for a demo is a week of pipeline missing in week 6.
> - Promise a feature. The only promise is: four numbers, in writing, in thirty days, free, read-only, revocable in one click.
> - Use any forbidden phrase from `07-go-to-market.md` §7.3, in any channel including WhatsApp: "lock in today's price," "your credits appreciate," "save 30–70%," "your auditor will require this." Three manufacture evidence in a securities analysis; the fourth gets corrected by a Big Four partner in the first meeting.
> - Negotiate price during the free assessment. There is no price yet. Pricing conversations start at the readout.
> - Book a meeting Ç must attend without three business days' notice.

### 0.5 The operational rule on inbound offers — doc 17 §8.5, verbatim

> **Log every inbound offer to sell credits, and decline in writing.** They will arrive; the site will attract them. A dated refusal log is a compliance artefact, a future dataset, and — if it ever matters — evidence. Never reply informally, never on WhatsApp, never "not right now."

### 0.6 Two "never cite" rules

- **TurnKey Jet** — doc 03 §5: *"**Do not cite TurnKey Jet as comfort.** The SEC's 3 April 2019 no-action position on prepaid air-charter tokens was expressly conditioned on transfers restricted to the issuer's own wallets, a **fixed $1 price throughout the programme**, repurchase only at a discount, and marketing emphasising functionality rather than value. **Free transferability at a floating price is the precise opposite of every one of those conditions.**"* Doc 10 adds: *"citing it demonstrates you have misread it."*
- **"An ad exchange, but for AI tokens"** — doc 07 §7.1: *"**Never say** 'an ad exchange, but for AI tokens.' It invites the one comparison this company cannot survive… Have the answer ready: 'That was the wrong analogy and we retired it. Here is what we found when we read the terms.'"*

### 0.7 Doc 12 §4 standing rules (bind everything you send counsel or file)

1. **A number without a source does not go in a filing.** Not softened, not hedged — out.
3. **Quotes are verbatim or they are paraphrases.** *"either character-for-character correct with a citation, or… rewritten as an unquoted paraphrase. There is no third option."*
5. **Re-verify anything dated.** *"Anything in this package with a date on it has a shelf life measured in weeks."*

---

# CF3 — Retain two counsel engagements

**Both this week.** `14-yc-roadmap.md` §2 W1, CF item 3, verbatim:

> **Retain counsel — two engagements, both this week.** (a) Turkish counsel on the payments/e-money perimeter under Law 6493 and MASAK, and on what entity signs a US regulatory filing. (b) A US derivatives firm, **defined scope, fixed fee**, for the comment-letter review. One question decides the US engagement: *"Can you turn a five-page review in five business days in the first week of October?"* If no, that firm is wrong however good. **Keep a named second firm warm.**

Doc 03 §10 opening instruction: **"Walk in with the questions written down. You are buying answers, not education."**

## What the corpus says about not economising

Three separate statements, all copied:

1. `03-legal-and-regulatory-playbook.md` §11, Week 1: *"Retain Turkish payments counsel and a US derivatives firm — **do not economise here.**"*
2. `09-operating-plan.md` §3, row "Legal — US regulatory": *"Outsource permanently. CEA §2(c)(2)(D), *Monex* actual delivery, Howey, the CFTC comment letter. The model carries $2.03M of legal and compliance over 48 months with named spikes at M2–3 (the letter), M17–20 (rulebook, KYB, 50-state MTL analysis) and M25–27 (benchmark administration, EU BMR). **The one place not to economise.**"*
3. `06-business-model-and-financials.md`, Legal and compliance line: *"**$2.03M** · $5k/mo → $56k/mo, with spikes for the CFTC letter (M2–3), venue rulebook + KYB + 50-state MTL analysis (M17–20), benchmark administration + EU BMR (M25–27). **The one place not to economise.**"*

Doc 03 closing paragraph: *"What you must buy from lawyers is narrow: the Turkish payments perimeter, the withholding characterisation, a New York answer, a Delaware escheatment model before the flip, the e-money fork in writing, and an export-controls programme. **Six engagements — plus three thousand dollars of derivatives counsel to review a letter that will still be public in twenty years.**"*

Doc 11 Part 4, the standing note under the timeline:

> **Counsel review is not optional and is not a formality.** This document is a signed, dated, permanent, public statement by the company inside a live federal proceeding on the company's own market. The cost of review is a rounding error against the cost of a sentence that later has to be explained.

---

## CF3(a) — Turkish counsel

**Scope, as the corpus states it.** Doc 14 W1: *"Turkish counsel on the payments/e-money perimeter under Law 6493 and MASAK, and on what entity signs a US regulatory filing."* Doc 09 §3, row "Legal — Turkish": *"Outsource, retained from M1. Law 6493 payments/e-money perimeter (CBRT, not BDDK), MASAK AML, Law 6563/7416 marketplace obligations, TRY denomination on TR↔TR contracts, KVK Art. 30 withholding."*

### The brief — paste this into the email

*(Questions 1–15 are `03-legal-and-regulatory-playbook.md` §10 "Turkish counsel", copied verbatim including its own numbering and sub-headings. Question 16 is the signing-entity question, added per doc 14 W1 CF item 6 — see CF6 below.)*

> **Payments and e-money (TCMB) — first, because it constrains product.**
>
> 1. Is our exact fund flow a payment service under Law 6493 if a licensed PSP collects and we invoice commission separately? Describe the flow you would consider safe.
> 2. Is the *ticari temsilci* exemption (Art. 12(2)) available to a two-sided marketplace? If we are agent for sellers only, does that suffice, and must the appointment be registered?
> 3. **What TCMB notification is required to rely on the commercial-agent or limited-network exemptions — which article, what threshold, by when?** (Our research could not retrieve this; assume nothing is self-executing.)
> 4. Under Regulation Art. 3(1)(i), is a credit redeemable across multiple independent sellers electronic money? Does defining the unit as an entitlement to a *specific seller's* capacity change the answer? **In writing.**
> 5. Confirm current minimum equity for a payment institution and an EMI.
>
> **Tax.**
>
> 6. Are payments to foreign GPU and model providers a purchase of a service (0% under KVK Art. 30) or *gayrimaddi hak* (20% on gross)? **Written opinion, plus contract language supporting the service characterisation.**
> 7. Does commission revenue from non-resident customers qualify for the *hizmet ihracı* VAT exemption (3065 Arts. 11/1-a, 12/2)?
> 8. As an agent, is KDV due on commission only, and what facts cause recharacterisation as principal?
>
> **FX.**
>
> 9. Which Decree No. 32 exception, if any, lets a compute contract between two Turkish residents be USD-denominated? Name it, in writing.
> 10. If the Delaware holdco is the contracting counterparty, does the resident-to-resident rule fall away entirely?
>
> **Corporate and capital markets.**
>
> 11. Turkish tax treatment of a founder share-for-share exchange into a Delaware holdco, and the timing that minimises it.
> 12. What transfer-pricing documentation must exist from day one for the cost-plus service agreement and the IP migration?
> 13. Confirm the scope of Law 6362 Art. 67 and *"teşkilatlanmış diğer pazar yerleri"* — any reading under which a non-financial matching venue falls inside?
> 14. Does the *yatırım sözleşmesi* limb reach a consumptive prepaid credit with a secondary market? Any SPK precedent?
> 15. Confirm ETBİS requirements and current ETAHS tier thresholds after revaluation.
>
> **Entity — and this one is time-critical.**
>
> 16. Which legal entity signs a United States federal regulatory filing (a public comment letter to the CFTC), given a Turkish operating company and no Delaware holdco yet? We need this answered in week 1 because the filing date is week 7.

**Question-by-question mapping to the items you asked about:**

| Your item | Where it sits |
|---|---|
| Payments / e-money perimeter under Law 6493 | Q1, Q2, Q4, Q5 |
| MASAK obligations | **Not a numbered §10 question.** Doc 14 W1 names MASAK in the engagement scope, and doc 09 §3 names "MASAK AML" in the Turkish scope. Doc 03 §4 states the position: *"Not yet, by any route"*, threshold = *"ETAHS scale (>TRY 10bn net volume); a payments licence; or tokenising"*, action = *"Build KYB and sanctions screening now anyway — your banking partners are obliged parties and will push their KYC onto you contractually, and you cannot retrofit KYB onto a live seller base."* **Flagged: the corpus gives no drafted MASAK question. Add one.** |
| ETBİS registration | Q15 |
| The e-money fork | Q4 (the one the corpus marks **"In writing."**) |
| The withholding opinion | Q6 (marked **"Written opinion, plus contract language supporting the service characterisation."**) Doc 03 §11 Weeks 5–7 also says: *"Commission the written Turkish withholding opinion."* |
| Anything else the corpus lists | Q3 (TCMB notification — corpus flags **"Our research could not retrieve this"**), Q7, Q8 (tax), Q9, Q10 (FX), Q11–Q14 (corporate/capital markets) |

**Two supporting facts to put in the email body if useful** (doc 03 §4, verbatim): *"Decree No. 32 Art. 4(g) and Communiqué 2008-32/34 Art. 8 require contracts between Turkish residents for goods and services to be denominated and paid in TRY, so **a single USD order book cannot lawfully clear a TR-resident-seller → TR-resident-buyer trade.**"* And: *"Note *ticari temsilci* is a defined Turkish Commercial Code concept; papering a US-style agent-of-payee clause into Turkish seller terms does not make you one."*

**Fee structure for Turkish counsel: NOT SPECIFIED in the corpus.** The only instruction is "retained from M1" (doc 09 §3) and "do not economise here" (doc 03 §11). There is no fixed-fee/defined-scope instruction on the Turkish side and no qualifying question.

---

## CF3(b) — US derivatives counsel

### Defined scope

- Doc 14 W1: *"A US derivatives firm, **defined scope, fixed fee**, for the comment-letter review."*
- Doc 11 Part 4 timeline, row "Now — 1 Sept": *"Engage US derivatives counsel for a **defined-scope review of this letter. Small scope, fixed fee.** Confirm they can turn a review in five business days in early October. — Owner: Founder"*
- Doc 03 §10 header: *"US counsel — split across payments, derivatives and export controls"* (three separate engagements; only derivatives is week 1).

### Fee structure the corpus recommends

- **"Small scope, fixed fee"** (doc 11 Part 4).
- **"defined scope, fixed fee"** (doc 14 W1).
- Cost anchors: *"costs a few thousand dollars of review"* (doc 03 §9); *"The only costs are drafting time and a few thousand dollars of counsel review"* (doc 11 Part 1); *"three thousand dollars of derivatives counsel to review a letter that will still be public in twenty years"* (doc 03 closing).

### The single qualifying question — and why a firm that fails it is the wrong firm

Doc 14 §2 W1, verbatim:

> One question decides the US engagement: ***"Can you turn a five-page review in five business days in the first week of October?"*** **If no, that firm is wrong however good. Keep a named second firm warm.**

Turkish working version, `week-1-checklist.md` item 9:

> ABD tarafında tek eleyici soru: *"Ekim'in ilk haftasında beş iş gününde beş sayfalık review dönebilir misiniz?"* **Hayır diyen firma yanlış firma, ne kadar iyi olursa olsun.**

Why — doc 11 Part 4, the closing dependency note, verbatim:

> **One dependency to start now:** counsel engagement. Everything else can compress; **a lawyer who cannot schedule the review cannot be conjured in October.** `03` §10 already lists this as US derivatives counsel question 9 — fold the comment-letter review into that engagement rather than opening a second one.

And doc 14 W1 failure signal, verbatim: *"**no US firm will commit to an early-October turnaround.** Solve it this week or the week-7 filing is already at risk."*

Confirmation required in writing — doc 14 §8 W1 checklist: *"US derivatives counsel engaged, Oct turnaround confirmed in writing — CF"* and *"Second US firm identified and kept warm — CF"*.

### The engagement-letter question (doc 03 §11, Week 1)

Put this **in the engagement letter itself**, verbatim:

> Put one question to US derivatives counsel in the engagement letter: ***"what must be true before we can offer a cash-settled contract, and when must the Delaware entity exist?"*** — the answer sets the flip date and the Layer 2 launch date together, and **it is worthless if it arrives in month 6.**

### The three specific questions to send with the letter — doc 11 Part 4, W6 · Mon 5 Oct

Verbatim: *"**Send to counsel.** Ask three specific questions, not 'please review':"*

> 1. Does anything in this letter describe activity that would require registration, or prejudice our position under CEA §2(c)(2)(D) or the forward exclusion?
> 2. Does anything overstate our operational status or our data?
> 3. Does anything create defamation or unfair-competition exposure as to a named or identifiable third party?

Attached instruction, same row-set (W6 · 7–9 Oct): *"Counsel comments returned. Resolve. **Do not accept edits that convert the letter into a petition — if counsel proposes an ask, decline and explain Part 2.1.**"*

### Doc 03 §10's US counsel questions — present, copied in full

**Derivatives (the week-1 engagement):**

> 5. Does provider-delivers-to-buyer-under-buyer's-own-agreement constitute actual delivery under *Monex* for §2(c)(2)(D)? What facts would you change?
> 6. Given the 10 December 2025 withdrawal, how should we document delivery so the record supports us if asked in three years?
> 7. At what point does a bilateral physically-settled capacity contract lose the §1a(27) / §1a(47)(B)(ii) forward exclusion, and what conduct on our venue erodes it for everyone?
> 8. What trade-surveillance and employee-trading controls should we adopt voluntarily against Rule 180.1?
> 9. **Review and finalise the comment letter before 20 October 2026.**

**→ The comment-letter review folds into US derivatives counsel question 9.** Doc 11 Part 4 says so explicitly: *"`03` §10 already lists this as US derivatives counsel question 9 — **fold the comment-letter review into that engagement rather than opening a second one.**"*

**Securities (same firm can take these; doc 03 lists them under US counsel):**

> 10. Review the marketing-constraints policy — what language would you add or prohibit?
> 11. Confirm that a commission-taking venue with no market-making, buybacks, yield or price support creates no investment contract on these facts.

**Payments (separate engagement — doc 03 §11 puts the opinion at Months 4–6, not week 1):**

> 1. On our exact flow, with Stripe Connect as the licensed party and agent-of-payee language in seller terms, are we a money transmitter in any state? **Give a separate specific answer for New York.**
> 2. Does the FinCEN payment-processor exemption apply as designed, and which of the four conditions **from the administrative rulings (FIN-2013-R002 and its successors)** is closest to failing? Confirm the current ruling line — the conditions are interpretive, not statutory text, and they can move without the CFR moving.
> 3. Current CSBS state-by-state agent-of-payee list, and which MTMA states changed position in the last 12 months.
> 4. If we later need escrow economics, what licensed-partner structure keeps us outside custody?

**Unclaimed property (doc 03 §11: Months 6–9, before the reincorporation):**

> 12. Model Delaware exposure under three scenarios — no stored balance; a stored balance with complete address capture; a stored balance with 20% missing addresses — **before the reincorporation.**
> 13. Is a prepaid compute credit a "credit balance in the ordinary course of business" or "stored value," and what drafting moves the answer?

**Export controls — separate engagement** (doc 03 §11: Month 3; doc 03 §1 ranks it *"Own workstream, own counsel"* and *"ranked above most of this document on downside severity"*):

> 14. Which advanced-computing controls reach remote access by restricted parties, and what screening, geographic controls and end-use representations do we need at onboarding?
> 15. What is our exposure if a screened buyer later becomes restricted, or resells access downstream?

---

# CF4 — The marketing-constraints policy

## The instruction, verbatim

`14-yc-roadmap.md` §2 W1, CF item 4:

> **Write and sign the marketing-constraints policy.** One page, both signatures, dated, binding on every channel including private messages. **Text is in `07-go-to-market.md` §7.3; do not improve it.**

`week-1-checklist.md` item 13 (Turkish, same instruction): *"Pazarlama-kısıtları politikasını imzala. Metin `07-go-to-market.md` §7.3'te. **İyileştirme.** Bir sayfa, iki imza, tarih. Özel mesajlar dahil her kanalda bağlayıcı. **Tek bir mail çıkmadan önce.**"* — 20 minutes; done = signed PDF, a copy with each of you.

Timing, doc 07 §11 W1: *"**Write and sign the marketing-constraints policy (§7.3) — before a single outreach message leaves the building.**"* Doc 01 §"Week 1": *"One page. Binding. **Before a single outreach message leaves the building** — week 1 sends 55 emails, and a policy written in week 3 polices none of them."*

Who signs: doc 14 checklist — *"Marketing-constraints policy signed and dated by both — CF + Ç"*. Doc 03 §5 and doc 09 §8 say *"signed by whoever runs growth"*. Doc 09 §8 principle 5 adds: *"one page, binding, signed by whoever runs growth, and **audited monthly.**"* Doc 09 §5 puts the audit in the Monthly Risk & Compliance review: *"**marketing-copy audit against the constraints policy**"*.

---

## 4.1 `07-go-to-market.md` §7.3 — "The words nobody at T&E ever uses" — COMPLETE TEXT

**Header line, verbatim:** *"Forbidden in every channel, including a WhatsApp message to a friendly customer."*

| Never | Say instead |
|---|---|
| "Lock in today's price" | "Contract a specified capability grade for a specified delivery window" |
| "Your credits appreciate" | "Capacity you already paid for either gets used or expires" |
| "Returns," "yield," "ROI on your credits," "traders on T&E made X%" | "Value recovered against a documented counterfactual" |
| "Investment," "asset class," "portfolio," "position value" | "Commitment," "contracted capacity," "exposure" |
| "We buy / resell credits" | "We measure, restructure and reallocate commitments; where capacity clears, the provider delivers to the buyer under the buyer's own agreement" |
| "Save 30–70%" or any savings percentage | Nothing. Show the customer's own number, from their own data, with the method attached. |
| **"We'll quote you a price" / "our price is X"** — on any RFQ, ever | **"We will put your RFQ to the panel and route the quotes back."** T&E is a **broker and never a dealer**: it solicits quotes and never quotes as principal. Quoting puts inventory on the balance sheet, damages the "efforts of others" defence, and creates the venue/benchmark conflict of Tension 5. Solicit, route, never make. |
| **"Your auditor will require this"** — or any claim that an accounting standard compels the customer to buy a number from us | **"When your committed rate goes above market this becomes a provision question, and you will need a defensible number. There is no market price today. We publish one."** US GAAP has no general onerous-contract model, IFRS 37.66 requires an *assessment* rather than a *measurement*, IAS 37.68 caps any provision at the termination fee, and no public company has ever taken such a charge on AI capacity. A Big Four technical partner corrects the first version in the first meeting. |

**The "Why" paragraph — doc 07 §7.3 instructs that this is read aloud. Verbatim:**

> **Why — read this to whoever runs growth, once, before the first campaign.** There is a four-part US test for whether something is a security. Three parts are satisfied by almost any commercial arrangement. The fourth is whether the buyer's profit comes from *our* efforts. If prices move because GPUs get scarce and models get released, that is the market and we are fine. **The moment our marketing says a buyer will make money because of something T&E does, we have written the government's case for them, in our words, on our website.** That is how the SEC won *Munchee*: the structure was arguably fine and the copy convicted them.
>
> Two more, on different grounds. **"We resell credits"** is not a securities problem but a terms-of-service problem — seven providers wrote a clause voiding transfer, OpenAI's catches seller, buyer *and* intermediary in one sentence, and in March 2026 OpenRouter's reseller purge "practically killed hundred of services in a day." And **any savings percentage** is a claim you will be asked to substantiate in a procurement review, by a customer whose own data will contradict it. **The policy is one page, binding, and signed before the first campaign ships.** It is worth more than any structural change the company can make.

**The one permitted urgency argument — doc 07 §7.3's own carve-out, verbatim:**

> Everything in §7.3 exists to stop the team manufacturing urgency out of price movements. That constraint is not a ban on urgency; it is a ban on *price-timing* urgency. There is one urgency argument in this business that is a **fact about a counterparty's own contract terms**… Microsoft's exchange-and-refund policy: *"Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date."*
>
> **Why this is a legitimate call-now argument and "get ahead of the price increase" is not.** It is a term in a contract the customer already signed, published by the counterparty, verifiable in a minute, and it expires whether or not the customer buys anything from us. It contains no forecast, no claim about the direction of prices, and nothing that could be read as an investment inducement. It survives §7.3 intact.
>
> The sentence is: *"If you're holding an Azure reservation bought before February, you have one exchange left. Do you know what you'd spend it on? We can tell you in thirty days, read-only, for free — and that is worth more before you spend it than after."*
>
> Do **not** extend the argument to instruments it does not apply to: Vertex GSU scope changes, OpenAI Guaranteed Capacity portability and internal reallocation carry no such cliff, and stretching one counterparty's dated policy across the whole category is exactly the kind of overreach §7.3 is written to prevent.

---

## 4.2 The additional distribution-specific bans — `17-distribution-and-audience.md` §8.1

**⚠ Location flag:** you asked for "doc 17 §9 (the 'Never / Because' table)". The **Never / Because** table is at **§8.1, "The words that must never appear in any public copy."** Doc 17 **§9** is a different table, "What not to do" (**Don't / Why not, specifically**). Both are copied below.

**Header line, verbatim:** *"`07-go-to-market.md` §7.3 is binding and is not repeated here. These are the **additional** distribution-specific bans, and they belong in the CI lint denylist alongside the existing strings."*

### §8.1 — Never / Because, every row

| Never | Because |
|---|---|
| **"credits"** as something T&E touches — buys, sells, brokers, moves, holds, resells, transfers | It is the grey market's noun. T&E measures **commitments** and **contracted capacity** |
| **"marketplace," "exchange," "secondary market," "second-hand," "resale," "surplus," "excess capacity"** — in any public copy in these eight weeks | Every one appears on the relay sites. The venue is 12–30 months away; naming it now buys the association and none of the benefit |
| **Carve-out, and it is the only one:** the platform name **Exchange of AI**, the entity name **T&E (Token and Exchange)**, and the domains `exchangeof.ai` / `exchangeofai.com` are exempt from the "exchange" ban wherever they appear **as an identifier**: letterhead, signature block, email addresses, the site, the product, the report cover, the docket filing, the entity name in any contract | The lint runs on prose, not on the company's own identity — without the carve-out the week-1 letterhead fails its own denylist. **The exemption is exact and it is now the most-tested rule in this table: "Exchange of AI" is a proper noun, never a description.** Permitted: *"Exchange of AI measures your committed capacity."* Forbidden: *"our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity."* **The CI lint therefore allows the exact string `Exchange of AI` and still rejects `exchange` as a common noun** — a capitalised proper noun is a different token from a lowercase one, and the rule is enforceable precisely because of that |
| **"cheap," "discount," "% off," "wholesale," "bulk," "arbitrage," "spread capture," "savings"** | Price-led language is the relay register. Show the customer's own number instead |
| **"unused API credits," "expiring credits," "startup credits"** as inventory | The exact phrases the broker sites optimise for. Do not use them, do not rank for them, do not accept inbound from them |
| **"guaranteed," "risk-free," "instant," "no KYC," "anonymous"** | Trust vocabulary used by parties who have none |
| Everything already in `07-go-to-market.md` §7.3 — "lock in today's price," "your credits appreciate," "returns," "yield," "save 30–70%," "your auditor will require this," "traders on T&E made X%" | Three manufacture Howey evidence in the company's own words; the fourth is corrected by a Big Four partner in the first meeting |

### The carve-out — its exact scope, restated

Two independent statements of the same rule. Doc 17 §8.1 (above): exempt **"wherever they appear as an identifier: letterhead, signature block, email addresses, the site, the product, the report cover, the docket filing, the entity name in any contract."**

`15a-naming.md`, "The rule that has to hold, and it is not optional", verbatim:

> **"Exchange of AI" is a proper noun and never a description.** The name is permitted; the common noun is not. Say *"Exchange of AI"*; never *"our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity."* `17-distribution-and-audience.md` §9 already draws this line for the domain — it now governs the platform name, and the risk of slippage is **higher** than before, because the word is now the thing people say every day rather than a string in a URL.

- **Permitted:** *"Exchange of AI measures your committed capacity."*
- **Forbidden:** *"our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity."*
- **Lint behaviour:** allows the exact string `Exchange of AI`; still rejects `exchange` as a common noun.

### §9 — "What not to do" (Don't / Why not, specifically), every row

Header, verbatim: *"Every item below is defensible somewhere. All are wrong for this company, at this stage, and each will be proposed on a Wednesday by whichever founder is avoiding something harder."*

| Don't | Why not, specifically |
|---|---|
| **Paid ads of any kind** | Zero budget, and the keywords available are the grey market's keywords. Buying them buys the association |
| **Product Hunt** | Wrong audience entirely (consumer and prosumer software), a one-day spike with no residue, and a "launch" framing this company must not have. `14-yc-roadmap.md` §4 already forbids it |
| **A "Show HN" launch post** | Announces a product to people who cannot buy it, and invites the *"isn't this against the terms?"* thread as the permanent top comment. The one HN attempt is a data finding, not a launch |
| **Growth hacking, cold DM automation, LinkedIn connection bots** | It is the relay playbook, it is visible to the recipient, and one automated message to a bank's Head of Platform closes that account permanently |
| **Buying lists or scraping contacts at scale** | KVKK and GDPR exposure for a company whose entire pitch is careful data handling. The 120-name list is built by hand for a reason |
| **Conference booths and sponsorships** | Four to five figures, plus days of the only two people who can build or sell. There is no booth in the world worth 200 outbound emails this quarter |
| **Starting a Discord or community** | Communities need daily attention forever. Join the FinOps Foundation's; do not compete with it |
| **A weekly newsletter** | A cadence obligation you will break in Week 5, in public |
| **Publishing the internal documents** | A ~177,000-word strategy corpus from a pre-product team reads as writing instead of shipping, and it hands a competitor the entire roadmap |
| **"Building in public" with metrics** | Publishing MRR, partner counts and pipeline from a two-person company invites exactly the scrutiny you cannot yet survive, and it is informal-register content that erodes the institutional voice |
| **Naming or arguing with Touchmark, Silicon Data or Ornn in public** | Never name a competitor first (`14-yc-roadmap.md` §6, R8). Answer factual corrections once, in the same analytic register; never answer characterisations |
| **Publishing an index, a price, or anything called a benchmark** | Nine prints from a two-person company is an assessment pretending to be a benchmark, and the governance retrofit reads as remediation |
| **Any savings percentage, anywhere, ever** | You will be asked to substantiate it in a procurement review, by a customer whose own data will contradict it |
| **Hiring anyone for marketing — agency, freelancer, intern** | No budget, and the first hire before product-market fit is a management job neither founder has time for |
| **A logo, a design system, an illustration budget, custom type** | One page, white background, system font. Week 3 spent on CSS is the documented way a technical founder loses a batch cycle |

---

## 4.3 The four replacement sentences — doc 17 §8.2, "used verbatim, everywhere"

- *"We read your own billing data, read-only, and tell you what you committed to and what expires."*
- *"No credits move. No keys move. We never hold your money and we are never in the payment chain."*
- *"Where capacity does clear, the provider delivers to the buyer under the buyer's own agreement."*
- *"We measure, we publish the method, and we name what we cannot measure."*

## 4.4 Three public commitments worth making in writing — doc 17 §8.4

> 1. **"We do not buy, sell, broker or hold provider credits or API keys, and we never will under this business model."** One line on the site, permanently. It answers the first question every buyer has.
> 2. **"We refuse inventory we cannot trace."** Publish the refusal rule now, years before the venue: KYB on every seller, provenance attestation on every listing, no anonymous supply ever, and a listing more than 60% below the prevailing reference for the same grade, region and data class presumed stolen. **State the baseline every time** — "60% off list" is not a signal at all, because legitimate prepaid acquisition already sits near 0.30× on-demand list.
> 3. **Publish the grey market's own numbers, in public, with sources.** … **The company that publishes the fraud data is not the company you suspect of being part of it.**

## 4.5 The CI lint denylist (Ç's item, but it is the policy's enforcement)

`14-yc-roadmap.md` §2 W1, Ç item 5, verbatim: *"**The marketing-constraints lint rule in CI.** String denylist over every user-facing surface: `lock in`, `appreciate`, `returns`, `yield`, `investment`, `guaranteed savings`, `save 30`, `auditor will require`. Build fails on match. Two hours, and the cheapest legal artefact the company will own."*

Doc 17 §8.1 adds that its own bans *"belong in the CI lint denylist alongside the existing strings."*

## 4.6 Two extra constraints the corpus states elsewhere (add if you want the policy to be complete)

- Doc 10 §"The anti-Howey marketing constraints": *"**No implication that T&E makes the price go up.** We do not make markets, take principal positions, run buybacks, or offer yield. Say so proactively; it is the defence."* And: *"Describing a hedge as a *risk-management* tool is fine; describing it as a *return* is not."* And: *"Recovered-value case studies are fine when they describe a *service outcome* against a countersigned baseline — never when they read as investment performance."*
- Doc 04 §"Disclosure obligation" / doc 08: **the guarantee may never be marketed as uncapped.** *"may not market the guarantee as uncapped, unlimited, or 'full' cover in any channel. The marketing-constraints policy names this explicitly."* (Layer 2 item, M19+, but the corpus says it belongs in this policy.)
- Doc 08 §"We refuse cheap inventory": *"**Never run a price-led campaign.**… **The competitive claim is a risk claim, never a price claim** — put that in the one-page binding marketing-constraints policy."*

---

# CF5 — The standard legal pack

**The instruction, verbatim.** `14-yc-roadmap.md` §2 W1, CF item 5:

> Draft the standard pack: mutual NDA, read-only credential request naming the exact scope per provider, one-page DPA, sub-processor list. **Ready before the first bank conversation, not after it.**

Checklist line: *"NDA, credential request, DPA, sub-processor list drafted — CF"*.

## 5.0 "Before, not after" — every statement the corpus makes

- Doc 14 W1: *"**Ready before the first bank conversation, not after it.**"*
- Doc 14 W4, CF item 5: *"Security pack final — DPA, sub-processor list, questionnaire responses — **before** the first bank meeting, not in response to it."*
- Doc 07 §7.4 objection 6: *"Then over-deliver on paperwork: DPA, sub-processor list and security questionnaire ready **before** the first bank meeting."*
- Doc 17 §8.3, proof-point row: *"**DPA, named sub-processor list and security pack, offered before they are asked for** · Day one with every partner · A relay is an undisclosed sub-processor and cannot produce an Article 28 DPA at all."*
- Doc 14 §6 risk R6 (*"A security review kills the integration"*): *"Expected at banks and telcos, which is why they never count toward the three. **Send the DPA, sub-processor list, scope evidence and revoke demonstration on day one rather than on request.** If it stalls, take the billing export under NDA and stop pushing."*
- Doc 07 §11 W9: *"10 conversations, wave 3 — **arrive with** the DPA, sub-processor list and security questionnaire pre-built."*
- Doc 14 §4 (what not to do): *"**No SOC 2.** Three to six months and five figures for a certificate no partner has demanded. Answer the questionnaire, ship the DPA and sub-processor list, publish the read-only scope and one-click revoke. Name a start date in month five if a bank asks."*

---

## 5.1 Mutual NDA

**What the corpus says it must be / do:**

- **Mutual**, and **offered, not required**: doc 07 §2.3 — *"thirty days of read-only access, one written report with the four numbers, no obligation, no exclusivity, **mutual NDA if they want one.** The ask is a read-only key, not a budget."*
- In the outreach email itself (doc 14 §5): *"Free. Read-only, scoped, revocable in one click. No obligation. **Mutual NDA if you want one.**"*
- Position in the conversion path (doc 14 §5): Day **8–12** — *"NDA + credential handover"*, test to pass: *"**Credentials, not a meeting about credentials.**"*
- Sequenced in the pricing table (doc 07 §6): Stage 0 = *"Mutual NDA, read-only credentials, one 45-minute data-source call"*.
- **It counts for nothing on its own** (doc 14 §0, Fact 1): *"**A signed NDA with no credentials is zero.**"* And §5: *"a partner counts only when **data is flowing.** Not replied, not enthusiastic, **not NDA signed.**"*
- Also used as the fallback instrument when a security review stalls: *"take the billing export under NDA and stop pushing"* (doc 14 R6), and *"One-shot billing exports from companies that will never buy — one CSV under NDA, 45 minutes"* (doc 17 §3.3).
- The NDA also runs the other way — doc 03 §7 Layer 3 warns: *"negotiated enterprise rates are typically confidential under the customer's Order Form, so a derived series can **breach your customer's NDA and transitively yours**."*

**⚠ FLAG — the corpus does NOT specify the NDA's clause list.** There is no term length, no definition of Confidential Information, no carve-outs, no residuals clause, no governing law, no survival period anywhere in the corpus. Only "mutual", "on request", and its position in the sequence. This is the thinnest of the four documents and counsel or a template must supply the body.

---

## 5.2 Read-only credential request, naming the exact scope per provider

**The governing design rule** — `05-prd.md` §2.2, verbatim:

> Design rule for every connector: **read-only, least-privilege, scope-verified at connect time, and rejected if it carries write capability.** If a customer hands us a credential that can spend money or mutate resources, we refuse it at the UI and tell them exactly which narrower role to create. **This is a product feature, not friction** — it is the answer to Persona C's last question.

**The architectural rule** — `03-legal-and-regulatory-playbook.md` §7, Layer 0, verbatim:

> **No key leaves the customer's tenancy** — use provider-native delegated access, never shared secrets: **AWS cross-account IAM role scoped read-only to Cost Explorer and CUR; Azure billing-reader or Lighthouse delegation on the customer's EA/MCA; GCP billing-account viewer via a service account inside the customer's own project.** **You are reading a bill, not holding a key.** … **No credits touched, no money held, no provider permission required, nothing transferred.** … Read published billing APIs; **do not scrape consoles.**

### The exact scopes, per provider — `05-prd.md` §2.2.1 connector matrix, "Auth" and "Scope (exact)" columns, copied

| Source | Auth | **Scope (exact)** |
|---|---|---|
| **OpenAI** | Admin API key, org-scoped | `api.usage.read`, `api.costs.read` **only** |
| **Anthropic** | Admin API key (`sk-ant-admin-…`) | Usage & Cost Admin endpoints, **read-only** |
| **Google Cloud Billing + Vertex** | Service account, **workload identity federation preferred** | `roles/billing.viewer` + BigQuery `dataViewer` on the **detailed billing export dataset** |
| **AWS Cost & Usage Report + Bedrock** | **Cross-account IAM role with `ExternalId`, no user keys** | `s3:GetObject`/`ListBucket` on the CUR bucket + `ce:GetCostAndUsage` |
| **Azure Cost Management + Foundry/PTU** | Entra ID app registration, client credentials or federated | `Cost Management Reader` at billing-account or MCA-billing-profile scope, **plus `Reader` on the Foundry resource** |
| **LiteLLM** | Import: DB read replica or `/spend/logs` export | **Read-only DB user or read-scoped virtual key** |
| **OpenRouter** | Provisioning/activity export | **Read-only key** |
| **Portkey** | Analytics/logs export | **Read-only** |
| **Helicone** | Export (product in maintenance mode) | **Read-only** |
| **Generic CSV/Parquet drop** | Signed upload URL | — (*"The escape hatch. Every enterprise has a spreadsheet; ingest it rather than losing the deal."*) |
| **Commitment terms** | **Human-entered, document-attached** | — (UI form + PDF upload; *"There is no API for any commitment's terms at any provider."*) |

**The same scopes restated as a security posture** — `05-prd.md` §6 "Scoping", verbatim:

> **Scoping.** Least privilege per connector, verified at connect time by calling a probe endpoint and asserting the returned scope set. **AWS:** cross-account role with `ExternalId`, `s3:GetObject`/`ListBucket` on the CUR prefix plus `ce:GetCostAndUsage`, **and nothing else**. **GCP:** workload identity federation preferred over a downloaded key, `roles/billing.viewer` + BigQuery Data Viewer on the export dataset only. **Azure:** `Cost Management Reader` at billing scope, `Reader` on the Foundry resource. **OpenAI/Anthropic:** Admin API keys with usage/cost read scopes. **We never accept a request-path inference key.** If the customer pastes one, we detect the prefix, refuse, and delete it without storing.

**The hard gate in the schema** (doc 05, `provider_account` table): `CONSTRAINT read_only_scopes CHECK (NOT (granted_scopes && ARRAY['write','admin','billing.write','iam.write','*']))`

**Two facts to put in the request so the customer isn't surprised:**
- **GCP has no backfill.** Doc 05: *"Detailed export must be **enabled by the customer** and is **not backfilled** — data starts the day it is turned on."* Doc 09 runbook (a): *"Flag on the call — never in a footnote — if GCP detailed billing export was never enabled."*
- **Order Form is a separate ask.** Doc 14 §5 "Get": *"the Order Form (**rates may be redacted, the amount and end date may not**)"*.

**What the customer gets in return** — doc 14 §5, "Give", verbatim: *"the four numbers in writing with method and confidence bands · a dated expiry calendar, one row per tranche · effective realised price normalised across providers · three named recovery routes, no fee attached · a 60-minute readout · **least-privilege scoped credentials with an audit log and one-click revoke** · **a DPA and named sub-processor list.**"*

**The sentence that sells it** — doc 07 §7.4 objection 6, verbatim: *"Read-only, scoped credentials, revocable in one click, no write access anywhere. We hold no funds and no keys. DPA, named sub-processors, storage in your region. If we disappear you export everything and you've lost a monthly fee."*

---

## 5.3 One-page DPA

**The requirement** — `03-legal-and-regulatory-playbook.md` §7, Layer 0, verbatim:

> What you *do* need: a **GDPR Art. 28 / KVKK DPA with each customer**, plus **an express licence to use anonymised aggregated telemetry for index construction** — required at Layer 3 and **nearly impossible to obtain retrospectively**.

**Restated as a dated obligation** — doc 03 §11, Month 3: *"**GDPR Art. 28 / KVKK DPAs with every Register customer, including the aggregated-telemetry licence needed at Layer 3.**"*

**Why the telemetry licence is load-bearing** — doc 03 §7 Layer 3: *"negotiated enterprise rates are typically confidential under the customer's Order Form, so a derived series can breach your customer's NDA and transitively yours — mitigate with **an express licence in the Register agreement**, aggregation thresholds (**no cell with fewer than N independent contributors, no contributor above X% of a cell**), and **published bands rather than individual prints**."*

**The one hard number the corpus puts inside the DPA** — `08-trust-fraud-and-risk-playbook.md` §"incident" table: *"Customer notice | **24 hours** from declaration — **write 24 into your own DPA, because you will be held to whatever you signed**."* Adjacent statutory clocks in the same table: *"KVKK (Turkey) | **72 hours** to the Kurum; data subjects in the shortest reasonable time."*

**Supporting incident commitments you can honour** — `05-prd.md` §6: *"Sev-1 = any suspected credential exposure… Within 1h: revoke all DEKs for affected tenants, disable connector runs, page the founder. Within 4h: scope determined from the hash-chained audit log. **Within 24h: notify every affected tenant with the exact `provider_account` rows, the exact scopes granted, and provider-specific rotation instructions** — we cannot rotate their keys for them, so the runbook is written from their side. **Public post-incident report within 7 days.** GDPR Art. 33 assessment runs in parallel; **a DPA with sub-processor list is standard on every enterprise contract, because Persona C's counsel will ask.**"*

**Also written permission, separately from the DPA** — doc 14 §8, W8 checklist: *"Written permission from each partner (**aggregate use + reference call**) — CF"*. Doc 14 §5 "Get": *"written permission to use the numbers anonymously in aggregate."*

**⚠ FLAG — the corpus does NOT enumerate Art. 28(3) clauses.** It names the standard (GDPR Art. 28 / KVKK), the two must-haves (the processing terms + the express anonymised-aggregate telemetry licence), the 24-hour notice, and "one page". It does **not** list documented-instructions, confidentiality, security measures, sub-processor authorisation, data-subject assistance, deletion/return, audit rights, or SCC/transfer mechanics as a clause set. Doc 04 §"Data class" does reference *"Art. 28 DPA + SCCs where applicable; audit rights"* — but as a Layer 2 **product grade** (D3), not as the Layer 0 customer DPA.

---

## 5.4 Sub-processor list

**What the corpus requires:** a **named** list, offered proactively.

- Doc 17 §8.3: *"**DPA, named sub-processor list and security pack, offered before they are asked for.**"* Why a relay can't copy it: *"A relay is an undisclosed sub-processor and cannot produce an Article 28 DPA at all."*
- Doc 07 §7.4 obj. 6: *"DPA, **named sub-processors**, storage in your region."*
- Doc 08 §1: what the buyer is actually buying is *"**legal defensibility** (a DPA, a data class, a **named sub-processor**, a record that survives audit)."*
- Doc 01 §"Grey relays": *"Cannot offer recourse, provenance, or a DPA."*
- Doc 05 §6: *"a DPA with sub-processor list is standard on every enterprise contract, because Persona C's counsel will ask."*

**⚠ FLAG — the corpus contains no drafted sub-processor list.** No document names entities *as sub-processors*. The stack that would populate it is in `16-technical-execution-plan.md`: **PostgreSQL 17 on Neon** (*"If a partner's procurement demands a named region and a hyperscaler DPA, move to RDS — it is a connection string"*), **Fly.io** (*"one web machine, one cron machine, same image"*), and **Sentry** (*"`send_default_pii=False`, `before_send` scrubber"*). Assemble the list from that; the corpus does not do it for you.

## 5.5 Adjacent month-one documents the corpus puts on the same shelf

Not part of CF5 as scoped, but `09-operating-plan.md` §1.1 says these are **M1** and *"almost free now and expensive later"* — four one-pagers, GOV1–GOV4: **index entity separation plan**, **oversight committee charter**, **information-barrier policy**, **employee-trading prohibition**. Doc 09: *"These sit alongside the marketing-constraints policy… as the four one-page documents that a month-one company can write and a month-thirty company cannot write cheaply."* Also week 2, doc 03 §11: **the desk legal pack** — refusal policy, advisory-mandate template, per-transaction provider-consent instrument, brokerage terms.

---

# CF6 — The signing-entity question

## 6.1 The instruction — `14-yc-roadmap.md` §2 W1, CF item 6, verbatim

> Put the CFTC letter's signing-entity question to Turkish counsel on Monday. **It is a week-1 question because it has a week-7 deadline.**

`week-1-checklist.md` item 14 (Monday 31 August, first three hours), verbatim: *"Türk tarafına: 6493 ve MASAK perimetresi, artı **ABD federal dosyasını hangi tüzel kişilik imzalar.** Bu ikincisi 1. hafta sorusu çünkü 7. hafta teslim tarihi var."*

`atama.md` CF6, and the consequence if unowned: *"**Federal dosyayı hangi tüzel kişilik imzalar** — pazartesi TR counsel'a · 15 dk · **7. haftada imzalayacak kimse olmadığı anlaşılır. Geri dönüşü yok.**"*

## 6.2 The week-7 deadline it hangs off

- Comments due **20 October 2026**; doc 11 Part 4: *"The DATES paragraph is unqualified — **it is a receipt deadline, not a postmark deadline.** Treat 20 October as the last possible day; the timeline below targets **13 October**, which leaves four clear business days of margin (Wed 14, Thu 15, Fri 16, Mon 19)."*
- Doc 14 §8 W7: *"★ **FILE Tuesday 13 October**"*.
- The confirmation gate — doc 11 Part 4, **W6 · Fri 9 Oct**: *"**Confirm the signing entity and the public address with counsel. Final PDF produced.** — Founder"*. Doc 14 W7 pre-work: *"Confirm the signing entity and the **public business address**. Everything filed is published verbatim, permanently, unredacted and indexed. **No home address; use a role mailbox.**"*
- Doc 14 checklist: *"[ ] Signing entity and public business address confirmed — CF"* (W6).

## 6.3 The letterhead and signature block — exactly what the corpus says

`11-cftc-comment-letter.md` Part 3, the first line of the draft, verbatim:

> **[LETTERHEAD — the ENTITY name, "Token and Exchange," not the platform name. A federal filing headed "Exchange of AI" asserts operation of a venue that does not exist and walks straight into Part 2.3. Exact legal entity name to be confirmed by counsel.]**
> **[Address]**

Part 3 preamble, verbatim: *"Bracketed items must be completed or resolved by counsel before filing, **including the identity of the signing legal entity and the address that will appear publicly.**"*

`15a-naming.md`, Decision, consequence 1, verbatim:

> **The CFTC comment letter is signed by the entity, not the brand.** Letterhead and signature block read **Token and Exchange** — an entity name asserts nothing about what is operated. A federal filing headed *"Exchange of AI"* invites exactly the reading `11-cftc-comment-letter.md` Part 2.3 exists to prevent: *every verb in the statement of interest must be true on the filing date*, and the Commission's staff talk to the market. **The name on that document is the company.**

Format requirement — doc 11 Part 4: *"Signed, on letterhead, with a named individual, title, entity and contact details."* Doc 14 W7: *"Attach the letter as a signed PDF on letterhead with a named individual, title, entity and contact details; paste a short summary into the comment box so the substance is machine-searchable."*

Address rules — doc 11 Part 4, "What becomes public", verbatim: *"Everything, verbatim, permanently, unredacted… That means: **the signatory's name; the entity name; the address and phone number on the letterhead**; every factual claim; every characterisation of any third party… **Practical consequences: use a business address, not a home address. Use a role mailbox where possible.** Assume a provider's legal team will read it. Assume Touchmark will read it. Assume a YC partner may read it."*

## 6.4 The naming architecture — `15a-naming.md`, Decision (26–27 Aug 2026), copied

*"The search is closed. The founder has chosen a two-tier structure — 27 Aug 2026. This is the S&P Global / Platts pattern… a holding entity nobody outside a contract ever says aloud, and a name the market actually uses."*

| | **Name** | **Where it appears** |
|---|---|---|
| **Platform · what the market says** | **Exchange of AI** | The site, the product, letterhead, outbound mail, decks, the report PDF, the founders' email signatures, anywhere a customer or a journalist reads |
| **Company · the legal entity** | **T&E — Token and Exchange** | Incorporation, contracts, invoices, the CFTC letter signature block, the entity line in any filing, the cap table. **Never marketed, never in a headline** |
| **Primary domain** | `exchangeof.ai` | Site and mail |
| **Secondary domain** | `exchangeofai.com` — RDAP-verified available, 26 Aug 2026 | Redirect to the primary |
| **Layer names** | **Register · Desk · Clear · Index** — unprefixed in anything a customer sees; **T&E Register / T&E Desk / T&E Clear / the T&E Index** in internal documents only | "Exchange of AI Register" is five syllables of prefix and is never used |

Corroborating placement rule — `10-yc-application-and-pitch.md`: *"**The platform is 'Exchange of AI.' The company is T&E — Token and Exchange.** Domains `exchangeof.ai` and `exchangeofai.com`… **T&E appears in exactly three places: the legal-entity field on the application form, the cap table, and the CFTC letter signature block.**"*

The T&E collision and its only mitigation — 15a: *"**'T&E' is the standard finance-department abbreviation for 'Travel & Entertainment.'**… **Recommendation, and it is the only mitigation needed:** use the full **'Token and Exchange'** on first mention in any finance-facing material — decks, one-pagers, **the CFTC letter**, contracts, invoices, cold email subject lines — and let 'T&E' carry the rest of the document once the referent is established."*

## 6.5 Part 2.3 — the rule that every verb must be true on the filing date

`11-cftc-comment-letter.md` Part 2, item 3, **copied in full**:

> ### 3. Do not claim to operate a market you don't operate
>
> Every verb in the statement of interest must be true on **13 October 2026, the filing date** — not on the 20 October receipt deadline, and not on the day it was drafted. "We are building." "We are developing." "We have measured." Never "we operate," "we clear," "we publish an index," or "our members."
>
> **Why.** Two reasons, one severe. The severe one: an overstatement of operational status in a federal filing is a public, dated, attributable misstatement, and there is no version of that which is worth the marginal credibility. **It is the single highest-consequence error available in this document.** The second: the Commission's staff talk to the market. Silicon Data, Ornn, CME, ICE and the neoclouds are all in this docket. A claim to operate a venue nobody in the industry has heard of is checkable in one phone call, and being caught inflating is worse than being small.
>
> Being small is fine. The letter's authority comes from its evidence, not from the filer's size.

**And the operational consequence CF must run before the PDF is signed** — doc 11 Part 3, the PRE-FILING CHECK box, copied in full:

> **[PRE-FILING CHECK — verify on the filing date, not on the drafting date.** Two clauses in the paragraph above are statements of fact about the company on the day the letter is filed: *"we do not publish a price index"* and *"we hold no proprietary transaction dataset."* Both were true when this was drafted on 26 August 2026. Neither is guaranteed to be true on **13 October**, because the roadmap closes the first brokered trade in **week 7 (12–18 October)** — the same week as the filing — and a closed trade produces a transaction record the company holds. Before the PDF is signed: confirm with the desk whether any trade has closed.
>
> **If none has closed,** the sentence stands exactly as written.
>
> **If one or more has closed,** amend it to state precisely what is held and nothing more — the number of transactions, that they were bilateral and brokered by the company, and that they are records of its own arranged trades. Do not call that a dataset, an index, a price series or a benchmark; a handful of brokered deals is none of those, and Part 2.4's instruction to state that we hold no proprietary transaction dataset is subject to this same check. Equally, do not leave the original sentence standing once it is false: an unamended misstatement of operational status in a federal filing is the Part 2.3 error, and it is the highest-consequence one available in this document. **Both failure modes are overclaiming — one about our data, one about our honesty.]**

For reference, the statement of interest as drafted (doc 11 Part 3, §I) — note every verb:

> T&E is an early-stage company **developing** measurement and verification infrastructure for inference compute capacity. Our present work **is** instrumentation: reading a purchaser's committed AI capacity across providers, measuring consumption against it, and verifying what is delivered at an inference endpoint. **We do not operate a trading venue, we do not publish a price index, we are not registered with the Commission in any capacity, and we seek no relief, interpretation, or determination in this proceeding.** We hold no proprietary transaction dataset; the observations below are drawn from published rates, published price series, published performance measurement, and academic work, each cited so the Commission can evaluate it directly.

## 6.6 Why this is a week-1 question, in the corpus's own words

- Doc 14 W1: *"It is a week-1 question because it has a week-7 deadline."*
- `15a-naming.md`: *"**One warning specific to your situation.** You are about to file a public comment with a US federal agency under this name, and that filing is permanent. **Pick the name before week 1, not week 6** — `17-distribution-and-audience.md` §1 has every artefact shipping under the name from week 1 and letterhead in use by week 3, so week 6 is three weeks past the point of no return… Or file under the legal entity name and accept that the brand does not get the credit."*
- Doc 11 Part 4: *"You cannot meaningfully retract a comment"* / *"Do not treat it as a draft. There is no meaningful retraction. Filing a correction is possible and looks exactly like what it is."*

---

# The week-by-week legal checklist, weeks 1–4 — `03-legal-and-regulatory-playbook.md` §11, copied verbatim

| When | Action |
|---|---|
| **Week 1** | Read Docket CFTC-2026-1850 end to end. Retain Turkish payments counsel and a US derivatives firm — **do not economise here.** Put one question to US derivatives counsel in the engagement letter: **"what must be true before we can offer a cash-settled contract, and when must the Delaware entity exist?"** — the answer sets the flip date and the Layer 2 launch date together, and it is worthless if it arrives in month 6. Write the one-page binding **marketing-constraints policy**. Adopt **no-expiry, no-fee** credit terms and the entitlement-to-services drafting. |
| **Weeks 1–2** | **The desk legal pack. Desk outreach starts in week 1, so the pack cannot sit at month 6.** Four documents: the written **refusal policy** (what the desk will not broker, and who signs off); the **advisory-mandate template** the desk signs with a commitment holder; the **per-transaction provider-consent instrument** — the document that makes a reassignment lawful and makes the trade an index-grade print; and the **brokerage terms**, which must say *broker, never dealer*: T&E solicits and routes quotes and never quotes as principal. The V3 plan closes the first brokered trade in **weeks 7–8**, so this pack is a week-2 deliverable, not a month-6 one. |
| **Week 2** | NDA conversation with Stripe risk: is an order book with resale of previously-purchased capacity inside their AUP? Join the **Claude Partner Network** (free); begin **Azure CSP indirect reseller** onboarding. |
| **Weeks 2–4** | **ETBİS registration.** Ship T&E Register v0 (week 3), read-only, delegated provider access only, **against partner #1** — three connected partners is the week-8 bar (`14-yc-roadmap.md` §0 Fact 1), not a week-4 one. |
| **Week 3** | Decide the **e-money fork** — specific-seller entitlement, not general-purpose scrip — and freeze the ledger schema around it. |
| **Week 4** | First provider conversation. Lead with transferability-raises-commitment, not with a request. |

*(Next rows, for context on what week 1 is buying: **Weeks 5–7** — draft the letter (W5), counsel review (W6), file and publish on the 13 October target; commission the written Turkish withholding opinion. **Month 3** — restricted-party screening designed, KYB vendor selected, export-controls counsel engaged, GDPR Art. 28 / KVKK DPAs with every Register customer. **Months 4–6** — US money transmission opinion with a New York answer. **Months 6–9** — Delaware escheatment model before the reincorporation.)*

**Two week-1/2 items in that table that are not in CF3–CF6 but are CF's job:** the **desk legal pack** (four documents, week-2 deliverable) and the **Stripe risk NDA conversation** (week 2). Also **adopt no-expiry, no-fee credit terms and entitlement-to-services drafting** — doc 03 §5 explains why it is free: *"It costs nothing, moots Reg E entirely, and qualifies you for the **37-state escheatment exemption**."*

---

# What the corpus does NOT specify — flags

| # | Gap | Where it bites |
|---|---|---|
| 1 | **The exact legal entity name.** Doc 11: *"Exact legal entity name to be confirmed by counsel."* Doc 10: *"**[FOUNDER INPUT — confirm the legal entity name and whether the Delaware holdco exists yet;** the model assumes a Delaware parent over a Turkish operating company.]"* | CF6 — the whole point of the question |
| 2 | **Whether the Delaware holdco exists yet.** Doc 03 §3 says flip *"at your first institutional round — not before, not much after"*, targeted months 6–9. The corpus never states today's status. | CF6 |
| 3 | **Which counsel actually answers CF6.** Doc 14 W1 says put it to **Turkish** counsel Monday; doc 11 Part 4 W6 says confirm the signing entity **with counsel** (in the derivatives-review engagement) on Fri 9 Oct. Read as: ask Turkish counsel now, confirm with US derivatives counsel at final review. The corpus does not reconcile them explicitly. | CF3(a) Q16 / CF6 |
| 4 | **The public business address.** Only constraints exist ("business address, not a home address", "role mailbox where possible"). No address named. | CF6 |
| 5 | **The mutual NDA's clause content.** Nothing: no term, no Confidential Information definition, no carve-outs, no governing law, no survival. | CF5.1 |
| 6 | **The one-page DPA's clause list.** The corpus names the standard (GDPR Art. 28 / KVKK), two must-haves (processing terms + express anonymised-aggregate telemetry licence) and one hard number (24-hour customer notice). It does **not** enumerate Art. 28(3)(a)–(h), SCCs, deletion/return, or audit rights for the Layer 0 DPA. | CF5.3 |
| 7 | **A drafted sub-processor list.** No document names any entity *as a sub-processor*. The stack (Neon, Fly.io, Sentry) is in doc 16 but never labelled that way. | CF5.4 |
| 8 | **A drafted MASAK question.** Doc 14 and doc 09 both put MASAK in the Turkish engagement scope, but doc 03 §10's numbered Turkish brief contains no MASAK question. | CF3(a) |
| 9 | **Turkish counsel fee structure and qualifying question.** "Retained from M1", "do not economise" — no fixed fee, no defined scope, no eliminating question, unlike the US side. | CF3(a) |
| 10 | **ETBİS registration mechanics.** Doc 03 §4 and §11 say register (weeks 2–4); doc 03 §10 Q15 asks counsel to *confirm* requirements. No procedure, no forms, no fee. | Week 2–4 |
| 11 | **A template for the marketing-constraints policy itself.** The tables are the content; "one page, both signatures, dated, binding on every channel" is the form. No preamble, no scope clause, no signature-block wording. | CF4 |
| 12 | **Doc 17 §9 vs §8.1.** The "Never / Because" table you asked for lives at **§8.1**, not §9. §9 is "What not to do" (Don't / Why not). Both copied above. | CF4 |
| 13 | **Doc 12 flags the CFTC docket facts themselves as UNVERIFIED.** *"Confirm the docket number, the RIN, the FR citation, the comment deadline and whether it is a receipt or postmark deadline… **Verify them first, before anything else on this list.**"* Doc 11 Part 4 independently states it is a receipt deadline; the two documents disagree on confidence, not substance. | CF3(b), CF6 |
| 14 | **Turkish payments figures are dated.** Doc 12: TRY 30M / TRY 80M minimum equity is **SECONDARY**, and *"Amounts are periodically revised — **check the current figures, they will have moved**"* — which is exactly why doc 03 §10 Turkish Q5 exists. | CF3(a) |

---

## One-line summary of the four items

- **CF3** — two engagements this week. Turkish: 16-question brief (15 from doc 03 §10 + the entity question). US derivatives: defined scope, fixed fee, ~$3k, gated on one question — *"Can you turn a five-page review in five business days in the first week of October?"* — folded into doc 03 §10 US derivatives **question 9**. Second US firm kept warm. Do not economise.
- **CF4** — 20 minutes, two signatures, dated, before a single email leaves. Doc 07 §7.3's eight rows + doc 17 §8.1's seven rows, verbatim. **Do not improve the text.** The only carve-out is the proper noun *Exchange of AI* / *T&E (Token and Exchange)* / the two domains, as an identifier only.
- **CF5** — four documents ready **before** the first bank conversation. Exact per-provider read-only scopes are in doc 05 §2.2.1 and §6 and are copied above; the NDA body, the DPA clause list and the sub-processor list are the three places the corpus leaves blank.
- **CF6** — ask Monday, 15 minutes. **Letterhead and signature block read "Token and Exchange," never "Exchange of AI."** Confirm entity + public address with counsel Fri 9 Oct; re-verify every verb on 13 October, not on the drafting date.agentId: a6a500eaa6dfd6cac (use SendMessage with to: 'a6a500eaa6dfd6cac', summary: '<5-10 word recap>' to continue this agent)
<usage>subagent_tokens: 184356
tool_uses: 37
duration_ms: 464711</usage>
