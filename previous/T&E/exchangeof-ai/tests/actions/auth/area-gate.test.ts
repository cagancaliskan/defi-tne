/* The AREA half of authorization — the check that runs before any permission does.

   The wave-2 build expressed "which areas may this seat enter?" twice: once in
   `AREAS_BY_ROLE`, which the shell navigates by, and once per area inside that area's own
   frame, by hand. The two drifted, and they drifted in the direction that costs the most:
   `MarketFrame` asked only whether the ORG TYPE was a customer, so `finance` and `engineer`
   — customer roles holding `['register']` and nothing else — were served `/market`,
   `/market/listings`, `/market/browse` and `/signatures` in full, with no refusal and no
   `audit_event` (verified 16 Sep against the dev preview on :3000: 200, no `role="alert"`,
   no row). `RegisterFrame` refused the wrong org type visibly but wrote no row, so the
   refusal existed on screen and nowhere else.

   `mayEnterArea` is now the one predicate and it reads the one matrix. These tests hold it
   to the matrix rather than to a second copy of the answer — a test that restates the
   expected areas role by role would pass a matrix that had been edited wrongly. */
import { describe, expect, it, vi } from 'vitest'

import { ALL_ROLES, orgTypeOfRole, type Role } from '@/lib/auth/roles'
import { AREAS_BY_ROLE, areasFor } from '@/lib/queries/auth/shell'
import { AREAS, routes, type AreaKey } from '@/lib/routes'
import { AUDIT_ACTIONS } from '@/domain/audit'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('tests/actions: no database in this suite') },
  authSql: () => { throw new Error('tests/actions: no database in this suite') },
  migratorSql: () => { throw new Error('tests/actions: no database in this suite') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

/* `lib/auth/access` imports the session module for its two error classes, and that module
   reaches Better Auth and the database at import time. The predicate under test needs
   neither — it reads a role and a matrix — so the module is replaced whole, the same way
   tests/actions/auth/guard.test.ts does it. */
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
}))

const { AREA_DENIED_ACTION, areaDeniedAction, areaOfRoute, mayEnterArea } = await import('@/lib/auth/access')

/** A session holding `role`, seated in an organisation of that role's own type. Only the role
 *  decides an area (ADR-08: the organisation is in the session, and the role is the role held
 *  THERE) — once the seat fits its organisation (0100, `roleFits`): an `ops_admin` slug in a
 *  customer organisation enters nothing, which is the membership perimeter, not this matrix. */
function seat(role: Role | null) {
  return {
    sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com',
    status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'O', role,
    orgType: role ? orgTypeOfRole(role) : ('customer' as const), kybTier: 'T0' as const,
    grants: [] as const, accountKind: 'company' as const, activeMembers: 2, memberships: [], impersonatedBy: null, ip: null,
  }
}

describe('mayEnterArea', () => {
  it('agrees with AREAS_BY_ROLE for every role × every area', () => {
    for (const role of ALL_ROLES) {
      for (const { key } of AREAS) {
        expect(mayEnterArea(seat(role), key as AreaKey), `${role} → ${key}`).toBe(AREAS_BY_ROLE[role].includes(key as AreaKey))
      }
    }
  })

  it('refuses a seat with no role at all', () => {
    for (const { key } of AREAS) expect(mayEnterArea(seat(null), key as AreaKey)).toBe(false)
  })

  /* The four that produced the failures. Named explicitly because the matrix-wide test
     above would still pass if `AREAS_BY_ROLE` itself were widened to make them go away. */
  it('keeps a finance and an engineer seat out of the market', () => {
    expect(areasFor('finance')).not.toContain('market')
    expect(mayEnterArea(seat('finance'), 'market')).toBe(false)
    expect(mayEnterArea(seat('engineer'), 'market')).toBe(false)
    expect(mayEnterArea(seat('viewer'), 'market')).toBe(false)
  })

  it('keeps a provider seat out of the register', () => {
    expect(mayEnterArea(seat('account_owner'), 'register')).toBe(false)
    expect(mayEnterArea(seat('provider_engineer'), 'register')).toBe(false)
  })

  it('lets the market roles into the market', () => {
    for (const role of ['owner', 'admin', 'finops', 'signing_officer', 'buyer_officer'] as Role[]) {
      expect(mayEnterArea(seat(role), 'market'), role).toBe(true)
    }
  })

  it('keeps every staff role out of the index (GOV3, expressed as an area)', () => {
    for (const role of ['desk', 'desk_lead', 'compliance', 'head_compliance', 'ops_admin', 'officer_ceo', 'officer_cto', 'officer_fin'] as Role[]) {
      expect(mayEnterArea(seat(role), 'index'), role).toBe(false)
    }
  })
})

