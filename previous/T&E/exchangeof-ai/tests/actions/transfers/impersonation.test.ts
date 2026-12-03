/* An impersonated session does nothing through the Transfers doors (Wave 0 round 4, verdict3-0
   #2 / verdict3-1 #2; 08 §6).

   THE DEFECT. lib/auth/access.ts made an impersonated session read-only everywhere `can()` /
   `assert()` is asked — and the Transfers doors never asked it. `runForm` built an Actor from
   the session with no trace of the impersonation, and the core's `actorCan` checked the role
   alone (`hasPermission`). So an administrator acting as a customer could accept a quote and
   match, sign the settled price, retry the funding, withdraw, or complete an evidence pack — and
   every one of those rows read as the customer's own act.

   What is held here:
     1. `actorCan` answers exactly what `can()` answers, for every role, every organisation type,
        every verb, impersonated or not (roleFits, 0100; read-only under impersonation).
     2. `assertSliceActor` names the refusal truthfully: `impersonation_refused` when the seat
        holds the verb, `permission_denied` when it does not.
     3. Every Transfers form action, and the provider's carve-out actions that share `runForm`,
        refuse an impersonated session with `impersonation_refused` and its corpus rule, write
        ONE audit row under the operation's own action and subject naming the administrator, and
        open no database session and no idempotency replay. A person's own session reaches the
        database through the same doors (so the gate is the impersonation, nothing else).
     4. The core refuses an impersonated Actor however it arrives — the desk, buyer, seller and
        index doors build one with `actorFromSession` and call the core directly.
     5. The other areas' own doors for the same acts (the buyer's quote acceptance, the seller's
        withdrawal) answer `impersonation_refused` from their guards, not `permission_denied`.

   The database is replaced by a module that refuses to be opened and records the attempt. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ALL_ROLES, isReadVerb, PERMISSIONS, ROLES_BY_ORG_TYPE, type Permission, type Role } from '@/lib/auth/roles'
import { TRANSFERS_ACTIONS } from '@/lib/actions/transfers/registry'
import type { OrgType } from '@/domain/enums'

const ADMIN = '99999999-9999-4999-8999-999999999999'
const ORG = '22222222-2222-4222-8222-222222222222'
const USER = '11111111-1111-4111-8111-111111111111'
const SLICE = '0b6f7a3e-3c1d-4f6e-9f5b-2a7d8c9e0f11'
const LISTING = '1c7a8b4f-4d2e-4a7f-8a6c-3b8e9d0f1a22'
const QUOTE = '2d8b9c5a-5e3f-4b8a-9b7d-4c9f0e1a2b33'
const OTHER = '3e9cad6b-6f4a-4c9b-8c8e-5daf1f2b3c44'

const h = vi.hoisted(() => ({
  audited: [] as { tenantId: string | null; actorUserId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }[],
  /** Every attempt to open a database session, by wrapper name. */
  opened: [] as string[],
  /** Every idempotency replay asked for. */
  replays: [] as string[],
  session: null as Record<string, unknown> | null,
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

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  getSession: async () => h.session,
  requireSession: async () => {
    if (!h.session) throw new NotSignedIn()
    return h.session
  },
  activeTenant: (s: Record<string, string | null>) =>
    s.organizationId && s.orgType && s.role
      ? { tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId }
      : null,
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { tenantId: string | null; actorUserId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ tenantId: i.tenantId, actorUserId: i.actorUserId, action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(key: string, _action: string, fn: () => Promise<T>) => {
    h.replays.push(key)
    return { replayed: false, value: await fn() }
  },
}))

/* No database: every wrapper records the attempt and refuses. A door that reaches one under
   impersonation shows up in `h.opened`. */
vi.mock('@/lib/db/withSession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db/withSession')>()
  const refuse = (name: string) => async () => {
    h.opened.push(name)
    throw new Error(`tests: ${name} opened a database session`)
  }
  return { ...actual, withSession: refuse('withSession'), withStaff: refuse('withStaff'), withIndex: refuse('withIndex'), withRegulator: refuse('withRegulator') }
})
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    h.opened.push('runtimeSql')
    throw new Error('tests: no database in this suite')
  },
  authSql: () => {
    h.opened.push('authSql')
    throw new Error('tests: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

// The error path logs on purpose (a person's own session meets the refusing database).
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))

