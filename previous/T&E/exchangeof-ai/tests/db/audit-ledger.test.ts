/* ADR-05 (the audit chain) and 05 §4.4 (double entry). The two places where the database,
   not the application, is the last line of defence. */
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { verifyChain, type AuditRow } from '../../domain/audit'
import { auditGenesis, testDatabase } from '../helpers/db'
import { makeLedgerAccount, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('audit-ledger')

async function append(tenantId: string | null, prev: string, hash: string, action = 'test.event') {
  return db.migrator`
    INSERT INTO ops.audit_event (tenant_id, action, prev_hash, hash)
    VALUES (${tenantId}, ${action}, ${prev}, ${hash})
    RETURNING id
  `
}

const h = (n: number) => n.toString(16).padStart(64, '0')

describe('the audit chain', () => {
  it('requires the first event to carry sha256(chain_key) as prev_hash', async () => {
    const t = await makeTenant(db)
    const genesis = await auditGenesis(db, t.id)
    expect(genesis).toMatch(/^[0-9a-f]{64}$/)
    await expect(append(t.id, h(1), h(2))).rejects.toThrow(/audit_chain_genesis/)
    await expect(append(t.id, genesis, h(2))).resolves.toBeDefined()
  })

  it('refuses a prev_hash that is not the current head', async () => {
    const t = await makeTenant(db)
    const genesis = await auditGenesis(db, t.id)
    await append(t.id, genesis, h(2))
    await expect(append(t.id, genesis, h(3))).rejects.toThrow(/audit_chain_break/)
    await expect(append(t.id, h(2), h(3))).resolves.toBeDefined()
  })

  it('keeps each tenant chain independent, and the platform chain separate', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    await append(a.id, await auditGenesis(db, a.id), h(10))
    await append(b.id, await auditGenesis(db, b.id), h(20))
    await append(null, await auditGenesis(db, null), h(30))
    const heads = await db.migrator<{ chain_key: string; last_hash: string }[]>`
      SELECT chain_key, last_hash FROM ops.audit_chain_head
       WHERE chain_key IN (${a.id}::uuid, ${b.id}::uuid, core.zero_uuid()) ORDER BY last_hash
    `
    expect(heads).toHaveLength(3)
    expect(heads.map((x) => x.last_hash)).toEqual([h(10), h(20), h(30)])
  })

  it('refuses a tampered UPDATE from every runtime role', async () => {
    const t = await makeTenant(db)
    await append(t.id, await auditGenesis(db, t.id), h(42))
    for (const role of ['app_tenant', 'app_staff', 'app_index', 'app_regulator'] as const) {
      await expect(
        db.as(role, { tenantId: t.id }, async (tx) => {
          await tx`UPDATE ops.audit_event SET detail = '{"tampered":true}'::jsonb`
        }),
      ).rejects.toMatchObject({ code: '42501' })
    }
  })

  it('refuses a hash that is not 64 hex characters', async () => {
    const t = await makeTenant(db)
    await expect(append(t.id, await auditGenesis(db, t.id), 'NOT-A-HASH')).rejects.toMatchObject({
      constraint_name: 'audit_hash_is_hex',
    })
  })
})

