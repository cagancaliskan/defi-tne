/* Admin › Organisations searches by POST, and no URL carries the query (Wave 6, W6-L3, 26 Sep 2026;
   BUILD-SPEC-W3-7 V15; SECURITY-R2 SEC2-020, lens LP2-05).

     · the handler (app/[locale]/(staff)/admin/orgs/find/route.ts) — a cross-site post is refused
       before the session is read, signed out is 401, a body that is not a small form is refused
       before it is read, the admin area and the VIEW's read rule are asked (with the page's own
       refusal row) before anything is sealed, and the answer is a 303 to the page carrying an
       opaque `?s=` that opens to the query for this operator and this view only — or `?short=1`
       for a query too short to run, or the bare view for an empty one. Never the query;
     · the pure half (components/admin/org-search.ts) — which view a post names, the scope an
       organisation gives People, and the addresses the page answers with;
     · the page (app/[locale]/(staff)/admin/orgs/page.tsx) — the search form posts, reads no `q`,
       and draws no organisation before a search. */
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

const { POST } = await import('@/app/[locale]/(staff)/admin/orgs/find/route')
const { openSearch } = await import('@/lib/actions/admin/search')
const { readSearchPost, searchPageHref, searchGateHref, ORGS_FIND_PATH } = await import('@/components/admin/org-search')

const OPS = '11111111-1111-4111-8111-111111111111'
const ORG = '33333333-3333-4333-8333-333333333333'
const HOST = 'app.example'

