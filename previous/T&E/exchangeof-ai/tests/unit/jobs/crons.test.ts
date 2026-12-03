/* The schedule is what makes a job run on a hosted tier: a kind with no schedule row never runs there. Round 3 found
   eleven of the 29 kinds unscheduled; this pins both directions. Until the free stack (P1, 19 Oct 2026) the schedule
   was vercel.json's `crons`, one per kind; Vercel Hobby refuses a cron that runs more than once a day, so the table is
   lib/jobs/schedule.ts now, read by `/api/jobs/due`, and vercel.json keeps one daily cron that calls that route.
   Pure file read and pure functions, no database. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { JOB_KIND } from '@/domain/enums'
import { JOB_SCHEDULE, latestTick, parseCron } from '@/lib/jobs/schedule'

type Cron = { path: string; schedule: string }
type Functions = Record<string, { maxDuration?: number }>
const { crons = [], functions = {} } = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8')) as { crons?: Cron[]; functions?: Functions }

const scheduled = Object.keys(JOB_SCHEDULE)

describe('the job schedule (lib/jobs/schedule.ts)', () => {
  it('schedules every JOB_KIND exactly once', () => {
    for (const kind of JOB_KIND) expect(scheduled.filter((k) => k === kind), `${kind} must appear exactly once`).toHaveLength(1)
    expect(scheduled).toHaveLength(JOB_KIND.length)
  })

  it('names only real job kinds', () => {
    for (const k of scheduled) expect(JOB_KIND as readonly string[], `${k} is not a JOB_KIND`).toContain(k)
  })

  it('gives every kind a valid five-field expression that ticks at least once a quarter', () => {
    const NOW = '2026-10-19T09:00:00.000Z'
    for (const [kind, expr] of Object.entries(JOB_SCHEDULE)) {
      expect(expr.trim().split(/\s+/), kind).toHaveLength(5)
      expect(() => parseCron(expr), kind).not.toThrow()
      const tick = latestTick(expr, NOW)
      expect(tick, `${kind} (${expr}) never ticks`).not.toBeNull()
      expect(Date.parse(NOW) - Date.parse(tick as string), `${kind} (${expr})`).toBeLessThanOrEqual(92 * 86_400_000)
    }
  })
})

/* Round 4 · Part 3 · Stage A (L0): the seven job kinds of the real platform, on the schedules the plan names. */
describe('the job schedule · the real platform\'s seven (1011–1017)', () => {
  const SCHEDULES: Record<string, string> = {
    outbox_dispatch: '* * * * *',
    webhook_process: '*/5 * * * *',
    fx_ingest: '30 6 * * *',
    processor_sync: '*/15 * * * *',
    refund_due: '45 * * * *',
    kyb_poll: '*/30 * * * *',
    invoice_issue: '5,20,35,50 * * * *',
  }
  for (const [kind, schedule] of Object.entries(SCHEDULES)) {
    it(`${kind} runs on ${schedule}`, () => {
      expect(JOB_KIND as readonly string[]).toContain(kind)
      expect((JOB_SCHEDULE as Record<string, string>)[kind]).toBe(schedule)
    })
  }

  it('appends them to JOB_KIND in the migrations\' order, after desk_weekly_snapshot', () => {
    const at = JOB_KIND.indexOf('desk_weekly_snapshot')
    expect(JOB_KIND.slice(at + 1, at + 1 + Object.keys(SCHEDULES).length)).toEqual(Object.keys(SCHEDULES))
  })

  it('does not schedule the reserved sanctions_ingest (1018 waits for Sumsub\'s coverage letter)', () => {
    expect(JOB_KIND as readonly string[]).not.toContain('sanctions_ingest')
    expect(scheduled).not.toContain('sanctions_ingest')
  })
})

/* Free stack P1: Hobby refuses a deploy whose crons run more than once a day. One cron is left, the safety net. */
describe('vercel.json crons · one daily call to /api/jobs/due', () => {
  it('holds exactly the safety net', () => {
    expect(crons).toEqual([{ path: '/api/jobs/due', schedule: '0 5 * * *' }])
  })

  it('runs no cron more than once a day (a single minute and a single hour)', () => {
    for (const c of crons) {
      const [minute, hour] = c.schedule.trim().split(/\s+/)
      expect(minute, c.path).toMatch(/^\d{1,2}$/)
      expect(hour, c.path).toMatch(/^\d{1,2}$/)
    }
  })

  it('calls a route that exists', () => {
    for (const c of crons) expect(existsSync(join(process.cwd(), 'app', `${c.path}/route.ts`)), c.path).toBe(true)
  })
})

/* maxDuration: Vercel rejects a `functions` pattern that matches no function, so a pattern is listed only once
   its first route file exists, and the day it exists it must be listed (the lane that adds the route adds the row). */
describe('vercel.json functions · maxDuration', () => {
  const ROOT = process.cwd()
  const routeFiles = (readdirSync(join(ROOT, 'app/api'), { recursive: true }) as string[])
    .map((f) => `app/api/${String(f).split(sep).join('/')}`)
    .filter((f) => f.endsWith('/route.ts'))
  /** Vercel's pattern: `*` is one path segment, `**` any depth. */
  const globRe = (pattern: string) =>
    new RegExp(`^${pattern.replace(/[.+^$()|\\[\]{}]/g, '\\$&').replace(/\*\*\//g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '(?:.*/)?')}$`)
  const matches = (pattern: string): string[] => routeFiles.filter((f) => globRe(pattern).test(f))

  it('reads ** as any depth, including none, and * as one segment', () => {
    const re = globRe('app/api/uploads/**/route.ts')
    for (const f of ['app/api/uploads/route.ts', 'app/api/uploads/[id]/route.ts', 'app/api/uploads/[id]/part/route.ts', 'app/api/uploads/a/b/c/route.ts']) expect(re.test(f), f).toBe(true)
    expect(re.test('app/api/other/route.ts')).toBe(false)
    expect(globRe('app/api/jobs/*/route.ts').test('app/api/jobs/a/b/route.ts')).toBe(false)
  })

  it('gives the job routes 300 s', () => {
    expect(functions['app/api/jobs/*/route.ts']?.maxDuration).toBe(300)
  })

  it('gives /api/jobs/due the job routes\' 300 s (its pass stops starting kinds at 240 s)', () => {
    expect(matches('app/api/jobs/*/route.ts')).toEqual(expect.arrayContaining(['app/api/jobs/due/route.ts', 'app/api/jobs/[kind]/route.ts']))
  })

  it('gives the report PDF route 60 s', () => {
    expect(functions['app/api/r/*/pdf/route.ts']?.maxDuration).toBe(60)
  })

  it('lists only patterns that match a route file (Vercel refuses the deploy otherwise)', () => {
    for (const pattern of Object.keys(functions)) expect(matches(pattern).length, pattern).toBeGreaterThan(0)
  })

  it('lists webhooks at 30 s and uploads at 60 s as soon as those routes exist', () => {
    for (const [dir, seconds] of [['app/api/webhooks', 30], ['app/api/uploads', 60]] as const) {
      const routes = routeFiles.filter((f) => f.startsWith(`${dir}/`))
      for (const f of routes) {
        const owner = Object.entries(functions).find(([p]) => matches(p).includes(f))
        expect(owner?.[1].maxDuration, `${f} is listed in vercel.json functions at ${seconds} s`).toBe(seconds)
      }
    }
  })
})
