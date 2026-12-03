/* WHAT IT ADMINISTERS, NOT WHAT IT CAN SEE (25 Sep 2026, founder answers 5 and Q-F2; ADR-0012;
   LP-3). IT (ops_admin) reads people and organisations to support accounts, so:

     · `listUsers` is the operating side only — staff, index and regulator seats. A customer's
       or a provider's people are never listed by default;
     · `findPeople` is a search box, never a list: part of a name, part of an email or the
       organisation's name, at least three characters, case-insensitive, no pattern
       characters, at most twenty rows — and every search is written to the audit chain with
       the query and the count before a row is returned; when that row cannot be written the
       search returns nothing;
     · every email on both lists and on an organisation's member list is its first character
       and its domain, cut in SQL: the full address is never selected, so it cannot reach a
       prop. `locale` is not selected;
     · `listOrgs` / `orgById` select no identity tier, jurisdiction, tax residency, registered
       address or domain-proof date — compliance's facts, not account support's;
     · the belt: a seat without the verb is refused before any SQL, whatever it asked.

   SECURITY-R2 (SEC2-015, SEC2-019, SEC2-020): an email is never a search key and a whole
   address is refused as the reveal it is; the chain keeps a keyed hash of the query, never the
   text; the operator's hourly budget is taken before any person is read; `findOrgs` is capped
   and recorded, `orgSheet` carries no member, and `listOrgs` / `orgById` write their row first.

   The database module is replaced: the SQL each read sends and the parameters it binds are
   captured, and the rows are what Postgres would answer for that SQL. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { orgTypeOfRole, type Role } from '@/lib/auth/roles'

const dialect = new PgDialect()
const h = vi.hoisted(() => ({
  sql: [] as string[],
  params: [] as unknown[][],
  next: [] as unknown[][],
  audit: [] as Record<string, unknown>[],
  auditFails: false,
  order: [] as string[],
  budget: true,
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/unit: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
// lib/queries/admin/mocks.ts (SEC2-048 below) reads the caller's session when none is passed.
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => null,
  NotSignedIn: class NotSignedIn extends Error {},
  NotPermitted: class NotPermitted extends Error {},
}))
// The operator's search budget (lib/actions/admin/search.ts): the bucket answers `h.budget`.
vi.mock('@/lib/queries/auth/rate-limit', () => ({
  takeToken: async (key: string) => {
    h.order.push(`budget:${key.split(':')[0]}`)
    return { allowed: key.startsWith('admin.search_burst') ? true : h.budget, remaining: 0, retryAfterMinutes: 60 }
  },
}))

// Replaced wholesale: the real module opens the runtime pool on import. `readAsAdmin` keeps
// the real belt (`requireRead`), so a refusal here is the one production throws.
vi.mock('@/lib/queries/admin/sql', async () => {
  const { sql } = await import('drizzle-orm')
  const { requireRead } = await import('@/lib/queries/read-refused')
  return {
    raw: sql,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    countObs: (n: number) => ({ value: String(n), unit: 'count', decimals: 0 }),
    readAsAdmin: async (s: never, need: readonly never[], fn: (tx: unknown) => Promise<unknown>) => {
      requireRead(s, need)
      return fn({})
    },
    // The burst page's insert (lib/actions/admin/search.ts `pageBurstOnce`).
    asAdmin: async (_s: never, fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        execute: async (q: Parameters<PgDialect['sqlToQuery']>[0]) => {
          const { sql: text, params } = dialect.sqlToQuery(q)
          h.sql.push(text)
          h.params.push(params)
          h.order.push('page')
          return []
        },
      }),
    rows: async (_tx: unknown, q: Parameters<PgDialect['sqlToQuery']>[0]) => {
      const { sql: text, params } = dialect.sqlToQuery(q)
      h.sql.push(text)
      h.params.push(params)
      h.order.push('read')
      return h.next.shift() ?? []
    },
  }
})
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: Record<string, unknown>) => {
    h.order.push('audit')
    if (h.auditFails && input.required) throw Object.assign(new Error('audit_unavailable'), { code: 'audit_unavailable' })
    h.audit.push(input)
    return 'audit-9'
  },
}))

const { listUsers, findPeople, peopleQuery, PEOPLE_CAP } = await import('@/lib/queries/admin/users')
const { listOrgs, orgById, findOrgs, orgSheet, ORGS_CAP } = await import('@/lib/queries/admin/orgs')
const { searchAuditFacts } = await import('@/lib/actions/admin/search')
const { maskAddress } = await import('@/lib/queries/admin/mocks')
const { ReadRefused } = await import('@/lib/queries/read-refused')

function seat(role: Role) {
  return {
    sessionId: 's', userId: 'u-ops', name: 'n', email: 'e@example.com', status: 'active', locale: 'en',
    organizationId: 'o-staff', organizationName: 'O', role, orgType: orgTypeOfRole(role),
    kybTier: 'T0', memberships: [], impersonatedBy: null, ip: '203.0.113.9',
  } as never
}
const ops = seat('ops_admin')
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
const KYB_FACTS = /kyb_tier|jurisdiction|tax_residency|registered_address|domain_dns_proof_at/
/** 0110 (debt #60): the mask is the database's — `auth.v_user_masked.email_masked` — and app_staff
 *  holds no SELECT on the whole address, so a query reads the view's column, never `u.email`. */
