/* lib/queries/charts/index.ts — the index readers behind every chart (charts spec §2.5).

   ONE READER PER (SERIES, AUDIENCE), EXPLICIT COLUMNS, FIXED SESSIONS. Which rows a reader gets
   is decided by the session it opens, and the session is fixed by the reader, never by a caller:

     fixingHistory, tenant        `asTenant` (the reader's own organisation AND user) on
                                  `v_series_history` — the view returns every day only to a
                                  licensed organisation (0706) or to a person of a verified
                                  customer organisation (0707), and lib/charts/entitlement.ts
                                  made the same decision in the same request — one reader for
                                  the `licensee` and the `customer` audience;
     fixingHistory, index /       `asReader` (app_index / app_regulator) on the same view;
       regulator
     staffPoints                  `asReader` on the series points themselves: drafts, revisions
                                  and the window's p10/p90 — index and regulator ONLY;
     seriesMeta, seriesEvents     the anonymous reader on the public views (the latest row, the
                                  restatement feed), or `asReader` for a series that has no
                                  published day yet (index and regulator only);
     comparableSeries             the viewer's own session on `v_series_history`, so the list can
                                  only name series and days that viewer may read;
     chartableSeriesIn            the CALLER's existing tenant session (no session of its own):
                                  which of the given codes this session could chart — codes in,
                                  codes out, never a value.

   NEVER `v_licensed_history` (0707): that view is the history API's door, the licence alone. The
   screen reads `v_series_history` (tests/perimeter/charts-readers.test.ts).

   There is no staff reader: a desk, compliance or ops seat is refused before any read (C10), and
   `asOperatingSide` is never used here — its own contract says "never index.*".

   NOTHING IS SPREAD. Every column is named and aliased to the payload key it becomes, and every
   row goes through lib/charts/pick.ts (`pickExact`), so a column added to a view — a percentile,
   a party, the rank mix, the attribution — can never reach a payload by accident. The chart
   readers never select `basis_composition` or `attribution`; only `staffPoints` names the p10 and
   p90 columns. THE ONE PREDICATE: a published day is a value and at least one transaction
   (`value is not null and n_tx > 0`, lib/charts/shape.ts `isPublished`, A5).

   Server-only. */
import 'server-only'

import { sql as dsql } from 'drizzle-orm'

import type { InstrumentKind } from '@/domain/enums'
import { fixingPointOf, staffPointOf } from '@/lib/charts/pick'
import { MIN_OBSERVATIONS } from '@/lib/charts/shape'
import type { ChartEvent, FixingPoint, IsoDate, IsoZ, StaffPoint } from '@/lib/charts/types'
import { asPublicReader, asReader, asTenant, raw, rows, type Tx } from '@/lib/queries/index/sql'

// ── who reads ─────────────────────────────────────────────────────────────────────────────

/** A tenant seat that sees the chart — a history licensee or a verified customer. `userId` is
 *  required: the database opens the verified path only to a session that carries a person. */
export type TenantReader = { kind: 'tenant'; tenantId: string; userId: string }
export type IndexReader = { kind: 'index'; userId: string; role: string | null }
export type RegulatorReader = { kind: 'regulator'; userId: string; role: string | null }
/** A reader entitled to every published day (lib/charts/entitlement.ts `audienceFor`). */
export type HistoryReader = TenantReader | IndexReader | RegulatorReader

/** An index or regulator seat, in the shape `asReader` takes. */
export type StaffSession = { userId: string; role: string | null; orgType: 'benchmark_admin' | 'regulator_readonly' }

/** The session a history reader's queries run in. Fixed per reader kind, never chosen by a caller. */
function asHistoryReader<T>(r: HistoryReader, fn: (tx: Tx) => Promise<T>): Promise<T> {
  switch (r.kind) {
    case 'tenant':
      return asTenant(r.tenantId, r.userId, fn)
    case 'index':
      return asReader({ userId: r.userId, role: r.role, orgType: 'benchmark_admin' }, fn)
    case 'regulator':
      return asReader({ userId: r.userId, role: r.role, orgType: 'regulator_readonly' }, fn)
  }
}

