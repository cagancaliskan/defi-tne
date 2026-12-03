# T&E — Go-To-Market Plan

**Prepared:** 26 August 2026 · **Owner:** Founder · **Status:** Operating document, not a deck.
**Platform:** **Exchange of AI** · `exchangeof.ai` · `exchangeofai.com` — **Company:** T&E (Token and Exchange), the holding entity, never marketed. Naming architecture: `15a-naming.md` Decision.
**Governing strategy:** `../diger/01-V3-the-flywheel.md`. **One sentence externally — *T&E builds the price of compute*. Three activities internally.** Every customer-facing line in this document obeys that split.
**Companions:** `01-strategy-teardown.md` (layers) · `02-market-and-competition.md` (segments) · `06-business-model-and-financials.md` (pricing, funnel) · `../research/00-digest.md` (facts).
**Clock:** M1 = September 2026. The 13-week plan (§11) runs Mon 31 Aug → Sun 29 Nov 2026 — 91 days, thirteen full weeks.
**Team assumed:** the founder in Istanbul (**F**), one founding engineer (**E**), external Turkish counsel (**C-TR**) and US counsel (**C-US**). No sales team. Nobody to delegate to.

Turkish market details I cannot verify are marked **[VERIFY]** with the way to find out. Do not repeat an unverified name to a customer.

---

## 1. The GTM thesis, in one paragraph

**Externally this is one business: T&E builds the price of compute.** Say that sentence and stop. The three activities beneath it are the *method* — **Register** is how we get the data, **Desk** is how we get the prints, and the **Index** is the output, with the venue as what the Index becomes. Never recite four products to a customer, a provider or an investor; a two-person team that lists four product lines has lost the room before the second one. The rest of this section is the operating detail behind the sentence, and it is written for the team, not for a buyer.

**Operationally, the order of the work is still the go-to-market — but it is a loop, not a queue.** Per `../diger/01-V3-the-flywheel.md` §2, each activity supplies the scarce input to the next and the output feeds back: **exposure data → brokered trades → prints → index credibility → venue flow → more prints.** What is not negotiable is which activity can be *sold* first, and that has not changed. **Register** sells to a FinOps or finance buyer with no provider permission, no custody, no transfer and no legal surface — the only thing this company can sell in month one, and it sells because 29% of cloud spend is now wasted (Flexera 2026, first uptick in five years, AI-attributed) — and committed AI capacity is the fastest-growing slice of it, though **Flexera measures provisioning waste (idle, oversized and orphaned resources) rather than prepaid-commitment forfeiture specifically**; the bridge between the two is Finout's finding that **no AI vendor discloses whether unused committed capacity rolls over or is forfeited**. **Desk** is sellable at a 15% success fee only to a customer Register has already measured, because that fee is collectable only against a counterfactual published *before* the engagement — and it is the revenue carrying the company from month 7 while the venue is illiquid. **But note the correction V3 makes to the old strict sequencing: desk *outreach* does not wait for Layer 0, and should not.** A brokered deal needs a conversation, not software, and every closed deal is a print — an arm's-length transaction at a known price, for a known grade, on a known date, which is the top rank of IOSCO Principle 8's data hierarchy. **The Desk therefore produces index-grade prints with no venue and no financial settlement**, which means provider consent is needed one deal at a time rather than for a marketplace. That is a commercial conversation, and it is why the first outreach call goes out in week 1 (`14-yc-roadmap.md` §2). Desk is also how you enter a provider's room: not as a reseller but as the party raising their commitment renewal rate, the only version of that conversation that has ever worked in an analogous market. And **Layer 0 manufactures the hedging demand the venue runs on — the *exposure register*, not the order book.** `01-strategy-teardown.md` Part 3 corrects an earlier draft that claimed otherwise, and the correction matters: a Register customer's stranded PTU is inventory that cannot be listed without per-transaction provider consent, so it is not a book entry. What the Register produces is the exposure register — every customer a known, quantified, dated position, long a committed grade and short an uncommitted one, so the venue opens knowing who is long, who is short, how much, and the day it expires. **Per Corkish, Holland & Vila, hedging demand is the *input* and liquidity is the *output*** — **liquidity is a consequence rather than a cause of contract success** — which is why manufacturing the input is the correct thing to build first. That is the AWS RI Marketplace's structural advantage assembled privately, one side at a time.

---

## 2. The wedge conversation

One question opens every deal, in every tier, in every geography:

> **"How much AI commitment do you hold, when does it expire, and can you tell me today how much of it you'll strand?"**

Nobody can answer. **The silence is the demo.** You are not selling a dashboard; you are producing, in real time, the experience of a senior person discovering they cannot answer a question about their own budget in front of a colleague.

Ask it in the first ninety seconds, before any context-setting, then stop talking. The most common failure mode for a technical founder is filling the pause. The pause is the product. In a room, write four blank lines on the whiteboard *before* asking:

```
  1. Committed AI spend, all providers                  $ ______
  2. Expiry date of the nearest tranche                   ______
  3. Projected consumption against it                  $ ______
  4. Projected stranded value, and the date it dies    $ ______ / ______
```

Then: *"I'll fill these in for you in thirty days, free, read-only. If any of them surprise you, we should talk. If none do, I'll leave and you'll have a report worth having."*

### 2.1 Expected answers and follow-ups

| They say | It means | Follow-up | Lands |
|---|---|---|---|
| "About $X/month on OpenAI/Azure." | They quoted *spend*, not *commitment*. The most common answer. | *"That's consumption. I'm asking what you owe regardless of use. Is there a minimum in the Order Form? A PTU reservation? Provisioned Throughput? A GSU?"* | The room goes quiet ~70% of the time. |
| "Finance has that." | The signer and the consumer are different people — the structural fact of this market. | *"That's the problem I want to show you. Fifteen minutes with them? I don't need your rate, just the commitment amount and the term end date."* | Multi-threading on call one, free. |
| "It's in a spreadsheet." | The honest answer. | *"When was it last updated, and does it have expiry dates? Send me a screenshot with the numbers redacted."* | That screenshot is the best sales asset you will own. |
| "Roughly 20% goes unused." | Confident, rare — test it. | *"Against which commitment, over what period, and how do you know? Bedrock Provisioned Throughput bills hourly whether you call it or not."* | Usually a feeling. If it holds, your best design partner. |

### 2.2 The four facts to cite — use exactly four

| Fact | Say it like this | Discipline |
|---|---|---|
| **Flexera 2026: 29% of IaaS/PaaS spend wasted**, first uptick in five years, AI-attributed | *"Cloud waste fell for five years. It went up this year, and the survey names AI workloads — and that survey measures idle and oversized resources, not forfeited prepaid commitment. Nobody measures the commitment side at all. That is the part we do."* | Credibility opener. An industry number about *their* problem, not a claim about your product. **Always say the second sentence.** Flexera measures provisioning waste, not commitment forfeiture; using the 29% as if it were the forfeiture number is the one thing a FinOps buyer will catch, and catching it costs you the room. |
| **Finout: no AI vendor discloses rollover or forfeiture; utilization visibility is broken across every provider** | *"Nobody publishes rollover terms. Not one vendor. You cannot look this up."* | The most exploitable fact in the research. Deliver it as **absolution** — the reason they can't answer is not incompetence. |
| **Cast.AI: enterprise GPU cluster utilization as low as 5%** | *"There are measured clusters running at 5%."* | **Say "as low as."** It is a floor from a biased sample, not a fleet average. Quoting it as an average loses any serious infrastructure person. |
| **CoreWeave: 96% of revenue take-or-pay, +25% list in July 2026, "effectively sold out"** | *"Supply isn't stranded — they're sold out and raising prices. The waste is all downstream, at people who signed take-or-pay."* | Reframes them from buyer-of-a-cost-tool to holder-of-an-inventory-position. |

Optional fifth, only for a CFO pushing on *why now*: the CFTC opened a compute-derivatives rulemaking on 19 August 2026 stating that *"price formation primarily occurs in opaque bilateral transactions."* Timing evidence, never a product claim.

### 2.3 The close, and the disqualifiers

**The close never changes and it is free:** thirty days of read-only access, one written report with the four numbers, no obligation, no exclusivity, mutual NDA if they want one. **The ask is a read-only key, not a budget.**

Disqualify fast and out loud — it buys more credibility than any pitch. **No commitment of any kind and under $150k/yr on-demand:** nothing to measure; refer them to a gateway and leave. **Fully self-hosted on owned hardware with no reserved cloud capacity:** wrong product today, revisit at Layer 2. **They answer all four numbers accurately in the room:** congratulate them, write down how, and treat that person as an advisor or a hire, not a customer. **Individual developers and sub-$50k/yr teams:** explicitly out — no commitment, no budget line, and consumer-adjacent sales drift toward a regulatory perimeter B2B compute credits sit outside.

---

## 3. ICP definition — three tiers

Related to `02-market-and-competition.md` §9 but **not the same lettering** — doc 02's A/B/C are Layer 0 sub-segments (AI-native scale-ups · committed enterprises · the Turkey/MENA beachhead), while the tiers here are whole layers. Never read a doc 02 "Tier C" as a doc 07 "Tier C". Tier A is who you sell to *this quarter*; B and C sit behind the layers that serve them.

