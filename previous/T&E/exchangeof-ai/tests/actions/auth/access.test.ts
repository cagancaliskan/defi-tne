/* The authorization surface, asserted without a database.

   These are the claims the rest of the application is entitled to rely on: that the matrix
   says what the corpus says, that the barrier is expressed in the catalogue and not only in
   a layout, that every action is registered with the permission it asserts, and that the
   free-mail rule and the refusal catalogue are complete. Every one of them is a statement
   about DATA (lib/auth/roles.ts, the registries), so none of them needs Postgres — and a
   test that does not need Postgres is a test that runs on every save. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ALL_ROLES,
  FOUR_EYES_PERMISSIONS,
  INDEX_BARRIER_REFUSED_ROLES,
  PERMISSIONS,
  PERMS,
  READ_VERBS,
  ROLES_BY_ORG_TYPE,
  STAFF_ROLES,
  TRADING_PROHIBITION_MAX_AGE_DAYS,
  WRITE_VERBS,
  hasPermission,
  isReadVerb,
  orgTypeOfRole,
  roleFits,
  type Permission,
  type Role,
} from '@/lib/auth/roles'
import { AUTH_REFUSALS, FREE_MAIL_DOMAINS, emailDomain, isFreeMail, refusalRule, type AuthRefusalCode } from '@/components/auth/refusals'
import { AUTH_ACTIONS } from '@/lib/actions/auth/registry'
import { ONBOARDING_ACTIONS } from '@/lib/actions/onboarding/registry'
import { AREAS_BY_ROLE, areasFor } from '@/lib/queries/auth/shell'
import { ACKNOWLEDGEMENT_VERSION } from '@/components/auth/acknowledgement-versions'
import { ACKNOWLEDGEMENT_KIND } from '@/domain/enums'
import { AUTH_FACTS, authFact, authFigure } from '@/components/auth/facts'

/* THE FOUR-EYES GATE (Wave 0, 24 Sep 2026) is the one part of lib/auth/access.ts that reads the
   database, so it is driven here through a scripted transaction — the rest of this file stays
   about data. `lib/db/client` opens a pool at import and `lib/auth/session` reaches Better
   Auth, so both are faked; `rows`/`asStaff` answer from `fe.responders`. */
type FeRow = Record<string, unknown>
const fe = vi.hoisted(() => ({
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string) => Record<string, unknown>[] | undefined)[],
}))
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
vi.mock('@/lib/auth/session', () => {
  class NotSignedIn extends Error {}
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  return { NotSignedIn, NotPermitted, getSession: async () => null, requireSession: async () => { throw new NotSignedIn() } }
})
vi.mock('@/lib/queries/auth/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/auth/sql')>()
  const dialect = new PgDialect()
  const run = (q: unknown): FeRow[] => {
    const { sql, params } = dialect.sqlToQuery(q as Parameters<typeof dialect.sqlToQuery>[0])
    const text = sql.replace(/\s+/g, ' ').trim()
    fe.executed.push({ text, params })
    for (const r of fe.responders) {
      const out = r(text)
      if (out) return out
    }
    return []
  }
  return { ...actual, asStaff: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}), rows: async (_tx: unknown, q: unknown) => run(q) }
})

const access = await import('@/lib/auth/access')

describe('the permission matrix', () => {
  it('gives every canonical role an entry', () => {
    for (const role of ALL_ROLES) expect(PERMS[role], role).toBeDefined()
  })

  it('grants only verbs that exist in the closed catalogue', () => {
    const known = new Set<string>(PERMISSIONS)
    for (const role of ALL_ROLES) {
      for (const p of PERMS[role]) expect(known.has(p), `${role} → ${p}`).toBe(true)
    }
  })

  it('never lets a customer role hold a staff, index or admin verb', () => {
    const forbidden = /^(desk|compliance|index|admin|halt|provider)\./
    for (const role of ROLES_BY_ORG_TYPE.customer) {
      for (const p of PERMS[role]) expect(forbidden.test(p), `${role} → ${p}`).toBe(false)
    }
  })

  it('never lets an index role hold a desk or compliance verb (GOV3)', () => {
    for (const role of ROLES_BY_ORG_TYPE.benchmark_admin) {
      for (const p of PERMS[role]) {
        expect(p.startsWith('desk.'), `${role} → ${p}`).toBe(false)
        expect(p.startsWith('compliance.'), `${role} → ${p}`).toBe(false)
        expect(p.startsWith('register.'), `${role} → ${p}`).toBe(false)
      }
    }
  })

  it('gives the regulator exactly one verb, and it is a read', () => {
    expect(PERMS.reader).toEqual(['regulator.read'])
  })

  it('answers hasPermission from the same table', () => {
    expect(hasPermission('owner', 'settings.members.write')).toBe(true)
    expect(hasPermission('viewer', 'settings.members.write')).toBe(false)
    expect(hasPermission('index_admin', 'desk.read' as Permission)).toBe(false)
  })

  it('maps every role back to exactly one org type', () => {
    for (const role of ALL_ROLES) expect(() => orgTypeOfRole(role)).not.toThrow()
  })
})

