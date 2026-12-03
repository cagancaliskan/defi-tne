# T&E — Distribution & Audience

**How two people with no budget and no reputation get known by the right two hundred.**

**Prepared:** 26 August 2026 · **Covers:** Monday 31 August → Friday 23 October 2026 (the eight weeks in `14-yc-roadmap.md`)
**Team:** **Ç** (technical, writes all the code) and **CF** (non-technical). Nobody else. No agency, no PR firm, no ad budget, no designer.
**Platform:** **Exchange of AI** · **Domains:** `exchangeof.ai` · `exchangeofai.com` · **Company:** T&E (Token and Exchange), the holding entity, never marketed. Names and domains are locked; every artefact below ships under **Exchange of AI** from week 1, and the entity name appears only on contracts, invoices and the federal filing (`15a-naming.md` Decision).

**What this is not.** Not the sales plan. `07-go-to-market.md` owns the wedge question, the ICP, the 120-name target list, pricing, objections, provider BD and the binding forbidden-words policy; nothing here re-litigates any of it. This document covers the other half — **attention, credibility, and being findable**: who needs to know this company exists, where they already are, what gets published, by whom, in which week, and what must never be published at all.

Turkish and regional details that could not be verified from primary sources are marked **[VERIFY]** with the method to confirm them. Do not repeat an unverified name to anyone.

---

## 1. The strategic premise

### 1.1 This company cannot win attention by being loud

The category is trust infrastructure. The endgame in `01-strategy-teardown.md` is a reference price — the number other people's procurement contracts point at. The comparables are Platts, the Baltic Exchange, LBMA, Henry Hub. **None of them are loud, and the reason is structural rather than aesthetic:** an institution whose only product is a number people rely on destroys its own asset every time it says something it cannot substantiate.

The second reason is specific to this market. The adjacent category — the token relays, the credit brokers, the "40–98% off" sites — is loud by necessity, because volume is all it has. One in six new AI-company signups is fraudulent (Stripe). An audit of 17 relay services found **45.8% serving a different model than advertised** (CISPA Helmholtz); a UCSB study of ~428 routers found 9 injecting malware and 17 exfiltrating credentials. That is the acoustic neighbourhood. Anything that sounds like a deal, anything with a percentage in the headline, gets filed next to them by a FinOps lead in under two seconds — **and that filing decision is never revisited.**

The constraint is therefore not "be tasteful." It is that every sentence published in the next eight weeks is read by someone deciding whether this is a measurement company or a resale company, and there is no third option in their head. §8 is the whole defence.

### 1.2 What it wins on instead: being the source of a number nobody else has

The asset available to two people in Istanbul nobody has heard of is not reach. It is **access to primary data nobody has bothered to collect**, and the willingness to publish the method alongside it.

Nobody can answer the wedge question. No AI vendor discloses whether unused committed capacity rolls over or is forfeited (Finout). The CFTC itself wrote in the Federal Register that *"price formation primarily occurs in opaque bilateral transactions"* and that certain published price series are *"constructed from posted rates that compute capacity providers themselves administer."* **The regulator has publicly certified that the number does not exist.** In an information vacuum the first party to publish a defensible measurement becomes the thing everyone else cites — and citation is the only form of distribution that compounds without spend.

### 1.3 The test every distribution decision passes or fails

> **Does this move (a) produce proprietary data, or (b) put proprietary data in front of someone who decides things?**
> If neither, it is theatre. Do not do it, however cheap it looks.

Most of what a startup does in its first eight weeks fails this test — the launch tweet, the Product Hunt post, the founder thread, the logo reveal (§9 names them all). It is harsh because the scarce resource is not money but **CF's writing hours and Ç's attention**, both already committed to a plan with no slack. Note what it permits that a normal plan forbids: a full week of CF's time on a federal comment letter read by perhaps four hundred people, because those four hundred include exchange product managers, index administrators, provider counsel and a regulator. And what it forbids: a conference booth that reaches four thousand.

### 1.4 One register, six audiences

Six audiences with incompatible tastes must be served by one writer, and §2 names all six. FinOps leads want method and an admission of what you cannot measure; CFOs want a dated number against their own budget line; commodity people want contract specifications and precedent; YC partners want evidence something exists; AI-infrastructure practitioners want a dataset they can argue with; and a provider's revenue team wants to find nothing that looks like resale. **Exactly one register satisfies all six: the measured finding, stated plainly, with its method attached and its gaps named.** Not analysis, not opinion, not a thesis — a finding. Every artefact in §5 is one. Conveniently, it is also the only register `07-go-to-market.md` §7.3 permits and the only one that survives a hostile read by a provider's legal team.

### 1.5 The credibility ledger, honestly

Two founders with no track record have **zero borrowed credibility** — no prior exit, no institutional employer, no fund's name on the deck. It has to be manufactured from artefacts, and exactly four are obtainable in eight weeks.

| Artefact | Why it converts | Available |
|---|---|---|
| **The CFTC comment letter** — filed, public, permanent, federal, under the company's name | A costly signal that cannot be purchased. Almost no applicant in any YC batch has one | **13 October**, free |
| **The number** — *N companies' AI bills read, $X committed and unconsumable, dying on date D* | Proprietary, bottom-up, unavailable to anyone else in this market — and the seed of the index | Week 8 |
| **The working product** — a stranger operates it in 90 seconds | Converts "two people with a thesis" into "two people who shipped" | Week 4 onward |
| **The closed brokered trade** — one real bilateral deal, any size, with the provider's consent | The print. It moves the company from *"we measure things"* to *"we cleared a trade and published the price,"* and it is the first arm's-length transaction the index will ever be anchored in (`../diger/01-V3-the-flywheel.md` §3) | Week 7–8 |

