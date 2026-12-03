# Resolving the Open Tensions

**Prepared:** 26 August 2026 · **Revised:** 26 August 2026 (V3) · Companion to `01-strategy-teardown.md` Part 9
**Status:** Six tensions in total. Two resolved in doc 01 Part 9, two more found underneath and resolved here, one honest limit named — **and Tension 1's resolution strengthened by the V3 bootstrap unlock.**

---

## Summary

Part 9 left two problems open. Working them produced a third and fourth that were hiding underneath, and one of the resolutions is better than the thing it replaces.

| # | Tension | Status |
|---|---|---|
| **1** | The cold-start claim was doing work it cannot do | **Resolved in `01-strategy-teardown.md` Part 9, and materially strengthened on 26 Aug 2026** — see the note directly below |
| **3** | No legal mandate to manufacture demand | **Resolved** — five private channels, and the strongest one is not the one I expected |
| **4** | The buy side is asserted, not built | **Resolved** — the two-sided book was hiding inside the Register the whole time |
| **5** | You cannot credibly run both the venue and the benchmark | **Newly identified. Resolved structurally** — and it must be built in before it matters, not after |
| **6** | The desk cannibalises the venue | **Newly identified. Resolved by design** — but the model and the comp plan both have to change |

*Tension 2 — supply cannot be both tight enough and loose enough — is absent from this table because it was resolved inside `01-strategy-teardown.md` Part 9 itself and needs no further work here; the five rows above are the ones that did.*

One finding overturns a section of the strategy: **the accounting hook is a price hook, not a volume hook.** That is a better business than the one I described, and it means the compulsory demand attaches to the index rather than to the Register.

---

## Tension 1, strengthened — the Desk prints without a venue

**Where it stood.** `01-strategy-teardown.md` Part 9, Tension 1 correctly killed the claim that "Layer 0 *is* the order book": the compliance architecture admits a listing only if it is provider-originated, sanctioned-reseller-originated, or a **provider-consented reassignment**, and a Register customer's stranded commitment is only ever the third. The resolution split the problem in two — stranding recovery is a services problem that stays at the desk until a provider consents, and price-risk transfer is a venue problem that needs no provider at all.

**What V3 §3 adds, and it is the load-bearing correction.** That resolution was still treating provider consent as a gate on the **index** as well as on the venue. It is not. **A deal the T&E Desk brokers bilaterally, with the provider's written consent for that transaction, is a concluded arm's-length transaction — and therefore an index-grade print, with no venue and no financial settlement anywhere in the picture.** IOSCO Principle 8 puts concluded transactions at the top of its data hierarchy and requires nothing about the venue they occurred on; it requires that they be real, arm's-length and evidenced, and a brokered deal is all three. The administrator holds more about it than about a venue print: both signatures, the consent instrument, the grade, the window and the full terms. It enters the hierarchy at **rank 1b, full weight** (`04-market-and-contract-specification.md` §8.2).

**Why this makes the resolution stronger rather than merely different.** The original version's honest cost was that the flywheel could not turn until a provider said yes to a *marketplace* — a policy decision, made by people who do not take cold calls, on a timeline nobody at T&E controls. The corrected version replaces that with **consent for one deal at a time, which is a normal commercial conversation** with the account executive who owns the renewal, and whose interest is served by it: a transaction that rescues a commitment raises the probability it renews. The gate stops being institutional and becomes a sales cycle. **Five prints from three unrelated counterparty pairs is therefore reachable by a two-person desk with a phone**, and the eight-week plan makes print number one a hard fact (`14-yc-roadmap.md` §0, fact 5).

**What is unchanged, and must stay said.** Cash settlement still hedges the *price* of stranding without *recovering* the capacity. Physical recovery still needs consent, transaction by transaction. **And an internal reallocation across one customer's own business units is still not a print** — it is real desk revenue and produces no arm's-length price, because there are not two parties. Only provider-consented reassignment between unrelated counterparties enters the index at all.

---

## Tension 3 — Manufacturing compulsory demand without a statute

