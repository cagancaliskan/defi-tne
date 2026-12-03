/* Home's reads, against a clone of the migrated template (W2 F2; BUILD-SPEC §3.2):

     · seatNamesOf — the active members of ONE organisation, names and roles only;
     · countCommitments — the organisation's own commitments, in its tenant session;
     · fetchInboxSources — every source a finance seat and a signing officer read opens, none
       fails (`partial` false), and the W2 sources come back shaped (lease reviews, Sell rows,
       terms checks);
     · fetchSetupFacts + composeWork — the facts read, and THE count is the mine rows;
     · B1-S N-5 (plan F5; 0206) — a commitment with a term not entered yet is the keeper's
       `terms` row ("Finish the terms", from the first term pending), counted, and nobody's
       verify, accounting or terms-check row: each of those would lead to `terms_not_entered`.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), as in tests/db/c0-reads. */
import { beforeAll, describe, expect, it } from 'vitest'

import { PERMS, type Permission, type Role } from '@/lib/auth/roles'
import type { AppSession, TenantContext } from '@/lib/auth/session'
import { testDatabase } from '../helpers/db'
import { addMember, makeCommitment, makeTenant, makeUser } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'home_work'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  work: typeof import('@/lib/queries/work')
  inbox: typeof import('@/lib/queries/inbox')
  commitments: typeof import('@/lib/queries/register/commitments')
  actions: typeof import('@/lib/queries/work-actions')
  routes: typeof import('@/lib/routes')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    work: await import('@/lib/queries/work'),
    inbox: await import('@/lib/queries/inbox'),
    commitments: await import('@/lib/queries/register/commitments'),
    actions: await import('@/lib/queries/work-actions'),
    routes: await import('@/lib/routes'),
  }
})

const ctxFor = (tenantId: string, userId: string, role: Role): TenantContext => ({
  tenantId, orgType: 'customer', dbRole: 'app_tenant', role, kybTier: 'T2', userId, grants: [], accountKind: 'company', activeMembers: 3,
})
const mayFor = (role: Role) => (p: Permission) => PERMS[role].includes(p)

async function team() {
  const t = await makeTenant(db, { kybTier: 'T2', name: 'Home Ltd' })
  const owner = await makeUser(db, { name: 'Ruth Owner' })
  const signer = await makeUser(db, { name: 'Sena Signer' })
  const finance = await makeUser(db, { name: 'Fin Finance' })
  await addMember(db, t.id, owner, 'owner')
  await addMember(db, t.id, signer, 'signing_officer')
  await addMember(db, t.id, finance, 'finance')
  await addMember(db, t.id, await makeUser(db, { name: 'Sid Suspended', status: 'suspended' }), 'viewer')
  await makeCommitment(db, t.id)
  await makeCommitment(db, t.id, { verified: false })
  return { t, owner, signer, finance }
}

describe('seatNamesOf and countCommitments — one organisation, its own rows', () => {
  it('names the active members of one organisation only, and counts its commitments', async () => {
    const { t } = await team()
    const other = await makeTenant(db, { name: 'Elsewhere Ltd' })
    await addMember(db, other.id, await makeUser(db, { name: 'Else Owner' }), 'owner')
    await makeCommitment(db, other.id)

    const seats = await m.work.seatNamesOf(t.id)
    expect(seats.map((s) => s.name).sort()).toEqual(['Fin Finance', 'Ruth Owner', 'Sena Signer'])
    expect(seats.find((s) => s.name === 'Sena Signer')?.role).toBe('signing_officer')
    expect(Object.keys(seats[0]!).sort(), 'names and roles, nothing else').toEqual(['name', 'role'])
  })

  it('counts in the tenant session: two here, whatever another organisation holds', async () => {
    const { t, owner } = await team()
    expect(await m.commitments.countCommitments(ctxFor(t.id, owner, 'owner'))).toBe(2)
  })
})

