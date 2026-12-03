/* lib/charts/for.ts — the one way a page gets chart data (charts spec §2.2, §2.4, §4.3, §7).

     chartFor(viewer, { id, key })       one series, for one viewer: the entitlement first
                                          (lib/charts/entitlement.ts `audienceFor`), then the one
                                          reader that audience is allowed, then the payload.
                                          A refusal reads nothing.
     indexOverlaysFor(viewer, key)        the Index page's two layers (the p10–p90 band and draft
                                          points; prints in window) from ONE read.
     activityFor(viewer, series)          "All <provider> transfers per week" over the primary's
                                          span, for a customer market seat that sees the chart.
     comparableFor(viewer, primary)       the series this viewer may put beside the primary.
     compareFor(viewer, codes, comparable) the compared payloads a URL's `cmp` names, each
                                          re-checked against `comparableFor`; unknown codes are
                                          dropped, never an error.
     capabilitiesFor(viewer, chart, …)    what the Technical island may offer (Technical, image,
                                          the stamp, the storage key, the band).

   WHAT NEVER HAPPENS HERE
     · A payload carries a key its point type does not name: every point was built by
       lib/charts/pick.ts in the reader, and the payload wraps them without touching them.
     · A value is computed. Points are published rows; events and spans are stored facts
       (a methodology version, a published revision, a suspension); candles and indicators are
       computed from the points on the other side (lib/charts/shape.ts, domain/indicators.ts).
     · A missing stamp is filled in. A series with no refreshed activity, no list rate or no
       provider is `not_found`, not a payload with a made-up `observedAt`.
     · SQL joins the index and the market. A view with both is composed in the browser from two
       separately authorised payloads (§7.3).

   Server-only: it reads the session's organisation, the licence and the database. */
import 'server-only'

import { epochDayOf } from '@/domain/clock/civil'
import type { InstrumentKind, ProviderKind } from '@/domain/enums'
import { INSTRUMENT_FOR_PROVIDER } from '@/lib/actions/market-seller/rules'
import { clock } from '@/lib/clock'
import type { Currency } from '@/lib/fmt/fmt-v0'
import { methodologyParams } from '@/lib/index/assessment'
import { decimalsFor, seriesUnit } from '@/lib/index/observations'
import { weeklyActivity } from '@/lib/queries/market-buyer/instruments'
import { fillWeeks } from '@/lib/queries/market/activity-weeks'
import {
  comparableSeries,
  fixingHistory,
  methodologyRecords,
  seriesEvents,
  seriesMeta,
  staffPoints,
  staffSessionOf,
  type HistoryReader,
  type SeriesMeta,
  type StaffSession,
} from '@/lib/queries/charts/index'
import { listRateSteps } from '@/lib/queries/charts/reference'
import { SERIES } from './catalogue'
import { audienceFor, isRefused, type Viewer } from './entitlement'
import { countPointOf } from './pick'
import { isoWeekStartOf, MIN_OBSERVATIONS, observationsOf } from './shape'
import { CHART_LIMITS } from './types'
import type {
  Audience,
  ChartCapabilities,
  ChartPayload,
  ChartResult,
  ChartSpan,
  ComparableSeries,
  CountPoint,
  FixingPoint,
  IsoDate,
  SeriesId,
  StaffPoint,
  StepPoint,
} from './types'
import { viewerKey } from './viewer-key'

// ── requests ──────────────────────────────────────────────────────────────────────────────

export type ChartRequest = { id: SeriesId; key: string; cap?: number; weeks?: number }

const NOT_FOUND = { ok: false, refused: 'not_found' } as const

/** The weekly activity reader's own ceiling (lib/queries/market-buyer/instruments.ts). */
const MAX_WEEKS = 520
const DEFAULT_WEEKS = 52

// ── the facts a payload is built from ─────────────────────────────────────────────────────

/** instrument → provider, the inverse of the market's `INSTRUMENT_FOR_PROVIDER` (one provider per
 *  instrument: `neocloud_top` is `together`). */
