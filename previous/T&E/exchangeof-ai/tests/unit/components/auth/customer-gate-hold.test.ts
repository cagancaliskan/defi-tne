/* A HELD session at the gate (SECURITY-R1 SEC-011, SEC-015; W1-L3, 25 Sep 2026).
   components/auth/customer-gate.tsx.

   Under a hold `mayEnterArea` refuses every area. The gate used to answer that like any other
   refusal — `permission_denied`, "Your role does not include this area", "Go to your area" — which
   was false for a held owner at their own /register and led nowhere. Now:
     · the hold is named ONLY when it is the whole reason: the seat would enter without it;
     · its remedy is the account page (`routes.account.security`), which opens under a hold;
     · the audit row is the area's own, with the hold as its reason;
     · a seat that is refused anyway is refused as before (`permission_denied`), held or not —
       the smoke sweep's refused half reads that code. */
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const audit = vi.hoisted(() => ({ rows: [] as { action: string; resource: string; meta: Record<string, unknown> }[] }))

vi.mock('@/lib/auth/session', () => {
  class NotPermitted extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  }
  return {
    NotPermitted,
    getSession: async () => null,
    crossesBarrier: (s: { orgType: string | null }) => s.orgType === 'te_staff',
    recordBarrierAttempt: async () => 'ae-barrier',
  }
})
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async () => 'ae-x',
  writeAuditOnce: async (_key: string, row: { action: string; resource: string; meta: Record<string, unknown> }) => {
    audit.rows.push({ action: row.action, resource: row.resource, meta: row.meta })
    return `ae-${audit.rows.length}`
  },
}))
vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: async () => {
    throw new Error('no database in this suite')
  },
  raw: () => '',
  rows: async () => [],
  readOrNull: async () => null,
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
}))
// `palette`: lib/queries/auth/shell.ts filters it since SECURITY-R2's H-9 (⌘K drops People for a
// personal account), so the stand-in carries an empty one, as tests/perimeter/area-gates.test.ts does.
vi.mock('@/components/app/shell-data', () => ({ shellData: async () => ({ areas: [], nav: [], palette: [], org: null, user: null }) }))
vi.mock('@/components/app/shell', () => ({ Shell: function Shell(props: { children?: ReactNode }) { return props.children ?? null } }))
vi.mock('@/components/figure/state-chip', () => ({ StateChip: function StateChip() { return null } }))
vi.mock('@/i18n/navigation', () => ({ Link: function Link() { return null } }))
vi.mock('next-intl/server', () => ({
  getTranslations: async (ns: string) => Object.assign((key: string) => `${ns}.${key}`, { raw: (key: string) => `${ns}.${key}`, has: () => true }),
}))

const gate = await import('@/components/auth/customer-gate')
const { Refusal } = await import('@/components/app/refusal')
const { AUTH_REFUSALS } = await import('@/components/auth/refusals')
const { routes } = await import('@/lib/routes')

type RefusalProps = { code: string; rule: string; message: string; auditId?: string; action?: { label: string; href: string } }

function findRefusal(node: ReactNode): ReactElement<RefusalProps> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const hit = findRefusal(n)
      if (hit) return hit
    }
    return null
  }
  if (!isValidElement(node)) return null
  if (node.type === Refusal) return node as ReactElement<RefusalProps>
  return findRefusal((node.props as { children?: ReactNode }).children)
}

function hasHeading(node: ReactNode): boolean {
  if (Array.isArray(node)) return node.some(hasHeading)
  if (!isValidElement(node)) return false
  if (node.type === 'h1') return true
  return hasHeading((node.props as { children?: ReactNode }).children)
}

function seat(role: string, orgType: string, hold: 'mfa_enrolment' | 'trading_prohibition' | null) {
  return {
    sessionId: `s-${role}`, userId: `u-${role}`, name: 'n', email: 'e@example.com', status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'O', role, orgType, kybTier: 'T2' as const, memberships: [], impersonatedBy: null, ip: null, hold,
  } as never
}

beforeEach(() => {
  audit.rows.length = 0
})

describe('areaGate under a hold', () => {
  it('a held owner at their own /register is told to turn on two-step sign-in, with the account page as the way on', async () => {
    const out = await gate.areaGate(seat('owner', 'customer', 'mfa_enrolment'), 'en', routes.register.commitments)
    const ref = findRefusal(out)
    expect(ref?.props.code).toBe('mfa_required')
    expect(ref?.props.rule).toBe(AUTH_REFUSALS.mfa_required)
    expect(ref?.props.message).toBe('auth.refusals.mfa_required')
    expect(ref?.props.action).toEqual({ label: 'auth.remedy.turnOnTwoStep', href: routes.account.security })
    expect(hasHeading(out)).toBe(true)
    expect(audit.rows).toEqual([
      { action: 'register.access_denied', resource: routes.register.commitments, meta: { role: 'owner', org_type: 'customer', reason: 'mfa_required' } },
    ])
    expect(ref?.props.auditId).toBe('ae-1')
  })

  it('a staff seat whose prohibition is stale is told to sign it, at its own /desk', async () => {
    const out = await gate.areaGate(seat('ops_admin', 'te_staff', 'trading_prohibition'), 'en', routes.desk.root)
    const ref = findRefusal(out)
    expect(ref?.props.code).toBe('trading_prohibition_stale')
    expect(ref?.props.action?.href).toBe(routes.account.security)
  })

  it('a held seat at an area it could not enter anyway is refused as before, permission_denied', async () => {
    const out = await gate.areaGate(seat('owner', 'customer', 'mfa_enrolment'), 'en', routes.desk.root)
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
    expect(audit.rows.map((r) => r.meta.reason)).toEqual([undefined])
  })

  it('areaRefusal (a frame that owns its shell) draws no heading unless asked', async () => {
    const body = await gate.areaRefusal(seat('owner', 'customer', 'mfa_enrolment'), routes.register.commitments)
    expect(findRefusal(body)?.props.code).toBe('mfa_required')
    expect(hasHeading(body)).toBe(false)
  })

  it('an unheld seat is untouched: through where the matrix allows, permission_denied where it does not', async () => {
    expect(await gate.areaGate(seat('owner', 'customer', null), 'en', routes.register.commitments)).toBeNull()
    expect(findRefusal(await gate.areaGate(seat('owner', 'customer', null), 'en', routes.desk.root))?.props.code).toBe('permission_denied')
  })
})

describe('customerOnlyGate under a hold', () => {
  it('a held customer seat meets the hold at settings', async () => {
    const out = await gate.customerOnlyGate(seat('owner', 'customer', 'mfa_enrolment'), 'en', routes.settings.section('people'), 'settings.access_denied')
    expect(findRefusal(out)?.props.code).toBe('mfa_required')
    expect(audit.rows[0]).toMatchObject({ action: 'settings.access_denied', meta: { reason: 'mfa_required' } })
  })

  it('a held seat of another organisation type is refused as before (the surface is not theirs, held or not)', async () => {
    const out = await gate.customerOnlyGate(seat('ops_admin', 'te_staff', 'mfa_enrolment'), 'en', routes.settings.root, 'settings.access_denied')
    expect(findRefusal(out)?.props.code).toBe('permission_denied')
  })

  it('an unheld customer seat passes', async () => {
    expect(await gate.customerOnlyGate(seat('viewer', 'customer', null), 'en', routes.settings.section('company'), 'settings.access_denied')).toBeNull()
    expect(audit.rows).toEqual([])
  })
})