describe('fetchInboxSources — every source opens for the seats that read it', () => {
  it('a finance seat: the accounting reviews, and nothing unreadable', async () => {
    const { t, finance } = await team()
    const src = await m.inbox.fetchInboxSources(ctxFor(t.id, finance, 'finance'), { may: mayFor('finance'), market: false })
    expect(src.partial, 'no source failed').toBe(false)
    expect(Array.isArray(src.leaseReviews)).toBe(true)
    expect(src.sellCandidates, 'finance sells nothing and keeps no commitment').toBeNull()
  })

  it('a signing officer on the market: the Sell rows and the terms checks are read, nothing failed', async () => {
    const { t, signer } = await team()
    const src = await m.inbox.fetchInboxSources(ctxFor(t.id, signer, 'signing_officer'), { may: mayFor('signing_officer'), market: true })
    expect(src.partial, 'no source failed').toBe(false)
    expect(Array.isArray(src.sellCandidates)).toBe(true)
    expect(src.termsChecks, 'W2-L6 fills the view; until then nothing is asked on Home').toEqual([])
    // The signer entered neither commitment here, so the unverified one is theirs to verify.
    expect(src.unverified?.length).toBe(1)
  })
})

describe('fetchSetupFacts + composeWork — the facts, and THE count', () => {
  it('reads the organisation’s facts and composes rows whose count is the mine rows', async () => {
    const { t, owner } = await team()
    const ctx = ctxFor(t.id, owner, 'owner')
    const session = { organizationName: 'Home Ltd' } as AppSession
    const facts = await m.work.fetchSetupFacts(ctx, session, null, null)
    expect(facts).toMatchObject({ role: 'owner', hasData: true, holders: { sign: ['Sena Signer'], buy: [] }, org: 'Home Ltd', tierGranted: 'T2' })
    expect(facts.seats.map((s) => s.name).sort()).toEqual(['Fin Finance', 'Ruth Owner', 'Sena Signer'])

    const src = await m.inbox.fetchInboxSources(ctx, { may: mayFor('owner'), market: true })
    const rows = m.work.composeWork(src, facts, mayFor('owner'))
    expect(m.work.waitingCount(rows)).toBe(rows.filter((r) => r.mine).length)
  })
})

