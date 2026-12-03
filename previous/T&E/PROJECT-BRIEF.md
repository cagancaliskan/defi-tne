# T&E · Exchange of AI — System Brief

Synthesised 14 Sep 2026 from `token-trade/` @ `ad1a5e8`, then updated the same day after the v2.1 fixes on branch `corpus-completion`.
This file sits **outside** the repo on purpose. Section references like "20 §5" point to the source docs.

---

## 0. What the repo holds, and what it doesn't

| In repo | What it is |
|---|---|
| `19-provider-integration-scenario.md` (v0.2) | The transfer rail: what gets transferred (the slice), provider phases A/B/C, what we offer providers, the pilots, the provider's business case, a 12-month plan |
| `20-assignment-market-structure.md` (v0.2) | The assignment form of the market: terminology, listing record, lifecycle with a table of exits, price modes, the corrected pricing corridor, fees, admission, fraud controls, the print, legal perimeter, metrics |
| `06-v2-transfer-rail-addendum.md` (v2.1) | Financial model: Layer 2 in two forms, Scenarios A/B, the *U* sensitivity, revised base case at DGT GA = M31, funding gates |
| `financial-model-v2.csv` | Values only, five sections: `Inputs`, `Base_v1`, `Overlay_A`, `Overlay_B`, `Summary`. Generated |
| `model_v2.py` | The generator. Reproduces the 7 Sep values to the cent at GA = M25 (`--ga 25 --check`); default GA = M31 |
| `base_v1.csv` + `extract_base_v1.py` | The 26 Aug base model, reconstructed from what the 7 Sep overlay embedded. Exact for M1–M42 and all non-venue rows; six venue columns M43–M48 reconstructed and never read while GA ≥ M25 |

**The rest of the corpus exists locally** (found 14 Sep, later the same day): `/Users/cagancaliskan/Desktop/İşler/TnE/exchange-of-ai/docs/01…18`, `paket-1-insa.md`, `todo-C-teknik.md`, `research/regulatory_memo.md`, `diger/01-V3-the-flywheel.md`, the original `financial-model.csv`. Only `financial-model-v2.xlsx` and `model.py` are genuinely absent. The GitHub repo holds just the four newest files. The marketing site at `İşler/TnE/website` already implements `fmt-v0`, the `<Figure>` contract, the copy gate and the tokens. The app is being built at `Desktop/T&E/exchangeof-ai/` per the approved plan `~/.claude/plans/build-the-whole-system-silly-seahorse.md`.

---

## 1. The company in one page

- **Company:** T&E (Token and Exchange). It's the holding entity and is never marketed. **Platform brand:** Exchange of AI, `exchangeof.ai`. There's a Turkish entity plus Delaware exposure.
- **The company in one sentence:** *we build the price of compute.*
- **Problem:** enterprise AI commitments can't be transferred. Examples: Azure PTU reservations, OpenAI Guaranteed Capacity, Vertex GSU, Bedrock Provisioned Throughput, Anthropic Priority Tier, and neocloud take-or-pay contracts. Anything unused is forfeited. So companies either commit to the *safe* number and spill over into list-price spend, or they over-commit and strand capacity (Flexera: 29% waste, 2026).
- **Four-layer architecture:**

| Layer | Product | Revenue |
|---|---|---|
| **0 · Register** | Measurement SaaS over customers' commitments. Produces stranding curves and a telemetry licence | Platform fee (e.g. Register Business $3,500/mo) + bps on SUM |
| **1 · Desk** | Advisory recovery engagements (10–16 weeks) | Success fee: 15% of documented value recovered against a frozen Register baseline |
| **2·1 · Assignment market** (doc 20) | Consent-gated transfer of specific usage-right slices, delivered by the provider | Fee on slice face value. From **M2** |
| **2·2 · Standardised venue** (doc 04) | `DGT` graded throughput, delivered by third parties, surveilled, guaranteed | Take on cleared notional (9.2%→8.2%) minus an 80 bps guarantee levy, plus membership. From **M31** (v2.1; was M25) |
| **3 · Index** | Price series built from prints, run by a separately governed administrator | Licensing. End state: listed derivatives settle against T&E series (with or through a DCM) |

