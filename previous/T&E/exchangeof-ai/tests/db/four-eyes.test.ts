/* Four eyes, bound (Wave 0, 24 Sep 2026; 08 §6; 0902_four_eyes_binding.sql).

   Five defects, one guarantee: an approval authorises ONE change, of ONE kind, to ONE subject,
   and for a payout destination that change is exactly the one the organisation's owner asked
   for. Proven two ways against a real Postgres clone:

     THE DATABASE  0902's CHECK (`four_eyes_payout_bound`), its write-once trigger
                   (`ops.four_eyes_once`) and the rebound account trigger
                   (`compliance.assert_payout_account_change`) refuse every shortcut on their
                   own, as the runtime role that would take it (`app_staff`).
     THE ACTIONS   the owner's request (lib/actions/register/payout.ts), compliance's one-step
                   approve-and-apply (lib/actions/compliance/payouts.ts), and the ladder /
                   halt / appeal pairs (four-eyes.ts, ladder.ts, halts.ts, appeals.ts), driven
                   for real — only the request-scoped session and Next's cache are faked, the
                   technique tests/db/transfers.test.ts uses.

   0903 (the second adversarial round) adds three things this file proves the same two ways: a
   runtime role cannot INSERT a request already signed; the account's own trigger spends the
   approval in the statement that moves the account; and an impersonated session holds no
   four-eyes verb and no `settings.payout.write`, so one ops_admin impersonating two people
   is two refusals, not a completed change. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../helpers/factories'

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

const db = testDatabase('four_eyes')
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  registerPayout: typeof import('@/lib/actions/register/payout')
  payouts: typeof import('@/lib/actions/compliance/payouts')
  ladder: typeof import('@/lib/actions/compliance/ladder')
  halts: typeof import('@/lib/actions/compliance/halts')
  appeals: typeof import('@/lib/actions/compliance/appeals')
  onboardingPayout: typeof import('@/lib/actions/onboarding/payout')
  access: typeof import('@/lib/auth/access')
  withSession: typeof import('@/lib/db/withSession')
  client: typeof import('@/lib/db/client')
  clock: typeof import('@/lib/clock')
}
let m: Mod

/** SECURITY-R1 SEC-011: the four-eyes approve/apply, the payout request and apply ask for a
 *  step-up confirmed within ten minutes of WALL-CLOCK time (lib/auth/step-up.ts), which the
 *  business-clock override never moves. Every session here has just confirmed; an
 *  impersonated one is refused whatever its stamp says. */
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
    registerPayout: await import('@/lib/actions/register/payout'),
    payouts: await import('@/lib/actions/compliance/payouts'),
    ladder: await import('@/lib/actions/compliance/ladder'),
    halts: await import('@/lib/actions/compliance/halts'),
    appeals: await import('@/lib/actions/compliance/appeals'),
    onboardingPayout: await import('@/lib/actions/onboarding/payout'),
    access: await import('@/lib/auth/access'),
    withSession: await import('@/lib/db/withSession'),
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

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

type World = {
  tenant: string
  name: string
  owner: string
  finance: string
  account: string
  ref: string
  staffOrg: string
  compliance: string
  headCompliance: string
  officerCeo: string
}

async function world(): Promise<World> {
  const name = `Acme Holdings ${++seq}`
  const t = await makeTenant(db, { name, jurisdiction: 'US', kybTier: 'T2' })
  const owner = await makeUser(db, { name: 'Owner' })
  const finance = await makeUser(db, { name: 'Finance' })
  await addMember(db, t.id, owner, 'owner')
  await addMember(db, t.id, finance, 'finance')
  const ref = `acct-${t.slug}`
  const [acct] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
    VALUES (${t.id}, ${ref}, ${name}, 'US', ${EPOCH}, ${EPOCH}) RETURNING id`
  const staffOrg = (await singletonTenant(db, 'te_staff')).id
  const compliance = await makeUser(db, { name: 'Compliance A' })
  const headCompliance = await makeUser(db, { name: 'Compliance B' })
  const officerCeo = await makeUser(db, { name: 'Officer CEO' })
  return { tenant: t.id, name, owner, finance, account: acct.id, ref, staffOrg, compliance, headCompliance, officerCeo }
}

function ownerSession(w: World, role = 'owner', impersonatedBy: string | null = null) {
  return {
    sessionId: `s-${role}`, userId: role === 'owner' ? w.owner : w.finance, name: role, email: `${role}@example.com`, status: 'active', locale: 'en',
    organizationId: w.tenant, organizationName: w.name, role, orgType: 'customer', kybTier: 'T2', memberships: [], impersonatedBy, ip: null,
    stepUpAt: steppedUpNow(),
  }
}

function staffSession(w: World, who: 'compliance' | 'head_compliance' | 'officer_ceo', impersonatedBy: string | null = null) {
  const userId = who === 'compliance' ? w.compliance : who === 'head_compliance' ? w.headCompliance : w.officerCeo
  return {
    sessionId: `s-${who}`, userId, name: who, email: `${who}@example.com`, status: 'active', locale: 'en',
    organizationId: w.staffOrg, organizationName: 'T&E', role: who, orgType: 'te_staff', kybTier: 'T0', memberships: [], impersonatedBy, ip: null,
    stepUpAt: steppedUpNow(),
  }
}

type Payload = { processor_ref: string; holder: string; jurisdiction: string; from_ref: string; supersedes?: string[] }

/** A payout request written straight into the table (for the database-level cases). */
async function bound(w: World, over: Partial<Payload> & { requestedBy?: string; subject?: string } = {}): Promise<string> {
  const payload: Payload = { processor_ref: `${w.ref}-new`, holder: w.name, jurisdiction: 'US', from_ref: w.ref, supersedes: [], ...over }
  delete (payload as Partial<Payload> & { requestedBy?: string; subject?: string }).requestedBy
  delete (payload as Partial<Payload> & { requestedBy?: string; subject?: string }).subject
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, payload)
    VALUES ('payout_destination_change', ${over.subject ?? `payout_account:${w.account}`}, ${over.requestedBy ?? w.owner}, ${db.migrator.json(payload)})
    RETURNING id`
  return row.id
}

