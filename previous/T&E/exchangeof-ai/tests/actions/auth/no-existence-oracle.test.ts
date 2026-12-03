/* R39 — no existence oracle (DECISIONS-SPEC §1.3 J31, §3.3 "new R39"; W2 closing gate, 25 Sep 2026).

   No customer-facing sentence or status says that another company or person is already a
   customer. A duplicate registration number, domain or Turkish identity number is met by STAFF:
   `registration_already_tenant` / `domain_already_tenant` at approval (compliance only), and 0908's
   `duplicate_identity` flag on a person's KYB check, which the database sets and never hands back.

   HOW THIS IS PROVED. Every applicant-facing door is run twice, in two worlds that differ ONLY in
   whether somebody else already holds the identifier the applicant typed:

     · "fresh"     — nobody holds it;
     · "duplicate" — any READ keyed on that identifier (the registration number, the domain, the
                     TCKN or the person hash) finds another company or person holding it.

   Each door must answer the SAME state, queue the same mail and write the same applicant-side
   audit rows in both worlds — and must never issue such a read at all (`probes`), because a door
   that asked would one day branch on the answer. The doors: sign-up (company on its own domain,
   company on free mail with its registration number, a person), the waitlist's registry check
   (the applicant's own /waitlist page), the company profile's first save, the person's details
   (TCKN), and the T1 identity check. The staff side of J31 — the approval refusal and 0908's flag
   — is held by tests/actions/auth/waitlist.test.ts, tests/actions/compliance/kyb-authority.test.ts
   and the person-kyc-perimeter database test.

   And statically: no customer-shipped catalogue carries an existence sentence, and the refusal
   codes that name one never get an applicant's default sentence.

   SECURITY-R2 SEC2-012 (26 Sep 2026): THE HEADERS TOO. The sign-up body was the same for a new and
   an existing address, but a new one left with a session cookie. Better Auth is modelled here as it
   behaves (1.7.4, api/routes/sign-up.mjs) under the configuration lib/auth/server.ts actually holds:
   neither branch may set a cookie. Sign-up's one own-address read — does THIS address have an
   account? — is not a probe: it is keyed on what the applicant typed, about their own account. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Q = { text: string; values: unknown[] }
type World = 'fresh' | 'duplicate'

const TENANT = '22222222-2222-4222-8222-222222222222'
const OTHER = '99999999-9999-4999-8999-999999999999'
const ENTRY = '55555555-5555-4555-8555-555555555555'

const h = vi.hoisted(() => ({
  world: 'fresh' as 'fresh' | 'duplicate',
  session: null as Record<string, unknown> | null,
  /** What the applicant's own reads find. */
  tenantRow: null as Record<string, unknown> | null,
  entry: null as Record<string, unknown> | null,
  person: null as Record<string, unknown> | null,
  /** Identifiers another holder may already have, normalised (upper case, no separators). */
  identifiers: new Set<string>(),
  queried: [] as { text: string; values: unknown[] }[],
  probes: [] as string[],
  audited: [] as { action: string; tenantId?: string | null; meta?: Record<string, unknown> }[],
  outbox: [] as { template: string; vars: Record<string, string> }[],
  /** SEC2-012: addresses that already have an account, and every cookie a response set. */
  accounts: new Set<string>(),
  cookies: [] as string[],
  autoSignIn: null as boolean | null,
}))

const norm = (v: unknown): string => (typeof v === 'string' ? v.toUpperCase().replace(/[\s./-]+/g, '') : '')

/** A READ keyed on an identifier someone else may hold. Function calls (`select core.save_…(`)
 *  are the DEFINER writers, not reads; the applicant's own rows are keyed on its tenant, user or
 *  address, never on the identifier. */
function isProbe(q: Q): boolean {
  if (!/^(select|with)\b/i.test(q.text) || /^select\s+\w+\.\w+\(/i.test(q.text)) return false
  // SEC2-012: sign-up's question about the applicant's OWN address — the answer is never theirs.
  if (q.text.startsWith('select 1 as one from auth."user" where id = auth.user_id_by_email(?)')) return false
  return q.values.some((v) => h.identifiers.has(norm(v)) || (typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)))
}

