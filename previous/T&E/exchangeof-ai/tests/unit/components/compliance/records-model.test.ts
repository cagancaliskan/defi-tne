/* Compliance › Records and Members — the pure half (Wave 6, W6-L2, 26 Sep 2026; w6-staff-merges.md
   §6.6, §6.7; BUILD-SPEC-W3-7 V12, V15, V36). No database, no translation.

     1. the URL: a known view and sheet or none, never a 404; the GATE is asked about the page WITH
        the view and the sheet, so a view's own rule refuses (the W6-C0 hand-off);
     2. who reads which view: the case readers all six, ops_admin and the officers Halts alone —
        so their page is one view, opened with no `?view=`, named by it (V36);
     3. every outcome code a case table writes has its word, and free text passes through;
     4. appeals, limits (zeros kept, subjects parsed, a card cap breached at the cap), tuning values;
     5. the CSV: snake_case headers, codes as codes, a withheld halt exports nulls for what the seat
        may not read, and a formula lead is defused;
     6. the member sheet's URL: part, page, and the row's own address. */
import { describe, expect, it, vi } from 'vitest'

// DECISION_KINDS comes from the read's own module; nothing here may reach a database.
vi.mock('@/lib/db/client', () => {
  const none = () => {
    throw new Error('no database in this suite')
  }
  return { runtimeSql: none, authSql: none, migratorSql: none, db: {}, authDb: () => ({}), migratorDb: () => ({}), closeDb: async () => {}, loadClockOverride: async () => null, unloadClockOverride: () => {} }
})

const {
  appealStates,
  csvText,
  decisionsCsv,
  examinerDensity,
  haltsCsv,
  isRecordsView,
  limitRows,
  limitsCsv,
  memberAsk,
  memberHref,
  membersHref,
  OUTCOME_WORDS,
  outcomeWord,
  pageOf,
  percentOf,
  RECORDS_VIEWS,
  recordsAsk,
  recordsGateHref,
  recordsViewHref,
  ruleChangeHref,
  rulesCsv,
  screeningCsv,
  tierWordKey,
  tuningValue,
} = await import('@/components/compliance/records-model')
const { firstReadable, mayOpenRole } = await import('@/lib/auth/page-read')
const { hasPermission } = await import('@/lib/auth/roles')
const { TABS } = await import('@/lib/nav/tabs')
const { DECISION_KINDS } = await import('@/lib/queries/compliance/records')
const { routes, withQuery } = await import('@/lib/routes')
type Role = import('@/lib/auth/roles').Role

const T1 = '11111111-1111-4111-8111-111111111111'
const T2 = '22222222-2222-4222-8222-222222222222'
const records = routes.compliance.records
const readableFor = (role: Role) => RECORDS_VIEWS.filter((v) => mayOpenRole(role, withQuery(records, { view: v })))