async function approveAs(id: string, approver: string): Promise<void> {
  await db.as('app_staff', { userId: approver }, (tx) => tx`UPDATE ops.four_eyes_action SET approved_by = ${approver}, approved_at = ops.now() WHERE id = ${id}`)
}

async function account(w: World) {
  const [a] = await db.migrator<{ ref: string; holder: string; jurisdiction: string; active: boolean; verified_at: Date | null; change_four_eyes_id: string | null; added_at: Date }[]>`
    SELECT processor_external_account_ref AS ref, account_holder_name AS holder, bank_jurisdiction::text AS jurisdiction, active, verified_at, change_four_eyes_id, added_at
      FROM compliance.trusted_payout_account WHERE id = ${w.account}`
  return a
}

async function fourEyes(id: string) {
  const [f] = await db.migrator<{ kind: string; subject_ref: string; requested_by: string; approved_by: string | null; approved_at: Date | null; executed_at: Date | null; payload: Payload | null }[]>`
    SELECT kind::text, subject_ref, requested_by, approved_by, approved_at, executed_at, payload FROM ops.four_eyes_action WHERE id = ${id}`
  return f
}

/** Move the account the way the apply does, as app_staff, with the given approval id. */
function moveAccount(w: World, changeId: string | null, to: { ref?: string; holder?: string; jurisdiction?: string } = {}) {
  return db.as('app_staff', { userId: w.headCompliance }, (tx) => tx`
    UPDATE compliance.trusted_payout_account
       SET processor_external_account_ref = ${to.ref ?? `${w.ref}-new`}, account_holder_name = ${to.holder ?? w.name},
           bank_jurisdiction = ${to.jurisdiction ?? 'US'}, change_four_eyes_id = ${changeId}
     WHERE id = ${w.account}`)
}

// ── 1 · the database ─────────────────────────────────────────────────────────────────

describe('0902 four_eyes_payout_bound — a payout change names one account and carries its values', () => {
  it('refuses the two retired subject formats and a request with no payload', async () => {
    const w = await world()
    const insert = (subject: string, payload: unknown) =>
      db.migrator`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, payload)
                  VALUES ('payout_destination_change', ${subject}, ${w.owner}, ${payload === null ? null : db.migrator.json(payload as never)})`
    const full = { processor_ref: 'x', holder: w.name, jurisdiction: 'US', from_ref: w.ref }
    await expect(insert(`tenant:${w.tenant}:payout:acct-9`, full)).rejects.toMatchObject({ constraint_name: 'four_eyes_payout_bound' })
    await expect(insert(`tenant:${w.tenant}`, full)).rejects.toMatchObject({ constraint_name: 'four_eyes_payout_bound' })
    await expect(insert(`payout_account:${w.account}`, null)).rejects.toMatchObject({ constraint_name: 'four_eyes_payout_bound' })
    await expect(insert(`payout_account:${w.account}`, { processor_ref: 'x', holder: w.name, jurisdiction: 'US' })).rejects.toMatchObject({ constraint_name: 'four_eyes_payout_bound' })
    await expect(insert(`payout_account:${w.account}`, full)).resolves.toBeDefined()
  })

  it('leaves the other kinds alone (their subjects are checked in TypeScript)', async () => {
    const w = await world()
    await expect(db.migrator`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by) VALUES ('halt_restore', 'x', ${w.compliance})`).resolves.toBeDefined()
  })

  it('the payload is written once: no runtime role may change it after the request', async () => {
    const w = await world()
    const id = await bound(w)
    await expect(
      db.as('app_staff', { userId: w.compliance }, (tx) => tx`UPDATE ops.four_eyes_action SET payload = '{}'::jsonb WHERE id = ${id}`),
    ).rejects.toThrow(/permission denied/)
  })
})

describe('0902 ops.four_eyes_once — approved once, executed once, never executed unapproved', () => {
  it('refuses executing an unapproved action', async () => {
    const w = await world()
    const id = await bound(w)
    await expect(db.as('app_staff', { userId: w.compliance }, (tx) => tx`UPDATE ops.four_eyes_action SET executed_at = ops.now() WHERE id = ${id}`)).rejects.toThrow(/four_eyes_not_approved/)
  })

  it('refuses rewriting the approval and rewriting the execution', async () => {
    const w = await world()
    const id = await bound(w)
    await approveAs(id, w.compliance)
    await expect(approveAs(id, w.headCompliance)).rejects.toThrow(/four_eyes_already_approved/)
    await db.as('app_staff', { userId: w.compliance }, (tx) => tx`UPDATE ops.four_eyes_action SET executed_at = ops.now() WHERE id = ${id}`)
    await expect(
      db.as('app_staff', { userId: w.compliance }, (tx) => tx`UPDATE ops.four_eyes_action SET executed_at = ops.now() + interval '1 hour' WHERE id = ${id}`),
    ).rejects.toThrow(/four_eyes_already_executed/)
  })
})

