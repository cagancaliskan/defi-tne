/* lib/auth/page-read.ts `QUERY_READ` — the read rule on one view (`?view=`) or one sheet (`?sheet=`)
   of a ruled staff page (Wave 6, W6-C0, 26 Sep 2026; w6-staff-merges.md §5.2, §9.1; BUILD-SPEC-W3-7
   V12, V29). Pure: no session, no database.

   A query rule only NARROWS its page: `ruleAdmits(href)` is the page rule AND every query rule the
   href carries. So a merged page admits the union of the seats of the pages it absorbed, and each
   view goes back to its old audience; a page opened with no view renders the first view the seat
   may read (`firstReadable`). */
import { describe, expect, it } from 'vitest'

import { HALT_PERMISSION } from '@/lib/actions/compliance/halt-scopes'
import { HALT_START_VERBS, PAGE_READ, QUERY_READ, firstReadable, isRuledPath, mayOpenRole, queryRulesOf, readRuleOf, ruleAdmits } from '@/lib/auth/page-read'
import { ALL_ROLES, PERMISSIONS, hasPermission, type Permission, type Role } from '@/lib/auth/roles'
import { TABS } from '@/lib/nav/tabs'
import { routes, withQuery } from '@/lib/routes'

const OFFICERS = ['officer_ceo', 'officer_cto', 'officer_fin'] as const
const holdsOf = (role: Role) => (p: Permission) => hasPermission(role, p)
const view = (path: string, v: string) => withQuery(path, { view: v })
const sheet = (path: string, s: string) => withQuery(path, { sheet: s })

