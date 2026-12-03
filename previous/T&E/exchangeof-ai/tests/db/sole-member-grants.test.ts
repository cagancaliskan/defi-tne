/* The first person acts (0105_member_grant_basis.sql §1–§4; DECISIONS-SPEC D7; W2-L1 commit 2).

   A `sole_member` grant — `sign` and `buy` for the only member of a new account, on their own
   sign-up declaration — is accepted by the database only:
     · inside the approval TRANSACTION of the application that opened the account — a personal
       account's as much as a company's whose waitlist entry declared "I can act for this company"
       (0106, SECURITY-R2 SEC2-045: the entry's row was written by this transaction and its
       `approved_at` is the business clock now; a frozen clock alone no longer passes, and a
       personal account is no longer skipped);
     · for the account's one member, an owner, given to themselves;
     · once per account, ever: never after a revocation or an owner-given grant.
   Any other `sole_member` insert is refused (`sole_member_refused`); revocation by the owner works
   as for any grant; the basis never changes. `grantSoleMember` (lib/actions/auth/sole-member.ts)
   is the one writer, run here the way the approval runs it: as the compliance person's session. */
import { beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'sole_member_grants'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  sql: typeof import('@/lib/queries/auth/sql')
  sole: typeof import('@/lib/actions/auth/sole-member')
  authority: typeof import('@/lib/queries/auth/authority')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    sql: await import('@/lib/queries/auth/sql'),
    sole: await import('@/lib/actions/auth/sole-member'),
    authority: await import('@/lib/queries/auth/authority'),
  }
})

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    const err = e as { message?: string; code?: string; cause?: { message?: string } }
    return `${err.code ?? ''} ${err.message ?? ''} ${err.cause?.message ?? ''}`.trim()
  }
}

let n = 0
/** A new company account as approval leaves it: one owner, and the waitlist entry that made it. */
async function opened(opts: { declared?: boolean; personal?: boolean } = {}) {
  const t = await makeTenant(db, { name: `Opened ${++n}` })
  const owner = await makeUser(db, { name: `Only Person ${n}` })
  await addMember(db, t.id, owner, 'owner')
  if (opts.personal) await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
  const [entry] = await db.migrator<{ id: string }[]>`
    INSERT INTO core.waitlist_entry (email, company, created_org_id, acts_for_company_declared_at, account_kind)
    VALUES (${`applicant-${n}-${Date.now()}@opened.example`}, ${`Opened ${n}`}, ${t.id},
            ${opts.declared === false ? null : new Date('2026-09-20T09:00:00Z')},
            ${opts.personal ? 'personal' : 'company'}::core.account_kind)
    RETURNING id::text`
  const compliance = await makeUser(db, { name: `Compliance ${n}` })
  return { t, owner, entry: entry.id, compliance }
}

/** The approval transaction: stamp the entry, then give the first grants — as the compliance seat. */
const approveAndGrant = (a: { t: { id: string }; owner: string; entry: string; compliance: string }, stamp = true) =>
  m.sql.asStaff(a.compliance, async (tx) => {
    if (stamp) await tx.execute(m.sql.raw`update core.waitlist_entry set approved_at = ops.now(), approved_by = ${a.compliance}::uuid where id = ${a.entry}::uuid`)
    return m.sole.grantSoleMember(tx, { tenantId: a.t.id, userId: a.owner })
  })

/** One raw sole-member row, as the compliance seat, outside any approval. */
const rawSole = (tenantId: string, userId: string, authority: string, by: string, session: string) =>
  db.as('app_staff', { userId: session }, (tx) =>
    tx`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by, basis) VALUES (${tenantId}, ${userId}, ${authority}, ${by}, 'sole_member')`,
  )

describe('accepted: the approval of a declaring company, or a personal account', () => {
  it('gives sign and buy to the only member in the approval transaction, basis sole_member', async () => {
    const a = await opened()
    const out = await approveAndGrant(a)
    expect(out.grants.map((g) => g.authority)).toEqual(['sign', 'buy'])
    const rows = await db.migrator<{ authority: string; basis: string; granted_by: string }[]>`
      SELECT authority, basis, granted_by::text FROM core.member_grant WHERE tenant_id = ${a.t.id} ORDER BY authority`
    expect(rows).toEqual([
      { authority: 'buy', basis: 'sole_member', granted_by: a.owner },
      { authority: 'sign', basis: 'sole_member', granted_by: a.owner },
    ])
    // …and the KYB file's list reads it by name and basis (J41).
    expect(await m.authority.grantHoldersOf(a.t.id)).toEqual([
      { userId: a.owner, name: `Only Person ${n}`, authorities: ['buy', 'sign'], basis: 'sole_member' },
    ])
  })

  it('a personal account needs no declaration, and is given its first grants in its own approval', async () => {
    const a = await opened({ personal: true, declared: false })
    expect(await failure(approveAndGrant(a))).toBeNull()
  })
})