**The problem restated.** Nord Pool, EPİAŞ and the EU ETS all worked because a government forced participation: unbundling statutes, state licences, a surrender obligation backed by a €100/tCO₂ penalty that exceeds the market price. Compulsory demand does three things mechanically — it removes the opt-out, it imposes a deadline, and it makes compliance cheaper than non-compliance. T&E has no statute and cannot get one.

So the question is narrow: **what else, other than a legislature, removes someone's ability to opt out?**

Five answers, ranked by strength. I researched the first one properly because it is the one that would have been embarrassing to get wrong.

---

### Channel 1 — The onerous-contract test, and why it is a *price* hook, not a *volume* hook

**What I expected to find, and did not.** My hypothesis was that a company holding a take-or-pay AI commitment it will not consume has a mandatory obligation to measure and provide for the shortfall, and that the auditor therefore compels demand for T&E Register. **That is not right, and anyone who pitches it will be corrected by a Big Four technical partner in the first meeting.** Three reasons:

1. **US GAAP has no general onerous contract model.** Deloitte's guidance is explicit that it is *"generally inappropriate to accrue for a loss related to a firmly committed executory contract."* That removes Microsoft, Meta, Amazon, Alphabet and Oracle — the entities holding hundreds of billions of committed capacity — from the strongest hook entirely.
2. **IFRS imposes an *assessment* obligation, not a *measurement* obligation.** IAS 37.66 is a "shall," but a one-page memo discharges it, and auditors sign those memos today.
3. **The economics defeat the accounting.** Reserved capacity is discounted *precisely as consideration for* the take-or-pay. An enterprise consuming 65% of a PTU reservation priced 40–60% below on-demand is frequently still ahead of the counterfactual — the contract is not onerous at all. And IAS 37.68 caps any provision at the *"least net cost of exiting"* — the termination fee, not the remaining commitment.

Confirming the point: **no public company, IFRS or US GAAP, appears ever to have recognised an onerous contract provision or an impairment specifically on unused cloud or AI capacity.** Not one. The telecom IRU era — the closest analogue — resolved through impairment of capitalised assets and through bankruptcy, never through provisioning for executory commitments. That is a cautionary precedent, not a supportive one.

**What the research produced instead, and it is stronger.**

IAS 37.68 defines an onerous contract as one where *"the unavoidable costs of meeting the obligations under the contract exceed the economic benefits expected to be received under it."* Read that against inference pricing. A three-year fixed-rate capacity commitment signed at 2025 rates, sitting above the 2027 market for identical throughput, is onerous **at one hundred percent utilisation.** The cost is above the benefit not because the buyer wasted the capacity but because the capacity got cheaper.

That is a genuine, mandatory, recognisable IFRS event. It arises from price, it requires no waste, and **nobody is currently measuring it — because measuring it requires a forward market price for compute, and there isn't one.**

Which is the whole company. To test whether a commitment is onerous you need to compare the committed rate to the market rate over the remaining term. That comparison is precisely what T&E Index produces. **The compulsory demand attaches to the index, not to the Register.**

And note the timing. The accounting hook fires when prices fall. The hedging demand also appears when prices move. These are the same event, and the business is positioned to be paid twice for it.

**Implication for what gets built.** The strategy document specifies a stranding forecast — an engine that predicts *how much capacity you will fail to consume.* That is necessary but it is the smaller half. The engine that matters is **committed-rate versus forward-market-rate spread across the remaining term.** Build the price curve, not only the utilisation curve. This should change the PRD's priority order.

**Honest limits, to be stated in any pitch rather than discovered:**
- No IFRIC agenda decision exists on take-or-pay compute. No IASB project reopens the onerous model. ESMA's 2025 European Common Enforcement Priorities do not mention artificial intelligence anywhere. There is no regulator pushing this today.
- Whether unconsumed capacity has zero "economic benefit," or whether headroom and price protection count as benefits, is genuinely unsettled — and the prevailing reading runs against us.
- **Do not say "your auditor will require this."** Say: *"when your committed rate goes above market, this becomes a provision question, and you will need a defensible number. There is no market price today. We publish one."*