describe('the information barrier, as data (ADR-09 / GOV3)', () => {
  it('refuses every staff role at the index route group', () => {
    expect([...INDEX_BARRIER_REFUSED_ROLES].sort()).toEqual([...STAFF_ROLES].sort())
  })

  it('shows the index area to no staff role in the area switcher', () => {
    for (const role of STAFF_ROLES) expect(areasFor(role)).not.toContain('index')
  })

  it('shows only the index area to every index role', () => {
    for (const role of ROLES_BY_ORG_TYPE.benchmark_admin) expect(areasFor(role as Role)).toEqual(['index'])
  })

  it('gives every role an area list, so a signed-in session is never area-less by omission', () => {
    for (const role of ALL_ROLES) expect(AREAS_BY_ROLE[role], role).toBeDefined()
  })

  it('keeps the annual reaffirmation at the corpus number', () => {
    expect(TRADING_PROHIBITION_MAX_AGE_DAYS).toBe(365)
  })
})

describe('four eyes (08 §6)', () => {
  it('covers the four actions the corpus names', () => {
    const kinds = Object.values(FOUR_EYES_PERMISSIONS)
    expect(kinds).toContain('payout_destination_change')
    expect(kinds).toContain('guarantee_payment_over_25k')
    expect(kinds).toContain('lift_suspension')
    expect(kinds).toContain('index_override')
  })

  it('maps every four-eyes verb to a verb that exists', () => {
    for (const p of Object.keys(FOUR_EYES_PERMISSIONS)) expect(PERMISSIONS).toContain(p as Permission)
  })
})

