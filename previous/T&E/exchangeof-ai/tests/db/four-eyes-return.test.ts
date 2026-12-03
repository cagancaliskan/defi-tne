/* A two-person request can be RETURNED (Wave 5, W5-S; w5-staff-lists.md §9.3, §11.2, W5-13;
   migration 0912_four_eyes_return.sql). Proven two ways against a real Postgres clone, the
   technique tests/db/four-eyes.test.ts uses:

     THE DATABASE  0912's three CHECKs (approved or returned, never both; the three columns
                   together; never by the requester), its guard trigger (born unreturned,
                   returned once, by the session's own person) and its grants — as the runtime
                   role that would break them (`app_staff`, `app_index`);
     THE ACTIONS   Return… and Approve and apply (lib/actions/compliance/{four-eyes,halts,
                   ladder}.ts), driven for real — only the request-scoped session and Next's
                   cache are faked. A returned request no longer blocks a new one for its
                   subject, and "approve and apply" restores a halt in one press. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeTenant, makeUser, singletonTenant } from '../helpers/factories'

const sessionState = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }))
vi.mock('@/lib/auth/session', () => {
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
  const DB_ROLE: Record<string, string> = { customer: 'app_tenant', provider: 'app_tenant', te_staff: 'app_staff', benchmark_admin: 'app_index', regulator_readonly: 'app_regulator' }
  return {
    NotSignedIn,
    NotPermitted,
    getSession: async () => sessionState.current,
    requireSession: async () => {
      if (!sessionState.current) throw new NotSignedIn()
      return sessionState.current
    },
    activeTenant: (s: { organizationId: string | null; orgType: string | null; role: string | null; kybTier: string; userId: string }) =>
      s.organizationId && s.orgType && s.role
        ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: DB_ROLE[s.orgType], role: s.role, kybTier: s.kybTier, userId: s.userId }
        : null,
    dbRoleFor: (orgType: string) => DB_ROLE[orgType],
  }
})
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const db = testDatabase('four_eyes_return')
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  halts: typeof import('@/lib/actions/compliance/halts')
  ladder: typeof import('@/lib/actions/compliance/ladder')
  client: typeof import('@/lib/db/client')
  clock: typeof import('@/lib/clock')
}
let m: Mod

const steppedUpNow = () => new m.clock.SystemClock().now().toISOString()

async function setClock(iso: string): Promise<void> {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${iso}, now())
              ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    halts: await import('@/lib/actions/compliance/halts'),
    ladder: await import('@/lib/actions/compliance/ladder'),
    client: await import('@/lib/db/client'),
    clock: await import('@/lib/clock'),
  }
  await setClock(EPOCH)
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

beforeEach(() => {
  sessionState.current = null
})

// ── the world ──────────────────────────────────────────────────────────────────────────

let seq = 0
const key = (s: string) => `test-${s}-${++seq}-${Math.random().toString(36).slice(2, 8)}`
const IDLE = { status: 'idle' } as const
const REASON = 'Called on the wrong seller; ask again for the right one.'

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

type World = { tenant: string; staffOrg: string; compliance: string; headCompliance: string; officerCeo: string }

async function world(): Promise<World> {
  const t = await makeTenant(db, { name: `Returned Holdings ${++seq}`, jurisdiction: 'US', kybTier: 'T2' })
  const staffOrg = (await singletonTenant(db, 'te_staff')).id
  return {
    tenant: t.id,
    staffOrg,
    compliance: await makeUser(db, { name: 'Compliance A' }),
    headCompliance: await makeUser(db, { name: 'Compliance B' }),
    officerCeo: await makeUser(db, { name: 'Officer CEO' }),
  }
}

function staffSession(w: World, who: 'compliance' | 'head_compliance' | 'officer_ceo') {
  const userId = who === 'compliance' ? w.compliance : who === 'head_compliance' ? w.headCompliance : w.officerCeo
  return {
    sessionId: `s-${who}`, userId, name: who, email: `${who}@example.com`, status: 'active', locale: 'en',
    organizationId: w.staffOrg, organizationName: 'T&E', role: who, orgType: 'te_staff', kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null,
    stepUpAt: steppedUpNow(),
  }
}

async function halt(w: World): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger) VALUES ('seller', ${w.tenant}, ${w.compliance}, 'exhibit') RETURNING id`
  return row.id
}

/** An open restore request, written straight into the table (for the database-level cases). */
async function openRequest(w: World, subject = 'halt:00000000-0000-4000-8000-000000000001'): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by) VALUES ('halt_restore', ${subject}, ${w.compliance}) RETURNING id`
  return row.id
}

async function fourEyes(id: string) {
  const [f] = await db.migrator<{ approved_at: Date | null; executed_at: Date | null; returned_at: Date | null; returned_by: string | null; return_reason: string | null }[]>`
    SELECT approved_at, executed_at, returned_at, returned_by, return_reason FROM ops.four_eyes_action WHERE id = ${id}`
  return f
}

const returnAs = (userId: string, id: string, by: string = userId, reason: string = REASON) =>
  db.as('app_staff', { userId }, (tx) => tx`UPDATE ops.four_eyes_action SET returned_at = ops.now(), returned_by = ${by}, return_reason = ${reason} WHERE id = ${id}`)

// ── 1 · the database ─────────────────────────────────────────────────────────────────

describe('0912 CHECKs — approved or returned, the three together, never by the requester', () => {
  it('a request is approved or returned, never both (`four_eyes_return_or_approve`)', async () => {
    const w = await world()
    const id = await openRequest(w)
    await db.migrator`UPDATE ops.four_eyes_action SET approved_by = ${w.headCompliance}, approved_at = ops.now() WHERE id = ${id}`
    await expect(
      db.migrator`UPDATE ops.four_eyes_action SET returned_at = ops.now(), returned_by = ${w.headCompliance}, return_reason = ${REASON} WHERE id = ${id}`,
    ).rejects.toMatchObject({ constraint_name: 'four_eyes_return_or_approve' })
    const back = await openRequest(w)
    await db.migrator`UPDATE ops.four_eyes_action SET returned_at = ops.now(), returned_by = ${w.headCompliance}, return_reason = ${REASON} WHERE id = ${back}`
    await expect(
      db.migrator`UPDATE ops.four_eyes_action SET approved_by = ${w.headCompliance}, approved_at = ops.now() WHERE id = ${back}`,
    ).rejects.toMatchObject({ constraint_name: 'four_eyes_return_or_approve' })
  })

  it('the time, the person and the reason are set together (`four_eyes_return_complete`)', async () => {
    const w = await world()
    const id = await openRequest(w)
    await expect(db.migrator`UPDATE ops.four_eyes_action SET returned_at = ops.now(), returned_by = ${w.headCompliance} WHERE id = ${id}`).rejects.toMatchObject({
      constraint_name: 'four_eyes_return_complete',
    })
    await expect(db.migrator`UPDATE ops.four_eyes_action SET returned_at = ops.now(), return_reason = ${REASON} WHERE id = ${id}`).rejects.toMatchObject({
      constraint_name: 'four_eyes_return_complete',
    })
    await expect(db.migrator`UPDATE ops.four_eyes_action SET return_reason = ${REASON} WHERE id = ${id}`).rejects.toMatchObject({
      constraint_name: 'four_eyes_return_complete',
    })
  })

  it('the requester does not return their own request (`four_eyes_return_not_requester`)', async () => {
    const w = await world()
    const id = await openRequest(w)
    await expect(
      db.migrator`UPDATE ops.four_eyes_action SET returned_at = ops.now(), returned_by = ${w.compliance}, return_reason = ${REASON} WHERE id = ${id}`,
    ).rejects.toMatchObject({ constraint_name: 'four_eyes_return_not_requester' })
  })
})

describe('0912 ops.four_eyes_return_guard — born open, returned once, in the returner\'s own name', () => {
  it('a runtime role cannot INSERT a request already returned', async () => {
    const w = await world()
    await expect(
      db.as('app_staff', { userId: w.compliance }, (tx) => tx`
        INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, returned_at, returned_by, return_reason)
        VALUES ('halt_restore', 'halt:x', ${w.compliance}, ops.now(), ${w.headCompliance}, ${REASON})`),
    ).rejects.toThrow(/four_eyes_born_returned/)
  })

  it('app_staff returns a request in the session\'s own name, once', async () => {
    const w = await world()
    const id = await openRequest(w)
    await returnAs(w.headCompliance, id)
    const row = await fourEyes(id)
    expect(row.returned_by).toBe(w.headCompliance)
    expect(row.return_reason).toBe(REASON)
    expect(row.returned_at).not.toBeNull()
    await expect(returnAs(w.headCompliance, id, w.headCompliance, 'A second reason, written over the first.')).rejects.toThrow(/four_eyes_already_returned/)
    await expect(
      db.as('app_staff', { userId: w.headCompliance }, (tx) => tx`UPDATE ops.four_eyes_action SET returned_at = ops.now() + interval '1 hour' WHERE id = ${id}`),
    ).rejects.toThrow(/four_eyes_already_returned/)
    expect((await fourEyes(id)).return_reason).toBe(REASON)
  })

  it('nobody returns in someone else\'s name', async () => {
    const w = await world()
    const id = await openRequest(w)
    await expect(returnAs(w.headCompliance, id, w.officerCeo)).rejects.toThrow(/four_eyes_return_not_the_session/)
    expect((await fourEyes(id)).returned_at).toBeNull()
  })

  it('the index administrator may return its own kind (the grant and index_w), and only its kind', async () => {
    const w = await world()
    const [override] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by) VALUES ('index_override', 'series:x', ${w.compliance}) RETURNING id`
    await db.as('app_index', { userId: w.headCompliance }, (tx) => tx`
      UPDATE ops.four_eyes_action SET returned_at = ops.now(), returned_by = ${w.headCompliance}, return_reason = ${REASON} WHERE id = ${override.id}`)
    expect((await fourEyes(override.id)).returned_by).toBe(w.headCompliance)
    const restore = await openRequest(w)
    const touched = await db.as('app_index', { userId: w.headCompliance }, (tx) => tx`
      UPDATE ops.four_eyes_action SET returned_at = ops.now(), returned_by = ${w.headCompliance}, return_reason = ${REASON} WHERE id = ${restore} RETURNING id`)
    expect(touched).toHaveLength(0)
    expect((await fourEyes(restore)).returned_at).toBeNull()
  })

  it('no other column moves under the new grant: the payload and the subject stay written once', async () => {
    const w = await world()
    const id = await openRequest(w)
    await expect(
      db.as('app_staff', { userId: w.headCompliance }, (tx) => tx`UPDATE ops.four_eyes_action SET subject_ref = 'halt:y' WHERE id = ${id}`),
    ).rejects.toThrow(/permission denied/)
  })
})

