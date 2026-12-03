/* Passkeys on the real Better Auth and the real auth.passkey (0111) — Round 4 · Part 2, debt
   register #3; founder Q4.

   A SOFTWARE AUTHENTICATOR (ES256, attestation 'none') stands in for the device, so the whole
   ceremony runs against `@better-auth/passkey` 1.7.4 through the Drizzle mirror (no field mapping —
   the C0a contract) on a clone of the migrated template:
     · registration with user verification stores one auth.passkey row — the COSE public key in
       `credential_public_cose`, the credential id, the counter, the device type, the name;
       without user verification nothing is stored (the afterVerification hook, Q4);
     · a sign-in with user verification mints a session for the passkey's person and moves the
       counter; without it, nothing; a suspended person gets no session (SEC-001's hook);
     · 0111: app_auth alone reads or writes the table; a credential is one passkey (UNIQUE); a
       passkey goes with its person (ON DELETE CASCADE);
     · every `/passkey/*` endpoint answers 404 over HTTP, signed in or not, and so does
       `/organization/set-active` (debt register #51). */
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeTenant } from '../helpers/factories'
import { harness, jar, pointAtClone } from '../actions/auth/ba-harness'

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))

const db = testDatabase('passkey_0111')
const PW = { owner: 'owner-password-passkey-01', other: 'other-password-passkey-01' }

/* ── a software authenticator ─────────────────────────────────────────────────────────── */

function head(major: number, n: number): Buffer {
  if (n < 24) return Buffer.from([(major << 5) | n])
  if (n < 0x100) return Buffer.from([(major << 5) | 24, n])
  if (n < 0x10000) {
    const b = Buffer.alloc(3)
    b[0] = (major << 5) | 25
    b.writeUInt16BE(n, 1)
    return b
  }
  const b = Buffer.alloc(5)
  b[0] = (major << 5) | 26
  b.writeUInt32BE(n, 1)
  return b
}
function cbor(v: unknown): Buffer {
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v])
  if (typeof v === 'string') {
    const b = Buffer.from(v, 'utf8')
    return Buffer.concat([head(3, b.length), b])
  }
  if (typeof v === 'number') return v >= 0 ? head(0, v) : head(1, -1 - v)
  if (v instanceof Map) {
    const parts = [head(5, v.size)]
    for (const [k, val] of v) parts.push(cbor(k), cbor(val))
    return Buffer.concat(parts)
  }
  throw new Error(`cbor: ${typeof v}`)
}
const b64u = (b: Buffer) => b.toString('base64url')
const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest()

/** UP 0x01 · UV 0x04 · AT 0x40 */
const FLAG = { UP: 0x01, UV: 0x04, AT: 0x40 }

class SoftKey {
  readonly credId = randomBytes(32)
  private readonly pair = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  private count = 0
  constructor(private readonly rpId: string, private readonly origin: string) {}

  get id(): string {
    return b64u(this.credId)
  }

  private cose(): Buffer {
    const jwk = (this.pair.publicKey as KeyObject).export({ format: 'jwk' }) as { x: string; y: string }
    return cbor(new Map<number, unknown>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x, 'base64url')], [-3, Buffer.from(jwk.y, 'base64url')]]))
  }

  private clientData(type: 'webauthn.create' | 'webauthn.get', challenge: string): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin: this.origin, crossOrigin: false }))
  }

  /** RegistrationResponseJSON for these creation options. */
  register(options: { challenge: string }, uv = true): Record<string, unknown> {
    const counter = Buffer.alloc(4)
    const credLen = Buffer.alloc(2)
    credLen.writeUInt16BE(this.credId.length)
    const flags = FLAG.UP | FLAG.AT | (uv ? FLAG.UV : 0)
    const authData = Buffer.concat([sha256(this.rpId), Buffer.from([flags]), counter, Buffer.alloc(16), credLen, this.credId, this.cose()])
    const attestationObject = cbor(new Map<string, unknown>([['fmt', 'none'], ['attStmt', new Map()], ['authData', authData]]))
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      clientExtensionResults: {},
      response: { clientDataJSON: b64u(this.clientData('webauthn.create', options.challenge)), attestationObject: b64u(attestationObject), transports: ['internal'] },
    }
  }

  /** AuthenticationResponseJSON for these request options. */
  assert(options: { challenge: string }, uv = true): Record<string, unknown> {
    this.count += 1
    const counter = Buffer.alloc(4)
    counter.writeUInt32BE(this.count)
    const authData = Buffer.concat([sha256(this.rpId), Buffer.from([FLAG.UP | (uv ? FLAG.UV : 0)]), counter])
    const clientDataJSON = this.clientData('webauthn.get', options.challenge)
    const signature = sign('sha256', Buffer.concat([authData, sha256(clientDataJSON)]), this.pair.privateKey)
    return {
      id: this.id,
      rawId: this.id,
      type: 'public-key',
      clientExtensionResults: {},
      response: { clientDataJSON: b64u(clientDataJSON), authenticatorData: b64u(authData), signature: b64u(signature) },
    }
  }
}

