/* The terms check in the database (0204_assisted_verification.sql; W2-L6; DECISIONS-SPEC D8, J10,
   §2.6). Proven against a real clone of the migrated template, through the door the application
   uses (`db.as(role, { tenantId, userId, roleSlug })` = lib/db/withSession.ts):

     ASK      the customer asks for its own unverified, evidenced commitment at its current
              version, as itself — once while open; withdraws its own open request;
     (b″)     outside the customer's own tenant session a commitment is verified only by a
              compliance seat, as app_compliance, on an open request at that version: a desk
              session, a compliance role carrying a desk person, a request at an older version,
              no request at all — all refused; the author is still refused (b′);
     DECIDE   compliance confirms (the commitment first, then the request, then the ONE reference,
              `contributor_tenant_id` the customer) or returns with a reason; a tenant never
              writes `verified`; `record_observed_bilateral_assisted` refuses any other caller;
     EDIT     a term that moves supersedes the open request; a colleague's own verification does
              too;
     READ     the desk (app_staff) reads no request row; compliance reads them all; the customer
              its own — and `termsCheckView` (lib/queries/register/terms-check.ts) answers the
              states the pages draw.
   0205 (SECURITY-R2, SEC2-L3):
     SEC2-024 app_staff writes no commitment; a term never moves outside the organisation's own
              session (P2–P4, with the old grant restored to prove the trigger), nor in the
              statement that verifies (P8) — the author is still `verifier_must_differ` (P8c);
     SEC2-027 a commitment whose creation names nobody is verified by the terms check only;
     SEC2-006 (b‴) a signer given after the organisation's last clear verifies only once compliance
              has cleared the authority review;
     SEC2-022 a request returned for its party or another reason is not asked again unchanged;
     SEC2-023 asking needs T1; the request snapshots the party; a rename supersedes the open request;
     SEC2-007 the instrument follows the provider: the CHECK (validated), the SQL mapping equals the
              TypeScript one, and the reference is filed under the provider's instrument. */
import { beforeAll, describe, expect, it } from 'vitest'

import { PROVIDER_KIND } from '@/domain/enums'
import { INSTRUMENT_FOR_PROVIDER } from '@/lib/actions/market-seller/rules'
import { testDatabase, type Sql } from '../helpers/db'
import { addMember, makeDocument, makeTenant, makeUser, singletonTenant, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'assisted_verification'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = { view: typeof import('@/lib/queries/register/terms-check') }
let m: Mod

/** The message a statement fails with (its head, before the colon) or its SQLSTATE; null when it commits. */
async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return `${err.code ?? '?'} ${(err.message ?? '').split(':')[0]}`
  }
}

let customer: TenantRow
let other: TenantRow
let staffOrg: TenantRow
let owner: string // enters the terms
let colleague: string // an owner of the customer who authored nothing
let officer: string // compliance
let head: string // head_compliance
let desk: string // desk

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = { view: await import('@/lib/queries/register/terms-check') }

  customer = await makeTenant(db, { kybTier: 'T2', name: 'Demir Yazılım' })
  other = await makeTenant(db, { kybTier: 'T2', name: 'Other Co' })
  staffOrg = await singletonTenant(db, 'te_staff')
  owner = await makeUser(db, { name: 'Ayşe Demir' })
  colleague = await makeUser(db, { name: 'Can Öz' })
  officer = await makeUser(db, { name: 'Compliance Officer' })
  head = await makeUser(db, { name: 'Head of Compliance' })
  desk = await makeUser(db, { name: 'Desk Person' })
  await addMember(db, customer.id, owner, 'owner')
  // The colleague who verifies in the customer's own session holds `sign` (0205 b‴: a confirmed
  // signer — a T2 organisation with no check on file counts as cleared, 0106).
  await addMember(db, customer.id, colleague, 'signing_officer')
  await addMember(db, staffOrg.id, officer, 'compliance')
  await addMember(db, staffOrg.id, head, 'head_compliance')
  await addMember(db, staffOrg.id, desk, 'desk')
})

