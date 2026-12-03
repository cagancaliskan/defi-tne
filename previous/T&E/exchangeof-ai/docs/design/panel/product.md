I have what I need. Here is the product/UX plan.

# Exchange of AI — Product / UX plan (page map · navigation · demo path · components)

Scope note: everything below is the **2·1 assignment market** plus Register, Desk, Index administration, provider portal, compliance, admin. The **2·2 venue** (order book, probers, imbalance, guarantee fund, grade surveillance) appears only as `market_form` enum hooks and a static grade map; no page for it.

---

## 0. Shared vocabulary used throughout

**Roles** (Better Auth organization plugin; one user may hold several org memberships, but the GOV3 barrier below is enforced as a DB constraint on role assignment):

| Code | Who | Scope |
|---|---|---|
| `OWN` `ADM` `FIN` `MEM` | Customer org owner / admin / finance / member (reader) | org |
| `PROV_AUTH` `PROV_OPS` | Provider org consent authority (on the desk's consent-authority register) / provider ops (executes the three operations) | provider org |
| `DESK` | T&E Desk consultant | platform |
| `COMP` | Risk & Compliance (halt authority 08 §11; unilateral seller suspension / settlement-run block) | platform |
| `IDX` | Index administrator (T&E Benchmark Administration — separate entity, GOV1) | platform, **information-barrier ACL** |
| `IDX_OV` | Oversight committee member (≥1 with no venue-volume interest) | platform |
| `PADM` | Platform admin (feature flags, mocks, clock, impersonation — every impersonation audited, PRD §2.9) | platform |
| `REG_RO` | Regulator / auditor read-only (08 §6, built before anyone asks) | platform, read-only everywhere |

Org capabilities are gated by **KYB tier** (08 §2.1): T0 Reader (Register only, cannot list) → T1 Desk (engagement, buyer) → T2 Seller (list) → T3 Contributor (off-venue price contribution). Buyer = T1 + verified provider tenant/org ID + payment verification (20 §7).

**GOV3 barrier:** `DESK`/`COMP`/`PADM` cannot be assigned `IDX`/`IDX_OV` and vice versa (CHECK on role assignment); `/index/*` is a separate route group with its own layout, session check and query module; a crossing attempt is written to `audit_event` with `action='barrier_crossing_attempt'`. For the demo the founder uses **separate seeded users**, signing in and out between them (the seed prints one shared password for every seeded seat), not a dual-role user.

**Standard page states** (defined once; each page below names only its specifics):

- **E0 (empty)** — one sentence naming what is missing + the single next action as a button. No illustration.
- **L (loading)** — static skeleton rows with `—` placeholders in tabular-nums; no shimmer (motion rule: hover and focus only).
- **ERR (error)** — the stored error string, the `audit_event` id, retry.
- **REF (refused)** — distinct from ERR, rendered in `--critical` text with the **refusal reason code** and the corpus rule; refusals are product features (scope refusal, recon block, empty corridor, stolen-inventory floor, future-dated delivery, promo credits, unverified commitment). Every refusal writes a `provenance_event`/`audit_event`.
- **SUPPRESSED** — a figure slot that shows the suppression reason instead of a value (recon delta >0.5%, basis mix >80%, <28 days history, exit cost unknown, below index threshold). Rendered by `<Figure suppressed>` (§4).

**Copy gate applies to every string in `messages/*.json`** (EN and TR): website `deny.ts` 43 strings + PRD §0.3 + `provision` / `onerous` / `your auditor` (doc 16 day 13), with `allowlist.ts` entries carrying the corpus citation.

---

## 1. Page map

Route prefix is `/[locale]/…` (`en` | `tr`). Report artefact and publication API sit outside the locale segment (see §1.9).

### 1.1 Auth — `/[locale]/(auth)/…`

| Route | Roles | Shows | Primary actions | States | § |
|---|---|---|---|---|---|
| `/login` | public | Email + password; link to signup, forgot; MFA placeholder notice | Sign in | ERR: wrong credentials (no enumeration); locked after N attempts | PRD §2.9 |
| `/signup` | public | Corporate email, password, org name, country; text: "open signup lands in a waitlist; desk or compliance approves into T0 Reader" | Create account → `/waitlist` | REF: free-mail domain refused (08 §2.1 T0 needs corporate domain + DNS proof) | 08 §2.1 |
| `/waitlist` | authenticated, unapproved | Status card: `pending` / `approved` / `declined` with date; DNS TXT challenge for domain proof; sanctions screen status (mock) | Verify domain (mock), Resend | E0: "Waiting for review — decisions within 15 business days" | 08 §2.1, 09 (d) |
| `/invite/[token]` | public | Org name, inviter, role offered; bypasses waitlist | Accept (create or link account) | ERR: expired/used token | — |
| `/forgot`, `/reset/[token]` | public | Standard | Send link (to in-app outbox), Set password | — | — |
| `/mfa` | authenticated | Placeholder: "MFA/SSO (SAML+SCIM) mandatory for tenant admins from GA"; TOTP enrol stub disabled behind feature flag | — | — | PRD §2.9 |

### 1.2 Onboarding — `/[locale]/onboarding/…` (stepper; resumable; each step writes audit)

| Route | Roles | Shows | Actions | States | § |
|---|---|---|---|---|---|
| `/onboarding/profile` | OWN | Legal name, registration number, tax ID, **residency (jurisdiction)**, registered address, corporate domain (DNS proof status), primary timezone (for the Monday 08:00 digest), reporting framework `ifrs16`/`asc842` | Save & continue | REF: residency required (drives TRY rule) | 08 §2.1 T0, PRD §2.7, §6 |
| `/onboarding/kyb` | OWN | Tier ladder T0→T1→T2→T3 with what each unlocks; per-tier document upload (mock): T1 registry extract, directors, signing authority; T2 UBOs ≥25% (each with sanctions/PEP result, mock), incorporation date, accounts, D-U-N-S, video liveness stub, adverse media; T3 named accountable submitter + countersigned code of conduct + position-disclosure undertaking. Shows incorporation age as a **risk input** (<90 days ⇒ lower listing cap, 25% collateral note) | Submit tier N for review | E0 per tier; `in_review` (15 business days SLA clock); `declined` with reason | 08 §2.1, 09 (d) |
| `/onboarding/providers` | OWN ADM | Provider accounts: provider, external tenant/org/payer/billing-profile ID, display name; marks which are **buyer-eligible** (verified ownership) | Add account (verification via the connect flow later) | E0: "No provider account yet — a buyer must own the account the slice is provisioned to" | 20 §7 |
| `/onboarding/payout` | OWN FIN | Bank/payout account (mock Stripe Connect onboarding): account in entity's own name **and jurisdiction** (T2), currency (TRY for TR residents' T&E invoices), **trusted account list** with per-entry status; note: first settlement to a newly-added instrument holds 24h; changes require four-eyes | Add instrument, Request change | REF: name/jurisdiction mismatch → TM4 flag; `pending_24h_hold` | 08 §2.1, §6 |
| `/onboarding/acknowledgements` | OWN | Checklist with versioned text: finality of an executed slice (20 §2), **telemetry licence** (07 §6, allows volume weights 20 §9), marketing constraints (no discount language, no price-appreciation), mirror intermediation ban (buyer), sanction ladder, audit right, contributor code (T3 only) | Sign (mock e-signature) | Each ack stores version + timestamp + IP | 20 §7, §9 |