describe('QUERY_READ — the rows themselves', () => {
  it('every row names a ruled page that has a page rule, and real verbs', () => {
    const known = new Set<string>(PERMISSIONS)
    for (const r of QUERY_READ) {
      const what = `${r.path} ${r.param}=${r.value}`
      expect(isRuledPath(r.path), what).toBe(true)
      expect(readRuleOf(r.path), what).not.toBeNull()
      expect(r.anyOf.length, what).toBeGreaterThan(0)
      for (const p of r.anyOf) expect(known.has(p), `${what} → ${p}`).toBe(true)
    }
  })

  it('one row per path, param and value', () => {
    const keys = QUERY_READ.map((r) => `${r.path}|${r.param}|${r.value}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('every view a rule names is a view of its page (lib/nav/tabs.ts)', () => {
    for (const r of QUERY_READ.filter((x) => x.param === 'view')) {
      const strip = Object.values(TABS).find((t) => t.path === r.path && t.param === 'view')
      expect(strip, `${r.path} has a view strip`).toBeDefined()
      expect(strip?.values, `${r.path} view=${r.value}`).toContain(r.value)
    }
  })

  it('the Halt… form is for the verbs that start a halt: every HALT_PERMISSION scope, never halt.restore (V12)', () => {
    expect([...HALT_START_VERBS].sort()).toEqual([...new Set(Object.values(HALT_PERMISSION))].sort())
    expect(HALT_START_VERBS).not.toContain('halt.restore')
    expect(queryRulesOf(sheet(routes.compliance.records, 'halt-new')).map((r) => r.anyOf)).toEqual([HALT_START_VERBS])
    // W6-R retired the halts page with its row: its sheets live on Records › Halts only.
    expect(QUERY_READ.some((r) => r.path === '/compliance/halts')).toBe(false)
  })

  it('W6-R flipped the halt builders onto Records › Halts (V12), and narrows no seat that read Halts before', () => {
    expect(routes.compliance.haltNew()).toBe('/compliance/records?view=halts&sheet=halt-new')
    expect(routes.compliance.haltSheet('x')).toBe('/compliance/records?view=halts&sheet=halt&id=x')
    for (const role of ALL_ROLES) {
      if (mayOpenRole(role, view(routes.compliance.records, 'halts'))) {
        expect(mayOpenRole(role, routes.compliance.haltSheet('x')), role).toBe(true)
        // Everyone who reads the halts holds a verb that starts one — ops_admin its secret-reads halt.
        expect(mayOpenRole(role, routes.compliance.haltNew()), role).toBe(true)
      }
    }
  })
})

describe('queryRulesOf — reads the query of an href, and nothing else', () => {
  it('no query, no rule; a value no rule names, no rule; another page, no rule', () => {
    expect(queryRulesOf(routes.desk.reports)).toEqual([])
    expect(queryRulesOf(view(routes.desk.reports, 'nothing-like-it'))).toEqual([])
    expect(queryRulesOf(view(routes.desk.deals, 'weekly'))).toEqual([])
  })

  it('a view and a sheet together carry both rules; the fragment is not the query', () => {
    const both = withQuery(routes.admin.orgs, { view: 'people', sheet: 'person', id: 'x' })
    expect(queryRulesOf(both).map((r) => `${r.param}=${r.value}`).sort()).toEqual(['sheet=person', 'view=people'])
    expect(queryRulesOf(`${view(routes.desk.reports, 'renewals')}#top`).map((r) => r.value)).toEqual(['renewals'])
    expect(queryRulesOf(`${routes.desk.reports}#view=renewals`)).toEqual([])
  })

  it('a repeated parameter carries the rule of every value it names', () => {
    const href = `${routes.desk.reports}?view=weekly&view=renewals`
    expect(queryRulesOf(href).map((r) => r.value).sort()).toEqual(['renewals', 'weekly'])
    expect(ruleAdmits(href, holdsOf('officer_ceo'))).toBe(false)
  })
})

describe('ruleAdmits — the page rule AND every query rule', () => {
  it('a query rule never widens its page: whoever a view admits, the bare page admits', () => {
    for (const role of ALL_ROLES) {
      for (const r of QUERY_READ) {
        const href = withQuery(r.path, { [r.param]: r.value })
        if (mayOpenRole(role, href)) expect(mayOpenRole(role, r.path), `${role} ${href}`).toBe(true)
      }
    }
  })

  it('an explicit view the seat may not read is refused; the bare page is not', () => {
    for (const o of OFFICERS) {
      expect(ruleAdmits(routes.desk.reports, holdsOf(o)), o).toBe(true)
      expect(ruleAdmits(view(routes.desk.reports, 'weekly'), holdsOf(o)), o).toBe(true)
      expect(ruleAdmits(view(routes.desk.reports, 'renewals'), holdsOf(o)), o).toBe(false)
      expect(ruleAdmits(view(routes.desk.reports, 'registers'), holdsOf(o)), o).toBe(false)
    }
    expect(ruleAdmits(view(routes.desk.reports, 'reconciliation'), holdsOf('officer_fin'))).toBe(true)
    expect(ruleAdmits(view(routes.desk.reports, 'reconciliation'), holdsOf('officer_ceo'))).toBe(false)
    expect(ruleAdmits(view(routes.desk.reports, 'registers'), holdsOf('desk'))).toBe(true)
  })

  it('a form sheet is its writer\'s: the numbers and the renewal the desk\'s, a rate the desk lead\'s', () => {
    expect(ruleAdmits(sheet(routes.desk.reports, 'numbers'), holdsOf('desk'))).toBe(true)
    expect(ruleAdmits(sheet(routes.desk.reports, 'numbers'), holdsOf('officer_ceo'))).toBe(false)
    expect(ruleAdmits(sheet(routes.desk.reports, 'renewal'), holdsOf('officer_fin'))).toBe(false)
    // Round 3 · Stage 5: the Broker statement is the desk's to read; an officer on Reports is refused it.
    expect(ruleAdmits(sheet(routes.desk.reports, 'statement'), holdsOf('desk_lead'))).toBe(true)
    expect(ruleAdmits(sheet(routes.desk.reports, 'statement'), holdsOf('desk'))).toBe(true)
    for (const o of OFFICERS) expect(ruleAdmits(sheet(routes.desk.reports, 'statement'), holdsOf(o)), o).toBe(false)
    expect(ruleAdmits(sheet(routes.desk.rates, 'add'), holdsOf('desk_lead'))).toBe(true)
    expect(ruleAdmits(sheet(routes.desk.rates, 'add'), holdsOf('desk'))).toBe(false)
    expect(ruleAdmits(sheet(routes.compliance.records, 'rule-change'), holdsOf('compliance'))).toBe(true)
    expect(ruleAdmits(sheet(routes.compliance.records, 'rule-change'), holdsOf('officer_ceo'))).toBe(false)
  })

  it('Records: the halts readers read Halts and no case view; the case readers read every view', () => {
    for (const role of ['ops_admin', ...OFFICERS] as const) {
      expect(mayOpenRole(role, routes.compliance.records), role).toBe(true)
      expect(mayOpenRole(role, view(routes.compliance.records, 'halts')), role).toBe(true)
      for (const v of ['screening', 'decisions', 'penalties', 'limits', 'rules']) {
        expect(mayOpenRole(role, view(routes.compliance.records, v)), `${role} ${v}`).toBe(false)
      }
    }
    for (const role of ['compliance', 'head_compliance'] as const) {
      for (const v of TABS['compliance.records'].values) expect(mayOpenRole(role, view(routes.compliance.records, v)), `${role} ${v}`).toBe(true)
    }
    // The desk has no Compliance area and no compliance read (F6).
    expect(mayOpenRole('desk', view(routes.compliance.records, 'halts'))).toBe(false)
  })

  it('Admin: each view its old page\'s verb; Health\'s job runs need admin.jobs', () => {
    expect(ruleAdmits(view(routes.admin.root, 'jobs'), (p) => p === 'admin.audit.read')).toBe(false)
    expect(ruleAdmits(view(routes.admin.root, 'jobs'), (p) => p === 'admin.audit.read' || p === 'admin.jobs')).toBe(true)
    expect(ruleAdmits(view(routes.admin.rules, 'features'), (p) => p === 'admin.instruments')).toBe(false)
    expect(ruleAdmits(view(routes.admin.rules, 'features'), (p) => p === 'admin.flags')).toBe(true)
    expect(ruleAdmits(routes.admin.rule('x'), (p) => p === 'admin.flags')).toBe(false)
    expect(ruleAdmits(routes.admin.person('x'), (p) => p === 'admin.orgs')).toBe(false)
    expect(ruleAdmits(routes.admin.person('x'), (p) => p === 'admin.orgs' || p === 'admin.users')).toBe(true)
  })
})

describe('firstReadable — the view a page opens on when the URL names none', () => {
  const first = (role: Role, key: string) => firstReadable(TABS[key].path, 'view', TABS[key].values, holdsOf(role))

  it('officers open Reports on the Weekly review; ops_admin on Customer registers; the desk on the first view', () => {
    for (const o of OFFICERS) expect(first(o, 'desk.reports'), o).toBe('weekly')
    expect(first('ops_admin', 'desk.reports')).toBe('registers')
    expect(first('desk', 'desk.reports')).toBe('weekly')
  })

  it('compliance opens Providers on People who can consent; the desk on the list', () => {
    expect(first('compliance', 'desk.providers')).toBe('people')
    expect(first('head_compliance', 'desk.providers')).toBe('people')
    expect(first('desk', 'desk.providers')).toBe('providers')
  })

  it('officers and ops_admin open Records on Halts; the case readers on Screening', () => {
    for (const o of [...OFFICERS, 'ops_admin'] as const) expect(first(o, 'compliance.records'), o).toBe('halts')
    expect(first('compliance', 'compliance.records')).toBe('screening')
  })

  it('a view no rule names opens for every seat the page admits; a seat no view admits gets null', () => {
    expect(first('compliance', 'desk.transfers')).toBe('open')
    expect(first('reader', 'desk.reports')).toBeNull()
  })
})

describe('PAGE_READ rows W6 added (V29: added at W6-C0; W6-R widened three and deleted the retired pages\' rows)', () => {
  it.each([
    [routes.desk.transfers, ['desk.read', 'desk.pipeline.read', 'desk.transfer.read']],
    [routes.desk.rates, ['desk.read']],
    [routes.compliance.members, ['compliance.case.read']],
    [routes.compliance.records, ['compliance.case.read', 'compliance.halts.read']],
    [routes.compliance.recordsExport, ['compliance.case.read', 'compliance.halts.read']],
    [routes.admin.rules, ['admin.instruments', 'admin.flags', 'admin.audit.read']],
    [routes.admin.tools, ['admin.clock', 'admin.mocks']],
    [routes.admin.auditExport, ['admin.audit.read']],
    [routes.index.inputs, ['index.read']],
    [routes.index.governance, ['index.read']],
  ] as const)('%s → %j', (path, anyOf) => {
    expect(readRuleOf(path)?.anyOf).toEqual(anyOf)
  })

  it('W6-R widened the three merged pages with their rail items (V29): the union of what each absorbed', () => {
    expect(readRuleOf(routes.desk.reports)?.anyOf).toEqual(['desk.read', 'desk.sheet.read', 'desk.reconciliation.read', 'desk.ops.read'])
    expect(readRuleOf(routes.desk.providers)?.anyOf).toEqual(['desk.read', 'desk.authority.confirm'])
    expect(readRuleOf(routes.admin.orgs)?.anyOf).toEqual(['admin.orgs', 'admin.users'])
    expect(PAGE_READ.some((r) => r.match.test('/compliance/records/extra'))).toBe(true) // the compliance default, not Records
    expect(readRuleOf('/compliance/records/extra')?.anyOf).toEqual(['compliance.case.read'])
  })
})
