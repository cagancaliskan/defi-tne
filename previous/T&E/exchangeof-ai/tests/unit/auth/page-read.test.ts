/* lib/auth/page-read.ts — the staff page read rules, as data (25 Sep 2026, founder answer 5;
   ADR-0012). Pure: no session, no database. The matrix of every role against every staff page
   is tests/perimeter/staff-reach.test.ts; this file holds the rules themselves — each one, the
   first-match order, any-of, fail-closed on an unmatched staff path, and `mayOpenRole` for a
   bare role (what e2e/routes.ts filters an area's roles by). W6-R (V29): the retired pages' rows
   are gone and Reports, Providers and Organisations admit the union of what they absorbed. */
import { describe, expect, it } from 'vitest'

import { PAGE_READ, RULED_AREAS, isRuledPath, mayOpenRole, readRuleOf, ruleAdmits } from '@/lib/auth/page-read'
import { ALL_ROLES, PERMISSIONS, hasPermission, type Permission, type Role } from '@/lib/auth/roles'
import { routes, withQuery } from '@/lib/routes'

const ID = '00000000-0000-4000-8000-000000000001'
const holdsOnly = (...verbs: Permission[]) => (p: Permission) => verbs.includes(p)

describe('PAGE_READ — each rule names real verbs, and every verb it names is a read or a confirmer', () => {
  it('every rule is non-empty and names verbs of the closed catalogue', () => {
    const known = new Set<string>(PERMISSIONS)
    for (const r of PAGE_READ) {
      expect(r.anyOf.length, String(r.match)).toBeGreaterThan(0)
      for (const p of r.anyOf) expect(known.has(p), `${r.match} → ${p}`).toBe(true)
    }
  })

  it('every rule is anchored at both ends, so a prefix never opens a longer path', () => {
    for (const r of PAGE_READ) {
      expect(r.match.source.startsWith('^'), String(r.match)).toBe(true)
      expect(r.match.source.endsWith('$'), String(r.match)).toBe(true)
    }
  })
})