describe('0902 compliance.assert_payout_account_change — the account moves only to what was approved, once', () => {
  it('refuses a change with no approval at all, including a holder-only change', async () => {
    const w = await world()
    await expect(moveAccount(w, null)).rejects.toThrow(/payout_change_four_eyes/)
    await expect(moveAccount(w, null, { ref: w.ref, holder: `${w.name} Inc` })).rejects.toThrow(/payout_change_four_eyes/)
  })

  it('refuses an unapproved request', async () => {
    const w = await world()
    const id = await bound(w)
    await expect(moveAccount(w, id)).rejects.toThrow(/payout_change_unbound/)
  })

  it('refuses an approval of another kind', async () => {
    const w = await world()
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, approved_by, approved_at)
      VALUES ('halt_restore', ${`halt:${w.account}`}, ${w.compliance}, ${w.headCompliance}, ops.now()) RETURNING id`
    await expect(moveAccount(w, row.id)).rejects.toThrow(/payout_change_unbound/)
  })

  it('refuses an approval for another account', async () => {
    const w = await world()
    const other = await world()
    const id = await bound(other)
    await approveAs(id, other.compliance)
    await expect(moveAccount(w, id, { ref: `${other.ref}-new`, holder: other.name })).rejects.toThrow(/payout_change_unbound/)
  })

  it('refuses values that are not the ones approved — reference, holder or jurisdiction', async () => {
    const w = await world()
    const id = await bound(w)
    await approveAs(id, w.compliance)
    await expect(moveAccount(w, id, { ref: 'acct-attacker' })).rejects.toThrow(/payout_change_unbound/)
    await expect(moveAccount(w, id, { holder: 'Someone Else Ltd' })).rejects.toThrow(/payout_change_unbound/)
    await expect(moveAccount(w, id, { jurisdiction: 'KY' })).rejects.toThrow(/payout_change_unbound/)
  })

  it('refuses an approval made against a reference the account no longer has', async () => {
    const w = await world()
    const id = await bound(w, { from_ref: 'acct-long-gone' })
    await approveAs(id, w.compliance)
    await expect(moveAccount(w, id)).rejects.toThrow(/payout_change_unbound/)
  })

  it('refuses an approval that has already been executed', async () => {
    const w = await world()
    const id = await bound(w)
    await approveAs(id, w.compliance)
    await db.as('app_staff', { userId: w.compliance }, (tx) => tx`UPDATE ops.four_eyes_action SET executed_at = ops.now() WHERE id = ${id}`)
    await expect(moveAccount(w, id)).rejects.toThrow(/payout_change_unbound/)
  })

  it('accepts exactly the approved change, re-opens KYB, and refuses the same approval a second time', async () => {
    const w = await world()
    const id = await bound(w)
    await approveAs(id, w.compliance)
    await moveAccount(w, id)
    const a = await account(w)
    expect(a.ref).toBe(`${w.ref}-new`)
    expect(a.change_four_eyes_id).toBe(id)
    const kyb = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.kyb_check WHERE tenant_id = ${w.tenant} AND event_trigger = 'payout_destination_change'`
    expect(kyb[0].n).toBe(1)
    // The same, unexecuted approval cannot move the account again.
    await expect(moveAccount(w, id, { ref: 'acct-third' })).rejects.toThrow(/payout_change_unbound/)
  })
})

