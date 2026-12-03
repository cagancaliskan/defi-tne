/* The Server Action wrapper: guard → zod → idempotency key → audit → ActionState.

   Every mutating action in P2 and P5 is built on `guarded()`, so these five properties are
   worth more than any one action's test:

     1. A zod failure comes back as `invalid` with FIELD errors, not as a thrown 500.
     2. A missing idempotency key is refused before any work runs (Invariant 23).
     3. A permission failure is a REFUSAL with the permission code — and it is audited.
     4. A `Refused` thrown inside the handler keeps its code, so the page can print the
        corpus rule beside it.
     5. An unexpected error is logged with a code and never turned into an empty result
        (COMMON.md §9) — the one failure mode that makes a venue silently wrong.

   The session, the audit writer and the idempotency store are mocked: this is a test of the
   WRAPPER, and a wrapper that needs Postgres to prove it refuses is a wrapper nobody runs. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import type { Role } from '@/lib/auth/roles'

const audited: { action: string; meta?: Record<string, unknown> }[] = []
const session = {
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  name: 'Dana Whitfield',
  email: 'dana@northwind.example',
  status: 'active' as const,
  locale: 'en' as const,
  organizationId: '22222222-2222-4222-8222-222222222222',
  organizationName: 'Northwind Systems Inc',
  role: 'viewer' as Role,
  orgType: 'customer' as const,
  kybTier: 'T0' as const,
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.7',
}
let signedIn = true

/* The session module is replaced WHOLE, not spread over the original: importing the
   original pulls in Better Auth and the database client, and `tests/actions/**` is
   declared pure TypeScript with no database (vitest.config.ts). The two error classes are
   re-declared here because `guarded()` narrows on `instanceof`, so the test and the code
   under test have to be looking at the same constructors. */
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

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => {
    if (!signedIn) throw new NotSignedIn()
    return session
  },
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; meta?: Record<string, unknown> }) => {
    audited.push({ action: input.action, meta: input.meta })
    return 'audit-1'
  },
}))

/* `lib/auth/access` pulls in the session, which pulls in Better Auth and the database
   client, which throws at import time without DATABASE_URL. Stubbing the CLIENT rather
   than reaching for a connection string keeps `tests/actions/**` what its config says it
   is: pure TypeScript, no database, runs on every save. */
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

const { Refused, guarded, guardedPublic } = await import('@/lib/actions/auth/guard')
const { ok } = await import('@/components/auth/action-state')

const Schema = z.object({ name: z.string().min(3, 'too short'), idempotencyKey: z.string().min(8) })

/* Every real action declares the key in its own schema, so zod catches a missing one
   first. This one deliberately does not, to exercise the guard's own belt — the check that
   catches a schema somebody wrote without it. */
const SchemaWithoutKey = z.object({ name: z.string().min(3) })

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  audited.length = 0
  signedIn = true
  session.role = 'viewer'
})

describe('the zod boundary', () => {
  it('returns field errors rather than throwing', async () => {
    const state = await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ name: 'ab', idempotencyKey: 'k'.repeat(10) }) },
      async () => ok(),
    )
    expect(state.status).toBe('invalid')
    if (state.status === 'invalid') expect(state.fields.name).toBe('too short')
  })

  it('does not audit an input that never reached the handler', async () => {
    await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ name: 'ab', idempotencyKey: 'k'.repeat(10) }) },
      async () => ok(),
    )
    expect(audited).toEqual([])
  })
})

describe('the idempotency key (Invariant 23)', () => {
  it('is required by every action schema, so zod refuses first', async () => {
    const state = await guarded({ action: 'test.action', permission: null, schema: Schema, form: form({ name: 'Dana' }) }, async () => ok())
    expect(state.status).toBe('invalid')
  })

  it('is refused by the guard itself when a schema forgot it, before any work runs', async () => {
    let ran = false
    const state = await guarded(
      { action: 'test.action', permission: null, schema: SchemaWithoutKey, form: form({ name: 'Dana' }) },
      async () => {
        ran = true
        return ok()
      },
    )
    expect(state).toEqual({ status: 'error', code: 'missing_idempotency_key', ref: undefined })
    expect(ran).toBe(false)
  })
})

describe('the guard', () => {
  it('reports a signed-out caller as an error the page can act on', async () => {
    signedIn = false
    const state = await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ name: 'Dana', idempotencyKey: 'k'.repeat(10) }) },
      async () => ok(),
    )
    expect(state).toMatchObject({ status: 'error', code: 'not_signed_in' })
  })

  it('turns a permission failure into a REFUSAL carrying the verb, and audits it', async () => {
    const state = await guarded(
      {
        action: 'test.action',
        permission: 'settings.members.write',
        schema: Schema,
        form: form({ name: 'Dana', idempotencyKey: 'k'.repeat(10) }),
      },
      async () => ok(),
    )
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'settings.members.write' })
    expect(audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'permission_denied', permission: 'settings.members.write' })
  })

  it('lets the verb through when the role holds it', async () => {
    session.role = 'owner'
    const state = await guarded(
      {
        action: 'test.action',
        permission: 'settings.members.write',
        schema: Schema,
        form: form({ name: 'Dana', idempotencyKey: 'k'.repeat(10) }),
      },
      async () => ok('done'),
    )
    expect(state).toMatchObject({ status: 'ok', code: 'done' })
  })
})

describe('refusal is not error', () => {
  it('keeps the refusal code so the page can print the corpus rule beside it', async () => {
    const state = await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ name: 'Dana', idempotencyKey: 'k'.repeat(10) }) },
      async () => {
        throw new Refused('free_mail_domain')
      },
    )
    expect(state).toMatchObject({ status: 'refused', code: 'free_mail_domain', ref: 'audit-1' })
  })

  it('audits a refusal — one we cannot prove we made is one that did not happen', async () => {
    await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ name: 'Dana', idempotencyKey: 'k'.repeat(10) }) },
      async () => {
        throw new Refused('payout_name_mismatch')
      },
    )
    expect(audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'payout_name_mismatch' })
  })

  it('never turns an unexpected error into an empty success', async () => {
    const state = await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ name: 'Dana', idempotencyKey: 'k'.repeat(10) }) },
      async () => {
        throw new Error('the database went away')
      },
    )
    expect(state).toMatchObject({ status: 'error', code: 'action_failed', ref: 'audit-1' })
  })

  it('does not leak the underlying message to the caller', async () => {
    const state = await guarded(
      { action: 'test.action', permission: null, schema: Schema, form: form({ name: 'Dana', idempotencyKey: 'k'.repeat(10) }) },
      async () => {
        throw new Error('password=hunter2 at 10.0.0.1')
      },
    )
    expect(JSON.stringify(state)).not.toContain('hunter2')
  })
})

describe('the signed-out wrapper', () => {
  it('runs without a session but still audits and still needs a key', async () => {
    signedIn = false
    const state = await guardedPublic(
      { action: 'auth.sign_up', schema: Schema, form: form({ name: 'Dana', idempotencyKey: 'k'.repeat(10) }) },
      async () => ok('waitlisted'),
    )
    expect(state).toMatchObject({ status: 'ok', code: 'waitlisted' })
    expect(audited.at(-1)).toMatchObject({ action: 'auth.sign_up', meta: { outcome: 'ok' } })
  })

  it('refuses a signed-out action with no key too', async () => {
    const state = await guardedPublic({ action: 'auth.sign_up', schema: SchemaWithoutKey, form: form({ name: 'Dana' }) }, async () => ok())
    expect(state).toMatchObject({ status: 'error', code: 'missing_idempotency_key' })
  })
})