- **Flywheel:** slices → prints → reference price → index → derivatives. Prints are the part that compounds. The assignment market itself is StubHub-shaped (a percentage-of-value take, no turnover multiplier).
- **Owners in the plans:** **CF** (commercial) and **Ç** (technical). The W3 technical deliverable (14–18 Sep 2026): *sketch the slice data model alongside the Register schema.*

---

## 2. The three axes (20 *Terminology*, D13) — fixed 14 Sep

| Axis | Values | Scope | Enum |
|---|---|---|---|
| Provider integration depth (19 §3) | **Phase A** consented → **Phase B** partner → **Phase C** native | per provider | `integration_depth {consented, partner, native}` |
| Price-formation mode (20 §4) | **Mode 1** desk → **Mode 2** RFQ → **Mode 3** posted/book | per instrument (Mode 3 per instrument-region), **reversible** | `price_mode {desk, rfq, posted}` |
| Market form (20 §12, 06-v2 D7) | **2·1** assignment → **2·2** standardised | per instrument-region pair, entered deliberately | `market_form {assignment, standardised}` |

The docs no longer say "phase" without a letter, a mode number or a form name.

---

## 3. The slice (19 §2)

**Definition:** a defined quantity of a seller's existing commitment, in the commitment's own unit (PTU-months, GSU-months, TPM × window, GPU-hours, prepaid USD). It inherits every constraint (model lock, region, data class, expiry). The provider provisions it to the **buyer's own tenant** and bills it **under the buyer's own agreement** at the seller's committed rate, then reduces the seller's obligation by the same amount. The contract doesn't move, the counterparty doesn't change, and **nothing passes through T&E**.

**The provider has to perform three operations** (who performs them defines phases A/B/C):
1. Re-point provisioning to the buyer's tenant.
2. Re-attribute billing to the buyer.
3. Net the seller's obligation, in writing.

**Two economic structures:**
- `prepaid`: the provider sends no further invoice. The buyer pays the seller a transfer price ≥ 0. The provider loses breakage.
- `take_or_pay`: the provider invoices the buyer at the committed rate. If committed < list, the buyer pays the seller. **If committed > list (the onerous case, e.g. 2027 Hopper inventory), the seller pays the buyer.** Prices must be allowed to go negative.

**Money flow:** the transfer price goes buyer → seller through **Stripe Connect**, which is the licensed party. T&E's fee is invoiced separately and is never a spread or earned on float. No escrow, and no holdback beyond 28 days. **Buyer funds are collected on entry to `consented`** (D12).
**Novation** (moving the whole contract) is held in reserve and used only if a provider asks for it.

| Instrument | Transferable today? | Notes |
|---|---|---|
| Azure PTU reservation | Provider action, or a CSP book | **1 Feb 2027 cliff**: after that only one final exchange is allowed. Most plausible Phase C target. CSP indirect reseller entry: $1,000 of trailing-12-month revenue, MFA, a security contact, and MPA acceptance |
| OpenAI Guaranteed Capacity | Order Form amendment on both sides | Built to be portable. Weak attestation (no read-only capacity API) |
| AWS Bedrock PT | **No.** Third-party transfers banned June 2025 | Data briefing only. RI Marketplace: 12% take, $50k lifetime seller cap |
| Google Vertex GSU | Provider action | Service Specific Terms §14 "Resold Customers" already exists |
| Anthropic Priority Tier / Order Form | Provider action, most restrictive | §D.4 "supporting a third party" clause. Stage 0 only |
| Neoclouds (CoreWeave, Nebius, Lambda, Together, Crusoe) | Bilateral amendment | **First real consent conversation.** The pitch is RPO quality and renewal, not margin |

---

## 4. Data model (from docs 19 and 20; doc 16 is to be written)

**Canonical names (D11):** `listing` (the offer) · `slice` (the transferable quantity; once executed, the thing transferred) · `consent_instrument` · `execution_confirmation` · `evidence_pack` · `corridor`. `transfer_entitlement` is the *provider's* native object in Phase C, never a T&E table.

**Existing tables that are referenced:** `commitment` (`kind`), `price_point` (`rate_basis` = `list` | `derived`, with a date), `market_reference` (ranks `desk_brokered`, `venue_print`, `venue_quote`; rank 1b = an executed slice with a complete evidence pack), `data_quality = verified`. Also implied: a consent-authority register (named people per provider and instrument), a participant/KYB table, RFQ and quote tables (Mode 2), and a settlement-currency field.

