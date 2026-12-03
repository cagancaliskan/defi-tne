/* The `fx_ingest` job — daily at 06:30 UTC (vercel.json); migration 1013 gives it its job-kind slot, migration 0210 its
   tables. Round 4 · Part 3 · Stage A, lane L6 (ADR-0017 §3 decision 11; plan "PART 3", "FX (live-ready in stage A)";
   CONNECT LIST row 11).

   WHAT IT DOES, in order, on every run:
     1. OBSERVE. Read the Central Bank of the Republic of Türkiye's latest bulletin (`today.xml`) and the ECB's reference
        rates through the FEED (adapters/real/fx — the one network path, no key) and file what each PUBLISHED, once, in
        `register.fx_observation`. A figure already filed is left alone (ON CONFLICT DO NOTHING): the first reading stands.
     2. CATCH UP. A run that failed, or a day the job missed, is not a hole in the books: for the five days before the
        bulletin it asks the archive for every weekday it has no observation of (a 404 is a holiday and says so), and asks
        the ECB's 90-day file when the cross-check needs a day the daily file does not carry. `pnpm fx backfill` is the
        same walk over a longer range.
     3. DECIDE. For every bulletin in that window with no rate of record yet, choose the RATE OF RECORD under the
        accountant's policy (founder F10, pending; domain/fx/record.ts: FX_RECORD_SOURCE / FX_RECORD_KIND / FX_RECORD_DAY,
        defaults `tcmb`, `buying`, `same_day`): the policy's figure, USD/TRY, filed in `register.fx_rate` under the day
        the policy names, citing the observation it came from and the policy that chose it.
     4. CROSS-CHECK. Before it files, the rate is compared with USD/TRY derived from the ECB (`TRY ÷ USD`, both per euro)
        for the bulletin's day, or the latest day within four before it when the ECB published none (a TARGET holiday
        that is not a Turkish one). Within FX_CROSSCHECK_TOLERANCE_PCT (default 1.5) the rate is filed. Outside it — or with
        no ECB figure to check against — NO RATE IS FILED for that day, and a Sev-3 goes to the internal pager
        (`ops.internal_alert`): a rate nobody could confirm is worse than none (rule 2), and the lookup then answers the
        nearest prior day, dated, within ten days (adapters/real/fx MAX_STALE_DAYS). A desk person can still enter the
        day's rate by hand (Desk › Reference); a rate already filed for the day, by anyone, is never overwritten, and a
        day that is still undecided is asked again on the next run for as long as it is in the window.

   WHEN IT DOES NOTHING. With `ADAPTER_FX=mock` (the dev default) it reads nothing and files nothing: the seed's
   `seed:synthetic` rates are the development data and a job must never run against a real endpoint on a developer's
   machine unless the operator switched the adapter on (stage A "must NOT: run a job against a real endpoint"). A switch
   the tier refuses (`switch_missing` in staging) THROWS, so `ops.job_run` records it failed.

   FAILURE IS LOUD. A feed that is down (`VendorUnreachableError`), answers a status it should not (`VendorHttpError`) or
   returns a page that is not the document (`FxFeedError`) throws; nothing half-written survives, because each step is its
   own transaction and filed once. A rate refused by the cross-check is NOT a failure of the job — the job did its work —
   it is the Sev-3.

   The summary is {kind, at, examined, changed, detail} like every desk job: `examined` is the bulletins decided on this
   run, `changed` the rates of record filed. No audit row: a rate of record cites the observation it was taken from, and
   `ops.job_run` records the run. */
import { sql } from 'drizzle-orm'

