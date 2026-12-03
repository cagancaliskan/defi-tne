/* WHICH DATABASE ROLE A TRANSACTION RUNS AS (LP-6, 25 Sep 2026; ADR-10 as amended by ADR-0012).

   The org type decides (ADR-10), with one exception: compliance and head_compliance — and the
   compliance jobs, which name it through `asComplianceJob` — run as `app_compliance`, the one
   role 0907 lets read the case tables. Every other staff seat, and a staff-shaped session with
   no seat, stays app_staff. Asserted through `withSession` itself: the `SET LOCAL ROLE` it
   sends is the thing that matters, not a helper's return value. */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

const sent = vi.hoisted(() => ({ roles: [] as string[] }))
vi.mock('@/lib/db/client', () => ({
  db: {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        execute: async (q: { queryChunks?: { value?: string[] }[] }) => {
          const text = (q.queryChunks ?? []).flatMap((c) => c.value ?? []).join('')
          const m = /^SET LOCAL ROLE (\w+)$/.exec(text)
          if (m) sent.roles.push(m[1])
        },
      }),
  },
}))

const { withSession, withStaff, withIndex, withRegulator, dbRoleFor } = await import('@/lib/db/withSession')
const { asComplianceJob } = await import('@/lib/queries/compliance/sql')

async function roleOf(run: (fn: () => Promise<void>) => Promise<unknown>): Promise<string | undefined> {
  sent.roles = []
  await run(async () => {})
  return sent.roles[0]
}

describe('dbRoleFor / withSession', () => {
  it.each([
    ['compliance', 'app_compliance'],
    ['head_compliance', 'app_compliance'],
    ['desk', 'app_staff'],
    ['desk_lead', 'app_staff'],
    ['ops_admin', 'app_staff'],
    ['officer_ceo', 'app_staff'],
    ['officer_cto', 'app_staff'],
    ['officer_fin', 'app_staff'],
    [null, 'app_staff'],
  ] as const)('a te_staff seat %s runs as %s', async (role, db) => {
    expect(await roleOf((fn) => withStaff({ userId: 'u', role }, fn))).toBe(db)
  })

  it('a compliance job runs as app_compliance', async () => {
    expect(await roleOf((fn) => asComplianceJob(fn))).toBe('app_compliance')
  })

  it('the compliance role name never leaves te_staff: a customer, index or regulator seat keeps its org type\'s role', async () => {
    expect(await roleOf((fn) => withSession({ tenantId: 't', userId: 'u', orgType: 'customer', role: 'compliance', jobDbRole: 'app_compliance' }, fn))).toBe('app_tenant')
    expect(await roleOf((fn) => withIndex({ userId: 'u', role: 'compliance', jobDbRole: 'app_compliance' }, fn))).toBe('app_index')
    expect(await roleOf((fn) => withRegulator({ userId: 'u', role: 'head_compliance' }, fn))).toBe('app_regulator')
    expect(dbRoleFor({ orgType: 'provider', role: 'head_compliance' })).toBe('app_tenant')
  })

  it('an unknown org type is refused before the database is touched', async () => {
    sent.roles = []
    await expect(withSession({ tenantId: null, userId: null, orgType: 'nobody' as never, role: null }, async () => {})).rejects.toThrow(/unknown org_type/)
    expect(sent.roles).toEqual([])
  })
})

describe('only asComplianceJob names the database role', () => {
  const ROOT = process.cwd()
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p, out)
      else if (/\.tsx?$/.test(name)) out.push(relative(ROOT, p).split(sep).join('/'))
    }
    return out
  }
  it('no other file passes `jobDbRole:` into a session', () => {
    const files = ['app', 'components', 'lib', 'scripts'].flatMap((d) => walk(join(ROOT, d)))
    expect(files.length).toBeGreaterThan(300)
    const naming = files.filter((f) => /\bjobDbRole:\s*'app_compliance'/.test(readFileSync(join(ROOT, f), 'utf8')))
    expect(naming).toEqual(['lib/queries/compliance/sql.ts'])
  })
})
