/* One address, with a reason, on the record (25 Sep 2026, founder answer Q-F2; ADR-0012; LP-3).

   /admin/users and /admin/orgs/[id] mask every email. `revealEmailAction` shows ONE person's
   address whole:

     · only for a seat holding `admin.users` — anyone else is refused, with a row, and nothing
       is read;
     · only with a reason of three to two hundred characters (`reveal_reason_required`), and
       the address is not read without one;
     · the reveal's row — the person and the reason — is written FIRST and is required: when it
       cannot be written the answer is `audit_unavailable` and carries no address;
     · the address is returned once and never stored: the idempotency store keeps the `ok`
       without it (`persist`, SEC-045), so a double submit is answered "done" with no address;
     · SECURITY-R2 SEC2-015 (founder Q10): twenty reveals an hour per operator — the twenty-first
       is refused `reveal_budget` before the address is read, and compliance is paged
       (`reveal_burst`) on the refusal;
     · debt #60 (0110): the person is found by id, the row is written, and only THEN is the address
       read — through `auth.email_reveal(id)` in the operator's staff transaction, the database's
       one staff door to a whole address, which refuses without that row (tests/db/staff-email-barrier).

   Pure TypeScript (tests/actions/** has no database): the session, the audit writer, the
   idempotency store and the address read are mocked. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Role } from '@/lib/auth/roles'

const TARGET = '44444444-4444-4444-8444-444444444444'
const h = vi.hoisted(() => ({
  audited: [] as Record<string, unknown>[],
  order: [] as string[],
  stored: [] as unknown[],
  reads: 0,
  auditFails: false,
  addresses: {} as Record<string, string>,
  taken: 0,
  paged: [] as string[],
}))
const session = {
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  name: 'Cem Bilgin',
  email: 'staff-ops-admin@te-staff.example',
  status: 'active' as const,
  locale: 'en' as const,
  organizationId: '33333333-3333-4333-8333-333333333333',
  organizationName: 'Exchange of AI',
  role: 'ops_admin' as Role,
  orgType: 'te_staff' as const,
  kybTier: 'T0' as const,
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.9',
}

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => session }))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: Record<string, unknown>) => {
    h.order.push(`audit:${String(input.action)}`)
    if (h.auditFails && input.required) throw Object.assign(new Error('audit_unavailable'), { code: 'audit_unavailable' })
    h.audited.push(input)
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T>(_key: string, _action: string, fn: () => Promise<T>, _scope?: unknown, options?: { persist?: (v: T) => T }) => {
    const value = await fn()
    h.stored.push(options?.persist ? options.persist(value) : value)
    return { replayed: false, value }
  },
}))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => async (_s: TemplateStringsArray, ...values: unknown[]) => {
    h.reads++
    h.order.push('read')
    const email = h.addresses[String(values[0])]
    return email ? [{ email }] : []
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

// The operator's staff transaction (lib/queries/admin/sql.ts): the find by id, then the reveal door.
vi.mock('@/lib/queries/admin/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('$'), values }),
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    const id = String(q.values[0])
    const email = h.addresses[id]
    if (q.text.includes('auth.email_reveal(')) {
      h.reads++
      h.order.push('read')
      return email ? [{ email }] : []
    }
    h.order.push('find')
    return email ? [{ id }] : []
  },
  asAdmin: async (_session: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
}))

// The operator's reveal bucket (lib/queries/auth/rate-limit.ts): twenty an hour.
vi.mock('@/lib/queries/auth/rate-limit', () => ({
  takeToken: async (key: string, limit: number) => {
    h.order.push(`budget:${key.split(':')[0]}`)
    h.taken++
    return { allowed: h.taken <= limit, remaining: Math.max(0, limit - h.taken), retryAfterMinutes: 60 }
  },
}))
vi.mock('@/lib/actions/admin/search', () => ({
  pageBurstOnce: async (_s: unknown, title: string) => {
    h.order.push(`page:${title}`)
    h.paged.push(title)
  },
}))

const { revealEmailAction } = await import('@/lib/actions/admin/users')
const IDLE = { status: 'idle' } as const

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  f.append('idempotencyKey', 'reveal-key-0001')
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

beforeEach(() => {
  h.audited = []
  h.order = []
  h.stored = []
  h.reads = 0
  h.auditFails = false
  h.addresses = { [TARGET]: 'northwind-owner@northwind.example' }
  h.taken = 0
  h.paged = []
  session.role = 'ops_admin'
})

describe('revealEmailAction', () => {
  it('writes the reason first, then answers with the address — once', async () => {
    const state = await revealEmailAction(IDLE, form({ userId: TARGET, reason: '  SUP-0002: owner locked out  ' }))
    expect(state).toEqual({ status: 'ok', code: 'revealed', ref: 'audit-1', value: 'northwind-owner@northwind.example' })
    // 0110: the reveal's row before the address is read, never after.
    expect(h.order).toEqual(['budget:admin.reveal_email', 'find', 'audit:admin.users.reveal_email', 'read', 'audit:admin.users.reveal_email'])
    expect(h.audited[0]).toMatchObject({
      action: 'admin.users.reveal_email',
      resource: `user:${TARGET}`,
      actorUserId: session.userId,
      required: true,
      meta: { reason: 'SUP-0002: owner locked out' },
    })
    // The reason is recorded; the address is not.
    expect(JSON.stringify(h.audited)).not.toContain('northwind-owner@northwind.example')
    // The idempotency store keeps the answer without the address.
    expect(h.stored).toEqual([{ status: 'ok', code: 'revealed', ref: 'audit-1' }])
  })

  it.each([['no reason', undefined], ['blank', '   '], ['too short', 'ab'], ['too long', 'x'.repeat(201)]])(
    'refuses %s with reveal_reason_required, and never reads the address',
    async (_label, reason) => {
      const state = await revealEmailAction(IDLE, form(reason === undefined ? { userId: TARGET } : { userId: TARGET, reason }))
      expect(state).toMatchObject({ status: 'refused', code: 'reveal_reason_required' })
      expect(state).not.toHaveProperty('value')
      expect(h.reads).toBe(0)
      expect(h.audited).toEqual([expect.objectContaining({ action: 'admin.users.reveal_email', meta: expect.objectContaining({ outcome: 'refused', reason: 'reveal_reason_required' }) })])
    },
  )

  it('answers not_found for a person who does not exist, with no reveal row', async () => {
    const state = await revealEmailAction(IDLE, form({ userId: '55555555-5555-4555-8555-555555555555', reason: 'SUP-0003' }))
    expect(state).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(h.audited.filter((a) => a.required)).toEqual([])
  })

  it('shows nothing when the reveal cannot be recorded', async () => {
    h.auditFails = true
    const state = await revealEmailAction(IDLE, form({ userId: TARGET, reason: 'SUP-0004' }))
    expect(state).toEqual({ status: 'error', code: 'audit_unavailable' })
    expect(JSON.stringify(state)).not.toContain('@northwind')
  })

  it('SEC2-015: the twenty-first reveal of the hour is refused reveal_budget before the address is read, and compliance is paged', async () => {
    for (let i = 0; i < 20; i++) {
      const ok = await revealEmailAction(IDLE, form({ userId: TARGET, reason: `SUP-${String(i).padStart(4, '0')}` }))
      expect(ok, `reveal ${i + 1}`).toMatchObject({ status: 'ok', code: 'revealed' })
    }
    expect(h.reads).toBe(20)
    const state = await revealEmailAction(IDLE, form({ userId: TARGET, reason: 'SUP-0021' }))
    expect(state).toMatchObject({ status: 'refused', code: 'reveal_budget' })
    expect(state).not.toHaveProperty('value')
    expect(h.reads).toBe(20)
    expect(h.paged).toEqual(['reveal_burst'])
    expect(h.audited.at(-1)).toMatchObject({ action: 'admin.users.reveal_email', meta: expect.objectContaining({ outcome: 'refused', reason: 'reveal_budget' }) })
  })

  it('a refused reason takes nothing from the budget', async () => {
    await revealEmailAction(IDLE, form({ userId: TARGET, reason: 'ab' }))
    expect(h.taken).toBe(0)
  })

  it('refuses a seat without admin.users, with a row, before anything is read', async () => {
    for (const role of ['desk', 'compliance', 'officer_ceo'] as const) {
      session.role = role
      const state = await revealEmailAction(IDLE, form({ userId: TARGET, reason: 'SUP-0005' }))
      expect(state, role).toMatchObject({ status: 'refused', code: 'permission_denied' })
    }
    expect(h.reads).toBe(0)
    expect(h.audited).toHaveLength(3)
  })
})
