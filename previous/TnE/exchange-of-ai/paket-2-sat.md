# Hafta 1 — sat ve desk paketi

**Hafta 1 · 31 Ağustos – 4 Eylül 2026** · Sahibi: **CF** · Maddeler: CF1 · CF2 · CF7 · CF8

Kaynak: `dit-strategy/` korpusu. Her şey birebir çıkarıldı — SQL, endpoint, scope, mail metni, counsel soruları, yasak kelime listesi. **Kaynak dökümanı açman gerekmiyor.**

**Uydurulmuş hiçbir şey yok.** Korpusun belirtmediği yerler `FLAG` ile işaretli — orada karar senin.

> **Sırayı bozma:** pazarlama-kısıtları politikası (**CF4**, hukuk paketinde) imzalanmadan **tek bir mail çıkmaz.** Yirmi dakikalık iş, ve ilk mailden sonra imzalanırsa hiçbir işe yaramaz.

Kim ne yapıyor: `atama.md`. Gün gün sıra: `week-1-checklist.md`.

---

**Sources:** `07-go-to-market.md`, `14-yc-roadmap.md` §5, `02-market-and-competition.md` §9, `17-distribution-and-audience.md`, plus `05-prd.md` §3, `09-operating-plan.md`, `06-business-model-and-financials.md`, `/root/dit/atama.md`, `/root/dit/week-1-checklist.md`.
**Week 1 window:** Mon 31 Aug – Fri 4 Sep 2026 (`14-yc-roadmap.md`). *Note: `07-go-to-market.md` §11 dates the same week 31 Aug–6 Sep. Minor discrepancy; the roadmap governs.*

**Blocking precondition on every item below:** the marketing-constraints policy (§7.3, reproduced in the shared section) must be **signed and dated by both founders before a single outreach message leaves the building** (`07-go-to-market.md` §11 W1; `14-yc-roadmap.md` §2 W1 item 4). The instruction is literally *"do not improve it."*

---

# CF1 — THE 120-NAME TARGET LIST

**Time budget:** 5 hours (`atama.md`). Built in one day in week 1 (`14-yc-roadmap.md` §5).
**What breaks if unowned:** *"Gönderilecek mail yok. Boru hattı yok. 8. haftada partner yok."* — No emails to send. No pipeline. No partner in week 8.

## 1.1 The exact qualification criteria

From `14-yc-roadmap.md` §5, Qualification table — verbatim:

| Qualify | Disqualify, out loud and fast |
|---|---|
| Holds an existing Azure / AWS / GCP commitment | No commitment of any kind **and** under $150k/yr on-demand — refer them to a gateway and leave |
| Has an AI line drawn against it, or a separate OpenAI / Anthropic Order Form | Fully self-hosted on owned hardware with no reserved cloud capacity |
| **The signer is not the consumer** — finance signed, engineering spends | They answer all four questions accurately in the room — congratulate them, write down how, treat them as an advisor or a hire |
| Can grant read-only billing access within 30 days | Individual developers and sub-$50k/yr teams — explicitly out |
| 250+ employees, or 50–500 FTE where inference is COGS | Procurement paralysis. Regulated-data blockers are usually solvable; procurement paralysis is not |

> Disqualifying loudly buys more credibility than any pitch, and it is the fastest way to protect six weeks.

The same three-part signal in `07-go-to-market.md` §3.1: **Qualifying signal — all three:** (1) an existing Azure/AWS/GCP commitment, (2) an AI line drawn against it or a separate OpenAI/Anthropic Order Form, (3) **the signer is not the consumer**.

**Hard disqualifier (§3.1):** *"Cannot grant read-only billing access within 30 days. Regulated-data blockers are usually solvable; procurement paralysis is not."*

**The actual ICP, in one sentence (§3.1):**
> **What they have in common — the actual ICP:** they signed a multi-year cloud EA in 2024–25 with an AI allocation bolted on in 2025–26, sized by someone extrapolating a pilot, and **nobody owns the expiry date.** Find the account where three people each assume a fourth is tracking it.

## 1.2 The four target job titles

`07-go-to-market.md` §3.1 — verbatim:

> **CTO / CIO** (sponsor) · **Finance Director / FP&A** (holds the commitment number) · **Head of Cloud / Platform** (holds consumption) · **Category Manager, cloud & software** (holds the contract). In Turkish org charts the practical entry is the **Bilgi Teknolojileri Direktörü** or the **Dijital Dönüşüm / Teknoloji GMY**.

Cross-reference, `17-distribution-and-audience.md` §2.1: Turkish entry titles for the CFO/procurement audience are **Finans Direktörü** and **Dijital Dönüşüm / Teknoloji GMY**.

## 1.3 The column structure

`14-yc-roadmap.md` §2 W1, CF item 1 — verbatim:

> Columns: company, the four target titles, warm path (and via whom), evidence of a commitment rather than pure on-demand spend, wave, status. **Warm paths get worked first, always.**

Six columns:
1. Company
2. The four target titles
3. Warm path (and via whom)
4. Evidence of a commitment rather than pure on-demand spend
5. Wave
6. Status

Also in `07-go-to-market.md` §4: *"Ten wedge conversations a week, tracked in one spreadsheet with the four blanks as columns."* — that is the **conversation tracker**, a separate sheet from the target list, whose columns are the four blank lines in §1.4 of CF2 below.

`07-go-to-market.md` §7.1 adds one working flag to the list: **flag every account with Azure Foundry or PTU exposure and work them first** (see CF7 §7.4).

## 1.4 Where the names come from — priority order

`14-yc-roadmap.md` §5, "Where the list comes from" — verbatim:

> 120 names, built in one day in week 1, in this order of priority:
>
> 1. **Warm paths first, always.** Every founder, CTO and finance lead either founder has met. Turkish tech is small; one introduction is worth thirty cold emails.
> 2. **Istanbul gaming and AI-natives** — Dream Games, Peak, Rollic, Spyke, Bigger Games and the wider cluster, plus the funded AI-natives from the Q1 2026 cohort. Fast decisions, USD revenue, inference genuinely COGS, no procurement committee. These grant a key the same week.
> 3. **E-commerce, marketplaces, travel, retail, holding tech arms** — Trendyol, Hepsiburada, Getir, Çiçeksepeti, Migros, Yemeksepeti, Turkish Airlines' technology arm, Pegasus, LC Waikiki, Boyner, and the central technology companies of Koç, Sabancı, Eczacıbaşı, Zorlu and Doğuş.
> 4. **Banking and telco** — Garanti BBVA, İşbank/Softtech, Akbank, Yapı Kredi, QNB, DenizBank/Intertech, Turkcell, Türk Telekom, Vodafone Türkiye. Opened week 3 **because** they are slow, capped at two hours a week, never counted toward the three.
>
> Sourcing: Startups.watch for the funded cohort, LinkedIn Sales Navigator for the four titles, and careers pages — a FinOps or platform-engineer posting is direct evidence that someone owns the cloud bill. **Size does not imply commitment;** verify, or ask the wedge question and let them tell you.

Additional sourcing mechanics, `07-go-to-market.md` §4:

> Sourcing: Sales Navigator on `CTO OR CIO OR "Bilgi Teknolojileri" OR FinOps OR Bulut` at Turkish firms >250 FTE; second-degree intros through the technopark and gaming networks; the founder's own university alumni network, which in Istanbul is a real channel. **Meeting-to-scan is the metric, not meeting count.**

Also named as sourcing pools in §4: **114 technoparks, 13,000+ startups, 1,700+ R&D centres** — *"a bank's or a retailer's R&D centre is a Tier A account with a technopark address and a far shorter path than the corporate front door."* Incubation offices named: **Teknopark İstanbul, ITU Çekirdek, ODTÜ Teknokent, Bilişim Vadisi**.

## 1.5 "Evidence of a commitment rather than pure on-demand spend" — the signals

The corpus never gives a single checklist for this column. It gives the rule, the named instruments, and the fallback. Assembled:

**The rule, stated twice:**
- `14-yc-roadmap.md` §5: *"**Size does not imply commitment;** verify, or ask the wedge question and let them tell you."*
- `07-go-to-market.md` §5 Wave 2: *"**[VERIFY]** which hold a named commitment rather than pure on-demand spend — ask their cloud partner, or ask the wedge question. Size does not imply commitment."*

