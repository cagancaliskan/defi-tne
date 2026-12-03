/* Recovery from a lost phone on the real core.two_step_recovery (0112) — Round 4 · Part 2, debt
   register #47; founder Q-F7 (a video check and a 72-hour hold), Q-F9 (no second owner to reset).

   On a clone of the migrated template, business clock pinned:
     · 0112's rules hold whatever the writer: born open (state is not even granted), held 72
       hours (CHECK), one open per person (partial unique index), nothing but the state and its
       stamp ever changes, `done` waits for the hold, a cancelled or done recovery is final, and a
       fourth recovery inside thirty days is refused; a tenant session reads nothing;
     · the store (lib/jobs/two-step-recovery.ts) opens, finds, counts and cancels by the mailed
       token, once;
     · THE JOB completes every due recovery: two-step sign-in cleared (auth.two_factor gone, the
       flag off), every passkey removed, the row `done`, one `auth.two_step_recovery.done` row and
       `two_step.recovery_done` in the outbox — and cancels, never completes, one whose person took
       a staff seat during the hold;
     · #79: the started mail is handed the TRUE cancel link and the outbox row keeps its shape,
       never its token (the mock mailer masks on write). */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'
import { EPOCH, pointAtClone } from '../actions/auth/ba-harness'

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

/** The real `clearTwoStep`, unless a case asks the next call to fail (app_auth unavailable). */
const clearFault = vi.hoisted(() => ({ next: false }))
vi.mock('@/lib/auth/mfa', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/auth/mfa')>()
  return {
    ...real,
    clearTwoStep: async (userId: string) => {
      if (clearFault.next) {
        clearFault.next = false
        throw new Error('app_auth unavailable (test)')
      }
      return real.clearTwoStep(userId)
    },
  }
})

const db = testDatabase('two_step_recovery_0112')
const SHA = (c: string) => c.repeat(64).slice(0, 64)

type Store = typeof import('@/lib/jobs/two-step-recovery')
let store: Store

/** `<sqlstate> <message>` of a refused statement — the driver's error, or the one Drizzle wraps as
 *  its query error's `cause`. */
const errCode = (p: Promise<unknown>) =>
  p.then(
    () => 'ok',
    (e: { code?: string; message?: string; cause?: { code?: string; message?: string } }) => {
      const pg = e.code ? e : (e.cause ?? e)
      return `${pg.code ?? ''} ${pg.message ?? ''}`
    },
  )

/** Insert a recovery as the migrator, `daysAgo` days before the pinned clock, held 72 hours. */
async function past(userId: string, daysAgo: number, sha: string, state: 'open' | 'cancelled' = 'open'): Promise<string> {
  const [r] = await db.migrator<{ id: string }[]>`
    INSERT INTO core.two_step_recovery (user_id, consented_at, liveness_ref, cancel_token_sha256, started_at, completes_at)
    VALUES (${userId}, ${EPOCH}::timestamptz - make_interval(days => ${daysAgo}), 'liveness-x', ${sha},
            ${EPOCH}::timestamptz - make_interval(days => ${daysAgo}), ${EPOCH}::timestamptz - make_interval(days => ${daysAgo}) + interval '72 hours')
    RETURNING id::text`
  if (state === 'cancelled') await db.migrator`UPDATE core.two_step_recovery SET state = 'cancelled', cancelled_at = ${EPOCH}::timestamptz WHERE id = ${r.id}`
  return r.id
}

async function withTwoStep(userId: string): Promise<void> {
  await db.migrator`INSERT INTO auth.two_factor (secret, backup_codes, user_id, verified) VALUES ('ciphertext', 'ciphertext', ${userId}, true)`
  await db.migrator`UPDATE auth."user" SET two_factor_enabled = true WHERE id = ${userId}`
  await db.migrator`INSERT INTO auth.passkey (credential_public_cose, user_id, credential_id, device_type) VALUES ('cose', ${userId}, ${`cred-${userId}`}, 'multiDevice')`
}

beforeAll(async () => {
  await pointAtClone(db)
  store = await import('@/lib/jobs/two-step-recovery')
}, 120_000)

afterAll(async () => {
  const client = await import('@/lib/db/client')
  await client.closeDb()
})

