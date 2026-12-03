/* lib/jobs/desk-weekly-snapshot.ts · against a real database (Round 4 · Part 2, debt register #66).

   "Last week" beside the Weekly review's transfer and consent figures exists because the Monday job
   saved them. This file runs the real job through the app's own `withStaff` on this file's clone and
   holds what the migration (0305) and the job promise:

     · the job saves the figures the reads can answer under the Monday of the week that just ended;
     · a figure nobody could measure gets NO row — no median with no answered request, no fill rate
       with nothing listed (rule 2: never a zero);
     · a second run in the same week writes nothing and the first reading stands (written once); a
       retry only adds a figure that had no reading the first time;
     · the page's own read (`fridaySheet`) draws the saved week back as "Last week";
     · app_staff can read and insert but not rewrite or delete a saved week; a week that does not
       start on a Monday, and a currency that is not three capitals, are refused by the table.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed before they
   are imported (dynamic imports in beforeAll), as tests/db/desk-handoff-leads.test.ts does. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant } from '../helpers/factories'

const db = testDatabase('deskweekly')
// A Monday, five minutes past midnight: the cron's slot. The week that just ended began 14 Sep.
const EPOCH = '2026-09-21T00:05:00.000Z'
const WEEK = '2026-09-14'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  job: typeof import('@/lib/jobs/desk-weekly-snapshot')
  friday: typeof import('@/lib/queries/desk/friday')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    job: await import('@/lib/jobs/desk-weekly-snapshot'),
    friday: await import('@/lib/queries/desk/friday'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()
})

afterAll(async () => {
  await m?.client.closeDb()
})

async function setClock(iso: string): Promise<void> {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`UPDATE ops.clock_override SET now_at = ${iso} WHERE only_row`
  })
  await m.client.loadClockOverride()
}

type Saved = { figure_code: string; reading: string; currency: string | null; week_start: string }
const saved = () =>
  db.migrator<Saved[]>`
    SELECT figure_code, reading::text, currency, week_start::text FROM desk.weekly_figure ORDER BY figure_code`
const byCode = (rows: Saved[]) => Object.fromEntries(rows.map((r) => [r.figure_code, Number(r.reading)]))

describe('desk_weekly_snapshot — the Monday job saves last week, once', () => {
  it('on an empty market saves the counts as measured zeros and leaves out the median and the fill rate', async () => {
    const first = await m.job.deskWeeklySnapshot()
    expect(first).toMatchObject({ kind: 'desk_weekly_snapshot', detail: { week_start: WEEK } })
    expect(first.changed).toBe(first.examined)

    const rows = await saved()
    expect(rows.every((r) => r.week_start === WEEK && r.currency === null)).toBe(true)
    expect(byCode(rows)).toEqual({
      'market.listings_attested': 0,
      'market.slices_matched': 0,
      'market.slices_consented': 0,
      'market.slices_executed': 0,
      'market.slices_printed': 0,
      'provider.consents_sent': 0,
      'provider.consents_received': 0,
      'provider.closed_slices': 0,
      'provider.providers_with_closed_slice': 0,
    })
    // No answered consent request, nothing listed in the month: unmeasurable, so NO ROW (never a zero).
    expect(rows.map((r) => r.figure_code)).not.toContain('provider.median_days_to_consent')
    expect(rows.map((r) => r.figure_code)).not.toContain('monthly.fill_rate')
  })

  it('a second run in the same week writes nothing: the first reading stands', async () => {
    const before = await saved()
    const second = await m.job.deskWeeklySnapshot()
    expect(second.changed).toBe(0)
    expect(await saved()).toEqual(before)
  })

  it('the Weekly review reads the saved week back: figures saved are measured, figures not saved are the em dash', async () => {
    // Monday 21 Sep, mid-morning: "last week" is 14 Sep and holds the empty market's zeros.
    await setClock('2026-09-21T09:00:00.000Z')
    const sheet = await m.friday.fridaySheet({ userId: '11111111-1111-4111-8111-111111111111', role: 'desk', orgType: 'te_staff', hold: null, impersonatedBy: null } as never)
    expect(sheet.lastWeekFigures?.weekStart).toBe(WEEK)
    expect(sheet.lastWeekFigures?.figures['market.slices_matched']).toMatchObject({ value: '0', quality: 'measured' })
    expect(sheet.lastWeekFigures?.figures['provider.median_days_to_consent']).toMatchObject({ value: null, quality: 'unmeasurable' })
    expect(sheet.lastWeekFigures?.figures['monthly.fill_rate']).toMatchObject({ value: null, quality: 'unmeasurable' })
  })

  it('a retry completes the week without rewriting it: a figure that became measurable is added, the saved ones keep their reading and time', async () => {
    const seller = (await makeTenant(db)).id
    const buyer = (await makeTenant(db)).id
    const rule = await makeInstrumentRule(db)
    const commitment = await makeCommitment(db, seller)
    const listing = await makeListing(db, seller, commitment, rule, { state: 'listed' })
    await db.migrator`UPDATE market.listing SET listed_at = ops.now() WHERE id = ${listing}`
    await makeSlice(db, listing, seller, buyer)
    await db.migrator`REFRESH MATERIALIZED VIEW market.mv_market_five`

    await setClock(EPOCH)
    const before = await saved()
    const retry = await m.job.deskWeeklySnapshot()
    // Only the fill rate had no row; it is measurable now (one listed this month, one matched).
    expect(retry.changed).toBe(1)
    const after = await saved()
    expect(after.filter((r) => r.figure_code !== 'monthly.fill_rate')).toEqual(before)
    expect(byCode(after)['monthly.fill_rate']).toBe(100)
    expect(byCode(after)['market.listings_attested']).toBe(0)
  })

  it('the next week writes its own rows, and the week before is untouched', async () => {
    await setClock('2026-09-28T00:05:00.000Z')
    const run = await m.job.deskWeeklySnapshot()
    expect(run.detail).toMatchObject({ week_start: '2026-09-21' })
    expect(run.changed).toBeGreaterThan(0)

    const all = await saved()
    expect(byCode(all.filter((r) => r.week_start === '2026-09-21'))).toMatchObject({
      'market.listings_attested': 1,
      'market.slices_matched': 1,
      'monthly.fill_rate': 100,
    })
    expect(byCode(all.filter((r) => r.week_start === WEEK))['market.slices_matched']).toBe(0)
  })
})

describe('desk.weekly_figure — the table keeps the ledger honest', () => {
  it('app_staff reads and inserts, and cannot rewrite or delete a saved week', async () => {
    const insert = (code: string) => db.as('app_staff', {}, (tx) => tx`INSERT INTO desk.weekly_figure (week_start, figure_code, reading) VALUES ('2026-08-31', ${code}, 3)`)
    await insert('market.slices_matched')
    expect((await db.as('app_staff', {}, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM desk.weekly_figure WHERE week_start = '2026-08-31'`))[0].n).toBe(1)
    const code = async (p: PromiseLike<unknown>) => ((await p.then(() => null, (e: { code?: string }) => e)) as { code?: string } | null)?.code ?? null
    expect(await code(db.as('app_staff', {}, (tx) => tx`UPDATE desk.weekly_figure SET reading = 99 WHERE week_start = '2026-08-31'`))).toBe('42501')
    expect(await code(db.as('app_staff', {}, (tx) => tx`DELETE FROM desk.weekly_figure WHERE week_start = '2026-08-31'`))).toBe('42501')
    // One reading per figure per week.
    expect(await code(insert('market.slices_matched'))).toBe('23505')
  })

  it('refuses a week that does not start on a Monday and a currency that is not three capitals', async () => {
    const code = async (p: PromiseLike<unknown>) => ((await p.then(() => null, (e: { code?: string }) => e)) as { code?: string } | null)?.code ?? null
    expect(await code(db.migrator`INSERT INTO desk.weekly_figure (week_start, figure_code, reading) VALUES ('2026-09-15', 'x.y', 1)`)).toBe('23514')
    expect(await code(db.migrator`INSERT INTO desk.weekly_figure (week_start, figure_code, reading, currency) VALUES ('2026-09-07', 'x.y', 1, 'usd')`)).toBe('23514')
  })
})
