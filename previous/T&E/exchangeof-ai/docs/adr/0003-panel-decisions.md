# ADR-0003 — Architecture decisions taken from the design panel (ADR-01 … ADR-20)

Copied verbatim from the plan (`build-the-whole-system`, 14 Sep 2026) so they survive the
session. The panel's full proposals are in `docs/design/panel/`.

1. **Lifecycle lives on the `slice` from `matched` onward; the `listing` is the offer.** Listing states `intake→attested→kyb_cleared→consent_precheck→listed` with exits `rejected|withdrawn|expired`; slice states `matched→consent_requested→consented→executed→settled→printed` with exits `withdrawn (buyer costs)|expired|refused|failed_execution→refunded`. Mode 1 = exactly one slice per listing (trigger); Modes 2/3 with `divisible=true` may carry many slices, `listing.units_available` decrements at match (08 §2.3 listing cap). One transition service `lib/actions/lifecycle/transition.ts` performs every transition; DB triggers enforce the matrix on both tables; `TRANSITIONS` in `domain/lifecycle` is the single source and the seed of `market.listing_transition` / `market.slice_transition` (parity test).
2. **Screening comparator and bands.** While `screen_comparator_kind='list_rate_equivalent'` apply only the 60%-below floor (`ratio < 0.40 ⇒ red`) and the second red limb (`P < 0.45 × seller's own attested rate`); the 08 §2.4 bands (green ≥0.65 I · amber 0.45–0.65 held with distress attestation, 4-business-hour review, 20% cap · red <0.45 I) activate only when an unflagged series exists and `screen_comparator_kind='index'`. `screen_basis jsonb` stored on every rejection and hold. (Applying index bands to list would reject legitimate ~0.30×-list prepaid inventory — 08 §2.4 line 134.)
3. **`printed` is performed across the barrier by `market.print(slice_id)`**, a `SECURITY DEFINER` function callable by `app_index`: verifies `evidence_pack.complete`, inserts `index.market_reference` (`desk_brokered`, both refs, `is_print`, negative rates allowed), stamps `printed_at`, writes `audit_event(action='print.enter')` and `barrier_read`.
4. **Funding on consent.** `g_matched` requires the buyer to hold a verified `market.buyer_payment_method` and a signed mirror-intermediation acknowledgement and `buyer_nda_accepted_at` (for `provider_billing_to_buyer`). Provider consent runs `fundOnConsent`: insert `consent_instrument` → `Payments.collect` (idempotent) → `consented` with `funds_collected_at`, all in one transaction; a failed collect leaves `slice.funding_pending=true` at `consent_requested` with a buyer-facing retry.
5. **Audit hash in TypeScript** (RFC 8785 canonical JSON, `hash = sha256(prev_hash || canonical_json(row))`), DB trigger enforces linkage via `ops.audit_chain_head … FOR UPDATE`; a golden fixture pins the exact canonical bytes and hash for one row so writer and `verifyChain` cannot drift.
6. **TRY renders as ISO code** — `TRY 1,250,000.00`; USD as `$1,250,000.00`; both in the golden fixture; U+2212 for negatives.
7. **Amber (`--signal`) scope:** `sourceKind='transacted'` = settled transfer prices, accepted prints, published series points. Corridor, list-equivalent, quotes, forecasts, estimates = `--accent`. **Unchanged on 19 Sep 2026.** The provenance row moved off the face of every quiet `<Figure>` into a popover that day (ADR-0005), and the source kind is now read from `data-source-kind` on the frame rather than from the second `[data-tone]` inside it — but this rule did not move by one line: `figureTone()` still returns `signal` exactly when `sourceKind === 'transacted'`, and the rail beside the value is still painted from it in both densities. What a reader now hovers for is the WORD; the colour claim was never in the row.
8. **Active organization in the session, no org slug in the URL.** Routes are `/[locale]/<area>/…`; the org switcher sets Better Auth's active organization → `app.tenant_id`. Canonical route map `lib/routes.ts` and role catalogue `lib/auth/roles.ts` are authored in P0 (stubs) and frozen in P2 before fan-out.
9. **Canonical roles.** customer: `owner admin finops finance engineer viewer signing_officer buyer_officer` · provider: `account_owner` (consent authority) `provider_engineer provider_viewer` · te_staff: `desk desk_lead compliance head_compliance ops_admin officer_ceo officer_cto officer_fin` (+ `revenue_owner:{desk,settlement,index}` tags for four-eyes) · benchmark_admin: `index_admin oversight_member oversight_independent index_analyst` · regulator_readonly: `reader`. A user may not be a member of both `te_staff` and `benchmark_admin` (trigger). Every `te_staff`/`benchmark_admin` member needs a `trading_prohibition_record` ≤365 days old (middleware).
10. **DB roles per org type** (`SET LOCAL ROLE` inside `withSession`): `app_tenant` (customer, provider), `app_staff`, `app_index`, `app_regulator`; `app_auth` for Better Auth tables; `app_migrator` for DDL only; `app_login` holds the four runtime roles. `index.*` granted to `app_index`/`app_regulator` only; `app_index` sees `market.*` through `market.v_slice_for_index` (owned by a role with a policy) plus `evidence_pack` and expired quotes.
11. **Better Auth mechanics.** `advanced.database.generateId` → uuid; auth tables in schema `auth`; auth DDL before `core`; `allowUserToCreateOrganization:false` — organizations are created only by `createTenant()` (waitlist approval, invite, seed) which supplies `core.tenant`'s NOT NULL fields; `additionalFields`: `user.status`, `user.locale`; `beforeAddMember` hook enforces ADR-09 exclusivity; `sendInvitationEmail` → Mailer outbox; `admin` plugin for audited impersonation, refused for index orgs (GOV3); a **dev-only "switch to seeded user"** (`MOCK_CLOCK`-style flag) mints a real session, audited as `auth.demo_switch` — the demo never impersonates across the barrier.
12. **Quote validity counts from reveal:** `quote.valid_until = rfq.deadline_at + 48h` (binding 48h, 20 §4 Mode 2).
13. **`market_reference`**: `rate >= 0` only for `posted_rate|modelled|panel_contributed`; prints may be negative; `instrument` column added, `grade` nullable (2·2 hook); `unit` per instrument (`per_ptu_month`…) or `per_million_dtok`; EXCLUDE only on posted/modelled/panel rows; series key for 2·1 = `(instrument, region, data_class, tenor_bucket)` per 20 §9.
14. **`observed_bilateral` at intake:** `commitment.committed_rate + committed_rate_unit + committed_rate_currency`; verifying a commitment inserts one `market_reference(basis='observed_bilateral')` row (16 §6.3 step 1).
15. **Versioned `core.acknowledgement`** (`kind ∈ finality, mirror_intermediation_ban, telemetry_licence, marketing_constraints, contributor_code, imbalance_terms`, `version`, `signed_by`, `at`, `ip`, `document_id`); guards read it.
16. **GOV1/GOV2 as constraints:** `index.entity_record` (registration number, `incorporated_at`, independent chair) required by the publish guard before the first unflagged `series_point`; trigger on `oversight_decision` asserts active committee composition (majority independent of venue and panel, ≥1 `no_venue_volume_interest`, providers < 50%).
17. **Jobs:** Postgres `ops.job` queue (`SELECT … FOR UPDATE SKIP LOCKED`), kinds `nightly_refresh · alerts · digest · sanctions_delta · attestation_repoll · kyb_expiry · quote_expiry · transfer_by_expiry · payout_holds · sla_breach · index_recompute · three_flagged_days · delist_20bd · audit_verify · audit_ship · panel_aggregate · realise_at_expiry`; `pnpm jobs run <kind|due>`; `pnpm clock advance` runs every due job in that order; `vercel.json` crons hit `/api/jobs/*` with `CRON_SECRET`.
18. **Withdrawn-after-match buyer cost** is a `fee_schedule` row tagged `[EST]`, not a constant; **empty-corridor waiver refused in v0** (no override; 20 §14.6 stays open for the founder).
19. **Copy gate triage.** Deny groups A–F, H–K (Howey, accounting-compulsion, price-led, credit-transfer, grey-market register, dealer language, competitor naming, retired positioning, house style, placeholders) apply to every surface in both locales. Group G (operating-status: "we operate / we clear / we publish an index / our members / benchmark") is relaxed only in `messages/*/index.json` and `messages/*/desk.json` via cited `allowlist.ts` rows, because the index area truthfully publishes series points; `exchange` as a common noun is allowed only in the vendor phrase "Azure reservation exchange" (allowlisted). Numbers enter copy only as `{value}` placeholders fed from `content/facts.ts` through `fmt-v0`; the JSON lint mode rejects literal digits outside `{…}`. TR denylist ships with the founder's `[EST]` seed set (`getiri · yatırım · garantili tasarruf · ikinci el · indirim · tasarruf edin`) and a `{{TR_DENYLIST_PENDING}}` placeholder that fails CI until counsel supplies the list.
20. **Demo seed accounting** (fixes the judges' dead ends): Northwind's live-print slice is its **Azure PTU** commitment; its Desk engagement is on the **Anthropic minimum**. Series A (Azure PTU · West Europe · D2 · 6–12 mo) is seeded one print short (4 tx / 4 pairs) so the walkthrough's print makes it publishable; Series B (OpenAI GC · US-East) is already published unflagged with three days of attribution; Series C (Nebius) is flagged with two consecutive flagged days. No doc 16 mock numbers are narrated — the seed's own `strand-v0` output is. Every seeded timestamp is relative to `CLOCK_EPOCH`; parked clocks (amber hold 2h left, RFQ deadline 30h, report link 13 days, 24h payout hold 6h left) survive the demo's +5-day jump because the jump runs due jobs deliberately as demo moments (quote expiry → `venue_quote`).

## Open founder inputs (rendered in-app as `[FOUNDER INPUT]` badges)

- Fee rates 10/8/8+2 (`content/facts.ts` `fee.*`, tag EST, `founderInput: true`)
- The first-three fee waiver (`fee.waiver.launch_first_three`)
- The TR legal denylist (`scripts/copy-gate/deny.ts` `TR_DENYLIST_STATUS = 'pending'`)

**19 Sep 2026 — the badge stayed on the face.** The three inputs above are unchanged and
still open, and `[FOUNDER INPUT]` is still drawn visibly, at every density, on both figure
surfaces. When the provenance row moved into a popover that day (ADR-0005) the badge did
not go with it: `components/figure/figure.tsx` renders it in the value row of a
`density="quiet"` figure, outside `<Provenance>`, in the same place `density="full"` and
`<FigureCell>` put it. Nothing here needs a founder decision.

Why it was held out of the popover, since the rest of the row went in: it is not
provenance. Provenance answers "how do you know this?", and the new rule is that a reader
may ask rather than be told. The badge answers "is this number settled at all?" — and for
these three it is not. The plan ("Before P0 starts" #3) asked for a badge precisely because
a tooltip is not a rendering, and `components/figure/figure-cell.tsx` says the same out
loud. A reader must never take one of these three for a settled rate because they did not
happen to hover.

## Amendments

> **24 Sep 2026 — "Not final" (founder decision F4).** On screens, a figure whose fact carries the FOUNDER INPUT tag
> renders the words "Not final" (`common.figure.founderInput`) where the `[FOUNDER INPUT]` badge used to sit. The tag,
> the fact's source and the provenance popover are unchanged; `density="full"`, the printed report and the PDF keep the
> badge.

> **25 Sep 2026 — the demo switch is removed (founder decision, answer 3).** Point 11's dev-only "switch to seeded user"
> no longer exists: `lib/auth/demo.ts`, `lib/actions/auth/demo.ts`, `app/api/dev/demo/route.ts`, `/admin/demo`, the
> `admin.demo_switch` permission, the `auth.demo_switch` audit action and the `demo_switch` flag row (migration 1003) are
> deleted. The founder's walkthrough signs in and out between the seeded accounts directly (`db/seed/auth.ts` prints one
> shared password for every seeded seat), as the journeys already do (`e2e/fixtures/auth.ts`). SECURITY-R1 SEC-049 is
> closed by the removal. The mock clock (`demo_clock`, `/admin/clock`) and `/admin/mocks` stay. Nothing else in point 11
> changes.

> **24 Sep 2026 — #9, owner authority grants (founder decision F1).** A seat still carries exactly one canonical role, one
> slug of its organisation's type (enforced from 0100 by `member_role_fits_org`; a comma-joined Better Auth role is
> refused). In a customer organisation, an `owner` seat may also hold one or both named grants in `core.member_grant`
> (0101): `sign` ("Can sign for the company") carries exactly the verbs of `signing_officer`; `buy` ("Can buy for the
> company") exactly those of `buyer_officer`. The verb sets are `GRANT_PERMS` in `lib/auth/roles.ts`, derived from `PERMS`,
> so the matrix is still one file; which owner holds which grant is data read with the seat at session start. Rules:
> (1) only an owner gives or takes away a grant (`settings.authority.grant`), only an owner holds one, only in a customer
> organisation; the barrier and the organisation-type rule are unchanged. (2) Giving and taking away need a fresh
> "Confirm it's you" (SEC-011 `requireStepUp`: the password, and the two-step code when it is on, within ten minutes) and
> are refused under impersonation; every owner is emailed; every change is audited; the ledger is append-only.
> (3) A grant never outlives the owner seat (0101's seat trigger, `grants_live`; the role change, removal and leave
> actions take it away first and audit it). (4) Two-person checks still compare people: a commitment is verified by
> someone who entered or changed none of its terms (16 §4.4, tightened in 0101 by `register.commitment_term_authors`);
> `ops.four_eyes_action` is unchanged; one person may not sign for the seller and buy for the buyer of the same transfer
> (`self_match`, `core.v_member_authority`), and a company never buys its own offer. (5) Only an owner makes, changes or
> removes an owner, and nobody changes their own role (`member_self_change`). No second approver: an owner can already
> appoint any officer by invitation; the step-up, the emails and the audit rows are the controls.

> **26 Sep 2026 — #9 corrected (SECURITY-R2 SEC2-002, SEC2-006).** The last sentence above rested on a premise that was
> false: an ADMIN could appoint a signing or buying officer too — by invitation or by changing a seat's role — and an
> officer seat is the same money authority as an owner's grant. From SECURITY-R2 (lane L2): (6) only an owner appoints,
> changes or removes a `signing_officer` or `buyer_officer`, in the application (`officer_by_owner_only`) and in the
> database (triggers on `auth.invitation` and `auth.member`, the counterpart of 0101's `grant_by_owner_only`); People
> and the invite sheet offer those roles only to a seat that may give them (`assignableRoles`). (7) J41 counts officer
> seats beside grants, and the KYB file lists them. (8) A grant or an officer seat given after T1 opens an
> `authority_change` review (0106); until compliance clears it the person is not a colleague verifier
> (`verifier_unconfirmed`). Officers an admin appointed before this fix keep their seats; lane L2's report lists them
> for the founder, and debt #48 carries what stays open.

> **25 Sep 2026 — the first person acts.** The only member of a customer account admitted from the waitlist holds
> `sign` and `buy` from approval (`core.member_grant.basis = 'sole_member'`, 0105) on their own sign-up declaration;
> audited on the tenant chain; the database accepts it only inside the approval transaction, once per tenant, for the
> only member. See ADR-0013.

> **25 Sep 2026 — The buyer's confirmation in Mode 1 (founder decision 4).** A customer organisation may require its
> own confirmation of a desk-set price and units before the desk asks the provider for consent
> (`market.buyer_confirmation_policy`; off unless chosen; an owner or admin changes it after a step-up, audited and
> announced to every owner and admin).
>
> **When it is on.** A Mode 1 match opens `market.buyer_confirmation` on exactly the match's terms. The consent request
> is refused (`buyer_confirmation_pending`) by the door, the `g_consent_requested` guard and a trigger until a person
> holding the `buy` authority signs. The signature is one-party Esign over a canonical document that carries the
> terms, the words shown and their sha256.
>
> **The exits.** A decline is the buyer's `matched → withdrawn` (`buyer_declined`, no costs). Silence past two business
> days is `matched → expired` (`confirmation_lapsed`), the SEC-028 funding-window pattern. The ADR-01 matrix is
> unchanged. Modes 2 and 3 are unchanged: the buyer's own lift or acceptance is its confirmation. SECURITY-R1 §8 Q1 is
> answered by this amendment.
