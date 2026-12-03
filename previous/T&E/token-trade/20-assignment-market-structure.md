# 20 · Assignment Market Structure — the assignment form of the market

**Platform:** **Exchange of AI** · `exchangeof.ai` — **Company:** T&E (Token and Exchange), the holding entity, never marketed.
**Prepared:** 7 September 2026
**Status:** Draft v0.2 (14 Sep 2026) — built on decisions D4–D6 (§0) and D10–D13 (§0·b), and on `19-provider-integration-scenario.md` §2 (the slice). **[EST]** marks a modelling assumption, **[VERIFY]** a fact to confirm before it is relied on, **[FOUNDER INPUT]** a number only the founders can supply.
**Governing strategy:** `../diger/01-V3-the-flywheel.md`. This market is where the Desk's prints come from before a venue exists, and it is the venue's first form.
**Companions:** `19-provider-integration-scenario.md` (the rail) · `04-market-and-contract-specification.md` (the standardised form of the market — the `DGT` contract; **this document is its Chapter 0**) · `03-legal-and-regulatory-playbook.md` (perimeter) · `08-trust-fraud-and-risk-playbook.md` (KYB and attestation, reused; surveillance, **not** reused here) · `05-prd.md` §3–4 · `16-technical-execution-plan.md` (schema).

**One sentence.** This is a **spot market in the assignment of specific, provider-consented usage-right slices** — each listing is one company's one commitment, non-fungible by construction, delivered by the provider itself, priced bilaterally at first and on a request-for-quote board later — and it is designed to stay a spot assignment market until the day standardisation is chosen on purpose, with counsel, under `04`.

## Terminology — three axes, three names

Until 14 September 2026 the corpus used "phase" for three different things. From this revision each axis has its own name, and code uses the enum in the last column (D13). Doc 19's provider ladder keeps its letters; this document's price-formation steps are **modes**; the two forms of Layer 2 are written **2·1** and **2·2**.

| Axis | What it describes | Values | Scope | Enum |
|---|---|---|---|---|
| **Provider integration depth** (19 §3) | Who performs the three slice operations, and what the provider had to change | **Phase A** consented reassignment → **Phase B** partner channel → **Phase C** native | Per provider | `integration_depth {consented, partner, native}` |
| **Price-formation mode** (§4 here) | How a slice finds its price | **Mode 1** desk-brokered → **Mode 2** RFQ board → **Mode 3** posted listings, then a book | Per instrument (Mode 3: per instrument-region pair); **reversible** | `price_mode {desk, rfq, posted}` |
| **Market form** (§12 here; 06-v2 D7) | What is listed, and who delivers | **2·1 assignment** — a specific slice, provider-delivered (this document) → **2·2 standardised** — `DGT` graded throughput, third-party-delivered (doc 04) | Per instrument-region pair; entered deliberately, never by drift | `market_form {assignment, standardised}` |

The three move independently: Azure can be at Phase C while its PTU listings are still in Mode 1, and an instrument can be in Mode 3 and still in the assignment form. A sentence that says "phase" without a letter, a mode number or a form name is ambiguous and should be rewritten.

---

## 0. Decisions taken 7 September 2026

| # | Question | Decision | Consequence |
|---|---|---|---|
| **D4** | Listing object | **A specific slice of a specific commitment — non-fungible, consent per listing.** The standardised unit (`04` `DGT`) is the standardised form (`market_form = standardised`), entered deliberately. | Every listing carries its provider, instrument, model lock, region, data class and expiry. Two listings are never interchangeable. This is what keeps the market spot and outside the forward perimeter (§10). |
| **D5** | Price formation | **Three price modes: desk-brokered → RFQ → posted listings.** Triggers, not dates (§4). | The first prints are made by phone. An order book is not built until it is cheaper than a phone call. |
| **D6** | Who pays the fee | **Varies by price mode and by provider.** | Requires a fee schedule that is a rule, not a negotiation — §6. The base is sign-independent, so the schedule survives negative prices. |

---

## 0·b. Decisions taken 14 September 2026