export function staffSessionOf(r: IndexReader | RegulatorReader): StaffSession {
  return { userId: r.userId, role: r.role, orgType: r.kind === 'index' ? 'benchmark_admin' : 'regulator_readonly' }
}

// ── columns ───────────────────────────────────────────────────────────────────────────────

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A series is named by its code or its id — the same rule as lib/queries/index/public.ts. */
function historyKey(key: string) {
  return UUID.test(key) ? raw`h.series_id = ${key}::uuid` : raw`h.code = ${key}`
}

function seriesKey(key: string) {
  return UUID.test(key) ? raw`s.id = ${key}::uuid` : raw`s.code = ${key}`
}

/** `FixingPoint`'s keys, from `v_series_history` (alias h). The eight columns and the one alias
 *  each — nothing else is selected. */
const FIXING_COLS = dsql.raw(`to_char(h.as_of, 'YYYY-MM-DD') as t, h.value::text as v, h.n_tx as n, h.counterparty_count as cp,
  h.n_pairs as pairs, h.flagged,
  to_char(h.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "publishedAt",
  to_char(h.revised_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "revisedAt",
  h.methodology_version as mv`)

/** Rows (newest first, at most cap + 1) → the points (ascending) and whether older days exist. */
function capped<P>(newestFirst: readonly object[], cap: number, of: (row: object) => P | null): { points: P[]; truncated: boolean } {
  const truncated = newestFirst.length > cap
  const kept = truncated ? newestFirst.slice(0, cap) : newestFirst
  const points: P[] = []
  for (let i = kept.length - 1; i >= 0; i--) {
    const p = of(kept[i]!)
    if (p !== null) points.push(p)
  }
  return { points, truncated }
}

/** At most 1,830 daily points (five years, ~95 KB of flight payload; spec §2.5). */
export const DAILY_CAP = 1830

function capOf(cap: number): number {
  return Number.isInteger(cap) && cap > 0 ? Math.min(cap, DAILY_CAP) : DAILY_CAP
}

// ── index.fixing ──────────────────────────────────────────────────────────────────────────

export type FixingHistory = { points: FixingPoint[]; truncated: boolean }

/** Every published day the reader may see, ascending, capped at the newest `cap`. */
export function fixingHistory(v: HistoryReader, key: string, cap = DAILY_CAP): Promise<FixingHistory> {
  const n = capOf(cap)
  return asHistoryReader(v, async (tx) => {
    const got = await rows<object>(
      tx,
      raw`select ${FIXING_COLS} from index.v_series_history h
           where ${historyKey(key)} and h.value is not null and h.n_tx > 0
           order by h.as_of desc limit ${n + 1}`,
    )
    return capped(got, n, fixingPointOf)
  })
}

// ── index.point.staff (index and regulator only) ──────────────────────────────────────────

export type StaffHistory = { points: StaffPoint[]; truncated: boolean }

/** Every computed day — published or draft — at its latest revision, with the window's p10/p90.
 *  Behind the barrier: the session is app_index or app_regulator, and nothing else reads it. */
export function staffPoints(session: StaffSession, key: string, cap = DAILY_CAP): Promise<StaffHistory> {
  const n = capOf(cap)
  return asReader(session, async (tx) => {
    const got = await rows<object>(
      tx,
      raw`select d.t, d.v, d.n, d.cp, d.pairs, d.flagged, d."publishedAt", d."revisedAt", d.mv, d."createdAt", d.lo, d.hi from (
            select distinct on (p.as_of)
                   to_char(p.as_of, 'YYYY-MM-DD') as t, p.value::text as v, p.n_tx as n,
                   (select count(distinct x.party)::int
                      from index.series_point_input i
                      join index.market_reference r on r.id = i.market_reference_id
                      cross join lateral (values (r.seller_tenant_id), (r.buyer_tenant_id)) as x(party)
                     where i.series_point_id = p.id and i.included and x.party is not null) as cp,
                   p.n_pairs as pairs, p.flagged,
                   to_char(p.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "publishedAt",
                   to_char(p.revised_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "revisedAt",
                   p.methodology_version as mv,
                   to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
                   p.value_p10::text as lo, p.value_p90::text as hi
              from index.series_point p
              join index.series s on s.id = p.series_id
             where ${seriesKey(key)}
             order by p.as_of desc, p.revision_no desc
          ) d order by d.t desc limit ${n + 1}`,
    )
    return capped(got, n, staffPointOf)
  })
}