**The three catalysts to watch, in order of likelihood:**
1. **Sustained inference-price deflation** on a specific SKU against long commitments. Mechanically the most likely, and it requires no standard-setter to act.
2. **The first visible onerous charge on AI capacity at a large IFRS filer.** One headline creates the audit-question template industry-wide.
3. **ESMA naming AI or cloud capacity commitments in its European Common Enforcement Priorities.** Published each October — the single most watchable near-term trigger.

---

### Channel 2 — The lease-classification obligation, which *is* genuinely mandatory

This one is not arguable, and it is larger than I expected.

Compute contracts split into two accounting worlds and the boundary is a real, auditable, balance-sheet-consequential judgement:

- **Token-rate, PTU and GSU reservations are not leases.** IFRS 16.B20: a portion of an asset's capacity that is not physically distinct is not an identified asset. A share of a shared GPU fleet expressed as tokens-per-minute fails the test. These are service contracts.
- **Dedicated clusters, colocation and reserved physical GPUs frequently *are* leases** — named racks, dedicated cages, specific hardware satisfy both the identified-asset and right-to-direct-use tests.

**And IFRS 16.59(b)(iv) requires disclosure of "leases not yet commenced to which the lessee is committed."** That is the most reliably enforced measurement-and-disclosure obligation anywhere in this area, and the population is verified and enormous:

| | Disclosure | Source |
|---|---|---|
| **Microsoft** | *"additional leases, primarily for datacenters, that had not yet commenced of **$329.1 billion**"* — commencing FY2027–FY2033 | FY2026 10-K |
| **Meta** | **$278.99bn** of operating and finance leases not yet commenced, plus **$349.31bn** of non-cancelable contractual commitments including third-party cloud capacity — **$53.52bn falling due in 2026 alone** | 10-Q, 30 Jun 2026 |
| **CoreWeave** | **$60.7bn** of remaining performance obligations, up from $15.1bn a year earlier, weighted-average term ~5 years, take-or-pay | FY2025 10-K |

That CoreWeave figure deserves a moment. **$60.7bn of RPO is, by definition, $60.7bn of purchase obligations sitting in customers' footnotes** — a top-down, filing-verified anchor for the committed-capacity market that is far harder than any estimate in the package. Use it.

**The product this implies:** a tool that classifies a portfolio of compute contracts against IFRS 16 B20 / ASC 842 identified-asset and control tests, and produces the uncommenced-lease disclosure. Mandatory. Auditable. Recurring annually. And it requires exactly the contract-terms dataset that T&E Register already has to ingest.

This should be a named product line in the roadmap, not a footnote. It is the most defensible non-discretionary demand in the entire analysis, and it is the one I nearly missed.

---

### Channel 3 — A listed derivative settling against the index

Already in the plan, restated for completeness because it is the strongest *if* it happens. If CME or ICE ever settles a contract against a T&E reference, every participant in that contract is compelled to care about the methodology. That is statutory-grade forcing, delivered privately.

This is why the CFTC comment letter matters out of all proportion to its cost, and why Tension 5 below must be solved *before* it becomes relevant rather than after.

---

### Channel 4 — Anchor buyers contracting into the standard

The concrete version, because "get anchor customers" is not a plan.

**The clause.** Get three to five enterprises to write a price-reference clause into a real procurement contract with a provider. Something in the shape of: *"Where the Committed Rate exceeds the applicable T&E Index reference for equivalent grade, region and data class by more than X% averaged over any calendar quarter, the parties shall meet to review pricing."*

That clause does four things at once: it gives the buyer a renegotiation trigger they currently do not have; it gives the provider a defensible answer to *"how do I know this is a fair price"*; it makes the index load-bearing in a document neither party can unilaterally change; and it is exactly the mechanism by which Platts became unavoidable in oil without ever touching a barrel.

**Who signs first.** Not the largest company you can reach — the one with the most painful commitment relative to its size and the least negotiating leverage. A mid-market enterprise that over-committed has every incentive to import an external reference; a hyperscaler-scale buyer has its own price discovery and does not need you.

**Sequencing note.** This channel cannot start before the index has any prints. It is a month-18 activity, not a month-3 one. Say so in the plan rather than implying it is available early.

---

### Channel 5 — Make the provider want the index

This is the argument the package was missing, and it inverts the relationship.

