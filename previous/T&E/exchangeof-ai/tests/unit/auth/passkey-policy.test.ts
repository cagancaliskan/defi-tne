/* Round 4 · Part 2 — the pure rules of L-AUTH's lane (debt register #3, #31, #51).

   · #3 passkeys (founder Q4): added only with two-step on and under the limit; user verification
     required at both ends (the options the browser receives and the verification the plugin
     returns); the relying party pinned to the app's own host; a response the browser posts is
     read as JSON or not at all; every `/passkey/*` endpoint the plugin registers is closed over
     HTTP, by name and by prefix.
   · #51: `/organization/set-active` is closed over HTTP, and an impersonated session reaches only
     get-session and sign-out.
   · #31: the support-view marker is signed, refuses a forged or reshaped value, and says whether
     the impersonation ran its hour.

   lib/auth/server is the real module: the database URLs below are never dialled (postgres.js
   opens a connection on the first query, and nothing here queries). */
import { describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const nowhere = 'postgres://nobody:nothing@127.0.0.1:1/none'
  process.env.DATABASE_URL ??= nowhere
  process.env.DATABASE_AUTH_URL ??= nowhere
  process.env.DATABASE_MIGRATOR_URL ??= nowhere
})

const policy = await import('@/lib/auth/passkey-policy')
const server = await import('@/lib/auth/server')

describe('#3 — who adds a passkey (Q4)', () => {
  it('needs two-step sign-in on, and room under the limit', () => {
    expect(policy.passkeyAddRefusal({ twoStepOn: false, count: 0 })).toBe('passkey_needs_two_step')
    expect(policy.passkeyAddRefusal({ twoStepOn: false, count: policy.PASSKEY_LIMIT })).toBe('passkey_needs_two_step')
    expect(policy.passkeyAddRefusal({ twoStepOn: true, count: 0 })).toBeNull()
    expect(policy.passkeyAddRefusal({ twoStepOn: true, count: policy.PASSKEY_LIMIT - 1 })).toBeNull()
    expect(policy.passkeyAddRefusal({ twoStepOn: true, count: policy.PASSKEY_LIMIT })).toBe('passkey_limit')
  })
})

