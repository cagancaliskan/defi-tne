/* AN ENTRY IS NAMED BY THE ONE VIEW ITS SEAT READS (BUILD-SPEC-W3-7 V36, §4.5; Wave 6, W6-R,
   26 Sep 2026; components/app/shell-data.ts `itemLabel`).

   A merged staff page is several views, each with its own read rule (`QUERY_READ`). A seat that
   reads one view meets no strip, and the page's h1 is that view's name — so the rail entry and the
   ⌘K row must say the same word ("name = place", W7): an officer's Desk entry reads "Weekly
   review", ops_admin's "Customer registers", and a Records entry for a halts-only seat "Halts". A
   seat that reads two views or more keeps the entry's own word ("Reports", "Records").

   The whole shellData() is run, with the English bundle the app loads (.generated/messages) behind
   a stand-in for next-intl's server `t`, and the seat's verbs from lib/auth/roles.ts. */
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

async function railOf(role: Role, current: string): Promise<{ label: string; href: string }[]> {
  const access = { areas: new Set(AREAS_BY_ROLE[role]), can: (p: Parameters<typeof hasPermission>[1]) => hasPermission(role, p), role }
  const shell = await shellData('en', current, access as never)
  return shell.nav.flatMap((g) => g.items.map((i) => ({ label: i.label, href: i.href })))
}
const labelAt = async (role: Role, current: string, href: string) => (await railOf(role, current)).find((i) => i.href === href)?.label
const word = (key: string) => lookup(key) as string

describe('V36: a single-view entry is named by its view', () => {
  it('the officers\' Desk entry reads "Weekly review"', async () => {
    for (const role of ['officer_ceo', 'officer_cto'] as const) {
      expect(await labelAt(role, routes.desk.reports, routes.desk.reports), role).toBe(word('desk.reports.views.weekly'))
    }
    expect(word('desk.reports.views.weekly')).toBe('Weekly review')
  })

  it('ops_admin\'s Desk entry reads "Customer registers", and its Compliance entry "Halts"', async () => {
    expect(await labelAt('ops_admin', routes.desk.reports, routes.desk.reports)).toBe('Customer registers')
    expect(await labelAt('ops_admin', routes.compliance.records, routes.compliance.records)).toBe('Halts')
  })

  it('a Records entry for every halts-only seat reads "Halts"', async () => {
    for (const role of ['officer_ceo', 'officer_cto', 'officer_fin', 'ops_admin'] as const) {
      expect(await labelAt(role, routes.compliance.root, routes.compliance.records), role).toBe(word('compliance.records.views.halts'))
    }
  })

  it('compliance reads People who can consent only on Providers, and the entry says so', async () => {
    expect(await labelAt('compliance', routes.desk.transfers, routes.desk.providers)).toBe(word('desk.providers.views.people'))
  })

  it('a seat that reads two views or more keeps the entry\'s own word', async () => {
    expect(await labelAt('officer_fin', routes.desk.reports, routes.desk.reports)).toBe(word('desk.nav.reports'))
    expect(await labelAt('desk_lead', routes.desk.root, routes.desk.reports)).toBe('Reports')
    expect(await labelAt('head_compliance', routes.compliance.root, routes.compliance.records)).toBe(word('compliance.nav.records'))
    expect(await labelAt('ops_admin', routes.admin.root, routes.admin.orgs)).toBe(word('admin.nav.orgs'))
  })

  it('no entry ever reads "Friday"', async () => {
    for (const role of ['desk', 'desk_lead', 'officer_ceo', 'officer_fin', 'ops_admin'] as const) {
      for (const i of await railOf(role, routes.desk.reports)) expect(i.label, `${role} ${i.href}`).not.toMatch(/friday/i)
    }
  })
})