describe('refused: every other sole-member row', () => {
  it('a company that did not declare, even in its approval', async () => {
    const a = await opened({ declared: false })
    expect(await failure(approveAndGrant(a))).toMatch(/sole_member_refused/)
  })

  it('a declaring company outside its approval transaction', async () => {
    const a = await opened()
    await db.migrator`UPDATE core.waitlist_entry SET approved_at = '2026-09-01T00:00:00Z' WHERE id = ${a.entry}`
    expect(await failure(approveAndGrant(a, false))).toMatch(/sole_member_refused/)
  })

  it('SEC2-045: a personal account outside its approval transaction (0105 skipped personal accounts)', async () => {
    const a = await opened({ personal: true, declared: false })
    expect(await failure(approveAndGrant(a, false))).toMatch(/sole_member_refused/)
  })

  it('SEC2-045: under a frozen clock, an approval stamp that reads "now" in a LATER transaction is not the approval', async () => {
    const dev = <T,>(fn: (tx: typeof db.migrator) => Promise<T>) =>
      db.migrator.begin(async (tx) => {
        await tx`SELECT set_config('app.env', 'dev', true)`
        return fn(tx as unknown as typeof db.migrator)
      })
    const a = await opened()
    await dev((tx) => tx`INSERT INTO ops.clock_override (only_row, now_at) VALUES (true, now()) ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`)
    try {
      await db.migrator`UPDATE core.waitlist_entry SET approved_at = ops.now(), approved_by = ${a.compliance} WHERE id = ${a.entry}`
      const [clock] = await db.migrator<{ same: boolean }[]>`SELECT (w.approved_at = ops.now()) AS same FROM core.waitlist_entry w WHERE w.id = ${a.entry}`
      expect(clock.same, 'the clock alone would have passed (0105)').toBe(true)
      expect(await failure(approveAndGrant(a, false))).toMatch(/sole_member_refused/)
      // …and the approval transaction itself still passes under the same frozen clock.
      const b = await opened()
      expect(await failure(approveAndGrant(b))).toBeNull()
    } finally {
      await dev((tx) => tx`DELETE FROM ops.clock_override`)
    }
  })

  it('an account with two members', async () => {
    const a = await opened()
    await addMember(db, a.t.id, await makeUser(db), 'viewer')
    expect(await failure(approveAndGrant(a))).toMatch(/sole_member_refused/)
  })

  it('a grant given by someone else in the member\'s name', async () => {
    const a = await opened({ personal: true })
    expect(await failure(rawSole(a.t.id, a.owner, 'sign', a.compliance, a.compliance))).toMatch(/grant_by_owner_only|sole_member_refused/)
  })

  it('once per account, ever: not after a revocation, not after an owner-given grant, not twice', async () => {
    const a = await opened({ personal: true })
    await approveAndGrant(a)
    // twice
    expect(await failure(rawSole(a.t.id, a.owner, 'sign', a.owner, a.compliance))).toMatch(/sole_member_refused|23505/)
    // the owner takes one away — that works like any grant…
    const [g] = await db.migrator<{ id: string }[]>`SELECT id::text FROM core.member_grant WHERE tenant_id = ${a.t.id} AND authority = 'buy'`
    expect(await failure(db.as('app_staff', { userId: a.owner }, (tx) =>
      tx`UPDATE core.member_grant SET revoked_by = ${a.owner}, revoked_at = ops.now(), revoke_reason = 'revoked' WHERE id = ${g.id}`))).toBeNull()
    // …and the first grants are never given again: only an owner-given one from now on.
    expect(await failure(rawSole(a.t.id, a.owner, 'buy', a.owner, a.compliance))).toMatch(/sole_member_refused/)
    expect(await failure(db.as('app_staff', { userId: a.owner }, (tx) =>
      tx`INSERT INTO core.member_grant (tenant_id, user_id, authority, granted_by) VALUES (${a.t.id}, ${a.owner}, 'buy', ${a.owner})`))).toBeNull()
  })

  it('the basis never changes', async () => {
    const a = await opened({ personal: true })
    await approveAndGrant(a)
    expect(await failure(db.migrator`UPDATE core.member_grant SET basis = 'owner' WHERE tenant_id = ${a.t.id} AND authority = 'sign'`)).toMatch(/grant_immutable/)
  })
})