const { can } = await import('@/lib/auth/access')
const actorMod = await import('@/lib/actions/transfers/actor')
const { REASON_RULES } = await import('@/lib/actions/lifecycle/types')
const match = await import('@/lib/actions/transfers/match')
const consent = await import('@/lib/actions/transfers/consent')
const evidence = await import('@/lib/actions/transfers/evidence')
const execution = await import('@/lib/actions/transfers/execution')
const exits = await import('@/lib/actions/transfers/exits')
const settlement = await import('@/lib/actions/transfers/settlement')
const carveOuts = await import('@/lib/actions/provider/carve-outs')
const coreMatch = await import('@/lib/actions/transfers/core/match')
const coreExits = await import('@/lib/actions/transfers/core/exits')
const coreEvidence = await import('@/lib/actions/transfers/core/evidence')
const coreConsent = await import('@/lib/actions/transfers/core/consent')
const coreExecution = await import('@/lib/actions/transfers/core/execution')
const buyerRfq = await import('@/lib/actions/market-buyer/rfq')
const sellerListing = await import('@/lib/actions/market-seller/listing')

const { actorCan, actorFromSession, assertSliceActor } = actorMod

type Seat = { role: Role; orgType?: OrgType; impersonatedBy?: string | null }

function sessionOf({ role, orgType, impersonatedBy = null }: Seat) {
  return {
    sessionId: 's-1',
    userId: USER,
    name: 'Ruth Adeyemi',
    email: 'lakeshore-buyer@lakeshore.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: ORG,
    organizationName: 'Lakeshore',
    role,
    orgType: orgType ?? 'customer',
    kybTier: 'T2' as const,
    memberships: [],
    impersonatedBy,
    ip: '203.0.113.7',
  }
}

function seat(s: Seat): void {
  h.session = sessionOf(s)
}

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  f.append('idempotencyKey', `imp-key-${Math.random().toString(36).slice(2, 10)}`)
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const IDLE = { status: 'idle' } as const

beforeEach(() => {
  h.audited.length = 0
  h.opened.length = 0
  h.replays.length = 0
  h.session = null
})

/* ── 1 · the predicate ─────────────────────────────────────────────────────────────── */

describe('actorCan is can(): the role fits its organisation, and an impersonation only reads', () => {
  const ORG_TYPES = Object.keys(ROLES_BY_ORG_TYPE) as OrgType[]

  it('agrees with lib/auth/access.ts can() for every role × organisation type × verb × impersonation', () => {
    let compared = 0
    for (const role of ALL_ROLES) {
      for (const orgType of ORG_TYPES) {
        for (const impersonatedBy of [null, ADMIN]) {
          const session = sessionOf({ role, orgType, impersonatedBy })
          const actor = actorFromSession(session as never, 'k-12345678')
          for (const p of PERMISSIONS) {
            expect(actorCan(actor, p), `${role}@${orgType}${impersonatedBy ? ' impersonated' : ''} ${p}`).toBe(can(session as never, p))
            compared++
          }
        }
      }
    }
    expect(compared).toBe(ALL_ROLES.length * ORG_TYPES.length * 2 * PERMISSIONS.length)
  })

  it('the Actor carries the impersonation from the session, and a job carries none', () => {
    expect(actorFromSession(sessionOf({ role: 'owner', impersonatedBy: ADMIN }) as never).impersonatedBy).toBe(ADMIN)
    expect(actorFromSession(sessionOf({ role: 'owner' }) as never).impersonatedBy).toBeNull()
    expect(actorMod.jobActor('settlement_run').impersonatedBy).toBeNull()
  })

  it('a held write is refused under impersonation; a misfit seat holds nothing (0100)', () => {
    const own = actorFromSession(sessionOf({ role: 'buyer_officer' }) as never)
    const acting = actorFromSession(sessionOf({ role: 'buyer_officer', impersonatedBy: ADMIN }) as never)
    const misfit = actorFromSession(sessionOf({ role: 'desk', orgType: 'customer' }) as never)
    expect(actorCan(own, 'quote.accept')).toBe(true)
    expect(actorCan(acting, 'quote.accept')).toBe(false)
    expect(actorCan(acting, 'register.read'), 'a read stays a read').toBe(true)
    expect(actorCan(misfit, 'desk.match.create')).toBe(false)
  })

  it('a held session (two-step enrolment, stale trading prohibition) can do nothing, reads included — as can() answers (fix round)', () => {
    for (const hold of ['mfa_enrolment', 'trading_prohibition'] as const) {
      const session = { ...sessionOf({ role: 'buyer_officer' }), hold }
      const actor = actorFromSession(session as never)
      expect(actor.hold).toBe(hold)
      for (const p of ['quote.accept', 'register.read'] as const) {
        expect(actorCan(actor, p), `${hold} ${p}`).toBe(false)
        expect(can(session as never, p)).toBe(false)
      }
      expect(actorMod.actorHoldRefusal(actor)).toBe(hold === 'mfa_enrolment' ? 'mfa_required' : 'trading_prohibition_stale')
    }
    expect(actorMod.actorHoldRefusal(actorFromSession(sessionOf({ role: 'buyer_officer' }) as never))).toBeNull()
  })
})

