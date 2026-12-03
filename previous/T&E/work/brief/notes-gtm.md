# T&E / Exchange of AI — GTM slice notes

Prepared 13 Oct 2026 from four files. Slice: go-to-market, ideal customers, discovery script, the ten objections, audiences and distribution, the sales package, banned words.

## 0. How to read these notes

**Source keys (all under `/Users/cagancaliskan/Desktop/İşler/TnE/exchange-of-ai/`):**
- **[07]** = `docs/07-go-to-market.md` (prepared 26 Aug 2026, owner Founder, "Operating document, not a deck"). Section numbers are the file's own.
- **[17]** = `docs/17-distribution-and-audience.md` (prepared 26 Aug 2026; covers Mon 31 Aug to Fri 23 Oct 2026).
- **[P2]** = `paket-2-sat.md` ("Hafta 1 — sat ve desk paketi", Turkish; the sales package for week 1, items CF1, CF2, CF7, CF8). It quotes [07], `14-yc-roadmap.md`, `02`, `17`, `05-prd.md`, `09-operating-plan.md`, `06-business-model-and-financials.md`.
- **[TODO]** = `todo-CF-ticari.md` ("CF — yapılacaklar · Hafta 1", Turkish; 38 items for the non-technical cofounder).

**Provenance tags.** None of these four files uses the [HARD]/[MED]/[SOFT]/[EST] scheme. The only tags in this slice are: **[VERIFY]** (a Turkish/regional detail the author could not confirm; "Do not repeat an unverified name to a customer", [07] header), **(estimate)** / **(estimate — replace by the tenth scan)** (inline), and **[UNVERIFIED]** (YC deal terms, [07] §10). Every figure below is therefore written "untagged" unless it carries one of those marks. The original research digest (`../research/00-digest.md`), which would carry the real tags, is not in my slice. A deck writer must not promote any untagged figure here to "verified" without checking that digest.

**Voice.** Founders in the corpus: **F** = the founder in Istanbul, **E** = founding engineer; in [17] and [P2] they are **Ç** (technical, writes all the code) and **CF** (non-technical, owns sales and writing). External counsel: **C-TR** (Turkish) and **C-US**.

**Time stamp warning.** The files were written 26–28 Aug 2026. Today is 13 Oct 2026, which is the very date the corpus sets as the CFTC letter filing target (Week 7). Anything the files say is "planned" for 31 Aug to 12 Oct is now either done or slipped, and my slice cannot tell which. See section 19 (open questions).

---

## 1. The GTM thesis in plain words

**External sentence (one only):** "**T&E builds the price of compute.**" ([07] header, §1, §7.1). Say it and stop. T&E (Token and Exchange) is the holding entity and is "never marketed"; the platform is **Exchange of AI**, domains `exchangeof.ai` and `exchangeofai.com` ([07] header; [17] header; naming decision in `15a-naming.md`).