const MASK = 'u.email_masked'

/** The outer select list of a people query: everything before its `from auth.v_user_masked u `. */
const selected = (text: string) => flat(text).slice(0, flat(text).indexOf(' from auth.v_user_masked u '))

/** Every place a query names a person's whole email (`email_masked` is not one). */
const bareEmails = (text: string) => flat(text).match(/\bu2?\.email\b|\blower\(email\)/g) ?? []

function dbRow(i: number, over: Record<string, unknown> = {}) {
  return {
    user_id: `u-${i}`, name: `Person ${i}`, email_masked: 'p•••@northwind.example', status: 'active',
    org_type: 'customer', role: 'viewer', org_name: 'Northwind Systems Inc', signed_at: null,
    within_max_age: null, two_factor_enabled: false, seat_org_types: 'customer', ...over,
  }
}

beforeEach(() => {
  h.sql = []
  h.params = []
  h.next = []
  h.audit = []
  h.auditFails = false
  h.order = []
  h.budget = true
})

describe('listUsers — the operating side only, emails masked, no locale', () => {
  it('filters to te_staff, benchmark_admin and regulator_readonly seats, with no cap', async () => {
    await listUsers(ops)
    expect(h.sql).toHaveLength(1)
    const text = flat(h.sql[0])
    expect(text).toMatch(/where t\.org_type::text in \(\$\d+, \$\d+, \$\d+\)/)
    expect(h.params[0]).toEqual(expect.arrayContaining(['te_staff', 'benchmark_admin', 'regulator_readonly']))
    expect(h.params[0]).not.toContain('customer')
    expect(h.params[0]).not.toContain('provider')
    expect(text).not.toMatch(/\blimit\b/)
  })

  it('selects the email masked and nowhere whole, and no locale', async () => {
    await listUsers(ops)
    expect(flat(h.sql[0])).toContain(MASK)
    expect(flat(h.sql[0])).toContain('from auth.v_user_masked u ')
    expect(bareEmails(h.sql[0])).toEqual([])
    expect(h.sql[0]).not.toMatch(/locale/)
  })

  it('carries every seat of the person, and the masked address as the database cut it', async () => {
    h.next = [[dbRow(1, { org_type: 'te_staff', role: 'desk', seat_org_types: 'customer,te_staff', email_masked: 's•••@te-staff.example' })]]
    const [row] = await listUsers(ops)
    expect(row.seatOrgTypes).toEqual(['customer', 'te_staff'])
    expect(row.emailMasked).toMatch(/^.•••@/)
    expect(row).not.toHaveProperty('email')
    expect(row).not.toHaveProperty('locale')
  })
})

