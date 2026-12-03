/* Round 3, plan "make it real" Part 4a — one clock, not two. On the real date (MOCK_CLOCK≠1)
   `clock()` is the system clock and withSession hands it to SQL as `app.now`, but `ops.now()`
   reads a stored override FIRST; a left-behind `ops.clock_override` row would run SQL on the
   pinned day while TypeScript runs today. `assertClockCoherent()` (lib/db/client.ts — called
   by instrumentation.ts `register()` and scripts/jobs.ts) refuses to start over such a row, and
   `pnpm clock reset` is the remedy it names: it deletes the row as app_staff with app.env = dev
   (scripts/clock.ts → asStaff), which the dev-only trigger allows whatever MOCK_CLOCK says.

   The check reads through the RUNTIME login (app_login, 1202's grant) — the connection the
   server holds at boot — here the clone's, as a plain handle. Through the drizzle-wrapped
   runtime pool itself (whose timestamp parsers are a pass-through): tests/db/desk-handoff-leads.test.ts. */
import { describe, expect, it } from 'vitest'

import { assertClockCoherent, ClockIncoherentError } from '@/lib/db/client'
import { testDatabase } from '../helpers/db'

const db = testDatabase('clock_coherence')

const REAL = { NODE_ENV: 'development', MOCK_CLOCK: '0' }

async function pin(at: string): Promise<void> {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at) VALUES (true, ${at})
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
}

describe('assertClockCoherent', () => {
  it('passes on the real date when there is no override row', async () => {
    await expect(assertClockCoherent({ sql: db.login, env: REAL })).resolves.toBeUndefined()
    await expect(assertClockCoherent({ sql: db.login, env: { NODE_ENV: 'development' } })).resolves.toBeUndefined()
  })

  it('refuses on the real date while an override row exists, naming both remedies', async () => {
    await pin('2026-09-14T09:00:00Z')
    const err = await assertClockCoherent({ sql: db.login, env: REAL }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ClockIncoherentError)
    expect(err).toMatchObject({ code: 'clock_incoherent', overrideAt: '2026-09-14T09:00:00.000Z' })
    expect((err as Error).message).toContain('pnpm clock reset')
    expect((err as Error).message).toContain('CONFIRM_DB_RESET=1 pnpm db:reset')
    // MOCK_CLOCK unset is the real date too.
    await expect(assertClockCoherent({ sql: db.login, env: { NODE_ENV: 'development' } })).rejects.toBeInstanceOf(ClockIncoherentError)
  })

  it('lets the demo clock keep its row, and never checks production', async () => {
    await expect(assertClockCoherent({ sql: db.login, env: { NODE_ENV: 'development', MOCK_CLOCK: '1' } })).resolves.toBeUndefined()
    // The e2e run: `next start` (NODE_ENV=production) with APP_ENV=dev and the demo clock.
    await expect(assertClockCoherent({ sql: db.login, env: { NODE_ENV: 'production', APP_ENV: 'dev', MOCK_CLOCK: '1' } })).resolves.toBeUndefined()
    await expect(assertClockCoherent({ sql: db.login, env: { NODE_ENV: 'production' } })).resolves.toBeUndefined()
    await expect(assertClockCoherent({ sql: db.login, env: { APP_ENV: 'production', MOCK_CLOCK: '0' } })).resolves.toBeUndefined()
  })

  it('`pnpm clock reset` deletes the row as app_staff under app.env = dev, and the check passes again', async () => {
    await pin('2026-09-14T09:00:00Z')
    await db.as('app_staff', { env: 'dev' }, (tx) => tx`DELETE FROM ops.clock_override`)
    const [{ n }] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.clock_override`
    expect(n).toBe(0)
    await expect(assertClockCoherent({ sql: db.login, env: REAL })).resolves.toBeUndefined()
  })

  it('the reset is refused outside dev, so it cannot be aimed at a live database', async () => {
    await pin('2026-09-14T09:00:00Z')
    await expect(db.as('app_staff', { env: 'production' }, (tx) => tx`DELETE FROM ops.clock_override`)).rejects.toMatchObject({ code: '42501' })
    await db.as('app_staff', { env: 'dev' }, (tx) => tx`DELETE FROM ops.clock_override`)
  })

  it('excuses only a missing table (42P01); any other read failure is thrown, never read as "no override" (debt #37)', async () => {
    const noTable = { unsafe: async () => Promise.reject(Object.assign(new Error('relation "ops.clock_override" does not exist'), { code: '42P01' })) }
    await expect(assertClockCoherent({ sql: noTable, env: REAL })).resolves.toBeUndefined()
    const wrapped = { unsafe: async () => Promise.reject(new Error('Failed query', { cause: Object.assign(new Error('no table'), { code: '42P01' }) })) }
    await expect(assertClockCoherent({ sql: wrapped, env: REAL })).resolves.toBeUndefined()
    const broken = { unsafe: async () => Promise.reject(new Error('connection refused')) }
    await expect(assertClockCoherent({ sql: broken, env: REAL })).rejects.toThrow('connection refused')
  })
})
