/* `signUpAction` (lib/actions/auth/sign-up.ts) — open signup → the waitlist.

   SECURITY-R1, 24 Sep 2026:
     · SEC-054 — every address answers `ok('waitlisted')`. An existing one used to make
       `signUpEmail` throw and the form print `action_failed`: an account-existence oracle the
       sign-in and reset pages are written not to be. For an existing address nothing is
       written and nothing is sent, and the password is still hashed once.
     · SEC-040/054 — the waitlist row is `on conflict do nothing`: signing up with someone
       else's address no longer renames their application.
     · SEC-054 — one network gets a bounded number of attempts (`sign_up_limited`), keyed on
       the client's /24, never the raw address.
     · SEC-039 — a name or an organisation with a line break is refused as invalid.

   W2-L7, 25 Sep 2026 — "A company, or just me?" (DECISIONS-SPEC D9, J31):
     · a company on its own domain → `domain_proof`; a company on free mail → `representative_check`
       with its registration number (required then), and no `corporate_domain`; a person →
       `personal_email`, any address;
     · the declaration is required: "I can act for this company" for a company, business use for
       a person — missing, the answer is `invalid` and no account is made;
     · free mail reaches the account hook only inside `withFreeMailAllowed`;
     · sign-up looks nothing up about anyone else (J31): no tenant, registration or person read.

   SECURITY-R2 SEC2-012, 26 Sep 2026 — the HEADERS said what the body did not:
     · `autoSignIn: false` in lib/auth/server.ts (pinned statically here): a new account leaves
       without a session cookie, like an existing address;
     · the action asks first, server-side, whether the address has an account — its own row, by the
       address typed. An existing one never reaches Better Auth: one hash, no application, no mail,
       the same answer. The cookie half is proved with a real-shaped Better Auth in
       tests/actions/auth/no-existence-oracle.test.ts. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; meta?: Record<string, unknown> }[],
  queried: [] as { text: string; values: unknown[] }[],
  outbox: [] as { template: string; locale: string; vars: Record<string, string> }[],
  signUps: [] as Record<string, unknown>[],
  hashed: [] as string[],
  existing: false,
  /** SEC2-012: the pre-check finds an account for the address. */
  accountRow: false,
  entryInserted: true,
  tokens: 1,
  headers: new Map<string, string>([['x-forwarded-for', '198.51.100.23']]),
}))

vi.mock('next/headers', () => ({ headers: async () => ({ get: (n: string) => h.headers.get(n.toLowerCase()) ?? null }) }))

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class extends Error {},
  NotPermitted: class extends Error {
    code = 'permission_denied'
  },
  requireSession: async () => {
    throw new Error('signed out')
  },
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; tenantId?: string | null; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: input.action, tenantId: input.tenantId, meta: input.meta })
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('no database') },
  authSql: () => { throw new Error('no database') },
  migratorSql: () => { throw new Error('no database') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))

vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    h.queried.push(q)
    if (q.text.startsWith('insert into ops.rate_limit_bucket')) return [{ tokens: h.tokens }]
    if (q.text.startsWith('select 1 as one from auth."user"')) return h.accountRow ? [{ one: 1 }] : []
    if (q.text.startsWith('insert into core.waitlist_entry')) return h.entryInserted ? [{ id: '55555555-5555-4555-8555-555555555555' }] : []
    return []
  },
  asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) => fn({ execute: async () => [] }),
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
  toIso: (v: unknown) => (v == null ? null : String(v)),
}))

/* SEC-L2 (29 Sep 2026): the new account's confirmation link. Its store is Better Auth's own table
   through app_auth (lib/queries/auth/email-verify.ts), which this database-free suite does not
   open; tests/actions/auth/email-verify.test.ts proves it on a real database. */
vi.mock('@/lib/queries/auth/email-verify', () => ({
  issueEmailVerification: async (userId: string) => `token-for-${userId}`,
  emailVerifyUrl: (base: string, locale: string, token: string) => `${base}/${locale}/verify/${token}`,
  emailVerifyMailKey: (userId: string) => `verify_email:${userId}`,
}))
vi.mock('@/lib/queries/auth/tenant', () => ({ encodeWaitlistNote: (c: string) => `jurisdiction=${c}` }))

