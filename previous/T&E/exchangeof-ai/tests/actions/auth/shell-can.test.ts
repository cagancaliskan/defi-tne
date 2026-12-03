/* The shell promises only what the product will do (Wave 0 round 4, verdict3-1 #9).

   `authedShellData` (lib/queries/auth/shell.ts) filtered the rail and the palette with
   `hasPermission(session.role, …)` — the role alone. Two things then drew a control that
   refuses: an impersonated session (which only reads, lib/auth/access.ts) was offered "New
   listing", a page whose one purpose is a write `assert()` refuses it; and a seat whose role does
   not fit its organisation (0100) was offered its role's areas while `mayEnterArea` refused
   every one of them.

   The shell cannot import `can` (access.ts imports the shell — a cycle), so `shellCan` restates
   it from lib/auth/roles.ts. This file holds the two equal over every role, organisation type,
   verb and impersonation flag, holds `shellAreas` to `mayEnterArea`, and checks that the shell
   hands `shellData` exactly these predicates. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { OrgType } from '@/domain/enums'
import { ALL_ROLES, PERMISSIONS, ROLES_BY_ORG_TYPE, type Permission, type Role } from '@/lib/auth/roles'
import { AREAS, type AreaKey } from '@/lib/routes'

const ADMIN = '99999999-9999-4999-8999-999999999999'

const h = vi.hoisted(() => ({ access: null as { areas: ReadonlySet<string>; can: (p: string) => boolean } | null }))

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
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
}))
// The shell's own data needs a request (translations, cookies); what is under test is the
// ACCESS it is handed, so that is all the stub keeps.
vi.mock('@/components/app/shell-data', () => ({
  shellData: async (_locale: string, _current: string, access?: { areas: ReadonlySet<string>; can: (p: string) => boolean }) => {
    h.access = access ?? null
    return { areas: [], nav: [], palette: [] }
  },
}))

const { can, mayEnterArea } = await import('@/lib/auth/access')
const { authedShellData, shellAreas, shellCan } = await import('@/lib/queries/auth/shell')

const ORG_TYPES = Object.keys(ROLES_BY_ORG_TYPE) as OrgType[]

function session(role: Role | null, orgType: OrgType | null, impersonatedBy: string | null = null) {
  return {
    sessionId: 's', userId: 'u', name: 'Ruth Adeyemi', email: 'e@example.com', status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'Lakeshore', role, orgType, kybTier: 'T2' as const, grants: [] as const, accountKind: 'company' as const, activeMembers: 2, memberships: [], impersonatedBy, ip: null,
  }
}

beforeEach(() => {
  h.access = null
})

describe('shellCan is can()', () => {
  it('agrees for every role × organisation type × verb × impersonation', () => {
    let compared = 0
    for (const role of ALL_ROLES) {
      for (const orgType of ORG_TYPES) {
        for (const by of [null, ADMIN]) {
          const s = session(role, orgType, by)
          for (const p of PERMISSIONS) {
            expect(shellCan(s, p), `${role}@${orgType}${by ? ' impersonated' : ''} ${p}`).toBe(can(s, p))
            compared++
          }
        }
      }
    }
    expect(compared).toBe(ALL_ROLES.length * ORG_TYPES.length * 2 * PERMISSIONS.length)
  })

  it('no role, or no organisation, holds nothing', () => {
    expect(shellCan(session(null, 'customer'), 'register.read')).toBe(false)
    expect(shellCan(session('owner', null), 'register.read')).toBe(false)
  })
})

describe('shellAreas is mayEnterArea()', () => {
  it('draws exactly the areas the frames would admit, for every role × organisation type', () => {
    for (const role of ALL_ROLES) {
      for (const orgType of ORG_TYPES) {
        const s = session(role, orgType)
        const drawn = new Set(shellAreas(s))
        for (const a of AREAS) expect(drawn.has(a.key as AreaKey), `${role}@${orgType} ${a.key}`).toBe(mayEnterArea(s, a.key as AreaKey))
      }
    }
  })

  it('an impersonation reads, so it keeps every area the seat reads', () => {
    expect(shellAreas(session('signing_officer', 'customer', ADMIN))).toEqual(shellAreas(session('signing_officer', 'customer')))
  })
})

describe('authedShellData hands the shell these predicates', () => {
  it('an impersonated signing officer: its areas, its reads, and not "New listing"', async () => {
    await authedShellData(session('signing_officer', 'customer', ADMIN) as never, 'en', '/market')
    expect([...(h.access?.areas ?? [])].sort()).toEqual(['market', 'register'])
    expect(h.access?.can('register.read')).toBe(true)
    expect(h.access?.can('listing.create'), 'lib/nav/market.ts gates "New listing" on listing.create').toBe(false)
  })

  it("the same seat in its own session is offered it", async () => {
    await authedShellData(session('signing_officer', 'customer') as never, 'en', '/market')
    expect(h.access?.can('listing.create')).toBe(true)
  })

  it('a misfit seat (a staff role in a customer organisation) is offered no area and no verb', async () => {
    await authedShellData(session('ops_admin', 'customer') as never, 'en', '/admin')
    expect([...(h.access?.areas ?? [])]).toEqual([])
    expect(h.access?.can('admin.users')).toBe(false)
  })
})

/* THE AREA TAB OPENS WHERE THE SEAT MAY READ (25 Sep 2026, founder answer 5; ADR-0012). A
   staff page carries a read rule (lib/auth/page-read.ts), so an area's root is not every seat's
   page: IT enters the desk for instrument rules and register-ops, and `/desk` refuses it. The
   tab's href is `entryOf(area, access.can)` (lib/nav/entry.ts) over the same `can` this file
   holds equal to `can()` — the root where it opens, else the first rail page that does. */
