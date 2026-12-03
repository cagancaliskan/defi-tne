/* lib/routes.ts's query helpers (22 Sep 2026, plan §1.1 "Helpers"). `withQuery` builds every
   in-workspace href — the rail, the tabs, the sheets, the canonical `activeHref` the rail is
   lit by — so its output is compared as a STRING by the market frame; order, dropping and
   encoding are behaviour, not formatting. */
import { describe, expect, it } from 'vitest'

import { areaOf, pathOf, RETIRED, routes, withQuery } from '@/lib/routes'

describe('withQuery', () => {
  it('drops null, undefined and the empty string, and keeps 0', () => {
    expect(withQuery('/market', { i: null, tab: undefined, sel: '', page: 0 })).toBe('/market?page=0')
  })

  it('returns the path untouched when nothing is left', () => {
    expect(withQuery('/market', {})).toBe('/market')
    expect(withQuery('/market', { tab: null, i: '' })).toBe('/market')
  })

  it('keeps the keys in the order given (the canonical URL depends on it)', () => {
    expect(withQuery('/market', { tab: 'money', i: 'azure_ptu' })).toBe('/market?tab=money&i=azure_ptu')
    expect(withQuery('/market', { i: 'azure_ptu', tab: 'money' })).toBe('/market?i=azure_ptu&tab=money')
  })

  it('encodes values with URLSearchParams', () => {
    expect(withQuery('/register/risk', { q: 'a&b=c d', week: '2026-09-14' })).toBe('/register/risk?q=a%26b%3Dc+d&week=2026-09-14')
    expect(withQuery('/market', { id: ':id' })).toBe('/market?id=%3Aid')
  })

  it('appends to a path that already carries a query, and keeps a fragment last', () => {
    expect(withQuery('/register/risk?tab=timeline', { week: '2026-09-14' })).toBe('/register/risk?tab=timeline&week=2026-09-14')
    expect(withQuery('/market?', { tab: 'money' })).toBe('/market?tab=money')
    expect(withQuery('/method#strand-v0.1', { v: 2 })).toBe('/method?v=2#strand-v0.1')
  })
})

describe('RETIRED', () => {
  it('is an array of { from, to } internal paths, beside `routes` and not inside it', () => {
    expect(Array.isArray(RETIRED)).toBe(true)
    for (const r of RETIRED) {
      expect(r.from.startsWith('/'), r.from).toBe(true)
      expect(r.to.startsWith('/'), r.to).toBe(true)
    }
    expect('RETIRED' in routes).toBe(false)
    expect('withQuery' in routes).toBe(false)
  })

  /* W2-L3: a retired market path lands on the Wave 2 URL in ONE hop — never on a `?tab=`,
     `?ticket=`, `?side=`, `?sel=` or `?region=` the Market would answer with a second 308. */
  it('no market `to` names a pre-Wave-2 parameter', () => {
    for (const r of RETIRED) expect(r.to, r.from).not.toMatch(/[?&](tab|ticket|side|sel|region|commitment)=/)
    const to = Object.fromEntries(RETIRED.map((r) => [r.from, r.to]))
    expect(to['/market/rfq/new']).toBe('/market?sheet=ask')
    expect(to['/market/settlements']).toBe('/market?view=money')
    expect(to['/market/invoices']).toBe('/market?view=money')
    expect(to['/signatures']).toBe('/settings?section=agreements')
    for (const from of ['/market/listings', '/market/matches', '/market/rfq', '/market/quotes', '/market/browse']) expect(to[from], from).toBe('/market')
  })
})

describe('routes.market query-state builders', () => {
  it('build /market with the one parameter each names', () => {
    expect(routes.market.sheet('transfer', '00000000-0000-4000-8000-000000000001')).toBe('/market?sheet=transfer&id=00000000-0000-4000-8000-000000000001')
    expect(routes.market.view('history')).toBe('/market?view=history')
    expect(routes.market.buy('00000000-0000-4000-8000-000000000002')).toBe('/market?sheet=buy&id=00000000-0000-4000-8000-000000000002')
    expect(routes.market.ask('openai_gc')).toBe('/market?i=openai_gc&sheet=ask')
  })

  it('has no documents, payment-method or NDA key any more (W4, B1-R)', () => {
    expect('documents' in routes.market).toBe(false)
    expect('paymentMethod' in routes.market).toBe(false)
    expect('nda' in routes.market).toBe(false)
  })

  /* W2 closing gate (R23): the `tab` and `region` shims are deleted — no builder answers a
     `?tab=` or `?region=` a page would have to redirect. */
  it('has no tab or region builder any more', () => {
    expect('tab' in routes.market).toBe(false)
    expect('region' in routes.market).toBe(false)
  })
})

