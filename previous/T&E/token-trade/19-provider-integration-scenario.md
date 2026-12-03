# 19 · Provider Integration Scenario

**Platform:** **Exchange of AI** · `exchangeof.ai` — **Company:** T&E (Token and Exchange), the holding entity, never marketed.
**Prepared:** 7 September 2026 (week 2 of `14-yc-roadmap.md`)
**Status:** Draft v0.2 (14 Sep 2026) — three structural decisions taken by the founder on 7 Sep 2026 (§0); object names and terminology aligned to 20 §0·b (D11, D13). Everything marked **[FOUNDER INPUT]**, **[EST]** or **[VERIFY]** is open.
**Governing strategy:** `../diger/01-V3-the-flywheel.md`. This document does not replace the one-sentence company — *we build the price of compute* — it specifies the rail that produces the prints.
**Companions:** `07-go-to-market.md` §8 (the BD ladder this document expands) · `03-legal-and-regulatory-playbook.md` (the perimeter every mechanic below must stay inside) · `04-market-and-contract-specification.md` §4.1 (physical settlement) · `09-operating-plan.md` §2.6 (the provider BD role) · `20-assignment-market-structure.md` (the market this rail feeds).
**Terminology.** This document's Phases A/B/C are the provider's *integration depth* (`integration_depth {consented, partner, native}`). They are not doc 20's price-formation *modes* (Mode 1–3, `price_mode`) and not the two *forms* of Layer 2 (2·1 assignment, 2·2 standardised, `market_form`). See 20 *Terminology* and D13.

**Read this first.** The corpus already contains the *argument* for provider cooperation (07 §8.1) and the *ladder* of asks (07 §8.2). What it does not contain is the integration itself: what a transfer is mechanically, what the provider must do versus what we do, what each provider can actually reach and when, what we put on the table, how the pilot is designed, and what the provider's own P&L looks like. That is this document. It is written for three readers — the founders, a provider's commercial lead, and an investor who asks *"which provider said yes?"* — and it should survive all three.

---

## 0. Decisions taken 7 September 2026

| # | Question | Decision | Consequence |
|---|---|---|---|
| **D1** | Target depth of integration | **All three depths, as phases; target is native** — a transfer control inside the provider's own console with T&E as the registry, matching, verification and price behind it | The roadmap is Phase A → B → C with exit criteria (§3). Every provider is placed on that ladder individually (§5). "Which provider said yes" has a phase-specific answer at every point in time. |
| **D2** | What is transferred | **A usage-right slice first; the contract stays with the seller. Novation only if a provider prefers it.** | The slice is a provider-side billing attribution, not a change of counterparty (§2). This is what makes Phase A possible today and Phase C a billing feature rather than a legal-department project. |
| **D3** | What the provider is offered | **Everything is on the table, decided per provider** — data, co-sell evidence, an index seat, a share of the transfer fee | Requires a written offer ladder with ceilings, so "everything on the table" does not become "everything given away" in the room (§4). |

---

## 1. The thesis, in the provider's terms

**Today's loop, as observed.** An enterprise negotiating an annual AI commitment sizes it to the *safe* number, not the *needed* number, because unused commitment is forfeited and no provider permits third-party transfer. When the safe number runs out it either buys at list — the commitment discount gone — or defers the renewal because the last one was sized wrong. Separately, the enterprises that sized *up* are stranding: Flexera's 29% (2026, first uptick in five years, AI-attributed) measures provisioning waste; Finout's finding that no AI vendor discloses rollover treatment is what connects it to commitment forfeiture. Both failure modes exist in the same market, often in the same company across two years.

**What the provider loses.** Not breakage — breakage is its revenue and it knows it. It loses (i) the gap between the safe number and the needed number, every contract, every year; (ii) list-rate spillover that leaks to a second provider because the committed one is exhausted; (iii) renewals shrunk or deferred by a customer who was burned; (iv) a longer enterprise sales cycle, because a CFO cannot defend a large commitment to a board with no benchmark — Silicon Data's CEO said this inside CME's own press release.

**What transferability changes.** The customer signs to the needed number, because surplus has a floor above zero. Surplus moves to a second customer who consumes it at the committed rate instead of buying at list elsewhere. The provider sells more commitment, loses breakage, and gains a customer relationship on the buy side it did not have. The sentence to the provider's VP of revenue is unchanged from 07 §8.1: **transferability is not a leak in your commitment product; it is the feature that makes customers willing to sign a bigger one.**