describe('listUsers({ staleOnly }) — the one list /admin/users draws before a search (lane F)', () => {
  it('is the staff and index seats whose prohibition is missing or out of date — never a regulator, customer or provider', async () => {
    await listUsers(ops, { staleOnly: true })
    expect(h.sql).toHaveLength(1)
    const text = flat(h.sql[0])
    expect(text).toMatch(/where t\.org_type::text in \(\$\d+, \$\d+\) and \(p\.signed_at is null or p\.signed_at < ops\.now\(\) - /)
    expect(h.params[0]).toEqual(expect.arrayContaining(['te_staff', 'benchmark_admin']))
    for (const other of ['regulator_readonly', 'customer', 'provider']) expect(h.params[0]).not.toContain(other)
    expect(text).not.toMatch(/\blimit\b/)
    expect(bareEmails(h.sql[0])).toEqual([])
    expect(h.audit).toEqual([])
  })

  it('without the option, the whole operating side as before (the hub counts from it)', async () => {
    await listUsers(ops, {})
    expect(h.params[0]).toEqual(expect.arrayContaining(['te_staff', 'benchmark_admin', 'regulator_readonly']))
    expect(flat(h.sql[0])).not.toMatch(/p\.signed_at is null or/)
  })

  it('refuses a seat without admin.users before any SQL', async () => {
    await expect(listUsers(seat('desk'), { staleOnly: true })).rejects.toBeInstanceOf(ReadRefused)
    expect(h.sql).toEqual([])
  })
})

describe('findPeople — a search box, never a list', () => {
  it('a query shorter than three characters, or longer than a hundred, reads nothing and records nothing', async () => {
    for (const q of ['', '  ', 'ab', '  ab  ', 'x'.repeat(101), undefined, 42, ['abc']]) {
      expect(await findPeople(ops, q), JSON.stringify(q)).toBeNull()
    }
    expect(h.sql).toEqual([])
    expect(h.audit).toEqual([])
    expect(peopleQuery('  Dana  ')).toBe('Dana')
  })

  it('matches part of a name or the organisation name — never part of an email — case-insensitively, with no pattern characters', async () => {
    await findPeople(ops, '  NorthWind%_  ')
    const text = flat(h.sql[0])
    for (const col of ['u2.name', 'o3.name']) expect(text).toMatch(new RegExp(`strpos\\(lower\\(${col.replace('.', '\\.')}\\), lower\\(\\$\\d+::text\\)\\) > 0`))
    expect(text).not.toMatch(/strpos\(lower\(u2\.email\)/)
    expect(text).not.toMatch(/\blike\b|\bilike\b|~\*/)
    // Bound as typed (trimmed): `%` and `_` are characters to find, not wildcards.
    expect(h.params[0].filter((p) => p === 'NorthWind%_')).toHaveLength(2)
  })

  it('SEC2-019: a query with an @ first asks whether it is someone\'s whole address — and refuses it as a reveal when it is', async () => {
    h.next = [[{ hit: true }]]
    const found = await findPeople(ops, ' Dana.Kaya@northwind.example ')
    // 0110: the id door — an answer about the address, never the address.
    expect(flat(h.sql[0])).toMatch(/select auth\.user_id_by_email\(\$1::text\) is not null as hit/)
    expect(h.sql).toHaveLength(1)
    expect(found).toEqual({ query: 'Dana.Kaya@northwind.example', rows: [], more: false, refused: 'full_address_is_a_reveal' })
    expect(h.audit).toEqual([expect.objectContaining({ action: 'admin.users.search', required: true, meta: expect.objectContaining({ outcome: 'refused', reason: 'full_address_is_a_reveal', queryShape: 'email' }) })])
  })

  it('SEC2-019: an @ that is nobody\'s address runs as an ordinary search', async () => {
    h.next = [[{ hit: false }], [dbRow(1)]]
    const found = await findPeople(ops, 'dana@')
    expect(h.sql).toHaveLength(2)
    expect(found?.refused).toBeNull()
  })

  it('SEC2-019: a spent budget refuses before any person is read, and pages compliance once', async () => {
    h.budget = false
    const found = await findPeople(ops, 'Dana')
    expect(found).toEqual({ query: 'Dana', rows: [], more: false, refused: 'search_budget' })
    expect(h.order).toEqual(['budget:admin.search', 'budget:admin.search_burst', 'page', 'audit'])
    expect(flat(h.sql[0])).toMatch(/insert into ops\.internal_alert \(severity, title, body, subject_ref\) values/)
    expect(h.params[0]).toEqual(expect.arrayContaining(['search_burst', 'user:u-ops']))
    expect(h.audit).toEqual([expect.objectContaining({ action: 'admin.users.search', meta: expect.objectContaining({ outcome: 'refused', reason: 'search_budget' }) })])
  })

  it('{ orgId } narrows to that organisation\'s seats; an id that is not one reads nothing', async () => {
    const org = '0f1e2d3c-4b5a-4968-8776-655443322110'
    await findPeople(ops, 'Dana', { orgId: org })
    expect(flat(h.sql[0])).toMatch(/where m\.organization_id = \$\d+::uuid and strpos\(lower\(u\.name\), lower\(\$\d+::text\)\) > 0/)
    expect(h.params[0]).toContain(org)
    expect(h.audit[0].meta).toMatchObject({ orgId: org })
    h.sql = []
    expect(await findPeople(ops, 'Dana', { orgId: 'nope' })).toBeNull()
    expect(h.sql).toEqual([])
  })

  it('asks for one row more than it shows, and says when more matched', async () => {
    h.next = [Array.from({ length: PEOPLE_CAP + 1 }, (_, i) => dbRow(i))]
    const found = await findPeople(ops, 'Northwind')
    expect(flat(h.sql[0])).toMatch(/limit \$\d+$/)
    expect(h.params[0].at(-1)).toBe(PEOPLE_CAP + 1)
    expect(PEOPLE_CAP).toBe(20)
    expect(found?.rows).toHaveLength(PEOPLE_CAP)
    expect(found?.more).toBe(true)
  })

  it('masks every email and selects none whole', async () => {
    h.next = [[dbRow(1)]]
    const found = await findPeople(ops, 'dana')
    expect(selected(h.sql[0])).toContain(MASK)
    expect(bareEmails(h.sql[0])).toEqual([])
    expect(found?.rows.every((r) => /^.•••@/.test(r.emailMasked))).toBe(true)
    expect(found?.rows[0]).not.toHaveProperty('email')
  })

  it('records every search — the actor, a keyed hash of the query and the count — after the read and before any row is returned (SEC2-020)', async () => {
    h.next = [[dbRow(1), dbRow(2)]]
    const found = await findPeople(ops, ' Dana ')
    expect(h.order).toEqual(['budget:admin.search', 'read', 'audit'])
    expect(h.audit).toEqual([
      expect.objectContaining({
        action: 'admin.users.search',
        actorUserId: 'u-ops',
        tenantId: 'o-staff',
        required: true,
        meta: { ...searchAuditFacts('Dana'), results: 2, more: false },
      }),
    ])
    expect(JSON.stringify(h.audit)).not.toContain('Dana')
    expect(found).toMatchObject({ query: 'Dana', more: false, refused: null })
  })

  it('returns nothing when the search cannot be recorded', async () => {
    h.next = [[dbRow(1)]]
    h.auditFails = true
    await expect(findPeople(ops, 'Dana')).rejects.toMatchObject({ code: 'audit_unavailable' })
  })

  it('a query too short reads nothing, records nothing and takes no budget', async () => {
    expect(await findPeople(ops, 'ab')).toBeNull()
    expect(h.order).toEqual([])
  })

  it('refuses a seat without admin.users before any SQL — a short query included', async () => {
    for (const role of ['desk', 'compliance', 'officer_ceo'] as const) {
      await expect(findPeople(seat(role), 'Dana')).rejects.toBeInstanceOf(ReadRefused)
      await expect(findPeople(seat(role), 'ab')).rejects.toBeInstanceOf(ReadRefused)
      await expect(listUsers(seat(role))).rejects.toBeInstanceOf(ReadRefused)
    }
    expect(h.sql).toEqual([])
    expect(h.audit).toEqual([])
  })
})

describe('listOrgs / orgById — account support’s facts, not compliance’s', () => {
  const KYB = /kyb_tier|jurisdiction|tax_residency|registered_address|domain_dns_proof_at/

  it('the list selects no KYB fact, and says whether each organisation is suspended', async () => {
    h.next = [[{ id: 'o1', slug: 'nw', display_name: 'Northwind', org_type: 'customer', member_count: '5', suspended: true, created_at: null }]]
    const [row] = await listOrgs(ops)
    expect(h.sql[0]).not.toMatch(KYB)
    // SEC2-015 interim: the whole list is on the record, required, before it is returned.
    expect(h.order).toEqual(['read', 'audit'])
    expect(h.audit).toEqual([expect.objectContaining({ action: 'admin.orgs.list', required: true, meta: { results: 1 } })])
    expect(flat(h.sql[0])).toContain('(t.admin_suspended_at is not null) as suspended')
    expect(row.suspended).toBe(true)
    for (const k of ['kybTier', 'jurisdiction', 'taxResidency']) expect(row, k).not.toHaveProperty(k)
  })

  it('the detail selects no KYB fact or address, masks every member email and says whether two-step is on', async () => {
    const id = '0f1e2d3c-4b5a-4968-8776-655443322110'
    h.next = [
      [{ id, slug: 'nw', display_name: 'Northwind', org_type: 'customer', created_at: null, suspended: false }],
      [{ user_id: 'u1', name: 'Dana Whitfield', email_masked: 'n•••@northwind.example', role: 'owner', status: 'active', two_factor_enabled: true }],
    ]
    const org = await orgById(ops, id)
    for (const text of h.sql) expect(text).not.toMatch(KYB)
    expect(flat(h.sql[1])).toContain(MASK)
    expect(flat(h.sql[1])).toContain('join auth.v_user_masked u on u.id = m.user_id')
    expect(bareEmails(h.sql[1])).toEqual([])
    for (const k of ['registeredAddress', 'taxResidency', 'kybTier', 'jurisdiction', 'domainDnsProofAt']) expect(org, k).not.toHaveProperty(k)
    expect(org?.members).toEqual([{ userId: 'u1', name: 'Dana Whitfield', emailMasked: 'n•••@northwind.example', role: 'owner', status: 'active', twoStepEnabled: true }])
    expect(org?.members.every((m) => /^.•••@/.test(m.emailMasked))).toBe(true)
    // SEC2-015 interim: the organisation and its members are on the record before they are returned.
    expect(h.order).toEqual(['read', 'read', 'audit'])
    expect(h.audit).toEqual([expect.objectContaining({ action: 'admin.orgs.view', resource: `tenant:${id}`, required: true, meta: { people: 1, members: true } })])
  })

  it('SEC2-015 interim: a read the chain cannot record is not answered', async () => {
    h.next = [[{ id: 'o1', slug: 'nw', display_name: 'Northwind', org_type: 'customer', member_count: '5', suspended: false, created_at: null }]]
    h.auditFails = true
    await expect(listOrgs(ops)).rejects.toMatchObject({ code: 'audit_unavailable' })
  })

  it('an id that is not a uuid is no organisation, read nowhere; a seat without admin.orgs is refused first', async () => {
    expect(await orgById(ops, 'not-a-uuid')).toBeNull()
    expect(h.sql).toEqual([])
    await expect(orgById(seat('desk'), 'not-a-uuid')).rejects.toBeInstanceOf(ReadRefused)
    await expect(listOrgs(seat('officer_fin'))).rejects.toBeInstanceOf(ReadRefused)
    expect(h.sql).toEqual([])
  })
})

describe('findOrgs / orgSheet — search first, and no member rows (SEC2-015)', () => {
  const orgRow = (i: number) => ({ id: `o${i}`, slug: `s${i}`, display_name: `Org ${i}`, org_type: 'customer', member_count: '2', suspended: false, created_at: null })

  it('three to a hundred characters, or nothing read, recorded or budgeted', async () => {
    for (const q of ['', 'ab', 'x'.repeat(101), undefined, 7]) expect(await findOrgs(ops, q), JSON.stringify(q)).toBeNull()
    expect(h.order).toEqual([])
  })

  it('part of the name or the slug, no pattern characters, twenty-one read and twenty shown, KYB facts unselected', async () => {
    h.next = [Array.from({ length: ORGS_CAP + 1 }, (_, i) => orgRow(i))]
    const found = await findOrgs(ops, ' North% ')
    const text = flat(h.sql[0])
    expect(text).toMatch(/strpos\(lower\(t\.display_name\), lower\(\$\d+::text\)\) > 0 or strpos\(lower\(t\.slug\), lower\(\$\d+::text\)\) > 0/)
    expect(text).not.toMatch(/\blike\b/)
    expect(text).not.toMatch(KYB_FACTS)
    expect(h.params[0].at(-1)).toBe(ORGS_CAP + 1)
    expect(ORGS_CAP).toBe(20)
    expect(found?.rows).toHaveLength(20)
    expect(found?.more).toBe(true)
    expect(h.order).toEqual(['budget:admin.search', 'read', 'audit'])
    expect(h.audit).toEqual([expect.objectContaining({ action: 'admin.orgs.search', required: true, meta: { ...searchAuditFacts('North%'), results: 20, more: true } })])
  })

  it('a spent budget refuses before any organisation is read', async () => {
    h.budget = false
    expect(await findOrgs(ops, 'North')).toEqual({ query: 'North', rows: [], more: false, refused: 'search_budget' })
    expect(h.order).not.toContain('read')
  })

  it('the sheet is one organisation\'s facts and a people count — no member rows — behind a required view row', async () => {
    const id = '0f1e2d3c-4b5a-4968-8776-655443322110'
    h.next = [[{ ...orgRow(1), id, member_count: '7' }]]
    const sheet = await orgSheet(ops, id)
    expect(h.sql).toHaveLength(1)
    expect(h.sql[0]).not.toMatch(/auth\."user"/)
    expect(h.sql[0]).not.toMatch(/email/)
    expect(h.sql[0]).not.toMatch(KYB_FACTS)
    expect(sheet).not.toHaveProperty('members')
    expect(sheet?.memberCount.value).toBe('7')
    expect(h.order).toEqual(['read', 'audit'])
    expect(h.audit).toEqual([expect.objectContaining({ action: 'admin.orgs.view', resource: `tenant:${id}`, required: true, meta: { people: 7, members: false } })])
  })

  it('an id that is not one reads nothing; a seat without admin.orgs is refused first', async () => {
    expect(await orgSheet(ops, 'nope')).toBeNull()
    expect(h.sql).toEqual([])
    await expect(orgSheet(seat('desk'), 'nope')).rejects.toBeInstanceOf(ReadRefused)
    await expect(findOrgs(seat('compliance'), 'North')).rejects.toBeInstanceOf(ReadRefused)
    expect(h.order).toEqual([])
  })
})

describe('SEC2-048 · the mock outbox masks its addressees like every admin list', () => {
  it('first character and domain, as the SQL cut on /admin/users and /admin/orgs', () => {
    expect(maskAddress('northwind-owner@northwind.example')).toBe('n•••@northwind.example')
    expect(maskAddress('d@x.example')).toBe('d•••@x.example')
    expect(maskAddress('ops.internal_alert')).toBe('o•••')
    expect(maskAddress('')).toBe('')
    expect(maskAddress('@nolocal.example')).toBe('•••@nolocal.example')
  })

  it('mockPanel masks to_address on the way out and leaves compliance\'s pager titles out', async () => {
    const { code } = await import('../../../helpers/perimeter')
    const src = code('lib/queries/admin/mocks.ts')
    expect(src).toMatch(/toAddress: maskAddress\(r\.to_address\)/)
    expect(src).toMatch(/where title not in \$\{sql\(\[\.\.\.COMPLIANCE_ALERT_TITLES\]\)\}/)
  })
})
