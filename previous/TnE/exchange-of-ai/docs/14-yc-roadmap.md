# T&E — The 8-Week Roadmap to YC-Ready

**Platform:** **Exchange of AI** · `exchangeof.ai` · `exchangeofai.com` — **Company:** T&E (Token and Exchange), the holding entity, never marketed. Naming architecture: `15a-naming.md` Decision.
**Prepared:** 26 August 2026 · **Revised:** 26 August 2026 (V3)
**Governing strategy:** `../diger/01-V3-the-flywheel.md`. Externally the company is one sentence — **T&E builds the price of compute** — with three activities that are the method, not the product line.
**Covers:** Monday 31 August 2026 → Friday 23 October 2026
**Team:** Çağan (technical, writes all the code) and one non-technical cofounder — referred to below as **Ç** and **CF**
**Starting position:** zero code, zero brand, zero customers, zero revenue, zero entity
**Hard external date inside the window:** CFTC docket CFTC-2026-1850 closes **20 October**. We file **13 October**.

> Read §0 and §1 once. After that, work from §2 for the current week and §8 for what is outstanding. Nothing else in this document needs to be re-read.

**Confirm in Week 1, before anything else:** the exact application deadline for the batch you are targeting, on ycombinator.com. Every date below is anchored to submission on Friday 23 October. If the real deadline is earlier, compress from the front — the CFTC filing date does not move, so weeks 1–6 absorb the compression, not week 7.

---

## 0. The definition of done

"YC-ready" is not a feeling and not a document. It is these **five** facts, each true or false on Friday 23 October, with no interpretation required.

**Fact 5 is new, and it is the one that changes the pitch.** V3 §3 and §6 add **one closed brokered trade — the first print** — to the bar, and it outranks everything else on this list for what it does to the story. Three connected design partners and a published number say *"we measure things."* One closed trade says **"we cleared a trade and published the price."** That is the difference between describing a plan and describing a market, and it is available to a two-person team in eight weeks because **a print does not require software.** It requires a phone, a stranded commitment, a counterparty who needs capacity, and the provider's written consent for that one deal — a commercial conversation, not a policy change. Which is why desk outreach starts in **week 1**, before any product exists (§2).

| # | The fact | How it is falsified |
|---|---|---|
| **1** | **Three companies have handed us read-only access to their AI billing surface, data is flowing, and each has received a written report with four numbers in it.** | Count the tenants with ≥30 days of ingested history and a delivered PDF. Two is not three. A signed NDA with no credentials is zero. |
| **2** | **One hard number exists, computed bottom-up from those companies' own data:** *"We read the AI bills of N companies. They hold $X of committed AI spend they are on track not to consume. The nearest tranche dies on date D."* | Every term traceable to a source line in a tenant's ingest. If any part is extrapolated from a market estimate, the number is void. |
| **3** | **The CFTC comment letter is filed, on the public docket, under the company's name, with a tracking number and a permalink.** | The permalink resolves. Filed by an individual with no entity and no title does not count. |
| **4** | **A working product can be shown to a stranger in 90 seconds — connect, four numbers, expiry calendar, PDF.** | Someone who has never seen it operates it unaided while you say nothing. A recorded walkthrough plus a live instance both exist. |
| **5** | **One closed brokered trade. Any size. The first print.** Two counterparties, a price both sides agreed, the provider's written consent for that transaction, and documentation good enough to enter the index as a concluded arm's-length transaction. | Both sides signed, or it did not happen. An LOI is not a trade. A verbal agreement is not a trade. An internal reallocation inside one customer's own business units is real Desk revenue but is **not** an arm's-length print and does not count against this fact. |

**This list and `../diger/01-V3-the-flywheel.md` §6 are the same five facts, and V3 §6 says so.** An earlier draft of V3 carried *"Delaware entity incorporated"* in the fifth slot; it does not any more, and if any document still shows that version it is stale — **this document is the operating plan and it governs.** The five facts are the three design partners, the number, the CFTC letter filed, a working product demonstrable in 90 seconds, and one closed brokered trade — all five falsifiable by two people inside the window. **Delaware is not an eight-week bar.** It is a week-1 question to counsel — what entity signs the filing, and what the first cash-settled contract will require — with an incorporation target of **month 6–9**, before the first cash-settled contract and not before (V3 §5). That is why §4 forbids *"incorporation beyond what counsel says the filing requires"*: the two statements are the same rule, not a contradiction. If counsel says the 13 October filing needs a US entity, incorporate that week and nothing more.

**A strategy document is not traction and must never be sent to YC.** The eighteen documents in `docs` are internal working material — how you know what to build, not evidence that you built it. A partner reading a ~177,000-word teardown from a pre-product team concludes the team writes instead of shipping, which until 31 August is true. Five things leave the building: the product, the reports, the number, the letter, the application.

### Where I would argue with this definition

**Fact 1 is the right shape but the wrong emphasis.** What YC tests is whether anyone was willing to be inconvenienced for you. The load-bearing part is not the number three, it is *the finance signatory attending the readout* — a CTO who grants a key and never reads the report is a demo, not a partner. Make their attendance a condition of delivering the report.

**Fact 2 needs a bigger N than three.** Three companies give a denominator any hostile reader dismisses. Run more free assessments than you have partners — a one-shot read of a billing export from a company that will never buy is still a data point, and it costs a connector you had already written. Target **N ≥ 6** even if only three become partners. Below roughly **$1M**, do not lead with it: publish the per-company detail and the method. A small honest number beats a large soft one.

**Fact 4 is two artefacts, not one.** The 90-second walkthrough is a screen recording used in BD and in the application. The **YC video is a separate one-minute founders-on-camera piece.** Both get shot; neither substitutes for the other.

**Fact 5 is the highest-variance item on the list and the highest-value one.** It depends on two counterparties and a provider, none of whom are controlled from inside this building, so it can fail for reasons that are nobody's fault — which is exactly why outreach starts on day one rather than after the product exists. Two disciplines make it survivable. **Work the desk pipeline separately from the design-partner pipeline**: they overlap but they are not the same list, because a company with a stranded commitment and no interest in a subscription is a perfectly good first counterparty. And **take the smallest deal that closes.** Size is irrelevant here; existence is the whole point, and a $40k reassignment that both sides sign is worth more than a $2M deal still in legal on 23 October. If the print lands, it is the first line of the application and the carrier of Slide 10 (`10-yc-application-and-pitch.md`).

**Track hours-to-close from the first conversation.** The objection this work attracts is *"isn't this consulting?"*, and the only answer that survives is a trend line: does the tenth deal close cheaper than the first? It cannot be backfilled, it costs two fields per engagement, and the scripted answer is in `07-go-to-market.md` §7.4, objection 9.

**The sixth fact I would add if it were achievable:** a paying customer. It is not, honestly — a scan opened in week 3 reports in week 6 and converts at best in week 8, one signature under maximum time pressure. Treat a paid order or written intent as **upside, not the plan.** If one arrives it is the strongest line in the application.

### Explicitly not on the list

Revenue. A pitch deck. A venue. An index. A matching engine. A brand system. A funding round. A team. Any of these appearing in week 5 is a symptom; §4 names it as one.

---

## 1. The two-founder split

