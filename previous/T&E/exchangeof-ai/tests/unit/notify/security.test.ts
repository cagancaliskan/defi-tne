/* SECURITY-R1 SEC-034: security notices (lib/notify/security.ts).

   What is pinned: the event decides the audience, each recipient gets one outbox row in their
   own locale keyed by the audit row, the mail carries the names the database knows, and a
   failure never reaches the caller. The reads and the outbox are injected; the two modules
   that would open a database are replaced so importing the file opens nothing. */
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: () => {
    throw new Error('tests/unit: no database')
  },
  raw: () => ({}),
  rows: async () => [],
}))
vi.mock('@/lib/queries/auth/outbox', () => ({
  enqueueOutbox: async () => {
    throw new Error('tests/unit: no outbox')
  },
}))

const { MAIL_TEMPLATES } = await import('@/adapters/mock/templates')
const { SECURITY_EVENTS, noticeKey, notifySecurity } = await import('@/lib/notify/security')
type NotifyDeps = import('@/lib/notify/security').NotifyDeps
type Seat = import('@/lib/notify/security').Seat
type OutboxMessage = import('@/lib/queries/auth/outbox').OutboxMessage

const ORG = '22222222-2222-4222-8222-222222222222'
const people = {
  ada: { userId: 'u-ada', name: 'Ada Owner', email: 'ada@northwind.example', locale: 'en' as const },
  bea: { userId: 'u-bea', name: 'Bea Admin', email: 'bea@northwind.example', locale: 'tr' as const },
  cem: { userId: 'u-cem', name: 'Cem Finance', email: 'cem@northwind.example', locale: 'tr' as const },
  dev: { userId: 'u-dev', name: 'Dev Viewer', email: 'dev@northwind.example', locale: 'en' as const },
}
const SEATS: Seat[] = [
  { ...people.ada, role: 'owner' },
  { ...people.bea, role: 'admin' },
  { ...people.cem, role: 'finance' },
  { ...people.dev, role: 'viewer' },
]

function harness(over: Partial<NotifyDeps> = {}) {
  const sent: OutboxMessage[] = []
  const deps: NotifyDeps = {
    people: async (ids) => Object.values(people).filter((p) => ids.includes(p.userId)),
    seats: async () => SEATS,
    orgName: async () => 'Northwind Systems Inc',
    enqueue: async (msg) => {
      sent.push(msg)
      return { outboxId: `o-${sent.length}` }
    },
    nowIso: () => '2026-09-24T09:00:00.000Z',
    ...over,
  }
  return { deps, sent }
}

describe('the event table', () => {
  it('names only templates the catalogue holds', () => {
    const ids = new Set(MAIL_TEMPLATES.map((t) => t.id))
    for (const [event, spec] of Object.entries(SECURITY_EVENTS)) expect(ids.has(spec.template), `${event} → ${spec.template}`).toBe(true)
  })
})