describe('readRuleOf — first match wins, the query and the fragment are not the path', () => {
  it.each([
    // W5-S (A5 §6.1): Today is the desk's. W6-R (A6 §5.1, V29): Reports and Providers admit the
    // union of the seats of the pages they absorbed; `QUERY_READ` narrows each view.
    [routes.desk.root, ['desk.read']],
    [routes.desk.reports, ['desk.read', 'desk.sheet.read', 'desk.reconciliation.read', 'desk.ops.read']],
    [routes.desk.transfers, ['desk.read', 'desk.pipeline.read', 'desk.transfer.read']],
    [routes.desk.providers, ['desk.read', 'desk.authority.confirm']],
    // SECURITY-R2 SEC2-003: one unverified name's channel evidence — its confirmers only.
    [routes.desk.authorityEvidence(ID), ['desk.authority.confirm']],
    [routes.desk.deals, ['desk.read']],
    [routes.desk.rates, ['desk.read']],
    // A record builder is its page with a query: the page's rule.
    [routes.desk.deal(ID), ['desk.read']],
    [routes.desk.provider('azure_foundry'), ['desk.read', 'desk.authority.confirm']],
    [routes.desk.transfer(ID), ['desk.read', 'desk.pipeline.read', 'desk.transfer.read']],
    // W6-R deleted the retired pages' rows: their old paths answer 308 before any rule is asked,
    // and fall to the area's default here like any other desk path.
    ['/desk/pipeline', ['desk.read']],
    ['/desk/authorities', ['desk.read']],
    ['/desk/reconciliation', ['desk.read']],
    ['/desk/instruments', ['desk.read']],
    ['/desk/register-ops', ['desk.read']],
    [routes.compliance.root, ['compliance.case.read', 'compliance.overview.read']],
    [routes.compliance.records, ['compliance.case.read', 'compliance.halts.read']],
    [routes.compliance.recordsExport, ['compliance.case.read', 'compliance.halts.read']],
    [routes.compliance.members, ['compliance.case.read']],
    [routes.compliance.member(ID), ['compliance.case.read']],
    [routes.compliance.termsOrderForm(ID), ['compliance.case.read']],
    ['/compliance/halts', ['compliance.case.read']],
    [routes.admin.root, ['admin.audit.read']],
    [routes.admin.orgs, ['admin.orgs', 'admin.users']],
    [routes.admin.org(ID), ['admin.orgs', 'admin.users']],
    [routes.admin.person(ID), ['admin.orgs', 'admin.users']],
    [routes.admin.rules, ['admin.instruments', 'admin.flags', 'admin.audit.read']],
    [routes.admin.audit, ['admin.audit.read']],
    [routes.admin.auditExport, ['admin.audit.read']],
    [routes.admin.tools, ['admin.clock', 'admin.mocks']],
    [routes.regulator, ['regulator.read']],
    [routes.index.governance, ['index.read']],
    [routes.index.series(ID), ['index.read']],
    [routes.index.inputs, ['index.read']],
  ] as const)('%s → %j', (path, anyOf) => {
    expect(readRuleOf(path)?.anyOf).toEqual(anyOf)
  })

  it('reads the path of an href: `/desk/transfers?view=ended` is Transfers', () => {
    expect(readRuleOf(`${routes.desk.transfers}?view=ended`)?.anyOf).toEqual(['desk.read', 'desk.pipeline.read', 'desk.transfer.read'])
    expect(readRuleOf(`${routes.compliance.records}#halts`)?.anyOf).toEqual(['compliance.case.read', 'compliance.halts.read'])
  })

  it('W6-R (V29): no rule names a page W6 retired, and the specific rows precede the desk default', () => {
    const rules = PAGE_READ.map((r) => String(r.match))
    for (const gone of ['pipeline', 'authorities', 'reconciliation', 'instruments', 'register-ops', 'halts', 'users', 'flags', 'mocks', 'clock', 'jobs']) {
      expect(rules.some((r) => r.includes(gone) && !r.includes('evidence')), gone).toBe(false)
    }
    // The record verb opens one page only — Transfers, every transfer's home (A6 §5.1).
    expect(PAGE_READ.filter((r) => r.anyOf.includes('desk.transfer.read')).map((r) => String(r.match))).toEqual([String(/^\/desk\/transfers$/)])
    const deskDefault = PAGE_READ.findIndex((r) => r.match.test('/desk/anything'))
    for (const p of [routes.desk.reports, routes.desk.providers, routes.desk.transfers]) {
      expect(PAGE_READ.findIndex((r) => r.match.test(p)), p).toBeLessThan(deskDefault)
    }
    expect(readRuleOf(`${routes.desk.reports}/x`)?.anyOf).toEqual(['desk.read'])
    // Organisations is one path: its search handler asks the view's rule by href (V15), and any
    // deeper admin path has no row and opens for nobody.
    expect(readRuleOf(`${routes.admin.orgs}/find`)).toBeNull()
    expect(ruleAdmits(`${routes.admin.orgs}/${ID}`, () => true)).toBe(false)
  })

  it('SEC2-003: the evidence rule is exactly one segment deep, and precedes the desk default', () => {
    const base = routes.desk.authorityEvidence(ID).replace(/\/[^/]+\/evidence$/, '')
    expect(readRuleOf(`${routes.desk.authorityEvidence(ID)}/extra`)?.anyOf).toEqual(['desk.read'])
    expect(readRuleOf(`${base}/${ID}`)?.anyOf).toEqual(['desk.read'])
    expect(readRuleOf(`${base}//evidence`)?.anyOf).toEqual(['desk.read'])
    const evidence = PAGE_READ.findIndex((r) => r.match.test(routes.desk.authorityEvidence(ID)))
    const deskDefault = PAGE_READ.findIndex((r) => r.match.test('/desk/anything'))
    expect(evidence).toBeLessThan(deskDefault)
  })

  it('B1-S N-4 and W5-S (A4 H-10, H-11; the B1-R hand-off): the three downloads that export read `register.export`', () => {
    expect(readRuleOf(routes.register.commitmentsExport)?.anyOf).toEqual(['register.export'])
    expect(readRuleOf('/register/commitments/export/accounting')?.anyOf).toEqual(['register.export'])
    expect(readRuleOf('/settings/audit/export')?.anyOf).toEqual(['register.export'])
    expect(readRuleOf('/settings/audit/export?x=1')?.anyOf).toEqual(['register.export'])
    // Their neighbours keep no rule: Commitments, the register and the audit section are the area gate's.
    expect(readRuleOf(routes.register.commitments)).toBeNull()
    expect(readRuleOf('/register/commitments/export/other')).toBeNull()
    expect(readRuleOf('/settings/audit')).toBeNull()
    expect(ruleAdmits(routes.register.commitmentsExport, holdsOnly('register.read'))).toBe(false)
    // Outside the ruled areas the rule is still asked: a seat without the verb is refused.
    expect(ruleAdmits('/register/commitments/export/accounting', holdsOnly('register.read'))).toBe(false)
    expect(ruleAdmits('/register/commitments/export/accounting', holdsOnly('register.export'))).toBe(true)
    expect(ruleAdmits('/settings/audit/export', holdsOnly('settings.payout.read'))).toBe(false)
  })

  /* B1-R retired both pages into Settings › Payments (their paths answer 308 before any rule is
     asked), and deleted their route keys; W5-S deleted their rows (N-4, A4 H-10). Payments' own
     section rule refuses the seats they refused. */
  it('the retired money pages carry no rule (W5-S)', () => {
    expect(readRuleOf('/settings/payout')).toBeNull()
    expect(readRuleOf('/settings/billing')).toBeNull()
    expect(readRuleOf(routes.settings.section('payments'))).toBeNull()
    expect(PAGE_READ.some((r) => r.anyOf.some((v) => v.startsWith('settings.')))).toBe(false)
  })

  it('has no rule outside the ruled areas (the area gate decides there)', () => {
    for (const p of [routes.register.root, routes.market.root, routes.settings.root, routes.settings.section('people'), routes.provider.root, routes.method, routes.series(ID), routes.account.security]) {
      expect(readRuleOf(p), p).toBeNull()
    }
  })
})