### 1.3 Customer app — `/[locale]/o/[orgSlug]/…` (Register + Market; tenant-scoped, RLS)

**Overview** — `/o/[org]/overview` · OWN ADM FIN MEM · The CFO single-number view: ③ expected_stranded with p10–p90 + `strand_lock_date`, QoQ movement; coverage ratio (committed vs consumed); nearest tranche date; 90-day expiry wall; ingest health line with completeness %; open alerts count. Every figure via `<Figure>` with quality + completeness. · Actions: Open latest report, Run report now · E0: "No source connected" → connect; SUPPRESSED: <28 days history (dollar alert suppressed, run rates shown) · PRD §2.1 Persona C, §2.4, §2.5.

**Register**

| Route | Roles | Shows | Actions | States | § |
|---|---|---|---|---|---|
| `/register/sources` | OWN ADM FIN MEM | Table: provider, account, adapter, scopes, `earliest_available`, last success, last error, completeness, 180-day rotation countdown; **ingest_stale** badge (>5% spend, no run 48h) | Connect source, Upload CSV, Revoke (one-click), Rotate | E0: connect-flow CTA; GCP row shows **not-backfilled warning** ("history starts the day export was enabled") | PRD §2.2.1–2, §2.9 |
| `/register/sources/new` | OWN ADM | **Connect flow ≤30 min**: pick provider → exact scoping instructions (per-provider role names verbatim from PRD §2.2.1) → paste credential → **mock probe** returns scope set → verdict | Probe & connect | REF (this is the feature): write-capable scopes → "refused; create role X with scopes Y"; request-path inference key prefix (`sk-`, not `sk-ant-admin-`) → refused, **not stored**, flagged as fraud signal; `read_only_scopes` CHECK is the backstop | PRD §2.2, §2.9, 16 §7 |
| `/register/sources/csv` | OWN ADM | Adapter selector (manual, no sniffing): `anthropic_console_csv` · `openai_usage_export` · `azure_cm_export` · `aws_cur_v2` · `gcp_billing_export_csv` · `passthrough`; upload; stated invoice total for the month | Validate → Load | Validation report checks **1–10** in order, Hard/Soft per 16 §5.3; check 10 result: ≤0.5% pass / ≤2% warn / >2% **blocks report generation**; idempotent reload shows "0 new rows, 0 cost delta" | 16 §5.2–5.3 |
| `/register/commitments` | all org | Table: kind, provider, amount+currency (+USD ref), starts/ends, rollover, model_locked, `data_quality` (unverified/verified/derived), parent/umbrella indicator, days to expiry, open Desk engagement badge (alerts suppressed) | New, Verify | E0: "No commitment entered — the forecast has nothing to run against" | PRD §2.3.3 |
| `/register/commitments/new` and `/[id]/edit` | OWN ADM FIN | **Terms form** (permanent, not a stopgap): amount, currency, start, end, rollover {forfeit,rollover,partial_rollover,unknown}, min_draw_per_period, overage_rate_basis {list,contracted,unknown}, true_up_right, early_cancel_terms, `termination_fee` (null ⇒ spread ceiling suppressed), model_locked + locked_models, exchangeable + `exchange_policy_cliff` (2027-02-01 for Azure) + `final_exchange_used`, scope_changeable, portable, `parent_commitment_id`, economic_structure (prepaid/take_or_pay, needed by the corridor), attested committed rate (→ `observed_bilateral` market_reference row), **Order Form PDF upload** (SHA-256 shown), **`clause_refs` per field** {page, quote}, `step_changes` (announced moves, e.g. `+40% from 2026-10-01`) | Save as unverified; versioned (every save is a new version, diff view) | REF: `ends_on ≤ starts_on`; "unknown, not a guess" hint on each field | 16 §4.4, PRD §2.2.1 last row |
| `/register/commitments/[id]/verify` | OWN FIN (a second human) | Side-by-side: entered terms vs clause quotes; confirm-back block | Confirm in writing (sets verified_by/at) | Forecast refuses to run for reporting while unverified (runs internally with a warning) | PRD §2.2.3, §2.10 c12 |
| `/register/commitments/[id]` | all org | Detail: terms, versions, forecast card (p10/p50/p90, exhaustion_date_p50, strand_lock_date, forecast_quality, input_days_observed), spread card, lease card, alerts, Desk engagement link, listing link ("list a slice" only if T2 and ≥120 days remaining) | Run forecast, List slice | SUPPRESSED cases per §2.5 | PRD §2.4–2.7 |
| `/register/timeline` | all org | **Expiry timeline** — one row per tranche on a date axis; bands 30/60/90/180/365; umbrella vs leaf (leaves only in totals); markers: T−90/60/30/14/7, `strand_lock_date`, **1 Feb 2027 Azure cliff** line; model-locked vs portable toggle | Filter by kind/provider; export CSV | E0 | PRD §2.4 ①, §2.1 |
| `/register/position` | all org | Number ①: Σ amount_usd_ref by bucket × kind × model_locked, stacked bar with "already consumed" series; blast-radius view (announced price moves × own mix, split committed/on-demand by `overage_rate_basis`) | — | — | PRD §2.4 ①, 16 §6.3 item 5 |
| `/register/consumption` | all org | Number ②: p50 cumulative consumption vs required-run-rate line per commitment (the two-line chart); spend attribution by team/project/workload; coverage ratio | Pick commitment | SUPPRESSED <28 days: observed vs required run rate only, no dollar | PRD §2.4 ②, 16 §6.2 |
| `/register/stranding` | all org | Number ③: per commitment expected_stranded, p10–p90, exhaustion_date_p50, strand_lock_date; rollover='rollover' ⇒ stranded 0 + deferred value; 'unknown' ⇒ forfeit headline + rollover optimistic bound + "ambiguity is the finding" flag; method `strand-v0.1`, **"unbacktested"** in that word; known weaknesses list | Run now | — | PRD §2.5, 16 §6.2 |
| `/register/price` | all org | Number ④ effective price $/M dTok per provider / model family / team / blended, beside cache efficiency ratio, reasoning ratio, committed vs on-demand share; **Price position**: realised committed rate vs same-mix list vs cheapest-equivalent-grade list; `reference_basis_mix` always shown; dollar spread total **suppressed** while posted/modelled >80%, rendered greyed with the literal mix; `provision_relevant_usd = LEAST(spread_total, termination_fee)` labelled "IAS 37.68 ceiling" only when exit cost known; `onerous_indicated` boolean + reason (never a conclusion); `routing_signal` desk/venue/none | Export | SUPPRESSED reasons named | PRD §2.6, 16 §6.3 |
| `/register/lease` | all org | Lease screen per commitment: framework column (ifrs16/asc842), decision tree nodes with clause refs, verdict {lease, service, judgement_required}, precedent cited (IFRS16.B20, IFRIC-2019-03-saas), **DRAFT until `reviewed_by`**; portfolio roll-up; 59(b)(iv) uncommenced schedule export enabled only for reviewed rows | Review & sign off (FIN), Export schedule | Draft banner on every unreviewed row | PRD §2.7 |
| `/register/alerts` | all org | The eight types with trigger text, cooldown, dedupe key; suppressed-by-engagement marker; Azure cliff alert; weekly digest archive at `/alerts/digest/[week]` (Monday 08:00 tenant-local content per PRD §2.8) | Acknowledge, Snooze (within cooldown only), Digest settings | E0: "No alerts — nothing has crossed a trigger" | PRD §2.8 |
| `/register/reports` | all org | List of `report_run`: as_of, versions (`strand-v0.1`/`spread-v0.1`/`dtok-v0`), completeness %, `recon_delta_pct`, headline (or suppressed), signed URL (14-day expiry), formats | Generate, Copy signed link, Revoke link, Download PDF/CSV/JSON | REF: generation blocked when recon >2%; headline suppressed when NULL or >0.5% (delta printed) | 16 §7–8, §3.4 r6 |
| `/register/audit` | OWN ADM FIN REG_RO | Customer-visible audit view: actor, action, resource, ip, at, hash chain verify button; credential decrypts, connector runs, exports, impersonations | Verify chain, Export | — | PRD §2.9 |
| `/settings/org`, `/settings/members`, `/settings/roles`, `/settings/billing`, `/settings/payout`, `/settings/security` | OWN ADM | Org profile; members + invitations; role matrix; tier & price (Stranding Scan $0 30-day · Team $1,500/mo ≤$750k/yr SUM · Business $3,500/mo ≤$5M/yr, 12 bps above · Enterprise $8,500/mo floor, 8 bps, min $150k/yr), design-partner flag (max six, 12 months Business free), invoices (TRY for TR customers, USD ref); payout instruments + trusted list + pending 24h holds; credential rotation reminders, sessions | Invite, Change role, Request payout change (four-eyes) | — | 07 §pricing, 08 §6 |

