/* A payout destination is added, retired, moved and re-dated only by four eyes (Wave 0 round 3,
   24 Sep 2026; 08 §6; db/migrations/0905_payout_account_insert_guard.sql). And a TM4
   mismatch is an alert compliance can see (verdict2-0 #4, verdict2-1 #9).

   THE DEFECTS, as the adversarial verifier found them (verdict2-0 #3, probe C4):
     · `app_staff` could INSERT a second ACTIVE destination for any organisation, with no
       four-eyes row, and settlement — which pays the newest active destination — paid it;
     · lib/actions/onboarding/payout.ts counted only ACTIVE destinations, so a retired one
       re-opened the four-eyes-free "first destination" path;
     · and, found while closing those two: a runtime DELETE did the same as a retire, and an
       UPDATE of `tenant_id` or `added_at` was judged by nothing (the hold is `added_at` + 24h).
   And verdict2-0 #4: the TM4 "alert" was an audit row named `compliance.tm_alert`; nothing was
   written to the table /compliance/tm reads.

   Proven two ways against a real Postgres clone, as four-eyes.test.ts does: the database as
   the runtime role that would take the shortcut (`app_staff`), and the actions driven for
   real with only the request-scoped session and Next's cache faked. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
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

const db = testDatabase('payout_destination')
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  onboardingPayout: typeof import('@/lib/actions/onboarding/payout')
  registerPayout: typeof import('@/lib/actions/register/payout')
  payouts: typeof import('@/lib/actions/compliance/payouts')
  tm: typeof import('@/lib/queries/compliance/tm')
  queue: typeof import('@/lib/queries/compliance/payouts')
  client: typeof import('@/lib/db/client')
  clock: typeof import('@/lib/clock')
}
let m: Mod

/** SECURITY-R1 SEC-011: adding or changing a payout destination and applying the change ask
 *  for a step-up confirmed within ten minutes of WALL-CLOCK time (lib/auth/step-up.ts), which
 *  the business-clock override never moves. Every session here has just confirmed. */
