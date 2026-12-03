/* An impersonated download is never recorded as the customer's own (SECURITY-R2 SEC2-018).

   Every Server Action writes its audit rows through its area's guard, and every guard's
   `stamped()` adds `impersonatedBy` last. A ROUTE HANDLER calls `writeAudit` itself and never met
   that rule: the Register's three exports, the Market export and `areaRefusedInHandler` wrote
   `actorUserId: session.userId` alone, so an operator impersonating a customer downloaded the
   commitment book as the customer. `handlerAuditMeta(session, meta)` (lib/auth/handler-audit.ts)
   is the same rule for a handler.

     · the scan: every `writeAudit(` and `writeAuditOnce(` in a `route.ts` under `app/`, and the
       one in `areaRefusedInHandler`, builds its detail through `handlerAuditMeta(session, …)` —
       so a new handler that forgets fails here, not in an investigation;
     · the rows: each export, downloaded under an impersonation, writes `impersonatedBy` — and
       downloaded by the person themselves, writes exactly the detail it always did;
     · the helper: the stamp goes on last (a forged `impersonatedBy` in the detail is
       overwritten), and a session that is the person's own gets its detail back untouched.

   The call sites move to the helper in the SEC2 hand-off commit (H-3); until it lands the scan
   and the rows name each one still writing without it. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { handlerAuditMeta } from '@/lib/auth/handler-audit'

const ROOT = process.cwd()

function routeFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e)
    if (statSync(p).isDirectory()) routeFiles(p, out)
    else if (e === 'route.ts') out.push(relative(ROOT, p))
  }
  return out
}

/** The argument text of every `name(` call in `src`, parentheses balanced, strings skipped. */
function callsOf(src: string, name: 'writeAudit' | 'writeAuditOnce'): string[] {
  const out: string[] = []
  const re = new RegExp(`\\b${name}\\(`, 'g')
  for (const m of src.matchAll(re)) {
    const start = m.index + m[0].length
    let depth = 1
    let quote: string | null = null
    let i = start
    for (; i < src.length && depth > 0; i++) {
      const c = src[i]
      if (quote) {
        if (c === '\\') i++
        else if (c === quote) quote = null
        continue
      }
      if (c === "'" || c === '"' || c === '`') quote = c
      else if (c === '(') depth++
      else if (c === ')') depth--
    }
    out.push(src.slice(start, i - 1))
  }
  return out
}

/** The body of `export async function <fn>(` in `src`, up to the next top-level declaration. */
function functionBody(src: string, fn: string): string {
  const at = src.indexOf(`export async function ${fn}(`)
  if (at < 0) return ''
  const next = src.slice(at + 1).search(/\n(export |async function |function |const )/)
  return next < 0 ? src.slice(at) : src.slice(at, at + 1 + next)
}

