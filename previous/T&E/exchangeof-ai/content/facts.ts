/* Every corpus-sourced figure that is shown in the app. integrity §4.3; ADR-19.

   "A number without a source does not go out." Each entry carries the corpus line it
   comes from and a provenance tag; the UI renders the tag beside the figure; the unit
   test in tests/unit/content/facts.test.ts fails on an entry without a source.

   Numbers enter copy ONLY through these entries, formatted by fmt-v0 and passed into a
   message as a `{value}` placeholder. The copy gate's JSON mode rejects a literal digit
   in messages/**. Values are decimal STRINGS so they can be fed to Decimal untouched.

   `founderInput: true` marks the three inputs the founder has not closed (plan "Before
   P0 starts" #3): the fee rates, the first-three waiver, the TR denylist (the last one
   lives in scripts/copy-gate/deny.ts, not here). The UI shows a [FOUNDER INPUT] badge. */
import { Decimal, dec } from '@/domain/decimal'
import type { ProvenanceTag } from '@/domain/enums'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Unit as FigureUnit } from '@/lib/fmt/fmt-v0'

export type FactUnit =
  | 'USD' | 'TRY' | 'USD/mo' | 'USD/yr' | 'USD/contract' | 'USD/seat-mo'
  | 'ratio' | '%' | 'bps' | 'days' | 'bd' | 'hours' | 'months' | 'years' | 'count' | 'sigma'

export type Fact = {
  key: string
  value: string
  unit: FactUnit
  /** Corpus location, e.g. '20 §6' or 'PRD §2.8'. Never empty. */
  source: string
  tag: ProvenanceTag
  founderInput?: boolean
  note?: string
}