describe('assertSliceActor names the refusal truthfully', () => {
  const parties = {
    sliceId: SLICE, listingId: LISTING, sellerTenantId: OTHER, buyerTenantId: ORG, state: 'settled',
    authorityId: null, authorityUserId: null, authorityProviderTenantId: null,
  }
  const code = (fn: () => unknown) => {
    try {
      fn()
      return null
    } catch (e) {
      return (e as { code?: string }).code ?? 'thrown'
    }
  }

  it('impersonation_refused for a seat that holds the verb; permission_denied for one that does not', () => {
    const acting = actorFromSession(sessionOf({ role: 'buyer_officer', impersonatedBy: ADMIN }) as never)
    expect(code(() => assertSliceActor(acting, parties, ['buyer'], ['quote.accept']))).toBe('impersonation_refused')
    const viewer = actorFromSession(sessionOf({ role: 'viewer', impersonatedBy: ADMIN }) as never)
    expect(code(() => assertSliceActor(viewer, parties, ['buyer'], ['quote.accept']))).toBe('permission_denied')
    const own = actorFromSession(sessionOf({ role: 'buyer_officer' }) as never)
    expect(assertSliceActor(own, parties, ['buyer'], ['quote.accept'])).toBe('buyer')
  })

  it('the code is catalogued: a corpus rule and a sentence in both locales', async () => {
    expect(REASON_RULES.impersonation_refused).toMatch(/08 §6/)
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    for (const locale of ['en', 'tr']) {
      const reason = (JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'transfers.json'), 'utf8')) as { reason: Record<string, string> }).reason
      expect(reason.impersonation_refused, locale).toBeTruthy()
      expect(reason.impersonation_refused, `${locale}: no digit in a message`).not.toMatch(/\d/)
    }
  })
})

/* ── 3 · every form action ─────────────────────────────────────────────────────────── */

type Door = {
  name: string
  role: Role
  orgType?: OrgType
  run: () => Promise<{ status: string; code?: string; rule?: string; ref?: string }>
  action: string
  resource: string
}