vi.mock('next/headers', () => ({
  headers: async () => ({ get: (n: string) => (n.toLowerCase() === 'x-forwarded-for' ? '198.51.100.23' : null) }),
  // `nextCookies` writes a Better Auth session cookie onto the action's response through this.
  cookies: async () => ({ set: (name: string) => { h.cookies.push(name) }, get: () => undefined, delete: () => {} }),
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class extends Error {},
  NotPermitted: class extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  },
  requireSession: async () => {
    if (!h.session) throw new Error('signed out')
    return h.session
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
vi.mock('@/lib/notify/security', () => ({ notifySecurity: async () => ({ queued: 0, failed: 0 }) }))
vi.mock('@/lib/clock', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/clock')>()),
  clock: () => ({ iso: () => '2026-09-25T09:00:00.000Z' }),
}))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (k: string) => `text:${k}` }))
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
  enqueueOutbox: async (m: { template: string; vars: Record<string, string> }) => {
    h.outbox.push({ template: m.template, vars: m.vars })
  },
}))
vi.mock('@/lib/actions/onboarding/payout-notices', () => ({
  identityReverificationPending: async () => false,
  noticePayoutAdded: async () => {},
  noticePayoutChangeRequested: async () => {},
}))
/* A real-shaped Better Auth (1.7.4 api/routes/sign-up.mjs) under the configuration the project
   holds: `autoSignIn` is read from lib/auth/server.ts itself. A new account is signed in — a
   session cookie through `nextCookies` — unless autoSignIn is false; an existing address throws
   USER_ALREADY_EXISTS, or, when autoSignIn is false, answers generically after one hash. */
