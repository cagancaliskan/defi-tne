/* The public surfaces: the in-app series page and /api/v1/index/* (05 §5; 20 §9; 04 §8.5).

   What may leave the barrier is fixed by three views, all over 0702's headline columns — value,
   unit, n, pairs, counterparties, rank mix, attribution, methodology version, UTC stamp — never a
   party, never a percentile, never an input row: `index.v_series_history` (0706, 0707),
   `index.v_licensed_history` (0707) and `index.published_revision` (0702, the restatement feed).

   THE DATABASE DECIDES WHO READS WHICH DAYS (CHARTS-SPEC §2.4 M-1; founder answer 1, 25 Sep
   2026). Which rows a reader gets is decided by the SESSION it opens and the VIEW it names, not by
   a WHERE clause here:

     view                  every published day to                  everyone else
     v_series_history      app_index, app_regulator, a licensed    the latest day and the latest
       (the SCREEN)        organisation, a PERSON of a verified    unflagged day of each series
                           customer organisation (T1+, not
                           suspended)
     v_licensed_history    a licensed organisation (app_tenant     nothing (0 rows; no grant for
       (the API)           only) — the licence alone               staff, index or regulator)

     currentHeadline, publishedSeries   `asPublicReader` (app_tenant, NULL tenant) on
                                         v_series_history: the free current-day headline — the
                                         latest rows are visible to every session;
     history(tenantId, userId, key)      `asTenant` for the caller's own organisation on
                                         v_licensed_history: every day when it is licensed,
                                         nothing when it is not — a verified customer's screen
                                         access does not open the machine feed (Q-F7);
     pointOn(reader, key, date)          the day from v_licensed_history, the current day
                                         (`isCurrent`) from v_series_history; `asTenant` for a
                                         tenant reader, `asPublicReader` otherwise;
     hasHistoryLicence                   the caller's own licence rows (RLS), the same test
                                         `index.history_licensed()` makes in the database.

   The routes still check the licence first and answer 402 (05 §5; F-2b: before any other day is
   read), and refuse an impersonated or held session the same way (lib/index/api.ts
   `licenceSeatOf`). The view is the second lock, not the first. The chart readers
   (lib/queries/charts/**) read v_series_history and never v_licensed_history
   (tests/perimeter/charts-readers.test.ts pins both halves). */
import type { LicenceTier } from '@/domain/enums'
import { asPublicReader, asTenant, raw, rows, type Tx } from './sql'

export type PublicPoint = {
  id: string
  code: string
  displayName: string
  instrument: string
  region: string
  dataClass: string
  tenorBucket: string
  unit: string
  seriesState: string
  suspendedAt: string | null
  delistedAt: string | null
  asOf: string
  revisionNo: number
  value: string | null
  currency: string
  nTx: number
  nPairs: number
  counterparties: number
  basisComposition: Record<string, string>
  flagged: boolean
  flagReason: string | null
  attribution: { pricing?: string; mix?: string; composition?: string; previous_as_of?: string | null }
  methodologyVersion: string
  publishedAt: string
  revisedAt: string | null
}

const COLS = raw`h.id::text, h.code, h.display_name as "displayName", h.instrument::text as instrument, h.region, h.data_class as "dataClass",
  h.tenor_bucket as "tenorBucket", h.unit, h.series_state::text as "seriesState",
  to_char(h.suspended_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "suspendedAt",
  to_char(h.delisted_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "delistedAt",
  to_char(h.as_of, 'YYYY-MM-DD') as "asOf", h.revision_no as "revisionNo", h.value::text as value, h.currency,
  h.n_tx as "nTx", h.n_pairs as "nPairs", h.counterparty_count as counterparties, h.basis_composition as "basisComposition",
  h.flagged, h.flag_reason as "flagReason", h.attribution, h.methodology_version as "methodologyVersion",
  to_char(h.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "publishedAt",
  to_char(h.revised_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "revisedAt"`

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function keyFilter(key: string) {
  return UUID.test(key) ? raw`h.series_id = ${key}::uuid` : raw`h.code = ${key}`
}

/* `v_series_history` already holds one row per (series, day) — the latest published revision —
   so `order by h.as_of desc` is the latest day; `revision_no desc` stays as the tie-break the
   headline has always used. */
async function latestIn(tx: Tx, key: string): Promise<PublicPoint | null> {
  const got = await rows<PublicPoint>(
    tx,
    raw`select ${COLS} from index.v_series_history h where ${keyFilter(key)} order by h.as_of desc, h.revision_no desc limit 1`,
  )
  return got[0] ?? null
}