const DOORS: Door[] = [
  // the five the verdict names
  { name: 'accept a quote and match', role: 'buyer_officer', run: () => match.acceptQuoteAndMatchAction(IDLE, form({ quoteId: QUOTE })), action: 'quote.accept', resource: `quote:${QUOTE}` },
  { name: 'sign the settled price', role: 'owner', run: () => evidence.signSettledPriceAction(IDLE, form({ sliceId: SLICE })), action: 'signature.settled_price', resource: `slice:${SLICE}` },
  { name: 'retry the funding', role: 'buyer_officer', run: () => consent.retryFundingAction(IDLE, form({ sliceId: SLICE })), action: 'settlement.collect', resource: `slice:${SLICE}` },
  { name: 'withdraw a listing', role: 'owner', run: () => exits.withdrawAction(IDLE, form({ kind: 'listing', id: LISTING })), action: 'listing.transition.withdrawn', resource: `listing:${LISTING}` },
  { name: 'withdraw a slice', role: 'buyer_officer', run: () => exits.withdrawAction(IDLE, form({ kind: 'slice', id: SLICE })), action: 'slice.transition.withdrawn', resource: `slice:${SLICE}` },
  { name: 'complete the evidence pack', role: 'desk_lead', orgType: 'te_staff', run: () => evidence.completeEvidencePackAction(IDLE, form({ sliceId: SLICE })), action: 'evidence.complete', resource: `slice:${SLICE}` },
  // and every other door runForm serves
  { name: 'send a consent request', role: 'desk', orgType: 'te_staff', run: () => consent.sendConsentRequestAction(IDLE, form({ sliceId: SLICE, authorityId: OTHER })), action: 'consent.request', resource: `slice:${SLICE}` },
  { name: 'record the provider’s consent', role: 'account_owner', orgType: 'provider', run: () => consent.recordProviderResponseAction(IDLE, form({ sliceId: SLICE, outcome: 'consented' })), action: 'consent.receive', resource: `slice:${SLICE}` },
  { name: 'record the execution', role: 'provider_engineer', orgType: 'provider', run: () => execution.recordExecutionAction(IDLE, form({ sliceId: SLICE, opProvisioned: 'on', opBillingReattributed: 'on', opObligationNetted: 'on', buyerProviderTenantRef: 'tenant-ref' })), action: 'execution.confirm', resource: `slice:${SLICE}` },
  { name: 'report a failed execution', role: 'provider_engineer', orgType: 'provider', run: () => execution.reportExecutionFailureAction(IDLE, form({ sliceId: SLICE, reason: 'quota not moved' })), action: 'execution.confirm', resource: `slice:${SLICE}` },
  { name: 'expire', role: 'desk', orgType: 'te_staff', run: () => exits.expireAction(IDLE, form({ kind: 'slice', id: SLICE })), action: 'slice.transition.expired', resource: `slice:${SLICE}` },
  { name: 'fail the execution', role: 'desk', orgType: 'te_staff', run: () => exits.failExecutionAction(IDLE, form({ sliceId: SLICE })), action: 'slice.transition.failed_execution', resource: `slice:${SLICE}` },
  { name: 'settle', role: 'desk', orgType: 'te_staff', run: () => settlement.settleAction(IDLE, form({ sliceId: SLICE })), action: 'settlement.payout', resource: `slice:${SLICE}` },
  { name: 'refund', role: 'desk', orgType: 'te_staff', run: () => settlement.refundAction(IDLE, form({ sliceId: SLICE, reason: 'expired' })), action: 'settlement.refund', resource: `slice:${SLICE}` },
  { name: 'enter the print', role: 'index_admin', orgType: 'benchmark_admin', run: () => evidence.enterPrintAction(IDLE, form({ sliceId: SLICE })), action: 'print.enter', resource: `slice:${SLICE}` },
  { name: 'propose a carve-out', role: 'account_owner', orgType: 'provider', run: () => carveOuts.proposeCarveOutAction(IDLE, form({ class: 'batch' })), action: 'provider.carve_out.propose', resource: `provider_tenant:${ORG}` },
  { name: 'sign a carve-out', role: 'account_owner', orgType: 'provider', run: () => carveOuts.signCarveOutAction(IDLE, form({ proposalId: OTHER })), action: 'provider.carve_out.sign', resource: `carve_out_proposal:${OTHER}` },
]

describe.each(DOORS)('the Transfers door: $name', (door) => {
  it('refuses an impersonated session with impersonation_refused, one audit row naming the administrator, and no database', async () => {
    seat({ role: door.role, orgType: door.orgType, impersonatedBy: ADMIN })
    const state = await door.run()
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused', rule: REASON_RULES.impersonation_refused, ref: 'audit-1' })
    expect(h.opened, 'no database session was opened').toEqual([])
    expect(h.replays, 'no idempotency replay was consulted').toEqual([])
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({
      tenantId: ORG,
      actorUserId: USER,
      action: door.action,
      resource: door.resource,
      meta: { outcome: 'refused', code: 'impersonation_refused', impersonatedBy: ADMIN },
    })
  })

  it("a person's own session goes through the same door to the database", async () => {
    seat({ role: door.role, orgType: door.orgType })
    // `acceptQuoteAndMatch` reads its quote before any operation opens, so the refusing
    // database throws out of it rather than coming back as an `error` state.
    const state = await door.run().catch((e: unknown) => ({ status: 'thrown', code: String(e) }))
    expect(state.code).not.toBe('impersonation_refused')
    expect(h.opened.length, 'the work reached a database session').toBeGreaterThan(0)
    for (const row of h.audited) expect(row.meta ?? {}).not.toHaveProperty('impersonatedBy')
  })
})

/* ── 4 · the core, reached from another area's door ─────────────────────────────────── */

