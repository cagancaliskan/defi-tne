/* THE STAFF RETIRED ROWS (Wave 6, W6-R, 26 Sep 2026; w6-staff-merges.md §3, §9.1; BUILD-SPEC-W3-7
   §4.3, V12, V13).

   Wave 5 retired seven staff records into the work-list sheets and Wave 6 merged forty-seven staff
   pages into twenty-four; every old address keeps answering, once, where its content now lives.
   This holds the table:

     · every retired staff path matches exactly one row, and there are 54 staff rows (99 in all);
     · every `to` is a live page — a static route of lib/routes.ts or a series page — and never
       another row's `from` (one hop);
     · a `to` carries only the page-state parameters the merged pages read, and every `view` is a
       value of its page's strip (lib/nav/tabs.ts), so no row lands on a view the page would not
       draw;
     · V13's four re-points land on Transfers and the member file, `/desk/consents/new` keeps W5's
       Today, and V12's halts row lands on Records › Halts. */
import { describe, expect, it } from 'vitest'

import { TABS } from '@/lib/nav/tabs'
import { RETIRED, pathOf, routes, staticRoutes, withQuery } from '@/lib/routes'

const UUID = '00000000-0000-4000-8000-000000000001'
const STAFF = /^\/(desk|compliance|admin|index|provider)(\/|$)/

/** A `RETIRED` pattern as next.config.ts reads it: `:name(re)` its regex, a bare `:name` one segment. */
function patternOf(from: string): RegExp {
  let out = ''
  let at = 0
  for (const m of from.matchAll(/:([A-Za-z_]\w*)(?:\(([^)]*)\))?/g)) {
    out += from.slice(at, m.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out += `(?:${m[2] ?? '[^/]+'})`
    at = (m.index ?? 0) + m[0].length
  }
  out += from.slice(at).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`^${out}$`)
}

/** Every staff path Waves 5 and 6 retired, as a request would carry it (A6 §3). */
const RETIRED_PATHS = [
  // W5 (A5 §7.2)
  `/desk/matching/${UUID}`, '/desk/consents/new', `/desk/consents/${UUID}`, `/desk/executions/${UUID}`,
  `/compliance/kyb/${UUID}`, `/provider/consents/${UUID}`, `/provider/executions/${UUID}`,
  // W6 desk (14)
  '/desk/register-ops', '/desk/leads/sellers', '/desk/leads/buyers', `/desk/deals/${UUID}`, '/desk/pipeline', '/desk/consents',
  '/desk/authorities', '/desk/providers/azure_foundry', '/desk/instruments', '/desk/reference/price-points',
  '/desk/reference/instrument-rates', '/desk/reference/fx', '/desk/reconciliation', '/desk/renewals',
  // W6 compliance (14)
  '/compliance/waitlist', '/compliance/kyb', '/compliance/reverification', '/compliance/sanctions', '/compliance/provenance',
  '/compliance/holds', '/compliance/tm/tuning-log', '/compliance/tm', '/compliance/ladder/appeals', '/compliance/ladder',
  '/compliance/concentration', '/compliance/payouts', '/compliance/halts', '/compliance/terms',
  // W6 admin (7)
  `/admin/orgs/${UUID}`, '/admin/users', '/admin/instruments', '/admin/flags', '/admin/mocks', '/admin/clock', '/admin/jobs',
  // W6 index (11)
  '/index/intake', '/index/reference', `/index/publications/${UUID}/2026-09-25`, '/index/methodology', '/index/api-docs',
  '/index/oversight', '/index/contributors', '/index/coi', '/index/entity', '/index/licences', '/index/cessation',
  // W6 provider (1)
  '/provider/carve-outs',
]

const STAFF_ROWS = RETIRED.filter((r) => STAFF.test(r.from))
const to = Object.fromEntries(RETIRED.map((r) => [r.from, r.to]))

