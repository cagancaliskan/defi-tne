/* `requestPayoutChangeAction` (lib/actions/register/payout.ts; Wave 0, 24 Sep 2026) through
   `guardedRegister()` with the database replaced by a scripted transaction (the technique
   tests/actions/index/actions.test.ts uses).

   The request is where a payout change starts, and it is the organisation's OWNER's alone
   (`settings.payout.write`). It used to be keyed `tenant:<tenantId>:payout:<ref>` — a subject
   compliance never read — and to carry nothing compliance applied. Pinned here:
     · owner only;
     · the account is this organisation's ACTIVE account, or it is `payout_no_account`;
     · TM4: the holder and jurisdiction are the organisation's own, or it is refused and alerted —
       a real `compliance.tm_alert` row written as staff (round 3, verdict2-0 #4), one open per
       organisation and reason, and its audit row on the platform chain;
     · a reference already on another of its accounts is `payout_reference_in_use`;
     · the row is `payout_account:<id>` with the payload compliance will apply — new reference,
       holder, jurisdiction, the reference it replaces, and the still-open requests it replaces.
   Against a real Postgres, end to end with compliance's apply: tests/db/four-eyes.test.ts.

   AND SECURITY-R1 (24 Sep 2026): a step-up in the last ten minutes (SEC-011,
   `step_up_required` — thrown as this guard's own refusal so it is audited, not the bare
   `permission_denied` a `NotPermitted` gets here); no request while a legal-name, jurisdiction
   or registration re-verification is pending (SEC-004, `identity_reverification_pending`); the
   organisation and the approving staff are told (SEC-034). */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SystemClock } from '@/lib/clock'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[]; as: 'tenant' | 'staff' }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  current: 'tenant' as 'tenant' | 'staff',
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
    kybTier: 'T2',
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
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

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database')
  },
  authSql: () => {
    throw new Error('no database')
  },
  migratorSql: () => {
    throw new Error('no database')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string; orgType: string; role: string; kybTier: string; userId: string }) => ({
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, tenantId: i.tenantId, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params, as: h.current })
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
    return []
  }
  const tx = { execute: async (q: unknown) => run(q as never) }
  return {
    ...actual,
    asRegisterTenant: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => {
      h.current = 'tenant'
      return fn(tx)
    },
    asRegisterStaff: async (fn: (t: unknown) => Promise<unknown>) => {
      h.current = 'staff'
      return fn(tx)
    },
    rows: async (_tx: unknown, q: unknown) => run(q as never),
    one: async (_tx: unknown, q: unknown) => run(q as never)[0] ?? null,
  }
})

vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: Record<string, unknown>) => {
    h.notices.push(n)
    return { queued: 1, failed: 0 }
  },
}))

const { requestPayoutChangeAction } = await import('@/lib/actions/register/payout')

const KEY = 'idem-key-0001'
const ACCOUNT = '44444444-4444-4444-8444-444444444444'
const OPEN = '99999999-9999-4999-8999-999999999999'
const NEW_ID = '33333333-3333-4333-8333-333333333333'
const ALERT = '66666666-6666-4666-8666-666666666666'
const IDLE = { status: 'idle' } as const

const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const ask = (over: Record<string, string> = {}) =>
  requestPayoutChangeAction(
    IDLE,
    form({ idempotencyKey: KEY, locale: 'en', accountId: ACCOUNT, accountHolderName: 'Northwind Systems Inc', bankJurisdiction: 'us', accountReference: 'acct-new', note: 'new bank', ...over }),
  )

/** The organisation, its account (or none), and whether the reference is already taken. */
function world(o: { account?: string | null; inUse?: boolean; open?: string[]; openAlert?: string } = {}) {
  respond((t) => (t.startsWith('select display_name, jurisdiction from core.tenant') ? [{ display_name: 'Northwind Systems Inc', jurisdiction: 'US' }] : undefined))
  respond((t) =>
    t.startsWith('select processor_external_account_ref as ref from compliance.trusted_payout_account')
      ? o.account === null ? [] : [{ ref: o.account ?? 'acct-old' }]
      : undefined,
  )
  respond((t) => (t.startsWith('select id::text from compliance.trusted_payout_account') ? (o.inUse ? [{ id: 'other' }] : []) : undefined))
  respond((t) => (t.startsWith('select id::text from ops.four_eyes_action') ? (o.open ?? []).map((id) => ({ id })) : undefined))
  respond((t) => (t.startsWith('insert into ops.four_eyes_action') ? [{ id: NEW_ID }] : undefined))
  respond((t) => (t.startsWith('select compliance.open_alert_id(') ? [{ id: o.openAlert ?? null }] : undefined))
  respond((t) => (t.startsWith('insert into compliance.tm_alert') ? [{ id: ALERT }] : undefined))
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.notices.length = 0
  h.session.role = 'owner'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().iso()
})