describe('0112: the rules every writer meets', () => {
  it('a recovery is born open and held 72 hours; state is not even a column app_staff may name', async () => {
    const u = await makeUser(db)
    expect(await errCode(db.as('app_staff', { env: 'dev' }, (tx) => tx`
      INSERT INTO core.two_step_recovery (user_id, consented_at, cancel_token_sha256, completes_at, state)
      VALUES (${u}, ops.now(), ${SHA('a')}, ops.now() + interval '72 hours', 'done')`))).toMatch(/^42501/)
    expect(await errCode(db.as('app_staff', { env: 'dev' }, (tx) => tx`
      INSERT INTO core.two_step_recovery (user_id, consented_at, cancel_token_sha256, completes_at)
      VALUES (${u}, ops.now(), ${SHA('a')}, ops.now() + interval '1 hour')`))).toMatch(/^23514/)
    expect(await errCode(db.as('app_staff', { env: 'dev' }, (tx) => tx`
      INSERT INTO core.two_step_recovery (user_id, consented_at, cancel_token_sha256, completes_at)
      VALUES (${u}, ops.now(), 'not-a-hash', ops.now() + interval '72 hours')`))).toMatch(/^23514/)
    const [row] = await db.as('app_staff', { env: 'dev' }, (tx) => tx<{ state: string; held: boolean }[]>`
      INSERT INTO core.two_step_recovery (user_id, consented_at, cancel_token_sha256, completes_at)
      VALUES (${u}, ops.now(), ${SHA('a')}, ops.now() + interval '72 hours')
      RETURNING state, completes_at - started_at >= interval '72 hours' AS held`)
    expect(row).toEqual({ state: 'open', held: true })
  })

  it('one open per person; nothing but the state changes; done waits for the hold; a closed one is final', async () => {
    const u = await makeUser(db)
    const id = await store.insertRecovery({ id: crypto.randomUUID(), userId: u, livenessRef: 'l-1', cancelTokenSha256: SHA('b') }).then(async () => (await store.openRecoveryOf(u))?.id ?? '')
    expect(id).toBeTruthy()
    expect(await errCode(store.insertRecovery({ id: crypto.randomUUID(), userId: u, livenessRef: 'l-2', cancelTokenSha256: SHA('c') }))).toMatch(/^23505/)
    expect(await errCode(db.as('app_staff', { env: 'dev' }, (tx) => tx`UPDATE core.two_step_recovery SET completes_at = ops.now() WHERE id = ${id}`))).toMatch(/^42501/)
    expect(await errCode(db.migrator`UPDATE core.two_step_recovery SET user_id = ${await makeUser(db)} WHERE id = ${id}`)).toMatch(/recovery_immutable/)
    expect(await errCode(db.as('app_staff', { env: 'dev' }, (tx) => tx`UPDATE core.two_step_recovery SET state = 'done', completed_at = ops.now() WHERE id = ${id}`))).toMatch(/recovery_hold_running/)
    await db.as('app_staff', { env: 'dev' }, (tx) => tx`UPDATE core.two_step_recovery SET state = 'cancelled', cancelled_at = ops.now() WHERE id = ${id}`)
    expect(await errCode(db.migrator`UPDATE core.two_step_recovery SET state = 'done', completed_at = ${EPOCH}::timestamptz WHERE id = ${id}`)).toMatch(/recovery_not_open/)
  })

  it('three a month: a fourth inside thirty days is refused, an older one does not count', async () => {
    const u = await makeUser(db)
    await past(u, 40, SHA('d'), 'cancelled')
    await past(u, 20, SHA('e'), 'cancelled')
    await past(u, 10, SHA('f'), 'cancelled')
    expect(await store.recentRecoveryCount(u)).toBe(2)
    await past(u, 5, SHA('9'), 'cancelled')
    expect(await store.recentRecoveryCount(u)).toBe(3)
    expect(await errCode(store.insertRecovery({ id: crypto.randomUUID(), userId: u, livenessRef: 'l', cancelTokenSha256: SHA('8') }))).toMatch(/recovery_limited/)
  })

  it('a tenant, index or regulator session reads nothing', async () => {
    for (const role of ['app_tenant', 'app_index', 'app_regulator'] as const) {
      expect(await errCode(db.as(role, { env: 'dev' }, (tx) => tx`SELECT 1 FROM core.two_step_recovery LIMIT 1`)), role).toMatch(/^42501/)
    }
  })
})

describe('the store: the cancel link works once', () => {
  it('cancels by the token whose hash is kept, and a second use finds nothing', async () => {
    const u = await makeUser(db)
    const { token, sha256 } = store.newCancelToken()
    await store.insertRecovery({ id: crypto.randomUUID(), userId: u, livenessRef: 'l', cancelTokenSha256: sha256 })
    expect(await store.cancelRecoveryByToken('not-the-token-at-all-000')).toBeNull()
    const first = await store.cancelRecoveryByToken(token)
    expect(first?.userId).toBe(u)
    expect(await store.cancelRecoveryByToken(token)).toBeNull()
    expect(await store.openRecoveryOf(u)).toBeNull()
  })
})

