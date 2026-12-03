/* The stranger's footer in <Shell> (go-live phase 1, lane A, 18 Oct 2026; work/prod/PLAN.md item D).

   A signed-out reader of /method, the legal pages and /series/[id] meets the app Shell; it now carries the site
   footer — the landing's, label for label — after <main> and outside it. A signed-in shell is the markup it was:
     · signed out (no user, the footer's words given): exactly one `contentinfo` (<footer>), after </main>, with the
       landing's leads (Sign in, Price index), Method, Contact, the four legal links and the other language on THIS page;
     · signed in: no <footer> at all — even if a caller handed it the words (authedShellData sets `footer: null`);
     · authedShellData: a stranger's shell data keeps the footer's words, a session's carries `footer: null`;
     · the Staging chip is a signed-in page's only (work/prod/PLAN.md phase 1: strangers see nothing of it). */
import { createElement as h, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

vi.mock('next-intl/server', () => ({ getTranslations: async (ns: string) => (key: string) => `${ns}.${key}` }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, locale, ...rest }: { href: string; locale?: string; children?: ReactNode }) => h('a', { href: locale ? `/${locale}${href}` : href, ...rest }, children),
}))
const Stub = () => null
vi.mock('@/components/app/account-menu', () => ({ AccountMenu: Stub }))
vi.mock('@/components/app/command-palette', () => ({ CommandPalette: Stub }))
vi.mock('@/components/app/org-switcher', () => ({ OrgSwitcher: Stub }))
vi.mock('@/components/app/session-actions', () => ({ ImpersonationNotice: Stub }))
vi.mock('@/components/app/shortcuts', () => ({ Shortcuts: Stub }))
vi.mock('@/components/app/bottom-bar', () => ({ BottomBar: Stub }))
vi.mock('@/components/app/nav-group', () => ({ NavGroup: Stub, NavBrand: ({ children }: { children?: ReactNode }) => h('span', null, children) }))
vi.mock('@/components/staff/area-select', () => ({ AreaSelect: Stub }))
// authedShellData's own reads, as tests/unit/shell/authed-experience.test.ts stubs them.
vi.mock('@/lib/db/client', () => ({ runtimeSql: () => { throw new Error('no database') }, authSql: () => { throw new Error('no database') }, db: {}, authDb: () => ({}) }))
vi.mock('@/lib/auth/session', () => ({ NotSignedIn: class extends Error {}, NotPermitted: class extends Error {} }))
vi.mock('@/lib/queries/charts/palette', () => ({ chartPaletteItems: async () => [] }))
vi.mock('@/components/app/shell-data', () => ({
  shellData: async (_l: string, current: string) => ({ areas: [], nav: [], palette: [], labels: {}, footer: { here: current, legalLine: 'l', methodLabel: 'm', contactLabel: 'c', signInLabel: 's', pricesLabel: 'p' } }),
}))

const { Shell } = await import('@/components/app/shell')
const { authedShellData } = await import('@/lib/queries/auth/shell')

const FOOTER = { here: '/method', legalLine: 'Nothing here is an offer.', methodLabel: 'Method', contactLabel: 'Contact', signInLabel: 'Sign in', pricesLabel: 'Price index' }

function props(over: Record<string, unknown>) {
  return {
    locale: 'en' as const,
    theme: 'system' as const,
    areas: [],
    nav: [],
    org: null,
    user: null,
    palette: [],
    labels: new Proxy({}, { get: (_t, k) => String(k) }) as never,
    children: h('p', { 'data-page': '' }, 'the page'),
    ...over,
  }
}

const render = (over: Record<string, unknown>) => renderServer(Shell(props(over) as never))
const count = (html: string, re: RegExp) => html.match(re)?.length ?? 0

describe('the stranger footer', () => {
  it('signed out: exactly one footer, after main and outside it, with the landing labels and this page in the other language', async () => {
    const html = await render({ user: null, footer: FOOTER })
    expect(count(html, /<footer\b/g)).toBe(1)
    expect(count(html, /<main\b/g)).toBe(1)
    expect(html.indexOf('</main>')).toBeLessThan(html.indexOf('<footer'))
    const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'))
    expect(footer).toContain('Nothing here is an offer.')
    expect(footer).toMatch(/data-footer-lead="login"[^>]*>Sign in</)
    expect(footer).toMatch(/data-footer-lead="prices"[^>]*>Price index</)
    expect(footer).toContain('data-footer-contact')
    for (const k of ['privacy', 'terms', 'cookies', 'kvkk']) expect(footer).toContain(`data-footer-legal="${k}"`)
    expect(footer).toMatch(/href="\/tr\/method"[^>]*data-locale-link="tr"/)
  })

  it('signed in: no footer, even when handed the words', async () => {
    const user = { name: 'Ruth Adeyemi', role: 'owner' }
    expect(count(await render({ user, footer: null }), /<footer\b/g)).toBe(0)
    expect(count(await render({ user, footer: FOOTER }), /<footer\b/g)).toBe(0)
  })

  it('signed out with no footer words (a caller that predates them): nothing drawn', async () => {
    expect(count(await render({ user: null }), /<footer\b/g)).toBe(0)
  })
})

describe('authedShellData', () => {
  it('keeps the footer words for a stranger, and drops them for a session', async () => {
    expect((await authedShellData(null, 'en', '/legal/terms')).footer).toMatchObject({ here: '/legal/terms' })
    const session = {
      sessionId: 's', userId: 'u', name: 'Ruth Adeyemi', email: 'e@example.com', status: 'active', locale: 'en', organizationId: 'o', organizationName: 'Lakeshore',
      role: 'owner', orgType: 'customer', kybTier: 'T2', grants: [], accountKind: 'company', activeMembers: 3, memberships: [], impersonatedBy: null, ip: null,
    }
    expect((await authedShellData(session as never, 'en', '/method')).footer).toBeNull()
  })
})

describe('the staging chip', () => {
  it('shows on a signed-in page only: a stranger on the public site in the staging tier sees nothing of it', async () => {
    expect(await render({ user: null, footer: FOOTER, tier: 'Staging' })).not.toContain('data-tier-chip')
    expect(await render({ user: { name: 'Ruth Adeyemi', role: 'owner' }, tier: 'Staging' })).toMatch(/data-tier-chip[^>]*>Staging</)
  })
})