const PROVIDER_OF: Partial<Record<InstrumentKind, ProviderKind>> = Object.fromEntries(
  (Object.entries(INSTRUMENT_FOR_PROVIDER) as [ProviderKind, InstrumentKind][]).map(([provider, instrument]) => [instrument, provider]),
)

export function providerOf(instrument: InstrumentKind): ProviderKind | null {
  return PROVIDER_OF[instrument] ?? null
}

function currencyOf(c: string): Currency | null {
  return c === 'USD' || c === 'TRY' ? c : null
}

/** A suspended or de-listed span, from the series record (spec §6). Only the current state is
 *  stored, so a series restored from a suspension carries no span. */
export function spansOf(meta: Pick<SeriesMeta, 'suspendedOn' | 'delistedOn'>): ChartSpan[] {
  const spans: ChartSpan[] = []
  if (meta.suspendedOn) spans.push({ from: meta.suspendedOn, to: meta.delistedOn, kind: 'suspended' })
  if (meta.delistedOn) spans.push({ from: meta.delistedOn, to: null, kind: 'delisted' })
  return spans
}

type Facts = { code: string; name: string; instrument: InstrumentKind; region: string; provider: ProviderKind }

function factsOf(meta: SeriesMeta): Facts | null {
  const provider = providerOf(meta.instrument)
  return provider ? { code: meta.code, name: meta.name, instrument: meta.instrument, region: meta.region, provider } : null
}

function payloadOf<P>(
  id: SeriesId,
  f: Facts,
  audience: Audience,
  rest: Pick<ChartPayload<P>, 'unit' | 'decimals' | 'currency' | 'observedAt' | 'grain' | 'points' | 'events' | 'spans' | 'truncated' | 'windowDaysByVersion'>,
): ChartPayload<P> {
  return {
    id,
    code: f.code,
    name: f.name,
    instrument: f.instrument,
    region: f.region,
    provider: f.provider,
    audience,
    unit: rest.unit,
    decimals: rest.decimals,
    currency: rest.currency,
    method: SERIES[id].method,
    windowDaysByVersion: rest.windowDaysByVersion,
    observedAt: rest.observedAt,
    grain: rest.grain,
    points: rest.points,
    events: rest.events,
    spans: rest.spans,
    truncated: rest.truncated,
  }
}

/** The reader a viewer's history reads run as, or null for a viewer entitled to none. The
 *  entitlement decides (`audienceFor(v, 'index.fixing')`): a licensee and a verified customer
 *  read in their OWN tenant session, with their user id, so `index.v_series_history` makes the
 *  same decision a second time (0706, 0707); index staff and the regulator read as themselves. */
export function historyReaderOf(v: Viewer): HistoryReader | null {
  if (isRefused(audienceFor(v, 'index.fixing'))) return null
  if (v.kind === 'tenant') return { kind: 'tenant', tenantId: v.tenantId, userId: v.userId }
  if (v.kind === 'index') return { kind: 'index', userId: v.userId, role: v.role }
  if (v.kind === 'regulator') return { kind: 'regulator', userId: v.userId, role: v.role }
  return null
}

function staffOf(v: Viewer): StaffSession | null {
  return v.kind === 'index' || v.kind === 'regulator' ? staffSessionOf({ kind: v.kind, userId: v.userId, role: v.role }) : null
}

/** `methodologyParams(mv).windowDays` for each version in the points — read from the signed
 *  methodology record, which only an index or regulator seat may read. For a tenant the record
 *  is not readable, so the map is empty and nothing is said about the window (never a default
 *  presented as the record's). */
async function windowDays(staff: StaffSession | null, points: readonly { mv: string }[]): Promise<Record<string, number>> {
  if (!staff) return {}
  const versions = [...new Set(points.map((p) => p.mv))]
  const out: Record<string, number> = {}
  for (const m of await methodologyRecords(staff, versions)) out[m.version] = methodologyParams(m.version, m.params).windowDays
  return out
}

// ── the series ────────────────────────────────────────────────────────────────────────────