describe('the two_step_recovery job', () => {
  it('completes a due recovery: two-step cleared, passkeys removed, done, audited and mailed; a staff seat is cancelled instead', async () => {
    const org = (await makeTenant(db, { name: 'Recovery Customer', kybTier: 'T2' })).id
    const staffOrg = (await makeTenant(db, { orgType: 'te_staff', name: 'Exchange of AI staff (test)' })).id
    const person = await makeUser(db, { name: 'Lost Phone', email: 'lost.phone@recovery.example' })
    await addMember(db, org, person, 'owner')
    await withTwoStep(person)
    const due = await past(person, 4, SHA('1'))

    const staffer = await makeUser(db, { name: 'Staff Person', email: 'staff.person@recovery.example' })
    await withTwoStep(staffer)
    const staffDue = await past(staffer, 4, SHA('2'))
    await addMember(db, staffOrg, staffer, 'ops_admin')

    const notYet = await makeUser(db, { name: 'Still Waiting' })
    await withTwoStep(notYet)
    await past(notYet, 1, SHA('3'))

    const summary = await store.twoStepRecovery()
    expect(summary).toMatchObject({ kind: 'two_step_recovery', examined: 2, changed: 1, detail: { excluded: 1, passkeysRemoved: 1 } })

    const [p] = await db.migrator<{ on: boolean; factors: number; passkeys: number; state: string }[]>`
      SELECT u.two_factor_enabled AS on,
             (SELECT count(*)::int FROM auth.two_factor WHERE user_id = u.id) AS factors,
             (SELECT count(*)::int FROM auth.passkey WHERE user_id = u.id) AS passkeys,
             (SELECT state FROM core.two_step_recovery WHERE id = ${due}) AS state
        FROM auth."user" u WHERE u.id = ${person}`
    expect(p).toEqual({ on: false, factors: 0, passkeys: 0, state: 'done' })

    const [s] = await db.migrator<{ on: boolean; state: string }[]>`
      SELECT u.two_factor_enabled AS on, (SELECT state FROM core.two_step_recovery WHERE id = ${staffDue}) AS state FROM auth."user" u WHERE u.id = ${staffer}`
    expect(s).toEqual({ on: true, state: 'cancelled' })
    const [w] = await db.migrator<{ on: boolean }[]>`SELECT two_factor_enabled AS on FROM auth."user" WHERE id = ${notYet}`
    expect(w.on).toBe(true)

    const audits = await db.migrator<{ resource: string; outcome: string }[]>`
      SELECT resource_type || ':' || resource_id AS resource, detail->>'outcome' AS outcome FROM ops.audit_event WHERE action = 'auth.two_step_recovery.done' ORDER BY at, id`
    expect(audits).toEqual(expect.arrayContaining([{ resource: `user:${person}`, outcome: 'done' }, { resource: `user:${staffer}`, outcome: 'refused' }]))
    const mails = await db.migrator<{ template: string }[]>`SELECT template FROM ops.outbox_message WHERE to_address = 'lost.phone@recovery.example'`
    expect(mails.map((m) => m.template)).toEqual(['two_step.recovery_done'])

    // A second run finds nothing left to do.
    expect(await store.twoStepRecovery()).toMatchObject({ examined: 0, changed: 0 })
  })

  it('a clear that fails leaves the recovery open, fails the run, and the next hour completes it', async () => {
    const org = (await makeTenant(db, { name: 'Retry Customer', kybTier: 'T2' })).id
    const person = await makeUser(db, { name: 'Retry Person', email: 'retry.person@recovery.example' })
    await addMember(db, org, person, 'owner')
    await withTwoStep(person)
    const due = await past(person, 5, SHA('4'))
    const state = async () =>
      (await db.migrator<{ state: string; on: boolean }[]>`
        SELECT r.state, u.two_factor_enabled AS on FROM core.two_step_recovery r JOIN auth."user" u ON u.id = r.user_id WHERE r.id = ${due}`)[0]

    clearFault.next = true
    await expect(store.twoStepRecovery()).rejects.toThrow('app_auth unavailable (test)')
    expect(await state()).toEqual({ state: 'open', on: true })

    expect(await store.twoStepRecovery()).toMatchObject({ examined: 1, changed: 1 })
    expect(await state()).toEqual({ state: 'done', on: false })
  })
})

describe('#79: the cancel link goes to the mailer whole and the outbox keeps its shape only', () => {
  it('the started mail is masked on write', async () => {
    const { token } = store.newCancelToken()
    const person = { id: await makeUser(db), name: 'Dana', email: 'dana.cancel@recovery.example', locale: 'en' as const }
    await store.mailRecovery(person, 'two_step.recovery_started', { time: '14 Sep 2026 09:00 UTC', doneAt: '17 Sep 2026 09:00 UTC', cancelUrl: await store.cancelUrlFor('en', token) }, crypto.randomUUID())
    const [row] = await db.migrator<{ body: string }[]>`SELECT body FROM ops.outbox_message WHERE to_address = 'dana.cancel@recovery.example'`
    expect(row.body).not.toContain(token)
    expect(row.body).toMatch(/\/en\/mfa\?cancel=••••••/)
  })
})