**Evidence status — state this in every room before anyone asks.** The mechanism is documented in two analogous markets: IPv4, where registry policy liberality now determines where liquidity migrates (RIPE +6.8M addresses in 2025; LACNIC, which bans leasing, its steepest-ever outflow), and ticketing, where MLB made StubHub its official reseller in 2007 once resale was shown to create primary demand. **It has not been demonstrated for AI commitments.** The one provider with data — AWS, RI Marketplace — capped its secondary (12% take, $50,000 lifetime seller cap) and banned third-party RI/Savings Plan transfers outright in June 2025. That is evidence *against* the uplift, or evidence that RI transfers carried fraud and operational cost the uplift did not cover; we do not know which. Our hypothesis is that AI commitments differ in the direction that helps — model-locked, deprecation-exposed, sized on pilot extrapolations — so under-commitment is more severe and the uplift larger. **It is a hypothesis.** The instrument that tests it is `07-go-to-market.md` §12 metric 11, **renewal delta measured against a control group from customer one**, and it cannot be backfilled. Until it reads, this document's provider business case (§7) is a formula with one unknown, and we say so.

---

## 2. The object of transfer — the slice

**Definition.** A **usage-right slice** is a defined quantity of a seller's existing commitment — expressed in the commitment's own unit (PTU-months, GSU-months, TPM for a window, prepaid dollars of a named instrument), with the commitment's own constraints inherited (model or model family, region, data class, expiry) — that the provider provisions to the **buyer's own account** and bills to the buyer **under the buyer's own agreement** at the seller's committed rate, while reducing the seller's remaining obligation by the same quantity.

The contract does not move. The counterparty does not change. Nothing passes through T&E. This is the physical-settlement rule of 04 §4.1 and the Anthropic BYOK discriminator — *billed to the key owner under their agreement* — applied to a commitment rather than to a request.

**What must be true at the provider for a slice to exist.** Three operations, and the phase of integration (§3) is defined by who performs them:

1. **Re-point provisioning.** The capacity (throughput, reservation, entitlement) becomes drawable from the buyer's tenant.
2. **Re-attribute billing.** The buyer is invoiced for the slice at the committed rate under its own agreement; the seller is not.
3. **Net the obligation.** The seller's remaining commitment is reduced by the slice, in the provider's own records, in writing.

**The two economic structures, and why the price can be negative.** A slice from a *prepaid* commitment carries no further provider invoice: the buyer pays the seller a transfer price for units already paid for, the seller recovers something from a total loss, the provider is cash-neutral and loses the breakage. A slice from a *take-or-pay* commitment billed over the term is different: the provider now invoices the buyer at the committed rate and relieves the seller. What the buyer pays the seller then depends on where the committed rate sits against the market. **If the committed rate is below market, the buyer pays the seller for the privilege. If the committed rate is above market — the onerous case doc 13 Tension 3 identifies — the seller pays the buyer to take the obligation.** The assignment market (`20-assignment-market-structure.md`) must be designed so that a transfer price can carry either sign and so that its pricing corridor carries T&E's fee (20 §5, D10); a market that only allows positive prices cannot clear the 2027 Hopper inventory, which is precisely the above-market case. **Every closed slice, at whichever sign, is an arm's-length print** and enters the index hierarchy at rank 1b (04 §8.2).

**Money flow.** Transfer price moves buyer → seller through Stripe Connect as the licensed party; T&E invoices its fee separately, to whichever side the fee schedule names, never as a spread and never on float. No escrow, no holdback past 28 days (03 §5).

**Novation, held in reserve.** If a provider prefers to move the contract itself — its counterparty changes, the buyer assumes the remaining term — we accommodate it; it is cleaner for the provider's revenue recognition and worse for its legal team. It is offered only when a provider asks. **[VERIFY with counsel: whether a slice under Phase A, documented as a consented reassignment, has any different treatment from a novation under Turkish and Delaware law for the transfer price and for T&E's fee; and whether the seller's obligation netting changes the provider's revenue recognition in a way its finance team will resist.]**

**Per-instrument feasibility of a slice, today.** The column that matters is the last one: who can perform the three operations without a policy change.