describe('Records — the URL and the gate', () => {
  it('the six views are the strip of lib/nav/tabs.ts, in its order', () => {
    expect([...RECORDS_VIEWS]).toEqual([...TABS['compliance.records'].values])
    for (const v of RECORDS_VIEWS) expect(isRecordsView(v)).toBe(true)
    expect(isRecordsView('everything')).toBe(false)
  })

  it('an unknown view or sheet is no value, never a 404', () => {
    expect(recordsAsk({})).toEqual({ view: null, sheet: null })
    expect(recordsAsk({ view: 'halts', sheet: 'halt-new' })).toEqual({ view: 'halts', sheet: 'halt-new' })
    expect(recordsAsk({ view: 'bogus', sheet: 'member' })).toEqual({ view: null, sheet: null })
    expect(recordsAsk({ view: ['halts', 'rules'] })).toEqual({ view: null, sheet: null })
  })

  it('the gate is asked about the page with the view and the sheet the URL names', () => {
    expect(recordsGateHref({ view: null, sheet: null })).toBe(records)
    expect(recordsGateHref({ view: 'screening', sheet: null })).toBe('/compliance/records?view=screening')
    expect(recordsGateHref({ view: 'rules', sheet: 'rule-change' })).toBe('/compliance/records?view=rules&sheet=rule-change')
  })

  it('an explicit view a seat may not read refuses; the bare page does not (ops_admin, officers)', () => {
    for (const role of ['ops_admin', 'officer_ceo', 'officer_cto', 'officer_fin'] as Role[]) {
      expect(mayOpenRole(role, recordsGateHref({ view: null, sheet: null })), role).toBe(true)
      expect(mayOpenRole(role, recordsGateHref({ view: 'screening', sheet: null })), role).toBe(false)
      expect(mayOpenRole(role, recordsGateHref({ view: 'halts', sheet: null })), role).toBe(true)
      expect(mayOpenRole(role, recordsGateHref({ view: 'rules', sheet: 'rule-change' })), role).toBe(false)
    }
  })

  it('the case readers read all six; the halts readers read Halts alone, and open on it (V36)', () => {
    for (const role of ['compliance', 'head_compliance'] as Role[]) {
      expect(readableFor(role), role).toEqual([...RECORDS_VIEWS])
      expect(firstReadable(records, 'view', RECORDS_VIEWS, (p) => hasPermission(role, p))).toBe('screening')
    }
    for (const role of ['ops_admin', 'officer_ceo', 'officer_cto', 'officer_fin'] as Role[]) {
      expect(readableFor(role), role).toEqual(['halts'])
      expect(firstReadable(records, 'view', RECORDS_VIEWS, (p) => hasPermission(role, p)), role).toBe('halts')
    }
    for (const role of ['desk', 'desk_lead'] as Role[]) expect(readableFor(role), role).toEqual([])
  })

  it('the view the page opens on is the bare path; every other view names itself', () => {
    expect(recordsViewHref('screening', 'screening')).toBe(records)
    expect(recordsViewHref('halts', 'screening')).toBe('/compliance/records?view=halts')
    expect(recordsViewHref('halts', 'halts')).toBe(records)
  })

  it('the tuning form opens over Rule changes, for the tuning verb alone', () => {
    expect(ruleChangeHref()).toBe('/compliance/records?view=rules&sheet=rule-change')
    for (const role of ['compliance', 'head_compliance'] as Role[]) expect(mayOpenRole(role, ruleChangeHref()), role).toBe(hasPermission(role, 'compliance.tm.tune'))
  })

  it('an examiner view draws 32px rows past twenty-five', () => {
    expect(examinerDensity(25)).toBeUndefined()
    expect(examinerDensity(26)).toBe('compact')
  })
})

describe('Decisions — the outcome is a word', () => {
  const CODES: Record<import('@/lib/queries/compliance/records').DecisionKind, string[]> = {
    waitlist: ['approved', 'rejected'],
    kyb: ['cleared', 'failed'],
    sanctions: ['confirmed', 'false_positive'],
    holds: ['approved', 'rejected'],
    provenance: ['cleared', 'rejected'],
    tm: [],
    appeals: ['upheld', 'overturned'],
    terms: ['verified', 'returned'],
  }

  it('every code a case table writes has its word', () => {
    for (const kind of DECISION_KINDS) {
      for (const code of CODES[kind]) {
        const w = outcomeWord(kind, code)
        expect(w, `${kind} ${code}`).not.toBeNull()
        expect(OUTCOME_WORDS as readonly string[]).toContain(w)
      }
    }
  })

  it('a released hold is not an approved sign-up, and a declined sign-up is not a rejected hold', () => {
    expect(outcomeWord('holds', 'approved')).toBe('released')
    expect(outcomeWord('waitlist', 'approved')).toBe('approved')
    expect(outcomeWord('waitlist', 'rejected')).toBe('declined')
    expect(outcomeWord('holds', 'rejected')).toBe('rejected')
  })

  it("the analyst's own text is not a code: it passes through", () => {
    expect(outcomeWord('tm', 'Reviewed — not structuring')).toBeNull()
    expect(outcomeWord('sanctions', 'legacy note')).toBeNull()
    expect(outcomeWord('kyb', 'toString')).toBeNull()
  })
})

