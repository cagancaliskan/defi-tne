import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ORG_TYPE } from '@/domain/enums'
import { ALL_ROLES, DEFAULT_INVITE_ROLE, EXCLUSIVE_ORG_TYPES, FOUR_EYES_PERMISSIONS, PERMISSIONS, PERMS, ROLES_BY_ORG_TYPE, isFourEyes, orgTypeOfRole, type Permission, type Role } from '@/lib/auth/roles'
import * as roles from '@/lib/auth/roles'

describe('lib/auth/roles', () => {
  it('every org type has a role list and every role maps back to exactly one org type', () => {
    for (const t of ORG_TYPE) expect(ROLES_BY_ORG_TYPE[t].length).toBeGreaterThan(0)
    const seen = new Map<string, string>()
    for (const [t, roles] of Object.entries(ROLES_BY_ORG_TYPE)) for (const r of roles) {
      expect(seen.has(r), `role ${r} appears in two org types`).toBe(false)
      seen.set(r, t)
      expect(orgTypeOfRole(r as never)).toBe(t)
    }
    expect(ALL_ROLES).toHaveLength(seen.size)
  })
  it('every role has a permission list of valid verbs', () => {
    for (const r of ALL_ROLES) {
      expect(PERMS[r], `PERMS missing ${r}`).toBeDefined()
      for (const p of PERMS[r]) expect(PERMISSIONS, `${r}: ${p}`).toContain(p)
    }
  })
  it('the regulator can only read; the index roles never touch desk verbs; staff never publish points', () => {
    expect(PERMS.reader).toEqual(['regulator.read'])
    for (const r of ROLES_BY_ORG_TYPE.benchmark_admin) for (const p of PERMS[r]) expect(p.startsWith('desk.') || p.startsWith('compliance.') || p.startsWith('halt.')).toBe(false)
    for (const r of ROLES_BY_ORG_TYPE.te_staff) expect(PERMS[r]).not.toContain('index.point.publish')
  })
  it('four-eyes verbs map to a four_eyes_kind', () => {
    expect(EXCLUSIVE_ORG_TYPES).toEqual(['te_staff', 'benchmark_admin'])
    for (const [p, kind] of Object.entries(FOUR_EYES_PERMISSIONS)) {
      expect(PERMISSIONS).toContain(p)
      expect(isFourEyes(p as never)).toBe(true)
      expect(kind).toMatch(/^[a-z_0-9]+$/)
    }
    expect(isFourEyes('register.read')).toBe(false)
  })
  /* T16 (Wave 0, 24 Sep 2026). The invite select opened on the first entry of
     ROLES_BY_ORG_TYPE — `owner` — so an invitation sent without a second look offered every
     write verb the organisation has. The default is now the role that can do the least, and
     "the least" is held against PERMS rather than restated: every other role of the same
     org type holds at least every verb the default holds, so no role is weaker. */
  it('the invite default is the role of its org type that holds the fewest permissions', () => {
    const entries = Object.entries(DEFAULT_INVITE_ROLE) as [keyof typeof DEFAULT_INVITE_ROLE, Role][]
    expect(entries.map(([t]) => t).sort()).toEqual(['customer', 'provider'])
    for (const [orgType, role] of entries) {
      const roles = ROLES_BY_ORG_TYPE[orgType] as readonly Role[]
      expect(roles, `${role} is a ${orgType} role`).toContain(role)
      expect(orgTypeOfRole(role)).toBe(orgType)
      for (const other of roles) {
        expect(PERMS[role].length, `${role} holds no more verbs than ${other}`).toBeLessThanOrEqual(PERMS[other].length)
        for (const p of PERMS[role]) expect(PERMS[other], `${other} holds ${role}'s ${p}`).toContain(p)
      }
    }
    // Never the first entry of the list, which is the owner-equivalent.
    expect(DEFAULT_INVITE_ROLE.customer).not.toBe(ROLES_BY_ORG_TYPE.customer[0])
    expect(DEFAULT_INVITE_ROLE.provider).not.toBe(ROLES_BY_ORG_TYPE.provider[0])
    for (const role of Object.values(DEFAULT_INVITE_ROLE)) {
      expect(PERMS[role].some((p) => p.startsWith('settings.')), `${role} changes no settings`).toBe(false)
    }
  })

  /* STAFF LEAST PRIVILEGE (25 Sep 2026, founder answer 5; ADR-0012). Reads are verbs named for
     the job; the bundle that gave every staff role every read is gone, and so are the verbs that
     were held and never checked. */
  it('no staff role holds register.read, and the retired verbs are gone from the catalogue', () => {
    for (const r of ROLES_BY_ORG_TYPE.te_staff) expect(PERMS[r], r).not.toContain('register.read')
    for (const gone of ['compliance.read', 'compliance.concentration.read', 'desk.waitlist.approve', 'desk.fee_schedule.write', 'admin.demo_switch']) {
      expect(PERMISSIONS as readonly string[], gone).not.toContain(gone)
    }
    expect('STAFF_READ' in roles).toBe(false)
  })

  it('each staff role holds exactly the reads its job needs', () => {
    const readsOf = (r: Role) => PERMS[r].filter((p) => /\.(read|read_all)$/.test(p)).sort()
    expect(readsOf('desk')).toEqual(['desk.read', 'desk.reconciliation.read'])
    expect(readsOf('desk_lead')).toEqual(['desk.read', 'desk.reconciliation.read'])
    expect(readsOf('compliance')).toEqual(['compliance.case.read', 'desk.pipeline.read', 'desk.transfer.read'])
    expect(readsOf('head_compliance')).toEqual(['compliance.case.read', 'desk.pipeline.read', 'desk.transfer.read'])
    expect(readsOf('ops_admin')).toEqual(['admin.audit.read', 'compliance.halts.read', 'desk.instruments.read', 'desk.ops.read'])
    expect(readsOf('officer_ceo')).toEqual(['compliance.halts.read', 'compliance.overview.read', 'desk.sheet.read'])
    expect(readsOf('officer_cto')).toEqual(['compliance.halts.read', 'compliance.overview.read', 'desk.sheet.read'])
    expect(readsOf('officer_fin')).toEqual(['compliance.halts.read', 'compliance.overview.read', 'desk.reconciliation.read', 'desk.sheet.read'])
    // The whole conflict register: the administrator and both oversight roles; the analyst its own rows.
    for (const r of ['index_admin', 'oversight_member', 'oversight_independent'] as Role[]) expect(PERMS[r], r).toContain('index.coi.read_all')
    expect(PERMS.index_analyst).not.toContain('index.coi.read_all')
  })

  it('the bootstrap verbs (Round 3 · Stage 6): a new series is the index administrator\'s alone; organisations and rules the ops admin\'s', () => {
    expect(ALL_ROLES.filter((r) => PERMS[r].includes('index.series.create'))).toEqual(['index_admin'])
    expect(ALL_ROLES.filter((r) => PERMS[r].includes('admin.orgs'))).toEqual(['ops_admin'])
    expect(ALL_ROLES.filter((r) => PERMS[r].includes('admin.instruments'))).toEqual(['ops_admin'])
  })

  it('the consent-authority confirmation is its own verb, held by the three confirmers and never the desk', () => {
    const holders = ALL_ROLES.filter((r) => PERMS[r].includes('desk.authority.confirm')).sort()
    expect(holders).toEqual(['compliance', 'desk_lead', 'head_compliance'])
  })
})