import type { InternalPager } from '@/adapters/types'
import { selectAdapter } from '@/adapters/select'
import { addCalendarDays, epochDayOf, weekdayOf } from '@/domain/clock'
import { dec } from '@/domain/decimal'
import { crossCheck, ecbUsdTry, effectiveDate, parseRecordPolicy, policyTag, type FxRecordPolicy } from '@/domain/fx/record'
import type { IsoDate } from '@/domain/lifecycle/time'
import { clock } from '@/lib/clock'
import { withStaff, type Tx } from '@/lib/db/withSession'
import { log } from '@/lib/log'
// Type-only here: the module (and the network path under it) is imported lazily, only when the adapter is real.
import type { EcbDay, FetchedEcb, FetchedTcmb, FxFeed } from '@/adapters/real/fx'

export type FxIngestSummary = {
  kind: 'fx_ingest'
  at: string
  /** Bulletins decided on this run. */
  examined: number
  /** Rates of record filed this run. */
  changed: number
  detail: Record<string, string | number | boolean | null>
}

/** How many days before the latest bulletin the run looks for a missed or undecided day. */
export const CATCHUP_DAYS = 5
/** The ECB figure used for a bulletin's day may be up to this many days older (a TARGET holiday is not a Turkish one). */
export const ECB_LOOKBACK_DAYS = 4
/** The pair the venue prices in (adapters/real/fx createFx answers it). */
const BASE = 'USD'
const QUOTE = 'TRY'
/** TCMB currencies whose figures are filed (every kind the bank published for them). */
const TCMB_FILED = new Set(['USD', 'EUR'])

type Env = Readonly<Record<string, string | undefined>>
export interface FxIngestDeps {
  /** The two documents' source; the real feed unless a test (or `pnpm fx backfill`) hands another. */
  feed?: FxFeed
  /** Where a Sev-3 goes; the adapter bundle's pager unless a test hands another. */
  pager?: InternalPager
  env?: Env
}

const execRows = async <T>(tx: Tx, query: ReturnType<typeof sql>): Promise<T[]> => (await tx.execute(query)) as unknown as T[]

// ── dates ───────────────────────────────────────────────────────────────────────────────────────────────────────────

const isWeekday = (d: IsoDate): boolean => {
  const w = weekdayOf(epochDayOf(d))
  return w !== 0 && w !== 6
}

/** The weekdays in [from, to], oldest first. */
function weekdaysBetween(from: IsoDate, to: IsoDate): IsoDate[] {
  const out: IsoDate[] = []
  for (let d = from; d <= to; d = addCalendarDays(d, 1)) if (isWeekday(d)) out.push(d)
  return out
}

// ── filing observations ─────────────────────────────────────────────────────────────────────────────────────────────

/** File what the bank published. Returns how many figures were new. */
async function fileTcmb(docs: readonly FetchedTcmb[]): Promise<number> {
  if (docs.length === 0) return 0
  return withStaff({ userId: null, role: null }, async (tx) => {
    let added = 0
    for (const { bulletin, sha256 } of docs) {
      for (const c of bulletin.currencies) {
        if (!TCMB_FILED.has(c.code)) continue
        for (const [kind, rate] of Object.entries(c.rates)) {
          const r = await execRows<{ id: string }>(
            tx,
            sql`INSERT INTO register.fx_observation (source, kind, base, quote, rate_date, rate, bulletin_no, payload_sha256)
                VALUES ('tcmb', ${kind}, ${c.code}, 'TRY', ${bulletin.date}::date, ${rate}::numeric, ${bulletin.bulletinNo}, ${sha256})
                ON CONFLICT (source, kind, base, quote, rate_date) DO NOTHING
                RETURNING id::text`,
          )
          added += r.length
        }
      }
    }
    return added
  })
}

/** File the ECB's euro quotes for USD and TRY, for the days in [from, to]. */
async function fileEcb(fetched: FetchedEcb, from: IsoDate, to: IsoDate): Promise<number> {
  const days: EcbDay[] = fetched.days.filter((d) => d.date >= from && d.date <= to)
  if (days.length === 0) return 0
  return withStaff({ userId: null, role: null }, async (tx) => {
    let added = 0
    for (const day of days) {
      for (const quote of [BASE, QUOTE]) {
        const rate = day.rates[quote]
        if (!rate) continue
        const r = await execRows<{ id: string }>(
          tx,
          sql`INSERT INTO register.fx_observation (source, kind, base, quote, rate_date, rate, bulletin_no, payload_sha256)
              VALUES ('ecb', 'reference', 'EUR', ${quote}, ${day.date}::date, ${rate}::numeric, NULL, ${fetched.sha256})
              ON CONFLICT (source, kind, base, quote, rate_date) DO NOTHING
              RETURNING id::text`,
        )
        added += r.length
      }
    }
    return added
  })
}