const steppedUpNow = () => new m.clock.SystemClock().now().toISOString()

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    onboardingPayout: await import('@/lib/actions/onboarding/payout'),
    registerPayout: await import('@/lib/actions/register/payout'),
    payouts: await import('@/lib/actions/compliance/payouts'),
    tm: await import('@/lib/queries/compliance/tm'),
    queue: await import('@/lib/queries/compliance/payouts'),
    client: await import('@/lib/db/client'),
    clock: await import('@/lib/clock'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
              ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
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

type World = { tenant: string; name: string; owner: string; ref: string; account: string | null; staffOrg: string; compliance: string; opsAdmin: string }

/** An organisation, its owner, and — unless `account: false` — one active destination on file. */
async function world(o: { account?: boolean } = {}): Promise<World> {
  const name = `Harbour Freight ${++seq}`
  const t = await makeTenant(db, { name, jurisdiction: 'US', kybTier: 'T2' })
  const owner = await makeUser(db, { name: 'Owner' })
  await addMember(db, t.id, owner, 'owner')
  const ref = `acct-${t.slug}`
  let account: string | null = null
  if (o.account !== false) {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at)
      VALUES (${t.id}, ${ref}, ${name}, 'US', '2026-08-01T00:00:00Z', '2026-08-01T00:00:00Z') RETURNING id`
    account = row.id
  }
  const staffOrg = (await singletonTenant(db, 'te_staff')).id
  return { tenant: t.id, name, owner, ref, account, staffOrg, compliance: await makeUser(db, { name: 'Compliance' }), opsAdmin: await makeUser(db, { name: 'Ops Admin' }) }
}

function ownerSession(w: World) {
  return {
    sessionId: 's-owner', userId: w.owner, name: 'Owner', email: 'owner@example.com', status: 'active', locale: 'en',
    organizationId: w.tenant, organizationName: w.name, role: 'owner', orgType: 'customer', kybTier: 'T2', memberships: [], impersonatedBy: null, ip: null,
    stepUpAt: steppedUpNow(),
  }
}

function complianceSession(w: World) {
  return {
    sessionId: 's-compliance', userId: w.compliance, name: 'Compliance', email: 'compliance@example.com', status: 'active', locale: 'en',
    organizationId: w.staffOrg, organizationName: 'T&E', role: 'compliance', orgType: 'te_staff', kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null,
    stepUpAt: steppedUpNow(),
  }
}

type Account = { id: string; ref: string; holder: string; jurisdiction: string; active: boolean; added_at: Date; hold: Date; change_four_eyes_id: string | null }

async function accounts(w: World): Promise<Account[]> {
  return db.migrator<Account[]>`
    SELECT id, processor_external_account_ref AS ref, account_holder_name AS holder, bank_jurisdiction::text AS jurisdiction, active,
           added_at, first_settlement_hold_until AS hold, change_four_eyes_id
      FROM compliance.trusted_payout_account WHERE tenant_id = ${w.tenant} ORDER BY added_at, id`
}

/** Where settlement would send the money: lib/actions/transfers/core/settlement.ts, verbatim. */
async function paidTo(w: World): Promise<string | null> {
  const [row] = await db.migrator<{ ref: string }[]>`
    SELECT processor_external_account_ref AS ref FROM compliance.trusted_payout_account
     WHERE tenant_id = ${w.tenant} AND active ORDER BY added_at DESC LIMIT 1`
  return row?.ref ?? null
}

/** An INSERT of a destination, as `app_staff` — the verifier's probe, parameterised. */
function staffInsert(w: World, ref: string, over: { active?: boolean; addedAt?: string; changeFourEyesId?: string } = {}) {
  return db.as('app_staff', { userId: w.opsAdmin }, (tx) => tx`
    INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, active, added_at, change_four_eyes_id)
    VALUES (${w.tenant}, ${ref}, ${w.name}, 'US', ${over.active ?? true}, ${over.addedAt ?? EPOCH}, ${over.changeFourEyesId ?? null})`)
}

/** A payout request written straight into the table and approved by a second person. */
async function approvedRequest(w: World, payload: { processor_ref: string; from_ref: string }): Promise<string> {
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, payload)
    VALUES ('payout_destination_change', ${`payout_account:${w.account}`}, ${w.owner},
            ${db.migrator.json({ holder: w.name, jurisdiction: 'US', supersedes: [], ...payload })})
    RETURNING id`
  await db.as('app_staff', { userId: w.compliance }, (tx) => tx`UPDATE ops.four_eyes_action SET approved_by = ${w.compliance}, approved_at = ops.now() WHERE id = ${row.id}`)
  return row.id
}

async function executedAt(id: string): Promise<Date | null> {
  const [row] = await db.migrator<{ executed_at: Date | null }[]>`SELECT executed_at FROM ops.four_eyes_action WHERE id = ${id}`
  return row.executed_at
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => (resolve = r))
  return { promise, resolve }
}

const outcomeOf = (p: Promise<unknown>) => p.then(() => 'ok', (e: { message?: string }) => String(e.message ?? e))

// ── 1 · the insert ─────────────────────────────────────────────────────────────────────