describe('0903 ops.four_eyes_born_unsigned — no runtime role inserts a request already signed', () => {
  // The verifier's probe, verbatim in substance: app_staff inserted a payout request with the
  // second signature filled in, skipping the approve step, and the account then moved.
  it('refuses a pre-approved payout request from app_staff, and the account cannot then move to it', async () => {
    const w = await world()
    const opsAdmin = await makeUser(db, { name: 'Ops Admin' })
    const insert = () =>
      db.as('app_staff', { userId: w.headCompliance }, (tx) => tx<{ id: string }[]>`
        INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, approved_by, approved_at, payload)
        VALUES ('payout_destination_change', ${`payout_account:${w.account}`}, ${opsAdmin}, ${w.headCompliance}, ops.now(),
                ${tx.json({ processor_ref: 'preapproved', holder: w.name, jurisdiction: 'US', from_ref: w.ref })})
        RETURNING id`)
    await expect(insert()).rejects.toThrow(/four_eyes_born_signed/)
    const n = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.four_eyes_action WHERE subject_ref = ${`payout_account:${w.account}`}`
    expect(n[0].n).toBe(0)
    expect((await account(w)).ref).toBe(w.ref)
  })

  it('refuses each signature column on its own, for app_staff and app_index alike', async () => {
    const w = await world()
    const attempts = [
      (tx: Sql) => tx`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, approved_by) VALUES ('halt_restore', 'halt:x', ${w.compliance}, ${w.headCompliance})`,
      (tx: Sql) => tx`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, approved_at) VALUES ('halt_restore', 'halt:x', ${w.compliance}, ops.now())`,
      (tx: Sql) => tx`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, executed_at) VALUES ('halt_restore', 'halt:x', ${w.compliance}, ops.now())`,
    ]
    for (const a of attempts) await expect(db.as('app_staff', { userId: w.compliance }, a)).rejects.toThrow(/four_eyes_born_signed/)
    await expect(
      db.as('app_index', { userId: w.compliance }, (tx) => tx`
        INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, approved_by, approved_at, executed_at)
        VALUES ('index_override', 'series:x', ${w.compliance}, ${w.headCompliance}, ops.now(), ops.now())`),
    ).rejects.toThrow(/four_eyes_born_signed/)
  })

  it('still records an unsigned request from a runtime role, and leaves the seed (migrator) its historical exhibits', async () => {
    const w = await world()
    await expect(
      db.as('app_staff', { userId: w.compliance }, (tx) => tx`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by) VALUES ('halt_restore', 'halt:x', ${w.compliance})`),
    ).resolves.toBeDefined()
    await expect(
      db.migrator`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, approved_by, approved_at, executed_at)
                  VALUES ('halt_restore', 'halt:y', ${w.compliance}, ${w.headCompliance}, ops.now(), ops.now())`,
    ).resolves.toBeDefined()
  })
})

describe('0903 compliance.assert_payout_account_change — the move spends the approval', () => {
  it('stamps the approval executed in the statement that moves the account', async () => {
    const w = await world()
    const id = await bound(w)
    await approveAs(id, w.compliance)
    expect((await fourEyes(id)).executed_at).toBeNull()
    await moveAccount(w, id)
    expect((await account(w)).ref).toBe(`${w.ref}-new`)
    expect((await fourEyes(id)).executed_at).not.toBeNull()
  })

  // The verifier's second probe: F2 moved the account and was never stamped, F3 moved it back,
  // and F2 then moved it again. Now F2 is spent by its first move.
  it('refuses re-using an approval that moved the account once, after another approval moved it back', async () => {
    const w = await world()
    const f2 = await bound(w, { processor_ref: 'evil', from_ref: w.ref })
    await approveAs(f2, w.headCompliance)
    await moveAccount(w, f2, { ref: 'evil' })
    const f3 = await bound(w, { processor_ref: w.ref, from_ref: 'evil' })
    await approveAs(f3, w.headCompliance)
    await moveAccount(w, f3, { ref: w.ref })
    expect((await fourEyes(f2)).executed_at).not.toBeNull()
    await expect(moveAccount(w, f2, { ref: 'evil' })).rejects.toThrow(/payout_change_unbound/)
    expect((await account(w)).ref).toBe(w.ref)
  })

  it('judges and spends an approval bound with no other column changing', async () => {
    const w = await world()
    // A request whose values are the account's own: nothing but `change_four_eyes_id` moves.
    const id = await bound(w, { processor_ref: w.ref })
    await approveAs(id, w.compliance)
    await moveAccount(w, id, { ref: w.ref })
    expect((await fourEyes(id)).executed_at).not.toBeNull()
    // …and an unapproved one is refused even then.
    const other = await bound(w, { processor_ref: w.ref })
    await expect(moveAccount(w, other, { ref: w.ref })).rejects.toThrow(/payout_change_unbound/)
  })

  it('refuses clearing the approval off the account', async () => {
    const w = await world()
    const id = await bound(w)
    await approveAs(id, w.compliance)
    await moveAccount(w, id)
    await expect(
      db.as('app_staff', { userId: w.headCompliance }, (tx) => tx`UPDATE compliance.trusted_payout_account SET change_four_eyes_id = NULL WHERE id = ${w.account}`),
    ).rejects.toThrow(/payout_change_four_eyes/)
  })
})

// ── 2 · the owner's request ──────────────────────────────────────────────────────────

const requestChange = (w: World, over: Record<string, string> = {}) =>
  m.registerPayout.requestPayoutChangeAction(
    IDLE,
    form({ idempotencyKey: key('req'), locale: 'en', accountId: w.account, accountHolderName: w.name, bankJurisdiction: 'us', accountReference: `${w.ref}-new`, note: 'moving banks', ...over }),
  )

describe('requestPayoutChangeAction — the owner asks, naming the account and the values (08 §6)', () => {
  it('records `payout_account:<id>` and the payload: new reference, holder, jurisdiction and the reference it replaces', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    const state = await requestChange(w)
    expect(state).toMatchObject({ status: 'ok', code: 'payout_change_requested' })
    const id = (state as { ref?: string }).ref as string
    const f = await fourEyes(id)
    expect(f.kind).toBe('payout_destination_change')
    expect(f.subject_ref).toBe(`payout_account:${w.account}`)
    expect(f.requested_by).toBe(w.owner)
    expect(f.approved_at).toBeNull()
    expect(f.payload).toEqual({ processor_ref: `${w.ref}-new`, holder: w.name, jurisdiction: 'US', from_ref: w.ref, supersedes: [] })
  })

  it('a newer request lists the one still waiting as superseded', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    const first = (await requestChange(w)) as { ref?: string }
    const second = (await requestChange(w, { accountReference: `${w.ref}-corrected` })) as { ref?: string }
    expect((await fourEyes(second.ref as string)).payload?.supersedes).toEqual([first.ref])
  })

  it('refuses another organisation’s account and a retired one as `payout_no_account`', async () => {
    const w = await world()
    const other = await world()
    sessionState.current = ownerSession(w)
    expect(await requestChange(w, { accountId: other.account })).toMatchObject({ status: 'refused', code: 'payout_no_account' })
    await db.migrator`UPDATE compliance.trusted_payout_account SET active = false WHERE id = ${w.account}`
    expect(await requestChange(w)).toMatchObject({ status: 'refused', code: 'payout_no_account' })
  })

  it('refuses a reference already on another of the organisation’s accounts', async () => {
    const w = await world()
    await db.migrator`
      INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, active)
      VALUES (${w.tenant}, 'acct-already-ours', ${w.name}, 'US', false)`
    sessionState.current = ownerSession(w)
    expect(await requestChange(w, { accountReference: 'acct-already-ours' })).toMatchObject({ status: 'refused', code: 'payout_reference_in_use' })
  })

  it('refuses a holder that is not the organisation (TM4) and a seat that is not the owner', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    expect(await requestChange(w, { accountHolderName: 'Someone Else Ltd' })).toMatchObject({ status: 'refused', code: 'payout_name_mismatch' })
    // The alert is compliance's: written to the platform chain, naming the organisation, and
    // absent from the chain /register/audit prints to it.
    const alerts = await db.migrator<{ tenant_id: string | null; detail: Record<string, unknown> }[]>`
      SELECT tenant_id::text AS tenant_id, detail FROM ops.audit_event
       WHERE action = 'compliance.tm_alert' AND actor_user_id = ${w.owner}`
    expect(alerts).toHaveLength(1)
    expect(alerts[0].tenant_id).toBeNull()
    expect(alerts[0].detail).toMatchObject({ rule: 'TM4', tenantId: w.tenant })
    // …and it is an alert: a `compliance.tm_alert` row on the /compliance/tm queue (round 3,
    // verdict2-0 #4), which the audit row names. tests/db/payout-destination.test.ts has the rest.
    const rows = await db.migrator<{ id: string; rule: string; evidence: Record<string, unknown> }[]>`
      SELECT id, rule::text AS rule, evidence FROM compliance.tm_alert WHERE subject_tenant_id = ${w.tenant}`
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ rule: 'TM4', evidence: { reason: 'holder_name_mismatch' } })
    expect(alerts[0].detail).toMatchObject({ alertId: rows[0].id })
    sessionState.current = ownerSession(w, 'finance')
    expect(await requestChange(w)).toMatchObject({ status: 'refused', code: 'permission_denied' })
  })
})

// ── 3 · compliance approves and applies, in one step ─────────────────────────────────

const approveAndApply = (id: string) =>
  m.payouts.approveAndApplyPayoutChangeAction(IDLE, form({ idempotencyKey: key('apply'), fourEyesActionId: id, newProcessorRef: 'acct-typed-by-staff' }))

describe('approveAndApplyPayoutChangeAction — the approval is the apply, and it applies the request', () => {
  it('moves the account to exactly the payload, restarts the hold, re-opens KYB and consumes the approval', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    const id = ((await requestChange(w)) as { ref?: string }).ref as string
    const before = await account(w)

    sessionState.current = staffSession(w, 'compliance')
    expect(await approveAndApply(id)).toMatchObject({ status: 'ok', code: 'payout_destination_changed' })

    const a = await account(w)
    expect(a).toMatchObject({ ref: `${w.ref}-new`, holder: w.name, jurisdiction: 'US', active: true, verified_at: null, change_four_eyes_id: id })
    // No input names a reference: the field the old apply form posted is ignored.
    expect(a.ref).not.toBe('acct-typed-by-staff')
    expect(a.added_at.getTime()).toBeGreaterThanOrEqual(before.added_at.getTime())
    const f = await fourEyes(id)
    expect(f.approved_by).toBe(w.compliance)
    expect(f.approved_by).not.toBe(f.requested_by)
    expect(f.executed_at).not.toBeNull()
    const kyb = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.kyb_check WHERE tenant_id = ${w.tenant} AND event_trigger = 'payout_destination_change'`
    expect(kyb[0].n).toBe(1)
  })

  it('refuses a replay with a fresh key as `four_eyes_already_executed`, and nothing moves', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    const id = ((await requestChange(w)) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'compliance')
    await approveAndApply(id)
    sessionState.current = staffSession(w, 'head_compliance')
    expect(await approveAndApply(id)).toMatchObject({ status: 'refused', code: 'four_eyes_already_executed' })
    expect((await account(w)).ref).toBe(`${w.ref}-new`)
  })

  it('refuses the requester approving their own request', async () => {
    const w = await world()
    const id = await bound(w, { requestedBy: w.compliance })
    sessionState.current = staffSession(w, 'compliance')
    expect(await approveAndApply(id)).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
    expect((await fourEyes(id)).approved_at).toBeNull()
  })

  it('refuses an approver carrying the settlement revenue-owner tag, before anything is written', async () => {
    const w = await world()
    await db.migrator`INSERT INTO core.staff_tag (tenant_id, user_id, tag) VALUES (${w.staffOrg}, ${w.headCompliance}, 'revenue_owner:settlement')`
    const id = await bound(w)
    sessionState.current = staffSession(w, 'head_compliance')
    expect(await approveAndApply(id)).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect((await fourEyes(id)).approved_at).toBeNull()
    expect((await account(w)).ref).toBe(w.ref)
  })

  it('refuses a superseded request as `payout_request_stale`, and applies the newer one', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    const first = ((await requestChange(w)) as { ref?: string }).ref as string
    const second = ((await requestChange(w, { accountReference: `${w.ref}-corrected` })) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'compliance')
    expect(await approveAndApply(first)).toMatchObject({ status: 'refused', code: 'payout_request_stale' })
    expect(await approveAndApply(second)).toMatchObject({ status: 'ok' })
    expect((await account(w)).ref).toBe(`${w.ref}-corrected`)
  })

  it('refuses a request made against a reference the account no longer has', async () => {
    const w = await world()
    const id = await bound(w, { from_ref: 'acct-long-gone' })
    sessionState.current = staffSession(w, 'compliance')
    expect(await approveAndApply(id)).toMatchObject({ status: 'refused', code: 'payout_request_stale' })
  })

  it('answers `not_found` for another kind’s id', async () => {
    const w = await world()
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by) VALUES ('lift_suspension', ${`sanction_event:${w.account}`}, ${w.owner}) RETURNING id`
    sessionState.current = staffSession(w, 'compliance')
    expect(await approveAndApply(row.id)).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('compliance cannot start a payout change: there is no action for it, and the shared request refuses the kind', async () => {
    const w = await world()
    // W5-S (0912): the module's second export returns a request; neither starts one.
    expect(Object.keys(m.payouts).sort()).toEqual(['approveAndApplyPayoutChangeAction', 'returnPayoutChangeAction'])
    sessionState.current = staffSession(w, 'compliance')
    const state = await m.ladder.requestLadderLiftAction(
      IDLE,
      form({ idempotencyKey: key('req'), kind: 'payout_destination_change', subjectRef: `payout_account:${w.account}`, revalidate: '/compliance/payouts' }),
    )
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied' })
  })
})

// ── 4 · the staged kinds: ladder, halts, appeals ─────────────────────────────────────

async function sanctionEvent(w: World): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.sanction_event (tenant_id, step, trigger, authority_user_id) VALUES (${w.tenant}, 'warning', 'exhibit', ${w.compliance}) RETURNING id`
  return row.id
}