/** An unverified commitment of `tenant`, with (or without) an Order Form, written by `author`
 *  (its revision-0 marker), at version 1. */
async function commitment(tenant: string, o: { evidenced?: boolean; author?: string; rate?: string } = {}): Promise<string> {
  const doc = o.evidenced === false ? null : await makeDocument(db, tenant, 'order_form')
  const [row] = await db.migrator<{ id: string }[]>`
    INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, source_document_id,
                                     committed_rate, committed_rate_unit, committed_rate_currency, instrument, region)
    VALUES (${tenant}, 'anthropic'::register.provider_kind, 'spend_minimum', 'Anthropic minimum 2026–27', 250000, 'USD',
            '2026-01-01', '2027-12-31', ${doc}, ${o.rate ?? '12.5000000000'}, 'per_mtok', 'USD', 'anthropic_pt'::market.instrument_kind, 'global')
    RETURNING id::text AS id`
  // The creation marker names the author (the migrator's own insert leaves it unnamed).
  await db.migrator`UPDATE register.commitment_revision SET changed_by = ${o.author ?? owner} WHERE commitment_id = ${row.id} AND version = 0`
  return row.id
}

const asTenant = <T>(userId: string, fn: (tx: Sql) => Promise<T>, tenantId = customer.id) => db.as('app_tenant', { tenantId, userId, roleSlug: 'owner' }, fn)
const asCompliance = <T>(userId: string, fn: (tx: Sql) => Promise<T>, roleSlug = 'compliance') => db.as('app_compliance', { userId, roleSlug }, fn)

async function ask(c: string, by = owner, version = 1): Promise<string> {
  const [r] = await asTenant(by, (tx) => tx<{ id: string }[]>`
    INSERT INTO register.verification_request (tenant_id, commitment_id, commitment_version, requested_by)
    VALUES (${customer.id}, ${c}, ${version}, ${by}) RETURNING id::text AS id`)
  return r.id
}

const request = async (id: string) =>
  (await db.migrator<{ state: string; decided_by: string | null; decided_at: Date | null; return_reason: string | null; requested_at: Date }[]>`
    SELECT state, decided_by::text AS decided_by, decided_at, return_reason, requested_at FROM register.verification_request WHERE id = ${id}`)[0]
const quality = async (c: string) => (await db.migrator<{ q: string; by: string | null; v: number }[]>`SELECT data_quality::text AS q, verified_by::text AS by, version AS v FROM register.commitment WHERE id = ${c}`)[0]