The organising constraint of the entire plan. Two people, eight weeks, six tracks. It works only if the tracks run **in parallel and never wait on each other**, which means the split must be absolute and unpleasant to violate.

### Who owns what

| Track | Owner | Never touched by |
|---|---|---|
| **Build** — connectors, normalisation, forecast, spread engine, PDF, demo | **Ç** | CF, at all, including "just this one copy change" |
| **Sell** — list, outbound, calls, NDAs, credential handover, readouts, references | **CF** | Ç, except as the technical voice on a call CF has already booked |
| **Desk** — the 30-name desk list, desk outreach, counterparty search, provider consent, papering the first print | **CF** | Ç. Desk delivery work never draws on build hours (§4) |
| **Brand** — name, domain, one-page site, the letter's published register | **CF** owns; Ç provides zero hours | Ç. See below. |
| **Legal** — counsel selection, engagement, scheduling, the marketing-constraints policy, entity | **CF** | — |
| **Story** — the source table, the CFTC letter, the number, the application, the video | **Ç** drafts the source table and the number; **CF** drafts the letter and the application; both sign off | — |

**The one shared artefact:** a single spreadsheet, five rows, updated Friday. Emails sent · calls held · tenants connected · reports delivered · days to CFTC filing. Nothing else goes on it. If a number did not move this week, the Friday review is about why, not about what is next.

### What each founder must never do

**Ç must never:**
- Spend an hour on landing-page CSS, logo, colour, font, or "we" versus "T&E" on the site. **Week 3 spent on CSS is the single most common way a technical founder loses a batch cycle.** The site is one page of text on white. If it looks unfinished, that is correct for week 4.
- Build a connector no partner has asked for. The matrix in `05-prd.md` §2.2.1 has eleven sources; you will ship three or four, in the order partners arrive.
- Build a dashboard before a PDF. The first three reports are PDFs generated from a template. A CFO does not log into tools (`05-prd.md` §2.1, Persona C).
- Take a sales call CF has not qualified, or refactor. Nothing in this codebase needs to survive January.

**CF must never:**
- **Wait for product to start selling.** The ask is a read-only key and thirty days, deliverable on day one with nothing built. The product fulfils the promise; it does not justify making it. Every week CF waits for a demo is a week of pipeline missing in week 6.
- Promise a feature. The only promise is: four numbers, in writing, in thirty days, free, read-only, revocable in one click.
- Use any forbidden phrase from `07-go-to-market.md` §7.3, in any channel including WhatsApp: "lock in today's price," "your credits appreciate," "save 30–70%," "your auditor will require this." Three manufacture evidence in a securities analysis; the fourth gets corrected by a Big Four partner in the first meeting.
- Negotiate price during the free assessment. There is no price yet. Pricing conversations start at the readout.
- Book a meeting Ç must attend without three business days' notice.

### The weekly ritual

Two fixed meetings. Both have a hard stop. Neither is a status update.

- **Monday 09:00, 30 minutes, standing.** Each founder states: the one thing that ships this week, the one thing that could block it, and what they need from the other. Anything not stated Monday is not this week's work.
- **Friday 17:00, 45 minutes, seated.** The five numbers. Then the ship review: what actually shipped, demonstrated live, not described. Then one decision — what is being cut from next week. **Every Friday cuts something.** A week that cuts nothing is a week that did not confront the calendar.
- **A five-minute call at 18:00** only if something is on fire.

**Decision rule.** The founder who owns the track decides immediately; the other implements without relitigating. On direction rather than execution, the tiebreak is **whichever option produces a falsifiable fact soonest** — not the better option, the faster-to-be-proved-wrong one. Eight weeks and no information; buying information beats being right.

---

## 2. Week by week

One theme, two task lists, one thing that ships by Friday, one metric, one failure signal. **The failure signal is not advisory:** if it fires, Friday becomes a re-plan and Monday's plan is rewritten. Calendar: 30 August (Zafer Bayramı) is a Sunday, 29 October (Cumhuriyet Bayramı) falls after the window. No working days are lost.

---

### Week 1 · 31 Aug – 4 Sep · **Foundations, counsel, and forty conversations**

Nothing here is impressive and everything is a dependency. The two longest lead times in the plan — counsel and pipeline — both start Monday morning, not when they are needed.

**Ç — build**
1. Repo, one service, Postgres, a single tenant model. Deploy target: one small VM or Fly.io. No Kubernetes, no microservices, no queue you did not need on Monday.
2. **Connector 1: OpenAI Admin API**, scopes `api.usage.read` and `api.costs.read` only. **Connector 2: Anthropic Admin API**, usage and cost endpoints. These two first because they need nothing enabled customer-side — a key is handed over and data arrives. AWS CUR and GCP BigQuery both need customer configuration, and GCP gives **no history before the day the export is switched on.**
3. The **commitment-terms entry form**: amount, currency, start, end, rollover treatment, true-up rights, overage rate, model lock, minimum draw, plus Order Form PDF upload and an `unverified` flag. **There is no API for commitment terms at any provider** — this form is permanent, not a stopgap.
4. Ingest idempotency from day one — rows keyed `(source_id, source_line_id, statement_version)`, never `UPDATE` a raw row. AWS restates for three days, GCP restates credits; retrofitting means re-ingesting everything.
5. **The marketing-constraints lint rule in CI.** String denylist over every user-facing surface: `lock in`, `appreciate`, `returns`, `yield`, `investment`, `guaranteed savings`, `save 30`, `auditor will require`. Build fails on match. Two hours, and the cheapest legal artefact the company will own.
6. Read **Docket CFTC-2026-1850 (91 FR 54259)** end to end, all 23 questions. Mark the twelve that can be answered with data T&E will actually hold by 9 October — the drafted letter in `11-cftc-comment-letter.md` answers 1(a), 1(c), 1(e), 1(f), 1(g), 2(a), 2(b), 2(d), 2(f), 2(g), 3(c) and 3(d), and takes no position on 4(a)–(b). Answer nothing else.

**CF — sell, legal, brand**
1. **Build the 120-name target list**, seeded from `07-go-to-market.md` §5 waves 1–3 (which names ~25) and extended to 120 on the same criteria. **The list then grows ~40 names a week from week 2, which is why week 7 re-touches ~200 contacts rather than 120.** Columns: company, the four target titles, warm path (and via whom), evidence of a commitment rather than pure on-demand spend, wave, status. **Warm paths get worked first, always.**
2. **Send 40 emails.** Wave 1 plus the top of Wave 2. The exact text is in §5. Sent means sent, not drafted.
3. **Retain counsel — two engagements, both this week.** (a) Turkish counsel on the payments/e-money perimeter under Law 6493 and MASAK, and on what entity signs a US regulatory filing. (b) A US derivatives firm, **defined scope, fixed fee**, for the comment-letter review. One question decides the US engagement: *"Can you turn a five-page review in five business days in the first week of October?"* If no, that firm is wrong however good. **Keep a named second firm warm.**
4. **Write and sign the marketing-constraints policy.** One page, both signatures, dated, binding on every channel including private messages. Text is in `07-go-to-market.md` §7.3; do not improve it.
5. Draft the standard pack: mutual NDA, read-only credential request naming the exact scope per provider, one-page DPA, sub-processor list. **Ready before the first bank conversation, not after it.**
6. Put the CFTC letter's signing-entity question to Turkish counsel on Monday. It is a week-1 question because it has a week-7 deadline.
7. **Open the desk. This week, in parallel with everything above, and before any product exists.** Fact 5 in §0 is one closed brokered trade, and **a print does not require software** — it requires a holder of a stranded commitment, a counterparty who needs the capacity, and the provider's written consent for that one deal. Build a **second list of 30 names** alongside the 120: companies with a *near-term expiring* commitment (the shorter the fuse, the more motivated the seller) and companies actively buying capacity who would take a discounted assignment. They overlap with the design-partner list but are not the same list — **a company that will never buy a subscription is still a perfectly good first counterparty.** Send **15 desk emails** this week. The ask is different from the Register ask and must not be blended with it: *"you have capacity you're going to lose; we think we can find someone who needs it and get your provider to sign off on the transfer. No recovery, no fee."*
8. **Take the smallest deal that closes.** Size is irrelevant to Fact 5; existence is the whole point. Instrument **hours-to-close** and **cost-to-onboard** on every engagement from the first conversation — they cannot be backfilled, and they are the only answer to *"isn't this consulting?"* (`07-go-to-market.md` §7.4, objection 9).