// ── deciding ────────────────────────────────────────────────────────────────────────────────────────────────────────

type Decision =
  | { outcome: 'recorded'; date: IsoDate; diffPct: string }
  | { outcome: 'already'; date: IsoDate }
  | { outcome: 'refused'; date: IsoDate; why: 'crosscheck_failed' | 'crosscheck_unavailable'; summary: string }

interface PolicyObservation {
  id: string
  rate: string
  rate_date: string
  bulletin_no: string | null
}

/** The policy's figure for each bulletin date in [from, to] that is on file, oldest first. */
async function policyObservations(policy: FxRecordPolicy, from: IsoDate, to: IsoDate): Promise<PolicyObservation[]> {
  return withStaff({ userId: null, role: null }, (tx) =>
    execRows<PolicyObservation>(
      tx,
      sql`SELECT id::text, rate::text, rate_date::text, bulletin_no
            FROM register.fx_observation
           WHERE source = 'tcmb' AND kind = ${policy.kind} AND base = ${BASE} AND quote = ${QUOTE}
             AND rate_date BETWEEN ${from}::date AND ${to}::date
           ORDER BY rate_date`,
    ),
  )
}

/** Decide one bulletin: file the rate of record, or refuse (and say why). One transaction. */
async function decide(policy: FxRecordPolicy, obs: PolicyObservation): Promise<Decision> {
  const date = effectiveDate(obs.rate_date, policy.day)
  return withStaff({ userId: null, role: null }, async (tx): Promise<Decision> => {
    const existing = await execRows<{ id: string }>(tx, sql`SELECT id::text FROM register.fx_rate WHERE base = ${BASE} AND quote = ${QUOTE} AND rate_date = ${date}::date`)
    if (existing.length > 0) return { outcome: 'already', date }

    // The ECB figure for the bulletin's day, or the latest within ECB_LOOKBACK_DAYS before it that has both quotes.
    const ecb = await execRows<{ rate_date: string; quote: string; rate: string }>(
      tx,
      sql`SELECT rate_date::text, quote, rate::text
            FROM register.fx_observation
           WHERE source = 'ecb' AND base = 'EUR' AND quote IN (${BASE}, ${QUOTE})
             AND rate_date BETWEEN (${obs.rate_date}::date - ${ECB_LOOKBACK_DAYS}::int) AND ${obs.rate_date}::date
           ORDER BY rate_date DESC`,
    )
    const byDate = new Map<string, Map<string, string>>()
    for (const r of ecb) byDate.set(r.rate_date, (byDate.get(r.rate_date) ?? new Map()).set(r.quote, r.rate))
    const ecbDate = [...byDate.keys()].find((d) => byDate.get(d)!.has(BASE) && byDate.get(d)!.has(QUOTE))
    if (!ecbDate) {
      return {
        outcome: 'refused', date, why: 'crosscheck_unavailable',
        summary: `no ${BASE}/${QUOTE} rate of record for ${date}: the TCMB bulletin of ${obs.rate_date} could not be cross-checked — the ECB published no reference rate on or within ${ECB_LOOKBACK_DAYS} days before it`,
      }
    }
    const ecbQuotes = byDate.get(ecbDate)!
    const reference = ecbUsdTry(dec(ecbQuotes.get(QUOTE)!), dec(ecbQuotes.get(BASE)!))
    const rate = dec(obs.rate)
    const cc = crossCheck(rate, reference, policy.tolerancePct)
    if (!cc.ok) {
      return {
        outcome: 'refused', date, why: 'crosscheck_failed',
        summary: `no ${BASE}/${QUOTE} rate of record for ${date}: TCMB ${policy.kind} ${rate.toDP(4).toString()} (bulletin ${obs.rate_date}) is ${cc.diffPct.toString()} % from the ECB-derived ${reference.toDP(4).toString()} (${ecbDate}), beyond the ${policy.tolerancePct.toString()} % tolerance`,
      }
    }
    const source = `tcmb ${policy.kind}, bulletin ${obs.bulletin_no ?? obs.rate_date} of ${obs.rate_date}; ecb cross-check ${ecbDate} ${cc.diffPct.toString()} % (tolerance ${policy.tolerancePct.toString()} %)`
    // The definer door (migration 0210): the value is the observation's own, and a rate already filed for the day stands.
    const [filed] = await execRows<{ id: string | null }>(
      tx,
      sql`SELECT register.fx_file_rate(${obs.id}::uuid, ${date}::date, ${policyTag(policy)}, ${source})::text AS id`,
    )
    return filed?.id ? { outcome: 'recorded', date, diffPct: cc.diffPct.toString() } : { outcome: 'already', date }
  })
}