describe('B1-S N-5 · terms not entered yet (plan F5; 0206)', () => {
  /** A team with one commitment fully entered and unverified, and one whose terms are pending
   *  (the migrator writes the list: the seed and the factories are exempt from the 0206 trigger). */
  async function pendingTeam() {
    const base = await team()
    const pending = await makeCommitment(db, base.t.id, { verified: false })
    await db.migrator`UPDATE register.commitment SET terms_pending = ARRAY['rollover', 'region', 'committed_rate']::text[] WHERE id = ${pending}`
    return { ...base, pending }
  }

  it('the keeper reads it: one `terms` row, counted, "Finish the terms" from the first term pending', async () => {
    const { t, owner, pending } = await pendingTeam()
    const ctx = ctxFor(t.id, owner, 'owner')
    const src = await m.inbox.fetchInboxSources(ctx, { may: mayFor('owner'), market: false })
    expect(src.partial, 'no source failed').toBe(false)
    expect(src.termsPending?.map((p) => p.commitmentId)).toEqual([pending])
    expect([...(src.termsPending?.[0]?.pending ?? [])].sort()).toEqual(['committed_rate', 'region', 'rollover'])

    const items = m.inbox.composeInbox(src, mayFor('owner')).filter((i) => i.kind === 'terms')
    expect(items).toEqual([expect.objectContaining({ kind: 'terms', commitmentId: pending, pending: 1, first: 'committed_rate', permission: 'register.commitment.write' })])
    expect(m.actions.workActionFor(items[0]!, { areas: ['register'] })).toEqual({
      labelKey: 'common.work.action.finishTerms', href: m.routes.routes.register.commitmentTerm(pending, 'committed_rate'),
    })

    const facts = await m.work.fetchSetupFacts(ctx, { organizationName: 'Home Ltd' } as AppSession, null, null)
    const rows = m.work.composeWork(src, facts, mayFor('owner'))
    const terms = rows.filter((r) => r.kind === 'inbox' && r.item.kind === 'terms')
    expect(terms).toHaveLength(1)
    expect(terms[0]!.mine, 'counted in the bell and on Home').toBe(true)
    expect(m.work.waitingCount(rows)).toBe(rows.filter((r) => r.mine).length)
  })

  it('a seat that keeps no commitment reads no `terms` row', async () => {
    const { t, finance } = await pendingTeam()
    const src = await m.inbox.fetchInboxSources(ctxFor(t.id, finance, 'finance'), { may: mayFor('finance'), market: false })
    expect(m.inbox.composeInbox(src, mayFor('finance')).some((i) => i.kind === 'terms')).toBe(false)
  })

  it('the verifier is not asked to verify it: only the entered commitment is theirs', async () => {
    const { t, signer, pending } = await pendingTeam()
    const src = await m.inbox.fetchInboxSources(ctxFor(t.id, signer, 'signing_officer'), { may: mayFor('signing_officer'), market: true })
    expect(src.partial).toBe(false)
    expect(src.unverified?.map((u) => u.commitmentId)).not.toContain(pending)
    expect(src.unverified?.length).toBe(1)
    const verify = m.inbox.composeInbox(src, mayFor('signing_officer')).find((i) => i.kind === 'verify')
    expect(verify && m.actions.workActionFor(verify, { areas: ['register', 'market'] })?.href).toBe(
      m.routes.routes.register.verifyMode(src.unverified![0]!.commitmentId),
    )
  })

  it('finance is not asked to review its accounting check: the verdict waits for the terms', async () => {
    const { t, finance, pending } = await pendingTeam()
    await db.migrator`INSERT INTO register.lease_assessment (tenant_id, commitment_id, as_of, verdict, framework, rationale) VALUES (${t.id}, ${pending}, '2026-09-01', 'service', 'ifrs16', 'engine')`
    const src = await m.inbox.fetchInboxSources(ctxFor(t.id, finance, 'finance'), { may: mayFor('finance'), market: false })
    expect(src.leaseReviews?.map((l) => l.commitmentId)).not.toContain(pending)
  })

  it('J34: no terms-check row on it — its row is `terms`', async () => {
    const { t, owner, pending } = await pendingTeam()
    const ctx = ctxFor(t.id, owner, 'owner')
    const src = await m.inbox.fetchInboxSources(ctx, { may: mayFor('owner'), market: false })
    const facts = await m.work.fetchSetupFacts(ctx, { organizationName: 'Home Ltd' } as AppSession, null, null)
    const asked = { ...src, termsChecks: [{ commitmentId: pending, label: 'Test commitment', state: 'ask' as const, reason: null }] }
    const rows = m.work.composeWork(asked, facts, mayFor('owner'))
    expect(rows.some((r) => r.kind === 'terms_check')).toBe(false)
    expect(rows.some((r) => r.kind === 'inbox' && r.item.kind === 'terms' && r.item.commitmentId === pending)).toBe(true)
  })

  it('another organisation’s pending commitment is not read', async () => {
    const { t, owner } = await pendingTeam()
    const other = await makeTenant(db, { name: 'Elsewhere Ltd' })
    const theirs = await makeCommitment(db, other.id, { verified: false })
    await db.migrator`UPDATE register.commitment SET terms_pending = ARRAY['rollover']::text[] WHERE id = ${theirs}`
    const src = await m.inbox.fetchInboxSources(ctxFor(t.id, owner, 'owner'), { may: mayFor('owner'), market: false })
    expect(src.termsPending?.map((p) => p.commitmentId)).not.toContain(theirs)
  })
})
