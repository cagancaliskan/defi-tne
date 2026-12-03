/* The job schedule, and which kinds are due (free stack P1, 19 Oct 2026; work/prod/FREE-STACK.md §(e)).

   Until P1 the schedule was `vercel.json`'s `crons`: one entry per kind, each hitting `/api/jobs/<kind>` on its own
   cron. Vercel Hobby refuses a deploy whose crons run more than once a day, so the schedule moved here, with the same
   expressions, and one route reads it: `/api/jobs/due` (app/api/jobs/due/route.ts), called every 30 minutes by the
   clock Worker (ops/clock-worker) and once a day by Vercel's one remaining cron, as a safety net. A kind is due when
   its most recent scheduled tick at or before now is later than its last run's start (`ops.job_run`, any status), so
   a kind whose ticks were missed — the clock calls every 30 minutes, a kind may be scheduled every minute — runs ONCE
   for any number of them. A kind with a run still `running` and younger than the lease (10 minutes) is left alone.

   Three pure parts, tested in tests/unit/jobs/schedule.test.ts and tests/unit/jobs/due.test.ts:

     JOB_SCHEDULE            one cron expression per JOB_KIND (a Record, so the compiler holds "every kind, once").
     parseCron, latestTick   the 5-field matcher, for the syntax the table uses — `*`, numbers, lists, a step on `*`
                             (`/n`) — and ranges `a-b` (`a-b/n`), which no row uses yet. UTC, minute precision. Day of
                             week is 0–6 from Sunday (7 is Sunday too). When day of month AND day of week are both
                             restricted, a day matching either counts (cron's own rule); otherwise both must match.
     dueVerdict, selectDue   last runs + now → due, running (held by the lease) or not due, for one kind and over
                             JOB_ORDER. The route asks selectDue first, then dueVerdict again under the kind's lock.

   No `new Date()` (rule 4): instants are ISO strings, parsed with `Date.parse` and rebuilt by domain/clock's integer
   arithmetic. "Now" is the caller's, from lib/clock. */
import type { JobKind } from '@/domain/enums'
import { civilFromDays, epochMsOfIsoZ, isoZOfEpochMs, MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, weekdayOf } from '@/domain/clock'

/** The schedule, UTC — the 41 expressions `vercel.json` carried until 19 Oct 2026, unchanged. */
export const JOB_SCHEDULE: Readonly<Record<JobKind, string>> = {
  nightly_refresh: '0 2 * * *',
  alerts: '30 2 * * *',
  digest: '0 6 * * 1',
  sanctions_delta: '15 2 * * *',
  attestation_repoll: '0 */6 * * *',
  kyb_expiry: '45 2 * * *',
  quote_expiry: '*/30 * * * *',
  transfer_by_expiry: '0 * * * *',
  payout_holds: '5 * * * *',
  sla_breach: '10 * * * *',
  index_recompute: '0 3 * * *',
  three_flagged_days: '20 3 * * *',
  delist_20bd: '25 3 * * *',
  audit_verify: '0 4 * * *',
  audit_ship: '0 * * * *',
  panel_aggregate: '0 5 * * *',
  realise_at_expiry: '30 3 * * *',
  retention: '30 5 * * *',
  execution_window: '15 * * * *',
  settlement_run: '20 * * * *',
  halt_notices: '25 * * * *',
  desk_sla_breach: '30 * * * *',
  screen_review_sla: '*/15 * * * *',
  monthly_full_screen: '50 2 * * *',
  tm_rules: '55 2 * * *',
  concentration: '5 3 * * *',
  evidence_assembly: '35 * * * *',
  listing_advance: '40 * * * *',
  recon: '50 4 * * *',
  desk_handoff_leads: '35 5 * * *',
  quarterly_review: '0 6 1 1,4,7,10 *',
  prices_digest: '0 7 * * 1',
  two_step_recovery: '10 * * * *',
  desk_weekly_snapshot: '5 0 * * 1',
  outbox_dispatch: '* * * * *',
  webhook_process: '*/5 * * * *',
  fx_ingest: '30 6 * * *',
  processor_sync: '*/15 * * * *',
  refund_due: '45 * * * *',
  kyb_poll: '*/30 * * * *',
  invoice_issue: '5,20,35,50 * * * *',
}

/** A `running` row younger than this keeps its kind from starting again (a run is at most 300 s on Vercel). */
export const LEASE_MS = 10 * MS_PER_MINUTE

// ── the matcher ─────────────────────────────────────────────────────────────────────────────────

type Field = { readonly values: ReadonlySet<number>; readonly star: boolean }
export type Cron = { readonly minute: Field; readonly hour: Field; readonly dom: Field; readonly month: Field; readonly dow: Field }

const LIMITS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12 },
  { name: 'day of week', min: 0, max: 7 },
] as const

function int(text: string, expr: string): number {
  if (!/^\d{1,2}$/.test(text)) throw new Error(`cron: ${JSON.stringify(text)} is not a number in ${JSON.stringify(expr)}`)
  return Number.parseInt(text, 10)
}

