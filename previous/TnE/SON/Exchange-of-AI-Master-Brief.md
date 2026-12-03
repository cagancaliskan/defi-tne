# Exchange of AI — Master Brief

**Company:** T&E (Token and Exchange), the holding entity · **Platform:** Exchange of AI (exchangeof.ai)
**Prepared:** 13 Oct 2026 · **Status of this file:** single source for the VC one-pager and every audience deck
**Built from:** the eight slice notes in `Desktop/T&E/work/brief/` and the corpus and app files they cite (source map in §26)

---

## 0. How to use this document

### 0.1 What this file is for

One master text from which other tools generate (1) a one-page summary for venture investors and (2) presentations for every audience: investors, the public and press, companies that buy capacity, companies that hold capacity they will not use, individual users and tiny companies, AI providers, people who will use the price data, and governments and regulators in Turkey, the US and the EU. Engineering detail is left out on purpose.

### 0.2 The claims rule, in two lines

Say only what is true on 13 Oct 2026: "we are building", "we have built", "we have measured" are fine; "we operate a market", "we clear trades", "we publish an index", "our members", "our customers", "we are licensed", "our revenue" are not, because no source proves any of them.
Today the product is complete and demonstrable on test services only (sandboxes and mocks); no real vendor is connected; companies, contracts and counsel's legal texts are pending.

### 0.3 What the tags mean

Every figure carries a compact tag a deck tool can keep or drop: **value (what it measures, tag, source §)**.

| Tag | Meaning | May it go on a public slide? |
|---|---|---|
| **VERIFIED** | Doc 12 checked it against a primary source | Yes, with the citation |
| **SECONDARY** | Doc 12: reported by a credible secondary source | Yes, attributed ("as reported by…"), never flat |
| **UNVERIFIED** | On doc 12's blocklist | **No.** Internal only until re-verified |
| **[HARD]** | Corpus tag: primary-sourced at writing time | Only if doc 12 does not downgrade it (doc 12 governs) |
| **[MED]** | Derived by arithmetic from [HARD] inputs | With the method |
| **[SOFT]** | Author's estimate, no source | No, or clearly labelled "estimate" |
| **[EST]** | Estimate or model input | Only labelled "estimate" with the method |
| **[FOUNDER INPUT]** | Only the founders can supply or confirm it | No, until confirmed |
| **model v2.1** | Output of the 14 Sep 2026 financial model (Scenario A unless stated); inherits the [EST] status of its inputs | Investor material only, labelled "plan" |
| **untagged** | The source gives no tag | Treat as not yet cleared; check doc 12 before public use |
| **demo** | Fictitious seed data in the built app | Never as evidence |

Label "(built landing copy)": approved copy from the landing page of the built product, which is not deployed publicly — it is not a public site and must never be described as live.

Source shorthand: "doc 02 §2.2" means `İşler/TnE/exchange-of-ai/docs/02-market-and-competition.md` section 2.2. Later documents (docs 19, 20, 06-v2, the PROJECT-BRIEF of 14 Sep, and the Sep–Oct founder build decisions) supersede the 26 Aug corpus where they conflict; this file always uses the later position and says so once where it matters.

### 0.4 Which sections feed which output

| Output | Use these sections |
|---|---|
| VC one-pager | §20 (ready text), checked against §1, §10, §11, §23 |
| VC / angel / strategic deck | §21.1 outline; §2–§17; §19.1–19.2, §19.15; §22 |
| Customer deck (buyers and holders) | §21.2; §3, §5, §6, §9 (fees), §13 (trust); §19.4–19.6 |
| Regulator / government deck | §21.3 (two versions); §13, §14, §11; §19.9–19.12 |
| Public / keynote / press | §21.4; §2, §3, §4, §11; §19.3 |
| AI-provider deck | §21.5; §5.3–5.4, §6.2 (ICP 5), §9.6; §19.7 |
| Price-data users | §5.1, §13.5; §19.8 |
| Channel, payment and identity partners; accelerators; hires and advisors | §19.13–19.16; §12.3; §15 |
| Any copy at all | §23 (guardrails) first, then §18 (brand) |

### 0.5 Three decisions this document makes (founder to confirm)

1. **Lead with the transfer, follow with the price.** The built product leads with "Transfer the AI commitment you won't use. Your provider signs off." (app landing, Oct 2026), and doc 19 §10 records that "the transfer frame is the VC-facing headline … price remains the second beat." The company sentence stays "We build the price of compute." Measurement (the Register) is presented as how a company finds out what it will not use. **Caveat (founder decision, §25 Q28):** the CFTC statement of interest (§13.6) calls the company's present work "instrumentation", and doc 11 requires every company document to be consistent with it. Until the founder settles this, describe the transfer product in all public and investor copy as *being built*, never as the company's current activity, and leave transfer mechanics out of US regulator material (§21.3).
2. **The financial model of record is v2.1 Scenario A (14 Sep 2026).** The 26 Aug v1 figures in docs 01, 06 and 10 ($7.85M year 3, $43.5M run-rate, $307k peak burn) are superseded and must not appear.
3. **Personal users and one-person companies are in scope** for the product (founder decisions 25 Sep and 9 Oct 2026), although the go-to-market corpus was written for enterprises only. Revenue planning still rests on companies.

---

## 1. At a glance