async function fixingChart(viewer: Viewer, audience: Audience, key: string, cap?: number): Promise<ChartResult<FixingPoint>> {
  const reader = historyReaderOf(viewer)
  // Unreachable after `audienceFor` granted an audience; refused the way a stranger is, never read.
  if (!reader) return { ok: false, refused: 'customers_only' }
  const staff = staffOf(viewer)
  const meta = await seriesMeta(key, staff ?? undefined)
  const f = meta && factsOf(meta)
  if (!meta || !f) return NOT_FOUND
  const { points, truncated } = await fixingHistory(reader, meta.id, cap)
  const unit = seriesUnit(meta.unit)
  return {
    ok: true,
    payload: payloadOf<FixingPoint>('index.fixing', f, audience, {
      unit,
      decimals: decimalsFor(unit),
      currency: currencyOf(meta.currency),
      observedAt: points[points.length - 1]?.publishedAt ?? meta.observedAt,
      grain: 'day',
      points,
      events: await seriesEvents(meta.code, points),
      spans: spansOf(meta),
      truncated,
      windowDaysByVersion: await windowDays(staff, points),
    }),
  }
}

type IndexOverlays = { staff: ChartResult<StaffPoint>; sample: ChartResult<CountPoint> }

async function indexOverlays(viewer: Viewer, audience: Audience, key: string, cap?: number): Promise<IndexOverlays> {
  const staff = staffOf(viewer)
  if (!staff) return { staff: { ok: false, refused: 'barrier' }, sample: { ok: false, refused: 'barrier' } }
  const meta = await seriesMeta(key, staff)
  const f = meta && factsOf(meta)
  if (!meta || !f) return { staff: NOT_FOUND, sample: NOT_FOUND }
  const { points, truncated } = await staffPoints(staff, meta.id, cap)
  const unit = seriesUnit(meta.unit)
  const last = points[points.length - 1]
  const observedAt = last ? (last.publishedAt ?? last.createdAt) : meta.observedAt
  const events = await seriesEvents(meta.code, points)
  const spans = spansOf(meta)
  return {
    staff: {
      ok: true,
      payload: payloadOf<StaffPoint>('index.point.staff', f, audience, {
        unit, decimals: decimalsFor(unit), currency: currencyOf(meta.currency), observedAt, grain: 'day', points, events, spans, truncated,
        windowDaysByVersion: await windowDays(staff, points),
      }),
    },
    sample: {
      ok: true,
      payload: payloadOf<CountPoint>('index.sample.staff', f, audience, {
        unit: 'count', decimals: 0, currency: null, observedAt, grain: 'day',
        // Prints in window, per computed day. A draft day's count is not final: `open`.
        points: points.map((p) => countPointOf({ t: p.t, c: p.n, open: p.publishedAt === null })),
        events, spans, truncated, windowDaysByVersion: {},
      }),
    },
  }
}

async function listRateChart(viewer: Viewer, audience: Audience, key: string): Promise<ChartResult<StepPoint>> {
  if (viewer.kind !== 'tenant') return { ok: false, refused: 'area' }
  const meta = await seriesMeta(key)
  const f = meta && factsOf(meta)
  if (!meta || !f) return NOT_FOUND
  const unit = seriesUnit(meta.unit)
  const points = await listRateSteps(viewer.ctx, meta.instrument, meta.region, unit, meta.currency, meta.dataClass)
  if (!points.length) return NOT_FOUND
  const observedAt = points.reduce((m, p) => (p.at > m ? p.at : m), points[0]!.at)
  return {
    ok: true,
    payload: payloadOf<StepPoint>('ref.list_rate', f, audience, {
      unit, decimals: decimalsFor(unit), currency: currencyOf(meta.currency), observedAt, grain: 'step', points, events: [], spans: [], truncated: false, windowDaysByVersion: {},
    }),
  }
}

/** ISO weeks from the week of `first` to the week of `today`, inclusive, within the reader's
 *  ceiling. */