| Instrument | Slice unit | Native mechanic that exists | Cross-customer slice today requires | Notes |
|---|---|---|---|---|
| **Azure PTU reservation** | PTU-months, model-locked | Exchange (region / term / deployment type / payment option); scope change within a billing account | Provider action, or the CSP book (§3 Phase B) | **1 Feb 2027 cliff:** reservations for savings-plan-supported services become non-exchangeable except one final exchange if purchased before that date. A dated demand wave. **[VERIFY: whether scope can be moved across customers inside one CSP partner's billing relationship.]** |
| **OpenAI Guaranteed Capacity** | TPM for a window, 1–3 yr | Portable across model families and clouds, by design | Order Form amendment on both sides — provider action | The only commitment instrument whose design does not prevent transfer. If anything moves first, this. No read-only capacity API — attestation is weak (08 §2.2). |
| **AWS Bedrock Provisioned Throughput** | Model units × hours, model-locked, billed hourly regardless | None | Provider action; AWS banned third-party transfers June 2025 | Data briefing only (07 §8.3). Do not propose a slice here in 2026. |
| **Google Vertex GSU** | GSU-months | Scope change via account team; early cancel bills full term | Provider action; GCP Service Specific Terms §14 "Resold Customers" is a published framework | Ask them to apply something they already wrote. |
| **Anthropic Priority Tier / Order Form minimums** | Prepaid dollars or committed throughput, Claude-only | None; BYOK carve-out written down | Provider action; most restrictive language, most recent enforcement | Stage 0 only, for a long time. |
| **Neocloud take-or-pay (CoreWeave, Nebius, Lambda, Together, Crusoe)** | GPU-hours or node-months | Bilateral contracts — everything is an amendment | Provider action, but the least bureaucratic | 96% of CoreWeave's revenue is take-or-pay and it is sold out. Their customers' stranding is their renewal risk. **The first real consent conversation.** |

---

## 3. Three depths, three phases

Each phase is defined by **who performs the three slice operations** and by **what the provider had to change** to allow it. Each has an exit criterion that is a fact, not a feeling.

### Phase A — Consented reassignment, deal by deal *(available today)*

**Who does what.** T&E finds the counterparty, prices the slice, runs KYB on both sides, prepares the paperwork; the provider's account team performs all three operations by hand; both customers sign; the provider countersigns a one-page consent for that transaction. The provider changes **no policy**. This is the commercial conversation 14 §2 W1 starts in week 1.

**Artefacts we own, drafted once, reused forever.** (i) A consent request letter to the account owner, one page, naming both parties, the slice, the term, and the fact that T&E is broker and not principal. (ii) A slice schedule — the amendment language for the seller's and buyer's order forms, drafted so the provider's legal team edits rather than writes. (iii) A provisioning instruction — the console or API steps for the provider's engineer, per instrument. (iv) An evidence pack — the two signatures, the consent instrument, the provider's confirmation of netting, and the price, which is what makes the slice an index-grade print. **[FOUNDER INPUT: counsel to draft (i) and (ii) in week 3; the roadmap has "counterparty search opened" in week 3 and "consent requested in writing" in week 4.]**

**The §D.4 question, which counsel must answer before the first counterparty call.** Anthropic's terms prohibit *supporting any third party's attempt* at restricted conduct, and other providers have cousins of the clause. A counterparty search *before* consent is arguably "support". Our position: the search is conditional, disclosed to the provider in the consent request, and nothing executes before written consent. **[VERIFY with counsel: that a disclosed, conditional counterparty search does not itself breach §D.4-family clauses; if it does, the consent request precedes the search and the pipeline reorders.]**

**Exit criterion → Phase B:** **three closed slices with two different providers**, each with a countersigned consent instrument and an evidence pack good enough for the index. Not LOIs. Not internal reallocations.

### Phase B — Partner channel *(months 3–12)* **[EST]**

**Who does what.** T&E holds a partner status that gives it a **book** — a set of end customers whose commercial relationship with the provider runs through the partner. Inside that book the partner can, under existing programme rules, re-provision and re-attribute; the provider changes no policy, it applies its partner programme. The three operations are performed by the partner (us, or a partner we work through) rather than by the provider's account team.

**The concrete path is Azure CSP indirect reseller: $1,000 of trailing-12-month CSP revenue, MFA, a security contact, MPA acceptance** — the cheapest legitimate resale licence anywhere (07 §8.3, 08 §2.2). Google's Partner Advantage plus Service Specific Terms §14 is the second. OpenAI's Partner Network (launched 14 June 2026) is a relationship, not yet a book. **[VERIFY: what a CSP indirect reseller may actually do with a reservation purchased on behalf of customer A when customer B in the same partner book needs it — scope change, exchange, or nothing. This is the single fact that decides whether Phase B is a product or a paperwork shortcut. A Turkish Microsoft partner already holds this answer.]**

**The limit, stated honestly.** Phase B reaches only customers who buy through the partner. Migrating an enterprise's existing commitment into a CSP book is itself a commercial event with a cost, and the largest commitments — EA-negotiated PTU, direct OpenAI order forms — sit outside any partner book. Phase B widens Phase A; it does not replace Phase C.

**Alternative to holding the book ourselves: work through a Turkish MSP that already holds it.** Faster, less capital, one more party in every deal. **[FOUNDER INPUT: is there a Microsoft/AWS/Google partner in Istanbul you can speak to this month? A partner with an existing PTU customer base is worth more in Phase B than any provider meeting.]**

**Exit criterion → Phase C:** **a provider's commercial team has cited our slice data or our renewal evidence in its own internal case** — i.e., they want it — and **one provider has granted a standing carve-out** covering a class of transfers rather than one deal (07 §8.2 stage 3, second step).

### Phase C — Native *(months 12–24+)* **[EST]**

**Who does what.** The provider performs all three operations as a product feature — a transfer control in its own console or a transfer endpoint in its billing API — and T&E is the party behind it: the registry of transferable commitments, the KYB and provenance attestation, the matching and price, the surveillance, and the print. The provider changes policy: transfers are permitted, on its terms, through a party it has designated. This is Ticketmaster naming StubHub the official reseller, and it is the AWS RI Marketplace with the cap removed and the administrator external.

**What we ask the provider to build.** As little as possible, because every line of code is a reason to say no: (i) a **`transfer_entitlement`** object — the provider's name for the slice (20 §2, D11), with the constraints inherited; (ii) a **re-attribution** call — provision the entitlement to a named tenant, bill that tenant, net the source; (iii) a **read-only listing hook** — the commitment's transferable remainder visible to the registry with the customer's consent. Everything else — discovery, pricing, verification, settlement of the transfer price, publication — is ours.

**What we never ask.** A resale licence for T&E. Custody of keys or credits. Exclusivity — a single-provider market is not a market, and exclusivity would make us the provider's feature (07 §8.4: read the caps to learn whether you are being offered a business or a feature).

**The compete-and-capture assumption.** A provider that reaches Phase C has also learned enough to build the closed version itself. **Assume it does.** The layer it cannot build is the cross-provider one — a customer long PTU and short Bedrock cannot be served by either provider's own venue — and the price it cannot publish is the price of its own product (IOSCO P7; the CFTC's criticism of posted-rate indices). Phase C is defensible exactly to the extent that the registry is multi-provider and the index is separately governed before any provider asks for it. That is why 13 Tension 5's index-entity separation is a month-one governance artefact rather than a Layer 3 one.