describe('0905 payout_account_first_only — without four eyes, only a first destination is added', () => {
  it('the probe C4: app_staff cannot insert a second active destination, and settlement still pays the one on file', async () => {
    const w = await world()
    await expect(staffInsert(w, 'staff-inserted-ref')).rejects.toThrow(/payout_first_only/)
    expect((await accounts(w)).map((a) => a.ref)).toEqual([w.ref])
    expect(await paidTo(w)).toBe(w.ref)
    const fourEyes = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.four_eyes_action WHERE subject_ref = ${`payout_account:${w.account}`}`
    expect(fourEyes[0].n).toBe(0)
  })

  it('a retired destination counts: retiring the one on file does not make the organisation "first" again', async () => {
    const w = await world()
    await db.migrator`UPDATE compliance.trusted_payout_account SET active = false WHERE id = ${w.account}`
    await expect(staffInsert(w, 'staff-inserted-ref')).rejects.toThrow(/payout_first_only/)
    await expect(staffInsert(w, 'staff-inserted-ref', { active: false })).rejects.toThrow(/payout_first_only/)
    expect(await accounts(w)).toHaveLength(1)
  })

  it('a first destination is accepted from a runtime role — added NOW, whatever the statement said, so its hold is the full day', async () => {
    const w = await world({ account: false })
    await staffInsert(w, 'acct-first', { addedAt: '2020-01-01T00:00:00Z' })
    const [a] = await accounts(w)
    expect(a.ref).toBe('acct-first')
    expect(a.added_at.toISOString()).toBe(EPOCH)
    expect(a.hold.toISOString()).toBe('2026-09-15T09:00:00.000Z')
  })

  it('a first destination carries no approval', async () => {
    const w = await world({ account: false })
    const [f] = await db.migrator<{ id: string }[]>`INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by) VALUES ('halt_restore', 'halt:x', ${w.owner}) RETURNING id`
    await expect(staffInsert(w, 'acct-first', { changeFourEyesId: f.id })).rejects.toThrow(/payout_first_only/)
    expect(await accounts(w)).toHaveLength(0)
  })

  it('two destinations in one statement: the second sees the first and the statement is refused', async () => {
    const w = await world({ account: false })
    await expect(
      db.as('app_staff', { userId: w.opsAdmin }, (tx) => tx`
        INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction)
        VALUES (${w.tenant}, 'acct-a', ${w.name}, 'US'), (${w.tenant}, 'acct-b', ${w.name}, 'US')`),
    ).rejects.toThrow(/payout_first_only/)
    expect(await accounts(w)).toHaveLength(0)
  })

  it('refuses the insert outside READ COMMITTED, where a snapshot older than the lock would not see the first', async () => {
    const w = await world({ account: false })
    const attempt = db.login.begin('ISOLATION LEVEL REPEATABLE READ', async (tx) => {
      await tx.unsafe('SET LOCAL ROLE app_staff')
      await tx`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction)
               VALUES (${w.tenant}, 'acct-rr', ${w.name}, 'US')`
    })
    await expect(attempt).rejects.toThrow(/payout_first_isolation/)
    expect(await accounts(w)).toHaveLength(0)
  })

  it('two writers at once: the second waits for the first to commit, then sees its row and is refused', async () => {
    const w = await world({ account: false })
    const inserted = deferred()
    const first = db.as('app_staff', { userId: w.opsAdmin }, async (tx) => {
      await tx`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction)
               VALUES (${w.tenant}, 'acct-first-writer', ${w.name}, 'US')`
      inserted.resolve()
      await tx`SELECT pg_sleep(0.4)`
    })
    await inserted.promise
    const second = outcomeOf(staffInsert(w, 'acct-second-writer'))
    await first
    expect(await second).toMatch(/payout_first_only/)
    expect((await accounts(w)).map((a) => a.ref)).toEqual(['acct-first-writer'])
  })

  // The action takes `payout_first:<tenant>` before it counts (lib/actions/onboarding/payout.ts,
  // pinned in tests/actions/onboarding/payout.test.ts). If the trigger's key were different, the
  // raw insert would go in while the action held its lock, and the action's own insert would be
  // the one refused.
  it('the trigger waits on the onboarding action’s own lock key', async () => {
    const w = await world({ account: false })
    const locked = deferred()
    const action = db.as('app_staff', { userId: w.owner }, async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(hashtextextended('payout_first:' || ${w.tenant}::uuid::text, 0))`
      locked.resolve()
      await tx`SELECT pg_sleep(0.4)`
      await tx`INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction)
               VALUES (${w.tenant}, 'acct-by-the-action', ${w.name}, 'US')`
    })
    await locked.promise
    const raw = outcomeOf(staffInsert(w, 'acct-raw'))
    expect(await outcomeOf(action)).toBe('ok')
    expect(await raw).toMatch(/payout_first_only/)
    expect((await accounts(w)).map((a) => a.ref)).toEqual(['acct-by-the-action'])
  })

  it('the migrator (the seed) still writes its exhibits, a second destination included', async () => {
    const w = await world()
    await db.migrator`
      INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at)
      VALUES (${w.tenant}, 'acct-exhibit-new', ${w.name}, 'US', '2026-09-13T15:00:00Z')`
    expect((await accounts(w)).map((a) => a.ref)).toEqual([w.ref, 'acct-exhibit-new'])
  })
})

// ── 2 · retire, delete, re-home, re-date ──────────────────────────────────────────────