describe('who may ask', () => {
  it('the owner only: finance is refused before anything is read', async () => {
    h.session.role = 'finance'
    world()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.executed).toHaveLength(0)
  })

  /* 08 §6: the owner in their own session. An ops_admin impersonating the owner asked for a
     change the owner never asked for, then impersonated compliance to approve it (the
     adversarial verifier's probe) — the refusal is its own code, audited, nothing read. */
  it('an impersonated owner is `impersonation_refused` before anything is read, and audited as such', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    world()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'impersonation_refused', detail: 'settings.payout.write' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({
      action: 'settings.payout.change_request',
      tenantId: h.session.organizationId,
      meta: { outcome: 'refused', reason: 'impersonation_refused', permission: 'settings.payout.write', impersonatedBy: '77777777-7777-4777-8777-777777777777' },
    })
  })
})

describe('which account', () => {
  it('another organisation’s account, or a retired one, reads as no account: `payout_no_account`', async () => {
    world({ account: null })
    expect(await ask()).toMatchObject({ status: 'refused', code: 'payout_no_account' })
    const read = ran('select processor_external_account_ref as ref from compliance.trusted_payout_account')[0]
    expect(read.text).toContain('tenant_id =')
    expect(read.text).toContain('and active')
    expect(read.params).toEqual([ACCOUNT, h.session.organizationId])
    expect(ran('insert into ops.four_eyes_action')).toHaveLength(0)
  })

  it('a reference already on another of the organisation’s accounts: `payout_reference_in_use`', async () => {
    world({ inUse: true })
    expect(await ask()).toMatchObject({ status: 'refused', code: 'payout_reference_in_use' })
    expect(ran('insert into ops.four_eyes_action')).toHaveLength(0)
  })

  it('TM4: a holder that is not the organisation is refused and alerted, and nothing is requested', async () => {
    world()
    expect(await ask({ accountHolderName: 'Someone Else Ltd' })).toMatchObject({ status: 'refused', code: 'payout_name_mismatch' })
    expect(h.audited.some((a) => a.action === 'compliance.tm_alert' && a.meta?.rule === 'TM4')).toBe(true)
    expect(ran('insert into ops.four_eyes_action')).toHaveLength(0)
  })

  /* verdict2-0 #4 / verdict2-1 #9: the alert was only ever an audit row NAMED
     `compliance.tm_alert`; /compliance/tm reads the table, so it never showed. */
  it('TM4: the alert is a `compliance.tm_alert` row — rule TM4, the organisation, the reason — written as staff', async () => {
    world()
    await ask({ accountHolderName: 'Someone Else Ltd' })
    const row = ran('insert into compliance.tm_alert')
    expect(row).toHaveLength(1)
    expect(row[0].as).toBe('staff')
    expect(row[0].text).toContain(`values ('TM4'::compliance.tm_rule, $1::uuid, jsonb_build_object('reason', $2::text))`)
    expect(row[0].params).toEqual([h.session.organizationId, 'holder_name_mismatch'])
    // The one-open-alert rule reads under the per-organisation lock, in the same transaction.
    const lock = ran('select pg_advisory_xact_lock')
    expect(lock).toHaveLength(1)
    expect(lock[0].as).toBe('staff')
    expect(lock[0].params).toEqual([h.session.organizationId])
    expect(h.audited.find((a) => a.action === 'compliance.tm_alert')).toMatchObject({
      tenantId: null, resource: `tm_alert:${ALERT}`, meta: { rule: 'TM4', reason: 'holder_name_mismatch', alertId: ALERT, raised: true },
    })
  })

  it('TM4: an alert already open for the organisation and reason is joined, not doubled', async () => {
    world({ openAlert: '12121212-1212-4212-8212-121212121212' })
    await ask({ bankJurisdiction: 'ky' })
    expect(ran('insert into compliance.tm_alert')).toHaveLength(0)
    // The dedupe asks the 0907 definer, which reads the undisposed TM4 alerts; the table is compliance's.
    const open = ran('select compliance.open_alert_id(')[0]
    expect(open.text).toContain("compliance.open_alert_id('TM4'")
    expect(open.text).toContain("'reason'")
    expect(open.params).toEqual([h.session.organizationId, 'jurisdiction_mismatch'])
    expect(h.audited.find((a) => a.action === 'compliance.tm_alert')).toMatchObject({
      meta: { reason: 'jurisdiction_mismatch', alertId: '12121212-1212-4212-8212-121212121212', raised: false },
    })
  })

  /* The alert is compliance's: /register/audit prints every action on the tenant's own chain
     to the organisation, so a TM4 alert there told the customer it had been flagged. It goes
     to the platform chain (tenantId null) with the organisation named in its detail; the
     refusal the owner saw on screen stays on the tenant chain. */
  it('TM4: the alert is written to the platform chain, never the organisation’s own', async () => {
    world()
    await ask({ bankJurisdiction: 'ky' })
    const alerts = h.audited.filter((a) => a.action === 'compliance.tm_alert')
    expect(alerts).toHaveLength(1)
    // The resource is the alert itself; the organisation is named in the detail.
    expect(alerts[0]).toMatchObject({ tenantId: null, resource: `tm_alert:${ALERT}`, meta: { rule: 'TM4', tenantId: h.session.organizationId } })
    const onTenantChain = h.audited.filter((a) => a.tenantId === h.session.organizationId)
    expect(onTenantChain.map((a) => a.action)).toEqual(['settings.payout.change_request'])
    expect(onTenantChain[0].meta).toMatchObject({ outcome: 'refused', reason: 'payout_name_mismatch' })
  })
})