function field(text: string, at: number, expr: string): Field {
  const { name, min, max } = LIMITS[at]
  const values = new Set<number>()
  for (const item of text.split(',')) {
    const [base, stepText, extra] = item.split('/')
    if (extra !== undefined) throw new Error(`cron: two steps in ${JSON.stringify(item)} of ${JSON.stringify(expr)}`)
    const step = stepText === undefined ? 1 : int(stepText, expr)
    if (step < 1) throw new Error(`cron: a step of zero in ${JSON.stringify(expr)}`)
    let lo: number
    let hi: number
    if (base === '*') [lo, hi] = [min, max === 7 ? 6 : max]
    else if (base.includes('-')) {
      const [a, b, more] = base.split('-')
      if (more !== undefined) throw new Error(`cron: ${JSON.stringify(base)} is not a range in ${JSON.stringify(expr)}`)
      ;[lo, hi] = [int(a, expr), int(b, expr)]
      if (lo > hi) throw new Error(`cron: the range ${JSON.stringify(base)} runs backwards in ${JSON.stringify(expr)}`)
    } else {
      if (stepText !== undefined) throw new Error(`cron: a step needs * or a range, not ${JSON.stringify(item)}, in ${JSON.stringify(expr)}`)
      lo = hi = int(base, expr)
    }
    if (lo < min || hi > max) throw new Error(`cron: ${name} ${JSON.stringify(item)} is outside ${min}–${max} in ${JSON.stringify(expr)}`)
    for (let v = lo; v <= hi; v += step) values.add(at === 4 && v === 7 ? 0 : v)
  }
  return { values, star: text.startsWith('*') }
}

/** Five fields, space separated: minute hour day-of-month month day-of-week. Throws on anything else. */
export function parseCron(expr: string): Cron {
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 5) throw new Error(`cron: ${JSON.stringify(expr)} has ${parts.length} fields, not 5`)
  const [minute, hour, dom, month, dow] = parts.map((p, i) => field(p, i, expr))
  return { minute, hour, dom, month, dow }
}

function dayMatches(c: Cron, epochDay: number): boolean {
  const { m, d } = civilFromDays(epochDay)
  if (!c.month.values.has(m)) return false
  const byDate = c.dom.values.has(d)
  const byWeekday = c.dow.values.has(weekdayOf(epochDay))
  return c.dom.star || c.dow.star ? byDate && byWeekday : byDate || byWeekday
}

const asCron = (expr: string | Cron): Cron => (typeof expr === 'string' ? parseCron(expr) : expr)

/** Whether the minute holding `iso` is a tick of `expr` (seconds ignored). */
export function matches(expr: string | Cron, iso: string): boolean {
  const c = asCron(expr)
  const minute = Math.floor(epochMsOfIsoZ(iso) / MS_PER_MINUTE)
  const day = Math.floor(minute / 1440)
  const inDay = minute - day * 1440
  return dayMatches(c, day) && c.hour.values.has(Math.floor(inDay / 60)) && c.minute.values.has(inDay % 60)
}

/** Far enough back for any expression that can match at all: 29 February skips at most eight years. */
const HORIZON_DAYS = 8 * 366 + 2

/** The most recent tick of `expr` at or before `now` (an ISO instant, UTC), as an ISO instant on the minute; null
 *  when the expression never matches (`0 0 31 2 *`). Walks back day by day, then hour and minute within a day. */
export function latestTick(expr: string | Cron, now: string): string | null {
  const c = asCron(expr)
  const nowMinute = Math.floor(epochMsOfIsoZ(now) / MS_PER_MINUTE)
  const today = Math.floor(nowMinute / 1440)
  const nowInDay = nowMinute - today * 1440
  for (let back = 0; back <= HORIZON_DAYS; back++) {
    const day = today - back
    if (!dayMatches(c, day)) continue
    const lastHour = back === 0 ? Math.floor(nowInDay / 60) : 23
    for (let h = lastHour; h >= 0; h--) {
      if (!c.hour.values.has(h)) continue
      const lastMinute = back === 0 && h === lastHour ? nowInDay % 60 : 59
      for (let m = lastMinute; m >= 0; m--) {
        if (c.minute.values.has(m)) return isoZOfEpochMs(day * MS_PER_DAY + h * MS_PER_HOUR + m * MS_PER_MINUTE)
      }
    }
  }
  return null
}

// ── which kinds are due ─────────────────────────────────────────────────────────────────────────

/** What `ops.job_run` says of one kind: the latest start of any run, and the latest start of one still `running`. */
export type KindRuns = { lastStartedAt: string | null; runningSince: string | null }

/** `due` · `running`: due, but a run younger than the lease holds it · `not_due`: no tick since its last start ·
 *  `unscheduled`: no row in the table, or an expression that never matches. */
export type DueVerdict = 'due' | 'running' | 'not_due' | 'unscheduled'

export function dueVerdict(expr: string | undefined, now: string, runs: KindRuns | undefined, leaseMs: number = LEASE_MS): DueVerdict {
  if (!expr) return 'unscheduled'
  const tick = latestTick(expr, now)
  if (tick === null) return 'unscheduled'
  const last = runs?.lastStartedAt ?? null
  if (last !== null && epochMsOfIsoZ(last) >= epochMsOfIsoZ(tick)) return 'not_due'
  const running = runs?.runningSince ?? null
  if (running !== null && epochMsOfIsoZ(now) - epochMsOfIsoZ(running) < leaseMs) return 'running'
  return 'due'
}

export type DueSelection = { due: JobKind[]; running: JobKind[] }

/** Every kind of `order` (JOB_ORDER's registered kinds) that is due, and every one held by the lease — both in
 *  `order`'s order, which is the order the route runs them in. */
export function selectDue(input: {
  now: string
  runs: Partial<Record<JobKind, KindRuns>>
  order: readonly JobKind[]
  schedule?: Readonly<Partial<Record<JobKind, string>>>
  leaseMs?: number
}): DueSelection {
  const schedule = input.schedule ?? JOB_SCHEDULE
  const out: DueSelection = { due: [], running: [] }
  for (const kind of input.order) {
    const verdict = dueVerdict(schedule[kind], input.now, input.runs[kind], input.leaseMs)
    if (verdict === 'due') out.due.push(kind)
    else if (verdict === 'running') out.running.push(kind)
  }
  return out
}
