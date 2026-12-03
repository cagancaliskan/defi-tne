# V3 — The Flywheel

**Thesis:** Compute is becoming the largest commodity market on earth and it has no price. Build the venue and the benchmark together, so that each one solves the other's bootstrap problem.

**Platform:** **Exchange of AI** — **Company:** T&E (Token and Exchange), the holding entity. See `../docs/15a-naming.md` Decision.
**Domains:** `exchangeof.ai` · `exchangeofai.com`

**Status:** Selected direction, 26 August 2026. Supersedes the sequential plan in `../docs/01-strategy-teardown.md` Part 3 — same four layers, materially more aggressive timing and an explicit US-entity path.

---

## 1. Why V1 and V2 both fail alone, and V3 does not

**V1 — build the venue first.** Dies on the cold start. Corkish, Holland & Vila, Bank of England: *"Liquidity is a consequence rather than a cause of contract success."* An empty order book does not fill because you want it to. Arbinet, Enron Broadband, RateXchange — every failure in the research began with a venue that had no reason for anyone to trade on it.

**V2 — build the index first.** Dies on adoption. An index nobody settles against is a blog with a chart. The Baltic took 280 years of physical brokerage before its assessments meant anything; the EU ETS needed a statutory surrender obligation to manufacture demand.

**V3 — build them as one system.** Each supplies exactly what the other lacks:

| | The venue needs | The index supplies |
|---|---|---|
| | A reason for anyone to trade here | People trade where price is discovered |
| | **The index needs** | **The venue supplies** |
| | Transaction-anchored data (IOSCO P7) | Real arm's-length prints |

That is not "do both." That is a closed loop where the output of each stage is the scarce input to the next.

---

## 2. The flywheel, stated mechanically

```
   ┌──────────────────────────────────────────────────────────────┐
   │                                                              │
   ▼                                                              │
[1] REGISTER                                                      │
    Read-only into enterprise AI billing.                         │
    Output: the EXPOSURE REGISTER — who is long which grade,      │
    who is short, how much, expiring when.                        │
    → Pre-trade transparency that exists nowhere else.            │
                       │                                          │
                       ▼                                          │
[2] DESK                                                          │
    Convert visible exposure into bilateral trades, with the      │
    provider in the room. Success fee on recovered value.         │
    → Every closed deal is a PRINT: an arm's-length transaction   │
      at a known price, for a known grade, on a known date.       │
                       │                                          │
                       ▼                                          │
[3] INDEX                                                         │
    Prints anchor the assessment. IOSCO P7 requires data          │
    "anchored by observable transactions entered into at arm's    │
    length." Silicon Data and Ornn use POSTED RATES — which the   │
    CFTC criticised by name.                                      │
    → Ten real prints beat ten thousand posted rates.             │
                       │                                          │
                       ▼                                          │
[4] VENUE                                                         │
    People trade where the price is formed. The index is the      │
    reason to bring flow here rather than call a broker.          │
    → More flow, more prints, tighter index. ────────────────────┘
                       │
                       ▼
[5] SETTLEMENT
    A listed contract settles against the index. Every
    participant in that contract is now compelled to care
    about the methodology. This is statutory-grade forcing,
    delivered privately — and it is the moat.
```

**The threshold that matters more than any other number: five prints from three unrelated counterparty pairs.** Below it, per `../docs/04-market-and-contract-specification.md` §8, what you publish is an *assessment* and must be labelled one. Above it, it is an index. Everything in this plan is organised around reaching that line as fast as legally possible.

---

## 3. The bootstrap unlock

The non-obvious move, and the reason V3 is executable rather than aspirational:

**The desk generates index-grade prints without a venue and without financial settlement.**

A brokered bilateral deal — Company A's stranded Azure PTU commitment restructured or reassigned with Microsoft's consent, at a price both sides agreed — is an arm's-length transaction in the physical market. It is exactly what IOSCO Principle 8 puts at the top of the data hierarchy: *concluded and reported transactions.*

So you do not need provider consent for a *marketplace* to start the flywheel. You need provider consent for **one deal at a time**, which is a normal commercial conversation, not a policy change. The venue comes later, when there are enough repeat counterparties that routing them through a book is cheaper than phoning them.