describe('ruleAdmits — any of, and fail closed inside a ruled area', () => {
  it('opens on ANY one of the verbs', () => {
    expect(ruleAdmits(routes.desk.reports, holdsOnly('desk.sheet.read'))).toBe(true)
    expect(ruleAdmits(routes.desk.reports, holdsOnly('desk.read'))).toBe(true)
    expect(ruleAdmits(routes.desk.reports, holdsOnly('desk.pipeline.read'))).toBe(false)
    // W5-S: the Weekly review's verb no longer opens Today.
    expect(ruleAdmits(routes.desk.root, holdsOnly('desk.sheet.read'))).toBe(false)
  })

  it('refuses a path in a ruled area that no rule matches, whatever the seat holds', () => {
    const all = () => true
    // `/admin/<anything new>` has no row: nobody opens it until one is written.
    expect(isRuledPath('/admin/something-new')).toBe(true)
    expect(readRuleOf('/admin/something-new')).toBeNull()
    expect(ruleAdmits('/admin/something-new', all)).toBe(false)
    expect(ruleAdmits('/regulator/extra', all)).toBe(false)
  })

  it('admits a path outside the ruled areas for any seat (not its question)', () => {
    expect(ruleAdmits(routes.register.commitments, () => false)).toBe(true)
    expect(ruleAdmits(routes.method, () => false)).toBe(true)
  })

  it('the ruled areas are the staff areas, the regulator\'s and the index', () => {
    expect([...RULED_AREAS].sort()).toEqual(['admin', 'compliance', 'desk', 'index', 'regulator'])
  })
})