/** The whole compliance confirm, as lib/actions/compliance/terms-check.ts runs it. */
async function confirm(c: string, r: string, by = officer, roleSlug = 'compliance'): Promise<string | null> {
  return asCompliance(
    by,
    async (tx) => {
      await tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${by}, verified_at = ops.now() WHERE id = ${c}`
      await tx`UPDATE register.verification_request SET state = 'verified', decided_by = ${by}, decided_at = ops.now() WHERE id = ${r}`
      const [ref] = await tx<{ ref: string | null }[]>`SELECT register.record_observed_bilateral_assisted(${r})::text AS ref`
      return ref.ref
    },
    roleSlug,
  )
}

describe('ASK — the customer asks for its own commitment, as itself', () => {
  it('writes one open request at the current version, stamped by the business clock', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    const row = await request(r)
    expect(row.state).toBe('open')
    expect(row.decided_by).toBeNull()
    expect(row.requested_at).toBeInstanceOf(Date)
  })

  it('refuses another organisation’s commitment, another person, no Order Form, an old version, a second open one', async () => {
    const theirs = await commitment(other.id)
    const mine = await commitment(customer.id)
    const bare = await commitment(customer.id, { evidenced: false })
    const insert = (c: string, by: string, version: number, requestedBy = by) =>
      asTenant(by, (tx) => tx`INSERT INTO register.verification_request (tenant_id, commitment_id, commitment_version, requested_by)
                              VALUES (${customer.id}, ${c}, ${version}, ${requestedBy})`)
    expect(await failure(insert(theirs, owner, 1))).toBe('42501 terms_check_own_commitment')
    expect(await failure(insert(mine, owner, 1, colleague))).toMatch(/^42501 /)
    expect(await failure(insert(bare, owner, 1))).toBe('23514 commitment_unevidenced')
    expect(await failure(insert(mine, owner, 9))).toBe('23514 terms_changed')
    await ask(mine)
    expect(await failure(insert(mine, owner, 1))).toMatch(/^23505 /)
  })

  it('a verified commitment needs none', async () => {
    const c = await commitment(customer.id)
    await db.migrator`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${colleague}, verified_at = ops.now() WHERE id = ${c}`
    expect(await failure(ask(c, owner, 2))).toBe('23514 already_verified')
  })

  it('withdraws its own open request — once — and compliance cannot withdraw one', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET state = 'withdrawn' WHERE id = ${r}`))).toMatch(/^42501 /)
    const moved = await asTenant(owner, (tx) => tx`UPDATE register.verification_request SET state = 'withdrawn', decided_at = ops.now() WHERE id = ${r} AND state = 'open'`)
    expect(moved.count).toBe(1)
    const row = await request(r)
    expect(row.state).toBe('withdrawn')
    expect(row.decided_at).toBeInstanceOf(Date)
    expect(row.decided_by).toBeNull()
    const again = await asTenant(owner, (tx) => tx`UPDATE register.verification_request SET state = 'withdrawn', decided_at = ops.now() WHERE id = ${r} AND state = 'open'`)
    expect(again.count).toBe(0)
  })

  it('a tenant can never write `verified` or `returned`', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    expect(await failure(asTenant(owner, (tx) => tx`UPDATE register.verification_request SET state = 'verified' WHERE id = ${r}`))).toMatch(/^42501 /)
    expect(await failure(asTenant(owner, (tx) => tx`UPDATE register.verification_request SET state = 'returned', return_reason = 'other' WHERE id = ${r}`))).toMatch(/^42501 /)
    expect((await request(r)).state).toBe('open')
  })
})