// ── one pass over a range of days ───────────────────────────────────────────────────────────────────────────────────

export interface IngestPass {
  observed: number
  noBulletin: IsoDate[]
  examined: number
  recorded: IsoDate[]
  already: number
  refused: { date: IsoDate; why: string }[]
  ecbWide: boolean
}

/** Observe, then decide, every weekday in [from, to] (and any other bulletin the fetched documents carry inside it).
 *  `latest` is the already-fetched latest TCMB bulletin, when the caller has one (the daily run). */
async function pass(feed: FxFeed, policy: FxRecordPolicy, pager: InternalPager, range: { from: IsoDate; to: IsoDate; latest?: FetchedTcmb; ecbFrom?: IsoDate }): Promise<IngestPass> {
  const out: IngestPass = { observed: 0, noBulletin: [], examined: 0, recorded: [], already: 0, refused: [], ecbWide: false }
  const { from, to, latest } = range

  // 1 · the bank's bulletins: the latest, then every weekday in the range with none on file.
  const docs: FetchedTcmb[] = latest ? [latest] : []
  const haveRows = await withStaff({ userId: null, role: null }, (tx) =>
    execRows<{ rate_date: string }>(
      tx,
      sql`SELECT DISTINCT rate_date::text FROM register.fx_observation
           WHERE source = 'tcmb' AND base = ${BASE} AND quote = ${QUOTE} AND rate_date BETWEEN ${from}::date AND ${to}::date`,
    ),
  )
  const have = new Set(haveRows.map((r) => r.rate_date))
  if (latest) have.add(latest.bulletin.date)
  for (const d of weekdaysBetween(from, to)) {
    if (have.has(d)) continue
    const doc = await feed.tcmbOn(d)
    if (doc) docs.push(doc)
    else out.noBulletin.push(d)
  }
  out.observed += await fileTcmb(docs)

  // 2 · the ECB: the daily file always (cheap); the 90-day or the full file only when a bulletin in range has no ECB
  // figure for its own day (a gap left by a missed run, or by a TARGET holiday).
  const ecbFrom = range.ecbFrom ?? addCalendarDays(from, -ECB_LOOKBACK_DAYS)
  out.observed += await fileEcb(await feed.ecb('daily'), ecbFrom, to)
  const bulletins = await policyObservations(policy, from, to)
  const ecbHave = new Set(
    (
      await withStaff({ userId: null, role: null }, (tx) =>
        execRows<{ rate_date: string }>(tx, sql`SELECT DISTINCT rate_date::text FROM register.fx_observation WHERE source = 'ecb' AND rate_date BETWEEN ${ecbFrom}::date AND ${to}::date`),
      )
    ).map((r) => r.rate_date),
  )
  if (bulletins.some((b) => !ecbHave.has(b.rate_date))) {
    // Older than ~90 days: the full history (1999 →), else the last 90 days.
    const window = addCalendarDays(clock().today(), -80) <= ecbFrom ? '90d' : 'all'
    out.observed += await fileEcb(await feed.ecb(window, ecbFrom), ecbFrom, to)
    out.ecbWide = true
  }

  // 3 · decide, oldest first.
  for (const obs of bulletins) {
    const d = await decide(policy, obs)
    out.examined += 1
    if (d.outcome === 'recorded') out.recorded.push(d.date)
    else if (d.outcome === 'already') out.already += 1
    else {
      out.refused.push({ date: d.date, why: d.why })
      log.warn('fx.no_rate', { date: d.date, why: d.why })
      await pager.page({ severity: 'sev3', code: `fx.${d.why}`, summary: d.summary, ref: `fx:${BASE}/${QUOTE}:${d.date}` })
    }
  }
  return out
}

