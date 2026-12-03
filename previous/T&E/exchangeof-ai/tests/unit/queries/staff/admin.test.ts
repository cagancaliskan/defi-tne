/* Admin › Health's rows (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §4.6, §5.8, §9.1).

   `composeAdminHealth` is pure: a zero draws no row; a halt the seat may not see in full says
   "Details are not shown to your role." and carries no target; a halt is first, flagged, and
   never counted; failed jobs are one row per kind, at most three, from the last day; barrier
   attempts count the last seven days; one of anything takes the one-form key; every button is a
   link to the page where the thing is fixed. `lastJobAt` feeds the rest line, which the page
   always says. */
import { describe, expect, it, vi } from 'vitest'

import type { Permission } from '@/lib/auth/roles'
import { PERMS } from '@/lib/auth/roles'
import type { AdminFacts } from '@/lib/queries/staff/admin'

vi.mock('@/lib/auth/session', () => ({}))
vi.mock('@/lib/auth/access', () => ({ can: () => true, mayOpen: () => true, providerAreaStatus: () => 'denied' }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => Object.assign((k: string) => k, { has: () => false }) }))
vi.mock('@/lib/queries/admin/audit', () => ({}))
vi.mock('@/lib/queries/admin/jobs', () => ({}))
vi.mock('@/lib/queries/admin/mocks', () => ({}))
vi.mock('@/lib/queries/admin/users', () => ({}))
vi.mock('@/lib/queries/compliance/halts', () => ({}))
vi.mock('@/lib/queries/desk/ops', () => ({}))
vi.mock('@/lib/queries/desk/reference', () => ({}))
vi.mock('@/lib/queries/staff/desk', () => ({ deskToday: async () => [] }))
vi.mock('@/lib/queries/staff/compliance', () => ({ complianceTodo: async () => [] }))
vi.mock('@/lib/queries/staff/index-today', () => ({ indexToday: async () => [] }))
vi.mock('@/lib/queries/staff/provider', () => ({ providerRequests: async () => [] }))

const { composeAdminHealth, lastJobAt, NO_ADMIN_FACTS, FAILED_KINDS_MAX } = await import('@/lib/queries/staff/admin')
const { countNeeds, orderStaff } = await import('@/lib/queries/staff/work-queue')
const { routes, withQuery } = await import('@/lib/routes')

const NOW = '2026-09-26T09:00:00.000Z'
const HOUR = 3_600_000
const ago = (hours: number) => new Date(Date.parse(NOW) - hours * HOUR).toISOString()
const ops = (p: Permission) => PERMS.ops_admin.includes(p)

const f = (over: Partial<AdminFacts> = {}): AdminFacts => ({ ...NO_ADMIN_FACTS, ...over })
const run = (kind: string, status: string, hoursAgo: number, id = `${kind}-${hoursAgo}`) => ({ id, kind, kindWord: `W(${kind})`, status, startedAt: ago(hoursAgo), finishedAt: ago(hoursAgo) })

