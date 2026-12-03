/* The desk's weekly figure snapshot — `desk_weekly_snapshot`, Mondays 00:05 UTC (vercel.json);
   migration 1010 gives it its job-kind slot, 0305 its table. Round 4 · Part 2, debt register #66
   ("Last week" beside every figure).

   WHAT IT DOES. Desk › Reports › Weekly review has figures that are a snapshot of now (the market
   five: offers, matches, approvals, deliveries, completions), totals to date (the provider five) and
   a trailing month (the fill rate). None has a week of its own to look up, so "Last week" beside
   them exists only if somebody saved last week's reading. This job is that somebody: it reads the
   same figures with the very reads the page uses (SNAPSHOT_READERS in lib/queries/desk/friday.ts)
   and writes each once into `desk.weekly_figure` under the Monday of the week that had just ended.
   The four hand-entered figures need none of this: they are per week already
   (desk.manual_metric.week_start).

   WRITTEN ONCE, AND NEVER INVENTED.
     · `on conflict (week_start, figure_code) do nothing`: a second run in the same week — a retry,
       `pnpm clock advance` twice — changes nothing, and the first reading of the week stands. The
       row's `recorded_at` is the database clock at the write, which the page shows, so a run that
       came late says so.
     · A figure the read could not measure gets no row (rule 2): a median with no answered request,
       a fill rate with nothing listed. The page reads that as the em dash.
     · A read that could not answer at all (a missing schema object) is not a skipped figure. The
       readable groups are saved, then the job THROWS naming the unreadable ones, so `ops.job_run`
       records `failed` and the retry — which skips what is already saved — completes the week
       (debt register #37: a job that cannot do its work does not report success).

   The summary is {kind, at, examined, changed, detail} like every desk job: `examined` is the
   figures the reads answered, `changed` the rows this run wrote. No audit row: a saved reading is
   not a decision, and `ops.job_run` already records the run. */
import { addCalendarDays } from '@/domain/clock'
import { clock } from '@/lib/clock'
import { mondayOf, SNAPSHOT_READERS, type SnapshotGroup, type SnapshotReading } from '@/lib/queries/desk/friday'
import { asDeskJob, raw, rows } from '@/lib/queries/desk/sql'

export type DeskWeeklySnapshotSummary = {
  kind: 'desk_weekly_snapshot'
  at: string
  /** Figures the reads answered. */
  examined: number
  /** Weekly rows written this run. */
  changed: number
  detail: Record<string, string | number | boolean | null>
}

export async function deskWeeklySnapshot(): Promise<DeskWeeklySnapshotSummary> {
  const at = clock().iso()
  // The Monday of the week that just ended: the job runs on (or after) this week's Monday.
  const weekStart = addCalendarDays(mondayOf(at) as never, -7)

  const readings: SnapshotReading[] = []
  const unreadable: SnapshotGroup[] = []
  for (const group of Object.keys(SNAPSHOT_READERS) as SnapshotGroup[]) {
    // One transaction per group: a statement that fails (a missing matview) poisons the transaction it ran in.
    const got = await asDeskJob((tx) => SNAPSHOT_READERS[group](tx))
    if (got === null) unreadable.push(group)
    else readings.push(...got)
  }

  let changed = 0
  if (readings.length > 0) {
    changed = await asDeskJob(async (tx) => {
      let written = 0
      for (const r of readings) {
        const inserted = await rows<{ id: string }>(
          tx,
          raw`insert into desk.weekly_figure (week_start, figure_code, reading)
              values (${weekStart}::date, ${r.code}, ${r.reading}::numeric)
              on conflict (week_start, figure_code) do nothing
              returning id::text`,
        )
        written += inserted.length
      }
      return written
    })
  }

  if (unreadable.length > 0) {
    throw new Error(`desk_weekly_snapshot: ${unreadable.join(', ')} could not be read; saved ${changed} of ${readings.length} readings for the week of ${weekStart}, the rest wait for the retry`)
  }
  return { kind: 'desk_weekly_snapshot', at, examined: readings.length, changed, detail: { week_start: weekStart } }
}
