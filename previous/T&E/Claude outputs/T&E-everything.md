# T&E — Everything, in one file

**Compiled 14 Sep 2026** from `~/Desktop/T&E/` on cagan-macbook-air-2: `PROJECT-BRIEF.md`, the
`token-trade/` document repo (branch `corpus-completion`, HEAD `2a952a3`), and the
`exchangeof-ai/` application repo (branch `main`, HEAD `6d8783a`).

This is a reference snapshot, not a replacement for the source documents. Section references
like "20 §5" point into the corpus. Everything tagged `[EST]`, `[VERIFY]` or `[FOUNDER INPUT]`
is still open.

---

## Table of contents

1. [The company in one page](#1-the-company-in-one-page)
2. [The problem](#2-the-problem)
3. [Four-layer architecture](#3-four-layer-architecture)
4. [The three axes](#4-the-three-axes)
5. [The slice](#5-the-slice)
6. [Instruments, provider by provider](#6-instruments-provider-by-provider)
7. [Data model](#7-data-model)
8. [Lifecycle](#8-lifecycle)
9. [Price formation and the corridor](#9-price-formation-and-the-corridor)
10. [Fees](#10-fees)
11. [Participants, trust, fraud](#11-participants-trust-fraud)
12. [Legal perimeter — hard invariants](#12-legal-perimeter--hard-invariants)
13. [Provider strategy](#13-provider-strategy)
14. [Financial model v2.1](#14-financial-model-v21)
15. [Roadmap and key dates](#15-roadmap-and-key-dates)
16. [The document corpus](#16-the-document-corpus--what-exists-and-where)
17. [The application: `exchangeof-ai`](#17-the-application-exchangeof-ai)
18. [Debt register](#18-debt-register--deliberately-deferred)
19. [Open questions](#19-open-questions)
20. [Where everything lives](#20-where-everything-lives)

---

## 1. The company in one page

- **Company:** **T&E** (Token and Exchange). Holding entity, never marketed.
  **Platform brand:** **Exchange of AI**, `exchangeof.ai`. Turkish entity plus Delaware exposure.
- **One sentence:** *we build the price of compute.*
- **Owners in the plans:** **CF** (commercial) and **Ç** (technical).
- **Flywheel:** slices → prints → reference price → index → derivatives. **Prints are the part
  that compounds.** The assignment market itself is StubHub-shaped — a percentage-of-value take,
  no turnover multiplier.
- **End state:** listed derivatives settle against a T&E index series, with or through a DCM.

---

## 2. The problem

Enterprise AI commitments cannot be transferred. Azure PTU reservations, OpenAI Guaranteed
Capacity, Google Vertex GSU, AWS Bedrock Provisioned Throughput, Anthropic Priority Tier,
neocloud take-or-pay contracts — anything unused is forfeited.

So companies do one of two things: commit to the *safe* number and spill over into list-price
spend, or over-commit and strand capacity. Flexera puts the waste at **29% (2026)**.

---

## 3. Four-layer architecture

| Layer | Product | Revenue | Live from |
|---|---|---|---|
| **0 · Register** | Measurement SaaS over customers' commitments; produces stranding curves and a telemetry licence | Platform fee + bps on SUM | M1 |
| **1 · Desk** | Advisory recovery engagements, 10–16 weeks | Success fee: **15% of documented value recovered** against a frozen Register baseline | M1 |
| **2·1 · Assignment market** (doc 20) | Consent-gated transfer of specific usage-right slices, delivered by the provider | Fee on slice **face value** | **M2** |
| **2·2 · Standardised venue** (doc 04) | `DGT` graded throughput, delivered by third parties, surveilled, guaranteed | Take on cleared notional (9.2% → 8.2%) minus an 80 bps guarantee levy, plus membership | **M31** (v2.1; was M25) |
| **3 · Index** | Price series built from prints, run by a separately governed administrator | Licensing | from first unflagged series |

**Register pricing tiers (as built into the UI):** Stranding Scan **$0** (30-day) · Team
**$1,500/mo** ≤ $750k/yr SUM · Business **$3,500/mo** ≤ $5M/yr then 12 bps · Enterprise
**$8,500/mo** floor, 8 bps, min $150k/yr. Design-partner cap: six, twelve months of Business free.

**Index licence tiers:** terminal **$1,400/mo/seat** · feed **$45k/yr** · redistribution
**$180k/yr** · settlement licence **$420k/yr + $0.035/contract**.

---

## 4. The three axes

The docs no longer say "phase" without a letter, a mode number or a form name.

| Axis | Values | Scope | Enum |
|---|---|---|---|
| Provider integration depth (19 §3) | **Phase A** consented → **B** partner → **C** native | per provider | `integration_depth {consented, partner, native}` |
| Price-formation mode (20 §4) | **Mode 1** desk → **2** RFQ → **3** posted/book | per instrument (Mode 3 per instrument-region), **reversible** | `price_mode {desk, rfq, posted}` |
| Market form (20 §12, 06-v2 D7) | **2·1** assignment → **2·2** standardised | per instrument-region pair, entered deliberately | `market_form {assignment, standardised}` |

`lint:enums` fails the build on a bare occurrence of the word "phase".

---

## 5. The slice

**Definition (19 §2):** a defined quantity of a seller's existing commitment, in the commitment's
own unit (PTU-months, GSU-months, TPM × window, GPU-hours, prepaid USD). It inherits every
constraint — model lock, region, data class, expiry.

The provider provisions it to the **buyer's own tenant** and bills it **under the buyer's own
agreement** at the seller's committed rate, then reduces the seller's obligation by the same
amount. The contract doesn't move, the counterparty doesn't change, and **nothing passes
through T&E**.

**The provider performs three operations** — who performs them is what defines Phases A/B/C:

1. Re-point provisioning to the buyer's tenant.
2. Re-attribute billing to the buyer.
3. Net the seller's obligation, in writing.

**Two economic structures:**

- `prepaid` — the provider sends no further invoice. Buyer pays seller a transfer price ≥ 0.
  The provider loses breakage.
- `take_or_pay` — the provider invoices the buyer at the committed rate. If committed < list,
  the buyer pays the seller. **If committed > list (the onerous case, e.g. 2027 Hopper
  inventory), the seller pays the buyer.** Prices must be allowed to go negative.

**Money flow:** transfer price goes buyer → seller through **Stripe Connect**, which is the
licensed party. T&E's fee is invoiced separately and is never a spread, never netted, never
earned on float. No escrow, no holdback beyond 28 days. **Buyer funds are collected on entry to
`consented`** (D12).

**Novation** (moving the whole contract) is held in reserve and used only if a provider asks
for it.

---

## 6. Instruments, provider by provider

| Instrument | Transferable today? | Notes |
|---|---|---|
| **Azure PTU reservation** | Provider action, or a CSP book | **1 Feb 2027 cliff** — after that only one final exchange is allowed. Most plausible Phase C target. CSP indirect-reseller entry: $1,000 trailing-12-month revenue, MFA, a security contact, MPA acceptance |
| **OpenAI Guaranteed Capacity** | Order Form amendment on both sides | Built to be portable. Weak attestation — no read-only capacity API |
| **AWS Bedrock PT** | **No.** Third-party transfers banned June 2025 | Data briefing only. RI Marketplace comparator: 12% take, $50k lifetime seller cap |
| **Google Vertex GSU** | Provider action | Service Specific Terms §14 "Resold Customers" already exists |
| **Anthropic Priority Tier / Order Form** | Provider action, most restrictive | §D.4 "supporting a third party" clause. Stage 0 only |
| **Neoclouds** (CoreWeave, Nebius, Lambda, Together, Crusoe) | Bilateral amendment | **First real consent conversation.** Pitch is RPO quality and renewal, not margin |

---

## 7. Data model

**Canonical names (D11):** `listing` (the offer) · `slice` (the transferable quantity; once
executed, the thing transferred) · `consent_instrument` · `execution_confirmation` ·
`evidence_pack` · `corridor`. `transfer_entitlement` is the **provider's** native object in
Phase C, never a T&E table.

**Referenced existing tables:** `commitment` (`kind`), `price_point` (`rate_basis` =
`list` | `derived`, with a date), `market_reference` (ranks `desk_brokered`, `venue_print`,
`venue_quote`; rank 1b = an executed slice with a complete evidence pack), `data_quality = verified`.
Implied: a consent-authority register (named people per provider and instrument), a participant/KYB
table, RFQ and quote tables (Mode 2), a settlement-currency field.

### Listing record (20 §2) — no free text

If the record can't express a term, the slice can't be listed.

| Field | Notes | Visibility |
|---|---|---|
| `provider`, `instrument` | from `commitment.kind` | all |
| `constraints` | model/family lock, region, data class, workload restrictions (attested from the order form) | all |
| `unit`, `units` | native unit and quantity | all |
| `min_lot`, `divisible` | provider minimum. **Mode 1: one listing, one slice, one buyer** | all |
| `remaining_term`, `expires_on`, `transfer_by` | `transfer_by` = expiry − consent cycle | all |
| `economic_structure` | `prepaid` \| `take_or_pay` | all |
| `provider_billing_to_buyer` | committed rate (0 if prepaid) | **qualified buyers under NDA only** |
| `price_corridor` | floor and ceiling | both sides. Never either party's reservation value |
| `corridor_status` | `open` \| `empty` (floor > ceiling after fees) — empty is not listable | both sides, with the gap |
| `ask` | **signed** per-unit price | Mode 3 only |
| `consent_status` | `standing` \| `obtainable` \| `unknown` | label |
| `attestation` | delegated read-only role, `strong` \| `weak` | label |
| `seller_kyb_tier` | T2 minimum | label |
| `evidence_pack_id` | set on execution | index administrator |

**Record rules.** A seller may withdraw an unmatched listing freely. A matched listing awaiting
consent can only be withdrawn if the seller pays the buyer's documented costs. An executed slice
is final. **Never list:** promotional, trial, startup or grant credits; anything that can't be
attested; any instrument class the provider has refused in writing.

**Evidence pack (20 §9) — twelve items:** both signed slice schedules · the consent instrument ·
the provider's execution confirmation covering all three operations · the signed settled price ·
settlement currency and FX reference · units / unit / instrument / constraints / remaining-term
bucket · the corridor at match and its reference basis · `hours_to_close` · the UBO-overlap check
result · the broker-not-principal attestation · `pack_sha256`.
`countersignature_ref = evidence_pack.id + ':' + pack_sha256`.

---

## 8. Lifecycle

ADR-01 splits the corpus's single chain in two: **the listing is the offer; the slice carries
everything from `matched` onward.** Mode 1 is exactly one slice per listing; Modes 2/3 with
`divisible = true` may carry many, and `listing.units_available` decrements at match.

### Listing chain

`intake → attested → kyb_cleared → consent_precheck → listed`

Exits: `rejected` (from any of the first four), `withdrawn` (free, from `listed`),
`expired` (from `listed`).

`REJECTED_REASON_CODES`: `attestation_failed · kyb_failed · class_refused_in_writing ·
authority_unknown · stolen_inventory_red · corridor_empty · credit_broker · promotional ·
unverified_commitment · under_120_days`.

### Slice chain

`matched → consent_requested → consented → executed → settled → printed`

**No exit after `executed`.** Enforced by the *absence* of a transition row, not a special case.

| Exit | From | Trigger | Money |
|---|---|---|---|
| `withdrawn` | matched | seller withdraws | seller pays buyer's documented costs (must already be paid) |
| `expired` | matched, consent_requested, consented | `transfer_by` passes | full refund if collected; no fee |
| `refused` | consent_requested | provider declines in writing | no fee |
| `failed_execution` → `refunded` | consented | provider doesn't execute within 10 business days | buyer refunded in full; no fee; logged against the provider |

### Guards and clocks

| State | Guard / entry condition | Owner | Clock |
|---|---|---|---|
| attested | delegated read-only attestation live and re-pollable (≤24h fresh); order form stored with SHA-256; `data_quality = verified` | Ç / CF | ≤5 business days `[EST]` |
| kyb_cleared | seller at T2; bank account in the entity's own name and jurisdiction | CF + vendor | ≤5 business days |
| consent_precheck | consent authority known; class not refused; `transfer_by` computed | CF | same day |
| listed | visible to the desk buy-list (Modes 1–2) or to qualified buyers (Mode 3); `expires_on − today ≥ 120`; `corridor_status = open`; screen band green (or amber with review) | system | until `transfer_by` |
| matched | buyer and price agreed; buyer KYB'd; verified payment method; signed mirror-intermediation acknowledgement; NDA accepted; **units reserved at match** | CF / system | — |
| consent_requested | consent letter + slice schedule sent to the named authority | CF | `days_to_consent` starts |
| consented | written consent from someone with authority, per transaction; **buyer funds collected on entry** | provider; Stripe | **28-day payout clock starts** |
| executed | provider confirms all three operations in writing | provider | ≤10 business days from consent (advisory SLA) |
| settled | Stripe payout buyer → seller; fee invoiced separately | Stripe / T&E | **≤28 days after collection (a DB CHECK)** |
| printed | evidence pack complete; row written to `market_reference` | index administrator | ≤2 business days (advisory) |

**Clock formulas** (`domain/lifecycle/clocks.ts`):

| Function | Formula |
|---|---|
| `transferBy(expiresOn, consentCycleDays)` | `expiresOn − consentCycleDays` (calendar) |
| `executionDeadline(consentedAt, calendar)` | `consentedAt + 10 business days` |
| `payoutDeadline(fundsCollectedAt)` | `fundsCollectedAt + 28 calendar days` |
| `printDeadline(settledAt, calendar)` | `settledAt + 2 business days` |
| `daysToConsent(sentAt, consentedAt)` | elapsed calendar days |
| `hoursToClose(intakeAt, printedAt)` | elapsed wall-clock hours |
| `minRemainingDaysRule` | `expiresOn − today ≥ 120`, waived once the consent cycle is measured |

**Instrument every transition from deal 1.** `hours_to_close`, `cost_to_onboard` and
`days_to_consent` are all derived from transition timestamps. Attestation is re-polled at
listing, at match, and at consent request.

`printed` crosses the index barrier through `market.print(slice_id)`, a `SECURITY DEFINER`
function callable by `app_index`: it verifies `evidence_pack.complete`, inserts
`index.market_reference` (`desk_brokered`, both refs, `is_print`, negative rates allowed),
stamps `printed_at`, and writes `audit_event(action='print.enter')` plus `barrier_read`.

---

## 9. Price formation and the corridor

**T&E is never principal.** It never quotes, holds a slice, or takes a side. If T&E is a party,
the print is related-party and excluded from the index. Desk staff are prohibited from trading —
every staff member needs a `trading_prohibition_record` re-signed within 365 days or the session
is refused.

| Mode | Trigger | Mechanics |
|---|---|---|
| **1 · Desk** | from week 1 | Two lists (sellers, buyers). Match by phone or email inside the corridor. Show both sides the corridor and its basis, never either side's reservation value, never a "recommended" price |
| **2 · RFQ** | ≥10 attested listings on an instrument **and** ≥5 KYB'd buyers active on it `[EST]` | Buyer posts a request. Sellers quote a signed price, sealed until the deadline, binding 48h. Quotes visible only to the buyer. Unfilled quotes are kept and enter the index at rank `venue_quote` |
| **3 · Posted/book** | per instrument-region: ≥20 active sellers, ≥50 RFQs/week, median quote dispersion <5% | Signed asks. Still a book of *specific* assignments. Buyer fee of 2% starts here |
| **Reversal** | RFQ volume below trigger for a quarter | Board closes it for that instrument; the desk takes over again |

Quote validity counts from reveal: `quote.valid_until = rfq.deadline_at + 48h` (ADR-12).

### The corridor (per unit) — corrected 14 Sep

```
ceiling = list − provider_billing_to_buyer − buyer_fee
          provider_billing = 0 (prepaid) | committed (take-or-pay)

floor   = seller_fee + best_alternative
          seller_fee = rate × committed          (0 under a waiver)

best_alternative = 0                                    prepaid — forfeiture costs nothing further
                 = −min(committed − use_value, exit_cost)   take-or-pay, IAS 37.68 least net cost
                                                            of exiting; stranded ⇒ use_value = 0

corridor_status = open if floor ≤ ceiling else empty     empty ⇒ rejected, gap = floor − ceiling
```

Ends: exit for free ⇒ `floor = +fee` (a seller never pays to leave); no exit ⇒
`floor = fee − committed` (the seller pays up to committed less fee).

**Four worked examples (20 §5):** A prepaid — ceiling 10.00, floor 0.80, **open** ·
B take-or-pay below list — ceiling 2.00, floor −7.20, **open** · C onerous, seller pays —
ceiling −2.00, floor −7.20, **open** · D onerous with a cheap exit — ceiling −2.00, floor −0.20,
**empty, gap 1.80**.

**Display.** Effective all-in $/unit to the buyer (transfer price + provider billing + buyer fee),
and net recovery to the seller (transfer price − seller fee). The **reference basis** is published
with the corridor as a `price_point` (`list` or `derived`; derived widens the corridor). Never show
a blended number without its mix.

### Screening

- **Stolen-inventory floor:** refuse any listing whose ask is **>60% below the corridor
  reference** (`ratio < 0.40 ⇒ red`). This check runs first.
- Second red limb: `P < 0.45 ×` the seller's own attested rate.
- The 08 §2.4 bands (green ≥ 0.65 · amber 0.45–0.65, held with a distress attestation, a
  4-business-hour review and a 20% cap · red < 0.45) activate **only** when an unflagged series
  exists and `screen_comparator_kind = 'index'` (ADR-02). Applying index bands to a list
  comparator would reject legitimate ~0.30×-list prepaid inventory.
- `screen_basis jsonb` is stored on every rejection and hold. Red counter: 3 → `reaudit`,
  5 → `suspend`.
- **Outlier hold:** once a series exists, a cleared price outside **±30% `[EST]`** of the last
  unflagged print is held for administrator review. It still settles.

---

## 10. Fees

**Fee base = face value = `units × committed_rate`.** It doesn't depend on the price's sign, the
provider can verify it, and it doesn't collapse when a slice clears near zero. The corridor
carries it (D10), so a slice that can't clear the fee is refused, not cleared at the seller's
expense.

| Mode | Seller | Buyer | Provider share |
|---|---|---|---|
| 1 · Desk | **10%**, success-only (nothing on refused, expired or failed_execution) | 0 | 0 |
| 2 · RFQ | **8%** | 0 | 0 |
| 3 · Posted | **8%** | **2%** (only alongside a buyer-facing guarantee) | 0 |
| Native (Phase C), any mode | as above | as above | **≤50% of the seller fee** on that provider's instrument. Never a share of Register or index revenue |
| Intra-group reallocation (pilot 1) | Desk fee: **15% of documented value recovered** | — | Not a print, not on this schedule |

Rules: all rates are `[EST/FOUNDER INPUT]` within a **5–15%** band. The fee is invoiced separately
and never netted or taken as a spread — a DB CHECK asserts
`payout_amount = abs(transfer_amount)`. A Turkish resident is invoiced in TRY by the Turkish
entity. No discounting to win a listing. **The first three prints may be fee-waived, but the fee
that would have applied is logged** (a trigger caps `launch_first_three` at 3 ever).

A fee invoice is `blocked GENERATED AS (recompute_delta_pct > 1.0)`.

---

## 11. Participants, trust, fraud

**KYB ladder:** T0 Reader → **T1** Desk/buyer → **T2** Seller (can list) → **T3** Contributor.

- **Seller:** KYB T2 (UBOs ≥25%, sanctions/PEP, bank account in own name, incorporation age)
  + delegated read-only attestation + signed acknowledgement of finality.
- **Buyer:** KYB T1 + verified provider tenant or org ID + payment verification +
  **mirror intermediation ban** — a buyer that resells is delisted.
- **Consent authority register:** consent from a name not on the register counts as nothing.
  It must arrive through a channel set up independently of the seller.
- **FX:** a TR↔TR slice must clear in **TRY**; cross-border slices clear in USD.
  `[VERIFY: USD-denominated underlyings]`. The corridor is shown in the settlement currency with
  the USD reference alongside.

| # | Threat | Control (`[EST]` unless stated) |
|---|---|---|
| A1 | Seller doesn't own the commitment | Strong attestation, or weak attestation plus collateral. **Holding an API key counts *against* ownership** |
| A2 | Forged consent | Authority register + provider execution confirmation as a second factor |
| A3 | Double listing | Units reserved at match; sanction ladder; delisting |
| A4 | Buyer is a relay | Tenant ID on the execution confirmation; **buyer concentration cap 20% of quarterly units per instrument** |
| A5 | Payment fraud | ACH/wire first; **card cap $25k/month until 90 clean days**; Stripe Radar; first-settlement 24h hold within the 28-day rule |
| A6 | Wash prints | An unflagged series point needs **≥5 arm's-length transactions from ≥3 unrelated pairs, no pair >40%, no contributor >30%**; UBO overlap checked at match |
| A7 | Provider fails to execute | Full refund, no seller fee; becomes the buyer guarantee in Mode 3 |
| A8 | Disintermediation (the Arbinet failure) | The consent template, evidence pack, KYB and the print only exist through us. Track members vs volume from listing one |

**Pilot kill switches (19 §6):** a provider asks us to hold keys or credits · a provider asks us
to quote a discount · a counterparty fails KYB · a slice priced >60% below reference.
**Only work commitments with ≥120 days remaining** until the consent cycle time is known.

**Publication (20 §9):** never publish a single print. Publish series points
`(instrument, region, data_class, tenor_bucket)` only when the thresholds are met; below
threshold, publish flagged or not at all. Never publish party names, contracted rates or
individual prices. Revision: once only, within 48 hours, never after settlement. Three
consecutive flagged days ⇒ suspend; 20 business days ⇒ de-list.
**The administrator is a separate entity from month one.**

**Series code:** `TE.<instrument>.<region>.<data_class>.<tenor>` — e.g. `TE.G2.USE.D2.M`.

---

## 12. Legal perimeter — hard invariants

Enforced by construction — schema, guards, CHECKs — not by policy.

1. T&E never holds credits or keys, has no provider account of its own, and is never in the
   token payment chain. No `*key|secret|token*` column except `*_sha256` / `secret_name`
   (`lint:schema`). `provider_account` has a `secret_ref` pointer only, plus
   `CHECK (NOT (granted_scopes && ARRAY['write','admin','billing.write','iam.write','*']))`.
2. Ordering `consented < executed < settled` is enforced by CHECKs.
3. No leverage, margin, financing or deferred payment.
   **`CHECK (payout_at <= funds_collected_at + interval '28 days')`.**
4. Non-fungible by construction. **Any request for future-dated delivery is refused** —
   `listing.delivery_basis text NOT NULL DEFAULT 'immediate' CHECK (delivery_basis = 'immediate')`,
   with every attempt written to `future_delivery_request_log`. That is the forward-market
   tripwire: standardisation × forward dating × a public price series = a forward market,
   which dissolves the forward exclusion.
5. No cash-settled instruments from this entity. That's 03 Layer 2, with or as a DCM.
6. **TRY for TR↔TR** — `CHECK ((jurisdiction_pair='TR-TR') = (settlement_currency='TRY'))`.
7. **No tokens and no DLT.** Plain database only (Law 7518, MiCA).
8. No price-appreciation language (copy-review gate). No discount percentages quoted to providers.
9. T&E never principal —
   `listing.desk_principal boolean NOT NULL DEFAULT false CHECK (desk_principal = false)`;
   related-party prints excluded from the index.
10. Open `[VERIFY]` items for counsel: *Monex* actual delivery for an entitlement consumed over
    time · whether a disclosed conditional counterparty search breaches Anthropic §D.4 · slice vs
    novation treatment under Turkish and Delaware law · CSP indirect-reseller cross-customer rights.

---

## 13. Provider strategy

**Phase exit criteria**

- **A → B:** 3 closed slices with 2 different providers, each with a countersigned consent and an
  evidence pack.
- **B → C:** a provider cites our data in its own internal case, **and** one provider grants a
  standing carve-out.
- **C done:** the first listed derivative settles against a T&E series that contains
  native-transfer prints.

**What we ask a provider to build in Phase C, and nothing more:** a `transfer_entitlement` object ·
a re-attribution call · a read-only listing hook.

**Offer ladder** — offer the next rung only after the one above is declined:

1. An anonymised stranding curve (≥5 tenants)
2. Co-sell renewal evidence against a control
3. Joint anti-grey-market posture
4. A seat on the index oversight committee (providers never a majority)
5. Fee share, Phase C only, only when asked, ≤50%

**Never:** exclusivity · custody · discount percentages · a resale licence ·
provider-administered price floors or caps.

**Provider order:** Azure (PDM meeting W4) → neoclouds (first arm's-length print, M2–4) →
OpenAI GC → Google → AWS (data only) → Anthropic (stage 0).

**Pilots:**

1. Intra-group holding — two subsidiaries, Azure, weeks 3–8. Desk revenue, **not a print**.
2. Two unrelated parties — weeks 6–12. **The first print.**
3. Standing carve-out — months 6–12.

**The provider's business case:**

```
ΔProvider = U·m + S·r_c + ΔR·L + F − B − P·(r_l − r_c) − O
```

The unknown that decides it is ***U***, measured by **metric 11** — renewal delta against a
control group, from customer one. It cannot be backfilled.

**Friday sheet.** Provider track: consent requests sent · consents received · median
days-to-consent · closed slices · providers with a closed slice. Market: listings attested ·
matched · consented · executed · printed. Weekly dashboard: slices executed · executed face value ·
median `days_to_consent` per provider · prints per series per window.

---

## 14. Financial model v2.1

M1 = Sep 2026 … M48 = Aug 2030. Source of truth is `model_v2.py`; the CSV is generated values only
(sections `Inputs`, `Base_v1`, `Overlay_A`, `Overlay_B`, `Summary`).

```
desk_fte[t]   = base_desk_headcount[t] + (1 if 2 ≤ t ≤ 12 else 0)     # founder capacity
prod[t]       = (t≥2) · (0.3 + 1.2·(t−2)/46) · slice_mult             # slices per FTE per month
slices[t]     = desk_fte · prod
face[t]       = 200k + 300k·(t−1)/47
EFV[t]        = slices · face · (1 + U·clamp((t−23)/12))              # U = 0 in base
seller_rate   = 10% (t<13) else 8% ;  buyer_rate = 2% (t≥25)
waiver[t]     = 1 if cumulative_slices[t] ≥ 3 else 0                  # whole-month waiver
2·1 revenue   = EFV · (seller_rate + buyer_rate) · waiver
provider_cost = min(0.6, 0.05·(t−23))⁺ · 50% · seller_fee             # opex, from M24
COR           = base_other + EFV·25%·1.6% + 2·slices·(1−repeat)·$350
                + shifted venue COR + support + 1.1%·(L0+bps+L1+L3)
2·2           = Base_v1 venue rows shifted +12 months (M19→M31):
                take + membership − 0.8%·notional
reserve       = 8% · trailing-3-month 2·2 notional (restricted cash)
runway        = min(99, cash/burn)
Scenario B    = L0 platform ×0.4×1.3 · bps ×1.3 · L1 ×1.3 · support ×1.3 · slice_mult 1.2
capital       = $400k M1 · $500k M6 (YC) · $6.5M M12 (seed) · $14M M28 (Series A)
```

### Headline

| | **A (base)** | B |
|---|---|---|
| Revenue Y1 / Y2 / Y3 / Y4 | **$335,868 / $2,103,426 / $8,398,857 / $24,191,381** | $357,035 / $2,001,340 / $8,137,245 / $23,439,547 |
| 48-month revenue / EBITDA | **$35,029,532 / +$4,144,875** | $33,935,167 / +$2,073,790 |
| M48 run-rate | $35,444,196 | $34,348,761 |
| 2·1 revenue, 48 months | $9,593,780 (232.9 slices, ~$98.2M face) | $11,537,153 (279.5 slices) |
| 2·2 revenue, 48 months | $2,168,843 (18 months of the base curve) | same |
| Layer 0 platform, 48 months | $10,895,840 | $5,665,837 |
| First sustained EBITDA-positive month | **M33** (+$1,104; +$106,979 by M35) | M35 |
| Peak monthly burn | **−$227,457 (M19)** | −$247,074 (M25) |
| Minimum unrestricted cash | **$124,861 at M5** | $123,292 at M5 |
| Minimum cash M28–48 without the Series A | $3.9M — it survives without the A | $3.4M |
| Fee waived on the first slices | $59,270 / 2.62 slices; first fee-bearing month **M8** | $46,507 / 2.11 slices; M7 |
| vs v2.0 (GA M25) | −$3.65M revenue, −$2.57M EBITDA, +1 month to EBITDA-positive — all venue timing | |

**Waypoints, Scenario A**

| | M12 | M18 | M24 | M30 | M36 | M48 |
|---|---|---|---|---|---|---|
| Monthly revenue | $89,065 | $156,963 | $306,844 | $608,764 | $1,143,590 | $2,953,683 |
| Monthly EBITDA | −$48,822 | −$191,714 | −$129,297 | −$129,215 | +$94,175 | +$1,269,392 |
| Unrestricted cash | $6.81M | $6.01M | $4.98M | $18.03M | $18.06M | $24.71M |
| Slices / month | 1.7 | 2.2 | 3.5 | 5.2 | 8.3 | 13.5 |
| Slices, cumulative | 8.3 | 17.5 | 34.6 | 61.7 | 103.3 | 232.9 |

**Sensitivities**

- ***U*** (Scenario A): 0% → $35.03M / +$4.14M · 15% → $36.39M / +$5.18M · 35% → $38.20M / +$6.56M.
- **Scenario B by customer multiplier:** 1.3× (31.9% scan-to-paid) → $33.94M / +$2.07M, M35 ·
  1.5× (36.8%) → $36.27M / +$4.03M, M34 · 1.7× (41.6%) → $38.60M / +$5.99M, M32 ·
  2.0× (49.0%) → $42.10M / +$8.92M, M32.
- **Slice productivity (A):** 0.5× → 2·1 $4.76M, EBITDA +$0.52M, positive M37 ·
  1.0× → $9.59M, +$4.14M, M33 · 2.0× → $19.25M, +$11.38M, M28.

**Decision rule.** Run A. Switch to B only if the first 30 scans convert to paid at ≥37%, or if
attested inventory turns out to be what closes Phase C with a provider.

**Funding gates (added in v2.1)**

| Round | Gate |
|---|---|
| **YC** (M6, Feb 2027) | 1 closed slice with a full evidence pack (model says ~2 by M6) |
| **Seed** (M12, Aug 2027) | ≥5 slices, ≥2 providers consenting, `days_to_consent` measured (8.3) |
| **Series A** (M28, Dec 2028) | ≥1 standing carve-out, ≥50 slices (52), an unflagged index series, **≥$10M T12M executed face value** (13.2M). The base gate's venue-notional line is retired — there is no venue at M28 |

---

## 15. Roadmap and key dates

| Date | What |
|---|---|
| **W3, 14–18 Sep 2026** | Counsel's Anthropic §D.4 answer · **sketch the slice data model alongside the Register schema** (Ç's deliverable) |
| **W4, 21–25 Sep 2026** | Azure PDM meeting · pilot 1 consent request |
| 5 Oct 2026 | CME listing |
| 13 Oct 2026 | CFTC letter — **measurement only, never the transfer venue** |
| **23 Oct 2026 (M2)** | **First print** |
| 1 Feb 2027 | **Azure cliff** — one final exchange only after this |
| M6, Feb 2027 | YC |
| M12, Aug 2027 | Seed |
| M28, Dec 2028 | Series A |
| M31 | DGT GA — the 2·2 standardised venue |

---

## 16. The document corpus — what exists and where

### In the `token-trade` git repo (`~/Desktop/T&E/token-trade`, branch `corpus-completion`)

| File | What |
|---|---|
| `19-provider-integration-scenario.md` (v0.2) | The transfer rail: the slice, provider Phases A/B/C, what we offer providers, the pilots, the provider's business case, a 12-month plan |
| `20-assignment-market-structure.md` (v0.2) | The assignment form of the market: terminology, listing record, lifecycle with a table of exits, price modes, the corrected pricing corridor, fees, admission, fraud controls, the print, legal perimeter, metrics |
| `06-v2-transfer-rail-addendum.md` (v2.1) | Financial model: Layer 2 in two forms, Scenarios A/B, the *U* sensitivity, the revised base case at DGT GA = M31, funding gates |
| `financial-model-v2.csv` | Values only, five sections. Generated |
| `model_v2.py` | The generator. Reproduces the 7 Sep values to the cent at GA = M25 (`--ga 25 --check`, worst diff 0.0003); default GA = M31 |
| `base_v1.csv` + `extract_base_v1.py` | The 26 Aug base model, reconstructed from what the 7 Sep overlay embedded. Exact for M1–M42 and all non-venue rows; six venue columns M43–M48 reconstructed and never read while GA ≥ M25 |

Git history: `ad1a5e8` upload → `60d8d13` model v2.1 → `65433f4` docs 19/20 v0.2 → `2a952a3`
06-v2 v2.1. The GitHub remote holds only the four newest files.

### The rest of the corpus — local only

`~/Desktop/İşler/TnE/exchange-of-ai/docs/01…18`, `paket-1-insa.md`, `todo-C-teknik.md`,
`research/regulatory_memo.md`, `diger/01-V3-the-flywheel.md`, the original `financial-model.csv`.

**Genuinely absent:** `financial-model-v2.xlsx` and `model.py`.

The marketing site at `~/Desktop/İşler/TnE/website` already implements `fmt-v0`, the `<Figure>`
contract, the copy gate and the design tokens.

### Issues found 14 Sep, and their status after v2.1

| # | Issue | Status |
|---|---|---|
| 1 | Take-or-pay floor inverted (`−(committed − exit_cost)`) | **Fixed** — 20 §5, D10 |
| 2 | Corridor ignored the seller fee | **Fixed** — floor carries the fee; `corridor_status = empty` refuses slices that can't clear it |
| 3 | DGT GA at M25 = posted-mode start, contradicting 20 §12 | **Fixed** — GA M31; all tables restated; venue opex deliberately not shifted (a documented conservatism) |
| 4 | Waiver cost "~$20k" and first fee "~M6" | **Fixed** — $59k / 2.6 slices; M8 |
| 5 | `transfer_entitlement` vs `slice`/`listing`; diagram branch points | **Fixed** — D11 names; D12 table of exits; funds collected at `consented` |
| 6 | Three meanings of "phase" | **Fixed** — D13 terminology block, enums named, CSV row labels renamed |
| 7 | Diagram ambiguity | **Fixed** (with 5) |
| 8 | Founder capacity ends M12 → FTE 3→2 dip; face ramps from M1 | Unchanged — immaterial modelling artefacts, now visible in `model_v2.py` |
| 9 | Scenario B doesn't scale 2·2 or L3 | Unchanged, now stated: "the venue is identical in both scenarios" |
| 10 | A2 stranding annuity, A5 buyer multiple, A6 desk comp, slices crowding out Layer 1 | **Open** — a per-tranche rebuild is owed before the Series A |

---

## 17. The application: `exchangeof-ai`

`~/Desktop/T&E/exchangeof-ai` — the Exchange of AI product: Register, Desk, assignment market,
index administration, compliance, provider portal. Built against the approved plan
`~/.claude/plans/build-the-whole-system-silly-seahorse.md`.

**Status: waves 0–1 committed and green. Wave 2 launched and stopped within minutes on a usage
limit** — its partial files are committed as WIP (`6d8783a`) and wave 2 must be re-run from
scratch.

### 17.1 Stack

Next.js **16.3.5** (App Router, `proxy.ts` not `middleware.ts`) · React **19.3.0** + React
Compiler · TypeScript **5.9.3** strict · Tailwind **v4.3.3** + shadcn 4.21.0 (`radix-nova`) ·
next-intl **4.14.5** (en + tr, prefix `always`) · Drizzle **0.45.2** over Postgres 17 (`postgres`
3.4.9) · Better Auth **1.7.4** (organization + admin plugins) · decimal.js · zod 4 ·
`@react-pdf/renderer` 4.9.0 · Vitest 5 · Playwright 1.63 + axe · pnpm 11.10.0 · Node ≥ 22.12
(`.nvmrc` 24).

Every dependency pinned exactly, lockfile committed, CI installs `--frozen-lockfile`.
Two deliberate downgrades, both documented in ADR-0001: **eslint 9.39.5** (not 10.x —
`eslint-plugin-react` crashes under 10) and **@tanstack/react-table 8.21.3** (not v9 — the API
was restructured). `'use no memo'` on `components/app/data-table.tsx` because the React Compiler
can't memoise `useReactTable()`.

**Every integration is mocked.** No real provider, payment or KYB key exists anywhere in the repo,
not even in `.env.example`.

### 17.2 The sixteen hard rules (`CLAUDE.md`)

1. **No number reaches the DOM except through `<Figure>` / `<FigureCell>` / `<Money>` / `<Rate>`**,
   formatted by `lib/fmt` (fmt-v0) with a unit, the column's precision, an `observedAt` in UTC, a
   data-quality label and completeness. A published price without `n` **throws at render**.
2. **Never invent a figure, date, percentage or count.** Corpus figures live in `content/facts.ts`
   with a source and a provenance tag (**109 facts**, 16 groups); a fact without a source fails a
   unit test. Missing data renders an em dash.
3. **Money is `Decimal` or a decimal string — never a JS number.** `lint:fmt` bans `toFixed`,
   `parseFloat`, `Number()` on money paths, `toLocaleString`, and `Intl.*` outside `lib/fmt/`.
   Negatives are **U+2212**, never parentheses. `TRY 1,250,000.00`; `$1,250,000.00` (ADR-06).
4. **`lib/clock.ts` is the only clock.** `new Date()` / `Date.now()` banned by ESLint everywhere
   else; `pnpm clock advance` moves business time. A timestamp read at render time is a fabricated
   observation.
5. **Three enums, never the bare word "phase"** (`domain/enums.ts`); `lint:enums` fails the build.
6. **Colour only from five tokens plus cool neutrals** (`app/tokens.css`). No hex/rgb/oklch
   literal anywhere else. Radius **2px** everywhere. No shadow, blur, gradient or animation;
   motion is hover and focus only.
7. **Amber (`--color-signal`) is for `sourceKind='transacted'` only** — settled transfer prices,
   accepted prints, published series points. Corridor, list-equivalent, quotes, forecasts and
   estimates are `--color-accent`. A truth claim, not a style choice (ADR-07).
8. **Zero third-party network requests.** Self-hosted fonts, CSP `connect-src 'self'`, no CDN,
   no analytics, no CAPTCHA.
9. **Forbidden strings** — `scripts/copy-gate/deny.ts`, groups A–K, both locales. Group G
   (operating claims) is allowed only in `messages/*/index.json` and `messages/*/desk.json`
   (ADR-19). Add an allowlist row *with the corpus line* or change the copy; never loosen a rule.
10. **Enum codes are never translated** — `<StateChip code gloss>` renders the code in mono plus a
    translated gloss (`consented · onaylandı`). Tickers, units, ISO codes, model slugs,
    methodology versions and CSV/JSON keys are identical in both locales. **Numbers and dates are
    always en-US** in both locales.
11. **Every href through `@/i18n/navigation`, every path through `lib/routes.ts`.**
12. **File ownership** — a package edits only what `docs/ownership.json` grants it. Shared barrels
    are generated (`pnpm gen-barrels`, `pnpm merge-messages`), never edited.
13. **The index barrier is physical** (ADR-09/10).
14. **T&E never holds credits, keys, funds or a provider account.** A pasted inference key is
    refused, its prefix logged, the value discarded; `lib/log.ts` redacts credential shapes.
15. **Stop every server you start.** `pnpm ports` refuses a port held by a foreign process.
16. **21st.dev primitives only, never sections** — and every pulled component passes the
    de-branding gate.

### 17.3 Gates and commands

```
pnpm check = lint:copy && lint:fmt && lint:enums && lint:tokens && lint:schema
             && typecheck && lint && test && test:golden && build
```

- `lint:copy` — forbidden strings + a bare digit in JSX text or `messages/**`
- `lint:fmt` — banned number formatting on money paths
- `lint:enums` — bare "phase"; `float|double precision|real` in migrations
- `lint:tokens` — colour literals
- `lint:schema` — every money-ish `numeric` needs a sibling `*_currency`; no `*key*|*secret*|*token*`
  column except `*_sha256` / `secret_name`
- `test:golden` runs **twice**, the second under `LC_ALL=tr_TR.UTF-8`, byte-diffing four surfaces
  (HTML, PDF view-model, CSV, JSON)

Other: `pnpm db:up|down|migrate|seed|reset|nuke` · `pnpm clock set|advance|reset` ·
`pnpm jobs run <kind|due>` · `pnpm te commitment load <yaml>` · `pnpm ports` · `pnpm test:db` ·
`pnpm test:e2e` (Playwright on **:3100**, never the founder's :3000) · `pnpm test:a11y`.

CI is five jobs — gates → unit → db → e2e → **redaction** (greps logs for a fixture
`sk-ant-FIXTURE…`), all actions pinned by commit SHA, no secrets.

### 17.4 Database

**Nine schemas** — `auth core register desk market index compliance ledger ops` —
**115 base tables, 62 enums**, 4,402 lines of migration SQL across `0001`–`0015` plus
`0701_index_area.sql` and `1201_mock_state.sql`.

| Migration | Contents |
|---|---|
| 0001 | extensions, schemas, `ops.clock_override`, `ops.now()` |
| 0002 | Better Auth (uuid ids, `user.status`, `user.locale`, `session.active_organization_id`, the ADR-09 dual-membership trigger) |
| 0003 | enums |
| 0004 | `core.tenant / org_role / waitlist_entry / subscription / trading_prohibition_record / acknowledgement / document / staff_tag` |
| 0005 | register — `provider_account`, `connector_refusal`, `ingest_run`, `commitment`, `commitment_revision`, `usage_line`, `attribution_rule`, `workload`, `price_point`, `instrument_list_rate`, `model_grade_map`, `stranding_forecast`, `commitment_spread`, `lease_assessment`, `report_run`, `report_access`, `alert`, `alert_delivery`, `weekly_digest`, `panel_aggregate`, `renewal_observation`, `fx_rate` |
| 0006 | desk — `lead`, `deal`, `deal_stage_event`, `recovery_event`, `playbook_step`, `azure_exchange_budget`, `provider_contact`, `fee_invoice` (`fee_rate BETWEEN 0.05 AND 0.25`) |
| 0007 | market — `instrument_rule`, `consent_authority`, `listing`, `listing_transition`, `slice_transition`, `slice`, `match`, `rfq`, `quote`, `consent_request`, `consent_instrument`, `execution_confirmation`, `settlement`, `payment_event`, `fee_schedule`, `fee_assessment`, `fee_waiver`, `evidence_pack`, `seller_probe_receipt`, `mode_evaluation`, `sla_breach`, `future_delivery_request_log`, `market.print(slice_id)` |
| 0008 | index — `market_reference`, `series`, `series_point`, `series_point_input`, `methodology`, `oversight_member`, `oversight_decision`, `contributor`, `coi_register`, `barrier_test_log`, `revision`, `entity_record`, `licence` |
| 0009 | compliance — `kyb_check`, `kyb_ubo`, `sanctions_screen`, `provenance_declaration`, `tm_alert`, `tm_tuning_log`, `sanction_event`, `concentration_snapshot`, `trusted_payout_account`, `distress_attestation`, `screen_review` |
| 0010 | ledger — `account`, `journal_entry`, `journal_line` with a `DEFERRABLE INITIALLY DEFERRED` balance trigger |
| 0011 | ops — `audit_event` + `audit_chain_head`, `halt`, `four_eyes_action`, `outbox_message`, `internal_alert`, `idempotency_key`, `job`, `job_run`, `rate_limit_bucket` |
| 0012–0013 | grants; RLS policies `tenant_rw`, `party_rw`, `provider_r`, `staff_r`, `reg_r`, `index_r` |
| 0014 | matviews — `register.mv_committed_position`, `mv_consumption_path`, `mv_stranding`, `mv_effective_price`, `market.mv_market_five`, `mv_weekly_dashboard`, `desk.mv_pipeline`, `ops.refresh_all()` |
| 0015 | wave-1 follow-ups (audit chain head writes, `auth.session` select for staff, `waitlist_entry.jurisdiction` + `domain_dns_proof_at`) |

**Conventions.** Money `numeric(20,6)` with a sibling `*_currency char(3)`; rates
`numeric(20,10)`; `timestamptz` UTC; defaults through `ops.now()`.

**Selected structural invariants.** `core.tenant.id = auth.organization.id` ·
`price_point EXCLUDE USING gist` over key columns + `tstzrange(effective_from, effective_to)` ·
`usage_line UNIQUE (tenant_id, source_id, source_line_id, statement_version, class)` ·
`execution_confirmation CHECK (op_provisioned AND op_billing_reattributed AND op_obligation_netted)` ·
`settlement CHECK (payout_amount = abs(transfer_amount))` ·
`series_point CHECK (flagged OR (n_tx >= 5 AND n_pairs >= 3 AND max_pair_share <= 0.40 AND max_contributor_share <= 0.30))`
and `CHECK (revised_at <= published_at + interval '48 hours' AND locked_at IS NULL)`,
`revision_no <= 1` ·
`market_reference CHECK (basis <> 'desk_brokered' OR (consent_instrument_ref IS NOT NULL AND countersignature_ref IS NOT NULL AND desk_principal IS FALSE AND evidence_pack_id IS NOT NULL AND is_print))`,
with `rate >= 0` relaxed for `desk_brokered` / `venue_print` (prints may be negative) ·
`four_eyes_action CHECK (approved_by <> requested_by)` · `fee_invoice.blocked GENERATED AS (recompute_delta_pct > 1.0)`.

**Roles and RLS.** Seven Postgres roles — `app_migrator` (DDL only, never a runtime connection),
`app_login` (holds the four runtime roles), `app_tenant`, `app_staff`, `app_index`,
`app_regulator`, `app_auth`. **None has BYPASSRLS.** `FORCE ROW LEVEL SECURITY` on every
`tenant_id` table; `core.current_tenant()` reads `SET LOCAL app.tenant_id` inside `withSession`.
Column-level revokes hide `listing.committed_rate`, `provider_billing_to_buyer` and `exit_cost`
from tenants except through `market.v_listing_buyer` when `buyer_nda_accepted_at IS NOT NULL`.

**The index barrier, three physical layers (GOV1–GOV4):**
1. Schema and role grants — `app_index` has no grants on `desk.*`, and on `market.*` only
   `evidence_pack`, expired `quote`, and `v_slice_for_index`.
2. Membership exclusivity — a DB trigger forbids a user being a member of both the `te_staff` and
   `benchmark_admin` organizations.
3. Every `app_index` read of `market.*` is audited as `action='barrier_read'`, plus an annual
   `index.barrier_test_log`.

Staff can never be a listing party (`listing_party_is_customer` trigger).

### 17.5 Roles (ADR-09)

- **Customer:** `owner admin finops finance engineer viewer signing_officer buyer_officer`
- **Provider:** `account_owner` (the consent authority), `provider_engineer`, `provider_viewer`
- **T&E staff:** `desk desk_lead compliance head_compliance ops_admin officer_ceo officer_cto
  officer_fin`, plus `revenue_owner:{desk,settlement,index}` tags for four-eyes
- **Benchmark admin:** `index_admin oversight_member oversight_independent index_analyst`
- **Regulator:** `reader` (read-only)

A user may not belong to both `te_staff` and `benchmark_admin`. The active organization lives in
the session — **no org slug in the URL**; routes are `/[locale]/<area>/…`.

### 17.6 Pure domain modules

`domain/*` — pure TypeScript, decimal.js, no I/O, each exporting a `VERSION`.

| Module | What it holds |
|---|---|
| `fmt` | fmt-v0 number contract |
| `dtok` | `R_OUT = {G1:5.0, G2:5.0, G3:4.0, G4:3.0}`; weights: cache_read 0.10, write_5m 1.25, write_1h 2.00; long-context ×2.00 on input, batch ×0.50, ρ = 4.0 |
| `ingest` | `CanonicalRow` zod schema, checks 1–10; reconciliation **≤0.5% pass / ≤2% warn / >2% block**; Anthropic cache accounting **exclusive**, OpenAI **inclusive** |
| `strand` | `strand-v0.1`: `L = 5.0`, `Z90 = 1.2815515681605769`, refuses <28 days, g28 clamp [0.5, 2.0], lock date = first day with `p_strand > 0.95`, quality medium ≥90 days else low, `WEAKNESSES` ×8 |
| `spread` | `spread-v0.1`: reference ranks venue_print 1a · desk_brokered 1b · panel_contributed 2 · observed_bilateral 2 · venue_quote 4 · posted_rate 5 · modelled 5. Dollar headline suppressed when posted + modelled > 0.80. `provisionRelevant = LEAST(spread_total, termination_fee)`, "IAS 37.68 ceiling" |
| `lease` | `leaseScreen` never returns `lease`; `dedicated_hardware ⇒ judgement_required`; precedents `IFRS16.B20`, `IFRIC-2019-03-saas` |
| `corridor` | the corridor formula and the four worked examples A–D |
| `screen` | ADR-02 screening; red counter 3 → reaudit, 5 → suspend |
| `fees` | 10/0 · 8/0 · 8/2; provider share ≤50% native only; `feeStandardised()` **throws `NotBuilt`** |
| `concentration` | buyer 20%, contributor 30%, pair 40%, new-seller 90 days, card cap $25k/month |
| `lifecycle` | `LISTING_TRANSITIONS`, `SLICE_TRANSITIONS`, `matrix.json`, guards, clocks |
| `rfq` | sealed until `deadline_at`, `quoteValidUntil = deadline_at + 48h`, `modeTrigger` |
| `index` | `assessPoint` (5 tx / 3 pairs / 40% / 30%), attribution Pricing/Mix/Composition, `revisionAllowed` ≤48h, `kAnon` ≥5 tenants / ≤30%, `seriesCode` |
| `alerts` | eight types — `strand_risk_opened`, `strand_risk_critical`, `strand_lock_imminent`, `commitment_expiring`, `run_rate_break`, `price_change_detected`, `ingest_stale`, `substitution_signal`; dedupe key `(tenant, commitment, alert_type, bucket)` |
| `audit` | RFC 8785 JCS canonical JSON, `chainHash = sha256(prev ‖ canonical)`, `verifyChain`, ~60 `AUDIT_ACTIONS` |
| `clock` | `addBusinessDays`, `businessDaysBetween`, TR/US holiday tables 2026–2028 |
| `reconcile` | three-way; a break > **$0.01** is Sev-2 and blocks the next settlement run for that counterparty only |
| `copygate`, `attribution`, `fx`, `desk`, `desk-fee`, `decimal`, `enums` | — |

`Decimal.set({ precision: 40, rounding: ROUND_HALF_EVEN })`.

### 17.7 Adapters — everything mocked

`adapters/types.ts` defines `Clock`, `ProviderConnector` (`probeScopes`, `fetchWindow`,
`statedInvoiceTotal`, optional `attestCommitments`), `CsvAdapter`, `SecretStore` (`withSecret`
never returns the value to caller scope), `KybVendor`, `SanctionsScreen`, `DomainProof`,
`Liveness`, `Esign`, `Payments`, `Invoicing`, `Mailer`, `InternalPager`, `FxSource`, `BlobStore`,
`ProviderBillingObs`, `RateLimiter`, `Attestation`.

Every mock is a **DB-backed state machine** (schema `mock`) that is **deterministic by input, not
random** — prefixes like `FAIL-KYB`, `SANCTIONED`, `sk-write-`, `sk-ant-api03-` drive outcomes.
Secrets are named `te/<tenantSlug>/<adapter>`.

**Fixtures:** 40 committed files, 3.8 MB, **25,595 rows**, 16 tenants × 5 connector surfaces,
determinism verified by identical sha256 across runs. Reconciliation targets hold exactly:
Northwind **+0.21%** (pass), `seller-03` **+1.30%** (warn), `seller-04` **+2.40%** (block).

**Six real CSV parsers** ship for real files: `anthropic-console`, `openai-usage`, `azure-cm`,
`aws-cur` (CSV subset, **Parquet deferred**), `gcp-billing`, `passthrough` — registry-based, no
sniffing. Five provider credential-rotation runbooks in `docs/runbooks/`.

### 17.8 Surfaces

- **Auth:** `/login /signup /waitlist /invite/[token] /forgot /reset/[token] /mfa`
- **Onboarding stepper:** `/onboarding/{profile,kyb,providers,payout,acknowledgements}`
- **Register (customer):** overview, `sources`, `sources/new`, `sources/csv`, `commitments`
  (+ `new`, `[id]`, `edit`, `verify`), `timeline`, `position`, `consumption`, `stranding`,
  `price`, `lease`, `attribution`, `alerts`, `reports`, `audit`
- **Market, seller:** `/market`, `listings` (+ `new`, `[id]` — the 8-step wizard), `quotes`,
  `/signatures`
- **Market, buyer:** `browse`, `rfq` (+ `new`, `[id]`), `matches`, `payment-method`, `nda`,
  `settlements`, `invoices`, `evidence/[packId]`
- **Desk:** `/desk` (the Friday sheet), `register-ops`, `leads/{sellers,buyers}`, `deals[/id]`
  (kanban: `identified → qualified → baseline_frozen → engaged → provider_submitted →
  provider_approved → realised → closed_lost`), `pipeline`, `matching/[listingId]`, `consents`,
  `executions/[sliceId]`, `authorities`, `providers`, `instruments`,
  `reference/{price-points,instrument-rates,fx}`, `reconciliation`, `renewals`
- **Compliance:** `waitlist`, `kyb`, `reverification`, `sanctions`, `provenance`, `holds`, `tm`,
  `ladder`, `appeals`, `concentration`, `payouts`, `halts`
- **Index (behind the barrier):** `intake`, `reference`, `series`,
  `publications/[seriesId]/[date]`, `methodology`, `oversight`, `contributors`, `coi`,
  `cessation`, `entity`, `licences`, `api-docs`; public `/[locale]/series/[seriesId]`
- **Provider portal:** `/provider/[p]/{inbox,executions/[sliceId],carve-outs,record,briefing}`
- **Admin:** `/admin/{tenants,orgs,users,instruments,flags,mocks,clock,jobs,audit,regulator,demo}`
- **Outside `[locale]`:** `/r/[id]?t=<token>` — the ten-block report, `noindex`, **14-day
  expiry**, `report_lang` fixed at generation; `/api/r/[id]/{pdf,csv,json}`;
  `/api/v1/index/{series_id}/{date}`, `/history`, `/restatements`

**Five standard page states, on every page:** **E0** empty (one sentence, one button, no
illustration) · **L** skeleton, no shimmer · **ERR** stored error string + an `audit_event` id ·
**REF** refusal — a product feature, rendered in `--critical` with a reason code and the corpus
rule · **SUPPRESSED** — a figure slot showing why (recon delta >0.5%, basis mix >80%, <28 days
history, exit cost unknown, below index threshold).

**The `<Figure>` contract:** `value` as a decimal *string*, `valueHigh`, `currency`, `usdRef`,
`unit`, `decimals` (a column property, never inferred), `observedAt` (ISO Z),
`sourceKind: posted|transacted|quote|derived|estimate|assessment`,
`quality: measured|derived|estimated|unmeasurable`, `completeness`, `n`/`nLabel`/`pairs`,
`methodologyVersion` (`strand-v0.1|spread-v0.1|dtok-v0|ref-v0`), `method` anchor,
`provenanceTag: HARD|MED|SOFT|EST|UNVERIFIED`, `reviewed`, `suppressed{reason,show}`, `signed`.
It **throws** if a published price lacks `n`, if `observedAt` isn't Z, or if
`transacted && !n`.

### 17.9 Jobs and the clock

Postgres `ops.job` queue, `SELECT … FOR UPDATE SKIP LOCKED`, 23 kinds: `nightly_refresh ·
alerts · digest · sanctions_delta · attestation_repoll · kyb_expiry · quote_expiry ·
transfer_by_expiry · payout_holds · sla_breach · index_recompute · three_flagged_days ·
delist_20bd · audit_verify · audit_ship · panel_aggregate · realise_at_expiry` and others.
`pnpm jobs run <kind|due>`; `pnpm clock advance` runs every due job in a fixed order;
`vercel.json` crons hit `/api/jobs/*` with `CRON_SECRET`.

`CLOCK_EPOCH = 2026-09-14T09:00:00Z`.

### 17.10 Seed and the demo

Orgs: `northwind` (US, T2, 12 months history) · `anadolu` + `anadolu-enerji` (T2) +
`anadolu-perakende` (T1, shared UBO ⇒ `is_print=false`) · `bosphorus` (TR buyer, TRY book) ·
`lakeshore` (UK buyer) · `seller-01…05` / `buyer-01…05` · provider orgs azure/openai/anthropic/
aws/gcp/nebius.

Commitments: Anthropic minimum **$2,400,000** to 2027-03-31 (lock passed 2026-08-02) · Azure PTU
**$780,000** to 2027-06-30, cliff 2027-02-01 · OpenAI prepaid **$300,000** to 2027-05-31
(saveable, lock 2027-05-04). Six missing Azure days; recon delta **+0.21%**.

Series A (Azure PTU · West Europe · D2 · 6–12 mo) is seeded **one print short** (4 tx / 4 pairs)
so the walkthrough's print makes it publishable. Series B (OpenAI GC · US-East) is published
unflagged with three days of attribution. Series C (Nebius) is flagged with two consecutive
flagged days.

**The 20-minute walkthrough:** CFO number **$517,000** (band $347,000–$698,000) → the report at
`/r/[id]` → the listing wizard → a refused forward-dated delivery → desk match → consent →
provider signs → the clock jumps → execution → payout → evidence pack → compliance amber release
and four-eyes → index intake → publish unflagged → the public series page → oversight → regulator.

### 17.11 Testing

- **Unit** (Vitest): **644 tests / 64 files** at the wave-1 commit
- **DB** (real Postgres, `CREATE DATABASE … TEMPLATE` clones): **286 tests / 15 files** — the
  28-day CHECK, the exits trigger, EXCLUDE overlap, REVOKE ⇒ 42501, RLS cross-tenant ⇒ 0 rows,
  `rolbypassrls = false`, the deferred balance trigger, ingest idempotency replay ⇒ 0 new rows
- **Golden**: four surfaces byte-diffed, run twice (second under Turkish locale)
- **Perimeter** (`tests/perimeter/`, owed by P6): one file per invariant, plus a Server-Action
  registry test, a redaction test and an ownership test
- **E2E** (Playwright, `en` / `tr` / `a11y` projects, axe zero serious/critical): journeys
  `auth, register, market-happy, rfq, exits, desk, compliance, index, full-lifecycle, smoke`

### 17.12 Build packages

| Package | Owns |
|---|---|
| **P0** | scaffold, tokens, fonts, gates, ESLint bans, shell, charts, `<Figure>` family, i18n skeleton, routes, roles, enums, adapter interfaces, facts, clock/log/ids, ADRs, `docs/ownership.json` |
| **P1** | schema, migrations `0001`–`0014`, roles, RLS, grants, seed framework, `tests/db/**`, `docs/design/schema.md` |
| **P2** | Better Auth, orgs, roles, signup/waitlist/invite, onboarding, settings, the `(index)` barrier layout, `createTenant()` |
| **P3a–f** | pure domain: (a) fmt/dtok/ingest/reconcile/attribution · (b) strand/spread/lease · (c) corridor/screen/fees/concentration · (d) lifecycle/rfq/index · (e) alerts/audit/clock/copygate · (f) fx/desk-fee/facts/desk playbook |
| **P4a / P4b** | mock adapters + fixture generator / the six real CSV parsers + rotation runbooks |
| **P5A–J** | Register · Desk · Market seller · Market buyer+RFQ · Transfers (the single `lib/actions/lifecycle/transition.ts` + ledger) · Index · Provider portal · Compliance · Admin/jobs/clock/regulator · Report renderer + alerts/digest + `/method` |
| **P6** | integration: `db/seed/scenario.ts`, e2e journeys, `tests/perimeter/**`, `scripts/walkthrough.ts`, `docs/walkthrough.md` |

**Every lifecycle transition goes through P5-E's `transition(kind, id, to, ctx, opts)` — no
package updates a `state` column directly.**

### 17.13 Where wave 1 ended — known breakage

- **Wave 2 must be re-run from scratch.** Rebuild `wave2-prior.md` from
  `reports/wave2-orchestrator-note.md` + `reports/wave1-reports.md`, then
  `Workflow({scriptPath: 'docs/build/scripts/wave2.js', args: {priorFile: <that file>}})`,
  repointing the script's `B` constant to `docs/build/briefs/`.
- **`pnpm build` fails** on four type errors in `tests/unit/domain/rfq/rfq.test.ts` —
  `Property 'ok' does not exist on type 'OpenRfqResult' / 'SubmitQuoteResult' /
  'AcceptQuoteOutcome'`.
- **`tests/unit/domain/lifecycle/clocks.test.ts` never ran** in wave 1 — it couldn't import
  `@/domain/clock` before P3e landed. Its pinned expectations (e.g.
  `executionDeadline('2026-09-14T09:00Z','US') === '2026-09-28'`) assume weekend-only skipping.
- **`lib/log.ts:49-54` leaks most of a dashed credential** — `sk-ant-api03-AbC-dEf-XYZ` redacts to
  `…-dEf-[REDACTED]`. Fix: keep only the matched prefix via `KNOWN_SECRET_PREFIXES` /
  `secretPrefix()`. P6's `redaction.test.ts` will hit this.
- **`lib/db/schema/mock.ts` drift** — relies on drizzle `casing` rather than explicit column
  names, and `mock.kyb_case.id` is `uuid` in SQL but `text` in the mirror; a `db.select()`
  against it will fail.
- **Only 4 posted `price_point` rows** instead of the ~40 the brief asked for — the corpus only
  supplies the Sonnet move ($2/$10 → $3/$15 per million, 1 Sep 2026). Inventing ~36 numbers was
  refused; pages render an em dash until real captures land.
- `instrument_list_rate` values (`azure_ptu 150.00`, `vertex_gsu 130.00`, `bedrock_pt 110.00`)
  are `[EST]`; `neocloud_top 3.99`/GPU-hour is a real median from the website capture; 379 daily
  USD/TRY rows are a seeded random walk from 41.5 tagged `mock_fx [EST]`;
  `withdrawn_after_match` is a flat **500 USD `[EST]`**.
- **TR religious holidays 2026–2028** (`TR_RELIGIOUS_HOLIDAYS_EST`) are estimated from the ~11-day
  lunar shift and **must be replaced from the official Diyanet takvim before each date arrives**.
- Duplication to reconcile: `domain/fees.feeDesk` and `domain/desk-fee.deskFee` are the same PRD §3
  formula twice; `domain/lifecycle/time.ts` and `domain/strand/date-math.ts` each carry their own
  calendar arithmetic alongside `domain/clock`.
- `pin-strand.scratch.ts` at the repo root is untracked, unowned, and fails `pnpm lint`.

Servers as left: `pnpm db:up` (Postgres volume kept — stopped with `docker compose stop db`,
**not** `db:down`), `pnpm dev` on :3000.

---

## 18. Debt register — deliberately deferred

Each row names the trigger under which it is picked up.

| # | Deferred | Trigger |
|---|---|---|
| 1 | Real connectors (Anthropic/OpenAI Admin APIs, Azure Cost Management, AWS CUR Parquet, GCP BigQuery billing) | The first customer whose data is not a CSV export |
| 2 | KMS envelope encryption for provider credentials | Self-serve connect, or tenant #3 |
| 3 | SSO / SCIM / MFA | The first tenant that asks |
| 4 | `strand-v1` / `spread-v1` backtests | ≥8 commitments × ≥120 days × ≥3 tenants of real usage |
| 5 | Object Lock audit shipping | First external auditor |
| 6 | p95 performance targets at 50M `usage_line` rows; partitioning | 20M rows in one tenant |
| 7 | Index licensing / billing and Register tier billing | First paying licence |
| 8 | LiteLLM / OpenRouter import; reference-tokenizer recount | A customer routing through a gateway |
| 9 | **The whole 2·2 standardised venue** (order book, prober fleet, imbalance, guarantee fund, grade surveillance) | Founder decision |
| 10 | TR legal denylist content | Counsel supplies it; `TR_DENYLIST_STATUS` flips and CI job `tr-denylist` turns blocking |
| 11 | PDF text-extraction golden (`pdfjs-dist`) | First PDF layout regression |
| 12 | Sentry / OpenTelemetry | Deployment |
| 13 | Real e-signature / KYB / sanctions vendors | Contract signed with a vendor |
| 14 | `sslmode=verify-full` | First non-local Postgres |
| 15 | `lc_numeric='tr_TR.UTF-8'` NUMERIC text-I/O test | Only if wanted; needs the Debian `postgres:17` image |
| 16 | Empty-corridor desk-discretion waiver (20 §14.6) | Founder answers; **refused in v0** |
| 17 | `series/[id]` locale-less public page vs under-locale | P5-F decides when it builds `/series/[id]` |

**Not deferrable:** RLS from day one, every CHECK and trigger invariant, the audit chain, the
copy/format/enum gates, both locales, all four report surfaces, and all mocks end-to-end on seed.

---

## 19. Open questions

### Founder

- Warm paths into Microsoft / AWS / Google Türkiye, OpenAI, Anthropic, and Turkish MSPs
- The holding for pilot 1
- The rung-5 fee share (50%?)
- Fee rates (10 / 8 / 8+2) and the first-three waiver — all tagged `[EST] [FOUNDER INPUT]`
- Whether buyers are ever taxed before Mode 3
- **Whether an empty corridor may be opened by a desk-discretion waiver** (20 §14.6)
- The TR legal denylist (currently the `[EST]` seed set
  `getiri · yatırım · garantili tasarruf · ikinci el · indirim · tasarruf edin` plus a
  `{{TR_DENYLIST_PENDING}}` placeholder that fails CI)

### Counsel

- Anthropic §D.4 — does a disclosed conditional counterparty search breach it?
- *Monex* actual delivery for an entitlement consumed over time
- Slice vs novation treatment (Turkish and Delaware law)
- TRY for USD-denominated underlyings
- Order-form confidentiality of committed rates

### Per provider

- Minimum divisible increments
- A usable form of execution confirmation

### Replace with data by the tenth slice

RFQ thresholds · quote validity · the outlier band · the concentration cap · the card cap ·
face value per slice · slice productivity.

### Engineering questions raised during wave 1

- ADR-02's literal `ratio < 0.40` red threshold contradicts the brief's own "0.30× list is green"
  example. The literal rule is implemented; the documentation test sits at ratio 0.42.
- The desk fee-rate band appears three ways in the corpus: `[0.05, 0.25]` (PRD schema),
  "10–20%" (09 §6(c)), "5–15%" (doc 01).
- Should the sanction ladder and the audit right become `core.acknowledgement_kind` enum values?
  (They are read-only notices today.) Should `auditor_ro` exist in `lib/auth/roles.ts`?
- `data_quality='verified'` vs `VERIFICATION_STATE` naming mismatch in `g_attested`.
- A genuine corpus contradiction: doc 08 §2.2 requires a **live probe from the seller's own key**
  for OpenAI GC / Anthropic PT attestation, which collides with invariant 1 (a pasted key is a
  fraud signal). The proposed fix is a **`seller_probe_receipt`** — the seller runs a
  T&E-published script locally and uploads the signed `x-ratelimit-limit-tokens` response (hash +
  timestamp) as a `core.document`; without it, `attestation_strength = 'weak'` plus 25% collateral.
- A live copy-gate collision: `deny.ts` forbids "exchange" as a common noun and "we publish an
  index", yet the Desk play is literally `azure_exchange` and the Index area truthfully publishes
  series points. Resolved for now by ADR-19's Group-G relaxation plus an allowlist for the vendor
  phrase "Azure reservation exchange".
- `strand.realise(commitment, actuals)` and the expiry-date job that writes
  `deal.realised_stranded` were never specified — **without them the desk fee calculator can never
  reach a number.**

---

## 20. Where everything lives

```
~/Desktop/T&E/
├── PROJECT-BRIEF.md              the synthesis, deliberately outside both repos
├── token-trade/                  the document + model repo (git, branch corpus-completion)
│   ├── 19-provider-integration-scenario.md
│   ├── 20-assignment-market-structure.md
│   ├── 06-v2-transfer-rail-addendum.md
│   ├── financial-model-v2.csv · model_v2.py
│   └── base_v1.csv · extract_base_v1.py
└── exchangeof-ai/                the application (git, branch main, HEAD 6d8783a)
    ├── CLAUDE.md                 the sixteen hard rules
    ├── app/ components/ domain/ lib/ adapters/ db/ scripts/ tests/ e2e/ messages/ i18n/
    ├── content/facts.ts          109 sourced figures
    └── docs/
        ├── adr/0001-pins.md · 0002-deviations.md · 0003-panel-decisions.md (ADR-01…20)
        ├── design/schema.md · lifecycle.md · mocks.md · panel/{product,integrity,delivery,critic}.md
        ├── build/briefs/ · build/reports/ · build/scripts/   the resumable build kit
        ├── debt-register.md
        ├── ownership.json        the file-ownership authority
        └── runbooks/             five provider credential-rotation runbooks

~/Desktop/İşler/TnE/
├── exchange-of-ai/docs/01…18     the rest of the corpus (local only)
│   ├── paket-1-insa.md · todo-C-teknik.md
│   ├── research/regulatory_memo.md
│   └── diger/01-V3-the-flywheel.md
└── website/                      the marketing site — already ships fmt-v0, <Figure>, the copy gate, tokens

~/.claude/plans/build-the-whole-system-silly-seahorse.md    the approved build plan
```

**Next step, agreed 14 Sep** — lock the corpus files, then design in this order so citations
resolve: **16** (schema DDL in Postgres, the `spread-v0` engine in TypeScript with tests, the
state machine with the exits table as the guard matrix, invariants as CHECKs) → **04** (`DGT`,
index hierarchy §8.2–8.4, thresholds) → **05** (PRD; §4.1 CHECKs, §4.4 RFQ preference, §2.6 mix
rule) → **08** (KYB T1/T2 §2.1, attestation §2.2, TD1–TD7, TB1–TB5, sanction ladder §5,
surveillance §6, R2) → **14** (roadmap: §0 Facts, §1 Friday sheet, §2 W1–W8, §7 seed gates) →
`financial-model-v2.xlsx` generated from `model_v2.py`. Docs 01/02/03/06-original/07/09/10/11/13
and `regulatory_memo` stay cited-only unless asked.