**Ships by Friday 4 Sep:** two connectors ingesting Ç's own OpenAI and Anthropic organisations · commitment-terms form · CI lint rule green · 40 emails sent · **30-name desk list and 15 desk emails sent** · two counsel engagements signed or two proposals in hand · the signed marketing-constraints policy · the 120-name list.

**Metric:** 40 emails sent, ≥6 replies, ≥3 calls booked for week 2. **Desk: 15 emails sent, ≥1 stranded commitment identified with a named expiry date.**

**Failure signal:** **fewer than two replies from forty emails** — a copy signal, not a market signal. Rewrite the subject line and the ask before sending the next forty; never send the same email to a fresh list. Second: **no US firm will commit to an early-October turnaround.** Solve it this week or the week-7 filing is already at risk.

---

### Week 2 · 7–11 Sep · **First partner connected**

**Ç — build**
1. **Build the connector the first partner actually has, not the matrix.** Azure: Cost Management Reader at billing-profile scope plus `ReservationUtilizationSummaries`, the only real utilization percentage any provider exposes. AWS: cross-account IAM role with `ExternalId` reading CUR 2.0 Parquet from S3. GCP: the connect flow must detect that the detailed export is off and print the exact console steps, because **there is no backfill**.
2. Normalisation to the four output numbers: committed spend and expiry schedule · projected consumption · projected stranded value and the date it dies · effective realised price per unit of capability.
3. The **expiry timeline** view — one row per commitment tranche, dated. This is the single screen that produces the reaction.
4. `data_quality` enum on every derived figure (`measured` / `derived` / `estimated` / `unmeasurable`) plus a completeness percentage, printed on every output. This is what makes the report survive a hostile read.

**CF — sell**
1. **Twelve wedge calls.** Open every one with the question and then stop talking: *"How much AI commitment do you hold, when does it expire, and can you tell me today how much of it you'll strand?"* The pause is the product. Do not fill it.
2. Convert to **three signed NDAs and one credential handover.**
3. **Send the second forty emails.**
4. Open the **Stripe risk conversation** by email, under NDA. A "no" at month eighteen is worse than a "no" at month two, and Stripe now owns OpenRouter. One email and a calendar invite — not a build dependency.
5. Book the week-4 provider meeting now, and start the Azure CSP paperwork — indirect-reseller status needs **$1,000 of trailing-12-month CSP revenue** and is the cheapest legitimate resale licence in existence.

**Ships by Friday 11 Sep:** partner #1's real production billing data in the system, backfilled as far as the source allows, with the four numbers computing — badly is acceptable, absent is not.

**Metric:** 1 connected tenant with ≥90 days of history. 80 emails cumulative. ≥12 calls held.

**Failure signal:** **nobody hands over a read-only key within ten days of a good call.** The ask is too large for the trust available. Fall back at once to the escape hatch — a signed upload URL and a CSV or Parquet billing export. Every enterprise has a spreadsheet; ingest it rather than lose the partner. Never spend a second week arguing about credentials.

---

### Week 3 · 14–18 Sep · **T&E Register v0 shipped, report #1 delivered**

**Ç — build**
1. **Stranding forecast v0.** Consumption baseline over the observation window, projected against each commitment to its expiry date, with a confidence band and a stated method. The band is not decoration: an unbanded forecast on 20 days of data is a lie with a decimal point.
2. **Price-spread engine v0, alongside the forecast and not after it.** Committed effective rate versus current market rate for equivalent grade, region and data class across the remaining term. This is the priority change from `13-resolving-the-open-tensions.md`: the forecast answers *how much will you fail to consume*, the spread answers *is what you are paying above the market*, and the second is what attaches to a mandatory accounting question later. Same ingest, same dataset — a day of extra work now, a rebuild in month six if skipped.
3. **PDF report generator.** Cover carries one bold number: projected stranded value and the date it becomes worthless. Then the dated expiry calendar, one row per tranche; consumption versus commitment; effective realised price normalised across providers; and a recoverable-value estimate naming three routes — restructure with the provider, reallocate internally, accept the loss. **No fee, no urgency, no percentage claim on that last page.**
4. Methodology version stamped on every PDF. Named gaps listed explicitly.

**CF — sell**
1. **Deliver report #1 in a 60-minute readout with the finance signatory in the room.** A condition, not a preference — if finance cannot attend, move the readout. The report's function is to put the person who signed the commitment and the person who consumes it in one room, often for the first time.
2. Get partners **#2 and #3** to credentials.
3. **Forty more emails** — Wave 2 remainder and the opening of Wave 3 banking and telco, which are opened early precisely because they are slow.
4. Brand: **the name and domains are already locked — T&E (Token and Exchange), `exchangeof.ai` and `exchangeofai.com`.** What is left this week is confirming the Turkish trademark register is clear and putting the letterhead, signature block and mail addresses into use on all outbound. **Thirty minutes, not three days.** No logo work.

**Ships by Friday 18 Sep:** **T&E Register v0** — connect a source, ingest, compute four numbers, export a PDF. Report #1 delivered and read out.

**Metric:** 1 report delivered · 3 tenants connected or in handover · 120 emails cumulative.

**Failure signal:** **report #1 consumes more than five days of Ç's time** — that is a consultancy with a database attached. Automate whatever ate the time before partner #3's report, even at the cost of the week-4 build.

---

### Week 4 · 21–25 Sep · **First provider conversation. Brand and site live.**

**Ç — build**
1. Multi-tenancy hardening: per-tenant credential isolation, an audit log of every read, **one-click revoke** that visibly works. The CFO's question — *"what happens to our data if you disappear"* — is answered by a screen, not a sentence.
2. Connect flow with **scope verification**: if a credential carries write capability, refuse it in the UI and print the exact narrower role to create. A feature, not friction.
3. **Cut the 90-second demo, v1.** Screen recording, no face, no music: connect → expiry timeline → four numbers → PDF. Time it. Over 90 seconds, cut a step, not the narration.