describe('0905 — a destination is never retired, deleted, re-homed or re-dated outside the four-eyes move', () => {
  it('refuses a retire from a runtime role, even one presenting a valid approval, and spends nothing', async () => {
    const w = await world()
    const retire = () =>
      db.as('app_staff', { userId: w.opsAdmin }, (tx) => tx`UPDATE compliance.trusted_payout_account SET active = false WHERE id = ${w.account}`)
    await expect(retire()).rejects.toThrow(/payout_retire_refused/)
    const id = await approvedRequest(w, { processor_ref: w.ref, from_ref: w.ref })
    await expect(
      db.as('app_staff', { userId: w.compliance }, (tx) => tx`UPDATE compliance.trusted_payout_account SET active = false, change_four_eyes_id = ${id} WHERE id = ${w.account}`),
    ).rejects.toThrow(/payout_retire_refused/)
    expect((await accounts(w))[0].active).toBe(true)
    expect(await executedAt(id)).toBeNull()
    expect(await paidTo(w)).toBe(w.ref)
  })

  // Two active destinations (the seed's hold exhibit has exactly this): retiring the newer one
  // would send the next payout to the older one — a destination change nobody approved.
  it('with two active destinations, retiring the newer is refused, so payouts cannot be re-pointed', async () => {
    const w = await world()
    await db.migrator`
      INSERT INTO compliance.trusted_payout_account (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at)
      VALUES (${w.tenant}, 'acct-newer', ${w.name}, 'US', '2026-09-13T00:00:00Z')`
    expect(await paidTo(w)).toBe('acct-newer')
    await expect(
      db.as('app_staff', { userId: w.opsAdmin }, (tx) => tx`UPDATE compliance.trusted_payout_account SET active = false WHERE tenant_id = ${w.tenant} AND processor_external_account_ref = 'acct-newer'`),
    ).rejects.toThrow(/payout_retire_refused/)
    expect(await paidTo(w)).toBe('acct-newer')
  })

  it('refuses a runtime DELETE — the other way to empty the list and re-open the first-destination path', async () => {
    const w = await world()
    await expect(
      db.as('app_staff', { userId: w.opsAdmin }, (tx) => tx`DELETE FROM compliance.trusted_payout_account WHERE id = ${w.account}`),
    ).rejects.toThrow(/payout_delete_refused/)
    await expect(staffInsert(w, 'staff-inserted-ref')).rejects.toThrow(/payout_first_only/)
    expect((await accounts(w)).map((a) => a.ref)).toEqual([w.ref])
  })

  it('refuses moving a destination to another organisation, or under another id', async () => {
    const w = await world()
    const other = await world({ account: false })
    await expect(
      db.as('app_staff', { userId: w.opsAdmin }, (tx) => tx`UPDATE compliance.trusted_payout_account SET tenant_id = ${other.tenant} WHERE id = ${w.account}`),
    ).rejects.toThrow(/payout_account_rehomed/)
    await expect(
      db.as('app_staff', { userId: w.opsAdmin }, (tx) => tx`UPDATE compliance.trusted_payout_account SET id = gen_random_uuid() WHERE id = ${w.account}`),
    ).rejects.toThrow(/payout_account_rehomed/)
    expect(await accounts(other)).toHaveLength(0)
  })

  it('refuses back-dating `added_at` — the 24-hour hold — without an approved move', async () => {
    const w = await world({ account: false })
    await staffInsert(w, 'acct-fresh')
    const before = (await accounts(w))[0]
    await expect(
      db.as('app_staff', { userId: w.opsAdmin }, (tx) => tx`UPDATE compliance.trusted_payout_account SET added_at = '2020-01-01T00:00:00Z' WHERE tenant_id = ${w.tenant}`),
    ).rejects.toThrow(/payout_change_four_eyes/)
    expect((await accounts(w))[0].hold).toEqual(before.hold)
  })

  it('an approved move restarts the hold at the move, even when the statement back-dates it', async () => {
    const w = await world()
    const id = await approvedRequest(w, { processor_ref: `${w.ref}-new`, from_ref: w.ref })
    await db.as('app_staff', { userId: w.compliance }, (tx) => tx`
      UPDATE compliance.trusted_payout_account
         SET processor_external_account_ref = ${`${w.ref}-new`}, added_at = '2020-01-01T00:00:00Z', change_four_eyes_id = ${id}
       WHERE id = ${w.account}`)
    const [a] = await accounts(w)
    expect(a.ref).toBe(`${w.ref}-new`)
    expect(a.added_at.toISOString()).toBe(EPOCH)
    expect(a.hold.toISOString()).toBe('2026-09-15T09:00:00.000Z')
    expect(await executedAt(id)).not.toBeNull()
  })

  it('the migrator keeps what the seed and the fixtures need: retire and delete', async () => {
    const w = await world()
    await db.migrator`UPDATE compliance.trusted_payout_account SET active = false WHERE id = ${w.account}`
    expect((await accounts(w))[0].active).toBe(false)
    await db.migrator`DELETE FROM compliance.trusted_payout_account WHERE id = ${w.account}`
    expect(await accounts(w)).toHaveLength(0)
  })
})

