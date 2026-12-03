/* The weekly activity chart's SHAPING (plan v4.2 §9.3; 23 Sep 2026) — pure, no database, no
   clock, no next-intl. tests/unit/queries/market/activity-weeks.test.ts pins every rule here.

   Two reads meet in this file:
     · market.v_weekly_activity (0042, `weeklyActivity`) — executed transfers per week and
       provider, CURRENCY SUMMED AWAY. Always shown: a count across every currency names no
       seller. A week the view does not hold executed nothing (m0-api: a missing week is zero).
     · market.v_weekly_value (0043, `weeklyValueIn`) — per week × currency, the face value
       only inside the house k (≥ 5 sellers, none above 30 %); otherwise null and `withheld`.
       No count since 0051 (SECURITY-R2 SEC2-042): the week's one count is the line above's.
       NOT gap-filled: a currency a week did not trade in has no row.

   SECURITY-R1 SEC-021 (0045) moved two more rules into the database, and this file keeps them
   too, so a stale view or a stray row cannot undo them:
     · A WITHHELD COUNT IS A GAP. market.v_weekly_activity now prints a week's count only
       where ≥ 5 distinct sellers traded, none above 30 %, and every currency row of the week
       cleared its own k; otherwise the count is NULL. Such a week stays IN the range with a
       null count (`slicesExecuted` / `executed`): the charts draw no bar for it and the
       legend, the table and the screen-reader list say "withheld" in words — never zero,
       which would be a false count, and never a number it is not. It used to be left out of
       the range, which closed the gap and put its neighbours side by side as if they were
       consecutive weeks (SECURITY-R1 L5 hand-off, done 25 Sep 2026).
     · THE OPEN WEEK HAS NO VALUE. Its value moves by one trade's units × rate from one night to
       the next, so it is published only once the week closes: an open-week cell's `faceValue`
       is null whatever the row carried (withheld or not, as the view said).
     · THE OPEN WEEK HAS NO COUNT EITHER (SECURITY-R2 SEC2-043, 0051). Tonight's count minus last
       night's is one day's executed transfers, and on a quiet day one seller's. The view prints
       NULL for the open week, and a count that arrives for it anyway (a view from before 0051) is
       made null here: a gap, like a withheld week, and the page says the count appears once the
       week has closed (market-common.activity.openWeekCount). An open week the view does not
       hold at all executed nothing yet and stays 0, as every week the view does not hold.

   The rules this file keeps, because the page and the sheet only render what it returns:
     · NEVER A ZERO FOR A WITHHELD VALUE. A withheld cell carries `faceValue: null` and
       `withheld: true`; nothing here turns it into '0'. A week with no row in a currency has no
       cell for it — the renderer prints the em dash, never "$0.00".
     · NEVER ADDED ACROSS CURRENCIES. One cell per currency, USD before TRY.
     · MONEY IS NOT ROUNDED HERE. `faceValue` is the view's decimal string, byte for byte; the
       precision is fmt-v0's `money()` at render (CLAUDE.md rules 1 and 3).
     · NEVER A FABRICATED WEEK. The weeks are the current ISO week at the business clock's
       `today` and the `weeks − 1` before it; a row outside them is dropped, never drawn. */
import type { Currency } from '@/lib/fmt/fmt-v0'
import { epochDayOf, isoDateOfEpochDay, weekdayOf } from '@/domain/clock'
import type { WeeklyValuePoint } from './activity'
import type { WeeklyActivityPoint, WorkspaceRange } from './workspace-types'

/** The activity chart's range in ISO weeks. */
export const RANGE_WEEKS: Record<WorkspaceRange, number> = { '12w': 12, '26w': 26, '52w': 52 }

/** The range a nonsense length falls back to. */
const DEFAULT_WEEKS = RANGE_WEEKS['12w']

/** The two books, in the order a row of cells is always shown in. */
export const VALUE_CURRENCIES: readonly Currency[] = ['USD', 'TRY']

/** The Monday (ISO week start) of the week `isoDate` falls in. */
export function isoWeekStart(isoDate: string): string {
  const day = epochDayOf(isoDate)
  const sinceMonday = (weekdayOf(day) + 6) % 7
  return isoDateOfEpochDay(day - sinceMonday)
}

/** `weeklyActivity` returns only the weeks the view holds. The chart draws every week of the
 *  range — the current ISO week at the business clock's `today` and the `weeks − 1` before
 *  it, oldest first — with a missing week as zero executed (m0-api: "the chart must treat a
 *  missing week as zero"), a withheld week as null (a gap; see the header), and the open
 *  week, when the view holds it, as null too, whatever count it carried (SEC2-043). A point
 *  outside the range is dropped, never drawn. */
export function fillWeeks(points: readonly WeeklyActivityPoint[], weeks: number, todayIso: string): WeeklyActivityPoint[] {
  const n = Number.isInteger(weeks) && weeks > 0 ? weeks : DEFAULT_WEEKS
  const current = epochDayOf(isoWeekStart(todayIso))
  const byWeek = new Map(points.map((p) => [p.weekStart, p.slicesExecuted]))
  const out: WeeklyActivityPoint[] = []
  for (let k = n - 1; k >= 0; k--) {
    const weekStart = isoDateOfEpochDay(current - k * 7)
    // A week the view does not hold executed nothing (0); a week it holds with a NULL count
    // is withheld and stays null — a gap, never a zero. The open week (k = 0) it holds is a
    // gap whatever it carried: its count is published once the week has closed.
    const held = byWeek.has(weekStart)
    const count = !held ? 0 : k === 0 ? null : (byWeek.get(weekStart) ?? null)
    out.push({ weekStart, slicesExecuted: count })
  }
  return out
}