// ── 2 · the actions ──────────────────────────────────────────────────────────────────

const requestRestore = (h: string) =>
  m.halts.requestHaltRestoreAction(IDLE, form({ idempotencyKey: key('r'), kind: 'halt_restore', subjectRef: `halt:${h}`, revalidate: '/compliance/halts' }))
const returnRestore = (id: string) => m.halts.returnHaltRestoreAction(IDLE, form({ idempotencyKey: key('ret'), fourEyesActionId: id, reason: REASON }))
const approveAndApply = (id: string) => m.halts.approveAndApplyHaltRestoreAction(IDLE, form({ idempotencyKey: key('aa'), fourEyesActionId: id }))

/** The chain rows about one resource (`writeAudit` stores `<type>:<id>` as its two columns). */
async function auditRows(resource: string) {
  const at = resource.indexOf(':')
  const [type, id] = [resource.slice(0, at), resource.slice(at + 1)]
  return db.migrator<{ action: string }[]>`SELECT action FROM ops.audit_event WHERE resource_type = ${type} AND resource_id = ${id} ORDER BY id`
}

describe('Return… closes the request, and the subject is free again', () => {
  it('head_compliance returns compliance\'s request; the halt stays; a new request is accepted', async () => {
    const w = await world()
    const h = await halt(w)
    sessionState.current = staffSession(w, 'compliance')
    const first = ((await requestRestore(h)) as { ref?: string }).ref as string
    // While it is open, a second request for the same halt is refused.
    expect(await requestRestore(h)).toMatchObject({ status: 'refused', code: 'already_decided' })

    // The requester cannot return it.
    expect(await returnRestore(first)).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })

    sessionState.current = staffSession(w, 'head_compliance')
    expect(await returnRestore(first)).toMatchObject({ status: 'ok', code: 'four_eyes_returned' })
    const row = await fourEyes(first)
    expect(row.returned_by).toBe(w.headCompliance)
    expect(row.return_reason).toBe(REASON)
    expect(row.approved_at).toBeNull()
    expect((await auditRows(`four_eyes_action:${first}`)).map((a) => a.action)).toContain('compliance.four_eyes.returned')
    const [still] = await db.migrator<{ restored_at: Date | null }[]>`SELECT restored_at FROM ops.halt WHERE id = ${h}`
    expect(still.restored_at).toBeNull()

    // Returned is decided: it is neither returned again nor approved.
    expect(await returnRestore(first)).toMatchObject({ status: 'refused', code: 'already_decided' })
    expect(await approveAndApply(first)).toMatchObject({ status: 'refused', code: 'already_decided' })

    // The subject is free: compliance asks again.
    sessionState.current = staffSession(w, 'compliance')
    expect(await requestRestore(h)).toMatchObject({ status: 'ok', code: 'four_eyes_requested' })
  })
})