describe('(b″) — outside the customer’s own session, only a compliance terms check verifies', () => {
  it('a desk session (app_staff through staff_w) is refused, open request or not', async () => {
    const c = await commitment(customer.id)
    await ask(c)
    // 0205 (SEC2-024): app_staff holds no UPDATE on the table at all any more.
    expect(
      await failure(db.as('app_staff', { userId: desk, roleSlug: 'desk' }, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${desk}, verified_at = ops.now() WHERE id = ${c}`)),
    ).toMatch(/^42501 permission denied/)
    expect((await quality(c)).q).toBe('unverified')
  })

  it('the compliance role carrying a person with no compliance seat is refused', async () => {
    const c = await commitment(customer.id)
    await ask(c)
    expect(
      await failure(asCompliance(desk, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${desk}, verified_at = ops.now() WHERE id = ${c}`, 'desk')),
    ).toBe('42501 verification_compliance_seat')
  })

  it('compliance without an open request — or with one at an older version — verifies nothing', async () => {
    const none = await commitment(customer.id)
    const upd = await asCompliance(officer, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${none}`)
    expect(upd.count).toBe(0) // compliance_verify (RESTRICTIVE): no open request, no row to update
    expect((await quality(none)).q).toBe('unverified')

    const old = await commitment(customer.id)
    await ask(old)
    // The version moves under the request (a migrator write keeps it open: the edit trigger is
    // what supersedes, and it is exercised below).
    await db.migrator`ALTER TABLE register.commitment DISABLE TRIGGER commitment_supersedes_terms_check`
    try {
      await db.migrator`UPDATE register.commitment SET label = 'Renamed' WHERE id = ${old}`
    } finally {
      await db.migrator`ALTER TABLE register.commitment ENABLE TRIGGER commitment_supersedes_terms_check`
    }
    const upd2 = await asCompliance(officer, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${old}`)
    expect(upd2.count).toBe(0)
    expect((await quality(old)).q).toBe('unverified')
  })

  it('the author is still refused — even as a compliance seat on an open request (b′)', async () => {
    const c = await commitment(customer.id, { author: officer })
    await ask(c)
    expect(
      await failure(asCompliance(officer, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${c}`)),
    ).toBe('42501 verifier_must_differ')
  })
})

describe('DECIDE — compliance confirms or returns', () => {
  it('confirms: the commitment verified by the staff person, the request closed, ONE reference for the customer', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    const ref = await confirm(c, r)
    expect(ref).not.toBeNull()
    const q = await quality(c)
    expect(q).toMatchObject({ q: 'verified', by: officer, v: 2 })
    expect(await request(r)).toMatchObject({ state: 'verified', decided_by: officer })
    const refs = await db.migrator<{ n: number; contributor: string }[]>`
      SELECT count(*)::int AS n, min(m.contributor_tenant_id::text) AS contributor
        FROM register.commitment_reference cr JOIN index.market_reference m ON m.id = cr.market_reference_id
       WHERE cr.commitment_id = ${c}`
    expect(refs[0]).toEqual({ n: 1, contributor: customer.id })
    // The verification revision is the staff person's, at the version the request named.
    const [rev] = await db.migrator<{ changed_by: string }[]>`SELECT changed_by::text AS changed_by FROM register.commitment_revision WHERE commitment_id = ${c} AND version = 1`
    expect(rev.changed_by).toBe(officer)
  })

  it('head_compliance confirms too', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    expect(await confirm(c, r, head, 'head_compliance')).not.toBeNull()
  })

  it('a request is closed `verified` only after the commitment is verified by the same person', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    expect(
      await failure(asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET state = 'verified', decided_by = ${officer}, decided_at = ops.now() WHERE id = ${r}`)),
    ).toBe('42501 terms_check_verify_first')
  })

  it('returns with one closed reason, and never without one', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET state = 'returned', decided_by = ${officer} WHERE id = ${r}`))).toMatch(/^23514 /)
    expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET state = 'returned', decided_by = ${officer}, return_reason = 'looks_wrong' WHERE id = ${r}`))).toMatch(/^23514 /)
    await asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET state = 'returned', decided_by = ${officer}, return_reason = 'party_mismatch' WHERE id = ${r}`)
    expect(await request(r)).toMatchObject({ state: 'returned', decided_by: officer, return_reason: 'party_mismatch' })
    expect((await quality(c)).q).toBe('unverified')
    // Decided once.
    expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET state = 'returned', decided_by = ${officer}, return_reason = 'other' WHERE id = ${r}`))).toBeNull()
    expect((await request(r)).return_reason).toBe('party_mismatch') // compliance_u USING state = 'open': no row moved
  })

  it('record_observed_bilateral_assisted refuses a desk caller and an undecided request', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    expect(await failure(db.as('app_staff', { userId: desk, roleSlug: 'desk' }, (tx) => tx`SELECT register.record_observed_bilateral_assisted(${r})`))).toBe('42501 observed_bilateral_assisted_unverified')
    expect(await failure(asCompliance(officer, (tx) => tx`SELECT register.record_observed_bilateral_assisted(${r})`))).toBe('42501 observed_bilateral_assisted_unverified')
    await confirm(c, r)
    // Decided, but not in THIS transaction by THIS person: refused again.
    expect(await failure(asCompliance(head, (tx) => tx`SELECT register.record_observed_bilateral_assisted(${r})`, 'head_compliance'))).toBe('42501 observed_bilateral_assisted_unverified')
    expect(await failure(db.as('app_tenant', { tenantId: customer.id, userId: owner }, (tx) => tx`SELECT register.record_observed_bilateral_assisted(${r})`))).toMatch(/^42501 /)
  })
})

