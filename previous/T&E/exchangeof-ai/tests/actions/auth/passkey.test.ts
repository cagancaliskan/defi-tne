/* The four passkey doors (lib/actions/auth/passkey.ts; Round 4 · Part 2, debt register #3; founder
   Q4: a passkey with user verification IS two-step on its own; added only by someone with two-step
   on, after "Confirm it's you").

   Better Auth's plugin is replaced by a recorder, so this proves the doors' own rules:
     · ADD — step-up first, then two-step on, then the limit, asked before EACH step; the options
       reach the caller with user verification required and are never kept by the idempotency
       store; a response that does not verify is `passkey_verification_failed`; an added passkey
       is audited and the person is told; an impersonated session is refused before the plugin.
     · REMOVE — only one's own (`passkey_not_found`), after step-up; told.
     · SIGN IN — metered on the address bucket like the password path; the options require user
       verification; ONE answer for every failure (no oracle), the audit row naming the passkey's
       owner; a success refunds the token, stamps "Last used", records the sign-in as `passkey`
       and lands the seat. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

const USER = '11111111-1111-4111-8111-111111111111'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown>; actorUserId?: string | null }[],
  notified: [] as { event: string; subjectUserId: string | null }[],
  persisted: [] as unknown[],
  api: [] as string[],
  twoStepOn: true,
  count: 0,
  removable: true,
  bucket: { allowed: true, remaining: 19, retryAfterMinutes: 0 },
  refunded: [] as (string | null)[],
  stamped: [] as string[],
  recorded: [] as { userId: string; method: string }[],
  verifyFails: null as null | { code: string },
  owner: null as string | null,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Dana Owner',
    email: 'dana@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind',
    role: 'owner' as string,
    orgType: 'customer',
    kybTier: 'T2',
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
    stepUpAt: null as string | null,
  },
}))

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
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown>; actorUserId?: string | null }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta, actorUserId: i.actorUserId })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: { event: string; subjectUserId: string | null }) => {
    h.notified.push({ event: n.event, subjectUserId: n.subjectUserId })
    return { queued: 1, failed: 0 }
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>, _s?: unknown, o?: { persist?: (v: T) => unknown }) => {
    const value = await fn()
    h.persisted.push(o?.persist ? o.persist(value) : value)
    return { replayed: false, value }
  },
}))
vi.mock('@/lib/queries/auth/tenant', () => ({
  memberOrgTypes: async () => ['customer'],
  membershipsOf: async () => [{ organizationId: '22222222-2222-4222-8222-222222222222', orgType: 'customer', role: 'owner' }],
}))
vi.mock('@/lib/queries/auth/rate-limit', () => ({
  takeSignInToken: async () => h.bucket,
  clearSignInTokens: async (ip: string | null) => {
    h.refunded.push(ip)
  },
}))
vi.mock('@/lib/auth/sign-in-record', () => ({
  recordSignIn: async (a: { userId: string; method: string }) => {
    h.recorded.push({ userId: a.userId, method: a.method })
  },
}))
vi.mock('@/lib/auth/mfa', () => ({ twoStepEnabled: async () => h.twoStepOn }))
vi.mock('@/lib/auth/passkey-policy', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/auth/passkey-policy')>()
  return {
    ...real,
    passkeyCount: async () => h.count,
    removeOwnPasskey: async () => h.removable,
    stampPasskeyUsed: async (credentialId: string) => {
      h.stamped.push(credentialId)
      return USER
    },
    passkeyOwner: async () => h.owner,
  }
})
vi.mock('@/lib/auth/server', () => ({
  auth: {
    api: {
      generatePasskeyRegistrationOptions: async () => {
        h.api.push('generate-register-options')
        return { challenge: 'reg-challenge', rp: { id: 'localhost', name: 'Exchange of AI' }, authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' } }
      },
      verifyPasskeyRegistration: async () => {
        h.api.push('verify-registration')
        if (h.verifyFails) throw Object.assign(new Error('nope'), { body: { code: h.verifyFails.code } })
        return { id: 'pk-1' }
      },
      generatePasskeyAuthenticationOptions: async () => {
        h.api.push('generate-authenticate-options')
        return { challenge: 'auth-challenge', userVerification: 'preferred', rpId: 'localhost' }
      },
      verifyPasskeyAuthentication: async () => {
        h.api.push('verify-authentication')
        if (h.verifyFails) throw Object.assign(new Error('nope'), { body: { code: h.verifyFails.code } })
        return { user: { id: USER }, session: { id: 'new-session' } }
      },
    },
  },
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 (Macintosh)' }) }))

const { addPasskeyAction, removePasskeyAction, passkeySignInOptionsAction, passkeySignInAction } = await import('@/lib/actions/auth/passkey')

const IDLE = { status: 'idle' } as const
let n = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  f.append('idempotencyKey', `idem-key-${String(++n).padStart(4, '0')}`)
  f.append('locale', 'en')
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const RESPONSE = JSON.stringify({ id: 'cred-abc', rawId: 'cred-abc', type: 'public-key', response: { clientDataJSON: 'x', authenticatorData: 'y', signature: 'z' } })

beforeEach(() => {
  h.audited.length = 0
  h.notified.length = 0
  h.persisted.length = 0
  h.api.length = 0
  h.refunded.length = 0
  h.stamped.length = 0
  h.recorded.length = 0
  h.twoStepOn = true
  h.count = 0
  h.removable = true
  h.verifyFails = null
  h.owner = null
  h.bucket = { allowed: true, remaining: 19, retryAfterMinutes: 0 }
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().iso()
})

describe('adding a passkey (Q4)', () => {
  it('asks "Confirm it\'s you" first: no step-up, no options, no plugin call', async () => {
    h.session.stepUpAt = null
    const state = await addPasskeyAction(IDLE, form({ step: 'options' }))
    expect(state).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.api).toEqual([])
  })

  it('needs two-step sign-in on, and room under the limit — before each step', async () => {
    h.twoStepOn = false
    expect(await addPasskeyAction(IDLE, form({ step: 'options' }))).toMatchObject({ status: 'refused', code: 'passkey_needs_two_step' })
    expect(await addPasskeyAction(IDLE, form({ step: 'verify', response: RESPONSE }))).toMatchObject({ status: 'refused', code: 'passkey_needs_two_step' })
    h.twoStepOn = true
    h.count = 10
    expect(await addPasskeyAction(IDLE, form({ step: 'options' }))).toMatchObject({ status: 'refused', code: 'passkey_limit' })
    expect(await addPasskeyAction(IDLE, form({ step: 'verify', response: RESPONSE }))).toMatchObject({ status: 'refused', code: 'passkey_limit' })
    expect(h.api).toEqual([])
  })

  it('answers the creation options with user verification required, and keeps none of them', async () => {
    const state = (await addPasskeyAction(IDLE, form({ step: 'options' }))) as { status: string; code: string; options: { challenge: string; authenticatorSelection: Record<string, string> } }
    expect(state).toMatchObject({ status: 'ok', code: 'passkey_options' })
    expect(state.options.challenge).toBe('reg-challenge')
    expect(state.options.authenticatorSelection).toEqual({ residentKey: 'required', userVerification: 'required' })
    expect(JSON.stringify(h.persisted)).not.toContain('reg-challenge')
    expect(h.persisted).toEqual([{ status: 'ok', code: 'passkey_options', ref: undefined }])
  })

  it('stores a verified passkey, audits it and tells the person', async () => {
    const state = await addPasskeyAction(IDLE, form({ step: 'verify', response: RESPONSE, name: 'Work laptop' }))
    expect(state).toMatchObject({ status: 'ok', code: 'passkey_added' })
    expect(h.api).toEqual(['verify-registration'])
    expect(h.audited.find((a) => a.meta?.outcome === 'added')).toMatchObject({ action: 'auth.passkey.add', resource: `user:${USER}`, meta: { passkey: 'pk-1' } })
    expect(h.notified).toEqual([{ event: 'two_step_changed', subjectUserId: USER }])
  })

  it('refuses an answer that is not a WebAuthn response, or that does not verify', async () => {
    expect(await addPasskeyAction(IDLE, form({ step: 'verify', response: 'not json' }))).toMatchObject({ status: 'refused', code: 'passkey_verification_failed' })
    expect(h.api).toEqual([])
    h.verifyFails = { code: 'PASSKEY_USER_NOT_VERIFIED' }
    expect(await addPasskeyAction(IDLE, form({ step: 'verify', response: RESPONSE }))).toMatchObject({ status: 'refused', code: 'passkey_verification_failed' })
    expect(h.notified).toEqual([])
  })

  it('an impersonated session adds nothing: refused before the plugin, the row naming the operator', async () => {
    h.session.impersonatedBy = '99999999-9999-4999-8999-999999999999'
    const state = await addPasskeyAction(IDLE, form({ step: 'options' }))
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.api).toEqual([])
    expect(h.audited.at(-1)?.meta).toMatchObject({ impersonatedBy: '99999999-9999-4999-8999-999999999999' })
  })
})

describe('removing a passkey', () => {
  const ID = '55555555-5555-4555-8555-555555555555'
  it('removes only one\'s own, after step-up, and tells the person', async () => {
    h.session.stepUpAt = null
    expect(await removePasskeyAction(IDLE, form({ passkeyId: ID }))).toMatchObject({ status: 'refused', code: 'step_up_required' })
    h.session.stepUpAt = new SystemClock().iso()
    h.removable = false
    expect(await removePasskeyAction(IDLE, form({ passkeyId: ID }))).toMatchObject({ status: 'refused', code: 'passkey_not_found' })
    h.removable = true
    expect(await removePasskeyAction(IDLE, form({ passkeyId: ID }))).toMatchObject({ status: 'ok', code: 'passkey_removed' })
    expect(h.notified).toEqual([{ event: 'two_step_changed', subjectUserId: USER }])
  })
})

describe('signing in with a passkey', () => {
  it('the options are metered on the address and require user verification; none is kept', async () => {
    const state = (await passkeySignInOptionsAction(IDLE, form({}))) as { status: string; options: { userVerification: string; challenge: string } }
    expect(state).toMatchObject({ status: 'ok', code: 'passkey_options' })
    expect(state.options.userVerification).toBe('required')
    expect(JSON.stringify(h.persisted)).not.toContain('auth-challenge')

    h.api.length = 0
    h.bucket = { allowed: false, remaining: 0, retryAfterMinutes: 12 }
    expect(await passkeySignInOptionsAction(IDLE, form({}))).toMatchObject({ status: 'error', code: 'sign_in_locked' })
    expect(await passkeySignInAction(IDLE, form({ response: RESPONSE }))).toMatchObject({ status: 'error', code: 'sign_in_locked' })
    expect(h.api).toEqual([])
  })

  it('one answer for every failure; the row names the passkey\'s owner, the screen nobody', async () => {
    h.owner = USER
    h.verifyFails = { code: 'PASSKEY_USER_NOT_VERIFIED' }
    const failed = await passkeySignInAction(IDLE, form({ response: RESPONSE }))
    expect(failed).toEqual({ status: 'error', code: 'passkey_failed', ref: undefined })
    expect(h.audited.find((a) => a.meta?.outcome === 'failed')?.meta).toMatchObject({ reason: 'PASSKEY_USER_NOT_VERIFIED', target_user_id: USER })
    h.verifyFails = { code: 'account_suspended' }
    expect(await passkeySignInAction(IDLE, form({ response: RESPONSE }))).toEqual(failed)
    expect(await passkeySignInAction(IDLE, form({ response: '{"id":1}' }))).toEqual(failed)
    expect(h.recorded).toEqual([])
    expect(h.refunded).toEqual([])
  })

  it('a verified passkey signs in: token refunded, "Last used" stamped, recorded as a passkey sign-in, the seat landed', async () => {
    const state = await passkeySignInAction(IDLE, form({ response: RESPONSE }))
    expect(state).toMatchObject({ status: 'ok', code: 'signed_in' })
    expect((state as { to?: string }).to).toBeTruthy()
    expect(h.refunded).toHaveLength(1)
    expect(h.stamped).toEqual(['cred-abc'])
    expect(h.recorded).toEqual([{ userId: USER, method: 'passkey' }])
  })
})