**Exit criterion:** the first listed derivative that settles against a T&E series containing native-transfer prints. That is the end of this document and the beginning of `01-V3-the-flywheel.md` §8.

---

## 4. What the provider is offered — the ladder and the ceilings

Decision D3 puts everything on the table. A table without ceilings is a giveaway, so the ladder below is ordered by cost to us, each rung has a ceiling, and **no rung is offered before the provider has declined the one above it.**

| Rung | Offer | Cost to T&E | Ceiling / rule | When |
|---|---|---|---|---|
| **1** | **The anonymised stranding curve for their own instrument** — how much of their customers' committed spend is on track to strand, by expiry month | Zero. It is a by-product of Register. | Aggregated across ≥5 tenants, never attributable. Requires the telemetry licence settled in every customer contract from day one (07 §6). | **Always first.** Nobody refuses a briefing that hands them data about their own product they cannot get from their side. |
| **2** | **Co-sell evidence** — *"commitments we have measured renew larger; here are three"* | Zero once metric 11 reads. | Only with the customer's consent to be named; only measured against a control. | Stage 2 (07 §8.2). The flip. Cannot be backfilled. |
| **3** | **Joint anti-grey-market posture** — KYB, provenance attestation, refusal of deep-discount inventory, a shared abuse feed | Low. It is our own rulebook (08 §2). | We share signals, never customer identities without consent. | Any time. The BOTS Act pattern: the legitimate secondary and the primary jointly criminalise the illegitimate one. Fastest route from hostile to co-opt. |
| **4** | **A named seat on the index oversight committee**, and methodology consultation | Low; governance already planned. | One seat per provider; providers never a majority; no provider sees the input data of another; they cannot administer their own price. | Stage 4. Influence over a benchmark they cannot own. |
| **5** | **A share of the transfer fee on transfers of their instrument** | Real. | **Phase C only.** Never a share of Register subscription or index licensing. Capped at **[50%] of the transfer fee on their instrument [EST — FOUNDER INPUT]**, and only in exchange for the three operations being native. Reference point: AWS keeps 12% of upfront on its own marketplace; a provider will ask for at least what it would have taken itself. | Only when a provider says *"this is our product; what is our share?"* — and never before. |
| **✗** | Exclusivity · custody of keys or credits · a discount percentage on their product · a resale licence for T&E · price-floor or price-cap administration by the provider | — | **Never.** Each one converts us into a feature, a reseller, or a manipulation vector. | — |

