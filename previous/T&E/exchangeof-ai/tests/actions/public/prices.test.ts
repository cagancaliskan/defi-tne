/* The weekly prices email's three signed-out actions (lib/actions/public/prices.ts; Round 4 · Part 2,
   L-PRICES; plan "PART 2", the weekly prices email).

     · subscribe ALWAYS answers `ok('check_inbox')` — a new, a pending, a confirmed, a throttled
       address and a script alike — so the form tells nobody whether an address is subscribed;
     · a new or pending address is written pending with the HASH of a one-time confirm token (never
       the token) and gets `prices.confirm` with the TRUE link (/subscribe/<token>; the mock outbox
       masks it on write, #79); a confirmed address gets nothing;
     · per network `public.prices:<the /24>` (ten an hour), the honeypot, per address
       `public.prices.email:<sha256>` (three a day): past any of them, the same answer and nothing
       written or sent, with an audit row saying which;
     · confirm and unsubscribe spend the link on the POST; an unknown, used or expired one answers
       `ok('prices_link_invalid')` — a sentence, never a refusal; unsubscribe's audit row keeps the
       address's hash, and the row goes. */
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }[],
  queried: [] as { text: string; values: unknown[] }[],
  outbox: [] as { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }[],
  taken: new Map<string, number>(),
  headers: new Map<string, string>([['x-forwarded-for', '198.51.100.23']]),
  /** What `insert … on conflict` answers: a new row, a pending row re-issued, or nothing (confirmed). */
  upsert: [{ id: '55555555-5555-4555-8555-555555555555', inserted: true }] as { id: string; inserted: boolean }[],
  /** What the confirm update / unsubscribe delete answer. */
  spent: [] as { id: string; email_sha256: string }[],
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

vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'https://app.local' }))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: input.action, tenantId: input.tenantId, resource: input.resource, meta: input.meta })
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
    if (q.text.startsWith('insert into ops.rate_limit_bucket')) {
      const key = q.values[0] as string
      const n = (h.taken.get(key) ?? 0) + 1
      h.taken.set(key, n)
      return [{ tokens: n }]
    }
    if (q.text.startsWith('insert into core.prices_subscriber')) return h.upsert
    if (q.text.startsWith('update core.prices_subscriber') || q.text.startsWith('delete from core.prices_subscriber')) return h.spent
    return []
  },
  asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) => fn({ execute: async () => [] }),
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
  toIso: (v: unknown) => (v == null ? null : String(v)),
}))

vi.mock('@/lib/queries/auth/outbox', () => ({
  enqueueOutbox: async (m: { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }) => {
    h.outbox.push(m)
    return { outboxId: 'o1' }
  },
}))

const { subscribePricesAction, confirmPricesAction, unsubscribePricesAction } = await import('@/lib/actions/public/prices')

const IDLE = { status: 'idle' } as const
const EMAIL = 'rosalind.beck@cartwright.example'
const EMAIL_KEY = createHash('sha256').update(EMAIL).digest('hex')
const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const TOKEN = 'A'.repeat(43)

const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const subscribe = (over: Record<string, string> = {}) =>
  subscribePricesAction(IDLE, form({ email: 'Rosalind.Beck@Cartwright.example', website: '', locale: 'en', idempotencyKey: 'prices-key-0001', ...over }))
const confirm = (token = TOKEN) => confirmPricesAction(IDLE, form({ token, idempotencyKey: 'prices-confirm-0001' }))
const unsubscribe = (token = TOKEN) => unsubscribePricesAction(IDLE, form({ token, idempotencyKey: 'prices-unsub-0001' }))

const written = () => h.queried.filter((q) => q.text.startsWith('insert into core.prices_subscriber'))
const buckets = () => h.queried.filter((q) => q.text.startsWith('insert into ops.rate_limit_bucket')).map((q) => q.values[0])