describe('the core refuses an impersonated Actor however it arrives', () => {
  const acting = (role: Role, orgType: OrgType = 'customer') => actorFromSession(sessionOf({ role, orgType, impersonatedBy: ADMIN }) as never, 'k-12345678')

  it.each([
    ['createMatch (desk matching, buyer lift)', () => coreMatch.createMatch({ listingId: LISTING, buyerTenantId: ORG, pricePerUnit: '10', priceMode: 'posted' }, acting('buyer_officer')), 'match.create'],
    ['acceptQuoteAndMatch (buyer RFQ) — refused before its quote is read', () => coreMatch.acceptQuoteAndMatch({ quoteId: QUOTE }, acting('buyer_officer')), 'quote.accept'],
    ['withdrawListing (seller listing door)', () => coreExits.withdrawListing({ listingId: LISTING }, acting('signing_officer')), 'listing.transition.withdrawn'],
    ['withdrawSlice (seller listing door)', () => coreExits.withdrawSlice({ sliceId: SLICE }, acting('signing_officer')), 'slice.transition.withdrawn'],
    ['signSettledPrice', () => coreEvidence.signSettledPrice({ sliceId: SLICE }, acting('signing_officer')), 'signature.settled_price'],
    ['enterPrint (index intake door)', () => coreEvidence.enterPrint({ sliceId: SLICE }, acting('index_admin', 'benchmark_admin')), 'print.enter'],
    ['sendConsentRequest (desk consents door)', () => coreConsent.sendConsentRequest({ sliceId: SLICE, authorityId: OTHER }, acting('desk', 'te_staff')), 'consent.request'],
    ['recordExecution (desk executions door)', () => coreExecution.recordExecution({ sliceId: SLICE, opProvisioned: true, opBillingReattributed: true, opObligationNetted: true, buyerProviderTenantRef: 'r' }, acting('desk', 'te_staff')), 'execution.confirm'],
  ] as const)('%s', async (_name, run, action) => {
    const state = await run()
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.opened).toEqual([])
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({ action, meta: { impersonatedBy: ADMIN } })
  })
})

/* ── 5 · the same acts through the buyer's and the seller's own doors ───────────────── */

describe("the market's own doors for the same acts answer impersonation_refused", () => {
  it('the buyer accepting a quote (market-buyer guard)', async () => {
    seat({ role: 'buyer_officer', impersonatedBy: ADMIN })
    const state = await buyerRfq.acceptQuote({ status: 'idle' }, form({ quoteId: QUOTE }))
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused', detail: 'quote.accept', ref: 'audit-1' })
    expect(h.opened).toEqual([])
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({ action: 'market_buyer.quote.accept', meta: { outcome: 'refused', reason: 'impersonation_refused', permission: 'quote.accept', impersonatedBy: ADMIN } })
  })

  it('the seller withdrawing a listing (market-seller guard)', async () => {
    seat({ role: 'signing_officer', impersonatedBy: ADMIN })
    const state = await sellerListing.withdrawListingAction({ status: 'idle' }, form({ listingId: LISTING }))
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused', detail: 'listing.withdraw', ref: 'audit-1' })
    expect(h.opened).toEqual([])
    expect(h.audited).toHaveLength(1)
    expect(h.audited[0]).toMatchObject({ action: 'listing.withdraw', meta: { outcome: 'refused', reason: 'impersonation_refused', permission: 'listing.withdraw', impersonatedBy: ADMIN } })
  })

  it('a seat without the verb is still permission_denied, impersonated or not', async () => {
    seat({ role: 'viewer', impersonatedBy: ADMIN })
    const state = await buyerRfq.acceptQuote({ status: 'idle' }, form({ quoteId: QUOTE }))
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'quote.accept' })
    expect(h.audited[0]?.meta).toMatchObject({ reason: 'permission_denied', impersonatedBy: ADMIN })
  })
})

/* The verbs the doors above open are writes by construction; a door gated on a READ verb would
   need a different answer. There is none: every Transfers operation writes. */
describe('the registry agrees: every Transfers action opens on a write verb', () => {
  it.each(TRANSFERS_ACTIONS.map((a) => [a.name, [a.permission, ...(a.alsoPermits ?? [])]] as const))('%s', (_name, verbs) => {
    for (const v of verbs as readonly Permission[]) expect(isReadVerb(v), v).toBe(false)
  })
})