vi.mock('@/lib/queries/auth/outbox', () => ({
  enqueueOutbox: async (m: { template: string; locale: string; vars: Record<string, string> }) => { h.outbox.push(m) },
}))

const scope = await import('@/lib/auth/free-mail-scope')

vi.mock('@/lib/auth/server', () => ({
  appUrl: () => 'http://localhost:3000',
  auth: {
    api: {
      signUpEmail: async ({ body }: { body: Record<string, unknown> }) => {
        h.signUps.push({ ...body, freeMailAllowed: scope.freeMailAllowed() })
        if (h.existing) {
          const e = new Error('User already exists. Use another email.') as Error & { body: { code: string } }
          e.body = { code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' }
          throw e
        }
        return { user: { id: 'u1' } }
      },
    },
    $context: Promise.resolve({ password: { hash: async (p: string) => { h.hashed.push(p); return 'hash' } } }),
  },
}))

const { signUpAction } = await import('@/lib/actions/auth/sign-up')

const IDLE = { status: 'idle' } as const
const sign = (over: Record<string, string> = {}) => {
  const f = new FormData()
  const fields = {
    name: 'Rosalind Beck',
    email: 'Rosalind.Beck@Cartwright.example',
    password: 'a-long-enough-password',
    organisation: 'Cartwright Analytics Ltd',
    country: 'gb',
    actsForCompany: 'on',
    locale: 'en',
    idempotencyKey: 'signup-key-0001',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) if (v !== '') f.append(k, v)
  return signUpAction(IDLE, f)
}
/** A person: any address, where they live, and the business-use tick. */
const signPersonal = (over: Record<string, string> = {}) =>
  sign({ kind: 'personal', email: 'deniz.kaya@gmail.com', name: 'Deniz Kaya', organisation: '', country: '', actsForCompany: '', residence: 'tr', businessUse: 'on', ...over })
const inserted = () => h.queried.filter((q) => q.text.startsWith('insert into core.waitlist_entry'))

beforeEach(() => {
  h.audited.length = 0
  h.queried.length = 0
  h.outbox.length = 0
  h.signUps.length = 0
  h.hashed.length = 0
  h.existing = false
  h.accountRow = false
  h.entryInserted = true
  h.tokens = 1
  h.headers = new Map([['x-forwarded-for', '198.51.100.23']])
})

describe('a new address', () => {
  it('creates the account, files the application once and sends the receipt', async () => {
    expect(await sign()).toMatchObject({ status: 'ok', code: 'waitlisted' })
    expect(h.signUps).toHaveLength(1)
    expect(h.signUps[0]).toMatchObject({ email: 'rosalind.beck@cartwright.example', name: 'Rosalind Beck' })
    expect(inserted()).toHaveLength(1)
    expect(h.outbox.map((m) => m.template)).toEqual(['waitlist.received'])
    // SEC-L2: the receipt carries the new account's one-time confirmation link.
    expect(h.outbox[0]?.vars.verifyUrl).toBe('http://localhost:3000/en/verify/token-for-u1')
  })

  it('the application row never overwrites one already filed (on conflict do nothing)', async () => {
    await sign()
    const row = inserted()[0]
    expect(row.text).toContain('on conflict (email) do nothing')
    expect(row.text).not.toMatch(/do update/)
    expect(row.values.slice(0, 4)).toEqual(['rosalind.beck@cartwright.example', 'Cartwright Analytics Ltd', 'cartwright.example', 'GB'])
  })

  it('an application already filed for the address stays as it was, and no second receipt is sent', async () => {
    h.entryInserted = false
    expect(await sign()).toMatchObject({ status: 'ok', code: 'waitlisted' })
    expect(h.outbox).toHaveLength(0)
    expect(h.audited.find((a) => a.meta?.outcome === 'waitlisted')?.meta).toMatchObject({ applicationFiled: false })
  })
})

describe('SEC-054: an existing address is not told apart', () => {
  it('answers exactly what a new address answers', async () => {
    const fresh = await sign()
    h.accountRow = true
    const known = await sign()
    expect(known).toEqual(fresh)
  })

  it('SEC2-012: an existing address is found first, server-side, and never reaches Better Auth', async () => {
    h.accountRow = true
    await sign()
    const asked = h.queried.find((q) => q.text.startsWith('select 1 as one from auth."user"'))
    expect(asked?.text).toContain('where id = auth.user_id_by_email(?)')
    expect(asked?.values).toEqual(['rosalind.beck@cartwright.example'])
    expect(h.signUps).toHaveLength(0)
    expect(h.hashed).toEqual(['a-long-enough-password'])
  })

  it('a race the question lost (Better Auth says it exists): the same answer, one hash, nothing written', async () => {
    h.existing = true
    expect(await sign()).toMatchObject({ status: 'ok', code: 'waitlisted' })
    expect(inserted()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
    expect(h.hashed).toEqual(['a-long-enough-password'])
  })

  it('writes no application, sends nothing, and still hashes the password once', async () => {
    h.accountRow = true
    await sign()
    expect(inserted()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
    expect(h.hashed).toEqual(['a-long-enough-password'])
    // The platform chain records it; no applicant reads that chain.
    const row = h.audited.find((a) => a.meta?.existingAccount === true)
    expect(row).toMatchObject({ action: 'auth.sign_up', tenantId: null, meta: { outcome: 'waitlisted', domain: 'cartwright.example' } })
  })

  it('any other failure is still an error, not a quiet "waitlisted"', async () => {
    const { auth } = await import('@/lib/auth/server')
    const original = auth.api.signUpEmail
    ;(auth.api as { signUpEmail: unknown }).signUpEmail = async () => {
      throw new Error('database down')
    }
    try {
      expect(await sign()).toMatchObject({ status: 'error', code: 'action_failed' })
    } finally {
      ;(auth.api as { signUpEmail: unknown }).signUpEmail = original
    }
  })
})

describe('SEC-054: one network, a bounded number of attempts', () => {
  it('counts the attempt against the client’s /24 on the wall clock, never the raw address', async () => {
    await sign()
    const take = h.queried.find((q) => q.text.startsWith('insert into ops.rate_limit_bucket'))
    expect(take?.values[0]).toBe('auth.sign_up:198.51.100.0')
    expect(take?.text).toContain('now()')
    expect(take?.text).not.toContain('ops.now()')
  })

  it('refuses `sign_up_limited` past the limit, before any account or row is made, and audits it', async () => {
    h.tokens = 11
    const state = await sign()
    expect(state).toMatchObject({ status: 'refused', code: 'sign_up_limited' })
    expect(h.signUps).toHaveLength(0)
    expect(inserted()).toHaveLength(0)
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'sign_up_limited' })
  })

  it('a request with no readable address shares one bucket rather than going unmetered', async () => {
    h.headers = new Map()
    await sign()
    expect(h.queried.find((q) => q.text.startsWith('insert into ops.rate_limit_bucket'))?.values[0]).toBe('auth.sign_up:unknown')
  })
})

describe('SEC-039: names that travel into mails', () => {
  it('refuses a name with a line break as invalid, and creates nothing', async () => {
    const state = await sign({ name: 'Rosalind\r\nBcc: victim@example.com' })
    expect(state.status).toBe('invalid')
    expect(h.signUps).toHaveLength(0)
  })

  it('refuses an organisation with a line break', async () => {
    expect((await sign({ organisation: 'Cartwright Ltd\nWe owe you money' })).status).toBe('invalid')
  })

  it('tidies spacing in what it keeps', async () => {
    await sign({ name: '  Rosalind   Beck ', organisation: ' Cartwright  Analytics Ltd ' })
    expect(h.signUps[0]).toMatchObject({ name: 'Rosalind Beck' })
    expect(inserted()[0].values[1]).toBe('Cartwright Analytics Ltd')
  })
})

describe('free mail (W2-L7, D9): never a company domain, and only inside the scope', () => {
  it('a company on free mail needs its registration number — without it, invalid and no account', async () => {
    const state = await sign({ email: 'rosalind@gmail.com' })
    expect(state).toMatchObject({ status: 'invalid', fields: { registrationNumber: 'required' } })
    expect(h.signUps).toHaveLength(0)
  })

  it('with the number: the registry path, no corporate domain, and the account made inside the scope', async () => {
    expect(await sign({ email: 'rosalind@gmail.com', registrationNumber: '0123-4567' })).toMatchObject({ status: 'ok', code: 'waitlisted' })
    expect(h.signUps[0]).toMatchObject({ email: 'rosalind@gmail.com', freeMailAllowed: true })
    const row = inserted()[0]
    expect(row.values.slice(0, 3)).toEqual(['rosalind@gmail.com', 'Cartwright Analytics Ltd', null])
    expect(row.values).toContain('representative_check')
    expect(row.values).toContain('0123-4567')
    expect(h.audited.find((a) => a.meta?.outcome === 'waitlisted')?.meta).toMatchObject({ kind: 'company', basis: 'representative_check' })
  })

  it('a company on its own domain is made OUTSIDE the scope (the hook still guards it)', async () => {
    await sign()
    expect(h.signUps[0]).toMatchObject({ freeMailAllowed: false })
    expect(inserted()[0].values).toContain('domain_proof')
  })

  it('outside the action, the scope is closed', () => {
    expect(scope.freeMailAllowed()).toBe(false)
  })
})

describe('"Just me" (W2-L7, D9)', () => {
  it('a person with a Gmail address is waitlisted on their confirmed email, with no company and no domain', async () => {
    expect(await signPersonal()).toMatchObject({ status: 'ok', code: 'waitlisted' })
    expect(h.signUps[0]).toMatchObject({ email: 'deniz.kaya@gmail.com', freeMailAllowed: true })
    const row = inserted()[0]
    expect(row.values.slice(0, 4)).toEqual(['deniz.kaya@gmail.com', null, null, 'TR'])
    expect(row.values).toContain('personal')
    expect(row.values).toContain('personal_email')
    // The receipt names the person the account is for.
    expect(h.outbox[0]?.vars).toMatchObject({ name: 'Deniz Kaya', company: 'Deniz Kaya' })
  })

  it('without the business-use tick: invalid, and no account', async () => {
    expect(await signPersonal({ businessUse: '' })).toMatchObject({ status: 'invalid', fields: { businessUse: 'required' } })
    expect(h.signUps).toHaveLength(0)
  })

  it('without a country of residence: invalid', async () => {
    expect(await signPersonal({ residence: '' })).toMatchObject({ status: 'invalid', fields: { residence: 'required' } })
  })
})

describe('the company declaration (W2-L7, D7)', () => {
  it('"I can act for this company" is required: unticked, invalid and no account', async () => {
    expect(await sign({ actsForCompany: '' })).toMatchObject({ status: 'invalid', fields: { actsForCompany: 'required' } })
    expect(h.signUps).toHaveLength(0)
  })

  it('the entry stamps the declaration on the business clock', async () => {
    await sign()
    expect(inserted()[0].text).toContain('acts_for_company_declared_at')
    expect(inserted()[0].text).toContain('ops.now()')
  })
})

describe('J31: sign-up never looks anyone up', () => {
  it('reads no tenant, registration number or person — only the meter, its own address\'s account and its own entry', async () => {
    await sign({ email: 'rosalind@gmail.com', registrationNumber: '0123-4567' })
    await signPersonal({ idempotencyKey: 'signup-key-0002' })
    const texts = h.queried.map((q) => q.text)
    const own = (t: string) =>
      t.startsWith('insert into ops.rate_limit_bucket') || t.startsWith('insert into core.waitlist_entry') || t.startsWith('select 1 as one from auth."user" where id = auth.user_id_by_email(?)')
    expect(texts.every(own)).toBe(true)
    expect(texts.some((t) => /core\.tenant|personal_identity|registration_number =/.test(t))).toBe(false)
    // The one read is keyed on the address the applicant typed, and on nothing else.
    const asked = h.queried.filter((q) => q.text.startsWith('select 1 as one from auth."user"')).map((q) => q.values)
    expect(asked).toEqual([['rosalind@gmail.com'], ['deniz.kaya@gmail.com']])
  })
})

describe('SEC2-012: sign-up never signs anyone in', () => {
  it('Better Auth is configured with autoSignIn: false (a static pin on lib/auth/server.ts)', () => {
    const src = readFileSync(join(process.cwd(), 'lib', 'auth', 'server.ts'), 'utf8')
    const block = src.slice(src.indexOf('emailAndPassword: {'), src.indexOf('emailAndPassword: {') + 3000)
    expect(block).toMatch(/\n\s*autoSignIn: false,/)
    expect(src).not.toMatch(/autoSignIn:\s*true/)
  })
})
