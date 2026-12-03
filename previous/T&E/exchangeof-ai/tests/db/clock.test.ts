/* ADR-17 · one clock. `ops.now()` is the only time source in a default, a CHECK or a
   trigger, so that `pnpm clock advance` moves SQL and TypeScript together and a seeded
   demo is reproducible. The override is dev-only, and the trigger that says so must also
   let the clock be RESET — a BEFORE DELETE trigger returning NEW would cancel the delete. */
import { describe, expect, it } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'

const db = testDatabase('clock')

/** The clock table refuses every write unless app.env is 'dev' — so set it, per transaction. */
async function asDev<T>(fn: (tx: Sql) => Promise<T>): Promise<T> {
  return db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    return fn(tx as unknown as Sql)
  }) as Promise<T>
}

describe('ops.now()', () => {
  it('falls back to wall time with no override and no app.now', async () => {
    const [row] = await db.migrator<{ diff: number }[]>`SELECT abs(extract(epoch FROM (ops.now() - now()))) AS diff`
    expect(Number(row.diff)).toBeLessThan(2)
  })

  it('follows the transaction-local app.now that withSession sets', async () => {
    const at = '2027-03-04T05:06:07.000Z'
    const got = await db.migrator.begin(async (tx) => {
      await tx`SELECT set_config('app.now', ${at}, true)`
      const rows = await tx<{ now_at: Date }[]>`SELECT ops.now() AS now_at`
      return rows[0].now_at.toISOString()
    })
    expect(got).toBe(at)
  })

  it('lets the stored override win over app.now, so the database is authoritative', async () => {
    const stored = '2026-09-14T09:00:00.000Z'
    await asDev(async (tx) => {
      await tx`INSERT INTO ops.clock_override (only_row, now_at) VALUES (true, ${stored})
               ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
    })
    const got = await db.migrator.begin(async (tx) => {
      await tx`SELECT set_config('app.now', '2030-01-01T00:00:00Z', true)`
      const rows = await tx<{ now_at: Date }[]>`SELECT ops.now() AS now_at`
      return rows[0].now_at.toISOString()
    })
    expect(got).toBe(stored)
  })

  it('can be reset — the dev-only trigger does not cancel the DELETE', async () => {
    await asDev(async (tx) => {
      await tx`DELETE FROM ops.clock_override`
    })
    const rows = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.clock_override`
    expect(rows[0].n).toBe(0)
  })

  it('refuses to move outside dev', async () => {
    await expect(
      db.migrator.begin(async (tx) => {
        await tx`SELECT set_config('app.env', 'production', true)`
        await tx`INSERT INTO ops.clock_override (only_row, now_at) VALUES (true, ops.now())`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })

  it('keeps ops.clock_override to a single row by construction', async () => {
    await asDev(async (tx) => {
      await tx`INSERT INTO ops.clock_override (only_row, now_at) VALUES (true, ops.now())
               ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
    })
    await expect(
      asDev(async (tx) => {
        await tx`INSERT INTO ops.clock_override (only_row, now_at) VALUES (false, ops.now())`
      }),
    ).rejects.toMatchObject({ constraint_name: 'clock_override_only_row_check' })
  })
})

describe('business days (integrity.md §5 choice 11)', () => {
  it('skips the weekend', async () => {
    // 2026-09-11 is a Friday; ten business days later is 2026-09-25.
    const [row] = await db.migrator<{ at: Date }[]>`SELECT ops.add_business_days('2026-09-11T12:00:00Z'::timestamptz, 10) AS at`
    expect(row.at.toISOString().slice(0, 10)).toBe('2026-09-25')
  })
})
