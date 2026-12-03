/* <DepartmentChips> (components/settings/department-chips.tsx; Round 3 · Stage 3): the chip row of
   Commitments and Spend — All · each live department · No department, as links that carry `?dept=`,
   the current one marked by `aria-current` and the solid fill, never a line; the match rule
   sentence only when the page passes one. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean }) => {
    delete rest.scroll
    return h('a', { href, ...rest }, children)
  },
}))

const { DepartmentChips } = await import('@/components/settings/department-chips')
const { deptFilterOf } = await import('@/lib/queries/register/department-filter')
const { routes, withQuery } = await import('@/lib/routes')

const URE = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'
const TIC = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const live = [
  { id: TIC, name: 'Ticaret' },
  { id: URE, name: 'Üretim' },
]
const render = (dept: string | undefined, rule?: string) =>
  renderToStaticMarkup(
    h(DepartmentChips, {
      label: 'Department',
      live,
      current: deptFilterOf(dept),
      hrefOf: (d: string | undefined) => withQuery(routes.register.commitments, { dept: d }),
      words: { all: 'All', none: 'No department' },
      rule,
    }),
  )

describe('<DepartmentChips>', () => {
  it('All, each live department in order, then No department — each a link carrying ?dept=', () => {
    const html = render(undefined)
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
    expect(hrefs).toEqual(['/register/commitments', `/register/commitments?dept=${TIC}`, `/register/commitments?dept=${URE}`, '/register/commitments?dept=none'])
    expect(html).toContain('aria-label="Department"')
  })

  it('the current chip is aria-current with the solid fill; no other is', () => {
    const html = render(URE)
    expect(html.match(/aria-current="true"/g)).toHaveLength(1)
    expect(html).toMatch(new RegExp(`href="/register/commitments\\?dept=${URE}"[^>]*aria-current="true"[^>]*bg-primary`))
    expect(html).not.toMatch(/underline|decoration-|border-(primary|accent)/)
    expect(render('none')).toMatch(/href="\/register\/commitments\?dept=none"[^>]*aria-current="true"/)
  })

  it('the rule sentence only when the page passes one', () => {
    expect(render(undefined)).not.toContain('data-department-rule')
    expect(render(undefined, 'Spend counts by team name.')).toContain('Spend counts by team name.')
  })
})