**Market — seller side**

| Route | Roles | Shows | Actions | States | § |
|---|---|---|---|---|---|
| `/market/listings` | OWN ADM FIN (T2) | My listings table: state chip (enum code + gloss), instrument, units/unit, expires_on, `transfer_by`, corridor_status, consent_status, attestation strength, price_mode, days in state; the 20 §11 funnel for this org | New listing | E0 (T2): "No listing"; E0 (below T2): "Listing requires KYB tier T2" → onboarding | 20 §2–3 |
| `/market/listings/new` | OWN ADM (T2) | **Wizard**: (1) pick a verified commitment with ≥120 days remaining; (2) slice: unit (native: PTU-months, GSU-months, TPM×window, GPU-hours, prepaid USD), units ≤ attested − listed − delivered, min_lot/divisible from instrument rules, constraints inherited (model lock, region, data class, workload restrictions), economic_structure; (3) **source-of-inventory declaration** (08 §2.3; "acquired from a credit broker" ⇒ auto-reject; promotional/trial/startup/grant ⇒ refused R2); (4) **attestation re-poll (mock)** → strong/weak; (5) **corridor preview** in settlement currency with USD ref: ceiling, floor, seller fee (10%/8% on face = units × committed), net recovery to seller, effective all-in to buyer, reference basis (`list_rate_equivalent`, rate_basis='list', dated, `derived` widens); (6) **stolen-inventory screen** against `screen_basis` (list_rate_equivalent until an unflagged series exists, then the index) with bands green ≥0.65I / amber 0.45–0.65I held / red <0.45I or below own attested rate; (7) **consent precheck**: authority known? class refused? `transfer_by` = expiry − consent cycle; (8) review & sign slice schedule (mock) | Submit → state `intake`→…→`listed` or `rejected` | REF: **empty corridor** shows `floor − ceiling` gap per unit and the three things that could move it; **future-dated delivery** field does not exist and a "delivery start" question refuses with the 20 §10 tripwire text; red band ⇒ rejected with reason code, 3-in-30d / 5 counters shown; amber ⇒ `held` with 4h SLA | 20 §2, §5, §7; 08 §2.3–2.4; 19 R2 |
| `/market/listings/[id]` | seller org, DESK, COMP | **Lifecycle timeline** intake → attested → kyb_cleared → consent_precheck → listed → matched → consent_requested → consented → executed → settled → printed, with timestamps, owner, clocks (`days_to_consent` running, 28-day payout clock from `consented`, execution ≤10 business days, print ≤2 business days); **exits panel** showing only exits legal from the current state (the 20 §3 table); corridor at match; consent status; match (buyer anonymised until consented); evidence pack link when printed | Withdraw (free from `listed`; from `matched` shows "you pay the buyer's documented costs [EST flat fee]"); no action after `executed` | Exit buttons hidden/disabled per guard matrix; REF text from trigger | 20 §3, D12 |
| `/market/quotes` | seller (T2) | RFQs matching my attested slices (Mode 2 instruments only); my sealed quotes with 48h validity countdown; result after deadline (accepted / not filled → "retained at rank venue_quote") | Quote (signed price per unit, may be negative) | E0: "No RFQ on your instruments" | 20 §4 Mode 2, PRD §4.5 |

**Market — buyer side**

| Route | Roles | Shows | Actions | States | § |
|---|---|---|---|---|---|
| `/market/browse` | buyer-eligible orgs (T1 + provider account + payment verified) | **Mode 3 only** listings: instrument, constraints, units, remaining term, effective all-in $/unit (transfer + provider billing + buyer fee 2%), corridor; `provider_billing_to_buyer` shown only under NDA gate; seller shown as KYB tier + attestation label, never name | Bid / lift (signed) | E0: "No instrument is in posted mode" with the trigger stated (≥20 sellers, ≥50 RFQs/week, dispersion <5%) | 20 §4 Mode 3, §2 |
| `/market/rfq` and `/market/rfq/new` | buyer | RFQ board: my requests with deadline, quote count (never quote values before deadline), status | New RFQ: instrument, units, region, data class, window, `transfer_by`, min throughput; validated against instrument rules; fan-out preview count | REF: instrument not in `rfq` mode → "desk-brokered; open a request to the desk" | 20 §4 Mode 2, PRD §4.5 |
| `/market/rfq/[id]` | buyer | Sealed until deadline (rows show "sealed · n = k"), then quotes revealed with effective all-in; accept places a hold, declines logged; automatic match on accept | Accept (with hold), Decline | Full RFQ audit trail panel | PRD §4.5 |
| `/market/matches` | buyer & seller | Matched slices in `matched`…`printed`; **consent status** page per match: authority named, letter sent date, `days_to_consent`; on `consented`: funds collected notice (mock Stripe), 28-day clock; on `executed`: three-operations confirmation displayed; on `settled`: payout date, T&E fee invoice link (separate, in TRY if Turkish) | Fund (mock, on entry to consented), View evidence pack | Exit outcomes shown with money consequence (refund in full, no fee) | 20 §3, §6 |
| `/market/settlements`, `/market/invoices` | FIN | Ledger view for this org: settlements (buyer→seller via Stripe adapter), fee invoices (never netted), currency + USD ref, reversing entries; reconciliation status | Download | — | PRD §4.4, 20 §6 |
| `/market/evidence/[packId]` | parties, IDX | Evidence pack read view: both slice schedules, consent instrument, execution confirmation, settled price, currency & FX ref, corridor at match & basis, hours_to_close, UBO-overlap result, broker-not-principal attestation | Download JSON/PDF | — | 20 §9 |

### 1.4 Desk — `/[locale]/desk/…` · DESK (COMP read; REG_RO read)