async function halt(w: World): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO ops.halt (scope, scope_ref, halted_by, trigger) VALUES ('seller', ${w.tenant}, ${w.compliance}, 'exhibit') RETURNING id`
  return row.id
}

const requestLift = (subjectRef: string) =>
  m.ladder.requestLadderLiftAction(IDLE, form({ idempotencyKey: key('lift'), kind: 'lift_suspension', subjectRef, revalidate: '/compliance/ladder' }))
/* The second person approves and applies in ONE press (W5-S). The separate approve and apply
   actions are deleted (debt register #63, Round 4 · Part 2); a request approved and never applied
   — what the two-step flow could leave behind — is written with `approveAs` where a case needs it. */
const approveAndApplyLift = (id: string) => m.ladder.approveAndApplyLadderLiftAction(IDLE, form({ idempotencyKey: key('approve'), fourEyesActionId: id }))
const approveAndApplyRestore = (id: string) => m.halts.approveAndApplyHaltRestoreAction(IDLE, form({ idempotencyKey: key('a'), fourEyesActionId: id }))

describe('the request is bound to its kind and its subject', () => {
  it('refuses a malformed subject (`halt:1`) as `not_found`, and writes nothing', async () => {
    const w = await world()
    sessionState.current = staffSession(w, 'compliance')
    const state = await m.halts.requestHaltRestoreAction(IDLE, form({ idempotencyKey: key('r'), kind: 'halt_restore', subjectRef: 'halt:1', revalidate: '/compliance/halts' }))
    expect(state).toMatchObject({ status: 'refused', code: 'not_found' })
    expect((await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.four_eyes_action WHERE subject_ref = 'halt:1'`)[0].n).toBe(0)
  })

  it('an approved, unexecuted request still counts as open: a second request cannot sit beside it', async () => {
    const w = await world()
    const se = await sanctionEvent(w)
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await requestLift(`sanction_event:${se}`)) as { ref?: string }).ref as string
    await approveAs(id, w.headCompliance)
    expect(await requestLift(`sanction_event:${se}`)).toMatchObject({ status: 'refused', code: 'already_decided' })
  })
})

