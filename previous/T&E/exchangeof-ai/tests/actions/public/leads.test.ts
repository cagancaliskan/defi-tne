/* `submitLeadAction` (lib/actions/public/leads.ts) — /contact, signed out (Round 3 · Stage 6, lane B;
   plan Part 5a; founder, 10 Oct 2026).

     · one row, one receipt, `ok('received')` — for the waitlist, a question and a provider alike;
     · the receipt carries NO link, its key is `lead_received:<emailKey>:<UTC day>`, and its `{kind}`
       is words in the sender's language, never the code;
     · per network: `public.lead:<the /24>` — ten an hour — then `lead_limited`, nothing written;
     · the honeypot: the same `ok('received')`, an audit row saying `honeypot`, no row, no mail;
     · per address: `public.lead.email:<sha256>` — three a day — then the same `ok('received')`
       with nothing written or sent;
     · the same answer whether or not the address is known: nothing reads auth."user", the waitlist
       or an organisation;
     · a question needs its message; a name or company with a line break is invalid (SEC-039). */
import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }[],
  queried: [] as { text: string; values: unknown[] }[],
  outbox: [] as { to: string; template: string; locale: string; vars: Record<string, string>; idempotencyKey: string }[],
  /** Tokens already taken, by bucket key (the next take answers this + 1). */
  taken: new Map<string, number>(),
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
    if (q.text.startsWith('insert into core.lead')) return [{ id: '77777777-7777-4777-8777-777777777777' }]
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

const { submitLeadAction } = await import('@/lib/actions/public/leads')

const IDLE = { status: 'idle' } as const
const EMAIL = 'rosalind.beck@cartwright.example'
const EMAIL_KEY = createHash('sha256').update(EMAIL).digest('hex')

const send = (over: Record<string, string> = {}) => {
  const f = new FormData()
  const fields = {
    kind: 'contact',
    name: 'Rosalind Beck',
    email: 'Rosalind.Beck@Cartwright.example',
    company: 'Cartwright Analytics Ltd',
    interest: 'buy',
    message: '',
    website: '',
    locale: 'en',
    idempotencyKey: 'lead-key-0001',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return submitLeadAction(IDLE, f)
}
const rowsWritten = () => h.queried.filter((q) => q.text.startsWith('insert into core.lead'))
const buckets = () => h.queried.filter((q) => q.text.startsWith('insert into ops.rate_limit_bucket')).map((q) => q.values[0])

beforeEach(() => {
  h.audited.length = 0
  h.queried.length = 0
  h.outbox.length = 0
  h.taken.clear()
  h.headers = new Map([['x-forwarded-for', '198.51.100.23']])
})

describe('a message is received', () => {
  it('writes one row and sends one receipt with no link, and says received', async () => {
    expect(await send()).toMatchObject({ status: 'ok', code: 'received' })
    const [row] = rowsWritten()
    expect(row.values).toEqual(['contact', 'Rosalind Beck', EMAIL, 'Cartwright Analytics Ltd', 'buy', null, 'en'])
    expect(h.outbox).toHaveLength(1)
    const mail = h.outbox[0]
    expect(mail).toMatchObject({ to: EMAIL, template: 'lead.received', locale: 'en' })
    expect(Object.keys(mail.vars).sort()).toEqual(['kind', 'name'])
    expect(JSON.stringify(mail.vars)).not.toMatch(/https?:|\/\//)
    expect(mail.vars.kind).toBe('your message')
    expect(mail.idempotencyKey).toMatch(new RegExp(`^lead_received:${EMAIL_KEY}:\\d{4}-\\d{2}-\\d{2}$`))
    expect(h.audited.find((a) => a.meta?.outcome === 'received')).toMatchObject({
      action: 'public.lead.submit',
      tenantId: null,
      resource: 'lead:77777777-7777-4777-8777-777777777777',
      meta: { kind: 'contact', interest: 'buy' },
    })
  })

  it('the waitlist and a provider are the same door; the receipt names the waitlist in the sender’s language', async () => {
    expect(await send({ kind: 'waitlist', locale: 'tr', interest: 'provider', company: '' })).toMatchObject({ status: 'ok', code: 'received' })
    expect(rowsWritten()[0].values).toEqual(['waitlist', 'Rosalind Beck', EMAIL, null, 'provider', null, 'tr'])
    expect(h.outbox[0]).toMatchObject({ locale: 'tr', vars: { kind: 'Bekleme listesi talebiniz' } })
  })

  it('reads nothing about anybody: no account, no application, no organisation', async () => {
    await send()
    expect(h.queried.filter((q) => /auth\."user"|waitlist_entry|core\.tenant|auth\.member/.test(q.text))).toEqual([])
  })

  it('a question needs its message; with one it is kept as written', async () => {
    expect(await send({ interest: 'question' })).toMatchObject({ status: 'invalid', fields: { message: 'required' } })
    expect(rowsWritten()).toHaveLength(0)
    expect(await send({ interest: 'question', message: 'How does consent work?' })).toMatchObject({ status: 'ok' })
    expect(rowsWritten()[0].values[5]).toBe('How does consent work?')
  })

  it('refuses a line break in a name or a company, an unknown interest and a message over 2000 characters', async () => {
    expect((await send({ name: 'Rosalind\nBeck' })).status).toBe('invalid')
    expect((await send({ company: 'Cartwright\r\nLtd' })).status).toBe('invalid')
    expect((await send({ interest: 'everything' })).status).toBe('invalid')
    expect((await send({ message: 'x'.repeat(2001) })).status).toBe('invalid')
    expect(rowsWritten()).toHaveLength(0)
  })
})

describe('no CAPTCHA: the network, the honeypot, the address', () => {
  it('counts against the client’s /24, never the raw address, and refuses `lead_limited` past ten', async () => {
    await send()
    expect(buckets()[0]).toBe('public.lead:198.51.100.0')
    h.taken.set('public.lead:198.51.100.0', 10)
    h.queried.length = 0
    h.outbox.length = 0
    expect(await send()).toMatchObject({ status: 'refused', code: 'lead_limited' })
    expect(rowsWritten()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
    expect(h.audited.at(-1)).toMatchObject({ action: 'public.lead.submit', meta: { outcome: 'refused', reason: 'lead_limited' } })
  })

  it('a filled honeypot gets the same answer, one audit row saying so, and nothing else', async () => {
    const person = await send()
    h.queried.length = 0
    h.outbox.length = 0
    h.audited.length = 0
    const script = await send({ website: 'https://spam.example' })
    expect(script).toEqual(person)
    expect(rowsWritten()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
    expect(h.audited.some((a) => a.action === 'public.lead.submit' && a.meta?.outcome === 'honeypot')).toBe(true)
  })

  it('a fourth message from one address in a day: the same answer, nothing written or sent', async () => {
    const first = await send()
    h.taken.set(`public.lead.email:${EMAIL_KEY}`, 3)
    h.queried.length = 0
    h.outbox.length = 0
    const fourth = await send({ idempotencyKey: 'lead-key-0004' })
    expect(fourth).toEqual(first)
    expect(buckets()).toContain(`public.lead.email:${EMAIL_KEY}`)
    expect(rowsWritten()).toHaveLength(0)
    expect(h.outbox).toHaveLength(0)
  })

  it('the address bucket is keyed on the hash of the lower-cased address, never the address', async () => {
    await send()
    expect(buckets()).toEqual(['public.lead:198.51.100.0', `public.lead.email:${EMAIL_KEY}`])
    expect(buckets().join(' ')).not.toContain('cartwright')
  })
})
