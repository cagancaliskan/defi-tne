/* `addPayoutAccountAction` (lib/actions/onboarding/payout.ts) — onboarding step 4, the first
   trusted payout destination (08 §6).

   THE DEFECTS THIS PINS (Wave 0, 24 Sep 2026, second adversarial round):
     1. "Is this the first destination?" and the insert were two transactions, so two adds sent
        at the same moment both counted none and both skipped four eyes. Now the count and the
        insert are ONE transaction that first takes a per-tenant advisory lock; a second add
        waits, counts the first one's row, and goes down the four-eyes path.
     2. The TM4 alert was written to the organisation's OWN chain, which /register/audit prints
        to the organisation — the customer read that an alert had been raised about it. It goes
        to the platform chain now (tenantId null, the tenant named in the detail).
     3. An impersonated owner holds no `settings.payout.write` (lib/auth/access.ts): refused as
        `impersonation_refused`, audited, before anything is read.
     4. (round 3, verdict2-0 #3) The count read only ACTIVE accounts, so a retired destination
        made the organisation "first" again. Every destination counts now, retired ones too.
     5. (round 3) Any add that is not the first is FILED as the four-eyes request its
        sentence says it is ("the change is with compliance"), against the account that
        carries the reference, else the newest active, else the newest retired one. (round 4,
        verdict3-1 #7) and it answers `ok('payout_change_requested')` — a filed request is not
        a refusal, and the guard's outcome row reads ok.
     6. (round 3, verdict2-0 #4) TM4 is a real `compliance.tm_alert` row, written as staff —
        one open alert per organisation and reason — and the staff-chain audit names it.
   AND SECURITY-R1 (24 Sep 2026):
     7. SEC-011: the first add and every change request need a step-up in the last ten
        minutes — `step_up_required`, audited, nothing read.
     8. SEC-004: while a legal-name, jurisdiction or registration re-verification is pending
        (db/migrations/0044), nothing is added or requested: `identity_reverification_pending`,
        read inside the locked transaction, before TM4.
     9. SEC-034: the first add tells the organisation (`payout_change_applied`); a change
        request tells it (`payout_change_requested`) and the staff who approve
        (`four_eyes_requested`, holding `compliance.payout_destination.approve`).
   No database: the SQL seam is scripted, each statement recognised by its own text, and every
   `asStaff` call is counted as one transaction. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SystemClock } from '@/lib/clock'

type Audited = { tenantId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }

const h = vi.hoisted(() => ({
  audited: [] as { tenantId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }[],
  statements: [] as { text: string; values: unknown[]; tx: number }[], // one per statement, tagged with its transaction
  transactions: 0,
  tenant: { display_name: 'Northwind Systems Inc', jurisdiction: 'US' } as Record<string, string> | null,
  /** The organisation's destinations, as the action reads them: active first, newest first. */
  accounts: [] as { id: string; ref: string; holder: string; jurisdiction: string | null; active: boolean }[],
  /** An open TM4 alert for this organisation and reason, or none. */
  openAlert: null as string | null,
  /** Open, unapproved requests on the target account. */
  openRequests: [] as string[],
  /** A pending identity re-verification (0044) for the organisation. */
  identityPending: false,
  notices: [] as Record<string, unknown>[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Dana Whitfield',
    email: 'northwind-owner@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind Systems Inc',
    role: 'owner' as string,
    orgType: 'customer',
    kybTier: 'T1',
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.7',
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

vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: Audited) => {
    h.audited.push({ tenantId: input.tenantId, action: input.action, resource: input.resource, meta: input.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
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
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/auth/sql', () => {
  const answer = (q: { text: string; values: unknown[] }) => {
    h.statements.push({ ...q, tx: h.transactions })
    if (q.text.includes('from core.tenant t where t.id')) return h.tenant ? [h.tenant] : []
    if (q.text.includes('from compliance.kyb_check k')) return h.identityPending ? [{ id: 'kyb-1' }] : []
    if (q.text.includes("from core.tenant where org_type = 'te_staff'")) return [{ id: '77777777-0000-4000-8000-000000000000' }]
    if (q.text.includes('from compliance.trusted_payout_account p')) return h.accounts
    if (q.text.includes('compliance.open_alert_id(')) return [{ id: h.openAlert ?? null }]
    if (q.text.startsWith('insert into compliance.tm_alert')) return [{ id: '66666666-6666-4666-8666-666666666666' }]
    if (q.text.includes('from ops.four_eyes_action f')) return h.openRequests.map((id) => ({ id }))
    if (q.text.startsWith('insert into ops.four_eyes_action')) return [{ id: '88888888-8888-4888-8888-888888888888' }]
    if (q.text.includes('insert into compliance.trusted_payout_account')) {
      return [{ id: '55555555-5555-4555-8555-555555555555', first_settlement_hold_until: '2026-09-15 09:00:00+00' }]
    }
    return []
  }
  return {
    raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
    rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => answer(q),
    asStaff: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      h.transactions++
      return fn({ execute: async (q: { text: string; values: unknown[] }) => answer(q) })
    },
    toIso: (v: unknown) => (v === null || v === undefined ? null : String(v)),
  }
})

vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: Record<string, unknown>) => {
    h.notices.push(n)
    return { queued: 1, failed: 0 }
  },
}))

const { addPayoutAccountAction } = await import('@/lib/actions/onboarding/payout')

const IDLE = { status: 'idle' } as const
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const add = (over: Record<string, string> = {}) =>
  addPayoutAccountAction(IDLE, form({ idempotencyKey: 'idem-key-0001', accountHolderName: 'Northwind Systems Inc', bankJurisdiction: 'us', accountReference: 'acct-0001', ...over }))

const texts = () => h.statements.map((s) => s.text)

beforeEach(() => {
  h.audited.length = 0
  h.statements.length = 0
  h.transactions = 0
  h.tenant = { display_name: 'Northwind Systems Inc', jurisdiction: 'US' }
  h.accounts = []
  h.openAlert = null
  h.openRequests = []
  h.identityPending = false
  h.notices.length = 0
  h.session.role = 'owner'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().iso()
})

const ACTIVE = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ref: 'acct-on-file', holder: 'Northwind Systems Inc', jurisdiction: 'US', active: true }
const RETIRED = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', ref: 'acct-retired', holder: 'Northwind Systems Inc', jurisdiction: 'US', active: false }
const REQUEST = '88888888-8888-4888-8888-888888888888'
const ALERT = '66666666-6666-4666-8666-666666666666'

const inserted = (prefix: string) => h.statements.filter((s) => s.text.startsWith(prefix))

describe('the first destination: one transaction, one tenant at a time', () => {
  it('locks the tenant, counts and inserts inside ONE transaction, lock first', async () => {
    expect(await add()).toMatchObject({ status: 'ok', code: 'payout_added' })
    expect(h.transactions).toBe(1)
    expect(new Set(h.statements.map((s) => s.tx))).toEqual(new Set([1]))
    const all = texts()
    const iLock = all.findIndex((t) => t.includes('pg_advisory_xact_lock'))
    const iCount = all.findIndex((t) => t.includes('from compliance.trusted_payout_account p'))
    const iInsert = all.findIndex((t) => t.startsWith('insert into compliance.trusted_payout_account'))
    expect(iLock).toBe(0)
    expect(iCount).toBeGreaterThan(iLock)
    expect(iInsert).toBeGreaterThan(iCount)
    // The lock is per tenant, on the key 0905's insert trigger takes: the canonical uuid text.
    expect(all[iLock]).toContain(`hashtextextended('payout_first:' || ?::uuid::text, 0)`)
    expect(h.statements[iLock].values).toEqual([h.session.organizationId])
    expect(h.audited.find((a) => a.action === 'onboarding.payout.add')?.meta).toMatchObject({ first: true, bankJurisdiction: 'US' })
  })

  it('counts EVERY destination, retired ones too, and never re-activates one on conflict', async () => {
    await add()
    const count = texts().find((t) => t.includes('from compliance.trusted_payout_account p')) as string
    expect(count).toContain('where p.tenant_id = ?::uuid')
    expect(count).not.toContain('and p.active')
    // A reactivation is a four-eyes change (0902/0903): the first add has no `on conflict … active = true`.
    expect(inserted('insert into compliance.trusted_payout_account')[0].text).not.toContain('on conflict')
  })
})