describe('routes.market.export', () => {
  it('is the blotter CSV handler, a static path under the market', () => {
    expect(routes.market.export).toBe('/market/export')
    expect(areaOf(routes.market.export)).toBe('market')
  })
})

/* The workspaces keep their state in the query (plan §1.1), so an href handed to a matcher
   is `/market?tab=money`, not `/market`. Every matcher strips it through `pathOf` first. */
describe('pathOf', () => {
  it('cuts at the first ? or #, whichever comes first', () => {
    expect(pathOf('/market')).toBe('/market')
    expect(pathOf('/market?tab=money&i=azure_ptu')).toBe('/market')
    expect(pathOf('/method#strand-v0.1')).toBe('/method')
    expect(pathOf('/method?v=2#strand-v0.1')).toBe('/method')
    expect(pathOf('/market#a?b')).toBe('/market')
    expect(pathOf('/market?')).toBe('/market')
    expect(pathOf('')).toBe('')
  })
})

describe('areaOf', () => {
  it('matches an area root and everything under it', () => {
    expect(areaOf(routes.market.root)).toBe('market')
    expect(areaOf(routes.market.document('00000000-0000-4000-8000-000000000001'))).toBe('market')
    expect(areaOf(routes.register.commitments)).toBe('register')
    expect(areaOf(routes.regulator)).toBe('regulator')
  })

  it('strips the query and the fragment before matching', () => {
    expect(areaOf('/market?i=x&sel=y&tab=money')).toBe('market')
    expect(areaOf(routes.market.view('money'))).toBe('market')
    expect(areaOf(routes.market.sheet('request', '00000000-0000-4000-8000-000000000001'))).toBe('market')
    expect(areaOf(routes.market.view('money'))).toBe('market')
    expect(areaOf(withQuery(routes.market.transferNew, { step: 'slice' }))).toBe('market')
    expect(areaOf(`${routes.register.root}#readiness`)).toBe('register')
  })

  it('never reads an area out of the query, and never out of a longer segment', () => {
    expect(areaOf(`${routes.method}?next=/market`)).toBeNull()
    expect(areaOf('/marketplace')).toBeNull()
    expect(areaOf('/marketplace?tab=money')).toBeNull()
    expect(areaOf(routes.home)).toBeNull()
    expect(areaOf(routes.settings.root)).toBeNull()
  })
})

/* WAVE 3 AND 4 BUILDERS (B1-C0, 26 Sep 2026; w3-register.md §3.1, w4-settings-front.md §2.1).
   Each is a query state of a page that exists, one-line and in a fixed parameter order — the
   canonical URL a rail or a sheet compares against. */
describe('routes.register — the Wave 3 builders', () => {
  const id = '00000000-0000-4000-8000-000000000001'
  it('the term flow, verify mode and the accounting checks are states of existing pages', () => {
    expect(routes.register.commitmentTerm(id, 'committed_rate')).toBe(`/register/commitments/${id}/edit?term=committed_rate`)
    expect(routes.register.verifyMode(id)).toBe(`/register/commitments/${id}?verify=1`)
    expect(routes.register.accounting()).toBe('/register/commitments?view=accounting')
  })

  it('Spend is a page, and its views and sheets are states of it', () => {
    expect(routes.register.spend).toBe('/register/spend')
    expect(areaOf(routes.register.spend)).toBe('register')
    expect(routes.register.spendView('price')).toBe('/register/spend?view=price')
    expect(routes.register.spendBy('model')).toBe('/register/spend?by=model')
    expect(routes.register.spendGroup('team', 'platform')).toBe('/register/spend?by=team&sheet=group&key=platform')
    expect(routes.register.spendRules()).toBe('/register/spend?sheet=rules')
  })

  it("Reports' sheets are states of Reports", () => {
    expect(routes.register.report(id)).toBe(`/register/reports?sheet=report&id=${id}`)
    expect(routes.register.weeklySummary('2026-09-07')).toBe('/register/reports?sheet=weekly&week=2026-09-07')
    expect(routes.register.generate('monthly')).toBe('/register/reports?sheet=generate&kind=monthly')
  })

  it('encodes what it is given, and every builder stays inside the register', () => {
    expect(routes.register.spendGroup('team', 'a&b c')).toBe('/register/spend?by=team&sheet=group&key=a%26b+c')
    for (const href of [routes.register.verifyMode(id), routes.register.accounting(), routes.register.spendRules(), routes.register.generate('scan')]) {
      expect(areaOf(href), href).toBe('register')
    }
  })

  it('B1-R deleted the retired pages\' keys, and the two CSVs are handlers beside Commitments', () => {
    for (const k of ['timeline', 'position', 'consumption', 'stranding', 'price', 'lease', 'attribution', 'alerts', 'alertsDigest', 'commitmentVerify', 'sources', 'sourceNew', 'sourceCsv', 'audit']) {
      expect(k in routes.register, k).toBe(false)
    }
    expect(routes.register.commitmentsExport).toBe('/register/commitments/export')
    expect(routes.register.accountingExport).toBe('/register/commitments/export/accounting')
    expect(areaOf(routes.register.accountingExport)).toBe('register')
  })
})