describe('the staff RETIRED rows (W5 + W6)', () => {
  it('54 staff rows, 99 in all', () => {
    expect(RETIRED_PATHS).toHaveLength(54)
    expect(STAFF_ROWS).toHaveLength(54)
    expect(RETIRED).toHaveLength(99)
  })

  it.each(RETIRED_PATHS)('%s matches exactly one row', (path) => {
    expect(STAFF_ROWS.filter((r) => patternOf(r.from).test(path)).map((r) => r.from)).toHaveLength(1)
  })

  it('every staff row retires a path of the list (no row for a page that still exists)', () => {
    for (const r of STAFF_ROWS) expect(RETIRED_PATHS.some((p) => patternOf(r.from).test(p)), r.from).toBe(true)
  })

  it('every `to` is a live page: a static route, or a series page', () => {
    const pages = new Set(staticRoutes())
    const series = patternOf('/index/series/:id')
    for (const r of STAFF_ROWS) {
      const landing = pathOf(r.to)
      expect(pages.has(landing) || series.test(landing), `${r.from} → ${r.to}`).toBe(true)
    }
  })

  it('one hop: no `to` is another row\'s `from`', () => {
    for (const r of STAFF_ROWS) {
      const landing = pathOf(r.to).replace(/:([A-Za-z_]\w*)/g, UUID)
      expect(RETIRED.some((o) => patternOf(o.from).test(landing)), `${r.from} → ${r.to}`).toBe(false)
    }
  })

  it('a `to` carries only page state, and every view is its page\'s', () => {
    const ALLOWED = new Set(['view', 'sheet', 'id', 'part', 'open', 'date', 'step'])
    for (const r of STAFF_ROWS) {
      const q = new URLSearchParams(r.to.includes('?') ? r.to.slice(r.to.indexOf('?') + 1) : '')
      for (const k of q.keys()) expect(ALLOWED.has(k), `${r.from} → ${r.to}: ?${k}`).toBe(true)
      const v = q.get('view')
      if (v === null) continue
      const strip = Object.values(TABS).find((t) => t.path === pathOf(r.to) && t.param === 'view')
      expect(strip?.values, `${r.from} → ${r.to}`).toContain(v)
    }
  })
})

describe('V13 and V12: where a transfer, an organisation and a halt now live', () => {
  const fill = (href: string, name: string) => href.split(encodeURIComponent(`:${name}`)).join(`:${name}`)

  it('the three W5 desk records land on Transfers; matching keeps its step', () => {
    expect(to['/desk/matching/:listingId([0-9a-f-]{36})']).toBe(fill(withQuery(routes.desk.transfer(':listingId'), { step: 'match' }), 'listingId'))
    expect(to['/desk/consents/:id([0-9a-f-]{36})']).toBe(fill(routes.desk.transfer(':id'), 'id'))
    expect(to['/desk/executions/:sliceId([0-9a-f-]{36})']).toBe(fill(routes.desk.transfer(':sliceId'), 'sliceId'))
  })

  it('a KYB record lands on the member file\'s Checks', () => {
    expect(to['/compliance/kyb/:orgId([0-9a-f-]{36})']).toBe(fill(withQuery(routes.compliance.member(':orgId'), { part: 'checks' }), 'orgId'))
  })

  it('/desk/consents/new keeps Today, where every "Send letter" row is, and stays above the id row', () => {
    expect(to['/desk/consents/new']).toBe(routes.desk.root)
    const at = (from: string) => RETIRED.findIndex((r) => r.from === from)
    expect(at('/desk/consents/new')).toBeLessThan(at('/desk/consents/:id([0-9a-f-]{36})'))
    expect(at('/desk/consents/:id([0-9a-f-]{36})')).toBeLessThan(at('/desk/consents'))
  })

  it('the halts page lands on Records › Halts, where the halt builders now point', () => {
    expect(to['/compliance/halts']).toBe(withQuery(routes.compliance.records, { view: 'halts' }))
    expect(pathOf(routes.compliance.haltNew())).toBe(pathOf(to['/compliance/halts']!))
  })

  it('a longer path is listed before the shorter one it starts with (first match wins)', () => {
    const at = (from: string) => RETIRED.findIndex((r) => r.from === from)
    expect(at('/compliance/tm/tuning-log')).toBeLessThan(at('/compliance/tm'))
    expect(at('/compliance/ladder/appeals')).toBeLessThan(at('/compliance/ladder'))
    expect(at('/compliance/kyb/:orgId([0-9a-f-]{36})')).toBeLessThan(at('/compliance/kyb'))
  })

  it('the builders that kept their names open the record over its page', () => {
    expect(to['/desk/deals/:id([0-9a-f-]{36})']).toBe(fill(routes.desk.deal(':id'), 'id'))
    expect(to['/desk/providers/:p']).toBe(fill(routes.desk.provider(':p'), 'p'))
    expect(to['/admin/orgs/:id([0-9a-f-]{36})']).toBe(fill(routes.admin.org(':id'), 'id'))
    expect(to['/index/publications/:series/:date']).toBe(fill(routes.index.publication(':series', ':date'), 'date'))
  })
})