describe('EDIT — a moved term or a colleague’s verification ends the open request', () => {
  it('a term edited in the customer’s session supersedes it', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    await asTenant(owner, (tx) => tx`UPDATE register.commitment SET amount = 260000 WHERE id = ${c}`)
    expect(await request(r)).toMatchObject({ state: 'superseded', decided_by: null })
  })

  it('a colleague who verifies it in the customer’s session supersedes it', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    await asTenant(colleague, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${colleague}, verified_at = ops.now() WHERE id = ${c}`)
    expect(await request(r)).toMatchObject({ state: 'superseded' })
  })

  it('compliance’s own verification does not supersede its request', async () => {
    const c = await commitment(customer.id)
    const r = await ask(c)
    await confirm(c, r)
    expect((await request(r)).state).toBe('verified')
  })
})

describe('READ — who sees a request', () => {
  it('the desk reads no row; compliance reads every one; the customer its own', async () => {
    const c = await commitment(customer.id)
    await ask(c)
    const count = async (role: 'app_staff' | 'app_compliance' | 'app_tenant', ctx: { tenantId?: string; userId: string; roleSlug: string }) =>
      (await db.as(role, ctx, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.verification_request`))[0].n
    const all = (await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM register.verification_request`)[0].n
    expect(all).toBeGreaterThan(0)
    expect(await count('app_staff', { userId: desk, roleSlug: 'desk' })).toBe(0)
    expect(await count('app_compliance', { userId: officer, roleSlug: 'compliance' })).toBe(all)
    expect(await count('app_tenant', { tenantId: other.id, userId: owner, roleSlug: 'owner' })).toBe(0)
    expect(await count('app_tenant', { tenantId: customer.id, userId: owner, roleSlug: 'owner' })).toBe(all)
  })
})

describe('termsCheckView — the states the pages draw', () => {
  it('none, open, returned, verified-by-us, colleague-verified (no entry), superseded', async () => {
    const none = await commitment(customer.id)
    const open = await commitment(customer.id)
    const back = await commitment(customer.id)
    const ours = await commitment(customer.id)
    const theirs = await commitment(customer.id)
    const moved = await commitment(customer.id)
    const openId = await ask(open)
    const backId = await ask(back)
    await asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET state = 'returned', decided_by = ${officer}, return_reason = 'rate_mismatch' WHERE id = ${backId}`)
    await confirm(ours, await ask(ours))
    await asTenant(colleague, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${colleague}, verified_at = ops.now() WHERE id = ${theirs}`)
    await ask(moved)
    await asTenant(owner, (tx) => tx`UPDATE register.commitment SET amount = 1000 WHERE id = ${moved}`)

    const v = await m.view.termsCheckView(customer.id, [none, open, back, ours, theirs, moved])
    // Can Öz holds `sign`, was seen at the organisation's clear (0106) and authored none of it: the
    // customer is pointed at him (SEC2-006: a confirmed colleague only).
    expect(v.get(none)).toMatchObject({ state: 'none', colleagues: [{ userId: colleague, name: 'Can Öz' }], returnReason: null, superseded: false })
    expect(v.get(open)).toMatchObject({ state: 'open', requestId: openId })
    expect(v.get(back)).toMatchObject({ state: 'returned', returnReason: 'rate_mismatch' })
    expect(v.get(ours)).toMatchObject({ state: 'verified' })
    expect(v.get(ours)?.decidedAt).toBeTruthy()
    expect(v.has(theirs)).toBe(false)
    expect(v.get(moved)).toMatchObject({ state: 'none', superseded: true })
    // Another organisation's id is simply absent.
    const foreign = await commitment(other.id)
    expect((await m.view.termsCheckView(customer.id, [foreign])).size).toBe(0)
  })
})

/* ══ 0205 · SECURITY-R2 (SEC2-L3) ═══════════════════════════════════════════════════════════ */

/** A fresh customer company at `tier` with one owner — for the tests that rename or re-tier. */
async function company(tier: 'T0' | 'T1' | 'T2', name: string): Promise<{ t: TenantRow; boss: string }> {
  const t = await makeTenant(db, { kybTier: tier, name })
  const boss = await makeUser(db, { name: `${name} Owner` })
  await addMember(db, t.id, boss, 'owner')
  return { t, boss }
}

const askIn = (tenantId: string, c: string, by: string, version = 1) =>
  asTenant(by, (tx) => tx<{ id: string }[]>`
    INSERT INTO register.verification_request (tenant_id, commitment_id, commitment_version, requested_by)
    VALUES (${tenantId}, ${c}, ${version}, ${by}) RETURNING id::text AS id`, tenantId)

const giveBack = (r: string, reason: string) =>
  asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET state = 'returned', decided_by = ${officer}, return_reason = ${reason} WHERE id = ${r}`)

const verifyAs = (userId: string, c: string, tenantId = customer.id) =>
  asTenant(userId, (tx) => tx`UPDATE register.commitment SET data_quality = 'verified', verified_by = ${userId}, verified_at = ops.now() WHERE id = ${c}`, tenantId)

describe('0205 · SEC2-024 — the terms are frozen outside the organisation’s own session', () => {
  it('app_staff holds neither INSERT nor UPDATE on register.commitment; compliance only its three columns', async () => {
    const [p] = await db.admin<{ su: boolean; si: boolean; cq: boolean; cr: boolean; ct: boolean }[]>`
      SELECT has_table_privilege('app_staff', 'register.commitment', 'UPDATE') AS su,
             has_table_privilege('app_staff', 'register.commitment', 'INSERT') AS si,
             has_column_privilege('app_compliance', 'register.commitment', 'data_quality', 'UPDATE') AS cq,
             has_column_privilege('app_compliance', 'register.commitment', 'committed_rate', 'UPDATE') AS cr,
             has_column_privilege('app_compliance', 'register.commitment', 'tenant_id', 'UPDATE') AS ct`
    expect(p).toEqual({ su: false, si: false, cq: true, cr: false, ct: false })
  })

  it('P2–P4: compliance cannot re-price, re-price and verify, or re-home a commitment — by privilege', async () => {
    const c = await commitment(customer.id)
    await ask(c)
    expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.commitment SET committed_rate = 1 WHERE id = ${c}`))).toMatch(/^42501 /)
    expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.commitment SET committed_rate = 1, data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${c}`))).toMatch(/^42501 /)
    expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.commitment SET tenant_id = ${other.id}, data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${c}`))).toMatch(/^42501 /)
    expect(await quality(c)).toMatchObject({ q: 'unverified', v: 1 })
  })

  it('…and by the trigger, were 0012’s table-wide grant ever back (the probes as they ran)', async () => {
    const c = await commitment(customer.id)
    await ask(c)
    await db.admin`GRANT UPDATE ON register.commitment TO app_staff`
    try {
      expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.commitment SET committed_rate = 1 WHERE id = ${c}`))).toBe('42501 verification_terms_frozen')
      expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.commitment SET committed_rate = 1, data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${c}`))).toBe('42501 verification_terms_frozen')
      expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.commitment SET tenant_id = ${other.id}, data_quality = 'verified', verified_by = ${officer}, verified_at = ops.now() WHERE id = ${c}`))).toBe('42501 verification_terms_frozen')
    } finally {
      await db.admin`REVOKE UPDATE ON register.commitment FROM app_staff`
    }
    expect(await quality(c)).toMatchObject({ q: 'unverified', v: 1 })
  })

  it('P8: a colleague who moves a term in the statement that verifies is refused; P8c the author is still the author', async () => {
    const c = await commitment(customer.id)
    expect(await failure(asTenant(colleague, (tx) => tx`UPDATE register.commitment SET amount = 1, data_quality = 'verified', verified_by = ${colleague}, verified_at = ops.now() WHERE id = ${c}`))).toBe('42501 verification_with_edit')
    expect(await failure(verifyAs(owner, c))).toBe('42501 verifier_must_differ')
    expect(await quality(c)).toMatchObject({ q: 'unverified', v: 1 })
    expect(await failure(verifyAs(colleague, c))).toBeNull()
  })
})