**Rule on money.** Rung 5 is offered only in Phase C, only when asked, and only against native operations. Offering money in Phase A buys nothing — the account team is not measured on it — and it teaches the provider that consent has a price.

**Rule on discount language, restated because it is the tripwire most likely to be tripped in a Turkish sales culture.** We never quote a discount percentage on a provider's product to that provider's commercial team. The slice price is a market outcome we publish; it is not a discount we grant.

---

## 5. Provider by provider

The order and the timing revise 07 §8.3 in one respect: the target of each conversation is now a phase on the ladder in §3, and each row says what phase that provider can realistically reach by when.

| # | Provider | Instrument | Opening | Phase A by | Phase B by | Phase C plausible? | Notes |
|---|---|---|---|---|---|---|---|
| **1** | **Microsoft / Azure** | PTU reservations | Partner development manager (Türkiye) → CSP indirect reseller | Week 6–10 **[EST]** — one consented scope move, intra-group | Month 3–6 via CSP book | Yes, and it is the most plausible Phase C target: reservation exchange already exists as a product, so "transfer" is one more option on a screen that already has four | **Week 4** meeting (14 §2). The 1 Feb 2027 cliff is the demand wave and the deadline — after it, the exchange limb narrows to one final exchange. |
| **2** | **Neoclouds** (CoreWeave, Nebius, Lambda, Together, Crusoe) | Take-or-pay GPU contracts | VP Revenue Operations / Head of Commercial | Month 2–4 — the first real arm's-length consent | n/a (no partner programme; everything is bilateral) | Yes, fastest — a small commercial team can decide in a week | Sold out and raising prices: breakage is worth more to them, not less (§7). The argument is **RPO quality and renewal**, not margin. |
| **3** | **OpenAI** | Guaranteed Capacity | Partner Network → GC commercial owner | Month 6–12 — one GC re-point across two customers | n/a | Yes; the instrument is designed for portability | Best target instrument in the market; weakest attestation. |
| **4** | **Google Cloud** | Vertex GSU | Partner Advantage manager → Vertex commercial | Month 6–12 | Month 9–15 via §14 Resold Customers | Possible | Ask them to apply a framework they already published. |
| **5** | **AWS** | Bedrock Provisioned Throughput | RI Marketplace / Bedrock product — **data briefing only** | Not in 2026 | No | Not while the June 2025 ban stands | They ran the experiment and closed it. Approach as measurement. Their reasons for closing are the most valuable interview in this document — ask. |
| **6** | **Anthropic** | Priority Tier, Order Form minimums | Claude Partner Network — stage 0 | Month 12+ | No | Not in this horizon | BYOK carve-out is the architecture to point at; nothing else. |

**[FOUNDER INPUT — the question that reorders this table: who do you know today at Microsoft Türkiye, AWS Türkiye, Google Cloud Türkiye, OpenAI, Anthropic, or at a Turkish partner/MSP that resells any of them? A warm path to a partner development manager moves Azure from week 4 to week 2; a warm path to a neocloud's commercial lead moves the first arm's-length print from month 4 to month 2.]**

---

## 6. The pilot — intra-group first, then two strangers