export const FACTS = [
  // ── fees (20 §6; 03 §5) ─────────────────────────────────────────────────
  { key: 'fee.face_value.seller_rate', value: '0.10', unit: 'ratio', source: '20 §6 table row 1 · Desk', tag: 'EST', founderInput: true, note: '10/0: the seller pays 10% of face value (units × committed_rate), success-only; the buy side is not taxed' },
  { key: 'fee.face_value.buyer_rate', value: '0', unit: 'ratio', source: '20 §6 table row 1 · Desk', tag: 'EST', founderInput: true },
  { key: 'fee.rfq.seller_rate', value: '0.08', unit: 'ratio', source: '20 §6 table row 2 · RFQ', tag: 'EST', founderInput: true, note: '8/0' },
  { key: 'fee.rfq.buyer_rate', value: '0', unit: 'ratio', source: '20 §6 table row 2 · RFQ', tag: 'EST', founderInput: true },
  { key: 'fee.guarantee.seller_rate', value: '0.08', unit: 'ratio', source: '20 §6 table row 3 · Posted/book', tag: 'EST', founderInput: true, note: '8/2: buyer fee only with the provider-execution guarantee' },
  { key: 'fee.guarantee.buyer_rate', value: '0.02', unit: 'ratio', source: '20 §6 table row 3 · Posted/book', tag: 'EST', founderInput: true, note: 'the 2% guarantee fee, introduced only with a buyer-facing benefit' },
  { key: 'fee.provider_share_cap_native', value: '0.50', unit: 'ratio', source: '20 §6', tag: 'EST' },
  { key: 'fee.desk_success.rate_min', value: '0.05', unit: 'ratio', source: '03 §5', tag: 'MED' },
  { key: 'fee.desk_success.rate_max', value: '0.25', unit: 'ratio', source: '03 §5', tag: 'MED' },
  { key: 'fee.waiver.launch_first_three', value: '3', unit: 'count', source: '20 §6', tag: 'EST', founderInput: true },
  { key: 'fee.invoice.blocked_recompute_delta_pct', value: '1.0', unit: '%', source: 'PRD §3; plan Invariant 19', tag: 'MED' },

  // ── settlement (03 §5; 20 §6; 05 §4.1; 08 §6) ──────────────────────────
  { key: 'settlement.payout_days_max', value: '28', unit: 'days', source: '03 §5; 20 §6', tag: 'HARD' },
  { key: 'settlement.first_payout_hold_hours', value: '24', unit: 'hours', source: '08 §6', tag: 'MED' },
  { key: 'settlement.guarantee_four_eyes_threshold_usd', value: '25000', unit: 'USD', source: '08 §6', tag: 'MED' },
  { key: 'settlement.recon_break_usd', value: '0.01', unit: 'USD', source: 'PRD §2.10; plan Invariant 22', tag: 'MED' },

  // ── reports (16 §10.8; 16 §8) ───────────────────────────────────────────
  { key: 'report.link_expiry_days', value: '14', unit: 'days', source: '16 §10.8', tag: 'MED' },
  { key: 'report.recon_delta_headline_max_pct', value: '0.5', unit: '%', source: '16 §8; PRD §2.10', tag: 'MED' },
  { key: 'report.posted_modelled_share_suppress', value: '0.80', unit: 'ratio', source: '16 §8', tag: 'MED' },

  // ── ingest / reconciliation (PRD §2.10; 16 §5.3) ────────────────────────
  { key: 'recon.month_pass_pct', value: '0.5', unit: '%', source: 'PRD §2.10', tag: 'MED' },
  { key: 'recon.month_warn_pct', value: '2.0', unit: '%', source: 'PRD §2.10', tag: 'MED' },
  { key: 'recon.chaos_replay_count', value: '3', unit: 'count', source: 'PRD §2.10', tag: 'MED' },
  { key: 'ingest.scan_sla_bd', value: '15', unit: 'bd', source: '14 §1', tag: 'MED' },
  { key: 'ingest.first_number_bd', value: '10', unit: 'bd', source: '14 §1', tag: 'MED' },
  { key: 'ops.idempotency_replay_hours', value: '24', unit: 'hours', source: 'PRD §6', tag: 'MED' },

  // ── strand-v0 (PRD §2.3; 16 §6) ─────────────────────────────────────────
  { key: 'strand.L', value: '5.0', unit: 'ratio', source: '16 §6.1', tag: 'EST' },
  { key: 'strand.Z90', value: '1.2815515681605769', unit: 'sigma', source: '16 §6.1', tag: 'HARD' },
  { key: 'strand.min_history_days', value: '28', unit: 'days', source: '16 §6.1', tag: 'MED' },
  { key: 'strand.g28_clamp_days', value: '28', unit: 'days', source: '16 §6.1', tag: 'MED' },

  // ── desk (14 §1; 03 §5; 20 §11) ─────────────────────────────────────────
  { key: 'desk.lead_auto_threshold_usd', value: '150000', unit: 'USD', source: '14 §1', tag: 'EST' },
  { key: 'desk.azure_exchange_budget_usd', value: '50000', unit: 'USD', source: '14 §1', tag: 'MED', note: 'rolling 12 months' },
  { key: 'desk.azure_exchange_budget_window_months', value: '12', unit: 'months', source: '14 §1', tag: 'MED' },

  // ── market (20 §2, §4, §7; 08 §2.4) ─────────────────────────────────────
  { key: 'market.listing_min_commitment_days', value: '120', unit: 'days', source: '20 §2', tag: 'MED' },
  { key: 'market.quote_validity_hours_after_reveal', value: '48', unit: 'hours', source: '20 §4', tag: 'MED' },
  { key: 'market.rfq_hold_hours_after_accept', value: '48', unit: 'hours', source: '20 §4', tag: 'EST' },
  { key: 'screen.floor_ratio', value: '0.40', unit: 'ratio', source: '08 §2.4; ADR-02', tag: 'HARD', note: '60% below list ⇒ red' },
  { key: 'screen.own_attested_limb', value: '0.45', unit: 'ratio', source: '08 §2.4; ADR-02', tag: 'MED' },
  { key: 'screen.index_green_min', value: '0.65', unit: 'ratio', source: '08 §2.4', tag: 'MED', note: 'only while comparator_kind=index' },
  { key: 'screen.index_amber_min', value: '0.45', unit: 'ratio', source: '08 §2.4', tag: 'MED' },
  { key: 'screen.amber_review_business_hours', value: '4', unit: 'hours', source: '08 §2.4', tag: 'MED' },
  { key: 'screen.amber_cap_ratio', value: '0.20', unit: 'ratio', source: '08 §2.4', tag: 'MED' },
  { key: 'screen.red_attempts_reaudit', value: '3', unit: 'count', source: '08 §2.4', tag: 'MED', note: 'within 30 days' },
  { key: 'screen.red_attempts_suspend', value: '5', unit: 'count', source: '08 §2.4', tag: 'MED' },
  { key: 'screen.red_attempts_window_days', value: '30', unit: 'days', source: '08 §2.4', tag: 'MED' },

  // ── concentration (08 §6) ───────────────────────────────────────────────
  { key: 'concentration.buyer_max_share', value: '0.20', unit: 'ratio', source: '08 §6', tag: 'MED' },
  { key: 'concentration.amber_seller_max_share', value: '0.20', unit: 'ratio', source: '08 §6', tag: 'MED' },
  { key: 'concentration.contributor_max_share', value: '0.30', unit: 'ratio', source: '04 §8.3', tag: 'MED' },
  { key: 'concentration.pair_max_share', value: '0.40', unit: 'ratio', source: '04 §8.3', tag: 'MED' },
  { key: 'concentration.new_seller_cap_days', value: '90', unit: 'days', source: '08 §6', tag: 'MED' },

  // ── transaction monitoring scans (08 §5 TM table; lib/jobs/compliance.ts `tmRules`) ─────────
  // Round 4 · Part 2, debt register #18. A figure the TM table gives is MED with its row; a window
  // or floor it leaves open is EST, and its source says where the number was taken from instead.
  { key: 'tm.repeat_after_days', value: '90', unit: 'days', source: '08 §5 names no repeat interval; each rule’s quarterly tuning review (08 §5)', tag: 'EST', note: 'a disposed alert on evidence that still holds (a regressed attestation, a reused identity) is raised again after this long' },
  { key: 'tm.tm3.new_entity_days', value: '90', unit: 'days', source: '08 §5 TM3', tag: 'MED', note: 'an entity younger than this…' },
  { key: 'tm.tm3.new_entity_listing_usd', value: '50000', unit: 'USD', source: '08 §5 TM3', tag: 'MED', note: '…listing more than this (units × committed rate, USD listings)' },
  { key: 'tm.tm3.first_listing_multiple', value: '3', unit: 'ratio', source: '08 §5 TM3', tag: 'MED', note: 'a first listing priced above this multiple of its verified commitment’s rate' },
  { key: 'tm.tm4.jurisdiction_window_days', value: '90', unit: 'days', source: '08 §5 TM4 names no window; the 90 days of TM3’s new-entity limb (08 §5) and of the re-verification queue', tag: 'EST', note: 'payout accounts in two or more bank countries inside this window' },
  { key: 'tm.tm4.change_window_days', value: '30', unit: 'days', source: '08 §5 TM4', tag: 'MED', note: 'a payout account changed within this many days of a large settlement' },
  { key: 'tm.tm4.large_settlement_usd', value: '25000', unit: 'USD', source: '08 §5 TM4 names no figure; 08 §6’s four-eyes threshold (settlement.guarantee_four_eyes_threshold_usd)', tag: 'EST' },
  { key: 'tm.tm5.buyer_share', value: '0.70', unit: 'ratio', source: '08 §5 TM5; panel/product.md:138', tag: 'MED', note: 'one buyer’s share of a seller’s volume' },
  { key: 'tm.tm5.window_days', value: '30', unit: 'days', source: '08 §5 TM5; panel/product.md:138', tag: 'MED' },
  { key: 'tm.tm5.min_trades', value: '3', unit: 'count', source: '08 §5 TM5 names no floor; TM1’s three events (08 §5) — one trade is always one buyer’s whole volume', tag: 'EST' },
  { key: 'tm.tm8.near_misses', value: '2', unit: 'count', source: '08 §5 TM8', tag: 'MED', note: 'near misses across an organisation and the parties connected to it' },
  { key: 'tm.tm8.window_days', value: '30', unit: 'days', source: '08 §5 TM8 names no window; the monthly full screen (08 §2.5)', tag: 'EST' },
  { key: 'tm.tm9.accounts', value: '3', unit: 'count', source: '08 §5 TM9', tag: 'MED', note: 'one person’s identity on this many otherwise unrelated accounts' },

  // ── index (04 §8.3; 20 §9) ──────────────────────────────────────────────
  { key: 'index.threshold.n_tx', value: '5', unit: 'count', source: '04 §8.3; 20 §9', tag: 'HARD' },
  { key: 'index.threshold.n_pairs', value: '3', unit: 'count', source: '04 §8.3; 20 §9', tag: 'HARD' },
  { key: 'index.threshold.max_pair_share', value: '0.40', unit: 'ratio', source: '04 §8.3; 20 §9', tag: 'HARD' },
  { key: 'index.threshold.max_contributor_share', value: '0.30', unit: 'ratio', source: '04 §8.3; 20 §9', tag: 'HARD' },
  { key: 'index.rho', value: '4.0', unit: 'ratio', source: '20 §9', tag: 'EST' },
  { key: 'index.outlier_hold_ratio', value: '0.30', unit: 'ratio', source: '20 §9', tag: 'EST' },
  { key: 'index.reference_hold_pct', value: '30', unit: '%', source: '20 §9', tag: 'EST', note: 'holds ±30% from series' },
  { key: 'index.revision_window_hours', value: '48', unit: 'hours', source: '04 §8; 20 §9', tag: 'MED' },
  { key: 'index.revision_max_count', value: '1', unit: 'count', source: '04 §8; 20 §9', tag: 'MED' },
  { key: 'index.consultation_days', value: '60', unit: 'days', source: '04 §8', tag: 'MED' },
  { key: 'index.suspend_after_flagged_days', value: '3', unit: 'days', source: '20 §9', tag: 'MED' },
  { key: 'index.delist_after_suspended_bd', value: '20', unit: 'bd', source: '20 §9', tag: 'MED' },
  { key: 'index.r_out.tier1', value: '5', unit: 'ratio', source: '16 §6.1 dtok-v0', tag: 'EST' },
  { key: 'index.r_out.tier2', value: '5', unit: 'ratio', source: '16 §6.1 dtok-v0', tag: 'EST' },
  { key: 'index.r_out.tier3', value: '4', unit: 'ratio', source: '16 §6.1 dtok-v0', tag: 'EST' },
  { key: 'index.r_out.tier4', value: '3', unit: 'ratio', source: '16 §6.1 dtok-v0', tag: 'EST' },
  { key: 'index.input_trail_retention_years', value: '5', unit: 'years', source: '04 §8 P18', tag: 'MED' },
  { key: 'index.panel_kanon_min_tenants', value: '5', unit: 'count', source: 'PRD §6', tag: 'MED' },
  { key: 'index.panel_kanon_max_share', value: '0.30', unit: 'ratio', source: 'PRD §6', tag: 'MED' },

  // ── licences (06 §…; plan Index row) ────────────────────────────────────
  { key: 'licence.terminal_usd_per_seat_month', value: '1400', unit: 'USD/seat-mo', source: '06 §3', tag: 'EST' },
  { key: 'licence.feed_usd_per_year', value: '45000', unit: 'USD/yr', source: '06 §3', tag: 'EST' },
  { key: 'licence.redistribution_usd_per_year', value: '180000', unit: 'USD/yr', source: '06 §3', tag: 'EST' },
  { key: 'licence.settlement_usd_per_year', value: '420000', unit: 'USD/yr', source: '06 §3', tag: 'EST' },
  { key: 'licence.settlement_usd_per_contract', value: '0.035', unit: 'USD/contract', source: '06 §3', tag: 'EST' },

  // ── subscription tiers (06 §1) ──────────────────────────────────────────
  { key: 'subscription.scan.fee_usd_month', value: '0', unit: 'USD/mo', source: '06 §1', tag: 'EST' },
  { key: 'subscription.scan.window_days', value: '30', unit: 'days', source: '06 §1', tag: 'EST' },
  { key: 'subscription.scan.reports', value: '1', unit: 'count', source: '06 §1', tag: 'EST' },
  { key: 'subscription.team.fee_usd_month', value: '1500', unit: 'USD/mo', source: '06 §1', tag: 'EST' },
  { key: 'subscription.team.cap_usd_year', value: '750000', unit: 'USD/yr', source: '06 §1', tag: 'EST' },
  { key: 'subscription.team.connectors', value: '3', unit: 'count', source: '06 §1', tag: 'EST' },
  { key: 'subscription.business.fee_usd_month', value: '3500', unit: 'USD/mo', source: '06 §1', tag: 'EST' },
  { key: 'subscription.business.cap_usd_year', value: '5000000', unit: 'USD/yr', source: '06 §1', tag: 'EST' },
  { key: 'subscription.business.bps_above_cap', value: '12', unit: 'bps', source: '06 §1', tag: 'EST' },
  { key: 'subscription.business.connectors', value: '12', unit: 'count', source: '06 §1', tag: 'EST' },
  { key: 'subscription.enterprise.fee_floor_usd_month', value: '8500', unit: 'USD/mo', source: '06 §1', tag: 'EST' },
  { key: 'subscription.enterprise.bps', value: '8', unit: 'bps', source: '06 §1', tag: 'EST' },
  { key: 'subscription.enterprise.min_usd_year', value: '150000', unit: 'USD/yr', source: '06 §1', tag: 'EST' },
  { key: 'subscription.design_partners_max', value: '6', unit: 'count', source: '06 §1', tag: 'MED' },

  // ── compliance (08 §2.1, §3, §6; GOV4) ──────────────────────────────────
  { key: 'compliance.ubo_screening_threshold', value: '0.25', unit: 'ratio', source: '08 §2.1', tag: 'HARD' },
  { key: 'compliance.provenance_retain_years', value: '8', unit: 'years', source: '08 §2.3', tag: 'MED' },
  { key: 'compliance.trading_prohibition_max_age_days', value: '365', unit: 'days', source: '04 §8 GOV4', tag: 'MED' },
  { key: 'compliance.attestation_repoll_hours', value: '24', unit: 'hours', source: '08 §2.5', tag: 'MED' },
  { key: 'compliance.halt_notice_hours_cb4', value: '4', unit: 'hours', source: '08 §11 CB4', tag: 'MED' },

  // ── alerts (PRD §2.8) ───────────────────────────────────────────────────
  { key: 'alerts.cliff_bucket_90', value: '90', unit: 'days', source: 'PRD §2.8', tag: 'MED' },
  { key: 'alerts.cliff_bucket_30', value: '30', unit: 'days', source: 'PRD §2.8', tag: 'MED' },
  { key: 'alerts.cliff_bucket_7', value: '7', unit: 'days', source: 'PRD §2.8', tag: 'MED' },

  // ── market lifecycle clocks (20 §3) ─────────────────────────────────────
  { key: 'market.attested_sla_bd', value: '5', unit: 'bd', source: '20 §3', tag: 'EST', note: 'from intake' },
  { key: 'market.kyb_cleared_sla_bd', value: '5', unit: 'bd', source: '20 §3', tag: 'MED' },
  { key: 'market.executed_sla_bd', value: '10', unit: 'bd', source: '20 §3', tag: 'EST', note: 'from consent; must fit inside the 28-day payout clock' },
  { key: 'market.printed_sla_bd', value: '2', unit: 'bd', source: '20 §3', tag: 'MED', note: 'evidence pack complete to market_reference insert' },
  // W2-L6: "Ask us to check" — how long a compliance terms check usually takes, in business days
  // (a `count`, so factFigure renders it and carries the founder-input flag). The founder said yes
  // to "usually within 2 business days" and "free", shown as not final (DECISIONS-SPEC D8, §8 Q-F4).
  { key: 'terms_check.sla_business_days', value: '2', unit: 'count', source: 'DECISIONS-SPEC 25 Sep 2026 D8; §8 Q-F4 (founder)', tag: 'EST', founderInput: true, note: 'a service level, not a promise: the commitment page says "usually" and "Not final"' },

  // ── the automatic check of a committed rate (Round 3 · Stage 4, plan 3a) ──
  // Selling no longer waits for a second person (founder, 9 Oct 2026). Instead an unverified
  // commitment's committed rate must sit inside [floor, ceiling] × the instrument's list rate,
  // in the same currency (`committedRateCheck`, lib/actions/market-seller/rules.ts); outside it,
  // the refusal is `committed_rate_out_of_range` and the remedy is "Ask us to check". No corpus
  // line sets either bound: both are estimates the founder has to confirm.
  { key: 'commitment.rate_sanity_floor', value: '0.2', unit: 'ratio', source: 'plan 3a (founder, 9 Oct 2026); no corpus figure', tag: 'EST', founderInput: true, note: 'a committed rate below a fifth of list is more likely a typo or a different unit than a real price below list' },
  { key: 'commitment.rate_sanity_ceiling', value: '1.5', unit: 'ratio', source: 'plan 3a (founder, 9 Oct 2026); no corpus figure', tag: 'EST', founderInput: true, note: 'a committed rate half again above list is more likely a typo or a different unit than a real premium' },

  // ── payment/KYB caps (20 §8 A5; 08 §2.1) ────────────────────────────────
  { key: 'payments.card_buyer_monthly_cap_usd', value: '25000', unit: 'USD', source: '20 §8 A5', tag: 'EST', note: 'card buyers, until 90 clean days' },
  { key: 'payments.card_clean_days_threshold', value: '90', unit: 'days', source: '20 §8 A5', tag: 'EST' },
  { key: 'kyb.new_company_collateral_pct', value: '0.25', unit: 'ratio', source: '08 §2.1', tag: 'EST', note: 'a seller entity <30 days old posts 25% collateral until 90 clean days' },
  { key: 'kyb.new_company_age_threshold_days', value: '30', unit: 'days', source: '08 §2.1', tag: 'EST' },
  { key: 'kyb.new_company_clean_days_threshold', value: '90', unit: 'days', source: '08 §2.1', tag: 'EST' },

  // ── AWS RI Marketplace, competitive reference (07 §8.4) ─────────────────
  { key: 'aws_ri.marketplace_fee_rate', value: '0.12', unit: 'ratio', source: '07 §8.4', tag: 'MED', note: "AWS's own program terms, quoted in the corpus — not a T&E figure" },
  { key: 'aws_ri.lifetime_seller_cap_usd', value: '50000', unit: 'USD', source: '07 §8.4; 01', tag: 'MED', note: '"can\'t be increased" per the corpus' },
] as const satisfies readonly Fact[]

