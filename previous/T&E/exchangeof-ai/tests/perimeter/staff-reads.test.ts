/* THE QUERY BELT'S REGISTRY (25 Sep 2026, founder answer 5; ADR-0012 staff least privilege, T3).

   lib/queries/staff-reads.ts names every staff read and the verbs it needs. This holds it to
   the tree and to the page rules:

     1. every exported function in lib/queries/{desk,compliance,admin}/<file>.ts whose first
        parameter is the session is in the registry, and every row names one that exists (the
        trick tests/perimeter/action-registry.test.ts plays on the actions);
     2. every staff page's reads admit every role its read rule admits — so no page a seat may
        open throws `ReadRefused` once the LP lanes move the reads onto `readAs*`;
     3. the registry × `PERMS` equals staff-reach.golden.json: which role reaches which read. A
        change in who reads what is a reviewed diff of that file;
     4. `holdsVerb` (the belt's restatement) is `can`, and `requireRead` throws before any
        transaction.

   The registry and the golden change together: regenerate the golden from the registry and
   read the diff. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { OrgType } from '@/domain/enums'
import { mayOpenRole } from '@/lib/auth/page-read'
import { ALL_ROLES, PERMISSIONS, ROLES_BY_ORG_TYPE, hasPermission, orgTypeOfRole, type Role } from '@/lib/auth/roles'
import { STAFF_READS, needOf } from '@/lib/queries/staff-reads'
import { areaOf } from '@/lib/routes'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/perimeter: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
  getSession: async () => null,
}))
vi.mock('@/components/app/shell-data', () => ({ shellData: async () => ({ areas: [], nav: [], palette: [] }) }))
const sessions = vi.hoisted(() => ({ opened: 0 }))
vi.mock('@/lib/db/withSession', () => ({
  DB_ROLE_BY_ORG_TYPE: { customer: 'app_tenant', provider: 'app_tenant', te_staff: 'app_staff', benchmark_admin: 'app_index', regulator_readonly: 'app_regulator' },
  withStaff: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    sessions.opened++
    return fn({})
  },
  withRegulator: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    sessions.opened++
    return fn({})
  },
  withSession: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
    sessions.opened++
    return fn({})
  },
}))

const { can } = await import('@/lib/auth/access')
const { ReadRefused, holdsVerb, isReadRefused, requireRead } = await import('@/lib/queries/read-refused')
const { readAsDesk } = await import('@/lib/queries/desk/sql')
const { readAsCompliance } = await import('@/lib/queries/compliance/sql')
const { readAsAdmin, readAsRegulator } = await import('@/lib/queries/admin/sql')

const ROOT = process.cwd()
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(relative(ROOT, p).split(sep).join('/'))
  }
  return out
}

const QUERY_FILES = ['desk', 'compliance', 'admin']
  .flatMap((area) => readdirSync(join(ROOT, 'lib', 'queries', area)).map((f) => `lib/queries/${area}/${f}`))
  .filter((f) => f.endsWith('.ts') && !f.endsWith('/sql.ts'))

/** Every exported function that takes the session first and answers a promise — a read that
 *  opens its own transaction: `<area>/<file>.<fn>`. A predicate over the session
 *  (`mayReadAudit`) answers a boolean and reads nothing. */