/* THE BATCH-1 RETIRED ROWS (B1-R, 26 Sep 2026; BUILD-SPEC-W3-7 §3.7). Each `to` is exact, and
   final: no `to` is another row's `from`, so no link redirects twice. */
describe('RETIRED — the batch-1 rows', () => {
  const to = Object.fromEntries(RETIRED.map((r) => [r.from, r.to]))
  const EXPECTED: Record<string, string> = {
    '/register/timeline/export': '/register/commitments/export',
    '/register/lease/export': '/register/commitments/export/accounting',
    '/register/commitments/:id([0-9a-f-]{36})/verify': '/register/commitments/:id?verify=1',
    '/register/timeline': '/register/commitments',
    '/register/position': '/register/commitments',
    '/register/stranding': '/register/commitments',
    '/register/lease': '/register/commitments?view=accounting',
    '/register/consumption': '/register/spend',
    '/register/price': '/register/spend?view=price',
    '/register/attribution': '/register/spend?sheet=rules',
    '/register/alerts/digest/:week(\\d{4}-\\d{2}-\\d{2})': '/register/reports?sheet=weekly&week=:week',
    '/register/alerts': '/register',
    '/settings/org': '/settings?section=company',
    '/settings/members': '/settings?section=people',
    '/settings/roles': '/settings?section=people&sheet=roles',
    '/settings/billing': '/settings?section=payments',
    '/settings/payout': '/settings?section=payments',
    '/settings/security': '/settings?section=security',
    '/onboarding/profile': '/settings?section=company&edit=details',
    '/onboarding/kyb': '/settings?section=company&sheet=verify',
    '/onboarding/providers': '/settings?section=connections',
    '/onboarding/payout': '/settings?section=payments',
    '/onboarding/acknowledgements': '/settings?section=agreements',
    '/onboarding': '/register',
    '/register/sources/new': '/settings?section=connections&sheet=connect',
    '/register/sources/csv': '/settings?section=connections&sheet=upload',
    '/register/sources': '/settings?section=connections',
    '/register/audit/export': '/settings/audit/export',
    '/register/audit': '/settings?section=security',
    '/market/payment-method': '/settings?section=payments&sheet=payment-method',
    '/market/nda': '/settings?section=agreements&sheet=read&id=nda',
  }

  it('lands every row exactly (31 rows), and 99 rows in all with the 54 staff rows of W5 and W6', () => {
    expect(Object.keys(EXPECTED)).toHaveLength(31)
    for (const [from, target] of Object.entries(EXPECTED)) expect(to[from], from).toBe(target)
    expect(RETIRED).toHaveLength(99)
  })

  it('never chains: no `to` path is another row\'s `from`', () => {
    const froms = new Set(RETIRED.map((r) => r.from))
    for (const r of RETIRED) expect(froms.has(r.to.split('?')[0]!), `${r.from} → ${r.to}`).toBe(false)
  })

  it('lists a longer path before the shorter one it starts with (first match wins)', () => {
    const at = (from: string) => RETIRED.findIndex((r) => r.from === from)
    expect(at('/register/timeline/export')).toBeLessThan(at('/register/timeline'))
    expect(at('/register/lease/export')).toBeLessThan(at('/register/lease'))
    expect(at('/register/audit/export')).toBeLessThan(at('/register/audit'))
    expect(at('/register/sources/new')).toBeLessThan(at('/register/sources'))
    expect(at('/register/alerts/digest/:week(\\d{4}-\\d{2}-\\d{2})')).toBeLessThan(at('/register/alerts'))
    expect(at('/onboarding/kyb')).toBeLessThan(at('/onboarding'))
  })
})

/* THE WAVE 5 ROWS (W5-C, 26 Sep 2026; w5-staff-lists.md §7.2). The staff records the work-list
   sheets absorbed: each lands on its sheet, once. W6-R re-pointed four of them (BUILD-SPEC-W3-7
   V13): a transfer's home is Transfers, an organisation's the member file. The W6 rows are
   tests/unit/lib/retired-staff.test.ts's. */