export type FactKey = (typeof FACTS)[number]['key']

const BY_KEY: ReadonlyMap<string, Fact> = new Map(FACTS.map((f) => [f.key, f]))

/** Look a fact up by key. Throws — a missing fact is a build error, not a blank. */
export function fact(key: FactKey): Fact {
  const f = BY_KEY.get(key)
  if (!f) throw new Error(`content/facts: no fact ${key}`)
  return f
}

/** The three open founder inputs, for the [FOUNDER INPUT] badges. */
export function founderInputs(): Fact[] {
  return FACTS.filter((f) => 'founderInput' in f && f.founderInput === true)
}

/* ── date facts ──────────────────────────────────────────────────────────
   A handful of corpus-sourced figures are calendar dates, not decimal amounts, and a
   date string is not `Decimal`-parseable (`new Decimal('2027-02-01')` throws) — folding
   them into `FACTS` would break that array's own tested contract ("values are decimal
   strings, never numbers", `tests/unit/content/facts.test.ts`, owned by P0-scaffold and
   left unmodified by this package per `docs/ownership.json`). `DATE_FACTS` is the same
   shape and the same discipline — non-empty source, valid tag — over `IsoDate` strings
   instead. */
export type DateFact = {
  key: string
  /** `YYYY-MM-DD`. */
  value: string
  source: string
  tag: ProvenanceTag
  note?: string
}