### 3.1 Tier A — Layer 0 design partners, months 0–9

| Attribute | Definition |
|---|---|
| **Size** | 250+ employees (Turkish enterprise) or 50–500 FTE Series B/C where inference is COGS |
| **AI spend** | **$100k–$5M/yr** *(estimate, Turkish cohort)*; $200k–$2M/yr for AI-natives |
| **Qualifying signal — all three** | (1) an existing Azure/AWS/GCP commitment, (2) an AI line drawn against it or a separate OpenAI/Anthropic Order Form, (3) **the signer is not the consumer** |
| **Industries** | Banking and bank tech subsidiaries · telco · e-commerce and marketplaces · airlines and travel · large retail and holding-group tech arms · mobile gaming · AI-native scale-ups |
| **Geography** | Istanbul and Ankara in person; then MENA/Gulf via one partner; US via YC |
| **Titles** | **CTO / CIO** (sponsor) · **Finance Director / FP&A** (holds the commitment number) · **Head of Cloud / Platform** (holds consumption) · **Category Manager, cloud & software** (holds the contract). In Turkish org charts the practical entry is the **Bilgi Teknolojileri Direktörü** or the **Dijital Dönüşüm / Teknoloji GMY**. |
| **Entry → land** | Free 30-day Stranding Assessment → **Register Business, $3,500/mo** |
| **Cycle** | 3–8 weeks to scan, 8–14 weeks to paid *(estimate — replace by the tenth scan)* |
| **Hard disqualifier** | Cannot grant read-only billing access within 30 days. Regulated-data blockers are usually solvable; procurement paralysis is not. |

**Why Turkish and regional enterprises are the right first call — not because it is home.** *(1) You can be in the room.* Layer 0 is an unglamorous integration sale against Order Form PDFs, PTU reservations and GSU consoles, won sitting next to someone while they find the document — ten in-person meetings a week from Istanbul at zero travel cost, versus three Zooms from San Francisco. *(2) They buy an audit, not a marketplace:* **over 60% of Turkish non-adopters cite legal uncertainty as their top barrier**, and measurement answers that objection where a venue amplifies it. *(3) Two signatures, not nine* — a CIO and a CFO one floor apart, a speed advantage that vanishes at US enterprise scale when months 0–9 are about learning cycles. *(4) The cost base makes a free product survivable* — thirty giveaway assessments is a rounding error at Istanbul salaries and a funding round in California.

**What they have in common — the actual ICP:** they signed a multi-year cloud EA in 2024–25 with an AI allocation bolted on in 2025–26, sized by someone extrapolating a pilot, and **nobody owns the expiry date.** Find the account where three people each assume a fourth is tracking it.

### 3.2 Tier B — Layer 1 desk clients, months 6–18

Same companies, larger commitments, often a different signatory in the same building.