**CF — brand, provider, sell**
1. **Site live by Friday.** One page. White background. The hero is the four blank lines from the wedge conversation:

   ```
     1. Committed AI spend, all providers                  $ ______
     2. Expiry date of the nearest tranche                   ______
     3. Projected consumption against it                  $ ______
     4. Projected stranded value, and the date it dies    $ ______ / ______
   ```

   Then one paragraph, then a form that says *"read my AI bill."* Every word passes the lint rule. No savings percentage anywhere on the page, ever.
2. **First provider conversation.** Microsoft or a Turkish Azure distributor is the cheapest first call. **Lead with the second argument, not the first:** a public reference price shortens their enterprise sales cycle, because the customer's CFO can finally justify a $50M commitment to their board. Silicon Data's CEO made that argument inside CME's own press release — you are quoting their side, not pleading yours. Transferability comes second; it asks them to give something up.
3. Submit the **Azure CSP indirect-reseller** application.
4. Forty more emails. Partners #4 and #5 into qualification.
5. Security pack final — DPA, sub-processor list, questionnaire responses — **before** the first bank meeting, not in response to it.
6. **Desk: both sides of one deal identified, and the provider consent conversation opened.** By the end of week 4 there must be a named holder, a named counterparty, an indicative price and a request in front of the provider's account team for written consent to that specific transaction. **Consent is asked for one deal at a time — it is a commercial conversation, not a policy change**, and the person who can say yes is usually the account executive who owns the renewal, not legal. Frame it as what it is: this transaction raises the probability that commitment renews.

**Ships by Friday 25 Sep:** the site · the 90-second demo recording · one provider meeting held and written up · three tenants connected · **one desk deal with both sides named and provider consent requested in writing.**

**Metric:** 3 tenants connected · 2 reports delivered · 160 emails cumulative · 1 provider meeting · **1 desk deal at consent stage.**

**Failure signal — the hardest stop in the plan:** **zero design partners connected by Friday of week 4.** Building stops Monday. Both founders sell for five straight days: no code, no site, no letter. The plan cannot recover from a week-6 start on partner #1, and every other artefact is downstream of data flowing.

---

### Week 5 · 28 Sep – 2 Oct · **The letter drafted, the source table built**

**CME's H100 and B200 rental index futures list on NYMEX on Monday 5 October**, pending regulatory review — the top of week 6. It is a real, citable event for both the letter and the outbound. Write the reaction before it lands.

**Ç — story and build**
1. **The source table.** Every load-bearing claim → figure → primary source → URL → date accessed → sample size. It is the letter's real asset and is reused verbatim in BD, objection handling and the application. **Kill any claim whose source will not survive a hostile read** — a provider's legal team, Touchmark and possibly a YC partner will all read the filing.
2. Begin the `price_point` table: every observed effective rate from every tenant, dated, with grade, region and data class. The first row of what becomes the index, and what makes the week-8 number defensible rather than assertive.
3. Build the **cross-tenant roll-up** that produces fact 2 — total committed, total projected stranded, earliest expiry — with a per-tenant breakdown that never leaves the building.

**CF — sell and story**
1. **Draft the CFTC letter, 1,500–2,500 words**, answering only the twelve questions marked in week 1. Rules from `11-cftc-comment-letter.md` §2, all load-bearing: **ask for nothing** · describe no product that sounds like it needs registration · claim no market you do not operate · overstate neither size nor data · **it is not a marketing document.** Week-6 test: if a cold reader mentions the product, cut more.
2. Partners **#4 and #5** into scan. Forty more emails.
3. **YC application v0 — every question answered badly, one sitting, ninety minutes.** The point is to find the holes while three weeks remain to fill them. The ones that will hurt: *what have you built*, *how do you know people want this*, *what is your unfair advantage*. The bad answers are the week-6 and week-7 backlog.

**Ships by Friday 2 Oct:** letter draft v1 · the complete source table · YC application v0 · five tenants connected or in scan.

**Metric:** letter drafted · 3 connected + 2 in flight · 200 emails cumulative · 3 reports delivered.

**Failure signal:** **more than three load-bearing claims fail source verification.** The thesis is thinner than assumed. Re-scope to the two questions answerable from your own tenant data — a short letter on primary evidence is stronger than a long one on secondary sources, and materially safer.

---

### Week 6 · 5–9 Oct · **Counsel review**

**Ç — build**
1. **Freeze the feature set Wednesday.** After that, hardening and demo polish only.
2. Drive **time-to-first-number** — credential handover to four numbers — below **72 hours**. It decides whether the company can run more scans than it has founders, and it is the metric worth volunteering to a YC partner.
3. Run the aggregate number engine and look at the output. If it is embarrassing, that is week-6 information rather than week-8 information, which is the whole reason it is built now.

**CF — legal and story**
1. **Send the letter to counsel on Monday 5 October at the latest.** Ask three specific questions, never "please review": (i) does anything here describe activity that would require registration, or prejudice our position under CEA §2(c)(2)(D) or the forward exclusion; (ii) does anything overstate our operational status or our data; (iii) does anything create defamation or unfair-competition exposure as to a named or identifiable third party.
2. **Cold read** by someone outside the company who has not seen any of it. One question to them: *does this read as analysis or as a pitch?*
3. Resolve counsel comments as they arrive. **Do not accept an edit that converts the letter into a petition.** If counsel proposes an ask, decline it and explain why — a comment that requests relief is a regulated entity's letter, and T&E is not one.
4. Confirm the signing entity and the **public business address**. Everything filed is published verbatim, permanently, unredacted and indexed. No home address; use a role mailbox.
5. YC application v1, written properly, from the source table.
6. Two more reports delivered.

**Ships by Friday 9 Oct:** letter v2 with counsel comments resolved · final PDF produced · signing entity and address confirmed · YC application v1.

**Metric:** counsel turnaround confirmed and comments received · 4+ tenants connected · time-to-first-number under 72 hours.

**Failure signal:** **counsel silent past Thursday 8 October.** Escalate the same day by phone, offer a rush fee, and if nothing by Friday close engage the second firm kept warm since week 1 for a weekend read. **Filing without a legal review is not one of the options** — this is a signed, dated, permanent, public statement inside a live federal proceeding about the company's own market.

---

### Week 7 · 12–16 Oct · **File the letter. Tuesday 13 October.**

The one immovable week. The margin is deliberate: 13 October leaves four clear business days before the 20 October receipt deadline — Wed 14, Thu 15, Fri 16, Mon 19, and the DATES paragraph is unqualified.

**CF — file, then publish**
1. **Tuesday 13 October: file.** Method: regulations.gov. Document identifier **CFTC-2026-1850-0001**, docket **CFTC-2026-1850**. The submission must specifically reference the title *"Request for Comment on the Listing of Compute Derivatives Contracts"* **and RIN 3038-AF77** — both in the form's subject line and in the letter's Re: line. Attach the letter as a signed PDF on letterhead with a named individual, title, entity and contact details; paste a short summary into the comment box so the substance is machine-searchable. **Capture the comment tracking number immediately and store it in two places.**
2. **Wednesday: publish.** Register matters more than reach — a short analytic post (here is the question the Commission asked, here is what our data shows, here is the letter), not an announcement. Then LinkedIn, same register.
3. **Thursday: re-touch the entire outbound list.** Two hundred contacts who now have a reason to reply that is not a sales email — the highest-yield outbound day in the eight weeks. Also to the week-4 provider contact, and to Vectoral, who fingerprint and block resale traffic and are a potential partner rather than a competitor if your inventory is legitimate.
4. **Friday: confirm posting.** Posting can lag submission by several days; the tracking number is the receipt in the interim. Capture the permalink when it appears.