| Route | Shows | Actions | States | § |
|---|---|---|---|---|
| `/desk` | **Weekly review**: (a) roadmap five: emails sent · calls held · tenants connected · reports delivered · days to CFTC filing; (b) market five: listings attested · matched · consented · executed · printed; (c) provider five: consent requests sent · consents received · median days-to-consent · closed slices · providers with a closed slice; beneath (monthly): fill rate, time-to-fill, buy/sell ratio, corridor position, quote dispersion, prints per series per window, hours_to_close & cost_to_onboard trend, members-vs-volume | Edit manual rows (emails/calls) | — | 14 §1, 20 §11, 19 §9, 06-v2 §7 |
| `/desk/sellers`, `/desk/buyers` | The two lists: sellers = commitments with expected_stranded and named expiry (from Register) + inbound; buyers = orgs with on-demand spend on the same instrument; qualification columns (≥120 days remaining; desk hand-off ≥$150k projected stranding) | Add note, Open engagement, Introduce (Mode 1 match) | — | 14 W1 item 7, 09 (a) 7 |
| `/desk/engagements` (kanban) + `/desk/engagements/[id]` | Pipeline `identified → qualified → baseline_frozen → engaged → provider_submitted → provider_approved → realised → closed_lost`; detail: **frozen baseline** (report_run id, baseline_stranded, countersigned by/at — immutable), fee_rate 0.05–0.25 default 0.15, floor/cap, **playbook** in runbook (c) order: internal reallocation (2–4 wks) → Azure exchange (check `exchange_policy_cliff` 2027-02-01 & `final_exchange_used`; impractical inside 90 days; refund to original instrument; $50k rolling-12-month reservations-wide cap) → OpenAI GC re-pointing → Vertex GSU scope → renegotiation → consented reassignment (→ market listing); **recovery events** (kind, amount+currency, `evidence_uri` required, occurred_on); **fee calculator** recovered = clamp(baseline − realised, 0, baseline), fee = clamp(rate × recovered, floor, cap); independent recompute button; invoice (mock Stripe Invoicing; TRY if Turkish customer) | Move stage; Freeze baseline (requires report_run + countersignature mock); Add recovery event; Recompute; Issue invoice | REF: `engaged` without countersigned baseline refused (CHECK); recovery event with empty evidence refused; recompute discrepancy >1% blocks invoice; all Register alerts on that commitment shown as suppressed | PRD §3, 09 (c) |
| `/desk/listings` (board) | Listing pipeline across all orgs by state; SLA clocks (attested ≤5 bd, kyb ≤5 bd, precheck same day, execution ≤10 bd, print ≤2 bd); amber-held items link to compliance | Advance (attest, precheck), Reject with reason | — | 20 §3 |
| `/desk/matching` | Workspace for Mode 1: a listing on the left, candidate buyers on the right (same instrument, on-demand spend, KYB'd, **UBO-overlap check result**); corridor shown to both sides; **never** either side's reservation value, no "recommended price" field; agreed price entry (signed) → `matched`; if UBO overlap ⇒ `is_print=false` and routed as intra-group (Desk 15%) | Match at price | REF: price outside corridor; overlap warning | 20 §4 Mode 1, §8 A6 |
| `/desk/consents` + `/[id]` | Consent requests: letter template (names both parties, slice, term, "T&E is broker and not principal"), slice schedule attachment, named authority from register, channel established independently of the seller, `days_to_consent` running; outcomes consented / refused (written) / expired | Send (to outbox), Record response | REF: authority not on register ⇒ "treated as verbal comfort, i.e. nothing" | 19 §3 A, 20 §7 |
| `/desk/executions` | Execution confirmation entry: three operations checklist (provisioned to buyer tenant · billing re-attributed · seller obligation netted) with provider doc ref; window clock; `failed_execution` path → refund, no fee, logged against provider | Record confirmation (or provider does it in portal) | — | 19 §2, 20 §3 |
| `/desk/authorities` | Consent-authority register per provider/instrument: person, role, channel, verified-independently flag, standing carve-out ref | Add / verify | — | 19 §5, 20 §7 |
| `/desk/providers` + `/[provider]` | Provider CRM: `integration_depth` {consented, partner, native}, phase exit evidence (A→B: 3 closed slices with 2 providers; B→C: provider cited our data AND one standing carve-out), offer-ladder rungs 1–5 offered/declined with ceilings, never-list, contacts (relationship_strength 1–5), standing carve-outs, days_to_consent median | Log rung, Add carve-out | — | 19 §3–5 |
| `/desk/instruments` | Instrument-region rules: `price_mode` {desk,rfq,posted} (reversible, with trigger facts: RFQ ≥10 attested listings AND ≥5 KYB'd buyers; posted ≥20 sellers / ≥50 RFQs per week / dispersion <5%), `market_form` {assignment, standardised} (standardised disabled, "chosen with counsel"), min_lot, divisible, consent cycle metric, class refused in writing flag, fee schedule rows (Mode 1 seller 10% buyer 0; Mode 2 seller 8%; Mode 3 seller 8% + buyer 2% only with buyer-facing guarantee; provider share ≤50% of seller fee in Phase C; first three prints waivable, logged) | Change mode (four-eyes not required; audited) | — | 20 Terminology, §4, §6 |
| `/desk/reference/price-points`, `/desk/reference/fx` | Bitemporal rate card (~40 price points), EXCLUDE-overlap enforced; FX rates (base, quote, rate, rate_date, source=mock) | Add price point (new version, effective_from), Add FX day | REF: overlapping window insert fails | PRD §2.3.3, §6 |

### 1.5 Compliance — `/[locale]/compliance/…` · COMP (REG_RO read)

| Route | Shows | Actions | § |
|---|---|---|---|
| `/compliance/waitlist` | Signups pending; domain proof; sanctions screen result | Approve → T0 Reader; Decline with reason | 08 §2.1 |
| `/compliance/kyb` + `/[orgId]` | Queue by tier T0–T3; mock vendor results (registry, UBOs with sanctions/PEP each, adverse media); manual decision; 15-business-day SLA; incorporation age risk input; caps (90-day new-seller cap, 25% collateral note for weak attestation instruments) | Approve tier / Defer with conditions / Reject (reasons to audit chain) | 08 §2.1, 09 (d) |
| `/compliance/sanctions` | Nightly delta screen log (mock): run time, names screened, hits, fuzzy near-misses, disposition log (the log is what an examiner reads) | Disposition (false positive / escalate); settlement freeze on hit | 08 §5 |
| `/compliance/provenance` | Source-of-inventory declarations per listing; "any yes routes to manual review" queue; credit-broker auto-rejects | Review | 08 §2.3 |
| `/compliance/holds` | **Amber price-floor holds**: listing, P/I ratio, band, distress attestation (expiry inside window, attestation re-polled live), collateral 10%→25%, 4-business-hour SLA countdown, seller's 20% trailing-90-day amber cap usage | Release (labelled *distressed*) / Reject | 08 §2.4 |
| `/compliance/tm` | TM1–TM10 alert list with definitions, owner, 2-business-day triage SLA, FP tuning log; TM7 auto-links Red rejections | Triage, Open case | 08 §5 |
| `/compliance/ladder` + `/appeals` | Sanction ladder per member (observation → warning → provisional → deranked → suspended → delisted → clawback), public flag, authority, reversal windows; appeals (10 business days, evidence under NDA, decision 10 business days, published) | Apply step (suspend = COMP alone; lift = **four-eyes**), Record appeal | 08 §3.4–3.5 |
| `/compliance/concentration` | Buyer concentration per instrument (cap 20% of quarterly transferred units [EST]); TM5 one buyer >70% of a seller's 30-day volume; card buyers $25k/month until 90 clean days | — | 20 §8 A4–A5 |
| `/compliance/payouts` | Payout-instrument change requests, 24h first-settlement holds, trusted lists; **four-eyes** approval (two named individuals) | Approve as first/second signer | 08 §6 |
| `/compliance/halts` | Circuit-breaker register (only CB4–CB8 relevant pre-venue: provider C&D, processor notice, credential compromise, counsel perimeter breach) — halt by any officer; restore takes two, never the affected-revenue officer | Halt / Restore (second signer) | 08 §11 |

### 1.6 Index administration — `/[locale]/index/…` · IDX, IDX_OV (separate layout, ACL, REG_RO read)

| Route | Shows | Actions | § |
|---|---|---|---|
| `/index/intake` | Evidence packs received (from `printed` transitions), completeness checklist (20 §9 fields), UBO-overlap result, broker-not-principal attestation, `desk_principal=false` enforced | Accept → `market_reference` row (basis `desk_brokered` with `consent_instrument_ref` + `countersignature_ref`, or `venue_print` in Mode 3) / Reject | 04 §8.2, 20 §9 |
| `/index/reference` | `market_reference` table with basis, n_inputs, tenor, methodology_version; `observed_bilateral` rows from intakes; outlier holds (cleared price outside ±30% [EST] of last unflagged print — still settles) | Hold / Release | PRD §2.6, 20 §5 |
| `/index/series` + `/[seriesId]` | Series definitions `TE.<G>.<R>.<D>.<W>` (launch family nine points) and assignment series keyed (instrument, region, data class, tenor bucket); **threshold check** per window: ≥5 tx · ≥3 unrelated pairs · no pair >40% · no contributor >30%; flagged/unflagged; consecutive flagged days (3 ⇒ suspend; 20 bd ⇒ de-list) | Compute window, Publish (flagged/unflagged), Suspend | 04 §8.1, §8.3 |
| `/index/publications/[seriesId]/[date]` | Value with unit, sample count ("Based on 7 transactions from 4 counterparties"), rank composition %, contributor count, methodology_version, **Pricing / Mix / Composition** attribution, timestamp UTC; **revision** control: once, within 48h, data error only, reason published, never after settlement | Revise (within 48h) | 04 §8.5, PRD §5 |
| `/index/methodology` | Versioned signed methodology records (dTok weights, R_out 5.0/5.0/4.0/3.0, ρ = 4.0, thresholds, caps); change proposals → oversight queue; 60-day consultation flag for material changes; nightly trailing-30-day recompute divergence alerts | Propose version | PRD §5, §2.3.2 |
| `/index/oversight` | Committee roster (independence flags; ≥1 with no venue-volume interest), review queue (expert-judgment inputs, exclusions, methodology changes), decisions **minuted** incl. documented rejections | Decide (IDX_OV only) | 04 §8.4.1 GOV2 |
| `/index/contributors` | T3 contributor code attestations (annual + quarterly), named accountable submitter, position disclosures | Record attestation | 04 §8.4 |
| `/index/coi` | Conflict-of-interest register; employee-trading prohibition records (signed on joining, reaffirmed annually); annual information-barrier test log | Add record | GOV3–GOV4 |
| `/index/cessation` | Cessation & transition policy (P13) versions; per-series fallback | Publish | 04 §8.4 |
| `/index/api-docs` | Docs for `GET /api/v1/index/{series_id}/{date}`, `/history`, `/api/v1/index/restatements`; free current-day headline, licensed history (licence tiers listed: terminal $1,400/mo/seat, feed $45k/yr, redistribution $180k/yr, settlement licence $420k/yr + $0.035/contract — shown as "later") | — | PRD §5 |
| `/[locale]/series/[seriesId]` (public) | Current-day headline only: value, unit, n, contributors, rank mix, methodology_version, UTC stamp, **"assessment"** label when below threshold; never a single print, never party names | — | 04 §8.3, 20 §9 |

**19 Sep 2026 — density on these two pages, decided.** `<Figure>` now defaults to
`density="quiet"`: the value, its unit and an optional delta, with provenance in a popover
on hover, focus or tap (CLAUDE.md rule 1, ADR-0005). **The two rows above are the explicit
exception. The headline figure on `/index/publications/[seriesId]/[date]`
(`where="index/publication:value"`) and on the public `/[locale]/series/[seriesId]`
(`where="public/series:value"`) must be rendered `density="full"`.** Both rows require a
VISIBLE sample count, UTC stamp and methodology version, and a fact behind a hover is not
visible. A published benchmark point's provenance is the product of those two pages, not a
follow-up question about it: n, the pairs, the quality, the source kind, the completeness,
the stamp and the methodology version are the reason a reader is on the page at all.

Both pages already print `methodologyVersion` and a `<Stamp>` in the rule beside the
section title, so the requirement is met today by page chrome. `density="full"` moves it
inside the figure contract, where a later redesign of a header cannot quietly drop it.
Everything else on those pages — the composition stat strip, the reference tables — stays
quiet, and `pnpm lint:density` holds them to it: one `density="full"` figure per page under
`app/`, only `app/r/` (the report) exempt. This is a named exception, not a licence.

### 1.7 Provider portal — `/[locale]/provider/[providerSlug]/…` · PROV_AUTH, PROV_OPS

| Route | Shows | Actions | § |
|---|---|---|---|
| `/provider/[p]/inbox` + `/[requestId]` | Consent requests: letter, slice schedule, both parties (KYB tier labels), broker-not-principal statement; days since sent | **Consent** (mock sign; only PROV_AUTH on the register) / **Refuse in writing** (reason) | 19 §3 A, 20 §3 |
| `/provider/[p]/executions/[sliceId]` | Three-operations checklist (provision to buyer tenant ID · re-attribute billing · net seller obligation) with doc refs; window countdown ≤10 business days | Confirm execution (PROV_OPS) / Report failure | 19 §2 |
| `/provider/[p]/carve-outs` | Standing carve-outs: class, cap per quarter, evidence-pack-as-consent-record flag | Propose / Sign | 19 §6 pilot 3 |
| `/provider/[p]/briefing` | **Anonymised stranding curve** for this provider's instrument — rendered only when ≥5 contributing tenants and no tenant >30% weight; by expiry month; rung 1 of the offer ladder | Download PDF | 19 §4 rung 1, PRD §6 |

### 1.8 Admin — `/[locale]/admin/…` · PADM (REG_RO read where marked)

| Route | Shows | Actions | § |
|---|---|---|---|
| `/admin/tenants`, `/admin/orgs/[id]`, `/admin/users` | Orgs, tiers, members, roles (barrier CHECK visible) | Act as (audited impersonation), Suspend | PRD §2.9 |
| `/admin/flags` | Feature flags (`mfa`, `market_mode_3`, `csv_only`, `demo_clock`) | Toggle | — |
| `/admin/mocks` | Adapter control panel: provider connectors (fixture selection, probe scope result), secret store, KYB vendor outcomes, sanctions hits, e-signature, Stripe Connect (collect / payout / refund / 28-day clock), Stripe Invoicing, FX, email **outbox** viewer | Set next outcome, Fire webhook | decisions |
| `/admin/clock` | Dev-only clock: current app time (UTC + tenant-local), jump by days/business days; shows what jobs will fire (digest Monday 08:00, nightly sanctions, nightly recompute, 24h holds, 48h RFQ expiry, 28-day payout CHECK) | Advance, Run jobs now | — |
| `/admin/audit` | Global audit_event viewer, chain verification per tenant, barrier-crossing attempts | Verify | PRD §2.9 |
| `/admin/regulator` | REG_RO landing: read-only cross-area views, export | — | 08 §6 |

### 1.9 Outside `[locale]`

- **`/r/[id]?t=<token>`** — server-rendered **ten-block report** (16 §8 blocks 0–9), `noindex`, token hashed, 14-day expiry, revocable; language fixed on the `report_run` row (`report_lang`) at generation so a forwarded link renders identically; numbers en-US. Buttons: PDF (`@react-pdf/renderer` from the same data), CSV, JSON (machine surfaces: full precision, unit in its own column/field). Renderer refuses a dollar headline when `recon_delta_pct` NULL or >0.5% (prints the delta); spread dollar total greyed in block 9 beside the literal `reference_basis_mix`; block 7 marked "DRAFT, UNREVIEWED"; block 8 never omitted.
- **`/api/v1/index/{series_id}/{date}`, `/history`, `/api/v1/index/restatements`** — Next route handlers (JSON only, versioned, every response carries `methodology_version`).

---

## 2. Navigation model and EN/TR

**Shell:** top bar = wordmark (text, Newsreader) · **area switcher** (only areas the session's roles allow: Register · Market · Desk · Compliance · Index · Provider · Admin) · **org switcher** (Better Auth active organization; customer orgs only; switching sets `app.tenant_id`) · locale toggle · theme toggle · ⌘K. Left **sidebar per area** with the routes above as flat groups; section headings uppercase IBM Plex Mono 12–13px `.13em`. Breadcrumb in mono. No hero, no illustration, no gradient, radius 2px, no shadows.

**Role gating:** layout-level `requireRoles()` per route group; the Index group has its own root layout (`app/[locale]/index/layout.tsx`) that also refuses sessions holding any DESK/COMP/PADM role (GOV3) and logs the attempt. Customer routes additionally gate on KYB tier (T2 for listing, buyer-eligibility for browse/RFQ) and render the E0 with the onboarding step rather than a 403.

**Clock:** a `clock` service (`getNow()` from the request context; dev clock overrides via `admin/clock`) — `new Date()`/`Date.now()` banned in `app/` and `components/` by ESLint, as on the website.

**i18n (next-intl):**
- `messages/{en,tr}/{common,auth,onboarding,register,market,desk,compliance,index,provider,admin,report,alerts,refusals}.json`; refusal and alert copy live in their own namespaces so the copy gate can run per namespace and the TR file is diffed against EN key-for-key (CI fails on missing keys).
- **Never translated:** enum codes (`consented`, `desk_brokered`, `price_mode` values, `integration_depth` values, `market_form` values, `data_quality` values, alert type names), series tickers `TE.G2.USE.D2.M`, units (`$/M dTok`, `dTPM`, `PTU-mo`), ISO currency codes, model slugs, methodology versions, provider names, table column keys in CSV/JSON. Enum codes render as a mono chip with a translated gloss beside them (e.g. `consented · onaylandı`).
- **Numbers and dates always en-US** via fmt-v0 in both locales: `2,190.50`, `26 Aug 2026 14:00 UTC`, U+2212 minus. TR UI does not localise digits or month abbreviations; the golden test runs under `LC_ALL=tr_TR.UTF-8`.
- Currency: amounts render in their own currency (`TRY 1,250,000.00`) with USD reference beside when required (TR↔TR listings, T&E invoices to Turkish customers); `usd_ref` never the basis of an obligation.

---

## 3. The 20-minute demo path and the seed it needs

### 3.1 Seed data (all synthetic, committed as the regression fixture; clock starts at **2026-09-14 09:00 UTC**)

**Orgs**
- `northwind` **Northwind Systems Inc.** (US, USD, ifrs16→asc842 column) — the doc 16 week-8 reference tenant, T2 Seller; 12 months history 2025-09-01→2026-09-13; users `deniz@northwind.example` (FinOps, ADM), `ayse@northwind.example` (CFO, FIN).
- `anadolu` **Anadolu Holding A.Ş.** (TR) with subsidiaries `anadolu-enerji` **Anadolu Enerji A.Ş.** (T2) and `anadolu-perakende` **Anadolu Perakende A.Ş.** (T1 buyer) — the intra-group pilot (19 §6 pilot 1); shared UBO so any match between them is `is_print=false`; 9 months history each.
- `bosphorus` **Bosphorus Yazılım A.Ş.** (TR, T1 buyer with an Azure tenant ID, on-demand GPT-4.1 spend) — TR↔TR counterparty (TRY book).
- `lakeshore` **Lakeshore Analytics Ltd** (UK, T1 buyer, OpenAI org) — cross-border buyer for the live print (USD).
- Four more T2 seller orgs + four buyer orgs (`seller-01..04`, `buyer-01..04`, mixed US/DE/NL) used only as historical print counterparties (distinct pairs).
- Provider orgs: `azure`, `openai`, `anthropic`, `aws`, `gcp`, `nebius` (neocloud) with one PROV_AUTH and one PROV_OPS user each; consent-authority register entries for azure (PTU), openai (GC), nebius (take-or-pay); anthropic and aws marked "class refused / data briefing only".
- Platform users: `desk@te.example` (DESK), `compliance@te.example` (COMP), `idx@te.example` (IDX), `oversight@te.example` (IDX_OV, independent), `admin@te.example` (PADM), `regulator@te.example` (REG_RO).

**Instruments / rules:** Azure PTU (price_mode `desk`, integration_depth `consented`, min_lot 1 PTU-month, divisible false); OpenAI GC (`rfq`, `consented`); Nebius take-or-pay GPU-hours (`desk`, `consented`); Vertex GSU (`desk`); Bedrock PT (class refused — listing refused); Anthropic PT (`desk`, refused). All `market_form=assignment`.

**Price points:** ~40 list rows across five providers (OpenAI, Anthropic, Google Vertex, AWS Bedrock, Azure Foundry) per doc 16 day 2, covering the eleven billing classes where they exist, plus a future-dated Sonnet-family move (**1 Sep 2026** $2/$10 → $3/$15) to drive `price_change_detected`; tenant-scoped `committed` rows per commitment (→ `observed_bilateral` market_reference).

**FX:** USD/TRY daily rows for the window (mock source), used for USD ref only.

**Commitments (three per tenant, à la doc 16 §8 mock for Northwind):** Anthropic enterprise minimum $2,400,000 ends 2027-03-31 forfeit (lock date passed 2026-08-02); Azure PTU reservation $780,000 ends 2027-06-30 forfeit, `exchange_policy_cliff` 2027-02-01, `final_exchange_used=false` (lock 2026-09-09 passed); OpenAI prepaid credits $300,000 ends 2027-05-31 (still saveable, lock 2027-05-04). Synthetic daily usage with weekly seasonality, one launch spike, six missing Azure days (2026-06-11→06-16), reconciliation delta +0.21% for the closed month. Anadolu Enerji: Azure PTU (TRY-denominated, over-committed), Vertex GSU, OpenAI; Anadolu Perakende: on-demand Azure only + one small GC. One commitment per tenant left `unverified` to show the refusal; one with `rollover='unknown'`.

**Listings in every state** (seller → state): `seller-01` intake · `seller-02` attested · Anadolu Enerji kyb_cleared · `seller-03` consent_precheck · `seller-04` listed (OpenAI GC, Mode 2 RFQ open with 2 sealed quotes, deadline in 30h) · Anadolu Enerji → Bosphorus **matched in TRY** (TR↔TR book, corridor shown TRY + USD ref) · `seller-01` consent_requested (Nebius, day 6 of days_to_consent) · `seller-02` consented (funds collected 3 days ago, 28-day clock visible) · `seller-03` executed · Northwind→`buyer-02` settled (yesterday) · plus exits: one `rejected` (red band, screen_basis stored), one `withdrawn` from matched, one `expired`, one `refused` (Anthropic), one `failed_execution`→refunded, one **amber hold** pending in compliance (2h left of 4h SLA). One Desk engagement on Northwind's Azure PTU at `baseline_frozen` (so its Register alerts show as suppressed) and one intra-group reallocation `realised` on Anadolu (Desk 15%, not a print).

**Prints and series:**
- **Series A** (Azure PTU · GPT-4.1 · West Europe · D2 · tenor 6–12 mo): **5 printed** slices from 5 distinct seller/buyer pairs, face values $180k–$240k (no contributor >30%, no pair >40%) → publishes **unflagged** today; three consecutive publication days seeded (with Pricing/Mix/Composition attribution).
- **Series B** (OpenAI GC · TPM window · US-East · D2 · 6–12 mo): **4 printed** slices from 4 distinct pairs (none involving Northwind or Lakeshore) → flagged (reason `n<5`), two consecutive flagged days already (a third suspends).
- Northwind's `settled` slice above is a **closed print** already accepted into market_reference at rank `desk_brokered` (feeds series A's 5).
- One outlier hold pending on series A (price −34% vs last unflagged).

**Alerts:** at least one of each of the eight types across tenants, plus the Azure 1 Feb 2027 cliff alert on Northwind and Anadolu Enerji; a weekly digest for the last Monday.

### 3.2 The walkthrough (founder narrates; zero dead ends; every click lands on seeded state)

Each actor below is a real seat: the founder signs out and signs in as the next one through `/login` (25 Sep 2026: there is no in-app seat switch).

| Min | Actor / page | What happens |
|---|---|---|
| 0–3 | **Seller** `deniz@northwind` → `/o/northwind/overview` → `/register/timeline` | The CFO number ($517,000, band $347,000–$698,000, lock dates) with quality + completeness chips; expiry wall with the 1 Feb 2027 cliff line; open `/register/reports/[latest]` → signed `/r/[id]?t=` renders the ten blocks; click PDF. Show `/register/sources/new` refusing a pasted `sk-…` key. |
| 3–6 | Seller → `/market/listings/new` on the **OpenAI prepaid $300,000** commitment (the saveable one; 259 days remaining ≥120) | Wizard: slice 60,000 prepaid USD units; declaration (no promo); attestation re-poll (mock) strong→weak note for GC-type; **corridor preview** (prepaid: ceiling = list-equivalent, floor = 10% fee, net recovery to seller, effective all-in to buyer); price screen green; consent precheck → authority `openai/GC commercial owner` known → `listed`. Then attempt a second listing with a "delivery from 2027-01-01" ask → **refused** (forward tripwire) to show the invariant. |
| 6–9 | **Desk** `desk@te` → `/desk/matching` | Pick Northwind listing; candidates: Lakeshore (on-demand OpenAI, KYB'd, UBO overlap none) and Anadolu Perakende (overlap check n/a, different group); match Lakeshore at a price inside the corridor → `matched`; `/desk/consents/new` → letter generated, sent to outbox → `consent_requested`, `days_to_consent` starts. Show `/desk` Weekly review ticking (matched +1, consent requests +1). |
| 9–11 | **Buyer** `fin@lakeshore` → `/o/lakeshore/market/matches/[id]` | Consent status page; nothing to pay yet. Show `/market/rfq/[seller-04 request]` sealed quotes ("sealed · n = 2 · 30h"). |
| 11–13 | **Provider** `auth@openai` → `/provider/openai/inbox/[req]` | Consent (mock sign) → `consented`; buyer funds collected (mock Stripe event in outbox); 28-day clock starts; `days_to_consent` = 0 (clock not moved) — then **admin clock** `/admin/clock` +4 business days → `ops@openai` → executions → three-operations checklist confirm → `executed`. |
| 13–15 | Admin clock +1 day → Stripe adapter payout → `settled`; **buyer** sees settlement in USD; **seller** sees T&E fee invoice separately (USD, 10% of face, "waiver logged" if within first three prints — it is not, series A already has five). Open `/market/evidence/[pack]`. |
| 15–17 | **Compliance** `compliance@te` → `/compliance/holds` | Release the amber hold as *distressed* within its SLA; `/compliance/payouts` approve a payout change as second signer (four-eyes); `/compliance/kyb` approve Anadolu Enerji T2 (unlocks its listing to `consent_precheck`); `/compliance/waitlist` approve one pending signup → T0. |
| 17–20 | **Index admin** `idx@te` → `/index/intake` | Accept Northwind→Lakeshore pack → `market_reference` row `desk_brokered` with both refs; `/index/series/[B]` threshold check turns **5 tx · 5 pairs · max pair 20% · max contributor ≤30%** → publish **unflagged**; open public `/series/[B]` showing "Based on 5 transactions from 5 counterparties · methodology ref-v0 · 14 Sep 2026 09:00 UTC". Finish on `oversight@te` → `/index/oversight` minuted decision queue, then `regulator@te` read-only landing. |

Fallbacks are built into seed so the demo never dead-ends: every state has one seeded instance to jump to if a step is skipped; the mock adapters default to "success" and the outbox is viewable at `/admin/mocks`.

---

## 4. Component needs and sourcing

**shadcn primitives only (never sections):** table, input, select, textarea, checkbox, radio-group, switch, button, dialog, sheet, tooltip, tabs, toggle-group, scroll-area, separator, badge (restyled as mono chip), command (⌘K), dropdown-menu, popover, form (react-hook-form + zod), skeleton, breadcrumb, alert (for REF/ERR). **21st.dev:** only table, command palette, code block / copy-to-clipboard patterns, citation pattern — each through the de-branding gate (tokens only, 2px radius, no shadow/blur, three faces, every number in `<Figure>`, motion stripped to hover/focus). Do not install a 21st theme.

| Page kind | Component | Build notes |
|---|---|---|
| Lists (sources, commitments, listings, queues, market_reference) | `<DataTable>` on TanStack Table + shadcn table | Server-paginated; column defs carry `unit` and `decimals` (precision is a column property); numeric cells use `<FigureCell>`; caption carries `observedAt` stamp + quality legend; zero row borders, inset hover, tabular-nums; CSV export uses fmt-v0 machine form |
| Expiry timeline, lifecycle timeline, deal pipeline history | `<Timeline>` (pure SVG, SSR) | Date axis, bands 30/60/90/180/365, marker lines (cliff, lock dates, T−n), no animation; lifecycle variant is horizontal state rail with the exits table rendered as a legend |
| Report charts, consumption chart, corridor bar, stacked expiry wall, stranding band | `lib/charts/*` pure functions → path data; rendered by `<svg>` on web and `@react-pdf/renderer` `<Svg>` in PDF | One source of geometry for both surfaces; colours by token; amber only on transacted series |
| Listing wizard, onboarding, connect flow, KYB | `<Stepper>` (custom, URL-addressable steps, server-validated per step) | Each step is a Server Action; REF states render inline with the reason code |
| Engagement pipeline, listing board | `<Kanban>` (dnd-kit; also keyboard-move buttons) | Stage change goes through the transition-guard action; illegal drops refused with the guard message |
| Corridor preview | `<Corridor>` | Signed number line: floor, ceiling, fee band, gap when empty; shows settlement currency + USD ref; never a "recommended" tick |
| Threshold check | `<ThresholdCard>` | Five checks as pass/fail rows with counts (n tx, pairs, max pair %, max contributor %) |
| Global | `<CommandPalette>` (shadcn command) | Jump to org/listing/commitment by id; role-filtered |
| Copy | `<StateChip code gloss>` | mono code + translated gloss; never a bare translated word for an enum |

**19 Sep 2026 — two notes on the rows above** (CLAUDE.md rules 1 and 10, ADR-0005).

*`<DataTable>` caption.* Still true, and now the precedent. The caption still carries the
`observedAt` stamp and the quality legend once per table instead of once per cell, and
`<FigureCell>` still carries the whole provenance chip in its `title`. The table was always
the surface that refused to repeat eleven facts under every number; what changed is that
the standalone `<Figure>` finally adopted the same discipline.

*`<StateChip code gloss>`.* Still never a bare translated word for an enum — the ORDER
inverted, not the rule. The visible text is now the gloss; the code travels in `title` and
in a new `data-code` attribute, and `density="full"` prints `code · gloss` for the report
and the PDF. Every CSV row, JSON payload, API response and audit row carries the code,
untranslated, exactly as before — none of them ever read this component — and anything
structural (a test, an export) should read `data-code` rather than scrape the visible
string, which is what it should have been doing all along. Why: a reader scanning a queue
of thirty rows was reading thirty snake_case identifiers and finding the words afterwards,
in a lighter colour at the same size — the product's own vocabulary competing with its
explanation of that vocabulary.

**`<Figure>` for the app (extends website `components/figure.tsx` + `lib/observation.ts`):**

```ts
type AppObservation = {
  value: string | null | 'unmeasurable'      // decimal string from NUMERIC(20,6); never a JS float
  valueHigh?: string | null                  // ranges (p10–p90, corridor)
  currency?: 'USD' | 'TRY'                    // when unit is money
  usdRef?: string                             // shown beside non-USD money where 03 §4 / 20 §7 require
  unit: '$/M dTok' | 'USD' | 'TRY' | '$/PTU-mo' | '$/GSU-mo' | '$/GPU-hr' | 'dTPM' | '%' | '×' | 'days' | 'count' | 'per_unit'
  decimals: number                            // column precision, never inferred
  observedAt: string                          // ISO Z; from the clock service or the stored row, never Date.now()
  sourceKind: 'posted' | 'transacted' | 'quote' | 'derived' | 'estimate' | 'assessment'   // only 'transacted' is amber
  quality: 'measured' | 'derived' | 'estimated' | 'unmeasurable'   // PRD §2.4, travels with the figure
  completeness?: number                       // 0–1
  n?: number; nLabel?: string; pairs?: number // published prices must carry n (rule 5)
  methodologyVersion?: string                 // 'strand-v0.1' | 'spread-v0.1' | 'dtok-v0' | 'ref-v0'
  method: `#${string}`                        // anchor into /[locale]/method
  provenanceTag?: 'HARD' | 'MED' | 'SOFT' | 'EST' | 'UNVERIFIED'  // corpus-sourced figures only
  reviewed?: boolean                          // lease verdicts: false ⇒ "DRAFT" chip
  suppressed?: { reason: string; show?: string }   // renders the reason (and e.g. the recon delta) instead of the value
  signed?: boolean                            // corridor/transfer prices: U+2212, never parentheses
}
// <Figure o size="display"|"inline" where="route:slot" />   — throws at render if a published price lacks n,
// if observedAt is not Z, or if sourceKind==='transacted' && !n.
// <FigureCell o column={{unit,decimals}} />                   — table variant; unit+precision from the column header,
// quality as a glyph with tooltip, stamp in the table caption.
```

**19 Sep 2026 — the type above is unchanged; one prop was added to the component.** Not
one field of `AppObservation` was added, removed, widened or made optional, and all three
throw conditions still hold exactly as written: `<Figure>` throws at render if a published
price lacks `n`, if `observedAt` is not ISO-Z, or if `sourceKind==='transacted' && !n` —
and `assertObservation` still refuses a missing quality, a missing source kind or a method
anchor that is not `#…`. `methodHref` is still required and still has no default. What
changed is where the facts are DRAWN (CLAUDE.md rule 1, ADR-0005):

```ts
// <Figure o size="display"|"inline" where="route:slot" methodHref density="quiet"|"full" delta? />
//   density="quiet" (the DEFAULT) — value, unit, optional delta, one provenance trigger.
//     Quality, source kind, n, pairs, completeness, the UTC stamp, the methodology version,
//     DRAFT, the provenance tag and the method link render inside <Provenance>: a CSS-only
//     popover, clipped when closed rather than hidden, so it never leaves the accessibility
//     tree. [FOUNDER INPUT] is the one fact that did NOT move — it renders in the value row
//     at every density, because it is not provenance but the statement that the number is
//     not settled (ADR-0003 footer).
//   density="full" — the whole row inline, as above. Once per detail page, on the one figure
//     the page is about; unconditional on the report and the PDF, which are printed.
//   The frame carries data-figure, data-source-kind and data-density.
// <FigureCell o column={{unit,decimals}} where />  — unchanged; the chip is still its `title`.
```

Why the row moved rather than shrank: a number carried up to eleven of these facts beneath
it at one weight, minimum four, so there was no such thing as a plain number anywhere in
the product. Ranking them into an always-inline pair and a `<details>` (18 Sep) helped and
was still inline furniture — a disclosure summary under every number is a row. The data
contract did not move by one field; only the ink did.

Tone rule unchanged from the website: `transacted` → `--signal`; everything else → `--accent`; `null` → ghost frame with `--mut` em-dash; `unmeasurable` → `n/a`. A CI lint rejects any numeric formatting outside `lib/fmt.ts` and any `toLocaleString`/`new Date()`/`Date.now()` in `app/` or `components/`.

---

### Critical files for implementation
- /Users/cagancaliskan/Desktop/İşler/TnE/exchange-of-ai/docs/05-prd.md (§2.1, §2.4–2.11, §3, §4.5, §5 — the page-level spec)
- /Users/cagancaliskan/Desktop/T&E/token-trade/20-assignment-market-structure.md (§2–§9 — listing record, lifecycle + exits, corridor, fees, admission)
- /Users/cagancaliskan/Desktop/İşler/TnE/exchange-of-ai/docs/16-technical-execution-plan.md (§5.3 checks, §6.2–6.3, §7 DDL, §8 ten-block report)
- /Users/cagancaliskan/Desktop/İşler/TnE/exchange-of-ai/docs/08-trust-fraud-and-risk-playbook.md (§2.1–2.5, §3.4–3.5, §5, §6, §11 — compliance pages)
- /Users/cagancaliskan/Desktop/İşler/TnE/website/components/figure.tsx with /Users/cagancaliskan/Desktop/İşler/TnE/website/lib/fmt.ts, lib/observation.ts, scripts/deny.ts, app/tokens.css (the number contract, copy gate and tokens to inherit)