**Listing record (20 §2).** No free text. If the record can't express a term, the slice can't be listed.

| Field | Notes | Visibility |
|---|---|---|
| `provider`, `instrument` | from `commitment.kind` | all |
| `constraints` | model/family lock, region, data class, workload restrictions (attested from the order form) | all |
| `unit`, `units` | native unit and quantity | all |
| `min_lot`, `divisible` | provider minimum. **Mode 1: one listing, one slice, one buyer** | all |
| `remaining_term`, `expires_on`, `transfer_by` | `transfer_by` = expiry minus the consent cycle | all |
| `economic_structure` | `prepaid` \| `take_or_pay` | all |
| `provider_billing_to_buyer` | committed rate (0 if prepaid) | **qualified buyers under NDA only** |
| `price_corridor` | floor and ceiling (§6 below) | both sides. Never either party's reservation value |
| `corridor_status` | `open` \| `empty` (floor > ceiling after fees) — empty is not listable | both sides, with the gap |
| `ask` | **signed** per-unit price | Mode 3 only |
| `consent_status` | `standing` \| `obtainable` \| `unknown` | label |
| `attestation` | delegated read-only role, `strong` \| `weak` | label |
| `seller_kyb_tier` | T2 minimum | label |
| `evidence_pack_id` | set on execution | index administrator |

**Record rules:** a seller may withdraw an unmatched listing freely. A matched listing awaiting consent can only be withdrawn if the seller pays the buyer's documented costs. An executed slice is final. **Never list:** promotional, trial, startup or grant credits; anything that can't be attested; any instrument class the provider has refused in writing.

**Evidence pack (20 §9):** both signed slice schedules · the consent instrument · the provider's execution confirmation (all three operations) · the signed settled price · settlement currency and FX reference · units/unit/instrument/constraints/remaining-term bucket · the corridor at match and its reference basis · `hours_to_close` · the UBO-overlap check result · the broker-not-principal attestation.

---

## 5. Lifecycle state machine (20 §3, D12)

```
intake → attested → kyb_cleared → consent_precheck → listed → matched
       → consent_requested → consented → executed → settled → printed      (no exit after executed)
```

| State | Guard / entry condition | Owner | Clock |
|---|---|---|---|
| attested | delegated read-only attestation live and re-pollable; order form stored with SHA-256; `data_quality = verified` | Ç / CF | ≤5 business days [EST] |
| kyb_cleared | seller at T2; bank account in the entity's own name and jurisdiction | CF + vendor | ≤5 business days |
| consent_precheck | consent authority known; class not refused; `transfer_by` computed | CF | same day |
| listed | visible to the desk buy-list (Modes 1–2) or to qualified buyers (Mode 3) | system | until `transfer_by` |
| matched | buyer and price agreed; buyer KYB'd; **matched units are reserved at match time** (double-listing control) | CF / system | — |
| consent_requested | consent letter plus slice schedule sent to the named authority | CF | **`days_to_consent` starts** |
| consented | written consent from someone with authority, per transaction; **buyer funds collected on entry** | provider; Stripe | **28-day payout clock starts** |
| executed | provider confirms all three operations in writing | provider | ≤10 business days from consent [EST] |
| settled | Stripe payout buyer → seller; fee invoiced separately | Stripe / T&E | **≤28 days after collection at `consented` (a DB CHECK)** |
| printed | evidence pack complete; row written to `market_reference` | index administrator | ≤2 business days |

**Table of exits (the transition-guard matrix):**