describe('Approve and apply restores a halt in one press', () => {
  it('one transaction: signed, restored, spent; the requester cannot press it; a second press is refused', async () => {
    const w = await world()
    const h = await halt(w)
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await requestRestore(h)) as { ref?: string }).ref as string
    expect(await approveAndApply(id)).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })

    sessionState.current = staffSession(w, 'head_compliance')
    expect(await approveAndApply(id)).toMatchObject({ status: 'ok', code: 'halt_restored' })
    const row = await fourEyes(id)
    expect(row.approved_at).not.toBeNull()
    expect(row.executed_at).not.toBeNull()
    const [restored] = await db.migrator<{ restored_at: Date | null; restore_four_eyes_id: string | null }[]>`
      SELECT restored_at, restore_four_eyes_id FROM ops.halt WHERE id = ${h}`
    expect(restored.restored_at).not.toBeNull()
    expect(restored.restore_four_eyes_id).toBe(id)
    expect((await auditRows(`four_eyes_action:${id}`)).map((a) => a.action)).toContain('compliance.four_eyes.approved')
    expect((await auditRows(`halt:${h}`)).map((a) => a.action)).toContain('compliance.halts.restored')

    expect(await approveAndApply(id)).toMatchObject({ status: 'refused', code: 'four_eyes_already_executed' })
  })

  it('a revenue owner of the desk line is refused, and nothing is signed or restored', async () => {
    const w = await world()
    await db.migrator`INSERT INTO core.staff_tag (tenant_id, user_id, tag) VALUES (${w.staffOrg}, ${w.headCompliance}, 'revenue_owner:desk')`
    const h = await halt(w)
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await requestRestore(h)) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'head_compliance')
    expect(await approveAndApply(id)).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect((await fourEyes(id)).approved_at).toBeNull()
    const [still] = await db.migrator<{ restored_at: Date | null }[]>`SELECT restored_at FROM ops.halt WHERE id = ${h}`
    expect(still.restored_at).toBeNull()
  })
})