function sessionReads(): string[] {
  const out: string[] = []
  for (const file of QUERY_FILES) {
    const mod = file.replace(/^lib\/queries\//, '').replace(/\.ts$/, '')
    for (const m of code(file).matchAll(/export (async )?function (\w+)(?:<[^>]*>)?\(\s*(\w+)\??\s*:[^)]*\)\s*(?::\s*([^{]+))?\{/g)) {
      const promises = m[1] !== undefined || /^Promise</.test((m[4] ?? '').trim())
      if (m[3] === 'session' && promises) out.push(`${mod}.${m[2]}`)
    }
  }
  return out.sort()
}

const rolesAdmittedBy = (need: readonly string[]) => ALL_ROLES.filter((r) => need.some((p) => hasPermission(r, p as never)))

describe('T3 · every staff read is registered with its verbs', () => {
  it('the sweep has something to sweep', () => {
    expect(QUERY_FILES.length).toBeGreaterThan(25)
    expect(sessionReads().length).toBeGreaterThan(55)
  })

  it('every exported session read has a row, and every row names one that exists', () => {
    const registered = STAFF_READS.map((r) => r.name as string).sort()
    const found = sessionReads()
    expect(found.filter((n) => !registered.includes(n)), 'a read with no row').toEqual([])
    expect(registered.filter((n) => !found.includes(n)), 'a row with no read').toEqual([])
    expect(new Set(registered).size, 'one row per read').toBe(registered.length)
  })

  it('every row needs at least one verb, every verb is real, and needOf answers it', () => {
    const known = new Set<string>(PERMISSIONS)
    for (const r of STAFF_READS) {
      expect(r.need.length, r.name).toBeGreaterThan(0)
      for (const p of r.need) expect(known.has(p), `${r.name} → ${p}`).toBe(true)
      expect(needOf(r.name)).toEqual(r.need)
    }
  })

  it('no customer, provider or index role reaches a staff read', () => {
    for (const role of [...ROLES_BY_ORG_TYPE.customer, ...ROLES_BY_ORG_TYPE.provider, ...ROLES_BY_ORG_TYPE.benchmark_admin] as Role[]) {
      expect(STAFF_READS.filter((r) => r.need.some((p) => hasPermission(role, p))).map((r) => r.name), role).toEqual([])
    }
  })
})

describe('T3 · the read shims are gone (LP closing gate)', () => {
  /* `asDesk` / `asCompliance` / `asAdmin` served reads for one wave as deprecated shims of the
     `readAs*` belt. The LP closing gate moved the last read off them; they remain only as the
     transaction a server action opens after its `assert`. Any other caller — a query, a page, a
     component, a job — would be a read with no verb. */
  it('only server actions call asDesk, asCompliance or asAdmin', () => {
    const SQL_HELPERS = new Set(['lib/queries/desk/sql.ts', 'lib/queries/compliance/sql.ts', 'lib/queries/admin/sql.ts'])
    const files = ['app', 'components', 'lib'].flatMap((d) => walk(join(ROOT, d))).filter((f) => /\.tsx?$/.test(f) && !SQL_HELPERS.has(f))
    expect(files.length).toBeGreaterThan(300)
    const callers = files.filter((f) => /\bas(?:Desk|Compliance|Admin)\(/.test(code(f)))
    expect(callers.length, 'the actions still write through them').toBeGreaterThan(10)
    expect(callers.filter((f) => !f.startsWith('lib/actions/'))).toEqual([])
  })
})

describe('T3 · a page a seat may open never calls a read that refuses it', () => {
  /** The staff reads a page file imports, by registry name. */
  function readsOf(file: string): string[] {
    const out: string[] = []
    for (const m of code(file).matchAll(/import\s*\{([^}]*)\}\s*from\s*'@\/lib\/queries\/((?:desk|compliance|admin)\/[a-z-]+)'/g)) {
      for (const name of m[1].split(',').map((s) => s.trim()).filter((s) => s && !s.startsWith('type '))) {
        const full = `${m[2]}.${name.split(/\s+as\s+/)[0]}`
        if (STAFF_READS.some((r) => r.name === full)) out.push(full)
      }
    }
    return out
  }
  const pageUrl = (file: string) =>
    '/' + file.slice('app/[locale]/(staff)/'.length).replace(/\/?page\.tsx$/, '').split('/').filter(Boolean).map((s) => (/^\[.+\]$/.test(s) ? 'x' : s)).join('/')

  it('every role a staff page\'s read rule admits holds a verb of every read the page imports', () => {
    const pages = walk(join(ROOT, 'app', '[locale]', '(staff)')).filter((f) => f.endsWith('/page.tsx'))
    // W6-R: fifteen staff pages (A6 §2); their views and sheets are held by the page that imports them.
    expect(pages.length).toBeGreaterThan(12)
    const gaps: string[] = []
    let checked = 0
    for (const file of pages) {
      const url = pageUrl(file)
      const area = areaOf(url)
      const opens = ALL_ROLES.filter((r) => mayOpenRole(r, url) && orgTypeOfRole(r) === (area === 'regulator' ? 'regulator_readonly' : 'te_staff'))
      for (const read of readsOf(file)) {
        checked++
        const admitted = rolesAdmittedBy(needOf(read as never))
        for (const r of opens) if (!admitted.includes(r)) gaps.push(`${url}: ${r} opens the page, ${read} refuses it`)
      }
    }
    /* W6-R: most reads moved out of the page files into the merged pages' views and sheets, each of
       which carries its own `QUERY_READ` rule (tests/unit/auth/query-read.test.ts); the reads a page
       file still imports itself are checked here. */
    expect(checked).toBeGreaterThan(15)
    expect(gaps).toEqual([])
  })
})

describe('T3 · staff-reach.golden.json — which role reaches which read', () => {
  it('the registry × PERMS equals the golden', () => {
    const golden = JSON.parse(readFileSync(join(ROOT, 'tests', 'perimeter', 'staff-reach.golden.json'), 'utf8')) as Record<string, string[]>
    const now: Record<string, string[]> = {}
    for (const role of ALL_ROLES) now[role] = STAFF_READS.filter((r) => r.need.some((p) => hasPermission(role, p))).map((r) => r.name as string).sort()
    expect(now).toEqual(golden)
  })
})

describe('T3 · the belt refuses before any transaction', () => {
  const ORG_TYPES = Object.keys(ROLES_BY_ORG_TYPE) as OrgType[]
  const seat = (role: Role | null, orgType: OrgType | null, extra: Record<string, unknown> = {}) =>
    ({
      sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
      organizationId: 'o', organizationName: 'O', role, orgType, kybTier: 'T2', memberships: [], impersonatedBy: null, ip: null, ...extra,
    }) as never

  it('holdsVerb is can() for every role × organisation type × verb × hold × impersonation', () => {
    let compared = 0
    for (const role of ALL_ROLES) {
      for (const orgType of ORG_TYPES) {
        for (const extra of [{}, { impersonatedBy: 'ops' }, { hold: 'mfa_enrolment' }, { hold: 'trading_prohibition' }]) {
          const s = seat(role, orgType, extra)
          for (const p of PERMISSIONS) {
            expect(holdsVerb(s, p), `${role}@${orgType} ${JSON.stringify(extra)} ${p}`).toBe(can(s, p))
            compared++
          }
        }
      }
    }
    expect(compared).toBe(ALL_ROLES.length * ORG_TYPES.length * 4 * PERMISSIONS.length)
  })

  it('requireRead throws ReadRefused naming the need and the role, and passes a holder', () => {
    const need = needOf('compliance/sanctions.sanctionsView')
    let thrown: unknown = null
    try {
      requireRead(seat('desk', 'te_staff'), need)
    } catch (e) {
      thrown = e
    }
    expect(thrown).toBeInstanceOf(ReadRefused)
    expect(isReadRefused(thrown)).toBe(true)
    expect((thrown as InstanceType<typeof ReadRefused>).need).toEqual(['compliance.case.read'])
    expect((thrown as InstanceType<typeof ReadRefused>).role).toBe('desk')
    expect(() => requireRead(seat('compliance', 'te_staff'), need)).not.toThrow()
    // An empty need opens for nobody.
    expect(() => requireRead(seat('compliance', 'te_staff'), [])).toThrow(ReadRefused)
    // A held session and a misfit seat hold nothing.
    expect(() => requireRead(seat('compliance', 'te_staff', { hold: 'mfa_enrolment' }), need)).toThrow(ReadRefused)
    expect(() => requireRead(seat('compliance', 'customer'), need)).toThrow(ReadRefused)
  })

  it.each([
    ['readAsDesk', () => readAsDesk, 'desk/deals.dealBoard', 'officer_ceo', 'desk'],
    ['readAsCompliance', () => readAsCompliance, 'compliance/kyb.kybQueue', 'ops_admin', 'head_compliance'],
    ['readAsAdmin', () => readAsAdmin, 'admin/users.listUsers', 'officer_cto', 'ops_admin'],
    ['readAsRegulator', () => readAsRegulator, 'admin/regulator.regulatorTenants', 'ops_admin', 'reader'],
  ] as const)('%s opens no transaction for a refused seat and one for a holder', async (_name, helper, read, refused, holder) => {
    const run = helper() as (s: never, need: readonly string[], fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>
    const need = needOf(read as never)
    sessions.opened = 0
    await expect(run(seat(refused, orgTypeOfRole(refused)), need, async () => 'rows')).rejects.toBeInstanceOf(ReadRefused)
    expect(sessions.opened, 'no transaction before the refusal').toBe(0)
    await expect(run(seat(holder, orgTypeOfRole(holder)), need, async () => 'rows')).resolves.toBe('rows')
    expect(sessions.opened).toBe(1)
  })
})