| Attribute | Definition |
|---|---|
| **Profile** | The **76% of large enterprises spending >$5M/mo on public cloud**; commitments **$5M+**; AI-attributable $1M–$50M/yr |
| **Why more pain** | Bigger commitments were sized on steeper forecasts, are more often model-locked (Azure PTU, Bedrock Provisioned Throughput), and unwind worse: Vertex GSUs charge the full term on early cancellation, OCI has a 744-hour floor, Azure reservation cancellations refund to the original payment instrument, not as Azure credit, but are capped at **$50,000 per rolling 12 months across *all* reservations on the billing profile or enrolment** — a shared ceiling, not a per-reservation one |
| **Titles** | **VP Procurement / Category Manager** (owns renegotiation) · **CFO / FP&A** (owns the write-off) · **Head of Platform** (owns internal reallocation) |
| **Trigger events — this *is* the pipeline** | Renewal 90–120 days out · quarter-end true-up · a deprecation orphaning a model-locked reservation (**OpenAI gives preview models as little as two weeks' notice**) · M&A duplicating commitments · from 2027, Rubin-driven repricing |
| **Price / deal shape** | **15% of documented value recovered** (band 10–20%). $8M commitment · 25% stranding · half recovered = **$150k from one account** |

**Operating rule: never sell Desk cold.** The 15% is collectable because Register published the counterfactual first. Cold reclamation makes you a cost consultancy arguing about attribution — worse business, worse conversation.

### 3.3 Tier C — Layer 2 participants, months 12–30

Two customers, opposite motivations, different scripts.

| | **Sell side — structurally long** | **Buy side — structurally short** |
|---|---|---|
| **Who** | CoreWeave's *customers*, not CoreWeave. Enterprises holding take-or-pay they will not consume. From 2027, Hopper-commitment holders whose dollar obligation survives the economics. Anyone with an orphaned model-locked reservation. | Spiky-demand AI natives, agencies with client-funded bursts, under-committed enterprises, and the emerging-market buy side — Turkey, MENA, India, SEA |
| **Motivation** | **"Recover something from a total loss."** Not "get a better price." Worth $0 at expiry; anything above zero is pure recovery. The easiest sale in this document. | Price *and* paper. Affordability gap **4–8× Turkey, 10–20× India/Nigeria** *(estimate)* — but they also cannot buy from a relay: no DPA, no provenance, no recourse. |
| **Titles** | Head of Infrastructure, CFO, Category Manager | Head of AI Platform, Head of Infrastructure; in emerging markets, **the founder directly** |
| **Blocker → answer** | *"Am I allowed to?"* Answer with structure, not reassurance: physical settlement is provider→buyer under the buyer's own agreement; T&E never holds the credit or the key. | Trust. Answer with the venue guarantee, KYB'd counterparties and continuous grade surveillance — the three things a relay structurally cannot offer. |
| **Fees** | 3% take · **$4,000/yr membership + KYB** | 6% take · **$2,400/yr membership** |

**Membership is a GTM instrument, not a revenue line.** A fraud relay will not pay $4,000 and submit to KYB to list stolen inventory. Quote it with pride. And note the origination asymmetry that is the whole competitive position: Touchmark, OpenRouter, Silicon Data and SF Compute all originate supply-side. **T&E and the AWS RI Marketplace are the only demand-side originators**, and AWS capped theirs at $50,000 lifetime per seller. Tier C sell side is the season-ticket-holder class — structurally stranded inventory held by people not in the business of selling it.

### 3.4 The buy-side motion — where buyers actually come from, ranked

**The gap this closes.** The plan above is sell-side end to end, and the model hard-codes buyers at a fixed multiple of sellers with no funnel, no CAC and no channel. That is the mirror image of the critique this package levels at Touchmark, and it has to exist before Layer 2 GA. The resolution is in `13-resolving-the-open-tensions.md`, Tension 4, and the short version is that **the two-sided book was hiding inside the Register the whole time.**

**Nobody is simply "long capacity."** A company is long the grades it committed to and short the grades it consumes on demand — and in this market almost everyone is multi-vendor: enterprise LLM API spend splits roughly **Anthropic 40% / OpenAI 27% / Google 21%**, and almost nobody commits to all three. So the typical Register customer is **long a committed grade and short an uncommitted one, simultaneously**, and the product does not merely reveal that they have surplus — it reveals *both sides of their position*, in the same report, on the same screen: *"you are long $2M of G2 capacity expiring in March and short roughly $400k a month of G1."* This is why the grade-and-region decomposition in doc 04 is not only a fungibility fix: it is the thing that makes one customer count twice.

| # | Source | CAC | Why it works | Confidence |
|---|---|---|---|---|
| **1** | **Cross-grade Register customers** | **~Zero** | Already acquired. The product itself reveals the short leg — no funnel to build, no channel to buy, and the conversation is a second page of a report they already read | **High** |
| **2** | **Providers and neoclouds as natural shorts** | BD, already budgeted in §8 | They hold capacity and want to lock revenue. **"Offtake is the most important word in all of AI."** Compounds with the Layer 1 relationship rather than competing with it | **High** |
| **3** | **CFO hedging demand** | Marginal | The same buyer as the Register, one quarter later — once they have seen their own exposure quantified and the committed-versus-market spread alongside it | **Medium** |
| **4** | **Emerging-market physical demand** | High, unproven | Converts capacity worth $0 at expiry into $0.20–0.40. Real, and the strongest moral argument in the business, but it needs physical delivery, which needs provider consent | **Low — do not build the GTM on it yet** |
| **5** | **RFQ quote panel** | Operational | Guarantees every RFQ receives a quote. **A mechanism to ensure coverage, not a source of demand** | **Broker function, never dealer** |

**The point that strengthens the whole thesis, and the package currently under-claims it.** Sources 1 and 2 together are a **consumer-hedger and a producer-hedger** — an enterprise fixing its cost and a provider fixing its revenue. That is the classic commodity-market pairing, and it means T&E's early market is **not speculator-dependent.** Every failed contract in the literature failed partly because speculators would not provide liquidity; a market whose two sides are both commercial hedgers with genuine exposure does not need them to function at launch. Say this.

**The hard operational rule, and it is not negotiable.** Source 5 is a **broker function and never a dealer one: T&E solicits quotes from a panel of providers and never quotes as principal.** Quoting would put inventory on the balance sheet, damage the Howey "efforts of others" defence, and create precisely the conflict Tension 5 is about. **Solicit, route, never make.** This belongs in §7.3's list of things nobody at T&E ever does.

---

## 4. Channel strategy, per layer

Honest ranking first: **exactly one channel produces revenue at this stage, and it is the founder's calendar.** Everything else is a 2027 asset started early because compounding takes time.

| Channel | Layer | Works *now*? | Cost | Contribution, months 0–12 | Honest read |
|---|---|---|---|---|---|
| **Founder-led sales** | 0, 1 | **Yes — the only one** | $0 | **~90% of pipeline** | 10 wedge conversations/week is the plan. Nothing replaces it before the seed. |
| **AI/FinOps consultancy referral** | 0, 1 | Partly, from M3 | rev-share | 10–20% by M9 | Highest-leverage partner channel: they own the cost conversation and cannot deliver the measurement. |
| **Cloud reseller / CSP partners** | 0, 1, BD | Slow, 6–9 mo | **$1,000** | Low revenue, **high strategic value** | Doubles as the cheapest provider relationship in existence. Fund as BD, not sales. |
| **Technopark / accelerator network** | 0 | Partly | $0 | Grants, credibility, ~5 warm intros/mo | The startups are too small to hold commitments. **The value is the 1,700+ R&D centres and corporate innovation arms.** |
| **CFO / procurement communities** | 0, 1 | From M4 | Time | 5–10% | Slowest to warm, best converting once warm. The stranding report is the entry ticket. |
| **Content and regulatory positioning** | all | Yes — but not as lead-gen | Time + counsel | Credibility, not leads | Judge on citations, not clicks. The CFTC letter is worth a year of blog posts. |
| **Developer-led / PLG** | — | **No** | — | ~0 | Say it out loud before an investor asks. |

**Founder-led sales, mechanically.** Ten wedge conversations a week, tracked in one spreadsheet with the four blanks as columns. Sourcing: Sales Navigator on `CTO OR CIO OR "Bilgi Teknolojileri" OR FinOps OR Bulut` at Turkish firms >250 FTE; second-degree intros through the technopark and gaming networks; the founder's own university alumni network, which in Istanbul is a real channel. **Meeting-to-scan is the metric, not meeting count.**

**AI/FinOps consultancies.** They are asked "what about our AI spend?" constantly and have nothing to answer with — their tooling is billing-shaped (resources, tags, accounts) while AI commitments live in Order Forms and reservation consoles where **expiry dates never appear in a billing export.** Offer two shapes: **referral** at 15% of first-year Register revenue on collection, or **co-delivery**, where they run the provider negotiation and T&E supplies the measurement for 40% of the Desk fee. Co-delivery is better for you — it scales Desk without hiring consultants, the one line in the model at 69% gross margin. Source from the **FinOps Foundation** member and certified-partner directories, the cloud-cost practices in the Big-4 Turkish offices and the large local integrators, and independent Azure/AWS cost-optimisation shops. **[VERIFY]** whether an Istanbul FinOps Foundation chapter exists (finops.org directory, Meetup) — **if none exists, start one.** Founding the local chapter of the relevant professional body is the cheapest credibility a Turkish founder can buy and takes about six hours.

**Technoparks and accelerators.** **114 technoparks, 13,000+ startups, 1,700+ R&D centres**, Q1 2026 funding **$559M (>7× Q1 2025)**. Work it for three things in order: the **R&D centres and corporate innovation arms** — a bank's or a retailer's R&D centre is a Tier A account with a technopark address and a far shorter path than the corporate front door; **grant capital**, because the pre-seed bottoms at **$141k in M5**, making this a cash-flow instrument rather than a vanity item; and design-partner sourcing among funded AI-natives. **[VERIFY]** programme names, eligibility and current call dates at tubitak.gov.tr and kosgeb.gov.tr, and speak to the incubation offices at Teknopark İstanbul, ITU Çekirdek, ODTÜ Teknokent and Bilişim Vadisi. Never quote a programme code you have not confirmed this month.

**Cloud resellers — two jobs, and the second is the real one.** As a channel, Turkish Microsoft/AWS/Google partners already hold the commitment relationship with your exact Tier A list. As provider BD, **Azure CSP indirect-reseller status is the cheapest legitimate resale licence anywhere — $1,000 of trailing-12-month CSP revenue**, MFA, security contact, MPA acceptance — and it puts you inside Microsoft's partner system with an ID, which changes who takes your meeting (§8). **[VERIFY]** current Turkish CSP indirect providers and top-tier partners from the Microsoft Solution Partner directory (filter Türkiye), the AWS Partner finder and the Google Cloud Partner Directory. Never work from a remembered name.

**CFO and procurement communities.** Slowest to warm, best converting, because the wedge question is a finance question in an engineering costume. **[VERIFY]** the current AI/technology working groups at TÜSİAD, TOBB, YASED and TÜBİSAD from each association's committee listing, and ask for the working-group secretary. The entry ticket is not a pitch — it is the quarterly stranding report (§9), the only artefact you will own that a CFO forwards to a peer unprompted.

**Why PLG does not work here.** No self-serve motion exists for Layer 0 before 2028: the buyer is not a developer, the data needs admin-granted credentials across three or four billing systems, the artefact is a written report a human must interpret, and individual developers are out of the ICP. The one PLG-shaped surface worth building later and cheaply is a public **stranding calculator** — commitment size, term end date and run-rate in; projected stranded value and expiry date out. A lead generator, not a conversion path.

---

## 5. The first twenty customers

Named by category and, where public record allows, by name. **Every name is a target, not a relationship.** The ordering principle is *shortest path to a written stranding number you are allowed to talk about*, and each wave is chosen to make the next easier.

**Wave 1 · Istanbul AI-natives and gaming · weeks 1–4 · 5 scans, 3 live.** Fast decisions, USD revenue, inference genuinely COGS, no procurement committee. **Gaming studios** — Dream Games, Peak, Rollic, Spyke, Bigger Games and the wider Istanbul cluster: heavy cloud spend, sophisticated finance functions, growing LLM bills. **Funded Turkish AI-natives** from the Q1 2026 cohort. **Turkish B2B SaaS with US revenue** — most likely to hold both a hyperscaler commitment and an OpenAI or Anthropic Order Form. *Why first:* they grant a read-only key the same week, and three completed scans are the YC application's core asset.

**Wave 2 · E-commerce, marketplaces, travel, retail · weeks 3–8 · 6 scans.** The largest verifiable AI workloads in Turkey — search relevance, recommendations, support automation, catalogue enrichment, fraud. **E-commerce:** Trendyol, Hepsiburada, Getir, Çiçeksepeti, Dolap, n11, Migros online, Yemeksepeti. **Travel:** Turkish Airlines and its technology arm, Pegasus, ETS Tur / Enuygun. **Retail and holding tech arms:** LC Waikiki, Boyner, BİM, Koçtaş, and the central technology companies of Koç, Sabancı, Eczacıbaşı, Zorlu and Doğuş. *Why second:* the largest commitments outside banking and the first real chance of a Tier B account. **[VERIFY]** which hold a named commitment rather than pure on-demand spend — ask their cloud partner, or ask the wedge question. Size does not imply commitment.

**Wave 3 · Banking and telco · weeks 6–14 · 5 scans.** Deepest pockets, longest cycles — start early *because* they are slow. **Banks and bank tech:** Garanti BBVA, İşbank and Softtech, Akbank, Yapı Kredi, QNB Türkiye, DenizBank and Intertech, VakıfBank, Ziraat Teknoloji. **Telcos:** Turkcell (including its data-centre and cloud business), Türk Telekom, Vodafone Türkiye. *The caution:* Turkish banking supervision constrains outsourcing and data location — a barrier and an opening, because **a read-only, non-custodial measurement product is exactly the shape that survives a bank's third-party risk review**, where a trading venue would not. **[VERIFY]** current BDDK information-systems outsourcing and cloud requirements with C-TR *before* the first bank meeting, and ask each bank's third-party risk team what a read-only billing-metadata integration requires; arriving with that answer beats any demo. Flag telcos as dual-purpose — they hold their own capacity and may qualify as Layer 2 sell side.

**Wave 4 · MENA / Gulf · weeks 10–20 · 3 scans.** Larger commitments than anywhere in Turkey. **UAE:** G42 / Core42 and its enterprise customers, e&, Emirates NBD, ADNOC's digital arm, Careem, Talabat. **Saudi:** Aramco Digital, stc and Center3, Elm, SDAIA-adjacent programmes, Foodics, Tamara. **Qatar/Kuwait/Bahrain:** Ooredoo and the regional banking groups. *The honest constraint:* Gulf enterprise sales need local presence, a sponsor and patience, and a two-person Istanbul company will not run this remotely. **Do not open the Gulf directly — open it through one partner:** a regional cloud reseller, a Big-4 Gulf cost practice, or a Turkish customer's own Gulf subsidiary. **[VERIFY]** entity requirements, procurement norms and data-residency expectations per country with C-TR and a regional advisor first.

**Wave 5 · US via YC · months 5–12 · 6 scans, first US paying logo.** **The batch itself** — every batch company holds startup credits with a hard 12-month expiry (AWS Activate up to **$500k via YC**, Google Cloud up to **$350k over two years**, Azure Founders Hub $100k investor-backed, plus undisclosed OpenAI and Anthropic allocations). Cheapest scan population, fastest feedback — and **not the revenue segment**, since most cannot pay $3,500/mo; say so in the plan. **YC alumni Series B/C AI-natives where inference is COGS** are the US revenue segment: $200k–$2M/yr, a Head of Platform who owns the number, a first Finance Ops hire who has just found the commitment. Then US mid-market through the alumni network, never cold. *Why last:* US enterprise CAC is a multiple of Turkish CAC for the same ACV, and YC's value here is standing a Turkish founder cannot otherwise buy.

**Sequence in one line — and read these as *outreach* waves, not delivered scans:** 5 Istanbul (wks 1–4) → 6 commerce/travel/retail (wks 3–8) → 5 banking/telco (wks 6–14) → 3 Gulf via one partner (wks 10–20) → 6 US via YC (months 5–12). **The delivery schedule is §11 and it governs — 3 scans delivered by week 8, 6 by week 13.** A wave opening in week 3 is not a readout in week 3. **These 25 named scans land roughly 6 paying customers at the model's 24.5% scan-to-paid** (`06-business-model-and-financials.md` §4). **Twenty customers needs ~82 scans** — so this list is the sourcing plan for the first six, not for the first twenty, and the remaining ~57 scans come from repeating the same five waves at the 6-per-month run rate §12 metric 4 targets by M12. **Read any claim that 25 scans produce 20 customers as an 80% conversion rate, which nothing in this market supports.**

---

## 6. Pricing and packaging strategy

Prices are fixed in `06-business-model-and-financials.md` §1 and are not re-litigated here. This section is the *mechanics*: how each price sets up the next sale.

| Step | Offer | Price | What it actually buys you |
|---|---|---|---|
| 0 | **Stranding Assessment** | **$0** | Read-only access, four numbers in writing, and a timestamped counterfactual |
| 1 | **Register Team** | **$1,500/mo**, ≤$750k/yr SUM | A logo and a habit. The landing spot for a scan that under-delivers. |
| 2 | **Register Business** | **$3,500/mo**, ≤$5M/yr, **12 bps above $5M** | **The land.** At a $5M AI budget, 0.84% of spend — deliberately below the 1–3% FinOps convention, because Register measures one budget line, not the estate, and must never read as a tax. |
| 3 | **Register Enterprise** | **$8,500/mo floor, 8 bps, min $150k/yr** | SSO/SCIM, DPA, BU chargeback, API — and **index panel contribution**, the Layer 3 asset acquired as a contract term |
| 4 | **T&E Desk** | **15% of documented value recovered** | The expand. $8M · 25% stranding · half recovered = **$150k** |
| 5 | **T&E Clear** | 6% buyer / 3% seller · **$4,000 / $2,400** membership | The position you already measured, listed |

### 6.1 The free Stranding Assessment, designed

Run it like a product, not a favour. It **delivers one PDF and one live call, never a dashboard login**: (1) total committed AI spend across all providers with a **dated expiry calendar**, one row per tranche; (2) projected consumption against each commitment, with a stated method and confidence band; (3) **projected stranded value and the date it becomes worthless** — the headline, on the cover, in bold; (4) effective realised price per unit of capability, normalised across providers, which reframes the conversation from waste to procurement; and (5) a recoverable-value estimate naming three routes — restructure with the provider, reallocate internally, accept the loss. That fifth item is the Desk proposal in disguise and must carry no fee, no urgency and no percentage claim.

| Day | Step | Owner |
|---|---|---|
| 0 | Mutual NDA, read-only credentials, one 45-minute data-source call | F |
| 1–3 | Connectors, historical backfill, Order Form / reservation intake | E |
| 4–20 | Observation window — consumption baseline against commitment | automated |
| 21–25 | Analysis, normalisation, draft | E + F |
| 26–28 | Internal review; **every number traced to a source before it leaves the building** | F |
| 30 | 60-minute readout with the sponsor **and the finance signatory in the room** | F |

**Cost to run** *(estimate; replace after five scans)*: infrastructure is the model's **$55/customer/month**, so ~$55 per scan. The real cost is people — **8–14 hours of E and 4–6 of F** for scans one to five, falling to **3–5 hours combined** once the four or five common connectors exist. Loaded: **~$1,200–2,500 for the first scans, under $400 at steady state.** Wave 1's true cost is connector engineering you were doing anyway.

**Conversion to expect: 24.5%** base (bear 13.5%, bull 32.5%); **≥20% is the target to hold.** It converts because the report puts a dated number against a named person's budget, manufacturing an internal owner where none existed, and because the readout puts the CIO and the finance signatory in one room, often for the first time on this topic. It fails when stranding is genuinely low (a fine outcome — record it, it is index data), when the FinOps budget is already spent, or when the sponsor takes the report and does nothing, which is the most common failure and why the readout must include the person who signs.

**The trap and the fix.** Giving away the answer invites a one-time fix and a goodbye. The mitigation is structural: the assessment delivers the *number and the calendar*, Register delivers the *monitoring, forecast and alerting*, and the number moves weekly. Say it in the readout: *"This report is true today. It will be wrong in six weeks, and the direction it moves in is the thing worth paying for."*

**Instrument from scan #1.** Scan-to-paid is the weakest assumption in the financial model — halving it turns four cumulatively profitable years into a **−$2.37M hole.** Log every scan: source channel, days-to-access, days-to-report, stranding number found, whether the finance signatory attended, outcome at 30/60/90 days.

### 6.2 Land-and-expand, and the discounting rules

**Layer 0 → Layer 1 is the only upsell that matters, and the pricing is what makes it work.** Desk's 15% is defensible only because Register published the stranding number first — the fee is charged against a counterfactual the customer already accepted in writing, and a reclamation firm without that timestamp spends every invoice arguing attribution. **Register is therefore priced to be bought, not maximised:** 0.84% of the budget it measures, low enough that no procurement team escalates it, because its job is to install the measurement that makes a $150k engagement arguable. Modelled attach is **19% of Register customers per year**; non-Register desk deals run **1.25× larger** and are far harder to source.

**Expansion inside Layer 0 is largely automatic:** the bps line grows with the customer's AI budget, and enterprise genAI spend went **$11.5B → $37B in a year** — which supplies most of the modelled **111% NRR** without a single upsell conversation. Exactly what a company with no sales team needs. **Layer 1 → Layer 2** then follows for free: a Desk engagement ends with a fully characterised position — instrument, size, term, transferability, and the customer's own view of what they will strand — and that characterisation *is* the listing. This is how Layer 2's cold-start problem gets solved eighteen months before Layer 2 exists.

**Discounting rules, written down before the first negotiation.** Never discount the platform fee below its tier — discount the first year of bps instead: it costs less, it expires, and it does not reset the anchor. **Design-partner terms, capped at six:** twelve months of Register Business free for a named logo, a reference call, and **aggregated, anonymised telemetry rights in the standard contract** — settle telemetry rights on day one in every contract forever, because they are the input to the strongest asset this company will own and cannot be retrofitted. **No multi-year prepayment discounts**, because you would be selling the exact instrument you are warning customers about. **Never quote a savings percentage** (§7.2).

---

## 7. Messaging and positioning

### 7.1 The three-sentence pitch

> **T&E builds the price of compute.**
>
> Every enterprise now signs take-or-pay contracts for AI capacity it cannot forecast; 29% of cloud spend is wasted, and **no vendor — not one — will tell you whether unused capacity rolls over or is forfeited.** We read what you have actually committed, we broker what you are about to strand, and **every one of those trades is a real transaction print.**
>
> The regulator has already named the gap: *"compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions."* Whoever anchors the reference price in real transactions owns the settlement layer of the market.

**Sentence one is the company; sentences two and three are the method.** If someone asks what the products are called, then — and only then — say Register, Desk and Index, and say what each is *for* rather than reciting a ladder. **Never open with a four-product enumeration.** The failure mode it produces is specific and fatal: a two-person team that lists four product lines is heard as a team that has not chosen.

**Never say "an ad exchange, but for AI tokens."** It invites the one comparison this company cannot survive — an intermediated market destroyed by undetectable fraud and quality substitution — and it is the old positioning, so a diligent investor finds it first. Have the answer ready: *"That was the wrong analogy and we retired it. Here is what we found when we read the terms."*

#### The one legitimate urgency argument — and it is dated, not invented

Everything in §7.3 exists to stop the team manufacturing urgency out of price movements. That constraint is not a ban on urgency; it is a ban on *price-timing* urgency. There is one urgency argument in this business that is a **fact about a counterparty's own contract terms**, and it is the strongest reason to call an Azure-exposed account this quarter rather than next:

> Microsoft's exchange-and-refund policy: *“Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date.”*

**1 February 2027 is model month M6 — five months into the plan, not seventeen.** Read the consequence plainly: an enterprise holding an Azure reservation bought before that date has **exactly one exchange left, ever**. After it is spent — or after the date, for anything bought later — the single most-used Layer 1 restructuring play is gone for that account. A customer who exchanges badly in January 2027 because nobody told them it was their last one has destroyed an option worth six figures on a large commitment.

**Why this is a legitimate call-now argument and "get ahead of the price increase" is not.** It is a term in a contract the customer already signed, published by the counterparty, verifiable in a minute, and it expires whether or not the customer buys anything from us. It contains no forecast, no claim about the direction of prices, and nothing that could be read as an investment inducement. It survives §7.3 intact.

**How to use it.** In the Tier A list, flag every account with Azure Foundry or PTU exposure and work them **first**, before M6 — this is a founder-desk play that expires before the desk lead starts at M7. The sentence is: *“If you're holding an Azure reservation bought before February, you have one exchange left. Do you know what you'd spend it on? We can tell you in thirty days, read-only, for free — and that is worth more before you spend it than after.”* Do **not** extend the argument to instruments it does not apply to: Vertex GSU scope changes, OpenAI Guaranteed Capacity portability and internal reallocation carry no such cliff, and stretching one counterparty's dated policy across the whole category is exactly the kind of overreach §7.3 is written to prevent.

### 7.2 Messaging by persona

| | **FinOps lead** | **CTO / Head of Platform** | **CFO / FP&A** | **Procurement / Category Manager** |
|---|---|---|---|---|
| **Pain** | AI spend is the one line they cannot allocate, forecast or defend | Commitments were sized on their forecast; they will be blamed | A prepaid asset may expire worthless, with no impairment view | Renewal in 90 days and no data to negotiate with |
| **The sentence** | *"Your billing export shows what you spent. It does not show what you owe, what expires, or when. We add the three columns your tooling structurally cannot."* | *"You're asked to forecast an unforecastable workload against a contract that punishes you for being wrong. We make the exposure visible so the argument is about data."* | *"You hold a prepaid asset with an expiry date and no owner. We'll tell you its value, its expiry, and the write-off if nothing changes."* | *"You're renegotiating without knowing your own utilization. The provider knows it. We'll give you the number before the meeting."* |
| **Proof** | Finout: no vendor discloses rollover — the bridge from Flexera's 29% (which measures provisioning waste, not commitment forfeiture) to the commitment layer nobody measures | OpenAI gives preview models as little as **two weeks'** notice — a model-locked reservation can be orphaned inside a quarter | Flexera: 29% wasted, first uptick in five years, AI-attributed | The AWS RI Marketplace is capped at $50k lifetime per seller — providers know what this inventory is worth |
| **Ask** | Read-only key, 30 days | 45 minutes with whoever holds the Order Forms | Attend the readout | The renewal date and the commitment amount |
| **Do not** | Compare yourself to their FinOps tool — sit beneath it | Lead with cost; lead with deprecation risk | Use any word in §7.3 | Promise a negotiation outcome |

### 7.3 The words nobody at T&E ever uses

Forbidden in every channel, including a WhatsApp message to a friendly customer.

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

**Why — read this to whoever runs growth, once, before the first campaign.** There is a four-part US test for whether something is a security. Three parts are satisfied by almost any commercial arrangement. The fourth is whether the buyer's profit comes from *our* efforts. If prices move because GPUs get scarce and models get released, that is the market and we are fine. **The moment our marketing says a buyer will make money because of something T&E does, we have written the government's case for them, in our words, on our website.** That is how the SEC won *Munchee*: the structure was arguably fine and the copy convicted them.

Two more, on different grounds. **"We resell credits"** is not a securities problem but a terms-of-service problem — seven providers wrote a clause voiding transfer, OpenAI's catches seller, buyer *and* intermediary in one sentence, and in March 2026 OpenRouter's reseller purge "practically killed hundred of services in a day." And **any savings percentage** is a claim you will be asked to substantiate in a procurement review, by a customer whose own data will contradict it. **The policy is one page, binding, and signed before the first campaign ships.** It is worth more than any structural change the company can make.

### 7.4 The ten objections you will actually hear

**1 · "Isn't this against the provider's terms?"** *The most important objection in the company — never soften it.* > *"For reselling credits, yes, and that's why we don't. OpenAI says they 'do not recognize' transfers, so a buyer receives nothing, not a defective right. What we sell touches none of it: a read-only view of your own billing data, and service work on your own contracts with your own provider. No credits move, no keys move, we never hold your money. When capacity does clear, the provider delivers to you under your agreement and we are never in the payment chain."*

**2 · "Why not just use OpenRouter?" / "Touchmark already sells forward tokens."** > *"Different layer. OpenRouter routes the request you're making right now — 0% on tokens, as do Vercel and Cloudflare, and Stripe just paid ~$7.5B for the payments position. It cannot tell you what you committed to last year or when it expires. Touchmark sells new capacity forward from providers' idle GPUs — a good business, and a supply-side one. We start from the commitment you already signed and are already wasting."*

**3 · "Our cloud provider already gives us cost tools."** > *"They're good at what they measure — resources, tags, accounts. Two things they structurally can't do. Expiry dates aren't in a billing export; they're in an Order Form PDF and a reservation console. And Bedrock Provisioned Throughput bills hourly whether you call it or not, so in their own export that shows up as spend, not waste. And — structurally, not as a criticism — breakage is revenue. Nobody builds you the tool that shows how much of their product you're wasting."*

**4 · "We don't have a stranding problem."** > *"Then the scan is free, takes thirty days, and if you're right you get a written number for your board. How do you know? What's the commitment amount, the term end date, and your run-rate against it?"* Then stop. A genuinely low number is a fine outcome — it is index data, and a reference call from a credible skeptic converts better than a happy customer.

**5 · "We already use Finout / Vantage / CloudZero / Flexera."** > *"Keep them. We're the commitment layer, they're the cost layer, and we hand them normalised data. Finout published the gap themselves: no AI vendor discloses rollover, and utilization visibility is broken across every provider. Their data model is billing-shaped; AI commitments live somewhere else."* Internally, hold this honestly: **it is the thinnest defensive claim in the whole analysis.** Any of them can ship it as a feature — a reason to move fast, not to oversell.

**6 · "You're two people in Istanbul — what happens to our data, and to us, if you disappear?"** > *"Read-only, scoped credentials, revocable in one click, no write access anywhere. We hold no funds and no keys. DPA, named sub-processors, storage in your region. If we disappear you export everything and you've lost a monthly fee."* Then over-deliver on paperwork: DPA, sub-processor list and security questionnaire ready **before** the first bank meeting.

**7 · "Why pay you 15% when we can renegotiate ourselves?"** > *"You can, and some of it you should. Three things you're missing: you don't know your own utilization, so you're negotiating blind against someone who does; you don't know which instruments restructure, or for how much longer — Azure reservations exchange across region, term, deployment type and payment option, but from 1 February 2027 reservations for savings-plan-supported services become non-exchangeable except for one final exchange if they were purchased before that date, so if you're holding one you have exactly one move left and you should know what it's worth before you spend it; Vertex GSU scope can change; OpenAI's Guaranteed Capacity is portable across model families and clouds; and internal reallocation across your own business units is usually the largest single recovery and nobody owns it. Recover nothing, pay nothing."*

**8 · "Is this a financial product? Does compliance need to see it?"** > *"Today you're buying a measurement subscription and, later, service work on your own contracts. No instrument, no custody, no leverage, no financing, no money held by us. If we ever offer you a tradeable position, compliance should absolutely see it — and by then we'll bring you the rulebook, our counsel's memo, and our public filing on the CFTC's compute-derivatives docket."* The comment letter converts this objection into a credential, which is most of why it is worth filing.

**9 · "Isn't this just consulting?" / "Why are you doing this manually, company by company?"** *You will hear this from investors, from sophisticated buyers, and from providers. Lead with it — do not wait to be asked, and never sound apologetic.* > *"Three reasons, and they're the reason there's a company here rather than a product.*
>
> *First, there is no other way to get the data. No provider exposes commitment terms through an API — Azure PTU terms, Bedrock provisioned throughput, Vertex GSU contracts, OpenAI Order Forms all live in PDFs and negotiated documents. The amount, the expiry, the rollover treatment, the true-up rights: none of it is machine-readable anywhere. **The only way to know what a company committed to is to talk to that company.** You can't measure what you can't see, and you can't price what you can't measure — which is precisely why compute has no price today.*
>
> *Second, the first prints in any market are brokered by humans. A print is a real transaction between two parties, and no software has ever closed the first trade in a market that doesn't exist yet. Arbinet ran Amerex — a voice brokerage — before it ran an exchange. SF Compute brokered by hand before it built an order book. StubHub started with season-ticket holders, one at a time.*
>
> *Third, it's the signal, not the weakness. Airbnb's founders went door to door photographing apartments. Stripe manually installed its own product on customers' servers — the practice is named after them. Doing things that don't scale is how markets get started."*

**Then hand them the test, unprompted. This is the part that ends the objection:**

> **"Does the tenth deal close cheaper than the first?"**

*"If deal ten takes as long as deal one, we're a consultancy and we should be shut down or sold. If deal ten closes in half the time — because the connectors are written, the templates exist, the provider relationships are in place and the counterparty list has compounded — then every manual hour was an investment that made the next hour cheaper. We track hours-to-close and cost-to-onboard on every deal, and the trend line goes in every investor update. Hold us to it."*

**Instrument this from deal one — it cannot be backfilled.** Two fields per engagement: **hours-to-close** (first contact to countersigned) and **cost-to-onboard** (fully-loaded hours to get a counterparty from cold to transacting). They join the Monday metrics in §12. A services-shaped early-stage company has exactly one persuasive number available to it, and this is it.

**And name the two exit conditions, because "eventually it scales" is not an answer.** The manual phase ends when both are true, and both are measurable: **(1) the Register can ingest a commitment without a conversation** — enough contract shapes have been seen that parsing beats interviewing; **(2) repeat counterparties make a book cheaper than a phone call** — the same names trade often enough that routing them through a venue costs less than brokering them individually. Until both hold, going company by company is not a detour from the plan. It is the plan.

**One rule under all nine: never win an objection by being vague.** These buyers have been pitched by grey relays. Specificity — clause numbers, dates, named mechanisms — is free.

---

## 8. The provider relationship strategy

BD, not sales, run by the founder personally, and existential: the gap between economic SAM ($5.5–8.1B) and legally transferable SAM ($0.5–1.5B) is **~85% locked by contract, not economics**, and each point converted is worth **$40–76M of notional.** Nothing else in this plan moves that number.


**10 · "You're called Exchange of AI but you're selling me a measurement tool. Which is it?"** *You will hear this from the first CFO who reads the name before the demo. Answer it in one breath and do not sound caught out — the name is the ambition and the ambition is the reason to talk to you.* > *"Both, in that order. Today Exchange of AI measures what you've committed, what you'll consume and what you'll strand — that's the product you'd be buying, and it works whether or not anything else ever exists. The name says where it goes: once enough companies are measured, the price of compute becomes knowable, and then it becomes tradeable. We're not selling you an exchange and we won't pretend to operate one — there's a federal comment letter on the record under our own entity name saying exactly that. What you get from being early is that when the price exists, you'll already know your position in it, and everyone else will be starting from zero."*

**Why this answer works and a defensive one does not.** It converts the gap between the name and the product into the roadmap, which is what it actually is. It also does the compliance work in passing: *we won't pretend to operate one* is the sentence that keeps `03-legal-and-regulatory-playbook.md` §2's perimeter intact in a room, and it lands better as confidence than as a disclaimer.

### 8.1 The two arguments, in the order that gets a second meeting

**Lead with what they gain. Follow with what you are asking for.** The transferability argument is correct and it is the one this package has always led with — but it asks the provider to give something up, and an opening ask is how a BD conversation ends at one meeting. There is a second argument that asks them to gain something, and it is the one that opens the door.

**Argument one — the sales-cycle argument. This is the opener.**

> **"A public reference price shortens your enterprise sales cycle, because your customer's CFO can finally justify the commitment to their board."**

A CFO staring at a $50M capacity commitment has no benchmark against which to defend it internally. That absence is friction on the **provider's own enterprise sales cycle** — deals slow down or shrink because the buyer cannot defend the number. You do not have to make this argument in your own words: **Carmen Li, CEO of Silicon Data, made it inside CME Group's own press release** announcing the NYMEX listing —

> *"For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against."*

That is the argument for a reference price, published by an exchange, spoken by the nearest competitor's CEO. It reframes the index from a threat to the provider's pricing power into a tool for their own sales team. **Open with it.**

**Argument two — transferability. This is the ask, and it comes second.**

> **"Transferability is not a leak in your commitment product. It is the feature that makes customers willing to sign a bigger one. Whichever of you makes commitments transferable first will win the commitment demand."**

A revenue argument, not a plea — the only version of this conversation that has ever worked. The evidence is IPv4: the registries chose to **legitimise** transfers rather than fight them, and **registry policy liberality now determines where liquidity migrates.** RIPE (24-month hold, no needs test) absorbed **+6.8M addresses in 2025**; LACNIC, which bans leasing, had its steepest-ever outflow; AFRINIC, permitting no inter-RIR transfers, is isolated. The market itself is small and healthy — **752 transactions, ~$60.6M in 2024**, with ARIN charging a flat administrative fee rather than a percentage.

Two arguments held in reserve. **AWS already ran the experiment:** the RI Marketplace is a sanctioned secondary that did not cannibalise the primary, and the caps show they learned to control it, not that it failed. And **anti-fraud alignment:** a KYB'd, provenance-attested venue with continuous grade surveillance is the provider's ally against a relay market where **45.8% of audited services failed model-identity verification.** Vectoral is the natural third party in that conversation — partner, not competitor.

### 8.2 What to ask for, stage by stage

**Lead with revenue, never with legal.** Legal's job is to say no; revenue's job is to grow the commitment line, and revenue is the only function with a reason to say yes.

| Stage | The ask | Why it works |
|---|---|---|
| **0 · Nothing** | *"We measure commitment utilization across N enterprises. Would your commercial team like the anonymised stranding curve for your own instrument?"* | You arrive with a gift. No provider has this data about its own product from the buyer's side. Nobody refuses a briefing. |
| **1 · Free membership** | Claude Partner Network (free) · OpenAI Partner Network (Select) · Google Cloud Partner Advantage · Microsoft AI Cloud Partner Program → **Azure CSP indirect reseller** | A partner ID and an assigned human. Changes who takes the meeting. |
| **2 · Co-sell + evidence** | *"Commitments we've measured renew larger. Here are three."* | The flip. Instrument commitment-size-at-renewal for Register/Desk accounts vs. control **from customer one** — without it, stage 2 has no ammunition and it cannot be backfilled. |
| **3 · Consented reassignment pilot** | A written carve-out for one named customer moving commitment **between its own subsidiaries**, then between two named customers | The smallest possible precedent on the least threatening fact pattern. Intra-group first. |
| **4 · Index panel** | Methodology consultation and a named oversight seat | Costs them nothing, gives influence over a benchmark they cannot administer — **no provider can credibly publish the price of its own product** (IOSCO P7; the CFTC's own criticism of posted-rate indices). |
| **5 · "Let us clear your secondary market"** | Operate a sanctioned resale venue for their commitment instrument | Only after 2, 3 and 4 have landed. Asking this first ends the relationship. |

### 8.3 Order of approach

| # | Target | Titles | Ask | When |
|---|---|---|---|---|
| **1** | **Microsoft / Azure** | Partner development manager (Türkiye), then Azure commercial / deal desk | **CSP indirect-reseller status: $1,000 trailing-12-month CSP revenue**, MFA, security contact, MPA | **Week 4.** Cheapest legitimate resale licence anywhere. Reservations already exchange across region, term, deployment type and payment option, so the concept needs no selling. |
| **2** | **Neoclouds** — CoreWeave, Nebius, Lambda, Together, Crusoe | VP Revenue Operations, Head of Commercial, Head of Customer Success | Stage 0 briefing → stage 3 pilot | Months 2–9. **Most motivated party in the market:** 96% of CoreWeave's revenue is take-or-pay, so their customers' stranding *is* their renewal risk. Least bureaucratic. Start here for the first real consent conversation. |
| **3** | **Google Cloud** | Partner Advantage manager; Vertex commercial lead | Partner Advantage; GSU scope-change mechanics | Months 6–15. GCP Service Specific Terms §14 "Resold Customers" is a complete published framework — you are asking them to apply something they already wrote. |
| **4** | **AWS** | RI Marketplace / commercial; Bedrock product | Data briefing only | Months 6–15. They built this, then **banned third-party RI/Savings Plan transfers outright in June 2025.** Approach as measurement, never as transfer. |
| **5** | **OpenAI** | Partner Network (launched 14 Jun 2026), then the Guaranteed Capacity commercial owner | Stage 0 → stage 3 on **Guaranteed Capacity** | Months 9–18. **The best target instrument in the market:** up to 1B tokens/min, 1–3 year terms, **not model-locked, portable across model families and clouds** — the only commitment vehicle whose design does not obviously prevent transfer. If anything trades first, it is this. |
| **6** | **Anthropic** | Claude Partner Network; enterprise commercial | Stage 0 only, for a long time | Months 12–24. Most restrictive language, most recent enforcement (the Feb 2026 intermediation ban killed an entire cohort), full government-ID and biometric KYC since 8 Jul 2026. But the **BYOK carve-out is written down** — usage permitted where *"billed to the key owner under their agreement"* — and that is the architecture to point at. |

**Tripwires that end a relationship permanently:** asking for a resale licence in meeting one; proposing to hold keys or credits; anything resembling the services purged in March 2026; quoting a discount percentage on their product to their own commercial team.

### 8.4 The arc to expect

Ticket resale is the documented template, and it is non-linear.

**Hostile.** Ticketmaster sued in 2007, the Patriots in 2006, the Yankees revoked season tickets and sued in 2013. Here it is a C&D, or silently throttled accounts — **enforcement is self-help: instant, unappealable, and it hits your customers, not you.** Hold the structure: never hold credits, never transfer keys, never appear in the token payment chain. There is nothing to enforce against a read-only measurement product.

**Co-opt.** **MLB made StubHub its official reseller in 2007.** Here it is one provider granting a consented-reassignment pilot. Take terms that look small, intra-group first, and publish nothing without permission.

**Compete-and-capture.** TM+, Verified Fan, non-transferable tickets, dynamic pricing to take the resale premium at the primary. Here it is a provider launching its own capped venue — the AWS RI Marketplace playbook at **12% with a $50,000 lifetime seller cap that "can't be increased."** **Assume this is where the money goes, and be the layer they cannot build:** a provider cannot credibly administer the price of its own product, and that exclusion is the one asset they can never take. Read the caps to learn whether you are being offered a business or a feature.

There is a fourth move worth engineering: the **BOTS Act** pattern, where the primary issuer and the legitimate secondary **jointly criminalised the illegitimate secondary.** Offer providers a joint anti-grey-market posture — KYB, provenance attestation, refusal of cheap inventory, a shared abuse feed. It costs nothing, it is true, and it is the fastest route from hostile to co-opt.

### 8.5 The anchor-clause play — and it is a month-18 activity, not a month-3 one

**"Get anchor customers" is not a plan. This is the concrete version.** Get three to five enterprises to write a price-reference clause into a real procurement contract with a provider. The shape:

> *"Where the Committed Rate exceeds the applicable T&E Index reference for equivalent grade, region and data class by more than X% averaged over any calendar quarter, the parties shall meet to review pricing."*

**That single clause does four things at once.** It gives the buyer a renegotiation trigger they do not currently have. It gives the provider a defensible answer to *"how do I know this is a fair price."* It makes the index load-bearing inside a document **neither party can unilaterally change.** And it is exactly the mechanism by which Platts became unavoidable in oil without ever touching a barrel.

**Who signs first, and it is not the biggest logo you can reach.** The right first signer is the buyer with the most painful commitment relative to its size and **the least negotiating leverage** — a **mid-market enterprise that over-committed** has every incentive to import an external reference into its contract. A hyperscaler-scale buyer has its own price discovery and does not need you, and chasing that logo first costs a year. Tier B desk clients are the natural pool: they have already shown you the Order Form and already know the number.

**Sequencing, stated plainly rather than implied.** This play **cannot start before the index has prints.** X% is meaningless against a reference nobody has published, and proposing the clause early teaches a procurement team that the reference does not exist yet. **It is a month-18 activity** — after Layer 2 has cleared enough lots for `market_reference` to carry real venue prints (doc 05 §2.6), not before. Until then the honest precursor is the **spread report**: show the customer their committed rate against the best available reference, with the basis mix on the page, and let the clause be their idea at renewal.

---

## 9. Content and credibility strategy

Judge every item on **citations and meetings opened**, never on traffic. Everything published passes §7.3 first — one sentence of "lock in today's price" in a blog post is worth more to a future adversary than anything else on this list.

| # | Asset | When | Why |
|---|---|---|---|
| **1** | **The CFTC comment letter.** Docket **CFTC-2026-1850**, RIN 3038-AF77, 91 FR 54259. **Received-by deadline 20 Oct 2026 — target filing 13 Oct**, per `11-cftc-comment-letter.md`. A receipt deadline with a one-to-two-day margin is not a plan. | Draft W5 · counsel W6 · **file W7 (13 Oct)** · W8 buffer | The anchor: free, permanent, public, and it positions T&E as infrastructure rather than as a target. Answer only the cash-market, standardisation and index-construction questions where you have data. **Do not opine on perpetual futures** — no standing, and it reads as padding. Publish the PDF plus a plain-English companion the day it is filed; send it to every provider contact, every prospect, and YC. |
| **2** | **Index methodology, consultation draft v0.1** | Nov 2026 | A consultation draft invites comment; a v1 invites attack. **Do not publish v1 until two named anchor institutions will reference it.** An index nobody settles against is a blog. |
| **3** | **The AI Commitment Stranding Report** — quarterly, anonymised, aggregated | First edition Q1 2027, at **N ≥ 20 scans** | The byproduct that becomes the asset — OpenRouter's rankings dataset was the only thing in its category to survive commoditisation. Publish methodology and sample size, mark every estimate, and **never publish below N=20**: a benchmark on eight data points is exactly what you criticise the incumbents for. |
| **4** | **The teardown post** — what the credit-resale market actually is | Dec 2026 | The most linkable thing this company can write: seven providers' clause language side by side, the 45.8% substitution audit, the $3,333-for-$59 print. It answers objection 1 in public, permanently. |
| **5** | **Speaking** — FinOps Foundation events and the local chapter, Turkish CIO/CFO summits, procurement associations, any compute-derivatives roundtable | From Nov 2026 | **[VERIFY]** the FinOps Foundation event calendar and whether an Istanbul chapter exists; if not, found it. |
| **6** | **The public stranding calculator** | Q1 2027 | The interactive companion to #3. A lead generator, not a conversion path. |

---

## 10. The YC angle

**The framing.** Turkey is not the market, and an application presenting it as one reads as a founder who has not done the arithmetic — **Turkey's entire 2026 LLM API spend is ~$32–80M.** Say that number yourself, first, then say what Turkey actually is. **(1) A measurement lab with an unfair access advantage:** Layer 0 is won sitting next to someone while they find a PDF, and one founder gets ten of those meetings a week in Istanbul. **(2) A regulatory proving ground with a template:** EPİAŞ sequenced balancing (2006) → day-ahead (2009/2011) → intraday (2015) → gas spot (2018) → futures (2021) — physical spot first, derivatives six years later, never the reverse — and every Turkish institution you need already understands it, so you can test clearing mechanics in a jurisdiction you know before touching the CFTC perimeter. **(3) A cost structure that makes an eighteen-month unmonetised measurement phase survivable:** $15.3M of people cost over 48 months for a team reaching 86 heads is roughly what 30 US heads cost. The market you claim is global — **an $85B inference economy, $5.5–8.1B of stranded committed capacity, ~85% of it locked by contract rather than economics.**

**What to demo — a live scan on a real customer's real data.** Not a mock. Screen-share the four numbers and a real expiry calendar, then say *"here is what this customer's own answer looked like before we ran it"* and show the spreadsheet screenshot. Then ask the partner the wedge question about their own portfolio companies. **The demo is the silence, not the software.**

**Traction at application time** *(the model assumes YC funding lands M6, Feb 2027; **[VERIFY]** the batch calendar and deadline at ycombinator.com, and note the standard deal terms are **[UNVERIFIED]** — check before modelling dilution)*: **3 design partners live**, each with a written stranding number; **an aggregate stranding figure across partners**, one number, said out loud in the video; **the CFTC comment letter filed and public** — the application's actual differentiator, since almost no applicant in any batch has a regulatory filing on the permanent record; **2 paying customers or 5 LOIs**; and **one provider conversation on record**, even at stage 0.

**On Touchmark — name them yourself, unprompted.** They are YC S26 and the partners will know. *"Touchmark sells forward contracts on provider idle capacity and solved the legal problem at origination, which was the right call. They need two things they don't have: a settlement reference that isn't a third-party leaderboard, and independent delivery verification. We're the layer beneath them, and demand-side inventory is the one thing their secondary market structurally lacks."*

---

## 11. The 13-week GTM plan

Weeks run Monday to Sunday from **31 August 2026**. **F** = founder, **E** = founding engineer, **C-TR / C-US** = external counsel. Anything without a named owner does not happen.

| Wk | Dates | Actions | Owner | Success criterion |
|---|---|---|---|---|
| **1** | 31 Aug–6 Sep | **Write and sign the marketing-constraints policy (§7.3) — before a single outreach message leaves the building.** Build the Tier A list — **120 named accounts**, seeded from §5 waves 1–3 and extended on the same criteria (`14-yc-roadmap.md` W1, which governs the roadmap and is the source of the 120). Retain C-TR (payments/e-money perimeter) and C-US (CEA §2(c)(2)(D) + the letter). Read Docket CFTC-2026-1850 end to end; mark which of the 23 questions you can answer with data. **The week's outreach hook is a *measurement* hook, not a price-timing hook: "your Sonnet line item changes on 1 September — do you know what it does to your committed-spend burn-down?"** **Open the Desk in parallel: build the 30-name desk list — holders of near-term expiring commitments, plus companies actively buying capacity who would take a consented assignment — and send 15 desk emails.** It is a separate list from the Tier A 120 and the ask is different (§1): a print needs a phone and provider consent for one deal, not a product, which is why it starts in week 1 rather than after the Register ships (`14-yc-roadmap.md` §2 W1). | F | **Policy signed and dated before outreach begins**; 120 accounts with titles; counsel engaged; 10 conversations booked; **30-name desk list built and 15 desk emails sent** |
| **2** | 7–13 Sep | **10 wedge conversations.** NDA call with Stripe risk: *is an order book with resale of previously-purchased capacity inside your AUP?* Draft the scan intake pack. | F | 10 held; 3 scans agreed; a written answer or follow-up from Stripe |
| **3** | 14–20 Sep | 10 more conversations. **Marketing-constraints policy: first compliance read-back — every message sent in weeks 1–2 checked against the signed policy, and anything that drifted into price-timing rewritten and re-sent.** First two connectors shipped (Azure billing export + AWS CUR or GCP billing). | F / E | 20 cumulative; zero price-timing language in the sent corpus; 2 connectors on real data |
| **4** | 21–27 Sep | **Design partner #1 scan starts.** Register in the Microsoft AI Cloud Partner Program and open the **Azure CSP indirect-reseller** path. Two consultancy referral conversations. | F / E | Scan #1 day-0 complete; registration submitted |
| **5** | 28 Sep–4 Oct | Partners #2 and #3 scans start. **Draft the CFTC letter.** Build Order Form / PTU / GSU intake parsing. | F / E | 3 scans in flight; letter v1 to C-US |
| **6** | 5–11 Oct | **CME's H100/B200 Rental Index Futures are announced to list on NYMEX (5 Oct), pending regulatory review — publish a short factual note the same day, send it to every prospect. If the listing slips, the note runs anyway and says so; a slipped listing is itself the story.** Counsel review. 10 conversations, wave 2. | F | Note published; letter v2; 30 cumulative |
| **7** | 12–18 Oct | **FILE THE CFTC LETTER — target 13 October, matching `11-cftc-comment-letter.md`.** The docket deadline of 20 October is a **receipt** deadline, not a postmark, and filing on the 19th or 20th leaves a one-to-two-day margin on the single unrepeatable asset on this calendar. File a week early and treat week 8 as buffer. **Publish it plus the plain-English companion the same day.** Letter finalised with C-US no later than 12 Oct. Scan #1 readout **with the finance signatory in the room.** Request the first neocloud stage-0 briefing. **Close the first brokered trade — both sides signed, provider consent in writing, papers out and back.** | F | **Filed on the docket by 13 Oct**; published same day; Scan #1 delivered with a written stranding number; 1 provider meeting booked; **first print closed** |
| **8** | 19–25 Oct | **Buffer week for the filing, deadline week for the application.** If anything slipped in week 7 the filing still lands inside the 20 Oct receipt deadline. Otherwise: distribute the filed letter and companion to all prospects, provider contacts and YC; run the first round of responses. Scans #2 and #3 readouts. **Submit the YC application Friday 23 October** — drafted W5, revised W6, per `14-yc-roadmap.md` §0, which is the roadmap of record for this date. | F | Letter distributed to the full list; 3 stranding numbers in hand; **YC application submitted 23 Oct** |
| **9** | 26 Oct–1 Nov | Paid proposals to partners #1–3. 10 conversations, wave 3 — arrive with the DPA, sub-processor list and security questionnaire pre-built. | F | 1 contract signed or in redlines; 40 cumulative |
| **10** | 2–8 Nov | 3 consultancy referral agreements out. Second Desk opportunity worked to proposal — **the counterparty need not be a Register customer**; the desk list is its own pipeline (§1, week 1). Write index methodology v0.1. | F | 1 referral signed; 1 Desk proposal issued |
| **11** | 9–15 Nov | Scans #4–6 start. One MENA partner conversation. | F / E | 6 cumulative scans |
| **12** | 16–22 Nov | Publish methodology v0.1. Hold the provider stage-0 briefing. 10 conversations. **Post-application work only — the application went in 23 Oct (week 8).** | F | Methodology public; briefing held |
| **13** | 23–29 Nov | Quarter close. Rebuild the funnel model on **real** scan-to-paid data. Decide Q1 hiring and the seed narrative. **Ship the teardown post** — §9 dates this Dec 2026; the week grid governs, so late November. | F | **≥50 conversations · ≥6 scans delivered · ≥3 partners live · ≥2 paying customers or 5 LOIs · CFTC letter filed and public · 1 provider relationship open · ≥1 closed brokered trade** |

**Sequencing logic:** everything before week 7 is dated against the CFTC filing target of **13 October**, a week inside the 20 October receipt deadline, the only free, permanent, unrepeatable asset on the calendar. Everything after week 8 converts. **The founder does no engineering after week 3** — if that breaks, hire the second head early rather than pretend.

---

## 12. GTM metrics — reviewed every Monday

One page. Lines 1–4 are the whole business until month 9.

| # | Metric | Definition | Target |
|---|---|---|---|
| 1 | **Wedge conversations held** | A call where the question was asked and the blanks stayed blank | **10/week**, no exceptions |
| 2 | **Conversation → scan agreed** | Read-only access verbally agreed | ≥30% |
| 3 | **Days from agreement → day-0 access** | Credential friction; the true enterprise-readiness signal | ≤14 days; escalate above 21 |
| 4 | **Scans delivered** | Completed scan producing a **written** stranded-value number | 6 in 90 days · **6/mo by M12 · 17/mo by M24 · 30/mo by M36** |
| 5 | **Scan → paid conversion** | 90-day cohort | **≥20%** (model 24.5%; bear 13.5%) |
| 6 | **Finance signatory attended the readout** | Yes/no per scan | ≥80% — the strongest leading indicator of conversion |
| 7 | **Aggregate stranding found** | Sum of stranded value identified across all scans | Report weekly. It is the pitch, the content, and the index seed. |
| 8 | **Paying Register customers / SUM** | Logos on paid contracts; annualised AI spend observed | **11 / $44.8M at M12 · 44 / $210M at M24 · 107 / $604M at M36** |
| **8b** | **Prints closed** | **Brokered trades signed by both sides with provider consent on file** — the count, cumulative, and the count of *unrelated counterparty pairs* behind it. An LOI is not a print; an internal reallocation inside one customer is desk revenue but not an arm's-length print | **1 by week 7** (`14-yc-roadmap.md` §0 Fact 5) · **five prints from three unrelated pairs** is the threshold at which what is published stops being an assessment and becomes an index (`../diger/01-V3-the-flywheel.md` §2). Nothing on this dashboard matters more per unit |
| 9 | **Desk pipeline value** | Engagements in flight × documented recoverable value | ≥5× trailing-quarter desk revenue |
| 10 | **Provider relationship stage** | Highest stage reached per provider (0–5, §8.2) | ≥1 at stage 1 by M3; ≥1 at stage 3 by M18 |
| 10b | **Hours-to-close and cost-to-onboard, per deal** | First contact → countersigned; fully-loaded hours cold → transacting. Plot the trend, deal 1 → deal N | **Instrument from deal one; it cannot be backfilled.** This is the answer to "isn't this consulting?" (§7.4 objection 9) and it belongs in every investor update. |
| 11 | **Renewal delta, measured vs. control** | Commitment size at renewal, Register/Desk accounts vs. non-customers | Track from customer one. **This is the ammunition for provider stage 2 and it cannot be backfilled.** |
| 12 | **Prospects who could answer the wedge question** | Count per month | **Near zero. Above ~15% the wedge is closing** — a FinOps incumbent has shipped it, and the positioning needs rewriting that quarter. |
| **13** | **Two-sided coverage** | **% of RFQs receiving ≥2 independent quotes.** On the dashboard from the very first RFQ, not from Layer 2 GA | **The single metric that predicts whether the venue lives.** Not registrations, not members, not listings. Target ≥60% by the third month of RFQ activity, ≥80% by Layer 2 GA |

**The Arbinet warning attached to metric 13, because it is the one that gets misread as success.** Arbinet's member count grew **74% in a year while volume grew 6%** — members joined, discovered each other on the exchange, and then contracted **bilaterally off it.** **Rising membership against flat coverage is the specific early-warning signature of a venue being disintermediated by its own users**, and it looks exactly like traction on every other line of this dashboard. Treat it as an alarm. If coverage is flat while metric 8 climbs, the venue is functioning as an introduction service and the response is a design change, not more sales.

Two disciplines around the dashboard. **Report CAC loaded** — 20% of engineering carried into S&M moves Y3 CAC from $23.2k to **$26.1k** and payback from 8.0 to **9.0 months**; in a FinOps product, building connectors *is* customer acquisition, and you will be asked. And **runway** — unrestricted cash ÷ trailing-3-month net burn — never below 12 months outside a signed term sheet: the pre-seed bottoms at **$141k in M5**, one month before YC, and Layer 1 revenue from M7 is the bridge if YC does not land.

---

## What would make me rewrite this plan

1. **A FinOps incumbent ships AI commitment stranding as a first-class feature.** Metric 12 is the tripwire. Response: accelerate into Layers 1 and 3, do not try to out-feature them.
2. **The first thirty scans convert below 13.5%.** The model's weakest assumption, and the funnel is the plan. Below the bear case, Layer 0 is a lead magnet rather than a business and the company becomes services-first.
3. **A provider reaches stage 3 early.** The bull case. Reorder everything toward Layers 1 and 2, and raise sooner.
4. **The 2027–29 Rubin stranding is renegotiated rather than stranded.** Tier C sell side never forms, Layer 2 does not happen, and T&E is a $10M-ARR measurement and reclamation business — which is a real company, and precisely why the sequence is built this way.

*Consistent with `01-strategy-teardown.md`, `02-market-and-competition.md` §9 and `06-business-model-and-financials.md` §1 and §6 as of 26 August 2026. Estimates are marked. Turkish details that could not be verified are marked **[VERIFY]** with the method to confirm them.*