**Why a holding.** The least threatening fact pattern a provider can be asked to consent to is a move *inside* one customer group: subsidiary A over-committed, subsidiary B on list-rate on-demand, same holding, same provider, same account team, often the same EA. The provider loses nothing it recognises as revenue — the group was going to renegotiate anyway — and gains a customer that consolidates. For us it is the first slice mechanic executed end to end, the first Desk revenue, and the rehearsal for the paperwork. Turkish holdings are built for this: a dozen subsidiaries, separate tenants, one procurement function. **[FOUNDER INPUT: name the holding or multi-subsidiary group you can reach. Doc 07 §5's wave lists name targets; none is a relationship.]**

**Pilot 1 — intra-group (weeks 3–8).** *Participants:* one holding, two subsidiaries, one provider (Azure is the natural first, because a scope change within a billing account is an existing operation). *Ask to the provider:* consent to move N PTU-months from tenant A to tenant B within the group, billed to B. *What it proves:* the three operations can be performed, the paperwork survives the provider's legal review, and we can price a slice. *What it does not prove:* an arm's-length price. It is Desk revenue and not a print (04 §8.2). *Metrics:* hours-to-close, cost-to-onboard, days from consent request to consent, number of provider-side edits to our amendment language.

**Pilot 2 — two unrelated customers (weeks 6–12).** *Participants:* a seller from the desk list (a stranded commitment with a named expiry) and a buyer from the buy-side list (active on-demand spend on the same instrument). *Ask:* consent for one slice between unrelated parties at a price both agreed. *What it proves:* **the first print** — 14 §0 Fact 5. Take the smallest one that closes. *Rule:* T&E is broker, never principal; the print is excluded from the index if we are a party.

**Pilot 3 — the standing carve-out (months 6–12).** After two or three consented slices with one provider, ask for a written carve-out covering a defined class — e.g. *transfers of Instrument X between KYB'd T&E members, up to Y per quarter, with T&E's evidence pack as the consent record.* This is the Phase B exit criterion and the first policy change. Take terms that look small.

**What ends a pilot immediately.** A provider's request that we hold keys or credits. A request that we quote a discount. A counterparty that fails KYB. A slice priced more than 60% below the prevailing reference for the same instrument — the stolen-inventory signal of 09 §(d), applied before there is a venue.

---

## 7. The provider's business case — the formula, and its one unknown

Write the provider's decision the way its revenue owner will model it. Per commitment instrument, per year:

```
ΔProvider  =  U · m           (uplift: commitment signed above the "safe" size × margin)
           +  S · (r_c)       (spillover recaptured: list-rate demand that leaked to a
                               competitor, now served as slices at the committed rate)
           +  ΔR · L          (renewal probability change × customer lifetime value)
           +  F               (any fee share under §4 rung 5 — Phase C only)
           −  B               (breakage forgone: forfeited commitment that was pure margin)
           −  P · (r_l − r_c) (on-demand premium forgone: spillover that would have been
                               served at list to the same customer, now served at committed rate)
           −  O               (operational and fraud cost of running transfers)
```

**The honest reading.** *B* is real and it is 100% margin; no provider gives it up for a story. *P* is real for a supply-constrained provider — a sold-out neocloud would have sold the freed capacity again at list — which is why breakage is worth *more* to the constrained provider, not less, and why the neocloud argument must be **RPO and renewal**, not margin. *O* is the AWS lesson: fraud on RI transfers may be the actual reason the marketplace was capped. **The term that decides the sign is *U*, and *U* is the one number nobody has.** Everything in §1's evidence status reduces to it.

**What we can offer each provider in this formula, today.** The stranding curve (rung 1) gives them *B* for their own instrument — a number they do not have from the buyer's side. Metric 11 gives them *U* and *ΔR* once it reads. The KYB and provenance rulebook gives them *O* lower than AWS achieved. The fee share gives them *F*. **The pitch to a provider is therefore not "trust us that U is large"; it is "here is B measured, here is how we measure U, here is how O stays small, and here is your seat at the table where the price is set."**

**Illustrative only — the shape of a case, not a claim.** **[EST — replace with measured values from the first ten tenants; never show this table to a provider with these numbers in it.]** A provider with $100M of annual commitment revenue on one instrument, breakage of 20% ($20M, all margin), and a measured uplift of 15% on transferable commitments at a 60% contribution margin gains $9M of uplift margin against $20M of breakage forgone: **negative** before renewal and spillover effects. At 35% uplift the same case is roughly break-even; renewal and RPO effects have to carry the rest. **This is why "everything on the table" matters** — for most providers the pure-margin case does not close on uplift alone, and the decision is made on sales cycle, share shift, and the fact that a competitor will do it first.

---

## 8. Risks on this path, and what each one does to the phases

| # | Risk | Detection | Response |
|---|---|---|---|
| **R1** | **Provider says no, repeatedly, at Phase A** | Two consent requests refused by the same provider, or one refused in writing citing terms | Move to a different instrument (neocloud, GC); keep the Register relationship — measurement needs no consent. Financial settlement against the index needs no provider at all (03 Layer 2) and remains the escape. |
| **R2** | **Consent takes longer than the commitment has left** | Days-to-consent exceeds days-to-expiry on the seller's commitment | Instrument the metric from pilot 1. Only work commitments with ≥120 days remaining until consent cycle time is known. 09 §(d): an Azure exchange or Vertex scope change is impractical inside 90 days of expiry. |
| **R3** | **Compete-and-capture: a provider builds its own capped venue after learning from us** | A provider requests our rulebook, our KYB flow, or our pricing method in detail during Phase B | Expected; it is where the money goes. Keep the registry multi-provider and the index separately governed before Phase C is offered. Never hand over the surveillance method. |
| **R4** | **We are read as a reseller** — by a provider's legal team, a customer's procurement, or a regulator | Any provider communication using "resale", "reseller" or "intermediation" about T&E | The four structural defences (09 §(e)): never hold credits, never transfer keys, never in the token payment chain, advisory with the customer's signature on every provider document. The slice is billed by the provider to the buyer. Say it first. |
| **R5** | **The 1 Feb 2027 Azure cliff passes with no Azure slice done** | Calendar | The demand wave was the argument; after it the argument is weaker but the inventory is larger (one final exchange, then nothing). Treat the cliff as the deadline for pilot 1, not for the Azure relationship. |
| **R6** | **Phase B has no legal content** — the CSP book cannot move a reservation between customers | The [VERIFY] in §3 Phase B returns "nothing" | Phase B becomes a distribution channel (reach Tier A customers through partners) rather than an operating mechanic; Phase A runs longer and Phase C is asked for sooner. |
| **R7** | **The transfer market standardises into a forward market** — fungible slices, forward-dated, a public price, easy transfer — and dissolves the forward exclusion (03 §5) | Counsel's review of `20-assignment-market-structure.md` | Slices are specific and non-fungible by construction in this phase; delivery of the entitlement is immediate even where consumption runs over the term **[VERIFY: that provisioning to the buyer's tenant constitutes actual delivery under *Monex* — meaningful possession or control — notwithstanding consumption over time]**; no leverage, margin or deferred payment; cash-settled instruments only with or as a DCM. |
| **R8** | **A provider grants Phase C to us and a closed version to itself simultaneously** | Announcement | Fine. Theirs is single-provider; ours is not. Publish the price of both. |