describe('mayOpenRole — the read rule for a bare role', () => {
  it('equals the rule over hasPermission, for every role and a path of every rule', () => {
    const paths = [
      routes.desk.root, routes.desk.reports, routes.desk.transfers, routes.desk.providers, routes.desk.authorityEvidence(ID), routes.desk.deals,
      routes.desk.rates, routes.compliance.root, routes.compliance.records, routes.compliance.members, routes.admin.root, routes.admin.orgs,
      routes.admin.rules, routes.admin.audit, routes.admin.tools, routes.regulator, routes.index.root,
    ]
    for (const role of ALL_ROLES) {
      for (const p of paths) {
        const rule = readRuleOf(p)!
        expect(mayOpenRole(role, p), `${role} ${p}`).toBe(rule.anyOf.some((v) => hasPermission(role, v)))
      }
    }
  })

  it('names the reach the founder asked for (answer 5, F6), page by page and view by view (W6)', () => {
    const opens = (role: Role, p: string) => mayOpenRole(role, p)
    const view = (path: string, v: string) => withQuery(path, { view: v })
    // The desk keeps the whole desk and reads no compliance page.
    expect(opens('desk', routes.desk.deals)).toBe(true)
    expect(opens('desk', routes.compliance.members)).toBe(false)
    expect(opens('desk_lead', routes.compliance.records)).toBe(false)
    // Compliance reads the transfers it investigates and the people who can consent — not the
    // desk CRM: no provider list, no provider sheet, no deal.
    expect(opens('compliance', routes.desk.transfers)).toBe(true)
    expect(opens('compliance', routes.desk.root)).toBe(false)
    expect(opens('head_compliance', view(routes.desk.providers, 'people'))).toBe(true)
    expect(opens('head_compliance', view(routes.desk.providers, 'providers'))).toBe(false)
    expect(opens('compliance', routes.desk.deals)).toBe(false)
    expect(opens('compliance', routes.desk.provider('azure_foundry'))).toBe(false)
    // IT: instrument rules (Admin › Rules), Customer registers, Records › Halts; no case, no deal.
    expect(opens('ops_admin', view(routes.admin.rules, 'instruments'))).toBe(true)
    expect(opens('desk', routes.admin.rules)).toBe(false)
    expect(opens('ops_admin', view(routes.desk.reports, 'registers'))).toBe(true)
    expect(opens('ops_admin', view(routes.desk.reports, 'weekly'))).toBe(false)
    expect(opens('ops_admin', view(routes.compliance.records, 'halts'))).toBe(true)
    expect(opens('ops_admin', view(routes.compliance.records, 'screening'))).toBe(false)
    expect(opens('ops_admin', routes.desk.deals)).toBe(false)
    expect(opens('ops_admin', routes.compliance.member(ID))).toBe(false)
    // The officers: the Weekly review, the counts, the halts; fin also reconciliation.
    for (const o of ['officer_ceo', 'officer_cto', 'officer_fin'] as const) {
      expect(opens(o, view(routes.desk.reports, 'weekly')), o).toBe(true)
      expect(opens(o, view(routes.desk.reports, 'renewals')), o).toBe(false)
      expect(opens(o, routes.desk.root), o).toBe(false)
      expect(opens(o, routes.compliance.root), o).toBe(true)
      expect(opens(o, view(routes.compliance.records, 'halts')), o).toBe(true)
      expect(opens(o, view(routes.compliance.records, 'decisions')), o).toBe(false)
      expect(opens(o, routes.desk.deals), o).toBe(false)
      expect(opens(o, routes.compliance.member(ID)), o).toBe(false)
    }
    expect(opens('officer_fin', view(routes.desk.reports, 'reconciliation'))).toBe(true)
    expect(opens('officer_ceo', view(routes.desk.reports, 'reconciliation'))).toBe(false)
  })
})