describe('what is recorded', () => {
  it('`payout_account:<id>`, requested by the owner, carrying exactly what compliance will apply', async () => {
    world({ open: [OPEN] })
    expect(await ask({ accountId: ACCOUNT.toUpperCase() })).toMatchObject({ status: 'ok', code: 'payout_change_requested', ref: NEW_ID })
    const insert = ran('insert into ops.four_eyes_action')[0]
    expect(insert.as).toBe('staff')
    const [subject, requestedBy, note, payload] = insert.params as [string, string, string, string]
    expect(subject).toBe(`payout_account:${ACCOUNT}`)
    expect(requestedBy).toBe(h.session.userId)
    expect(note).toBe('new bank')
    expect(JSON.parse(payload)).toEqual({ processor_ref: 'acct-new', holder: 'Northwind Systems Inc', jurisdiction: 'US', from_ref: 'acct-old', supersedes: [OPEN] })
  })

  it('the open requests it supersedes are the unapproved, unexecuted ones on the same account', async () => {
    world()
    await ask()
    const open = ran('select id::text from ops.four_eyes_action')[0]
    expect(open.text).toContain("kind = 'payout_destination_change'")
    expect(open.text).toContain('executed_at is null and approved_at is null')
    expect(open.params).toEqual([`payout_account:${ACCOUNT}`])
  })

  it('the audit row names the request, never a reference', async () => {
    world()
    await ask()
    const requested = h.audited.find((a) => a.action === 'settings.payout.change_requested')
    expect(requested?.resource).toBe(`four_eyes_action:${NEW_ID}`)
    expect(JSON.stringify(h.audited)).not.toContain('acct-new')
  })
})

describe('SEC-011: a step-up in the last ten minutes', () => {
  it('none: `step_up_required`, nothing read, audited on the organisation’s chain', async () => {
    h.session.stepUpAt = null
    world()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited).toEqual([
      expect.objectContaining({ action: 'settings.payout.change_request', tenantId: h.session.organizationId, meta: { outcome: 'refused', reason: 'step_up_required' } }),
    ])
  })

  it('an impersonated owner is still `impersonation_refused` first — the operator never steps up', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    world()
    expect(await ask()).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
  })
})

describe('SEC-004: no request while the identity TM4 reads is under review', () => {
  it('`identity_reverification_pending`, read as staff, before the account or TM4; nothing filed', async () => {
    world()
    respond((t) => (t.startsWith('select k.id::text as id from compliance.kyb_check k') ? [{ id: 'kyb-1' }] : undefined))
    // The responder above is last in line; move it first so it answers the pending read.
    h.responders.unshift(h.responders.pop()!)
    expect(await ask({ accountHolderName: 'Someone Else Ltd' })).toMatchObject({ status: 'refused', code: 'identity_reverification_pending' })
    const read = ran('select k.id::text as id from compliance.kyb_check k')[0]
    expect(read.as).toBe('staff')
    expect(read.text).toContain("k.event_trigger in ('legal_name_change', 'jurisdiction_change', 'registration_change', 'identity_change')")
    expect(read.params).toEqual([h.session.organizationId])
    expect(ran('insert into ops.four_eyes_action')).toHaveLength(0)
    expect(ran('insert into compliance.tm_alert')).toHaveLength(0)
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'identity_reverification_pending' })
  })
})

describe('SEC-034: who is told', () => {
  it('the organisation, and the staff who approve the change', async () => {
    world()
    respond((t) => (t.startsWith("select id::text as id from core.tenant where org_type = 'te_staff'") ? [{ id: 'staff-org' }] : undefined))
    await ask()
    expect(h.notices.map((n) => n.event)).toEqual(['payout_change_requested', 'four_eyes_requested'])
    expect(h.notices[0]).toMatchObject({ tenantId: h.session.organizationId, actorUserId: h.session.userId })
    expect(h.notices[1]).toMatchObject({ tenantId: 'staff-org', meta: { permission: 'compliance.payout_destination.approve', subjectRef: `four_eyes_action:${NEW_ID}` } })
  })

  it('a refusal tells nobody', async () => {
    world({ inUse: true })
    await ask()
    expect(h.notices).toHaveLength(0)
  })
})