| | |
|---|---|
| **Platform (what the market sees)** | Exchange of AI |
| **Company (legal, never marketed)** | T&E — Token and Exchange. Not yet incorporated (app plan, 11 Oct 2026). Write "Token and Exchange" in full on first mention in finance-facing material, because finance teams read "T&E" as Travel & Entertainment (doc 15a). |
| **Domain** | exchangeof.ai (primary); exchangeofai.com planned as a redirect. Acquisition of either is not confirmed in the sources [FOUNDER INPUT]. |
| **Base** | Istanbul, Turkey. Two founders. |
| **What it is, in one line** | A platform, now built and running on test services, through which a company or a person will be able to transfer an AI capacity commitment it will not use to a buyer who needs it, with the AI provider's written consent, and where every completed transfer will become a real, evidenced price for AI compute. |
| **Company sentence** | "We build the price of compute." (doc 01 change log #2; doc 10; doc 19 header) |

**Status line (13 Oct 2026).** The whole product is built and demonstrable end to end in English and Turkish on test services. Nothing is live: no deployment, no company incorporated, no counsel engaged, no real payment, identity, e-mail or provider connection (connect list: 49 connections, 0 live, 2 live-ready, 2 sandbox-proven, 45 mock; ADR-0017 §3). No transfer has closed, no provider has consented, no customer pays, and there is no revenue — or at least no source records any. The CFTC comment letter was scheduled for filing today; whether it was filed is not yet confirmed.

**The five numbers that matter**

| # | Number | What it is | Tag and source |
|---|---|---|---|
| 1 | **$0.5–1.5B** | Committed AI capacity that is legally transferable today — "the number that binds"; lead with it | [EST]-derived, doc 02 §2.3; doc 06 §3 |
| 2 | **$5.5–8.1B, ~85% locked** | Value of committed AI capacity that will go unused each year (economic pool, 2026); ~85% of it ($4.0–7.6B) is stranded by contract terms rather than economics — the part a consented-transfer route converts | [EST]-derived, doc 02 §2.2–2.3 |
| 3 | **29%** | Share of IaaS/PaaS cloud spend wasted in 2026, first rise in five years, attributed to AI (provisioning waste, not forfeited commitments) | SECONDARY (Flexera 2026), doc 12 §2; doc 02 §2.2 |
| 4 | **1 Feb 2027** | From this date, Azure reservations for services supported by savings plans become "non-exchangeable except for one final exchange if purchased before that date" (Microsoft policy, full text in §23.4); a dated reason to act now | VERIFIED (Microsoft policy), doc 12 §2.3; doc 07 §7.1 |
| 5 | **$8.40M / M33** | Planned year-3 revenue and first sustained EBITDA-positive month (Sep 2026 = M1) | model v2.1 Scenario A, BRIEF §11; 06-v2 §5 |

---

## 2. The pitch at five lengths

### 2.1 Tagline (≤ 8 words)

| | English | Turkish |
|---|---|---|
| **A — product (recommended lead)** | Transfer the AI commitment you won't use. | Kullanmayacağınız yapay zekâ taahhüdünü devredin. *(built landing copy)* |
| **A, full line** | Transfer the AI commitment you won't use. Your provider signs off. | Kullanmayacağınız yapay zekâ taahhüdünü devredin. Sağlayıcınız onaylar. *(built landing copy)* |
| **B — company** | We build the price of compute. | Yapay zekâ işlem gücünün fiyatını oluşturuyoruz. (TR draft, native review) |

Use A for customers, the public and the provider deck. When the full line A is used in a deck, pair it with "Only with your provider's written consent." — no provider has consented yet (it is the founder's line; an alternative is "Transfer the AI commitment you won't use — only with your provider's written sign-off."). Use B as the closing line of investor material and of the Turkey/EU regulator deck, never of the US regulator version (§21.3).

### 2.2 One sentence

**EN:** We are building Exchange of AI, where a company or a person can transfer an AI capacity commitment they will not use to a buyer who needs it — with the provider's written consent — and where every completed transfer becomes a real price for AI compute.

**TR:** Exchange of AI'ı inşa ediyoruz: şirketler ve kişiler kullanmayacakları yapay zekâ kapasite taahhüdünü, sağlayıcının yazılı onayıyla, ihtiyacı olan bir alıcıya devredebilecek; tamamlanan her devir de yapay zekâ işlem gücü için gerçek bir fiyata dönüşecek. (TR draft, native review)

### 2.3 About thirty words

**EN:** Companies commit to AI capacity they cannot fully use; the rest expires. Exchange of AI is built to let them transfer it with the provider's written consent, turning each completed transfer into a real price.

**TR:** Şirketler tam kullanamayacakları yapay zekâ kapasitesini önceden taahhüt ediyor; kalanı boşa gidiyor. (TR draft, native review) Kullanmayacağınız yapay zekâ taahhüdünü devredin. Sağlayıcınız onaylar. *(built landing copy)* Fiyatlar tamamlanan devirlerden oluşur. (TR draft, native review)

### 2.4 About one hundred words (EN)

Companies now sign take-or-pay and prepaid contracts for AI capacity — reserved throughput at Azure, Google and AWS, enterprise minimums at OpenAI and Anthropic, GPU-hour contracts at specialist clouds. Demand is hard to forecast, so part of every commitment expires unused, and provider terms forbid passing it to someone else. We are building Exchange of AI to fix that: the holder offers the unused slice, a buyer agrees, the provider approves in writing and delivers it under the buyer's own agreement, and we never hold money, keys or capacity. Each completed transfer is an arm's-length price, the raw material for a trustworthy reference price of compute.

### 2.5 About two hundred and fifty words (EN)

AI capacity is now bought the way power and shipping are: in advance, by contract. Enterprises sign take-or-pay commitments and reserved-throughput contracts with Azure, Google, AWS, OpenAI, Anthropic and the specialist GPU clouds, sized on forecasts nobody can make. When demand falls short, the unused part is forfeited, and every major provider's terms forbid simply handing it to a company that needs it. Nobody can say what that capacity is worth either, because AI compute has no transaction-based reference price; published price series are built largely from rates the providers post themselves.

We are building Exchange of AI, the platform of the company T&E (Token and Exchange). A company or a person records what it has committed and sees what it will not use and when it dies. It can offer a slice of that commitment; a buyer with its own provider account presses Buy; the provider approves in writing and moves the capacity and the billing to the buyer. A licensed payment processor will hold the money; we will never hold money, keys or capacity, and we are never a party to the transfer.

Every completed transfer is an evidenced, arm's-length price. Enough of them, from enough unrelated parties, and a reference price for AI compute exists — published by a separately governed administrator under international benchmark principles. That is the long-term business: the price that procurement teams, finance teams and, later, listed contracts can rely on.

Today the product is built end to end in English and Turkish and runs on test services; companies, contracts and counsel's texts come next.

---

## 3. The problem

### 3.1 Who has it

- **Companies that committed too much.** Enterprises and AI-native companies that signed take-or-pay or prepaid AI capacity: Azure OpenAI PTU reservations, OpenAI GC (reserved capacity), Google Vertex GSUs, AWS Bedrock Provisioned Throughput, Anthropic Priority Tier and enterprise minimums, take-or-pay GPU contracts at CoreWeave, Nebius, Lambda, Together and Crusoe (BRIEF §1; doc 19 §2). Anything unused is forfeited.
- **Companies that committed too little.** They sized to the "safe" number, then pay list price for overflow or leak to a second provider (doc 19 §1). They are the natural buyers.
- **The CFO and the finance team.** They hold a prepaid commitment "with an expiry date and no owner" (doc 07 §7.2) and cannot defend the rate to a board, because no market price exists to compare it with.
- **The AI providers.** Customers commit to the safe number rather than the needed one, because unused capacity is lost and transfers are banned; enterprise sales cycles slow when the buyer cannot defend the number (doc 19 §1; doc 13 Channel 5).
- **Regulators and futures markets.** Compute derivatives are being proposed while the available price series rest largely on posted rates (doc 02 §3; doc 04 §9.3).
- **Developers and companies in emerging markets**, who face a large effective price gap: Turkey needs AI roughly 4–8× less expensive, India and Nigeria 10–20×, to match US affordability ([EST], doc 02 §9).

### 3.2 Why it happens

1. **Commitments are sized on forecasts nobody can make.** AI workloads move fast; AI commitments are often bolted onto multi-year cloud agreements, "sized by someone extrapolating a pilot, and nobody owns the expiry date" (doc 07 §3.1).
2. **The products manufacture waste by design** (SECONDARY (provider documentation), doc 12 §2.3; doc 02 §2.2, unless stated): Bedrock Provisioned Throughput bills hourly whether used or not; Vertex GSUs charge the full term on early cancellation; Oracle's dedicated AI clusters carry a 744-hour minimum; Azure reservation refunds are capped at $50,000 of cancellations per rolling 12 months across a whole billing profile (VERIFIED, doc 12 §2.3).
3. **Transfer is contractually void.** OpenAI's terms say it does "not recognize any purported transfers" of service credits; Mistral's clause is verbatim the same; Anthropic bars paying for or intermediating usage on others' behalf (doc 03 §2, §7; doc 02 §1.1). The corpus counts seven of seven providers with such a clause (doc 02 §1.1, untagged). So holders cannot pass capacity on, and buyers cannot obtain it legitimately.
4. **There is no API for commitment terms at any provider** (doc 05 §2.2.1). Terms live in order forms and reservation consoles; billing exports show the spend, never the expiry or the waste.
5. **There is no transaction-based price.** Posted rates are published by several sites and administered by the sellers themselves; what companies actually pay under committed contracts is not published anywhere (marketing site copy, 28 Aug 2026; site plan v2 §6).

### 3.3 How much it costs

| Figure | Value | Tag and source |
|---|---|---|
| Stranded committed AI capacity, 2026 | **$5.5–8.1B** (midpoint ~$6.8B) | [EST]-derived: $85B × ~30% committed × 20–30% unused + ~$0.4B of prepaid commitments whose terms permit transfer, doc 02 §2.2 |
| Stranded for contractual, not economic, reasons | **~85%, $4.0–7.6B** | derived, doc 02 §2.3 |
| Cloud waste signal | **29%** of IaaS/PaaS spend wasted in 2026, first rise in five years, AI-attributed — *this measures idle and oversized resources, not forfeited commitments* | SECONDARY (Flexera), doc 12 §2 |
| GPU utilisation floor | "as low as 5%" in measured enterprise clusters — a floor from a biased sample, never an average | SECONDARY (Cast.AI), doc 12 §2 |
| A single account, illustrated | $8M commitment × 25% stranded = $2M at risk; recovering half = **$1M** recovered (the desk's 15% fee on that would be $150k, §9.2) | illustrative, doc 07 §3.2 |
| Share of prepaid balances that lapse unused | **No public data exists**; working estimate 40–60% ("the weakest number in the analysis") | [EST], doc 02 §2.6 |

### 3.4 What the original idea got wrong (useful for the founder story)

The founders started with a platform for trading leftover AI credits, pitched with an advertising-technology analogy that is now retired (§23.3). A 14-point teardown killed it (doc 01 Part 1): the traded object is legally void; the supply in grey channels is largely fraud; the product is the wrong model a large share of the time; tokens are not a commodity; routing is a commodity toll. The rebuilt company keeps the instinct (unused capacity has value) and changes the structure: nothing transfers through T&E, the provider delivers, and the output is a price. The old analogy is retired; if raised, answer: "That was the wrong analogy and we retired it. Here is what we found when we read the terms." (doc 07 §7.1)

---

## 4. Why now

| Signal | Date | Tag and source |
|---|---|---|
| CME announced Silicon Data H100 and B200 Rental Index Futures to list on NYMEX, **pending regulatory review** (always keep that phrase); current listing status to be confirmed | 5 Oct 2026 | VERIFIED (CME release), doc 12 §1 |
| The US CFTC requested comment on listing compute derivatives; 23 questions; comments due 20 Oct 2026 (Release 9286-26; 91 FR 54259; Docket CFTC-2026-1850; RIN 3038-AF77) | 19–21 Aug 2026 | [HARD] per INDEX and doc 11 (read from the primary text); doc 12 §3 item C: docket facts and quotes UNVERIFIED — re-verify before public use |
| Azure reservations for services supported by savings plans become "non-exchangeable except for one final exchange if purchased before that date" (Microsoft policy; full text in §23.4) | 1 Feb 2027 = model month M6 | VERIFIED, doc 12 §2.3 |
| Two competing GPU price series disagree materially on the same GPU on the same day (Ornn vs Silicon Data) | 2026 | UNVERIFIED, doc 12 §2 — internal only |
| SKU prices now move both ways: Claude Sonnet 5 $2/$10 → $3/$15 per M tokens (+50%), scheduled for 1 Sep 2026 when the source was written (26 Aug) — re-verify against the provider's current price page before use (doc 12 §4 rule 5); DeepSeek guided 2–3× higher; GPT-5.4 vs GPT-4.1 +25%; H100 one-year contracts $1.70 → $2.65/hr (+56% in five months) | Mar–Sep 2026 | untagged, doc 02 §3; doc 01 L9. Rule: "price per unit of capability falls forever; price of a specific SKU does not." |
| Inference overtakes training in AI infrastructure spend: $23.3B (55%) vs $19B (45%) in 2026 | 2026 | untagged (Gartner via digest), doc 02 §3.1 |
| The next GPU generation (NVIDIA Rubin, "up to 10× lower cost-per-token versus Blackwell") is expected to make Hopper-era capacity contracted on multi-year take-or-pay terms uneconomic while the dollar commitments survive (a hypothesis) | 2027–2029 | untagged, doc 01 S4; doc 02 §3 |
| Routing and gateway layer consolidated; the price of routing went to zero | 2026 | competitor facts UNVERIFIED, doc 12 §2 — internal only |

**Plain-language "why now":** AI spending has turned from one-off training projects into continuous operating cost, sold through long commitments. Prices for specific products now move up as well as down, which gives buyers and providers a reason to want a reference price. Listed-contract venues and the US regulator have started to talk about compute as a commodity. And capacity contracted for the current GPU generation on multi-year terms may become uneconomic as the next generation arrives from 2027 — a hypothesis we watch quarterly, not a forecast. (Investor material only, marked as the thesis: "The venue already operating when the pool arrives wins it" (doc 02 §3); never in public or customer decks.)

**Why not two years ago, why not two years from now (doc 02 §3):** two years ago prices only fell, inference was a minority of spend, and no listed venue had proposed a compute contract. Two years from now, listed contracts will settle against somebody's price series and the vocabulary of the market will be set.

---

## 5. What we are building

### 5.1 One business; the parts, in order (how to talk about them)

Externally the company is one sentence; internally it has activities that are "the method, not the product line" (doc 10 header; V3 §9). Do not list four products on a first slide. When a reader needs the parts, use this order and these plain names.

| Part | Plain description | Who it is for | Status 13 Oct 2026 |
|---|---|---|---|
| **Transfers** (the assignment market, "Layer 2·1") | A holder offers a defined slice of an existing AI commitment; a buyer agrees; the provider approves in writing, then moves the capacity and the billing to the buyer's own account. "The contract does not move. The counterparty does not change. Nothing passes through T&E." (doc 19 §2) | Holders, buyers, providers | Built end to end on test services; no real transfer yet |
| **Commitments** (the Register, "Layer 0") | Read-only measurement of what an organisation committed to, what it will consume, what will go unused and the date it becomes worthless; whether the locked rate is above the market; whether a contract counts as a lease in the accounts | Finance, platform and FinOps teams | Built; real provider connectors run on synthetic test data only |
| **Prices** (reference prices, later; "Layer 3") | Reference prices for AI compute built only from completed, evidenced transfers, published by a separately governed administrator; below a data threshold each figure is labelled an *assessment* | Procurement, finance, later listed contracts | Built with demo data; **no real price is published** |
| **The desk** ("Layer 1") | A small human team that arranges transfers the screens cannot yet handle and helps companies recover value from commitments (internal reallocation, restructuring with the provider, consented reassignment); "broker, never dealer" | Larger holders | Designed; no engagement closed |
| **Standardised graded capacity** ("Layer 2·2", the `DGT` contract) | A later, deliberate step: standardised graded AI throughput delivered by third parties, continuously checked, with automatic penalties for non-delivery | Later market participants | **Not built by design**; modelled no earlier than month 31 (06-v2 D14) |

The governing order (doc 04): "Delivery precedes derivatives, measurement precedes delivery, and liquidity is a consequence of neither." The loop (V3 §2; BRIEF §1): commitments measured → transfers arranged → each one a price print → reference price → index → (much later, through a licensed venue) contracts that settle against it. "Prints are the part that compounds."

### 5.2 What the measurement shows a company — the four numbers

Four numbers "nobody has today" (doc 05 §2.4; doc 01 Layer 0):
1. Total committed AI spend, with its expiry schedule (30/60/90/180/365 days).
2. Projected consumption against each commitment.
3. Projected stranded value and the date it becomes worthless (the "strand-lock date": the date after which the value cannot be recovered by using more). "It converts an abstraction into a deadline."
4. Effective realised price per unit of capability, comparable across providers.

Plus two modules: a **rate check** (committed rate against list and, later, against transaction prices; it never tells a customer what to book in their accounts) and a **lease check** (lease / service / judgement required, per contract, for IFRS 16 and ASC 842 disclosure). Honesty built into the product: the forecast is labelled "unbacktested" on every page that prints it, and below 28 days of history it refuses to print a dollar figure (method page; doc 05 §2.5): "Never show a CFO a number we cannot defend."

### 5.3 How a transfer works, step by step

**The holder's side (seller)**
1. Record the commitment: seven plain fields; the order form is optional. Only two terms gate a sale: the committed rate and whether the capacity is locked to one model (ADR-0014 amendment).
2. Press **Sell** and fill one screen ("Put it on offer"): the commitment, the units, the asking price with the live allowed price range shown as you type, one question ("Anything unusual about where this capacity came from?"), and one confirmation.
3. The platform checks in the background: a fresh ownership check at the provider and a sanity check on the committed rate. An unusual answer opens a compliance review. A price far below the reference is refused (more than 60% below is presumed stolen).
4. When a buyer agrees, the consent letter goes to the provider automatically.
5. The provider approves in writing, then delivers the slice to the buyer's own account.
6. The holder is paid after delivery, within 28 days of the buyer's funds being collected, by the licensed payment processor; the platform fee arrives as a separate invoice. The holder sees "On offer", "Buyer found", "Paid", "Complete".

**The buyer's side**
1. Browse offers by instrument, or ask to be told when a capacity is offered.
2. Press **Buy**. One sheet asks only what is missing: payment method, an own-use pledge (a buyer that passes capacity on is removed), confidentiality. "The provider must approve this transfer. You pay when it does."
3. Funds are collected only when the provider consents; capacity arrives under the buyer's own provider agreement, at the holder's committed rate.

**The provider's side**
1. Receives a consent request in its portal, from a named consent authority list ("consent from an unlisted name is treated as nothing", doc 20 §7).
2. Approves or refuses in writing; nothing moves without it.
3. Performs three operations: re-points the capacity to the buyer, bills the buyer, and reduces the holder's obligation by the same amount (doc 19 §2). Its engineer records the delivery.
4. A provider can later sign a **standing carve-out** for a class of transfers, so each one no longer needs a separate letter (built 12 Oct 2026, ADR-0017 D12).

**After the transfer:** a proof pack (signed schedules, consent, execution confirmation, settled price) is sealed automatically and handed to the index administrator, who decides whether it enters a price series. Nothing about a single transfer is ever published; party names and contracted rates are never published.

**The rules that never change** (ADR-0016 §7; doc 20 §10): consent, then delivery, then settlement; no future-dated delivery (any such request is refused, because it would turn the platform into a forward market); payout within 28 days; lira between two Turkish parties; T&E never holds money, keys or capacity; prices can be negative when a committed rate is above the market (the holder then pays the buyer to take the obligation); without negative prices, above-market commitments could never be transferred (doc 20 §5).

The four steps as the public will see them (built landing copy): **Offer it** — pick the commitment and set your price. **Someone buys it** — the buyer presses Buy and answers one sheet. **The provider says yes in writing** — we send the letter; they sign. **Delivered, then paid** — the provider moves it; the seller is paid.

### 5.4 Which commitments can move today (per provider)

| Instrument | Position today | Source |
|---|---|---|
| Azure OpenAI PTU reservations | Changeable within the customer; cross-customer needs provider action or a Microsoft partner channel; the 1 Feb 2027 date creates "a dated demand wave" | doc 19 §2 |
| OpenAI GC (reserved capacity, 1–3 year terms, not locked to one model) | Portable by design; needs an order-form amendment on both sides. "If anything moves first, this." | doc 19 §2; doc 01 S5 |
| Google Vertex GSUs | Scope change via the account team; Google publishes a framework for partner-billed customers (Service Specific Terms §14) | doc 19 §2 |
| Specialist GPU clouds (CoreWeave, Nebius, Lambda, Together, Crusoe) | Bilateral contracts; "the first real consent conversation"; pitched on contract quality and renewal | doc 19 §2, §5 |
| Anthropic | Most restrictive; "stage 0 only, for a long time". Note: the built demo seeds Anthropic capacity as a posted instrument; externally treat Anthropic as stage 0 (data and conversation only) until consent exists, and never demo an Anthropic transfer to Anthropic or to customers as available (§25 Q30) | doc 19 §2; ADR-0015 §1 |
| AWS Bedrock Provisioned Throughput | Not transferable: AWS banned third-party transfers of reserved commitments from June 2025; data briefings only; the product keeps it out of the self-serve flow | doc 19 §2; ADR-0015 §2 |

### 5.5 The four account experiences

Derived automatically from who signs up, never asked as a question (ADR-0016 §3; founder decisions 25 Sep and 9 Oct 2026):

| Experience | Who | What they see |
|---|---|---|
| **Personal** | One person for themselves | Home · Market · Prices · Spend |
| **Just me** | A company of one person | Same, plus the option to invite |
| **Team** | A company of several people | Home · Commitments · Market · Prices · Spend; roles Owner, Trader, Viewer and more |
| **Departments** | A company organised in departments | As Team, with department labels and filters (a label, never a permission) |

Roles on screen: Owner, Admin, Seller, Buyer, Trader (buys and sells from one seat; in decks say "a combined buyer-and-seller seat for a company short one capacity and long another"; renaming it on screen is a founder decision, §25 Q31), Finance, FinOps, Engineer, Viewer. "No 'officer' anywhere." Providers, the T&E desk, compliance, the index administrator and a read-only regulator each have their own area.

### 5.6 What makes it simple

- **No paperwork.** Founder direction, 9 Oct 2026: "Every paperwork must be turned into digital via our platform… mostly full-autonomous." Selling is one screen; buying is one press; the consent letter and proof pack are produced automatically. The measured seller path fell from 32 to 24 presses; buying is one press (build measurement, Round 3).
- **One primary action per screen**; "the result must be simple to use"; never every fact on one screen; provenance (source, count, time) one tap away rather than printed next to every number.
- **People and tiny companies have a path** without corporate roles.
- **English and Turkish**, with identical number strings in both.
- **Plain words.** "Allowed price range" instead of "corridor"; "arranged by the T&E desk"; "own-use pledge"; "Weekly review" instead of internal jargon.

### 5.7 Trust built into the product

Read-only connections that refuse write-capable credentials; a pasted API key is detected, refused and discarded; provider consent before anything moves; funds to be held by a licensed processor (built against test services); a hash-linked audit log; four-eyes checks on payout changes and refunds; a 24-hour hold on the first payout to a new account; staff see only what they need; index data readable only by the index administrator and the regulator; a read-only regulator view with "no form anywhere"; an explicit consent tick before any video identity check; no third party reaches the user's browser (CLAUDE-app rules; ADR-0012, ADR-0013, ADR-0016).

### 5.8 What is deliberately not built yet

- The standardised graded-capacity venue (order book, delivery probes, imbalance payments, delivery assurance fund): not built by design; earliest model month 31.
- Any cash-settled or forward-dated instrument: never from this entity; a financial contract only "with or as" a registered derivatives venue (a DCM), never from the Turkish entity (doc 20 §10).
- Index licences and Register subscription billing: tables and gates only, no billing.
- Live vendors: payments (Stripe Connect for USD, iyzico for TRY), identity (Sumsub), e-mail, provider connectors, invoicing (Stripe Invoicing, Paraşüt), hosting (EU, Frankfurt) — all built behind adapters, all on mocks or sandboxes.
- Anything involving tokens, blockchain, stablecoins, leverage, margin, financing, custody or escrow: never.

---

## 6. Who it is for

### 6.1 Every customer and stakeholder type

| Type | What they get | What they give |
|---|---|---|
| **Holder (seller)** — a company with a commitment it will not use | Recover something from a total loss, or pay to exit an above-market obligation; fee only on completion | A slice of its commitment; proof of ownership; KYB |
| **Buyer** — a company with its own provider account that needs capacity | Capacity sooner, under its own agreement, at the holder's committed rate | Payment at consent; own-use pledge |
| **Finance, FinOps and platform teams** | The four numbers; the expiry calendar; a rate check | Read-only access to billing |
| **Individuals and one-person companies** | A simple path to offer or buy, without corporate roles | Identity check |
| **AI providers** | Larger commitments, less overflow to rivals, renewal evidence, a seat (never a majority) on the oversight committee that reviews the price methodology | Written consent per transfer, later a standing carve-out |
| **Price-data users** | Transaction-based reference prices with sample counts | Licence fees (later) |
| **Regulators** | A read-only view; a perimeter designed outside licensed activities; a public comment letter | Nothing asked |

### 6.2 Ideal customer profiles

**ICP 1 — Design partners and first measurement customers (from doc 07 §3.1; Tier A)**
- 250+ employees (Turkish enterprise) or 50–500 FTE Series B/C company where inference is cost of revenue.
- AI spend $100k–$5M a year (Turkish cohort, [EST]); $200k–$2M a year for AI-native companies (untagged).
- All three signals: an existing Azure/AWS/GCP commitment; an AI line drawn against it or a separate OpenAI/Anthropic order form; "the signer is not the consumer".
- Industries: banking and bank technology arms, telecoms, e-commerce platforms, airlines and travel, large retail and holding-group technology arms, mobile gaming, AI-native scale-ups.
- Buyers: CTO/CIO (sponsor), Finance Director/FP&A (holds the number), Head of Cloud/Platform (holds consumption), category manager for cloud (holds the contract).
- Disqualifier: cannot grant read-only billing access within 30 days.
- The ICP in one sentence: they "signed a multi-year cloud EA in 2024–25 with an AI allocation bolted on in 2025–26, sized by someone extrapolating a pilot, and nobody owns the expiry date" (doc 07 §3.1).

**ICP 2 — Holders with something to transfer (doc 07 §3.2–3.3; doc 20 §7)**
- Commitments of $5M+, AI-attributable spend $1M–$50M a year; often locked to a model (Azure PTU, Bedrock PT).
- Triggers: renewal 90–120 days out; quarter-end true-up; a model deprecation orphaning a model-locked reservation; mergers duplicating commitments; from 2027, repricing after the next GPU generation.
- Only commitments with **120 or more days remaining** until consent cycle times are known (BRIEF §8).
- Customers of the GPU clouds, not the clouds themselves: "Your supply is not CoreWeave — it is CoreWeave's customers." (doc 01 S3)

**ICP 3 — Buyers (doc 13 Tension 4; doc 07 §3.4)**, ranked by confidence:
1. Companies we measure that turn out to be long one capacity and short another; once measured, they would already be on the platform, so acquisition cost would be near zero (hypothesis) — High.
2. Providers and GPU clouds as natural buyers of back-capacity ("Offtake is the most important word in all of AI") — High.
3. CFOs who want price certainty — Medium.
4. Emerging-market buyers — Low: "do not build the GTM on it yet".
Pairing 1 and 2 makes the early market "not speculator-dependent".

**ICP 4 — People and tiny companies (founder decisions 25 Sep and 9 Oct 2026).** Individuals and one-person companies with their own provider accounts. The corpus excluded them from early sales; the product now supports them. Their value proposition has not been written by the founders (see §25). Personal accounts can offer and buy on test services with provisional legal texts; a production build refuses them until counsel approves the texts (ADR-0017 §2 Q1).

**ICP 5 — AI providers**, in order of approach (BRIEF §10): Microsoft/Azure → specialist GPU clouds (first arm's-length transfer) → OpenAI → Google → AWS (data only) → Anthropic (stage 0).

**ICP 6 — Price-data users (later):** procurement teams that use a reference as a negotiation benchmark (including companies whose treasury policy forbids derivatives), finance teams, listed-contract venues, GPU clouds (doc 02 §9).

### 6.3 Who it is not for (stated out loud)

Not a measurement prospect: no commitment and under $150k a year of on-demand spend (refer them to a gateway) — individuals and tiny companies may still offer a commitment or buy as themselves; fully self-hosted on owned hardware; grey-market sellers of any kind; anyone asking for future-dated delivery; anyone wanting leverage or a price view.

---

## 7. Market

### 7.1 Definitions and figures

| Layer of the market | Figure | Tag and source |
|---|---|---|
| **TAM — total inference economy, 2026** (API sales plus self-hosted reserved capacity) | **~$85B** | [HARD] per doc 06 §3; untagged in doc 02 §2.1; not rated by doc 12 |
| Merchant LLM inference revenue, 2026 | $55–80B (mid $65B) | [HARD] per doc 06; untagged in doc 02 §2.1 |
| Inference market, 2030 | $250–400B | [HARD] per doc 06; untagged in digest |
| Whole AI compute market, 2030 (ceiling, not forecast) | $2.3T | SECONDARY (BCG), doc 12 §2 |
| **SAM — economic: stranded committed capacity** | **$5.5–8.1B** (mid ~$6.8B) | [EST]-derived, doc 02 §2.2 |
| SAM — legally transferable today | **$0.5–1.5B** (mid ~$1.0B) | [EST]-derived, doc 02 §2.3 |
| Locked by contract, not economics | $4.0–7.6B (~85%) | derived, doc 02 §2.3 |
| Value of each percentage point converted from locked to transferable | $40–76M of notional a year | derived, doc 02 §2.3 |
| SOM year 3, top-down (Layer 2 only) | ~$23.8M (3.5% penetration × 10% take; digest band $11–34M) | **Assumption, "aggressive"**, doc 02 §2.4; doc 06 §3 says treat it as a year 4–5 ceiling |
| Enterprise generative-AI spend | $11.5B (2024) → $37B (2025); foundation-model APIs $12.5B | SECONDARY (Menlo), doc 12 §2 |
| AI-optimised IaaS | $21.53B (2025) → $42.28B (2026) | untagged (Gartner via digest), doc 02 §2.1 |

**How the SAM is built** (doc 02 §2.2): $85B × ~30% pre-committed ([EST], blended judgement) = $25.5B committed × 20–30% unused ([EST], anchored on Flexera's 29%) = $5.1–7.7B, plus ~$0.4B of prepaid commitments whose terms permit transfer and that would otherwise lapse ([EST]) = $5.5–8.1B.

**Rules for using these figures:**
- Lead with the **smaller** number. "Defend the smaller figure: a skeptic assumes you inflated." (doc 02 §2.5) Report penetration against the legally transferable pool ($0.5–1.5B) first — "the number that binds" (doc 06 §3).
- Never pitch "10% of $85B": that is the providers' revenue, and most intermediation of it is contractually void (doc 02 §1.1).
- Present the 3.5% year-3 penetration as aggressive. The v2.1 model itself plans far less (§10).
- The top-down cross-check "dark value" figure ($140B a year) is not the serviceable market; do not quote it (doc 10 §6).
- The largest top-down anchors in the corpus (Microsoft's $329.1bn of leases not yet commenced; Meta's $278.99bn plus $349.31bn of non-cancellable commitments; CoreWeave's $60.7bn of remaining performance obligations) are **UNVERIFIED** in doc 12 and stay internal until re-checked against the filings.

### 7.2 Segments

| Segment | Profile | AI spend | Role |
|---|---|---|---|
| A. AI-native scale-ups | 50–500 FTE, Series B/C | $200k–$2M a year | Fast first customers |
| B. Committed enterprises | Large enterprises with big cloud commitments (76% of large enterprises spend over $5M a month on public cloud, untagged) | $1M–$50M a year AI-attributable | "The revenue segment" |
| C. Turkey/MENA beachhead | Firms with existing Azure/AWS/GCP commitments | $100k–$5M a year [EST] | "The learning segment" |
| Holders and buyers | As in §6.2 | — | The transfer side |
| Price-data users | Procurement, finance, venues | — | Later licensing |

(doc 02 §9; doc 07 §3)

### 7.3 Geography

- **Turkey is the beachhead, the proving ground and the cost base — never the market.** Turkey's whole 2026 LLM API spend is ~$32–80M ([EST], doc 02 §2.6); say that number first. Turkey offers in-person access to buyers, an audit-shaped product for a market where legal uncertainty slows adoption, a regulator template (EPİAŞ: physical spot first, derivatives years later) and a cost base that makes the measurement phase survivable (doc 07 §10).
- **Then MENA and the Gulf** through one partner; **the US** through Y Combinator and US AI-native companies; the US is also where the providers, the CFTC and the listed-contract venues sit.
- Turkish ecosystem context (all untagged, doc 07 §4; digest §K): 114 technoparks, 13,000+ startups, 1,700+ R&D centres; Q1 2026 startup funding $559M, more than 7× Q1 2025; 24.1% of Turkish firms with 250+ employees use AI. The claim that over 60% of Turkish non-adopters cite legal uncertainty is **UNVERIFIED** (doc 12 §2).

---

## 8. Competition and differentiation

> Every competitor fact below comes from the 26 Aug 2026 research and sits on doc 12's UNVERIFIED blocklist unless marked otherwise. Use the structure in decks; re-verify any name, figure or date before it appears publicly. Public rule: never name or argue with Touchmark, Silicon Data or Ornn first (doc 17 §9; doc 14 §6).

### 8.1 The competitor layers

| Layer | Who | What they own | Where Exchange of AI stands |
|---|---|---|---|
| Routers and gateways | OpenRouter (reported acquired by Stripe), Portkey, LiteLLM, Vercel and Cloudflare gateways | The live request; routing priced at or near zero | Not a router; never competes on routing (doc 01 L6) — UNVERIFIED facts |
| Grey-market relays | Relay sites selling AI access far below list | Price, from stolen or abused supply | A fraud channel, not a competitor; Exchange of AI sells recourse, provenance and legal defensibility, never price (doc 08 §0) — UNVERIFIED facts |
| Forward contracts | Touchmark (reported YC S26, launched 14 Aug 2026): forwards on named-model token volumes, supply from providers' idle GPUs | The supply side, contracts legal at origination | "The layer beneath": they need a settlement reference and independent delivery checks; their transfers could one day feed a reference price (V3 §4) — UNVERIFIED facts |
| GPU price series and futures | Silicon Data (CME futures announced, pending review — VERIFIED); Ornn (ICE futures announced — UNVERIFIED) | Published GPU rental indices | Their series rest largely on posted rates or GPU rental only; Exchange of AI builds on completed, evidenced transfers of committed capacity |
| GPU order books | SF Compute (node-hour order book) | Physical GPU rental | Proof that brokered-then-automated compute markets work; different object — UNVERIFIED facts |
| FinOps tools | Finout, Vantage, CloudZero, Flexera | Cloud cost visibility | Sits beneath them as "the commitment layer"; the most likely fast follower on measurement — "the thinnest defensive claim … do not oversell it" (doc 02 §4d) |
| The providers themselves | AWS (capped, now banned for third parties), others hostile to transfer | The underlying service and the transfer clause | The largest risk; the counter: "a provider cannot credibly publish the price of its own product", and no single provider can serve a customer long one provider and short another (doc 02 §4e; doc 19 §3) |
| Verification specialists | Vectoral (fingerprints and blocks unauthorised traffic for providers) | Detection | "Partner, not competitor" — a proposal, not a relationship (doc 08 §9.9) |

### 8.2 Analogues from other markets (what each proves)

| Analogue | Lesson for Exchange of AI | Tag |
|---|---|---|
| **AWS RI programme** (12% of upfront; $50,000 lifetime seller cap; third-party transfers banned June 2025) | Providers will bless a capped transfer route; "read the caps to learn whether you are being offered a business or a feature" | SECONDARY (fee and cap), doc 12 §2.3; the June 2025 ban is untagged (doc 19 §1) — check against AWS documentation |
| **StubHub** (FanProtect; Major League Baseball's official partner from 2007; FY2024 ~20.4% take on $8.68B GMS) | Underwrite trust yourself; issuers go hostile, then co-opt, then compete | SECONDARY, doc 12 §2 |
| **Electricity: Nord Pool, PJM, EPİAŞ** | A non-storable good trades once time and place are in the contract; physical spot first, derivatives years later (EPİAŞ: balancing 2006 → futures 2021) | SECONDARY (EPİAŞ, PJM), doc 12 §2 |
| **EU emissions trading** | A synthetic commodity needs measurement before the market, a title registry and a reason to buy | SECONDARY, doc 12 §2 |
| **The Baltic** (London's shipping-price institution: a panel of shipbrokers; acquired by SGX in Nov 2016) | A credible price comes from an independent panel; monetise data and licensing, not flow | SECONDARY (history); revenue and price [SOFT] |
| **Arbinet** (telecom minutes) | The best design still lost to disintermediation and grey routes; measure quality, avoid per-unit fees on a falling price | UNVERIFIED |
| **IPv4 address transfers** | Liquidity flows to the registry that permits transfers — the core provider argument | UNVERIFIED |
| **Bandwidth trading 1999–2002** | The failure case: no standard unit, no delivery, no price | UNVERIFIED |
| **Gift cards and airline miles** | Do not build a business on a bearer credential the issuer can revoke | analytic |
| **Futures history** | 64% of financial futures launched 1975–1982 failed (Deborah Black, not Fischer Black); liquidity is "a consequence rather than a cause of contract success" (Bank of England) | SECONDARY, doc 12 §2 |

### 8.3 Why this approach wins

1. **Demand-side origination.** Almost everyone else starts from supply (idle GPUs, provider capacity). Exchange of AI starts from what buyers already committed to and will not use — a book nobody else holds (doc 02 §7).
2. **Nothing transfers through T&E.** The provider delivers under the buyer's own agreement, so no provider clause is engaged and no money or key sits with T&E. That is the difference from the grey market and from a credit platform (doc 03 §7).
3. **Prices from transactions, not posted rates.** A completed, provider-consented, arm's-length transfer is the highest-ranked input under international benchmark principles; "Ten real prints beat ten thousand posted rates." (V3 §2)
4. **Governance first (planned).** A separately governed price administrator, an oversight committee with an independent member, information barriers and a staff trading ban — to be written while the company is small, because "retrofitting reads as remediation" (doc 13 Tension 5).
5. **A cross-provider position.** A provider can build its own transfer route; it cannot serve a customer across providers or credibly publish its own price (doc 19 §3).
6. **Cost base.** An Istanbul team makes a long measurement-and-desk phase survivable; the model's 86-person plan costs about what 30 US heads would ($15.3M of people cost over 48 months, untagged, doc 09; v1 plan, not restated — internal only).

### 8.4 Honest weaknesses

- **A head start, not a moat.** "At seed stage the defensibility is an eighteen-month head start on a compounding dataset and a sequence nobody else is running — not a structural barrier." (doc 02 §8)
- FinOps tools can ship commitment tracking; the forward-contract players can add demand-side origination; any provider can bless its own capped route.
- **No provider has consented to a transfer yet** (doc 04 §10, gate 9, as of 26 Aug; nothing later records a yes). The provider benefit ("transferability makes customers commit more") is a hypothesis, unmeasured for AI commitments (doc 19 §1).
- The first prices will come slowly; below five transactions from three unrelated pairs every figure is only an assessment.
- The team is two people, pre-revenue, pre-incorporation, without counsel engaged.

---

## 9. Business model

### 9.1 The money story in one sentence

"We sell measurement now, transfers next, and licence the price forever." (adapted from doc 10 §1; the 26 Aug measurement-first order) For the transfer-led product: **a fee when a transfer completes, then a measurement subscription (once billing is built), then a licence for the price.**

### 9.2 Every revenue line

| Line | What is charged | Who pays | Level | Tag and source | Status |
|---|---|---|---|---|---|
| **Transfer fee — arranged by the desk** (Mode 1) | % of the slice's face value (units × committed rate), on success only | Holder | **10%** | [EST — FOUNDER INPUT], doc 20 §6 | "Not final" on screen |
| **Transfer fee — request for quotes** (Mode 2) | % of face value | Holder | **8%** | [EST — FOUNDER INPUT], doc 20 §6 | Not final |
| **Transfer fee — posted offers** (Mode 3) | % of face value | Holder 8%; buyer 2% only with a buyer-facing benefit (execution assurance, faster consent) | **8% + 2%** | [EST — FOUNDER INPUT], doc 20 §6 | Not final; posted offers became the default in the product on 9 Oct 2026 (ADR-0015). Counsel to confirm that a buyer fee does not make T&E the buyer's agent (ticari temsilci / PSD2 Art. 3(b)); if it does, the buyer fee is not charged (§25 Q29) |
| Provider share (native integration only) | Share of the holder's fee on that provider's instrument | Paid by T&E to the provider | ≤50% of the seller fee | [EST — FOUNDER INPUT], doc 19 §4 | Later (model from M24) |
| **Recovery work** (internal reallocation, restructuring) | % of documented value recovered against a frozen, customer-countersigned baseline | Customer | **15%** | untagged, BRIEF §7; doc 07 §3.2 (band 10–20%) | Designed |
| **Measurement subscription** (Register) | Monthly platform fee + basis points on AI spend under management | Company | Free 30-day assessment; Team $1,500/mo; Business $3,500/mo (12 bps above $5M); Enterprise $8,500/mo floor (8 bps, min $150k/yr) | untagged, doc 06 §1 | Billing not built; Scenario B alternative prices it at ×0.4 (e.g. ~$1,400/mo Business) |
| **Price data and licences** (reference prices, later) | Terminal seat $1,400/mo; data feed $45,000/yr; redistribution $180,000/yr; settlement licence $420,000/yr + $0.035 per contract; procurement report $12,000/yr | Data users, venues | as listed | [SOFT], doc 06 §1 | Years away |
| Aggregated stranding data / provider data briefings (from ≥5 tenants) | — | Providers | — | PROJECT-BRIEF §1 (Layer 0 telemetry licence); notes-product §10 | Designed; not priced; the first, free rung of the provider ladder — not a revenue line yet |
| Standardised form (2·2) | Planned fee on executed notional of the later standardised form, operated with or through a registered venue: 9.2% → 8.2%, net of a delivery-assurance levy (40 bps per side, ~80 bps total; basis to confirm — internal); annual participant fees $4,000 (seller) / $2,400 (buyer) | Participants | as listed | [MED]/[EST], doc 06 §1; 06-v2; doc 08 | Not before M31; not built |

**Superseded:** the 26 Aug venue schedule of 6% buyer / 3% seller and the desk band of 10–20% as the market fee (doc 06, doc 10 FAQ 11) are replaced by the 14 Sep schedule above.

**Fee rules (doc 20 §6; app):** a schedule, not a negotiation — the fee is never reduced to win a listing; the base is face value, so the fee works when prices are negative and the provider can verify it; invoiced separately, never taken out of the price, never a spread, never earned on float; Turkish residents invoiced in lira by the Turkish entity; the first three transfers may be fee-waived with the waived fee logged [FOUNDER INPUT]. Built landing copy: "The seller pays a share when a transfer completes. Nothing is charged before that." Whether KDV (Turkish VAT) is added on top is pending (ADR-0017 decision 12).

### 9.3 Unit economics (from the 26 Aug model; still the best available)

| Measure | Value | Tag and source |
|---|---|---|
| Gross margin at scale by line | Measurement 83%; recovery work 69%; standardised venue 71%; price data 92% | untagged, doc 06 §1 |
| Gross margin of the transfer market (2·1) on direct costs | ~95% | model, 06-v2 §1 |
| CAC (year 3) | $23.2k; **$26.1k loaded with 20% of engineering — use the loaded figure externally** | model, doc 06 §2 |
| Gross-margin payback | **Year 3: 9.0 months with 20% of engineering loaded (flat 75% GM) — use this externally.** Year 2, unloaded, at the model's own margin: 8.2 months | v1 model, doc 06 §2 |
| Net revenue retention | 111% | [SOFT], doc 06 §2 |
| Measurement blended ACV | $38.6k (M24) → $55.3k (M48) | [MED], doc 06 §1 |
| Recovery engagement | $380k → $750k value recovered; fee $57k → $113k; 10–16 weeks scan to fee | [SOFT]/[MED], doc 06 §1 |
| Slice face value | $200k → $500k ("the largest single unknown … ten slices replace it") | [EST], 06-v2 §2 |
| Slices per desk FTE per month | 0.3 → 1.5 | [EST], 06-v2 §2 |
| Cost of a free assessment | ~$1,200–2,500 loaded for the first scans; under $400 at steady state | estimate, doc 07 §6.1 |

### 9.4 Pricing principles

1. Measurement is "priced to be bought, not maximised": Register Business at a $5M AI budget is 0.84% of spend, below the 1–3% FinOps convention ([SOFT] benchmark) (doc 06 §1).
2. Never promise a percentage cut in cost; show the customer's own number from its own data, with the method.
3. Never price the platform fee below its tier; design-partner terms capped at six, with aggregated, anonymised data rights in the standard contract from day one.
4. No multi-year prepayment deals (that would sell the very instrument the company warns against).
5. Fees on success; nothing charged before a transfer completes.
6. T&E never quotes a provider a price, or a percentage below its own price. The slice price is set by the holder and the buyer within the allowed price range; it is a market outcome, not a concession T&E grants, and it is never published individually (adapted from doc 19 §4; doc 07 §7.3)

### 9.5 The structural point investors will ask about

A completed transfer happens once; it has no turnover multiplier. Transfers are "a StubHub-shaped market, not a CME-shaped one" (doc 20 §1). The part that can grow with turnover is the price: subscriptions, redistribution and, much later, settlement licences. The venture case is the reference price; the transfer and measurement business is what makes the price possible and pays the bills on the way.

### 9.6 The provider's business case (for the provider deck)

ΔProvider = uplift × margin + overflow recaptured + renewal change × lifetime value + fee share − forgone breakage − forgone on-demand premium − operating cost (doc 19 §7). "The term that decides the sign is U [the commitment uplift], and U is the one number nobody has." State the evidence status in every room: the uplift mechanism is documented in ticketing (StubHub and MLB, SECONDARY, doc 12 §2.3); the IPv4 address-transfer half of the argument is UNVERIFIED — internal only until the ARIN/RIPE statistics are checked (doc 12 §3 item 12); "it has not been demonstrated for AI commitments", and AWS's cap and later ban are evidence against it — or evidence that transfers carried fraud (doc 19 §1). It is measured from the first customer against a control group, because it "cannot be backfilled". Never show a provider an illustrative P&L with numbers in it.

---

## 10. Financials

### 10.1 Which model

**Model v2.1, Scenario A, 14 Sep 2026** ("the base case"; summarised in BRIEF §11 and 06-v2 §5). Month 1 = September 2026; month 48 = August 2030. All figures are model output on [EST] inputs — a plan, not a forecast and not results. It supersedes the 26 Aug v1 model in docs 01, 06 and 10 (year 3 $7.85M, $43.5M run-rate at month 48, peak burn $307k, EBITDA-positive month 34); those numbers must not appear anywhere.

What changed in v2.1: the old single venue was split into the transfer market (2·1, from month 2) and the standardised venue (2·2, moved to month 31, from month 19 in v1 and month 25 in v2.0); the delivery-assurance levy (correction A1) was applied; a Scenario B (low-price measurement) and an uplift sensitivity were added.

### 10.2 The base case

| USD | Year 1 | Year 2 | Year 3 | Year 4 |
|---|---|---|---|---|
| Measurement (Register) | 129,834 | 961,556 | 3,269,313 | 7,865,631 |
| Recovery work (desk) | 59,583 | 468,547 | 1,614,461 | 3,834,465 |
| Transfers (2·1) | 146,451 | 673,323 | 2,702,678 | 6,071,328 |
| Standardised venue (2·2, net of levy) | — | — | 93,380 | 2,075,464 |
| Price data (later) | — | — | 719,025 | 4,344,493 |
| **Total revenue** | **335,868** | **2,103,426** | **8,398,857** | **24,191,381** |
| Gross margin | 67.5% | 73.5% | 80.4% | 83.4% |
| **EBITDA** | **(592,051)** | **(1,824,997)** | **(871,799)** | **7,433,722** |

(model v2.1, 06-v2 §5)

| Headline | Value |
|---|---|
| 48-month revenue | **$35,029,532** |
| 48-month cumulative EBITDA | **+$4,144,875** |
| First sustained EBITDA-positive month | **M33** (May 2029), +$1k; +$107k by M35 |
| Peak monthly burn | **$227,457 (M19, Mar 2028)** |
| Lowest unrestricted cash | **$124,861 (M5, Jan 2027)** — one month before the planned YC money |
| Month-48 revenue run-rate | $35,444,196 |
| Transfers (2·1), 48 months | 232.9 slices, $98.2M executed face value, $9,593,780 revenue; zero fee revenue until M8 (first three fee-waived) |
| Standardised venue (2·2), 48 months | $2,168,843 |
| Cumulative slices | 8.3 by M12; 34.6 by M24; 103.3 by M36; 232.9 by M48 |
| Monthly revenue waypoints | M12 $89k; M24 $307k; M36 $1.14M; M48 $2.95M |
| Unrestricted cash waypoints | M12 $6.81M; M24 $4.98M; M30 $18.0M; M48 $24.7M |
| Without the Series A | Cash never falls below $3.9M from M28 on — "the base model never needs it to survive" |

Pitch guidance from the source: "233 consented transfers by M48" is "a stronger line than '$133M cleared notional' and it is a smaller number"; do not quote a venue-notional figure (06-v2 §9).

### 10.3 Scenario B and sensitivities

| Case | 48-month revenue | 48-month EBITDA | EBITDA-positive |
|---|---|---|---|
| **A — base** | $35.03M | +$4.14M | M33 |
| B — measurement at ×0.4 price, ×1.3 customers, ×1.2 slices | $33.94M | +$2.07M | M35 (peak burn $247k at M25) |
| B break-even (×1.5 customers ≈ 36.8% scan-to-paid) | $36.27M | +$4.03M | M34 |
| A with commitment uplift U = 15% | $36.39M | +$5.18M | — |
| A with U = 35% | $38.20M | +$6.56M | — |
| A with slice productivity ×0.5 | 2·1 revenue $4.76M | +$0.52M | M37 |
| A with slice productivity ×2.0 | 2·1 revenue $19.25M | +$11.38M | M28 |

Decision rule (06-v2 §3): run A; switch to B only if the first 30 free assessments convert to paid at 37% or more, or if attested inventory is what wins native integration with a provider. "Do not present B as the financially better path, because on these inputs it is not." Uplift U is a hypothesis and is not in the base.

### 10.4 Key assumptions (where the model is guessing)

| Assumption | Value | Tag | Replaced by |
|---|---|---|---|
| Free-assessment-to-paid conversion | 24.5% (bear 13.5%, bull 32.5%) | [SOFT] — "largest swing, weakest evidence" | The first 30 assessments |
| Slice face value | $200k → $500k | [EST] | The first ten slices |
| Slices per desk FTE per month | 0.3 → 1.5 | [EST] | Measured hours-to-close |
| Holder fee | 10% (desk), 8% (RFQ, posted) | [EST — FOUNDER INPUT] | Founder decision |
| Buyer fee | 2% from M25 (posted mode) | [EST — FOUNDER INPUT] | Founder decision |
| Provider fee share | 50% of holder fee on native instruments from M24 | [FOUNDER INPUT] | Provider negotiation |
| Recovery value per engagement | $380k → $750k | [SOFT] | First five engagements |
| Price-data subscribers | 110 at $48k by M48 | [SOFT] | First five paid data conversations |
| Turkish fully loaded salaries | $50–62k a year | [SOFT] | Two real offers |
| YC terms | $500k at M6, cash-flow assumption only | UNVERIFIED (2026 YC deal not confirmed) | ycombinator.com/deal |

### 10.5 Known corrections and caveats (say them before you are asked)

- Corrections A2 (holder supply decays over time), A4 (desk recoveries and transfers overlap), A5 (buyers hard-coded at 3.1× holders) and A6 (desk pay design) are **not built into the model**; A1 (the levy) is. A2 and A4 are further haircuts: in v1 they and A1 together took "roughly a fifth off" the modelled venue take in the mid case, and doc 06 expected a rebuilt v1 model to "come out below" its figures. Their size against the v2.1 transfer market (2·1) is not yet computed. A per-tranche rebuild is owed before a Series A.
- **Fee timing:** the model applies the 10% holder fee until M13 and the 2% buyer fee from M25; the product has defaulted to posted offers since 9 Oct, so today's schedule (8% + 2%?) is a founder decision (§25 Q17) and model revenue timing may shift.
- **The price-data line was copied unchanged from v1**, although the venue moved twelve months later; operating costs were not re-timed either. Internally inconsistent until rebuilt.
- **No FX model** (lira cost base, dollar revenue) — "the biggest gap on the cost side"; no working-capital timing; no catastrophic delivery-failure event.
- The seed use-of-funds wording in doc 10 ("24 months to venue GA") no longer matches the plan (seed at M12 + 24 = M36, against a venue at M31).
- The 86-person headcount plan behind the costs (2 at M1, 11 at M12, 37 at M24, 65 at M36, 86 at M48) was written for the v1 venue timing and has not been restated.
- The model assumes a first transfer in M2 (by 23 Oct 2026); no source confirms it.

### 10.6 Cost base (v1 model; not restated — internal only)

48-month total spend $31.76M: people $15.30M (48% of spend; 68% of operating expense), legal and compliance $2.03M ("the one place not to economise"), payment processing $2.75M, marketing $2.38M, audit/accounting/insurance $1.24M, delivery-guarantee loss provision $1.48M, platform infrastructure and variable desk delivery $1.03M, surveillance prober inference $911k, other operating $4.63M (all untagged, doc 06 §4; doc 09). Founder pay $2,500 a month each until the seed (doc 09).

---

## 11. Status and proof

### 11.1 What exists today (13 Oct 2026)

**A complete product, built and tested, running on test services.**
- Customer areas: Home, Commitments (measurement), Market (sell and buy), Prices (charts), Spend and signed reports with PDF, Settings (people, departments, connections, payments, agreements, passkeys and two-step sign-in).
- A provider portal where an AI provider approves or refuses a transfer in writing and records delivery.
- Internal areas for the T&E desk, compliance (waitlist approvals, four-eyes payout changes, source-declaration reviews, KYB), a separately permissioned index administration with an independent oversight chair, an admin area, and a read-only regulator view.
- Public pages: landing page, prices, a series page, method page ("the honest version of an index prospectus"), contact, waitlist, provider enrolment, a weekly-prices e-mail sign-up, and four legal pages awaiting counsel.
- Built and tested end to end in **English and Turkish**; runs on the real date (build measurements, untagged).
- **Demo:** eight fictitious organisations and 20 people show every account type, a provider, the T&E staff, the index team and a regulator; one transfer runs start to finish in ten steps; a 21-step, 20-minute walkthrough covers every seat. User guide (edition 2) and demo-account PDF exist on the founder's desktop.
- **Earlier marketing site** (built 28 Aug 2026, measurement-led): "Four numbers your finance team does not have." Its footer states: "Exchange of AI does not operate a trading venue, does not publish an index, and holds no client funds and no credentials with write access."

### 11.2 What runs on test services

| Area | Chosen vendor | State |
|---|---|---|
| Payments (USD / TRY) | Stripe Connect / iyzico, split-payment model: a licensed processor will hold funds, T&E only instructs | Mock; no real money moves until payments go live |
| Identity, KYB, sanctions | Sumsub | Stubbed until identity goes live |
| E-mail and alerts | An e-mail provider and on-call tools | Stubbed until deployment |
| Provider connections | Anthropic and OpenAI admin APIs; Azure, AWS, GCP read-only grants | Synthetic test data until provider data goes live |
| Invoicing | Stripe Invoicing; Paraşüt for Turkish e-invoices | Stubbed until payments go live |
| Hosting | EU (Frankfurt) | Not yet deployed |
| FX rates (TCMB with ECB cross-check); first-party e-signature | — | **Live-ready**, waiting only for the switch |

Connect list: 49 rows — 0 live, 2 live-ready, 2 sandbox-proven, 45 mock (ADR-0017 §3).

### 11.3 What waits on whom

| Waits on | Items |
|---|---|
| **Founder decisions** | Domain; hosting region confirmed; whether Turkish payees can be paid in USD; who carries payment disputes and negative balances; automatic refund at day 28; accountant and e-invoice integrator; KDV on the fee; final fee rates and the first-three waiver |
| **Accounts (founder creates)** | Hosting, database, monitoring, AWS, e-mail, Sumsub sandbox, Stripe and iyzico sandboxes, Paraşüt test company, T&E's own provider accounts |
| **Companies** | The US and Turkish companies, with bank accounts (F25) — "nothing incorporated yet" |
| **Counsel** | Privacy, terms, KVKK and cookie texts; personal-user legal texts; İYS and VERBIS registrations; Decree 32 and KDV positions; whether "instructing is enough" under Law 6493 for the iyzico split-payment model; Turkish banned-word list |
| **Providers** | Written consent to the first transfer; pilot data for strong ownership checks |

Path to live, in three steps (§16.3; ADR-0017 §3): deploy → identity and payments live → provider data live, one connection at a time. No dates are set.

### 11.4 The honest traction line

**Use this sentence:** "Pre-revenue and pre-launch: the product is built end to end in English and Turkish and runs on test services; companies, provider consent and live vendors come next."

What is **not** there, per every source: no customer, design partner, LOI or paid pilot is named; no transfer has closed and no provider has consented; no real price has been published (the demo shows "Index" on fictitious seeded trades — never present it as real data); no waitlist or enquiry counts are reported; no company is incorporated; no counsel is engaged; the CFTC letter's filing (target 13 Oct 2026) and the first transfer (target 23 Oct 2026) are unconfirmed. If the founder confirms any of these, replace the sentence — the strongest available line becomes "One closed transfer. Both sides signed. The provider consented." (doc 10 §1, adapted; only if true).

---

## 12. Go-to-market

**Current position (transfer-first, §0.5):** product headline = transfer; sales motion = a free read of the AI bill (once we connect live) as the door to a transfer; measurement subscription once billing is built. §12.1 is the 26 Aug corpus sequence, kept for its method.

### 12.1 Sequence (26 Aug corpus; measurement-first)

1. **Founder-led, company by company.** "Exactly one channel produces revenue at this stage, and it is the founder's calendar." (doc 07 §4) Ten discovery conversations a week; a 120-name target list growing by ~40 a week.
2. **Lead with a free, read-only assessment** (30 days, four numbers in writing, no obligation, revocable in one click); land on measurement at $3,500 a month or an honest no; expand into recovery work and transfers.
3. **Arrange the first transfers by hand.** A first transfer "does not require software — it requires a phone": a stranded commitment, a counterparty who needs capacity, and the provider's written consent for that one deal (doc 14 §0). "Take the smallest deal that closes."
4. **Move from desk to request-for-quotes to posted offers** per instrument; in the product, posted offers are already the default (ADR-0015).
5. **Providers, in order:** Azure (partner programme), specialist GPU clouds (the first arm's-length transfer, months 2–4), OpenAI, Google, AWS (data only), Anthropic (stage 0). Provider integration deepens from consent per transfer (Phase A) to a partner channel (Phase B) to a native feature (Phase C).
6. **Publish a stranding report** at N ≥ 20 assessments (first edition planned Q1 2027) and a methodology consultation before any reference price; "never publish below N=20".
7. **The manual phase ends** when commitments can be ingested without a conversation and repeat counterparties make posted offers less costly than a phone call. The test for "isn't this consulting?": **"Does the tenth deal cost less to close than the first?"** — hours-to-close and cost-to-onboard are tracked from deal one.

### 12.2 First targets (outreach targets, not customers)

| Wave | Segment | Examples named in doc 07 §5 |
|---|---|---|
| 1 | Istanbul AI-native and gaming companies | Dream Games, Peak, Rollic, Spyke, Bigger Games; funded Turkish AI companies |
| 2 | E-commerce, travel, retail, holding-group technology arms | Trendyol, Hepsiburada, Getir, Turkish Airlines' technology arm, Pegasus, LC Waikiki, Koç, Sabancı, Eczacıbaşı, Zorlu, Doğuş technology companies |
| 3 | Banking and telecoms (slow; start early) | Garanti BBVA, İşbank/Softtech, Akbank, Yapı Kredi, Turkcell, Türk Telekom, Vodafone Türkiye |
| 4 | MENA/Gulf through one partner | UAE, Saudi and Qatar groups listed in doc 07 §5 |
| 5 | US through YC | the YC batch (accelerator cloud allocations with 12-month expiry), then YC-alumni AI companies |

Never present these names as clients or partners. 25 named assessments land roughly six paying customers at 24.5%; twenty customers need ~82 assessments (doc 07 §5).

### 12.3 Channels

| Channel | Role | Read |
|---|---|---|
| Founder-led outbound | ~90% of early pipeline | The only one that works now |
| AI/FinOps consultancies | Referral (15% of first-year measurement revenue) or co-delivery (40% of the recovery fee) | Highest-leverage partner channel |
| Cloud partner programmes (Azure CSP indirect tier, $1,000 trailing revenue to qualify) | Business development, not sales | Puts T&E inside Microsoft's partner system |
| Technoparks and accelerators | Introductions, grants, credibility | Value is the R&D centres and corporate innovation arms |
| CFO and procurement communities | Slow to warm, best converting | From month 4 |
| Regulatory positioning (CFTC letter, method page) | Credibility, not leads | "The CFTC letter is worth a year of blog posts" |
| Self-serve / developer-led growth | None for measurement before 2028 | "Say it out loud before an investor asks" — though the product now has a self-serve sign-up for individuals |

**Not done, on purpose (doc 17 §9):** paid ads, Product Hunt, a "Show HN" launch, growth hacking or message bots, bought or scraped lists, booths, a Discord, a weekly editorial or marketing newsletter (the transactional weekly prices e-mail is permitted, §23.2), publishing the internal ~177,000-word strategy corpus, "building in public" with metrics, naming competitors, publishing anything called a benchmark, any cost-reduction percentage, marketing hires.

### 12.4 The discovery script

**Opening question (ask in the first 90 seconds, then stop talking):**
> "How much AI commitment do you hold, when does it expire, and can you tell me today how much of it you'll strand?"

Turkish: "Ne kadar yapay zekâ taahhüdünüz var, ne zaman doluyor ve bugün bunun ne kadarını kullanamadan kaybedeceğinizi söyleyebilir misiniz?" (TR draft, native review; adapted from doc 14)

"Nobody can answer. The silence is the demo." Then write four blank lines on the whiteboard — committed AI spend; expiry of the nearest tranche; projected consumption; projected stranded value and the date it dies — and close: "Once we connect live, we'll fill these in for you in thirty days, free, read-only. If any of them surprise you, we should talk. If none do, I'll leave and you'll have a report worth having."

**The ask:** "Let us read your AI bill for free and tell you what you are going to strand." The ask is "a credential, not a budget". Until we connect live (after incorporation and the first provider connectors), offer it as the next step and walk the prospect through the product on test data.

**The transfer-led variant (for the October product):** "Bring the commitment you won't use." (built landing copy) — holder conversation: "you have capacity you're going to lose; we think we can find someone who needs it and get your provider to sign off on the transfer. No recovery, no fee." (doc 07 desk outreach)

**The one permitted urgency line, Azure only:** "If you're holding an Azure reservation bought before February, you have one final exchange left under Microsoft's policy. Do you know what you'd spend it on? Once we connect live, we can tell you in thirty days, read-only, for free — and that is worth more before you spend it than after." (adapted from doc 07 §7.3; do not stretch it to other providers.)

### 12.5 Messaging by persona (doc 07 §7.2)

| Persona | The sentence |
|---|---|
| FinOps lead | "Your billing export shows what you spent. It does not show what you owe, what expires, or when. We add the three columns your tooling structurally cannot." |
| CTO / Head of Platform | "You're asked to forecast an unforecastable workload against a contract that punishes you for being wrong. We make the exposure visible so the argument is about data." |
| CFO / FP&A | "You hold a prepaid commitment with an expiry date and no owner. We'll tell you its value, its expiry, and the write-off if nothing changes." |
| Procurement | "You're renegotiating without knowing your own utilisation. The provider knows it. We'll give you the number before the meeting." |

---

## 13. Regulation, trust and safety

### 13.1 What the company is and is not

**Is:** a technology platform and an agent that measures commitments, arranges transfers that the provider performs, and is building a reference price for AI compute. "Separate the ledger from the money. Own the record of who holds what compute. Let a licensed party move every dollar. Take commission, never spread on float. Be the seller's agent, never both sides'. Do not offer leverage, escrow-as-a-feature, or a price you make yourself." (regulatory memo Part IV)

**Is not, by design:** designed not to be a trading venue, a derivatives market, a payment institution, an e-money issuer, a money transmitter, a broker-dealer, a crypto-asset service provider, a fund, or a holder of anyone's credits, keys or funds. Counsel has not yet confirmed the payments positions (Turkish Law 6493; US money transmission, including New York). "We are not licensed or registered with any financial regulator, in any jurisdiction, and we do not hold ourselves out as being." (marketing site /legal) Research, not legal advice: no lawyer has reviewed the corpus (doc 03 header).

**The regulatory thesis in one line:** it is a payments question, not a securities question — "does a balance ever sit in an account T&E controls, and does T&E decide when it moves?" Answer no, permanently (doc 03 §1).

### 13.2 The ten prohibitions (doc 03 §2)

1. Never hold credits on T&E's books. 2. Never buy, sell, move or hold API keys. 3. Never take custody of funds — no escrow, no float, no settlement account in T&E's name. 4. Never offer leverage, margin, financing, buy-now-pay-later, or a holdback beyond 28 days. 5. Never tokenise (no blockchain, ever). 6. Never pay holders in stablecoin or crypto. 7. Never let marketing suggest prices will rise or anyone made money. 8. Never sit in the token payment chain. 9. Never accept unidentified supply or take inventory because it is priced low. 10. Never run a pooled fund that buys compute with other people's money.

Further product invariants (BRIEF §9): consent before execution before settlement; non-interchangeable by construction and any request for future-dated delivery refused (the "forward-market tripwire": interchangeable listings + forward dating + a public price series = a forward market, a line crossed only deliberately, with counsel); no cash-settled instrument from this entity; lira for Turkish-to-Turkish transfers; T&E never principal; transfers involving related parties excluded from prices.

### 13.3 Posture by jurisdiction

**Turkey (doc 03 §4)**
| Regime | Position |
|---|---|
| Capital markets (SPK, Law 6362) | Spot transfers only from Turkey; a compute-price derivative would fall under SPK; marketing must never suggest anyone will profit from T&E's efforts, which is how a spot transfer could be recharacterised under Law 6362 |
| Payments and e-money (Law 6493; the regulator is the central bank, TCMB) | Never touch the money: a licensed Turkish payment institution will collect; T&E contracts as a technical service provider and instructs. Counsel to confirm that instructing is enough for iyzico's split-payment product. Licence capital thresholds (TRY 30M payment institution, TRY 80M e-money) are SECONDARY figures and change with revaluation |
| E-money "fork" | The unit is a right to one specific holder's capacity, never general-purpose scrip; never say "one credit, many providers" |
| AML (MASAK) | Not yet an obliged party; KYB and sanctions screening built anyway |
| E-commerce (Law 6563/7416) | ETBİS registration applies |
| Tax | Agent model: KDV on commission only; withholding characterisation (0% service vs 20% royalty) needs a written opinion |
| FX (Decree 32) | Turkish-to-Turkish service contracts must be in lira; cross-border in USD |
| Crypto (Law 7518) | Never on a chain; tokenising carries 3–5 years' imprisonment (SECONDARY) |
| Data (KVKK) | DPAs, 72-hour breach notice, VERBIS and cross-border standard contracts pending counsel |

**United States (doc 03 §5)**
| Regime | Position |
|---|---|
| CFTC | A spot transfer platform is not CFTC-licensed, but anti-manipulation Rule 180.1 (VERIFIED) reaches it once listed contracts settle against prices it influences: surveillance and staff trading bans built before needed. *CFTC v. Monex* (9th Cir. 2019, VERIFIED) governs "actual delivery": the buyer obtains control at the provider; no leverage or financing. Any financial contract only "with or as" a registered derivatives venue (a DCM), never to retail, never leveraged, never from Turkey |
| SEC (Howey) | Lowest structural exposure; "lost on marketing copy, not on structure" (*Munchee*); no market-making, proprietary trading, buybacks, price support |
| Money transmission | A licensed processor will move money; agent-of-payee terms (agent-of-payee covers about 22 states; New York has no clean exemption — counsel's opinion pending); a 50-state licence programme (~$1–3M, 18–36 months, ESTIMATE) is not needed while that holds |
| Export controls | Restricted-party screening at onboarding and nightly; delivery-region controls; separate counsel — specifics not yet defined |
| Unclaimed property | No stored balances, so Delaware escheatment is neutralised by design |

**European Union (doc 03 §6)** — monitoring, not compliance: no EU entity; non-tokenised, so MiCA does not apply (Art. 3(1)(5), VERIFIED); a cash-settled compute contract would be a MiFID II derivative — not offered; the e-money and limited-network tests are watched, and PSD3/PSR will tighten them; GDPR Article 28 DPAs for customers.

### 13.4 Fraud and risk controls

- **Refuse what cannot be traced.** Ownership attested at the provider through a read-only role ("A screenshot is not evidence. Possession of an API key is anti-evidence."); no promotional, trial or accelerator credits ever; a listing more than 60% below the reference for the same instrument is presumed stolen and refused at entry (state the baseline: legitimate prepaid capacity can already sit near 0.30× on-demand list) (doc 08 §2).
- **KYB tiers:** T1 buyers; T2 holders (owners ≥25%, sanctions and PEP checks, bank account in the entity's own name); T3 price contributors.
- **Caps:** one buyer at most 20% of an instrument's quarterly transferred units; card buyers capped at $25k a month until 90 clean days ([EST]); a 24-hour hold on the first payout to a new account; four-eyes on payout changes and on refunds under a halt.
- **Circuit breakers:** any named person with halt authority can halt; restoring takes two, never the person whose revenue is affected; a processor termination halts new transfers within 24 hours ("Do not attempt to route around it").
- **Transparency:** publish the process in full (provenance rules, rejection categories, the price-floor formula, appeals); publish outcomes quarterly with a lag; never publish thresholds.
- **Security:** read-only connections verified at connect time; refused inference keys; per-tenant encryption keys; a global kill switch tested quarterly; SOC 2 Type I planned at month 9 and the Type II report by month 16 (the only SOC 2 statement allowed); customer breach notice within 24 hours.
- **Inbound offers to sell credits** are logged and declined in writing — never informally.

### 13.5 Governance of the price (index)

- A **separately governed administrator** (planned name to be chosen; avoid "Benchmark" in it until a series is published unflagged) with its own accounts, staff and an independent chair. The later documents say "from month one" (D20 §9; BRIEF §8); month one has passed with no entity, so the working position is a dated separation plan now and the separate entity before the first published price point (OP GOV1). **Not yet incorporated.**
- An **oversight committee** with a majority independent of the platform and contributors, at least one member with no economic interest in volume, and a documented right to reject methodology changes; providers may hold a seat each but never a majority and never administer their own price.
- **Information barriers**, a written **staff trading prohibition**, desk staff barred from trading, related-party transfers excluded.
- **Publication threshold:** a figure is published unflagged only with at least five arm's-length transactions from at least three unrelated counterparty pairs, no pair above 40%, no contributor above 30% ([EST], BRIEF §8; doc 04 §8.3). Below it the figure is labelled an **assessment**. Three flagged days suspend a series point; twenty business days de-list it.
- **Never published:** a single transfer, party names, contracted rates, individual prices.
- **One series per exposure**, never a single settleable composite: "A single 'AI compute index' will fail exactly as a composite freight index failed" (doc 04 §8.1); a commentary-only headline is allowed, explicitly not settleable.
- **Input ranking:** completed, provider-consented, countersigned transfers rank first — "the reason this index can exist before the venue does"; Register usage telemetry is a volume weight only, never a price input (doc 04 §8.2).
- **Revisions:** a point may be revised once, within 48 hours, for a data error; never after a contract settled on it (doc 04 §8.5).
- **At launch every figure is an assessment** and must be labelled one (doc 04 §8.3).
- Methodology changes go to a 60-day public consultation; five-year audit trail; annual independent audit. Standards: IOSCO Principles for Financial Benchmarks; CFTC Appendix C to Part 38 (VERIFIED, confirm wording); EU BMR as the later authorisation path (unbudgeted).
- A later index licence to a listed-contract venue is the long-term goal, "with or through" a registered derivatives venue.

### 13.6 The CFTC comment letter

- **The proceeding:** request for comment on listing compute derivatives contracts; 23 questions; comments must be received by 20 Oct 2026 (docket facts [HARD] per INDEX and doc 11; doc 12: UNVERIFIED — re-verify verbatim before any public citation).
- **The plan:** file on 13 Oct 2026 in the name "Token and Exchange" — the founders' trading name; no company is incorporated yet, and counsel is to confirm the signatory (never describe T&E as an incorporated entity in regulator material; never the platform name, because "a federal filing headed 'Exchange of AI' asserts operation of a venue that does not exist"); answer only questions the company can support with data; ask for nothing except to offer data; describe measurement and price formation, "never the transfer venue".
- **Draft statement of interest (doc 11, verbatim):** "T&E is an early-stage company developing measurement and verification infrastructure for inference compute capacity. Our present work is instrumentation … We do not operate a trading venue, we do not publish a price index, we are not registered with the Commission in any capacity, and we seek no relief, interpretation, or determination in this proceeding. We hold no proprietary transaction dataset…"
- **Six positions:** compute capacity is not interchangeable along at least thirteen dimensions; "tokens" are unsuitable as a unit (the referent has a three-to-six-month half-life); price dispersion and disagreement between published series show an absence of price formation (supporting figures UNVERIFIED, doc 12 §2–3; cite only the CME/Silicon Data CEO quote until rebuilt); those who supply capacity also administer posted rates; a transaction-anchored reference price is achievable if broken down by grade, window, data class and region and labelled an assessment until data-sufficient; "The operative customer protection is verification of delivery, not disclosure."
- **Consistency:** doc 11 requires every company document to agree with this letter, whose statement of interest calls the present work "instrumentation". If it is not yet filed, the founder may add a flat, true clause (e.g. "We are also building software through which a commitment holder can request its provider's written consent to reassign unused capacity to another customer; no such reassignment has occurred."). If it is filed as drafted, the transfer product is described everywhere as "being built", never as current activity (§0.5; §25 Q28).
- **Status:** filing unconfirmed. Until confirmed: "we are filing / intend to file by 20 October". After filing: link the regulations.gov permalink; request a staff meeting after 20 Oct asking for nothing.

---

## 14. Risks and how they are handled

| # | Risk | How it is handled | Residual |
|---|---|---|---|
| 1 | **Providers refuse consent** repeatedly | Measurement needs no consent; consent is sought one transfer at a time from the account team that owns the renewal; lead with the provider's gain (renewal, shorter enterprise sales cycles); work instruments with a path (Azure, GPU clouds, OpenAI GC); offer a ladder, never exclusivity, custody or a licence to sell their capacity | Medium |
| 2 | **The 2027–29 stranding wave is renegotiated away** rather than stranded | Watched quarterly through four observables; if three move against for two quarters, venue hiring throttles to the bear curve; measurement and recovery remain "a real company" | High — "not fully mitigable" |
| 3 | **The price is never adopted** | Two named anchor institutions before publishing v1; methodology consultation; CFTC letter; a dated governance plan from month one; fallback named up front: "a good FinOps company with a good desk attached", sized at $30–50M revenue (doc 01; doc 13) | High |
| 4 | **A competitor's price series wins first** | Transaction-anchored inputs; independent governance; early regulator positioning | High (doc 08 #28) |
| 5 | **Read as a grey-market seller** | Nothing transfers through T&E; written consent before anything moves; a binding banned-words policy; public commitments; inbound offers declined in writing; any provider letter that casts T&E as selling providers' capacity triggers an immediate structural answer | Medium |
| 6 | **Payment processor withdraws** | Early risk conversation with the processor; a second processor (Adyen for Platforms or Trolley) tested by month 6; halt rather than route around | Medium (critical impact) |
| 7 | **Fraud incident** ("one fraud incident kills a venue") | Attestation at the provider; KYB; the 60%-below rule; caps; payout holds; four-eyes; incident templates and a 4-hour holding statement | Medium (critical impact) |
| 8 | **Securities reading via marketing copy** | One-page marketing-constraints policy signed by both founders before any campaign; CI copy lint in English and Turkish | Low, once the policy is signed |
| 9 | **Disintermediation** (parties meet and trade around the platform) | The consent template, evidence pack, KYB and price record exist only through the platform; repeat counterparties tracked | Medium |
| 10 | **Desk revenue pulls transfers away from the open book** | Route by type (volume problem → desk; price problem → posted offers); desk pay split between recovered value and routed volume | Medium |
| 11 | **Consent slower than a commitment's remaining life** | Only commitments with ≥120 days left until cycle time is known | Medium |
| 12 | **The 1 Feb 2027 Azure date passes with no transfer** | Work Azure holders first; the date is a wasting window | Medium |
| 13 | **Drift into a forward market** | Future-dated delivery refused in the product; the tripwire is crossed only with counsel | Low |
| 14 | **Still pre-revenue at month 18** | Recovery work and measurement revenue from M7–M8 | Medium |
| 15 | **FX** (lira costs, dollar revenue) | Named gap; FX policy owned by the controller from M25 | Medium |
| 16 | **Team capacity** (two people, three activities) | Founder rules: one owner per track; "every Friday cuts something" | High |
| 17 | **Payments perimeter** (counsel finds that instructing is not enough under Turkish Law 6493, or a US state, New York included, treats T&E as a money transmitter) | Never touch the money; counsel's opinion is a prerequisite of payments going live (§16.3); if instructing is not enough, licence capital of TRY 30M applies (SECONDARY) and the payment step is redesigned before launch | Open until counsel rules |
| 18 | **Provider revocation mid-transfer** (cease-and-desist or revocation during a contract) | T&E holds no credits or keys, so there is nothing to revoke from T&E; delivery is provider-to-buyer; a circuit breaker halts and notifies buyers within 4 hours when a revocation affects more than 20% of open notional (doc 08 TC2, CB4) | Medium (critical impact) |
| 19 | **Security breach of read-only credentials** | Read-only scopes verified at connect time; write and inference keys refused; per-tenant encryption keys; a global kill switch tested quarterly; customer notice within 24 hours (doc 08 §9.8, "written against TeamPCP") | Not rated in the sources |
| 20 | **Go-live blocked on companies and counsel** | Incorporation with bank accounts and counsel's texts gate payments and go-live (F25, F31); each connection goes live separately, so nothing waits on everything | Not rated; today the binding constraint |
| 21 | **Code custody** (internal only: the code sits uncommitted on one machine) | Version control and an off-machine copy — founder action | Internal; not for decks |

---

## 15. Team and governance

### 15.1 Founders

| | Çağan Çalışkan | Mehmet Buğra Alageyik |
|---|---|---|
| Role in the corpus | Ç — technical; builds the product ("writes all the code"; now directs AI coding agents [FOUNDER INPUT — internal until disclosure is decided, §25 Q4]) | Named on the marketing site as the second founder. The corpus's commercial cofounder "CF" (sales, desk, brand, legal, counsel, the CFTC letter and the application) is presumed to be him — **founder to confirm** |
| Base | Istanbul | Istanbul |
| Background, prior work, education, equity split | Not in the sources [FOUNDER INPUT] | Not in the sources [FOUNDER INPUT] |

The founder log (27 Aug 2026) holds six questions, all unanswered: who you are, in two sentences that put you next to this problem; who your cofounder is, how long you have known each other, what they built, how equity was split; the starting moment; why AI and not something else; what you know that most people building AI infrastructure do not; whether Istanbul helps or hurts. **Do not invent answers.**

Working rules (doc 14 §1): each track has one owner ("'Both of us' is not a name"); the track owner decides immediately; direction questions go to "whichever option produces a falsifiable fact soonest"; a five-row Friday sheet; one day off a week for both.

### 15.2 Hiring sequence (doc 09; timings partly superseded by the later venue date)

Founding engineer, connectors (M2) → founding engineer, platform and forecast (M4) → desk lead (M7) → data/index engineer (M8) → founding seller (M9) → connector engineers (M7, M10) → second desk consultant (M12) → engineering lead, risk and compliance lead, finance operations, financial-systems engineer (M13) → provider partnerships lead (when two providers are past stage 2) → surveillance engineer and market operations (with the standardised form, not before) → security engineer (M22) → index administrator, head of compliance, controller (M25–28). Plan of record: 11 people at M12, 37 at M24, 86 at M48 (untagged; not restated for v2.1). Istanbul-based except provider partnerships, compliance leadership and index administration, hired where the person is. "A compute venue is a fintech with an inference problem."

Rule: "outsource anything whose failure mode is a cost; hire anything whose failure mode is the company." Legal is outsourced (Turkish and US counsel retained from month 1 in the plan; none retained per the sources); payments are outsourced permanently.

### 15.3 Governance bodies (planned)

- **Month-one governance documents GOV1–GOV4:** index-entity separation plan, oversight-committee charter, information-barrier policy, staff trading prohibition (doc 09 §1.1) — whether written is not recorded.
- **Marketing-constraints policy:** one page, signed by both founders before any outreach; whether signed is not recorded.
- **Index oversight committee** with an external majority (one buy-side, one sell-side, one independent chair); provider seats offered from months 10–12 (Jun–Aug 2027); external assurance from M29.
- **Listing committee** (risk lead in the chair), weekly; **risk and compliance review**, monthly; **board**, quarterly, including a one-slide "thesis watch".
- Decision rights: the risk and compliance lead (from M13) can suspend a seller or block a settlement run unilaterally; the head of compliance (from M25) can halt index publication. "Nobody has authority to add a field to the ledger that creates leverage, margin, financing, or a holdback past 28 days."
- **Advisory board plan** (none recruited): a commodity-market designer who has lived through a failed contract launch; an ex-provider partnerships leader; a US payments lawyer; a Turkish regulatory adviser (ex-TCMB, SPK or EPİAŞ); a FinOps practitioner with a $50M+ budget. Equity, two-year vest; two before the seed. Deliberately not: a celebrity AI-lab name, or anyone who trades compute for their own account.

### 15.4 Entities and money flows

- **Today:** nothing is incorporated (app plan, 11 Oct 2026). "Token and Exchange" is the founders' trading name.
- **Plan (doc 03 §3):** a Turkish operating company now, then a Delaware C-corp parent at the first institutional round; the Turkish entity becomes a wholly-owned cost-plus service subsidiary. The flip comes at the first of: YC acceptance or a US term sheet ("YC funds Delaware C-corps and US institutions will not take Turkish-law shares"); a US enterprise customer needing a US contracting entity; the Turkish-to-Turkish FX rule becoming live. Timing [FOUNDER INPUT].
- **Money flows** (founder decision 11 Oct 2026: entities "globally; be prepared for everything"): T&E only instructs; a licensed processor will hold and move every payment.

| Corridor | Currency | Processor (planned) |
|---|---|---|
| Turkey → Turkey | TRY (Decree 32) | iyzico split payment |
| US → US | USD | Stripe Connect |
| Turkey → US | USD | Stripe Connect |
| US → Turkey | USD | Stripe Connect (whether a Turkish payee can be paid in USD is a founder decision, §11.3) |

---

## 16. Roadmap

### 16.1 Milestones

| When | Milestone | Status |
|---|---|---|
| 31 Aug – 23 Oct 2026 | Eight-week sprint to five facts: 3 companies connected with reports; one measured number ("N companies, $X committed and unconsumable, dying on date D", N ≥ 6); CFTC letter filed under the name "Token and Exchange"; a product a stranger operates in 90 seconds; one closed transfer with provider consent | Outcome not recorded except the product (built) |
| 14 Sep – 13 Oct 2026 | Product built in four rounds; Round 3 (no paperwork, four experiences, landing, waitlist) closed 10 Oct; Round 4 (polish, debt to zero, real-platform seams) vendor seams complete 13 Oct | **Done** |
| 13 Oct 2026 | CFTC letter filing target | Unconfirmed |
| 20 Oct 2026 | CFTC comment deadline | — |
| 23 Oct 2026 (M2) | First transfer target; YC application target | Unconfirmed |
| Nov–Dec 2026 (M3–M4) | Three closed transfers with two providers = provider Phase A complete | Plan |
| 1 Feb 2027 (M6) | Azure one-final-exchange date | Fixed external date |
| Feb 2027 (M6) | YC funding in the model ($500k) | Plan; batch not named |
| Mar–May 2027 | First standing provider carve-out requested | Plan |
| Q1 2027 | First quarterly stranding report (N ≥ 20) | Plan |
| Jun–Aug 2027 (M10–M12) | Carve-out signed or refused; oversight committee constituted with the first provider seat; seed ($6.5M) | Plan |
| Dec 2028 (M28) | Series A ($14M) | Plan |
| Mar 2029 (M31) | Earliest standardised venue | Plan |
| May 2029 (M33) | First sustained EBITDA-positive month | Model |

### 16.2 Funding gates (06-v2 §6)

| Round | Gate |
|---|---|
| YC (M6) | One closed transfer with a complete evidence pack (model ~2 by M6); three design partners live; CFTC letter filed and public; 2 paying customers or 5 LOIs |
| Seed (M12) | ≥5 transfers, ≥2 providers consenting, days-to-consent measured; ≥10 customers; ≥$45M spend under management; ≥1 recovery engagement closed; ≥$500k run-rate; NRR ≥110% |
| Series A (M28) | ≥1 standing provider carve-out; ≥50 transfers; first price series published unflagged; ≥$10M trailing-12-month executed face value; ≥60 customers; ≥$5M run-rate |

### 16.3 Platform stages: from test services to live

Every vendor is already reachable through an adapter (done). Three steps remain, each going live one connection at a time (ADR-0017 §3):

| Step | Unlocks | External prerequisite |
|---|---|---|
| 1 — Deploy | A public service: sign-up, e-mail, the weekly prices e-mail | Domain; vendor accounts |
| 2 — Identity and payments live | Real identity checks; real money collected on consent and paid out within 28 days; invoices | **The companies with bank accounts**; counsel on Law 6493 and the legal texts; processor and identity contracts |
| 3 — Provider data live | Real read-only billing data and ownership checks | T&E's own provider accounts; a pilot customer's data |

---

## 17. The ask

**As the sources state it:** the financial model's capital plan is **$400k at M1 (Sep 2026)**, **$500k at M6 (YC, Feb 2027)**, **$6.5M seed at M12 (Aug 2027)** and **$14M Series A at M28 (Dec 2028)** — $21.4M in total (BRIEF §11; doc 06 §5). No bear or bull case has been run on v2.1; the 26 Aug v1 scenarios are superseded and are not quoted.

| Round | What it buys (doc 06 §5) | Valuation in the corpus |
|---|---|---|
| Pre-seed $400k | Months 1–7; four people at Istanbul cost; Turkish and US counsel; the CFTC letter; measurement on three design partners. Sources named: "founder capital, Turkish angels, a TÜBİTAK/KOSGEB-style grant, provider credits" | — |
| YC $500k | "Batch, network, US legitimacy a Turkish founder cannot buy otherwise" | YC 2026 terms UNVERIFIED |
| Seed $6.5M | The engineering and data team; the rulebook and KYB programme; growth to the venue gate. Doc 06-v2: "Do not shrink the seed ask"; with the lower burn the same $6.5M carries the company past EBITDA-positive at M33 without a Series A | ~$28–34M post [SOFT] |
| Series A $14M | Delivery-assurance reserve, US/EU price credibility, regulatory build-out, first settlement licences — "a balance-sheet and credibility raise" | ~$110–150M post [SOFT] |

**What is not decided:** whether any round is open now; who provided or will provide the $400k M1 capital; the instrument; the current ask amount; a percentage use-of-funds split; whether the YC application went in and for which batch. The roadmap itself said "no fundraising other than YC" during the sprint. **Until the founders decide, write: "Raise: not decided. The plan of record assumes $500k from YC in Feb 2027 and a $6.5M seed in Aug 2027."**

---

## 18. Brand

### 18.1 Naming and architecture

| | Name | Use |
|---|---|---|
| Platform | **Exchange of AI** | Everything a customer, journalist or user reads: product, decks, report covers, outbound mail |
| Company | **T&E — Token and Exchange** | Incorporation, contracts, invoices, the CFTC signature block, the cap table. "Never marketed, never in a headline." First mention in finance-facing material: "Token and Exchange" in full |
| Domains | exchangeof.ai (primary); exchangeofai.com (redirect) | Acquisition not confirmed in the sources |
| Parts | Transfers, Commitments (the Register), Prices, the desk | Unprefixed for customers; "T&E Register / T&E Desk / the T&E Index" internal only; "Exchange of AI Register" is never used |

Pattern: the S&P Global / Platts model — a holding name nobody outside a contract says aloud, and a name the market uses (doc 15a). **"Exchange of AI" is a proper noun, never a description.** Permitted: "Exchange of AI measures your committed capacity." Never: a sentence that describes the company as operating one (see §23). When asked "You're called Exchange of AI but you're selling me a measurement tool — which is it?": "Both, in that order. Today we measure and are building provider-consented transfers; we will not pretend to operate anything we do not." (adapted from doc 07 objection 10; its lines "the name says where it goes" and "the name is the ambition" conflict with doc 17 §8.1 and are dropped from public copy — §25 Q32).

Naming story (usable in a founder or press piece): ten naming passes in about a week; every pronounceable real word was already registered; descriptive compute domains were being registered by others in the same months — "This is not a market where deliberation is free" (doc 15a). The line the corpus rates "the best single line available to this company": **"we are building the muhtasib for compute"** — the Ottoman market inspector who tested weights and measures, verified goods and punished fraud. For the founding essay, not a tagline. A motto the founder floated around the company's initials and the word "regulations" was rejected: the company regulates nothing.

Trademark searches (TÜRKPATENT, USPTO, EUIPO) and social handles: not recorded as done.

### 18.2 Logo

- **Mark:** a solid square block with three horizontal bars cut out (lengths 9 / 16 / 11; the middle bar longest), sharp corners; an "open" version shows the three bars alone. "Three observations at three levels; one of them extends and becomes the reference" — many transactions resolving into one published price; it also reads as a sideways T and E (doc 18).
- **Wordmark:** `exchangeof.ai`, lowercase, single weight, set by the founder. The entity gets no mark.
- **Colour:** one colour only — `#1B4D6B` on light, `#6FB3D6` on dark; never a gradient, never two colours, never a shadow. Clear space 2× bar thickness; minimum 16 px (solid), 24 px (open); solid and open never on the same surface.
- Files: marks, reversed marks, PNGs and favicon exist in `logo/`; the wordmark and lockup SVGs named in the brief are not on disk (open question).
- Rejected forever: scales, upward chart lines, chains, gears, a stylised "AI", brains, neural networks, circuits, hexagons, globes, shields, purple-to-blue gradients, neon, glowing orbs. "A logo does not diagram what the company does."

### 18.3 Visual identity

**Intent (doc 18):** "Look older and more established than you are." References: Platts, the Baltic, ICE Benchmark Administration, LBMA, LME. "A benchmark administrator never looks fun."

**The product today (founder decisions 18 Sep – 11 Oct 2026; these govern the product and new decks):** Geist Sans and Geist Mono; a neutral, near-colourless theme ("no brand hue"); dark by default inside the app, light for print and reports; "most professional and Apple style": seven type roles, five corner-radius tiers, at most one hairline; amber reserved for a transacted price "and nothing else — a truth claim, not a style choice"; green up, red down, grey flat — for the sign of a change only; small provider colour dots beside provider names. The August marketing site still uses the original Newsreader / IBM Plex and deep-blue palette.

**Three forbidden looks:** the AI-startup look (gradients, orbs, neural motifs, floating 3D shapes); the crypto-trading look (neon on black, trading energy, aggressive motion); generic SaaS (rounded cards, pastel illustrations, three-column feature grids).

**Hard design bans (founder):** no coloured container edges (borders, rings, side bars, glows) — "AI slop"; no underlines as decoration (no rails under selected tabs or cards); no provenance dots beside numbers; never every fact on one screen; one primary action per region; motion only when it carries information.

### 18.4 Tone of voice

Precise, unhyped, numerate. The register to emulate: "We sell GPUs. We rent them to you." (SF Compute's founder). "State the number and the method. No superlatives, no 'revolutionising,' no 'democratising.'" One register everywhere: "the measured finding, stated plainly, with its method attached and its gaps named" (doc 17 §1). "Write every sentence as if the regulator reads it." (doc 09 principle 5)

### 18.5 Numbers as brand

"For a price company, the identity is how you set a price table." (adapted from doc 18) Tabular figures; constant decimals in a column; the unit always present; a timestamp with time zone beside every published figure; the sample count beside every published price ("Based on 7 transactions from 4 counterparties" is the template, illustrative); never round in a way that flatters; an assessment labelled an assessment; if data is missing, show a dash, never an invented figure; founder-input figures show "Not final".

### 18.6 Do and don't (brand)

| Do | Don't |
|---|---|
| Use "Exchange of AI" as a name | Describe the company with the common noun the name contains |
| Show the empty slot until a real number exists ("the empty slot is the argument") | Fill a figure with a placeholder or demo data |
| Put the perimeter next to the claim ("we never hold money, keys or capacity") | Put provider logos on a "partners" slide, ever |
| Lead with a dated, checkable fact | Use urgency other than the Azure date |
| Name what cannot be measured | Use testimonials, logo strips, "trusted by", fake counters |

---

## 19. Audience playbooks

Each playbook: message · three proof points (tagged) · the ask · what to avoid · the best one sentence.

### 19.1 Venture investors (VC)

- **Message:** AI compute is being bought on long commitments with no transaction-based price. We are building the route by which unused commitments move with provider consent — and each completed transfer becomes the raw material of the reference price for compute. Transfers and measurement pay the bills; the price is the venture outcome.
- **Proof points:** (1) $0.5–1.5B of committed AI capacity is legally transferable today, within a $5.5–8.1B yearly pool that goes unused, ~85% of it locked by contract rather than economics ([EST], doc 02 §2.2–2.3). (2) CME announced compute futures for 5 Oct 2026, pending regulatory review (VERIFIED), and the CFTC asked for public comment on compute derivatives (docket details to re-verify). (3) The whole product is built end to end in two languages; model v2.1 reaches EBITDA-positive at M33 on $21.4M total capital and survives without the Series A (model).
- **Ask:** "Raise: not decided" (see §17) — or, once decided, the round and use of funds; plus introductions to providers' partnership leads and to US counsel.
- **Avoid:** v1 numbers; the OpenRouter growth curve ("must never be pitched as one"); any competitor fact on the blocklist; the restricted nouns of §23.2 as a description; claiming a provider partnership; any traction not confirmed; quoting a venue take rate.
- **Best sentence:** "AI compute is bought on long commitments and has no transaction-based price; we are building the consented route by which unused AI commitments move, and every completed transfer is a print toward that price."

### 19.2 Angels and strategic investors (providers' venture arms, market-data firms, fintech operators)

- **Message:** a two-person Istanbul team with a built product, a legal and governance design written before scale (not yet reviewed by counsel), and a sequence nobody else is running; strategic value lies in the price data and the provider relationships.
- **Proof points:** (1) the perimeter: no custody, no keys, no tokens, provider consent before anything moves (doc 03; app). (2) Governance designed before scale (planned, not yet constituted): separate administrator, oversight committee, staff trading ban, five-transaction threshold (doc 04 §8; BRIEF §8). (3) An Istanbul cost base that makes a long measurement-and-desk phase survivable (doc 07 §10).
- **Ask:** introductions (provider partnership leads, Turkish holding groups for an intra-group pilot, US derivatives counsel); advisory roles matching the five planned advisor profiles; capital terms only once decided.
- **Avoid:** implying the strategic investor's affiliate is a partner; anything that suggests T&E would take a principal position or trade; "Turkey is the market".
- **Best sentence:** "Help us put the first ten consented transfers on the record, and you are close to the first transaction-based price for AI compute."

### 19.3 Public and press

- **Message:** companies are buying AI capacity like electricity — in advance and by contract — and part of it expires unused because it cannot be passed on. Exchange of AI is being built so it can move to someone who needs it, with the AI provider's written permission, and so AI compute can eventually have an honest price.
- **Proof points:** (1) Flexera reported 29% of IaaS/PaaS cloud spend wasted in 2026, the first rise in five years, linked to AI (SECONDARY; say "provisioning waste"). (2) From 1 Feb 2027, Azure reservations for services supported by savings plans become "non-exchangeable except for one final exchange if purchased before that date" (Microsoft policy, VERIFIED). (3) We have written our method, including what we cannot measure, and will publish it before any price; the product refuses supply it cannot trace (doc 17 §8).
- **Ask:** cover the method and the CFTC filing once filed; nothing else.
- **Avoid:** a "launch" framing, press releases with "excited to announce", founder predictions about AI, cost-reduction claims, competitor names, any statement that the platform is live.
- **Best sentence:** "AI capacity is bought in advance and part of it expires unused; we are building the way to pass it on with the provider's permission — and, from those transfers, an honest price for compute."

### 19.4 Enterprise buyer (needs capacity)

- **Message:** get capacity sooner, under your own provider agreement, at another company's committed rate, with the provider's written approval and nothing passing through us.
- **Proof points:** (1) "The provider must approve this transfer. You pay when it does." (app). (2) Delivery comes from the provider into your own account — the same service, no substitution (doc 20 §1). (3) A licensed payment processor will hold the money; if the provider does not execute, the buyer will be refunded in full (built and tested on test services; live once payments go live) (doc 20 §3; app).
- **Ask:** register interest per instrument ("Tell me when this is offered"); KYB at tier T1.
- **Avoid:** promising a price below list as a percentage; the price-led words of §23.2; implying a provider has signed up.
- **Best sentence:** "Buy capacity another company committed to, delivered by your own provider under your own agreement, and pay only when the provider approves."

### 19.5 Enterprise holder (seller) and finance team

- **Message:** you are holding a commitment with an expiry date and no owner. We will show you what it is worth, what will go unused and when; then, where the provider agrees, the provider moves the unused slice to a company that needs it. No recovery, no fee.
- **Proof points:** (1) Once we connect live: the four numbers, in writing, read-only, revocable in one click (doc 07 §2). (2) Fees only when a transfer completes; invoiced separately, never taken from the price (doc 20 §6; app). (3) Selling is one screen; consent letter and proof pack are automatic (app, 9 Oct 2026).
- **Ask:** today, a walk through the product on test data; when we connect live (after incorporation and our first provider connectors), read-only access to your AI bill for 30 days, free, with the four numbers in writing; or "Bring the commitment you won't use."
- **Avoid:** any claim that an accounting standard forces a purchase (§23.1); implying a write-off can be avoided; promising a negotiation outcome; Azure urgency for non-Azure instruments.
- **Best sentence:** "We will read your AI bill for free and tell you what you are going to strand — then, with your provider's written consent, help you transfer it."

### 19.6 Small companies and individual users

- **Message:** when personal accounts open — after counsel approves the personal terms — you will be able to offer an AI commitment you won't use, or join as yourself to buy, without corporate paperwork.
- **Proof points:** (1) "Sign-up asks whether it is a company or just you." (built landing copy). (2) Personal and Just-me experiences show four menu items, not a corporate workspace (ADR-0016). (3) Nothing moves without the provider's written consent; the platform never holds your money or keys (built landing copy).
- **Ask:** "Leave your e-mail with us to hear when personal accounts open" — only once a deployed form exists.
- **Avoid:** suggesting income or earnings ("make money from your GPU"); any cost-reduction figure; promising availability. Note: personal legal texts await counsel; personal transfers will not go live before they are approved.
- **Best sentence:** "Bring the commitment you won't use — as a company or just as yourself."
- **Turkish:** "Kullanmayacağınız taahhüdü getirin." / "Kendi adınıza katılın." *(built landing copy)*

### 19.7 AI providers

- **Message:** transferability need not be a leak in your commitment product. Our hypothesis, documented in ticketing but not yet shown for AI commitments, is that transferability lets customers sign a bigger commitment; we propose to measure it with you. You stay in control: nothing moves without your written consent, you perform the delivery, and you never grant T&E a right to sell your capacity, custody or exclusivity.
- **Proof points:** (1) "A public reference price shortens your enterprise sales cycle, because your customer's CFO can finally justify the commitment to their board." (doc 13 Channel 5) — supported by Silicon Data's CEO in CME's own release: "two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal" (VERIFIED in doc 12 §1/§3; listed UNVERIFIED in doc 12 §2.1 — confirm before print). (2) The offer ladder, each rung capped: an anonymised stranding curve for your own instrument (≥5 tenants), co-sell renewal evidence measured against a control, a joint anti-fraud posture, one seat on the price oversight committee (never a majority), and, only at native integration, a share of up to 50% of the holder fee on your instrument (doc 19 §4). (3) The platform is built and a provider portal exists: consent or refuse in writing, record delivery, or sign a standing carve-out.
- **Ask:** one transfer — written consent for one named transfer; later a standing carve-out for a class of transfers.
- **Avoid:** asking for a licence to sell their capacity in meeting one; proposing to hold keys or credits; quoting a percentage below their price; showing an illustrative provider P&L with numbers; claiming the uplift is proven.
- **Best sentence:** "Transferability may be what lets your customers commit to the number they need — and nothing moves without your written consent."

### 19.8 Users of price data (procurement, finance, analysts, later venues)

- **Message:** we are building reference prices for AI compute from completed, provider-consented, evidenced transfers — not from posted rates — under international benchmark principles, by a separately governed administrator.
- **Proof points:** (1) Publication rule: at least five arm's-length transactions from three unrelated pairs, no pair over 40%, no contributor over 30%; otherwise labelled an assessment ([EST], doc 04 §8.3). (2) Every published figure carries unit, timestamp and sample count (doc 18). (3) The method page publishes every formula, its parameters and the direction of each simplification's bias.
- **Ask:** join the methodology consultation; sign up for the weekly prices e-mail once live; become one of two named anchor institutions before v1.
- **Avoid:** calling anything an index or a benchmark before the threshold; showing demo series; promising settlement use.
- **Best sentence:** "A price built only from completed transfers, with the sample count printed beside it."

### 19.9 Turkish government and regulators (SPK, TCMB, MASAK, KVKK Authority, Ministry of Trade, EPİAŞ)

- **Message:** a Turkish team building measurement and verification for AI compute commitments, with transfers the provider itself performs — the order Turkey followed for electricity: measurement and physical delivery first; any financial product, if ever, only with or through a licensed venue and never from the Turkish company; every transfer between two Turkish parties settled in lira; no crypto, no custody.
- **Proof points:** (1) EPİAŞ's sequence (balancing 2006 → day-ahead → intraday 2015 → futures 2021) is the template (SECONDARY, doc 12). (2) Designed to stay inside the perimeter (counsel's confirmation pending): no funds held (a licensed Turkish payment institution will collect), no tokens (Law 7518), lira for Turkish-to-Turkish transfers (Decree 32), KYB and sanctions screening before any obligation applies (doc 03 §4). (3) A read-only regulator view of every transfer state and participant, offered unprompted (app; doc 08 §7).
- **Ask:** nothing but a conversation; an offer to share data; guidance on which notifications apply (TCMB notification for the commercial-agent exemption is unknown to the founders).
- **Avoid:** presenting Turkey as the market; any derivative or forward language; claiming licences; adoption statistics on the blocklist (the ">60% legal uncertainty" figure is UNVERIFIED).
- **Best sentence:** "Measurement and provider-performed physical transfers first. Any financial product, if ever, comes only with or through a licensed venue, and never from the Turkish company — the same order Turkey followed for electricity."
- **Turkish (TR draft, native review):** "Önce ölçüm ve sağlayıcının kendisinin gerçekleştirdiği fiziksel devirler. Finansal ürün, olursa, yalnızca lisanslı bir piyasa kuruluşuyla ve asla Türk şirketinden değil — Türkiye'nin elektrikte izlediği sırayla."

### 19.10 US regulators (CFTC staff, state money-transmission regulators)

- **Message:** measurement and verification first; a transaction-anchored reference price is achievable if broken down by grade, window, data class and region and labelled an assessment until data-sufficient; "the operative customer protection is verification of delivery, not disclosure."
- **Proof points:** (1) The draft statement of interest: no venue, no index, no registration, no relief sought (doc 11). (2) No custody, no leverage, provider-performed delivery, buyer control at purchase (*Monex*, VERIFIED). (3) Surveillance, staff trading bans and lock-downs designed before any listed contract references the price (Rule 180.1 and Appendix C, VERIFIED).
- **Ask:** nothing; an offer to supply data; a staff meeting after 20 Oct asking for nothing.
- **Avoid:** describing the transfer platform in the filing; naming competitors; overstating data ("we hold no proprietary transaction dataset" until that changes); marketing language; the platform name on letterhead.
- **Best sentence:** "We are building measurement and verification for inference capacity; we operate no venue, publish no index and ask for nothing."

### 19.11 EU regulators and policymakers

- **Message:** no EU entity and no EU-domiciled activity today; built outside MiCA by design (no tokens); no cash-settled instrument; GDPR-grade data handling with EU (Frankfurt) hosting planned.
- **Proof points:** (1) MiCA Art. 3(1)(5) defines crypto-assets by distributed-ledger technology; a database entry is outside it (VERIFIED). (2) Emission-allowance history (C(11) in 2018) is treated as a warning that spot can become regulated; the company does not assume permanent non-regulation (doc 03 §6). (3) Article 28 DPAs, named sub-processors, 72-hour breach notice.
- **Ask:** nothing now; awareness of the methodology consultation.
- **Avoid:** describing EU operations that do not exist; "one credit, many providers" (the e-money test).
- **Best sentence:** "Outside MiCA by construction, no financial instruments, and a published method — we are monitoring EU rules, not working around them."

### 19.12 Turkish government and ecosystem funders (TÜBİTAK, KOSGEB, Ministry of Industry and Technology, technoparks)

- **Message:** an Istanbul team building measurement and provider-consented transfers for AI compute commitments; Turkey is the beachhead, proving ground and cost base, and the market is global from the first customer.
- **Proof points:** (1) The product is built end to end in Turkish and English and runs on test services (§11). (2) Built for Turkish rules from day one: lira between Turkish parties (Decree 32), Turkish e-invoices, KVKK-grade data handling (doc 03 §4; app). (3) Designed to stay outside crypto and custody (Law 7518; no funds held).
- **Ask:** a TÜBİTAK/KOSGEB-style grant (named among pre-seed sources, doc 06 §5); technopark introductions to R&D centres and corporate innovation arms (§12.3).
- **Avoid:** Turkey as the market; blocklisted adoption statistics; any derivative language; job numbers from the unrestated headcount plan.
- **Best sentence:** "Built in Istanbul, in Turkish and English, for a market that is global from the first customer."
- **Turkish (TR draft, native review):** "İstanbul'da, Türkçe ve İngilizce olarak, ilk müşteriden itibaren küresel bir pazar için geliştiriliyor."

### 19.13 Channel partners (AI and FinOps consultancies, cloud partner programmes, MSPs)

- **Message:** we add the commitment layer your clients' tooling lacks, and you keep the client.
- **Proof points:** (1) The four numbers no billing export shows (doc 05 §2.4). (2) Planned partner terms: referral at 15% of first-year measurement revenue, or co-delivery at 40% of the recovery fee (doc 07; not final). (3) Read-only connections that refuse write credentials (§5.7).
- **Ask:** introductions to clients holding commitments once we connect live; co-delivery of the first recovery engagements.
- **Avoid:** implying a partnership exists; any cost-reduction percentage; naming the partner's clients.
- **Best sentence:** "Keep your FinOps tool and your client; we add the commitment columns underneath."

### 19.14 Payment and identity partners (processor risk and partnership teams)

- **Message:** a KYB'd, low-chargeback flow in which you hold and move every dollar and we only instruct (notes-legal §9.9).
- **Proof points:** (1) KYB tiers, sanctions screening, the 60%-below refusal rule, payout holds and four-eyes (§13.4). (2) Halt rather than route around: a processor termination halts new transfers within 24 hours (§13.4). (3) Aggregated provenance-rejection statistics offered to your risk team (doc 08 §9.9).
- **Ask:** an early risk conversation; a written acceptable-use position; sandbox access.
- **Avoid:** describing the object as credits; implying T&E holds funds; asking for exceptions.
- **Best sentence:** "You hold and move every dollar; we bring you a KYB'd, low-chargeback flow and tell you what we refused."

### 19.15 Accelerators (Y Combinator)

- **Message:** the same as §19.1, kept consistent with the CFTC statement of interest (doc 11 Part 2 §6): measurement and verification now; provider-consented transfers being built; the price is the venture outcome.
- **Proof points:** (1) The product is built end to end in two languages (§11). (2) The YC gate in the plan — one closed transfer with an evidence pack, three design partners, the CFTC letter filed, two paying customers or five LOIs (06-v2 §6) — stated honestly: none is confirmed yet. (3) The plan is to flip to a Delaware C-corp parent on acceptance (§15.4).
- **Ask:** a place in a batch; introductions to US AI-native companies.
- **Avoid:** anything inconsistent with the CFTC letter; unconfirmed traction; v1 numbers.
- **Best sentence:** as §19.1.

### 19.16 Prospective hires and advisors

- **Message:** a two-person team with a built product, about to hire its first engineers and a desk lead in Istanbul, and looking for advisors in five named profiles (§15.2–15.3).
- **Proof points:** (1) The built product (§11). (2) The hiring order: founding engineers first, then a desk lead (doc 09; timings not restated). (3) Governance planned early, because "retrofitting reads as remediation" (doc 13 Tension 5).
- **Ask:** for hires, a first conversation (offers wait on the raise); for advisors, equity on a two-year vest (doc 09).
- **Avoid:** promising salaries or titles not yet decided; naming advisors who have not agreed; a celebrity AI-lab name.
- **Best sentence:** "Join before the first price exists — that is when the method gets set."

---

## 20. VC one-pager

*Generator note: ready text with no placeholders, about 420 words; about 30 words are reserved for founder bios once supplied, so the page stays within 450. Replace the Ask and Team lines only when the founders decide (§17, §25).*

**Exchange of AI — We build the price of compute.**
*Token and Exchange (T&E) · Istanbul · exchangeof.ai · October 2026*

**The problem.** Companies now buy AI capacity in advance, on take-or-pay and reserved-throughput contracts. Demand is hard to forecast, so part of every commitment expires unused, and provider terms forbid passing it on. Nobody can say what that capacity is worth: AI compute has no transaction-based price.

**The solution.** Exchange of AI is built so a company or a person can transfer an AI commitment they won't use to a buyer who needs it, with the provider's written consent. The provider will move the capacity and the billing, and a licensed payment processor will hold the money. We never hold money, keys or capacity. Each completed transfer will be an evidenced, arm's-length price: raw material for a reference price of compute, published by a separately governed administrator.

**Why now.** CME announced compute futures for 5 Oct 2026, pending regulatory review; the US CFTC asked for public comment on compute derivatives. From 1 Feb 2027, Azure reservations for services supported by savings plans become "non-exchangeable except for one final exchange if purchased before that date" (Microsoft).

**Market.** An estimated $0.5–1.5B of committed AI capacity is transferable today, within $5.5–8.1B that goes unused each year, about 85% of it stranded by contract terms (estimates, our analysis).

**Business model.** A fee on completed transfers (holder 8–10% of face value; not final); measurement subscriptions from $1,500 a month; later, licences for price data. Plan of record: $8.4M revenue in year 3, EBITDA-positive in month 33, $21.4M total capital (model, estimates).

**Status.** Pre-revenue, pre-launch. The full product — holder and buyer flows, a provider consent portal, compliance, a read-only regulator view — is built end to end in English and Turkish and runs on test services. Next: incorporation, live payment and identity vendors, counsel's texts, the first provider-consented transfer.

**Team.** Çağan Çalışkan (technical; builds the product) and Mehmet Buğra Alageyik (commercial, to confirm), Istanbul. Not yet incorporated; plan: Turkish operating company, Delaware parent at the first institutional round.

**Governance.** Designed in: no custody, tokens, leverage or future-dated delivery. Every published figure is an assessment, labelled as such, until five arm's-length transactions from three unrelated pairs. Planned before any price: a staff trading ban and an independently chaired oversight committee.

**The ask.** Raise: not decided. The plan of record assumes $500k from YC in Feb 2027 and a $6.5M seed in Aug 2027.

**Contact.** hello@exchangeof.ai

*Figures are estimates or plan outputs, not results. Sources: internal market analysis (Aug 2026), model v2.1 (Sep 2026), CME Group, Microsoft.*

---

## 21. Deck outlines

Rules for every deck: one number per slide, large (doc 10 §4); every number tagged in the speaker notes; no provider logos; no competitor named first in public decks; the status slide always present; v2.1 figures only.

### 21.1 VC deck — 12 slides (doc 10 §4, updated to 13 Oct 2026)

1. **Title — Exchange of AI. We build the price of compute.**
   - Token and Exchange (T&E), Istanbul.
   - Nothing on this slide lists products.
2. **Problem — Companies commit to AI capacity they cannot forecast, and the unused part expires.**
   - Instruments: Azure PTU, OpenAI GC, Vertex GSU, Bedrock PT, Anthropic minimums, GPU take-or-pay.
   - Provider terms forbid passing it on; no API exposes commitment terms.
   - Carrier: 29% of cloud spend wasted in 2026 (Flexera, SECONDARY — say "provisioning waste, not forfeited commitments").
3. **Why now — dated events.**
   - 5 Oct 2026 CME compute futures announced, pending review (VERIFIED); Aug 2026 CFTC request for comment (re-verify docket details).
   - SKU prices can now rise as well as fall (no figure on the slide; the Sonnet 5 example stays in speaker notes, untagged, until re-verified against the provider's price page).
   - 1 Feb 2027 Azure date (VERIFIED); 2027–29 GPU-generation stranding.
4. **Insight — the unused capacity sits with buyers, and the price sits nowhere.**
   - "Your supply is not the GPU clouds — it is their customers."
   - Posted rates are published; what companies actually pay under commitments is not.
   - Replace doc 10's H100 dispersion carrier (UNVERIFIED) with the posted-versus-transacted sentence.
5. **Product — Transfer the AI commitment you won't use. Your provider signs off.**
   - Pair the title with "Only with your provider's written consent."; the product is built, on test services.
   - Four steps: offer · buy · provider consents in writing · delivered, then paid.
   - We never hold money, keys or capacity; the provider delivers under the buyer's own agreement.
   - Measurement shows what will go unused and when.
6. **How the price forms — every completed transfer is a print.**
   - Evidence pack; five transactions from three unrelated pairs before anything is published unflagged; assessment below that.
   - Separately governed administrator; oversight with an independent member (both planned).
   - "Ten real prints beat ten thousand posted rates."
7. **Market — $0.5–1.5B legally transferable today ([EST]).**
   - Speaker notes: within a $5.5–8.1B yearly pool that goes unused, ~85% locked by contract; built bottom-up from an ~$85B inference economy ([EST] arithmetic shown).
8. **Business model — a fee only when a transfer completes; then measurement; later, licences for the price.**
   - Carrier: "fee only on completion".
   - Speaker notes: holder 10% / 8% of face value (not final); a buyer fee waits on counsel (§9.2); measurement $1,500–$8,500 a month once billing is built.
   - No venue take rate on the slide.
9. **Competition — the layer beneath.**
   - Routers, forward contracts, GPU indices, FinOps tools, providers' own capped routes.
   - Demand-side origination + transaction-based price + governance.
   - Internal deck only for named competitor facts (UNVERIFIED); public deck: categories only.
10. **Status and plan — built, on test services, pre-revenue.**
    - Product complete end to end in EN and TR; built, on test services, no live vendor yet.
    - Next: incorporation, live payments and identity, counsel's texts, first consented transfer.
    - Gates: YC (1 transfer with evidence pack), seed (5 transfers, 2 providers), Series A (50 transfers, first unflagged series).
11. **Team and ask.**
    - Founders (bios when supplied); advisor plan (five profiles). Not yet incorporated; plan: Turkish operating company with a Delaware parent at the first institutional round (§15.4).
    - Carrier: EBITDA-positive M33 (plan, model v2.1); peak burn $227k (M19) and $21.4M total capital in speaker notes.
    - The ask: "Raise: not decided" (§17).
12. **Vision — Every commodity market has a reference price. Compute doesn't have one yet.**
    - Brent, Henry Hub, the Baltic Dry: the reference price, not the trading floor, is what lasts (adapted from doc 10 slide 12).
    - The long game: listed contracts settle against a transaction-based price for compute, through a licensed venue.

### 21.2 Customer deck — holders and buyers (10 slides)

1. **Title — Transfer the AI commitment you won't use. Your provider signs off.** Subtitle: "Only with your provider's written consent."
2. **The question nobody can answer** — the four blank lines; "How much AI commitment do you hold, when does it expire, and how much will you strand?"
3. **Why it happens** — forecasts, hourly billing on reserved throughput, full-term cancellation charges, a $50,000 Azure refund cap (VERIFIED).
4. **What you see** — the four numbers; the strand-lock date; the rate check; read-only, revocable in one click.
5. **If you hold capacity you won't use** — one screen to offer it; the provider approves; you are paid after delivery; fee only on completion.
6. **If you need capacity** — press Buy, one sheet, pay when the provider approves; delivered into your own account.
7. **The provider stays in control** — written consent before anything moves; three operations performed by the provider.
8. **What we never do** — hold your money; ask for or keep your keys or credits; move anything without consent; name a price for you.
9. **Security and data** — read-only scopes per provider, refused write credentials, audit log, DPA, EU hosting planned; "SOC 2 Type I planned at month 9 and the Type II report by month 16" (the only SOC 2 statement allowed, §13.4).
10. **Next step** — today, a walk through the product on test data; when we connect live (after incorporation and our first provider connectors), a free 30-day read-only read of your AI bill with the four numbers in writing; or "Bring the commitment you won't use." Status line in the footer: "Built in Istanbul, in English and Turkish; it goes live one connection at a time after incorporation and counsel's texts."

### 21.3 Regulator and government deck — two versions

**Turkey / EU version (9 slides)** — may describe provider-performed transfers.

1. **Title — Token and Exchange: measurement and verification for AI compute capacity** (the founders' trading name; no company is incorporated yet; no product name in the title).
2. **What we are, and are not** — no venue, no index published, no custody, no tokens, not licensed and not claiming to be.
3. **The gap** — AI compute is bought on long commitments without a transaction-based reference; posted rates are administered by sellers.
4. **The design** — the provider delivers under the buyer's own agreement; a licensed processor will move the money; consent → delivery → settlement; no future-dated delivery.
5. **Sequence** — measurement and provider-performed physical transfers first; any financial product, if ever, only with or through a licensed venue and never from the Turkish company; the EPİAŞ precedent.
6. **Controls** — KYB tiers, sanctions screening, the 60% refusal rule, four-eyes, payout holds, circuit breakers, inbound offers declined in writing.
7. **Price governance (planned)** — separate administrator, oversight majority independent, staff trading ban, five-transaction threshold, assessment labelling, 60-day consultation.
8. **Transparency to supervisors** — a read-only regulator view of every transfer state and participant; an offer to share data.
9. **What we ask** — nothing; contact for data requests. The Turkish version adds lira settlement and the payments-perimeter design (counsel's confirmation pending). Closing line: "We build the price of compute."

**US version (CFTC staff, state money-transmission regulators)** — binding rule (doc 11): describe measurement, verification and price-formation governance only; no transfer mechanics, no product name, no logo; never tagline B. For a CFTC staff meeting the deliverable is a data pack, not slides ("bring data not a deck", notes-legal §10.6).

1. **Token and Exchange: measurement and verification for inference compute capacity** (the founders' trading name; no company is incorporated yet).
2. **What we are, and are not** — the statement of interest (§13.6): no venue, no index, no registration, no relief sought.
3. **The gap** — posted rates administered by sellers; no transaction-based reference.
4. **Price-formation governance (planned)** — separate administrator, independent oversight majority, five-transaction threshold, assessment labelling, 60-day consultation.
5. **Controls before any listed contract references a price** — surveillance, staff trading ban, lock-downs (Rule 180.1; Appendix C).
6. **What we offer and ask** — data on request; nothing asked; the CFTC comment once filed.

### 21.4 Public / keynote deck (8 slides)

1. **AI is bought like electricity now** — in advance, by contract.
2. **And part of it expires unused** — no number on the slide; if the 29% is used, write "29% of cloud spend is provisioning waste (Flexera 2026, as reported) — a different measure from forfeited commitments".
3. **Why you can't just pass it on** — provider terms; the grey market that exploits the gap is largely fraud (illustrate without blocklisted figures).
4. **The honest route** — the provider's written consent, delivery into the buyer's own account, nothing held in the middle.
5. **What every completed transfer creates** — a real price.
6. **Why a real price matters** — for the CFO defending a contract, for providers selling commitments, for any future market that needs a reference.
7. **How we keep it clean** — the product refuses supply it cannot trace; we have written our method, including what we cannot measure, and will publish it before any price.
8. **Where we are** — built in Istanbul, in English and Turkish; it goes live one connection at a time after incorporation and counsel's texts. Closing line: "We build the price of compute."

### 21.5 AI-provider partnership deck (9 slides)

1. **Title — Could transferability make customers commit more? We propose to measure it with you.**
2. **What your customers do today** — size to the safe number, spill to list price or a rival, defer renewals.
3. **What a reference price does for you** — shorter enterprise sales cycles; Silicon Data CEO quote from CME's release (VERIFIED, confirm before print).
4. **How a transfer works for you** — you consent in writing, you perform three operations, you keep the billing relationship with both customers; nothing passes through T&E.
5. **What we never ask for** — a licence to sell your capacity, custody of keys or credits, exclusivity, a percentage below your price, control of floors or caps.
6. **The ladder** — stranding curve for your instrument (≥5 tenants) → co-sell renewal evidence → joint anti-fraud posture → oversight-committee seat → fee share at native integration (≤50% of the holder fee).
7. **The uplift question, honestly** — documented in ticketing (SECONDARY); not yet shown for AI commitments; measured from customer one against a control. (The IPv4 address-transfer evidence is UNVERIFIED — internal only until the ARIN/RIPE statistics are checked; never on this slide.)
8. **The integration path** — Phase A consent per transfer → Phase B partner channel → Phase C a native console feature with T&E as registry, KYB, matching and price behind it.
9. **The ask** — written consent for one named transfer; then a standing carve-out for a class of transfers.

---

## 22. Objections and answers

| # | Objection | Answer (source) |
|---|---|---|
| 1 | "Isn't this against the providers' terms?" | For passing on credits, yes — "and that's why we don't." Nothing moves through us: the provider itself delivers the capacity to the buyer under the buyer's own agreement, with written consent for that transfer. No credits move, no keys move, we never hold money (doc 07 obj. 1; doc 19 §2) |
| 2 | "Without provider consent there's no market." | Consent is needed one transfer at a time — a commercial conversation with the account team that owns the renewal, not a policy change. Measurement needs none (V3 §3; doc 13 T1) |
| 3 | "Why would a provider ever say yes?" | Bigger commitments, less overflow to rivals, renewal evidence, a CFO who can justify the commitment, a seat (never a majority) on the oversight committee; the uplift is a hypothesis we measure from customer one (doc 19 §1, §4) |
| 4 | "What stops a provider building this itself?" | Some will — assume it. Theirs is single-provider; a customer long one provider and short another needs a cross-provider route, and "a provider cannot credibly publish the price of its own product" (doc 19 §3, R8; doc 02 §4e) |
| 5 | "The grey market is far below list." | Because its supply has no real cost basis. We will never compete on price and must never try; we sell recourse, provenance and legal defensibility (doc 08 §0) |
| 6 | "Prices only go down; nobody needs a reference." | Several providers announced SKU price increases in 2026 (re-verify against current price pages before quoting); price per unit of capability falls, price of a specific product does not (doc 01 L9; untagged figures) |
| 7 | "Tokens aren't a commodity." | Agreed. The transfer market moves specific slices delivered by the provider; a later standard unit is graded throughput in a window, data class and region, like crude-oil quality bands (doc 04 §2) |
| 8 | "Who are the buyers?" | Companies we will have measured that are long one capacity and short another (near-zero acquisition cost, a hypothesis); providers and GPU clouds as natural buyers; then CFOs wanting certainty. Not speculators (doc 13 T4) |
| 9 | "Isn't this just consulting?" | The first trades in every market are arranged by people. The test: "Does the tenth deal cost less to close than the first?" — hours-to-close and cost-to-onboard tracked from deal one. The manual phase ends when commitments ingest without a conversation and repeat parties make posted offers less costly than a call (doc 07 obj. 9) |
| 10 | "Why company by company?" | Commitment terms live in order forms; the only way to know what a company committed to is to ask it (V3 §10) |
| 11 | "You're called Exchange of AI but sell measurement — which is it?" | "Both, in that order. Today we measure and are building provider-consented transfers; we will not pretend to operate anything we do not." (adapted from doc 07 obj. 10; see §18.1) |
| 12 | "Our cloud provider already gives us cost tools." | They measure resources and tags. Expiry dates sit in order forms and reservation consoles; reserved throughput shows as spend, not waste; and breakage is the provider's revenue (doc 07 obj. 3) |
| 13 | "We already use a FinOps tool." | Keep it. We are the commitment layer beneath it and hand it normalised data (doc 07 obj. 5) |
| 14 | "We don't have a stranding problem." | Then the read is free and you get a written number for your board. What is the commitment, the end date, your run-rate? (doc 07 obj. 4) |
| 15 | "Why pay 15% when we can renegotiate ourselves?" | You can, and some of it you should. But you don't know your utilisation, which instruments still change and for how long, or what internal reallocation would recover. Recover nothing, pay nothing (doc 07 obj. 7) |
| 16 | "You're two people in Istanbul — what about our data?" | Read-only scoped credentials, revocable in one click; no write access, no funds, no keys; DPA and named sub-processors; if we disappear, you export everything and lose a monthly fee (doc 07 obj. 6) |
| 17 | "Is this a financial product? Does compliance need to see it?" | What we are building is a measurement subscription and transfers the provider performs — no instrument, no custody, no leverage. If we ever offer a tradeable position, compliance should see it, with our counsel's memo and our public filing (doc 07 obj. 8) |
| 18 | "Are you a money transmitter?" | We are designed never to hold or move money — no custody, no escrow, no float; a licensed processor will; we are the seller's agent and only instruct. Counsel's opinion on money transmission, New York included, is pending (doc 03 §5; app 11 Oct) |
| 19 | "Is this a security?" | No market-making, no proprietary trading, no buybacks, no price support; commission only; a one-page marketing policy, signed by both founders before any campaign, bans profit and price-rise language (doc 03 §5) |
| 20 | "Isn't this a forward market?" | No future-dated delivery: any such request is refused. Interchangeable listings plus forward dating plus a public price would make one, and that line is crossed only deliberately, with counsel (doc 20 §10) |
| 21 | "What when the CFTC regulates compute?" | Spot transfers are not CFTC-licensed, but anti-manipulation rules apply once contracts reference our prices — so surveillance, staff trading bans and lock-downs come first; financial products only with or as a licensed venue (doc 03 §5) |
| 22 | "You run transfers and publish the price — a conflict." | Planned before any price: a separate administrator, independent oversight with a right to reject methodology changes, information barriers, a staff trading ban; the Baltic model (doc 13 T5) |
| 23 | "What if the price is never adopted?" | Then we are "a good FinOps company with a good desk attached" — sized at a $30–50M-revenue business; survivable and named up front (doc 13 T3) |
| 24 | "What if the 2027 stranding wave doesn't come?" | The real thesis risk, not fully mitigable, watched quarterly. If it fails, measurement and recovery work remain a real company (doc 01; doc 13); the bear case is being rebuilt on model v2.1 |
| 25 | "Year-3 revenue is too small for venture." | We show the bottom-up plan, not the top-down ceiling. Transfers happen once; the price can be licensed many times — the venture case is the reference price (doc 06 §3) |
| 26 | "Your CAC looks too good." | It is flattering; loaded with 20% of engineering it is $26.1k with 9.0-month payback in year 3 — use that number (v1 model, doc 06 §2) |
| 27 | "Why do you need a Series A?" | The base model never needs it to survive; it is a balance-sheet and credibility raise (doc 06 §5) |
| 28 | "Why Turkey?" | Turkey is a beachhead, a proving ground and a cost base — not the market; its whole LLM API spend is an estimated $32–80M (doc 07 §10) |
| 29 | "What if Stripe drops you?" | An early risk conversation, a second processor (Adyen or Trolley) tested by month 6, and a halt rather than a workaround (doc 08) |
| 30 | "How do you know the buyer gets what was promised?" | In the transfer market the provider itself delivers the same service — substitution largely disappears; the later standardised form uses continuous checks with two independent methods (doc 20 §8; doc 04 §5) |
| 31 | "Export controls?" | Restricted-party screening at onboarding and nightly, delivery-region controls, end-use statements, separate counsel (doc 03 §5) |
| 32 | "What happens if a transfer fails?" | The buyer is refunded in full, the holder pays no fee, the failure is logged against the provider; payout never later than 28 days after collection (doc 20 §3) |
| 33 | "Can prices be negative?" | Yes: when a committed rate is above the market, the holder pays the buyer to take the obligation — a route that admits only positive prices could never transfer an above-market commitment (doc 20 §5) |

---

## 23. Claims guardrails

### 23.1 May say / may not say

| May say | May not say |
|---|---|
| "We are building…", "we have built…", "we have measured…" (only if measured) | "We operate…", "we clear…", "we publish an index", "our members", "our customers" (none exist), "benchmark" for our own figures |
| "The product is built end to end and runs on test services." | "The platform is live" / "launched" / "available" |
| "A licensed payment processor will hold the money." | "A licensed payment provider holds it" (present tense) until a processor is live |
| "We are filing / intend to file a comment with the CFTC by 20 October." | "We filed" — until the tracking number and permalink are confirmed |
| "No company has been incorporated yet." | Any entity, licence or registration |
| "Nothing moves without the provider's written consent." | "Provider X has agreed / is a partner" |
| "An assessment, labelled as such, until five transactions from three unrelated pairs." | Any real "index" value; demo series as data |
| "When your committed rate goes above market this becomes a provision question, and you will need a defensible number. There is no market price today. We are building one." | "We publish one." (until a price is published); "your auditor will require this" |
| "We will put your request to the panel and route the quotes back." | "We'll quote you a price" / "our price is X" |
| Azure date as the only urgency argument, Azure only | Any other urgency or price-direction claim |
| "A head start on a compounding dataset" | "A moat" |
| Turkey as beachhead, proving ground and cost base | Turkey as the market |

Never: enumerate four products on a first slide; use the retired "ad exchange for AI tokens" analogy; cite TurnKey Jet as comfort; describe the delivery assurance as uncapped, unlimited or full cover; quote a percentage below a provider's own price to that provider; name competitors first in public.

### 23.2 Banned words (doc 07 §7.3 and doc 17 §8.1 — the full list; these appear nowhere else in this document)

**doc 07 §7.3 (Howey and accounting risk):** "lock in today's price" · "your credits appreciate" · "returns" · "yield" · "ROI on your credits" · "traders on T&E made X%" · "investment" · "asset class" · "portfolio" · "position value" · "we buy / resell credits" · "save 30–70%" or any savings percentage · "we'll quote you a price" · "our price is X" · "your auditor will require this".

**doc 17 §8.1 (grey-market association):** "credits" as something T&E buys, sells, brokers, moves, holds, resells or transfers · "marketplace" · "exchange" as a common noun · "secondary market" · "second-hand" · "resale" · "surplus" · "excess capacity" · "cheap" · "discount" · "% off" · "wholesale" · "bulk" · "arbitrage" · "spread capture" · "savings" · "unused API credits" · "expiring credits" · "startup credits" · "guaranteed" · "risk-free" · "instant" · "no KYC" · "anonymous".

**CI lint strings (doc 14):** lock in · appreciate · returns · yield · investment · guaranteed savings · save 30 · auditor will require. Doc 10 adds for investor material: "asset", "ROI on capacity", and, for the later venue, "brokerage". The built site's lint holds 69 strings; the app adds "officer" and requires "allowed price range", "arranged by the T&E desk", "own-use pledge".

**Turkish seed list (founder [EST], counsel to complete):** getiri · yatırım · garantili tasarruf · ikinci el · indirim · tasarruf edin.

**Carve-out — identifiers only:** "Exchange of AI", "T&E (Token and Exchange)", exchangeof.ai, exchangeofai.com. This document also treats other organisations' proper names and product names as identifiers (Baltic Exchange; OpenAI's reserved-capacity product, written "OpenAI GC"; Microsoft's quoted policy text). In customer copy, prefer the short forms.

**Practices banned (doc 17 §9):** paid ads; Product Hunt; a "Show HN" launch; growth hacking, DM automation, connection bots; bought or scraped lists; booths and sponsorships; a Discord or community; a weekly editorial or marketing newsletter (the transactional weekly prices e-mail — double opt-in, prices only, no commentary — is built and permitted once real prices exist); publishing internal documents; "building in public" with metrics; naming or arguing with Touchmark, Silicon Data or Ornn; publishing an index, a price or anything called a benchmark early; any savings percentage; marketing hires; a design-system budget during the sprint.

### 23.3 Unverified-claims blocklist (doc 12 §3) — internal only until re-verified

- **The 2026 competitive set:** Stripe acquiring OpenRouter (~$7.5B, 19 Aug 2026; $113M Series B at $1.3B); OpenRouter revenue, take and developer counts; Touchmark (YC S26, 14 Aug 2026 launch, founders, Tölt Strategies / Dorothy DeWitt); Portkey → Palo Alto Networks and its $180M+ spend under management; Vectoral and its quotes; CISPA 45.83% relay identity failures; UCSB router study; CoreWeave (+25% list, 96% take-or-pay, $104B backlog); Nebius Q2 2026; ICE × Ornn OCPI; **Ornn vs Silicon Data disagreement**; Silicon Data $4.7M seed (DRW, Jump) and tickers; SF Compute figures; Stripe "one in six" fraudulent signups / 3.3M; **the Finout claim that no AI vendor discloses rollover** ("the single most exploitable claim … uncited"); Requesty.
- **Institutional and historical:** Stripe NMLS #1280479 scope; Arbinet 2003 figures; 14 bandwidth vs 320 voice trial members; Arbinet mechanics and Primus acquisition; RateXchange FY2000 revenue; ARIN 2024 IPv4 transfers and RIPE +6.8M addresses; Nord Pool €30,000 collateral; NYMEX WTI spec; BIFFEX ~2002; dry FFA lots 2021; Global Crossing; Baltic revenue (~£18–20M, [SOFT]).
- **The CFTC docket facts themselves** (docket number, RIN, Federal Register cite, deadline) and the two CFTC quotes — re-verify verbatim; "misquoting a regulator inside that regulator's own docket is the highest-consequence error available".
- **Also:** CFTC withdrawal of actual-delivery guidance (10 Dec 2025); "no public company has recognised an onerous provision on unused AI capacity" (say "we are not aware of one"); **Microsoft $329.1bn, Meta $278.99bn + $349.31bn ($53.52bn due 2026), CoreWeave $60.7bn RPO**; KBF and MET verification figures; Artificial Analysis index details; model deprecation dates; **H100 $2.19–$11.06 (5.05× dispersion), medians $4.17 / $7.89** ("the deck's headline number" — rebuild from observations first); enterprise LLM share Anthropic 40% / OpenAI 27% / Google 21% (~88%); Turkey ">60% of non-adopters cite legal uncertainty"; YC deal terms.
- **Correction outstanding:** the research digest and regulatory memo state the 5 Oct CME date without "pending regulatory review" — always add it.
- **Retired lines:** "Nobody publishes this one" (refuted: posted rates are published); "Twenty-nine percent of it is wasted" (breaks the Flexera rule); "The clearing layer for AI compute"; the V3 "criticised by name last week"; the one-minute pitch's "seven days ago" and "October fifth".

### 23.4 Number-format rules

- Every figure: unit, date (and time zone for published prices), sample count for prices, tag.
- Dates as "13 Oct 2026"; thousands with commas, decimals with a point; USD as "$1,250,000.00"; TRY as "TRY 1,250,000.00"; identical strings in EN and TR.
- Ranges, not means, at small samples; never annualise or extrapolate a small sample to a market size; never round in a way that flatters.
- The 29% always with "provisioning waste, not forfeited commitments"; Cast.AI's 5% always "as low as", a floor.
- CME futures always "pending regulatory review" until confirmed listed.
- Quote Microsoft's Azure policy verbatim, never paraphrased as "non-transferable": "Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date."
- Gate score: 13 of 18 (one gate unscored), never 15/20.
- Model figures labelled "plan (model v2.1)"; estimates labelled "estimate"; founder-input figures "not final".
- No figure from the demo database, ever.

---

## 24. Glossary

| Term | Plain meaning |
|---|---|
| **AI commitment** | A contract to pay for AI capacity whether or not it is used: a reservation, a prepaid amount, an enterprise minimum, or a take-or-pay GPU contract |
| **Take-or-pay** | A contract where the buyer pays for the agreed amount even if it uses less |
| **PTU** | Azure OpenAI Provisioned Throughput Unit — reserved AI capacity on Microsoft Azure |
| **GSU** | Google Vertex AI generative capacity unit — reserved capacity on Google Cloud |
| **Bedrock PT** | AWS Bedrock Provisioned Throughput — reserved capacity on AWS, billed hourly |
| **OpenAI GC** | OpenAI's reserved-capacity product: 1–3 year terms, up to 1B tokens a minute, not locked to one model |
| **GPU clouds (neoclouds)** | Specialist compute providers such as CoreWeave, Nebius, Lambda, Together and Crusoe |
| **Stranded value** | The part of a commitment that will expire unused |
| **Strand-lock date** | The date after which the unused value can no longer be recovered by using more |
| **The four numbers** | Total commitment and expiry; projected consumption; projected stranded value and its date; effective price per unit of capability |
| **Register** | The measurement part of the product ("Commitments" on screen) |
| **Slice** | A defined amount of one company's commitment, in its own unit, that the provider moves to a buyer's account and bills to the buyer |
| **Holder / seller** | The company or person giving up an unused slice |
| **Buyer** | The company or person receiving the slice, under its own provider agreement |
| **Consent** | The provider's written approval of one transfer, from a named authority |
| **Standing carve-out** | A provider's advance approval for a class of transfers, so each needs no separate letter |
| **Face value** | Units × committed rate — the base for fees, whatever the transfer price |
| **Allowed price range** | The range in which a slice can be priced: the buyer's ceiling and the holder's floor; refused if empty (internally: the corridor) |
| **Negative price** | When a committed rate is above the market, the holder pays the buyer to take the obligation |
| **Print** | One completed, arm's-length, evidenced transfer that can feed a price series |
| **Evidence (proof) pack** | Signed schedules, consent, execution confirmation and the settled price that make a print |
| **Assessment** | A price figure published below the data threshold, clearly labelled as such |
| **Five-print threshold** | At least five arm's-length transactions from three unrelated pairs, no pair above 40%, no contributor above 30%, before a figure is published unflagged |
| **Index administrator** | The separately governed entity that will publish prices; not yet incorporated |
| **Oversight committee** | The body that approves methodology, with an independent majority and at least one member with no interest in volume |
| **Desk** | The small human team that arranges transfers and recovery work; "broker, never dealer" |
| **Broker, never dealer** | T&E arranges and routes; it never trades for its own account, holds inventory or quotes as principal |
| **Mode 1 / 2 / 3** | How prices form for an instrument: arranged by the desk → request for quotes → posted offers |
| **Phase A / B / C** | How deeply a provider integrates: consent per transfer → partner channel → native console feature |
| **2·1 / 2·2** | The transfer market (built) / the later standardised graded-capacity venue (not built) |
| **KYB** | Know Your Business — identity checks on companies (tiers T1 buyer, T2 holder, T3 contributor) |
| **Own-use pledge** | The buyer's promise to use the capacity itself, not pass it on |
| **Four-eyes** | Two people must approve a sensitive change |
| **Personal / Just me / Team / Departments** | The four account experiences |
| **Experience** | The version of the product a user sees, derived from who they are |
| **Spot** | Delivered now, not at a future date |
| **Forward-market tripwire** | Interchangeable listings + future-dated delivery + a public price would make a forward market; refused by design |
| **Cash-settled instrument** | A contract paid in money against a price, with nothing delivered — never offered by this entity |
| **DCM** | A US derivatives venue registered with the CFTC (designated contract market) |
| **IOSCO Principles** | International principles for financial benchmarks (e.g. inputs anchored in arm's-length transactions) |
| **Rule 180.1** | The CFTC's anti-manipulation rule reaching spot transactions connected to listed contracts |
| **Monex** | *CFTC v. Monex* (9th Cir. 2019): "actual delivery" needs real possession or control by the buyer |
| **Howey / Munchee** | The US securities test; *Munchee* shows marketing copy alone can create a security |
| **Law 6493** | Turkey's payments and e-money law, supervised by the central bank (TCMB) |
| **Law 7518** | Turkey's crypto-asset law; tokenising is outside the company's perimeter |
| **Decree 32** | Turkish FX rule: service contracts between Turkish residents must be in lira |
| **KVKK** | Turkey's personal data protection law and authority |
| **MASAK** | Turkey's financial crimes investigation board (AML) |
| **ETBİS** | Turkey's e-commerce registry |
| **MiCA** | EU crypto-asset regulation; defined by distributed-ledger technology |
| **IFRS 16 / ASC 842** | Lease accounting standards; some reserved-hardware contracts are leases |
| **IAS 37.68** | The onerous-contract rule: a fixed rate above a falling market can become a provision question |
| **Stranding Scan / Stranding Assessment** | The free 30-day, read-only read of a company's AI bills |
| **SUM** | Spend under management — annual AI spend connected to measurement |
| **Uplift (U)** | The hypothesis that transferability makes customers commit more; unmeasured |
| **Model v2.1** | The 14 Sep 2026 financial model; Scenario A is the base case |
| **M1, M2 …** | Model months: M1 = Sep 2026, M48 = Aug 2030 |
| **Connect list** | The 49-row checklist of every vendor connection from mock to live |

### 24.1 Internal appendix (later standardised form; not built; not for decks)

| Term | Plain meaning |
|---|---|
| **DGT** | The planned standardised contract unit for the later form: graded AI throughput in a delivery window, data class and region |
| **dTok** | A normalised token that counts delivered work, comparable across providers; the unit of account inside the DGT lot (relationship still open, §25 Q21) |
| **Grade (G1–G4)** | A published band of capability and speed for the later standardised unit |
| **Data class (D0–D3)** | Data-handling level: open → no training → zero retention → zero retention with residency and certification |

---

## 25. Open questions for the founder

**Story and team**
1. Founder biographies: background, prior companies and roles, education, why this problem, the starting moment, why Istanbul (founder-log questions 1–6 are blank).
2. Confirm that Mehmet Buğra Alageyik is the commercial cofounder "CF"; titles (who is CEO, who signs the CFTC letter); how long you have known each other; equity split.
3. Advisors, angel supporters, counsel firms by name (none in the sources).
4. Whether to disclose that the code is written by AI coding agents the technical founder directs.

**Status and traction**
5. Was the CFTC comment letter filed on 13 Oct 2026? Tracking number, permalink, final text, counsel sign-off; were the docket facts and quotes re-verified?
6. Has any transfer or print closed? Status of the intra-group Azure pilot, the first arm's-length transfer (target 23 Oct), the Azure partner meeting, the GPU-cloud consent talks.
7. Design partners and "the number" (N companies, $X committed and unconsumable, expiry date D); any LOIs, paid pilots, references; waitlist and enquiry counts.
8. Has any provider agreed to consent to a transfer, even in principle?
9. Sprint outcome: tenants connected, reports delivered, YC application and video submitted, which batch.

**Company and legal**
10. Entities: anything incorporated since 11 Oct? Names, jurisdictions (Turkey, Delaware), public business address; the separate index administrator's timing.
11. Counsel: which firms; which opinions exist (whether a buyer fee makes T&E the buyer's agent; Turkish payments perimeter, withholding, e-money fork, New York money transmission, escheatment, export controls, *Monex* delivery, slice vs novation, lira for USD-denominated commitments, Anthropic §D.4 conditional search).
12. Is the marketing-constraints policy signed? Are GOV1–GOV4 written?
13. Stripe risk conversation outcome; second processor tested?
14. ETBİS, Claude Partner Network, Azure partner (CSP) onboarding status; KYB vendor contract.
15. Trademark checks; are exchangeof.ai and exchangeofai.com registered; where are the wordmark and lockup files?
16. Trust credentials for enterprise buyers beyond the plan (DPA template, SOC 2 timing, insurance, EU GDPR representative).

**Product and money**
17. Final fee schedule today: 10% / 8% / 8% + 2%? Who pays which share under posted offers? Are the first three transfers fee-waived? Is KDV added on top?
18. Measurement pricing: Scenario A list prices ($1,500 / $3,500 / $8,500) or Scenario B (×0.4)? Does the Register still sell standalone?
19. Which lead for each audience — transfer first (this document's choice) or measurement first?
20. Value proposition for individuals and one-person companies (the corpus has none).
21. Public name of the standard unit (DGT vs dTok) and what it stands for.
22. The index: "Index" or "Assessment" on any public chart before the threshold; the unit of the first real series ($/M dTok by grade, or effective all-in $ per unit by instrument).
23. Is the S8 open-weight network idea (4 Sep, separate brand, principal role) adopted, shelved or rejected? This document treats it as not part of the company.

**Raise**
24. Is a round open now? Amount, instrument, valuation, use of funds with a percentage split; who provided the $400k M1 capital.
25. Government and regulator asks beyond the CFTC letter (Turkish authorities, EU) — the sources contain none.
26. Which market figures are cleared by doc 12 for public use (BCG, provider run-rates, Gartner, CoreWeave filings, H100 range)? Assign owners and dates to the blocklist.
27. Any measured CAC, sales-cycle or assessment-to-paid data yet (Scenario B switches at ≥37% on the first 30).

**Raised by the 13 Oct consistency check**
28. The CFTC statement of interest calls the present work "instrumentation", while this document leads every audience with the transfer. If the letter is not yet filed, add a flat, true clause about the transfer software (§13.6); if it is filed as drafted, the transfer product is described everywhere as "being built". Which?
29. Buyer fee: does a 2% buyer fee make T&E the buyer's agent (ticari temsilci; PSD2 Art. 3(b)) and lose the commercial-agent exemption? Until counsel answers, the one-pager shows no buyer fee.
30. The built demo seeds Anthropic capacity as a posted instrument, while the strategy treats Anthropic as stage 0. Change the seed, or keep it demo-only?
31. Rename the on-screen "Trader" role (e.g. to a combined buyer-and-seller seat)?
32. Doc 07 objection 10 ("the name is the ambition") conflicts with doc 17 §8.1 ("a proper noun, never a description"). This document follows doc 17; confirm.

---

## 26. Source map

**Slice notes (read in full):** `Desktop/T&E/work/brief/notes-strategy.md`, `notes-market.md`, `notes-product.md`, `notes-money.md`, `notes-legal.md`, `notes-gtm.md`, `notes-org.md`, `notes-built.md` (13 Oct 2026).

**Corpus and app sources they cite** (corpus at `Desktop/İşler/TnE/exchange-of-ai/`; later strategy at `Desktop/T&E/token-trade/`; app at `Desktop/T&E/exchangeof-ai/`):

| Section | Main sources |
|---|---|
| §0 How to use | doc 12 (status vocabulary); doc 11 Part 2.3 (claims rule); INDEX; notes-* conflict lists |
| §1 At a glance | doc 15a (naming); doc 02 §2.2–2.3; doc 12 §1–2; BRIEF §11; ADR-0017 §3; connect list |
| §2 Pitches | app `messages/en|tr/landing.json`; doc 01 change log; doc 10 §1–3; doc 19 §10 |
| §3 Problem | BRIEF §1; doc 19 §1–2; doc 02 §1.1, §2.2–2.6; doc 03 §2, §7; doc 05 §2; doc 01 Part 1 |
| §4 Why now | doc 02 §3–4; doc 12 §1; doc 11; INDEX; doc 01 L9, S4 |
| §5 What we are building | docs 19, 20, 04, 05; 06-v2; ADR-0002, -0014, -0015, -0016, -0017; walkthrough; method page |
| §6 Who it is for | doc 07 §3; doc 02 §9; doc 13 Tension 4; doc 20 §7; ADR-0013, -0016; founder decisions 25 Sep, 9 Oct |
| §7 Market | doc 02 §2; doc 06 §3; digest §E, §K; doc 12 §2–3 |
| §8 Competition | doc 02 §4–8; doc 01 Part 5; V3 §4; research/analogues.md; doc 12 |
| §9 Business model | doc 20 §6; 06-v2 §1–2; doc 06 §1–2; doc 07 §6; doc 19 §4, §7; landing FAQ; ADR-0003, -0017 |
| §10 Financials | `financial-model-v2.csv`, `model_v2.py`, 06-v2 §3–6; BRIEF §11; doc 06 §4–8 and corrections |
| §11 Status | notes-built; connect list; debt register; ADR-0016, -0017; STOP1–3; walkthrough; demo-accounts; site plan v2; marketing site |
| §12 Go-to-market | doc 07 §1–6, §11–12; doc 14 §0–5; doc 17 §2–9; paket-2 |
| §13 Regulation and trust | doc 03; doc 08; doc 11; doc 12; regulatory memo; doc 20 §8–10; BRIEF §8–9; app trust rules |
| §14 Risks | doc 01 Part 7; V3 §7; doc 08 §11–12; doc 19 §8; doc 13; notes-built §9.6 |
| §15 Team | doc 09; doc 14 §1; founder log; atama.md; marketing site /legal; doc 03 §3 and the 11 Oct founder decisions (§15.4) |
| §16 Roadmap | doc 14; doc 19 §9; 06-v2 §6; BRIEF §10; ADR-0017 §3 |
| §17 Ask | doc 06 §5; BRIEF §11; 06-v2 §6; doc 10 slide 11 |
| §18 Brand | doc 15a; doc 18; logo/README; site plan v2; ADR-0006, -0008, -0010; CLAUDE-app rules |
| §19 Playbooks | all of the above; doc 11 Part 5; doc 13 Channel 5; landing copy |
| §20 One-pager | §1–§17 of this file |
| §21 Decks | doc 10 §4 (updated to 13 Oct 2026); other outlines derived from §2–§17 |
| §22 Objections | doc 07 §7.4; doc 10 §5; doc 03 §15; notes-strategy §22; notes-money §14 |
| §23 Guardrails | doc 07 §7.3; doc 17 §8–9; doc 14; doc 10 §6; doc 12 §3; site plan v2; ADR-0003 #19 |
| §24 Glossary | doc 20 terminology; doc 04; notes-product §16 |
| §25 Open questions | the open-question lists of all eight notes |

*End of master brief.*