describe('the approval is bound to its kind, and to the approver’s revenue line', () => {
  it('a halt-restore seat cannot approve a ladder lift by posting its id', async () => {
    const w = await world()
    const se = await sanctionEvent(w)
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await requestLift(`sanction_event:${se}`)) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'officer_ceo')
    const state = await approveAndApplyRestore(id)
    expect(state).toMatchObject({ status: 'refused', code: 'not_found' })
    expect((await fourEyes(id)).approved_at).toBeNull()
  })

  it('refuses a revenue-owner approver AT approval, so the disqualified signature is never written', async () => {
    const w = await world()
    await db.migrator`INSERT INTO core.staff_tag (tenant_id, user_id, tag) VALUES (${w.staffOrg}, ${w.headCompliance}, 'revenue_owner:desk')`
    const se = await sanctionEvent(w)
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await requestLift(`sanction_event:${se}`)) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'head_compliance')
    expect(await approveAndApplyLift(id)).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
    expect((await fourEyes(id)).approved_at).toBeNull()
  })
})

describe('one approval, one effect (ladder, halts, appeals)', () => {
  it('a ladder lift applies once; the second press is refused and writes nothing', async () => {
    const w = await world()
    const se = await sanctionEvent(w)
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await requestLift(`sanction_event:${se}`)) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'head_compliance')
    expect(await approveAndApplyLift(id)).toMatchObject({ status: 'ok', code: 'ladder_step_lifted' })
    const executed = (await fourEyes(id)).executed_at
    expect(executed).not.toBeNull()
    expect(await approveAndApplyLift(id)).toMatchObject({ status: 'refused', code: 'four_eyes_already_executed' })
    expect((await fourEyes(id)).executed_at).toEqual(executed)
  })

  it('a halt restore applies once', async () => {
    const w = await world()
    const h = await halt(w)
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await m.halts.requestHaltRestoreAction(IDLE, form({ idempotencyKey: key('r'), kind: 'halt_restore', subjectRef: `halt:${h}`, revalidate: '/compliance/halts' }))) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'head_compliance')
    expect(await approveAndApplyRestore(id)).toMatchObject({ status: 'ok', code: 'halt_restored' })
    expect(await approveAndApplyRestore(id)).toMatchObject({ status: 'refused', code: 'four_eyes_already_executed' })
    const [row] = await db.migrator<{ restore_four_eyes_id: string }[]>`SELECT restore_four_eyes_id FROM ops.halt WHERE id = ${h}`
    expect(row.restore_four_eyes_id).toBe(id)
  })

  it('an appeal overturn consumes the lift in the same transaction; an already-lifted sanction needs none', async () => {
    const w = await world()
    const se = await sanctionEvent(w)
    const [appeal] = await db.migrator<{ id: string }[]>`INSERT INTO compliance.appeal (tenant_id, sanction_event_id) VALUES (${w.tenant}, ${se}) RETURNING id`
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await requestLift(`sanction_event:${se}`)) as { ref?: string }).ref as string
    // An approved, unapplied request (the two-step flow's leftover): the overturn spends it.
    await approveAs(id, w.headCompliance)
    sessionState.current = staffSession(w, 'head_compliance')
    const decide = (appealId: string) => m.appeals.decideAppealAction(IDLE, form({ idempotencyKey: key('d'), appealId, decision: 'overturned' }))
    expect(await decide(appeal.id)).toMatchObject({ status: 'ok', code: 'appeal_overturned' })
    const f = await fourEyes(id)
    expect(f.executed_at).not.toBeNull()
    const [s] = await db.migrator<{ lifted_at: Date | null; lift_four_eyes_id: string | null }[]>`SELECT lifted_at, lift_four_eyes_id FROM compliance.sanction_event WHERE id = ${se}`
    expect(s.lift_four_eyes_id).toBe(id)
    expect(s.lifted_at).not.toBeNull()

    // One appeal per step (0906, SECURITY-R1 SEC-053): a second appeal of this step is refused.
    const again = await db.migrator`INSERT INTO compliance.appeal (tenant_id, sanction_event_id) VALUES (${w.tenant}, ${se})`.then(() => null, (e: { code?: string }) => e.code)
    expect(again).toBe('23505')

    // An appeal of a step that is already lifted: no approval exists and none is needed.
    const [lifted] = await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.sanction_event (tenant_id, step, trigger, authority_user_id, lifted_at, lift_four_eyes_id)
      VALUES (${w.tenant}, 'warning', 'exhibit', ${w.compliance}, ops.now(), ${id}) RETURNING id`
    const [second] = await db.migrator<{ id: string }[]>`INSERT INTO compliance.appeal (tenant_id, sanction_event_id) VALUES (${w.tenant}, ${lifted.id}) RETURNING id`
    expect(await decide(second.id)).toMatchObject({ status: 'ok', code: 'appeal_overturned' })
  })
})

describe('requireFourEyes / consumeFourEyes (lib/auth/access.ts)', () => {
  it('reads unexecuted rows only, answers `already_executed` once used, and consumes once', async () => {
    const w = await world()
    const se = await sanctionEvent(w)
    const subject = `sanction_event:${se}`
    expect(await m.access.requireFourEyes('lift_suspension', subject)).toEqual({ ok: false, reason: 'not_requested' })
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by) VALUES ('lift_suspension', ${subject}, ${w.compliance}) RETURNING id`
    expect(await m.access.requireFourEyes('lift_suspension', subject)).toEqual({ ok: false, reason: 'not_approved' })
    await approveAs(row.id, w.headCompliance)
    expect(await m.access.requireFourEyes('lift_suspension', subject)).toEqual({ ok: true, actionId: row.id })

    const consume = () => m.withSession.withStaff({ userId: w.compliance, role: 'compliance' }, (tx) => m.access.consumeFourEyes(tx, row.id))
    await consume()
    await expect(consume()).rejects.toBeInstanceOf(m.access.FourEyesAlreadyExecuted)
    expect(await m.access.requireFourEyes('lift_suspension', subject)).toEqual({ ok: false, reason: 'already_executed' })
  })
})