describe('any other add is a four-eyes request, and is filed as one (08 §6)', () => {
  it('an organisation with an active destination: nothing inserted, a request against that account', async () => {
    h.accounts = [ACTIVE]
    h.openRequests = ['99999999-9999-4999-8999-999999999999']
    expect(await add()).toMatchObject({ status: 'ok', code: 'payout_change_requested' })
    expect(inserted('insert into compliance.trusted_payout_account')).toHaveLength(0)
    const req = inserted('insert into ops.four_eyes_action')
    expect(req).toHaveLength(1)
    const [subject, requestedBy, payload] = req[0].values as [string, string, string]
    expect(subject).toBe(`payout_account:${ACTIVE.id}`)
    expect(requestedBy).toBe(h.session.userId)
    expect(JSON.parse(payload)).toEqual({
      processor_ref: 'acct-0001', holder: 'Northwind Systems Inc', jurisdiction: 'US', from_ref: ACTIVE.ref,
      supersedes: ['99999999-9999-4999-8999-999999999999'],
    })
    // Counted, requested and filed in the one locked transaction (the staff read for the
    // four-eyes notice comes after it, in its own).
    const filing = h.statements.filter((st) => !st.text.includes("org_type = 'te_staff'"))
    expect(new Set(filing.map((st) => st.tx))).toEqual(new Set([1]))
    const own = h.audited.filter((a) => a.tenantId === h.session.organizationId)
    expect(own.map((a) => a.action)).toEqual(['onboarding.payout.change_requested', 'onboarding.payout.add'])
    expect(own[0].resource).toBe(`four_eyes_action:${REQUEST}`)
    // A filed request is a success, and its outcome row says so (round 4, verdict3-1 #7).
    expect(own[1].meta).toEqual({ outcome: 'ok' })
    // The references stay out of the log.
    expect(JSON.stringify(h.audited)).not.toContain('acct-0001')
  })

  it('an organisation whose only destination is retired is not "first": the request re-opens that account', async () => {
    h.accounts = [RETIRED]
    expect(await add()).toMatchObject({ status: 'ok', code: 'payout_change_requested' })
    expect(inserted('insert into compliance.trusted_payout_account')).toHaveLength(0)
    const [subject, , payload] = inserted('insert into ops.four_eyes_action')[0].values as [string, string, string]
    expect(subject).toBe(`payout_account:${RETIRED.id}`)
    expect(JSON.parse(payload)).toMatchObject({ processor_ref: 'acct-0001', from_ref: RETIRED.ref })
  })

  it('a reference one of its accounts already carries targets that account, so the apply cannot collide', async () => {
    h.accounts = [ACTIVE, RETIRED]
    await add({ accountReference: RETIRED.ref })
    const [subject, , payload] = inserted('insert into ops.four_eyes_action')[0].values as [string, string, string]
    expect(subject).toBe(`payout_account:${RETIRED.id}`)
    expect(JSON.parse(payload)).toMatchObject({ processor_ref: RETIRED.ref, from_ref: RETIRED.ref })
  })

  it('the destination already on file, unchanged, is not a change: nothing is written', async () => {
    h.accounts = [ACTIVE]
    expect(await add({ accountReference: ACTIVE.ref })).toMatchObject({ status: 'ok', code: 'payout_on_file' })
    expect(inserted('insert into')).toHaveLength(0)
  })
})