/* THE TRADER (Round 3 · Stage 3, 9 Oct 2026). One seat that sells and buys for the company: the
   union of the seller's (`signing_officer`) and the buyer's (`buyer_officer`) verbs — derived in
   lib/auth/roles.ts, so nothing is listed twice and nothing extra rides along. */
describe('the trader', () => {
  it('is a customer role whose verbs are exactly the seller’s and the buyer’s, together', () => {
    expect(ROLES_BY_ORG_TYPE.customer as readonly string[]).toContain('trader')
    expect(orgTypeOfRole('trader')).toBe('customer')
    const union = [...new Set([...PERMS.signing_officer, ...PERMS.buyer_officer])].sort()
    expect([...PERMS.trader].sort()).toEqual(union)
    expect(new Set(PERMS.trader).size, 'no verb twice').toBe(PERMS.trader.length)
  })

  it('needs two-step sign-in, like the two seats it unites', () => {
    for (const r of ['signing_officer', 'buyer_officer', 'trader'] as const) expect(roles.TWO_STEP_REQUIRED_ROLES, r).toContain(r)
  })

  it('holds no settings, people or money verb the seller or the buyer does not', () => {
    for (const p of PERMS.trader) expect(PERMS.signing_officer.includes(p) || PERMS.buyer_officer.includes(p), p).toBe(true)
    expect(PERMS.trader).not.toContain('settings.members.write')
    expect(PERMS.trader).not.toContain('settings.authority.grant')
  })
})

/* The department triggers name the seats that may write, in SQL (0107 core.assert_department /
   core.assert_member_department; 0208 register.assert_commitment_department) — the database
   cannot read PERMS. These hold each list to the verb the app checks, so a role that gains or
   loses the verb fails here until the migration follows. */
describe('the department triggers name the holders of the verb the app checks', () => {
  const sqlOf = (file: string) => readFileSync(join(process.cwd(), 'db', 'migrations', file), 'utf8')
  /** Every `m.role IN (…)` list inside one function's body. */
  const roleListsIn = (sql: string, fn: string): string[][] => {
    const body = sql.slice(sql.indexOf(`CREATE OR REPLACE FUNCTION ${fn}(`))
    const end = body.indexOf('$fn$;')
    return [...body.slice(0, end).matchAll(/m\.role IN \(([^)]*)\)/g)].map((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort())
  }
  const holders = (p: Permission) => (ROLES_BY_ORG_TYPE.customer as readonly Role[]).filter((r) => PERMS[r].includes(p)).sort()

  it('departments and a person’s department: settings.members.write (owner, admin)', () => {
    const sql = sqlOf('0107_trader_departments.sql')
    for (const fn of ['core.assert_department', 'core.assert_member_department']) {
      const lists = roleListsIn(sql, fn)
      expect(lists.length, fn).toBeGreaterThan(0)
      for (const l of lists) expect(l, fn).toEqual(holders('settings.members.write'))
    }
  })

  it('a commitment’s department: register.commitment.write (owner, admin, finops)', () => {
    const lists = roleListsIn(sqlOf('0208_commitment_department.sql'), 'register.assert_commitment_department')
    expect(lists.length).toBeGreaterThan(0)
    for (const l of lists) expect(l).toEqual(holders('register.commitment.write'))
  })

  it('the officer rule and the authority review name the three acting seats (0107 §2, §3, §4)', () => {
    const sql = sqlOf('0107_trader_departments.sql')
    expect(sql).toContain("officers constant text[] := ARRAY['signing_officer', 'buyer_officer', 'trader']")
    expect(sql).toContain("NEW.role IN ('signing_officer', 'buyer_officer', 'trader')")
    expect(sql).toContain("m.role IN ('signing_officer', 'trader')")
    expect(sql).toContain("m.role IN ('buyer_officer', 'trader')")
  })
})
