/* `lib/jobs/registry.ts` covers the two static properties a runner depends on: ordering
   and registry completeness against `domain/enums.JOB_KIND`. Importing it pulls in every
   area's own job module — none of THEM opens a connection at import time, but
   `lib/db/client.ts` (reached transitively through each area's `lib/queries/<area>/sql.ts`) constructs its
   `db` export by CALLING `runtimeSql()` at module top level, which throws without
   `DATABASE_URL` (unset in this no-database suite — vitest.config.ts). Mocked away rather
   than declared as a dependency this "unit" test doesn't have. */
import { describe, expect, it, vi } from 'vitest'
import { JOB_KIND } from '@/domain/enums'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const { DEFERRED_JOBS, JOB_ORDER, KNOWN_JOB_KINDS, REGISTRY, UNSCHEDULED_JOBS, UNSCHEDULED_REASONS } = await import('@/lib/jobs/registry')

describe('KNOWN_JOB_KINDS', () => {
  it('is exactly domain/enums.JOB_KIND', () => {
    expect(KNOWN_JOB_KINDS).toEqual(JOB_KIND)
  })
})

describe('JOB_ORDER', () => {
  it('contains only real JOB_KIND members, each once', () => {
    const set = new Set(JOB_ORDER)
    expect(set.size).toBe(JOB_ORDER.length)
    for (const k of JOB_ORDER) expect(JOB_KIND as readonly string[]).toContain(k)
  })

  it('orders payout_holds before settlement_run (holds release before the run reads them)', () => {
    expect(JOB_ORDER.indexOf('payout_holds')).toBeLessThan(JOB_ORDER.indexOf('settlement_run'))
  })

  it('orders transfer_by_expiry before attestation_repoll (an expired listing is not re-polled)', () => {
    expect(JOB_ORDER.indexOf('transfer_by_expiry')).toBeLessThan(JOB_ORDER.indexOf('attestation_repoll'))
  })

  it('orders three_flagged_days before delist_20bd (suspend before de-list)', () => {
    expect(JOB_ORDER.indexOf('three_flagged_days')).toBeLessThan(JOB_ORDER.indexOf('delist_20bd'))
  })

  it('orders audit_verify before audit_ship (verify before shipping the export)', () => {
    expect(JOB_ORDER.indexOf('audit_verify')).toBeLessThan(JOB_ORDER.indexOf('audit_ship'))
  })

  it('carries the newer compliance kinds now that they are real enum members', () => {
    for (const k of ['tm_rules', 'concentration', 'halt_notices'] as const) {
      if ((JOB_KIND as readonly string[]).includes(k)) expect(JOB_ORDER).toContain(k)
    }
  })
})

describe('REGISTRY', () => {
  it('every registered kind is a real JOB_KIND member', () => {
    for (const k of Object.keys(REGISTRY)) expect(JOB_KIND as readonly string[]).toContain(k)
  })

  it('every JOB_KIND is registered, or deferred with a reason — never silently skipped by `pnpm clock advance`', () => {
    const problems: string[] = []
    for (const k of JOB_KIND) {
      const registered = typeof REGISTRY[k] === 'function'
      const reason = DEFERRED_JOBS[k]
      if (registered && reason) problems.push(`${k}: both registered and deferred`)
      if (!registered && !(typeof reason === 'string' && reason.trim().length >= 20)) problems.push(`${k}: neither registered nor deferred with a reason`)
    }
    expect(problems).toEqual([])
  })

  it('registers the wave-2 jobs that were missing: compliance ×7, alerts, digest, quarterly_review, the two desk jobs', () => {
    for (const k of [
      'sanctions_delta', 'kyb_expiry', 'monthly_full_screen', 'tm_rules', 'concentration', 'halt_notices', 'screen_review_sla',
      'alerts', 'digest', 'quarterly_review', 'desk_handoff_leads', 'desk_sla_breach',
    ] as const) {
      expect(REGISTRY, k).toHaveProperty(k)
    }
  })

  it('puts every registered kind in JOB_ORDER exactly once, so runAllDue reaches all of them', () => {
    const registered = Object.keys(REGISTRY).sort()
    expect([...JOB_ORDER].filter((k) => REGISTRY[k]).sort()).toEqual(registered)
  })

  it('keeps an unscheduled job only with a reason, and never one that has an enum slot', () => {
    for (const name of Object.keys(UNSCHEDULED_JOBS)) {
      expect(JOB_KIND as readonly string[]).not.toContain(name)
      expect(UNSCHEDULED_REASONS[name]?.length ?? 0, name).toBeGreaterThan(20)
    }
  })
})

