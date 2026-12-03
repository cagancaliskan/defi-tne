/* Round 3, plan "make it real" Part 4a — Admin › Test tools on the real date.

     · `setClockAction` / `advanceClockAction` refuse `demo_clock_off` unless MOCK_CLOCK=1, before
       anything is recorded or written; the refusal row names the clock resource;
     · `resetClockAction` still works — deleting a left-behind override is the remedy the boot
       check (lib/db/client.ts `assertClockCoherent`) names;
     · `runAllJobsAction` ("Run every job now") asks for the password again, then runs every
       registered kind once (`runAllDue`) and writes `admin.jobs.run_all` with what ran;
     · and it REPORTS PER JOB (Round 3 · Drinking water, transfer walk D2): `ok` with "30 of 31
       ran" and each failed kind's one-line reason when anything ran — never "Something went
       wrong" for a run that paid the transfer — and `job_failed` only when nothing ran.

   Pure TypeScript, no database: the same mocks as tests/actions/admin/clock.test.ts. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SystemClock } from '@/lib/clock'

type Audited = { action: string; resource?: string; meta?: Record<string, unknown>; required?: boolean }

const h = vi.hoisted(() => ({
  events: [] as string[],
  audited: [] as Audited[],
  override: null as string | null,
  jobs: [] as { kind: string; status: string; jobRunId: string | null; detail?: unknown }[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Cem Bilgin',
    email: 'staff-ops-admin@te-staff.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Exchange of AI',
    role: 'ops_admin' as const,
    orgType: 'te_staff' as const,
    kybTier: 'T0' as const,
    memberships: [],
    impersonatedBy: null,
    ip: '203.0.113.9',
    stepUpAt: null as string | null,
  },
}))

class NotSignedIn extends Error {
  constructor() {
    super('not_signed_in')
    this.name = 'NotSignedIn'
  }
}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'NotPermitted'
    this.code = code
  }
}

vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session }))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: Audited) => {
    h.audited.push(input)
    h.events.push(`audit:${input.action}${input.required ? ':required' : ''}`)
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  db: {},
  loadClockOverride: async () => null,
}))

vi.mock('@/lib/jobs/runner', () => ({
  runAllDue: async () => {
    h.events.push('jobs:run_all_due')
    return h.jobs
  },
  runKind: async () => {
    throw new Error('not in this suite')
  },
}))

vi.mock('@/lib/queries/admin/jobs', () => ({ RUNNABLE_KINDS: [] }))

vi.mock('next/cache', () => ({ revalidatePath: () => {} }))

vi.mock('@/lib/queries/admin/sql', () => ({
  asAdmin: async <T>(_session: unknown, fn: (tx: unknown) => Promise<T>) => fn({}),
  raw: (strings: readonly string[], ...values: unknown[]) => ({ strings, values }),
  toIso: (v: string | null | undefined) => v ?? null,
  rows: async (_tx: unknown, query: { strings: readonly string[]; values: unknown[] }) => {
    const text = query.strings.join('?').replace(/\s+/g, ' ').trim().toLowerCase()
    if (text.startsWith('select now_at from ops.clock_override')) return h.override === null ? [] : [{ now_at: h.override }]
    if (text.startsWith('select ?::timestamptz as at')) return [{ at: query.values[0] }]
    if (text.startsWith('insert into ops.clock_override')) {
      h.events.push('write:clock_override')
      return []
    }
    if (text.startsWith('delete from ops.clock_override')) {
      h.events.push('delete:clock_override')
      h.override = null
      return []
    }
    throw new Error(`unexpected query: ${text}`)
  },
}))

const { advanceClockAction, resetClockAction, setClockAction } = await import('@/lib/actions/admin/clock')
const { runAllJobsAction } = await import('@/lib/actions/admin/jobs')

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const KEY = { idempotencyKey: 'k'.repeat(10) }
const savedClock = process.env.MOCK_CLOCK

beforeEach(() => {
  h.events.length = 0
  h.audited.length = 0
  h.override = '2026-09-14T09:00:00.000Z'
  h.jobs = [
    { kind: 'alerts', status: 'done', jobRunId: 'run-1' },
    { kind: 'settlement_run', status: 'done', jobRunId: 'run-2' },
  ]
  h.session.stepUpAt = null
  process.env.MOCK_CLOCK = '0'
})

afterEach(() => {
  if (savedClock === undefined) delete process.env.MOCK_CLOCK
  else process.env.MOCK_CLOCK = savedClock
})

describe('the clock on the real date', () => {
  it('set refuses demo_clock_off, records only the refusal, and writes nothing', async () => {
    const state = await setClockAction({ status: 'idle' }, form({ at: '2026-10-01T12:00:00.000Z', ...KEY }))
    expect(state).toMatchObject({ status: 'refused', code: 'demo_clock_off' })
    expect(h.events).toEqual(['audit:admin.clock.set'])
    expect(h.audited[0]).toMatchObject({ resource: 'clock_override', meta: { outcome: 'refused', reason: 'demo_clock_off' } })
  })

  it('advance refuses demo_clock_off and runs no job', async () => {
    const state = await advanceClockAction({ status: 'idle' }, form({ amount: '1d', ...KEY }))
    expect(state).toMatchObject({ status: 'refused', code: 'demo_clock_off' })
    expect(h.events).toEqual(['audit:admin.clock.advance'])
  })

  it('MOCK_CLOCK unset is the real date too', async () => {
    delete process.env.MOCK_CLOCK
    expect(await setClockAction({ status: 'idle' }, form({ at: '2026-10-01T12:00:00.000Z', ...KEY }))).toMatchObject({ status: 'refused', code: 'demo_clock_off' })
  })

  it('reset still removes a left-behind override, recorded first', async () => {
    const state = await resetClockAction({ status: 'idle' }, form(KEY))
    expect(state).toMatchObject({ status: 'ok', code: 'reset' })
    expect(h.events).toEqual(['audit:admin.clock.reset:required', 'delete:clock_override', 'audit:admin.clock.reset'])
  })

  it('with the demo clock on, set moves it as before', async () => {
    process.env.MOCK_CLOCK = '1'
    expect(await setClockAction({ status: 'idle' }, form({ at: '2026-10-01T12:00:00.000Z', ...KEY }))).toMatchObject({ status: 'ok', code: 'set' })
    expect(h.events).toContain('write:clock_override')
  })
})

describe('runAllJobsAction — "Run every job now"', () => {
  it('asks for the password again first, and runs nothing', async () => {
    const state = await runAllJobsAction({ status: 'idle' }, form(KEY))
    expect(state).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.events).not.toContain('jobs:run_all_due')
    expect(h.audited[0]).toMatchObject({ action: 'admin.jobs.run_all', resource: 'job_kind:all', meta: { outcome: 'refused', reason: 'step_up_required' } })
  })

  it('after a fresh step-up, runs every registered kind once and records what ran', async () => {
    h.session.stepUpAt = new SystemClock().iso()
    const state = await runAllJobsAction({ status: 'idle' }, form(KEY))
    expect(state).toMatchObject({ status: 'ok', code: 'ran_2_of_2', report: { total: 2, ran: 2, failed: [] } })
    expect(h.events).toEqual(['jobs:run_all_due', 'audit:admin.jobs.run_all', 'audit:admin.jobs.run_all'])
    expect(h.audited[0]).toMatchObject({ resource: 'job_kind:all', meta: { total: 2, ran: 2, failed: 0, failedKinds: null } })
    expect(h.audited[1]).toMatchObject({ resource: 'job_kind:all', meta: { outcome: 'ok' } })
  })

  it('works on the real date and under the demo clock alike', async () => {
    h.session.stepUpAt = new SystemClock().iso()
    process.env.MOCK_CLOCK = '1'
    expect(await runAllJobsAction({ status: 'idle' }, form(KEY))).toMatchObject({ status: 'ok' })
  })

  it('one failed kind among many: the run is ok, and the report names it with its reason', async () => {
    h.session.stepUpAt = new SystemClock().iso()
    h.jobs = [
      { kind: 'alerts', status: 'done', jobRunId: 'run-1' },
      { kind: 'settlement_run', status: 'done', jobRunId: 'run-2' },
      { kind: 'retention', status: 'failed', jobRunId: 'run-9', detail: { error: 'relation "core.lead" does not exist' } },
    ]
    const state = await runAllJobsAction({ status: 'idle' }, form(KEY))
    expect(state).toEqual({
      status: 'ok',
      code: 'ran_2_of_3',
      ref: 'run-9',
      report: { total: 3, ran: 2, failed: [{ kind: 'retention', reason: 'relation "core.lead" does not exist', jobRunId: 'run-9' }] },
    })
    expect(h.audited[0]).toMatchObject({ meta: { total: 3, ran: 2, failed: 1, failedKinds: 'retention' } })
    expect(h.audited[1]).toMatchObject({ meta: { outcome: 'ok' } })
  })

  it('a reason is one line: a multi-line error keeps its first line, a long one is cut', async () => {
    h.session.stepUpAt = new SystemClock().iso()
    h.jobs = [
      { kind: 'alerts', status: 'done', jobRunId: 'run-1' },
      { kind: 'recon', status: 'failed', jobRunId: 'run-8', detail: { error: '\nfirst line\n    at stack (x.ts:1:1)' } },
      { kind: 'digest', status: 'failed', jobRunId: null, detail: { error: 'x'.repeat(400) } },
      { kind: 'tm_rules', status: 'not_registered', jobRunId: null, detail: { reason: 'no function registered for this kind' } },
    ]
    const state = await runAllJobsAction({ status: 'idle' }, form(KEY))
    expect(state).toMatchObject({ status: 'ok', code: 'ran_1_of_4', ref: 'run-8' })
    const failed = (state as { report: { failed: readonly { kind: string; reason: string }[] } }).report.failed
    expect(failed.map((f) => f.kind)).toEqual(['recon', 'digest', 'tm_rules'])
    expect(failed[0].reason).toBe('first line')
    expect(failed[1].reason.length).toBe(160)
    expect(failed[1].reason.endsWith('…')).toBe(true)
    expect(failed[2].reason).toBe('no function registered for this kind')
  })

  it('every kind failed: job_failed, with the same report, the first failed run as its reference', async () => {
    h.session.stepUpAt = new SystemClock().iso()
    h.jobs = [
      { kind: 'alerts', status: 'failed', jobRunId: 'run-1', detail: { error: 'boom' } },
      { kind: 'recon', status: 'failed', jobRunId: 'run-9', detail: { error: 'bang' } },
    ]
    const state = await runAllJobsAction({ status: 'idle' }, form(KEY))
    expect(state).toMatchObject({ status: 'error', code: 'job_failed', ref: 'run-1', report: { total: 2, ran: 0 } })
    expect(h.audited[0]).toMatchObject({ meta: { total: 2, ran: 0, failed: 2, failedKinds: 'alerts,recon' } })
  })

  it('no registered kind at all is not a failure', async () => {
    h.session.stepUpAt = new SystemClock().iso()
    h.jobs = []
    expect(await runAllJobsAction({ status: 'idle' }, form(KEY))).toMatchObject({ status: 'ok', code: 'ran_0_of_0', report: { total: 0, ran: 0, failed: [] } })
  })
})
