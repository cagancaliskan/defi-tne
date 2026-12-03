/* Commitments' two reads against a real database, through the real modules (W3-L1, 26 Sep 2026;
   w3-register.md §4.1, §5.5).

   What a pure test cannot show:
     · `endingByMonthIn` runs in the organisation's own session: another organisation's commitment
       ending in the same month is not in the bar (RLS, Invariant 14), and an umbrella is never
       counted while its member is;
     · `listCommitmentsIn` carries `terms_pending` (0206) as the stored list, and an empty list for a
       record entered in full.
   The application modules read DATABASE_URL at import, so the clone's URLs are installed in the
   environment BEFORE they are imported (the pattern of tests/db/register.test.ts). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { testDatabase } from '../helpers/db'
import { makeCommitment, makeTenant } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

const LABEL = 'commitments_ending'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`
const EPOCH = '2026-09-14T09:00:00.000Z'
const TODAY = '2026-09-14'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

type Mod = {
  sql: typeof import('@/lib/queries/register/sql')
  commitments: typeof import('@/lib/queries/register/commitments')
  ending: typeof import('@/lib/queries/register/ending')
  client: typeof import('@/lib/db/client')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    sql: await import('@/lib/queries/register/sql'),
    commitments: await import('@/lib/queries/register/commitments'),
    ending: await import('@/lib/queries/register/ending'),
    client: await import('@/lib/db/client'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('Commitments against the database', () => {
  it('ending by month: own organisation only, leaves only, US-dollar reference', async () => {
    const a = await makeTenant(db, { kybTier: 'T1' })
    const b = await makeTenant(db, { kybTier: 'T1' })
    await makeCommitment(db, a.id, { endsOn: '2026-10-20', amount: '1000.000000', provider: 'openai' })
    const umbrella = await makeCommitment(db, a.id, { endsOn: '2026-12-31', amount: '600000.000000' })
    const member = await makeCommitment(db, a.id, { endsOn: '2026-11-15', amount: '500.000000' })
    await db.migrator`UPDATE register.commitment SET parent_commitment_id = ${umbrella} WHERE id = ${member}`
    // Another organisation's commitment in the same month is never in this one's bar.
    await makeCommitment(db, b.id, { endsOn: '2026-10-10', amount: '7777.000000' })

    const months = await m.sql.asTenantId(a.id, (tx) => m.ending.endingByMonthIn(tx, TODAY))
    expect(months.map((x) => x.month)).toEqual(m.ending.monthsFrom(TODAY))
    const at = (ym: string) => months.find((x) => x.month === ym)!
    expect(at('2026-10')).toEqual({ month: '2026-10', endsUsd: '1000', usedUsd: '0' })
    expect(at('2026-11').endsUsd).toBe('500')
    expect(at('2026-12').endsUsd).toBe('0')
  })

  it('a commitment carries its stored "Not entered yet" terms, and none when entered in full', async () => {
    const t = await makeTenant(db, { kybTier: 'T1' })
    const pending = await makeCommitment(db, t.id, { verified: false, endsOn: '2027-03-01' })
    const full = await makeCommitment(db, t.id, { verified: false, endsOn: '2027-04-01' })
    await db.migrator`UPDATE register.commitment SET terms_pending = ARRAY['rollover', 'committed_rate']::text[] WHERE id = ${pending}`

    const rows = await m.sql.asTenantId(t.id, (tx) => m.commitments.listCommitmentsIn(tx))
    expect(rows.find((r) => r.id === pending)?.termsPending.sort()).toEqual(['committed_rate', 'rollover'])
    expect(rows.find((r) => r.id === full)?.termsPending).toEqual([])
  })
})
