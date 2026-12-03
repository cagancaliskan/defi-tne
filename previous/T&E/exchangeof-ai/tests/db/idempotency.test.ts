/* Invariant 22 and Invariant 23. Loading a statement twice must not double a bill, and
   submitting an action twice must not collect twice. Both are enforced by a unique index,
   because a rule enforced in application code is a rule that holds until the next caller. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeTenant } from '../helpers/factories'
import { loadUsage, totalCost, type UsageRow } from '../helpers/replay'

const db = testDatabase('idempotency')

function statement(sourceId: string, version = 1): UsageRow[] {
  const base = (n: number, cost: string): UsageRow => ({
    sourceId,
    sourceLineId: `line-${n}`,
    statementVersion: version,
    occurredOn: '2026-09-01',
    provider: 'anthropic',
    model: 'claude-sonnet-x',
    billingClass: 'input_uncached',
    quantity: '1000000',
    unit: 'token',
    cost: cost,
    currency: 'USD',
  })
  return [
    base(1, '3.000000'),
    base(2, '5.000000'),
    // The same line again, inside the same file — providers do this.
    base(2, '5.000000'),
    base(3, '1.500000'),
  ]
}

describe('usage_line replay (Invariant 22)', () => {
  it('adds nothing and moves nothing on the second and third load', async () => {
    const t = await makeTenant(db)

    const first = await loadUsage(db, t.id, statement('src-a'))
    expect(first.rowsIn).toBe(4)
    expect(first.rowsNew).toBe(3) // the duplicate inside the file is refused by the index
    expect(Number(first.costAfter)).toBeCloseTo(9.5, 6)

    const second = await loadUsage(db, t.id, statement('src-a'))
    expect(second.rowsNew).toBe(0)
    expect(second.costDelta).toBe('0.000000')

    const third = await loadUsage(db, t.id, statement('src-a'))
    expect(third.rowsNew).toBe(0)
    expect(third.costDelta).toBe('0.000000')
  })

  it('takes a restatement as a new version, and reports only the latest', async () => {
    const t = await makeTenant(db)
    await loadUsage(db, t.id, statement('src-b'))
    expect(Number(await totalCost(db, t.id))).toBeCloseTo(9.5, 6)

    // Statement version 2 restates line-1 at a different cost.
    const restated = statement('src-b', 2).map((r) => (r.sourceLineId === 'line-1' ? { ...r, cost: '4.000000' } : r))
    const load = await loadUsage(db, t.id, restated)
    expect(load.rowsNew).toBe(3)

    // usage_line_current reports one row per natural key, at MAX(statement_version).
    expect(Number(await totalCost(db, t.id))).toBeCloseTo(10.5, 6)

    // And replaying the restatement is still a no-op.
    const again = await loadUsage(db, t.id, restated)
    expect(again.rowsNew).toBe(0)
    expect(again.costDelta).toBe('0.000000')
  })

  it('keeps two tenants with identical source ids apart', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    await loadUsage(db, a.id, statement('same-source'))
    const second = await loadUsage(db, b.id, statement('same-source'))
    expect(second.rowsNew).toBe(3)
  })
})

describe('ops.idempotency_key (Invariant 23)', () => {
  it('refuses a duplicate key', async () => {
    const t = await makeTenant(db)
    await db.migrator`
      INSERT INTO ops.idempotency_key (key, tenant_id, action, response_sha256)
      VALUES ('k-1', ${t.id}, 'settlement.collect', ${'c'.repeat(64)})
    `
    await expect(
      db.migrator`
        INSERT INTO ops.idempotency_key (key, tenant_id, action, response_sha256)
        VALUES ('k-1', ${t.id}, 'settlement.collect', ${'d'.repeat(64)})
      `,
    ).rejects.toMatchObject({ constraint_name: 'idempotency_key_pkey' })
  })

  it('expires 24 hours after it was stored', async () => {
    const t = await makeTenant(db)
    const [row] = await db.migrator<{ hours: number }[]>`
      INSERT INTO ops.idempotency_key (key, tenant_id, action) VALUES ('k-2', ${t.id}, 'x')
      RETURNING extract(epoch FROM (expires_at - created_at)) / 3600 AS hours
    `
    expect(Number(row.hours)).toBe(24)
  })
})

describe('market.payment_event (Invariant 23)', () => {
  it('refuses two payment events with the same idempotency key', async () => {
    const t = await makeTenant(db, { kybTier: 'T2' })
    const b = await makeTenant(db, { kybTier: 'T1' })
    const { makeCommitment, makeInstrumentRule, makeListing, makeSlice } = await import('../helpers/factories')
    const c = await makeCommitment(db, t.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, t.id, c, r, { state: 'listed' })
    const sl = await makeSlice(db, l, t.id, b.id)
    const [s] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency,
                                     payer_tenant_id, payee_tenant_id, funds_collected_at)
      VALUES (${t.id}, ${b.id}, ${l}, ${sl}, '100.000000', 'USD', ${b.id}, ${t.id}, ops.now()) RETURNING id
    `
    await db.migrator`
      INSERT INTO market.payment_event (settlement_id, kind, amount, currency, idempotency_key)
      VALUES (${s.id}, 'collect', '100.000000', 'USD', 'collect-once')
    `
    await expect(
      db.migrator`
        INSERT INTO market.payment_event (settlement_id, kind, amount, currency, idempotency_key)
        VALUES (${s.id}, 'collect', '100.000000', 'USD', 'collect-once')
      `,
    ).rejects.toMatchObject({ constraint_name: 'payment_event_idempotency_key_key' })
  })
})

/* SECURITY-R1 SEC-045 — no bearer report link stays in the idempotency store. 0046 removes what
   the old Register guard already wrote; the guard itself now stores the answer without it
   (tests/actions/register/guard-replay.test.ts). */
describe('0046: stored report links are scrubbed (SEC-045)', () => {
  it('deletes every stored report-generation answer and any answer carrying /r/<uuid>?t=, and nothing else', async () => {
    const t = await makeTenant(db)
    const link = '/r/3f0c2a1e-0000-4000-8000-000000000001?t=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
    await db.migrator`
      INSERT INTO ops.idempotency_key (key, tenant_id, action, response) VALUES
        ('sec045-a', ${t.id}, 'register.report.generate.request', ${db.migrator.json({ status: 'ok', code: 'report_generated', detail: link })}),
        ('sec045-b', ${t.id}, 'some.other.action', ${db.migrator.json({ status: 'ok', detail: `see ${link}` })}),
        ('sec045-c', ${t.id}, 'register.commitment.save.request', ${db.migrator.json({ status: 'ok', code: 'commitment_saved' })})`
    const body = readFileSync(join(process.cwd(), 'db', 'migrations', '0046_ops_hygiene.sql'), 'utf8')
    await db.migrator.unsafe(body)
    const left = await db.migrator<{ key: string }[]>`SELECT key FROM ops.idempotency_key WHERE key LIKE 'sec045-%' ORDER BY key`
    expect(left.map((r) => r.key)).toEqual(['sec045-c'])
    // Idempotent: a second application changes nothing.
    await db.migrator.unsafe(body)
    expect((await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.idempotency_key WHERE key = 'sec045-c'`)[0].n).toBe(1)
  })
})