Everything below serves those four. If a distribution idea does not make one of them more visible to one of the audiences in §2, it is out.

---

## 2. Audience map — who actually matters, in order

Six audiences, ranked by how much they change the outcome of the next eight weeks, not by size. **The ranking matters more than the contents: audience 5 is the largest, loudest and easiest to reach, and the fifth most important** — and a technical founder's instinct is to invert exactly that.

| # | Audience | Size that matters | What they change | Reachable in 8 weeks? |
|---|---|---|---|---|
| **1** | FinOps and platform-engineering leads | ~40 named people | The credential handover — everything downstream is blocked on it | Yes, directly |
| **2** | CFOs, FP&A and procurement | ~40 named people | Attendance at the readout, which is the conversion event | Yes, via audience 1 |
| **3** | Investors and YC partners | ~10 people | The 23 October decision | Yes — via artefacts, never via outreach |
| **4** | Commodity and market-structure people | ~200 globally | Whether the index has a constituency in 2027 | Yes, cheaply, and nobody is trying |
| **5** | AI infrastructure practitioners | Tens of thousands | Amplification — and the largest downside risk here | Once, carefully |
| **6** | Providers' partnership and revenue teams | ~15 named people | The transferability consent that unlocks Layer 2 | Named BD only, never content |

### 2.1 Where each one already reads, listens and gathers

| Audience | Venues, by name |
|---|---|
| **1 · FinOps / platform** | **FinOps Foundation** (finops.org) — its member Slack is the densest concentration of this buyer anywhere, and free to join. **FinOps X**, the annual conference (**[VERIFY]** 2027 dates at finops.org/events; outside this window regardless). **Local chapters and Meetup groups** — **[VERIFY]** whether an Istanbul chapter exists via the finops.org chapter directory and Meetup; founding one is ~six hours for the cheapest institutional credibility a Turkish founder can buy (`07-go-to-market.md` §9, asset 5). **r/FinOps** (small, high signal), **r/devops**, **r/sre** (large, vendor-hostile). **Corey Quinn's *Last Week in AWS*** — the highest-leverage individual in cloud cost; he amplifies a finding that catches a vendor being cynical and destroys a pitch. **LinkedIn**, where this cohort actually posts. Vendor data they read without resentment: Vantage's cloud cost reports, CloudZero and Finout research, the Foundation's annual **State of FinOps** survey |
| **2 · CFO / procurement** | Not developer communities, not X. **LinkedIn**; Big-4 partner circles; CFO roundtables; association working groups — **[VERIFY]** the current AI/technology committees at TÜSİAD, TOBB, YASED and TÜBİSAD from each association's own committee listing, and ask for the working-group secretary rather than the association. Their real channel is **a PDF forwarded by a peer with one line of comment**, which is why their artefact is the report, not a post. Turkish entry titles: **Finans Direktörü**, **Dijital Dönüşüm / Teknoloji GMY** |
| **3 · Investors / YC** | Hacker News, X, the application — and, underrated, **whatever a search of the company name returns on the day it is read.** In eight weeks the top results should be a federal docket permalink and a methodology page. That is the only distribution objective aimed at this audience: **do not target investors.** They are reached as a by-product of serving 1, 2 and 4 well |
| **4 · Market structure** | **Odd Lots** (the best-fitting show in existence for this story — a 2027 target, not an eight-week one), **Matt Levine's Money Stuff**, **FT Alphaville**, **The Diff**, **Net Interest**. Trade press: **Risk.net**, **Waters Technology**, **Energy Risk**, the Platts/Argus alumni network. Institutions: **FIA** and its conferences (**[VERIFY]** 2027 Boca and Expo dates at fia.org), the **Baltic Exchange**, CME and ICE product development. And the **CFTC docket**, which they read as routine |
| **5 · AI infra** | Hacker News, the inference-economics corner of X, r/LocalLLaMA, r/MachineLearning, r/mlops, and **SemiAnalysis**, **Latent Space**, **Interconnects**, **Import AI**, **ChinaTalk** |
| **6 · Providers** | Nowhere. Fifteen named people, reached by name — **built out from doc 07 §8.3's six organisations and thirteen job titles, which owns the targets, order and asks but does not itself name individuals** |

**Why audience 4 is worth this much attention.** A small, old, tightly connected professional world — exchange product managers, index administrators, energy and freight traders, derivatives lawyers, clearing people, market-structure journalists — with three properties nobody else has. **It is the only audience that reads a comment letter for pleasure.** It **already believes the thesis**: physical spot first, derivatives later (Nord Pool, EPİAŞ, the Baltic) is received wisdom, not a claim to defend. And it is **where the index's future constituency lives** — CME **is announced to list** H100 and B200 rental index futures on NYMEX on 5 October 2026 pending regulatory review, ICE announced GPU futures on Ornn's index in May, and those contracts need a settlement reference people trust while Ornn and Silicon Data disagree materially on the same GPU on the same day.

**Why audience 5 is ranked fifth, and is the highest-risk audience in the document.** They are not the buyer, cannot grant a credential, and **are primed to read anything about AI capacity pricing as a grey-market pitch**, because the relay cohort recruited from these exact venues. A post framed as "cheaper AI capacity" earns the top comment *"isn't this against OpenAI's terms?"* within eleven minutes, and that thread is permanent, indexed, and the first thing a procurement team finds. Handle **once**, with the dispersion piece — a data finding, not a product post. Never with a launch.