describe('four eyes, bound (Wave 0, 24 Sep 2026)', () => {
  const U = '5b0e7c3a-1f2d-4c5e-8a9b-0c1d2e3f4a5b'
  const A = '11111111-1111-4111-8111-111111111111'
  const B = '22222222-2222-4222-8222-222222222222'
  const verdictRow = (row: FeRow | null) =>
    fe.responders.push((t) => (t.startsWith('select f.id::text as id, f.requested_by::text as requested_by') ? (row ? [row] : []) : undefined))

  beforeEach(() => {
    fe.executed.length = 0
    fe.responders.length = 0
  })

  it('names one subject format per kind, lower-case uuid only; the kinds with no request path match nothing', () => {
    const { FOUR_EYES_SUBJECT, isFourEyesSubject } = access
    expect(isFourEyesSubject('payout_destination_change', `payout_account:${U}`)).toBe(true)
    expect(isFourEyesSubject('payout_destination_change', `tenant:${U}:payout:acct-9`)).toBe(false)
    expect(isFourEyesSubject('payout_destination_change', `tenant:${U}`)).toBe(false)
    expect(isFourEyesSubject('lift_suspension', `sanction_event:${U}`)).toBe(true)
    expect(isFourEyesSubject('lift_suspension', `halt:${U}`)).toBe(false)
    expect(isFourEyesSubject('halt_restore', `halt:${U}`)).toBe(true)
    expect(isFourEyesSubject('halt_restore', 'halt:1')).toBe(false)
    expect(isFourEyesSubject('halt_restore', `halt:${U.toUpperCase()}`)).toBe(false)
    expect(isFourEyesSubject('index_override', `series:${U}`)).toBe(true)
    // Round 4 · Part 3 (lane L3a, 0614): the two-person refund now names the slice.
    expect(isFourEyesSubject('refund_now', `slice:${U}`)).toBe(true)
    expect(isFourEyesSubject('refund_now', `settlement:${U}`)).toBe(false)
    expect(FOUR_EYES_SUBJECT.guarantee_payment_over_25k.test(`anything:${U}`)).toBe(false)
    expect(FOUR_EYES_SUBJECT.methodology_change.test('')).toBe(false)
  })

  it('maps each kind to the revenue line whose owner may not approve it', () => {
    expect(access.revenueLineOf('payout_destination_change')).toBe('settlement')
    expect(access.revenueLineOf('guarantee_payment_over_25k')).toBe('settlement')
    expect(access.revenueLineOf('index_override')).toBe('index')
    expect(access.revenueLineOf('lift_suspension')).toBe('desk')
    expect(access.revenueLineOf('halt_restore')).toBe('desk')
    expect(access.revenueOwnerTag('halt_restore')).toBe('revenue_owner:desk')
  })

  it('requireFourEyes reads unexecuted rows first, and an executed one answers `already_executed`', async () => {
    verdictRow({ id: 'x', requested_by: A, approved_by: B, approved_at: '2026-09-14 09:00:00+00', executed_at: '2026-09-14 10:00:00+00', approver_tags: [] })
    expect(await access.requireFourEyes('halt_restore', `halt:${U}`)).toEqual({ ok: false, reason: 'already_executed' })
    expect(fe.executed[0].text).toContain('order by (f.executed_at is null) desc, f.requested_at desc')
  })

  it('requireFourEyes: nothing, unapproved, self-approved, revenue owner, then ok', async () => {
    verdictRow(null)
    expect(await access.requireFourEyes('halt_restore', `halt:${U}`)).toEqual({ ok: false, reason: 'not_requested' })
    fe.responders.length = 0
    verdictRow({ id: 'x', requested_by: A, approved_by: null, approved_at: null, executed_at: null, approver_tags: null })
    expect(await access.requireFourEyes('halt_restore', `halt:${U}`)).toEqual({ ok: false, reason: 'not_approved' })
    fe.responders.length = 0
    verdictRow({ id: 'x', requested_by: A, approved_by: A, approved_at: '2026-09-14 09:00:00+00', executed_at: null, approver_tags: [] })
    expect(await access.requireFourEyes('halt_restore', `halt:${U}`)).toEqual({ ok: false, reason: 'same_person' })
    fe.responders.length = 0
    verdictRow({ id: 'x', requested_by: A, approved_by: B, approved_at: '2026-09-14 09:00:00+00', executed_at: null, approver_tags: ['revenue_owner:desk'] })
    expect(await access.requireFourEyes('halt_restore', `halt:${U}`)).toEqual({ ok: false, reason: 'revenue_owner' })
    fe.responders.length = 0
    // Another line's tag does not disqualify.
    verdictRow({ id: 'x', requested_by: A, approved_by: B, approved_at: '2026-09-14 09:00:00+00', executed_at: null, approver_tags: ['revenue_owner:index'] })
    expect(await access.requireFourEyes('halt_restore', `halt:${U}`)).toEqual({ ok: true, actionId: 'x' })
  })

  it('consumeFourEyes stamps an approved, unexecuted row once, and throws on the second use', async () => {
    fe.responders.push((t) => (t.startsWith('update ops.four_eyes_action set executed_at') ? [{ id: 'x' }] : undefined))
    await expect(access.consumeFourEyes({} as never, 'x')).resolves.toBeUndefined()
    expect(fe.executed[0].text).toContain('executed_at is null and approved_at is not null')
    fe.responders.length = 0
    await expect(access.consumeFourEyes({} as never, 'x')).rejects.toBeInstanceOf(access.FourEyesAlreadyExecuted)
  })
})