| # | Question | Decision | Consequence |
|---|---|---|---|
| **D10** | The seller's floor, and the fee | **The corridor carries the fee, and the take-or-pay floor is the least net cost of exiting.** `floor = seller_fee_per_unit + best_alternative`, where `best_alternative = 0` under prepaid and `−min(committed − use_value, exit_cost)` under take-or-pay (§5). A corridor whose floor exceeds its ceiling is **empty**: the listing is refused with a reason, not cleared at the seller's expense. | v0.1's floor, `−(committed − exit_cost)`, was inverted at both ends and ignored the fee; a seller could clear inside it and finish worse off than by forfeiting. The engine (16 §6.3 `spread-v0`) computes the corrected form. |
| **D11** | Names of the objects | **`listing` is the offer; `slice` is the transferable quantity it describes and, once executed, the thing that was transferred.** With `consent_instrument`, `execution_confirmation`, `evidence_pack` and `corridor` these are the tables of 16. **`transfer_entitlement`** is reserved for the provider-native object of 19 §3 Phase C and is never a T&E table. | Doc 19 §3, §9 and §10 aligned. |
| **D12** | Lifecycle edges, and the money clock | **Every side exit has a named source state** (§3, table of exits); `withdrawn` and `rejected` are states, not footnotes. **The buyer's funds are collected on entry to `consented`**, so the 28-day payout clock (03 §5) starts there and must contain the execution window with margin. | The state machine is an enum with transition guards (16); the clock is a `CHECK`, not a policy. |
| **D13** | Three things called "phase" | **Three axes, three names, three enums** — see *Terminology* above. | Docs 19 and 06-v2 and the model's row labels aligned. |

---

## 1. What kind of market this is — and what it is not

**It is a StubHub-shaped market, not a CME-shaped one.** Each slice is delivered once, consumed once, and specific to a seat. The take rate is therefore percentage-of-value, not basis points (01 L14); revenue is notional × take with no turnover multiplier; and the thing that compounds is not this market's volume but the **prints** it produces, which feed the reference price (`04` §8.2 rank 1b) — the only part of the company with a turnover multiplier.

**It is a physical spot market.** The object transfers now: the provider provisions the buyer's tenant and re-attributes billing (19 §2's three operations) on execution. Consumption may run over the remaining term, but the *entitlement* is delivered at once, into the buyer's own account, under the buyer's own agreement, which is the fact pattern *Monex* requires — meaningful possession or control by the customer — and not a book entry where the seller retains control. **[VERIFY with counsel — 19 §8 R7.]**

**Delivery is by the provider, not by a third party.** This is the single largest simplification relative to `04`/`08`. In the standardised market a seller delivers from its own endpoint and the venue must measure grade continuously because ~46% of relay endpoints substitute models. In the assignment market **the provider delivers the same service it delivers to every customer; nothing can be substituted.** So: no grade surveillance, no probe fleet, no imbalance settlement, no venue guarantee on grade. What remains is ownership attestation, KYB, consent authenticity, payment risk and print integrity (§8). The assignment form costs a fraction of the standardised form and can be run by two people with a spreadsheet, a ledger and counsel.

**It is consent-gated by design.** No listing is visible until the provider's consent for *that instrument class* is either already standing (19 Phase B/C) or has been judged obtainable for that deal (Phase A). A market that lists first and asks later is the grey market with better fonts.