describe('composeAdminHealth — only what is broken', () => {
  it('a quiet machine draws no row at all', () => {
    const rows = composeAdminHealth(f({ audit: { ok: 30, total: 30, at: ago(3) }, runs: [run('recon', 'done', 1)], queued: [{ id: 'q', runAfter: ago(-1), status: 'queued' }] }), ops, NOW)
    expect(rows).toEqual([])
  })

  it('each broken thing is one row, counted, with a link to where it is fixed', () => {
    const rows = composeAdminHealth(
      f({
        audit: { ok: 27, total: 30, at: ago(3) },
        queued: [{ id: 'q1', runAfter: ago(2), status: 'queued' }, { id: 'q2', runAfter: ago(1), status: 'queued' }, { id: 'q3', runAfter: ago(1), status: 'running' }],
        outboxUnsent: 50,
        staleProhibitions: 13,
        barrierAt: [ago(5), ago(24 * 10)],
        carveOuts: [{ id: 'c-1', provider: 'Microsoft Azure' }],
        staleRegisters: 1,
      }),
      ops,
      NOW,
    )
    const by = Object.fromEntries(rows.map((r) => [r.kind, r]))
    expect(Object.keys(by).sort()).toEqual(['audit', 'barrier', 'carve_out', 'ingest', 'jobs_queued', 'outbox', 'prohibition'])
    expect(countNeeds(rows)).toEqual({ n: 7, late: 0 })
    expect(by.audit!.sentence).toEqual({ key: 'admin.health.row.audit', vars: { ok: '27', n: '30', time: expect.stringMatching(/UTC$/) } })
    expect(by.audit!.action).toEqual({ labelKey: 'admin.health.action.openAudit', href: routes.admin.audit })
    // Two queued past their moment; the running one is not "waiting to run".
    expect(by.jobs_queued!.sentence).toEqual({ key: 'admin.health.row.queued', vars: { n: '2' } })
    // W6-R: the retired pages' homes — Test tools › Sent mail, Organisations › People.
    expect(by.outbox!.action?.href).toBe(withQuery(routes.admin.tools, { open: 'outbox' }))
    expect(by.prohibition!.action?.href).toBe(withQuery(routes.admin.orgs, { view: 'people' }))
    // Only the attempt inside the last seven days counts: the one-form key.
    expect(by.barrier!.sentence).toEqual({ key: 'admin.health.row.barrierOne', vars: { days: '7' } })
    expect(by.carve_out!.sentence).toEqual({ key: 'admin.health.row.carveOut', vars: { provider: 'Microsoft Azure' } })
    expect(by.carve_out!.action?.href).toBe(routes.admin.rules)
    expect(by.ingest!.sentence).toEqual({ key: 'admin.health.row.ingestOne', vars: {} })
    expect(by.ingest!.action?.href).toBe(withQuery(routes.desk.reports, { view: 'registers' }))
    for (const r of rows) expect(r.area).toBe('admin')
  })

  it('failed jobs: the newest of each kind from the last day, at most three kinds', () => {
    const rows = composeAdminHealth(
      f({ runs: [run('recon', 'failed', 1), run('recon', 'failed', 2), run('digest', 'failed', 3), run('alerts', 'failed', 4), run('kyb_expiry', 'failed', 5), run('sanctions_delta', 'failed', 30), run('audit_verify', 'done', 1)] }),
      ops,
      NOW,
    )
    const failed = rows.filter((r) => r.kind === 'jobs_failed')
    expect(failed).toHaveLength(FAILED_KINDS_MAX)
    expect(failed.map((r) => r.sentence.vars.job)).toEqual(['W(recon)', 'W(digest)', 'W(alerts)'])
    expect(failed[0]!.key).toBe('jobs_failed:recon')
  })
})

describe('composeAdminHealth — halts, as ops_admin may read them', () => {
  const halts: AdminFacts['halts'] = [
    { id: 'h-own', scope: 'secret_reads', scopeWords: 'Reading stored credentials', seen: true, since: '2026-09-13T08:00:00.000Z' },
    { id: 'h-other', scope: 'seller', scopeWords: "One seller's payouts", seen: false, since: '2026-09-12T08:00:00.000Z' },
  ]

  it('every halt is listed first, flagged and never counted; its record opens over the halts page', () => {
    const rows = orderStaff(composeAdminHealth(f({ halts, outboxUnsent: 1 }), ops, NOW))
    expect(rows.slice(0, 2).map((r) => r.kind)).toEqual(['halt', 'halt'])
    for (const r of rows.slice(0, 2)) {
      expect(r.halt).toBe(true)
      expect(r.counted).toBe(false)
      expect(r.action).toBeNull()
    }
    expect(rows[0]!.href).toBe(routes.compliance.haltSheet('h-other'))
    expect(countNeeds(rows).n).toBe(1)
  })

  it('a halt the seat may not see in full says so, and carries its scope words and nothing else', () => {
    const rows = composeAdminHealth(f({ halts }), ops, NOW)
    const other = rows.find((r) => r.key === 'halt:h-other')!
    expect(other.sentence).toEqual({ key: 'admin.health.row.haltWithheld', vars: {} })
    expect(other.title).toEqual({ key: 'admin.health.row.haltTitle', vars: { scope: "One seller's payouts" } })
    const own = rows.find((r) => r.key === 'halt:h-own')!
    expect(own.sentence).toEqual({ key: 'admin.health.row.haltSecretReads', vars: {} })
  })
})

describe('lastJobAt — the rest line', () => {
  it('is the latest run’s end, or its start while it runs; null before the first run', () => {
    expect(lastJobAt({ runs: [] })).toBeNull()
    expect(lastJobAt({ runs: [run('a', 'done', 5), { ...run('b', 'running', 1), finishedAt: null }, run('c', 'done', 3)] })).toBe(ago(1))
  })
})
