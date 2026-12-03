/* The TM scans raise no alert on the demo seed that the seed did not write itself (Round 4 ·
   Part 2, debt register #18; lib/jobs/compliance.ts `tmRules`).

   The demo is what the founder and the journeys look at: a scan that fired on it would put an
   unusual-activity alert in compliance's To do and a member in "In review" that no exhibit asked
   for. So the default seed is written on a clone exactly as `pnpm db:seed` writes it (the demo
   clock at its epoch, a child process like tests/db/gate-quarter-buy.test.ts — lib/db/client
   caches its pools per process), the scans run once in this process as the job runs them, and the
   alerts afterwards are the seed's own (Northwind's TM6 key paste, db/seed/register.ts) and no
   other. The gate seed was checked the same way, read-only, while this lane was built. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { epoch } from '../../db/seed/scenario'
import { superuserUrl, withDatabase } from '../../lib/db/migrate'
import { testDatabase } from '../helpers/db'

const db = testDatabase('compliance_tm_seed')

type Mod = {
  client: typeof import('@/lib/db/client')
  jobs: typeof import('@/lib/jobs/compliance')
}
let m: Mod

beforeAll(async () => {
  const on = (name: string) => (process.env[name] ? { [name]: withDatabase(process.env[name] as string, db.name) } : {})
  const clone = {
    ...on('DATABASE_URL'),
    ...on('DATABASE_MIGRATOR_URL'),
    ...on('DATABASE_AUTH_URL'),
    DATABASE_SUPERUSER_URL: withDatabase(superuserUrl(), db.name),
  }
  const at = epoch().toISOString()
  execFileSync('pnpm', ['exec', 'tsx', join('scripts', 'seed.ts')], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 600_000,
    env: { ...process.env, ...clone, SEED_SCENARIO: 'default', MOCK_CLOCK: '1', CLOCK_EPOCH: at },
  })
  Object.assign(process.env, clone, { MOCK_CLOCK: '1', APP_ENV: 'dev' })
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${at}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  m = {
    client: await import('@/lib/db/client'),
    jobs: await import('@/lib/jobs/compliance'),
  }
  await m.client.loadClockOverride()
}, 600_000)

describe('the demo seed and the TM scans', () => {
  it('a tm_rules run over the seeded demo raises nothing: the alerts are the seed’s own', async () => {
    const before = await db.migrator<{ id: string; rule: string }[]>`SELECT id::text, rule::text FROM compliance.tm_alert ORDER BY id`
    const summary = await m.jobs.tmRules()
    const after = await db.migrator<{ id: string; rule: string }[]>`SELECT id::text, rule::text FROM compliance.tm_alert ORDER BY id`
    expect(after).toEqual(before)
    expect(summary.changed).toBe(0)
    expect(summary.detail).toMatchObject({ tm1: 0, tm3: 0, tm4: 0, tm5: 0, tm6: 0, tm7: 0, tm8: 0, tm9: 0 })
  })
})
