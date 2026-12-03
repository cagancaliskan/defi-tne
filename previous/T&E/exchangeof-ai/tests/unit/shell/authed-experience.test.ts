/* authedShellData passes the account's experience to the shell (Round 3 Stage 2, 9 Oct 2026;
   lib/queries/auth/shell.ts, lib/ui/audience.ts `experienceOf`).

   The session's kind and active members decide it — departments arrive in Stage 3 (0 until then) —
   and only a customer seat has one. The account menu's role line follows it: "Personal account"
   for a personal account, none for Just me, the role's word for a team. */
import { describe, expect, it, vi } from 'vitest'

import { routes } from '@/lib/routes'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('no database')
  },
  authSql: () => {
    throw new Error('no database')
  },
  migratorSql: () => {
    throw new Error('no database')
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
vi.mock('@/lib/queries/charts/palette', () => ({ chartPaletteItems: async () => [] }))

const seen: unknown[] = []
vi.mock('@/components/app/shell-data', () => ({
  shellData: async (_locale: string, _current: string, access: { experience?: string | null }) => {
    seen.push(access.experience ?? null)
    return {
      areas: [],
      nav: [],
      palette: [],
      experience: access.experience ?? null,
      labels: { personalAccount: 'Personal account', roleNames: { owner: 'Owner', desk: 'Desk' }, commandCharts: 'Price charts', chartItem: '{series}' },
    }
  },
}))

const { authedShellData } = await import('@/lib/queries/auth/shell')

function session(over: { accountKind?: 'company' | 'personal'; activeMembers?: number; orgType?: 'customer' | 'te_staff'; role?: 'owner' | 'desk' }) {
  return {
    sessionId: 's', userId: 'u', name: 'Ruth Adeyemi', email: 'e@example.com', status: 'active' as const, locale: 'en' as const,
    organizationId: 'o', organizationName: 'Lakeshore', role: over.role ?? 'owner', orgType: over.orgType ?? 'customer', kybTier: 'T2' as const,
    grants: [] as const, accountKind: over.accountKind ?? 'company', activeMembers: over.activeMembers ?? 3, memberships: [], impersonatedBy: null, ip: null,
  }
}

const shellOf = (s: ReturnType<typeof session>) => authedShellData(s as never, 'en', routes.register.root)

describe('the experience reaches the shell', () => {
  it('personal, Just me and a team, from the session', async () => {
    seen.length = 0
    expect((await shellOf(session({ accountKind: 'personal', activeMembers: 1 }))).experience).toBe('personal')
    expect((await shellOf(session({ activeMembers: 1 }))).experience).toBe('solo')
    expect((await shellOf(session({ activeMembers: 4 }))).experience).toBe('team')
    expect(seen).toEqual(['personal', 'solo', 'team'])
  })

  it('a staff seat has none', async () => {
    expect((await shellOf(session({ orgType: 'te_staff', role: 'desk', activeMembers: 1 }))).experience).toBeNull()
  })

  it('the role line follows it: "Personal account", none for Just me, the role for a team', async () => {
    expect((await shellOf(session({ accountKind: 'personal', activeMembers: 1 }))).user?.roleLine).toBe('Personal account')
    expect((await shellOf(session({ activeMembers: 1 }))).user?.roleLine).toBeNull()
    expect((await shellOf(session({ activeMembers: 4 }))).user?.roleLine).toBe('Owner')
    // A staff seat of one keeps its role word: "Just me" is a customer's experience only.
    expect((await shellOf(session({ orgType: 'te_staff', role: 'desk', activeMembers: 1 }))).user?.roleLine).toBe('Desk')
  })
})