vi.mock('@/lib/auth/server', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(`${process.cwd()}/lib/auth/server.ts`, 'utf8')
  const block = src.slice(src.indexOf('emailAndPassword: {'), src.indexOf('emailAndPassword: {') + 3000)
  const autoSignIn = !/\n\s*autoSignIn: false,/.test(block)
  h.autoSignIn = autoSignIn
  const { cookies } = await import('next/headers')
  return {
    appUrl: () => 'http://localhost:3000',
    auth: {
      api: {
        signUpEmail: async ({ body }: { body: { email: string } }) => {
          const email = body.email.toLowerCase()
          if (h.accounts.has(email)) {
            if (!autoSignIn) return { token: null, user: { id: 'synthetic' } }
            const e = new Error('User already exists. Use another email.') as Error & { body: { code: string } }
            e.body = { code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' }
            throw e
          }
          if (autoSignIn) (await cookies()).set('better-auth.session_token', 'signed', {} as never)
          return { token: autoSignIn ? 'session-token' : null, user: { id: 'u1' } }
        },
      },
      $context: Promise.resolve({ password: { hash: async () => 'hash' } }),
    },
  }
})
vi.mock('@/lib/queries/auth/sql', () => {
  const answer = async (q: Q): Promise<unknown[]> => {
    h.queried.push(q)
    if (isProbe(q)) {
      h.probes.push(q.text)
      // The duplicate world: somebody else holds it — every shape a lookup could ask for.
      if (h.world === 'duplicate') return [{ id: OTHER, tenant_id: OTHER, held: true, exists: true, duplicate: true, count: 1 }]
      return []
    }
    if (q.text.startsWith('insert into ops.rate_limit_bucket')) return [{ tokens: 1 }]
    if (q.text.startsWith('select 1 as one from auth."user"')) return h.accounts.has(String(q.values[0]).toLowerCase()) ? [{ one: 1 }] : []
    if (q.text.startsWith('insert into core.waitlist_entry')) return [{ id: ENTRY }]
    if (q.text.startsWith('select id::text as id, company')) return h.entry ? [h.entry] : []
    if (q.text.startsWith("update core.waitlist_entry set admission_basis = 'representative_check'")) return h.entry ? [{ id: ENTRY }] : []
    if (q.text.includes('from core.personal_identity')) return h.person ? [h.person] : []
    if (q.text.includes('select t.display_name, t.jurisdiction from core.tenant')) return [{ display_name: 'Deniz Kaya', jurisdiction: 'TR' }]
    if (q.text.includes('from core.tenant')) return h.tenantRow ? [h.tenantRow] : []
    if (q.text.startsWith('insert into compliance.kyb_check')) return [{ id: '77777777-7777-4777-8777-777777777777' }]
    if (q.text.startsWith('insert into compliance.sanctions_screen')) return [{ id: '66666666-6666-4666-8666-666666666666' }]
    if (q.text.startsWith('insert into core.document')) return [{ id: '88888888-8888-4888-8888-888888888888' }]
    return []
  }
  const tx = { execute: async (q: Q) => { await answer(q) } }
  return {
    raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
    rows: async (_tx: unknown, q: Q) => answer(q),
    asStaff: async <T>(_actor: string | null, fn: (t: unknown) => Promise<T>) => fn(tx),
    asTenant: async <T>(_ctx: unknown, fn: (t: unknown) => Promise<T>) => fn(tx),
    readOrNull: async <T>(_l: string, fn: () => Promise<T>) => fn(),
    isMissingSchemaObject: () => false,
    isNotGranted: () => false,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    toIsoDate: (v: unknown) => (v == null ? null : String(v).slice(0, 10)),
  }
})
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    kyb: {
      startCase: async () => ({ caseId: 'kyc-1' }),
      representative: async () => ({ caseId: 'case-1' }),
      poll: async () => ({ status: 'cleared', identityMatched: true, officerMatch: true, ubos: [], bankAccountInOwnName: true, incorporatedOn: null, findings: [] }),
    },
    liveness: {
      start: async () => ({ sessionId: 'live-1' }),
      result: async () => ({ status: 'passed', at: '2026-09-25T09:00:00.000Z' }),
    },
    blobs: { put: async (key: string) => ({ storageKey: key, sha256: 'b'.repeat(63) + 'c', byteSize: 10 }) },
    sanctions: { screen: async () => ({ status: 'complete', hits: [], screenedAt: '2026-09-25T09:00:00.000Z', listVersion: 'v1' }) },
  }),
}))
// Round 4 · Part 3 (lane L4): the vendor's case is opened, and the registry path's answer recorded, outside these doors
// (lib/identity/*; tests/db/kyb-vendor-verdict.test.ts) — the same for a duplicate and a newcomer.
vi.mock('@/lib/identity/applicant', () => ({ openApplicant: async () => ({ caseId: 'kyc-1' }) }))
vi.mock('@/lib/identity/record', () => ({ settleRepresentative: async () => ({ outcome: 'recorded', completed: true, verified: true }) }))

const { signUpAction } = await import('@/lib/actions/auth/sign-up')
const { startRepresentativeCheckAction } = await import('@/lib/actions/auth/representative')
const { saveProfileAction, savePersonalProfileAction } = await import('@/lib/actions/onboarding/profile')
const { submitKybTierAction } = await import('@/lib/actions/onboarding/kyb')
const { refusalSentenceKey, AUTH_SENTENCE_CODES, ONBOARDING_SENTENCE_CODES } = await import('@/components/auth/refusal-copy')

let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries({ idempotencyKey: `oracle-key-${++seq}-xxxx`, ...fields })) if (v !== '') f.append(k, v)
  return f
}

const baseSession = (over: Record<string, unknown>) => ({
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  status: 'active',
  locale: 'en',
  kybTier: 'T0',
  grants: [],
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.7',
  stepUpAt: null,
  ...over,
})

type Door = {
  name: string
  identifiers: string[]
  arrange: () => void
  run: () => Promise<unknown>
}