/** The current-day headline: the latest revision of the latest published day. */
export function currentHeadline(key: string): Promise<PublicPoint | null> {
  return asPublicReader((tx) => latestIn(tx, key))
}

/** Who is asking for a day: the caller's own organisation (and seat), or nobody. */
export type HistoryReader = { tenantId: string; userId: string | null } | null

/** One published day (latest revision), plus whether it IS the current-day headline. Read in the
 *  reader's own tenant session from `v_licensed_history`, so the database answers a day only to a
 *  licensed organisation — never to a verified customer on the strength of the screen (M-1,
 *  Q-F7). The current day is the route's to answer free (`answerPointOn`); `isCurrent` compares
 *  against the free headline. */
export function pointOn(reader: HistoryReader, key: string, asOf: string): Promise<{ point: PublicPoint | null; isCurrent: boolean }> {
  const read = async (tx: Tx) => {
    const got = await rows<PublicPoint>(
      tx,
      raw`select ${COLS} from index.v_licensed_history h where ${keyFilter(key)} and h.as_of = ${asOf}::date order by h.revision_no desc limit 1`,
    )
    const latest = await latestIn(tx, key)
    return { point: got[0] ?? null, isCurrent: !!latest && !!got[0] && latest.asOf === got[0].asOf }
  }
  return reader ? asTenant(reader.tenantId, reader.userId, read) : asPublicReader(read)
}

/* Every series that has a published day, at its own current day — the free tier's headline
   for all of them at once, which is what the signed-out landing shows.

   It is the same view, the same role and the same columns as `currentHeadline`: whatever is
   safe to show a stranger for one series is safe for the list of them, and the view is what
   decides that, not this function. `distinct on (h.series_id)` takes the latest day (the view
   already holds the latest revision of each day).

   NOT LIMITED, deliberately. A landing page that silently showed the first few of a longer
   list would be claiming the venue publishes less than it does; the venue publishes what it
   publishes, and that is the number the page should carry. */
export function publishedSeries(): Promise<PublicPoint[]> {
  return asPublicReader((tx) =>
    rows<PublicPoint>(
      tx,
      raw`select * from (
            select distinct on (h.series_id) ${COLS} from index.v_series_history h
             order by h.series_id, h.as_of desc, h.revision_no desc
          ) d order by d.code`,
    ),
  )
}

/** Every published day, latest revision per day, newest first — in the CALLER's tenant session
 *  on `v_licensed_history`, so an organisation without a history licence gets nothing, whatever
 *  the route checked and whether or not its people see the chart on screen (M-1, Q-F7). Licensed
 *  (the route answers 402 first). */
export function history(tenantId: string, userId: string | null, key: string, limit = 400): Promise<PublicPoint[]> {
  return asTenant(tenantId, userId, (tx) =>
    rows<PublicPoint>(
      tx,
      raw`select ${COLS} from index.v_licensed_history h where ${keyFilter(key)}
           order by h.as_of desc, h.revision_no desc limit ${limit}`,
    ),
  )
}

export type Restatement = { id: string; code: string; unit: string; asOf: string; oldValue: string | null; newValue: string | null; currency: string; reason: string; publishedAt: string; methodologyVersion: string }

export function restatements(limit = 200): Promise<Restatement[]> {
  return asPublicReader((tx) =>
    rows<Restatement>(
      tx,
      raw`select r.id::text, r.code, r.unit, to_char(r.as_of, 'YYYY-MM-DD') as "asOf", r.old_value::text as "oldValue", r.new_value::text as "newValue",
                 r.currency, r.reason, to_char(r.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "publishedAt",
                 r.methodology_version as "methodologyVersion"
            from index.published_revision r order by r.published_at desc limit ${limit}`,
    ),
  )
}

export const HISTORY_TIERS: readonly LicenceTier[] = ['terminal', 'feed', 'redistribution', 'settlement']

/** True when the tenant holds an active, in-date licence that includes history. */
export function hasHistoryLicence(tenantId: string, userId: string | null): Promise<boolean> {
  return asTenant(tenantId, userId, async (tx) => {
    const got = await rows<{ n: number }>(
      tx,
      raw`select count(*)::int as n from index.licence l
           where l.tenant_id = ${tenantId}::uuid and l.active
             and l.kind in ('terminal', 'feed', 'redistribution', 'settlement')
             and (l.starts_on is null or l.starts_on <= ops.now()::date)
             and (l.ends_on is null or l.ends_on >= ops.now()::date)`,
    )
    return (got[0]?.n ?? 0) > 0
  })
}
