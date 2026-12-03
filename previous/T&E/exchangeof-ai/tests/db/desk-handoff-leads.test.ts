/* lib/jobs/desk.ts deskHandoffLeads · against a real database (round 3 Stage 1 check).

   The job used to cast the commitment's KIND (`register.commitment_kind`, e.g.
   `reserved_throughput`) to `market.instrument_kind`, so every ≥ $150k USD forecast without a
   seller lead failed the insert (22P02) — `pnpm jobs run all` exited 1 on every seeded database,
   and the daily cron would have failed the same way. The instrument follows the PROVIDER
   (lib/actions/market-seller/rules.ts INSTRUMENT_FOR_PROVIDER); a provider the market does not
   list leaves the column null and the desk still gets the lead.

   The same file runs assertClockCoherent() through the REAL runtime pool: `db` in
   lib/db/client.ts wraps runtimeSql() in drizzle, whose postgres-js driver swaps the timestamp
   parsers for a pass-through — the check must still name its remedy there.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before
   they are imported (dynamic imports in beforeAll), as tests/db/compliance-jobs.test.ts does. */
import { beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeTenant } from '../helpers/factories'

const db = testDatabase('deskhandoff')
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  jobs: typeof import('@/lib/jobs/desk')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    jobs: await import('@/lib/jobs/desk'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
})

async function forecast(tenantId: string, commitmentId: string, p50: string): Promise<void> {
  await db.migrator`
    INSERT INTO register.stranding_forecast (tenant_id, commitment_id, as_of, horizon_days, stranded_p50, currency, quality)
    VALUES (${tenantId}, ${commitmentId}, '2026-09-01', 90, ${p50}, 'USD', 'high')`
}

describe('desk_handoff_leads — a ≥ $150k USD forecast opens one seller lead', () => {
  it('names the instrument from the provider, leaves it null for an unlisted provider, and a second run adds none', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const azure = await makeCommitment(db, seller.id, { provider: 'azure_foundry' })
    const mistral = await makeCommitment(db, seller.id, { provider: 'mistral' })
    const small = await makeCommitment(db, seller.id, { provider: 'openai' })
    await forecast(seller.id, azure, '249571.162425')
    await forecast(seller.id, mistral, '200000')
    await forecast(seller.id, small, '1000')

    const first = await m.jobs.deskHandoffLeads()
    expect(first.changed).toBe(2)

    const leads = await db.migrator<{ commitment_id: string; instrument: string | null; source: string }[]>`
      SELECT commitment_id::text, instrument::text, source FROM desk.lead WHERE tenant_id = ${seller.id} AND side = 'seller'`
    const by = Object.fromEntries(leads.map((l) => [l.commitment_id, l]))
    expect(leads).toHaveLength(2)
    expect(by[azure]).toMatchObject({ instrument: 'azure_ptu', source: 'auto_150k' })
    expect(by[mistral]).toMatchObject({ instrument: null, source: 'auto_150k' })
    expect(by[small]).toBeUndefined()

    const second = await m.jobs.deskHandoffLeads()
    expect(second.changed).toBe(0)
  })
})

describe('assertClockCoherent through the runtime pool (drizzle-wrapped)', () => {
  it('refuses on the real date with ClockIncoherentError and both remedies, not a TypeError', async () => {
    const err = await m.client.assertClockCoherent({ env: { NODE_ENV: 'development', MOCK_CLOCK: '0' } }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(m.client.ClockIncoherentError)
    expect(err).toMatchObject({ code: 'clock_incoherent', overrideAt: EPOCH })
    expect((err as Error).message).toContain('pnpm clock reset')
    expect((err as Error).message).toContain('CONFIRM_DB_RESET=1 pnpm db:reset')
  })
})