---

## 9. Twelve-month provider plan — September 2026 to August 2027

Interlocks with `14-yc-roadmap.md` for weeks 1–8; owners are **CF** (commercial) and **Ç** (technical) as there.

| Period | Provider track | Fact that defines done |
|---|---|---|
| **W2 · 7–11 Sep** | Holding pilot candidate named; warm paths to Microsoft Türkiye PDM and one neocloud commercial lead mapped — CF. Consent letter and slice-schedule brief to counsel — CF. | Names on paper, with the path to each. |
| **W3 · 14–18 Sep** | Counterparty search opened on commitment #1, disclosed and conditional (§3 A) — CF. Counsel answers the §D.4 question — CF. Slice data model (`listing`, `slice`, `consent_instrument`, `execution_confirmation`, `evidence_pack`, `corridor` — 20 §13, D11) sketched alongside the Register schema — Ç. | Counsel's written answer in hand. |
| **W4 · 21–25 Sep** | **Azure PDM meeting held**, second argument led (sales cycle), CSP indirect-reseller application started — CF. Pilot 1 consent requested in writing — CF. | One provider meeting written up; one consent request sent. |
| **W5–W6 · 28 Sep–9 Oct** | Neocloud stage-0 briefing with the first stranding curve (≥3 tenants) — CF. Pilot 1 consent received or refused — CF. CME lists 5 Oct: reaction written for both outbound and the letter. | Pilot 1 status known. |
| **W7–W8 · 12–23 Oct** | CFTC letter filed 13 Oct; the letter describes measurement and price formation, **never the transfer venue** (11 §2). Pilot 2 both sides named, consent requested — CF. | **First print or a dated reason why not.** |
| **M3–M4 · Nov–Dec 2026** | Pilot 2 closed; second neocloud approached; CSP status granted **[EST]**; the Phase B [VERIFY] answered by a Turkish Microsoft partner. Renewal-delta instrument live on every tenant. | Three closed slices across two providers → **Phase A exit.** |
| **M5–M6 · Jan–Feb 2027** | **Azure cliff 1 Feb**: every Azure tenant's final-exchange decision made before it. OpenAI Partner Network application; GC commercial owner identified. YC (M6) — the provider track is the "unfair advantage" answer. | Cliff passed with N final exchanges executed. |
| **M7–M9 · Mar–May 2027** | First standing carve-out requested from the provider with the most closed slices (pilot 3). Google Partner Advantage. First co-sell evidence (three named renewals vs control) if metric 11 reads. | Carve-out draft in a provider's legal queue. |
| **M10–M12 · Jun–Aug 2027** | Carve-out signed or refused → Phase B exit decision. Index oversight committee constituted with the first provider seat offered (rung 4). Provider BD lead hire brought forward from M15 (09 §2.6) if two providers are past stage 2. | One standing carve-out; oversight committee constituted. |