| Exit | From | Trigger | Money |
|---|---|---|---|
| `rejected` | intake, attested, kyb_cleared, consent_precheck | attestation/KYB fails; class refused; authority unknown; stolen-inventory floor; empty corridor | nothing collected |
| `withdrawn` | listed (free) · matched (seller pays buyer's documented costs) | seller | — |
| `expired` | listed, matched, consent_requested, consented | `transfer_by` passes | refund if collected; no fee |
| `refused` | consent_requested | provider declines in writing | no fee |
| `failed_execution` → `refunded` | consented | provider doesn't execute in the window | buyer refunded; no fee; logged against the provider |

- **Instrument every transition from deal 1.** `hours_to_close`, `cost_to_onboard` and `days_to_consent` are all derived from transition timestamps.
- Attestation is re-polled at listing, at match, and at consent request.

---

## 6. Price formation and the corridor (20 §4–5, D10)

**T&E never acts as principal:** it never quotes, holds a slice, or takes a side. If T&E is a party, the print is related-party and excluded from the index. Desk staff are prohibited from trading.

| Mode | Trigger | Mechanics |
|---|---|---|
| 1 · Desk | from week 1 | Two lists (sellers, buyers). Match by phone or email inside the corridor. Show both sides the corridor and its basis, never either side's reservation value, and never "recommend" a price |
| 2 · RFQ | ≥10 attested listings on an instrument **and** ≥5 KYB'd buyers active on it [EST] | Buyer posts a request. Sellers quote a signed price, binding for 48h. Quotes visible only to the buyer. Unfilled quotes kept and enter the index at rank `venue_quote` |
| 3 · Posted/book | per instrument-region: ≥20 active sellers, ≥50 RFQs/week, median quote dispersion <5% | Signed asks. Still a book of *specific* assignments. Buyer fee of 2% starts here |
| Reversal | RFQ volume below trigger for a quarter | Board closes for that instrument; the desk takes over again |

**Corridor, corrected (per unit):**
```
ceiling = list − provider_billing_to_buyer − buyer_fee        provider_billing = 0 (prepaid) | committed (take-or-pay)
floor   = seller_fee + best_alternative                       seller_fee = rate × committed (0 under a waiver)
best_alternative = 0                                          (prepaid: forfeiture costs nothing further)
                 = −min(committed − use_value, exit_cost)     (take-or-pay: IAS 37.68 least net cost of exiting; stranded ⇒ use_value = 0)
corridor_status  = open if floor ≤ ceiling else empty         (empty ⇒ rejected, gap = floor − ceiling shown to the seller)
```
Ends: exit for free ⇒ floor = +fee (seller never pays to leave); no exit ⇒ floor = fee − committed (seller pays up to committed less fee). Worked examples are in 20 §5 (A prepaid; B take-or-pay below list; C onerous, seller pays; D onerous with cheap exit ⇒ empty).
- **Display:** effective all-in $/unit to the buyer (transfer price + provider billing + buyer fee), and net recovery to the seller (transfer price − seller fee).
- **Reference basis** is published with the corridor as a `price_point` (`list` or `derived`; derived widens the corridor). Never show a blended number without its mix.
- **Stolen-inventory floor:** refuse any listing whose ask is >60% below the corridor reference. This check runs first.
- **Outlier hold:** once a series exists, a cleared price outside ±30% [EST] of the last unflagged print is held for administrator review. It still settles.

---

## 7. Fees (20 §6)

**Fee base = face value = `units × committed_rate`.** It doesn't depend on the price's sign, the provider can verify it, and it doesn't collapse when a slice clears near zero. The corridor carries it (D10), so a slice that can't clear the fee is refused, not cleared at the seller's expense.

| Mode | Seller | Buyer | Provider share |
|---|---|---|---|
| 1 · Desk | 10%, success-only (nothing on refused, expired or failed_execution) | 0 | 0 |
| 2 · RFQ | 8% | 0 | 0 |
| 3 · Posted | 8% | 2% (only alongside a buyer-facing guarantee) | 0 |
| Native (Phase C), any mode | as above | as above | **≤50% of the seller fee** on that provider's instrument. Never a share of Register or index revenue |
| Intra-group reallocation (pilot 1) | Desk fee: 15% of documented value recovered | — | Not a print, and not on this schedule |

Rules: all rates are [EST/FOUNDER INPUT] within a 5–15% band. The fee is invoiced separately and never netted or taken as a spread. A Turkish resident is invoiced in TRY by the Turkish entity. No discounting to win a listing. **The first three prints may be fee-waived, but the fee that would have applied is logged.**

---

## 8. Participants, trust, fraud (20 §7–8)

- **Seller:** KYB T2 (UBOs ≥25%, sanctions/PEP, bank account in own name, incorporation age) + delegated read-only attestation + signed acknowledgement of finality.
- **Buyer:** KYB T1 + verified provider tenant or org ID + payment verification + **mirror intermediation ban** (a buyer that resells is delisted).
- **Consent authority register:** consent from a name not on the register counts as nothing. It must arrive through a channel set up independently of the seller.
- **FX:** a TR↔TR slice must clear in **TRY**; cross-border slices clear in USD. [VERIFY: USD-denominated underlyings]. So the corridor is shown in the settlement currency with the USD reference alongside.

| # | Threat | Control (numbers are [EST] unless stated) |
|---|---|---|
| A1 | Seller doesn't own the commitment | Strong attestation, or weak attestation plus collateral. Holding an API key counts *against* ownership |
| A2 | Forged consent | Authority register + provider execution confirmation as a second factor |
| A3 | Double listing | Units reserved at match; sanction ladder; delisting |
| A4 | Buyer is a relay | Tenant ID on the execution confirmation; **buyer concentration cap 20% of quarterly units per instrument** |
| A5 | Payment fraud | ACH/wire first; **card cap $25k/month until 90 clean days**; Stripe Radar; first-settlement hold within the 28-day rule |
| A6 | Wash prints | Unflagged series point needs **≥5 arm's-length transactions from ≥3 unrelated pairs, no pair >40%, no contributor >30%**; UBO overlap checked at match |
| A7 | Provider fails to execute | Full refund, no seller fee; becomes the buyer guarantee in Mode 3 |
| A8 | Disintermediation (the Arbinet failure) | Consent template, evidence pack, KYB and the print only exist through us. Track members vs volume from listing one |

**Pilot kill switches (19 §6):** a provider asks us to hold keys or credits · a provider asks us to quote a discount · a counterparty fails KYB · a slice priced >60% below reference. **Only work commitments with ≥120 days remaining** until the consent cycle time is known.

**Publication (20 §9):** never publish a single print. Publish series points `(instrument, region, data class, tenor bucket)` only when thresholds are met; below threshold, publish flagged or not at all. Never publish party names, contracted rates or individual prices. The administrator is a separate entity from month one.

---

## 9. Legal perimeter → hard system invariants (20 §10)

These should be enforced by construction (schema, guards, CHECKs), not by policy:
1. T&E never holds credits or keys, has no provider account of its own, and is never in the token payment chain.
2. Ordering `consented < executed < settled` is enforced.
3. No leverage, margin, financing or deferred payment. **Payout ≤28 days after buyer funds are collected at `consented`** (schema CHECK, 05 §4.1).
4. Non-fungible by construction. **Any request for future-dated delivery is refused.** That's the forward-market tripwire: standardisation × forward dating × a public price series = a forward market, which dissolves the forward exclusion.
5. No cash-settled instruments from this entity. That's 03 Layer 2, with or as a DCM.
6. TRY for TR↔TR.
7. **No tokens and no DLT.** Plain database only (Law 7518, MiCA).
8. No price-appreciation language (copy-review gate). No discount percentages quoted to providers.
9. T&E never principal; related-party prints excluded.
10. Open [VERIFY] items for counsel: *Monex* actual delivery for an entitlement consumed over time · whether a disclosed conditional counterparty search breaches §D.4 · slice vs novation treatment (Turkish and Delaware law) · CSP indirect-reseller cross-customer rights.

---

## 10. Provider strategy (19 §3–9)

**Phase exit criteria:**
- **A → B:** 3 closed slices with 2 different providers, each with a countersigned consent and an evidence pack.
- **B → C:** a provider cites our data in its own internal case, **and** one provider grants a standing carve-out.
- **C done:** the first listed derivative settles against a T&E series that contains native-transfer prints.

**What we ask a provider to build in Phase C, and nothing more:** a `transfer_entitlement` object · a re-attribution call · a read-only listing hook.

**Offer ladder (offer the next rung only after the one above is declined):** 1 anonymised stranding curve (≥5 tenants) · 2 co-sell renewal evidence against a control · 3 joint anti-grey-market posture · 4 a seat on the index oversight committee (providers never a majority) · 5 fee share, Phase C only, only when asked, ≤50%.
**Never:** exclusivity · custody · discount percentages · a resale licence · provider-administered price floors or caps.

**Provider order:** Azure (PDM meeting W4) → neoclouds (first arm's-length print, M2–4) → OpenAI GC → Google → AWS (data only) → Anthropic (stage 0).

**Pilots:** 1 intra-group holding (two subsidiaries, Azure, weeks 3–8; desk revenue, not a print) · 2 two unrelated parties (weeks 6–12; **the first print**) · 3 standing carve-out (months 6–12).

**Provider's business case:** `ΔProvider = U·m + S·r_c + ΔR·L + F − B − P·(r_l − r_c) − O`. The unknown that decides it is ***U***, measured by metric 11 (renewal delta against a control group from customer one); it can't be backfilled.

**Friday sheet lines:** provider track — consent requests sent · consents received · median days-to-consent · closed slices · providers with a closed slice. Market — listings attested · matched · consented · executed · printed. Weekly dashboard — slices executed · executed face value · median `days_to_consent` per provider · prints per series per window.

**Key dates:** W3 14–18 Sep: counsel's §D.4 answer; slice data model sketch · W4 21–25 Sep: Azure PDM meeting; pilot 1 consent request · 5 Oct: CME listing · 13 Oct: CFTC letter (measurement only, **never the transfer venue**) · **first print by 23 Oct 2026 (M2)** · 1 Feb 2027: Azure cliff · M6 Feb 2027: YC · M12 Aug 2027: seed · M28 Dec 2028: Series A.

---

## 11. Financial model v2.1 — how it works (all verified; `model_v2.py` is the source)

M1 = Sep 2026 … M48 = Aug 2030. Every row derives from `Inputs` plus `Base_v1`:

```
desk_fte[t]   = base_desk_headcount[t] + (1 if 2 ≤ t ≤ 12 else 0)        # founder capacity
prod[t]       = (t≥2) · (0.3 + 1.2·(t−2)/46) · slice_mult               # slices per FTE per month
slices[t]     = desk_fte · prod ; face[t] = 200k + 300k·(t−1)/47
EFV[t]        = slices · face · (1 + U·clamp((t−23)/12))                 # U = 0 in base
seller_rate   = 10% (t<13) else 8% ;  buyer_rate = 2% (t≥25)
waiver[t]     = 1 if cumulative_slices[t] ≥ 3 else 0                    # whole-month waiver
2·1 revenue   = EFV · (seller_rate + buyer_rate) · waiver
provider_cost = min(0.6, 0.05·(t−23))⁺ · 50% · seller_fee               # opex, from M24
COR           = base_other + EFV·25%·1.6% + 2·slices·(1−repeat)·$350 + shifted venue COR + support + 1.1%·(L0+bps+L1+L3)
2·2           = Base_v1 venue rows shifted +12 months (M19→M31): take + membership − 0.8%·notional
reserve       = 8% · trailing-3-month 2·2 notional (restricted cash) ; runway = min(99, cash/burn)
Scenario B    = L0 platform ×0.4×1.3 · bps ×1.3 · L1 ×1.3 · support ×1.3 · slice_mult 1.2
capital       = $400k M1 · $500k M6 (YC) · $6.5M M12 (seed) · $14M M28 (Series A)
```

| | **A (base)** | B |
|---|---|---|
| Revenue Y1 / Y2 / Y3 / Y4 | $336k / $2.10M / $8.40M / $24.19M | $357k / $2.00M / $8.14M / $23.44M |
| 48-month revenue / EBITDA | **$35.03M / +$4.14M** | $33.94M / +$2.07M |
| 2·1 revenue, 48 months | $9.59M (233 slices, $98.2M face) | $11.54M (280 slices) |
| 2·2 revenue, 48 months | $2.17M (18 months of the base curve) | same |
| First sustained EBITDA-positive month · peak burn | **M33** (+$1k; +$107k by M35) · $227k (M19) | M35 · $247k (M25) |
| Minimum unrestricted cash | **$125k at M5** | $123k at M5 |
| Minimum cash M28–48 without the Series A | $3.9M, so it survives without the A | $3.4M |
| vs v2.0 (GA M25) | −$3.65M revenue, −$2.57M EBITDA, +1 month to EBITDA-positive — all venue timing | |

*U* sensitivity (A): 15% → $36.39M / +$5.18M; 35% → $38.20M / +$6.56M. Scenario B break-even ≈ 1.5× customers (≈37% conversion); 2.0× → +$8.92M, EBITDA-positive M32. Slice productivity 0.5× → 2·1 $4.8M, EBITDA +$0.5M, positive M37; 2.0× → $19.3M, +$11.4M, M28.

**Decision rule:** run A. Switch to B only if the first 30 scans convert to paid at ≥37%, or if attested inventory turns out to be what closes Phase C with a provider.

**Funding gates added in v2.1:** YC: 1 closed slice with a full evidence pack (model ~2 by M6) · Seed: ≥5 slices, ≥2 providers consenting, `days_to_consent` measured (8.3) · Series A: ≥1 standing carve-out, ≥50 slices (52), an unflagged index series, **≥$10M T12M executed face value** (13.2M) — the base gate's venue-notional line is retired because there's no venue at M28.

---

## 12. Issues found on 14 Sep, and their status after v2.1

| # | Issue | Status |
|---|---|---|
| 1 | Take-or-pay floor inverted (`−(committed − exit_cost)`) | **Fixed** — 20 §5, D10: `fee − min(committed − use_value, exit_cost)` |
| 2 | Corridor ignored the seller fee | **Fixed** — D10: floor carries the fee; `corridor_status = empty` refuses slices that can't clear it; §14 item 6 asks the founder whether a waiver may open one |
| 3 | DGT GA at M25 = posted-mode start, contradicting 20 §12 | **Fixed** — 06-v2 D14: GA M31; all tables restated; venue opex not shifted (documented as a conservatism) |
| 4 | Waiver cost "~$20k" and first fee "~M6" | **Fixed** — $59k / 2.6 slices; M8 |
| 5 | `transfer_entitlement` vs `slice`/`listing`; diagram branch points | **Fixed** — D11 names; D12 table of exits with `withdrawn`, `rejected`; funds collected at `consented` |
| 6 | Three meanings of "phase" | **Fixed** — D13 terminology block in 20, mirrored in 19 and 06-v2; enums named; CSV row labels renamed |
| 7 | Diagram ambiguity | **Fixed** (with 5) |
| 8 | Founder capacity ends M12 → FTE 3→2 dip; face ramps from M1 | Unchanged — immaterial modelling artefacts, now visible in `model_v2.py` |
| 9 | Scenario B doesn't scale 2·2 or L3 | Unchanged and now stated in 06-v2 §3 ("the venue is identical in both scenarios") |
| 10 | A2 stranding annuity, A5 buyer multiple, A6 desk comp, slices crowding out Layer 1 | Open — per-tranche rebuild owed before the Series A (06-v2 §8, §9) |
| new | v2.0's 7 Sep overlay hard-coded nothing wrong; parity is exact | `model_v2.py --ga 25 --check` worst diff 0.0003 |

---

## 13. Open inputs (founder / counsel)

- **Founder:** warm paths into Microsoft/AWS/Google Türkiye, OpenAI, Anthropic, and Turkish MSPs · the holding for pilot 1 · the rung-5 share (50%?) · fee rates (10/8/8+2) and the first-three waiver · whether buyers are ever taxed before Mode 3 · **whether an empty corridor may be opened by a desk-discretion waiver** (20 §14.6).
- **Counsel:** §D.4 conditional search · *Monex* delivery · slice vs novation · TRY for USD underlyings · order-form confidentiality of committed rates.
- **Per provider:** minimum divisible increments · a usable form of execution confirmation.
- **Replace with data by the tenth slice:** RFQ thresholds, quote validity, outlier band, concentration cap, card cap, face value per slice, slice productivity.

---

## 14. Next step (agreed 14 Sep): lock these files, then design

Design step, in this order so citations resolve: **16** (schema DDL in Postgres, `spread-v0` engine in TypeScript with tests, state machine with the exits table as the guard matrix, invariants as CHECKs) → **04** (`DGT`, index hierarchy §8.2–8.4, thresholds) → **05** (PRD; §4.1 CHECKs; §4.4 RFQ preference; §2.6 mix rule) → **08** (KYB T1/T2 §2.1; attestation §2.2; TD1–TD7, TB1–TB5; sanction ladder §5; surveillance §6; R2) → **14** (roadmap: §0 Facts, §1 Friday sheet, §2 W1–W8, §7 seed gates) → `financial-model-v2.xlsx` from `model_v2.py`. Docs 01/02/03/06-original/07/09/10/11/13/regulatory_memo stay cited-only unless asked.