function post(fields: Record<string, string>, headers: Record<string, string> = {}): Request {
  return new Request(`https://${HOST}/en/admin/orgs/find`, {
    method: 'POST',
    headers: { host: HOST, origin: `https://${HOST}`, 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(fields).toString(),
  })
}
const ctx = (locale = 'en') => ({ params: Promise.resolve({ locale }) })

beforeEach(() => {
  state.session = { userId: OPS }
  state.refused = false
  state.gated = []
})

describe('POST /[locale]/admin/orgs/find — the seal', () => {
  it('refuses a cross-site post before the session is read, and a signed-out one with 401', async () => {
    const cross = await POST(post({ view: 'orgs', q: 'north' }, { origin: 'https://evil.example' }), ctx())
    expect(cross.status).toBe(403)
    expect(await cross.text()).toBe('cross_origin')
    // /admin's `Referrer-Policy: no-referrer` makes a browser send `Origin: null` on our own form:
    // it passes only with the browser's `Sec-Fetch-Site: same-origin`, never on "null" alone.
    const own = await POST(post({ view: 'orgs', q: 'north' }, { origin: 'null', 'sec-fetch-site': 'same-origin' }), ctx())
    expect(own.status).toBe(303)
    const foreign: Record<string, string>[] = [{ origin: 'null' }, { origin: 'null', 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }]
    for (const headers of foreign) {
      const res = await POST(post({ view: 'orgs', q: 'north' }, headers), ctx())
      expect(res.status, JSON.stringify(headers)).toBe(403)
      expect(await res.text()).toBe('cross_origin')
    }
    state.gated = []
    state.session = null
    const out = await POST(post({ view: 'orgs', q: 'north' }), ctx())
    expect(out.status).toBe(401)
    expect(state.gated).toEqual([])
  })

  it('refuses a body that is not a small form before reading it, and never gates it', async () => {
    const json = await POST(post({ q: 'north' }, { 'content-type': 'application/json' }), ctx())
    expect(json.status).toBe(415)
    const big = await POST(post({ q: 'x'.repeat(8000) }, { 'content-length': '9000' }), ctx())
    expect(big.status).toBe(413)
    expect(state.gated).toEqual([])
  })

  it("asks the admin area and the VIEW's read rule, and answers 403 with no seal when refused", async () => {
    state.refused = true
    const res = await POST(post({ view: 'people', q: 'dana' }), ctx())
    expect(res.status).toBe(403)
    expect(res.headers.get('location')).toBeNull()
    expect(state.gated).toEqual(['/admin/orgs?view=people'])
  })

  it('answers 303 to the page with an opaque ?s= that opens only for this operator and this view — never the query', async () => {
    const res = await POST(post({ view: 'orgs', q: '  Northwind  ' }), ctx('tr'))
    expect(res.status).toBe(303)
    const location = res.headers.get('location')!
    expect(location.startsWith('/tr/admin/orgs?s=')).toBe(true)
    expect(location.toLowerCase()).not.toContain('northwind')
    expect(location).not.toMatch(/[?&]q=/)
    const s = new URL(location, `https://${HOST}`).searchParams.get('s')
    expect(openSearch(s, { actor: OPS, scope: 'orgs' })).toBe('Northwind')
    expect(openSearch(s, { actor: OPS, scope: 'people' })).toBeNull()
    expect(openSearch(s, { actor: ORG, scope: 'orgs' })).toBeNull()
    expect(state.gated).toEqual(['/admin/orgs?view=orgs'])
  })

  it('keeps "Find people in …" scoped to its organisation, and never lets an organisation scope Organisations', async () => {
    const people = await POST(post({ view: 'people', org: ORG, q: 'dana' }), ctx())
    const at = new URL(people.headers.get('location')!, `https://${HOST}`)
    expect(at.searchParams.get('view')).toBe('people')
    expect(at.searchParams.get('org')).toBe(ORG)
    expect(openSearch(at.searchParams.get('s'), { actor: OPS, scope: 'people' })).toBe('dana')
    const orgs = await POST(post({ view: 'orgs', org: ORG, q: 'north' }), ctx())
    expect(new URL(orgs.headers.get('location')!, `https://${HOST}`).searchParams.get('org')).toBeNull()
  })

  it('sends a too-short search back as ?short=1 and an empty one to the bare view, sealing neither', async () => {
    const short = await POST(post({ view: 'orgs', q: 'no' }), ctx())
    expect(short.headers.get('location')).toBe('/en/admin/orgs?short=1')
    const empty = await POST(post({ view: 'people', q: '   ' }), ctx())
    expect(empty.headers.get('location')).toBe('/en/admin/orgs?view=people')
  })
})

describe('components/admin/org-search.ts — the pure half', () => {
  const form = (f: Record<string, string>) => {
    const d = new FormData()
    for (const [k, v] of Object.entries(f)) d.set(k, v)
    return d
  }

  it('reads the scope, the organisation (People only, an id only) and the query as its view takes it', () => {
    expect(readSearchPost(form({ q: 'north' }))).toEqual({ scope: 'orgs', orgId: null, query: 'north' })
    expect(readSearchPost(form({ view: 'people', org: 'not-an-id', q: 'dana' }))).toEqual({ scope: 'people', orgId: null, query: 'dana' })
    expect(readSearchPost(form({ view: 'people', org: ORG, q: 'da' }))).toEqual({ scope: 'people', orgId: ORG, query: null })
    expect(readSearchPost(form({ view: 'orgs', q: '' })).query).toBe('')
  })

  it('never builds an address that carries a query', () => {
    expect(searchPageHref('orgs')).toBe('/admin/orgs')
    expect(searchPageHref('people', { orgId: ORG, s: 'v1.abc' })).toBe(`/admin/orgs?view=people&org=${ORG}&s=v1.abc`)
    expect(searchPageHref('orgs', { orgId: ORG, short: true })).toBe('/admin/orgs?short=1')
    expect(searchGateHref('orgs')).toBe('/admin/orgs?view=orgs')
    expect(ORGS_FIND_PATH).toBe('/admin/orgs/find')
  })
})

describe('the Organisations page — search first, by POST', () => {
  const page = readFileSync(join(process.cwd(), 'app/[locale]/(staff)/admin/orgs/page.tsx'), 'utf8')
  const search = readFileSync(join(process.cwd(), 'components/admin/admin-search.tsx'), 'utf8')

  it('posts its search to the sealing handler and never reads a `q` from the address', () => {
    expect(search).toMatch(/method="post"/)
    expect(search).toMatch(/action=\{getPathname\(\{ locale, href: ORGS_FIND_PATH \}\)\}/)
    expect(search).not.toMatch(/method="get"/)
    expect(search).not.toMatch(/defaultValue=/)
    expect(page).not.toMatch(/findOrgs\(session, one\(sp\.q\)|findPeople\(session, one\(sp\.q\)/)
    expect(page).toMatch(/openSearch\(token, \{ actor: session\.userId, scope \}\)/)
  })

  it('reads no organisation before a search, and runs the audited read only on an opened seal', () => {
    expect(page).not.toMatch(/listOrgs\(/)
    expect(page).toMatch(/query \? await recorded\(\(\) => findOrgs\(session, query\)\) : null/)
  })

  it('gates the whole href — the explicit view and the open sheet — before any read', () => {
    const start = page.indexOf('export default async function AdminOrgsPage')
    const gate = page.indexOf('await areaGate(')
    expect(start).toBeGreaterThan(0)
    expect(gate).toBeGreaterThan(start)
    expect(page.slice(start, gate)).not.toMatch(/findOrgs\(|findPeople\(|orgSheet\(|listUsers\(/)
    expect(page).toMatch(/gateHref\(routes\.admin\.orgs, \{ view: explicit, sheet:/)
  })
})
