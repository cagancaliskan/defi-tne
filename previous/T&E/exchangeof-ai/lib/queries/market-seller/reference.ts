/* The reference reads every listing decision needs: which instrument rule applies, the
   list rate the corridor is computed against, the USD/TRY rate for the TRY book, the fee
   schedule row for the price mode, the latest unflagged series point (the index
   comparator, ADR-02), and whether a consent authority is on the register.

   All of them run inside the seller's own `withSession` transaction (`tx`). None of these
   tables carries a tenant id — they are reference data granted to app_tenant — so RLS is
   not what scopes them; the WHERE clause is. Money stays a decimal string. */
import { dec as decimal } from '@/domain/decimal'
import type { InstrumentKind, PriceMode, ProviderKind } from '@/domain/enums'
import type { InstrumentRuleFacts } from '@/lib/actions/market-seller/rules'
import { fixed } from './fixed'
import { dec, raw, rows, toIso, toIsoDate, type Tx } from './sql'

/* The automatic check of a committed rate (plan 3a; founder, 9 Oct 2026) is a PURE function and
   lives with the other sell rules (lib/actions/market-seller/rules.ts), which client components
   import — so it cannot sit in this file, whose `./sql` opens the database client. It is
   re-exported here, beside the list rate it is checked against. */
export { committedRateCheck, rateSanityBounds, type CommittedRateCheck } from '@/lib/actions/market-seller/rules'

export interface InstrumentRuleRow extends InstrumentRuleFacts {
  id: string
  provider: ProviderKind
  region: string
  dataClass: string
  consentStatus: 'standing' | 'obtainable' | 'unknown'
  integrationDepth: 'consented' | 'partner' | 'native'
}

type RuleDb = {
  id: string
  provider: ProviderKind
  instrument: InstrumentKind
  region: string
  data_class: string
  price_mode: PriceMode
  consent_status: 'standing' | 'obtainable' | 'unknown'
  integration_depth: 'consented' | 'partner' | 'native'
  refused_in_writing: boolean
  min_lot: string | null
  unit: string
  divisible: boolean
  buyer_guarantee: boolean
  consent_cycle_days_p50: number | null
}

function ruleOf(r: RuleDb): InstrumentRuleRow {
  return {
    id: r.id,
    provider: r.provider,
    instrument: r.instrument,
    region: r.region,
    dataClass: r.data_class,
    priceMode: r.price_mode,
    consentStatus: r.consent_status,
    integrationDepth: r.integration_depth,
    refusedInWriting: r.refused_in_writing,
    minLot: dec(r.min_lot),
    unit: r.unit,
    divisible: r.divisible,
    buyerGuarantee: r.buyer_guarantee,
    consentCycleDaysP50: r.consent_cycle_days_p50,
  }
}

const RULE_COLUMNS = raw`id::text, provider::text as provider, instrument::text as instrument, region, data_class,
  price_mode::text as price_mode, consent_status::text as consent_status, integration_depth::text as integration_depth,
  refused_in_writing, min_lot::text as min_lot, unit, divisible, buyer_guarantee, consent_cycle_days_p50`

/** The rule in force today for a provider's instrument. Where a provider has one rule per
 *  region the earliest-created is the listing's; the listing then carries that rule's id. */
export async function instrumentRuleFor(tx: Tx, instrument: InstrumentKind): Promise<InstrumentRuleRow | null> {
  const found = await rows<RuleDb>(
    tx,
    raw`select ${RULE_COLUMNS} from market.instrument_rule
         where instrument = ${instrument}::market.instrument_kind
           and effective_from <= ops.now() and (effective_to is null or effective_to > ops.now())
         order by created_at, region limit 1`,
  )
  return found[0] ? ruleOf(found[0]) : null
}

export async function instrumentRuleById(tx: Tx, id: string): Promise<InstrumentRuleRow | null> {
  const found = await rows<RuleDb>(tx, raw`select ${RULE_COLUMNS} from market.instrument_rule where id = ${id}::uuid`)
  return found[0] ? ruleOf(found[0]) : null
}

export interface ListRateRow {
  id: string
  rate: string
  currency: string
  unit: string
  rateBasis: 'list' | 'derived'
  observedAt: string
  sourceUri: string
}

/** 20 §5 "Reference basis, published with every corridor": a list rate with its basis and
 *  its date. A `derived` basis is carried through so the corridor says it widens. */