describe('TM4: refused, and the alert is compliance’s', () => {
  it('a holder that is not the organisation is refused, nothing is inserted, and the alert is on the platform chain', async () => {
    expect(await add({ accountHolderName: 'Someone Else Ltd' })).toMatchObject({ status: 'refused', code: 'payout_name_mismatch' })
    expect(texts().some((t) => t.startsWith('insert into compliance.trusted_payout_account'))).toBe(false)
    expect(texts().some((t) => t.startsWith('insert into ops.four_eyes_action'))).toBe(false)
    const alerts = h.audited.filter((a) => a.action === 'compliance.tm_alert')
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({
      tenantId: null,
      resource: `tm_alert:${ALERT}`,
      meta: { rule: 'TM4', reason: 'holder_name_mismatch', tenantId: h.session.organizationId, alertId: ALERT, raised: true },
    })
    // The organisation's own chain holds the refusal it was shown, and no alert.
    const own = h.audited.filter((a) => a.tenantId === h.session.organizationId)
    expect(own.map((a) => a.action)).toEqual(['onboarding.payout.add'])
    expect(own[0].meta).toMatchObject({ outcome: 'refused', reason: 'payout_name_mismatch' })
  })

  it('the alert is a `compliance.tm_alert` row (rule TM4, the organisation, the reason), written in the locked transaction', async () => {
    await add({ accountHolderName: 'Someone Else Ltd' })
    const row = inserted('insert into compliance.tm_alert')
    expect(row).toHaveLength(1)
    expect(row[0].text).toContain(`values ('TM4'::compliance.tm_rule, ?::uuid, jsonb_build_object('reason', ?::text))`)
    expect(row[0].values).toEqual([h.session.organizationId, 'holder_name_mismatch'])
    expect(h.transactions).toBe(1)
    const tm4Lock = h.statements.find((s) => s.text.includes(`hashtextextended('tm4:'`))
    expect(tm4Lock?.values).toEqual([h.session.organizationId])
  })

  it('an alert already open for the same organisation and reason is joined, not doubled', async () => {
    h.openAlert = '12121212-1212-4212-8212-121212121212'
    await add({ accountHolderName: 'Someone Else Ltd' })
    expect(inserted('insert into compliance.tm_alert')).toHaveLength(0)
    // The dedupe asks the 0907 definer, which reads the undisposed TM4 alerts; the table is compliance's.
    const open = h.statements.find((s) => s.text.includes('compliance.open_alert_id(')) as { text: string; values: unknown[] }
    expect(open.text).toContain("compliance.open_alert_id('TM4'")
    expect(open.text).toContain("'reason'")
    expect(open.values).toEqual([h.session.organizationId, 'holder_name_mismatch'])
    expect(h.audited.find((a) => a.action === 'compliance.tm_alert')).toMatchObject({
      resource: 'tm_alert:12121212-1212-4212-8212-121212121212',
      meta: { alertId: '12121212-1212-4212-8212-121212121212', raised: false },
    })
  })

  it('a jurisdiction that is not the organisation’s is the same refusal, with its own reason', async () => {
    expect(await add({ bankJurisdiction: 'ky' })).toMatchObject({ status: 'refused', code: 'payout_name_mismatch' })
    expect(h.audited.find((a) => a.action === 'compliance.tm_alert')).toMatchObject({ tenantId: null, meta: { reason: 'jurisdiction_mismatch', declaredJurisdiction: 'KY' } })
    expect(inserted('insert into compliance.tm_alert')[0].values).toEqual([h.session.organizationId, 'jurisdiction_mismatch'])
  })
})

describe('who may add', () => {
  it('an impersonated owner is `impersonation_refused` before anything is read, and audited as such', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    expect(await add()).toMatchObject({ status: 'refused', code: 'impersonation_refused', detail: 'settings.payout.write' })
    expect(h.statements).toHaveLength(0)
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({
      tenantId: h.session.organizationId,
      action: 'onboarding.payout.add',
      meta: { reason: 'impersonation_refused', permission: 'settings.payout.write', impersonatedBy: '77777777-7777-4777-8777-777777777777' },
    })
  })

  it('a seat without the verb is `permission_denied`', async () => {
    h.session.role = 'finance'
    expect(await add()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.statements).toHaveLength(0)
  })
})

/* Round 4 (verdict3-1 #8). This action raises TM4 for a holder that is not the organisation
   (`holder_name_mismatch`) as well as for a foreign account (`jurisdiction_mismatch`), and
   /compliance/tm names the alert by `tm.ruleShort.TM4` and explains it by
   `states.tmRule.TM4` — which said "payout jurisdiction mismatch" only, so a holder-name alert
   read as a jurisdiction one. And Turkish said "yargı yetkisi" on compliance's pages where
   onboarding, the form the customer filled in, says "ülke". */
