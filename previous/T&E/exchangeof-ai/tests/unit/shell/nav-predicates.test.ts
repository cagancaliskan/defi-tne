/* A MENU ENTRY MAY WAIT FOR A FACT (Round 4 · Part 2, debt register #67; lib/nav/predicates.ts,
   components/app/shell-data.ts).

   The provider's Briefing was drawn in the rail whether or not its curve had cleared the anonymity
   rule, so a provider with a thin market was sent to a page with one sentence on it. The entry now
   names `visibleIf: 'provider.briefingCleared'`, and the shell reads that predicate once per request
   for the request's own session, before it builds the rail and ⌘K. This file holds:

     1  the registry: every `visibleIf` names a predicate that has a reader, and Briefing names its own;
     2  the readers: the provider reader asks `briefingCleared` (the page's own `briefing().ok`) and
        only for a provider seat with an organisation and no hold;
     3  the resolver: each predicate is read once; a reader that throws is false and logged; no
        session, nothing holds;
     4  the shell, run whole (the English bundle behind a stand-in `t`, as single-view-label.test.ts
        does): a provider seat's rail and palette both carry Briefing exactly when the briefing has
        cleared; a predicate that cannot be read hides it; a shell built for another seat than the
        request's reads nothing and hides it; a staff or customer seat never reads the briefing at
        all; with no seat (the dev surfaces) nothing is filtered. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Tree = { [k: string]: string | Tree }
const BUNDLE = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', '.generated', 'messages', 'en.json'), 'utf8')) as Tree
const lookup = (key: string): string | Tree | undefined => {
  let n: string | Tree | undefined = BUNDLE
  for (const k of key.split('.')) n = typeof n === 'object' ? n[k] : undefined
  return n
}

vi.mock('next-intl/server', () => ({
  getTranslations: async () => {
    const t = (key: string) => {
      const v = lookup(key)
      return typeof v === 'string' ? v : key
    }
    t.raw = (key: string) => lookup(key)
    t.has = (key: string) => lookup(key) !== undefined
    return t
  },
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))

const state = vi.hoisted(() => ({
  session: null as null | Record<string, unknown>,
  cleared: false as boolean | 'throw',
  briefingReads: 0,
  sessionReads: 0,
}))
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => {
    state.sessionReads++
    return state.session
  },
}))
vi.mock('@/lib/queries/provider/briefing', () => ({
  briefingCleared: async () => {
    state.briefingReads++
    if (state.cleared === 'throw') throw new Error('relation does not exist')
    return state.cleared
  },
}))

const { shellData } = await import('@/components/app/shell-data')
const { NAV } = await import('@/lib/nav')
const { NAV_PREDICATES, NAV_PREDICATE_READERS, predicatesNamed, resolveNavPredicates, shownBy } = await import('@/lib/nav/predicates')
const { AREAS_BY_ROLE } = await import('@/lib/auth/areas')
const { hasPermission } = await import('@/lib/auth/roles')
const { routes } = await import('@/lib/routes')
const { setLogSink } = await import('@/lib/log')

type Role = Parameters<typeof hasPermission>[0]

const logged: string[] = []
setLogSink((line) => logged.push(line))

const providerSession = (over: Record<string, unknown> = {}) => ({
  userId: 'u-1', organizationId: 'org-p', orgType: 'provider', role: 'account_owner', hold: null, ...over,
})

const accessOf = (role: Role) => ({ areas: new Set(AREAS_BY_ROLE[role]), can: (p: Parameters<typeof hasPermission>[1]) => hasPermission(role, p), role })

async function shellAs(role: Role, current: string) {
  const shell = await shellData('en', current, accessOf(role) as never)
  return {
    rail: shell.nav.flatMap((g) => g.items.map((i) => i.href)),
    palette: shell.palette.map((i) => i.href),
  }
}

beforeEach(() => {
  state.session = null
  state.cleared = false
  state.briefingReads = 0
  state.sessionReads = 0
  logged.length = 0
})

describe('1 · the registry', () => {
  it('every visibleIf names a predicate with a reader; every predicate has one', () => {
    const named = predicatesNamed(NAV)
    for (const p of named) expect(NAV_PREDICATES as readonly string[]).toContain(p)
    expect(Object.keys(NAV_PREDICATE_READERS).sort()).toEqual([...NAV_PREDICATES].sort())
  })

  it("the provider's Briefing waits for provider.briefingCleared, and is the only entry that waits", () => {
    const waiting = NAV.flatMap((a) => a.groups.flatMap((g) => g.items)).filter((i) => i.visibleIf)
    expect(waiting.map((i) => [i.href, i.visibleIf])).toEqual([[routes.provider.briefing, 'provider.briefingCleared']])
  })

  it('shownBy: no fact, shown; a fact that holds, shown; one that does not, hidden; no seat, unfiltered', () => {
    const item = { visibleIf: 'provider.briefingCleared' as const }
    expect(shownBy({}, new Set())).toBe(true)
    expect(shownBy(item, new Set(['provider.briefingCleared'] as const))).toBe(true)
    expect(shownBy(item, new Set())).toBe(false)
    expect(shownBy(item, null)).toBe(true)
  })
})

describe('2 · the provider reader asks the page\'s own question, only for a provider seat', () => {
  const read = NAV_PREDICATE_READERS['provider.briefingCleared']

  it('a provider seat: the briefing\'s answer, both ways', async () => {
    state.cleared = true
    expect(await read(providerSession() as never)).toBe(true)
    state.cleared = false
    expect(await read(providerSession() as never)).toBe(false)
    expect(state.briefingReads).toBe(2)
  })

  it('a customer seat, a seat with no organisation, a held seat: false, without asking', async () => {
    state.cleared = true
    for (const over of [{ orgType: 'customer', role: 'owner' }, { organizationId: null }, { hold: 'mfa_enrolment' }]) {
      expect(await read(providerSession(over) as never), JSON.stringify(over)).toBe(false)
    }
    expect(state.briefingReads).toBe(0)
  })
})

describe('3 · the resolver', () => {
  it('reads each predicate once, keeps the ones that hold', async () => {
    const reader = vi.fn(async () => true)
    const held = await resolveNavPredicates(['provider.briefingCleared'], providerSession() as never, { 'provider.briefingCleared': reader })
    expect([...held]).toEqual(['provider.briefingCleared'])
    expect(reader).toHaveBeenCalledTimes(1)
  })

  it('a reader that throws is false and logged; no session, nothing holds and nothing is read', async () => {
    const thrower = vi.fn(async () => {
      throw new Error('boom')
    })
    expect([...(await resolveNavPredicates(['provider.briefingCleared'], providerSession() as never, { 'provider.briefingCleared': thrower }))]).toEqual([])
    expect(logged.some((l) => l.includes('nav.predicate_unreadable'))).toBe(true)
    const never = vi.fn(async () => true)
    expect([...(await resolveNavPredicates(['provider.briefingCleared'], null, { 'provider.briefingCleared': never }))]).toEqual([])
    expect(never).not.toHaveBeenCalled()
  })
})

describe('4 · the shell, run whole', () => {
  const briefing = routes.provider.briefing

  it('a provider seat whose briefing has not cleared: Requests and Your record, no Briefing — in the rail and in ⌘K', async () => {
    state.session = providerSession()
    state.cleared = false
    const { rail, palette } = await shellAs('account_owner', routes.provider.root)
    expect(rail).toEqual([routes.provider.root, routes.provider.record])
    expect(palette).not.toContain(briefing)
    expect(state.briefingReads).toBe(1)
  })

  it('once it clears, Briefing is drawn between them and offered in ⌘K', async () => {
    state.session = providerSession()
    state.cleared = true
    const { rail, palette } = await shellAs('account_owner', routes.provider.root)
    expect(rail).toEqual([routes.provider.root, briefing, routes.provider.record])
    expect(palette).toContain(briefing)
  })

  it('on the Briefing page itself, uncleared: no entry is lit, and the header goes back to Requests', async () => {
    state.session = providerSession({ role: 'provider_engineer' })
    state.cleared = false
    const shell = await shellData('en', briefing, accessOf('provider_engineer') as never)
    expect(shell.nav.flatMap((g) => g.items).some((i) => i.current)).toBe(false)
    expect(shell.back?.href).toBe(routes.provider.root)
  })

  it('a briefing that cannot be read hides the entry and says so in the log', async () => {
    state.session = providerSession()
    state.cleared = 'throw'
    const { rail } = await shellAs('account_owner', routes.provider.root)
    expect(rail).not.toContain(briefing)
    expect(logged.some((l) => l.includes('nav.predicate_unreadable'))).toBe(true)
  })

  it('a shell built for another seat than the request\'s session reads nothing and hides the entry', async () => {
    state.session = providerSession({ role: 'provider_viewer' })
    state.cleared = true
    const { rail } = await shellAs('account_owner', routes.provider.root)
    expect(rail).not.toContain(briefing)
    expect(state.briefingReads).toBe(0)
  })

  it('a staff seat and a customer seat never read the session for a predicate, nor the briefing', async () => {
    state.cleared = true
    await shellAs('ops_admin' as Role, routes.desk.root)
    await shellAs('owner', routes.home)
    expect(state.sessionReads).toBe(0)
    expect(state.briefingReads).toBe(0)
  })

  it('with no seat (the dev surfaces) nothing is read and nothing is filtered', async () => {
    const shell = await shellData('en', routes.provider.root)
    expect(shell.nav.flatMap((g) => g.items.map((i) => i.href))).toContain(briefing)
    expect(state.sessionReads).toBe(0)
  })
})
