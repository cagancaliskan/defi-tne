/* THE CUSTOMER MENU PER EXPERIENCE, AS THE SHELL DRAWS IT (Round 3 Stage 2, 9 Oct 2026; plan Parts 1
   and 2; components/app/shell-data.ts, lib/nav/customer.ts `customerMenuOf`).

   The whole shellData() is run, with the English bundle the app loads (.generated/messages) behind
   a stand-in for next-intl's server `t`, and the seat's verbs from lib/auth/roles.ts:

     · Personal and Just me: Home · Market · Prices · Spend — no Commitments entry;
     · Team and Departments: Home · Commitments · Market · Prices · Spend;
     · Reports is in nobody's menu, and its page lights Spend and goes back to it;
     · a chart page lights Prices and goes back to it;
     · `ShellData.experience` carries the experience for a customer seat, null for staff and for
       a stranger; no experience in `access` draws a team's menu. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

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

const { shellData } = await import('@/components/app/shell-data')
const { AREAS_BY_ROLE } = await import('@/lib/auth/areas')
const { hasPermission } = await import('@/lib/auth/roles')
const { routes } = await import('@/lib/routes')

type Role = Parameters<typeof hasPermission>[0]
type Experience = import('@/lib/ui/audience').Experience

const accessOf = (role: Role, experience?: Experience) => ({
  areas: new Set(AREAS_BY_ROLE[role]),
  can: (p: Parameters<typeof hasPermission>[1]) => hasPermission(role, p),
  role,
  ...(experience ? { experience } : {}),
})

async function shellOf(role: Role, current: string, experience?: Experience) {
  return shellData('en', current, accessOf(role, experience) as never)
}
const menuOf = async (role: Role, experience?: Experience, current: string = routes.register.root) =>
  (await shellOf(role, current, experience)).nav.flatMap((g) => g.items.map((i) => i.label))

const word = (key: string) => lookup(key) as string

describe('the menu an owner is drawn, per experience', () => {
  it('Personal and Just me: Home · Market · Prices · Spend', async () => {
    const want = ['nav.customer.home', 'nav.customer.market', 'nav.customer.prices', 'nav.customer.spend'].map(word)
    expect(await menuOf('owner', 'personal')).toEqual(want)
    expect(await menuOf('owner', 'solo')).toEqual(want)
  })

  it('Team and Departments: Home · Commitments · Market · Prices · Spend', async () => {
    const want = ['nav.customer.home', 'nav.customer.commitments', 'nav.customer.market', 'nav.customer.prices', 'nav.customer.spend'].map(word)
    expect(await menuOf('owner', 'team')).toEqual(want)
    expect(await menuOf('owner', 'departments')).toEqual(want)
    expect(await menuOf('owner')).toEqual(want)
  })

  it('the words: "Prices" is the menu entry, Reports is in no menu', async () => {
    expect(word('nav.customer.prices')).toBe('Prices')
    for (const role of ['owner', 'admin', 'finops', 'finance', 'engineer', 'viewer', 'signing_officer', 'buyer_officer'] as const) {
      const shell = await shellOf(role, routes.register.root, 'team')
      expect(shell.nav.flatMap((g) => g.items.map((i) => i.href)), role).not.toContain(routes.register.reports)
      expect(shell.nav.flatMap((g) => g.items.map((i) => i.href)), role).toContain(routes.prices)
    }
  })
})

describe('what lights, and the back link', () => {
  it('Reports lights Spend and goes back to it', async () => {
    const shell = await shellOf('finance', routes.register.reports, 'team')
    expect(shell.nav[0]!.items.find((i) => i.current)?.href).toBe(routes.register.spend)
    expect(shell.back).toEqual({ href: routes.register.spend, label: word('nav.customer.spend') })
  })

  it('a chart page lights Prices and goes back to it', async () => {
    const shell = await shellOf('buyer_officer', routes.series('TE.openai_gc.us-east.D2.6-12'), 'team')
    expect(shell.nav[0]!.items.find((i) => i.current)?.href).toBe(routes.prices)
    expect(shell.back).toEqual({ href: routes.prices, label: word('nav.customer.prices') })
  })

  it('a personal account on its commitments list goes back Home; a team has no back link there', async () => {
    expect((await shellOf('owner', routes.register.commitments, 'personal')).back).toEqual({ href: routes.register.root, label: word('nav.customer.home') })
    expect((await shellOf('owner', routes.register.commitments, 'team')).back).toBeNull()
  })
})

describe('ShellData.experience', () => {
  it('a customer seat carries its experience; without one, a team', async () => {
    expect((await shellOf('owner', routes.register.root, 'personal')).experience).toBe('personal')
    expect((await shellOf('owner', routes.register.root, 'solo')).experience).toBe('solo')
    expect((await shellOf('owner', routes.register.root)).experience).toBe('team')
  })

  it('null for a staff seat and for a stranger', async () => {
    expect((await shellOf('desk', routes.desk.root, 'solo')).experience).toBeNull()
    expect((await shellData('en', routes.series('x'), { areas: new Set(), can: () => false })).experience).toBeNull()
  })
})