export async function listRateFor(tx: Tx, instrument: InstrumentKind, region: string): Promise<ListRateRow | null> {
  const found = await rows<{ id: string; rate: string; currency: string; unit: string; rate_basis: string; observed_at: Date | string; source_uri: string }>(
    tx,
    raw`select id::text, rate::text as rate, currency, unit, rate_basis::text as rate_basis, observed_at, source_uri
          from register.instrument_list_rate
         where instrument = ${instrument}::market.instrument_kind
           and effective_from <= ops.now() and (effective_to is null or effective_to > ops.now())
         order by (region = ${region}) desc, effective_from desc limit 1`,
  )
  const r = found[0]
  if (!r) return null
  return {
    id: r.id,
    rate: r.rate,
    currency: r.currency,
    unit: r.unit,
    rateBasis: r.rate_basis === 'list' ? 'list' : 'derived',
    observedAt: toIso(r.observed_at) ?? '',
    sourceUri: r.source_uri,
  }
}

/** The list rate `committedRateCheck` compares a committed rate with: the instrument's list rate
 *  in force (`listRateFor`), in the COMMITTED RATE'S currency — converted through today's USD/TRY
 *  rate (`usdTryRate`) when the two differ. A decimal string (scale 10), or null when there is no
 *  list rate, no FX rate for a conversion, or a currency other than USD and TRY. What
 *  `CommitmentFacts.listRate` carries (rules.ts). */
export async function rateSanityListRate(tx: Tx, instrument: InstrumentKind, region: string, committedCurrency: string): Promise<string | null> {
  const list = await listRateFor(tx, instrument, region)
  if (!list) return null
  const from = list.currency.trim()
  const to = committedCurrency.trim()
  if (from === to) return fixed(decimal(list.rate), 10)
  if (!['USD', 'TRY'].includes(from) || !['USD', 'TRY'].includes(to)) return null
  const fx = await usdTryRate(tx)
  if (!fx) return null
  const rate = decimal(fx.rate)
  if (!rate.isPositive() || rate.isZero()) return null
  return fixed(from === 'USD' ? decimal(list.rate).times(rate) : decimal(list.rate).div(rate), 10)
}

export interface FxRow {
  id: string
  /** TRY per USD. */
  rate: string
  rateDate: string
  source: string
}

/** The USD/TRY rate on or before today — the USD reference beside every TRY figure. */
export async function usdTryRate(tx: Tx): Promise<FxRow | null> {
  const found = await rows<{ id: string; rate: string; rate_date: Date | string; source: string }>(
    tx,
    raw`select id::text, rate::text as rate, rate_date, source from register.fx_rate
         where base = 'USD' and quote = 'TRY' and rate_date <= ops.today()
         order by rate_date desc limit 1`,
  )
  const r = found[0]
  return r ? { id: r.id, rate: r.rate, rateDate: toIsoDate(r.rate_date) ?? '', source: r.source } : null
}

export interface FeeScheduleRates {
  code: string
  sellerRate: string
  buyerRate: string
  provenanceTag: string
  note: string
}

/** 20 §6: the fee schedule row for the listing's price mode. The buyer rate applies only
 *  where the schedule requires a buyer guarantee AND the instrument rule carries one. */
export async function feeRatesFor(tx: Tx, priceMode: PriceMode, buyerGuarantee: boolean): Promise<FeeScheduleRates | null> {
  const found = await rows<{ code: string; seller_rate: string | null; buyer_rate: string | null; buyer_requires_guarantee: boolean; provenance_tag: string; note: string | null }>(
    tx,
    raw`select code, seller_rate::text as seller_rate, buyer_rate::text as buyer_rate, buyer_requires_guarantee, provenance_tag, note
          from market.fee_schedule
         where market_form = 'assignment' and price_mode = ${priceMode}::market.price_mode
           and effective_from <= ops.now() and (effective_to is null or effective_to > ops.now())
         order by effective_from desc limit 1`,
  )
  const r = found[0]
  if (!r || r.seller_rate === null) return null
  const buyer = r.buyer_rate !== null && (!r.buyer_requires_guarantee || buyerGuarantee) ? r.buyer_rate : '0'
  return { code: r.code, sellerRate: r.seller_rate, buyerRate: buyer, provenanceTag: r.provenance_tag, note: r.note ?? '' }
}

export interface FlatFeeRow {
  amount: string
  currency: 'USD'
  provenanceTag: string
  note: string
}