describe('the action registers', () => {
  const all = [...AUTH_ACTIONS, ...ONBOARDING_ACTIONS]

  it('names a permission that exists, or null for a signed-out action', () => {
    for (const spec of all) {
      if (spec.permission === null) continue
      expect(PERMISSIONS, spec.name).toContain(spec.permission)
    }
  })

  it('gives every action an audit action', () => {
    for (const spec of all) expect(spec.auditAction.length, spec.name).toBeGreaterThan(0)
  })

  it('registers each action once', () => {
    expect(new Set(all.map((a) => a.name)).size).toBe(all.length)
  })

  it('marks only the actions a signed-out visitor can reach', () => {
    const signedOut = all.filter((a) => a.signedOut).map((a) => a.auditAction).sort()
    expect(signedOut).toEqual(
      [
        'auth.invitation.accept', 'auth.password.forgot', 'auth.password.reset', 'auth.sign_in', 'auth.sign_up',
        // SECURITY-R1 SEC-011: the sign-in code step, after the password and before a session.
        'auth.mfa.verify', 'auth.mfa.recovery_code',
        // SEC-L2 (29 Sep 2026): the email confirmation link — the link is the authorisation.
        'auth.email.verify',
        // Round 3 (Stage 6): the landing page's contact form — a visitor has no session to sign in with.
        'public.lead.submit',
        // Round 4 · Part 2 (W0 rows): the weekly prices email's three signed-out steps (L-PRICES)…
        'public.prices.subscribe', 'public.prices.confirmed', 'public.prices.unsubscribed',
        // …"Sign in with a passkey" (debt #3), before any session…
        'auth.passkey.sign_in_options', 'auth.passkey.sign_in',
        // …and recovery from a lost phone (debt #47): between the password and the code, and the
        // mail's cancel link — the challenge and the link are the authorisation.
        'auth.two_step_recovery.start', 'auth.two_step_recovery.cancel',
      ].sort(),
    )
  })

  it('never lets a signed-out action assert a permission', () => {
    for (const spec of all.filter((a) => a.signedOut)) expect(spec.permission, spec.name).toBeNull()
  })
})

