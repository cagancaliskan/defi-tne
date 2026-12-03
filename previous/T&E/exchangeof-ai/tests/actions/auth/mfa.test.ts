/* Two-step sign-in and the step-up, end to end through the real Better Auth (SECURITY-R1 SEC-011).

   On a clone of the migrated template (0103's auth.two_factor, the stamps), with the application's
   own Server Actions and the library's own HTTP handler:
     · enrol: the password answers the QR payload, the key and ten recovery codes ONCE — the
       idempotency store keeps none of them — and the first code turns it on;
     · sign-in: the password alone answers `mfa_required`; a wrong code is refused, the right one
       mints the session; a recovery code works once;
     · off: refused for a role that requires it, allowed for one that does not;
     · every `/two-factor/*` endpoint answers 404 over HTTP, and so do the other doors SEC-L1
       closed (sign-up, the reset redirector, the slug reads, set-active by slug);
     · the step-up: a wrong password is refused and counted; with two-step on, the code is
       required; success stamps `auth.session.step_up_at`; the fifth wrong attempt mails the
       person and the sixth is locked;
     · the hold: with the `mfa` flag on, a required seat without two-step sign-in is held at
       enrolment — no verb, no area — and the flag off lifts it. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../../helpers/db'
import { addMember, makeTenant } from '../../helpers/factories'
import { form, harness, pointAtClone, totpFromUri, wrongCode } from './ba-harness'

const h = vi.hoisted(() => ({ cookie: '' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(h.cookie ? { cookie: h.cookie, 'x-forwarded-for': '203.0.113.7', 'user-agent': 'Mozilla/5.0 (Macintosh) Chrome/128.0 Safari/537.36' } : { 'x-forwarded-for': '203.0.113.7' }),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))

const db = testDatabase('sec_l1_mfa')
const IDLE = { status: 'idle' } as const
const PW = { owner: 'owner-password-mfa-0001', viewer: 'viewer-password-mfa-001', officer: 'officer-password-mfa-01', lock: 'lock-password-mfa-00001' }

type Mods = {
  server: typeof import('@/lib/auth/server')
  mfa: typeof import('@/lib/actions/auth/mfa')
  stepUp: typeof import('@/lib/actions/auth/step-up')
  signIn: typeof import('@/lib/actions/auth/sign-in')
  session: typeof import('@/lib/auth/session')
  access: typeof import('@/lib/auth/access')
  client: typeof import('@/lib/db/client')
}
let m: Mods
let H: ReturnType<typeof harness>
let customer: string
let owner: string
let viewer: string
let officer: string
let totpUri = ''
let recoveryCodes: readonly string[] = []

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    server: await import('@/lib/auth/server'),
    mfa: await import('@/lib/actions/auth/mfa'),
    stepUp: await import('@/lib/actions/auth/step-up'),
    signIn: await import('@/lib/actions/auth/sign-in'),
    session: await import('@/lib/auth/session'),
    access: await import('@/lib/auth/access'),
    client: await import('@/lib/db/client'),
  }
  H = harness(db, m.server, 'mfa.example')
  customer = (await makeTenant(db, { name: 'Two Step Holdings', kybTier: 'T2' })).id
  owner = await H.person('Owner', customer, 'owner', PW.owner)
  viewer = await H.person('Viewer', customer, 'viewer', PW.viewer)
  officer = await H.person('Signing Officer', customer, 'signing_officer', PW.officer)
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('turning two-step sign-in on (startEnrolAction → confirmEnrolAction)', () => {
  it('answers the QR payload, the key and ten recovery codes once, and keeps none of them', async () => {
    h.cookie = (await H.signIn(owner, PW.owner)).cookie
    const key = 'mfa-enrol-owner-0001'
    const first = await m.mfa.startEnrolAction(IDLE, form({ password: PW.owner, idempotencyKey: key }))
    expect(first).toMatchObject({ status: 'ok', code: 'mfa_enrol_started' })
    const secrets = first as unknown as { totpUri: string; manualKey: string; recoveryCodes: string[] }
    expect(secrets.totpUri).toMatch(/^otpauth:\/\/totp\//)
    expect(secrets.manualKey).toMatch(/^[A-Z2-7]{4}( [A-Z2-7]{1,4})+$/)
    expect(secrets.recoveryCodes).toHaveLength(10)
    totpUri = secrets.totpUri
    recoveryCodes = secrets.recoveryCodes

    // A double submit answers the outcome, never the secrets again.
    const replay = await m.mfa.startEnrolAction(IDLE, form({ password: PW.owner, idempotencyKey: key }))
    expect(replay).toEqual({ status: 'ok', code: 'mfa_enrol_started', ref: (first as { ref?: string }).ref })
    const stored = await db.migrator<{ response: string }[]>`SELECT response::text AS response FROM ops.idempotency_key WHERE action = 'auth.mfa.enrol_start'`
    expect(stored.length).toBeGreaterThan(0)
    for (const row of stored) {
      expect(row.response).not.toMatch(/otpauth/)
      for (const c of recoveryCodes) expect(row.response).not.toContain(c)
    }
    // Not on yet: the first code turns it on.
    const [u] = await db.migrator<{ on: boolean }[]>`SELECT two_factor_enabled AS on FROM auth."user" WHERE id = ${owner}`
    expect(u.on).toBe(false)
  })

  it('refuses a wrong first code, and the right one turns it on and tells the person', async () => {
    expect(await m.mfa.confirmEnrolAction(IDLE, form({ code: wrongCode(totpUri) }))).toMatchObject({ status: 'refused', code: 'mfa_code_invalid' })
    expect(await m.mfa.confirmEnrolAction(IDLE, form({ code: totpFromUri(totpUri) }))).toMatchObject({ status: 'ok', code: 'mfa_enabled' })
    const [u] = await db.migrator<{ on: boolean }[]>`SELECT two_factor_enabled AS on FROM auth."user" WHERE id = ${owner}`
    expect(u.on).toBe(true)
    const [tf] = await db.migrator<{ secret: string; backup_codes: string; verified: boolean }[]>`SELECT secret, backup_codes, verified FROM auth.two_factor WHERE user_id = ${owner}`
    expect(tf.verified).toBe(true)
    // Ciphertext at rest: neither the base32 key nor any code is stored as itself.
    const b32 = /[?&]secret=([A-Z2-7]+)/i.exec(totpUri)?.[1] ?? 'x'
    expect(tf.secret).not.toContain(b32)
    for (const c of recoveryCodes) expect(tf.backup_codes).not.toContain(c)
    const mails = await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'security.two_step_changed'`
    expect(mails.length).toBeGreaterThanOrEqual(1)
    const rows = await db.migrator<{ action: string }[]>`SELECT action FROM ops.audit_event WHERE action IN ('auth.mfa.enrol_start', 'auth.mfa.enable') AND actor_user_id = ${owner}`
    expect(rows.map((r) => r.action)).toEqual(expect.arrayContaining(['auth.mfa.enrol_start', 'auth.mfa.enable']))
  })
})

describe('signing in with two-step sign-in on', () => {
  it('the password alone answers mfa_required and sends the person to the code step', async () => {
    h.cookie = ''
    const state = await m.signIn.signInAction(IDLE, form({ email: await H.emailOf(owner), password: PW.owner }))
    expect(state).toMatchObject({ status: 'ok', code: 'mfa_required', to: '/mfa' })
  })

  it('refuses a wrong code; the right code mints the session', async () => {
    h.cookie = await H.challenge(owner, PW.owner)
    const before = (await db.migrator`SELECT 1 FROM auth.session WHERE user_id = ${owner}`).length
    expect(await m.mfa.verifySignInCodeAction(IDLE, form({ code: wrongCode(totpUri) }))).toMatchObject({ status: 'refused', code: 'mfa_code_invalid' })
    const ok = await m.mfa.verifySignInCodeAction(IDLE, form({ code: totpFromUri(totpUri) }))
    expect(ok).toMatchObject({ status: 'ok', code: 'signed_in' })
    expect((await db.migrator`SELECT 1 FROM auth.session WHERE user_id = ${owner}`).length).toBe(before + 1)
  })

  it('a recovery code works once', async () => {
    h.cookie = await H.challenge(owner, PW.owner)
    expect(await m.mfa.useRecoveryCodeAction(IDLE, form({ code: recoveryCodes[0] }))).toMatchObject({ status: 'ok', code: 'signed_in' })
    h.cookie = await H.challenge(owner, PW.owner)
    expect(await m.mfa.useRecoveryCodeAction(IDLE, form({ code: recoveryCodes[0] }))).toMatchObject({ status: 'refused', code: 'mfa_code_invalid' })
  })

  it('without a challenge the code step says so', async () => {
    h.cookie = ''
    expect(await m.mfa.verifySignInCodeAction(IDLE, form({ code: totpFromUri(totpUri) }))).toMatchObject({ status: 'refused', code: 'mfa_challenge_expired' })
  })
})

describe('turning it off', () => {
  it('is refused for a role that requires it', async () => {
    h.cookie = await H.finishWithCode(await H.challenge(owner, PW.owner), totpFromUri(totpUri))
    expect(await m.mfa.disableTwoFactorAction(IDLE, form({ password: PW.owner, code: totpFromUri(totpUri) }))).toMatchObject({ status: 'refused', code: 'mfa_required_for_role' })
    const [u] = await db.migrator<{ on: boolean }[]>`SELECT two_factor_enabled AS on FROM auth."user" WHERE id = ${owner}`
    expect(u.on).toBe(true)
  })

  it('is allowed for an optional role, with the password and a code', async () => {
    h.cookie = (await H.signIn(viewer, PW.viewer)).cookie
    const started = (await m.mfa.startEnrolAction(IDLE, form({ password: PW.viewer }))) as unknown as { totpUri: string }
    expect(await m.mfa.confirmEnrolAction(IDLE, form({ code: totpFromUri(started.totpUri) }))).toMatchObject({ status: 'ok', code: 'mfa_enabled' })
    h.cookie = await H.finishWithCode(await H.challenge(viewer, PW.viewer), totpFromUri(started.totpUri))
    expect(await m.mfa.disableTwoFactorAction(IDLE, form({ password: PW.viewer, code: wrongCode(started.totpUri) }))).toMatchObject({ status: 'refused', code: 'mfa_code_invalid' })
    expect(await m.mfa.disableTwoFactorAction(IDLE, form({ password: PW.viewer, code: totpFromUri(started.totpUri) }))).toMatchObject({ status: 'ok', code: 'mfa_disabled' })
    const [u] = await db.migrator<{ on: boolean }[]>`SELECT two_factor_enabled AS on FROM auth."user" WHERE id = ${viewer}`
    expect(u.on).toBe(false)
    expect(await db.migrator`SELECT 1 FROM auth.two_factor WHERE user_id = ${viewer}`).toHaveLength(0)
  })
})

describe('the doors SEC-L1 closed over HTTP', () => {
  it('answers 404 at every /two-factor/* endpoint the plugin registers, and it registers them', async () => {
    expect(m.server.TWO_FACTOR_HTTP_CLOSED).toEqual(expect.arrayContaining(['/two-factor/enable', '/two-factor/disable', '/two-factor/verify-totp', '/two-factor/verify-backup-code', '/two-factor/generate-backup-codes', '/two-factor/get-totp-uri']))
    const cookie = (await H.signIn(officer, PW.officer)).cookie
    const served: string[] = []
    for (const p of m.server.TWO_FACTOR_HTTP_CLOSED) {
      const r = await H.http(`/api/auth${p}`, { cookie, body: { password: PW.officer, code: '000000' } })
      if (r.status !== 404) served.push(`${p} → ${r.status}`)
    }
    expect(served).toEqual([])
    expect(await db.migrator`SELECT 1 FROM auth.two_factor WHERE user_id = ${officer}`).toHaveLength(0)
  })

  it('answers 404 to sign-up, the reset redirector and request, the slug reads, and set-active by slug', async () => {
    const cookie = (await H.signIn(officer, PW.officer)).cookie
    const probes: [string, string, unknown][] = [
      ['POST', '/api/auth/sign-up/email', { email: 'minted@mfa.example', password: 'x'.repeat(16), name: 'Minted' }],
      ['POST', '/api/auth/request-password-reset', { email: await H.emailOf(owner) }],
      ['POST', '/api/auth/reset-password', { token: 'abc', newPassword: 'y'.repeat(16) }],
      ['GET', '/api/auth/reset-password/abc?callbackURL=/', undefined],
      ['GET', '/api/auth/organization/check-slug?slug=x', undefined],
      ['POST', '/api/auth/organization/check-slug', { slug: 'x' }],
      ['GET', '/api/auth/organization/get-full-organization', undefined],
      ['POST', '/api/auth/organization/set-active', { organizationSlug: 'x' }],
    ]
    const served: string[] = []
    for (const [method, path, body] of probes) {
      const r = await H.http(path, { method, cookie, body })
      if (r.status !== 404) served.push(`${method} ${path} → ${r.status}`)
    }
    expect(served).toEqual([])
    expect(await db.migrator`SELECT 1 FROM auth."user" WHERE email = 'minted@mfa.example'`).toHaveLength(0)
    // #51 (Round 4 · Part 2): set-active is closed over HTTP by id too — the switcher posts its Server Action.
    expect((await H.http('/api/auth/organization/set-active', { cookie, body: { organizationId: customer } })).status).toBe(404)
  })

  it('keeps /sign-in/email open outside production and closes it in production', () => {
    expect(m.server.closedOverHttp('/sign-in/email', false)).toBe(false)
    expect(m.server.closedOverHttp('/sign-in/email', true)).toBe(true)
    expect(m.server.httpClosedPaths(true)).toContain('/sign-in/email')
    expect(m.server.httpClosedPaths(false)).not.toContain('/sign-in/email')
  })
})

describe('the step-up (stepUpAction)', () => {
  it('refuses a wrong password; with two-step on it needs the code; success stamps the session', async () => {
    h.cookie = await H.finishWithCode(await H.challenge(owner, PW.owner), totpFromUri(totpUri))
    expect(await m.stepUp.stepUpAction(IDLE, form({ password: 'not-the-password' }))).toMatchObject({ status: 'refused', code: 'step_up_failed' })
    expect(await m.stepUp.stepUpAction(IDLE, form({ password: PW.owner }))).toMatchObject({ status: 'refused', code: 'mfa_code_invalid' })
    expect((await H.sessionRowOf(h.cookie))?.step_up_at).toBeNull()
    const ok = await m.stepUp.stepUpAction(IDLE, form({ password: PW.owner, code: totpFromUri(totpUri), next: '/en/settings/members' }))
    expect(ok).toMatchObject({ status: 'ok', code: 'stepped_up', to: '/settings/members' })
    expect((await H.sessionRowOf(h.cookie))?.step_up_at).not.toBeNull()
    const s = await m.session.getSession()
    expect(s?.stepUpAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('drops a `next` that is not a same-origin locale path', async () => {
    const ok = await m.stepUp.stepUpAction(IDLE, form({ password: PW.owner, code: totpFromUri(totpUri), next: '//evil.example/en' }))
    expect(ok).toMatchObject({ status: 'ok', code: 'stepped_up' })
    expect((ok as { to?: string }).to).toBeUndefined()
  })

  it('five wrong in fifteen minutes: the fifth mails the person, the sixth is locked', async () => {
    const locked = await H.person('Lock Test', customer, 'viewer', PW.lock)
    h.cookie = (await H.signIn(locked, PW.lock)).cookie
    const codes: string[] = []
    for (let i = 0; i < 6; i += 1) {
      const state = await m.stepUp.stepUpAction(IDLE, form({ password: `wrong-${i}` }))
      codes.push(state.status === 'refused' ? state.code : state.status)
    }
    expect(codes).toEqual(['step_up_failed', 'step_up_failed', 'step_up_failed', 'step_up_failed', 'step_up_failed', 'step_up_locked'])
    // Even the right password is refused while locked.
    expect(await m.stepUp.stepUpAction(IDLE, form({ password: PW.lock }))).toMatchObject({ status: 'refused', code: 'step_up_locked' })
    const email = await H.emailOf(locked)
    expect(await db.migrator`SELECT 1 FROM ops.outbox_message WHERE template = 'security.password_attempts' AND to_address = ${email}`).toHaveLength(1)
  })
})

describe('the enrolment hold (the `mfa` flag outside production)', () => {
  it('holds a required seat without two-step sign-in: no verb, no area; the flag off lifts it', async () => {
    await db.migrator`INSERT INTO ops.feature_flag (key, enabled, note, updated_at) VALUES ('mfa', true, 'test', now())
                      ON CONFLICT (key) DO UPDATE SET enabled = true`
    try {
      h.cookie = (await H.signIn(officer, PW.officer)).cookie
      const held = await m.session.getSession()
      expect(held?.hold).toBe('mfa_enrolment')
      expect(m.access.can(held!, 'register.read')).toBe(false)
      expect(m.access.mayEnterArea(held!, 'register')).toBe(false)
      expect(m.access.holdRefusal(held!)).toBe('mfa_required')
      // The optional seat is not held; the owner with two-step on is not held.
      h.cookie = (await H.signIn(viewer, PW.viewer)).cookie
      expect((await m.session.getSession())?.hold ?? null).toBeNull()
      // Enrolment itself still works under the hold.
      h.cookie = (await H.signIn(officer, PW.officer)).cookie
      expect(await m.mfa.startEnrolAction(IDLE, form({ password: PW.officer }))).toMatchObject({ status: 'ok', code: 'mfa_enrol_started' })
    } finally {
      await db.migrator`UPDATE ops.feature_flag SET enabled = false WHERE key = 'mfa'`
    }
    h.cookie = (await H.signIn(officer, PW.officer)).cookie
    expect((await m.session.getSession())?.hold ?? null).toBeNull()
  })
})

describe('an owner or admin resets a member\'s two-step sign-in (resetMemberTwoStepAction) — fix round, verifier 1 #3', () => {
  it('refuses a person who also sits in another organisation — two-step is the person\'s, not the seat\'s — and resets one who does not', async () => {
    const minor = (await makeTenant(db, { name: 'Minor Holdings', kybTier: 'T1' })).id
    const minorAdmin = await H.person('Minor Admin', minor, 'admin', 'minor-admin-password-01')
    // The owner of Two Step Holdings (two-step on since the enrolment above) also holds a viewer
    // seat in the minor organisation.
    await addMember(db, minor, owner, 'viewer')
    const twoStepOf = async (id: string) =>
      (await db.migrator<{ on: boolean }[]>`SELECT coalesce(two_factor_enabled, false) AS on FROM auth."user" WHERE id = ${id}`)[0].on
    expect(await twoStepOf(owner)).toBe(true)

    h.cookie = (await H.signIn(minorAdmin, 'minor-admin-password-01')).cookie
    const row = await H.sessionRowOf(h.cookie)
    await db.migrator`UPDATE auth.session SET step_up_at = now() WHERE id = ${row!.id}`
    const refused = await m.mfa.resetMemberTwoStepAction(IDLE, form({ memberUserId: owner }))
    expect(refused).toMatchObject({ status: 'refused', code: 'mfa_reset_elsewhere' })
    expect(await twoStepOf(owner), 'the owner seat elsewhere keeps its second factor').toBe(true)
    expect(await db.migrator`SELECT 1 FROM auth.two_factor WHERE user_id = ${owner}`).toHaveLength(1)
    const rows = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'auth.mfa.reset' AND resource_type = 'user' AND resource_id = ${owner}`
    expect(rows.some((r) => r.detail.reason === 'mfa_reset_elsewhere')).toBe(true)
    expect(JSON.stringify(rows), 'the refusal never names the other organisation').not.toContain(customer)

    // A person whose every seat is in the minor organisation is the admin's to reset.
    const loner = await H.person('Loner', minor, 'viewer', 'loner-password-mfa-0001')
    await db.migrator`UPDATE auth."user" SET two_factor_enabled = true WHERE id = ${loner}`
    expect(await m.mfa.resetMemberTwoStepAction(IDLE, form({ memberUserId: loner }))).toMatchObject({ status: 'ok', code: 'mfa_reset' })
    expect(await twoStepOf(loner)).toBe(false)
  })
})