describe('the area tab is the area\'s entry for the seat', () => {
  it('shell-data builds each tab\'s href from entryOf over the seat\'s own predicate', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync('components/app/shell-data.ts', 'utf8')
    expect(src).toMatch(/href: access \? entryOf\(a\.key as AreaKey, access\.can\) : a\.root/)
  })

  // W6-R (w6-staff-merges.md §4): IT's desk is Reports (Customer registers), its compliance Records (Halts).
  it('an ops_admin seat: Admin at its root, Desk at Reports, Compliance at Records', async () => {
    const { entryOf } = await import('@/lib/nav/entry')
    await authedShellData(session('ops_admin', 'te_staff') as never, 'en', '/admin')
    const can = h.access!.can as (p: Permission) => boolean
    expect([...(h.access?.areas ?? [])].sort()).toEqual(['admin', 'compliance', 'desk'])
    expect(entryOf('admin', can)).toBe('/admin')
    expect(entryOf('desk', can)).toBe('/desk/reports')
    expect(entryOf('compliance', can)).toBe('/compliance/records')
  })

  it('a desk seat is offered the desk alone, at its root (F6: no Compliance tab)', async () => {
    const { entryOf } = await import('@/lib/nav/entry')
    await authedShellData(session('desk', 'te_staff') as never, 'en', '/desk')
    expect([...(h.access?.areas ?? [])]).toEqual(['desk'])
    expect(entryOf('desk', h.access!.can as (p: Permission) => boolean)).toBe('/desk')
  })

  it('an officer opens the desk at the Weekly review (W5-S: /desk is Today, the desk\'s)', async () => {
    const { entryOf } = await import('@/lib/nav/entry')
    await authedShellData(session('officer_ceo', 'te_staff') as never, 'en', '/desk/reports')
    expect(entryOf('desk', h.access!.can as (p: Permission) => boolean)).toBe('/desk/reports')
  })

  it('a compliance seat opens the desk at Transfers, the first desk page it reads', async () => {
    const { entryOf } = await import('@/lib/nav/entry')
    await authedShellData(session('compliance', 'te_staff') as never, 'en', '/compliance')
    expect(entryOf('desk', h.access!.can as (p: Permission) => boolean)).toBe('/desk/transfers')
    expect(entryOf('compliance', h.access!.can as (p: Permission) => boolean)).toBe('/compliance')
  })
})