const DOORS: Door[] = [
  {
    name: 'sign-up — a company on its own domain',
    identifiers: ['cartwright.example'],
    arrange: () => { h.session = null },
    run: () => signUpAction({ status: 'idle' }, form({ name: 'Rosalind Beck', email: 'rosalind@cartwright.example', password: 'a-long-enough-password', organisation: 'Cartwright Analytics Ltd', country: 'gb', actsForCompany: 'on', locale: 'en' })),
  },
  {
    name: 'sign-up — a company on free mail, with its registration number',
    identifiers: ['0123-4567'],
    arrange: () => { h.session = null },
    run: () => signUpAction({ status: 'idle' }, form({ name: 'Ayşe Demir', email: 'ayse@gmail.com', password: 'a-long-enough-password', organisation: 'Demir Yazılım', country: 'tr', actsForCompany: 'on', registrationNumber: '0123-4567', locale: 'tr' })),
  },
  {
    name: 'sign-up — just me',
    identifiers: ['deniz.kaya@gmail.com'],
    arrange: () => { h.session = null },
    run: () => signUpAction({ status: 'idle' }, form({ kind: 'personal', name: 'Deniz Kaya', email: 'deniz.kaya@gmail.com', password: 'a-long-enough-password', residence: 'tr', businessUse: 'on', locale: 'tr' })),
  },
  {
    name: 'the waitlist — the registry check from the applicant\'s own page',
    identifiers: ['0123-4567'],
    arrange: () => {
      h.session = baseSession({ name: 'Ayşe Demir', email: 'ayse@gmail.com', status: 'waitlisted', organizationId: null, organizationName: null, role: null, orgType: null, accountKind: 'company', activeMembers: 0 })
      h.entry = { id: ENTRY, company: 'Demir Yazılım', jurisdiction: 'TR', account_kind: 'company', admission_basis: 'representative_check', registration_number: '0123-4567', domain_dns_proof_at: null, representative_verified_at: null }
    },
    run: () =>
      startRepresentativeCheckAction(
        { status: 'idle' },
        form({ livenessConsent: 'on', locale: 'tr', dateOfBirth: '1980-05-17', idDocumentKind: 'national_id', idDocumentCountry: 'TR' }),
      ),
  },
  {
    name: 'the company profile — its first save, with the registration number',
    identifiers: ['C1234567', 'northwind.example'],
    arrange: () => {
      h.session = baseSession({ name: 'Dana Whitfield', email: 'dana@northwind.example', organizationId: TENANT, organizationName: 'Northwind Systems Inc', role: 'owner', orgType: 'customer', accountKind: 'company', activeMembers: 2 })
      h.tenantRow = { kyb_tier: 'T0', display_name: 'Northwind Systems Inc', registration_number: null, jurisdiction: 'US', tax_residency: 'US', registered_address: { country: 'US' }, corporate_domain: 'northwind.example', admission_basis: 'domain_proof' }
    },
    run: () =>
      saveProfileAction({ status: 'idle' }, form({
        legalName: 'Northwind Systems Inc', registrationNumber: 'C1234567', taxId: '91-1', jurisdiction: 'US', taxResidency: 'US',
        addressLine1: '1 Northwind Way', addressCity: 'Seattle', addressPostalCode: '98101', addressCountry: 'US',
        corporateDomain: 'northwind.example', primaryTimezone: 'America/Los_Angeles', reportingFramework: 'asc842',
      })),
  },
  {
    name: 'the person\'s details — the TCKN',
    identifiers: ['10000000146'],
    arrange: () => {
      h.session = baseSession({ name: 'Deniz Kaya', email: 'deniz.kaya@gmail.com', locale: 'tr', organizationId: TENANT, organizationName: 'Deniz Kaya', role: 'owner', orgType: 'customer', grants: ['sign', 'buy'], accountKind: 'personal', activeMembers: 1 })
      h.person = null
    },
    run: () =>
      savePersonalProfileAction({ status: 'idle' }, form({
        legalName: 'Deniz Kaya', dateOfBirth: '1990-04-12', nationality: 'tr', addressLine1: 'Moda Caddesi 12', addressCity: 'İstanbul',
        addressPostalCode: '34710', residence: 'tr', taxIdScheme: 'tr_tckn', taxId: '10000000146', locale: 'tr',
      })),
  },
  {
    name: 'T1 — the person\'s identity check',
    identifiers: ['10000000146'],
    arrange: () => {
      h.session = baseSession({ name: 'Deniz Kaya', email: 'deniz.kaya@gmail.com', locale: 'tr', organizationId: TENANT, organizationName: 'Deniz Kaya', role: 'owner', orgType: 'customer', grants: ['sign', 'buy'], accountKind: 'personal', activeMembers: 1 })
      h.person = { legal_name: 'Deniz Kaya', date_of_birth: '1990-04-12', nationality: 'TR', residence: 'TR', tax_id_scheme: 'tr_tckn', tax_id: '10000000146', trading_name: null, complete: true, line1: 'Moda Caddesi 12', city: 'İstanbul', postal: '34710' }
    },
    run: () => submitKybTierAction({ status: 'idle' }, form({ tier: 'T1', idDocumentKind: 'national_id', idDocumentCountry: 'TR', pep: 'no', locale: 'tr' })),
  },
]