**Ç — build**
1. Cut the **final 90-second demo** from the frozen build.
2. Publish the **methodology page**: how the four numbers are computed, what is measured versus derived versus estimated, what the gaps are. It converts skeptical FinOps buyers and it is the honest version of an index prospectus.
3. Nothing else.

**Ships by Friday 16 Oct:** letter filed, tracking number captured, published in three channels, re-touch sent to the ~200 contacts touched to date, permalink captured or pending.

**Metric:** tracking number in hand by 13 Oct · ≥20 conversations re-opened from the publish.

**Failure signal:** **the regulations.gov submission does not produce a tracking number.** Do not retry tomorrow. Refile the same day by mail to Christopher Kirkpatrick, Secretary of the Commission, CFTC, Three Lafayette Centre, 1155 21st Street NW, Washington DC 20581 — **and** by courier to the hand-delivery address. Redundancy costs a courier fee. Missing a receipt deadline costs the asset.

---

### Week 8 · 19–23 Oct · **The number, the application, the video**

The CFTC deadline passes Tuesday 20 October with the letter already filed. Check the docket that day for who else filed and what they said — competitive intelligence of a quality not otherwise obtainable, and some of it may change the application.

**Ç — the number and the demo**
1. **Compute the aggregate number** and write its methodology note: N companies, total committed AI spend read, total projected stranded, earliest expiry, data-quality mix, named gaps. Every term traceable.
2. Have counsel or a hostile outsider read it first. The failure mode is not being wrong, it is being imprecise in a way a competitor can quote back.
3. Final demo deployed. **A YC partner clicking a link sees a real product within ten seconds** — no signup wall, no waitlist, no "book a demo."

**CF — the application**
1. **YC application final. Lead with the print if it exists, then the number, then the letter.** The strongest sentence available to this company is *"we brokered a trade between two enterprises, both sides signed, and we published the price"* — it moves the application from **"we measure things"** to **"we cleared a trade and published the price."** Behind it, the fact nobody else in this market can state: *we read N companies' AI bills and found $X they cannot consume, expiring on D, and we filed the arithmetic behind it on the CFTC's own docket.* If the print has not landed, lead with the number and say plainly that the first trade is in flight, with the stage it has reached — a named deal at consent stage is a credible sentence; a vague one is not.
2. **Two things from each partner, in writing:** permission to use their data anonymously in aggregate, and willingness to take a reference call. The second is worth more than the first.
3. **Shoot the video Thursday.** One minute, both founders on camera, no script read, phone is fine, maximum six takes — after six it gets worse. What you built, what you found, what you will do next. Do not pitch the exchange.
4. **Submit Friday 23 October**, not on the deadline, after confirming the date on ycombinator.com once more.

**Ships by Friday 23 Oct:** the number, published with its method · **the closed trade, documented** · the application, submitted · the video · references confirmed.

**Metric:** all five facts in §0 true and checkable.

**Failure signal:** **the number rests on fewer than three companies, or lands below roughly $1M.** Do not lead with it and do not inflate it — publish the per-company detail with the method, state the sample plainly, and let the application lead with the letter and the product. **An inflated number is the one unrecoverable mistake in this plan:** permanent, public, and the exact failure mode the strategy was built to avoid.

---

## 3. The six parallel tracks

**▣ = hard blocker** — if it does not land in that week, something downstream cannot happen at all.

| Track | W1 · 31 Aug | W2 · 7 Sep | W3 · 14 Sep | W4 · 21 Sep | W5 · 28 Sep | W6 · 5 Oct | W7 · 12 Oct | W8 · 19 Oct |
|---|---|---|---|---|---|---|---|---|
| **Build** (Ç) | Repo · OpenAI + Anthropic connectors · terms form · CI lint | ▣ Partner-specific connector · four numbers · expiry timeline | ▣ **Register v0** · forecast + spread engine · PDF | Multi-tenancy · revoke · demo v1 | `price_point` · cross-tenant roll-up | Freeze Wed · <72h time-to-number | Methodology page · demo final | ▣ The number · demo deployed |
| **Sell** (CF) | ▣ 120-name list (grows ~40/wk) · **40 emails** · standard pack | ▣ 12 calls · 3 NDAs · **partner #1 key** · +40 | Readout #1 with finance · #2, #3 keys · +40 | #4, #5 qualified · +40 | Scans #4, #5 · +40 | 2 more reports | Re-touch all 200 with the letter | Reference permissions |
| **Desk** (CF) | ▣ **30-name desk list · 15 desk emails** · hours-to-close instrumented | 8 desk calls · ≥1 stranded commitment with a named expiry | Counterparty search on commitment #1 · indicative price | ▣ **Both sides named · provider consent requested in writing** | Consent chased · terms drafted · deal #2 sourced | Papers out for signature | ▣ **Deal closed — the first print** | Print documented · entered as index input #1 |
| **Brand** (CF) | Domains live on a holding page | — | Trademark check · letterhead and mail in use | ▣ **Site live** | — | — | Publish the letter | Video |
| **Legal** (CF) | ▣ **Counsel × 2 retained** · marketing policy signed · entity question | Stripe NDA opened · CSP paperwork | — | CSP application submitted | Source table verified | ▣ **Counsel review** · entity + address confirmed | ▣ **FILE 13 Oct** | Docket check 20 Oct |
| **Story** | Read all 23 CFTC questions | — | — | — | ▣ Letter draft v1 · source table · app v0 | Letter v2 · app v1 | Letter published | ▣ App submitted 23 Oct |

**The dependency chains that decide the outcome:** counsel retained W1 → letter reviewed W6 → filed W7. Partner #1 key W2 → Register v0 W3 → reports W3–W7 → the number W8. And the third, added by V3 and the reason the Desk row exists: **desk emails W1 → both sides named W4 → provider consent W4–W6 → closed W7.** Eight weeks is barely enough for a first brokered deal, which is precisely why it starts in week 1 against nothing — **a print does not require software**, and every week of delay in starting is a week subtracted from the end. **Those three chains have no slack.** Everything else — brand, site, CSP, Stripe, provider meeting — can slip a week without consequence, and should be the first thing sacrificed when a week runs short.

**The one blocker with no internal owner:** a partner's willingness to hand over credentials. It cannot be built, bought, or worked around, and it is the reason CF starts selling on day one against nothing.

---

## 4. What to deliberately not do

Every item below is defensible on its merits and wrong for these eight weeks. Each will look reasonable when proposed — usually on a Wednesday, usually by whichever founder is avoiding something harder.

**Product**