export const DATE_FACTS = [
  {
    key: 'desk.azure_exchange_policy_cliff',
    value: '2027-02-01',
    source: "05 §3 (plays table); 09 §6(c) step 3; Microsoft's reservation refund policy",
    tag: 'HARD',
    note:
      "Model month M6, not M18. From this date, Microsoft's policy makes these reservations non-transferable, " +
      'with one remaining Azure reservation exchange still allowed if arranged before the date. Read by ' +
      'domain/desk as commitment.exchangePolicyCliff for Azure PTU commitments.',
  },
  {
    key: 'cftc.comment_deadline',
    value: '2026-10-20',
    source: '14 §Story; 11-cftc-comment-letter.md',
    tag: 'UNVERIFIED',
    note:
      'Docket CFTC-2026-1850, RIN 3038-AF77, 91 FR 54259. Doc 12 §2.1 flags the docket number, RIN, ' +
      'FR citation and whether this is a receipt or a postmark deadline as UNVERIFIED — "re-verify ' +
      'before the filing." Do not treat this date as confirmed without that re-check.',
  },
  {
    key: 'cftc.target_filing_date',
    value: '2026-10-13',
    source: '14 §Story',
    tag: 'SOFT',
    note: "T&E's own internal target (one week of margin to the comment deadline) — not itself an externally-sourced fact, so not UNVERIFIED, but it moves if the plan slips.",
  },
  {
    key: 'aws_ri.transfer_ban_effective_month',
    value: '2025-06-01',
    source: '07 §1 (pipeline table); 02 (competitive table)',
    tag: 'UNVERIFIED',
    note: 'The corpus gives "June 2025" only — no day of month — pinned to the 1st as a placeholder; re-verify the exact date before citing it externally.',
  },
] as const satisfies readonly DateFact[]

