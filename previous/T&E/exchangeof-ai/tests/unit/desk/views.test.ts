/* A merged desk page reads its URL before the gate and its views after it (Wave 6, W6-L1, 26 Sep
   2026; w6-staff-merges.md §4, §5.2; BUILD-SPEC-W3-7 V36; the W6-C0 hand-off "query rules refuse
   only when the gate sees the whole href").

     · `askedOf` names the view and the sheet the URL asks for, and nothing else: an unknown view is
       no view (never a 404), and `gateHref` carries exactly the two, so a view or sheet with its own
       rule is refused at the gate;
     · `viewsOf` draws the first view the seat may read when the URL names none, and lists only the
       views the seat may read — the strip never offers a view that would refuse it;
     · `pageOf` draws ten rows and a pager only when there are more. */
import { describe, expect, it } from 'vitest'

import { askedOf, pageOf, viewHref, viewsOf } from '@/components/desk/views'
import { PERMS, type Permission, type Role } from '@/lib/auth/roles'

const seat = (role: Role) => (p: Permission) => (PERMS[role] as readonly Permission[]).includes(p)

describe('askedOf', () => {
  it('gates on the view and the sheet the URL names', () => {
    expect(askedOf('desk.reports', { view: 'renewals' }, ['numbers', 'renewal']).gateHref).toBe('/desk/reports?view=renewals')
    expect(askedOf('desk.reports', { sheet: 'numbers' }, ['numbers', 'renewal']).gateHref).toBe('/desk/reports?sheet=numbers')
    expect(askedOf('desk.providers', { view: 'people', sheet: 'new-person', provider: 'openai' }, ['provider', 'new-person']).gateHref).toBe(
      '/desk/providers?view=people&sheet=new-person',
    )
  })

  it('reads an unknown view or sheet as none, and a bad page as the first', () => {
    const a = askedOf('desk.rates', { view: 'nonsense', sheet: 'drop', page: '-4' }, ['add'])
    expect(a.view).toBeNull()
    expect(a.sheet).toBeNull()
    expect(a.page).toBe(1)
    expect(a.gateHref).toBe('/desk/rates')
  })
})

describe('viewsOf', () => {
  it('opens an officer’s Reports on the Weekly review, its only view', () => {
    const v = viewsOf(askedOf('desk.reports', {}, []), seat('officer_ceo'))
    expect(v).toEqual({ view: 'weekly', readable: ['weekly'] })
  })

  it('gives the finance officer the Weekly review and Reconciliation, and the desk all four', () => {
    expect(viewsOf(askedOf('desk.reports', {}, []), seat('officer_fin')).readable).toEqual(['weekly', 'reconciliation'])
    expect(viewsOf(askedOf('desk.reports', {}, []), seat('desk')).readable).toEqual(['weekly', 'reconciliation', 'renewals', 'registers'])
  })

  it('draws the view the URL names', () => {
    expect(viewsOf(askedOf('desk.deals', { view: 'buyers' }, []), seat('desk_lead')).view).toBe('buyers')
  })

  it('opens compliance’s Providers on People who can consent (the first view it may read)', () => {
    expect(viewsOf(askedOf('desk.providers', {}, []), seat('compliance')).view).toBe('people')
  })

  it('writes the default view as no view at all', () => {
    const a = askedOf('desk.transfers', {}, [])
    expect(viewHref(a, 'open')).toBe('/desk/transfers')
    expect(viewHref(a, 'ended')).toBe('/desk/transfers?view=ended')
    expect(viewHref(askedOf('desk.rates', {}, []), 'fx', { history: '1' })).toBe('/desk/rates?view=fx&history=1')
  })
})

describe('pageOf', () => {
  const rows = Array.from({ length: 23 }, (_, i) => i)
  it('draws ten rows, and a pager on the view’s own address when there are more', () => {
    expect(pageOf(rows, 1, '/desk/deals')).toEqual({ shown: rows.slice(0, 10), pagination: { page: 1, pageSize: 10, total: 23, baseHref: '/desk/deals' } })
    expect(pageOf(rows, 3, '/desk/deals').shown).toEqual([20, 21, 22])
    expect(pageOf(rows, 9, '/desk/deals').pagination?.page).toBe(3)
    expect(pageOf(rows.slice(0, 7), 1, '/desk/deals').pagination).toBeUndefined()
  })
})