describe('Penalties, limits and rule changes', () => {
  it('each sanction event carries its latest appeal', () => {
    const m = appealStates([
      { sanctionEventId: 'e1', decision: 'upheld', filedAt: '2026-09-01T00:00:00.000Z' },
      { sanctionEventId: 'e1', decision: null, filedAt: '2026-09-10T00:00:00.000Z' },
      { sanctionEventId: 'e2', decision: 'overturned', filedAt: '2026-09-02T00:00:00.000Z' },
    ])
    expect(m.get('e1')).toBe('open')
    expect(m.get('e2')).toBe('overturned')
    expect(m.get('e3')).toBeUndefined()
  })

  it('limits: the snapshot first, then every buyer card cap — zeros kept, the cap itself a breach', () => {
    const rows = limitRows(
      [
        { id: 'c1', asOf: '2026-09-26', scope: 'pair', subjectRef: `${T1}:${T2}`, share: '0.4600', cap: '0.4000', breached: true, detail: {} },
        { id: 'c2', asOf: '2026-09-26', scope: 'buyer_instrument_quarter', subjectRef: `${T1}:azure_ptu`, share: '0.1000', cap: '0.2000', breached: false, detail: {} },
      ],
      [
        { tenantId: T1, tenantName: 'Northwind', monthToDateUsd: '0', capUsd: '25000', cleanDays: null },
        { tenantId: T2, tenantName: 'Demir', monthToDateUsd: '25000', capUsd: '25000', cleanDays: null },
      ],
    )
    expect(rows.map((r) => r.limit)).toEqual(['pair', 'buyer_instrument_quarter', 'card', 'card'])
    expect(rows[0]).toMatchObject({ tenants: [T1, T2], instrument: null, unit: 'fraction', breached: true })
    expect(rows[1]).toMatchObject({ tenants: [T1], instrument: 'azure_ptu' })
    expect(rows[2]).toMatchObject({ unit: 'USD', share: '0', breached: false, subjectRef: `tenant:${T1}` })
    expect(rows[3].breached).toBe(true)
    expect(percentOf('0.4600')).toBe('46')
    expect(percentOf('0.1234')).toBe('12.34')
  })

  it("a tuning value: the officer's prose as written, a threshold object verbatim", () => {
    expect(tuningValue('{"note": "tighten the window"}')).toEqual({ text: 'tighten the window', verbatim: false })
    expect(tuningValue('{"listings": 4, "windowDays": 7}')).toEqual({ text: '{"listings":4,"windowDays":7}', verbatim: true })
    expect(tuningValue('"plain"')).toEqual({ text: 'plain', verbatim: false })
    expect(tuningValue('not json')).toEqual({ text: 'not json', verbatim: true })
  })
})