- **No venue, order book or matching engine.** Liquidity is a consequence, not a cause. An empty book in week 8 is worse than no book: it demonstrates that nobody wants to trade with you.
- **No index publication.** It needs a separate legal entity, an oversight committee with real challenge authority, and information barriers. Publishing one from a two-person company with nine prints is an assessment pretending to be a benchmark, and retrofitting governance later reads as remediation.
- **No payments, escrow, custody or held funds.** Escrow is the fact pattern that makes you a money transmitter, and there is no federal agent-of-payee exemption. Nothing here requires moving a dollar.
- **No tokenisation, for any reason.** Turkish Law 7518 and EU MiCA both define perimeter by distributed-ledger technology; a plain database row is outside both. The Turkish regime carries three to five years' imprisonment.
- **No buying, reselling or brokering credits.** Seven providers wrote clauses voiding transfer; OpenAI's catches seller, buyer and intermediary in one sentence; enforcement is instant account termination that hits your customer, not you.
- **No mobile app.** The buyer is a FinOps lead at a laptop and a CFO reading a PDF.
- **No self-serve signup, billing integration or free tier.** Five partners are onboarded by hand, which is how you learn what the connect flow gets wrong.
- **No dashboard before the PDF.** What travels inside a customer's organisation is a document, not a login.
- **No desk *delivery* work that consumes the technical founder's build hours — CF runs the desk.** One closed trade is Fact 5; a second engagement is not. The desk is open from week 1 (§0, §2 W1, §3) because a print does not require software — but it requires CF's phone, not Ç's editor. The moment desk work starts pulling Ç off the build, or a second engagement starts competing with the first for CF's hours, it has stopped serving Fact 5 and has become the services business that eats the batch cycle. Restructuring retainers, success-fee mandates beyond the first print, and anything resembling ongoing advisory: month four.
- **No connector nobody asked for.** Eleven exist in the PRD; you will ship three or four.

**Company**

- **No SOC 2.** Three to six months and five figures for a certificate no partner has demanded. Answer the questionnaire, ship the DPA and sub-processor list, publish the read-only scope and one-click revoke. Name a start date in month five if a bank asks.
- **No hiring** — not a frontend contractor, not a designer, not an intern. The first hire before product-market fit is a management job neither founder has time to do.
- **No fundraising other than YC** — no angel meetings, no pre-seed conversations, no VC coffees. Each costs a day, produces a term sheet you should not sign at this valuation, and gives the emotional satisfaction of progress without the substance. Turkish Q1 2026 funding was $559M; it will still be there in November.
- **No incorporation beyond what counsel says the filing requires.** A week-1 legal question with a narrow answer, not a strategy exercise.
- **No Gulf expansion.** Larger commitments than anywhere in Turkey and unreachable by two people remotely. It opens through one partner, month five at the earliest.
- **No conference, podcast, Product Hunt launch or newsletter.** The CFTC filing is the launch: free and permanent.
- **No design system, brand guidelines, illustration or custom font.** One page, white background, system font.
- **No competing with OpenRouter on routing.** The price is 0% at Vercel and Cloudflare, the incumbent is owned by Stripe, and switching costs one environment variable.
- **No arguing with Touchmark.** They hold the forward-contract layer with ex-CFTC counsel and supply-side inventory, and they need an index and delivery verification. Be the layer beneath; never mention them first.
- **No refactoring, and no tests beyond the ingest path.** A wrong number in a customer's PDF is unrecoverable; everything else can be ugly.
- **No pitch deck.** YC does not want one, and building it eats the week that belongs to the number.

---

## 5. The design partner playbook

Zero to three connected partners in six weeks with one non-technical person selling. It works only because the ask is unusually small and the promise unusually specific.

### Where the list comes from

120 names, built in one day in week 1, in this order of priority:

1. **Warm paths first, always.** Every founder, CTO and finance lead either founder has met. Turkish tech is small; one introduction is worth thirty cold emails.
2. **Istanbul gaming and AI-natives** — Dream Games, Peak, Rollic, Spyke, Bigger Games and the wider cluster, plus the funded AI-natives from the Q1 2026 cohort. Fast decisions, USD revenue, inference genuinely COGS, no procurement committee. These grant a key the same week.
3. **E-commerce, marketplaces, travel, retail, holding tech arms** — Trendyol, Hepsiburada, Getir, Çiçeksepeti, Migros, Yemeksepeti, Turkish Airlines' technology arm, Pegasus, LC Waikiki, Boyner, and the central technology companies of Koç, Sabancı, Eczacıbaşı, Zorlu and Doğuş.
4. **Banking and telco** — Garanti BBVA, İşbank/Softtech, Akbank, Yapı Kredi, QNB, DenizBank/Intertech, Turkcell, Türk Telekom, Vodafone Türkiye. Opened week 3 **because** they are slow, capped at two hours a week, never counted toward the three.

Sourcing: Startups.watch for the funded cohort, LinkedIn Sales Navigator for the four titles, and careers pages — a FinOps or platform-engineer posting is direct evidence that someone owns the cloud bill. **Size does not imply commitment;** verify, or ask the wedge question and let them tell you.

### The exact ask — and what it is not

It is **not** "buy our product," "try our beta," or "can I get 15 minutes to show you something." It is:

> **Let us read your AI bill for free and tell you what you are going to strand.**

Read-only. Thirty days. One written report. No obligation, no exclusivity, mutual NDA on request, revocable in one click. **The ask is a credential, not a budget** — which is why it can be made in week 1 with nothing built, and why it clears procurement where a purchase order would take three months.

### Qualification

| Qualify | Disqualify, out loud and fast |
|---|---|
| Holds an existing Azure / AWS / GCP commitment | No commitment of any kind **and** under $150k/yr on-demand — refer them to a gateway and leave |
| Has an AI line drawn against it, or a separate OpenAI / Anthropic Order Form | Fully self-hosted on owned hardware with no reserved cloud capacity |
| **The signer is not the consumer** — finance signed, engineering spends | They answer all four questions accurately in the room — congratulate them, write down how, treat them as an advisor or a hire |
| Can grant read-only billing access within 30 days | Individual developers and sub-$50k/yr teams — explicitly out |
| 250+ employees, or 50–500 FTE where inference is COGS | Procurement paralysis. Regulated-data blockers are usually solvable; procurement paralysis is not |

Disqualifying loudly buys more credibility than any pitch, and it is the fastest way to protect six weeks.

### What you give, what you get

**Give:** the four numbers in writing with method and confidence bands · a dated expiry calendar, one row per tranche · effective realised price normalised across providers · three named recovery routes, no fee attached · a 60-minute readout · least-privilege scoped credentials with an audit log and one-click revoke · a DPA and named sub-processor list.

**Get:** credentials · the Order Form (rates may be redacted, the amount and end date may not) · **the finance signatory in the readout** · written permission to use the numbers anonymously in aggregate · and from the two best partners, a reference call for YC.

### The conversion path

| Day | Step | Test to pass |
|---|---|---|
| 0 | Email sent | — |
| 3–8 | 20-minute call. Wedge question in the first 90 seconds, then silence. | They cannot answer at least two of the four |
| 8–12 | NDA + credential handover | Credentials, not a meeting about credentials |
| +72h | First number computed internally | Time-to-first-number under 72 hours |
| +30d | Report delivered in a readout | **Finance signatory in the room** |
| +30–45d | Register Business, $3,500/mo — or an honest no | A partner who says no but takes a reference call is still a win |

### The email

Personal address. No logo, no signature block, no attachment, no link. Subject lines tested in blocks of forty.

