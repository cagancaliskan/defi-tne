/* LP-3 · IT finds a customer's people by searching, never by browsing (25 Sep 2026, founder
   answers 5 and Q-F2; ADR-0012) — the SQL of lib/queries/admin/{users,orgs}.ts, run on a clone.

     · `listUsers` answers the operating side only: no customer or provider seat;
     · `findPeople` matches part of a name, part of an email or the organisation's name,
       case-insensitively, with `%` and `_` as plain characters; answers at most twenty rows
       and says when more matched; and writes `admin.users.search` (the query and the count) to
       the actor's chain;
     · every email comes back as its first character and its domain; `seatOrgTypes` carries
       every seat of the person whichever row matched;
     · `orgById` masks its members' emails and says whether their two-step sign-in is on.

   SECURITY-R2 (SEC2-015, SEC2-019, SEC2-020):
     · an email is never a search key: part of one matches nobody, and a whole address that is
       someone's is refused `full_address_is_a_reveal` — the reveal is the door to an address;
     · the chain keeps a keyed hash of the query, its length and its shape, never the text;
     · `{ orgId }` narrows a search to one organisation's seats;
     · `findOrgs` is a capped, recorded search; `orgSheet` carries no member; `listOrgs` and
       `orgById` write their row before they answer;
     · the sixty-first search in an hour is refused `search_budget` and pages compliance once. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
import { pointAtClone } from '../actions/auth/ba-harness'

const db = testDatabase('admin_people')

let users: typeof import('@/lib/queries/admin/users')
let orgs: typeof import('@/lib/queries/admin/orgs')
let client: typeof import('@/lib/db/client')
let staffOrg: string
let quill: string
let ops: never
let dual: string
const DOMAIN = 'zephyrquill.example'

beforeAll(async () => {
  await pointAtClone(db)
  users = await import('@/lib/queries/admin/users')
  orgs = await import('@/lib/queries/admin/orgs')
  client = await import('@/lib/db/client')

  staffOrg = (await singletonTenant(db, 'te_staff')).id
  const opsAdmin = await makeUser(db, { name: 'Ops Searcher', email: 'ops-searcher@te-staff.example' })
  await addMember(db, staffOrg, opsAdmin, 'ops_admin')
  ops = { sessionId: 's', userId: opsAdmin, role: 'ops_admin', orgType: 'te_staff', organizationId: staffOrg, impersonatedBy: null, ip: null } as never

  quill = (await makeTenant(db, { name: 'Zephyr Quill Ltd' })).id
  for (let i = 0; i < 22; i++) {
    const u = await makeUser(db, { name: `Quill Person ${String.fromCharCode(97 + i)}`, email: `qp-${String.fromCharCode(97 + i)}@${DOMAIN}` })
    await addMember(db, quill, u, 'viewer')
  }
  // A customer seat and a provider seat (a customer seat beside a staff seat is refused by the
  // database, ADR-09).
  const provider = (await makeTenant(db, { orgType: 'provider', name: 'Xylo Provider Co' })).id
  dual = await makeUser(db, { name: 'Dual Seat Xylophone', email: `xylo@${DOMAIN}` })
  await addMember(db, quill, dual, 'owner')
  await addMember(db, provider, dual, 'provider_viewer')
  await db.migrator`UPDATE auth."user" SET two_factor_enabled = true WHERE id = ${dual}`
}, 120_000)

afterAll(async () => {
  await client?.closeDb()
})

describe('listUsers — the operating side only', () => {
  it('lists no customer or provider seat, and masks every email', async () => {
    const rows = await users.listUsers(ops)
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) expect(['te_staff', 'benchmark_admin', 'regulator_readonly'], r.name).toContain(r.orgType)
    for (const r of rows) expect(r.emailMasked, r.name).toMatch(/^.•••@/)
    expect(rows.find((r) => r.userId === (ops as { userId: string }).userId)?.emailMasked).toBe('o•••@te-staff.example')
    expect(rows.some((r) => r.userId === dual)).toBe(false)
  })
})

describe('listUsers({ staleOnly }) — the one list /admin/users draws before a search (lane F)', () => {
  it('is our seats with no prohibition or an out-of-date one, and exactly the rows the hub counts', async () => {
    const opsId = (ops as { userId: string }).userId
    const fresh = await makeUser(db, { name: 'Fresh Signer', email: 'fresh-signer@te-staff.example' })
    await addMember(db, staffOrg, fresh, 'desk')
    await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${fresh}, ${staffOrg}, ops.now())`
    const old = await makeUser(db, { name: 'Old Signer', email: 'old-signer@te-staff.example' })
    await addMember(db, staffOrg, old, 'desk')
    await db.migrator`INSERT INTO core.trading_prohibition_record (user_id, tenant_id, signed_at) VALUES (${old}, ${staffOrg}, ops.now() - interval '400 days')`

    const stale = await users.listUsers(ops, { staleOnly: true })
    const ids = new Set(stale.map((r) => r.userId))
    expect(ids.has(old)).toBe(true)
    expect(ids.has(opsId)).toBe(true) // no record at all
    expect(ids.has(fresh)).toBe(false)
    expect(ids.has(dual)).toBe(false)
    for (const r of stale) {
      expect(['te_staff', 'benchmark_admin'], r.name).toContain(r.orgType)
      expect(r.prohibitionOk, r.name).toBe(false)
      expect(r.emailMasked, r.name).toMatch(/^.•••@/)
    }
    const hubCounts = (await users.listUsers(ops)).filter((r) => r.prohibitionOk === false)
    expect(hubCounts.map((r) => r.userId).sort()).toEqual(stale.map((r) => r.userId).sort())
  })
})

describe('findPeople — searched, capped, masked and recorded', () => {
  it('by the organisation name, case-insensitively: twenty rows, more, every address masked', async () => {
    const found = await users.findPeople(ops, 'zEPHYR qUILL')
    expect(found?.rows).toHaveLength(20)
    expect(found?.more).toBe(true)
    for (const r of found!.rows) expect(r.emailMasked).toMatch(new RegExp(`^.•••@${DOMAIN.replace('.', '\\.')}$`))
    expect(JSON.stringify(found)).not.toContain(`qp-a@${DOMAIN}`)
  })

  it('by part of a name — only that person, every seat of theirs', async () => {
    const byName = await users.findPeople(ops, 'seat xylo')
    expect(new Set(byName?.rows.map((r) => r.userId))).toEqual(new Set([dual]))
    expect(byName?.rows.map((r) => r.orgType).sort()).toEqual(['customer', 'provider'])
    expect(byName?.rows.every((r) => r.seatOrgTypes.join() === 'customer,provider')).toBe(true)
    expect(byName?.rows.every((r) => r.emailMasked === `x•••@${DOMAIN}`)).toBe(true)
    expect(byName?.rows.every((r) => r.twoStepEnabled)).toBe(true)
    expect(byName?.more).toBe(false)
    expect(byName?.refused).toBeNull()
  })

  it('SEC2-019: part of an email matches nobody; a whole address is refused as a reveal, whatever its case', async () => {
    expect((await users.findPeople(ops, `xylo@${DOMAIN.slice(0, 6)}`))?.rows).toEqual([])
    expect((await users.findPeople(ops, `@${DOMAIN}`))?.rows).toEqual([])
    const whole = await users.findPeople(ops, `XYLO@${DOMAIN.toUpperCase()}`)
    expect(whole).toMatchObject({ rows: [], more: false, refused: 'full_address_is_a_reveal' })
    const [row] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'admin.users.search' ORDER BY id DESC LIMIT 1`
    expect(row.detail).toMatchObject({ outcome: 'refused', reason: 'full_address_is_a_reveal', queryShape: 'email' })
    expect(JSON.stringify(row.detail)).not.toContain('xylo')
    // An address nobody holds is not refused — it simply finds nobody.
    expect(await users.findPeople(ops, `nobody@${DOMAIN}`)).toMatchObject({ rows: [], refused: null })
  })

  it('{ orgId } narrows the search to that organisation\'s seats', async () => {
    const inQuill = await users.findPeople(ops, 'xylophone', { orgId: quill })
    expect(inQuill?.rows.map((r) => [r.userId, r.orgType])).toEqual([[dual, 'customer']])
    expect(await users.findPeople(ops, 'xylophone', { orgId: 'not-an-id' })).toBeNull()
    const [row] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'admin.users.search' ORDER BY id DESC LIMIT 1`
    expect(row.detail).toMatchObject({ orgId: quill, results: 1, more: false })
  })

  it('takes % and _ as characters, not wildcards', async () => {
    expect((await users.findPeople(ops, '%%%'))?.rows).toEqual([])
    expect((await users.findPeople(ops, '___'))?.rows).toEqual([])
  })

  it('writes admin.users.search — a keyed hash of the query, its length and shape, and the count — never the text (SEC2-020)', async () => {
    await users.findPeople(ops, '  Quill Person b  ')
    const [row] = await db.migrator<{ actor_user_id: string; detail: Record<string, unknown> }[]>`
      SELECT actor_user_id::text, detail FROM ops.audit_event
       WHERE tenant_id = ${staffOrg} AND action = 'admin.users.search'
       ORDER BY id DESC LIMIT 1`
    expect(row.actor_user_id).toBe((ops as { userId: string }).userId)
    expect(row.detail).toEqual({ queryHash: expect.stringMatching(/^[0-9a-f]{32}$/), queryLength: 14, queryShape: 'text', results: 1, more: false })
    expect(JSON.stringify(row.detail).toLowerCase()).not.toContain('quill')
    // The same search hashes the same (an auditor given a candidate can match it); another does not.
    await users.findPeople(ops, 'quill person B')
    const two = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'admin.users.search' ORDER BY id DESC LIMIT 1`
    expect(two[0].detail.queryHash).toBe(row.detail.queryHash)
  })

  it('a query too short to be a search reads nothing and records nothing', async () => {
    const before = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM ops.audit_event WHERE action = 'admin.users.search'`
    expect(await users.findPeople(ops, ' q ')).toBeNull()
    const after = await db.migrator<{ n: string }[]>`SELECT count(*)::text AS n FROM ops.audit_event WHERE action = 'admin.users.search'`
    expect(after[0].n).toBe(before[0].n)
  })
})

describe('orgById / listOrgs — account support’s facts', () => {
  it('masks every member email, says whether two-step sign-in is on, and whether the organisation is suspended', async () => {
    const org = await orgs.orgById(ops, quill)
    expect(org?.members).toHaveLength(23)
    for (const m of org!.members) expect(m.emailMasked).toMatch(/^.•••@zephyrquill\.example$/)
    expect(org?.members.find((m) => m.userId === dual)?.twoStepEnabled).toBe(true)
    expect(org?.suspended).toBe(false)
    const listed = (await orgs.listOrgs(ops)).find((o) => o.id === quill)
    expect(listed?.suspended).toBe(false)
    expect(listed).not.toHaveProperty('kybTier')
  })

  it('SEC2-015 interim: listOrgs and orgById write their required row before answering', async () => {
    const listed = await orgs.listOrgs(ops)
    const [list] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'admin.orgs.list' ORDER BY id DESC LIMIT 1`
    expect(list.detail).toEqual({ results: listed.length })
    await orgs.orgById(ops, quill)
    const [view] = await db.migrator<{ resource_type: string; resource_id: string; detail: Record<string, unknown> }[]>`
      SELECT resource_type, resource_id, detail FROM ops.audit_event WHERE action = 'admin.orgs.view' ORDER BY id DESC LIMIT 1`
    expect(view).toEqual({ resource_type: 'tenant', resource_id: quill, detail: { people: 23, members: true } })
  })
})

describe('findOrgs / orgSheet — W6\'s search-first organisations (SEC2-015)', () => {
  it('finds by part of the name or the slug, capped, and records a hash of the query before answering', async () => {
    const found = await orgs.findOrgs(ops, 'zephyr QUILL')
    expect(found?.rows.map((r) => r.id)).toEqual([quill])
    expect(found?.more).toBe(false)
    expect(found?.refused).toBeNull()
    const [row] = await db.migrator<{ detail: Record<string, unknown> }[]>`
      SELECT detail FROM ops.audit_event WHERE action = 'admin.orgs.search' ORDER BY id DESC LIMIT 1`
    expect(row.detail).toEqual({ queryHash: expect.stringMatching(/^[0-9a-f]{32}$/), queryLength: 12, queryShape: 'text', results: 1, more: false })
    expect(await orgs.findOrgs(ops, 'ab')).toBeNull()
    expect(await orgs.findOrgs(ops, '%%%')).toMatchObject({ rows: [] })
  })

  it('the sheet is the facts and a people count — no member rows — behind its own row', async () => {
    const sheet = await orgs.orgSheet(ops, quill)
    expect(sheet?.displayName).toBe('Zephyr Quill Ltd')
    expect(sheet?.memberCount.value).toBe('23')
    expect(sheet).not.toHaveProperty('members')
    const [view] = await db.migrator<{ resource_id: string; detail: Record<string, unknown> }[]>`
      SELECT resource_id, detail FROM ops.audit_event WHERE action = 'admin.orgs.view' ORDER BY id DESC LIMIT 1`
    expect(view).toEqual({ resource_id: quill, detail: { people: 23, members: false } })
    expect(await orgs.orgSheet(ops, 'not-an-id')).toBeNull()
  })
})

describe('the search budget (SEC2-019)', () => {
  it('the sixty-first search of the hour is refused, recorded, and pages compliance once', async () => {
    const operator = await makeUser(db, { name: 'Budget Operator', email: 'budget-operator@te-staff.example' })
    await addMember(db, staffOrg, operator, 'ops_admin')
    const seat = { ...(ops as object), userId: operator } as never
    await db.migrator`INSERT INTO ops.rate_limit_bucket (bucket_key, tokens, refilled_at) VALUES (${`admin.search:user:${operator}`}, 60, ops.now())`
    expect(await users.findPeople(seat, 'Quill Person')).toMatchObject({ rows: [], refused: 'search_budget' })
    expect(await orgs.findOrgs(seat, 'Zephyr')).toMatchObject({ rows: [], refused: 'search_budget' })
    const refusals = await db.migrator<{ action: string; detail: Record<string, unknown> }[]>`
      SELECT action, detail FROM ops.audit_event WHERE actor_user_id = ${operator} ORDER BY id`
    expect(refusals.map((r) => [r.action, r.detail.reason])).toEqual([['admin.users.search', 'search_budget'], ['admin.orgs.search', 'search_budget']])
    const paged = await db.migrator<{ title: string }[]>`SELECT title FROM ops.internal_alert WHERE subject_ref = ${`user:${operator}`}`
    expect(paged).toEqual([{ title: 'search_burst' }])
  })
})