The existing pitch to a provider is the IPv4/RIPE argument: transferability is not a leak in your commitment product, it is the feature that makes customers willing to sign a bigger one. Correct, but it asks the provider to give something up.

**The second argument asks them to gain something.** A CFO staring at a $50M capacity commitment has no benchmark against which to justify it to a board. That absence is friction on the *provider's own enterprise sales cycle* — deals slow down or shrink because the buyer cannot defend the number internally.

You do not have to make this argument in your own words. Silicon Data's CEO made it inside CME's own press release: *"For years, two companies buying the exact same GPU capacity could pay wildly different prices with no way to know who got the better deal. They will now have a benchmark to check that against."*

**So the provider conversation has two halves, and the second is the one that opens the door:**
1. Transferability makes your commitments easier to sign, so you sell more commitment. *(Asks them to give.)*
2. A public reference price shortens your enterprise sales cycle, because your customer's CFO can finally justify the commitment to their board. *(Offers them something.)*

Lead with the second. It reframes the index from a threat to the provider's pricing power into a tool for their sales team — and it is the version that gets a second meeting.

---

### Tension 3 — the honest bottom line

**None of these is a statute, and the package should stop implying the sequencing precedent transfers cleanly.** Nord Pool had a law. T&E has five weaker mechanisms that must be run in parallel and none of which is guaranteed.

What changed as a result of doing this work: the strongest channel is not the one the strategy assumed. Compulsory demand attaches to **the index via the price-spread test**, and to **lease classification**, both of which sit further up the stack than T&E Register. That argues for pulling the price-curve engine *forward* in the roadmap and treating the utilisation forecast as the companion rather than the headline.

**The residual risk is unchanged and should stay in every investor conversation:** if none of these five achieves adoption, Layer 3 never happens and T&E is a good FinOps company with a good desk attached. That is survivable and unexciting, and it should be named rather than discovered.

---

## Tension 4 — Building the buy side

**The problem restated.** Layer 0 originates commitment holders, who are structurally long. The financial model hard-codes buyers at a fixed 3.1× multiple of sellers with no funnel, no CAC and no channel, and the GTM plan is entirely sell-side. This is the mirror image of the critique the package levels at Touchmark.

**The resolution was hiding inside the Register the whole time, and I did not see it.**

### The exposure register is already two-sided

A company is not "long capacity" as a single fact. It is long in the grades it committed to and short in the grades it consumes on demand. And in this market almost everyone is multi-vendor — enterprise LLM API spend splits roughly Anthropic 40% / OpenAI 27% / Google 21%, and almost nobody commits to all three.

So the typical Register customer is **long a committed grade and short an uncommitted one, simultaneously.** The product does not merely reveal that they have surplus. It reveals *both sides of their position*, in the same report, on the same screen: *"you are long $2M of G2 capacity expiring in March and short roughly $400k a month of G1."*

That is the two-sided book, and its customer acquisition cost is zero because they are already a customer.

This is the single strongest source of buy-side flow and it needs to be modelled explicitly. The current model treats sellers and buyers as disjoint populations acquired through separate funnels. They are substantially **the same population, on opposite sides of different grades** — which is why the grade-and-region decomposition in the contract spec is not just a fungibility fix, it is the thing that makes one customer count twice.

### The full ranking

| # | Source | CAC | Why it works | Confidence |
|---|---|---|---|---|
| **1** | **Cross-grade Register customers** | ~Zero | Already acquired; the product itself reveals the short leg | **High** |
| **2** | **Providers and neoclouds as natural shorts** | BD, already budgeted | They hold capacity and want to lock revenue. *"Offtake is the most important word in all of AI."* Compounds with the Layer 1 relationship | **High** |
| **3** | **CFO hedging demand** | Marginal | Same buyer as the Register, one quarter later, once they have seen their own exposure quantified | **Medium** |
| **4** | **Emerging-market physical demand** | High, unproven | Converts capacity worth $0 at expiry into $0.20–0.40. Real, but needs physical delivery, which needs provider consent | **Low — do not build GTM on it yet** |
| **5** | **RFQ quote panel** | Operational | Guarantees every RFQ receives a quote. **Broker function, never dealer** | **Mechanism, not a source** |