beforeEach(() => {
  h.audited.length = 0
  h.queried.length = 0
  h.outbox.length = 0
  h.taken.clear()
  h.headers = new Map([['x-forwarded-for', '198.51.100.23']])
  h.upsert = [{ id: '55555555-5555-4555-8555-555555555555', inserted: true }]
  h.spent = []
})

describe('subscribe — "Check your inbox", whatever the address', () => {
  it('a new address: one pending row holding only hashes, one confirm mail with the true link, check_inbox', async () => {
    expect(await subscribe()).toEqual({ status: 'ok', code: 'check_inbox', ref: undefined })
    const [row] = written()
    expect(row).toBeDefined()
    const [id, email, emailSha256, locale, confirmSha256, ttl, unsubscribeSha256] = row!.values as string[]
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect([email, emailSha256, locale]).toEqual([EMAIL, EMAIL_KEY, 'en'])
    expect(confirmSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(unsubscribeSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(Number(ttl)).toBe(48)

    expect(h.outbox).toHaveLength(1)
    const mail = h.outbox[0]!
    expect(mail).toMatchObject({ to: EMAIL, template: 'prices.confirm', locale: 'en' })
    expect(Object.keys(mail.vars)).toEqual(['confirmUrl'])
    const link = /^https:\/\/app\.local\/en\/subscribe\/([A-Za-z0-9_-]{43})$/.exec(mail.vars.confirmUrl!)
    expect(link, mail.vars.confirmUrl).not.toBeNull()
    // The mail carries the token; the row only its hash.
    expect(sha(link![1]!)).toBe(confirmSha256)
    expect(JSON.stringify(row!.values)).not.toContain(link![1]!)
    expect(mail.idempotencyKey).toBe(`prices_confirm:55555555-5555-4555-8555-555555555555:${confirmSha256!.slice(0, 16)}`)
    expect(h.audited.find((a) => a.meta?.outcome === 'pending')).toMatchObject({
      action: 'public.prices.subscribe',
      tenantId: null,
      resource: 'prices_subscriber:55555555-5555-4555-8555-555555555555',
    })
  })

  it('a pending address in Turkish: a fresh link in Turkish, the same answer', async () => {
    h.upsert = [{ id: '66666666-6666-4666-8666-666666666666', inserted: false }]
    expect(await subscribe({ locale: 'tr' })).toMatchObject({ status: 'ok', code: 'check_inbox' })
    expect(h.outbox[0]).toMatchObject({ template: 'prices.confirm', locale: 'tr' })
    expect(h.outbox[0]!.vars.confirmUrl).toMatch(/^https:\/\/app\.local\/tr\/subscribe\//)
    expect(h.audited.some((a) => a.meta?.outcome === 'link_reissued')).toBe(true)
  })

  it('a confirmed address: the same answer, and nothing is sent', async () => {
    const fresh = await subscribe()
    h.outbox.length = 0
    h.upsert = []
    expect(await subscribe({ idempotencyKey: 'prices-key-0002' })).toEqual(fresh)
    expect(h.outbox).toHaveLength(0)
    expect(h.audited.some((a) => a.meta?.outcome === 'already_confirmed')).toBe(true)
  })

  it('reads nothing about anybody: no account, no application, no organisation', async () => {
    await subscribe()
    expect(h.queried.filter((q) => /auth\."user"|waitlist_entry|core\.tenant|auth\.member|core\.lead/.test(q.text))).toEqual([])
  })

  it('a malformed address is the one answer that is not check_inbox: the field, nothing written', async () => {
    const r = await subscribe({ email: 'not an address' })
    expect(r.status).toBe('invalid')
    expect(written()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
  })
})

describe('no CAPTCHA: the network, the honeypot, the address — always the same answer', () => {
  it('counts against the client’s /24; past ten an hour, check_inbox with nothing written or sent', async () => {
    const person = await subscribe()
    expect(buckets()[0]).toBe('public.prices:198.51.100.0')
    h.taken.set('public.prices:198.51.100.0', 10)
    h.queried.length = 0
    h.outbox.length = 0
    expect(await subscribe({ idempotencyKey: 'prices-key-0003' })).toEqual(person)
    expect(written()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
    expect(h.audited.some((a) => a.action === 'public.prices.subscribe' && a.meta?.outcome === 'network_limited')).toBe(true)
  })

  it('a filled honeypot: the same answer, one audit row saying so, nothing else', async () => {
    const person = await subscribe()
    h.queried.length = 0
    h.outbox.length = 0
    const script = await subscribe({ website: 'https://spam.example', idempotencyKey: 'prices-key-0004' })
    expect(script).toEqual(person)
    expect(written()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
    expect(h.audited.some((a) => a.meta?.outcome === 'honeypot')).toBe(true)
  })

  it('a fourth try from one address in a day: the same answer, nothing written or sent; the bucket is the hash', async () => {
    const first = await subscribe()
    expect(buckets()).toEqual(['public.prices:198.51.100.0', `public.prices.email:${EMAIL_KEY}`])
    h.taken.set(`public.prices.email:${EMAIL_KEY}`, 3)
    h.queried.length = 0
    h.outbox.length = 0
    expect(await subscribe({ idempotencyKey: 'prices-key-0005' })).toEqual(first)
    expect(written()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
    expect(buckets().join(' ')).not.toContain('cartwright')
    expect(h.audited.some((a) => a.meta?.outcome === 'email_limited')).toBe(true)
  })
})

describe('confirm — /subscribe/<token>, spent on the POST', () => {
  it('a live link confirms the row it names, by the hash of the token', async () => {
    h.spent = [{ id: '77777777-7777-4777-8777-777777777777', email_sha256: EMAIL_KEY }]
    expect(await confirm()).toMatchObject({ status: 'ok', code: 'prices_confirmed' })
    const q = h.queried.find((x) => x.text.startsWith('update core.prices_subscriber'))!
    expect(q.text).toMatch(/status = 'confirmed'.*confirm_token_sha256 = null.*where confirm_token_sha256 = \? and status = 'pending' and confirm_expires_at > ops\.now\(\)/)
    expect(q.values).toEqual([sha(TOKEN)])
    expect(h.audited.find((a) => a.meta?.outcome === 'confirmed')).toMatchObject({ action: 'public.prices.confirmed', resource: 'prices_subscriber:77777777-7777-4777-8777-777777777777' })
  })

  it('an unknown, used or expired link: one sentence, never a refusal; a token of the wrong shape reads nothing', async () => {
    expect(await confirm()).toMatchObject({ status: 'ok', code: 'prices_link_invalid' })
    h.queried.length = 0
    expect(await confirm('short')).toMatchObject({ status: 'ok', code: 'prices_link_invalid' })
    expect(h.queried.filter((q) => q.text.includes('prices_subscriber'))).toEqual([])
  })
})

describe('unsubscribe — /unsubscribe/<token>: the row goes, the audit keeps its hash', () => {
  it('deletes the row the token names and writes its address hash on the audit row', async () => {
    h.spent = [{ id: '88888888-8888-4888-8888-888888888888', email_sha256: EMAIL_KEY }]
    expect(await unsubscribe()).toMatchObject({ status: 'ok', code: 'prices_unsubscribed' })
    const q = h.queried.find((x) => x.text.startsWith('delete from core.prices_subscriber'))!
    expect(q.values).toEqual([sha(TOKEN)])
    expect(h.audited.find((a) => a.meta?.outcome === 'unsubscribed')).toMatchObject({
      action: 'public.prices.unsubscribed',
      resource: 'prices_subscriber:88888888-8888-4888-8888-888888888888',
      meta: { emailSha256: EMAIL_KEY },
    })
  })

  it('a token that names nothing: nothing changed, one sentence', async () => {
    expect(await unsubscribe()).toMatchObject({ status: 'ok', code: 'prices_link_invalid' })
    expect(h.audited.some((a) => a.action === 'public.prices.unsubscribed' && a.meta?.outcome === 'link_invalid')).toBe(true)
  })
})
