/* The two jobs this package's brief names: `quote_expiry` and `mode_evaluation`.

   Neither is wired into `ops.job`/`pnpm jobs run <kind>` yet — `domain/enums.JOB_KIND`
   (P0) and the plan's own job-kind list do not carry a `mode_evaluation` entry at all, and
   `lib/jobs/runner.ts` (I-admin) does not exist yet to dispatch either one. Both functions
   below are therefore exported directly, callable by name, and documented here so whoever
   builds the runner (or extends `pnpm clock advance`) has exactly what to wire: `runQuote
   ExpiryJob` under the existing `quote_expiry` kind, `runModeEvaluationJob` under a NEW
   kind this package requests P0 add to `JOB_KIND`. See this package's report. */
import { dec } from '@/domain/decimal'
import type { InstrumentKind } from '@/domain/enums'
import { insertMarketReference, type ReferenceInsert } from '@/lib/index/reference'
import { expireQuotes, modeTrigger, type QuoteRecord, type RfqRecord } from '@/domain/rfq'
import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { asMarketReader, raw, rows, toIso } from '@/lib/queries/market-buyer/sql'

export type QuoteExpiryResult = { rfqsChecked: number; quotesExpired: number; printedAsVenueQuote: number; deferredToIndex: number }

/**
 * Every quote past its 48h validity (`quote.valid_until`) that was never accepted moves to
 * `expired` on `market.quote` and becomes an `index.market_reference(basis='venue_quote')`
 * row (20 §4 Mode 2: "unfilled quotes retained at venue_quote"; 04 §8.2 rank 4).
 *
 * The reference row crosses the barrier, and this job's staff-shaped session has no grant
 * on `index.*` (ADR-10). It therefore goes through `insertMarketReference()`
 * (`lib/index/reference.ts`, P5-F), which opens its OWN `app_index` transaction AFTER the
 * quote update has committed, is idempotent on `quote:<id>` (a re-run inserts nothing),
 * applies the outlier hold and writes the audit row. A refused or failed insert is logged
 * and counted as deferred; the next run retries it because the id is stable.
 */
export async function runQuoteExpiryJob(): Promise<QuoteExpiryResult> {
  const now = clock().iso()
  const result: QuoteExpiryResult = { rfqsChecked: 0, quotesExpired: 0, printedAsVenueQuote: 0, deferredToIndex: 0 }

  const pending: ReferenceInsert[] = []
  await asMarketReader(async (tx) => {
    const candidates = await rows<{
      rfq_id: string
      deadline_at: Date | string
      rfq_state: string
      instrument: string
      region: string | null
      data_class: string | null
      unit: string
      currency: string
      quote_id: string
      seller_id: string
      price_per_unit: string
      quote_state: string
      submitted_at: Date | string
    }>(
      tx,
      raw`select r.id::text as rfq_id, r.deadline_at, r.state::text as rfq_state,
                 ir.instrument::text as instrument, coalesce(r.region, ir.region) as region,
                 coalesce(r.data_class, ir.data_class) as data_class, ir.unit, q.currency,
                 q.id::text as quote_id, q.tenant_id::text as seller_id, q.price_per_unit::text as price_per_unit,
                 q.state::text as quote_state, q.submitted_at
            from market.rfq r
            join market.quote q on q.rfq_id = r.id
            join market.instrument_rule ir on ir.id = r.instrument_rule_id
           where q.state in ('sealed', 'revealed') and q.valid_until < ${now}::timestamptz`,
    )

    const byRfq = new Map<string, typeof candidates>()
    for (const c of candidates) byRfq.set(c.rfq_id, [...(byRfq.get(c.rfq_id) ?? []), c])
    result.rfqsChecked = byRfq.size

    for (const [rfqId, quotes] of byRfq) {
      const first = quotes[0]!
      const rfqRecord: RfqRecord = { id: rfqId, instrumentKind: first.instrument as never, deadlineAt: toIso(first.deadline_at) ?? '', state: first.rfq_state as never }
      const quoteRecords: QuoteRecord[] = quotes.map((q) => ({
        id: q.quote_id, rfqId, listingId: '', sellerId: q.seller_id, price: dec(q.price_per_unit), submittedAt: toIso(q.submitted_at) ?? '', state: q.quote_state as never,
      }))
      const drafts = expireQuotes(rfqRecord, quoteRecords, clock())
      if (drafts.length === 0) continue

      await rows(tx, raw`update market.quote set state = 'expired' where id = any(string_to_array(${quotes.map((q) => q.quote_id).join(',')}, ',')::uuid[]) and state in ('sealed', 'revealed')`)
      result.quotesExpired += quotes.length

      for (const d of drafts) {
        const q = quotes.find((x) => x.quote_id === d.quoteId) ?? first
        pending.push({
          basis: 'venue_quote',
          sourceKey: `quote:${d.quoteId}`,
          instrument: first.instrument as InstrumentKind,
          region: first.region ?? 'global',
          dataClass: first.data_class ?? 'D2',
          unit: first.unit,
          rate: d.price,
          currency: q.currency,
          observedAt: d.observedAt,
          contributorTenantId: d.sellerId,
          sellerTenantId: d.sellerId,
          actorUserId: null,
        })
      }
    }
  })

  // After the commit: the reference rows never join the quote update's transaction.
  for (const ref of pending) {
    try {
      const r = await insertMarketReference(ref)
      if (r.ok) result.printedAsVenueQuote += r.inserted ? 1 : 0
      else {
        result.deferredToIndex += 1
        log.warn('market_buyer.jobs.quote_expiry.reference_refused', { sourceKey: ref.sourceKey, reason: r.reasonCode, detail: r.detail })
      }
    } catch (e) {
      result.deferredToIndex += 1
      log.error('market_buyer.jobs.quote_expiry.reference_failed', { sourceKey: ref.sourceKey, error: e })
    }
  }

  log.info('market_buyer.jobs.quote_expiry', result)
  return result
}