### The point that strengthens the whole thesis

Sources 1 and 2 together are **a consumer-hedger and a producer-hedger** — an enterprise fixing its cost and a provider fixing its revenue. That is the classic commodity-market pairing that Working describes, and it means T&E's early market is **not speculator-dependent.**

This matters more than it sounds. Every failed contract in the literature failed partly because speculators would not provide liquidity — Gray's condition that price variance must originate on the supply side, Petzel's requirement for a correlated neighbour to spread against. A market whose two sides are both commercial hedgers with genuine exposure does not need speculators to function at launch. The package currently under-claims this and should not.

### Two operational rules

**Never quote your own book.** Source 5 must be a *broker* function — T&E solicits quotes from a panel of providers and never quotes as principal. Quoting would put inventory on the balance sheet, damage the Howey "efforts of others" defence, and create exactly the conflict that Tension 5 is about. Solicit, route, never make.

**Measure the right thing.** The metric that predicts whether this market lives is **two-sided coverage — the percentage of RFQs receiving two or more independent quotes.** Not registrations, not members, not listings.

Arbinet's tell was that member count grew 74% in a year while volume grew 6%: members joined, discovered each other, and contracted bilaterally off-exchange. **Registration growth against flat fill rate is the specific early-warning signature of a venue being disintermediated by its own users.** Put two-sided coverage on the weekly dashboard from the first RFQ, and treat rising membership with flat coverage as an alarm rather than traction.

---

## Tension 5 — You cannot credibly run both the venue and the benchmark

**Newly identified, and it is the one most likely to become a real headache, because it gets harder to fix the longer you wait.**

T&E's plan is to operate a venue *and* publish the index that prices what trades on it. That is precisely the conflict both relevant rulebooks single out.

- **CFTC Appendix C to Part 38** requires that a listing venue verify a third-party index provider *"utilizes business practices that minimize the opportunity or incentive to manipulate the cash-settlement price series,"* naming *"lock-downs, prohibitions against derivatives trading by employees"* as examples, and expects an information-sharing agreement with the provider.
- **IOSCO Principle 3** requires policies to identify, disclose, manage, mitigate **or avoid** conflicts of interest; **Principle 5** requires an oversight function that can *"review and provide challenge on all aspects of the Benchmark determination process."*
- **The Baltic Exchange solved this structurally three decades ago:** its panel are participants in the physical market but **not counterparties to the derivative**, and the administrator is separate from the traders. That separation is why the benchmark outlived every venue built on it.

**The resolution, and it costs almost nothing if done early:**

1. **Separate legal entity for the index** from the first day it publishes anything. Not a division. A subsidiary with its own board seat for an independent chair.
2. **An oversight committee with genuine challenge authority** — including at least one member with no economic interest in venue volume, and a documented right to reject a methodology change.
3. **Information barriers** between venue operations and index determination, documented and testable.
4. **A written employee-trading prohibition** covering compute derivatives and any instrument settling against the index. Adopt it voluntarily; it costs a policy document and it is the cheapest credibility asset available before filing anything with a regulator.
5. **The strong version, for when it matters:** before any listed contract could settle against the T&E Index, put the index into a governance structure T&E does not wholly control — an independent administrator, or a contributor-governed committee. This is the move that converts the index from a company asset into market infrastructure, and market infrastructure is the thing nobody can route around.

**Do this before Layer 3 publishes, not when a regulator asks.** Retrofitting governance onto a benchmark already in use is expensive, visible, and reads as remediation.

---

## Tension 6 — The desk cannibalises the venue

**Newly identified.** Every dollar Layer 1 successfully restructures or reallocates in place is a dollar that never clears on Layer 2. The desk recovers roughly 55% of stranded value bilaterally; the venue only ever sees what the desk could not fix. The financial model grows both lines in parallel with zero substitution, which cannot be right.

**But the sequencing is still correct, for a reason worth stating.** The desk is not a competing revenue line — it is how you learn what the contracts actually say, which commitments can be restructured, and which providers will engage. You cannot design a tradeable contract without that knowledge. Arbinet ran a voice-brokerage desk before it ran an exchange; SF Compute brokered deals before it built an order book. **Bilateral first is the normal path, not a detour.**