// ── 3 · the onboarding add, against the database ──────────────────────────────────────

const add = (w: World, over: Record<string, string> = {}) =>
  m.onboardingPayout.addPayoutAccountAction(IDLE, form({ idempotencyKey: key('add'), accountHolderName: w.name, bankJurisdiction: 'US', accountReference: 'acct-typed-by-owner', ...over }))

const approveAndApply = (id: string) => m.payouts.approveAndApplyPayoutChangeAction(IDLE, form({ idempotencyKey: key('apply'), fourEyesActionId: id }))

async function requestsOn(accountId: string) {
  return db.migrator<{ id: string; requested_by: string; payload: Record<string, unknown> }[]>`
    SELECT id, requested_by, payload FROM ops.four_eyes_action
     WHERE kind = 'payout_destination_change' AND subject_ref = ${`payout_account:${accountId}`} ORDER BY requested_at, id`
}

describe('addPayoutAccountAction — every destination counts, and a later add is a filed four-eyes request', () => {
  it('an organisation whose only destination is retired: no new destination, a request compliance can apply, and it re-opens that account', async () => {
    const w = await world()
    await db.migrator`UPDATE compliance.trusted_payout_account SET active = false WHERE id = ${w.account}`
    sessionState.current = ownerSession(w)
    expect(await add(w)).toMatchObject({ status: 'ok', code: 'payout_change_requested' })
    expect(await accounts(w)).toHaveLength(1)
    const [req] = await requestsOn(w.account as string)
    expect(req.requested_by).toBe(w.owner)
    expect(req.payload).toEqual({ processor_ref: 'acct-typed-by-owner', holder: w.name, jurisdiction: 'US', from_ref: w.ref, supersedes: [] })

    // The sentence the owner read — "the change is with compliance" — is now true.
    sessionState.current = complianceSession(w)
    const pending = await m.queue.pendingPayoutChanges(complianceSession(w) as never)
    expect(pending.map((p) => p.fourEyesActionId)).toContain(req.id)
    expect(await approveAndApply(req.id)).toMatchObject({ status: 'ok', code: 'payout_destination_changed' })
    const [a] = await accounts(w)
    expect(a).toMatchObject({ ref: 'acct-typed-by-owner', active: true, change_four_eyes_id: req.id })
    expect(await paidTo(w)).toBe('acct-typed-by-owner')
  })

  it('an organisation with an active destination: the add is a request against it, and nothing moves until it is approved', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    expect(await add(w)).toMatchObject({ status: 'ok', code: 'payout_change_requested' })
    const [req] = await requestsOn(w.account as string)
    expect(req.payload).toMatchObject({ processor_ref: 'acct-typed-by-owner', from_ref: w.ref })
    expect(await paidTo(w)).toBe(w.ref)
    // The tenant chain names the request and its outcome — ok, not refused (round 4,
    // verdict3-1 #7) — and never a reference.
    const own = await db.migrator<{ action: string; resource_type: string | null; resource_id: string | null; detail: Record<string, unknown> }[]>`
      SELECT action, resource_type, resource_id, detail FROM ops.audit_event WHERE tenant_id = ${w.tenant} AND actor_user_id = ${w.owner} ORDER BY at, id`
    expect(own.map((r) => r.action)).toEqual(['onboarding.payout.change_requested', 'onboarding.payout.add'])
    expect(own[1].detail).toMatchObject({ outcome: 'ok' })
    expect(JSON.stringify(own)).not.toContain('payout_change_four_eyes')
    expect(JSON.stringify(own)).not.toContain('acct-typed-by-owner')
  })

  it('the same values as the destination on file are not a change: nothing is written', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    expect(await add(w, { accountReference: w.ref })).toMatchObject({ status: 'ok', code: 'payout_on_file' })
    expect(await requestsOn(w.account as string)).toHaveLength(0)
  })

  it('the first destination is still added alone, and a second add after it is a request', async () => {
    const w = await world({ account: false })
    sessionState.current = ownerSession(w)
    expect(await add(w, { accountReference: 'acct-one' })).toMatchObject({ status: 'ok', code: 'payout_added' })
    const [first] = await accounts(w)
    expect(first).toMatchObject({ ref: 'acct-one', active: true, change_four_eyes_id: null })
    expect(await add(w, { accountReference: 'acct-two' })).toMatchObject({ status: 'ok', code: 'payout_change_requested' })
    expect(await accounts(w)).toHaveLength(1)
    expect((await requestsOn(first.id))[0].payload).toMatchObject({ processor_ref: 'acct-two', from_ref: 'acct-one' })
  })
})