/** ADR-18: the withdrawn-after-match buyer cost is a fee_schedule ROW tagged [EST]. */
export async function withdrawnAfterMatchFee(tx: Tx): Promise<FlatFeeRow | null> {
  const found = await rows<{ flat_amount_usd: string | null; provenance_tag: string; note: string | null }>(
    tx,
    raw`select flat_amount_usd::text as flat_amount_usd, provenance_tag, note from market.fee_schedule
         where code = 'withdrawn_after_match'
           and effective_from <= ops.now() and (effective_to is null or effective_to > ops.now())
         order by effective_from desc limit 1`,
  )
  const r = found[0]
  if (!r || r.flat_amount_usd === null) return null
  return { amount: r.flat_amount_usd, currency: 'USD', provenanceTag: r.provenance_tag, note: r.note ?? '' }
}

export interface SeriesPointRow {
  code: string
  value: string
  currency: string
  asOf: string
  publishedAt: string
  nTx: number
  nPairs: number
}

/** ADR-02: the index comparator exists only once an UNFLAGGED point is published for the
 *  (instrument, region, data class) series. Read from `index.v_series_history` (0706), the one
 *  published-day view outside the barrier: it holds the latest published revision of each day,
 *  and to a session without a history licence — every seller — it returns exactly two days per
 *  series, the latest and the latest UNFLAGGED one, which is this comparator (CHARTS-SPEC §2.4
 *  M-1). Never `index.published_series_point` (nearest-rank p10/p90 are single print prices at
 *  small n; 0705, SEC-044) and never `index.v_public_headline` (every day; 0706 revokes it from
 *  app_tenant and app_staff). Same columns, same ordering as before. (SEC-L5 and charts lane A
 *  edits; the rest of this file is SEC-L6's.) */
export async function latestUnflaggedPoint(tx: Tx, instrument: InstrumentKind, region: string, dataClass: string): Promise<SeriesPointRow | null> {
  /* SECURITY-R1 SEC-061 (SEC-L6): the series code's prefix is compared by EQUALITY on its
     leading characters, never by LIKE. `region` and `dataClass` come from reference data; a `_`
     or `%` in either was a wildcard, so the prefix for one series could match another's code and
     pick its point as this listing's comparator. */
  const prefix = `TE.${instrument}.${region}.${dataClass}.`
  const found = await rows<{ code: string; value: string; currency: string; as_of: Date | string; published_at: Date | string; n_tx: number; n_pairs: number }>(
    tx,
    raw`select code, value::text as value, currency, as_of, published_at, n_tx, n_pairs
          from index.v_series_history
         where left(code, char_length(${prefix}::text)) = ${prefix}::text and not flagged and value is not null
         order by as_of desc, revision_no desc, published_at desc limit 1`,
  )
  const r = found[0]
  if (!r) return null
  return {
    code: r.code,
    value: r.value,
    currency: r.currency,
    asOf: toIsoDate(r.as_of) ?? '',
    publishedAt: toIso(r.published_at) ?? '',
    nTx: r.n_tx,
    nPairs: r.n_pairs,
  }
}

/** 19 §5: is anyone on the consent-authority register for this provider/instrument? */
export async function consentAuthorityKnown(tx: Tx, provider: ProviderKind, instrument: InstrumentKind): Promise<{ known: boolean; name: string | null }> {
  const found = await rows<{ person_name: string }>(
    tx,
    raw`select person_name from market.consent_authority
         where provider = ${provider}::register.provider_kind
           and (instrument is null or instrument = ${instrument}::market.instrument_kind) and active
         order by verified_at desc nulls last limit 1`,
  )
  return { known: found.length > 0, name: found[0]?.person_name ?? null }
}

export interface ForecastRow {
  asOf: string
  strandedP50: string | null
  currency: string
  modelVersion: string
  computedAt: string
}

/** critic §7 A7: `use_value` comes from the latest `stranding_forecast`. */
export async function latestForecast(tx: Tx, commitmentId: string): Promise<ForecastRow | null> {
  const found = await rows<{ as_of: Date | string; stranded_p50: string | null; currency: string; model_version: string; computed_at: Date | string }>(
    tx,
    raw`select as_of, stranded_p50::text as stranded_p50, currency, model_version, computed_at
          from register.stranding_forecast where commitment_id = ${commitmentId}::uuid
         order by as_of desc, computed_at desc limit 1`,
  )
  const r = found[0]
  return r
    ? { asOf: toIsoDate(r.as_of) ?? '', strandedP50: r.stranded_p50, currency: r.currency, modelVersion: r.model_version, computedAt: toIso(r.computed_at) ?? '' }
    : null
}