Three changes follow:

1. **Model the substitution.** Layer 2 notional should be net of Layer 1 recoveries, not gross. The correction belongs in the sensitivity section alongside the seller-decay adjustment.
2. **Do not compensate the desk on gross recovered value alone.** A desk paid purely on bilateral recoveries has a standing incentive to keep flow off the venue — which is exactly how a broker-owned exchange dies. Split the incentive: pay on recovered value *and* on venue-routed volume, so the desk is indifferent to where a deal clears.
3. **Draw the line by contract type, not by preference.** Commitments that can be restructured with the provider go to the desk. Commitments whose *price* has moved against the holder go to the venue, because the desk cannot fix a bad price — only a hedge can. That is a clean, non-discretionary rule, and it maps exactly onto the price-versus-volume distinction that Channel 1 turned up.

---

## What changes in the rest of the package

| Document | Change |
|---|---|
| **01 Strategy** | Part 9 Tensions 3 and 4 marked resolved, pointing here. Add Tensions 5 and 6. Note that compulsory demand attaches to the index, not the Register. **And Tension 1's resolution carries the V3 §3 strengthening: the Desk prints without a venue.** |
| **03 Legal & regulatory** | **The desk legal pack moves to weeks 1–2** — written refusal policy, advisory-mandate template, **per-transaction provider-consent instrument** and brokerage terms — because the desk starts in week 1 and the consent instrument is the document that turns a brokered deal into an index-grade print. *Broker, never dealer* (Tension 4) goes into the brokerage terms. Index-entity separation, the oversight committee and the employee-trading prohibition (Tension 5) become month-one governance artefacts rather than Layer 3 ones. |
| **04 Contract spec** | Add the index-governance separation (Tension 5) to the IOSCO section as a structural requirement with a build-by date. |
| **05 PRD** | **Priority change: build the committed-rate vs forward-market-rate spread engine alongside the stranding forecast, not after it.** Add a lease-classification module (IFRS 16 B20 / ASC 842) as a named Layer 0 product line. |
| **06 Financials** | Layer 2 notional net of Layer 1 substitution. Model cross-grade customers as counting on both sides. Revise the desk comp assumption. |
| **07 GTM** | Add a buy-side motion. Add the provider sales-cycle argument as the opening BD move. Move the anchor-clause play to month 18 and say so. |
| **09 Operating plan** | Index entity separation, oversight committee, and the employee-trading prohibition as month-one governance artefacts. Revise desk compensation. |
| **10 YC / pitch** | Never claim auditor compulsion. Use the price-spread framing. Add the CoreWeave $60.7bn RPO as the hard top-down market anchor. |
| **14 YC roadmap** | **§0 fact 5 — one closed brokered trade, the first print — is Tension 1's strengthening in operational form.** Desk outreach starts in week 1 because the print does not require software or a venue, only consent for one deal; the print is what changes the pitch from *"we measure things"* to *"we cleared a trade and published the price."* |

---

## Appendix — what I got wrong, and what it cost

The Part 9 draft asserted that the sequencing template from Nord Pool, EPİAŞ and the EU ETS transfers to T&E. It does not transfer cleanly, and the reason is the one ingredient those markets had and T&E cannot obtain. Naming that was correct.

What was *not* correct was the instinct that followed it — that the substitute for a statute is an auditor. I researched that properly and it does not hold: US GAAP has no onerous contract model, IFRS requires an assessment rather than a measurement, and the discount inherent in a take-or-pay usually defeats the test on volume grounds alone. **Had that gone into a pitch unverified it would have failed in the first meeting with anyone who has audited a large filer.**

The research that killed it produced the better answer. The hook is price, not volume; it attaches to the index rather than the Register; and it fires on the same event that creates hedging demand. That is a stronger position than the one I set out to defend, and it was only reachable by trying to verify a claim I wanted to be true.

**Standing rule for this company, drawn from that:** every load-bearing claim gets verified before it gets said, and the ones that fail verification are worth more than the ones that pass — because what replaces them is usually the real business.
