/* Compliance › Records and the member file, rendered (Wave 6, W6-L2, 26 Sep 2026; w6-staff-merges.md
   §6.6, §6.7, §9.1 `records-zeros`; plan rule 4: examiner pages keep their zeros).

     1. each of the six views says its one zero sentence when its read returns no row;
     2. a count of nought is printed as nought, never an empty cell;
     3. the Limits view keeps the card caps when the concentration job has not run, and says so;
     4. a halt the seat reads as scope and times shows neither who nor why — the words "not shown";
     5. a decided row reads as its word; the analyst's own text passes through; a threshold object
        is printed verbatim, the officer's prose as written;
     6. the member file decides nothing: one sentence and one link to the item's To do sheet, or the
        "nothing waits" sentence, and no email or address anywhere.
   The table is stubbed to its cells (its own rendering is data-table.test.ts's); the sheet frame to
   its title and body. Rendered with `createElement` — vitest.config.ts collects `*.test.ts` only. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({
  runs: [] as unknown[],
  decisions: [] as unknown[],
  events: [] as unknown[],
  appeals: { open: [] as unknown[], decided: [] as unknown[] },
  halts: { open: [] as unknown[], restored: [] as unknown[] },
  snapshot: { asOf: null as string | null, rows: [] as unknown[] },
  cards: [] as unknown[],
  log: [] as unknown[],
  file: null as unknown,
}))

const t = (ns: string) =>
  Object.assign((key: string, v?: Record<string, unknown>) => `${ns ? `${ns}.` : ''}${key}${v ? `(${Object.values(v).join('|')})` : ''}`, {
    raw: (key: string) => (key === 'members.cardUse' ? '{used} of {cap}' : `${ns}.${key}`),
    has: () => true,
  })

vi.mock('next-intl/server', () => ({ getTranslations: async (o?: { namespace?: string } | string) => t(typeof o === 'string' ? o : (o?.namespace ?? '')) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}))
vi.mock('@/lib/db/client', () => {
  const none = () => {
    throw new Error('no database in this suite')
  }
  return { runtimeSql: none, authSql: none, migratorSql: none, db: {}, authDb: () => ({}), migratorDb: () => ({}), closeDb: async () => {}, loadClockOverride: async () => null, unloadClockOverride: () => {} }
})
vi.mock('@/lib/queries/compliance/sanctions', () => ({ sanctionsView: async () => ({ asOf: '', deltaRuns: s.runs, open: [], recent: [] }) }))
vi.mock('@/lib/queries/compliance/records', () => ({ decisions: async () => s.decisions }))
vi.mock('@/lib/queries/compliance/ladder', () => ({ ladderEvents: async () => s.events }))
vi.mock('@/lib/queries/compliance/appeals', () => ({ appeals: async () => ({ asOf: '', ...s.appeals }) }))
vi.mock('@/lib/queries/compliance/halts', () => ({ halts: async () => ({ asOf: '', ...s.halts }) }))
vi.mock('@/lib/queries/compliance/concentration', () => ({ concentrationSnapshot: async () => s.snapshot, cardCapUsage: async () => s.cards }))
vi.mock('@/lib/queries/compliance/tm', () => ({ tmTuningLog: async () => s.log }))
vi.mock('@/lib/queries/compliance/members', () => ({ memberFile: async () => s.file }))
vi.mock('@/components/compliance/table', () => ({
  ComplianceTable: ({ columns, rows }: { columns: { id: string; header: string }[]; rows: { key: string; href?: string; cells: Record<string, ReactNode> }[] }) =>
    h(
      'table',
      { 'data-table': '' },
      h('tbody', null, rows.map((r) => h('tr', { key: r.key, 'data-row': r.key, 'data-href': r.href ?? '' }, columns.map((c) => h('td', { key: c.id, 'data-col': c.id }, r.cells[c.id] ?? null))))),
    ),
}))
vi.mock('@/components/app/route-sheet', () => ({
  RouteSheet: ({ title, children }: { title: ReactNode; children?: ReactNode }) => h('section', { 'data-sheet': '' }, h('h2', null, title), children),
}))
vi.mock('@/components/staff/sheet-stepper', () => ({ SheetStepper: () => null }))

const V = await import('@/app/[locale]/(staff)/compliance/_views/records')
const { MemberSheet } = await import('@/app/[locale]/(staff)/compliance/_sheets/member')
const { routes } = await import('@/lib/routes')

const session = { userId: 'u', role: 'head_compliance' } as never
const html = async (el: Promise<unknown>): Promise<string> => renderToStaticMarkup((await el) as never)
const T1 = '11111111-1111-4111-8111-111111111111'

beforeEach(() => {
  s.runs = []
  s.decisions = []
  s.events = []
  s.appeals = { open: [], decided: [] }
  s.halts = { open: [], restored: [] }
  s.snapshot = { asOf: null, rows: [] }
  s.cards = []
  s.log = []
  s.file = null
})

describe('Records — every view keeps its zeros', () => {
  it.each([
    ['screening', V.ScreeningView],
    ['decisions', V.DecisionsView],
    ['penalties', V.PenaltiesView],
    ['halts', V.HaltsView],
    ['limits', V.LimitsView],
    ['rules', V.RulesView],
  ] as const)('%s says its one sentence when its read returns no row', async (view, View) => {
    const out = await html(View({ session, done: null }))
    expect(out).toContain(`data-records-zero="${view}"`)
    expect(out).toContain(`compliance.records.zero.${view}`)
    expect(out).not.toContain('data-table')
  })

  it('a count of nought is printed as nought', async () => {
    s.runs = [{ runAt: '2026-09-26T06:00:00.000Z', screened: 412, hits: 0, nearMisses: 0 }]
    const out = await html(V.ScreeningView({ session, done: null }))
    expect(out).toMatch(/data-col="hits"><span[^>]*>0<\/span>/)
    expect(out).toMatch(/data-col="near"><span[^>]*>0<\/span>/)
    expect(out).not.toContain('data-records-zero')
  })

  it('Limits: the card caps stay when the concentration job has not run, and that is said once', async () => {
    s.cards = [{ tenantId: T1, tenantName: 'Northwind Systems Inc', monthToDateUsd: '0', capUsd: '25000', cleanDays: null }]
    const out = await html(V.LimitsView({ session, done: null }))
    expect(out).toContain('data-records-snapshot-missing')
    expect(out).toContain('compliance.concentration.empty')
    expect(out).toContain('Northwind Systems Inc')
    expect(out).toContain('$0')
    expect(out).toContain('compliance.records.no')
  })
})

describe('Records — what each view shows', () => {
  it('a halt read as scope and times shows neither who nor why; every row opens its sheet', async () => {
    const base = { haltedAt: '2026-09-25T00:00:00.000Z', restoredAt: null, disclosedToMembersAt: null, restoreFourEyesActionId: null, restoreRequestedById: null, restoreRequestedByName: null, restoreApprovedByName: null }
    s.halts = {
      open: [
        { ...base, id: 'h1', scope: 'seller', seen: false },
        { ...base, id: 'h2', scope: 'secret_reads', seen: true, haltedByName: 'Ops Admin', trigger: 'key leak' },
      ],
      restored: [],
    }
    const out = await html(V.HaltsView({ session, done: 'halted' }))
    expect(out).toContain('data-records-done')
    expect(out).toContain('compliance.halts.withheld')
    expect(out).toContain('key leak')
    expect(out).toContain(`data-href="${routes.compliance.haltSheet('h1').replace(/&/g, '&amp;')}"`)
    expect(out.match(/data-row-link/g)?.length).toBe(2)
  })

  it('a decided row reads as its word; the analyst’s own text passes through', async () => {
    s.decisions = [
      { id: 'd1', kind: 'holds', at: '2026-09-20T00:00:00.000Z', tenantId: T1, subject: 'Northwind', outcome: 'approved', byName: 'Ayla' },
      { id: 'd2', kind: 'tm', at: '2026-09-19T00:00:00.000Z', tenantId: T1, subject: 'Northwind', outcome: 'Reviewed, not structuring', byName: null },
    ]
    const out = await html(V.DecisionsView({ session, done: null }))
    expect(out).toContain('compliance.records.outcome.released')
    expect(out).not.toContain('>approved<')
    expect(out).toContain('Reviewed, not structuring')
    expect(out).toContain('compliance.todo.kind.holds')
  })

  it('Rule changes: a threshold object verbatim, the officer’s prose as written, and "Recorded." after the form', async () => {
    s.log = [
      { id: 'r1', rule: 'TM1', rationale: 'Quarterly review', changedByName: 'Head', at: '2026-08-27T00:00:00.000Z', before: '{"listings": 4}', after: '{"note": "three listings"}' },
    ]
    const out = await html(V.RulesView({ session, done: 'tuned' }))
    expect(out).toContain('compliance.tm.tuning.tunedNotice')
    expect(out).toMatch(/translate="no"[^>]*>\{&quot;listings&quot;:4\}/)
    expect(out).toContain('three listings')
    expect(out).not.toContain('note')
  })

  it('Penalties: the measure and the appeal in words, the public flag as Yes or No', async () => {
    s.events = [{ id: 'e1', tenantId: T1, tenantName: 'Seller 4', step: 'warning', trigger: 'x', public: true, authorityName: null, at: '2026-09-21T00:00:00.000Z', liftedAt: null }]
    s.appeals = { open: [{ sanctionEventId: 'e1', decision: null, filedAt: '2026-09-24T00:00:00.000Z' }], decided: [] }
    const out = await html(V.PenaltiesView({ session, done: null }))
    expect(out).toContain('compliance.records.measure.warning')
    expect(out).toContain('compliance.records.yes')
    expect(out).toContain('compliance.appeals.open')
  })
})

describe('the member file decides nothing', () => {
  const file = (waiting: unknown[]) => ({
    member: { tenantId: T1, name: 'Demir Yazılım', kind: 'company', tier: 'T1', standing: waiting.length ? 'review' : 'active', lastCheckAt: null, jurisdiction: 'TR', joinedAt: '2026-03-12T00:00:00.000Z', people: 1 },
    waiting,
    checks: { business: [], screening: [], identity: null },
    payouts: [{ accountId: 'p1', holder: 'Demir Yazılım', bankCountry: 'TR', endingIn: '4821', addedAt: '2026-03-12T00:00:00.000Z', holdUntil: null, active: true, pendingChange: false }],
    cardUse: { usedUsd: '2400', capUsd: '25000' },
    history: [],
  })
  const props = (part: 'summary' | 'payouts' = 'summary') => ({ session, id: T1, part, page: 1, closeHref: routes.compliance.members, siblings: [T1] })

  it('what waits is one sentence and one link to its To do sheet', async () => {
    s.file = file([{ kind: 'kyb', id: T1, since: '2026-09-20T00:00:00.000Z' }])
    const out = await html(MemberSheet(props()))
    expect(out).toContain('data-sheet-next')
    expect(out).toContain('compliance.members.sheet.waiting(compliance.todo.kind.kyb)')
    expect(out).toContain(`href="${routes.compliance.sheet('kyb', T1).replace(/&/g, '&amp;')}"`)
    expect(out).not.toMatch(/<form|<button/)
  })

  it('with nothing waiting, it says so and offers nothing to press', async () => {
    s.file = file([])
    const out = await html(MemberSheet(props()))
    expect(out).toContain('data-sheet-nothing')
    expect(out).toContain('compliance.members.sheet.nothing')
    expect(out).not.toContain('data-member-decide')
  })

  it('a payout account by holder, country and its last four characters — never an email or address', async () => {
    s.file = file([])
    const out = await html(MemberSheet(props('payouts')))
    expect(out).toContain('compliance.members.payouts.ending(4821)')
    expect(out).not.toMatch(/@|address/i)
  })

  /* Round 4 · Part 2 (debt #68 follow-up): a sheet opened from a sealed search keeps `?s=` on its
     part tabs, so Checks / Payouts / History never drop the reader back on the unsearched list. */
  it('opened from a sealed search, every part tab keeps the search', async () => {
    s.file = file([])
    const out = await html(MemberSheet({ ...props(), s: 'SEALED' }))
    const parts = [...out.matchAll(/href="([^"]*part=[^"]*)"/g)].map((m) => m[1])
    expect(parts.length).toBeGreaterThanOrEqual(3)
    for (const href of parts) expect(href).toContain('s=SEALED')
  })

  it('an id that is no member answers one sentence', async () => {
    s.file = null
    const out = await html(MemberSheet(props()))
    expect(out).toContain('data-sheet-missing')
    expect(out).toContain('compliance.shared.refused.not_found')
  })
})