describe('the free-mail refusal (08 §2.1)', () => {
  it('refuses the consumer mailboxes the reader tier cannot be proved from', () => {
    for (const d of ['gmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'proton.me', 'hotmail.com']) {
      expect(isFreeMail(`someone@${d}`), d).toBe(true)
    }
  })

  it('accepts a corporate domain', () => {
    expect(isFreeMail('dana@northwind.example')).toBe(false)
    expect(isFreeMail('kerem@anadolu.example')).toBe(false)
  })

  it('is case- and whitespace-insensitive, because an address is not', () => {
    expect(isFreeMail('Someone@GMAIL.com ')).toBe(true)
    expect(emailDomain('Someone@GMAIL.com ')).toBe('gmail.com')
  })

  it('returns an empty domain rather than throwing on a malformed address', () => {
    expect(emailDomain('not-an-address')).toBe('')
    expect(isFreeMail('not-an-address')).toBe(false)
  })

  it('carries no duplicates', () => {
    expect(new Set(FREE_MAIL_DOMAINS).size).toBe(FREE_MAIL_DOMAINS.length)
  })
})

describe('the refusal catalogue', () => {
  it('gives every code a corpus rule, never an empty string', () => {
    for (const code of Object.keys(AUTH_REFUSALS) as AuthRefusalCode[]) {
      expect(refusalRule(code).length, code).toBeGreaterThan(8)
    }
  })

  it('cites a document, an ADR or a governance clause in every rule', () => {
    for (const code of Object.keys(AUTH_REFUSALS) as AuthRefusalCode[]) {
      expect(refusalRule(code), code).toMatch(/(§|ADR-|GOV)/)
    }
  })
})

describe('the versioned acknowledgements (ADR-15)', () => {
  it('declares a version for every kind in the closed enum', () => {
    for (const kind of ACKNOWLEDGEMENT_KIND) expect(ACKNOWLEDGEMENT_VERSION[kind], kind).toBeDefined()
  })
})

describe('the figures these surfaces show', () => {
  it('gives every fact a corpus source', () => {
    for (const f of AUTH_FACTS) expect(f.source.length, f.key).toBeGreaterThan(3)
  })

  it('keeps the two decision clocks at the corpus numbers', () => {
    expect(authFact('kyb.decision_sla_bd').value).toBe('15')
    expect(authFact('kyb.incorporation_age_risk_days').value).toBe('90')
  })

  it('renders a ratio as a percentage and a count as a count, through fmt-v0', () => {
    expect(authFigure('kyb.young_entity_collateral_ratio')).toBe('25%')
    expect(authFigure('kyb.decision_sla_bd')).toBe('15')
  })

  it('throws on a fact that does not exist rather than rendering a blank', () => {
    // @ts-expect-error — the point of the test is the runtime guard behind the type
    expect(() => authFact('nope')).toThrow()
  })
})

/* AN IMPERSONATED SESSION ONLY READS (Wave 0 round 3, 24 Sep 2026; 08 §6). Round 2 refused an
   impersonated session the four-eyes verbs; the re-probe then had an impersonated owner sign the
   `finality` acknowledgement as the owner's own act (verdict2 #2). `assert` — the one call every
   area's guard makes — now refuses an impersonated session every verb that is not in
   `READ_VERBS`, with its own code, and `can` stops drawing them. */
describe('an impersonated session only reads (08 §6)', () => {
  const seat = (role: Role, impersonatedBy: string | null, orgType: string = orgTypeOfRole(role)) =>
    ({
      sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
      organizationId: 'o', organizationName: 'O', role, orgType, kybTier: 'T0',
      memberships: [], impersonatedBy, ip: null,
    }) as unknown as import('@/lib/auth/session').AppSession
  const OPS = '77777777-7777-4777-8777-777777777777'

  it('classifies every permission exactly once: READ_VERBS or WRITE_VERBS', () => {
    const read = new Set<string>(READ_VERBS)
    const write = new Set<string>(WRITE_VERBS)
    for (const p of PERMISSIONS) {
      expect(read.has(p) !== write.has(p), `${p} is in exactly one half`).toBe(true)
    }
    expect(read.size + write.size).toBe(PERMISSIONS.length)
    for (const p of READ_VERBS) expect(PERMISSIONS, p).toContain(p)
  })

  it('lists as reads only verbs named as a read or an export — the explicit, short half', () => {
    // `index.coi.read_all`: the whole conflict register rather than the reader's own rows (ADR-0012).
    for (const p of READ_VERBS) expect(p, p).toMatch(/\.(read|read_all|export)$/)
    expect([...READ_VERBS].sort()).toEqual([
      'admin.audit.read',
      'compliance.case.read', 'compliance.halts.read', 'compliance.overview.read',
      'desk.instruments.read', 'desk.ops.read', 'desk.pipeline.read', 'desk.read', 'desk.reconciliation.read',
      'desk.sheet.read', 'desk.transfer.read',
      'index.coi.read_all', 'index.read', 'provider.read', 'register.export', 'register.read', 'regulator.read',
      // W2 C0 (the LP-5 hand-off): the two customer settings pages that deal with money.
      'settings.billing.read', 'settings.payout.read',
    ])
  })

  /* STAFF LEAST PRIVILEGE (25 Sep 2026, founder answer 5; ADR-0012). Confirming a consent
     authority is a signing act — SEC-006's second person — so it is a WRITE verb, refused under
     impersonation like every other, not a read the handler narrowed. And every new staff read is
     on the read side, so the partition above stays whole. */
  it('the staff verbs of answer 5 are partitioned: the reads are reads, the confirmation is a write', () => {
    expect(isReadVerb('desk.authority.confirm')).toBe(false)
    for (const p of ['compliance.case.read', 'compliance.overview.read', 'compliance.halts.read', 'desk.sheet.read', 'desk.pipeline.read', 'desk.transfer.read', 'desk.instruments.read', 'desk.ops.read', 'index.coi.read_all'] as Permission[]) {
      expect(isReadVerb(p), p).toBe(true)
    }
  })

  it('keeps every signature, acceptance, four-eyes step and settings write on the write side', () => {
    const mustWrite: Permission[] = [
      'signature.sign', 'acknowledgement.sign', 'nda.accept', 'quote.accept', 'quote.submit', 'rfq.create',
      'provider.consent.sign', 'settings.members.write', 'settings.security.write', 'settings.payout.write',
      'settings.org.write', 'payment_method.write', 'listing.create', 'slice.withdraw', 'listing.withdraw',
      'register.commitment.write', 'register.source.connect', 'register.report.generate', 'register.alert.prefs',
      'compliance.appeal.decide', 'admin.impersonate',
      ...(Object.keys(FOUR_EYES_PERMISSIONS) as Permission[]),
    ]
    for (const p of mustWrite) expect(isReadVerb(p), p).toBe(false)
  })

  it('refuses under impersonation exactly the write half', () => {
    expect([...access.IMPERSONATION_REFUSED_PERMISSIONS].sort()).toEqual([...WRITE_VERBS].sort())
  })

  it('can() keeps a borrowed seat\'s reads and withholds every one of its writes', () => {
    for (const role of ALL_ROLES) {
      for (const p of PERMS[role]) {
        expect(access.can(seat(role, null), p), `${role} → ${p}`).toBe(true)
        expect(access.can(seat(role, OPS), p), `${role} → ${p} (impersonated)`).toBe(isReadVerb(p))
      }
    }
  })

  it('assert() throws `impersonation_refused` for a held write, and the permission code for a verb the seat lacks', () => {
    const codeOf = (fn: () => void) => {
      try {
        fn()
        return null
      } catch (e) {
        return (e as { code?: string }).code ?? 'no-code'
      }
    }
    // The binding acts verdict2 #2 named, each held by the borrowed seat:
    expect(codeOf(() => access.assert(seat('owner', OPS), 'acknowledgement.sign'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('owner', OPS), 'settings.members.write'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('owner', OPS), 'settings.security.write'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('owner', OPS), 'settings.payout.write'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('signing_officer', OPS), 'signature.sign'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('buyer_officer', OPS), 'quote.accept'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('buyer_officer', OPS), 'nda.accept'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('account_owner', OPS), 'provider.consent.sign'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('head_compliance', OPS), 'compliance.payout_destination.approve'))).toBe('impersonation_refused')
    expect(codeOf(() => access.assert(seat('oversight_member', OPS), 'index.override'))).toBe('impersonation_refused')
    // The reads stay:
    expect(codeOf(() => access.assert(seat('owner', OPS), 'register.read'))).toBeNull()
    expect(codeOf(() => access.assert(seat('owner', OPS), 'register.export'))).toBeNull()
    // The person's own session is untouched:
    expect(codeOf(() => access.assert(seat('owner', null), 'acknowledgement.sign'))).toBeNull()
    // A verb the seat does not hold is still the permission's code, impersonated or not.
    expect(codeOf(() => access.assert(seat('finance', OPS), 'register.source.connect'))).toBe('register.source.connect')
    expect(codeOf(() => access.assert(seat('finance', null), 'register.source.connect'))).toBe('register.source.connect')
  })

  it('permissionRefusal() turns either into the refusal and audit detail every guard writes', () => {
    expect(access.permissionRefusal(seat('owner', OPS), 'impersonation_refused', 'settings.payout.write')).toEqual({
      code: 'impersonation_refused',
      meta: { outcome: 'refused', reason: 'impersonation_refused', permission: 'settings.payout.write', role: 'owner', impersonatedBy: OPS },
      detail: 'settings.payout.write',
      hold: null,
    })
    expect(access.permissionRefusal(seat('finance', null), 'register.source.connect', 'register.source.connect')).toEqual({
      code: 'permission_denied',
      meta: { outcome: 'refused', reason: 'permission_denied', permission: 'register.source.connect', role: 'finance' },
      detail: 'register.source.connect',
      hold: null,
    })
  })

  /* SECURITY-R1 SEC-011 / SEC-015: a held session holds nothing — reads included — enters no
     area, and every verb answers the hold's own code. */
  it('a held session: can() is false for every verb, assert() throws the hold code, no area opens', () => {
    const codeOf = (fn: () => void) => {
      try {
        fn()
        return null
      } catch (e) {
        return (e as { code?: string }).code ?? 'no-code'
      }
    }
    for (const [hold, refusal] of [['mfa_enrolment', 'mfa_required'], ['trading_prohibition', 'trading_prohibition_stale']] as const) {
      const held = { ...seat('owner', null), hold }
      for (const p of PERMISSIONS) expect(access.can(held as never, p), `${hold} ${p}`).toBe(false)
      expect(codeOf(() => access.assert(held as never, 'register.read'))).toBe(refusal)
      expect(codeOf(() => access.assert(held as never, 'settings.members.write'))).toBe(refusal)
      expect(access.mayEnterArea(held as never, 'register')).toBe(false)
      expect(access.holdRefusal(held as never)).toBe(refusal)
      expect(access.permissionRefusal(held as never, refusal, 'register.read')).toEqual({
        code: 'permission_denied',
        meta: { outcome: 'refused', reason: refusal, permission: 'register.read', role: 'owner' },
        detail: refusal,
        hold: refusal,
      })
    }
    expect(access.holdRefusal(seat('owner', null) as never)).toBeNull()
    expect(access.can(seat('owner', null) as never, 'register.read')).toBe(true)
  })
})

/* THE MEMBERSHIP PERIMETER (0100; BUILD-SPEC §2.5). A role belongs to its organisation's type.
   The database refuses a misfit seat at COMMIT (tests/db/member-role-fit.test.ts); these are the
   TypeScript halves: `roleFits`, and `can` / `mayEnterArea` answering false for a misfit. */
describe('a role that does not fit its organisation holds nothing (0100)', () => {
  const seat = (role: string | null, orgType: string | null) =>
    ({
      sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
      organizationId: 'o', organizationName: 'O', role, orgType, kybTier: 'T2',
      memberships: [], impersonatedBy: null, ip: null,
    }) as unknown as import('@/lib/auth/session').AppSession

  it('roleFits answers true for exactly the roles of each org type', () => {
    for (const [orgType, roles] of Object.entries(ROLES_BY_ORG_TYPE)) {
      for (const role of ALL_ROLES) {
        expect(roleFits(orgType as never, role), `${role} in ${orgType}`).toBe((roles as readonly string[]).includes(role))
      }
    }
  })

  it('roleFits refuses a null, an unknown slug and a comma-joined Better Auth role', () => {
    expect(roleFits(null, 'owner')).toBe(false)
    expect(roleFits('customer', null)).toBe(false)
    expect(roleFits('customer', 'auditor_ro')).toBe(false)
    expect(roleFits('customer', 'owner,signing_officer')).toBe(false)
    expect(roleFits('customer', 'Owner')).toBe(false)
    expect(roleFits('nonsense' as never, 'owner')).toBe(false)
  })

  it('can() is false for every verb of a staff or index role seated in a customer organisation', () => {
    for (const role of [...STAFF_ROLES, ...ROLES_BY_ORG_TYPE.benchmark_admin] as Role[]) {
      for (const p of PERMS[role]) expect(access.can(seat(role, 'customer'), p), `${role}@customer → ${p}`).toBe(false)
      // …and true in its own organisation type, so the refusal is the misfit, not the verb.
      for (const p of PERMS[role]) expect(access.can(seat(role, orgTypeOfRole(role)), p), `${role} → ${p}`).toBe(true)
    }
  })

  it('assert() refuses a misfit seat with the permission code', () => {
    expect(() => access.assert(seat('ops_admin', 'customer'), 'admin.users')).toThrow('admin.users')
    expect(() => access.assert(seat('index_admin', 'customer'), 'index.point.publish')).toThrow('index.point.publish')
  })

  it('mayEnterArea() opens nothing to a misfit seat, and its own areas to a fitting one', () => {
    for (const area of ['admin', 'desk', 'compliance', 'register', 'market'] as const) {
      expect(access.mayEnterArea(seat('ops_admin', 'customer'), area), `ops_admin@customer → ${area}`).toBe(false)
    }
    expect(access.mayEnterArea(seat('index_admin', 'customer'), 'index')).toBe(false)
    expect(access.mayEnterArea(seat('ops_admin', 'te_staff'), 'admin')).toBe(true)
    expect(access.mayEnterArea(seat('index_admin', 'benchmark_admin'), 'index')).toBe(true)
    expect(access.mayEnterArea(seat('owner', 'customer'), 'register')).toBe(true)
  })

  it('carries a sentence-free corpus rule for both new refusal codes', () => {
    expect(refusalRule('role_not_in_org')).toMatch(/ADR-09/)
    expect(refusalRule('owner_by_owner_only')).toMatch(/ADR-11/)
  })
})
