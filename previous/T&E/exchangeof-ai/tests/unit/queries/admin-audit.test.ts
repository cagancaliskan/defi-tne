/* SECURITY-R1 SEC-016 — /admin/audit reads nothing it was not asked for.

   The page used to rehash every chain on the venue per render, before its gate, for any
   session; a malformed id reached Postgres and 500'd without a refusal row. What these pin:

     · a value that is not a chain key is answered (null), never read — the database is not
       reachable in this suite at all, and `verifyRequestedChain` still answers;
     · the verdict the page shows by default is the nightly job's, stored on its run, and a
       stored map is re-checked field by field rather than trusted as a type;
     · an anchor entry is looked up by chain key, whatever case the key arrives in. */
import { describe, expect, it, vi } from 'vitest'

const touched = vi.hoisted(() => ({ n: 0 }))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

vi.mock('@/lib/db/withSession', () => {
  const refuse = async () => {
    touched.n++
    throw new Error('tests/unit: the database was reached')
  }
  return { withStaff: refuse, withRegulator: refuse, withSession: refuse, withTenant: refuse, withIndex: refuse }
})

const audit = await import('@/lib/queries/admin/audit')
const { ReadRefused } = await import('@/lib/queries/read-refused')

const session = { userId: '11111111-1111-4111-8111-111111111111', role: 'ops_admin', organizationId: null, orgType: 'te_staff' } as never
const KEY = '0f1e2d3c-4b5a-4968-8776-655443322110'

describe('isChainKey', () => {
  it('accepts a uuid in either case, and the platform chain’s zero uuid', () => {
    expect(audit.isChainKey(KEY)).toBe(true)
    expect(audit.isChainKey(KEY.toUpperCase())).toBe(true)
    expect(audit.isChainKey(audit.PLATFORM_CHAIN_KEY)).toBe(true)
  })

  it('refuses everything else', () => {
    for (const v of ['', 'x', `${KEY} `, `${KEY}'--`, KEY.slice(1), 42, null, undefined, {}]) expect(audit.isChainKey(v), String(v)).toBe(false)
  })
})

describe('verifyRequestedChain — a malformed value is an answer, never a read', () => {
  it('answers null for anything that is not a chain key, without touching the database', async () => {
    for (const v of ['not-a-uuid', "1' or '1'='1", '', null, ['a'], 7]) {
      expect(await audit.verifyRequestedChain(session, v)).toBeNull()
    }
    expect(touched.n).toBe(0)
  })
})

/* THE BELT THROWS (25 Sep 2026, ADR-0012; LP-3). The chain readers used to answer EMPTY for a
   seat without `admin.audit.read` — no chains, nothing verified — and an empty chain list reads
   as a venue with nothing recorded. They run through `readAsAdmin` now: `ReadRefused`, before
   any transaction. The belt is `can()` restated (lib/queries/read-refused.ts), under which an
   impersonation keeps its reads; only a customer seat is ever impersonated
   (lib/actions/auth/impersonate.ts) and no customer role holds the verb — the customer-owner
   row below is that case. */
describe('SEC-016 fix round — the chain readers read for an audit reader only', () => {
  const as = (over: Record<string, unknown>) => ({ userId: '22222222-2222-4222-8222-222222222222', organizationId: null, ...over }) as never
  it.each([
    ['a waitlisted sign-up (no organisation)', { role: null, orgType: null }],
    ['a customer owner', { role: 'owner', orgType: 'customer' }],
    ['a desk seat (no admin.audit.read)', { role: 'desk', orgType: 'te_staff' }],
    ['an ops_admin slug in a customer organisation (a misfit)', { role: 'ops_admin', orgType: 'customer' }],
    ['an ops_admin held at enrolment', { role: 'ops_admin', orgType: 'te_staff', hold: 'mfa_enrolment' }],
  ])('refuses %s with ReadRefused — chains, one chain, a requested chain, verdicts, events — and never reaches the database', async (_label, over) => {
    const s = as(over)
    await expect(audit.listChains(s)).rejects.toBeInstanceOf(ReadRefused)
    await expect(audit.verifyOneChain(s, KEY)).rejects.toBeInstanceOf(ReadRefused)
    await expect(audit.verifyRequestedChain(s, KEY)).rejects.toBeInstanceOf(ReadRefused)
    await expect(audit.verifyRequestedChain(s, 'not-a-chain')).rejects.toBeInstanceOf(ReadRefused)
    await expect(audit.lastAuditVerdicts(s)).rejects.toBeInstanceOf(ReadRefused)
    await expect(audit.barrierCrossingAttempts(s)).rejects.toBeInstanceOf(ReadRefused)
    await expect(audit.impersonationLog(s)).rejects.toBeInstanceOf(ReadRefused)
    expect(touched.n).toBe(0)
  })

  it('an ops_admin seat passes the belt (and reaches the database, which this suite refuses)', async () => {
    await expect(audit.listChains(session)).rejects.toThrow(/the database was reached/)
  })
})

describe('readAuditChain — the chain filter is built only from a chain key', () => {
  it('throws before any query for a value that is not one', async () => {
    await expect(audit.readAuditChain({} as never, 'tenant; drop table x')).rejects.toThrow(/not a chain key/)
  })
})

describe('parseStoredVerdicts — a job_run row is data, not a type', () => {
  it('keeps well-formed verdicts and fills the missing counts', () => {
    expect(
      audit.parseStoredVerdicts({
        [KEY]: { ok: false, events: 12, breaks: 2, firstBreakId: '98' },
        [audit.PLATFORM_CHAIN_KEY]: { ok: true },
      }),
    ).toEqual({
      [KEY]: { ok: false, events: 12, breaks: 2, firstBreakId: '98' },
      [audit.PLATFORM_CHAIN_KEY]: { ok: true, events: 0, breaks: 0, firstBreakId: null },
    })
  })

  it('drops a key that is not a chain key and a verdict with no boolean', () => {
    expect(audit.parseStoredVerdicts({ nope: { ok: true }, [KEY]: { ok: 'yes' } })).toEqual({})
  })

  it('answers an empty map for anything that is not an object', () => {
    for (const v of [null, undefined, 'x', 3, [1, 2]]) expect(audit.parseStoredVerdicts(v)).toEqual({})
  })
})

describe('anchorFor', () => {
  const anchor = { at: '2026-09-14T09:00:00.000Z', digest: 'd', heads: [{ chain_key: KEY, last_id: '41', last_hash: 'h41' }, { chain_key: audit.PLATFORM_CHAIN_KEY, last_id: null, last_hash: 'h0' }] }

  it('finds the chain’s entry whatever the case of the key', () => {
    expect(audit.anchorFor(anchor, KEY.toUpperCase())).toEqual({ lastId: '41', lastHash: 'h41' })
  })

  it('is null with no anchor, no entry, or an entry with no row id', () => {
    expect(audit.anchorFor(null, KEY)).toBeNull()
    expect(audit.anchorFor(anchor, '99999999-9999-4999-8999-999999999999')).toBeNull()
    expect(audit.anchorFor(anchor, audit.PLATFORM_CHAIN_KEY)).toBeNull()
  })
})