/* ── the world ────────────────────────────────────────────────────────────────────────── */

type Server = typeof import('@/lib/auth/server')
let server: Server
let H: ReturnType<typeof harness>
let owner = ''
let other = ''
let ownerCookie = ''
let api: Record<string, (ctx: Record<string, unknown>) => Promise<unknown>>
let rpId = 'localhost'

type WithHeaders<T> = { headers: Headers; response: T }
async function call<T>(name: string, ctx: Record<string, unknown>): Promise<WithHeaders<T>> {
  return (await api[name]({ ...ctx, returnHeaders: true })) as WithHeaders<T>
}
async function refused(p: Promise<unknown>): Promise<number | string> {
  return p.then(
    () => 'resolved',
    (e: { statusCode?: number; status?: string }) => e.statusCode ?? e.status ?? 'thrown',
  )
}

/** Register a passkey for the person signed in with `cookie`; answers the stored row count. */
async function register(cookie: string, key: SoftKey, uv = true, name = 'Work laptop') {
  const opts = await call<{ challenge: string; authenticatorSelection: Record<string, string> }>('generatePasskeyRegistrationOptions', { headers: new Headers({ cookie }) })
  const withChallenge = jar(opts.headers, cookie)
  return {
    options: opts.response,
    verify: () => call<{ id: string }>('verifyPasskeyRegistration', { headers: new Headers({ cookie: withChallenge }), body: { response: key.register(opts.response, uv), name } }),
  }
}

async function signInWith(key: SoftKey, uv = true) {
  const opts = await call<{ challenge: string; userVerification: string }>('generatePasskeyAuthenticationOptions', { headers: new Headers() })
  const challengeCookie = jar(opts.headers)
  return call<{ session: { id: string; userId: string }; user: { id: string } }>('verifyPasskeyAuthentication', { headers: new Headers({ cookie: challengeCookie }), body: { response: key.assert(opts.response, uv) } })
}

const rows = (userId: string) => db.migrator<{ id: string; name: string | null; credential_public_cose: string; credential_id: string; counter: number; device_type: string; backed_up: boolean; transports: string | null }[]>`
  SELECT id::text, name, credential_public_cose, credential_id, counter, device_type, backed_up, transports FROM auth.passkey WHERE user_id = ${userId} ORDER BY created_at`