describe('the TM4 texts name both reasons, and Turkish says "ülke"', () => {
  const load = (locale: 'en' | 'tr', ns: string) => JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${ns}.json`), 'utf8')) as Record<string, Record<string, Record<string, string>>>

  it('the short name and the rule sentence say holder or jurisdiction, in both locales', () => {
    const en = load('en', 'compliance')
    const tr = load('tr', 'compliance')
    expect(en.tm.ruleShort.TM4).toBe('payout holder or jurisdiction mismatch')
    expect(tr.tm.ruleShort.TM4).toBe('ödeme hesabı sahibi ya da ülkesi uyuşmuyor')
    expect(en.states.tmRule.TM4).toMatch(/holder/)
    expect(en.states.tmRule.TM4).toMatch(/jurisdiction/)
    expect(tr.states.tmRule.TM4).toMatch(/sahibi/)
    expect(tr.states.tmRule.TM4).toMatch(/ülke/)
  })

  it('no Turkish message in onboarding, compliance or register says "yargı" for a jurisdiction', () => {
    const flat = (t: unknown): string[] => (typeof t === 'string' ? [t] : Object.values(t as Record<string, unknown>).flatMap(flat))
    for (const ns of ['onboarding', 'compliance', 'register']) {
      for (const v of flat(load('tr', ns))) expect(v, `${ns}: ${v}`).not.toMatch(/yargı/i)
    }
  })
})


describe('SEC-011: a step-up in the last ten minutes', () => {
  it('none: `step_up_required`, nothing read, and the refusal is audited on the organisation’s chain', async () => {
    h.session.stepUpAt = null
    expect(await add()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.statements).toHaveLength(0)
    expect(h.audited).toEqual([
      expect.objectContaining({ tenantId: h.session.organizationId, action: 'onboarding.payout.add', meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } }),
    ])
  })

  it('stale: refused the same way', async () => {
    h.session.stepUpAt = '2020-01-01T00:00:00.000Z'
    expect(await add()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.statements).toHaveLength(0)
  })
})

describe('SEC-004: no destination moves while the identity TM4 reads is under review', () => {
  it('the first add: `identity_reverification_pending`, nothing inserted, no TM4 alert', async () => {
    h.identityPending = true
    expect(await add()).toMatchObject({ status: 'refused', code: 'identity_reverification_pending' })
    expect(inserted('insert into')).toHaveLength(0)
    expect(h.audited.some((a) => a.action === 'compliance.tm_alert')).toBe(false)
  })

  it('a change request: the same, no request filed', async () => {
    h.identityPending = true
    h.accounts = [ACTIVE]
    expect(await add()).toMatchObject({ status: 'refused', code: 'identity_reverification_pending' })
    expect(inserted('insert into ops.four_eyes_action')).toHaveLength(0)
  })

  it('reads the three events TM4 depends on, in the locked transaction, before TM4', async () => {
    h.identityPending = true
    await add({ accountHolderName: 'Someone Else Ltd' })
    const read = h.statements.find((st) => st.text.includes('from compliance.kyb_check k')) as { text: string; values: unknown[]; tx: number }
    expect(read.text).toContain("k.status = 'pending'")
    expect(read.text).toContain("k.event_trigger in ('legal_name_change', 'jurisdiction_change', 'registration_change', 'identity_change')")
    expect(read.values).toEqual([h.session.organizationId])
    expect(read.tx).toBe(1)
    expect(h.statements.findIndex((st) => st.text.includes('pg_advisory_xact_lock'))).toBeLessThan(h.statements.indexOf(read))
    // Refused before the holder was compared: no TM4 alert for a name under review.
    expect(inserted('insert into compliance.tm_alert')).toHaveLength(0)
  })
})

describe('SEC-034: who is told', () => {
  it('the first add tells the organisation, against its audit row', async () => {
    await add()
    expect(h.notices).toEqual([
      expect.objectContaining({ event: 'payout_change_applied', tenantId: h.session.organizationId, actorUserId: h.session.userId }),
    ])
    expect(h.notices[0].auditRowId).toMatch(/^audit-/)
  })

  it('a change request tells the organisation and the staff who approve it', async () => {
    h.accounts = [ACTIVE]
    await add()
    expect(h.notices.map((n) => n.event)).toEqual(['payout_change_requested', 'four_eyes_requested'])
    expect(h.notices[1]).toMatchObject({
      tenantId: '77777777-0000-4000-8000-000000000000',
      meta: { permission: 'compliance.payout_destination.approve', kind: 'payout_destination_change', subjectRef: `four_eyes_action:${REQUEST}` },
    })
  })

  it('a refusal tells nobody', async () => {
    await add({ accountHolderName: 'Someone Else Ltd' })
    expect(h.notices).toHaveLength(0)
  })
})
