/* Compliance › Members searches by name or organisation, by POST, never by email (Round 4 · Part 2,
   debt register #68; the /admin/orgs/find pattern, BUILD-SPEC-W3-7 V15, SECURITY-R2 SEC2-020).

     · the handler (app/[locale]/(staff)/compliance/members/find/route.ts) — a cross-site post is
       refused before the session is read, signed out is 401, a body that is not a small form is
       refused before it is read, the compliance area and Members' rule are asked before anything
       is sealed, and the answer is a 303 to Members carrying an opaque `?s=` that opens to the
       query for this officer and the `members` scope only — or `?retry=1` for a query too short,
       too long or shaped like an email address, or the bare list for an empty one;
     · the pure half (`_views/members-search.ts`);
     · the page — it posts, reads no `q`, spends the search budget and writes the search's audit row
       (a keyed hash, never the text) before it reads the list with the query. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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

const state = vi.hoisted(() => ({ session: null as null | { userId: string }, refused: false, gated: [] as string[] }))
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => state.session,
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
}))
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))
vi.mock('@/components/auth/customer-gate', () => ({
  areaRefusedInHandler: async (_s: unknown, href: string) => {
    state.gated.push(href)
    return state.refused
  },
}))

const { POST } = await import('@/app/[locale]/(staff)/compliance/members/find/route')
const { openSearch } = await import('@/lib/actions/admin/search')
const { membersQuery, readMembersPost, membersSearchHref, MEMBERS_QUERY_MAX } = await import('@/app/[locale]/(staff)/compliance/_views/members-search')
const { routes } = await import('@/lib/routes')

const OFFICER = '11111111-1111-4111-8111-111111111111'
const OTHER = '33333333-3333-4333-8333-333333333333'
const HOST = 'app.example'

function post(fields: Record<string, string>, headers: Record<string, string> = {}): Request {
  return new Request(`https://${HOST}/en/compliance/members/find`, {
    method: 'POST',
    headers: { host: HOST, origin: `https://${HOST}`, 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(fields).toString(),
  })
}
const ctx = (locale = 'en') => ({ params: Promise.resolve({ locale }) })

beforeEach(() => {
  state.session = { userId: OFFICER }
  state.refused = false
  state.gated = []
})

describe('POST /[locale]/compliance/members/find — the seal', () => {
  it('is the route the W0 builder names', () => {
    expect(routes.compliance.membersFind()).toBe('/compliance/members/find')
  })

  it('refuses a cross-site post before the session is read, and a signed-out one with 401', async () => {
    const cross = await POST(post({ q: 'north' }, { origin: 'https://evil.example' }), ctx())
    expect(cross.status).toBe(403)
    expect(await cross.text()).toBe('cross_origin')
    const own = await POST(post({ q: 'north' }, { origin: 'null', 'sec-fetch-site': 'same-origin' }), ctx())
    expect(own.status).toBe(303)
    for (const headers of [{ origin: 'null' }, { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }] as Record<string, string>[]) {
      expect((await POST(post({ q: 'north' }, headers), ctx())).status, JSON.stringify(headers)).toBe(403)
    }
    state.gated = []
    state.session = null
    expect((await POST(post({ q: 'north' }), ctx())).status).toBe(401)
    expect(state.gated).toEqual([])
  })

  it('refuses a body that is not a small form before reading it, and never gates it', async () => {
    expect((await POST(post({ q: 'north' }, { 'content-type': 'application/json' }), ctx())).status).toBe(415)
    expect((await POST(post({ q: 'x'.repeat(8000) }, { 'content-length': '9000' }), ctx())).status).toBe(413)
    expect((await POST(post({ q: 'x'.repeat(8000) }), ctx())).status).toBe(413)
    expect(state.gated).toEqual([])
  })

  it("asks the compliance area and Members' rule, and answers 403 with no seal when refused", async () => {
    state.refused = true
    const res = await POST(post({ q: 'north' }), ctx())
    expect(res.status).toBe(403)
    expect(res.headers.get('location')).toBeNull()
    expect(state.gated).toEqual(['/compliance/members'])
  })

  it('answers 303 to Members with an opaque ?s= that opens only for this officer and the members scope — never the query', async () => {
    const res = await POST(post({ q: '  Northwind  ' }), ctx('tr'))
    expect(res.status).toBe(303)
    const location = res.headers.get('location')!
    expect(location.startsWith('/tr/compliance/members?s=')).toBe(true)
    expect(location.toLowerCase()).not.toContain('northwind')
    expect(location).not.toMatch(/[?&]q=/)
    const s = new URL(location, `https://${HOST}`).searchParams.get('s')
    expect(openSearch(s, { actor: OFFICER, scope: 'members' })).toBe('Northwind')
    expect(openSearch(s, { actor: OFFICER, scope: 'orgs' })).toBeNull()
    expect(openSearch(s, { actor: OFFICER, scope: 'people' })).toBeNull()
    expect(openSearch(s, { actor: OTHER, scope: 'members' })).toBeNull()
  })

  it('never searches by email: an address comes back as ?retry=1, sealed nowhere', async () => {
    for (const q of ['dana@northwind.example', '@northwind', 'northwind@']) {
      const res = await POST(post({ q }), ctx())
      expect(res.headers.get('location'), q).toBe('/en/compliance/members?retry=1')
    }
  })

  it('sends a too-short or too-long search back as ?retry=1 and an empty one to the bare list', async () => {
    expect((await POST(post({ q: 'n' }), ctx())).headers.get('location')).toBe('/en/compliance/members?retry=1')
    expect((await POST(post({ q: 'n'.repeat(MEMBERS_QUERY_MAX + 1) }), ctx())).headers.get('location')).toBe('/en/compliance/members?retry=1')
    expect((await POST(post({ q: '   ' }), ctx())).headers.get('location')).toBe('/en/compliance/members')
  })
})

describe('_views/members-search.ts — the pure half', () => {
  const form = (f: Record<string, string>) => {
    const d = new FormData()
    for (const [k, v] of Object.entries(f)) d.set(k, v)
    return d
  }

  it('runs a name, refuses an address, and keeps the length rule', () => {
    expect(membersQuery(' Nilay Aksoy ')).toBe('Nilay Aksoy')
    expect(membersQuery('nilay@example.com')).toBeNull()
    expect(membersQuery('N')).toBeNull()
    expect(membersQuery(42)).toBeNull()
    expect(readMembersPost(form({ q: '' }))).toEqual({ query: '' })
    expect(readMembersPost(form({ q: 'Anadolu' }))).toEqual({ query: 'Anadolu' })
  })

  it('never builds an address that carries a query', () => {
    expect(membersSearchHref()).toBe('/compliance/members')
    expect(membersSearchHref({ s: 'v1.abc', page: 2 })).toBe('/compliance/members?s=v1.abc&page=2')
    expect(membersSearchHref({ retry: true })).toBe('/compliance/members?retry=1')
    expect(membersSearchHref({ member: OTHER, s: 'v1.abc' })).toBe(`/compliance/members?sheet=member&id=${OTHER}&s=v1.abc`)
  })
})

describe('the Members page — by POST, budgeted, recorded, never by email', () => {
  const page = readFileSync(join(process.cwd(), 'app/[locale]/(staff)/compliance/members/page.tsx'), 'utf8')

  it('posts to the sealing handler and reads no `q` from the address', () => {
    expect(page).toMatch(/method="post" action=\{getPathname\(\{ locale, href: routes\.compliance\.membersFind\(\) \}\)\}/)
    expect(page).not.toMatch(/method="get"|defaultValue=|sp\.q\b/)
    expect(page).toMatch(/openSearch\(sealed, \{ actor: session\.userId, scope: 'members' \}\)/)
  })

  it('spends the budget, then writes the required keyed-hash row, before the list is read with the query', () => {
    const open = page.indexOf('async function openMemberSearch')
    expect(page.indexOf('takeSearchBudget(session)', open)).toBeGreaterThan(open)
    expect(page).toMatch(/searchAuditFacts\(query\)/)
    expect(page).toMatch(/required: true/)
    expect(page, "the row carries this area's own catalogue name, not the admin search's").toMatch(/action: 'compliance\.members\.search'/)
    expect(page).not.toMatch(/admin\.orgs\.search/)
    expect(page, 'the text never goes into the row').not.toMatch(/meta: \{[^}]*[{,]\s*(?:query|q)\s*[,:}]/)
    expect(page).toMatch(/memberList\(session, \{ page, nameContains: search\?\.query \?\? null \}\)/)
  })

  it('gates before any read', () => {
    const start = page.indexOf('export default async function ComplianceMembersPage')
    const gate = page.indexOf('await areaGate(', start)
    expect(gate).toBeGreaterThan(start)
    expect(page.slice(start, gate)).not.toMatch(/memberList\(|openMemberSearch\(/)
  })
})