**Consequence for the 8-week plan: closing one real brokered trade matters more than shipping a second connector.** One print changes the story from *"we measure things"* to *"we cleared a trade and published the price."*

---

## 4. Beating Touchmark

Verified from their own YC pages (touchmark.ai, S26, 2 people, San Francisco):

| | Touchmark | V3 |
|---|---|---|
| **Inventory origin** | Supply-side — Wafer, providers monetising idle GPU, skewed Chinese open-weight | **Demand-side** — buyers' stranded commitments |
| **Customer** | Providers and large buyers | Enterprises with committed spend |
| **Price data** | Their own venue's prints only | Venue prints **+ Register telemetry across many buyers** |
| **Index** | None. They need one to mark positions and cash-settle | The whole thesis |
| **Eligibility** | Restricted to *"commercial producers and commercial end users in the wholesale capacity market"* — an ECP carve-out that **excludes the entire long tail** | The tail is available |
| **RFQ** | Their own launch post says they are *"launching"* it — not running it | Open |

**The strategic read:** they are downstream of you, not ahead of you. A single-venue index built from one venue's own prints is precisely what CFTC Appendix C flags as manipulable — *"situations susceptible to manipulation include those in which the volume of cash market transactions and/or the number of participants contacted are very low."* They cannot fix that with their own data. You can, because the Register aggregates exposure across counterparties who never trade with each other.

**Do not attack their supply. Take the demand side and the reference layer, and let them become a contributor.** The endgame where Touchmark's trades print into your index is better for both of you than a price war neither can win.

---

## 5. Corporate structure and the regulatory path

The financial-settlement leg cannot be offered from the Turkish entity (`../docs/03-legal-and-regulatory-playbook.md` §7). That sets the structure:

| Entity | Does | When |
|---|---|---|
| **Turkish opco** | Register (software), Desk (brokerage, advisory), all engineering | Now |
| **Delaware C-corp** | Financial contracts, ECP-only, the venue | Before the first cash-settled contract — target month 6–9 |
| **Index entity** (subsidiary of the holdco) | Publishes the benchmark. Separate board seat, independent oversight member, information barriers, employee-trading prohibition | **Before the index publishes anything** — Tension 5 |

**Hard product rules, non-negotiable:** no leverage, no margin, no financing, no custody of funds, no tokenisation, no stablecoin payouts, and no marketing that says prices will rise. Each of these is a specific legal trigger, all documented in doc 03 §2.

**The CFTC letter is the single highest-leverage act in the plan.** Docket CFTC-2026-1850, comments due 20 October, file by 13 October. It is free, permanent, public, and it puts the methodology into the federal record before CME's contract lists on 5 October (pending review). It is also the credibility artefact that makes a two-person company from Istanbul legible to a provider's revenue team and to a YC partner.

---

## 6. What must be true in eight weeks

Harder than the original roadmap. Five facts, not four:

1. **Three design partners** with the Register connected and real data flowing.
2. **The number** — *"we measured N companies and found $X of committed AI capacity they cannot consume, expiring on date D."* N ≥ 6, suppressed if under ~$1M.
3. **The CFTC letter filed and published**, with the company named.
4. **One closed brokered trade.** Any size. The first print.
5. **A working product a stranger can operate in 90 seconds.**

**Delaware is *not* on this bar.** V3 §5 targets the entity at month 6–9 and `../docs/03-legal-and-regulatory-playbook.md` §3 ties the flip to the first institutional round. What belongs in week one is the *counsel question* — what must be true before a cash-settled contract can be offered, and when must the entity exist — not the incorporation itself. `../docs/14-yc-roadmap.md` §0 is the operating version of this bar and governs.

Item 4 is the addition that distinguishes V3 from the earlier plan, and it is the one that changes the YC pitch from a plan into a market.

---

## 7. What kills V3

| # | Failure | Mitigation |
|---|---|---|
| 1 | **No print by week 8.** The desk closes nothing, the index has no anchor, the flywheel never turns | Start desk outreach in week 1, before the product exists. A print does not require software |
| 2 | **The index is never adopted.** You publish a number nobody references | Anchor-buyer clause programme (doc 13 Channel 4); CME/ICE relationship built from the comment letter forward |
| 3 | **Conflict of interest kills credibility.** You broker trades *and* publish the index that prices them — exactly what Appendix C and IOSCO P3 flag | Index entity separation from day one. Not optional; it is the price of admission |
| 4 | **Touchmark ships an index first** | They have one venue's prints and no measurement layer. Compete on input quality, not speed. And prepare the partnership case |
| 5 | **Provider says no, repeatedly** | Financial settlement needs no provider consent. The physical leg waits |
| 6 | **Focus.** Three activities, two people | See §9 — this is one business with three activities, not three businesses. The sequencing is ruthless: Register and Desk now, Index as a governance shell with a published methodology and near-zero operational load, Venue only when repeat counterparties make a book cheaper than a phone call |