> **Subject:** how much AI commitment expires at [Company] this year?
>
> [Name] — I'm [CF], cofounder of T&E. We measure committed AI spend.
>
> One question: how much AI commitment does [Company] hold, when does it expire, and can you say today how much of it you'll strand?
>
> Almost nobody can answer that, and it isn't a competence problem — no AI vendor discloses whether unused committed capacity rolls over or is forfeited, and Bedrock Provisioned Throughput bills hourly whether you call it or not. It shows up in your billing export as spend, never as waste.
>
> The offer: read-only access to your AI billing for 30 days, and we send you four numbers in writing — total committed spend and its expiry dates, projected consumption against it, projected stranded value and the date it becomes worthless, and your effective price per unit of capability normalised across providers.
>
> Free. Read-only, scoped, revocable in one click. No obligation. Mutual NDA if you want one.
>
> 20 minutes this week?
>
> — [CF]

**Turkish version, for the enterprise wave:**

> **Konu:** [Şirket]'in bu yıl sona eren AI taahhüdü ne kadar?
>
> [İsim] merhaba — ben [CF], T&E'in kurucu ortağıyım. Taahhüt edilmiş AI harcamasını ölçüyoruz.
>
> Tek soru: [Şirket] ne kadar AI taahhüdü taşıyor, ne zaman doluyor, ve bugün bunun ne kadarını kullanamadan kaybedeceğinizi söyleyebilir misiniz?
>
> Bunu neredeyse kimse cevaplayamıyor. Sebebi de bilgi eksikliği değil: hiçbir sağlayıcı, kullanılmayan taahhüdün devredilip devredilmediğini açıklamıyor. Faturada harcama olarak görünüyor, israf olarak asla.
>
> Teklif: 30 gün boyunca AI faturanıza salt-okunur erişim, karşılığında yazılı dört rakam — toplam taahhüt ve bitiş tarihleri, taahhüde karşı öngörülen tüketim, kaybedilecek tutar ve hangi tarihte sıfırlanacağı, ve sağlayıcılar arasında normalize edilmiş gerçek birim fiyatınız.
>
> Ücretsiz. Salt-okunur, sınırlı yetkili, tek tıkla iptal edilebilir. Hiçbir yükümlülük yok. İsterseniz karşılıklı gizlilik sözleşmesiyle.
>
> Bu hafta 20 dakika?

**Follow-up:** exactly three touches — day 3 (*"worth 20 minutes?"*), day 8 (the CFTC letter once it exists, or one concrete fact), day 15 (*"closing the loop — should I come back in Q1?"*). Then stop and log it. A fourth chase costs the relationship and the hour.

**The counting rule, enforced every Friday:** a partner counts only when **data is flowing.** Not replied, not enthusiastic, not NDA signed. Anything else is a conversation.

---

## 6. Risk register for the eight weeks

| # | Risk | Detection | What you do |
|---|---|---|---|
| **R1** | **No design partner connected by Friday of week 4** | Friday tenant count is zero | Building stops Monday; both founders sell for five days. Drop the ask further — not thirty days of access but *one billing export file* and a 45-minute call, which still produces three of the four numbers. Work warm paths only. If "free" is reading as suspicious, re-price it as a paid pilot at zero. **The letter and the product survive this; the number does not — protect it by widening N, not by waiting.** |
| **R2** | **Ç blocked on a connector for more than two days** | Two consecutive days with no committed progress | Three escapes, in order: (i) the **CSV/Parquet hatch** — every enterprise has an export; (ii) ask the partner's cloud reseller or account team to produce the extract, free and within a day; (iii) drop the connector and the partner's *fourth* number, ship the other three, label the gap. **Never let a connector block a report.** Two days is the limit because week 3 has no slack. |
| **R3** | **Counsel is slow** | No substantive comment by Thursday 8 October | Escalate by phone the same day, offer a rush fee, engage the second firm for a narrow-scope weekend read. The real mitigation is structural and happens in week 1: two firms, both small fixed-fee scopes, five-business-day October turnaround as an explicit condition. **Filing unreviewed is not an option — filing a shorter letter is.** A 900-word letter answering two questions reviews in two hours. |
| **R4** | **The CFTC date slips past 13 October** | Letter not with counsel by 5 October | In order: (i) **cut scope** to two questions; (ii) file 16 October, one clear business day of margin (Mon 19); (iii) file 19 October, zero margin. **20 October is an unqualified receipt deadline, not a postmark deadline.** If a submission fails on the day, refile the same day by mail and courier — never roll to tomorrow. |
| **R5** | **The founders disagree on direction** | Two consecutive Fridays arguing the same decision | Apply §1: the track owner decides immediately. If it is genuinely directional, take whichever option produces a falsifiable fact soonest. Then the hard constraint — **direction is not re-opened before 24 October.** Every strategic question here has already been argued across eighteen documents; the missing input is customer data, which eight weeks of execution buys. Write the disagreement down, date it, schedule it for the week after submission. |
| **R6** | **A security review kills the integration** | Third-party risk team involved and unmoving | Expected at banks and telcos, which is why they never count toward the three. Send the DPA, sub-processor list, scope evidence and revoke demonstration on day one rather than on request. If it stalls, take the billing export under NDA and stop pushing. |
| **R7** | **The aggregate number comes out embarrassingly small** | The week-6 dry run | Precisely why the roll-up is built in week 6. Two honest responses: widen N with one-shot assessments, and reframe the headline from total stranded value to **the spread** — committed rate versus market rate — which is often larger, more interesting, and the number that matters strategically anyway. |
| **R8** | **A provider or competitor reacts publicly to the filing** | Anything after 13 October | Expected and priced in — everything filed was counsel-reviewed, sourced, and asks for nothing. Answer factual corrections once, in the same analytic register. Never answer characterisations. Never name Touchmark first. |
| **R9** | **Burnout** | A Friday where neither founder can say what shipped | Take the Sunday — every week, both founders, non-negotiable. The Friday cut is the release valve, which is why §1 requires one weekly. This plan is designed to be survivable at an Istanbul cost base, not at ninety hours a week. |

---

## 7. Weeks 9–16

### If YC says no

Nothing in the eight weeks was built for YC, which is the point. The letter is public and permanent. The number is published. Three companies have your reports on their drives. Four moves, in this order:

1. **Convert the partners.** Three at Register Business is roughly $126k of ARR. That is not a company, but it is a fact pattern that changes every subsequent conversation and it removes the free-assessment cost line.
2. **Open the Desk.** 15% of documented value recovered, on commitments Register already published the counterfactual for. The Azure exchange play is a **wasting asset** — from 1 February 2027 reservations for savings-plan-supported services become non-exchangeable except for one final exchange if purchased before that date. That is a real, dated, non-manufactured reason to move now, and it is the fastest cash in the business.
3. **Raise locally, small.** Turkish Q1 2026 startup funding was $559M, more than seven times the prior year. Raise on the number and the filing, not on the strategy.
4. **Reapply.** The next batch application carries six months of data, revenue, and a filing already on the docket — a materially different application from the same company.

The honest floor, which belongs in every investor conversation: if none of the five compulsory-demand channels achieves adoption, T&E is a good FinOps company with a good desk attached. Survivable, unexciting, and better named than discovered.

### If YC says yes

