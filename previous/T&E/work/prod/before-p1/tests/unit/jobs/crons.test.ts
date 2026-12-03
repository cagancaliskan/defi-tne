/* vercel.json is the only thing that makes a job run in production: a kind with no cron
   entry never runs there, and a cron naming no kind is a 404 every night. Round 3 found
   eleven of the 29 kinds unscheduled; this pins both directions. Pure file read, no database. */
import { readFileSync, readdirSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { JOB_KIND } from '@/domain/enums'

type Cron = { path: string; schedule: string }
type Functions = Record<string, { maxDuration?: number }>
const { crons, functions = {} } = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8')) as { crons: Cron[]; functions?: Functions }

const kindOf = (c: Cron) => c.path.replace(/^\/api\/jobs\//, '')

describe('vercel.json crons', () => {
  it('schedules every JOB_KIND exactly once', () => {
    for (const kind of JOB_KIND) {
      const entries = crons.filter((c) => kindOf(c) === kind)
      expect(entries, `${kind} must appear exactly once`).toHaveLength(1)
    }
    expect(crons).toHaveLength(JOB_KIND.length)
  })

  it('names only real job kinds, under /api/jobs/', () => {
    for (const c of crons) {
      expect(c.path, c.path).toMatch(/^\/api\/jobs\/[a-z0-9_]+$/)
      expect(JOB_KIND as readonly string[], `${c.path} is not a JOB_KIND`).toContain(kindOf(c))
    }
  })

  it('gives every cron a five-field schedule', () => {
    for (const c of crons) expect(c.schedule.trim().split(/\s+/), c.path).toHaveLength(5)
  })
})

/* Round 4 · Part 3 · Stage A (L0): the seven job kinds of the real platform, on the schedules the plan names. */
describe('vercel.json crons · the real platform\'s seven (1011–1017)', () => {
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
      expect(crons.find((c) => kindOf(c) === kind)?.schedule).toBe(schedule)
    })
  }

  it('appends them to JOB_KIND in the migrations\' order, after desk_weekly_snapshot', () => {
    const at = JOB_KIND.indexOf('desk_weekly_snapshot')
    expect(JOB_KIND.slice(at + 1, at + 1 + Object.keys(SCHEDULES).length)).toEqual(Object.keys(SCHEDULES))
  })

  it('does not schedule the reserved sanctions_ingest (1018 waits for Sumsub\'s coverage letter)', () => {
    expect(JOB_KIND as readonly string[]).not.toContain('sanctions_ingest')
    expect(crons.some((c) => kindOf(c) === 'sanctions_ingest')).toBe(false)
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