export type DateFactKey = (typeof DATE_FACTS)[number]['key']

const DATE_BY_KEY: ReadonlyMap<string, DateFact> = new Map(DATE_FACTS.map((f) => [f.key, f]))

/** Look a date fact up by key. Throws — a missing date fact is a build error. */
export function dateFact(key: DateFactKey): DateFact {
  const f = DATE_BY_KEY.get(key)
  if (!f) throw new Error(`content/facts: no date fact ${key}`)
  return f
}

/* ── factFigure: a Fact as an AppObservation ────────────────────────────────────────────
   `lib/fmt/fmt-v0`'s `Unit` (owned by P0-scaffold) is a closed set built for price/rate
   columns: 'USD' | 'TRY' | '$/M dTok' | 'TRY/M dTok' | '$/GPU-hr' | '$/PTU-mo' | '$/GSU-mo'
   | 'dTPM' | '%' | '×' | 'days' | 'count' | 'per_unit'. `FactUnit` above is wider (it also
   describes tier prices, bps, hours/months/years, business days, a sigma constant) because
   it exists to CITE a corpus figure with its own natural unit, not to render one in a
   table column. `factFigure` bridges the two for the FactUnits that have a faithful
   fmt-v0 equivalent; for the rest it refuses with a clear message rather than silently
   mislabelling a unit (an hours figure rendered as "days", or a USD/seat-mo figure
   rendered as bare "USD", is worse than an exception). This gap — `lib/fmt/fmt-v0`'s
   `Unit` has no member for bps, hours, months, years, a sigma constant, or a per-period
   money rate — is flagged in this package's report as a request to P0-scaffold. */