**Why audience 6 is never a content target.** Publishing does not reach them; it changes what they find when they look you up **after** the meeting. A provider's commercial lead who finds a federal filing, a methodology page and a report with its gaps named has a different conversation than one who finds a landing page with a savings percentage. **Publishing is the due-diligence surface for BD, not a channel to it.** One exception worth building: the **anonymised stranding curve for a provider's own instrument** (`07-go-to-market.md` §8.2, stage 0) — no provider has that data from the buyer's side. A gift, proprietary, written for an audience of one and never published.

### 2.2 What makes each one share, and what makes each dismiss you instantly

| Audience | Shares it when | Dismisses it the second they see |
|---|---|---|
| **FinOps / platform** | It is a checkable number about a system they operate that they did not know, with method and sample size — and forwarding it makes them look competent | A savings percentage; a borrowed statistic used as your own (quoting Flexera's 29% as if it measured prepaid-commitment forfeiture is the error that costs the room); a gated PDF; "AI-powered"; a vendor posting in a community channel without answering the question asked |
| **CFO / procurement** | It is a dated liability with a name on it. *"A number about our own budget nobody in this building could produce"* travels one floor up in an afternoon | Anything that sounds like a financial product being sold to them; any claim an accounting standard compels a purchase — **"your auditor will require this" is banned**; percentages without provenance; technology framing for a budget question |
| **Investors / YC** | It is evidence of unusual, non-purchasable action — a comment letter on a live federal rulemaking from a pre-seed team is exactly that | A ~177,000-word strategy corpus from a pre-product team, which reads as writing instead of shipping; an unsolicited deck; any hint of a raise other than YC |
| **Market structure** | It is a contract specification, a settlement mechanic, a well-argued analogue, or a filing. The August 2026 H100 range of **$2.19–$11.06** — 5× on an identical SKU, neocloud median $4.17 against hyperscaler median $7.89 — is to them obviously publishable and they have not seen it framed as dispersion | AI exceptionalism; any suggestion precedent does not apply here; vagueness about settlement; claiming to operate a market you do not operate |
| **AI infra** | It contains a dataset they can argue with | A product launch; a percentage; anything that pattern-matches to a relay |
| **Providers** | Never publicly, and you should not want them to | A resale request; a discount quoted on their own product to their own commercial team |

---

## 3. The flagship asset: a recurring public report on stranding and price dispersion

**The claim.** The highest-leverage marketing artefact this company can produce is a periodic public report on AI commitment stranding and compute price dispersion. It is proprietary — nobody else holds the inputs. It is useful to the buyer whether or not they ever pay. It makes T&E **the source rather than a commentator**, the only durable position available to a company with no distribution. And it is the seed of the index: the report *is* the index's prospectus, its audit trail and its public methodology consultation, published years before anyone is asked to settle against it.

`07-go-to-market.md` §9 already schedules a quarterly **AI Commitment Stranding Report**, first edition Q1 2027 at **N ≥ 20 scans**, with the rule *never publish below N=20*. That rule is correct and is not relaxed here. What follows resolves the apparent conflict with an eight-week plan that needs to publish something at N=6.

### 3.1 Two different artefacts, and only one of them is the report

| | **Issue 0 — "The Finding"** | **Issue 1 — the Report** |
|---|---|---|
| **When** | Week 8, by Friday 23 October 2026 | Q1 2027 |
| **N** | 3 partners + 3–5 one-shot reads | ≥ 20 scans |
| **What it is** | A single dated finding, per-company detail, method annex | A quarterly public report with aggregate statistics |
| **What it is called** | Nothing. A title, not a brand. Not "Issue 1," not "Volume I" | The named, numbered, recurring series |
| **Never says** | "Average," "typical," "the market," "benchmark," "index," or any per-cent extrapolated to a population | Still no "index" — that word waits for Layer 3 |
| **The honest frame** | *"We read the AI bills of N companies. Here is each one, anonymised, and here is the method. N is six."* | *"Across N=20+ organisations, the distribution of X was…"* |

**Why this is not a dodge.** A statistic at N=6 is indefensible. **A census of documents at N=6 is not.** Six real Order Forms, reported on what all six say about rollover, true-up, overage and model lock, is a complete description of six contracts — a finding about documents, not an estimate about a population. Nobody else has read them. There is nothing to extrapolate, so there is nothing for a hostile reader to take apart.

### 3.2 What goes in it — five sections, stable across issues

| § | Content | Source | Defensible at N=6? |
|---|---|---|---|
| **1** | **The commitment-terms census.** What the Order Forms and reservation agreements actually say — rollover, true-up rights, overage rate, model lock, minimum draw, term end date. Per contract, anonymised | Order Form uploads via the commitment-terms form (`14-yc-roadmap.md` W1) | **Yes** — a census of documents |
| **2** | **Stranding.** Committed spend against projected consumption, per tranche, with confidence bands and a `data_quality` label on every figure | Tenant telemetry | **Yes, per company.** Never as an average |
| **3** | **The expiry calendar.** How much value across the sample dies in each of the next four quarters, with dates | Telemetry + terms | **Yes** — a sum of dated facts |
| **4** | **Price dispersion.** Effective realised rate per unit of capability for equivalent grade, region and data class: min, median, max, ratio | The `price_point` table (W5) + published list prices, kept strictly separate | **Partly** — ranges only, with the N behind each cell |
| **5** | **Method annex.** How each figure is computed; measured/derived/estimated/unmeasurable mix; named gaps; methodology version; correction log | Ç | **Always.** This section is why the rest is believed |

Section 1 leads Issue 0, and nobody expects it. It needs no telemetry, no forecast and no statistics — only that somebody actually read the contracts, which no vendor, analyst or journalist has done.

### 3.3 How the data gets gathered at three to six partners

Six inputs in descending quality. **The rule that protects everything: a figure from one tier is never combined with a figure from another inside the same number.** Separate tables, separate labels, always.

| Tier | Input | Cost | Notes |
|---|---|---|---|
| 1 | **Design-partner telemetry** — 3 tenants, ≥30 days ingested | The connector Ç was building anyway | The only fully measured source |
| 2 | **One-shot billing exports** from companies that will never buy — one CSV under NDA, 45 minutes | Near zero; the R1 fallback in `14-yc-roadmap.md` §6 | **The cheapest way to widen N** — the reason to run more assessments than you have partners |
| 3 | **Order Form and reservation documents** — rates may be redacted, amount and end date may not | Part of the standard ask | Feeds the census |
| 4 | **Observed effective rates** in `price_point`, dated, by grade/region/data class | Automatic once ingest runs | The first rows of the index |
| 5 | **Published list prices and public terms** | Free; already in `../research/00-digest.md` | **Never mixed into an observed number.** Own table, labelled `published` |
| 6 | **A short structured survey** through the FinOps community, method published in advance | ~4 hours | **[VERIFY]** the FinOps Foundation's rules on member surveys with its community manager before posting one |

### 3.4 Publishing honestly at N=6 — seven rules

1. **State N in the headline, not the footnote** — "we read six companies' AI bills" pre-empts the only attack available.
2. **Ranges, never means.** A median of six is noise wearing a decimal point.
3. **Per-company detail, anonymised, always visible.** Six inspectable rows beat one number a reader must trust.
4. **Every figure carries its `data_quality` label** and a completeness percentage. Already built (W2).
5. **Never annualise, never extrapolate to market size**, and never put top-down SAM arithmetic in the same document as observed data.
6. **Publish what would falsify it** — one paragraph, "this is wrong if X." Free, and the strongest credibility signal available at small N.
7. **Version the methodology and keep a public correction log from Issue 0.** The first correction you publish yourself is worth more than the first ten findings.

Outranking all seven: **an inflated number is the one unrecoverable mistake in the plan** (`14-yc-roadmap.md` §2). If the aggregate lands below roughly $1M, publish the per-company detail and the method, state the sample plainly, and let the letter and the product carry the application.

### 3.5 Distribution plan for each issue — the same eight steps every time

| # | Step | Timing |
|---|---|---|
| 1 | Partners receive it 48 hours early, thanked by name | T−2 |
| 2 | Published on the company's own domain at a permanent URL. **Never gated, no form, no email wall** | T |
| 3 | One-line finding to the full outbound list — the number, the link, nothing else | T |
| 4 | LinkedIn post by CF: the single number, the method link, no adjectives | T |
| 5 | ~15 personal sends (§4.3 has the list shape), each one sentence on why *they* would want it | T, T+1 |
| 6 | FinOps Foundation Slack, correct channel, **link and method only, no pitch, and answer every reply** | T+1 |
| 7 | Hacker News — **only if the issue contains a genuinely new dataset.** Not every issue qualifies. Never "Show HN" | judged per issue |
| 8 | Filed to any open federal docket where it is on-topic — **[VERIFY]** whether CFTC-2026-1850 accepts supplemental submissions after the 20 October close, on its regulations.gov docket page | per issue |

### 3.6 How the report becomes the index

| Stage | Artefact | Governance required |
|---|---|---|
| Now | Issue 0 — a finding, N=6, per-company detail | None |
| Q1 2027 | The quarterly report, N≥20, dispersion ranges per (grade, region, data class) cell | Published methodology, correction log |
| 2027 | Cells with enough prints become **assessments** — labelled assessments, never benchmarks (`01-strategy-teardown.md` scores gate 6 a 1, not a 2, and says so) | Data-sufficiency thresholds, documented input hierarchy (IOSCO P8) |
| Later | The index, v1 — **only when two named anchor institutions will reference it** (`07-go-to-market.md` §9) | Separate legal entity, oversight committee with a member holding no economic interest in venue volume, information barriers, employee-trading prohibition (Tension 5) |

Across that arc the report is **IOSCO P18 in disguise**: a five-year audit trail of published method, accumulated free, starting the week the company had six data points. An administrator who can show four years of public methodology versions and self-published corrections is in a different category from one whose governance annex was written the month before launch.

---

## 4. The CFTC letter as the launch moment

There is no launch. **The filing is the launch** — public, permanent, federal, free and unrepeatable. Docket **CFTC-2026-1850**, RIN **3038-AF77**, 91 FR 54259; received-by deadline **20 October**, filing target **Tuesday 13 October** per `14-yc-roadmap.md` §2 and `11-cftc-comment-letter.md`. This section covers amplification only; the letter's contents, scope discipline and filing mechanics are owned elsewhere and nothing here modifies them.

### 4.1 What is published alongside it

| Publish | Why | Owner |
|---|---|---|
| **The letter**, signed PDF, at a permanent URL on the company's own domain | The docket permalink can lag posting by days; you need a canonical link on Wednesday | CF |
| **A plain-English companion, ~800 words** — the question the Commission asked, what our data shows, what we filed | The letter is written for the Commission; the companion for audiences 1, 2 and 4 | CF |
| **The source table in full, as a public appendix** — every load-bearing claim → figure → primary source → URL → date accessed | The generous, unusual move. It costs nothing (Ç built it in Week 5) and it is very hard to attack a company that hands you its own footnotes | Ç builds, CF publishes |
| **The methodology page** — how the four numbers are computed, measured vs derived vs estimated, and the gaps | The honest version of an index prospectus; it converts sceptical FinOps buyers (W7) | Ç |

**Do not publish:** a press release, a "we are excited to announce," a thread, a logo, a founder quote about the future of AI, or any characterisation of another company's filing.

### 4.2 How to write about it without bragging about a comment letter

1. **The first forty words contain no first-person plural.** Open with what the Commission asked and why it is hard. The company appears in paragraph three, as the party that happened to have data.
2. **Lead with the question, not the filing.** *"The CFTC asked how a compute contract can be standardised when the underlying evaporates every six months"* is a headline. *"We filed a comment letter"* is a press release.
3. **Quote the Commission against itself, not yourself** — the two Federal Register sentences in §1.2 are the entire argument and they are not yours.
4. **Say what you did not answer, and why.** *"We answered five of twenty-three. We have no standing on perpetual futures and no data on it, so we said nothing."* Declared restraint is the highest-value sentence available to an unknown company.
5. **Apply the cold-read test** already in the plan (W6) to the companion post as well as the letter: *does this read as analysis or as a pitch?*

### 4.3 Who it goes to, by name

Roughly sixty personal sends on **Thursday 15 October**, one sentence each, plus the standard re-touch of the full 200-name list.

| Bucket | Who | The sentence |
|---|---|---|
| **The 200** | Every prospect touched since Week 1 | A reason to reply that is not a sales email — the highest-yield outbound day in the eight weeks |
| **Providers** | The Week-4 provider contact; neocloud VP Revenue Ops at CoreWeave, Nebius, Lambda, Together, Crusoe | *"We filed on the compute-derivatives docket; the section on commitment terms concerns your instrument. No ask."* |
| **Index and exchange** | Silicon Data, Ornn, CME and ICE product development | Yes, send it to competitors. Index people read filings, and this is how you get read by the people whose contracts need a reference |
| **Adjacent** | Vectoral (partner, not competitor); the CISPA and LLMmap authors; the Baltic Exchange | Each has a specific reason to care and none is a customer |
| **Press** | Risk.net, Waters Technology, FT Alphaville, The Diff, Odd Lots producers, SemiAnalysis | See §4.4 |
| **Community** | FinOps Foundation staff and Slack; two named FinOps analysts | Method link, no pitch |
| **YC** | The application, and nowhere else | Almost no applicant in any batch has a filing on the permanent record |

### 4.4 Where this is genuinely newsworthy

Be honest about probabilities. Most will not respond; the cost is one email each.

| Outlet / venue | Why it fits | Odds |
|---|---|---|
| **Risk.net / Waters Technology** | A new entrant commenting on a compute-derivatives rulemaking is squarely their beat; they cover dockets as routine | Best on the list |
| **Law-firm client alerts** | The sleeper. Firms summarising the docket list and characterise commenters — your name enters memos read by exactly the right people, permanently, for free | High, and entirely passive |
| **FT Alphaville** | Structurally drawn to an odd filing with a good chart. The dispersion chart is the hook, not the letter | Moderate |
| **The Diff / Odd Lots / SemiAnalysis** | The subject is compute market structure | Low now; materially higher in 2027 with the report behind you |
| **Webrazzi** and the Turkish ecosystem press | A Turkish company filing a substantive comment on a US federal docket is, as far as we can tell, a first — **[VERIFY]** that claim before making it, and **[VERIFY]** the submission path at webrazzi.com | Moderate; reaches audience 3 and future hires, not buyers |
| **The docket itself** | Permanent, search-indexed, cited by other commenters, read by the Commission | Certain — it is the point |

### 4.5 The second free action almost everyone misses

**On 20 October, read every other comment on the docket** — competitive intelligence of a quality not otherwise obtainable (`14-yc-roadmap.md` W8): who filed, what they claimed, what data they had. Then write to two of them, citing their letter. Comment-letter worlds are small and reciprocal, and being the party who read everyone else's filing carefully is the cheapest entry into audience 4 that exists.

---

## 5. The eight-week content calendar

**Four published artefacts, one site page, one methodology page.** That is all, and it is already at the limit of what one non-technical founder can write alongside 200 outbound emails, twelve calls a week and two counsel engagements.

**The assignment is not negotiable: CF writes everything except the methodology page and the source table.** `14-yc-roadmap.md` §1 says Ç spends zero hours on brand and that a week lost to CSS loses the batch cycle. The same rule applies to prose. Ç's total published output in eight weeks is one technical page and one table of sources.

| Wk | Dates | Published | Author | Where | What it is for | CF hours |
|---|---|---|---|---|---|---|
| **1** | 31 Aug–4 Sep | **Nothing.** Domains pointed at a holding page | CF | `exchangeof.ai` | The name and both domains are already locked, so week 1 is thirty minutes of DNS and a one-line holding page — the company name, a contact address, nothing else. There is still no proprietary number, and publishing now means publishing an opinion, which is the one thing this company must not be known for | 0 |
| **2** | 7–11 Sep | **Nothing** | — | — | Same. Join the FinOps Foundation Slack and read for two weeks before posting anything | 1 (lurking) |
| **3** | 14–18 Sep | **Nothing.** Letterhead, signature block and `@exchangeof.ai` mail live on all outbound | CF | — | The name was settled before week 1, so this is thirty minutes of setup, not three days on branding (`14-yc-roadmap.md` W3) | 1 |
| **4** | 21–25 Sep | **Site live** (one page, white, the four blank lines) · **the founding thesis post** | CF | Own domain | The only "we exist" moment. Title is the wedge question, not the company. ~900 words: nobody can answer this question, here is why the answer is not in a billing export, here is what we are doing about it. Every word passes the `07-go-to-market.md` §7.3 lint rule | 5 |
| **5** | 28 Sep–2 Oct | **Nothing.** Drafting | CF | — | The letter (v1) and the dispersion piece are both drafted this week. This is the heaviest writing week and nothing ships from it | 8 |
| **6** | 5–9 Oct | **The price-dispersion piece**, published Monday 5 October | CF | Own domain → HN → LinkedIn → audience 4 sends | Pegged to CME's H100/B200 listing on NYMEX that morning (pending regulatory review; **if it slips, the piece runs anyway and says so — a slipped listing is itself the story**). ~1,200 words on the $2.19–$11.06 spread, the neocloud/hyperscaler median gap, and Ornn and Silicon Data disagreeing on the same GPU on the same day. **This is the one Hacker News attempt in the eight weeks** | 6 |
| **7** | 12–16 Oct | **Tue 13:** file · **Wed 14:** letter + plain-English companion + source table · **Thu 15:** 60 personal sends + re-touch of all 200 · **Fri:** methodology page | CF (Ç: methodology page) | Docket, own domain, LinkedIn, direct | The launch. Publish Wednesday at ~15:00 Istanbul so it lands at US desk-open. Register is analytic, not announcement | 9 |
| **8** | 19–23 Oct | **The number** — *we read N companies' AI bills* — published ~Wed 21 Oct with its method annex and the per-company detail, **and the first closed brokered trade published beside it** — grade, date and price, counterparties anonymised, consent on file | Ç computes, CF writes | Own domain → the 200 → LinkedIn → audience 1 and 4 | Issue 0 (§3.1). Read hostilely by counsel or an outsider before it goes out. **One print is a transaction, not an index: it is labelled a single reported trade and nothing is averaged, extrapolated or called a benchmark** (§9). Then the application, Friday | 7 |

**Total CF writing load: ~37 hours across eight weeks**, concentrated in weeks 5, 6 and 7. That is roughly one working day a week, which is what is actually available. Any proposal that adds a fifth published piece is taking hours from outbound, and outbound is the blocker with no internal owner.

**Deliberately not published in this window:** the grey-market teardown (the seven-provider clause table, the 45.8% substitution audit, the $3,333-for-$59 print). It is the most linkable thing this company will ever write and `07-go-to-market.md` §9 schedules it for December. **It is also the strongest anti-grey-market artefact in the arsenal (§8), so if one thing slips into Week 9, it is this.**

---

## 6. Channels, ranked by expected return for this company

Ranked for **T&E specifically** — trust infrastructure, two founders, zero budget, eight weeks, an ICP of roughly 200 named people. A channel that is excellent for a developer tool can be actively negative here, and two of them are.

| # | Channel | Effort | Realistic payoff in 8 weeks | Do it? |
|---|---|---|---|---|
| **1** | **The CFTC docket** | ~0 marginal (the letter is already being written) | Permanent, indexed, federal; read by exchanges, providers, counsel and a regulator. Nothing else here is unpurchasable | **Yes — it is the plan** |
| **2** | **Direct outbound with a reason to reply** | Already budgeted in `07-go-to-market.md` | ~90% of pipeline. Thursday 15 October is the single highest-yield day in the window | **Yes** |
| **3** | **Own site + own domain** | 4 hours total, one page of text on white | Owns the canonical URL for the letter, the number and the method — and controls what a provider or YC partner finds on searching the name | **Yes** |
| **4** | **LinkedIn (CF)** | 20 min/post, ~6 posts | The Turkish CIO/CFO/procurement audience is genuinely there and nowhere else. Low ceiling, high floor, zero risk | **Yes** |
| **5** | **Communities and Slacks** — FinOps Foundation Slack above all; r/FinOps | 2 h/week, mostly reading | Slow, cumulative, the only place audience 1 gathers voluntarily. **Lurk two weeks, answer three questions, then post once** | **Yes, minimally** |
| **6** | **X/Twitter** | 30 min/week | One narrow bet: audience 4, the market-structure corner — not AI Twitter. Post the dispersion chart and the filing, follow ~50 people, argue with nobody | **Yes, at the minimum viable dose** |
| **7** | **Hacker News** | 1 hour, one shot | The dispersion piece, Week 6, a plain link with a neutral title. **One attempt.** Front page reaches audiences 1, 3 and 4 at once; a bad thread is permanent and indexed. Never "Show HN," never a launch, never the founding thesis post | **Yes — once** |
| **8** | **Regional / Turkish ecosystem press** (Webrazzi et al.) | 2 hours, one pitch | Reaches investors, future hires and the ecosystem — not buyers. The letter is the only story worth pitching; **[VERIFY]** the Turkish-first-on-a-US-docket angle and the submission path first | **Once, in Week 7** |
| **9** | **Substack / a newsletter** | 3 h setup + a cadence you must then hold | **No.** A second brand on someone else's domain, and a newsletter you skip twice is worse than one never started. Capture emails on your own page with a plain form; send four times a year at most | **No** |
| **10** | **Podcasts** | 10+ hours of pitching for a low hit rate | **No, not yet.** Odd Lots, Latent Space and SemiAnalysis are 2027 targets worth waiting for: a pre-product team pitching itself gets ignored; a team with a filed comment letter and two report issues gets booked. **Offer data now, ask for airtime later** | **No** |
| **11** | **Conferences and meetups** | 2–5 days each, plus travel | **No.** FinOps X falls outside the window, a booth costs money this company does not have, and Webrazzi Summit reaches the wrong audience. **One exception:** if an Istanbul FinOps chapter exists or can be founded, a 20-minute talk to a room of actual buyers beats everything above — **[VERIFY]** via the finops.org chapter directory and Meetup | **No, with one exception** |
| **12** | **SEO / content marketing** | Continuous | **No**, and worse than neutral: the keywords in this space ("cheap AI credits," "buy OpenAI credits," "AI credit marketplace") are the grey market's keywords. Ranking for them is an association you cannot undo. Rank for the company name and the method page, nothing else | **No** |

**The channel that is not on the list and matters most: the report a customer forwards internally.** A PDF that travels from a Head of Platform to a CFO to a procurement lead reaches three of the six audiences with no distribution cost and total credibility. Design for forwarding — a cover with one number, a dated calendar, and a method annex that survives being read by a stranger.

---

## 7. The founder-brand question

**The case for.** Fundraising is a people business. YC partners back founders, and one who has read something you wrote arrives at the interview half-convinced. Personal accounts are free, portable and outlive the company, and in eight weeks a personal post will outperform an institutional post from an unknown company by an order of magnitude on every channel except the docket.

**The case against.** In market infrastructure, institutional credibility outranks personal brand and sometimes substitutes for it. Nobody knows who runs the Baltic Exchange's assessment panel, and that is the point: a benchmark depending on a personality has key-man risk written into its governance section. Worse, the founder-brand playbook — build in public, post metrics, share the journey — manufactures exactly the informal, promotional register that `07-go-to-market.md` §7.3 forbids and §8 exists to prevent. And the time competes directly with the 200 emails and the 36 writing hours already committed.

**The resolution, and it is not a compromise.** These two things are true at different times. **Institutional credibility is what wins audiences 1, 2, 4 and 6 — permanently. Personal credibility is what wins audience 3 — once, in October.** The plan should serve both by publishing **company-first with named authorship**: every artefact lives on the company domain, under the company's name, with a human byline, and personal accounts **amplify rather than originate**. CF's LinkedIn post links to the piece; it is not the piece.

**Recommendation and time budget:**

| Founder | Budget | What it buys | Explicitly not |
|---|---|---|---|
| **CF** | **3 hours/week**, all of it inside the 36 hours in §5 | ~6 LinkedIn posts, one X presence at minimum dose, replies in the FinOps Slack. A recognisable name to audiences 1–3 by late October | A daily posting habit. Threads. Commentary on other people's news |
| **Ç** | **Zero until Week 7**, then ~1 hour | Publish the methodology page under his own name; that page is his entire personal brand and it is the right one for a technical founder in this market | Any hour on X, LinkedIn, HN comments, or blogging. `14-yc-roadmap.md` §1 is unambiguous and this is the same rule applied to prose |

Revisit on 24 October. If YC lands, personal audience-building in the US becomes materially more valuable and there will be time for it. Before then it is a tax on the only two chains in the plan with no slack.

---

## 8. Not being mistaken for the grey market

**The risk, stated precisely.** A company that talks publicly about AI capacity and price gets filed mentally alongside the token-resale relays. That cohort is a fraud channel: 40–98% discounts, **45.8% of audited services failing model-identity verification**, malware and credential exfiltration in the router population, supply sourced from stolen cards, industrial free-trial abuse and denial-of-wallet. The association is made in seconds, by exactly the buyers who matter, and **it is not made consciously — which is why arguing against it afterwards does not work.** It has to be prevented at the level of vocabulary.

### 8.1 The words that must never appear in any public copy

`07-go-to-market.md` §7.3 is binding and is not repeated here. These are the **additional** distribution-specific bans, and they belong in the CI lint denylist alongside the existing strings.

| Never | Because |
|---|---|
| **"credits"** as something T&E touches — buys, sells, brokers, moves, holds, resells, transfers | It is the grey market's noun. T&E measures **commitments** and **contracted capacity** |
| **"marketplace," "exchange," "secondary market," "second-hand," "resale," "surplus," "excess capacity"** — in any public copy in these eight weeks | Every one appears on the relay sites. The venue is 12–30 months away; naming it now buys the association and none of the benefit |
| **Carve-out, and it is the only one:** the platform name **Exchange of AI**, the entity name **T&E (Token and Exchange)**, and the domains `exchangeof.ai` / `exchangeofai.com` are exempt from the "exchange" ban wherever they appear **as an identifier**: letterhead, signature block, email addresses, the site, the product, the report cover, the docket filing, the entity name in any contract | The lint runs on prose, not on the company's own identity — without the carve-out the week-1 letterhead fails its own denylist. **The exemption is exact and it is now the most-tested rule in this table: "Exchange of AI" is a proper noun, never a description.** Permitted: *"Exchange of AI measures your committed capacity."* Forbidden: *"our exchange," "the exchange we operate," "trade on our exchange," "an exchange for AI capacity."* **The CI lint therefore allows the exact string `Exchange of AI` and still rejects `exchange` as a common noun** — a capitalised proper noun is a different token from a lowercase one, and the rule is enforceable precisely because of that |
| **"cheap," "discount," "% off," "wholesale," "bulk," "arbitrage," "spread capture," "savings"** | Price-led language is the relay register. Show the customer's own number instead |
| **"unused API credits," "expiring credits," "startup credits"** as inventory | The exact phrases the broker sites optimise for. Do not use them, do not rank for them, do not accept inbound from them |
| **"guaranteed," "risk-free," "instant," "no KYC," "anonymous"** | Trust vocabulary used by parties who have none |
| Everything already in `07-go-to-market.md` §7.3 — "lock in today's price," "your credits appreciate," "returns," "yield," "save 30–70%," "your auditor will require this," "traders on T&E made X%" | Three manufacture Howey evidence in the company's own words; the fourth is corrected by a Big Four partner in the first meeting |

### 8.2 The language that replaces it

Four sentences, used verbatim, everywhere:

- *"We read your own billing data, read-only, and tell you what you committed to and what expires."*
- *"No credits move. No keys move. We never hold your money and we are never in the payment chain."*
- *"Where capacity does clear, the provider delivers to the buyer under the buyer's own agreement."*
- *"We measure, we publish the method, and we name what we cannot measure."*

### 8.3 The proof points — five, all free, all already being built

| Proof | Where it appears | Why a relay cannot fake it |
|---|---|---|
| **Read-only scopes named per provider, and a connect flow that refuses write-capable credentials** | Product and site | A relay needs write access by construction |
| **One-click revoke that visibly works, plus an audit log of every read** | Product screen, 90-second demo | It is a screen, not a sentence |
| **DPA, named sub-processor list and security pack, offered before they are asked for** | Day one with every partner | A relay is an undisclosed sub-processor and cannot produce an Article 28 DPA at all |
| **The published methodology page** — measured/derived/estimated/unmeasurable, with named gaps | Own domain, Week 7 | Publishing your own weaknesses is the one credibility move nobody counterfeits cheaply |
| **The CFTC filing** — signed, named entity, public business address, permanent | The docket | Nobody running a grey channel files a signed document with a federal regulator under their own name |

### 8.4 Three public commitments worth making in writing

1. **"We do not buy, sell, broker or hold provider credits or API keys, and we never will under this business model."** One line on the site, permanently. It answers the first question every buyer has.
2. **"We refuse inventory we cannot trace."** Publish the refusal rule now, years before the venue: KYB on every seller, provenance attestation on every listing, no anonymous supply ever, and a listing more than 60% below the prevailing reference for the same grade, region and data class presumed stolen. **State the baseline every time** — "60% off list" is not a signal at all, because legitimate prepaid acquisition already sits near 0.30× on-demand list.
3. **Publish the grey market's own numbers, in public, with sources.** The strongest single move available and nearly free: the seven-provider clause table, the 45.8% substitution audit, the $3,333-for-$59 print, the one-in-six fraudulent signups. **The company that publishes the fraud data is not the company you suspect of being part of it.** That is the teardown post in §5, and it is the first thing to pull forward if a week frees up.

### 8.5 The operational rule

**Log every inbound offer to sell credits, and decline in writing.** They will arrive; the site will attract them. A dated refusal log is a compliance artefact, a future dataset, and — if it ever matters — evidence. Never reply informally, never on WhatsApp, never "not right now."

---

## 9. What not to do

Every item below is defensible somewhere. All are wrong for this company, at this stage, and each will be proposed on a Wednesday by whichever founder is avoiding something harder.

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

## 10. Metrics

The five-row Friday spreadsheet in `14-yc-roadmap.md` §1 is sacred and **nothing is added to it**. Distribution gets a separate three-line block, reviewed inside the same Friday 45 minutes and never allowed to grow.

### 10.1 The three numbers, weekly

| # | Metric | Definition | Why this one |
|---|---|---|---|
| **1** | **Conversations opened by something we published** | Replies, inbound emails and meeting requests that name a specific artefact — the post, the letter, the number. Ask *"how did you come across us?"* on every first call and write down the answer verbatim | The only honest measure of whether publishing is doing anything. If the letter opens 20 conversations, distribution is working; if it opens two, the register is wrong, not the reach |
| **2** | **Named-account penetration** | Of the 200-name list, how many have had a real exchange — reply, call, or forwarded to a colleague | Distribution here is not a funnel, it is a fixed roster of ~200 people. This is the completion percentage |
| **3** | **Citations and institutional pickups** | Anyone with standing who references the letter, the method or the number: a law-firm alert, another commenter, a journalist, an analyst, a provider's deck, an academic | The leading indicator of the index having a constituency. It is worth more than any traffic number and it compounds |

Two more, reviewed monthly rather than weekly: **report forwards** (ask each partner *"who else has seen this?"* — the answer is the real reach) and **inbound from audiences 4 and 6** (an unsolicited email from an exchange, an index vendor or a provider's commercial team is the highest-value event on this page).

### 10.2 The vanity metrics — ignore these explicitly

Named so that nobody quietly starts optimising for them. **None of these goes on any dashboard, in any review, or in the YC application.**

| Ignore | Because |
|---|---|
| Impressions, reach, views | Measures how many people did not act |
| Followers and subscriber counts | Buys nothing from a roster of 200 named people |
| Hacker News points and comment volume | A high-scoring thread with the wrong top comment is a net negative |
| Page views and time on page | A single CFO who forwards the PDF outranks ten thousand readers |
| Likes and LinkedIn "engagement" | Rewards the informal register this company must not have |
| Press mentions without a named reader | A mention nobody in the six audiences saw did not happen |
| Newsletter open rates | There is no newsletter |
| Anything described as "brand awareness" | Unfalsifiable, and therefore the exact opposite of everything else in this plan |

**The one-line test, applied every Friday:** *did anything we published this week put proprietary data in front of someone who decides things?* If the honest answer is no for two consecutive weeks, stop publishing and spend the hours on outbound — which was the higher-return channel the whole time.

---

*Companion to `07-go-to-market.md` (the sales motion, the ICP, the target list and the binding forbidden-words policy), `14-yc-roadmap.md` (the eight-week plan this fits inside), `01-strategy-teardown.md` (the four layers and the index endgame) and `../research/00-digest.md` (every fact cited above). Turkish and regional details that could not be verified from primary sources are marked **[VERIFY]** with the method to confirm them.*