---

## 8. The pitch, in one breath

> **Compute is on track to be a two-trillion-dollar market and it has no price. CME and ICE are both about to list futures — and both will settle against indices built from rates the providers themselves publish, which the CFTC criticised by name last week. We measure what enterprises have actually committed, we broker what they're about to strand, and every one of those trades is a real transaction print. Whoever anchors the reference price in real transactions owns the settlement layer of the whole market. We're filing our methodology with the CFTC in October.**

---

## 9. One business, three activities

An earlier draft of this document called V3 "three businesses." **That was wrong, and it invites exactly the objection it should be pre-empting.** No investor funds a two-person team that says it is doing three things.

The correct statement is one sentence:

> **T&E builds the price of compute.**

Everything else is *how*:

| | Not a | But |
|---|---|---|
| **Register** | product line | how we get the data — nobody publishes commitment terms, so we read them |
| **Desk** | business unit | how we get the prints — a market's first trades are always brokered by people |
| **Index** | a second company *to sell* | **the output.** The thing being built — a separate administration entity in law (GOV1, §6 above), never a second pitch in the room |
| **Venue** | a second product | what the Index becomes once enough counterparties repeat |

Stripe says *"payments infrastructure."* It does not say *"we have an API, a dashboard, a fraud product, a lending product and a banking product"* — although it has all of them. Same company, one sentence, correct level of abstraction.

**Externally: one sentence. Internally: three activities.** Every document in this package, every deck slide, and every investor conversation uses the one-sentence version. The three activities appear only in the operating plan, where they belong.

---

## 10. Why we go company by company

**The question:** if this is infrastructure, why is the first year spent in one-on-one meetings with individual enterprises? Doesn't that make it consulting?

Three answers, and they are not excuses.

**1 · There is no other way to get the data.** No provider exposes commitment terms through an API. Azure PTU terms, Bedrock provisioned-throughput commitments, Vertex GSU contracts and OpenAI Order Forms live in PDFs and negotiated documents — this is stated explicitly in `../docs/16-technical-execution-plan.md` §4. **The only way to know what a company committed to is to talk to that company.** You cannot measure, and therefore cannot price, what you cannot see.

**2 · The first prints require a human.** A print is a real transaction between two parties. No software has ever closed the first trade in a market that does not yet exist. Arbinet ran Amerex — a voice brokerage — before it ran an exchange. SF Compute brokered deals by hand before building an order book. StubHub started with season-ticket holders, one at a time.

**3 · It is the signal, not the weakness.** Airbnb's founders went door to door photographing apartments. Stripe manually installed its own product on customers' servers — the practice is named after them. Paul Graham's *Do Things That Don't Scale* is canon at YC. **A two-person team doing manual, high-touch work in a market that does not exist yet is precisely what a partner is looking for.** It should be led with, not hidden.

### The test that separates this from consulting

> **Does the tenth deal close cheaper than the first?**

If deal #10 takes as long as deal #1, this is a consultancy and should be shut down or sold. If deal #10 closes in half the time — because the connectors are written, the templates exist, the provider relationships are established and the counterparty list has compounded — **then every manual hour was an investment that made the next hour cheaper.** That is a company bootstrapping itself.

**Instrument it from day one.** Track hours-to-close and cost-to-onboard per deal, and put the trend line in every investor update. It is the single most persuasive number a services-shaped early-stage company can show.

### When the manual phase ends

Two conditions, both measurable:

- **The Register can ingest a commitment without a conversation** — when enough contract shapes have been seen that parsing beats interviewing.
- **Repeat counterparties make a book cheaper than a phone call** — when the same names trade often enough that routing them through a venue costs less than brokering them individually.

Until both are true, going company by company is not a detour from the plan. **It is the plan.**