// ── the series itself ─────────────────────────────────────────────────────────────────────

export type SeriesMeta = {
  id: string
  code: string
  name: string
  instrument: InstrumentKind
  region: string
  dataClass: string
  /** index.series.unit as stored (lib/index/observations.ts `seriesUnit` resolves it). */
  unit: string
  currency: string
  state: string
  /** YYYY-MM-DD, UTC. */
  suspendedOn: IsoDate | null
  delistedOn: IsoDate | null
  /** The latest publication's UTC stamp; for a series with no published day (index and
   *  regulator only), when the series record was created. */
  observedAt: IsoZ
}

const META_COLS = dsql.raw(`h.series_id::text as id, h.code, h.display_name as name, h.instrument::text as instrument, h.region,
  h.data_class as "dataClass", h.unit,
  h.currency, h.series_state::text as state,
  to_char(h.suspended_at at time zone 'UTC', 'YYYY-MM-DD') as "suspendedOn",
  to_char(h.delisted_at at time zone 'UTC', 'YYYY-MM-DD') as "delistedOn",
  to_char(h.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "observedAt"`)

const SERIES_META_COLS = dsql.raw(`s.id::text as id, s.code, s.display_name as name, s.instrument::text as instrument, s.region,
  s.data_class as "dataClass", s.unit,
  s.currency, s.state::text as state,
  to_char(s.suspended_at at time zone 'UTC', 'YYYY-MM-DD') as "suspendedOn",
  to_char(s.delisted_at at time zone 'UTC', 'YYYY-MM-DD') as "delistedOn",
  to_char(coalesce(
    (select max(p.published_at) from index.series_point p where p.series_id = s.id and p.published_at is not null),
    s.created_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "observedAt"`)

/** The series a key names, from its latest published row — what a stranger may read, so it is
 *  read as the anonymous reader. Null when the key names no published series. With `staff` (an
 *  index or regulator seat), the series record itself, so a series with no published day yet
 *  still has a chart page behind the barrier. */
export async function seriesMeta(key: string, staff?: StaffSession): Promise<SeriesMeta | null> {
  if (staff) {
    const got = await asReader(staff, (tx) => rows<SeriesMeta>(tx, raw`select ${SERIES_META_COLS} from index.series s where ${seriesKey(key)} limit 1`))
    return got[0] ?? null
  }
  const got = await asPublicReader((tx) =>
    rows<SeriesMeta>(
      tx,
      raw`select ${META_COLS} from index.v_series_history h
           where ${historyKey(key)} and h.value is not null and h.n_tx > 0
           order by h.as_of desc limit 1`,
    ),
  )
  return got[0] ?? null
}

/** Methodology windows by version (`params` of the signed methodology), for an index or
 *  regulator seat — the only runtime roles holding a grant on the methodology record. */
export async function methodologyRecords(staff: StaffSession, versions: readonly string[]): Promise<{ version: string; params: Record<string, unknown> | null }[]> {
  if (!versions.length) return []
  const wanted = new Set(versions)
  // A handful of signed versions exist; read them all and keep the ones the points name.
  const got = await asReader(staff, (tx) =>
    rows<{ version: string; params: Record<string, unknown> | null }>(tx, raw`select m.version, m.params from index.methodology m order by m.version`),
  )
  return got.filter((m) => wanted.has(m.version))
}

/** A methodology change on the first published day under each new version (spec §6: the line
 *  breaks, candles split, indicators reset). Pure: computed from the points the reader was sent,
 *  so an event can never name a day outside the entitlement. */
export function methodologyChanges(points: readonly Pick<FixingPoint, 't' | 'mv'>[]): ChartEvent[] {
  const out: ChartEvent[] = []
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    if (a.mv !== b.mv) out.push({ t: b.t, kind: 'methodology_change', version: b.mv })
  }
  return out
}

/** The events on a payload's days: each methodology change (from the points) and each published
 *  revision of one of those days, with its published reason (`index.published_revision`, the
 *  restatement feed — public by rule, 04 §8.5). Ascending by day. */