type FactFigureMapping = { unit: FigureUnit; decimals: number; toDisplayValue: (raw: Decimal) => Decimal }

function mapFactUnit(u: FactUnit): FactFigureMapping | null {
  switch (u) {
    case 'USD':
      return { unit: 'USD', decimals: 2, toDisplayValue: (v) => v }
    case 'TRY':
      return { unit: 'TRY', decimals: 2, toDisplayValue: (v) => v }
    case '%':
      // FactUnit '%' values are already percentage-POINTS (e.g. '0.5' means 0.5%),
      // matching fmt-v0's `pct()` convention directly — no rescale.
      return { unit: '%', decimals: 2, toDisplayValue: (v) => v }
    case 'ratio':
      // FactUnit 'ratio' values are fractions of one (e.g. '0.20' means 20%) — rescale
      // ×100 so fmt-v0's `pct()` (which expects percentage-points) reads correctly.
      return { unit: '%', decimals: 1, toDisplayValue: (v) => v.times(100) }
    case 'bps':
      // Basis points → percentage-points: ÷100.
      return { unit: '%', decimals: 3, toDisplayValue: (v) => v.div(100) }
    case 'days':
      return { unit: 'days', decimals: 0, toDisplayValue: (v) => v }
    case 'count':
      return { unit: 'count', decimals: 0, toDisplayValue: (v) => v }
    default:
      return null
  }
}

