/* SECURITY-R1 fix round (verifier 3 #2): `audit_verify` and the page's `verifyOneChain` read a
   chain's head and its rows as ONE cut — the head first, then the rows up to it — so an ordinary
   write landing in between (a sign-in on the platform chain, a request error) is not a `head`
   break and pages no false Sev-1. The concurrent writer is simulated at the exact point the
   verifier reads the rows. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { EPOCH, pointAtClone } from '../actions/auth/ba-harness'
import { testDatabase } from '../helpers/db'
import { makeTenant } from '../helpers/factories'

const hook = vi.hoisted(() => ({ injectInto: null as string | null, injected: 0 }))

vi.mock('@/lib/queries/admin/audit', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@/lib/queries/admin/audit')>()
  return {
    ...orig,
    readAuditChain: async (tx: Parameters<typeof orig.readAuditChain>[0], chainKey: string, upTo?: string | null) => {
      if (hook.injectInto !== null && chainKey === hook.injectInto) {
        hook.injectInto = null
        const { writeAudit } = await import('@/lib/queries/auth/audit')
        const tenantId = chainKey === orig.PLATFORM_CHAIN_KEY ? null : chainKey
        if (await writeAudit({ tenantId, actorUserId: null, action: 'test.concurrent_write', resource: 'test:1', meta: {} })) hook.injected++
      }
      return orig.readAuditChain(tx, chainKey, upTo)
    },
  }
})

const db = testDatabase('audit_verify_cut')

type Mods = {
  audit: typeof import('@/lib/queries/auth/audit')
  admin: typeof import('@/lib/queries/admin/audit')
  jobs: typeof import('@/lib/jobs/audit')
  clock: typeof import('@/lib/clock')
  client: typeof import('@/lib/db/client')
}
let m: Mods

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    audit: await import('@/lib/queries/auth/audit'),
    admin: await import('@/lib/queries/admin/audit'),
    jobs: await import('@/lib/jobs/audit'),
    clock: await import('@/lib/clock'),
    client: await import('@/lib/db/client'),
  }
  m.clock.setClockProvider(() => new m.clock.FixedClock(EPOCH))
}, 120_000)

afterAll(async () => {
  m?.clock.resetClockProvider()
  await m?.client.closeDb()
})

async function write(tenantId: string | null, n: number): Promise<void> {
  for (let i = 0; i < n; i++) expect(await m.audit.writeAudit({ tenantId, actorUserId: null, action: 'test.row', resource: `test:${i}`, meta: { i } })).not.toBeNull()
}

describe('a write between the head and the rows is not a break', () => {
  it('audit_verify: the raced chain verifies, and nothing is paged', async () => {
    const t = await makeTenant(db)
    await write(t.id, 3)
    hook.injectInto = t.id
    const run = await m.jobs.auditVerify()
    expect(hook.injected).toBe(1)
    const v = (run.detail.verdicts as Record<string, { ok: boolean; events: number }>)[t.id]
    expect(v).toMatchObject({ ok: true, events: 3 })
    expect(await db.migrator`SELECT 1 FROM ops.internal_alert WHERE subject_ref = ${`audit_chain:${t.id}`}`).toHaveLength(0)
    // The next run reads the new row too, and the chain is intact.
    const next = await m.jobs.auditVerify()
    expect((next.detail.verdicts as Record<string, { ok: boolean; events: number }>)[t.id]).toMatchObject({ ok: true, events: 4 })
  })

  it('verifyOneChain (the page) reads the same cut', async () => {
    const t = await makeTenant(db)
    await write(t.id, 2)
    hook.injectInto = t.id
    const v = await m.admin.verifyOneChain({ userId: t.id, role: 'ops_admin', organizationId: null, orgType: 'te_staff' } as never, t.id)
    expect(v).toMatchObject({ ok: true, events: 2 })
  })

  it('a tail really cut is still caught by the head', async () => {
    const t = await makeTenant(db)
    await write(t.id, 3)
    const [last] = await db.admin<{ id: string }[]>`SELECT id::text FROM ops.audit_event WHERE tenant_id = ${t.id}::uuid ORDER BY id DESC LIMIT 1`
    await db.admin`DELETE FROM ops.audit_event WHERE id = ${last.id}::bigint`
    const run = await m.jobs.auditVerify()
    expect((run.detail.verdicts as Record<string, { ok: boolean }>)[t.id].ok).toBe(false)
  })
})