**It is not** a credit resale market (nothing passes through T&E), a forward market (no standardised unit, no forward-dated delivery, no leverage), a derivative (no cash settlement against an index — that is `03` Layer 2's financial leg, offered only with or as a DCM), or a dealer market (T&E never quotes as principal, never holds inventory, never takes a position).

---

## 2. The listing object — the slice record

A listing references one `commitment` (16 §schema) and defines the transferable slice of it. A listing is the offer; the slice is the transferable quantity it describes and, on execution, the object that was transferred (D11). In Mode 1 one listing carries one slice and one buyer. Nothing on a listing is free text; if the seller wants terms the record cannot express, the slice cannot be listed.

| Field | Content | Source | Visible to |
|---|---|---|---|
| `provider`, `instrument` | Azure PTU · OpenAI GC · Vertex GSU · Bedrock PT · Anthropic PT · neocloud TOP | `commitment.kind` | Everyone |
| `constraints` | Model or model family lock · region · data class (residency, retention) · any workload restriction in the order form | Order form, attested | Everyone |
| `unit`, `units` | Instrument-native unit (PTU-months, GSU-months, TPM × window, GPU-hours, prepaid USD) and the quantity offered | Order form + Register telemetry | Everyone |
| `min_lot`, `divisible` | The provider's own minimum increment; whether the slice may be split among buyers | Provider terms **[VERIFY per instrument]** | Everyone |
| `remaining_term`, `expires_on`, `transfer_by` | Term left on the underlying; hard expiry; the last date a transfer can still be consented and executed before expiry, net of the provider's consent cycle (19 R2) | Order form; consent-cycle metric | Everyone |
| `economic_structure` | `prepaid` (no further provider invoice to the buyer) or `take_or_pay` (provider invoices the buyer at the committed rate) | Order form | Everyone |
| `provider_billing_to_buyer` | The rate the provider will invoice the buyer per unit under `take_or_pay`; zero under `prepaid` | Seller's committed rate | **Qualified buyers only**, under NDA — this is the seller's contracted pricing **[VERIFY: order-form confidentiality clauses per provider; Azure PTU reservation pricing is published, OpenAI GC and neocloud rates are negotiated]** |
| `price_corridor` | Computed ceiling and floor for the transfer price (§5) | Spread engine (16 §6.3) | Both sides; the corridor, not the parties' reservation values |
| `corridor_status` | `open`, or `empty` when the floor exceeds the ceiling after fees (§5, D10); an empty corridor is not listable | Spread engine | Both sides, with the gap |
| `ask` | Seller's asking transfer price per unit, **signed** — may be negative (seller pays buyer) | Seller | Mode 3 only; Modes 1–2 carry no posted ask |
| `consent_status` | `standing` (a class carve-out exists) · `obtainable` (desk judgement, with the named consent authority) · `unknown` | 19 §5 consent-authority register | Everyone, as a label |
| `attestation` | Delegated read-only role on the seller's provider tenant, per 08 §2.2, with strength (`strong` / `weak`) | Register connector | Label only |
| `seller_kyb_tier` | T2 minimum (08 §2.1) | KYB | Label only |
| `evidence_pack_id` | Populated on execution (§9) | — | Index administrator |

**Two rules on the record.** *Divisibility:* in Mode 1 one slice has one buyer, because each split multiplies the provider's three operations and the consent paperwork; splits are a Mode 2/3 feature enabled per instrument once a standing carve-out names them. *Withdrawal:* a seller may withdraw an unmatched listing at any time; a matched listing awaiting consent may be withdrawn only by paying the buyer's documented costs **[EST: a flat fee]**; an executed slice is final — there is no reversal at the provider, so there is none here.

**What is never a listing.** Promotional, startup, trial or grant credits (08 R2). Any commitment the seller cannot attest at the provider. Any instrument on which the provider has refused consent in writing for this class (19 R1) — until it hasn't.

---

## 3. Lifecycle — from intake to print

The same pipeline in every price mode; what changes by mode is who performs discovery and pricing (§4).

```
 intake ──► attested ──► kyb_cleared ──► consent_precheck ──► listed ──► matched ──► consent_requested ──► consented ──► executed ──► settled ──► printed
                                                                                                                              (no exit after executed)
```

**Table of exits (D12).** The happy path is the chain above; every side exit below names the states it can leave from. This table is the transition-guard matrix of 16.

| Exit | From | Trigger | Money |
|---|---|---|---|
| `rejected` | `intake`, `attested`, `kyb_cleared`, `consent_precheck` | Attestation cannot be established · KYB fails · the instrument class is refused in writing · the consent authority is unknown · the stolen-inventory floor or an empty corridor (§5) | Nothing collected |
| `withdrawn` | `listed` | Seller withdraws an unmatched listing | Free |
| `withdrawn` | `matched` | Seller withdraws after a match | Seller pays the buyer's documented costs **[EST: a flat fee]** |
| `expired` | `listed`, `matched`, `consent_requested`, `consented` | `transfer_by` passes without execution | Funds collected at `consented` are refunded in full; no fee |
| `refused` | `consent_requested` | Provider declines in writing | No fee |
| `failed_execution` → `refunded` | `consented` | Provider does not confirm the three operations inside the execution window | Buyer refunded in full; seller pays no fee; the event is logged against the provider's consent record |

There is no exit from `executed`, `settled` or `printed`: there is no reversal at the provider, so there is none here.


| State | Entry condition | Owner | Clock |
|---|---|---|---|
| **intake** | Seller identifies a commitment it will not consume — from a Register report, the desk list, or inbound | CF | — |
| **attested** | Delegated read-only attestation live and re-pollable; order form on file with SHA-256; `data_quality = verified` | Ç (connector) / CF (documents) | ≤ 5 business days from intake **[EST]** |
| **kyb_cleared** | Seller T2 (08 §2.1); bank account in the entity's own name and jurisdiction | CF, with the KYB vendor | ≤ 5 business days |
| **consent_precheck** | Desk confirms the consent authority for this provider/instrument is known and the class is not refused; `transfer_by` computed from the consent-cycle metric | CF | Same day |
| **listed** | Visible to qualified buyers (Mode 3) or to the desk's buy-side list (Modes 1–2) | System | Until `transfer_by` |
| **matched** | A buyer and a price agreed (§4); buyer KYB'd (§7) | CF / system | — |
| **consent_requested** | The consent letter (19 §3 A artefact i) sent to the named authority, with the slice schedule attached | CF | **Measured** — this is metric `days_to_consent` |
| **consented** | Written consent, from someone with authority, per transaction (03 Layer 1); no verbal comfort. **The buyer's funds are collected on entry to this state** (D12) | Provider; Stripe on entry | **The 28-day payout clock starts here** and must contain the execution window (≤ 10 business days) with margin |
| **executed** | Provider confirms the three operations in writing: provisioned to buyer tenant, billing re-attributed, seller obligation netted | Provider | ≤ 10 business days from consent **[EST]** |
| **settled** | Transfer price paid buyer → seller via Stripe Connect; T&E fee invoiced separately (§6) | Stripe / T&E | Payout on execution confirmation; **never later than 28 days after the buyer's funds are collected at `consented`** (03 §5 hard rule; a schema `CHECK`, 05 §4.1) |
| **printed** | Evidence pack complete; the transaction entered into `market_reference` at rank `desk_brokered` (Modes 1–2) or `venue_print` (Mode 3) | Index administrator | ≤ 2 business days |
| **rejected / withdrawn / expired / refused / failed_execution** | See the table of exits above — each names its source states and its trigger | — | On `expired` after consent and on `failed_execution` the buyer's funds are refunded in full and the seller pays no fee; `failed_execution` is logged against the provider's consent-cycle record |

**Instrument every transition from the first deal.** `hours_to_close` and `cost_to_onboard` (14 §2 W1 item 8) are transitions on this state machine, not separate spreadsheets. The trend line on `intake → printed` across deals is the only answer to *"isn't this consulting?"* that is a measurement rather than an argument.

---

## 4. Price formation — three modes, three triggers

**The rule under all three: T&E solicits, matches, documents and publishes; it never quotes as principal, never holds a slice, never takes the other side.** A print on which T&E is a party is a related-party transaction and is excluded from the index outright (`04` §8.4).

### Mode 1 — Desk-brokered (`price_mode = desk`) *(from week 1; runs until the RFQ trigger)*

The desk holds two lists (14 §2 W1 item 7): sellers with stranded commitments and named expiries, and buyers with active on-demand spend on the same instrument. It introduces one to the other inside the corridor (§5), by phone and email, and writes the agreed price into the slice schedule. **The price is a bilateral agreement documented by a broker** — IOSCO Principle 8's top rank, with both signatures and the provider's consent instrument attached, which is *more* evidence than a venue print carries.

*Discipline:* the desk shows both sides the corridor and the reference basis for it; it does not show either side the other's reservation value; it does not "recommend" a price — it reports what comparable slices cleared at (none, at first) and what the corridor is. *First three prints:* fee may be waived (§6), but the fee that would have applied is logged.

### Mode 2 — RFQ board (`price_mode = rfq`) *(trigger: ≥10 attested listings on one instrument AND ≥5 KYB'd buyers active on it)* **[EST]**

A buyer posts a request — instrument, units, region, data class, window, `transfer_by` — and every seller holding a matching attested slice may quote a signed price per unit, binding for **48 hours** **[EST]**. The buyer accepts one quote or none. Quotes are visible to the buyer only; unfilled quotes are retained, timestamped, and enter the index hierarchy at rank `venue_quote`. The board is the corpus's standing preference (10 FAQ 8; `05` §4.4): a central limit order book launched into an empty market is a public advertisement that nothing trades here, and RateXchange had a matching engine and $91,223 of revenue in the year 2000.

*Why RFQ before posted asks:* the buy side is the scarce side (13 Tension 4). A board where the buyer speaks first and sellers compete is built for the scarce side. A posted-ask board is built for the abundant side.

### Mode 3 — Posted listings, then a book (`price_mode = posted`) *(trigger, per instrument-region pair: ≥20 active sellers, ≥50 RFQs per week, median quote dispersion <5%)* — the corpus's CLOB thresholds, reused unchanged

Sellers post signed asks on the listing; buyers bid or lift. Only when dispersion is already tight does a visible book add information rather than noise. Even here, each listing remains a specific slice — the book is a book of assignments, not of a fungible unit. The day the pairs on the book are interchangeable enough that a buyer stops caring which listing fills, this document ends and `04` begins, and that step is taken with counsel (§10).

**Reversibility.** Modes can go backwards. If RFQ volume on an instrument falls below the trigger for a quarter, the board closes for that instrument and the desk resumes. The trigger is a fact about the instrument, not a milestone for the company.

---

## 5. The pricing corridor — computable before any print exists

Every slice has a ceiling and a floor that follow from published list rates and the commitment's own terms. Mode 1 has no index; it has this. The corridor is computed by the spread engine (16 §6.3 `spread-v0`) and shown to both sides on every listing.

**Buyer's ceiling.** The buyer will not pay more, all-in, than it would pay the provider at list for equivalent units — and all-in includes any buyer fee (§6):

```
ceiling_per_unit = list_rate_equivalent − provider_billing_to_buyer − buyer_fee_per_unit
                 = list_rate − buyer_fee               (prepaid: the provider bills the buyer nothing)
                 = list_rate − committed − buyer_fee   (take-or-pay: the provider bills the buyer the committed rate)
buyer_fee_per_unit = buyer_fee_rate × committed        (0 in Modes 1–2)
```

**Seller's floor.** The seller will not accept less, net of T&E's fee, than its best alternative — and because the fee is on face value (§6) it is a fixed cost the transfer price has to clear:

```
floor_per_unit      = seller_fee_per_unit + best_alternative_per_unit
seller_fee_per_unit = seller_fee_rate × committed      (10% in Mode 1, 8% in Modes 2–3; 0 while a launch waiver applies)
best_alternative    = 0                                (prepaid: the alternative is forfeiture, which costs nothing further)
                    = −min(committed − use_value, exit_cost)
                                                       (take-or-pay: IAS 37.68's "least net cost of exiting" — the cheaper of
                                                        fulfilling the obligation and using what can be used, or terminating and
                                                        paying the fee; for stranded units use_value = 0)
```

Read the take-or-pay floor at its two ends. A seller that can walk away for nothing (`exit_cost = 0`) has `floor = +fee`: it will never pay to leave an obligation it can drop for free, and its slice clears only if a buyer values the below-list rate above the fee. A seller with no exit (`exit_cost ≥ committed`) has `floor = fee − committed`: it will pay up to the committed rate, less the fee, to be relieved. v0.1 had this the wrong way round (D10).

**The empty corridor.** When `floor > ceiling`, no transfer price leaves both sides better off after fees. The listing is refused with `corridor_status = empty`, and the gap — `floor − ceiling`, per unit — is shown to the seller as the number that would have to move: a launch waiver, a buyer with a higher list-rate equivalent, a lower exit cost negotiated with the provider. This is the honest consequence of a fee on face value: on onerous inventory the fee is a fixed cost the seller must clear before any transfer makes sense, and the desk says so before the paperwork starts rather than after. An empty corridor is a `rejected` exit (§3).

**Four slices, one unit each, seller fee 10% of the committed rate, no buyer fee:**

| | Structure | `list` | `committed` | `exit_cost` | Ceiling | Floor | Corridor |
|---|---|---|---|---|---|---|---|
| A | prepaid | 10.00 | 8.00 | — | 10.00 | 0.80 | open — the buyer pays the seller 0.80 to 10.00 |
| B | take-or-pay, below list, no exit | 10.00 | 8.00 | 8.00 | 2.00 | −7.20 | open — from the seller paying 7.20 to the buyer paying 2.00 |
| C | take-or-pay, onerous, no exit | 6.00 | 8.00 | 8.00 | −2.00 | −7.20 | open — **the seller pays the buyer** 2.00 to 7.20 |
| D | take-or-pay, onerous, cheap exit | 6.00 | 8.00 | 1.00 | −2.00 | −0.20 | **empty** (gap 1.80) — the seller should pay the termination fee, not a buyer |

**The sign.** Where `committed < list`, the corridor is positive: the buyer pays the seller for access to a below-list rate, the seller recovers something from a loss. Where `committed > list` — the onerous case, and the 2027 Hopper inventory — the ceiling is negative: **the seller pays the buyer to assume the obligation**, and how much it can rationally pay is bounded by its least net cost of exiting, less the fee. The market clears in both regimes because the record carries a signed `ask` and the corridor carries a sign. **A venue that admits only positive prices cannot clear the inventory wave this company is built for.**

**Display.** Corridor and cleared prices are shown as **effective all-in $/unit to the buyer** (transfer price + provider billing + buyer fee), because that is the number the buyer compares to list and the number the index needs; and as **net recovery to the seller** (transfer price − seller fee; negative when the seller pays), because that is the number the seller compares to zero.

**Reference basis, published with every corridor.** `list_rate_equivalent` is a `price_point` row with `rate_basis = 'list'` and a date; where the equivalent list rate is derived across grades it is labelled `derived` and the corridor widens. Never a blended number without its mix (`05` §2.6).

**Two limits enforced on the corridor.** (i) **The stolen-inventory floor:** any ask more than 60% below the corridor's reference for the same instrument is refused as a listing, before any other check (09 §(d)) — a real seller with a real cost basis does not price there. (ii) **The outlier hold:** once an index series exists, a cleared price outside ±[30%] **[EST]** of the last unflagged print for the same series is held for administrator review before it enters the hierarchy; it still settles.

---

## 6. Fees — a schedule, not a negotiation

**The base is the face value of the slice at the committed rate** — `units × committed_rate` — not the transfer price. Three reasons: it is sign-independent, so the schedule survives negative prices; it is provider-verifiable, so a provider fee share (19 §4 rung 5) can be computed from a number the provider already holds; and it does not fall to zero when a slice clears near zero, which is exactly when the desk did the most work. AWS charges 12% of *upfront* on the same logic. The corridor carries the fee (§5, D10): the seller's floor is its best alternative plus the fee, so a slice that cannot clear the fee is refused as `corridor_status = empty` rather than cleared at the seller's expense.

| Mode | Seller pays | Buyer pays | Provider share | Rationale |
|---|---|---|---|---|
| **1 · Desk** | **[10%]** of face value, success-only — nothing on `refused`, `expired`, `failed_execution` | **0** | 0 | The seller's problem is being solved; the buy side is scarce and is not taxed. First three prints may be waived **[FOUNDER INPUT]** — logged either way. |
| **2 · RFQ** | **[8%]** | **0** | 0 | Lower because the desk's labour falls; buyer still untaxed until the venue gives the buyer something. |
| **3 · Posted / book** | **[8%]** | **[2%]**, introduced only with a buyer-facing benefit — provider-execution guarantee (refund + documented costs on `failed_execution`), faster consent under a standing carve-out | 0 | The StubHub split arrives when the venue underwrites something for the buyer. |
| **Native (19 Phase C), any mode** | as above | as above | **≤ [50%] of the seller fee on that provider's instrument** | Only against native operations; never a share of Register or index revenue. |
| **Intra-group reallocation** (19 pilot 1) | Desk fee per `07` §3.2 — 15% of documented value recovered against a frozen Register baseline | — | — | Not a print; not this schedule. |

All bracketed rates **[EST — FOUNDER INPUT]**; the band the corpus supports is 5–15% (01 L14). **Rules:** fees are invoiced separately by T&E, never netted from the transfer price, never taken as a spread (03 Layer 2: *commission, never spread on float*). Fee to a Turkish resident from the Turkish entity is invoiced in TRY (03 §4). The fee is never discounted to win a listing; the first-three waiver is the only exception and it is a launch rule, not a tactic.

---

## 7. Participants and admission

| Role | Who | Admission | Reused from |
|---|---|---|---|
| **Seller** | Holder of an attested, unconsumed commitment | KYB **T2** (UBOs ≥25%, sanctions/PEP, bank account in own name and jurisdiction, incorporation age as risk input) + delegated read-only attestation + signed acknowledgement of finality | 08 §2.1–2.2 |
| **Buyer** | Entity with its own provider account and agreement on the instrument, capable of being provisioned | KYB **T1** + verified provider account ownership (org/tenant ID) + payment method verification; **mirror intermediation ban in buyer terms** — a buyer that resells is delisted | 08 §1.3 TB3 |
| **Provider consent authority** | Named people per provider/instrument with authority to consent; per-transaction until a carve-out exists | Register maintained by the desk; a consent from an unlisted name is treated as verbal comfort — i.e., as nothing | 19 §5 |
| **Index administrator** | The separately governed entity that receives evidence packs and publishes | 13 Tension 5 — month-one governance artefact | `04` §8 |
| **Payments** | Stripe Connect as the licensed party; alternative tested by M6 (10 FAQ 15) | — | 03 §5 |

**Turkish FX rule — a product constraint, not a compliance footnote.** A transfer price between two Turkish-resident entities must be denominated in TRY (03 §4, `regulatory_memo` §0.4). The record therefore carries a settlement currency, the corridor is displayed in the settlement currency with the USD reference alongside, and a TR↔TR slice never clears in USD. A cross-border slice (Turkish seller, foreign buyer, or the reverse) clears in USD. **[VERIFY with Turkish counsel: the exception, if any, for a USD-denominated underlying commitment.]**

---

## 8. Trust and fraud — the reduced surface

Because the provider delivers, the entire seller-side quality-substitution surface of 08 §1.2 (TD1–TD7) does not exist in this market. What remains:

| # | Threat | Control |
|---|---|---|
| **A1** | **Seller does not own what it lists** — a screenshot, a forged order form, a commitment already consumed | Delegated read-only attestation, re-polled at listing, at match and at consent request; no listing without a `strong` or collateralised `weak` attestation (08 §2.2). Possession of an API key is anti-evidence. |
| **A2** | **Forged or unauthorised consent** | Consent only from a name on the authority register, via a channel established independently of the seller; the provider's execution confirmation is the second factor — no execution, no settlement. |
| **A3** | **Double listing** — the same slice offered on two venues, or twice here | Attestation carries the commitment's remaining units; a matched slice reduces available units at match, not at execution; a seller found double-listed moves to the sanction ladder (08 §5) and is delisted. |
| **A4** | **Buyer is a relay** — acquires below-list capacity to resell | Mirror intermediation ban; buyer tenant ID is on the provider's execution confirmation, so downstream resale is visible in provider telemetry; buyer concentration cap per instrument **[EST: 20% of quarterly transferred units]**. |
| **A5** | **Payment fraud** — dirty card in, capacity out | ACH/wire-first; card buyers capped **[EST: $25k/month until 90 clean days]**; Stripe Radar; first-settlement hold inside the 28-day rule (08 §1.3 TB1–TB2). |
| **A6** | **Wash or collusive prints to move the reference** — two related parties clear a slice at a chosen price | The index thresholds do this work: unflagged points require ≥5 arm's-length transactions from ≥3 unrelated pairs, no pair >40%, no contributor >30% (`04` §8.3); UBO overlap between buyer and seller is checked at match and excludes the print. T&E never principal. |
| **A7** | **Provider fails to execute after consent** | Not fraud, but the buyer's largest risk: full refund, seller pays no fee, event logged against the provider's consent record and surfaced in `days_to_consent`. In Mode 3 this becomes the buyer-facing guarantee that justifies the buyer fee. |
| **A8** | **Disintermediation** — discovery here, contracting directly | Arbinet died of this (08 TB5). Structural answer, not contractual: the consent template, the evidence pack, the KYB and the print exist only through us; a provider that has accepted our consent record once will ask for it again. Track members-vs-volume as a board metric from listing one. |

---

## 9. The print — the evidence pack and what is published

**The evidence pack** (19 §3 A artefact iv) is the record that makes a slice an index input at rank 1b, equal in weight to a venue print (`04` §8.2). Fields: both signed slice schedules · the provider's consent instrument · the provider's execution confirmation (three operations) · the settled transfer price, signed · settlement currency and FX reference · `units`, `unit`, `instrument`, `constraints`, `remaining_term` bucket · the corridor at match and its reference basis · `hours_to_close` · a UBO-overlap check result · the desk's attestation that T&E was broker and not principal.

**What is published, and when.** Nothing about a single print is published — with three slices on "Azure PTU, GPT-4.1, West Europe, Turkey", one print identifies the seller. Prints accumulate in `market_reference` and are published only as **series points** once the `04` §8.3 thresholds are met for a `(instrument, region, data class, tenor bucket)` series: value as effective all-in $/unit, contributor count, rank composition, methodology version. Below threshold the point is published *flagged*, or not at all. Party names, contracted rates and individual prices are never published. Sellers and buyers consent to this treatment in their terms; the telemetry licence in every Register contract (07 §6) is what allows the volume weights.

**The desk's own hunger for prints is a conflict** — it earns fees on slices and publishes their prices. This is precisely IOSCO P3 and Appendix C's concern (13 Tension 5), and it is why the administrator is a separate governed entity from month one, why desk staff are prohibited from trading, and why the pack carries the broker-not-principal attestation on every transaction.

---

## 10. The legal perimeter of this market — and the one tripwire

The market is designed to sit outside every regime that would end it, by construction rather than by policy. The checks below are properties of the record and the pipeline, not of a compliance manual.

| Property | Where it lives | Why it matters |
|---|---|---|
| **Nothing passes through T&E** — no credits, no keys, no provider account of our own, never in the token payment chain | §3: execution is provider → buyer; settlement is Stripe buyer → seller; fee invoiced separately | Every provider transfer-void clause is inert because there is no transfer for it to catch; usage is billed to the key owner under their agreement (03 Layer 2, the BYOK discriminator) |
| **Consent before anything moves** | State machine: `consented` precedes `executed` precedes `settled` | The §D.4-family "support" clauses (19 §3 A) — subject to counsel's answer on the conditional search |
| **Spot: entitlement delivered at once** | `executed` = provisioned to buyer's tenant | *Monex* actual delivery **[VERIFY]**; no book-entry where the seller retains control |
| **No leverage, margin, financing, deferred payment; no holdback past 28 days** | Schema `CHECK`s (`05` §4.1) and the Stripe payout rule in §3 | CEA §2(c)(2)(D); the 28 days is a database constraint, not a policy |
| **Non-fungible by construction** | D4: every listing a specific commitment | Standardisation × transferability × public price dissolves the forward exclusion (03 §5, `regulatory_memo`); this market has the second and third and deliberately not the first |
| **No cash-settled instrument** | None offered; the financial leg is `03` Layer 2, with or as a DCM, never from the Turkish entity | A cash-settled claim on a compute price is a derivative on any reading — *türev araç*, C(10) |
| **TRY for TR↔TR** | §7 settlement currency | Turkish FX rules |
| **Money held by the licensed party** | Stripe Connect; alternative tested by M6 | The real near-term risk is money transmission, not securities (10 FAQ 1) |
| **No tokens, no ledger technology** | Plain database | Law 7518 and MiCA define their perimeter by DLT |
| **No price-appreciation language anywhere** | Copy-review gate (10 §anti-Howey) | The words themselves are the evidence |

**The tripwire.** The market becomes a forward market the day three things are true at once: listings are interchangeable enough that buyers stop caring which one fills; transfers are dated forward rather than executed now; and a public series prices them. Mode 3's book brings the first; a customer will ask for the second; the index is the third. **That day is chosen, with counsel, as the entry into `04` — it is never arrived at by drift.** The trigger that forces the conversation: **any request to list a slice for delivery at a future date.** The answer today is no; the reason is this section.

---

## 11. Metrics

The Friday sheet (14 §1) gains one line for this market, five numbers: **listings attested · matched · consented · executed · printed.** Beneath it, tracked and reviewed monthly, never on the sheet:

| Metric | Definition | Why |
|---|---|---|
| `days_to_consent` (median, per provider/instrument) | `consent_requested → consented` | Decides `transfer_by` and which inventory is workable; the number providers will be shown in 19 §5 |
| Fill rate | `printed ÷ listed`, per instrument | The base case (06) assumes 28.7% at M28; this market starts far below it |
| Time-to-fill | `listed → matched` | Whether the buy-side list is real |
| Buy/sell ratio | KYB'd active buyers ÷ attested listings, per instrument | 13 Tension 4 — the model hard-codes 3.1× and has no funnel; this is the funnel |
| Corridor position | Where cleared prices sit inside the corridor, by regime (positive / negative) | The first empirical view of what a slice is worth; the input to 06's take assumptions |
| Quote dispersion (Mode 2+) | Median spread of RFQ quotes per request | Mode 3 trigger |
| Prints per series per window | Toward ≥5 from ≥3 pairs | When the index can publish unflagged |
| `hours_to_close`, `cost_to_onboard`, trend | Per deal, from deal 1 | The consulting question |
| Members-vs-volume | Participants growth vs executed units growth | The Arbinet tell |

---

## 12. Transition to the standardised form (`market_form = standardised`, doc 04) — chosen, not drifted into

Enter the standardised market for an instrument-region pair when **all** of: the Mode 3 thresholds hold for two consecutive quarters; a standing carve-out covers that instrument at ≥2 providers or the instrument is provider-originated (neocloud idle capacity, the Touchmark supply case); repeat counterparties appear on both sides (≥30% of executed units between parties who have transacted before **[EST]**); counsel has signed off the perimeter for standardised, fungible, still-spot delivery; and the index series for that pair has published unflagged for a quarter. Then, and only then, does grade replace instrument, does third-party endpoint delivery replace provider delivery, and does 08's surveillance apparatus get built — because that is the day quality substitution becomes possible again. On the model's stand-in dates (06-v2 Inputs: Mode 3 from M25) the earliest entry is therefore **M31**, and that is the model's default from v2.1 (06-v2 D14).

---

## 13. What this document changes elsewhere

| Document | Change |
|---|---|
| **04** | Gains a Chapter 0 pointer to this document as the assignment form; §8.2's rank 1b is redefined as "an executed slice with a complete evidence pack". |
| **05 PRD** | Layer 1/2 boundary redrawn: the assignment market is the Desk's tooling, not a separate layer; §4.1 listing rules apply from Mode 3 here, not from "month 12". |
| **06 Financials** | The transfer-rail revenue line is this market's fee schedule (§6) × executed face value; the model's Layer 2 assumptions (take on notional, 3.1× buyer multiple, fill 28.7% at M28) need a 2·1 ramp beneath them. |
| **08** | Applies in two parts: §2 (KYB, attestation) from day one; §1.2 and §6 (surveillance) only from the standardised form of the market. |
| **09** | The market operations role arrives with the standardised form of the market, not at a model month. |
| **16** | Tables: `listing`, `slice`, `consent_instrument`, `execution_confirmation`, `evidence_pack`, `corridor`; `corridor_status` on the listing; the state machine in §3 as an enum, with the table of exits as the transition-guard matrix; `transfer_entitlement` is not a table (D11). |
| **19** | §2's economic structures and §3's artefacts are referenced. §3 Phase C, §9 W3 and §10 now carry the names of D11; the provider-side object keeps the name `transfer_entitlement`. |

---

## 14. Open — for the founder and for counsel

1. **[FOUNDER INPUT]** Fee rates in §6 — the corpus band is 5–15%; the schedule proposes 10 / 8 / 8+2. And whether the first three prints are fee-waived.
2. **[FOUNDER INPUT]** Whether the buyer side should ever be taxed before Mode 3, or never — a decision about who the scarce customer is.
3. **[VERIFY — counsel]** *Monex* actual delivery for an entitlement consumed over time; the §D.4 conditional-search question; TRY denomination where the underlying commitment is USD.
4. **[VERIFY — per provider]** Minimum divisible increments per instrument; order-form confidentiality of committed rates; whether execution confirmation can be obtained in a form the index administrator can rely on.
5. **[EST — to replace with data by the tenth slice]** RFQ trigger thresholds (§4), quote validity, the outlier hold band, the buyer concentration cap, the card cap.
6. **[FOUNDER INPUT]** Whether an empty corridor (§5) may be opened by a fee waiver at the desk's discretion, or only by the launch rule of the first three.

**What `06` needs from this document:** the fee schedule and its base (§6); the mode triggers as the ramp shape (§4); the corridor regimes as the two revenue environments — positive-price slices where the seller recovers value and pays a fee on face, and negative-price slices where the seller pays to exit and still pays a fee on face; and the fact that the assignment form's cost base contains no surveillance line.