**Named commitment instruments to look for** (`10-yc-application-and-pitch.md` §Body; `research/00-digest.md`; `05-prd.md` §2):

| Instrument | Forfeit mechanic named in the corpus |
|---|---|
| **Azure PTU** (Provisioned Throughput Units) / Azure Foundry | ~$2,400/mo minimum, **model-locked**, up to 70% savings |
| **AWS Bedrock Provisioned Throughput** | **Billed hourly regardless of usage**, model-locked |
| **Google Vertex GSUs** | **Cancel early and you still pay the full term** |
| **OCI Dedicated AI Clusters** | **744-hour minimum** |
| **OpenAI Guaranteed Capacity** | Up to 1B tokens/min, 1–3 yr, **NOT model-locked, portable across model families and clouds** |
| **Anthropic Priority Tier** | 99.5% uptime SLA, Claude-only |
| **Prepaid credits / enterprise minimums / Order Form spend minimums** | Console-only balances and expiry (Anthropic); Order-Form-only terms (OpenAI) |
| **AWS RIs / Savings Plans, Google CUDs** | `02-market-and-competition.md` §9: of large enterprises, **45% use AWS RIs, 48% use Google CUDs** |

**Observable third-party signals the corpus names:**
- **A FinOps or platform-engineer job posting on the careers page** — *"direct evidence that someone owns the cloud bill"* (`14-yc-roadmap.md` §5).
- **Startups.watch** entry in the funded Q1 2026 cohort (funded AI-natives hold credits and commitments).
- **Their cloud partner / reseller** — ask them directly (`07-go-to-market.md` §5 Wave 2). Turkish Microsoft/AWS/Google partners *"already hold the commitment relationship with your exact Tier A list"* (§4).
- **Azure Foundry or PTU exposure** — flag it as its own column value; those accounts get worked first (§7.1).
- **US revenue / inference as COGS** — Turkish B2B SaaS with US revenue is *"most likely to hold both a hyperscaler commitment and an OpenAI or Anthropic Order Form"* (§5 Wave 1).

**Fallback when nothing is observable:** ask the wedge question and let them tell you. The corpus treats the wedge question as itself the qualification instrument.

> **⚑ Corpus gap.** There is no lookup source, database or public filing named that reveals a specific company's commitment. Everything above is inference plus asking. Treat the column as `confirmed / inferred / unknown` and expect most week-1 rows to be `unknown`.

## 1.6 The wave sequence — copied in full from `07-go-to-market.md` §5

> ## 5. The first twenty customers
>
> Named by category and, where public record allows, by name. **Every name is a target, not a relationship.** The ordering principle is *shortest path to a written stranding number you are allowed to talk about*, and each wave is chosen to make the next easier.
>
> **Wave 1 · Istanbul AI-natives and gaming · weeks 1–4 · 5 scans, 3 live.** Fast decisions, USD revenue, inference genuinely COGS, no procurement committee. **Gaming studios** — Dream Games, Peak, Rollic, Spyke, Bigger Games and the wider Istanbul cluster: heavy cloud spend, sophisticated finance functions, growing LLM bills. **Funded Turkish AI-natives** from the Q1 2026 cohort. **Turkish B2B SaaS with US revenue** — most likely to hold both a hyperscaler commitment and an OpenAI or Anthropic Order Form. *Why first:* they grant a read-only key the same week, and three completed scans are the YC application's core asset.
>
> **Wave 2 · E-commerce, marketplaces, travel, retail · weeks 3–8 · 6 scans.** The largest verifiable AI workloads in Turkey — search relevance, recommendations, support automation, catalogue enrichment, fraud. **E-commerce:** Trendyol, Hepsiburada, Getir, Çiçeksepeti, Dolap, n11, Migros online, Yemeksepeti. **Travel:** Turkish Airlines and its technology arm, Pegasus, ETS Tur / Enuygun. **Retail and holding tech arms:** LC Waikiki, Boyner, BİM, Koçtaş, and the central technology companies of Koç, Sabancı, Eczacıbaşı, Zorlu and Doğuş. *Why second:* the largest commitments outside banking and the first real chance of a Tier B account. **[VERIFY]** which hold a named commitment rather than pure on-demand spend — ask their cloud partner, or ask the wedge question. Size does not imply commitment.
>
> **Wave 3 · Banking and telco · weeks 6–14 · 5 scans.** Deepest pockets, longest cycles — start early *because* they are slow. **Banks and bank tech:** Garanti BBVA, İşbank and Softtech, Akbank, Yapı Kredi, QNB Türkiye, DenizBank and Intertech, VakıfBank, Ziraat Teknoloji. **Telcos:** Turkcell (including its data-centre and cloud business), Türk Telekom, Vodafone Türkiye. *The caution:* Turkish banking supervision constrains outsourcing and data location — a barrier and an opening, because **a read-only, non-custodial measurement product is exactly the shape that survives a bank's third-party risk review**, where a trading venue would not. **[VERIFY]** current BDDK information-systems outsourcing and cloud requirements with C-TR *before* the first bank meeting, and ask each bank's third-party risk team what a read-only billing-metadata integration requires; arriving with that answer beats any demo. Flag telcos as dual-purpose — they hold their own capacity and may qualify as Layer 2 sell side.
>
> **Wave 4 · MENA / Gulf · weeks 10–20 · 3 scans.** Larger commitments than anywhere in Turkey. **UAE:** G42 / Core42 and its enterprise customers, e&, Emirates NBD, ADNOC's digital arm, Careem, Talabat. **Saudi:** Aramco Digital, stc and Center3, Elm, SDAIA-adjacent programmes, Foodics, Tamara. **Qatar/Kuwait/Bahrain:** Ooredoo and the regional banking groups. *The honest constraint:* Gulf enterprise sales need local presence, a sponsor and patience, and a two-person Istanbul company will not run this remotely. **Do not open the Gulf directly — open it through one partner:** a regional cloud reseller, a Big-4 Gulf cost practice, or a Turkish customer's own Gulf subsidiary. **[VERIFY]** entity requirements, procurement norms and data-residency expectations per country with C-TR and a regional advisor first.
>
> **Wave 5 · US via YC · months 5–12 · 6 scans, first US paying logo.** **The batch itself** — every batch company holds startup credits with a hard 12-month expiry (AWS Activate up to **$500k via YC**, Google Cloud up to **$350k over two years**, Azure Founders Hub $100k investor-backed, plus undisclosed OpenAI and Anthropic allocations). Cheapest scan population, fastest feedback — and **not the revenue segment**, since most cannot pay $3,500/mo; say so in the plan. **YC alumni Series B/C AI-natives where inference is COGS** are the US revenue segment: $200k–$2M/yr, a Head of Platform who owns the number, a first Finance Ops hire who has just found the commitment. Then US mid-market through the alumni network, never cold. *Why last:* US enterprise CAC is a multiple of Turkish CAC for the same ACV, and YC's value here is standing a Turkish founder cannot otherwise buy.
>
> **Sequence in one line — and read these as *outreach* waves, not delivered scans:** 5 Istanbul (wks 1–4) → 6 commerce/travel/retail (wks 3–8) → 5 banking/telco (wks 6–14) → 3 Gulf via one partner (wks 10–20) → 6 US via YC (months 5–12). **The delivery schedule is §11 and it governs — 3 scans delivered by week 8, 6 by week 13.** A wave opening in week 3 is not a readout in week 3. **These 25 named scans land roughly 6 paying customers at the model's 24.5% scan-to-paid** (`06-business-model-and-financials.md` §4). **Twenty customers needs ~82 scans** — so this list is the sourcing plan for the first six, not for the first twenty, and the remaining ~57 scans come from repeating the same five waves at the 6-per-month run rate §12 metric 4 targets by M12. **Read any claim that 25 scans produce 20 customers as an 80% conversion rate, which nothing in this market supports.**

**Week-1 wave summary table:**

| Wave | Segment | Outreach weeks | Scans |
|---|---|---|---|
| 1 | Istanbul AI-natives and gaming | **1–4** | 5 scans, 3 live |
| 2 | E-commerce, marketplaces, travel, retail | **3–8** | 6 |
| 3 | Banking and telco | **6–14** | 5 |
| 4 | MENA / Gulf (via one partner only) | **10–20** | 3 |
| 5 | US via YC | **months 5–12** | 6, first US paying logo |