describe('notifySecurity', () => {
  it('tells the person alone about their own sign-in, in their locale, keyed by the audit row', async () => {
    const { deps, sent } = harness()
    const r = await notifySecurity(
      { event: 'new_sign_in', tenantId: ORG, subjectUserId: 'u-bea', actorUserId: 'u-bea', auditRowId: 'a-1', meta: { device: 'Firefox, Linux' } },
      deps,
    )
    expect(r).toEqual({ queued: 1, failed: 0 })
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({
      to: 'bea@northwind.example',
      template: 'security.new_sign_in',
      locale: 'tr',
      idempotencyKey: 'sec:a-1:u-bea',
    })
    expect(sent[0].vars).toMatchObject({ name: 'Bea Admin', device: 'Firefox, Linux', time: '24 Sep 2026 09:00 UTC' })
  })

  it('tells the subject, the owners and the admins about a seat change — and nobody else', async () => {
    const { deps, sent } = harness()
    await notifySecurity({ event: 'member_removed', tenantId: ORG, subjectUserId: 'u-dev', actorUserId: 'u-ada', auditRowId: 'a-2' }, deps)
    expect(sent.map((m) => m.to).sort()).toEqual(['ada@northwind.example', 'bea@northwind.example', 'dev@northwind.example'])
    for (const m of sent) {
      expect(m.idempotencyKey).toMatch(/^sec:a-2:u-/)
      expect(m.vars).toMatchObject({ orgName: 'Northwind Systems Inc', memberName: 'Dev Viewer', actorName: 'Ada Owner' })
    }
    expect(sent.find((m) => m.to === 'bea@northwind.example')?.vars.name).toBe('Bea Admin')
  })

  it('tells owners, admins and finance about a payout destination change', async () => {
    const { deps, sent } = harness()
    await notifySecurity({ event: 'payout_change_requested', tenantId: ORG, subjectUserId: null, actorUserId: 'u-bea', auditRowId: 'a-3' }, deps)
    expect(sent.map((m) => m.to).sort()).toEqual(['ada@northwind.example', 'bea@northwind.example', 'cem@northwind.example'])
  })

  it('sends a four-eyes request to the holders of the approving verb', async () => {
    const staff: Seat[] = [
      { userId: 's-1', name: 'Head', email: 'head@te.example', locale: 'en', role: 'head_compliance' },
      { userId: 's-2', name: 'Desk', email: 'desk@te.example', locale: 'en', role: 'desk' },
    ]
    const { deps, sent } = harness({ seats: async () => staff })
    const { PERMS } = await import('@/lib/auth/roles')
    const verb = PERMS.head_compliance.find((p) => !PERMS.desk.includes(p))
    expect(verb).toBeDefined()
    await notifySecurity(
      {
        event: 'four_eyes_requested',
        tenantId: 'te-org',
        subjectUserId: null,
        actorUserId: null,
        auditRowId: 'a-4',
        meta: { permission: verb as string, kind: 'payout_account_change', subjectRef: 'tenant:x' },
      },
      deps,
    )
    expect(sent.map((m) => m.to)).toEqual(['head@te.example'])
    expect(sent[0].template).toBe('four_eyes.requested')
    expect(sent[0].vars).toMatchObject({ kind: 'payout_account_change', subjectRef: 'tenant:x' })
    expect(sent[0].vars).not.toHaveProperty('permission')
  })

  it('never throws: a failed read answers failed, a failed enqueue is counted per recipient', async () => {
    const broken = harness({
      seats: async () => {
        throw new Error('db down')
      },
    })
    await expect(
      notifySecurity({ event: 'member_joined', tenantId: ORG, subjectUserId: 'u-dev', actorUserId: null, auditRowId: 'a-5' }, broken.deps),
    ).resolves.toEqual({ queued: 0, failed: 1 })

    let calls = 0
    const flaky = harness({
      enqueue: async () => {
        calls++
        if (calls === 1) throw new Error('outbox down')
        return { outboxId: 'o' }
      },
    })
    await expect(
      notifySecurity({ event: 'org_identity_changed', tenantId: ORG, subjectUserId: null, actorUserId: 'u-ada', auditRowId: 'a-6' }, flaky.deps),
    ).resolves.toEqual({ queued: 1, failed: 1 })
  })

  it('keys a notice without an audit row by its content and instant, so two notices never share a row', () => {
    const base = { event: 'password_changed' as const, tenantId: null, subjectUserId: 'u-ada', actorUserId: 'u-ada', auditRowId: null }
    const a = noticeKey(base, 'u-ada', '2026-09-24T09:00:00.000Z')
    expect(a).toMatch(/^sec:noaudit:[0-9a-f]{24}:u-ada$/)
    expect(noticeKey(base, 'u-ada', '2026-09-24T09:00:00.000Z')).toBe(a)
    expect(noticeKey({ ...base, event: 'sessions_ended' }, 'u-ada', '2026-09-24T09:00:00.000Z')).not.toBe(a)
    expect(noticeKey({ ...base, auditRowId: 'a-7' }, 'u-ada', '2026-09-24T09:00:00.000Z')).toBe('sec:a-7:u-ada')
  })

  it('does not mail a person-only event to the organisation', async () => {
    const { deps, sent } = harness()
    await notifySecurity({ event: 'account_suspended', tenantId: ORG, subjectUserId: 'u-dev', actorUserId: 'u-ada', auditRowId: 'a-8' }, deps)
    expect(sent.map((m) => m.to)).toEqual(['dev@northwind.example'])
  })
})