export function weeksSpanning(first: IsoDate | null, today: IsoDate): number {
  if (!first) return DEFAULT_WEEKS
  const span = Math.floor((epochDayOf(isoWeekStartOf(today)) - epochDayOf(isoWeekStartOf(first))) / 7) + 1
  return Math.min(Math.max(span, 1), MAX_WEEKS)
}

async function activityChart(viewer: Viewer, audience: Audience, f: Facts, weeks: number): Promise<ChartResult<CountPoint>> {
  if (viewer.kind !== 'tenant') return { ok: false, refused: 'area' }
  const today = clock().today()
  const n = Math.min(Math.max(Math.trunc(weeks) || DEFAULT_WEEKS, 1), MAX_WEEKS)
  const a = await weeklyActivity(viewer.ctx, f.provider, n)
  // Never a made-up stamp: a view the nightly refresh has not materialised yet has no chart.
  if (!a.refreshedAt) return NOT_FOUND
  const current = isoWeekStartOf(today)
  /* A week withheld by the k-rule, and since 0051 the week still open (SECURITY-R2 SEC2-043), has
     no count: it gets no point, so the Technical pane draws a gap there (model.ts reads a missing
     week as null) — never a zero, and never `countPointOf` throwing on a null count, which took
     `/series/[id]?chart=technical` down for any week the rule withheld. The open week's sentence
     (`market-common.activity.openWeekCount`) is B1-R's. */
  const points = fillWeeks(a.points, n, today)
    .filter((w) => w.slicesExecuted !== null)
    .map((w) => countPointOf({ t: w.weekStart, c: w.slicesExecuted, open: w.weekStart >= current }))
  if (!points.length) return NOT_FOUND
  return {
    ok: true,
    payload: payloadOf<CountPoint>('market.activity.count', f, audience, {
      unit: 'count', decimals: 0, currency: null, observedAt: a.refreshedAt, grain: 'week', points, events: [], spans: [], truncated: false, windowDaysByVersion: {},
    }),
  }
}

export function chartFor(viewer: Viewer, req: { id: 'index.fixing'; key: string; cap?: number }): Promise<ChartResult<FixingPoint>>
export function chartFor(viewer: Viewer, req: { id: 'index.point.staff'; key: string; cap?: number }): Promise<ChartResult<StaffPoint>>
export function chartFor(viewer: Viewer, req: { id: 'index.sample.staff'; key: string; cap?: number }): Promise<ChartResult<CountPoint>>
export function chartFor(viewer: Viewer, req: { id: 'market.activity.count'; key: string; weeks?: number }): Promise<ChartResult<CountPoint>>
export function chartFor(viewer: Viewer, req: { id: 'ref.list_rate'; key: string }): Promise<ChartResult<StepPoint>>
export async function chartFor(viewer: Viewer, req: ChartRequest): Promise<ChartResult<unknown>> {
  const e = audienceFor(viewer, req.id)
  if (isRefused(e)) return { ok: false, refused: e.refused }
  switch (req.id) {
    case 'index.fixing':
      return fixingChart(viewer, e, req.key, req.cap)
    case 'index.point.staff':
      return (await indexOverlays(viewer, e, req.key, req.cap)).staff
    case 'index.sample.staff':
      return (await indexOverlays(viewer, e, req.key, req.cap)).sample
    case 'ref.list_rate':
      return listRateChart(viewer, e, req.key)
    case 'market.activity.count': {
      const meta = await seriesMeta(req.key)
      const f = meta && factsOf(meta)
      if (!f) return NOT_FOUND
      return activityChart(viewer, e, f, req.weeks ?? DEFAULT_WEEKS)
    }
  }
}

/** The Index page's band-and-drafts layer and its prints-in-window pane, from one read. */
export async function indexOverlaysFor(viewer: Viewer, key: string, cap?: number): Promise<IndexOverlays> {
  const e = audienceFor(viewer, 'index.point.staff')
  if (isRefused(e)) return { staff: { ok: false, refused: e.refused }, sample: { ok: false, refused: e.refused } }
  return indexOverlays(viewer, e, key, cap)
}