/** What the applicant can observe: the answer, the mail, and their own chain (never the staff one). */
async function observe(door: Door, world: World) {
  h.world = world
  h.queried.length = 0
  h.probes.length = 0
  h.audited.length = 0
  h.outbox.length = 0
  h.tenantRow = null
  h.entry = null
  h.person = null
  h.identifiers = new Set(door.identifiers.map(norm))
  door.arrange()
  const answer = await door.run()
  const mine = h.audited.filter((a) => a.tenantId != null).map((a) => ({ action: a.action, meta: a.meta }))
  return { answer, mail: h.outbox.map((m) => m.template), mine, probes: [...h.probes] }
}

beforeEach(() => {
  h.session = null
})

describe('R39 · every applicant-facing door answers a duplicate exactly as it answers a newcomer', () => {
  it.each(DOORS.map((d) => [d.name, d] as const))('%s', async (_name, door) => {
    const fresh = await observe(door, 'fresh')
    const dup = await observe(door, 'duplicate')
    // The door did its job in the ordinary world — the comparison below is not two refusals.
    expect((fresh.answer as { status: string }).status, JSON.stringify(fresh.answer)).toBe('ok')
    expect(dup.answer).toEqual(fresh.answer)
    expect(dup.mail).toEqual(fresh.mail)
    expect(dup.mine).toEqual(fresh.mine)
    // And it never asked: no read keyed on an identifier somebody else could hold.
    expect(fresh.probes, 'a lookup keyed on the identifier').toEqual([])
    expect(dup.probes, 'a lookup keyed on the identifier').toEqual([])
  })

  it('the probe detector is live: a read keyed on the identifier is caught, an own-row read and a DEFINER write are not', () => {
    h.identifiers = new Set(['01234567', '10000000146'])
    expect(isProbe({ text: 'select id from core.tenant where registration_number = ?', values: ['0123-4567'] })).toBe(true)
    expect(isProbe({ text: 'select 1 from core.personal_identity where person_hash = ?', values: ['a'.repeat(64)] })).toBe(true)
    expect(isProbe({ text: 'select kyb_tier from core.tenant where id = ?::uuid', values: [TENANT] })).toBe(false)
    expect(isProbe({ text: 'select core.save_personal_identity(?, ?)', values: [TENANT, '10000000146'] })).toBe(false)
    expect(isProbe({ text: 'insert into core.waitlist_entry (registration_number) values (?)', values: ['0123-4567'] })).toBe(false)
  })
})

/* ── Statically ──────────────────────────────────────────────────────────────────────────── */

type Tree = { [k: string]: string | Tree }
const MESSAGES = join(process.cwd(), 'messages')
const leaves = (t: Tree, p = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)))

/** Every namespace a customer or an applicant reads. Staff catalogues (compliance, desk, admin,
 *  index, provider, regulator's) are where these refusals belong. */
const CUSTOMER_NS = ['account', 'alerts', 'auth', 'charts', 'common', 'errors', 'landing', 'mail', 'onboarding', 'register', 'settings', 'states', 'transfers', 'nav']
  .concat(readdirSync(join(MESSAGES, 'en')).filter((f) => f.startsWith('market-')).map((f) => f.replace(/\.json$/, '')))

