/* A colleague's sign-in address, on the customer's audit trail (LP-5, T8; ADR-0012;
   least-privilege §2.7; founder, 25 Sep 2026: "No unnecessary data should be shown").

   Every seat that reads the register used to read every colleague's IP on /register/audit and
   in its CSV, viewer included. Now:
     · the read (`auditEvents`) selects `host(e.ip)` only when asked, and a row read without it
       has no `ip` key at all — absent, not blank;
     · the only caller that asks is the CSV export, and only for a seat holding
       `AUDIT_IP_VERB` (`settings.security.write`: owner and admin), asked through `can()`, so
       an impersonated or held owner is refused it like any other write;
     · finops and finance still export, without the column (header included);
     · the page never asks: it prints no address.

   No database: `withSession` is stood in for by a transaction that renders the real query with
   drizzle's Postgres dialect and answers from a fixture that carries `ip` only when the SQL
   selected it. The fixture cannot leak what the statement did not ask for — which is the
   property under test. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Role } from '@/lib/auth/roles'

const fake = vi.hoisted(() => ({
  session: null as null | Record<string, unknown>,
  sql: [] as string[],
  audits: [] as { action: string; resource?: string }[],
}))

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database')
  },
  authSql: () => {
    throw new Error('no database')
  },
  migratorSql: () => {
    throw new Error('no database')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {}
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  type S = { organizationId: string | null; orgType: string | null; role: string | null; kybTier: string; userId: string }
  return {
    NotSignedIn,
    NotPermitted,
    getSession: async () => fake.session,
    requireSession: async () => fake.session,
    // lib/auth/session.ts `activeTenant`, as written there.
    activeTenant: (s: S) =>
      !s.organizationId || !s.orgType || !s.role
        ? null
        : { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId },
  }
})

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (a: { action: string; resource?: string }) => {
    fake.audits.push({ action: a.action, resource: a.resource })
    return 'audit-1'
  },
  // The moved export records a refused seat's attempt (B1-R): the Settings refusal row.
  writeAuditOnce: async (_key: string, a: { action: string; resource?: string }) => {
    fake.audits.push({ action: a.action, resource: a.resource })
    return 'audit-2'
  },
}))

const IP = '203.0.113.7'
const ROW = { id: '41', actor_name: 'Ayşe Demir', actor_role: 'admin', action: 'settings.security.update', resource: 'user:u-2', at: '2026-09-25T09:00:00.000Z', hash: 'h41', prev_hash: 'h40' }

vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const dialect = new PgDialect()
  const tx = {
    execute: async (q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      const text = dialect.sqlToQuery(q).sql.replace(/\s+/g, ' ').trim()
      fake.sql.push(text)
      // The database hands back the columns the statement named, and no others.
      return [/\bhost\(e\.ip\) as ip\b/.test(text) ? { ...ROW, ip: IP } : { ...ROW }]
    },
  }
  return { ...actual, asRegisterTenant: async (_ctx: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx) }
})

const { AUDIT_IP_VERB, auditEvents } = await import('@/lib/queries/register/governance')
const { can } = await import('@/lib/auth/access')
// Moved from /register/audit/export at B1-R (V27): Settings › Security's "Export CSV".
const { GET } = await import('@/app/[locale]/(customer)/settings/audit/export/route')

const CUSTOMER_ROLES: Role[] = ['owner', 'admin', 'finops', 'finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer', 'trader']

function seat(role: Role, extra: Record<string, unknown> = {}) {
  return {
    sessionId: 's', userId: `u-${role}`, name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
    organizationId: 'org-1', organizationName: 'Org', role, orgType: 'customer', kybTier: 'T2',
    memberships: [], impersonatedBy: null, ip: null, ...extra,
  }
}
const ctx = { tenantId: 'org-1', orgType: 'customer' as const, dbRole: 'app_tenant' as const, role: 'viewer' as const, kybTier: 'T2' as const, userId: 'u-viewer' }

beforeEach(() => {
  fake.session = null
  fake.sql = []
  fake.audits = []
})

describe('auditEvents — the address is selected only when asked for', () => {
  it('by default: no `host(e.ip)` in the statement, no `ip` key on the row', async () => {
    const rows = await auditEvents(ctx as never, 200)
    expect(fake.sql).toHaveLength(1)
    expect(fake.sql[0]).not.toMatch(/\be\.ip\b/)
    expect(rows).toHaveLength(1)
    expect(Object.keys(rows[0])).not.toContain('ip')
    expect(JSON.stringify(rows)).not.toContain(IP)
    // Everything else the page and the CSV print is still there.
    expect(rows[0]).toMatchObject({ id: '41', actorName: 'Ayşe Demir', actorRole: 'admin', action: 'settings.security.update', resource: 'user:u-2', hash: 'h41', prevHash: 'h40' })
  })

  it('asked for: the statement selects it and the row carries it', async () => {
    const rows = await auditEvents(ctx as never, 200, { ip: true })
    expect(fake.sql[0]).toMatch(/\bhost\(e\.ip\) as ip\b/)
    expect(rows[0].ip).toBe(IP)
  })
})

describe('AUDIT_IP_VERB — owner and admin, through can()', () => {
  it('is settings.security.write', () => {
    expect(AUDIT_IP_VERB).toBe('settings.security.write')
  })

  it('of the nine customer seats, only owner and admin hold it', () => {
    const holders = CUSTOMER_ROLES.filter((r) => can(seat(r) as never, AUDIT_IP_VERB))
    expect(holders).toEqual(['owner', 'admin'])
  })

  it('an impersonated owner is refused it: support reads, it does not see colleagues’ addresses', () => {
    expect(can(seat('owner', { impersonatedBy: 'staff-1' }) as never, AUDIT_IP_VERB)).toBe(false)
  })
})

describe('/settings/audit/export — the ip column only for owner and admin', () => {
  const csv = async () => {
    const res = await GET()
    return { status: res.status, body: await res.text() }
  }
  const header = (body: string) => body.split('\n')[0].split(',')

  for (const role of ['owner', 'admin'] as const) {
    it(`${role}: the header names ip and each line carries the address`, async () => {
      fake.session = seat(role)
      const { status, body } = await csv()
      expect(status).toBe(200)
      expect(header(body)).toEqual(['id', 'at', 'actor', 'actor_role', 'action', 'resource', 'ip', 'prev_hash', 'hash'])
      const line = body.split('\n')[1].split(',')
      expect(line).toHaveLength(9)
      expect(line[6]).toBe(IP)
      expect(fake.sql[0]).toMatch(/\bhost\(e\.ip\) as ip\b/)
      expect(fake.audits).toEqual([{ action: 'register.export', resource: 'audit:csv' }])
    })
  }

  for (const role of ['finops', 'finance'] as const) {
    it(`${role}: the same export, with no ip column and no address read`, async () => {
      fake.session = seat(role)
      const { status, body } = await csv()
      expect(status).toBe(200)
      expect(header(body)).toEqual(['id', 'at', 'actor', 'actor_role', 'action', 'resource', 'prev_hash', 'hash'])
      expect(body.split('\n')[1].split(',')).toHaveLength(8)
      expect(body).not.toContain(IP)
      expect(fake.sql[0]).not.toMatch(/\be\.ip\b/)
    })
  }

  it('an impersonated owner exports without the column', async () => {
    fake.session = seat('owner', { impersonatedBy: 'staff-1' })
    const { status, body } = await csv()
    expect(status).toBe(200)
    expect(header(body)).not.toContain('ip')
    expect(body).not.toContain(IP)
  })

  for (const role of ['viewer', 'engineer', 'signing_officer', 'buyer_officer'] as const) {
    it(`${role}: no export at all, nothing read, and the refusal recorded`, async () => {
      fake.session = seat(role)
      const { status, body } = await csv()
      expect(status).toBe(403)
      expect(body).toBe('permission_denied')
      expect(fake.sql).toEqual([])
      expect(fake.audits).toEqual([{ action: 'settings.access_denied', resource: '/settings/audit/export' }])
    })
  }
})

// /register/audit is Settings › Security since B1-R (W4): the section reads the same list.
describe('Settings › Security — the section never reads an address', () => {
  const page = readFileSync(join(__dirname, '../../../app/[locale]/(customer)/settings/_sections/security.tsx'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

  it('calls auditEvents without asking for the ip', () => {
    const calls = [...page.matchAll(/auditEvents\(([^)]*)\)/g)].map((m) => m[1])
    expect(calls).toEqual(['ctx, LATEST'])
    expect(page).not.toMatch(/\be\.ip\b/)
  })

  it('names the addresses in the export only to a seat whose export carries them', () => {
    expect(page).toMatch(/p\.ctx\.can\(AUDIT_IP_VERB\) \? 'identifiers' : 'identifiersNoIp'/)
    expect(page).toMatch(/const holds = canExport \?/)
  })
})
