/* The staff audit barrier (debt #46; 0052; SECURITY-R1 SEC-018, the R2 remainder; LP-6b).

   The operating side used to read the index administrator's audit chain: every row was an
   app_staff INSERT, so staff's `USING (true)` on ops.audit_event had to stay. Now:

     · `ops.is_index_chain(uuid)` answers "is this an index administrator's chain?" — a SECURITY
       DEFINER with a pinned search_path, EXECUTE for app_staff and app_index only;
     · the index administrator's rows are written as app_index — `writeAudit({ chain: 'index' })`,
       and `writeAudit` itself for a row it meets on an index chain — and the chain links and verifies;
     · a te_staff seat (app_compliance included) reads no row and no head of it, cannot write a row
       of it, and cannot move its head; app_index reads and writes its own chains and nothing else;
     · the regulator still reads it;
     · /admin/audit's chain list and a requested verify know nothing of it, while the index job's
       `audit_verify` (as app_index) and the platform `audit_verify` both check it, the platform
       run keeping its verdict off the record staff read, and paging a break on the index side;
     · the hourly anchor still names its head. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const db = testDatabase('staff_audit_barrier')

type Mods = {
  audit: typeof import('@/lib/queries/auth/audit')
  admin: typeof import('@/lib/queries/admin/audit')
  jobs: typeof import('@/lib/jobs/audit')
  indexJobs: typeof import('@/lib/jobs/index')
  client: typeof import('@/lib/db/client')
}
let m: Mods

let indexOrg: string
let staffOrg: string
let customer: string
let indexAdmin: string
let opsAdmin: string

beforeAll(async () => {
  // The application modules read DATABASE_URL when first imported: point it at this file's clone
  // first (tests/db/audit-ledger.test.ts's door).
  const u = new URL(process.env.DATABASE_URL as string)
  u.pathname = `/${db.name}`
  process.env.DATABASE_URL = u.toString()
  m = {
    audit: await import('@/lib/queries/auth/audit'),
    admin: await import('@/lib/queries/admin/audit'),
    jobs: await import('@/lib/jobs/audit'),
    indexJobs: await import('@/lib/jobs/index'),
    client: await import('@/lib/db/client'),
  }
  indexOrg = (await singletonTenant(db, 'benchmark_admin')).id
  staffOrg = (await singletonTenant(db, 'te_staff')).id
  customer = (await makeTenant(db, { name: 'Barrier Customer Ltd' })).id
  indexAdmin = await makeUser(db, { name: 'Index Admin' })
  await addMember(db, indexOrg, indexAdmin, 'index_admin')
  opsAdmin = await makeUser(db, { name: 'Ops Admin' })
  await addMember(db, staffOrg, opsAdmin, 'ops_admin')
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

const staffSession = () => ({ userId: opsAdmin, role: 'ops_admin', organizationId: staffOrg, orgType: 'te_staff' }) as never

async function countAs(role: 'app_staff' | 'app_compliance' | 'app_index' | 'app_regulator' | 'app_tenant', chain: string, tenantId: string | null = null) {
  const [r] = await db.as(role, { tenantId, userId: role === 'app_index' ? indexAdmin : opsAdmin }, (tx) =>
    tx<{ events: number; heads: number }[]>`
      SELECT (SELECT count(*)::int FROM ops.audit_event WHERE tenant_id = ${chain}::uuid) AS events,
             (SELECT count(*)::int FROM ops.audit_chain_head WHERE chain_key = ${chain}::uuid) AS heads`,
  )
  return r
}

describe('ops.is_index_chain (0052 §1)', () => {
  it('is a SECURITY DEFINER with a pinned search_path, owned by the migrator, for app_staff and app_index only', async () => {
    const [p] = await db.admin<{ definer: boolean; config: string[] | null; owner: string; public_exec: boolean; staff: boolean; idx: boolean; tenant: boolean; reg: boolean; volatile: string }[]>`
      SELECT p.prosecdef AS definer, p.proconfig AS config, pg_get_userbyid(p.proowner) AS owner, p.provolatile::text AS volatile,
             EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') AS public_exec,
             has_function_privilege('app_staff', p.oid, 'EXECUTE') AS staff,
             has_function_privilege('app_index', p.oid, 'EXECUTE') AS idx,
             has_function_privilege('app_tenant', p.oid, 'EXECUTE') AS tenant,
             has_function_privilege('app_regulator', p.oid, 'EXECUTE') AS reg
        FROM pg_proc p WHERE p.oid = 'ops.is_index_chain(uuid)'::regprocedure`
    expect(p).toMatchObject({ definer: true, owner: 'app_migrator', public_exec: false, staff: true, idx: true, tenant: false, reg: false, volatile: 's' })
    expect(p.config).toContain('search_path=pg_catalog, pg_temp')
  })

  it("answers true for an index administrator's chain only — never the platform chain or another organisation", async () => {
    const [r] = await db.as('app_staff', { userId: opsAdmin }, (tx) =>
      tx<{ idx: boolean; cust: boolean; staff: boolean; platform: boolean; nil: boolean; nobody: boolean }[]>`
        SELECT ops.is_index_chain(${indexOrg}::uuid) AS idx, ops.is_index_chain(${customer}::uuid) AS cust,
               ops.is_index_chain(${staffOrg}::uuid) AS staff, ops.is_index_chain(core.zero_uuid()) AS platform,
               ops.is_index_chain(NULL) AS nil, ops.is_index_chain(gen_random_uuid()) AS nobody`,
    )
    expect(r).toEqual({ idx: true, cust: false, staff: false, platform: false, nil: false, nobody: false })
  })
})

describe("the index administrator's rows are written as app_index (0052 §2)", () => {
  it("writeAudit({ chain: 'index' }) writes on the index chain as app_index, and the chain links", async () => {
    const a = await m.audit.writeAudit({ chain: 'index', tenantId: indexOrg, actorUserId: indexAdmin, actorRole: 'index_admin', action: 'index.series.publish', resource: `tenant:${indexOrg}`, meta: { outcome: 'ok' } })
    const b = await m.audit.writeAudit({ chain: 'index', tenantId: indexOrg, actorUserId: indexAdmin, actorRole: 'index_admin', action: 'index.series.publish', resource: `tenant:${indexOrg}`, meta: { outcome: 'ok' } })
    expect(a).not.toBeNull()
    expect(b).not.toBeNull()
    const rows = await db.migrator<{ id: string; tenant_id: string }[]>`SELECT id::text, tenant_id::text FROM ops.audit_event WHERE id IN (${a!}::bigint, ${b!}::bigint) ORDER BY id`
    expect(rows.map((r) => r.tenant_id)).toEqual([indexOrg, indexOrg])
    const [head] = await db.migrator<{ last_id: string }[]>`SELECT last_id::text FROM ops.audit_chain_head WHERE chain_key = ${indexOrg}::uuid`
    expect(head.last_id).toBe(b)
  })

  it('writeAudit routes a row it meets on an index chain to the index side (a shared guard cannot forget)', async () => {
    const id = await m.audit.writeAudit({ tenantId: indexOrg, actorUserId: indexAdmin, actorRole: 'index_admin', action: 'auth.password.change', resource: `user:${indexAdmin}`, meta: { outcome: 'ok' } })
    expect(id).not.toBeNull()
    const [row] = await db.migrator<{ tenant_id: string }[]>`SELECT tenant_id::text FROM ops.audit_event WHERE id = ${id!}::bigint`
    expect(row.tenant_id).toBe(indexOrg)
  })

  it("with no tenant, it writes on the index administrator's own chain (the jobs)", async () => {
    const id = await m.audit.writeAudit({ chain: 'index', tenantId: null, actorUserId: null, action: 'index.job.run', resource: 'job:audit_verify', meta: { examined: 0 } })
    const [row] = await db.migrator<{ tenant_id: string | null }[]>`SELECT tenant_id::text FROM ops.audit_event WHERE id = ${id!}::bigint`
    expect(row.tenant_id).toBe(indexOrg)
  })

  it('writeAudit still writes a customer chain and the platform chain as staff', async () => {
    const onCustomer = await m.audit.writeAudit({ tenantId: customer, actorUserId: opsAdmin, actorRole: 'ops_admin', action: 'register.export', resource: `tenant:${customer}`, meta: { outcome: 'ok' } })
    const onPlatform = await m.audit.writeAudit({ tenantId: null, actorUserId: opsAdmin, action: 'auth.sign_in', meta: { outcome: 'ok' } })
    expect(onCustomer).not.toBeNull()
    expect(onPlatform).not.toBeNull()
    expect(await countAs('app_staff', customer)).toMatchObject({ events: 1, heads: 1 })
  })
})

describe('the operating side does not read, write or move an index chain (0052 §3)', () => {
  it('a staff seat — and a compliance seat — reads no row and no head of it; app_index and the regulator do', async () => {
    expect(await countAs('app_staff', indexOrg)).toEqual({ events: 0, heads: 0 })
    expect(await countAs('app_compliance', indexOrg)).toEqual({ events: 0, heads: 0 })
    const [all] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE tenant_id = ${indexOrg}::uuid`
    expect(all.n).toBeGreaterThanOrEqual(4)
    expect(await countAs('app_index', indexOrg)).toEqual({ events: all.n, heads: 1 })
    expect(await countAs('app_regulator', indexOrg)).toEqual({ events: all.n, heads: 1 })
    // Nor does a sweep of the whole table find one.
    const [swept] = await db.as('app_staff', { userId: opsAdmin }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE ops.is_index_chain(tenant_id)`)
    expect(swept.n).toBe(0)
  })

  it('a staff seat cannot write a row of it — linked to the real head or to the genesis', async () => {
    const [head] = await db.migrator<{ h: string; g: string }[]>`
      SELECT last_hash AS h, ops.audit_genesis(${indexOrg}::uuid) AS g FROM ops.audit_chain_head WHERE chain_key = ${indexOrg}::uuid`
    const [before] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE tenant_id = ${indexOrg}::uuid`
    const forge = (prev: string) =>
      db.as('app_staff', { userId: opsAdmin }, (tx) => tx`INSERT INTO ops.audit_event (tenant_id, action, prev_hash, hash) VALUES (${indexOrg}, 'staff.forged', ${prev}, ${'a'.repeat(64)})`)
    // The head is invisible to the staff trigger, so a row linked to it reads as a broken genesis
    // (23514); one linked to the genesis meets the barrier itself (42501). Either way, no row.
    await expect(forge(head.h)).rejects.toMatchObject({ code: '23514' })
    await expect(forge(head.g)).rejects.toMatchObject({ code: '42501' })
    const [after] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.audit_event WHERE tenant_id = ${indexOrg}::uuid`
    expect(after.n).toBe(before.n)
  })

  it('a staff seat cannot move its head — the UPDATE reaches no row', async () => {
    const [before] = await db.migrator<{ h: string }[]>`SELECT last_hash AS h FROM ops.audit_chain_head WHERE chain_key = ${indexOrg}::uuid`
    const moved = await db.as('app_staff', { userId: opsAdmin }, (tx) => tx`UPDATE ops.audit_chain_head SET last_hash = ${'b'.repeat(64)} WHERE chain_key = ${indexOrg}::uuid`)
    expect(moved.count).toBe(0)
    await expect(
      db.as('app_staff', { userId: opsAdmin }, (tx) => tx`INSERT INTO ops.audit_chain_head (chain_key, last_hash) VALUES (${indexOrg}, ${'c'.repeat(64)})`),
    ).rejects.toBeDefined()
    const [after] = await db.migrator<{ h: string }[]>`SELECT last_hash AS h FROM ops.audit_chain_head WHERE chain_key = ${indexOrg}::uuid`
    expect(after.h).toBe(before.h)
  })

  it('app_index reads and writes its own chains only — not a customer chain, not the platform chain', async () => {
    expect(await countAs('app_index', customer)).toEqual({ events: 0, heads: 0 })
    const [platform] = await db.as('app_index', { userId: indexAdmin }, (tx) =>
      tx<{ events: number; heads: number }[]>`
        SELECT (SELECT count(*)::int FROM ops.audit_event WHERE tenant_id IS NULL) AS events,
               (SELECT count(*)::int FROM ops.audit_chain_head WHERE chain_key = core.zero_uuid()) AS heads`,
    )
    expect(platform).toEqual({ events: 0, heads: 0 })
    const [genesis] = await db.migrator<{ g: string }[]>`SELECT ops.audit_genesis(NULL) AS g`
    await expect(
      db.as('app_index', { userId: indexAdmin }, (tx) => tx`INSERT INTO ops.audit_event (tenant_id, action, prev_hash, hash) VALUES (NULL, 'index.forged', ${genesis.g}, ${'d'.repeat(64)})`),
    ).rejects.toMatchObject({ code: '42501' })
  })
})

describe('the readers and the verifiers', () => {
  it('/admin/audit lists no index chain, and a requested verify of one answers nothing', async () => {
    const chains = await m.admin.listChains(staffSession())
    expect(chains.map((c) => c.chainKey)).not.toContain(indexOrg)
    expect(chains.map((c) => c.chainKey)).toContain(customer)
    expect(await m.admin.verifyRequestedChain(staffSession(), indexOrg)).toBeNull()
  })

  it("the index job's audit_verify checks the chain as app_index and finds it intact", async () => {
    const run = await m.indexJobs.auditVerify()
    expect(run).toMatchObject({ kind: 'audit_verify', alerts: 0 })
    expect(run.detail).toMatchObject({ chains: 1, broken: 0 })
    expect(Number(run.detail.events)).toBeGreaterThanOrEqual(4)
  })

  it('the platform audit_verify checks it too, and keeps its verdict off the record staff read', async () => {
    const run = await m.jobs.auditVerify()
    expect(run.detail).toMatchObject({ indexChains: 1, indexBroken: 0, broken: 0 })
    expect(Object.keys(run.detail.verdicts as Record<string, unknown>)).not.toContain(indexOrg)
    expect(Object.keys(run.detail.verdicts as Record<string, unknown>)).toContain(customer)
  })

  it('the hourly anchor still names the index head', async () => {
    const anchor = await m.jobs.sendAnchor()
    expect(anchor.heads.map((h) => h.chain_key)).toContain(indexOrg)
    expect(anchor.heads.map((h) => h.chain_key)).toContain(customer)
  })

  it('a tampered index row pages the index administrator, not the operating side, from both verifiers', async () => {
    const [victim] = await db.migrator<{ id: string }[]>`SELECT id::text FROM ops.audit_event WHERE tenant_id = ${indexOrg}::uuid ORDER BY id LIMIT 1`
    await db.admin`UPDATE ops.audit_event SET detail = '{"outcome":"edited"}'::jsonb WHERE id = ${victim.id}::bigint`

    const platform = await m.jobs.auditVerify()
    expect(platform.detail).toMatchObject({ indexChains: 1, indexBroken: 1, broken: 0 })
    expect(String(platform.detail.brokenChains ?? '')).not.toContain(indexOrg)
    const indexRun = await m.indexJobs.auditVerify()
    expect(indexRun.detail).toMatchObject({ broken: 1 })

    const subject = `index_audit:${indexOrg}`
    const [all] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE subject_ref = ${subject} AND acknowledged_at IS NULL`
    expect(all.n).toBe(1)
    const [seenByStaff] = await db.as('app_staff', { userId: opsAdmin }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE subject_ref = ${subject}`)
    expect(seenByStaff.n).toBe(0)
    const [seenByIndex] = await db.as('app_index', { userId: indexAdmin }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE subject_ref = ${subject}`)
    expect(seenByIndex.n).toBe(1)
    const [platformPage] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE subject_ref = ${`audit_chain:${indexOrg}`}`
    expect(platformPage.n).toBe(0)
  })
})