describe('0917 — the apply moves the processor columns with the destination (lane L3b seam)', () => {
  /** A request as the owner (or lib/payments/payee.ts) files it: not yet approved — the apply is the approval. */
  async function filed(w: World, payload: Record<string, string>): Promise<string> {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, payload)
      VALUES ('payout_destination_change', ${`payout_account:${w.account}`}, ${w.owner},
              ${db.migrator.json({ holder: w.name, jurisdiction: 'US', supersedes: [], ...payload })})
      RETURNING id`
    return row.id
  }

  async function processorCols(id: string) {
    const [row] = await db.migrator<{ processor: string | null; last4: string | null; payouts_enabled: boolean | null }[]>`
      SELECT processor, btrim(last4) AS last4, payouts_enabled FROM compliance.trusted_payout_account WHERE id = ${id}`
    return row
  }

  it("a change the processor reported carries its processor and last four; the switch waits for the processor's next report", async () => {
    const w = await world()
    await db.migrator`UPDATE compliance.trusted_payout_account SET processor = 'stripe', last4 = '6789', payouts_enabled = true WHERE id = ${w.account}`
    const id = await filed(w, { processor_ref: 'ba_new', from_ref: w.ref, source: 'processor', processor: 'stripe', last4: '4321' })
    sessionState.current = complianceSession(w)
    expect(await approveAndApply(id)).toMatchObject({ status: 'ok', code: 'payout_destination_changed' })
    expect(await processorCols(w.account as string)).toEqual({ processor: 'stripe', last4: '4321', payouts_enabled: null })
  })

  it("a typed change clears the old account's processor digits: they named another account", async () => {
    const w = await world()
    await db.migrator`UPDATE compliance.trusted_payout_account SET processor = 'stripe', last4 = '6789', payouts_enabled = true WHERE id = ${w.account}`
    const id = await filed(w, { processor_ref: 'acct-typed', from_ref: w.ref })
    sessionState.current = complianceSession(w)
    expect(await approveAndApply(id)).toMatchObject({ status: 'ok', code: 'payout_destination_changed' })
    expect(await processorCols(w.account as string)).toEqual({ processor: null, last4: null, payouts_enabled: null })
  })
})

// ── 4 · TM4 reaches /compliance/tm ─────────────────────────────────────────────────────

async function tm4Rows(w: World) {
  return db.migrator<{ id: string; rule: string; evidence: Record<string, unknown>; disposition: string | null }[]>`
    SELECT id, rule::text AS rule, evidence, disposition FROM compliance.tm_alert WHERE subject_tenant_id = ${w.tenant} ORDER BY opened_at, id`
}

describe('TM4 — a holder or jurisdiction mismatch is a compliance.tm_alert row, on both payout paths', () => {
  it('the onboarding add: one TM4 row naming the organisation and the reason, on the /compliance/tm queue', async () => {
    const w = await world({ account: false })
    sessionState.current = ownerSession(w)
    expect(await add(w, { accountHolderName: 'Someone Else Ltd' })).toMatchObject({ status: 'refused', code: 'payout_name_mismatch' })
    const rows = await tm4Rows(w)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ rule: 'TM4', evidence: { reason: 'holder_name_mismatch' }, disposition: null })
    expect(await accounts(w)).toHaveLength(0)

    const queue = await m.tm.tmAlerts(complianceSession(w) as never)
    expect(queue.open.find((a) => a.id === rows[0].id)).toMatchObject({ rule: 'TM4', tenantId: w.tenant, tenantName: w.name })

    // The staff chain names the alert; the organisation's own chain has only its refusal.
    const staff = await db.migrator<{ tenant_id: string | null; resource_id: string | null; detail: Record<string, unknown> }[]>`
      SELECT tenant_id::text AS tenant_id, resource_id, detail FROM ops.audit_event WHERE action = 'compliance.tm_alert' AND actor_user_id = ${w.owner}`
    expect(staff).toHaveLength(1)
    expect(staff[0].tenant_id).toBeNull()
    expect(staff[0].detail).toMatchObject({ rule: 'TM4', tenantId: w.tenant, alertId: rows[0].id, raised: true })
    const own = await db.migrator<{ action: string }[]>`SELECT action FROM ops.audit_event WHERE tenant_id = ${w.tenant} AND actor_user_id = ${w.owner}`
    expect(own.map((r) => r.action)).toEqual(['onboarding.payout.add'])
  })

  it('the change request: one TM4 row too, with the reason that fired', async () => {
    const w = await world()
    sessionState.current = ownerSession(w)
    const ask = (over: Record<string, string>) =>
      m.registerPayout.requestPayoutChangeAction(
        IDLE,
        form({ idempotencyKey: key('req'), locale: 'en', accountId: w.account as string, accountHolderName: w.name, bankJurisdiction: 'US', accountReference: `${w.ref}-new`, ...over }),
      )
    expect(await ask({ bankJurisdiction: 'KY' })).toMatchObject({ status: 'refused', code: 'payout_name_mismatch' })
    const rows = await tm4Rows(w)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ rule: 'TM4', evidence: { reason: 'jurisdiction_mismatch' } })
    expect((await m.tm.tmAlerts(complianceSession(w) as never)).open.map((a) => a.id)).toContain(rows[0].id)
    expect(await requestsOn(w.account as string)).toHaveLength(0)
  })

  it('one open alert per organisation and reason: a repeat joins it, a new reason opens another, a triaged one is not reused', async () => {
    const w = await world({ account: false })
    sessionState.current = ownerSession(w)
    await add(w, { accountHolderName: 'Someone Else Ltd' })
    await add(w, { accountHolderName: 'Someone Else Again Ltd' })
    expect(await tm4Rows(w)).toHaveLength(1)
    await add(w, { bankJurisdiction: 'KY' })
    // The business clock is parked, so both carry the same `opened_at`: read them by reason.
    const two = await tm4Rows(w)
    expect(two.map((r) => r.evidence.reason).sort()).toEqual(['holder_name_mismatch', 'jurisdiction_mismatch'])
    const holder = two.find((r) => r.evidence.reason === 'holder_name_mismatch')!

    await db.migrator`UPDATE compliance.tm_alert SET disposition = 'no_action', disposed_at = ops.now() WHERE id = ${holder.id}`
    await add(w, { accountHolderName: 'Someone Else Ltd' })
    const three = await tm4Rows(w)
    expect(three).toHaveLength(3)
    expect(three.filter((r) => r.disposition === null).map((r) => r.evidence.reason).sort()).toEqual(['holder_name_mismatch', 'jurisdiction_mismatch'])

    // Every attempt is still on the staff chain, each naming the alert it raised or joined.
    const staff = await db.migrator<{ detail: { alertId: string; raised: boolean } }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'compliance.tm_alert' AND actor_user_id = ${w.owner} ORDER BY at, id`
    expect(staff.map((s) => s.detail.raised)).toEqual([true, false, true, true])
    expect(staff[1].detail.alertId).toBe(staff[0].detail.alertId)
  })

  it('an organisation session reads no TM4 row', async () => {
    const w = await world({ account: false })
    sessionState.current = ownerSession(w)
    await add(w, { accountHolderName: 'Someone Else Ltd' })
    await expect(
      db.as('app_tenant', { tenantId: w.tenant, userId: w.owner, roleSlug: 'owner' }, (tx) => tx`SELECT id FROM compliance.tm_alert`),
    ).rejects.toThrow(/permission denied/)
  })
})