describe('JOB_ORDER · the kinds the P5-I brief did not place', () => {
  it('runs monthly_full_screen after sanctions_delta and quarterly_review after panel_aggregate', () => {
    expect(JOB_ORDER.indexOf('sanctions_delta')).toBeLessThan(JOB_ORDER.indexOf('monthly_full_screen'))
    expect(JOB_ORDER.indexOf('panel_aggregate')).toBeLessThan(JOB_ORDER.indexOf('quarterly_review'))
  })
})

/* Round 4 · Part 3 · Stage A (L0): the seven job kinds of the real platform are registered stubs until their lanes
   fill the bodies; a stub opens no connection, calls no vendor, and says it is pending. */
describe('the real platform\'s seven job kinds (1011–1017)', () => {
  const SEVEN = ['outbox_dispatch', 'webhook_process', 'fx_ingest', 'processor_sync', 'refund_due', 'kyb_poll', 'invoice_issue'] as const

  it('are JOB_KIND members, registered, in JOB_ORDER once, and not deferred', () => {
    for (const k of SEVEN) {
      expect(JOB_KIND as readonly string[], k).toContain(k)
      expect(typeof REGISTRY[k], k).toBe('function')
      expect(JOB_ORDER.filter((x) => x === k), k).toHaveLength(1)
      expect(DEFERRED_JOBS[k], k).toBeUndefined()
    }
  })

  it('reserves sanctions_ingest: no enum value, no registry entry', () => {
    expect(JOB_KIND as readonly string[]).not.toContain('sanctions_ingest')
    expect(Object.keys(REGISTRY)).not.toContain('sanctions_ingest')
  })

  it('runs what a vendor said first, and mail last before retention', () => {
    for (const k of ['webhook_process', 'processor_sync', 'fx_ingest', 'kyb_poll'] as const) {
      expect(JOB_ORDER.indexOf(k), k).toBeLessThan(JOB_ORDER.indexOf('payout_holds'))
    }
    expect(JOB_ORDER.indexOf('kyb_poll')).toBeLessThan(JOB_ORDER.indexOf('kyb_expiry'))
    expect(JOB_ORDER.indexOf('execution_window')).toBeLessThan(JOB_ORDER.indexOf('refund_due'))
    expect(JOB_ORDER.indexOf('payout_holds')).toBeLessThan(JOB_ORDER.indexOf('settlement_run'))
    expect(JOB_ORDER.indexOf('settlement_run')).toBeLessThan(JOB_ORDER.indexOf('refund_due')) // released money is never refunded in the pass that releases it
    expect(JOB_ORDER.indexOf('refund_due')).toBeLessThan(JOB_ORDER.indexOf('invoice_issue'))
    expect(JOB_ORDER.indexOf('settlement_run')).toBeLessThan(JOB_ORDER.indexOf('invoice_issue'))
    expect(JOB_ORDER.indexOf('outbox_dispatch')).toBe(JOB_ORDER.indexOf('retention') - 1)
  })

  it('while still a stub, return a zero summary with detail.pending (a lane that fills one drops its stub check)', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    for (const k of SEVEN) {
      const source = readFileSync(join(process.cwd(), 'lib/jobs', `${k.replace(/_/g, '-')}.ts`), 'utf8')
      if (!/detail: \{ pending:/.test(source)) continue // filled by its lane: its own tests cover it
      const out = (await REGISTRY[k]!()) as { kind: string; at: string; examined: number; changed: number; detail: Record<string, unknown> }
      expect(out.kind, k).toBe(k)
      expect(out.examined, k).toBe(0)
      expect(out.changed, k).toBe(0)
      expect(typeof out.detail.pending, k).toBe('string')
      expect(out.at, k).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    }
  })
})