describe('the Records CSV — the machine form of one view', () => {
  it('snake_case headers and codes, every count at full value', () => {
    const csv = csvText(screeningCsv([{ runAt: '2026-09-26T06:00:00.000Z', screened: 412, hits: 0, nearMisses: 1 }]))
    expect(csv).toBe('run_at,screened,hits,near_misses\n2026-09-26T06:00:00.000Z,412,0,1\n')
  })

  it('a decision exports its code, not its word', () => {
    const csv = csvText(decisionsCsv([{ id: 'd1', kind: 'holds', at: '2026-09-20T00:00:00.000Z', tenantId: T1, subject: 'Northwind', outcome: 'approved', byName: 'Ayla' }]))
    expect(csv.split('\n')[1]).toBe(`2026-09-20T00:00:00.000Z,holds,d1,${T1},Northwind,approved,Ayla`)
  })

  it('a halt the seat reads as scope and times exports nulls for who, why and what it names', () => {
    const base = { haltedAt: '2026-09-25T00:00:00.000Z', restoredAt: null, disclosedToMembersAt: null, restoreFourEyesActionId: null, restoreRequestedById: null, restoreRequestedByName: null, restoreApprovedByName: null }
    const csv = csvText(
      haltsCsv([
        { ...base, id: 'h1', scope: 'seller', seen: false },
        { ...base, id: 'h2', scope: 'secret_reads', seen: true, scopeRef: null, haltedByName: 'Ops Admin', trigger: 'key leak', restoredAt: '2026-09-26T00:00:00.000Z' },
      ]),
    )
    const [head, h1, h2] = csv.trim().split('\n')
    expect(head).toBe('halt_id,scope,in_force,halted_at,restored_at,scope_ref,halted_by,trigger')
    expect(h1).toBe('h1,seller,true,2026-09-25T00:00:00.000Z,,,,')
    expect(h2).toBe('h2,secret_reads,false,2026-09-25T00:00:00.000Z,2026-09-26T00:00:00.000Z,,Ops Admin,key leak')
  })

  it('limits carry their unit; the card cap has no snapshot date', () => {
    const rows = limitRows([], [{ tenantId: T1, tenantName: 'Northwind', monthToDateUsd: '0', capUsd: '25000', cleanDays: null }])
    expect(csvText(limitsCsv(rows, null)).split('\n')[1]).toBe(`,card,tenant:${T1},0,25000,USD,false`)
  })

  it('rule changes export Was and Now as stored, and a formula lead is defused', () => {
    const csv = csvText(rulesCsv([{ id: 'r1', rule: 'TM1', rationale: '=HYPERLINK("x")', changedByName: null, at: '2026-08-27T00:00:00.000Z', before: '{"listings":4}', after: '{"listings":3}' }]))
    expect(csv.split('\n')[0]).toBe('changed_at,rule,before,after,rationale,changed_by')
    expect(csv).toContain(`"{""listings"":4}"`)
    expect(csv).not.toContain(',=HYPERLINK')
  })
})

describe('Members — the sheet and the pages', () => {
  it('the member sheet: an id and a part, Summary by default', () => {
    expect(memberAsk({})).toBeNull()
    expect(memberAsk({ sheet: 'member' })).toBeNull()
    expect(memberAsk({ sheet: 'member', id: T1 })).toEqual({ id: T1, part: 'summary' })
    expect(memberAsk({ sheet: 'member', id: T1, part: 'payouts' })).toEqual({ id: T1, part: 'payouts' })
    expect(memberAsk({ sheet: 'member', id: T1, part: 'email' })).toEqual({ id: T1, part: 'summary' })
    expect(memberAsk({ sheet: 'halt', id: T1 })).toBeNull()
  })

  it('a page is a whole number from one', () => {
    expect(pageOf({})).toBe(1)
    expect(pageOf({ page: '3' })).toBe(3)
    for (const bad of ['0', '-2', '1.5', 'x', '9999999']) expect(pageOf({ page: bad }), bad).toBe(1)
  })

  it("a row opens its file on the list's page; Summary and page one are written as nothing", () => {
    expect(memberHref(T1, 1)).toBe(routes.compliance.member(T1))
    expect(memberHref(T1, 2, 'checks')).toBe(`${routes.compliance.member(T1)}&part=checks&page=2`)
    expect(membersHref(1)).toBe(routes.compliance.members)
    expect(membersHref(4)).toBe('/compliance/members?page=4')
  })

  it('no query ever rides in a member URL (V15: no search box until the sealed search exists)', () => {
    for (const href of [memberHref(T1, 2, 'history'), membersHref(3)]) {
      expect(href).not.toMatch(/[?&](q|s)=/)
    }
  })

  it('"Verified to" has words for T0–T2 and keeps the code for T3', () => {
    expect(tierWordKey('T1')).toBe('members.tier.T1')
    expect(tierWordKey('T3')).toBeNull()
  })
})