const SOURCE_KIND_FOR_TAG = {
  HARD: 'derived',
  MED: 'derived',
  SOFT: 'derived',
  EST: 'estimate',
  UNVERIFIED: 'estimate',
} as const satisfies Record<ProvenanceTag, AppObservation['sourceKind']>

const QUALITY_FOR_TAG = {
  HARD: 'derived',
  MED: 'derived',
  SOFT: 'derived',
  EST: 'estimated',
  UNVERIFIED: 'estimated',
} as const satisfies Record<ProvenanceTag, AppObservation['quality']>

/** `factFigure(key, observedAt) → AppObservation` (integrity §4.3; ADR-19): the fact,
 *  ready for `<Figure>`, carrying its `provenanceTag`. `observedAt` is supplied by the
 *  caller (from `clock().iso()` or a stored row) — this module never reads the clock.
 *  Throws for a `FactUnit` with no `lib/fmt/fmt-v0` `Unit` equivalent yet (see the note
 *  above); render those with `fact(key)` and the unit spelled out in copy instead. */
export function factFigure(key: FactKey, observedAt: string): AppObservation {
  const f = fact(key)
  const mapping = mapFactUnit(f.unit)
  if (!mapping) {
    throw new Error(
      `content/facts.factFigure: refused — "${key}" has unit "${f.unit}", which has no <Figure> ` +
        `equivalent in lib/fmt/fmt-v0's Unit set yet. Use fact('${key}') and render its value and ` +
        `unit as copy, or extend fmt-v0.Unit (see this package's report).`,
    )
  }
  return {
    value: mapping.toDisplayValue(dec(f.value)).toString(),
    unit: mapping.unit,
    decimals: mapping.decimals,
    observedAt,
    quality: QUALITY_FOR_TAG[f.tag],
    sourceKind: SOURCE_KIND_FOR_TAG[f.tag],
    method: '#facts',
    provenanceTag: f.tag,
    // The open founder inputs travel with the figure, so every surface that renders one
    // shows the [FOUNDER INPUT] badge (plan "Before P0 starts" #3; ADR-0003 footer).
    // Dropping the flag here is what made the badge invisible everywhere.
    ...(f.founderInput === true ? { founderInput: true as const } : {}),
  }
}