export type ModeEvaluationRow = { instrumentRuleId: string; recommendedMode: string; reason: string }

/**
 * Per-instrument stats → `market.mode_evaluation` (20 §4 CLOB-eligibility trigger).
 * `applied` is always left `false`: "never auto-apply — desk applies" (this package's own
 * brief).
 */
export async function runModeEvaluationJob(): Promise<ModeEvaluationRow[]> {
  const out: ModeEvaluationRow[] = []
  await asMarketReader(async (tx) => {
    const instruments = await rows<{ id: string; price_mode: string }>(tx, raw`select id::text, price_mode::text as price_mode from market.instrument_rule where effective_to is null or effective_to > ops.now()`)

    for (const ir of instruments) {
      const stats = await rows<{
        attested_listings: string
        active_buyers: string
        active_sellers: string
        rfqs_per_week: string
      }>(
        tx,
        raw`select
              (select count(*) from market.listing l where l.instrument_rule_id = ${ir.id}::uuid and l.state in ('attested','kyb_cleared','consent_precheck','listed')) as attested_listings,
              (select count(distinct s.buyer_tenant_id) from market.slice s join market.listing l on l.id = s.listing_id where l.instrument_rule_id = ${ir.id}::uuid) as active_buyers,
              (select count(distinct l.tenant_id) from market.listing l where l.instrument_rule_id = ${ir.id}::uuid and l.state = 'listed') as active_sellers,
              (select count(*) from market.rfq r where r.instrument_rule_id = ${ir.id}::uuid and r.opened_at > ops.now() - interval '7 days') as rfqs_per_week`,
      )
      const s = stats[0]
      if (!s) continue

      const quotes = await rows<{ price_per_unit: string }>(tx, raw`select q.price_per_unit::text as price_per_unit from market.quote q join market.rfq r on r.id = q.rfq_id where r.instrument_rule_id = ${ir.id}::uuid and q.state in ('revealed','accepted')`)
      const prices = quotes.map((q) => dec(q.price_per_unit))
      const mean = prices.length ? prices.reduce((a, b) => a.plus(b), dec(0)).div(prices.length) : dec(0)
      const dispersion = prices.length > 1 && !mean.isZero()
        ? prices.reduce((a, b) => a.plus(b.minus(mean).abs()), dec(0)).div(prices.length).div(mean).abs()
        : dec(0)

      const result = modeTrigger({
        attestedListings: parseInt(s.attested_listings, 10),
        activeBuyers: parseInt(s.active_buyers, 10),
        activeSellers: parseInt(s.active_sellers, 10),
        rfqsPerWeek: parseInt(s.rfqs_per_week, 10),
        quoteDispersionPct: dispersion,
        quartersBelow: 0,
      })

      const dispersionSql = dispersion.toFixed(4) // lint-fmt-allow: machine-precision SQL numeric literal
      await rows(
        tx,
        raw`insert into market.mode_evaluation (instrument_rule_id, as_of, attested_listings, active_buyers, active_sellers, rfqs_per_week, quote_dispersion_pct, recommended_mode, applied)
            values (${ir.id}::uuid, ops.now()::date, ${s.attested_listings}::int, ${s.active_buyers}::int, ${s.active_sellers}::int, ${s.rfqs_per_week}::int, ${dispersionSql}::numeric, ${result.recommended}::price_mode, false)`,
      )
      out.push({ instrumentRuleId: ir.id, recommendedMode: result.recommended, reason: result.reason })
    }
  })
  log.info('market_buyer.jobs.mode_evaluation', { instruments: out.length })
  return out
}