**Three activities underneath, internal only** ([07] §1): 
- **Register** = how we get the data (measures what a company committed to, will consume, will strand).
- **Desk** = how we get the prints (brokered trades; service work on the customer's own contracts).
- **Index** = the output, with the venue as what the Index becomes.

Never recite four products to a customer, provider or investor: "a two-person team that lists four product lines has lost the room before the second one" ([07] §1, §7.1).

**The flywheel (per `../diger/01-V3-the-flywheel.md` §2, cited in [07] §1):** exposure data → brokered trades → prints → index credibility → venue flow → more prints. "A loop, not a queue."

**What can be sold first** ([07] §1):
1. **Register** sells in month one to a FinOps or finance buyer: no provider permission, no custody, no transfer, no legal surface. Sells because "29% of cloud spend is now wasted (Flexera 2026, first uptick in five years, AI-attributed)". Caveat the corpus insists on: Flexera measures provisioning waste (idle, oversized, orphaned resources), not prepaid-commitment forfeiture. The bridge is Finout's finding that "no AI vendor discloses whether unused committed capacity rolls over or is forfeited."
2. **Desk** is sellable at a **15% success fee**, only to a customer Register has already measured, because the fee is collectable only against a counterfactual published before the engagement. It is the revenue carrying the company from **month 7** while the venue is illiquid.
3. **Correction to old strict sequencing:** Desk outreach does not wait for Layer 0 (Register). A brokered deal needs a conversation, not software, and every closed deal is a **print** (an arm's-length transaction at a known price, for a known grade, on a known date), "the top rank of IOSCO Principle 8's data hierarchy". So Desk produces index-grade prints with no venue and no financial settlement; provider consent is needed one deal at a time, not for a marketplace. Hence the first outreach call goes out in week 1.
4. Desk is also how to enter a provider's room: as the party raising their commitment renewal rate, not as a reseller.
5. **Layer 0 manufactures the hedging demand the venue runs on: the exposure register, not the order book.** A Register customer's stranded PTU cannot be listed without per-transaction provider consent, so it is not an order-book entry. What Register produces is the exposure register: every customer a known, quantified, dated position, long a committed grade and short an uncommitted one. Per **Corkish, Holland & Vila**: hedging demand is the input and liquidity is the output; "liquidity is a consequence rather than a cause of contract success" ([07] §1). This is described as "the AWS RI Marketplace's structural advantage assembled privately, one side at a time."

**Honest ranking of channels ([07] §4):** "exactly one channel produces revenue at this stage, and it is the founder's calendar."

---

## 2. The wedge conversation (discovery script)

### 2.1 The opening question (verbatim, [07] §2)
> "How much AI commitment do you hold, when does it expire, and can you tell me today how much of it you'll strand?"

- Used "in every deal, in every tier, in every geography."
- "Nobody can answer. **The silence is the demo.**" The product is "producing, in real time, the experience of a senior person discovering they cannot answer a question about their own budget in front of a colleague."
- Ask within the first 90 seconds, before context-setting, then stop talking. "The pause is the product." The common failure for a technical founder is filling the pause.
- Turkish version to memorise ([TODO] CF-13): "Ne kadar AI taahhüdünüz var, ne zaman doluyor, ve bugün ne kadarını yakacağınızı söyleyebilir misiniz?" ("O sessizlik ürünün kendisi").

### 2.2 The four blank lines (whiteboard, written before asking) ([07] §2)
1. Committed AI spend, all providers — $ ______
2. Expiry date of the nearest tranche — ______
3. Projected consumption against it — $ ______
4. Projected stranded value, and the date it dies — $ ______ / ______

Then: "I'll fill these in for you in thirty days, free, read-only. If any of them surprise you, we should talk. If none do, I'll leave and you'll have a report worth having."

### 2.3 Expected answers and follow-ups ([07] §2.1)
| They say | Meaning | Follow-up | Lands |
|---|---|---|---|
| "About $X/month on OpenAI/Azure." | Quoted spend, not commitment. Most common answer. | "That's consumption. I'm asking what you owe regardless of use. Is there a minimum in the Order Form? A PTU reservation? Provisioned Throughput? A GSU?" | Room goes quiet "~70% of the time" (untagged, a script observation, not a measured stat) |
| "Finance has that." | Signer and consumer are different people, "the structural fact of this market". | "That's the problem I want to show you. Fifteen minutes with them? I don't need your rate, just the commitment amount and the term end date." | Multi-threading on call one, free |
| "It's in a spreadsheet." | The honest answer. | "When was it last updated, and does it have expiry dates? Send me a screenshot with the numbers redacted." | The screenshot is "the best sales asset you will own" |
| "Roughly 20% goes unused." | Confident, rare; test it. | "Against which commitment, over what period, and how do you know? Bedrock Provisioned Throughput bills hourly whether you call it or not." | Usually a feeling; if it holds, "your best design partner" |

### 2.4 The four facts to cite — "use exactly four" ([07] §2.2)
| Fact (as in corpus) | How to say it | Discipline |
|---|---|---|
| **Flexera 2026: 29% of IaaS/PaaS spend wasted**, first uptick in five years, AI-attributed (untagged) | "Cloud waste fell for five years. It went up this year, and the survey names AI workloads — and that survey measures idle and oversized resources, not forfeited prepaid commitment. Nobody measures the commitment side at all. That is the part we do." | Credibility opener. Always say the second sentence; using 29% as the forfeiture number is "the one thing a FinOps buyer will catch." |
| **Finout: no AI vendor discloses rollover or forfeiture; utilization visibility is broken across every provider** (untagged) | "Nobody publishes rollover terms. Not one vendor. You cannot look this up." | "Most exploitable fact in the research." Deliver as absolution: not incompetence. |
| **Cast.AI: enterprise GPU cluster utilization as low as 5%** (untagged) | "There are measured clusters running at 5%." | Say "as low as": a floor from a biased sample, not a fleet average. |
| **CoreWeave: 96% of revenue take-or-pay, +25% list in July 2026, "effectively sold out"** (untagged) | "Supply isn't stranded — they're sold out and raising prices. The waste is all downstream, at people who signed take-or-pay." | Reframes buyer-of-a-cost-tool into holder-of-an-inventory-position. |

Optional fifth, for a CFO pushing on why now: the **CFTC opened a compute-derivatives rulemaking on 19 August 2026** stating that "price formation primarily occurs in opaque bilateral transactions." "Timing evidence, never a product claim."

### 2.5 The close and the disqualifiers ([07] §2.3)
- **Close (never changes, free):** 30 days of read-only access, one written report with the four numbers, no obligation, no exclusivity, mutual NDA if wanted. "The ask is a read-only key, not a budget."
- **Disqualify fast and out loud** ("buys more credibility than any pitch"):
  - No commitment of any kind and under **$150k/yr on-demand**: refer to a gateway and leave.
  - Fully self-hosted on owned hardware, no reserved cloud capacity: wrong product today, revisit at Layer 2.
  - They answer all four numbers accurately: congratulate, write down how, treat as advisor or hire.
  - Individual developers and sub-**$50k/yr** teams: explicitly out (no commitment, no budget line; consumer-adjacent sales drift toward a regulatory perimeter B2B compute credits sit outside).
- *Possible supersession:* the product built in Sep–Oct 2026 may serve personal users and tiny companies (this is from Cagan's memory index, not from my four files). If so, the "individual developers explicitly out" ICP exclusion is superseded for the built app. I cannot confirm from this slice.

### 2.6 Week-1 outreach hook ([07] §11 W1; [P2] CF2 §2.2)
"The week's outreach hook is a measurement hook, not a price-timing hook: 'your Sonnet line item changes on 1 September — do you know what it does to your committed-spend burn-down?'" (dated; now past).

### 2.7 The Azure exchange cliff: the one legitimate urgency argument ([07] §7.1, [P2] CF7 §7.4)
- Quoted Microsoft policy: "Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date."
- **1 February 2027 = model month M6** (five months into plan, "not seventeen").
- Consequence: a holder of an Azure reservation bought before that date has "exactly one exchange left, ever."
- Sentence to use: "If you're holding an Azure reservation bought before February, you have one exchange left. Do you know what you'd spend it on? We can tell you in thirty days, read-only, for free — and that is worth more before you spend it than after."
- Why legitimate: a term in a contract the customer already signed, published by the counterparty, verifiable in a minute, no forecast, no price-direction claim. Do NOT stretch to Vertex GSU, OpenAI Guaranteed Capacity portability or internal reallocation (no such cliff).
- Operational: flag every account with Azure Foundry or PTU exposure and work them first, before M6. "A founder-desk play that expires before the desk lead starts at M7."

---

## 3. Ideal customer profiles (three tiers, by layer)

**Lettering warning** ([07] §3): doc 07's Tier A/B/C are whole layers; doc 02 §9's A/B/C are Layer 0 sub-segments. Never mix them. Tier A is "who you sell to this quarter."

### 3.1 Tier A — Layer 0 design partners, months 0–9 ([07] §3.1)
| Attribute | Definition |
|---|---|
| Size | 250+ employees (Turkish enterprise) or 50–500 FTE Series B/C where inference is COGS |
| AI spend | **$100k–$5M/yr** (estimate, Turkish cohort); **$200k–$2M/yr** for AI-natives |
| Qualifying signal (all three) | (1) an existing Azure/AWS/GCP commitment; (2) an AI line drawn against it, or a separate OpenAI/Anthropic Order Form; (3) the signer is not the consumer |
| Industries | Banking and bank tech subsidiaries; telco; e-commerce and marketplaces; airlines and travel; large retail and holding-group tech arms; mobile gaming; AI-native scale-ups |
| Geography | Istanbul and Ankara in person; then MENA/Gulf via one partner; US via YC |
| Titles | CTO/CIO (sponsor); Finance Director/FP&A (holds the commitment number); Head of Cloud/Platform (holds consumption); Category Manager, cloud and software (holds the contract). Turkish practical entry: "Bilgi Teknolojileri Direktörü" or "Dijital Dönüşüm / Teknoloji GMY"; also "Finans Direktörü" ([17] §2.1) |
| Entry to land | Free 30-day Stranding Assessment to **Register Business, $3,500/mo** |
| Cycle | 3–8 weeks to scan, 8–14 weeks to paid (estimate — replace by the tenth scan) |
| Hard disqualifier | Cannot grant read-only billing access within 30 days. "Regulated-data blockers are usually solvable; procurement paralysis is not." |

**Why Turkish and regional enterprises first (not "because it is home")** ([07] §3.1):
1. You can be in the room: Layer 0 is an integration sale against Order Form PDFs, PTU reservations and GSU consoles, "won sitting next to someone while they find the document"; ten in-person meetings a week from Istanbul at zero travel cost versus three Zooms from San Francisco.
2. They buy an audit, not a marketplace: "over 60% of Turkish non-adopters cite legal uncertainty as their top barrier" (untagged); measurement answers that objection where a venue amplifies it.
3. Two signatures, not nine (a CIO and a CFO one floor apart).
4. The cost base makes a free product survivable: thirty giveaway assessments "is a rounding error at Istanbul salaries and a funding round in California."

**The actual ICP in one sentence:** they "signed a multi-year cloud EA in 2024–25 with an AI allocation bolted on in 2025–26, sized by someone extrapolating a pilot, and nobody owns the expiry date. Find the account where three people each assume a fourth is tracking it."

### 3.2 Tier B — Layer 1 desk clients, months 6–18 ([07] §3.2)
- Profile: the **76% of large enterprises spending >$5M/mo on public cloud** (untagged); commitments **$5M+**; AI-attributable **$1M–$50M/yr**.
- Why more pain: sized on steeper forecasts, more often model-locked (Azure PTU, Bedrock Provisioned Throughput), unwind worse: Vertex GSUs charge the full term on early cancellation; OCI has a **744-hour** floor; Azure reservation cancellations refund to the original payment instrument (not as Azure credit) and are capped at **$50,000 per rolling 12 months across all reservations** on the billing profile or enrolment (a shared ceiling).
- Titles: VP Procurement/Category Manager (owns renegotiation); CFO/FP&A (owns the write-off); Head of Platform (owns internal reallocation).
- Trigger events ("this is the pipeline"): renewal 90–120 days out; quarter-end true-up; a deprecation orphaning a model-locked reservation (**OpenAI gives preview models as little as two weeks' notice**); M&A duplicating commitments; from 2027, Rubin-driven repricing.
- Deal shape: **15% of documented value recovered** (band 10–20%). Worked example: **$8M commitment, 25% stranding, half recovered = $150k from one account.**
- Operating rule: **"never sell Desk cold."** The 15% is collectable because Register published the counterfactual first; cold reclamation "makes you a cost consultancy arguing about attribution." (Note [P2] CF7 §7.6: this rule is about the fee, not the print or outreach.)

### 3.3 Tier C — Layer 2 participants, months 12–30 ([07] §3.3)
| | Sell side (structurally long) | Buy side (structurally short) |
|---|---|---|
| Who | CoreWeave's customers (not CoreWeave); enterprises holding take-or-pay they will not consume; from 2027, Hopper-commitment holders; anyone with an orphaned model-locked reservation | Spiky-demand AI natives, agencies with client-funded bursts, under-committed enterprises, emerging-market buy side (Turkey, MENA, India, SEA) |
| Motivation | "Recover something from a total loss." Worth $0 at expiry; "the easiest sale in this document" | Price and paper. Affordability gap **4–8x Turkey, 10–20x India/Nigeria** (estimate); also cannot buy from a relay: no DPA, no provenance, no recourse |
| Titles | Head of Infrastructure, CFO, Category Manager | Head of AI Platform, Head of Infrastructure; in emerging markets, the founder directly |
| Blocker and answer | "Am I allowed to?" Structure, not reassurance: physical settlement is provider to buyer under the buyer's own agreement; T&E never holds the credit or the key | Trust: venue guarantee, KYB'd counterparties, continuous grade surveillance |
| Fees | **3% take; $4,000/yr membership + KYB** | **6% take; $2,400/yr membership** |

- Membership is "a GTM instrument, not a revenue line": a fraud relay will not pay $4,000 and submit to KYB.
- Origination asymmetry: Touchmark, OpenRouter, Silicon Data and SF Compute all originate supply-side; "T&E and the AWS RI Marketplace are the only demand-side originators," and AWS capped theirs at **$50,000 lifetime per seller**.
- Tier C sell side = "the season-ticket-holder class."

### 3.4 Cross-reference: doc 02 §9 Layer 0 sub-segments (as quoted in [P2] CF1 §1.7)
"B is the revenue segment, C the learning segment."
| Seg | Profile | AI spend | Titles |
|---|---|---|---|
| A. AI-native scale-ups | 50–500 FTE, Series B/C, inference is COGS | $200k–2M/yr | Head of Platform/Infrastructure, VP Engineering, first Finance Ops hire |
| B. Committed enterprises | 76% of large enterprises >$5M/mo public cloud; 45% use AWS RIs, 48% Google CUDs | $1M–50M/yr AI-attributable | FinOps Lead/Director of Cloud Economics, Head of Cloud CoE, CTO office, Category Manager |
| C. Turkey/MENA beachhead | Firms with existing Azure/AWS/GCP commitments; **24.1% of 250+ employee Turkish firms use AI** | $100k–5M/yr (estimate) | CTO, CIO, Finance Director |
(all untagged here; quoted second-hand from doc 02 via [P2].)

### 3.5 Buy-side motion: where buyers come from, ranked ([07] §3.4)
The plan was sell-side end to end, with buyers hard-coded at a fixed multiple of sellers (no funnel, CAC or channel); resolved in `13-resolving-the-open-tensions.md` Tension 4: "the two-sided book was hiding inside the Register the whole time."

- Nobody is simply "long capacity": a company is long the grades it committed to and short the grades it uses on demand. Enterprise LLM API spend splits roughly **Anthropic 40% / OpenAI 27% / Google 21%** (untagged), and almost nobody commits to all three. So the Register reveals both legs of a position: "you are long $2M of G2 capacity expiring in March and short roughly $400k a month of G1" (illustrative sentence, not a data point).

| # | Source | CAC | Why | Confidence |
|---|---|---|---|---|
| 1 | Cross-grade Register customers | ~Zero | Already acquired; the product reveals the short leg | High |
| 2 | Providers and neoclouds as natural shorts | BD, already budgeted | They hold capacity and want to lock revenue. "Offtake is the most important word in all of AI." | High |
| 3 | CFO hedging demand | Marginal | Same buyer as the Register, a quarter later | Medium |
| 4 | Emerging-market physical demand | High, unproven | Converts capacity worth $0 at expiry into **$0.20–0.40** (untagged); needs provider consent for physical delivery | Low — "do not build the GTM on it yet" |
| 5 | RFQ quote panel | Operational | Guarantees every RFQ gets a quote; coverage mechanism, not demand | Broker function, never dealer |

- Strategic point: sources 1 and 2 are a consumer-hedger and a producer-hedger, "the classic commodity-market pairing", so the early market "is not speculator-dependent." "Say this."
- Hard rule: T&E solicits quotes from a provider panel and **never quotes as principal** ("solicit, route, never make"); quoting puts inventory on the balance sheet, damages the Howey "efforts of others" defence, and creates the Tension 5 conflict.

---

## 4. Channels (per layer) — [07] §4

| Channel | Layer | Works now? | Cost | Contribution months 0–12 | Read |
|---|---|---|---|---|---|
| Founder-led sales | 0, 1 | Yes, the only one | $0 | **~90% of pipeline** | 10 wedge conversations/week is the plan |
| AI/FinOps consultancy referral | 0, 1 | Partly, from M3 | rev-share | 10–20% by M9 | Highest-leverage partner channel |
| Cloud reseller/CSP partners | 0, 1, BD | Slow, 6–9 months | **$1,000** | Low revenue, high strategic value | Fund as BD, not sales |
| Technopark/accelerator network | 0 | Partly | $0 | Grants, credibility, ~5 warm intros/month | Value is the 1,700+ R&D centres and corporate innovation arms, not startups |
| CFO/procurement communities | 0, 1 | From M4 | Time | 5–10% | Slowest to warm, best converting |
| Content and regulatory positioning | all | Yes, not as lead-gen | Time + counsel | Credibility, not leads | "The CFTC letter is worth a year of blog posts" |
| Developer-led/PLG | none | **No** | none | ~0 | "Say it out loud before an investor asks" |

- **Founder-led mechanics:** ten wedge conversations per week, one spreadsheet with the four blanks as columns. Sourcing: Sales Navigator on `CTO OR CIO OR "Bilgi Teknolojileri" OR FinOps OR Bulut` at Turkish firms >250 FTE; second-degree intros through technopark and gaming networks; founder's university alumni network. **"Meeting-to-scan is the metric, not meeting count."**
- **Consultancies:** two shapes: **referral at 15% of first-year Register revenue on collection**, or **co-delivery** where they run the provider negotiation and T&E supplies measurement for **40% of the Desk fee** (better; scales Desk without hiring; "the one line in the model at 69% gross margin"). Source from FinOps Foundation directories, Big-4 Turkish cost practices, local integrators. [VERIFY] whether an Istanbul FinOps Foundation chapter exists; "if none exists, start one" (about six hours).
- **Technoparks:** **114 technoparks, 13,000+ startups, 1,700+ R&D centres**, Q1 2026 funding **$559M (>7x Q1 2025)** (untagged). Three uses: R&D centres and corporate innovation arms; grant capital (the pre-seed bottoms at **$141k in M5**, so grants are cash-flow); design-partner sourcing. [VERIFY] programme names and call dates at tubitak.gov.tr and kosgeb.gov.tr; incubation offices at Teknopark İstanbul, ITU Çekirdek, ODTÜ Teknokent, Bilişim Vadisi. "Never quote a programme code you have not confirmed this month."
- **Resellers:** Azure CSP indirect-reseller is "the cheapest legitimate resale licence anywhere — $1,000 of trailing-12-month CSP revenue", MFA, security contact, MPA acceptance; puts T&E in Microsoft's partner system with an ID. [VERIFY] current Turkish CSP providers from the Microsoft Solution Partner directory.
- **CFO/procurement:** [VERIFY] working groups at TÜSİAD, TOBB, YASED, TÜBİSAD. Entry ticket is the quarterly stranding report, "the only artefact you will own that a CFO forwards to a peer unprompted."
- **Why no PLG:** no self-serve motion for Layer 0 before **2028**: buyer is not a developer, data needs admin-granted credentials across three or four billing systems, artefact is a written report a human interprets. The one cheap PLG-shaped surface to build later: a public **stranding calculator** (commitment size, term end date, run-rate in; projected stranded value and expiry date out), "a lead generator, not a conversion path" (Q1 2027, [07] §9 #6).

---

## 5. The first twenty customers — target waves ([07] §5; [P2] CF1)

Principle: "shortest path to a written stranding number you are allowed to talk about." "Every name is a target, not a relationship." None is a confirmed commitment holder ([P2] S.6 #12).

| Wave | Segment | Outreach weeks | Scans | Named targets (as listed) | Why |
|---|---|---|---|---|---|
| 1 | Istanbul AI-natives and gaming | 1–4 | **5 scans, 3 live** | Gaming: Dream Games, Peak, Rollic, Spyke, Bigger Games and the Istanbul cluster; funded Turkish AI-natives from the Q1 2026 cohort; Turkish B2B SaaS with US revenue | Fast decisions, USD revenue, inference is COGS; grant a read-only key the same week; "three completed scans are the YC application's core asset" |
| 2 | E-commerce, marketplaces, travel, retail | 3–8 | **6** | E-commerce: Trendyol, Hepsiburada, Getir, Çiçeksepeti, Dolap, n11, Migros online, Yemeksepeti. Travel: Turkish Airlines and its technology arm, Pegasus, ETS Tur/Enuygun. Retail/holding tech arms: LC Waikiki, Boyner, BİM, Koçtaş, and the central tech companies of Koç, Sabancı, Eczacıbaşı, Zorlu, Doğuş | Largest verifiable AI workloads in Turkey (search, recommendations, support automation, catalogue enrichment, fraud); first real chance of a Tier B account |
| 3 | Banking and telco | 6–14 | **5** | Banks: Garanti BBVA, İşbank/Softtech, Akbank, Yapı Kredi, QNB Türkiye, DenizBank/Intertech, VakıfBank, Ziraat Teknoloji. Telcos: Turkcell (incl. data-centre and cloud), Türk Telekom, Vodafone Türkiye | Deepest pockets, longest cycles, start early *because* slow. "A read-only, non-custodial measurement product is exactly the shape that survives a bank's third-party risk review, where a trading venue would not." [VERIFY] BDDK outsourcing/cloud requirements with C-TR before first bank meeting. Telcos are dual-purpose (may be Layer 2 sell side). Per [P2]/roadmap: banks capped at two hours a week, "never counted toward the three" |
| 4 | MENA/Gulf (via one partner only) | 10–20 | **3** | UAE: G42/Core42 and customers, e&, Emirates NBD, ADNOC digital arm, Careem, Talabat. Saudi: Aramco Digital, stc and Center3, Elm, SDAIA-adjacent, Foodics, Tamara. Qatar/Kuwait/Bahrain: Ooredoo, regional banking groups | Larger commitments than Turkey. "A two-person Istanbul company will not run this remotely." Open via a regional cloud reseller, a Big-4 Gulf cost practice, or a Turkish customer's Gulf subsidiary. [VERIFY] entity, procurement and data-residency per country |
| 5 | US via YC | months 5–12 | **6, first US paying logo** | The YC batch itself (startup credits with 12-month expiry: AWS Activate up to **$500k via YC**, Google Cloud up to **$350k over two years**, Azure Founders Hub **$100k** investor-backed, plus undisclosed OpenAI/Anthropic allocations); then YC-alumni Series B/C AI-natives | Batch = cheapest scan population but "not the revenue segment" (most cannot pay $3,500/mo). Revenue segment: alumni AI-natives, **$200k–$2M/yr**. US enterprise CAC "a multiple of Turkish CAC for the same ACV" |

**Arithmetic the corpus states ([07] §5):** these waves total 25 scans (5+6+5+3+6). "These 25 named scans land roughly **6** paying customers at the model's **24.5% scan-to-paid**" (`06-business-model-and-financials.md` §4). "Twenty customers needs **~82 scans**", so the remaining **~57** come from repeating the waves at the **6-per-month** run rate by M12. "Read any claim that 25 scans produce 20 customers as an 80% conversion rate, which nothing in this market supports." Delivery schedule (§11) governs: **3 scans delivered by week 8, 6 by week 13**.

**Target list build (120 names, [P2] CF1; [TODO] CF-01…CF-04):**
- Columns ([P2]): company; the four target titles; warm path (and via whom); evidence of a commitment rather than pure on-demand spend; wave; status. ([TODO] CF-01 specifies eight columns: şirket · unvan 1–4 · sıcak yol · kimin üzerinden · taahhüt kanıtı · dalga · durum · son temas.)
- Sourcing priority: (1) warm paths first ("one introduction is worth thirty cold emails"); (2) Istanbul gaming and AI-natives; (3) e-commerce/travel/retail/holding tech arms; (4) banking and telco, opened week 3, capped at two hours/week. Tools: Startups.watch for the funded cohort, LinkedIn Sales Navigator for the four titles, careers pages (a FinOps or platform-engineer posting is "direct evidence that someone owns the cloud bill").
- List grows ~**40 names a week from week 2** (so week 7 re-touches ~200 contacts, not 120). Volume: W1 40 emails; W2 +40 (80); W3 +40 (120); W4 +40 (160); W5 +40 (200) ([P2] CF2 §2.8).
- "Evidence of commitment" signals: named instruments (Azure PTU/Foundry, Bedrock Provisioned Throughput, Vertex GSUs, OCI Dedicated AI Clusters, OpenAI Guaranteed Capacity, Anthropic Priority Tier, prepaid credits/Order Form minimums, AWS RIs/Savings Plans, Google CUDs); careers postings; Startups.watch; ask their cloud partner; US revenue. **Corpus gap:** no database or filing reveals a company's commitment; treat column as confirmed/inferred/unknown, expect most week-1 rows "unknown" ([P2]).
- One-person cut ([P2] CF1 §1.8): 120 to 40 names (wave 1 and warm paths); counsel and the desk can never be cut.

---

## 6. Pricing and packaging as a sales ladder ([07] §6)

(Prices are "fixed in `06-business-model-and-financials.md` §1 and are not re-litigated here"; I did not read doc 06, so only what [07] quotes.)

| Step | Offer | Price | Purpose |
|---|---|---|---|
| 0 | **Stranding Assessment** | **$0** | Read-only access, four numbers in writing, timestamped counterfactual |
| 1 | **Register Team** | **$1,500/mo**, up to $750k/yr SUM | "A logo and a habit"; landing spot for an under-delivering scan |
| 2 | **Register Business** | **$3,500/mo**, up to $5M/yr, **12 bps above $5M** | "The land." At a $5M AI budget = **0.84% of spend**, deliberately below the 1–3% FinOps convention |
| 3 | **Register Enterprise** | **$8,500/mo floor, 8 bps, min $150k/yr** | SSO/SCIM, DPA, BU chargeback, API, and **index panel contribution** (Layer 3 asset as a contract term) |
| 4 | **T&E Desk** | **15% of documented value recovered** (band 10–20%) | The expand |
| 5 | **T&E Clear** | **6% buyer / 3% seller; $4,000 / $2,400 membership** | "The position you already measured, listed" |
(SUM = annualised AI spend under measurement, as the metric table uses "Paying Register customers / SUM".)

### 6.1 The free Stranding Assessment, designed
- Delivers **one PDF and one live call, never a dashboard login.** Contents: (1) total committed AI spend across providers with a **dated expiry calendar**, one row per tranche; (2) projected consumption against each commitment with stated method and confidence band; (3) **projected stranded value and the date it becomes worthless** (the headline, cover, bold); (4) effective realised price per unit of capability normalised across providers; (5) a recoverable-value estimate naming three routes (restructure with provider, reallocate internally, accept the loss), which is the Desk proposal in disguise and must carry "no fee, no urgency and no percentage claim."
- Day plan: Day 0 mutual NDA, read-only credentials, one 45-minute data-source call (F); Days 1–3 connectors, backfill, Order Form intake (E); Days 4–20 observation window (automated); Days 21–25 analysis, draft; Days 26–28 internal review, "every number traced to a source before it leaves the building"; Day 30 60-minute readout "with the sponsor and the finance signatory in the room".
- Cost to run (estimate; replace after five scans): infrastructure **$55/customer/month**; people **8–14 hours of E and 4–6 of F** for scans 1–5, falling to **3–5 hours combined**; loaded **~$1,200–2,500** for the first scans, under **$400** at steady state.
- Conversion: **24.5% base (bear 13.5%, bull 32.5%); at least 20% is the target to hold.** Fails when stranding is genuinely low (fine; it is index data), when FinOps budget is spent, or when the sponsor does nothing (most common; hence the finance signatory must be in the readout).
- The trap and fix: "giving away the answer invites a one-time fix and a goodbye." Assessment gives the number and calendar; Register gives monitoring, forecast, alerting. Readout line: "This report is true today. It will be wrong in six weeks, and the direction it moves in is the thing worth paying for."
- **Instrument from scan #1:** "halving [scan-to-paid] turns four cumulatively profitable years into a **−$2.37M hole**." Log source channel, days-to-access, days-to-report, stranding found, finance signatory attended, outcome at 30/60/90 days.

### 6.2 Land-and-expand and discount rules
- Register is "priced to be bought, not maximised": 0.84% of the budget it measures. Modelled Desk attach **19% of Register customers per year**; non-Register desk deals run **1.25x larger** and are "far harder to source."
- Expansion inside Layer 0 is mostly automatic via the bps line; enterprise genAI spend went **$11.5B to $37B in a year** (untagged), supplying most of the modelled **111% NRR**.
- Layer 1 to 2: a Desk engagement ends with a characterised position (instrument, size, term, transferability, the customer's own view of stranding) and "that characterisation is the listing" — solves Layer 2 cold-start 18 months early.
- **Discount rules:** never discount the platform fee below tier; discount the first year of bps instead. **Design-partner terms capped at six:** twelve months of Register Business free for a named logo, a reference call, and **aggregated, anonymised telemetry rights in the standard contract** (settle on day one; "cannot be retrofitted"). **No multi-year prepayment discounts** (would sell the instrument you warn against). **Never quote a savings percentage.**

---

## 7. Messaging and positioning

### 7.1 Three-sentence pitch (verbatim, [07] §7.1)
> **T&E builds the price of compute.**
> Every enterprise now signs take-or-pay contracts for AI capacity it cannot forecast; 29% of cloud spend is wasted, and **no vendor — not one — will tell you whether unused capacity rolls over or is forfeited.** We read what you have actually committed, we broker what you are about to strand, and **every one of those trades is a real transaction print.**
> The regulator has already named the gap: *"compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions."* Whoever anchors the reference price in real transactions owns the settlement layer of the market.

Rules: sentence one is the company, two and three are the method; name Register/Desk/Index only if asked, saying what each is *for*. Never say "an ad exchange, but for AI tokens" (invites comparison with an intermediated market "destroyed by undetectable fraud and quality substitution"; it is "the old positioning, so a diligent investor finds it first"). Answer if raised: "That was the wrong analogy and we retired it. Here is what we found when we read the terms."

*Note on the 29%:* the pitch sentence uses "29% of cloud spend is wasted" without the Flexera caveat; the caveat (provisioning waste, not commitment forfeiture) is mandated elsewhere in [07] §2.2. A deck should carry the caveat.

### 7.2 Messaging by persona ([07] §7.2)
| | FinOps lead | CTO/Head of Platform | CFO/FP&A | Procurement/Category Manager |
|---|---|---|---|---|
| Pain | AI spend is the one line they cannot allocate, forecast or defend | Commitments sized on their forecast; they'll be blamed | A prepaid asset may expire worthless, no impairment view | Renewal in 90 days and no data to negotiate |
| Sentence | "Your billing export shows what you spent. It does not show what you owe, what expires, or when. We add the three columns your tooling structurally cannot." | "You're asked to forecast an unforecastable workload against a contract that punishes you for being wrong. We make the exposure visible so the argument is about data." | "You hold a prepaid asset with an expiry date and no owner. We'll tell you its value, its expiry, and the write-off if nothing changes." | "You're renegotiating without knowing your own utilization. The provider knows it. We'll give you the number before the meeting." |
| Proof | Finout (no vendor discloses rollover); bridge from Flexera | OpenAI gives preview models as little as two weeks' notice | Flexera 29%, first uptick in five years, AI-attributed | AWS RI Marketplace capped at $50k lifetime per seller |
| Ask | Read-only key, 30 days | 45 minutes with whoever holds the Order Forms | Attend the readout | Renewal date and commitment amount |
| Do not | Compare yourself to their FinOps tool — sit beneath it | Lead with cost; lead with deprecation risk | Use any word in the banned list | Promise a negotiation outcome |

---

## 8. Banned words and claim rules (binding)

**Status:** "Forbidden in every channel, including a WhatsApp message to a friendly customer." One page, signed and dated by both founders **before the first outreach message leaves the building** (the "marketing-constraints policy", CF4 in `paket-3-hukuk.md`, which is not in my slice). Instruction: "do not improve it" ([P2]). [TODO] CF-14: 20 minutes, one page, two signatures, date. Sequence rule: no mail goes out before it is signed.

### 8.1 [07] §7.3 table (verbatim)
| Never | Say instead |
|---|---|
| "Lock in today's price" | "Contract a specified capability grade for a specified delivery window" |
| "Your credits appreciate" | "Capacity you already paid for either gets used or expires" |
| "Returns," "yield," "ROI on your credits," "traders on T&E made X%" | "Value recovered against a documented counterfactual" |
| "Investment," "asset class," "portfolio," "position value" | "Commitment," "contracted capacity," "exposure" |
| "We buy / resell credits" | "We measure, restructure and reallocate commitments; where capacity clears, the provider delivers to the buyer under the buyer's own agreement" |
| "Save 30–70%" or any savings percentage | Nothing. Show the customer's own number, from their own data, with the method attached. |
| "We'll quote you a price" / "our price is X" on any RFQ, ever | "We will put your RFQ to the panel and route the quotes back." (T&E is a broker and never a dealer.) |
| "Your auditor will require this" or any claim an accounting standard compels buying a number from us | "When your committed rate goes above market this becomes a provision question, and you will need a defensible number. There is no market price today. We publish one." |

Reason given for the auditor line: "US GAAP has no general onerous-contract model, IFRS 37.66 requires an assessment rather than a measurement, IAS 37.68 caps any provision at the termination fee, and no public company has ever taken such a charge on AI capacity. A Big Four technical partner corrects the first version in the first meeting." (as written in the file, including "IFRS 37.66"; treat as the corpus's wording.)

**Why (for whoever runs growth):** the four-part US test for a security (three parts satisfied by almost any commercial arrangement; the fourth is whether profit comes from *our* efforts). "The moment our marketing says a buyer will make money because of something T&E does, we have written the government's case for them, in our words, on our website." SEC won *Munchee* because "the structure was arguably fine and the copy convicted them." "We resell credits" is a terms-of-service problem: "seven providers wrote a clause voiding transfer, OpenAI's catches seller, buyer and intermediary in one sentence," and in **March 2026** OpenRouter's reseller purge "practically killed hundred of services in a day" (quoted with the corpus's own typo). Any savings percentage must be substantiated in procurement review.

### 8.2 Additional distribution-specific bans ([17] §8.1; "belong in the CI lint denylist")
| Never | Because |
|---|---|
| "credits" as something T&E touches (buys, sells, brokers, moves, holds, resells, transfers) | Grey market's noun; T&E measures commitments and contracted capacity |
| "marketplace," "exchange," "secondary market," "second-hand," "resale," "surplus," "excess capacity" in any public copy in the eight weeks | All appear on relay sites; the venue is **12–30 months** away |
| **Carve-out (only one):** the platform name **Exchange of AI**, entity name **T&E (Token and Exchange)**, domains exempt as identifiers | "Exchange of AI" is a proper noun, never a description. Permitted: "Exchange of AI measures your committed capacity." Forbidden: "our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity." CI lint allows the exact string `Exchange of AI` and rejects lowercase `exchange` as a common noun |
| "cheap," "discount," "% off," "wholesale," "bulk," "arbitrage," "spread capture," "savings" | Relay register |
| "unused API credits," "expiring credits," "startup credits" as inventory | The phrases broker sites optimise for |
| "guaranteed," "risk-free," "instant," "no KYC," "anonymous" | Trust vocabulary of parties with none |

**CI denylist strings** ([P2] S.3 quoting `14-yc-roadmap.md`): `lock in`, `appreciate`, `returns`, `yield`, `investment`, `guaranteed savings`, `save 30`, `auditor will require`.

**Tension to flag for deck writers:** the ban on "marketplace/exchange/secondary market/resale/surplus/excess capacity" is scoped "in these eight weeks" (31 Aug–23 Oct 2026) for *public copy*. After that window it is unstated whether the ban lapses. The [07] §7.3 list has no time limit.

### 8.3 Four replacement sentences, "used verbatim, everywhere" ([17] §8.2)
- "We read your own billing data, read-only, and tell you what you committed to and what expires."
- "No credits move. No keys move. We never hold your money and we are never in the payment chain."
- "Where capacity does clear, the provider delivers to the buyer under the buyer's own agreement."
- "We measure, we publish the method, and we name what we cannot measure."

### 8.4 Three public commitments ([17] §8.4)
1. "We do not buy, sell, broker or hold provider credits or API keys, and we never will under this business model." (One line on the site, permanently.)
   - *Tension:* [07] describes Desk "brokered trades" and "we broker what you are about to strand" (pitch sentence), while this public line says "broker ... provider credits". Resolved only by the corpus's structure (no credits/keys/money held; provider delivers under buyer's agreement). A deck must not say "we broker credits".
2. "We refuse inventory we cannot trace": KYB on every seller, provenance attestation on every listing, no anonymous supply, and "a listing more than **60% below** the prevailing reference for the same grade, region and data class presumed stolen." State the baseline every time: "60% off list is not a signal at all, because legitimate prepaid acquisition already sits near **0.30x** on-demand list."
3. Publish the grey market's own numbers with sources (seven-provider clause table, 45.8% substitution audit, the $3,333-for-$59 print, one-in-six fraudulent signups).

### 8.5 Proof points against grey-market association ([17] §8.3)
Read-only scopes per provider and a connect flow that refuses write-capable credentials; one-click revoke plus audit log of every read; DPA, named sub-processor list and security pack offered before asked; published methodology page (measured/derived/estimated/unmeasurable with named gaps); the CFTC filing (signed, named entity, public address, permanent).

### 8.6 Operational rules
- "Log every inbound offer to sell credits, and decline in writing" — dated refusal log; never reply informally, never WhatsApp, never "not right now" ([17] §8.5).
- CF must never ([P2] S.4, quoting `14-yc-roadmap.md` §1): wait for product to start selling; promise a feature (the only promise: "four numbers, in writing, in thirty days, free, read-only, revocable in one click"); use any forbidden phrase; negotiate price during the free assessment ("pricing conversations start at the readout"); book a meeting Ç must attend without three business days' notice.
- Desk customer language: use "consented" not "discounted" assignment (the two source docs differ; "discounted" collides with the "discount" ban) ([P2] CF7).

### 8.7 Entity-name rule (from [TODO] CF-17, quoting reasoning)
The CFTC letter's letterhead is **Token and Exchange**: "the entity name claims nothing." A federal filing titled *Exchange of AI* "would be claiming to operate an exchange that does not exist." Which legal entity signs the federal filing was put to Turkish counsel in week 1. Note objection 10 says the letter is "on the record under our own entity name."

---

## 9. The ten objections and scripted answers ([07] §7.4, §8)

Rule: "never win an objection by being vague. ... Specificity — clause numbers, dates, named mechanisms — is free."

1. **"Isn't this against the provider's terms?"** ("The most important objection in the company — never soften it.") Answer: "For reselling credits, yes, and that's why we don't. OpenAI says they 'do not recognize' transfers, so a buyer receives nothing, not a defective right. What we sell touches none of it: a read-only view of your own billing data, and service work on your own contracts with your own provider. No credits move, no keys move, we never hold your money. When capacity does clear, the provider delivers to you under your agreement and we are never in the payment chain."
2. **"Why not just use OpenRouter?" / "Touchmark already sells forward tokens."** Answer: "Different layer. OpenRouter routes the request you're making right now — 0% on tokens, as do Vercel and Cloudflare, and Stripe just paid ~$7.5B for the payments position. It cannot tell you what you committed to last year or when it expires. Touchmark sells new capacity forward from providers' idle GPUs — a good business, and a supply-side one. We start from the commitment you already signed and are already wasting." (The "$7.5B" clause is quoted as written; what Stripe paid for is ambiguous in the file. Untagged. Do not reuse without checking.)
3. **"Our cloud provider already gives us cost tools."** "They're good at what they measure — resources, tags, accounts. Two things they structurally can't do. Expiry dates aren't in a billing export; they're in an Order Form PDF and a reservation console. And Bedrock Provisioned Throughput bills hourly whether you call it or not, so in their own export that shows up as spend, not waste. And — structurally, not as a criticism — breakage is revenue. Nobody builds you the tool that shows how much of their product you're wasting."
4. **"We don't have a stranding problem."** "Then the scan is free, takes thirty days, and if you're right you get a written number for your board. How do you know? What's the commitment amount, the term end date, and your run-rate against it?" Then stop. A low number is "index data"; a credible skeptic's reference call "converts better than a happy customer."
5. **"We already use Finout / Vantage / CloudZero / Flexera."** "Keep them. We're the commitment layer, they're the cost layer, and we hand them normalised data. Finout published the gap themselves: no AI vendor discloses rollover, and utilization visibility is broken across every provider. Their data model is billing-shaped; AI commitments live somewhere else." Internal honesty: "the thinnest defensive claim in the whole analysis"; any of them can ship it, so move fast, do not oversell.
6. **"You're two people in Istanbul — what happens to our data, and to us, if you disappear?"** "Read-only, scoped credentials, revocable in one click, no write access anywhere. We hold no funds and no keys. DPA, named sub-processors, storage in your region. If we disappear you export everything and you've lost a monthly fee." Over-deliver on paperwork (DPA, sub-processor list, security questionnaire) before the first bank meeting.
7. **"Why pay you 15% when we can renegotiate ourselves?"** "You can, and some of it you should. Three things you're missing: you don't know your own utilization, so you're negotiating blind against someone who does; you don't know which instruments restructure, or for how much longer — Azure reservations exchange across region, term, deployment type and payment option, but from 1 February 2027 reservations for savings-plan-supported services become non-exchangeable except for one final exchange if purchased before that date, so if you're holding one you have exactly one move left and you should know what it's worth before you spend it; Vertex GSU scope can change; OpenAI's Guaranteed Capacity is portable across model families and clouds; and internal reallocation across your own business units is usually the largest single recovery and nobody owns it. Recover nothing, pay nothing."
8. **"Is this a financial product? Does compliance need to see it?"** "Today you're buying a measurement subscription and, later, service work on your own contracts. No instrument, no custody, no leverage, no financing, no money held by us. If we ever offer you a tradeable position, compliance should absolutely see it — and by then we'll bring you the rulebook, our counsel's memo, and our public filing on the CFTC's compute-derivatives docket." The comment letter "converts this objection into a credential."
9. **"Isn't this just consulting?" / "Why are you doing this manually, company by company?"** (Hear it from investors, buyers, providers. "Lead with it ... never sound apologetic.") Three reasons: (a) no other way to get the data: no provider exposes commitment terms by API; Azure PTU terms, Bedrock provisioned throughput, Vertex GSU contracts, OpenAI Order Forms live in PDFs; "The only way to know what a company committed to is to talk to that company"; (b) the first prints in any market are brokered by humans: "Arbinet ran Amerex — a voice brokerage — before it ran an exchange. SF Compute brokered by hand before it built an order book. StubHub started with season-ticket holders, one at a time."; (c) it's the signal: Airbnb's founders photographing apartments, Stripe manually installing its product ("doing things that don't scale"). Then the test: **"Does the tenth deal close cheaper than the first?"** with the line: "If deal ten takes as long as deal one, we're a consultancy and we should be shut down or sold. If deal ten closes in half the time ... then every manual hour was an investment ... We track hours-to-close and cost-to-onboard on every deal, and the trend line goes in every investor update. Hold us to it." **Two exit conditions** for the manual phase: (1) Register can ingest a commitment without a conversation (parsing beats interviewing); (2) repeat counterparties make a book cheaper than a phone call.
10. **"You're called Exchange of AI but you're selling me a measurement tool. Which is it?"** "Both, in that order. Today Exchange of AI measures what you've committed, what you'll consume and what you'll strand — that's the product you'd be buying, and it works whether or not anything else ever exists. The name says where it goes: once enough companies are measured, the price of compute becomes knowable, and then it becomes tradeable. We're not selling you an exchange and we won't pretend to operate one — there's a federal comment letter on the record under our own entity name saying exactly that. What you get from being early is that when the price exists, you'll already know your position in it, and everyone else will be starting from zero." ("the name is the ambition.")

**Priority for week 1** ([P2] S.1): most likely first: #4 (reply to a cold email), #1, #3, #6; #5 month 2+; #7 desk only; #8 bank/telco wave week 3+; #9 and #10 investors/first CFO. [TODO] CF-28: memorise the three most frequent; "Bu danışmanlık değil mi?" will come from everyone: "Sorulmasını bekleme, sen aç."

---

## 10. Provider relationship strategy ([07] §8)

Run by the founder personally; "existential": the gap between economic SAM (**$5.5–8.1B**) and legally transferable SAM (**$0.5–1.5B**) is "**~85% locked by contract, not economics**", each point converted worth **$40–76M of notional** (untagged in this file).

### 10.1 Two arguments, in order
- **Argument one (the opener, what they gain):** "A public reference price shortens your enterprise sales cycle, because your customer's CFO can finally justify the commitment to their board." Supporting quote from Carmen Li, CEO of Silicon Data, inside CME Group's press release announcing the NYMEX listing: "For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against."
- **Argument two (the ask, second):** "Transferability is not a leak in your commitment product. It is the feature that makes customers willing to sign a bigger one. Whichever of you makes commitments transferable first will win the commitment demand." Evidence: IPv4 registries legitimised transfers; RIPE (24-month hold, no needs test) absorbed **+6.8M addresses in 2025**; LACNIC (bans leasing) had steepest-ever outflow; AFRINIC isolated; market **752 transactions, ~$60.6M in 2024**, ARIN flat administrative fee.
- Reserve arguments: AWS RI Marketplace is a sanctioned secondary that did not cannibalise the primary; anti-fraud alignment (**45.8% of audited services failed model-identity verification**); Vectoral "partner, not competitor".

### 10.2 Ask ladder (stages 0–5, [07] §8.2)
0 Nothing: "We measure commitment utilization across N enterprises. Would your commercial team like the anonymised stranding curve for your own instrument?" (a gift). 1 Free membership: Claude Partner Network (free), OpenAI Partner Network (Select), Google Cloud Partner Advantage, Microsoft AI Cloud Partner Program to Azure CSP indirect reseller. 2 Co-sell + evidence: "Commitments we've measured renew larger. Here are three." (instrument renewal delta from customer one). 3 Consented reassignment pilot (one named customer between its own subsidiaries first, then two named customers). 4 Index panel (methodology consultation, named oversight seat). 5 "Let us clear your secondary market" — only after 2, 3, 4; asking first "ends the relationship."

### 10.3 Order of approach ([07] §8.3)
1 Microsoft/Azure (week 4; CSP indirect: $1,000 trailing-12-month CSP revenue). 2 Neoclouds (CoreWeave, Nebius, Lambda, Together, Crusoe; months 2–9; "most motivated party"; 96% of CoreWeave revenue take-or-pay). 3 Google Cloud (months 6–15; GCP Service Specific Terms §14 "Resold Customers"). 4 AWS (months 6–15; data briefing only; AWS **banned third-party RI/Savings Plan transfers outright in June 2025**). 5 OpenAI (months 9–18; Partner Network launched **14 Jun 2026**; Guaranteed Capacity "best target instrument": up to 1B tokens/min, 1–3 years, not model-locked). 6 Anthropic (months 12–24; most restrictive; Feb 2026 intermediation ban; full government-ID and biometric KYC since **8 Jul 2026**; BYOK carve-out "billed to the key owner under their agreement").
- **Tripwires that end a relationship:** asking for a resale licence in meeting one; proposing to hold keys or credits; anything resembling the March 2026 purged services; quoting a discount percentage on their product to their commercial team.

### 10.4 Expected arc ([07] §8.4)
Hostile (Ticketmaster sued 2007, Patriots 2006, Yankees 2013; enforcement is "instant, unappealable"); co-opt (MLB made StubHub official reseller 2007); compete-and-capture (AWS RI Marketplace: **12% with a $50,000 lifetime seller cap that "can't be increased"**); fourth move: BOTS Act pattern, a joint anti-grey-market posture.

### 10.5 Anchor-clause play (month 18, not month 3)
Get three to five enterprises to write a price-reference clause: "Where the Committed Rate exceeds the applicable T&E Index reference for equivalent grade, region and data class by more than X% averaged over any calendar quarter, the parties shall meet to review pricing." Four effects. First signer: a mid-market enterprise that over-committed (least leverage), Tier B desk clients. "Cannot start before the index has prints"; precursor is the spread report.

---

## 11. Content and credibility ([07] §9) and distribution and audience ([17])

### 11.1 [07] §9 asset schedule
| # | Asset | When |
|---|---|---|
| 1 | **CFTC comment letter**, Docket **CFTC-2026-1850**, RIN **3038-AF77**, **91 FR 54259**. Received-by deadline **20 Oct 2026**; target filing **13 Oct** | Draft W5, counsel W6, file W7, W8 buffer |
| 2 | Index methodology consultation draft v0.1 | Nov 2026; "do not publish v1 until two named anchor institutions will reference it" |
| 3 | **AI Commitment Stranding Report**, quarterly, anonymised | First edition Q1 2027 at **N >= 20 scans**; "never publish below N=20" |
| 4 | Teardown post on the credit-resale market | Dec 2026 ([07] §11 W13 says late Nov) |
| 5 | Speaking (FinOps Foundation, local chapter, Turkish CIO/CFO summits) | From Nov 2026 |
| 6 | Public stranding calculator | Q1 2027 |

Comment-letter scope: answer only cash-market, standardisation and index-construction questions with data; do not opine on perpetual futures. [17] §4.2 adds: "We answered five of twenty-three" (a worked example of declared restraint; the docket has **23 questions**).

### 11.2 [17] strategic premise
- The category is trust infrastructure; comparables Platts, Baltic Exchange, LBMA, Henry Hub are not loud. The adjacent relay category is loud: "one in six new AI-company signups is fraudulent (Stripe)"; CISPA Helmholtz audit of **17 relay services found 45.8% serving a different model than advertised**; UCSB study of **~428 routers found 9 injecting malware and 17 exfiltrating credentials**. (All untagged in this file.)
- Wins "by being the source of a number nobody else has"; CFTC wrote that "price formation primarily occurs in opaque bilateral transactions" and certain price series are "constructed from posted rates that compute capacity providers themselves administer." "The regulator has publicly certified that the number does not exist."
- Test for every move: "Does this move (a) produce proprietary data, or (b) put proprietary data in front of someone who decides things? If neither, it is theatre."
- One register: "the measured finding, stated plainly, with its method attached and its gaps named."
- **Credibility ledger** (zero borrowed credibility; four artefacts): the CFTC comment letter (13 Oct, free); the number ("N companies' AI bills read, $X committed and unconsumable, dying on date D", Week 8); the working product (a stranger operates it in 90 seconds, Week 4 onward); the closed brokered trade (Week 7–8).

### 11.3 Six audiences ([17] §2)
| # | Audience | Size that matters | What they change | Reach in 8 weeks |
|---|---|---|---|---|
| 1 | FinOps and platform-engineering leads | ~40 named | Credential handover | Yes, directly |
| 2 | CFOs, FP&A, procurement | ~40 named | Attendance at readout (the conversion event) | Yes, via audience 1 |
| 3 | Investors and YC partners | ~10 | The 23 October decision | Via artefacts, never outreach |
| 4 | Commodity and market-structure people | ~200 globally | Whether the index has a constituency in 2027 | Yes, cheaply |
| 5 | AI infrastructure practitioners | Tens of thousands | Amplification; largest downside risk | Once, carefully |
| 6 | Providers' partnership/revenue teams | ~15 named | Transferability consent that unlocks Layer 2 | Named BD only, never content |

"Audience 5 is the largest, loudest and easiest to reach, and the fifth most important." Where they gather: FinOps Foundation (Slack, FinOps X), r/FinOps, Corey Quinn's *Last Week in AWS*, LinkedIn (1–2); association working groups TÜSİAD/TOBB/YASED/TÜBİSAD (2; [VERIFY]); Hacker News, X (3); Odd Lots (a 2027 target), Money Stuff, FT Alphaville, The Diff, Net Interest, Risk.net, Waters Technology, Energy Risk, FIA, Baltic Exchange, CME/ICE product development, CFTC docket (4); HN, r/LocalLLaMA, SemiAnalysis, Latent Space, Interconnects, Import AI, ChinaTalk (5).
- **Market context in [17]:** CME "is announced to list" H100 and B200 rental index futures on NYMEX on **5 October 2026** pending regulatory review; ICE announced GPU futures on Ornn's index in **May**; "Ornn and Silicon Data disagree materially on the same GPU on the same day."
- **Dispersion data point:** August 2026 H100 range **$2.19–$11.06** (5x on an identical SKU); neocloud median **$4.17** vs hyperscaler median **$7.89** (untagged in [17]; source in the digest).
- What each shares/dismisses: see [17] §2.2 (FinOps dismisses savings percentages, borrowed statistics, gated PDFs, "AI-powered"; CFO dismisses anything that sounds like a financial product or "your auditor will require this"; investors dismiss "a ~177,000-word strategy corpus from a pre-product team" and unsolicited decks; market structure dismisses AI exceptionalism).

### 11.4 Flagship asset: recurring public report ([17] §3)
- **Issue 0 "The Finding"** (Week 8, by 23 Oct 2026): N = 3 partners + 3–5 one-shot reads (so N=6); per-company detail and method annex; no "average/typical/market/benchmark/index" words. Honest frame: "We read the AI bills of N companies. Here is each one, anonymised, and here is the method. N is six." **Issue 1** (Q1 2027): N >= 20 scans, aggregate statistics, named numbered series, still no "index" until Layer 3.
- Five sections: commitment-terms census (leads Issue 0; "a census of documents"); stranding; expiry calendar; price dispersion; method annex.
- Data tiers (never mixed in one number): design-partner telemetry; one-shot billing exports (cheapest way to widen N); Order Form documents; observed effective rates; published list prices (own table); a short FinOps-community survey ([VERIFY] rules).
- Seven rules at small N: state N in the headline; ranges never means; per-company detail visible; every figure carries a data-quality label; never annualise or extrapolate to market size; publish what would falsify it; version the methodology and keep a public correction log. Outranking all: "an inflated number is the one unrecoverable mistake in the plan." If the aggregate lands below roughly **$1M**, publish per-company detail and method anyway.
- Distribution: eight steps per issue (partners get it 48 hours early; own domain, ungated; one-line to full outbound list; CF LinkedIn post; ~15 personal sends; FinOps Slack link-only; HN only if a genuinely new dataset; file to any open docket).
- Path to the index: Issue 0 (now) → quarterly report Q1 2027 → assessments (2027, never "benchmarks") → index v1 "only when two named anchor institutions will reference it," with separate legal entity, oversight committee, information barriers, employee-trading prohibition. Report = "IOSCO P18 in disguise."

### 11.5 CFTC letter as the launch ([17] §4)
"There is no launch. The filing is the launch." Publish: the signed PDF on own domain; ~800-word plain-English companion; full source table as public appendix; methodology page. Do **not** publish: a press release, "we are excited to announce," a thread, a logo, founder quote about the future of AI. Writing rules: no first-person plural in first forty words; lead with the Commission's question; quote the Commission against itself; say what you did not answer. Sends: ~**60 personal sends Thursday 15 October** plus a re-touch of the full 200-name list. Targets: providers (CoreWeave, Nebius, Lambda, Together, Crusoe VP Revenue Ops), Silicon Data, Ornn, CME and ICE product development ("Yes, send it to competitors"), Vectoral, CISPA and LLMmap authors, Baltic Exchange, press (Risk.net best odds; law-firm client alerts "the sleeper"; FT Alphaville moderate; Webrazzi/Turkish press [VERIFY] "first" claim), FinOps Foundation, YC. On 20 Oct read every other docket comment and write to two of them.

### 11.6 Eight-week content calendar ([17] §5)
| Wk | Dates | Published | CF hrs |
|---|---|---|---|
| 1 | 31 Aug–4 Sep | Nothing; domains to a one-line holding page | 0 |
| 2 | 7–11 Sep | Nothing; join FinOps Slack, lurk | 1 |
| 3 | 14–18 Sep | Nothing; letterhead, signature, `@exchangeof.ai` mail | 1 |
| 4 | 21–25 Sep | Site live (one page, white, the four blank lines) + founding thesis post (~900 words, titled as the wedge question) | 5 |
| 5 | 28 Sep–2 Oct | Nothing; drafting letter v1 and dispersion piece | 8 |
| 6 | 5–9 Oct | Price-dispersion piece Mon 5 Oct (~1,200 words), pegged to CME listing; the one HN attempt | 6 |
| 7 | 12–16 Oct | Tue 13 file; Wed 14 letter + companion + source table (~15:00 Istanbul); Thu 15 sixty sends; Fri methodology page | 9 |
| 8 | 19–23 Oct | "The number" Wed 21 Oct with method annex + first closed brokered trade (anonymised, consent on file; "a single reported trade", nothing averaged); then YC application Friday | 7 |
Total CF writing load stated as "**~37 hours**" in the table note (column sums to 37); [17] §7 and §5 elsewhere say "36 hours" — minor internal inconsistency.
Deliberately not in window: the grey-market teardown (scheduled Dec per [07], "if one thing slips into Week 9, it is this").

### 11.7 Channels ranked ([17] §6) and what not to do ([17] §9)
Yes: CFTC docket; direct outbound with a reason to reply (Thu 15 Oct highest-yield day; ~90% of pipeline); own site/domain (4 hours); LinkedIn (CF, ~6 posts); FinOps Slack minimal; X minimum dose; Hacker News once; Turkish press once (Week 7). No: Substack, podcasts (2027), conferences/booths (exception: an Istanbul FinOps chapter talk), SEO/content marketing (keywords like "cheap AI credits" are the grey market's). Don't: paid ads, Product Hunt, "Show HN", growth hacking/bots, scraped lists (KVKK/GDPR), booths, Discord, weekly newsletter, publishing the internal ~177,000-word corpus, building in public with metrics, naming or arguing with Touchmark/Silicon Data/Ornn, publishing an index or anything called a benchmark ("nine prints from a two-person company is an assessment pretending to be a benchmark"), any savings percentage, marketing hires, a logo/design system. 
- Founder brand: company-first with named authorship; CF 3 hours/week; Ç zero until Week 7 then ~1 hour (methodology page under his name). Revisit 24 Oct.
- Metrics: three weekly numbers (conversations opened by something we published; named-account penetration of the 200; citations/institutional pickups); vanity metrics explicitly ignored. Test every Friday: "did anything we published this week put proprietary data in front of someone who decides things?"
- Extra: the best distribution channel is the report a customer forwards internally.

---

## 12. The sales package (week-1 kit) — [P2] and [TODO]

### 12.1 The email, English (verbatim, [P2] CF2 / `14-yc-roadmap.md` §5)
Format: personal address; no logo, no signature block, no attachment, no link; subject lines tested in blocks of forty.

```
Subject: how much AI commitment expires at [Company] this year?

[Name] — I'm [CF], cofounder of T&E. We measure committed AI spend.

One question: how much AI commitment does [Company] hold, when does it expire,
and can you say today how much of it you'll strand?

Almost nobody can answer that, and it isn't a competence problem — no AI vendor
discloses whether unused committed capacity rolls over or is forfeited, and
Bedrock Provisioned Throughput bills hourly whether you call it or not. It shows
up in your billing export as spend, never as waste.

The offer: read-only access to your AI billing for 30 days, and we send you four
numbers in writing — total committed spend and its expiry dates, projected
consumption against it, projected stranded value and the date it becomes
worthless, and your effective price per unit of capability normalised across
providers.

Free. Read-only, scoped, revocable in one click. No obligation. Mutual NDA if you
want one.

20 minutes this week?

— [CF]
```
Turkish version (enterprise wave): subject "Konu: [Şirket]'in bu yıl sona eren AI taahhüdü ne kadar?"; body open "[İsim] merhaba — ben [CF], T&E'in kurucu ortağıyım. Taahhüt edilmiş AI harcamasını ölçüyoruz." with the same four-number offer ("Ücretsiz. Salt-okunur, sınırlı yetkili, tek tıkla iptal edilebilir. Hiçbir yükümlülük yok. İsterseniz karşılıklı gizlilik sözleşmesiyle. Bu hafta 20 dakika?"). Note: in the source, the Turkish variant has no sign-off line. For [TODO] CF-11: personalise only name and company; do not change the body.

### 12.2 The exact ask (verbatim)
"**Let us read your AI bill for free and tell you what you are going to strand.**" Read-only, thirty days, one written report, no obligation, no exclusivity, mutual NDA on request, revocable in one click. "The ask is a credential, not a budget" — makes it possible in week 1 with nothing built and clears procurement where a purchase order takes three months. It is not "buy our product," "try our beta," or "can I get 15 minutes to show you something."

### 12.3 Follow-ups: exactly three touches
Day 3 ("worth 20 minutes?"); day 8 (the CFTC letter once it exists, or one concrete fact); day 15 ("closing the loop — should I come back in Q1?"). Then stop and log. "A fourth chase costs the relationship and the hour." Never send the same email to a fresh list.

### 12.4 What the customer gives and gets ([P2] §2.6)
Give: four numbers in writing with method and confidence bands; dated expiry calendar (one row per tranche); effective realised price normalised across providers; three named recovery routes (no fee); a 60-minute readout; least-privilege scoped credentials with audit log and one-click revoke; DPA and named sub-processor list. Get: credentials; the Order Form (rates may be redacted, amount and end date may not); the finance signatory in the readout; written permission to use the numbers anonymously in aggregate; from the two best partners, a reference call for YC.

### 12.5 Conversion path (days, tests) ([P2] §2.7)
Day 0 email; day 3–8 20-minute call (wedge question in first 90 seconds; pass test: they cannot answer at least two of the four); day 8–12 NDA + credential handover ("credentials, not a meeting about credentials"); +72h first number computed internally (time-to-first-number under 72 hours); +30d report delivered in a readout (finance signatory in the room); +30–45d Register Business $3,500/mo "or an honest no" (a no that takes a reference call is still a win).

### 12.6 Week-1 targets and failure signal
**40 emails sent, at least 6 replies, at least 3 calls booked for week 2. Desk: 15 emails sent, at least 1 stranded commitment identified with a named expiry date.** Failure: fewer than 2 replies from 40 emails ("a copy signal, not a market signal"; rewrite subject and ask); second failure: no US firm will commit to an early-October turnaround (counsel for the filing). Counting rule: "a partner counts only when **data is flowing**. Not replied, not enthusiastic, not NDA signed."
[TODO] Friday-evening four checks: (1) 40+15 mails gone and 6+ replies; (2) two counsel signed or proposal in hand; (3) signed marketing policy; (4) at least one stranded commitment with a date. The [TODO] headline: "cuma akşamı 55 mail gitmiş, iki avukat tutulmuş" and know a company's expiring commitment. Friday ritual: five-row spreadsheet (emails sent, calls held, tenants connected, reports delivered, days to CFTC filing), 17:00, 45 minutes.

### 12.7 The Desk side-track ([P2] CF7; [07] §11 W1)
- 30-name desk list (separate from the 120): holders of **near-term expiring** commitments ("the shorter the fuse, the more motivated the seller") plus companies actively buying capacity who'd take a **consented** assignment; each row with an estimated expiry date; work nearest expiry outward. Send 15 desk emails in week 1. Ask (the only desk text in the corpus): "you have capacity you're going to lose; we think we can find someone who needs it and get your provider to sign off on the transfer. No recovery, no fee." No desk email template or subject line exists ([P2] flag). A desk counterparty need not be a Register customer.
- **What a print needs:** a holder of a stranded commitment; a counterparty who needs the capacity; the provider's written consent for that one deal. "A print does not require software."
- **Fact 5 (the first print), `14-yc-roadmap.md` §0 via [P2]:** "One closed brokered trade. Any size. ... Two counterparties, a price both sides agreed, the provider's written consent for that transaction, and documentation good enough to enter the index as a concluded arm's-length transaction." Falsified unless both sides signed: "An LOI is not a trade. A verbal agreement is not a trade. An internal reallocation inside one customer's own business units is real Desk revenue but ... not an arm's-length print." Take the smallest deal that closes: "a $40k reassignment that both sides sign is worth more than a $2M deal still in legal on 23 October." Timeline: desk emails W1; both sides named W4; provider consent W4–W6; closed W7.
- **Six Layer 1 plays** (`05-prd.md` §3 via [P2]): internal reallocation (2–4 weeks, zero legal risk, start here); Azure reservation exchange (4–8 weeks); Vertex GSU scope change (6–10 weeks); OpenAI Guaranteed Capacity re-pointing (4–8 weeks; "highest-value play and the one that most often works"); contract renegotiation support (8–16 weeks; advisory, not intermediation); provider-consented reassignment (no cycle time given; the only play that produces a print). Sequence by "legal safety and speed." Under 90 days to expiry, an Azure exchange or Vertex change is impractical, so reassignment candidate. Procedure rules (`09-operating-plan.md`): freeze and countersign the baseline; "we draft, the customer signs"; T&E never touches recovered value; escalation if provider silent past 15 business days; SLA 10–16 weeks to invoice.

### 12.8 Instrumentation (CF8) — "cannot be backfilled"
**hours-to-close** (first contact to countersigned) and **cost-to-onboard** (fully loaded hours cold to transacting), on every engagement from the first conversation; the only answer to "isn't this consulting?" Also: renewal delta vs. control (metric 11); scan log fields. 

### 12.9 [TODO] 38-item week plan (28 Aug–4 Sep 2026; owner = cofounder)
Fri 28 Aug: list (CF-01–04). Sat 29 Aug: 30-name desk list, sort by expiry, find three Turkish and three US firms (CF-05–09). Sun 30 Aug: copy emails, personalise 40 (≈2 hrs), prepare 15 desk emails, memorise opening question, **sign marketing policy (CF-14)**, memorise banned words (CF-15). Mon 31 Aug: 09:00 six counsel emails (3 Turkish + 3 US), also ask which entity signs the federal filing (CF-17), 10:00 send 40, 11:00 send 15 desk, tracking (CF-16–20). Tue 1 Sep: mutual NDA, read-only credential request with full scope list per provider, one-page DPA (GDPR Art. 28 and KVKK), sub-processor list, one shareable folder before the first bank conversation (CF-21–25). Wed 2 Sep: qualify replies (qualified/not/unclear), propose 20-minute calls "with one question, not a sales pitch", memorise top three objections, add next 40 names (CF-26–29). Thu 3 Sep: process desk replies (find an expiring commitment with a date), seek a counterparty, memorise the six plays, take the smallest deal, set up the two metrics (CF-30–34). Fri 4 Sep: counsel status, count metrics, interpret reply rate, founder log (CF-35–38).
- US counsel screening question: "Ekim'in ilk haftasında beş sayfalık bir incelemeyi beş iş gününde dönebilir misiniz?" (can you turn a five-page review in five business days in the first week of October?). A firm that says no "is the wrong firm — no matter how good." Scope defined, fee fixed, no open-ended hourly.
- Turkish counsel search topic: payment/e-money perimeter (Law 6493) and MASAK.
- Deliberately not done in week 1: website (W4), logo (done), social media, content, deck (W8), publishing a price list, writing the YC application, contract negotiation, investor meetings, and any legal claim counsel has not approved.
- Do-not-repeat note: do not send the same email to a fresh list ("listeyi yakarsın ve geri kazanamazsın").

---

## 13. 13-week GTM plan ([07] §11; weeks run Mon–Sun from 31 Aug 2026)

| Wk | Dates | Key actions | Success criterion |
|---|---|---|---|
| 1 | 31 Aug–6 Sep | Sign the marketing-constraints policy before outreach; 120-account Tier A list; retain C-TR and C-US; read Docket CFTC-2026-1850 end to end (mark which of the 23 questions answerable with data); measurement hook; 30-name desk list and 15 desk emails | Policy signed and dated; 120 accounts with titles; counsel engaged; 10 conversations booked; desk list + 15 emails |
| 2 | 7–13 Sep | 10 wedge conversations; NDA call with Stripe risk ("is an order book with resale of previously-purchased capacity inside your AUP?"); scan intake pack | 10 held; 3 scans agreed; written answer or follow-up from Stripe |
| 3 | 14–20 Sep | 10 more conversations; policy compliance read-back; first two connectors (Azure billing export + AWS CUR or GCP billing) | 20 cumulative; zero price-timing language; 2 connectors on real data |
| 4 | 21–27 Sep | Design partner #1 scan starts; Microsoft AI Cloud Partner Program registration and Azure CSP indirect path; two consultancy referral conversations | Scan #1 day-0 complete; registration submitted |
| 5 | 28 Sep–4 Oct | Partners #2 and #3 scans; draft CFTC letter; Order Form/PTU/GSU intake parsing | 3 scans in flight; letter v1 to C-US |
| 6 | 5–11 Oct | CME H100/B200 futures announced to list on NYMEX 5 Oct (pending review); same-day factual note; counsel review; 10 wave-2 conversations | Note published; letter v2; 30 cumulative |
| 7 | 12–18 Oct | **File CFTC letter, target 13 Oct**; plain-English companion same day; scan #1 readout with finance signatory; request first neocloud stage-0 briefing; **close the first brokered trade** | Filed by 13 Oct; scan #1 delivered with written stranding number; 1 provider meeting booked; first print closed |
| 8 | 19–25 Oct | Buffer for filing; distribute letter; scans #2 and #3 readouts; **submit YC application Friday 23 Oct** | Letter distributed; 3 stranding numbers; YC application submitted |
| 9 | 26 Oct–1 Nov | Paid proposals to partners #1–3; wave 3 conversations; DPA/security pack ready | 1 contract signed or in redlines; 40 cumulative |
| 10 | 2–8 Nov | 3 consultancy referral agreements; second Desk opportunity to proposal; index methodology v0.1 | 1 referral signed; 1 Desk proposal issued |
| 11 | 9–15 Nov | Scans #4–6 start; one MENA partner conversation | 6 cumulative scans |
| 12 | 16–22 Nov | Publish methodology v0.1; provider stage-0 briefing; 10 conversations | Methodology public; briefing held |
| 13 | 23–29 Nov | Quarter close; rebuild funnel model on real scan-to-paid; Q1 hiring and seed narrative; ship teardown post | **>=50 conversations; >=6 scans delivered; >=3 partners live; >=2 paying customers or 5 LOIs; CFTC letter filed; 1 provider relationship open; >=1 closed brokered trade** |

"The founder does no engineering after week 3." Week-1 date mismatch: [07] says 31 Aug–6 Sep, roadmap/[P2] says 31 Aug–4 Sep (roadmap governs).

---

## 14. Metrics ([07] §12; reviewed every Monday)
| # | Metric | Target |
|---|---|---|
| 1 | Wedge conversations held | **10/week** |
| 2 | Conversation to scan agreed | >=30% |
| 3 | Days from agreement to day-0 access | <=14 days; escalate above 21 |
| 4 | Scans delivered (written stranded-value number) | 6 in 90 days; **6/mo by M12; 17/mo by M24; 30/mo by M36** |
| 5 | Scan to paid (90-day cohort) | >=20% (model 24.5%; bear 13.5%) |
| 6 | Finance signatory attended readout | >=80% |
| 7 | Aggregate stranding found | Report weekly (the pitch, content and index seed) |
| 8 | Paying Register customers / SUM | **11 / $44.8M at M12; 44 / $210M at M24; 107 / $604M at M36** |
| 8b | Prints closed (+ unrelated counterparty pairs) | 1 by week 7; **five prints from three unrelated pairs** = threshold where an assessment becomes an index |
| 9 | Desk pipeline value | >=5x trailing-quarter desk revenue |
| 10 | Provider relationship stage (0–5) | >=1 at stage 1 by M3; >=1 at stage 3 by M18 |
| 10b | Hours-to-close and cost-to-onboard per deal | Instrument from deal one |
| 11 | Renewal delta vs control | Track from customer one |
| 12 | Prospects who could answer the wedge question | Near zero; above ~15% the wedge is closing |
| 13 | Two-sided coverage: % of RFQs receiving >=2 independent quotes | >=60% by third month of RFQ activity, >=80% by Layer 2 GA |
- Arbinet warning: member count grew **74% in a year while volume grew 6%**; members "contracted bilaterally off" the venue.
- CAC: loading 20% of engineering into S&M moves Y3 CAC from **$23.2k to $26.1k** and payback from **8.0 to 9.0 months**. Runway never below 12 months outside a signed term sheet; pre-seed bottoms at **$141k in M5**; Layer 1 revenue from M7 is the bridge if YC does not land.

### What would make the plan be rewritten ([07] end)
1) A FinOps incumbent ships AI commitment stranding (metric 12 tripwire). 2) First thirty scans convert below 13.5% (then Layer 0 is a lead magnet and the company becomes services-first). 3) A provider reaches stage 3 early (bull case; raise sooner). 4) 2027–29 Rubin stranding is renegotiated rather than stranded: Tier C sell side never forms, Layer 2 does not happen, and T&E is "a $10M-ARR measurement and reclamation business — which is a real company."

---

## 15. YC angle and the framing of Turkey ([07] §10)
- Turkey is not the market: "Turkey's entire 2026 LLM API spend is ~$32–80M" (untagged; "say that number yourself, first"). Turkey is: (1) a measurement lab with an unfair access advantage (ten in-person meetings/week); (2) a regulatory proving ground with a template: EPİAŞ sequenced balancing (2006), day-ahead (2009/2011), intraday (2015), gas spot (2018), futures (2021) — physical spot first, derivatives six years later; (3) a cost structure that makes an 18-month unmonetised measurement phase survivable: **$15.3M of people cost over 48 months for a team reaching 86 heads, roughly what 30 US heads cost**.
- Global claim: "an $85B inference economy, $5.5–8.1B of stranded committed capacity, ~85% of it locked by contract rather than economics."
- Demo: a live scan on a real customer's real data; "The demo is the silence, not the software."
- Traction at application: 3 design partners live; one aggregate stranding figure; CFTC letter filed and public ("almost no applicant in any batch has a regulatory filing on the permanent record"); 2 paying customers or 5 LOIs; one provider conversation on record. Model assumes YC funding lands **M6, Feb 2027**; YC standard deal terms **[UNVERIFIED]**.
- Touchmark (YC S26): name them unprompted: "Touchmark sells forward contracts on provider idle capacity and solved the legal problem at origination, which was the right call. They need two things they don't have: a settlement reference that isn't a third-party leaderboard, and independent delivery verification. We're the layer beneath them, and demand-side inventory is the one thing their secondary market structurally lacks."

---

## 16. Proposed copy, one-liners, taglines (collected, verbatim)
- Company line: "**T&E builds the price of compute.**"
- Wedge: "How much AI commitment do you hold, when does it expire, and can you tell me today how much of it you'll strand?"
- Ask: "Let us read your AI bill for free and tell you what you are going to strand."
- Email subject: "how much AI commitment expires at [Company] this year?" / "[Şirket]'in bu yıl sona eren AI taahhüdü ne kadar?"
- Email opener: "We measure committed AI spend."
- Four-blank-line frame (section 2.2).
- Readout line: "This report is true today. It will be wrong in six weeks, and the direction it moves in is the thing worth paying for."
- Persona sentences (section 7.2).
- Absolution line: "Nobody publishes rollover terms. Not one vendor. You cannot look this up."
- Absence-of-price line: "There is no market price today. We publish one."
- Replacement sentences (section 8.3).
- Public commitment: "We do not buy, sell, broker or hold provider credits or API keys, and we never will under this business model."
- Provider opener: "A public reference price shortens your enterprise sales cycle, because your customer's CFO can finally justify the commitment to their board."
- Provider thesis: "Transferability is not a leak in your commitment product. It is the feature that makes customers willing to sign a bigger one."
- Report frame: "We read the AI bills of N companies. Here is each one, anonymised, and here is the method. N is six."
- Wedge proof: "The silence is the demo." / "The pause is the product." / "The demo is the silence, not the software."
- Name defence: "Both, in that order." / "the name is the ambition."
- "Does the tenth deal close cheaper than the first?"
- Corpus does not supply a tagline, a slogan, a hero line for the website, a mission statement, or any public-audience, government/regulator, or user-facing copy beyond these. (See open questions.)

---

## 17. Competitors and analogues named in this slice (for the deck's comparison frame)
- **Touchmark** (YC S26): sells forward capacity from providers' idle GPUs (supply-side originator). **OpenRouter**: routes the live request; 0% on tokens; its rankings dataset "the only thing in its category to survive commoditisation"; March 2026 reseller purge. **SF Compute**: brokered by hand, then order book; supply-side. **Silicon Data** (CEO Carmen Li): GPU index; named in CME's NYMEX press release; disagrees with **Ornn**'s index on the same GPU the same day; ICE announced GPU futures on Ornn's index in May. **CME** (H100/B200 rental index futures, NYMEX, 5 Oct 2026, pending regulatory review). **FinOps incumbents:** Finout, Vantage, CloudZero, Flexera; "thinnest defensive claim." **Vectoral**: partner, not competitor. **AWS RI Marketplace**: 12%, $50k lifetime per seller cap; third-party transfers banned June 2025.
- Analogues: Arbinet/Amerex; StubHub (MLB official reseller 2007); Ticketmaster; Airbnb; Stripe; IPv4 transfer registries (RIPE, ARIN, LACNIC, AFRINIC); Platts, Baltic Exchange, LBMA, Henry Hub; Nord Pool, EPİAŞ.

---

## 18. Conflicts, supersessions and internal inconsistencies

1. **Time-stamped plan vs today (13 Oct 2026).** Everything dated 31 Aug–12 Oct in these files is a plan written 26–28 Aug. The corpus dates the CFTC filing for 13 Oct (today), CME listing 5 Oct, Azure cliff 1 Feb 2027, Sonnet price change 1 Sep. Status of each unknown from my slice. Do not state any as accomplished.
2. **Week 1 dates:** [07] §11 says 31 Aug–6 Sep; [P2]/roadmap say 31 Aug–4 Sep. [TODO] runs 28 Aug–4 Sep (it starts on Fri 28 Aug with list building). Roadmap governs.
3. **"Discounted" vs "consented" assignment** (roadmap vs [07]): use "consented" publicly.
4. **Teardown post timing:** [07] §9 says Dec 2026; [07] §11 week 13 says late Nov; [17] §5 says December. The week grid governs per [07].
5. **Objection count:** §7.4 closing line says "all nine"; objection 10 sits after the §8 heading. Ten is current.
6. **"The four plays" vs six** ([P2] flag on `05-prd.md` §3): six is current.
7. **CF writing hours:** ~37 (table sum) vs "36 hours" in [17] §7 and §5 prose.
8. **Target-list columns:** six in roadmap/[P2]; eight in [TODO] (adds "kimin üzerinden" and "son temas").
9. **Counting rule:** "partner counts only when data is flowing" (roadmap) vs metric 4 "scans delivered" and conversion definitions. Not a conflict, but decks should use the stricter definition when claiming "design partners".
10. **"Exchange" language:** the platform is named Exchange of AI, yet "exchange," "marketplace," "secondary market" are banned as common nouns in public copy (for the 8-week window per [17]). Decks must use Exchange of AI only as a proper noun and describe the product as measurement; any venue talk is future-tense and consented ("12–30 months away").
11. **"Broker" vs "never broker credits":** [07] pitch says "we broker what you are about to strand"; [17] public commitment says T&E does not "broker ... provider credits." Reconciled by structure; flag for compliance review.
12. **Sources of "supersession" not in my slice:** the task mentions docs 19, 20, 06-v2 and plan files. I searched `docs/` and found no files 19 or 20 or 06-v2 in `/exchange-of-ai/docs/`; I did not read any plan files. Candidates for superseding my slice: (a) the ICP "individual developers out" exclusion (Cagan's memory mentions a later "account kinds" decision for personal users and tiny companies); (b) pricing tiers in section 6 (doc 06 "fixed", but a v2 may exist); (c) the 8-week distribution calendar; (d) the hard rule "no savings percentage". I mark section 6 prices, the Tier A ICP and the channel table as "may be superseded; check 19, 20, 06-v2" but I cannot confirm.
13. **Memory-derived banned design/claim rules do not belong here** (e.g., "no coloured edges", "no underlines") — they are design rules for UI and are outside these four files.

---

## 19. Open questions: what a deck needs that these sources do not answer

1. **Actual traction as of 13 Oct 2026:** emails sent, replies, calls, scans delivered, design partners live, aggregate stranding found, paying customers or LOIs, closed prints, provider conversations, CFTC filing status. The files only have targets.
2. **Whether the CFTC letter was filed on 13 Oct**, and whether CME listed on 5 Oct or slipped.
3. **Verified figures behind the cited facts.** Tags and primary sources for: Flexera 29%, Cast.AI 5%, CoreWeave 96%/+25%, Finout, 45.8%, one-in-six (Stripe), 428 routers, $2.19–$11.06, $4.17/$7.89, Turkey LLM spend $32–80M, $85B, $5.5–8.1B, $0.5–1.5B, 85%, 76%, 24.1%, Anthropic 40/OpenAI 27/Google 21, $11.5B to $37B, $7.5B Stripe, IPv4 numbers. All untagged in these four files; the research digest holds them.
4. **Whether Turkish names are real commitment holders:** none verified. Every [VERIFY] item remains open (Istanbul FinOps chapter, grants, CSP providers, association working groups, BDDK rules, Gulf entity rules, "Turkish first on a US docket").
5. **Team and governance:** the files name only roles (F/E/Ç/CF/C-TR/C-US). No names, bios, titles, advisors, board. How "Ç" and "CF" map to the roadmap's F/E is implicit (Ç = technical = E?). The founder is described as Istanbul-based. Unstated: whether F = CF.
6. **The raise:** amount, instrument, valuation, use of funds, who is raising. Only: YC application due 23 Oct, YC deal terms [UNVERIFIED], pre-seed runway bottoms $141k in M5, YC funding assumed M6 (Feb 2027), seed narrative to be decided in week 13. Doc 17 says "any hint of a raise other than YC" hurts with YC audience.
7. **Audience-specific copy for the public, governments/regulators, end users, companies as sellers/buyers:** the corpus gives nothing drafted for government or public audiences beyond the CFTC letter approach and "compliance should see it" answer. No Turkish regulator (SPK, BDDK, TCMB) or EU messaging in my files. No user-facing (non-enterprise) message. A deck must write these from the facts without inventing claims.
8. **Tagline / hero line / mission:** none drafted; only "T&E builds the price of compute."
9. **Competitor detail beyond one-line characterisations** (funding, traction): not in these files.
10. **Fee percentage for the first print**: unspecified ("No recovery, no fee").
11. **Cycle time for provider-consented reassignment:** unspecified.
12. **Desk email template; seller/buyer split of the 30-name desk list:** unspecified.
13. **Design-partner count promised vs named:** no design partner is named; "design-partner terms capped at six".
14. **Consultancy partner names, reseller names, provider contacts:** none verified.
15. **Whether the personal-user / tiny-company account types in the built app change the ICP and exclusions stated here.**

---

## 20. Quick figure index (all untagged unless noted)
| Figure | Value | Where |
|---|---|---|
| Register Team / Business / Enterprise | $1,500/mo (<=$750k/yr SUM); $3,500/mo (<=$5M/yr, 12 bps above $5M); $8,500/mo floor, 8 bps, min $150k/yr | [07] §6 |
| Desk fee | 15% of documented value recovered, band 10–20% | [07] §3.2, §6 |
| Clear fees | 6% buyer/3% seller; $2,400 / $4,000 membership | [07] §3.3, §6 |
| Worked Desk example | $8M x 25% x half = $150k | [07] §3.2 |
| Scan-to-paid | 24.5% base; 13.5% bear; 32.5% bull; target >=20% | [07] §6.1, §12 |
| Scans for 20 customers | ~82; 25 named scans yield ~6 customers | [07] §5 |
| Halved scan-to-paid | −$2.37M hole | [07] §6.1 |
| Cost per scan | ~$55 infra; $1,200–2,500 loaded early; <$400 steady | [07] §6.1 (estimate) |
| Desk attach | 19% of Register customers/yr; non-Register desk deals 1.25x larger | [07] §6.2 |
| NRR | 111% (modelled) | [07] §6.2 |
| Gross margin cited | 69% (Desk line) | [07] §4 |
| Register customers/SUM | 11/$44.8M (M12); 44/$210M (M24); 107/$604M (M36) | [07] §12 |
| Scans/month | 6 (M12); 17 (M24); 30 (M36) | [07] §12 |
| CAC Y3 | $23.2k; loaded $26.1k; payback 8.0 vs 9.0 months | [07] §12 |
| Pre-seed low point | $141k in M5 | [07] §4, §12 |
| 15% referral / 40% co-delivery | of first-year Register revenue / of Desk fee | [07] §4 |
| CSP indirect threshold | $1,000 trailing 12-month CSP revenue | [07] §4, §8.3 |
| Azure cancellation cap | $50,000 per rolling 12 months, all reservations | [07] §3.2 |
| OCI floor | 744 hours | [07] §3.2 |
| AWS RI Marketplace | 12%, $50,000 lifetime per seller cap | [07] §8.4 |
| Credits: startup | AWS Activate up to $500k via YC; Google up to $350k over 2 yrs; Azure Founders Hub $100k | [07] §5 |
| Technopark ecosystem | 114 technoparks; 13,000+ startups; 1,700+ R&D centres; Q1 2026 funding $559M (>7x Q1 2025) | [07] §4 |
| People cost | $15.3M over 48 months, team of 86 heads | [07] §10 |
| Provider dates | OpenAI Partner Network 14 Jun 2026; Anthropic KYC 8 Jul 2026; CFTC rulemaking 19 Aug 2026; Azure cliff 1 Feb 2027; CME listing 5 Oct 2026 | [07], [17] |
| Docket | CFTC-2026-1850; RIN 3038-AF77; 91 FR 54259; deadline 20 Oct 2026; 23 questions | [07] §9, [17] §4 |