const STAMPED = /\bmeta:\s*handlerAuditMeta\(session\b/

const routes = routeFiles(join(ROOT, 'app'))
const sites = routes.flatMap((file) => {
  const src = readFileSync(join(ROOT, file), 'utf8')
  return (['writeAudit', 'writeAuditOnce'] as const).flatMap((name) => callsOf(src, name).map((args, n) => ({ where: `${file} ${name} #${n + 1}`, args })))
})
const GATE = 'components/auth/customer-gate.tsx'
const handlerGate = functionBody(readFileSync(join(ROOT, GATE), 'utf8'), 'areaRefusedInHandler')

describe('SEC2-018: every audit row a route handler writes goes through handlerAuditMeta', () => {
  it('the scan is not silently empty: the four exports and the briefing PDF write rows', () => {
    expect(routes.length).toBeGreaterThanOrEqual(15)
    expect(sites.length).toBeGreaterThanOrEqual(5)
  })

  it.each(sites.map((s) => [s.where, s.args] as const))('%s builds its meta with handlerAuditMeta(session, …)', (_where, args) => {
    expect(args, 'a route handler writes `meta: handlerAuditMeta(session, …)` (lib/auth/handler-audit.ts)').toMatch(STAMPED)
  })

  it(`${GATE} areaRefusedInHandler stamps its refusal row the same way`, () => {
    expect(handlerGate, 'areaRefusedInHandler was not found').not.toBe('')
    const calls = [...callsOf(handlerGate, 'writeAuditOnce'), ...callsOf(handlerGate, 'writeAudit')]
    expect(calls.length).toBeGreaterThan(0)
    for (const args of calls) expect(args).toMatch(STAMPED)
  })

  it('the scanner reads a call whole, nested parentheses and strings included', () => {
    const [args] = callsOf("await writeAudit({ a: f(g(1)), s: ')(', meta: handlerAuditMeta(session, { n: x.length }) })\nnext()", 'writeAudit')
    expect(args).toBe("{ a: f(g(1)), s: ')(', meta: handlerAuditMeta(session, { n: x.length }) }")
    expect(args).toMatch(STAMPED)
    expect(callsOf("writeAudit({ meta: { rows } })", 'writeAudit')[0]).not.toMatch(STAMPED)
  })
})

describe('handlerAuditMeta — the stamped() rule for a handler', () => {
  it("the person's own session gets its detail back untouched: the same object", () => {
    const meta = { rows: 3, view: 'open' }
    expect(handlerAuditMeta({ impersonatedBy: null }, meta)).toBe(meta)
    expect(handlerAuditMeta({}, meta)).toBe(meta)
    expect(handlerAuditMeta(null, meta)).toBe(meta)
    expect(handlerAuditMeta(null)).toBeUndefined()
  })

  it('an impersonation adds the administrator, last, over anything the detail claims', () => {
    expect(handlerAuditMeta({ impersonatedBy: 'staff-1' }, { rows: 3 })).toEqual({ rows: 3, impersonatedBy: 'staff-1' })
    expect(handlerAuditMeta({ impersonatedBy: 'staff-1' }, { rows: 3, impersonatedBy: 'forged' })).toEqual({ rows: 3, impersonatedBy: 'staff-1' })
    expect(handlerAuditMeta({ impersonatedBy: 'staff-1' })).toEqual({ impersonatedBy: 'staff-1' })
    const meta = { rows: 1 }
    handlerAuditMeta({ impersonatedBy: 'staff-1' }, meta)
    expect(meta).toEqual({ rows: 1 })
  })
})

/* ── the rows each export writes ─────────────────────────────────────────────────────────── */

const fake = vi.hoisted(() => ({
  session: null as null | Record<string, unknown>,
  audits: [] as { action: string; actorUserId: string | null; meta?: Record<string, unknown> }[],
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
    activeTenant: (s: S) =>
      !s.organizationId || !s.orgType || !s.role
        ? null
        : { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId },
  }
})

vi.mock('@/lib/queries/auth/audit', () => {
  const writeAudit = async (a: { action: string; actorUserId: string | null; meta?: Record<string, unknown> }) => {
    fake.audits.push({ action: a.action, actorUserId: a.actorUserId, meta: a.meta })
    return 'audit-1'
  }
  return { writeAudit, writeAuditOnce: (_key: string, a: Parameters<typeof writeAudit>[0]) => writeAudit(a) }
})

// What each export reads is not under test here — only the row it writes. Empty books.
vi.mock('@/lib/queries/register/governance', () => ({
  AUDIT_IP_VERB: 'settings.security.write',
  auditEvents: async () => [],
  reviewedScheduleRows: async () => [],
}))
vi.mock('@/lib/queries/register/computations', () => ({ computationBundle: async () => ({ forecasts: new Map() }) }))
vi.mock('@/lib/queries/register/commitments', () => ({ listCommitments: async () => [] }))
vi.mock('@/components/auth/customer-gate', () => ({ areaRefusedInHandler: async () => false }))
vi.mock('@/lib/queries/market/blotter', () => {
  const none = async () => ({ rows: [] })
  return {
    readDocuments: none,
    documentsCsv: () => 'document\n',
    readTransfers: async () => [],
    transferRowsOf: () => [],
    transfersCsv: () => '',
    transfersView: () => 'open',
    readRequestsMine: none,
    readRequestsQuote: none,
    requestsCsv: () => '',
    requestsView: () => 'mine',
    moneyView: () => 'settlements',
    readSettlements: async () => null,
    readInvoices: async () => null,
    readJournal: async () => null,
    settlementsCsv: () => '',
    invoicesCsv: () => '',
    journalCsv: () => '',
  }
})

const EXPORTS: { name: string; action: string; get: () => Promise<Response> }[] = [
  // Moved at B1-R (V27): the audit chain under Settings, the schedule and the book beside Commitments.
  { name: 'settings/audit/export', action: 'register.export', get: async () => (await import('@/app/[locale]/(customer)/settings/audit/export/route')).GET() },
  { name: 'register/commitments/export/accounting', action: 'register.export', get: async () => (await import('@/app/[locale]/(customer)/register/commitments/export/accounting/route')).GET() },
  { name: 'register/commitments/export', action: 'register.export', get: async () => (await import('@/app/[locale]/(customer)/register/commitments/export/route')).GET() },
  {
    name: 'market/export',
    action: 'market.export',
    get: async () => (await import('@/app/[locale]/(customer)/market/export/route')).GET(new Request('http://localhost/en/market/export?tab=documents')),
  },
]

const OWNER = {
  sessionId: 's', userId: 'u-owner', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
  organizationId: 'org-1', organizationName: 'Org', role: 'owner', orgType: 'customer', kybTier: 'T2',
  accountKind: 'company', activeMembers: 2, grants: [], memberships: [], impersonatedBy: null, ip: null,
}

describe('SEC2-018: the row each export writes', () => {
  beforeEach(() => {
    fake.session = null
    fake.audits = []
  })

  it.each(EXPORTS.map((e) => [e.name, e] as const))('%s under an impersonation: the row names the administrator', async (_name, e) => {
    fake.session = { ...OWNER, impersonatedBy: 'staff-7' }
    const res = await e.get()
    expect(res.status).toBe(200)
    const row = fake.audits.find((a) => a.action === e.action)
    expect(row, `${e.name} wrote no ${e.action} row`).toBeDefined()
    expect(row!.actorUserId).toBe('u-owner')
    expect(row!.meta?.impersonatedBy).toBe('staff-7')
  })

  it.each(EXPORTS.map((e) => [e.name, e] as const))("%s by the person themselves: the detail carries no impersonatedBy", async (_name, e) => {
    fake.session = { ...OWNER }
    const res = await e.get()
    expect(res.status).toBe(200)
    const row = fake.audits.find((a) => a.action === e.action)
    expect(row).toBeDefined()
    expect(row!.meta).not.toHaveProperty('impersonatedBy')
  })
})