/** "All <provider> transfers per week" from the primary's first published week to today's. */
export async function activityFor(viewer: Viewer, series: ChartPayload<FixingPoint>): Promise<ChartResult<CountPoint>> {
  const e = audienceFor(viewer, 'market.activity.count')
  if (isRefused(e)) return { ok: false, refused: e.refused }
  const f: Facts = { code: series.code, name: series.name, instrument: series.instrument, region: series.region, provider: series.provider }
  return activityChart(viewer, e, f, weeksSpanning(series.points[0]?.t ?? null, clock().today()))
}

// ── compare ───────────────────────────────────────────────────────────────────────────────

/** Every other series this viewer may read, with its last two published days — server-filtered
 *  (§7.3): read in the viewer's own session, so it cannot name a series or a day the viewer may
 *  not see. Empty for a viewer with no history. */
export async function comparableFor(viewer: Viewer, primary: Pick<ChartPayload<FixingPoint>, 'code'>): Promise<ComparableSeries[]> {
  const reader = historyReaderOf(viewer)
  if (!reader) return []
  const out: ComparableSeries[] = []
  for (const r of await comparableSeries(reader)) {
    if (r.code === primary.code) continue
    const provider = providerOf(r.instrument)
    if (!provider) continue
    out.push({ code: r.code, name: r.name, instrument: r.instrument, provider, unit: seriesUnit(r.unit), currency: currencyOf(r.currency), last: r.last, prev: r.prev })
  }
  return out
}

/** The compared payloads for a URL's `cmp` codes, in the URL's order: each must be one of
 *  `comparable` (what `comparableFor` returned for this viewer), at most three, no repeats. An
 *  unknown or refused code is dropped, never an error (the URL is the reader's to edit). */
export async function compareFor(viewer: Viewer, codes: readonly string[], comparable: readonly ComparableSeries[]): Promise<ChartPayload<FixingPoint>[]> {
  const allowed = new Set(comparable.map((c) => c.code))
  const wanted = [...new Set(codes)].filter((c) => allowed.has(c)).slice(0, CHART_LIMITS.compare)
  const out: ChartPayload<FixingPoint>[] = []
  for (const code of wanted) {
    const r = await chartFor(viewer, { id: 'index.fixing', key: code })
    if (r.ok) out.push(r.payload)
  }
  return out
}

// ── capabilities ──────────────────────────────────────────────────────────────────────────

/** What the island may offer this viewer on this chart (spec C14, §3.3.1, Q2):
 *    technical  the chart has ≥ 6 published days (C11) — any entitled viewer (Q2), a verified
 *               customer included (founder answer 1);
 *    snapshot   Save and Copy image: a history licensee on the series page only — never a
 *               verified customer without a licence (Q-F7: the stamped image is licensed) — never with a
 *               staff or sample layer present, so never on the Index page (C14) — and only when
 *               the organisation's name is known, because every image carries it;
 *    viewerKey  the storage key for a signed-in viewer who has a chart; null otherwise;
 *    band       the p10–p90 layer: the Index page, with the staff payload present. */
export function capabilitiesFor(viewer: Viewer, chart: ChartResult<FixingPoint>, opts: { surface: 'series' | 'index'; band?: boolean }): ChartCapabilities {
  if (!chart.ok) return { technical: false, snapshot: false, stamp: null, viewerKey: null, band: false }
  const snapshot = opts.surface === 'series' && viewer.kind === 'tenant' && chart.payload.audience === 'licensee' && viewer.orgName !== ''
  return {
    technical: observationsOf(chart.payload.points) >= MIN_OBSERVATIONS,
    snapshot,
    stamp: snapshot && viewer.kind === 'tenant' ? { licensedTo: viewer.orgName } : null,
    viewerKey: viewer.kind === 'tenant' || viewer.kind === 'index' || viewer.kind === 'regulator' ? viewerKey(viewer.userId) : null,
    band: opts.surface === 'index' && opts.band === true,
  }
}