describe('the ledger', () => {
  async function entry(currency = 'USD') {
    const [row] = await db.migrator<{ id: string }[]>`
      INSERT INTO ledger.journal_entry (idempotency_key, currency, description)
      VALUES (${`k-${Math.random()}`}, ${currency}, 'test') RETURNING id
    `
    return row.id
  }

  it('balances at COMMIT, not before — the trigger is DEFERRED', async () => {
    const t = await makeTenant(db)
    const a = await makeLedgerAccount(db, t.id, 'buyer_receivable')
    const b = await makeLedgerAccount(db, t.id, 'seller_payable')
    await expect(
      db.migrator.begin(async (tx) => {
        const [e] = await tx<{ id: string }[]>`
          INSERT INTO ledger.journal_entry (idempotency_key, currency, description) VALUES (${`k-${Math.random()}`}, 'USD', 't') RETURNING id
        `
        // Unbalanced here, on purpose: an immediate trigger would make this impossible.
        await tx`INSERT INTO ledger.journal_line (entry_id, account_id, debit, currency) VALUES (${e.id}, ${a}, '100.000000', 'USD')`
        await tx`INSERT INTO ledger.journal_line (entry_id, account_id, credit, currency) VALUES (${e.id}, ${b}, '100.000000', 'USD')`
        return 'committed'
      }),
    ).resolves.toBe('committed')
  })

  it('refuses an unbalanced entry at COMMIT', async () => {
    const t = await makeTenant(db)
    const a = await makeLedgerAccount(db, t.id, 'buyer_receivable')
    const b = await makeLedgerAccount(db, t.id, 'seller_payable')
    await expect(
      db.migrator.begin(async (tx) => {
        const [e] = await tx<{ id: string }[]>`
          INSERT INTO ledger.journal_entry (idempotency_key, currency, description) VALUES (${`k-${Math.random()}`}, 'USD', 't') RETURNING id
        `
        await tx`INSERT INTO ledger.journal_line (entry_id, account_id, debit, currency) VALUES (${e.id}, ${a}, '100.000000', 'USD')`
        await tx`INSERT INTO ledger.journal_line (entry_id, account_id, credit, currency) VALUES (${e.id}, ${b}, '99.000000', 'USD')`
      }),
    ).rejects.toThrow(/journal_unbalanced/)
  })

  it('refuses a line that is both a debit and a credit', async () => {
    const t = await makeTenant(db)
    const a = await makeLedgerAccount(db, t.id, 'fee_receivable')
    const e = await entry()
    await expect(
      db.migrator`INSERT INTO ledger.journal_line (entry_id, account_id, debit, credit, currency) VALUES (${e}, ${a}, '1.000000', '1.000000', 'USD')`,
    ).rejects.toMatchObject({ constraint_name: 'journal_line_debit_xor_credit' })
  })

  it('refuses a cross-currency entry', async () => {
    const t = await makeTenant(db)
    const usd = await makeLedgerAccount(db, t.id, 'buyer_receivable', 'USD')
    const e = await entry('TRY')
    await expect(
      db.migrator`INSERT INTO ledger.journal_line (entry_id, account_id, debit, currency) VALUES (${e}, ${usd}, '1.000000', 'USD')`,
    ).rejects.toThrow(/journal_line_currency/)
  })

  it('refuses a duplicate idempotency key on an entry (Invariant 23)', async () => {
    await db.migrator`INSERT INTO ledger.journal_entry (idempotency_key, currency, description) VALUES ('dupe', 'USD', 'a')`
    await expect(
      db.migrator`INSERT INTO ledger.journal_entry (idempotency_key, currency, description) VALUES ('dupe', 'USD', 'b')`,
    ).rejects.toMatchObject({ constraint_name: 'journal_entry_idempotency_key_key' })
  })
})

describe('four eyes means four eyes', () => {
  it('refuses a self-approval', async () => {
    const u = await makeUser(db)
    await expect(
      db.migrator`
        INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, approved_by, approved_at)
        VALUES ('halt_restore', 'x', ${u}, ${u}, ops.now())
      `,
    ).rejects.toMatchObject({ constraint_name: 'four_eyes_two_people' })
  })

  it('refuses a guarantee-payment four-eyes below the $25,000 threshold', async () => {
    const u = await makeUser(db)
    await expect(
      db.migrator`
        INSERT INTO ops.four_eyes_action (kind, subject_ref, requested_by, amount, currency)
        VALUES ('guarantee_payment_over_25k', 'x', ${u}, '1000.000000', 'USD')
      `,
    ).rejects.toMatchObject({ constraint_name: 'four_eyes_guarantee_threshold' })
  })
})

/* ── Wave 0 T3 (24 Sep 2026): the verifiers read the row the writer hashed ─────────────────

   `/admin/audit` reported 0 of 30 chains intact on an untouched seed, and the nightly
   `audit_verify` would have paged a Sev-1 for each. The writer (`writeAudit`) hashes `at` as
   `clock().iso()` and `ip` as given; the admin verifier and both job reads took `at::text`,
   `ip::text` (`…/32`) and sorted by the TEXT of the id. These run the real writer and the real
   readers against this file's clone: a millisecond instant, a real address, and ids that cross
   a power of ten (where '100' sorts before '98'), so each of the three causes would fail here
   on its own. */
