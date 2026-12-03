/* Wave-3 gate-loop regression (item 2, round 3): reader (regulator_readonly) must not be
   admitted to the index administrator's own console.

   `components/index/index-frame.tsx`'s `indexContext()` used to gate on its own
   hand-maintained `INDEX_READ_ROLES` set, which (wrongly) admitted `reader`. That both
   contradicted `AREAS_BY_ROLE` (lib/queries/auth/shell.ts — reader's only area is
   `regulator`, never `index`) and let the page reach a query
   (`computeWindow` → `windowRows` → `market.v_slice_for_index`, granted to `app_index`
   only) that throws a raw 42501 for `app_regulator`, crashing the page instead of showing
   the REF `IndexFrame` already renders for every other disallowed seat.

   The fix moves `indexContext()` onto `mayEnterArea` (lib/auth/access.ts) — the one
   predicate `AREAS_BY_ROLE` backs, already checked role × area for every role in
   tests/actions/auth/area-gate.test.ts. These tests hold the SOURCE of index-frame.tsx to
   that predicate (never a second, driftable role list) and hold `mayEnterArea` itself,
   through the same mock as area-gate.test.ts, to the one case that crashed: `reader` ×
   `index`. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { orgTypeOfRole, type Role } from '@/lib/auth/roles'
import { AREAS_BY_ROLE } from '@/lib/queries/auth/shell'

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

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
}))

const { mayEnterArea } = await import('@/lib/auth/access')

/** A seat in the organisation type its role belongs to (0100: a role outside its
 *  organisation's type holds nothing, so a fixture that seated every role in one type would
 *  test the misfit rule, not the area table). A seat with no role sits in the index org. */
function seat(role: string | null) {
  return {
    sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com',
    status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'O', role: role as never,
    orgType: role ? orgTypeOfRole(role as Role) : ('benchmark_admin' as const), kybTier: 'T0' as const,
    grants: [] as const, accountKind: 'company' as const, activeMembers: 2, memberships: [], impersonatedBy: null, ip: null,
  }
}

const INDEX_FRAME_SRC = readFileSync(join(process.cwd(), 'components/index/index-frame.tsx'), 'utf8')

describe('components/index/index-frame.tsx — indexContext().allowed', () => {
  it('is computed from mayEnterArea(session, "index"), not a second hand-maintained role list', () => {
    expect(INDEX_FRAME_SRC).toMatch(/allowed:\s*!!session\s*&&\s*mayEnterArea\(session,\s*'index'\)/)
    expect(INDEX_FRAME_SRC).not.toMatch(/export const INDEX_READ_ROLES/)
  })

  it('refuses the regulator read-only seat (reader has its own landing, /regulator, owned by P5-I)', () => {
    expect(mayEnterArea(seat('reader'), 'index')).toBe(false)
    expect(AREAS_BY_ROLE.reader).not.toContain('index')
  })

  it('still allows every benchmark_admin seat', () => {
    for (const role of ['index_admin', 'index_analyst', 'oversight_member', 'oversight_independent']) {
      expect(mayEnterArea(seat(role), 'index'), role).toBe(true)
    }
  })

  it('refuses a seat with no role at all', () => {
    expect(mayEnterArea(seat(null), 'index')).toBe(false)
  })

  it('the refusal copy no longer promises regulator access it does not grant (both locales)', () => {
    for (const locale of ['en', 'tr']) {
      const src = readFileSync(join(process.cwd(), 'messages', locale, 'index.json'), 'utf8')
      const msg = (JSON.parse(src).refusal as Record<string, string>).index_role_required
      expect(msg.toLowerCase(), `${locale}: ${msg}`).not.toMatch(/regulator|düzenleyici/)
    }
  })
})