/** The weeks the view holds with a withheld (NULL) count — the gaps `fillWeeks` keeps. */
export function withheldCountWeeks(points: readonly WeeklyActivityPoint[]): string[] {
  return points.filter((p) => p.slicesExecuted === null).map((p) => p.weekStart)
}

/** Some week of the range has a count that can be shown and is above zero: there are bars to
 *  draw. A range whose only activity is withheld has none — the region is not drawn, and the
 *  sheet says why in words (workspace.ts `activityWithheld`). */
export function hasShownCount(counts: readonly (number | null)[]): boolean {
  return counts.some((n) => n !== null && n > 0)
}

/** Every week of the range that executed anything had its count withheld: there is activity,
 *  and none of it can be shown (the seed, and any thin market). */
export function onlyWithheldCounts(counts: readonly (number | null)[]): boolean {
  return counts.some((n) => n === null) && !hasShownCount(counts)
}

/** One currency's value for one week. `faceValue` is null exactly when the value cannot be
 *  shown: withheld by the k-rule (`withheld: true`), or — never on a consistent refresh — a
 *  row that arrived without one (`withheld: false`, rendered as the em dash). */
export type ValueCell = { currency: Currency; faceValue: string | null; withheld: boolean }

export type ActivityWeek = {
  /** Monday of the ISO week, `YYYY-MM-DD`. */
  weekStart: string
  /** Executed transfers that week, every currency together (market.v_weekly_activity); 0 for
   *  a week the view does not hold; null for a week whose count the view withholds (a gap). */
  executed: number | null
  /** One cell per currency the week traded in, USD first; empty when it traded in none. */
  values: ValueCell[]
  /** The week has not ended at the business clock (it is the current ISO week): its bar is
   *  partial and is never read as a full week. */
  open: boolean
}

/** The chart's weeks: `counts` gap-filled over the range (fillWeeks), each week joined to its
 *  per-currency value cells. A value row outside the range is dropped. */
export function activityWeeks(counts: readonly WeeklyActivityPoint[], values: readonly WeeklyValuePoint[], weeks: number, todayIso: string): ActivityWeek[] {
  const current = isoWeekStart(todayIso)
  const cells = new Map<string, ValueCell[]>()
  for (const v of values) {
    const list = cells.get(v.weekStart) ?? []
    // The view cannot see a withheld value, and neither can this: a withheld row's value is
    // null whatever the row carried — and so is the open week's (SEC-021, see the header).
    const open = v.weekStart >= current
    list.push({ currency: v.currency, faceValue: v.withheld || open ? null : v.faceValue, withheld: v.withheld })
    cells.set(v.weekStart, list)
  }
  return fillWeeks(counts, weeks, todayIso).map((p) => ({
    weekStart: p.weekStart,
    executed: p.slicesExecuted,
    values: (cells.get(p.weekStart) ?? []).sort((a, b) => VALUE_CURRENCIES.indexOf(a.currency) - VALUE_CURRENCIES.indexOf(b.currency)),
    open: p.weekStart >= current,
  }))
}

/** The currencies any week of the range traded in, USD first — the value columns of the
 *  table view. None when the value view holds no row for the range. */
export function valueCurrencies(weeks: readonly ActivityWeek[]): Currency[] {
  const seen = new Set(weeks.flatMap((w) => w.values.map((c) => c.currency)))
  return VALUE_CURRENCIES.filter((c) => seen.has(c))
}

/** Every value row of the range is withheld (and there is at least one): the chart's note and
 *  the panel say so once, instead of a withheld word under every bar. */
export function allWithheld(weeks: readonly ActivityWeek[]): boolean {
  const cells = weeks.flatMap((w) => w.values)
  return cells.length > 0 && cells.every((c) => c.withheld)
}

/** The one line under the compact chart (plan v4.2 §9.3):
 *
 *    allWithheld  every value row in the range is withheld — one sentence, no money;
 *    week         the LATEST COMPLETE week (the one before the current ISO week): its cells,
 *                 each a <Money> or the withheld word, and its count, so a week with no value
 *                 row is told apart as "nothing executed" (0), "value not available" (> 0) or
 *                 "count withheld" (null);
 *    none         the range holds no complete week — nothing is said.
 *
 *  Never a zero for a value: a week that executed nothing says so in words. */
export type ValueLine =
  | { kind: 'allWithheld' }
  | { kind: 'week'; weekStart: string; executed: number | null; values: ValueCell[] }
  | { kind: 'none' }

export function valueLine(weeks: readonly ActivityWeek[]): ValueLine {
  if (allWithheld(weeks)) return { kind: 'allWithheld' }
  const complete = weeks.filter((w) => !w.open)
  const last = complete[complete.length - 1]
  if (!last) return { kind: 'none' }
  return { kind: 'week', weekStart: last.weekStart, executed: last.executed, values: last.values }
}