describe('areaOfRoute', () => {
  it('maps an area root and everything under it', () => {
    expect(areaOfRoute(routes.market.root)).toBe('market')
    expect(areaOfRoute(routes.market.transferNew)).toBe('market')
    expect(areaOfRoute(routes.market.evidence('abc'))).toBe('market')
    expect(areaOfRoute(routes.register.root)).toBe('register')
    expect(areaOfRoute(routes.register.commitments)).toBe('register')
  })

  /* The document record moved INTO the market at M1 and is the market by `areaOf` alone. The
     `/signatures` branch `areaOfRoute` carried for the inbox went with the page at M4
     (23 Sep 2026): /signatures and /signatures/:id answer 308 (lib/routes.ts `RETIRED`) before
     any page renders, so there is no page left there for a gate to gate — and the path is no
     area of its own. */
  it('treats the document record as the market, and /signatures as no area any more', () => {
    expect(areaOfRoute(routes.market.document('doc-1'))).toBe('market')
    expect(areaOfRoute(routes.market.view('money'))).toBe('market')
    expect(areaOfRoute('/signatures')).toBeNull()
  })

  /* The market workspace keeps its whole state in the query (plan §1.1), so the gate is
     handed `/market?i=…&sel=…&tab=…`. A prefix test on the raw string reads that as neither
     `/market` nor under it — the area gate would have let every seat through as "not an
     area". Each builder the workspace uses is checked, plus a fragment, which is not the
     path either. */
  it('reads the area from the path, never from the query or the fragment', () => {
    expect(areaOfRoute('/market?i=x&sel=y&tab=money')).toBe('market')
    expect(areaOfRoute(routes.market.view('history'))).toBe('market')
    expect(areaOfRoute(routes.market.sheet('transfer', '00000000-0000-4000-8000-000000000001'))).toBe('market')
    expect(areaOfRoute(routes.market.ask('openai_gc'))).toBe('market')
    expect(areaOfRoute(`${routes.market.root}#blotter`)).toBe('market')
    expect(areaOfRoute(`${routes.market.view('money')}&state=waiting`)).toBe('market')
    expect(areaOfRoute(`${routes.register.root}?tab=timeline`)).toBe('register')
    // A query that merely MENTIONS an area never grants it one.
    expect(areaOfRoute(`${routes.method}?next=/market`)).toBeNull()
    expect(areaOfRoute('/marketplace?tab=money')).toBeNull()
  })

  // Not areas: the customer-entity surfaces have their own gate (`customerOnlyGate`) and
  // every customer role may open them.
  it('has no area for the auth and settings surfaces', () => {
    for (const p of [routes.home, routes.auth.login, routes.method, routes.settings.root, routes.settings.section('payments'), routes.settings.auditExport]) {
      expect(areaOfRoute(p), p).toBeNull()
    }
  })
})

describe('the audit action a refused area is recorded under', () => {
  it('names one for every area', () => {
    for (const { key } of AREAS) expect(AREA_DENIED_ACTION[key as AreaKey], key).toBe(`${key}.access_denied`)
  })

  it("uses only names domain/audit's catalogue carries", () => {
    const known = new Set<string>(AUDIT_ACTIONS)
    for (const { key } of AREAS) expect(known.has(areaDeniedAction(key as AreaKey)), `${key}.access_denied`).toBe(true)
  })
})