describe('#3 — a passkey counts only with user verification', () => {
  it('registration asks for a discoverable credential with verification required', () => {
    expect(policy.PASSKEY_AUTHENTICATOR_SELECTION).toEqual({ residentKey: 'required', userVerification: 'required' })
    const loosened = policy.requireVerificationInRegistration({ challenge: 'c', authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred', authenticatorAttachment: 'platform' } })
    expect(loosened.authenticatorSelection).toEqual({ residentKey: 'required', userVerification: 'required', authenticatorAttachment: 'platform' })
  })

  it('the sign-in options the browser receives require verification; the challenge is untouched', () => {
    const out = policy.requireVerificationIn({ challenge: 'abc', userVerification: 'preferred', rpId: 'localhost' })
    expect(out).toEqual({ challenge: 'abc', userVerification: 'required', rpId: 'localhost' })
  })

  it('a verification without userVerified is refused before any row or session', () => {
    expect(policy.userVerified({ registrationInfo: { userVerified: true } })).toBe(true)
    expect(policy.userVerified({ authenticationInfo: { userVerified: true } })).toBe(true)
    expect(policy.userVerified({ registrationInfo: { userVerified: false } })).toBe(false)
    expect(policy.userVerified({})).toBe(false)
    expect(() => policy.assertUserVerified({ authenticationInfo: { userVerified: false } })).toThrow(/passkey_user_not_verified/)
    expect(() => policy.assertUserVerified({ authenticationInfo: { userVerified: true } })).not.toThrow()
    expect(() => policy.refuseSessionlessRegistration()).toThrow(/passkey_session_required/)
  })
})

describe('#3 — the relying party is the app, not the request', () => {
  it('reads PASSKEY_RP_ID / PASSKEY_ORIGIN, else the app URL', () => {
    expect(policy.passkeyRpId({}, 'https://app.exchangeof.ai/en')).toBe('app.exchangeof.ai')
    expect(policy.passkeyOrigin({}, 'https://app.exchangeof.ai/en')).toBe('https://app.exchangeof.ai')
    expect(policy.passkeyRpId({ PASSKEY_RP_ID: 'exchangeof.ai' }, 'https://app.exchangeof.ai')).toBe('exchangeof.ai')
    expect(policy.passkeyOrigin({ PASSKEY_ORIGIN: 'https://app.exchangeof.ai/' }, 'http://localhost:3000')).toBe('https://app.exchangeof.ai')
    expect(policy.passkeyRpId({ BETTER_AUTH_URL: 'http://127.0.0.1:3100' })).toBe('127.0.0.1')
    expect(policy.passkeyOrigin({ BETTER_AUTH_URL: 'http://127.0.0.1:3100' })).toBe('http://127.0.0.1:3100')
    expect(policy.passkeyRpId({}, 'not a url')).toBe('localhost')
  })
})

describe('#3 — what the browser posts', () => {
  it('is JSON with an id and a response, bounded in size, or nothing', () => {
    expect(policy.parsePasskeyResponse(JSON.stringify({ id: 'abc', response: { clientDataJSON: 'x' } }))).toEqual({ id: 'abc', response: { clientDataJSON: 'x' } })
    for (const bad of ['', 'not json', '[]', 'null', JSON.stringify({ id: '', response: {} }), JSON.stringify({ id: 'a' }), JSON.stringify({ id: 'a', response: null })]) {
      expect(policy.parsePasskeyResponse(bad), bad).toBeNull()
    }
    expect(policy.parsePasskeyResponse(JSON.stringify({ id: 'a', response: { pad: 'x'.repeat(policy.PASSKEY_RESPONSE_MAX) } }))).toBeNull()
  })
})

describe('#3 — every passkey endpoint is closed over HTTP', () => {
  it('reads the list from the plugin, all seven of them, and closes the prefix too', () => {
    expect([...server.PASSKEY_HTTP_CLOSED].sort()).toEqual(
      [
        '/passkey/delete-passkey',
        '/passkey/generate-authenticate-options',
        '/passkey/generate-register-options',
        '/passkey/list-user-passkeys',
        '/passkey/update-passkey',
        '/passkey/verify-authentication',
        '/passkey/verify-registration',
      ].sort(),
    )
    for (const p of server.PASSKEY_HTTP_CLOSED) {
      expect(server.HTTP_CLOSED_PATHS, p).toContain(p)
      expect(server.closedOverHttp(p, false), p).toBe(true)
    }
    expect(server.closedOverHttp('/passkey/anything-a-future-release-adds', false)).toBe(true)
    expect(server.closedOverHttp('/PASSKEY/VERIFY-AUTHENTICATION', false)).toBe(true)
  })
})

describe('#51 — set-active is closed over HTTP', () => {
  it('is in the closed organisation writes, and an impersonated session reaches only get-session and sign-out', () => {
    expect(server.ORGANIZATION_HTTP_CLOSED).toContain('/organization/set-active')
    expect(server.closedOverHttp('/organization/set-active', false)).toBe(true)
    expect([...server.IMPERSONATION_HTTP_ALLOWED].sort()).toEqual(['/get-session', '/sign-out'])
    for (const p of server.IMPERSONATION_HTTP_ALLOWED) expect(server.closedOverHttp(p, false), p).toBe(false)
  })
})

describe('#31 — the support view marker', () => {
  const operator = '00000000-0000-4000-8000-00000000000a'
  const target = '00000000-0000-4000-8000-00000000000b'
  const marker = { operatorUserId: operator, targetUserId: target, startedAtMs: 1_790_000_000_000 }

  it('is our own cookie, and lib/auth/session.ts tests for its literal name', () => {
    expect(server.SUPPORT_VIEW_COOKIE).toBe('te_support_view')
  })

  it('round-trips signed, and a forged, reshaped or foreign value is nothing', () => {
    const value = server.signSupportView(marker)
    expect(value.startsWith(`${operator}.${target}.${marker.startedAtMs}.`)).toBe(true)
    expect(server.readSupportView(value)).toEqual(marker)
    const [o, t, at, mac] = value.split('.')
    expect(server.readSupportView(`${t}.${o}.${at}.${mac}`), 'swapped people').toBeNull()
    expect(server.readSupportView(`${o}.${t}.${Number(at) + 1}.${mac}`), 'moved start').toBeNull()
    // The altered character must differ from the real one, or one mac in sixty-four is 'altered' to itself.
    const flipped = mac.slice(-1) === 'A' ? 'B' : 'A'
    expect(server.readSupportView(`${o}.${t}.${at}.${mac.slice(0, -1)}${flipped}`), 'altered mac').toBeNull()
    for (const bad of [null, undefined, '', 'x', `${o}.${t}.${at}`, `not-a-uuid.${t}.${at}.${mac}`, `${value}.extra`]) {
      expect(server.readSupportView(bad), String(bad)).toBeNull()
    }
  })

  it('says whether the impersonation ran its hour', () => {
    const hour = server.IMPERSONATION_SECONDS * 1000
    expect(server.supportViewEnding(marker, marker.startedAtMs + hour - 1)).toBe('session_gone')
    expect(server.supportViewEnding(marker, marker.startedAtMs + hour)).toBe('expired')
  })

  it('is httpOnly, Lax, and outlives the hour by the grace so the ending can be said', () => {
    const o = server.supportViewCookieOptions()
    expect(o).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' })
    expect(o.maxAge).toBe(server.IMPERSONATION_SECONDS + server.SUPPORT_VIEW_GRACE_SECONDS)
  })
})