async function dependencies(deps: FxIngestDeps): Promise<{ feed: FxFeed; pager: InternalPager; policy: FxRecordPolicy } | { skipped: string }> {
  const env = deps.env ?? process.env
  let feed = deps.feed
  if (!feed) {
    const sel = selectAdapter('FX', env)
    if ('refused' in sel) throw sel.refused
    if (sel.mode === 'mock') return { skipped: 'ADAPTER_FX is the mock: the seeded synthetic rates stand in, nothing was fetched' }
    feed = (await import('@/adapters/real/fx')).createFxFeed()
  }
  const policy = parseRecordPolicy(env)
  const pager = deps.pager ?? (await (await import('@/adapters')).adapters()).pager
  return { feed, pager, policy }
}

/** The daily run (the cron, `pnpm jobs run fx_ingest`). */
export async function fxIngest(deps: FxIngestDeps = {}): Promise<FxIngestSummary> {
  const at = clock().iso()
  const d = await dependencies(deps)
  if ('skipped' in d) return { kind: 'fx_ingest', at, examined: 0, changed: 0, detail: { skipped: d.skipped } }
  const latest = await d.feed.tcmbToday()
  const to = latest.bulletin.date
  const r = await pass(d.feed, d.policy, d.pager, { from: addCalendarDays(to, -CATCHUP_DAYS), to, latest })
  return {
    kind: 'fx_ingest',
    at,
    examined: r.examined,
    changed: r.recorded.length,
    detail: {
      bulletin_date: to,
      policy: policyTag(d.policy),
      observed_new: r.observed,
      recorded: r.recorded.join(',') || null,
      already_recorded: r.already,
      refused: r.refused.length,
      no_bulletin: r.noBulletin.join(',') || null,
      ecb_wide_file: r.ecbWide,
    },
  }
}

/** `pnpm fx backfill --from <date> --to <date>`: the same walk over a longer range, for the first load and for repairing a
 *  gap. Refuses the mock adapter (a backfill against synthetic data would be a fabrication) unless a feed is handed in. */
export async function backfillFx(range: { from: IsoDate; to: IsoDate }, deps: FxIngestDeps = {}): Promise<FxIngestSummary> {
  const at = clock().iso()
  if (range.from > range.to) throw new RangeError('fx backfill: --from is after --to')
  const d = await dependencies(deps)
  if ('skipped' in d) throw new Error(`fx backfill: ${d.skipped}; set ADAPTER_FX=real to backfill`)
  const r = await pass(d.feed, d.policy, d.pager, { from: range.from, to: range.to })
  return {
    kind: 'fx_ingest',
    at,
    examined: r.examined,
    changed: r.recorded.length,
    detail: {
      from: range.from, to: range.to, policy: policyTag(d.policy), observed_new: r.observed, recorded: r.recorded.length,
      already_recorded: r.already, refused: r.refused.length, no_bulletin: r.noBulletin.length, ecb_wide_file: r.ecbWide,
    },
  }
}