describe('Wave 0 T3 — writeAudit, verifyOneChain, auditVerify and auditShip agree', () => {
  type Mods = {
    audit: typeof import('@/lib/queries/auth/audit')
    admin: typeof import('@/lib/queries/admin/audit')
    jobs: typeof import('@/lib/jobs/audit')
    clock: typeof import('@/lib/clock')
    client: typeof import('@/lib/db/client')
  }
  let m: Mods | null = null
  let shipDir: string | null = null

  async function mods(): Promise<Mods> {
    if (m) return m
    // The application modules read DATABASE_URL when first imported: point it at this file's
    // clone first (same door as tests/db/compliance-jobs.test.ts).
    const u = new URL(process.env.DATABASE_URL as string)
    u.pathname = `/${db.name}`
    process.env.DATABASE_URL = u.toString()
    m = {
      audit: await import('@/lib/queries/auth/audit'),
      admin: await import('@/lib/queries/admin/audit'),
      jobs: await import('@/lib/jobs/audit'),
      clock: await import('@/lib/clock'),
      client: await import('@/lib/db/client'),
    }
    // A millisecond that `at::text` renders as `.123+00` and the writer as `.123Z`.
    m.clock.setClockProvider(() => new m!.clock.FixedClock('2026-09-14T09:00:00.123Z'))
    return m
  }

  afterAll(async () => {
    if (m) {
      m.clock.resetClockProvider()
      await m.client.closeDb()
    }
    if (shipDir) await rm(shipDir, { recursive: true, force: true })
  })

  /** Moves the identity so the next ids straddle a power of ten (…98, 99, 100, 101). */
  async function straddleAPowerOfTen(): Promise<void> {
    const [{ next }] = await db.migrator<{ next: number }[]>`SELECT (coalesce(max(id), 0) + 1)::int AS next FROM ops.audit_event`
    let boundary = 100
    while (boundary - 2 < next) boundary *= 10
    await db.migrator.unsafe(`ALTER TABLE ops.audit_event ALTER COLUMN id RESTART WITH ${boundary - 2}`)
  }

  async function writeFour(tenantId: string): Promise<string[]> {
    const { audit } = await mods()
    const actor = await makeUser(db)
    const ids: string[] = []
    for (let i = 0; i < 4; i++) {
      const id = await audit.writeAudit({
        tenantId,
        actorUserId: actor,
        actorRole: 'ops_admin',
        action: 'test.wave0.audit',
        resource: `tenant:${tenantId}`,
        ip: '203.0.113.7',
        meta: { step: i, note: `event ${i}`, ok: true },
      })
      expect(id, `writeAudit ${i} wrote a row`).not.toBeNull()
      ids.push(id!)
    }
    return ids
  }

  const session = (userId: string) => ({ userId, role: 'ops_admin', tenantId: null, orgType: 'te_staff' }) as never

  /* SECURITY-R2 SEC2-040: `FOR UPDATE` on a chain's head locks nothing while the chain has no head,
     so two first events both hashed from the genesis and the second insert of the head failed
     23505 — its row logged and dropped. The writer now takes the chain's advisory lock first, so
     concurrent writers of one chain queue: every row is written and the chain links. */
  async function concurrentFirstEvents(tenantId: string | null, n: number): Promise<(string | null)[]> {
    const { audit } = await mods()
    const actor = await makeUser(db)
    return Promise.all(
      Array.from({ length: n }, (_, i) =>
        audit.writeAudit({ tenantId, actorUserId: actor, actorRole: 'ops_admin', action: 'test.sec2_040.first', resource: 'race:first', meta: { i } }),
      ),
    )
  }

  it('SEC2-040: concurrent first events on a new tenant chain are all written, and the chain links', async () => {
    const { admin } = await mods()
    const t = await makeTenant(db)
    expect(await db.migrator`SELECT 1 FROM ops.audit_chain_head WHERE chain_key = ${t.id}::uuid`).toHaveLength(0)
    const ids = await concurrentFirstEvents(t.id, 8)
    expect(ids.every((id) => id !== null), `ids: ${JSON.stringify(ids)}`).toBe(true)
    expect(new Set(ids).size).toBe(8)
    const verdict = await admin.verifyOneChain(session(await makeUser(db)), t.id)
    expect(verdict).toEqual({ ok: true, events: 8, brokenAt: null, breaks: [] })
  })

  it('SEC2-040: and on the platform chain, the one first event reachable without a precondition', async () => {
    const { admin } = await mods()
    // This clone's platform chain already holds the hand-written row of 'keeps each tenant chain
    // independent'; start it again (superuser, on this file's own clone) so the race is on a chain
    // with no head. It runs before the ship below, so no anchor names the row it removes.
    await db.admin`DELETE FROM ops.audit_chain_head WHERE chain_key = core.zero_uuid()`
    await db.admin`DELETE FROM ops.audit_event WHERE tenant_id IS NULL`
    const ids = await concurrentFirstEvents(null, 8)
    expect(ids.every((id) => id !== null), `ids: ${JSON.stringify(ids)}`).toBe(true)
    const verdict = await admin.verifyOneChain(session(await makeUser(db)), admin.PLATFORM_CHAIN_KEY)
    expect(verdict).toEqual({ ok: true, events: 8, brokenAt: null, breaks: [] })
  })

  it('a chain written by writeAudit verifies on the admin page, in the nightly job and in the ship', async () => {
    const { admin, jobs } = await mods()
    const t = await makeTenant(db)
    await straddleAPowerOfTen()
    const ids = await writeFour(t.id)
    // The ids really do cross a digit boundary, so a text sort would reorder them.
    expect(new Set(ids.map((id) => id.length)).size).toBe(2)

    const verdict = await admin.verifyOneChain(session(await makeUser(db)), t.id)
    // SECURITY-R1 SEC-032: the verdict lists every break (none here) — genesis, head and anchor included.
    expect(verdict).toEqual({ ok: true, events: 4, brokenAt: null, breaks: [] })

    const nightly = await jobs.auditVerify()
    expect(String(nightly.detail.brokenChains ?? '')).not.toContain(t.id)

    shipDir = await mkdtemp(join(tmpdir(), 'audit-ship-'))
    process.env.AUDIT_SHIP_DIR = shipDir
    const shipped = await jobs.auditShip()
    // The high-water mark is the highest id, not the lexicographically last one.
    const [{ max }] = await db.migrator<{ max: string }[]>`SELECT max(id)::text AS max FROM ops.audit_event`
    expect(shipped.detail.lastId).toBe(max)
    const file = (await readdir(shipDir)).find((f) => f.endsWith('.jsonl'))!
    const lines = (await readFile(join(shipDir, file), 'utf8')).trim().split('\n').map((l) => JSON.parse(l) as AuditRow & { id: string })
    const mine = lines.filter((r) => r.tenant_id === t.id)
    expect(mine.map((r) => r.id)).toEqual(ids)
    // Each shipped line is the hashed row itself: re-verifiable with nothing but the file.
    expect(verifyChain(mine).ok).toBe(true)
    // SECURITY-R1 SEC-037: the chain keeps the network, not the machine (IPv4 /24).
    expect(mine[0]!.ip).toBe('203.0.113.0')
    expect(mine[0]!.at).toBe('2026-09-14T09:00:00.123Z')
  })

  it('a tampered detail still breaks the chain, in the row that was tampered with', async () => {
    const { admin, jobs } = await mods()
    const t = await makeTenant(db)
    const ids = await writeFour(t.id)
    await db.admin`UPDATE ops.audit_event SET detail = '{"step":2,"note":"edited","ok":true}'::jsonb WHERE id = ${ids[2]!}::bigint`

    const verdict = await admin.verifyOneChain(session(await makeUser(db)), t.id)
    expect(verdict).toMatchObject({ ok: false, events: 4, brokenAt: 2, breaks: [{ index: 2, reason: 'hash' }] })

    const nightly = await jobs.auditVerify()
    expect(String(nightly.detail.brokenChains ?? '')).toContain(t.id)
  })
})