describe('0205 · SEC2-027 — a commitment nobody is recorded as entering is verified by the terms check only', () => {
  it('refuses a colleague; the terms check still verifies it', async () => {
    const c = await commitment(customer.id)
    await db.migrator`UPDATE register.commitment_revision SET changed_by = NULL WHERE commitment_id = ${c} AND version = 0`
    expect(await failure(verifyAs(colleague, c))).toBe('42501 verification_needs_compliance')
    const r = await ask(c)
    expect(await confirm(c, r)).not.toBeNull()
    expect(await quality(c)).toMatchObject({ q: 'verified', by: officer })
  })
})

describe('0205 · (b‴) SEC2-006 — a signer given after the last clear verifies once compliance has seen them', () => {
  it('unconfirmed → `verifier_unconfirmed`; after the authority review clears → verifies', async () => {
    const { t, boss } = await company('T2', 'Solo Yazılım')
    await db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, tier_granted, status, checked_at, created_at)
                      VALUES (${t.id}, 'T1', 'T1', 'cleared', ops.now() - interval '2 days', ops.now() - interval '3 days')`
    const second = await makeUser(db, { name: 'Solo Second Mailbox' })
    await addMember(db, t.id, second, 'signing_officer') // since = ops.now(): after the clear
    const c = await commitment(t.id, { author: boss })
    expect(await failure(verifyAs(second, c, t.id))).toBe('42501 verifier_unconfirmed')
    await db.migrator`INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status, checked_at, event_trigger, collected)
                      VALUES (${t.id}, 'T1', 'cleared', ops.now() + interval '1 minute', 'authority_change',
                              jsonb_build_object('authority_users', jsonb_build_array(${second}::text)))`
    expect(await failure(verifyAs(second, c, t.id))).toBeNull()
  })

  it('nobody verifies for an organisation that is not verified yet (T0: nothing to have seen)', async () => {
    const { t, boss } = await company('T0', 'Henüz Yazılım')
    const signer = await makeUser(db, { name: 'Henüz Signer' })
    await addMember(db, t.id, signer, 'signing_officer')
    const c = await commitment(t.id, { author: boss })
    expect(await failure(verifyAs(signer, c, t.id))).toBe('42501 verifier_unconfirmed')
  })
})

describe('0205 · SEC2-022/023 — the party, the tier, and no re-ask unchanged', () => {
  it('asking needs a verified organisation (T1)', async () => {
    const { t, boss } = await company('T0', 'Sıfır Yazılım')
    const c = await commitment(t.id, { author: boss })
    expect(await failure(askIn(t.id, c, boss))).toBe('23514 tier_required')
  })

  it('snapshots the party it is asked under — not the caller’s to write — and a rename supersedes the open request', async () => {
    const { t, boss } = await company('T2', 'Kuzey Yazılım')
    const c = await commitment(t.id, { author: boss })
    expect(await failure(asTenant(boss, (tx) => tx`
      INSERT INTO register.verification_request (tenant_id, commitment_id, commitment_version, requested_by, party_name)
      VALUES (${t.id}, ${c}, 1, ${boss}, 'Someone Else Ltd')`, t.id))).toMatch(/^42501 /)
    const [r] = await askIn(t.id, c, boss)
    const [snap] = await db.migrator<{ party_name: string | null }[]>`SELECT party_name FROM register.verification_request WHERE id = ${r.id}`
    expect(snap.party_name).toBe('Kuzey Yazılım')
    // Compliance may not rewrite it either.
    expect(await failure(asCompliance(officer, (tx) => tx`UPDATE register.verification_request SET party_name = 'X' WHERE id = ${r.id}`))).toMatch(/^42501 /)
    await db.migrator`UPDATE core.tenant SET display_name = 'Kuzey Yazılım A.Ş.' WHERE id = ${t.id}`
    expect(await request(r.id)).toMatchObject({ state: 'superseded', decided_by: null })
  })

  it('returned for its party (or another reason), asked again unchanged: refused; renamed or edited: asked', async () => {
    const { t, boss } = await company('T2', 'Güney Yazılım')
    const c = await commitment(t.id, { author: boss })
    const [r1] = await askIn(t.id, c, boss)
    await giveBack(r1.id, 'party_mismatch')
    expect(await failure(askIn(t.id, c, boss))).toBe('23514 terms_check_returned_unchanged')
    // The name the Order Form must carry changes: that is what we asked about.
    await db.migrator`UPDATE core.tenant SET display_name = 'Güney Yazılım A.Ş.' WHERE id = ${t.id}`
    const [r2] = await askIn(t.id, c, boss)
    await giveBack(r2.id, 'other')
    expect(await failure(askIn(t.id, c, boss))).toBe('23514 terms_check_returned_unchanged')
    // A term moves: a new version, asked again.
    await asTenant(boss, (tx) => tx`UPDATE register.commitment SET label = 'Güney minimum (corrected)' WHERE id = ${c}`, t.id)
    expect(await failure(askIn(t.id, c, boss, 2))).toBeNull()
  })

  it('a return for the rate is corrected by an edit, not barred (founder Q9: party or other only)', async () => {
    const { t, boss } = await company('T2', 'Batı Yazılım')
    const c = await commitment(t.id, { author: boss })
    const [r1] = await askIn(t.id, c, boss)
    await giveBack(r1.id, 'rate_mismatch')
    expect(await failure(askIn(t.id, c, boss))).toBeNull()
  })
})

describe('0205 · SEC2-007 — the instrument follows the provider', () => {
  it('the SQL mapping is the TypeScript one, provider by provider', async () => {
    const found = await db.migrator<{ p: string; i: string | null }[]>`
      SELECT p::text AS p, register.instrument_for_provider(p)::text AS i FROM unnest(enum_range(NULL::register.provider_kind)) AS p`
    const sql = Object.fromEntries(found.map((r) => [r.p, r.i]))
    for (const p of PROVIDER_KIND) expect(sql[p] ?? null, p).toBe(INSTRUMENT_FOR_PROVIDER[p] ?? null)
  })

  it('the CHECK refuses another provider’s instrument, from any role, and is validated', async () => {
    expect(await failure(db.migrator`
      INSERT INTO register.commitment (tenant_id, provider, kind, label, amount, currency, starts_on, ends_on, instrument)
      VALUES (${customer.id}, 'openai', 'spend_minimum', 'Mismatched', 1000, 'USD', '2026-01-01', '2027-01-01', 'anthropic_pt')`)).toMatch(/^23514 /)
    const c = await commitment(customer.id)
    expect(await failure(asTenant(owner, (tx) => tx`UPDATE register.commitment SET instrument = 'azure_ptu' WHERE id = ${c}`))).toMatch(/^23514 /)
    const [k] = await db.migrator<{ convalidated: boolean }[]>`SELECT convalidated FROM pg_constraint WHERE conname = 'commitment_instrument_of_provider'`
    expect(k.convalidated).toBe(true)
  })

  it('the one reference is filed under the provider’s instrument, even when the row carries none', async () => {
    const c = await commitment(customer.id)
    await db.migrator`UPDATE register.commitment SET instrument = NULL WHERE id = ${c}`
    const r = await ask(c, owner, 2)
    const ref = await confirm(c, r)
    expect(ref).not.toBeNull()
    const [m] = await db.migrator<{ instrument: string }[]>`SELECT instrument::text AS instrument FROM index.market_reference WHERE id = ${ref}`
    expect(m.instrument).toBe('anthropic_pt')
  })
})