describe('RETIRED — the Wave 5 staff rows', () => {
  const to = Object.fromEntries(RETIRED.map((r) => [r.from, r.to]))
  const EXPECTED: Record<string, string> = {
    '/desk/matching/:listingId([0-9a-f-]{36})': '/desk/transfers?sheet=transfer&id=:listingId&step=match',
    '/desk/consents/new': '/desk',
    '/desk/consents/:id([0-9a-f-]{36})': '/desk/transfers?sheet=transfer&id=:id',
    '/desk/executions/:sliceId([0-9a-f-]{36})': '/desk/transfers?sheet=transfer&id=:sliceId',
    '/compliance/kyb/:orgId([0-9a-f-]{36})': '/compliance/members?sheet=member&id=:orgId&part=checks',
    '/provider/consents/:id([0-9a-f-]{36})': '/provider?sheet=request&id=:id',
    '/provider/executions/:sliceId([0-9a-f-]{36})': '/provider?sheet=request&id=:sliceId',
  }

  it('lands every row exactly (7 rows)', () => {
    expect(Object.keys(EXPECTED)).toHaveLength(7)
    for (const [from, target] of Object.entries(EXPECTED)) expect(to[from], from).toBe(target)
  })

  it('each lands on its sheet builder’s URL, the params carried', () => {
    expect(to['/desk/matching/:listingId([0-9a-f-]{36})']).toBe(withQuery(routes.desk.transfer(':listingId'), { step: 'match' }).replace('%3AlistingId', ':listingId'))
    expect(to['/desk/executions/:sliceId([0-9a-f-]{36})']).toBe(routes.desk.transfer(':sliceId').replace('%3AsliceId', ':sliceId'))
    expect(to['/compliance/kyb/:orgId([0-9a-f-]{36})']).toBe(withQuery(routes.compliance.member(':orgId'), { part: 'checks' }).replace('%3AorgId', ':orgId'))
    expect(to['/provider/consents/:id([0-9a-f-]{36})']).toBe(routes.provider.sheet('request', ':id').replace('%3Aid', ':id'))
  })

  it('/desk/consents/new stays above the id row (the uuid constraint decides; the order is belt and braces)', () => {
    const at = (from: string) => RETIRED.findIndex((r) => r.from === from)
    expect(at('/desk/consents/new')).toBeLessThan(at('/desk/consents/:id([0-9a-f-]{36})'))
  })
})

describe('routes — the Wave 5 builders (w5-staff-lists.md §7.1, BUILD-SPEC-W3-7 V12)', () => {
  const ID = '00000000-0000-4000-8000-000000000001'
  it('open a record as a sheet over its list, `sheet` then `id`', () => {
    expect(routes.desk.reports).toBe('/desk/reports')
    expect(areaOf(routes.desk.reports)).toBe('desk')
    expect(routes.desk.sheet('transfer', ID)).toBe(`/desk?sheet=transfer&id=${ID}`)
    expect(routes.compliance.sheet('holds', ID)).toBe(`/compliance?sheet=holds&id=${ID}`)
    expect(routes.index.sheet('pack', ID)).toBe(`/index?sheet=pack&id=${ID}`)
    expect(routes.provider.sheet('request', ID)).toBe(`/provider?sheet=request&id=${ID}`)
  })

  it('the halt form and one halt are two kinds over Records › Halts since W6-R (V12)', () => {
    expect(routes.compliance.haltNew()).toBe('/compliance/records?view=halts&sheet=halt-new')
    expect(routes.compliance.haltSheet(ID)).toBe(`/compliance/records?view=halts&sheet=halt&id=${ID}`)
    expect(pathOf(routes.compliance.haltNew())).toBe(routes.compliance.records)
  })

  it('W6-R: the builders that kept their names open a sheet over their page (A6 §7.2)', () => {
    expect(routes.desk.deal(ID)).toBe(`/desk/deals?sheet=deal&id=${ID}`)
    expect(routes.desk.provider('azure_foundry')).toBe('/desk/providers?sheet=provider&id=azure_foundry')
    expect(routes.admin.org(ID)).toBe(`/admin/orgs?sheet=org&id=${ID}`)
    expect(routes.index.publication(ID, '2026-09-25')).toBe(`/index/series/${ID}?sheet=day&date=2026-09-25`)
    expect(routes.desk.transfer(ID)).toBe(`/desk/transfers?sheet=transfer&id=${ID}`)
  })
})

describe('routes.settings.section — a section is a state of /settings', () => {
  it('builds /settings?section=…, still no area of its own', () => {
    expect(routes.settings.section('people')).toBe('/settings?section=people')
    expect(areaOf(routes.settings.section('payments'))).toBeNull()
    expect(areaOf(routes.settings.root)).toBeNull()
    expect(routes.settings.auditExport).toBe('/settings/audit/export')
    for (const k of ['org', 'members', 'billing', 'payout', 'security']) expect(k in routes.settings, k).toBe(false)
    expect('onboarding' in routes).toBe(false)
  })
})