const sessionsOf = async (userId: string) => (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM auth.session WHERE user_id = ${userId}`)[0].n

beforeAll(async () => {
  await pointAtClone(db)
  server = await import('@/lib/auth/server')
  H = harness(db, server, 'passkey.example')
  api = server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<unknown>>
  rpId = new URL(server.appUrl()).hostname
  const org = (await makeTenant(db, { name: 'Passkey Holdings', kybTier: 'T2' })).id
  owner = await H.person('Dana Owner', org, 'owner', PW.owner)
  other = await H.person('Omar Other', org, 'viewer', PW.other)
  const s = await H.signIn(owner, PW.owner)
  expect(s.status).toBe(200)
  ownerCookie = s.cookie
}, 120_000)

afterAll(async () => {
  const client = await import('@/lib/db/client')
  await client.closeDb()
})

describe('registration (Q4: with user verification)', () => {
  it('stores one row through the mirror: the COSE key, the credential id, the counter, the device type, the name', async () => {
    const key = new SoftKey(rpId, server.appUrl())
    const r = await register(ownerCookie, key)
    expect(r.options.authenticatorSelection).toMatchObject({ residentKey: 'required', userVerification: 'required' })
    const added = await r.verify()
    expect(added.response.id).toBeTruthy()
    const stored = await rows(owner)
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ name: 'Work laptop', credential_id: key.id, counter: 0, device_type: 'singleDevice', backed_up: false, transports: 'internal' })
    expect(stored[0].credential_public_cose.length).toBeGreaterThan(40)
  })

  it('without user verification nothing is stored', async () => {
    const before = (await rows(owner)).length
    const r = await register(ownerCookie, new SoftKey(rpId, server.appUrl()), false)
    expect(await refused(r.verify())).not.toBe('resolved')
    expect(await rows(owner)).toHaveLength(before)
  })

  it('a challenge is spent once: replaying the same answer stores nothing more', async () => {
    const key = new SoftKey(rpId, server.appUrl())
    const opts = await call<{ challenge: string }>('generatePasskeyRegistrationOptions', { headers: new Headers({ cookie: ownerCookie }) })
    const cookie = jar(opts.headers, ownerCookie)
    const response = key.register(opts.response)
    await call('verifyPasskeyRegistration', { headers: new Headers({ cookie }), body: { response } })
    const after = (await rows(owner)).length
    expect(await refused(call('verifyPasskeyRegistration', { headers: new Headers({ cookie }), body: { response } }))).not.toBe('resolved')
    expect(await rows(owner)).toHaveLength(after)
  })
})

describe('signing in with a passkey', () => {
  let key: SoftKey

  beforeAll(async () => {
    const s = await H.signIn(other, PW.other)
    key = new SoftKey(rpId, server.appUrl())
    await (await register(s.cookie, key, true, 'Phone')).verify()
  })

  it('with user verification: a session for the passkey\'s person, and the counter moves', async () => {
    const before = await sessionsOf(other)
    const r = await signInWith(key)
    expect(r.response.user.id).toBe(other)
    expect(await sessionsOf(other)).toBe(before + 1)
    expect(jar(r.headers)).toMatch(/better-auth\.session_token=/)
    expect((await rows(other))[0].counter).toBe(1)
  })

  it('without user verification: no session (the afterVerification hook)', async () => {
    const before = await sessionsOf(other)
    expect(await refused(signInWith(key, false))).not.toBe('resolved')
    expect(await sessionsOf(other)).toBe(before)
  })

  it('a suspended person gets no session from a passkey either (SEC-001)', async () => {
    await db.migrator`UPDATE auth."user" SET status = 'suspended' WHERE id = ${other}`
    const before = await sessionsOf(other)
    expect(await refused(signInWith(key))).not.toBe('resolved')
    expect(await sessionsOf(other)).toBe(before)
    await db.migrator`UPDATE auth."user" SET status = 'active' WHERE id = ${other}`
  })

  it('an unknown credential gets nothing', async () => {
    expect(await refused(signInWith(new SoftKey(rpId, server.appUrl())))).not.toBe('resolved')
  })
})

describe('0111: the table', () => {
  it('app_auth alone reads or writes it', async () => {
    for (const role of ['app_tenant', 'app_staff', 'app_index', 'app_regulator'] as const) {
      const r = await db.as(role, { userId: owner }, (tx) => tx`SELECT 1 FROM auth.passkey LIMIT 1`).then(
        () => 'read',
        (e: { code?: string }) => e.code,
      )
      expect(r, role).toBe('42501')
    }
    const [g] = await db.migrator<{ s: boolean; i: boolean; u: boolean; d: boolean }[]>`
      SELECT has_table_privilege('app_auth', 'auth.passkey', 'SELECT') AS s, has_table_privilege('app_auth', 'auth.passkey', 'INSERT') AS i,
             has_table_privilege('app_auth', 'auth.passkey', 'UPDATE') AS u, has_table_privilege('app_auth', 'auth.passkey', 'DELETE') AS d`
    expect(g).toEqual({ s: true, i: true, u: true, d: true })
  })

  it('a credential is one passkey, and a passkey goes with its person', async () => {
    const [row] = await rows(owner)
    const dup = await db.migrator`INSERT INTO auth.passkey (credential_public_cose, user_id, credential_id, device_type) VALUES ('x', ${other}, ${row.credential_id}, 'singleDevice')`.then(
      () => 'inserted',
      (e: { code?: string }) => e.code,
    )
    expect(dup).toBe('23505')
    const gone = await H.person('Gone Soon', null, 'viewer', 'gone-soon-password-0001')
    await db.migrator`INSERT INTO auth.passkey (credential_public_cose, user_id, credential_id, device_type) VALUES ('x', ${gone}, ${b64u(randomBytes(16))}, 'multiDevice')`
    await db.migrator`DELETE FROM auth."user" WHERE id = ${gone}`
    expect(await rows(gone)).toHaveLength(0)
  })
})

describe('over HTTP (#3, #51)', () => {
  it('every /passkey/* endpoint answers 404, signed in or not, by every method', async () => {
    expect(server.PASSKEY_HTTP_CLOSED.length).toBe(7)
    for (const path of server.PASSKEY_HTTP_CLOSED) {
      for (const method of ['GET', 'POST']) {
        for (const cookie of ['', ownerCookie]) {
          const r = await H.http(`/api/auth${path}`, { method, cookie, body: {} })
          expect(r.status, `${method} ${path} ${cookie ? 'signed in' : 'anonymous'}`).toBe(404)
        }
      }
    }
  })

  it('/organization/set-active answers 404 by id and by slug', async () => {
    const [seat] = await db.migrator<{ organization_id: string }[]>`SELECT organization_id::text FROM auth.member WHERE user_id = ${owner}`
    expect((await H.http('/api/auth/organization/set-active', { cookie: ownerCookie, body: { organizationId: seat.organization_id } })).status).toBe(404)
    expect((await H.http('/api/auth/organization/set-active', { cookie: ownerCookie, body: { organizationSlug: 'passkey-holdings' } })).status).toBe(404)
  })
})