export async function seriesEvents(code: string, points: readonly Pick<FixingPoint, 't' | 'mv'>[]): Promise<ChartEvent[]> {
  const days = new Set(points.map((p) => p.t))
  const revisions = days.size
    ? await asPublicReader((tx) =>
        rows<{ t: string; reason: string | null }>(
          tx,
          raw`select to_char(r.as_of, 'YYYY-MM-DD') as t, r.reason from index.published_revision r
               where r.code = ${code} order by r.as_of, r.published_at`,
        ),
      )
    : []
  const events: ChartEvent[] = [...methodologyChanges(points)]
  for (const r of revisions) if (days.has(r.t)) events.push({ t: r.t, kind: 'revision', reason: r.reason })
  return events.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0))
}

// ── comparable series ─────────────────────────────────────────────────────────────────────

export type ComparableRow = {
  code: string
  name: string
  instrument: InstrumentKind
  unit: string
  currency: string
  last: FixingPoint
  prev: FixingPoint | null
}

/** Every series the reader may read, with its last two published days — read in the reader's
 *  own session, so the list can only name what that session may see. A tenant that sees the
 *  chart, index and regulator only (a refused viewer has no chart to compare against). */
export function comparableSeries(v: HistoryReader): Promise<ComparableRow[]> {
  return asHistoryReader(v, async (tx) => {
    const got = await rows<Record<string, unknown> & { code: string; name: string; instrument: string; unit: string; currency: string }>(
      tx,
      raw`select d.code, d.name, d.instrument, d.unit, d.currency, d.t, d.v, d.n, d.cp, d.pairs, d.flagged, d."publishedAt", d."revisedAt", d.mv from (
            select h.code, h.display_name as name, h.instrument::text as instrument, h.unit, h.currency, ${FIXING_COLS},
                   (row_number() over (partition by h.series_id order by h.as_of desc))::int as rn
              from index.v_series_history h
             where h.value is not null and h.n_tx > 0
          ) d where d.rn <= 2 order by d.code, d.rn`,
    )
    // Ordered by code, then newest first: a series' first row is its last day, its second the
    // day before.
    const out: ComparableRow[] = []
    for (const r of got) {
      const p = fixingPointOf(r)
      if (!p) continue
      const cur = out[out.length - 1]
      if (!cur || cur.code !== r.code) {
        out.push({ code: r.code, name: r.name, instrument: r.instrument as InstrumentKind, unit: r.unit, currency: r.currency, last: p, prev: null })
      } else if (cur.prev === null) {
        cur.prev = p
      }
    }
    return out
  })
}

// ── which series could be charted (the chart links, decisions A-CA3) ──────────────────────

/** Which of `codes` this session could chart: at least six published days (`value is not null
 *  and n_tx > 0`, A5) whose values vary (`chartable()`, lib/ui/observations.ts).
 *
 *  Run in the CALLER's existing tenant session — the Market workspace's, the activity sheet's,
 *  the commitment page's — so no new `withSession` is opened, and the answer is the database's:
 *  a session `v_series_history` does not open to history sees at most two days per series and
 *  gets the empty set. It selects the code alone and returns codes only, never a value, a count
 *  or a day (tests/perimeter/charts-readers.test.ts). Call it only for a viewer
 *  `chartLinkable()` admits; for anyone else the link is not drawn and nothing is read. */
export async function chartableSeriesIn(tx: Tx, codes: readonly string[]): Promise<Set<string>> {
  // Drizzle expands a JS array into a parameter LIST, never a Postgres array (lib/queries/thread.ts
  // measured it), so the codes travel as one comma-joined string. A series code never holds a comma
  // (`TE.<instrument>.<region>.<class>.<tenor>`); one that did is not a code and is dropped.
  const wanted = [...new Set(codes)].filter((c) => c !== '' && !c.includes(','))
  if (!wanted.length) return new Set()
  const got = await rows<{ code: string }>(
    tx,
    raw`select h.code from index.v_series_history h
         where h.code = any(string_to_array(${wanted.join(',')}, ',')::text[]) and h.value is not null and h.n_tx > 0
         group by h.code having count(*) >= ${MIN_OBSERVATIONS} and count(distinct h.value) >= 2`,
  )
  return new Set(got.map((r) => r.code))
}