1. **Do not change the plan.** The batch is a distribution channel for the thing already working, not a reason to start the venue.
2. **Work the batch as the Wave 5 scan population.** Every batch company holds startup credits with a hard twelve-month expiry — AWS Activate up to $500k via YC, Google Cloud up to $350k over two years, Azure Founders Hub $100k. Cheapest scan population in the world and the fastest feedback loop. **It is not the revenue segment** — most cannot pay $3,500/mo. The US revenue segment is YC alumni Series B/C companies where inference is COGS.
3. **Start two things immediately that get more expensive with every month of delay:** the **index entity separation** — a separate legal entity, an oversight committee with at least one member holding no economic interest in venue volume, information barriers, and a written employee-trading prohibition — and the **Stripe risk conversation** under NDA, with a named alternative tested.
4. **Demo Day narrative is the index, not the Register.** The Register is what you built; the index is why it matters. The bridge sentence already exists: when a committed rate goes above market it becomes a provision question, the customer needs a defensible number, there is no market price today, and we publish one.

---

## 8. The one-page checklist

Print it. Tick it. **Ç** and **CF** mark the owner.

**Week 1 · 31 Aug – 4 Sep**
- [ ] Confirm the YC batch deadline on ycombinator.com — CF
- [ ] Repo, DB, deploy target live — Ç
- [ ] OpenAI Admin connector ingesting — Ç
- [ ] Anthropic Admin connector ingesting — Ç
- [ ] Commitment-terms form + Order Form upload — Ç
- [ ] CI marketing-constraints lint rule green — Ç
- [ ] All 23 CFTC questions read; 5–7 selected — Ç
- [ ] 120-name target list, with warm paths marked — CF
- [ ] **40 emails sent** — CF
- [ ] Turkish counsel engaged — CF
- [ ] US derivatives counsel engaged, Oct turnaround confirmed in writing — CF
- [ ] Second US firm identified and kept warm — CF
- [ ] Marketing-constraints policy signed and dated by both — CF + Ç
- [ ] NDA, credential request, DPA, sub-processor list drafted — CF
- [ ] Signing-entity question put to counsel — CF
- [ ] **30-name desk list built (near-term expiries + active buyers)** — CF
- [ ] **15 desk emails sent** — CF
- [ ] Hours-to-close / cost-to-onboard fields live on every engagement — CF

**Week 2 · 7–11 Sep**
- [ ] Partner #1's connector built and ingesting — Ç
- [ ] Four numbers computing on real data — Ç
- [ ] Expiry timeline view — Ç
- [ ] `data_quality` labels on every derived figure — Ç
- [ ] 12 wedge calls held — CF
- [ ] 3 NDAs signed — CF
- [ ] **Partner #1 credentials received** — CF
- [ ] 40 more emails (80 cumulative) — CF
- [ ] Stripe risk NDA conversation opened — CF
- [ ] Azure CSP indirect-reseller paperwork started — CF
- [ ] **8 desk calls held; ≥1 stranded commitment with a named expiry date** — CF

**Week 3 · 14–18 Sep**
- [ ] Stranding forecast v0 with confidence bands — Ç
- [ ] **Price-spread engine v0** — Ç
- [ ] PDF report generator, methodology version stamped — Ç
- [ ] **Report #1 delivered, finance signatory in the room** — CF
- [ ] Partners #2 and #3 credentials — CF
- [ ] 40 more emails (120 cumulative) — CF
- [ ] **Counterparty search opened on commitment #1; indicative price agreed** — CF
- [ ] Name and domain locked — CF

**Week 4 · 21–25 Sep**
- [ ] Multi-tenancy, audit log, one-click revoke — Ç
- [ ] Connect flow refuses write-capable credentials — Ç
- [ ] **90-second demo recorded** — Ç
- [ ] **Site live**, all copy passing the lint rule — CF
- [ ] **First provider conversation held**, second argument led — CF
- [ ] **Desk deal #1: both sides named, provider consent requested in writing** — CF
- [ ] Azure CSP application submitted — CF
- [ ] Security pack finalised — CF
- [ ] 40 more emails (160 cumulative) — CF
- [ ] ☠ **Checkpoint: 3 tenants connected. If zero, stop building Monday.**

**Week 5 · 28 Sep – 2 Oct**
- [ ] Source table complete, every claim traceable — Ç
- [ ] `price_point` table logging observed rates — Ç
- [ ] Cross-tenant roll-up built — Ç
- [ ] **CFTC letter draft v1, 1,500–2,500 words** — CF
- [ ] YC application v0, all questions answered badly — CF
- [ ] Scans #4 and #5 opened — CF
- [ ] 40 more emails (200 cumulative) — CF
- [ ] **Provider consent chased; deal terms drafted; deal #2 sourced** — CF

**Week 6 · 5–9 Oct**
- [ ] Feature freeze Wednesday — Ç
- [ ] Time-to-first-number under 72 hours — Ç
- [ ] Aggregate number dry run — look at it — Ç
- [ ] **Letter sent to counsel Monday, three specific questions** — CF
- [ ] Cold read by an outsider: analysis or pitch? — CF
- [ ] Counsel comments resolved; no ask added — CF
- [ ] Signing entity and public business address confirmed — CF
- [ ] Final PDF produced — CF
- [ ] YC application v1 — CF
- [ ] 2 more reports delivered — CF
- [ ] **Desk deal #1 papers out for signature** — CF

**Week 7 · 12–16 Oct**
- [ ] Methodology page published — Ç
- [ ] Final 90-second demo cut — Ç
- [ ] ★ **FILE Tuesday 13 October** — title + RIN 3038-AF77 in subject and Re: line — CF
- [ ] **Tracking number captured, stored twice** — CF
- [ ] Letter published: site, LinkedIn, analytic register — CF
- [ ] Re-touch all ~200 contacts touched to date (120 seed + weekly extensions) — CF
- [ ] Sent to the provider contact and to Vectoral — CF
- [ ] Docket permalink captured or pending — CF
- [ ] ★ **Desk deal #1 CLOSED — both sides signed. The first print.** — CF

**Week 8 · 19–23 Oct**
- [ ] **The number computed, with its methodology note** — Ç
- [ ] Number read hostilely by counsel or an outsider — Ç
- [ ] Demo deployed; a stranger sees product in 10 seconds — Ç
- [ ] Docket checked 20 Oct — who else filed — CF
- [ ] Written permission from each partner (aggregate use + reference call) — CF
- [ ] **Video shot Thursday, ≤6 takes** — CF + Ç
- [ ] **Print documented — counterparties, grade, price, date, consent evidence — and entered as index input #1** — CF
- [ ] **Application submitted Friday 23 October** — CF

**The five facts, checked Friday 23 October**
- [ ] Three tenants with data flowing and reports delivered
- [ ] One number: *N companies, $X committed and unconsumable, dying on D*
- [ ] CFTC letter filed, public, permalinked, under the company's name
- [ ] A working product demonstrable to a stranger in 90 seconds
- [ ] **One closed brokered trade — both sides signed. The first print.**

---

*Prepared 26 August 2026. Companion to `01-strategy-teardown.md` (strategy), `13-resolving-the-open-tensions.md` (the price-spread finding), `05-prd.md` §2 (Register build detail), `07-go-to-market.md` §§2–7 (wedge, ICP, target list, forbidden words) and `11-cftc-comment-letter.md` (filing mechanics). Those documents explain why. This one is only about what to do next.*