**Which waves you build the 120 from:** waves **1–3** only. *"seeded from `07-go-to-market.md` §5 waves 1–3 (which names ~25) and extended to 120 on the same criteria"* (`14-yc-roadmap.md` §2 W1). The list then **grows ~40 names a week from week 2**, which is why week 7 re-touches ~200 contacts rather than 120.

**Note on the banking wave in week 1:** it belongs on the list now, but per `14-yc-roadmap.md` §5 it is *"Opened week 3 **because** they are slow, capped at two hours a week, never counted toward the three."* Do not email banks in week 1.

## 1.7 The three-tier ICP (`07-go-to-market.md` §3)

Doc 07's lettering is by **layer**. `02-market-and-competition.md` §9 A/B/C are Layer 0 **sub-segments** — different thing, same letters. The corpus warns explicitly: *"Never read a doc 02 'Tier C' as a doc 07 'Tier C'."*

**Tier A — Layer 0 design partners, months 0–9. This is who you sell to this quarter and the only tier CF1/CF2 touch.**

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

**Tier B — Layer 1 desk clients, months 6–18.** *"Same companies, larger commitments, often a different signatory in the same building."*

| Attribute | Definition |
|---|---|
| **Profile** | The **76% of large enterprises spending >$5M/mo on public cloud**; commitments **$5M+**; AI-attributable $1M–$50M/yr |
| **Why more pain** | Bigger commitments were sized on steeper forecasts, are more often model-locked (Azure PTU, Bedrock Provisioned Throughput), and unwind worse: Vertex GSUs charge the full term on early cancellation, OCI has a 744-hour floor, Azure reservation cancellations refund to the original payment instrument, not as Azure credit, but are capped at **$50,000 per rolling 12 months across *all* reservations on the billing profile or enrolment** — a shared ceiling, not a per-reservation one |
| **Titles** | **VP Procurement / Category Manager** (owns renegotiation) · **CFO / FP&A** (owns the write-off) · **Head of Platform** (owns internal reallocation) |
| **Trigger events — this *is* the pipeline** | Renewal 90–120 days out · quarter-end true-up · a deprecation orphaning a model-locked reservation (**OpenAI gives preview models as little as two weeks' notice**) · M&A duplicating commitments · from 2027, Rubin-driven repricing |
| **Price / deal shape** | **15% of documented value recovered** (band 10–20%). $8M commitment · 25% stranding · half recovered = **$150k from one account** |

> **Operating rule: never sell Desk cold.** The 15% is collectable because Register published the counterfactual first. Cold reclamation makes you a cost consultancy arguing about attribution — worse business, worse conversation.

*(See CF7 §7.5 — this rule is about the **fee**, not about desk **outreach**, which starts in week 1.)*

**Tier C — Layer 2 participants, months 12–30.** Two customers, opposite motivations, different scripts.

| | **Sell side — structurally long** | **Buy side — structurally short** |
|---|---|---|
| **Who** | CoreWeave's *customers*, not CoreWeave. Enterprises holding take-or-pay they will not consume. From 2027, Hopper-commitment holders whose dollar obligation survives the economics. Anyone with an orphaned model-locked reservation. | Spiky-demand AI natives, agencies with client-funded bursts, under-committed enterprises, and the emerging-market buy side — Turkey, MENA, India, SEA |
| **Motivation** | **"Recover something from a total loss."** Not "get a better price." Worth $0 at expiry; anything above zero is pure recovery. The easiest sale in this document. | Price *and* paper. Affordability gap **4–8× Turkey, 10–20× India/Nigeria** *(estimate)* — but they also cannot buy from a relay: no DPA, no provenance, no recourse. |
| **Titles** | Head of Infrastructure, CFO, Category Manager | Head of AI Platform, Head of Infrastructure; in emerging markets, **the founder directly** |
| **Fees** | 3% take · **$4,000/yr membership + KYB** | 6% take · **$2,400/yr membership** |

**Segment cross-reference, `02-market-and-competition.md` §9** (Layer 0 sub-segments — *"B is the revenue segment, C the learning segment"*):

| Layer | Segment | Profile | AI spend | Titles |
|---|---|---|---|---|
| **0** | **A · AI-native scale-ups** | 50–500 FTE, Series B/C, inference is COGS | $200k–2M/yr | Head of Platform / Infrastructure, VP Engineering, first Finance Ops hire |
| **0** | **B · Committed enterprises** | The **76% of large enterprises spending >$5M/mo on public cloud**; 45% use AWS RIs, 48% Google CUDs | $1M–50M/yr AI-attributable | **FinOps Lead / Director of Cloud Economics**, Head of Cloud CoE, CTO office, Category Manager for cloud & software |
| **0** | **C · Turkey / MENA beachhead** | Firms with existing Azure/AWS/GCP commitments — **24.1% of 250+ employee Turkish firms use AI** | $100k–5M/yr *(estimate)* | CTO, CIO, Finance Director |

## 1.8 If CF cannot do all eight week-1 items

From `atama.md`, the explicit one-person cut, verbatim in translation:

> **CF1 120 → 40 names.** Wave 1 and warm paths. The rest in W2.

The two that can **never** be cut, even solo: **counsel (CF3/CF6) and the desk (CF7)** — *"Both are pinned to a fixed date in the calendar, and neither can be accelerated later."*

---

# CF2 — THE 40 EMAILS

**Time budget:** 1 hour to send (`atama.md`); 1.5 hours the day before to draft and personalise (`week-1-checklist.md` item 12).
**What breaks if unowned:** *"Fact 1 (three design partners) dies. You cannot build a single conversation chain in eight weeks."*
**Sent means sent, not drafted** (`14-yc-roadmap.md` §2 W1 item 2).
**Drafting instruction (`week-1-checklist.md` item 12):** *"Konu satırını kendi ağzınla yaz, gövdeyi bozma."* — Write the subject line in your own voice; do not break the body.

## 2.1 THE EMAIL — verbatim from `14-yc-roadmap.md` §5

Format rules, verbatim: *"Personal address. No logo, no signature block, no attachment, no link. Subject lines tested in blocks of forty."*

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

**Turkish version, for the enterprise wave** — verbatim:

```
Konu: [Şirket]'in bu yıl sona eren AI taahhüdü ne kadar?

[İsim] merhaba — ben [CF], T&E'in kurucu ortağıyım. Taahhüt edilmiş AI
harcamasını ölçüyoruz.

Tek soru: [Şirket] ne kadar AI taahhüdü taşıyor, ne zaman doluyor, ve bugün bunun
ne kadarını kullanamadan kaybedeceğinizi söyleyebilir misiniz?

Bunu neredeyse kimse cevaplayamıyor. Sebebi de bilgi eksikliği değil: hiçbir
sağlayıcı, kullanılmayan taahhüdün devredilip devredilmediğini açıklamıyor.
Faturada harcama olarak görünüyor, israf olarak asla.

Teklif: 30 gün boyunca AI faturanıza salt-okunur erişim, karşılığında yazılı dört
rakam — toplam taahhüt ve bitiş tarihleri, taahhüde karşı öngörülen tüketim,
kaybedilecek tutar ve hangi tarihte sıfırlanacağı, ve sağlayıcılar arasında
normalize edilmiş gerçek birim fiyatınız.

Ücretsiz. Salt-okunur, sınırlı yetkili, tek tıkla iptal edilebilir. Hiçbir
yükümlülük yok. İsterseniz karşılıklı gizlilik sözleşmesiyle.

Bu hafta 20 dakika?
```

> **⚑ Note:** the Turkish variant has **no sign-off line** in the source. The English closes `— [CF]`; the Turkish stops at the question. Add `— [CF]` for symmetry, or leave it — the corpus does not say.

**Follow-up — exactly three touches, verbatim:**

> **Follow-up:** exactly three touches — day 3 (*"worth 20 minutes?"*), day 8 (the CFTC letter once it exists, or one concrete fact), day 15 (*"closing the loop — should I come back in Q1?"*). Then stop and log it. A fourth chase costs the relationship and the hour.

*(In week 1 the CFTC letter does not exist — it is filed week 7. For the day-8 touch in weeks 1–2, use one concrete fact from the four in §2.2 below.)*

**The counting rule, verbatim:**

> **The counting rule, enforced every Friday:** a partner counts only when **data is flowing.** Not replied, not enthusiastic, not NDA signed. Anything else is a conversation.

## 2.2 The week-1 outreach hook

`07-go-to-market.md` §11, Week 1 — verbatim:

> **The week's outreach hook is a *measurement* hook, not a price-timing hook: "your Sonnet line item changes on 1 September — do you know what it does to your committed-spend burn-down?"**

## 2.3 THE EXACT ASK — and what it is NOT

`14-yc-roadmap.md` §5 — verbatim:

> ### The exact ask — and what it is not
>
> It is **not** "buy our product," "try our beta," or "can I get 15 minutes to show you something." It is:
>
> > **Let us read your AI bill for free and tell you what you are going to strand.**
>
> Read-only. Thirty days. One written report. No obligation, no exclusivity, mutual NDA on request, revocable in one click. **The ask is a credential, not a budget** — which is why it can be made in week 1 with nothing built, and why it clears procurement where a purchase order would take three months.

Same rule, said differently in `07-go-to-market.md` §2.3: *"**The ask is a read-only key, not a budget.**"*

And the only promise CF is permitted to make (`14-yc-roadmap.md` §1, "CF must never"):

> The only promise is: four numbers, in writing, in thirty days, free, read-only, revocable in one click.

## 2.4 THE DISCOVERY SCRIPT — `07-go-to-market.md` §2

**The opening question, used in every conversation, in every tier, in every geography — verbatim:**

> **"How much AI commitment do you hold, when does it expire, and can you tell me today how much of it you'll strand?"**

> Nobody can answer. **The silence is the demo.** You are not selling a dashboard; you are producing, in real time, the experience of a senior person discovering they cannot answer a question about their own budget in front of a colleague.
>
> Ask it in the first ninety seconds, before any context-setting, then stop talking. The most common failure mode for a technical founder is filling the pause. The pause is the product. In a room, write four blank lines on the whiteboard *before* asking:

```
  1. Committed AI spend, all providers                  $ ______
  2. Expiry date of the nearest tranche                   ______
  3. Projected consumption against it                  $ ______
  4. Projected stranded value, and the date it dies    $ ______ / ______
```

> Then: *"I'll fill these in for you in thirty days, free, read-only. If any of them surprise you, we should talk. If none do, I'll leave and you'll have a report worth having."*

**§2.1 — Expected answers and follow-ups, verbatim:**

| They say | It means | Follow-up | Lands |
|---|---|---|---|
| "About $X/month on OpenAI/Azure." | They quoted *spend*, not *commitment*. The most common answer. | *"That's consumption. I'm asking what you owe regardless of use. Is there a minimum in the Order Form? A PTU reservation? Provisioned Throughput? A GSU?"* | The room goes quiet ~70% of the time. |
| "Finance has that." | The signer and the consumer are different people — the structural fact of this market. | *"That's the problem I want to show you. Fifteen minutes with them? I don't need your rate, just the commitment amount and the term end date."* | Multi-threading on call one, free. |
| "It's in a spreadsheet." | The honest answer. | *"When was it last updated, and does it have expiry dates? Send me a screenshot with the numbers redacted."* | That screenshot is the best sales asset you will own. |
| "Roughly 20% goes unused." | Confident, rare — test it. | *"Against which commitment, over what period, and how do you know? Bedrock Provisioned Throughput bills hourly whether you call it or not."* | Usually a feeling. If it holds, your best design partner. |

**§2.2 — The four facts to cite. Use exactly four.**

| Fact | Say it like this | Discipline |
|---|---|---|
| **Flexera 2026: 29% of IaaS/PaaS spend wasted**, first uptick in five years, AI-attributed | *"Cloud waste fell for five years. It went up this year, and the survey names AI workloads — and that survey measures idle and oversized resources, not forfeited prepaid commitment. Nobody measures the commitment side at all. That is the part we do."* | Credibility opener. An industry number about *their* problem, not a claim about your product. **Always say the second sentence.** Flexera measures provisioning waste, not commitment forfeiture; using the 29% as if it were the forfeiture number is the one thing a FinOps buyer will catch, and catching it costs you the room. |
| **Finout: no AI vendor discloses rollover or forfeiture; utilization visibility is broken across every provider** | *"Nobody publishes rollover terms. Not one vendor. You cannot look this up."* | The most exploitable fact in the research. Deliver it as **absolution** — the reason they can't answer is not incompetence. |
| **Cast.AI: enterprise GPU cluster utilization as low as 5%** | *"There are measured clusters running at 5%."* | **Say "as low as."** It is a floor from a biased sample, not a fleet average. Quoting it as an average loses any serious infrastructure person. |
| **CoreWeave: 96% of revenue take-or-pay, +25% list in July 2026, "effectively sold out"** | *"Supply isn't stranded — they're sold out and raising prices. The waste is all downstream, at people who signed take-or-pay."* | Reframes them from buyer-of-a-cost-tool to holder-of-an-inventory-position. |

> Optional fifth, only for a CFO pushing on *why now*: the CFTC opened a compute-derivatives rulemaking on 19 August 2026 stating that *"price formation primarily occurs in opaque bilateral transactions."* Timing evidence, never a product claim.

**§2.3 — The close, and the disqualifiers, verbatim:**

> **The close never changes and it is free:** thirty days of read-only access, one written report with the four numbers, no obligation, no exclusivity, mutual NDA if they want one. **The ask is a read-only key, not a budget.**
>
> Disqualify fast and out loud — it buys more credibility than any pitch. **No commitment of any kind and under $150k/yr on-demand:** nothing to measure; refer them to a gateway and leave. **Fully self-hosted on owned hardware with no reserved cloud capacity:** wrong product today, revisit at Layer 2. **They answer all four numbers accurately in the room:** congratulate them, write down how, and treat that person as an advisor or a hire, not a customer. **Individual developers and sub-$50k/yr teams:** explicitly out — no commitment, no budget line, and consumer-adjacent sales drift toward a regulatory perimeter B2B compute credits sit outside.

## 2.5 The three-sentence pitch (`07-go-to-market.md` §7.1)

> **T&E builds the price of compute.**
>
> Every enterprise now signs take-or-pay contracts for AI capacity it cannot forecast; 29% of cloud spend is wasted, and **no vendor — not one — will tell you whether unused capacity rolls over or is forfeited.** We read what you have actually committed, we broker what you are about to strand, and **every one of those trades is a real transaction print.**
>
> The regulator has already named the gap: *"compute markets are fragmented and price formation primarily occurs in opaque bilateral transactions."* Whoever anchors the reference price in real transactions owns the settlement layer of the market.

> **Sentence one is the company; sentences two and three are the method.** If someone asks what the products are called, then — and only then — say Register, Desk and Index, and say what each is *for* rather than reciting a ladder. **Never open with a four-product enumeration.**
>
> **Never say "an ad exchange, but for AI tokens."** … Have the answer ready: *"That was the wrong analogy and we retired it. Here is what we found when we read the terms."*

## 2.6 What you give, what you get

`14-yc-roadmap.md` §5 — verbatim:

> **Give:** the four numbers in writing with method and confidence bands · a dated expiry calendar, one row per tranche · effective realised price normalised across providers · three named recovery routes, no fee attached · a 60-minute readout · least-privilege scoped credentials with an audit log and one-click revoke · a DPA and named sub-processor list.
>
> **Get:** credentials · the Order Form (rates may be redacted, the amount and end date may not) · **the finance signatory in the readout** · written permission to use the numbers anonymously in aggregate · and from the two best partners, a reference call for YC.

## 2.7 The conversion path

`14-yc-roadmap.md` §5 — verbatim:

| Day | Step | Test to pass |
|---|---|---|
| 0 | Email sent | — |
| 3–8 | 20-minute call. Wedge question in the first 90 seconds, then silence. | They cannot answer at least two of the four |
| 8–12 | NDA + credential handover | Credentials, not a meeting about credentials |
| +72h | First number computed internally | Time-to-first-number under 72 hours |
| +30d | Report delivered in a readout | **Finance signatory in the room** |
| +30–45d | Register Business, $3,500/mo — or an honest no | A partner who says no but takes a reference call is still a win |

## 2.8 The reply-rate metric and the failure signal

`14-yc-roadmap.md` §2, Week 1 — verbatim:

> **Metric:** 40 emails sent, ≥6 replies, ≥3 calls booked for week 2. **Desk: 15 emails sent, ≥1 stranded commitment identified with a named expiry date.**
>
> **Failure signal:** **fewer than two replies from forty emails** — a copy signal, not a market signal. Rewrite the subject line and the ask before sending the next forty; never send the same email to a fresh list. Second: **no US firm will commit to an early-October turnaround.** Solve it this week or the week-7 filing is already at risk.

**Read it as: 6 replies = target; 2 replies = the floor. Below 2, stop and rewrite.** This is why subject lines are tested in blocks of forty (§5) — the failure signal is calibrated to the block size.

**Volume schedule after week 1** (`14-yc-roadmap.md` §8): W2 +40 (80 cumulative) · W3 +40 (120) · W4 +40 (160) · W5 +40 (200) · W7 re-touch all ~200.

---

# CF7 — OPENING THE DESK

**Time budget:** 3 hours (`atama.md`).
**What breaks if unowned:** *"**Fact 5 (one closed trade) dies.** Eight weeks is already marginal for a print; every week of delay comes off the end."*
**Priority:** in the one-person cut, CF7 is **item 2 of 4** that survives — ahead of the repo and the connectors.

## 7.1 How the 30-name desk list differs from the 120

`14-yc-roadmap.md` §2 W1, item 7 — verbatim, this is the whole brief:

> 7. **Open the desk. This week, in parallel with everything above, and before any product exists.** Fact 5 in §0 is one closed brokered trade, and **a print does not require software** — it requires a holder of a stranded commitment, a counterparty who needs the capacity, and the provider's written consent for that one deal. Build a **second list of 30 names** alongside the 120: companies with a *near-term expiring* commitment (the shorter the fuse, the more motivated the seller) and companies actively buying capacity who would take a discounted assignment. They overlap with the design-partner list but are not the same list — **a company that will never buy a subscription is still a perfectly good first counterparty.** Send **15 desk emails** this week. The ask is different from the Register ask and must not be blended with it: *"you have capacity you're going to lose; we think we can find someone who needs it and get your provider to sign off on the transfer. No recovery, no fee."*

`07-go-to-market.md` §11 W1 — the same instruction:

> **Open the Desk in parallel: build the 30-name desk list — holders of near-term expiring commitments, plus companies actively buying capacity who would take a consented assignment — and send 15 desk emails.** It is a separate list from the Tier A 120 and the ask is different (§1): a print needs a phone and provider consent for one deal, not a product, which is why it starts in week 1 rather than after the Register ships.

**The differences, itemised:**

| | The 120 (CF1) | The 30 (CF7) |
|---|---|---|
| **Buying** | A subscription (Register Business, $3,500/mo) | Nothing — a brokered transaction |
| **Qualifier** | Holds a commitment, signer ≠ consumer, can grant read-only access in 30 days | **Near-term expiring** commitment (*"the shorter the fuse, the more motivated the seller"*), **or** actively buying capacity and would take a consented/discounted assignment |
| **Two sides?** | One side only (the holder) | **Two sides** — sellers *and* buyers on the same list |
| **Ask** | A read-only key for 30 days | Find them a counterparty and get provider sign-off |
| **Relationship to the other list** | — | *"They overlap with the design-partner list but are not the same list"* |
| **Must they buy a subscription?** | Yes, eventually | **No.** *"A company that will never buy a subscription is still a perfectly good first counterparty."* |
| **Volume in W1** | 40 emails | 15 emails |
| **W1 success test** | ≥6 replies, ≥3 calls | **≥1 stranded commitment identified with a named expiry date** |

**Column addition for the desk list**, from `week-1-checklist.md` item 7: *"30 satır, her birinde tahmini bitiş tarihi"* — 30 rows, each with an **estimated expiry date**. Work the list from the nearest expiry outward: item 16 says send the 15 emails *"starting with the ones whose terms expire soonest."*

> **⚑ Discrepancy to be aware of:** `14-yc-roadmap.md` says buyers *"would take a **discounted** assignment"*; `07-go-to-market.md` §11 says *"would take a **consented** assignment."* Use "consented" in any customer-facing language — "discounted" collides with §8.1 of `17-distribution-and-audience.md`, which bans "discount" in all public copy.

## 7.2 What a brokered trade actually requires — the three things

`14-yc-roadmap.md` §0, Fact 5 preamble — verbatim:

> **a print does not require software.** It requires a phone, a stranded commitment, a counterparty who needs capacity, and the provider's written consent for that one deal — a commercial conversation, not a policy change.

`14-yc-roadmap.md` §2 W1 states the same three:

> it requires **a holder of a stranded commitment**, **a counterparty who needs the capacity**, and **the provider's written consent for that one deal**.

**The three things:**
1. **A holder of a stranded commitment**
2. **A counterparty who needs the capacity**
3. **The provider's written consent for that one deal** — written, per transaction, from someone with authority. `03-legal-and-regulatory-playbook.md`: *"**Provider-consented reassignment is consented**, in writing, from someone with authority, per transaction; no verbal comfort."*

**What counts as a closed print** (`14-yc-roadmap.md` §0, Fact 5) — verbatim:

> **One closed brokered trade. Any size. The first print.** Two counterparties, a price both sides agreed, the provider's written consent for that transaction, and documentation good enough to enter the index as a concluded arm's-length transaction.
>
> **How it is falsified:** Both sides signed, or it did not happen. An LOI is not a trade. A verbal agreement is not a trade. An internal reallocation inside one customer's own business units is real Desk revenue but is **not** an arm's-length print and does not count against this fact.

And `07-go-to-market.md` §12 metric 8b: *"An LOI is not a print; an internal reallocation inside one customer is desk revenue but not an arm's-length print."*

**Take the smallest deal that closes** (`14-yc-roadmap.md` §0 and §2 W1 item 8): *"Size is irrelevant to Fact 5; existence is the whole point"* — *"a $40k reassignment that both sides sign is worth more than a $2M deal still in legal on 23 October."*

**The desk timeline with no slack** (`14-yc-roadmap.md` §3): **desk emails W1 → both sides named W4 → provider consent W4–W6 → closed W7.** *"Eight weeks is barely enough for a first brokered deal, which is precisely why it starts in week 1 against nothing… every week of delay in starting is a week subtracted from the end."*

## 7.3 The six Layer 1 plays

Named as a set in `09-operating-plan.md` and `06-business-model-and-financials.md`: **internal reallocation, Azure reservation exchange, Vertex GSU scope change, OpenAI Guaranteed Capacity re-pointing, renegotiation support, provider-consented reassignment.**

Full descriptions and cycle times, `05-prd.md` §3 — verbatim:

| Play | Mechanism | Typical cycle | Notes |
|---|---|---|---|
| **Internal reallocation** | Move surplus commitment across the customer's own BUs, subsidiaries, workloads. | **2–4 weeks** | Zero legal risk. Only possible because Layer 0 made the surplus visible. Start here every time. |
| **Azure reservation exchange** | Exchange region / term / deployment type / payment option on a PTU reservation. | **4–8 weeks** | Two constraints. (1) Azure reservation cancellations are refunded **to the original payment instrument** — back to the credit card for card purchases, and as a credit on the next invoice for MCA wire purchases — **not as Azure credit**; and the **$50,000 rolling-12-month cap is a reservations-wide cap on a billing profile or enrolment, not a PTU-specific one**. (2) **From 1 February 2027 (model month M6), reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date** — so check `exchange_policy_cliff` and `final_exchange_used` before proposing this play. |
| **Vertex GSU scope change** | Change the scope of a Google commitment rather than cancel it (early cancellation still bills the full term). | **6–10 weeks** | Requires the customer's Google account team; we prepare, they sign. |
| **OpenAI Guaranteed Capacity re-pointing** | GC is 1–3 year, up to 1B tokens/min, **not model-locked, portable across model families and clouds** — the only Savings-Plan-shaped instrument in existence. Re-point it at the workload that will actually consume it. | **4–8 weeks** | The highest-value play and the one that most often works. |
| **Contract renegotiation support** | Contract the overage rate explicitly; secure the right to true up into the committed tier; move the anniversary. | **8–16 weeks** | Service work. Advisory, not intermediation. |
| **Provider-consented reassignment** | Where we have negotiated it. | **— (not specified)** | This is what the provider relationships are *for*. Arrive as the party that raises their renewal rate (the IPv4/RIPE argument), never as the party reselling their product. |

> **⚑ Two corpus quirks.** (a) `05-prd.md` §3 heads this table *"The four plays"* while listing six — the six-play count in `09-operating-plan.md` and `06-business-model-and-financials.md` is the current one. (b) **Provider-consented reassignment has no cycle time anywhere in the corpus.** It is the only one of the six that produces a print, and the only one with no duration attached — flag it as unknown, not as fast.
>
> **⚑ Also note:** the play that produces the week-7 print is **provider-consented reassignment** — the last in the sequencing order, and the longest-lead one. The other five are Desk *revenue*, not prints.

**Additional constraint from `09-operating-plan.md` step 5:** *"an Azure exchange or Vertex scope change is impractical inside 90 days of expiry."* A commitment expiring in under 90 days is a reassignment candidate, not a restructuring one.

## 7.4 The Azure exchange cliff and its date

**The date: 1 February 2027.** In model months, **M6** — five months into the plan, not seventeen.

The quoted policy, `07-go-to-market.md` §7.1 — verbatim:

> Microsoft's exchange-and-refund policy: *"Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date."*

> **1 February 2027 is model month M6 — five months into the plan, not seventeen.** Read the consequence plainly: an enterprise holding an Azure reservation bought before that date has **exactly one exchange left, ever**. After it is spent — or after the date, for anything bought later — the single most-used Layer 1 restructuring play is gone for that account. A customer who exchanges badly in January 2027 because nobody told them it was their last one has destroyed an option worth six figures on a large commitment.
>
> **Why this is a legitimate call-now argument and "get ahead of the price increase" is not.** It is a term in a contract the customer already signed, published by the counterparty, verifiable in a minute, and it expires whether or not the customer buys anything from us. It contains no forecast, no claim about the direction of prices, and nothing that could be read as an investment inducement. It survives §7.3 intact.
>
> **How to use it.** In the Tier A list, flag every account with Azure Foundry or PTU exposure and work them **first**, before M6 — this is a founder-desk play that expires before the desk lead starts at M7. The sentence is: *"If you're holding an Azure reservation bought before February, you have one exchange left. Do you know what you'd spend it on? We can tell you in thirty days, read-only, for free — and that is worth more before you spend it than after."* Do **not** extend the argument to instruments it does not apply to: Vertex GSU scope changes, OpenAI Guaranteed Capacity portability and internal reallocation carry no such cliff, and stretching one counterparty's dated policy across the whole category is exactly the kind of overreach §7.3 is written to prevent.

**This is the one legitimate urgency argument in the business.** Everything in §7.3 exists to stop manufacturing urgency out of price movements; this is a fact about a counterparty's own contract terms.

## 7.5 The sequencing rule — which play first, and why

`09-operating-plan.md` §(c) step 3 — verbatim:

> 3. **Sequence by legal safety and speed.** Internal reallocation always first (2–4 weeks, zero legal risk, only visible because of Layer 0). Then Azure reservation exchange — **front-load this one, and note how soon it expires:** Microsoft's exchange-and-refund policy states that *"Starting February 1, 2027, reservations for services supported by savings plans become non-exchangeable except for one final exchange if purchased before that date"* — and **1 February 2027 is model month M6, not M18** — so the Azure play must be worked through the whole book before **M6**, and is a wasting asset afterwards. **Read that consequence honestly:** at M6 the company has four people and roughly four customers, so "the whole book" is small and this is founder-desk work, not something the M7 desk lead can inherit. Then OpenAI Guaranteed Capacity re-pointing (highest value, most often works, not model-locked); Vertex GSU scope change; renegotiation support. Provider-consented reassignment last, and only where already negotiated.

**The order, in one line:**
1. **Internal reallocation** — always first. 2–4 weeks, zero legal risk.
2. **Azure reservation exchange** — front-loaded because it expires at M6.
3. **OpenAI Guaranteed Capacity re-pointing** — highest value, most often works.
4. **Vertex GSU scope change**
5. **Renegotiation support**
6. **Provider-consented reassignment** — last, and only where already negotiated.

**The organising principle is "legal safety and speed,"** not deal size.

**Other rules from the same procedure** (`09-operating-plan.md` §(c)) worth knowing before the first desk call:
- **Freeze the baseline.** Forecast frozen, **countersigned by the customer**, immutable; fee rate inside the 10–20% band. *"otherwise we are grading our own homework and the invoice is indefensible."*
- **We draft, the customer signs.** *"Their name is on every provider-facing document. Advisory, never intermediation."*
- **T&E never touches the recovered value** — *"it is credit at the provider in the customer's own account."*
- **Escalation:** provider silence past 15 business days → provider BD lead; **any request to touch credits, keys or funds → founder and counsel immediately.**
- SLA: 10–16 weeks to invoice.

## 7.6 Must a desk counterparty be a Register customer?

**No.** Stated three times:

- `14-yc-roadmap.md` §2 W1: *"**a company that will never buy a subscription is still a perfectly good first counterparty.**"*
- `14-yc-roadmap.md` §0: *"**Work the desk pipeline separately from the design-partner pipeline**: they overlap but they are not the same list, because a company with a stranded commitment and no interest in a subscription is a perfectly good first counterparty."*
- `07-go-to-market.md` §11, Week 10: *"Second Desk opportunity worked to proposal — **the counterparty need not be a Register customer**; the desk list is its own pipeline."*

**The nuance that is NOT a contradiction, and that CF must hold precisely.** `07-go-to-market.md` §3.2 says *"**never sell Desk cold**"* and *"The 15% is collectable because Register published the counterfactual first."* `09-operating-plan.md` resolves it explicitly:

> *Too early — and read this precisely, because it is about the **fee**, not the **print**:* no Layer 0 data means no documented counterfactual means no collectable success fee… **It does not mean there is no desk.** Founder-desk runs from M0 and the first print is a week-8 item; a print needs a phone and provider consent for one deal, and neither is a hire.

**So:** the **success fee** needs a Register-published counterfactual first. The **print** does not need anything except the three things in §7.2. The week-1 ask is deliberately **"No recovery, no fee."**

> **⚑ Corpus gap — the desk email.** There is **no desk email template anywhere in the corpus**, and no subject line for it. The only text given is the one-line ask, which must not be blended with the Register ask:
>
> > *"you have capacity you're going to lose; we think we can find someone who needs it and get your provider to sign off on the transfer. No recovery, no fee."*
>
> Everything else in a desk email is unwritten. Also unspecified: the split of the 30 names between sellers and buyers, and the fee percentage for the first print (the 15% / 10–20% band is the Layer 1 success fee against a frozen Register baseline, which by definition does not exist in week 1).

---

# CF8 — INSTRUMENTATION

**Time budget:** *"sürekli"* — continuous, from the first conversation (`atama.md`).
**What breaks if unowned:** *"You will have no answer to 'isn't this just consulting?' These two numbers cannot be filled in afterwards."*

## 8.1 The two metrics that cannot be backfilled

`07-go-to-market.md` §7.4, objection 9 — verbatim:

> **Instrument this from deal one — it cannot be backfilled.** Two fields per engagement: **hours-to-close** (first contact to countersigned) and **cost-to-onboard** (fully-loaded hours to get a counterparty from cold to transacting). They join the Monday metrics in §12. A services-shaped early-stage company has exactly one persuasive number available to it, and this is it.

`07-go-to-market.md` §12, metric 10b — verbatim:

| # | Metric | Definition | Target |
|---|---|---|---|
| 10b | **Hours-to-close and cost-to-onboard, per deal** | First contact → countersigned; fully-loaded hours cold → transacting. Plot the trend, deal 1 → deal N | **Instrument from deal one; it cannot be backfilled.** This is the answer to "isn't this consulting?" (§7.4 objection 9) and it belongs in every investor update. |

`14-yc-roadmap.md` §2 W1 item 8 — verbatim:

> **Take the smallest deal that closes.** Size is irrelevant to Fact 5; existence is the whole point. Instrument **hours-to-close** and **cost-to-onboard** on every engagement from the first conversation — they cannot be backfilled, and they are the only answer to *"isn't this consulting?"*

`14-yc-roadmap.md` §0 — verbatim:

> **Track hours-to-close from the first conversation.** The objection this work attracts is *"isn't this consulting?"*, and the only answer that survives is a trend line: does the tenth deal close cheaper than the first? It cannot be backfilled, it costs two fields per engagement, and the scripted answer is in `07-go-to-market.md` §7.4, objection 9.

**Definitions, side by side:**

| Field | Definition | Unit |
|---|---|---|
| **hours-to-close** | First contact → countersigned | hours |
| **cost-to-onboard** | Fully-loaded hours to get a counterparty from cold to transacting | hours (fully loaded) |

**Applies to:** *every* engagement, on *every* deal, from the *first conversation* — desk and Register alike. Checklist line (`14-yc-roadmap.md` §8, Week 1): *"Hours-to-close / cost-to-onboard fields live on every engagement — CF."*

**Why they exist / the objection they answer:** they are the empirical answer to *"isn't this just consulting?"* — the trend line that shows the tenth deal closing cheaper than the first. Without them, the objection has no rebuttal but rhetoric.

> **⚑ A third metric carries the same warning** — `07-go-to-market.md` §12, metric 11: **Renewal delta, measured vs. control** — *"Commitment size at renewal, Register/Desk accounts vs. non-customers. Track from customer one. **This is the ammunition for provider stage 2 and it cannot be backfilled.**"* It is not part of CF8 as assigned, but it is the same discipline and the same one-shot window.

**Related from §6.1 — instrument every scan too:**

> **Instrument from scan #1.** Scan-to-paid is the weakest assumption in the financial model — halving it turns four cumulatively profitable years into a **−$2.37M hole.** Log every scan: source channel, days-to-access, days-to-report, stranding number found, whether the finance signatory attended, outcome at 30/60/90 days.

## 8.2 Objection 9, in full — `07-go-to-market.md` §7.4

> **9 · "Isn't this just consulting?" / "Why are you doing this manually, company by company?"** *You will hear this from investors, from sophisticated buyers, and from providers. Lead with it — do not wait to be asked, and never sound apologetic.*
>
> > *"Three reasons, and they're the reason there's a company here rather than a product.*
> >
> > *First, there is no other way to get the data. No provider exposes commitment terms through an API — Azure PTU terms, Bedrock provisioned throughput, Vertex GSU contracts, OpenAI Order Forms all live in PDFs and negotiated documents. The amount, the expiry, the rollover treatment, the true-up rights: none of it is machine-readable anywhere. **The only way to know what a company committed to is to talk to that company.** You can't measure what you can't see, and you can't price what you can't measure — which is precisely why compute has no price today.*
> >
> > *Second, the first prints in any market are brokered by humans. A print is a real transaction between two parties, and no software has ever closed the first trade in a market that doesn't exist yet. Arbinet ran Amerex — a voice brokerage — before it ran an exchange. SF Compute brokered by hand before it built an order book. StubHub started with season-ticket holders, one at a time.*
> >
> > *Third, it's the signal, not the weakness. Airbnb's founders went door to door photographing apartments. Stripe manually installed its own product on customers' servers — the practice is named after them. Doing things that don't scale is how markets get started."*
>
> **Then hand them the test, unprompted. This is the part that ends the objection:**
>
> > **"Does the tenth deal close cheaper than the first?"**
>
> *"If deal ten takes as long as deal one, we're a consultancy and we should be shut down or sold. If deal ten closes in half the time — because the connectors are written, the templates exist, the provider relationships are in place and the counterparty list has compounded — then every manual hour was an investment that made the next hour cheaper. We track hours-to-close and cost-to-onboard on every deal, and the trend line goes in every investor update. Hold us to it."*
>
> **Instrument this from deal one — it cannot be backfilled.** Two fields per engagement: **hours-to-close** (first contact to countersigned) and **cost-to-onboard** (fully-loaded hours to get a counterparty from cold to transacting). They join the Monday metrics in §12. A services-shaped early-stage company has exactly one persuasive number available to it, and this is it.
>
> **And name the two exit conditions, because "eventually it scales" is not an answer.** The manual phase ends when both are true, and both are measurable: **(1) the Register can ingest a commitment without a conversation** — enough contract shapes have been seen that parsing beats interviewing; **(2) repeat counterparties make a book cheaper than a phone call** — the same names trade often enough that routing them through a venue costs less than brokering them individually. Until both hold, going company by company is not a detour from the plan. It is the plan.

## 8.3 Objection 10, in full — present

> **10 · "You're called Exchange of AI but you're selling me a measurement tool. Which is it?"** *You will hear this from the first CFO who reads the name before the demo. Answer it in one breath and do not sound caught out — the name is the ambition and the ambition is the reason to talk to you.*
>
> > *"Both, in that order. Today Exchange of AI measures what you've committed, what you'll consume and what you'll strand — that's the product you'd be buying, and it works whether or not anything else ever exists. The name says where it goes: once enough companies are measured, the price of compute becomes knowable, and then it becomes tradeable. We're not selling you an exchange and we won't pretend to operate one — there's a federal comment letter on the record under our own entity name saying exactly that. What you get from being early is that when the price exists, you'll already know your position in it, and everyone else will be starting from zero."*
>
> **Why this answer works and a defensive one does not.** It converts the gap between the name and the product into the roadmap, which is what it actually is. It also does the compliance work in passing: *we won't pretend to operate one* is the sentence that keeps `03-legal-and-regulatory-playbook.md` §2's perimeter intact in a room, and it lands better as confidence than as a disclaimer.

> **⚑ Corpus formatting artifact.** Objection 10 is physically located **after the §8 heading** in `07-go-to-market.md` (line 331, following §8's opening paragraph), not inside §7.4 with objections 1–9. §7.4's closing line also reads *"One rule under all nine"* — it was written when there were nine. Both are stale formatting, not a signal that objection 10 is provisional; the section heading says "the ten objections."

---

# SHARED — REFERENCE MATERIAL FOR ALL FOUR ITEMS

## S.1 The ten scripted objections — headlines

| # | Headline | Priority for week 1 |
|---|---|---|
| **1** | "Isn't this against the provider's terms?" | ★ **Copy below** — *"the most important objection in the company"* |
| **2** | "Why not just use OpenRouter?" / "Touchmark already sells forward tokens." | Common from technical readers |
| **3** | "Our cloud provider already gives us cost tools." | ★ **Copy below** |
| **4** | "We don't have a stranding problem." | ★ **Copy below** — the most likely reply to a cold email |
| **5** | "We already use Finout / Vantage / CloudZero / Flexera." | Month 2+ |
| **6** | "You're two people in Istanbul — what happens to our data, and to us, if you disappear?" | ★ **Copy below** — inevitable, you have no logo yet |
| **7** | "Why pay you 15% when we can renegotiate ourselves?" | Desk conversations only |
| **8** | "Is this a financial product? Does compliance need to see it?" | Bank/telco wave, week 3+ |
| **9** | "Isn't this just consulting?" / "Why are you doing this manually?" | Investors — see CF8 |
| **10** | "You're called Exchange of AI but you're selling me a measurement tool. Which is it?" | First CFO who reads the name — see CF8 |

**The rule under all of them, verbatim:** *"**never win an objection by being vague.** These buyers have been pitched by grey relays. Specificity — clause numbers, dates, named mechanisms — is free."*

## S.2 The four objections most likely in week 1 — verbatim

> **1 · "Isn't this against the provider's terms?"** *The most important objection in the company — never soften it.* > *"For reselling credits, yes, and that's why we don't. OpenAI says they 'do not recognize' transfers, so a buyer receives nothing, not a defective right. What we sell touches none of it: a read-only view of your own billing data, and service work on your own contracts with your own provider. No credits move, no keys move, we never hold your money. When capacity does clear, the provider delivers to you under your agreement and we are never in the payment chain."*

> **3 · "Our cloud provider already gives us cost tools."** > *"They're good at what they measure — resources, tags, accounts. Two things they structurally can't do. Expiry dates aren't in a billing export; they're in an Order Form PDF and a reservation console. And Bedrock Provisioned Throughput bills hourly whether you call it or not, so in their own export that shows up as spend, not waste. And — structurally, not as a criticism — breakage is revenue. Nobody builds you the tool that shows how much of their product you're wasting."*

> **4 · "We don't have a stranding problem."** > *"Then the scan is free, takes thirty days, and if you're right you get a written number for your board. How do you know? What's the commitment amount, the term end date, and your run-rate against it?"* Then stop. A genuinely low number is a fine outcome — it is index data, and a reference call from a credible skeptic converts better than a happy customer.

> **6 · "You're two people in Istanbul — what happens to our data, and to us, if you disappear?"** > *"Read-only, scoped credentials, revocable in one click, no write access anywhere. We hold no funds and no keys. DPA, named sub-processors, storage in your region. If we disappear you export everything and you've lost a monthly fee."* Then over-deliver on paperwork: DPA, sub-processor list and security questionnaire ready **before** the first bank meeting.

*(Objection 2 for technical readers, and objection 7 for desk conversations, are in the source at `07-go-to-market.md` §7.4 lines 286 and 298 — reproduce them into the packet if week-1 replies call for them. Objection 7 is quoted in full in CF7's play material above.)*

## S.3 THE FORBIDDEN VOCABULARY — `07-go-to-market.md` §7.3, verbatim

**Binding on every channel, including a WhatsApp message to a friendly customer.** One page, signed and dated by both founders before the first outreach message leaves the building. The instruction is *"do not improve it."*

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

**Why — read this to whoever runs growth, once, before the first campaign** (verbatim):

> There is a four-part US test for whether something is a security. Three parts are satisfied by almost any commercial arrangement. The fourth is whether the buyer's profit comes from *our* efforts. If prices move because GPUs get scarce and models get released, that is the market and we are fine. **The moment our marketing says a buyer will make money because of something T&E does, we have written the government's case for them, in our words, on our website.** That is how the SEC won *Munchee*: the structure was arguably fine and the copy convicted them.
>
> Two more, on different grounds. **"We resell credits"** is not a securities problem but a terms-of-service problem — seven providers wrote a clause voiding transfer, OpenAI's catches seller, buyer *and* intermediary in one sentence, and in March 2026 OpenRouter's reseller purge "practically killed hundred of services in a day." And **any savings percentage** is a claim you will be asked to substantiate in a procurement review, by a customer whose own data will contradict it. **The policy is one page, binding, and signed before the first campaign ships.** It is worth more than any structural change the company can make.

**Additional distribution-specific bans — `17-distribution-and-audience.md` §8.1.** These add to §7.3, they do not replace it:

| Never | Because |
|---|---|
| **"credits"** as something T&E touches — buys, sells, brokers, moves, holds, resells, transfers | It is the grey market's noun. T&E measures **commitments** and **contracted capacity** |
| **"marketplace," "exchange," "secondary market," "second-hand," "resale," "surplus," "excess capacity"** — in any public copy in these eight weeks | Every one appears on the relay sites. The venue is 12–30 months away; naming it now buys the association and none of the benefit |
| **Carve-out, and it is the only one:** the platform name **Exchange of AI**, the entity name **T&E (Token and Exchange)**, and the domains `exchangeof.ai` / `exchangeofai.com` are exempt from the "exchange" ban wherever they appear **as an identifier** | **"Exchange of AI" is a proper noun, never a description.** Permitted: *"Exchange of AI measures your committed capacity."* Forbidden: *"our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity."* |
| **"cheap," "discount," "% off," "wholesale," "bulk," "arbitrage," "spread capture," "savings"** | Price-led language is the relay register. Show the customer's own number instead |
| **"unused API credits," "expiring credits," "startup credits"** as inventory | The exact phrases the broker sites optimise for. Do not use them, do not rank for them, do not accept inbound from them |
| **"guaranteed," "risk-free," "instant," "no KYC," "anonymous"** | Trust vocabulary used by parties who have none |

**The four replacement sentences, used verbatim, everywhere** (§8.2):

> - *"We read your own billing data, read-only, and tell you what you committed to and what expires."*
> - *"No credits move. No keys move. We never hold your money and we are never in the payment chain."*
> - *"Where capacity does clear, the provider delivers to the buyer under the buyer's own agreement."*
> - *"We measure, we publish the method, and we name what we cannot measure."*

**The CI denylist strings** (`14-yc-roadmap.md` §2 W1, Ç item 5) — what the build fails on: `lock in`, `appreciate`, `returns`, `yield`, `investment`, `guaranteed savings`, `save 30`, `auditor will require`.

**Operational rule (§8.5):** *"**Log every inbound offer to sell credits, and decline in writing.** They will arrive; the site will attract them. A dated refusal log is a compliance artefact, a future dataset, and — if it ever matters — evidence. Never reply informally, never on WhatsApp, never 'not right now.'"*

## S.4 What CF must never do (`14-yc-roadmap.md` §1)

> - **Wait for product to start selling.** The ask is a read-only key and thirty days, deliverable on day one with nothing built. The product fulfils the promise; it does not justify making it. Every week CF waits for a demo is a week of pipeline missing in week 6.
> - Promise a feature. The only promise is: four numbers, in writing, in thirty days, free, read-only, revocable in one click.
> - Use any forbidden phrase from `07-go-to-market.md` §7.3, in any channel including WhatsApp.
> - Negotiate price during the free assessment. There is no price yet. Pricing conversations start at the readout.
> - Book a meeting Ç must attend without three business days' notice.

## S.5 Week 1 — the CF lines from the one-page checklist

`14-yc-roadmap.md` §8, Week 1 · 31 Aug – 4 Sep, CF-owned only:

- [ ] Confirm the YC batch deadline on ycombinator.com — CF
- [ ] **120-name target list, with warm paths marked** — CF *(CF1)*
- [ ] **40 emails sent** — CF *(CF2)*
- [ ] Turkish counsel engaged — CF
- [ ] US derivatives counsel engaged, Oct turnaround confirmed in writing — CF
- [ ] Second US firm identified and kept warm — CF
- [ ] Marketing-constraints policy signed and dated by both — CF + Ç
- [ ] NDA, credential request, DPA, sub-processor list drafted — CF
- [ ] Signing-entity question put to counsel — CF
- [ ] **30-name desk list built (near-term expiries + active buyers)** — CF *(CF7)*
- [ ] **15 desk emails sent** — CF *(CF7)*
- [ ] **Hours-to-close / cost-to-onboard fields live on every engagement** — CF *(CF8)*

**Ships by Friday 4 Sep** (CF portion): *"40 emails sent · **30-name desk list and 15 desk emails sent** · two counsel engagements signed or two proposals in hand · the signed marketing-constraints policy · the 120-name list."*

**The Friday ritual:** one shared spreadsheet, **five rows**, updated Friday — *"Emails sent · calls held · tenants connected · reports delivered · days to CFTC filing. Nothing else goes on it."* Friday 17:00, 45 minutes, seated. *"Every Friday cuts something."*

## S.6 What the corpus does NOT specify — consolidated flag list

1. **No desk email template or subject line.** Only the one-line ask exists (`14-yc-roadmap.md` §2 W1 item 7). The Register email has full text in two languages; the desk email has none.
2. **No fee number for the first print.** The week-1 desk ask is *"No recovery, no fee."* The 15% (band 10–20%) is the Layer 1 success fee charged against a **frozen, countersigned Register baseline**, which cannot exist in week 1.
3. **No seller/buyer split for the 30-name desk list.** The list is described as both sides; the ratio is not given.
4. **No cycle time for provider-consented reassignment** — the only one of the six plays without a duration, and the only one that produces a print.
5. **No source that reveals a company's commitment.** "Evidence of a commitment" is inference plus asking. Expect most week-1 rows `unknown`.
6. **The 120 names are not enumerated.** ~25 are named across waves 1–5; ~20 of those are in the Turkish waves 1–3 that seed the list. The remaining ~95 are CF's to source on the stated criteria.
7. **Turkish email variant has no sign-off line.**
8. **"discounted assignment" vs "consented assignment"** — the two source docs differ. Use "consented" publicly.
9. **Week-1 date range differs** between `07-go-to-market.md` §11 (31 Aug–6 Sep) and `14-yc-roadmap.md` §2 (31 Aug–4 Sep). The roadmap governs the roadmap.
10. **Objection 10 sits outside §7.4 in the source**, and §7.4's closing line still says "all nine."
11. **`05-prd.md` §3 heads a six-row table "The four plays."**
12. **[VERIFY] markers are the corpus's own** — every Turkish/regional detail so marked is unconfirmed. Named companies in §5 are *"a target, not a relationship"*; none is a confirmed commitment holder. Do not repeat an unverified name to a customer (doc 07 header).agentId: a47d85a9c8c946f4b (use SendMessage with to: 'a47d85a9c8c946f4b', summary: '<5-10 word recap>' to continue this agent)
<usage>subagent_tokens: 159935
tool_uses: 30
duration_ms: 440025</usage>