// ── 5 · an impersonated session signs nothing (08 §6; lib/auth/access.ts) ─────────────

/** The audit rows the guards wrote for an impersonation refusal, oldest first. */
async function impersonationRefusals(actor: string) {
  return db.migrator<{ action: string; tenant_id: string | null; detail: Record<string, unknown> }[]>`
    SELECT action, tenant_id::text AS tenant_id, detail FROM ops.audit_event
     WHERE actor_user_id = ${actor} AND detail ->> 'reason' = 'impersonation_refused'
     ORDER BY at, id`
}

describe('an impersonated session holds no four-eyes verb and no settings.payout.write', () => {
  // The verifier's first probe: one ops_admin impersonated the customer owner to ask for the
  // change, then head_compliance to approve and apply it, and the account moved to
  // 'attacker-controlled-ref'. Both halves are now refused, audited, and nothing is written.
  it('one ops_admin impersonating the owner, then head_compliance, completes neither half', async () => {
    const w = await world()
    const opsAdmin = await makeUser(db, { name: 'Ops Admin' })
    sessionState.current = ownerSession(w, 'owner', opsAdmin)
    expect(await requestChange(w, { accountReference: 'attacker-controlled-ref' })).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    const written = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.four_eyes_action WHERE subject_ref = ${`payout_account:${w.account}`}`
    expect(written[0].n).toBe(0)

    // Even against a request the owner really made, the impersonated approver is refused.
    sessionState.current = ownerSession(w)
    const id = ((await requestChange(w, { accountReference: 'attacker-controlled-ref' })) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'head_compliance', opsAdmin)
    expect(await approveAndApply(id)).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect((await fourEyes(id)).approved_at).toBeNull()
    expect((await account(w)).ref).toBe(w.ref)

    const ownerRows = await impersonationRefusals(w.owner)
    expect(ownerRows.map((r) => r.action)).toEqual(['settings.payout.change_request'])
    expect(ownerRows[0].detail).toMatchObject({ outcome: 'refused', permission: 'settings.payout.write', impersonatedBy: opsAdmin })
    const staffRows = await impersonationRefusals(w.headCompliance)
    expect(staffRows.map((r) => r.action)).toEqual(['compliance.payouts.destination_changed'])
    expect(staffRows[0].detail).toMatchObject({ permission: 'compliance.payout_destination.approve', impersonatedBy: opsAdmin })
  })

  it('refuses the ladder lift at request and at approve-and-apply, and the appeal overturn', async () => {
    const w = await world()
    const opsAdmin = await makeUser(db, { name: 'Ops Admin' })
    const se = await sanctionEvent(w)
    const refusedAs = { status: 'refused', code: 'impersonation_refused' }

    sessionState.current = staffSession(w, 'compliance', opsAdmin)
    expect(await requestLift(`sanction_event:${se}`)).toMatchObject(refusedAs)

    sessionState.current = staffSession(w, 'compliance')
    const id = ((await requestLift(`sanction_event:${se}`)) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'head_compliance', opsAdmin)
    expect(await approveAndApplyLift(id)).toMatchObject(refusedAs)
    expect((await fourEyes(id)).approved_at).toBeNull()

    // An approved, unapplied request: the impersonated overturn spends nothing either.
    await approveAs(id, w.headCompliance)
    sessionState.current = staffSession(w, 'compliance', opsAdmin)
    const [appeal] = await db.migrator<{ id: string }[]>`INSERT INTO compliance.appeal (tenant_id, sanction_event_id) VALUES (${w.tenant}, ${se}) RETURNING id`
    expect(await m.appeals.decideAppealAction(IDLE, form({ idempotencyKey: key('d'), appealId: appeal.id, decision: 'overturned' }))).toMatchObject(refusedAs)
    expect((await fourEyes(id)).executed_at).toBeNull()
    const [s] = await db.migrator<{ lifted_at: Date | null }[]>`SELECT lifted_at FROM compliance.sanction_event WHERE id = ${se}`
    expect(s.lifted_at).toBeNull()
    const [a] = await db.migrator<{ decision: string | null }[]>`SELECT decision FROM compliance.appeal WHERE id = ${appeal.id}`
    expect(a.decision).toBeNull()

    // The genuine seat still completes it: the refusal is about the session, not the role.
    sessionState.current = staffSession(w, 'head_compliance')
    expect(await approveAndApplyLift(id)).toMatchObject({ status: 'ok', code: 'ladder_step_lifted' })
  })

  it('refuses the halt restore at request and at approve-and-apply', async () => {
    const w = await world()
    const opsAdmin = await makeUser(db, { name: 'Ops Admin' })
    const h = await halt(w)
    const request = () => m.halts.requestHaltRestoreAction(IDLE, form({ idempotencyKey: key('r'), kind: 'halt_restore', subjectRef: `halt:${h}`, revalidate: '/compliance/halts' }))
    const refusedAs = { status: 'refused', code: 'impersonation_refused' }

    sessionState.current = staffSession(w, 'compliance', opsAdmin)
    expect(await request()).toMatchObject(refusedAs)
    sessionState.current = staffSession(w, 'compliance')
    const id = ((await request()) as { ref?: string }).ref as string
    sessionState.current = staffSession(w, 'head_compliance', opsAdmin)
    expect(await approveAndApplyRestore(id)).toMatchObject(refusedAs)
    const [row] = await db.migrator<{ restored_at: Date | null }[]>`SELECT restored_at FROM ops.halt WHERE id = ${h}`
    expect(row.restored_at).toBeNull()
    expect((await fourEyes(id)).approved_at).toBeNull()
    expect((await impersonationRefusals(w.compliance)).length).toBe(1)
    expect((await impersonationRefusals(w.headCompliance)).length).toBe(1)
  })
})

// ── 6 · the first destination is added once (08 §6; lib/actions/onboarding/payout.ts) ─────

describe('the first payout destination: counted and inserted under one per-tenant lock', () => {
  it('two first adds sent together: one account is trusted, the other is sent to four eyes', async () => {
    const name = `Racing Holdings ${++seq}`
    const t = await makeTenant(db, { name, jurisdiction: 'US', kybTier: 'T1' })
    const owner = await makeUser(db, { name: 'Owner' })
    await addMember(db, t.id, owner, 'owner')
    sessionState.current = {
      sessionId: 's-race', userId: owner, name: 'Owner', email: 'owner@example.com', status: 'active', locale: 'en',
      organizationId: t.id, organizationName: name, role: 'owner', orgType: 'customer', kybTier: 'T1', memberships: [], impersonatedBy: null, ip: null,
      stepUpAt: steppedUpNow(),
    }
    const add = (ref: string) =>
      m.onboardingPayout.addPayoutAccountAction(IDLE, form({ idempotencyKey: key('add'), accountHolderName: name, bankJurisdiction: 'US', accountReference: ref }))
    const results = await Promise.all([add(`acct-${t.slug}-a`), add(`acct-${t.slug}-b`)])
    // Both succeed: one adds, the other is FILED as a request (round 4: a filed request is
    // `ok('payout_change_requested')`, never a refusal).
    expect(results.map((r) => `${(r as { status: string }).status}:${(r as { code?: string }).code}`).sort()).toEqual(['ok:payout_added', 'ok:payout_change_requested'])
    const [n] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.trusted_payout_account WHERE tenant_id = ${t.id} AND active`
    expect(n.n).toBe(1)
    // The second is filed as the four-eyes request its sentence promises, against the
    // winner's account (round 3; lib/actions/onboarding/payout.ts).
    const requests = await db.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.four_eyes_action f JOIN compliance.trusted_payout_account a ON f.subject_ref = 'payout_account:' || a.id::text
       WHERE a.tenant_id = ${t.id} AND f.kind = 'payout_destination_change' AND f.requested_by = ${owner}`
    expect(requests[0].n).toBe(1)
  })
})
