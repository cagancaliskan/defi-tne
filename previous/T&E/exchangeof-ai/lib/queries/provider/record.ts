/* View-model for `/provider/record` (P5G-provider.md build item 4) — the provider's own
   record: days_to_consent (median + distribution), consents/refusals, refused classes in
   writing (`market.instrument_rule.refused_classes`), `failed_execution` events logged
   against this provider (20 §8 A7), and the offer-ladder rungs offered/declined — read-only,
   from the desk's own ledger (`desk.provider_record` / `desk.offer_ladder_entry`,
   0300_desk_provider.sql — P5-B's tables; this package never writes them). */
import { clock } from '@/lib/clock'
import { asProvider, asProviderStaff, primaryProviderKind, raw, rows, toIso } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface DaysToConsentStats {
  n: number
  median: number | null
  p10: number | null
  p90: number | null
}

export interface FailedExecutionExhibit {
  sliceId: string
  reason: string | null
  breachedAt: string | null
  resolvedAt: string | null
}

export interface InstrumentRefusedClasses {
  instrument: string
  region: string
  refusedClasses: string[]
}

export interface OfferLadderEntry {
  id: string
  rung: number
  ceilingUsd: string | null
  offeredAt: string | null
  declinedAt: string | null
  note: string | null
}

export interface ProviderRecord {
  providerKind: string | null
  daysToConsent: DaysToConsentStats
  consentedCount: number
  refusedCount: number
  refusedInWriting: InstrumentRefusedClasses[]
  failedExecutions: FailedExecutionExhibit[]
  offerLadder: OfferLadderEntry[]
  /** The business clock when this was read, ISO-Z. */
  observedAt: string
}

/** Exported for `tests/actions/provider/record.test.ts` — nearest-rank, no interpolation,
 *  same convention as `domain/index.assessPoint`'s own percentile method. */
export function percentile(sortedAsc: number[], p: number): number | null {
  if (sortedAsc.length === 0) return null
  const rank = Math.max(1, Math.ceil((p / 100) * sortedAsc.length))
  return sortedAsc[rank - 1]!
}

export async function providerRecord(session: AppSession): Promise<ProviderRecord> {
  const providerKind = await primaryProviderKind(session)
  if (!providerKind) {
    return { providerKind: null, daysToConsent: { n: 0, median: null, p10: null, p90: null }, consentedCount: 0, refusedCount: 0, refusedInWriting: [], failedExecutions: [], offerLadder: [], observedAt: clock().iso() }
  }

  // ::int on both counts: postgres.js returns int4 as a real number but int8 (the bare
  // count()) as a string — cast here, never Number() on the far side (lint:fmt bans it on
  // every lib/queries/** path; same fix as lib/queries/provider/carve-outs.ts's identical
  // bigint-vs-number mismatch, itself following P5-B's lib/queries/desk/friday.ts fix).
  const consentStats = await asProvider(session, (tx) =>
    rows<{ days: number[] | null; consented: number; refused: number }>(
      tx,
      raw`
        select array_agg(cr.days_to_consent order by cr.days_to_consent) filter (where cr.days_to_consent is not null) as days,
               count(*) filter (where cr.state = 'consented')::int as consented,
               count(*) filter (where cr.state = 'refused')::int as refused
          from market.consent_request cr
      `,
    ),
  ).then((r) => r[0] ?? { days: null, consented: 0, refused: 0 })

  const days = (consentStats.days ?? []).map(Number).sort((a, b) => a - b)

  // `failed_execution` logged against this provider (20 §3; 20 §8 A7): every slice a consent
  // request addressed to THIS provider tenant (market.v_provider_slice, 0016) that exited
  // as a failed execution, plus a failure reported while the window is still open (the
  // `execution_reported_failed` breach row `reportExecutionFailure` writes). The wave-2 read
  // required a breach row, so a slice failed through `failExecution` directly — the Nebius
  // exhibit — never showed.
  const failedExecutions = await asProvider(session, (tx) =>
    rows<{ slice_id: string; note: string | null; breached_at: unknown; resolved_at: unknown }>(
      tx,
      raw`
        select s.slice_id, b.note, coalesce(b.breached_at, s.exited_at) as breached_at, b.resolved_at
          from market.v_provider_slice s
          left join lateral (
            select sb.note, sb.breached_at, sb.resolved_at from market.sla_breach sb
             where sb.subject_type = 'slice' and sb.subject_ref = s.slice_id and sb.sla = 'execution_reported_failed'
             order by sb.breached_at desc limit 1
          ) b on true
         where s.state = 'failed_execution' or s.exit_reason = 'failed_execution' or b.breached_at is not null
         order by coalesce(b.breached_at, s.exited_at) desc nulls last
      `,
    ),
  )

  // The refused classes and the desk's offer ladder carry no tenant_id — a
  // system-context read, gated to this session's own resolved provider kind (see
  // lib/queries/provider/sql.ts's header note).
  const [refusedInWriting, offerLadder] = await asProviderStaff(session, async (tx) => {
    const rules = await rows<{ instrument: string; region: string; refused_classes: string[] }>(
      tx,
      raw`select distinct instrument::text as instrument, region, refused_classes
            from market.instrument_rule
           where provider = ${providerKind}::register.provider_kind
           order by instrument, region`,
    )

    const ladder = await rows<{ id: string; rung: number; ceiling_usd: string | null; offered_at: unknown; declined_at: unknown; note: string | null }>(
      tx,
      raw`select id, rung, ceiling_usd::text, offered_at, declined_at, note
            from desk.offer_ladder_entry where provider = ${providerKind}::register.provider_kind order by rung`,
    )

    return [rules, ladder] as const
  })

  return {
    providerKind,
    observedAt: clock().iso(),
    daysToConsent: { n: days.length, median: percentile(days, 50), p10: percentile(days, 10), p90: percentile(days, 90) },
    consentedCount: consentStats.consented,
    refusedCount: consentStats.refused,
    refusedInWriting: refusedInWriting.map((r) => ({ instrument: r.instrument, region: r.region, refusedClasses: r.refused_classes })),
    failedExecutions: failedExecutions.map((f) => ({ sliceId: f.slice_id, reason: f.note, breachedAt: toIso(f.breached_at as never), resolvedAt: toIso(f.resolved_at as never) })),
    offerLadder: offerLadder.map((o) => ({ id: o.id, rung: o.rung, ceilingUsd: o.ceiling_usd, offeredAt: toIso(o.offered_at as never), declinedAt: toIso(o.declined_at as never), note: o.note })),
  }
}