**Metric line for the Friday sheet, provider track only:** *consent requests sent · consents received · days-to-consent (median) · closed slices · providers with a closed slice.* Five numbers; nothing else.

---

## 10. What this document changes elsewhere

| Document | Change |
|---|---|
| **04 Contract spec** | Add a Chapter 0 pointer: the standardised `DGT` contract is the standardised form of the market (`market_form = standardised`); the assignment form is doc 20. Rank-1b prints are slices. |
| **06 Financials** | Add the transfer-rail revenue line and its timing per phase; add the provider fee-share as a cost line from Phase C; add the commitment-uplift assumption as an explicit, flagged parameter with a sensitivity. |
| **07 GTM** | §8.2's ladder gains the phase mapping and the offer ceilings of §4 here; §8.3's table is superseded by §5 here. |
| **09 Operating plan** | Provider BD lead trigger becomes *two providers past stage 2*, not M15. Consent-cycle metrics added to runbook (d). |
| **10 YC / pitch** | "Which provider said yes" gets the phase-specific answer. The transfer frame is the VC-facing headline where the audience thinks in marketplaces (per the 7 Sep pitch note); price remains the second beat. |
| **14 Roadmap** | Weeks 2–8 gain the provider-track rows in §9 here. |
| **16 Technical plan** | `listing`, `slice`, `consent_instrument`, `execution_confirmation`, `evidence_pack`, `corridor` tables (20 §13, D11); the slice as a first-class object alongside `commitment`. `transfer_entitlement` names only the provider-native object of §3 Phase C — the resource we ask a provider to expose — never a T&E table. |

---

## 11. Open — for the founder

1. **[FOUNDER INPUT]** Warm paths: Microsoft Türkiye, AWS Türkiye, Google Cloud Türkiye, OpenAI, Anthropic, any Turkish reseller/MSP. Names, or "none".
2. **[FOUNDER INPUT]** The holding or multi-subsidiary group for pilot 1.
3. **[FOUNDER INPUT]** Fee-share ceiling for rung 5 — the document proposes 50% of the transfer fee on the provider's instrument, Phase C only.
4. **[VERIFY — counsel]** The §D.4 conditional-search question; the *Monex* actual-delivery question for slices consumed over time; slice vs novation treatment.
5. **[VERIFY — a Turkish Microsoft partner]** What a CSP indirect reseller can do with a reservation across two end customers in its book.
6. **[VERIFY — AWS]** Why the RI Marketplace was capped and third-party transfers banned in June 2025. Ask in the data briefing. It is the best available evidence on *O* and *U*.

**What `20-assignment-market-structure.md` needs from this document:** the slice definition (§2), the fact that prices carry either sign, the per-instrument constraints inherited by a listing, the evidence pack as the print record, and the rule that in Phase A and B every listing is a specific, non-fungible commitment — which is what keeps it a spot assignment market rather than a forward market.