const EXISTENCE_CODES = ['registration_already_tenant', 'domain_already_tenant', 'duplicate_identity', 'person_already_has_account']
const EXISTENCE_EN = /\balready (on the venue|a customer|has an account here|registered (here|with us)|trading here)\b|\banother (company|organisation|account) (already )?(holds|has|uses) (this|that|the same)\b/i
const EXISTENCE_TR = /zaten (platformda|müşteri|kayıtlı bir|burada bir hesab)|başka bir (şirket|kuruluş|hesap) (zaten )?(kullanıyor|sahip)/i

describe('R39 · no customer catalogue says who else is a customer', () => {
  it.each(CUSTOMER_NS.map((n) => [n] as const))('%s: no key named for an existence refusal, no sentence that tells', (ns) => {
    for (const locale of ['en', 'tr'] as const) {
      let tree: Tree
      try {
        tree = JSON.parse(readFileSync(join(MESSAGES, locale, `${ns}.json`), 'utf8')) as Tree
      } catch {
        continue // a namespace this locale does not ship
      }
      for (const [key, value] of leaves(tree)) {
        for (const code of EXISTENCE_CODES) expect(key.split('.'), `${locale} ${ns}.${key}`).not.toContain(code)
        expect(value, `${locale} ${ns}.${key}`).not.toMatch(locale === 'en' ? EXISTENCE_EN : EXISTENCE_TR)
      }
    }
  })

  it('no existence refusal has an applicant\'s default sentence (the form\'s fallback speaks, compliance reads the rest)', () => {
    for (const code of EXISTENCE_CODES) {
      expect(refusalSentenceKey(code), code).toBeNull()
      expect([...AUTH_SENTENCE_CODES, ...ONBOARDING_SENTENCE_CODES] as string[]).not.toContain(code)
    }
  })

  it('the patterns are live: each catches the sentence it was written for', () => {
    expect('A company with this registration number is already on the venue.').toMatch(EXISTENCE_EN)
    expect('This person already has an account here.').toMatch(EXISTENCE_EN)
    expect('Bu kişi zaten platformda.').toMatch(EXISTENCE_TR)
    // The reader's OWN account is not an oracle (the invitation page, SEC-066).
    expect('You already have an account. Sign in, then accept the invitation.').not.toMatch(EXISTENCE_EN)
  })
})

/* ── SECURITY-R2 SEC2-012: the headers ──────────────────────────────────────────────────── */
describe('SEC2-012 · sign-up sets no cookie, for a new address or an existing one', () => {
  const signUp = (email: string) =>
    signUpAction(
      { status: 'idle' },
      form({ name: 'Rosalind Beck', email, password: 'a-long-enough-password', organisation: 'Cartwright Analytics Ltd', country: 'gb', actsForCompany: 'on', locale: 'en' }),
    )

  beforeEach(() => {
    h.accounts.clear()
    h.cookies.length = 0
    h.outbox.length = 0
    h.queried.length = 0
  })

  it('the model runs under the configuration on disk: autoSignIn is off', () => {
    expect(h.autoSignIn).toBe(false)
  })

  it('a new address: waitlisted, the receipt, and no cookie', async () => {
    const answer = await signUp('new.person@cartwright.example')
    expect(answer).toMatchObject({ status: 'ok', code: 'waitlisted' })
    expect(h.outbox.map((m) => m.template)).toEqual(['waitlist.received'])
    expect(h.cookies).toEqual([])
  })

  it('an existing active customer\'s address: the same answer, no cookie, no application, no mail', async () => {
    const fresh = await signUp('new.person@cartwright.example')
    h.cookies.length = 0
    h.outbox.length = 0
    h.queried.length = 0
    h.accounts.add('dana@northwind.example')
    const known = await signUp('Dana@Northwind.example')
    expect(known).toEqual(fresh)
    expect(h.cookies).toEqual([])
    expect(h.outbox).toEqual([])
    expect(h.queried.some((q) => q.text.startsWith('insert into core.waitlist_entry'))).toBe(false)
  })
})
