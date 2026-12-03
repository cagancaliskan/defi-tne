/* lib/queries/register/reports.ts — what Reports' sheets and its "Email me weekly" switch read (W3-L5,
   26 Sep 2026; w3-register.md §4.7, §5.5, W3-D10).

   Pure TypeScript, no database: the register session wrapper hands each read a fake transaction
   that records the SQL it was sent (drizzle's PgDialect) and answers from a queue — the pattern
   of tests/unit/queries/register/spend.test.ts. What is proved:

     · a `?id=` or `?week=` that is not a report id or a date never reaches SQL at all;
     · one report run and one weekly summary are read by a bound parameter, never by text;
     · the weekly summary's recommended action opens the commitment it names: the id the summary
       itself listed first, else a label match that is unique, else nothing (Commitments);
     · a body in a shape this build cannot read is null — never recomputed;
     · "Email me weekly": the person's own row decides both ways; without one, the digest job's
       role rule does, and the read names the person and the organisation as parameters. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type FakeTx = { sql: { sql: string; params: unknown[] }[] }
const h = vi.hoisted(() => ({ txs: [] as FakeTx[], queue: [] as unknown[][] }))
const dialect = new PgDialect()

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

vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const read = async (tx: FakeTx, q: Parameters<PgDialect['sqlToQuery']>[0]) => {
    tx.sql.push(dialect.sqlToQuery(q))
    return h.queue.shift() ?? []
  }
  return {
    ...real,
    asRegisterTenant: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      const tx: FakeTx = { sql: [] }
      h.txs.push(tx)
      return fn(tx)
    },
    rows: read,
    one: async (tx: FakeTx, q: Parameters<PgDialect['sqlToQuery']>[0]) => ((await read(tx, q)) as unknown[])[0] ?? null,
  }
})

import { digestDefault, digestPreference, isRunId, isWeek, reportRunOf, subjectFromBody, weeklySummary } from '@/lib/queries/register/reports'
import { DIGEST_ROLES, DIGEST_SCHEMA, type DigestBody } from '@/lib/report/digest-plan'

const ctx = (role: string) => ({ tenantId: 't-1', userId: 'u-1', orgType: 'customer', role }) as unknown as Parameters<typeof digestPreference>[0]
const RUN = '0b9f7a52-1c1e-4a55-9f1e-2f4c1d0e7a11'
const C1 = '11111111-1111-4111-8111-111111111111'

const body = (over: Partial<DigestBody> = {}): DigestBody => ({
  schema: DIGEST_SCHEMA,
  observedAt: '2026-09-07T05:00:00.000Z',
  weekStart: '2026-08-31',
  weekEnd: '2026-09-06',
  tz: 'Europe/Istanbul',
  tzFallback: false,
  committedTotalUsd: '1410000',
  expiryWallCount90d: 2,
  weekSpend: null,
  topCommitments: [{ commitmentId: C1, label: 'Anthropic enterprise minimum 2026–27', expectedStrandedUsd: '174967', lockDate: null }],
  blendedRateUsdPerMDtok: null,
  blendedRateWowDeltaPct: null,
  panelDecile: null,
  cacheHitRatePct: null,
  reasoningRatioPct: null,
  largestCacheMover: null,
  ingestCompletenessPct: null,
  recommendedAction: { code: 'review_stranding', subject: 'Anthropic enterprise minimum 2026–27' },
  ...over,
})

beforeEach(() => {
  h.txs.length = 0
  h.queue.length = 0
})

describe('what a URL may ask for', () => {
  it('a report id is a UUID and a week is a date; anything else is not read', async () => {
    expect(isRunId(RUN)).toBe(true)
    for (const junk of [undefined, null, '', 'latest', `${RUN}'; drop table register.report_run --`, RUN.slice(1)]) expect(isRunId(junk)).toBe(false)
    expect(isWeek('2026-08-31')).toBe(true)
    for (const junk of [undefined, null, '', '2026-8-31', '31-08-2026', "2026-08-31' or 1=1 --"]) expect(isWeek(junk)).toBe(false)

    expect(await reportRunOf(ctx('owner'), 'latest')).toBeNull()
    expect(await weeklySummary(ctx('owner'), '2026-8-31')).toBeNull()
    expect(h.txs).toHaveLength(0)
  })

  it('one run is read by a bound id, and an id the organisation cannot see is null', async () => {
    expect(await reportRunOf(ctx('owner'), RUN)).toBeNull()
    const [q] = h.txs[0].sql
    expect(q.sql).toContain('from register.report_run rr where rr.id = $1::uuid')
    expect(q.params).toEqual([RUN])
  })
})

describe('the weekly summary sheet', () => {
  it('the recommended action opens the commitment the summary itself listed', () => {
    expect(subjectFromBody(body())).toEqual({ commitmentId: C1, lookUp: null })
  })

  it('a label the list does not hold is looked up; a stopped source and "none" name no commitment', () => {
    expect(subjectFromBody(body({ recommendedAction: { code: 'lock_imminent', subject: 'Azure PTU east' } }))).toEqual({ commitmentId: null, lookUp: 'Azure PTU east' })
    expect(subjectFromBody(body({ recommendedAction: { code: 'fix_ingest', subject: 'openai' } }))).toEqual({ commitmentId: null, lookUp: null })
    expect(subjectFromBody(body({ recommendedAction: { code: 'none', subject: null } }))).toEqual({ commitmentId: null, lookUp: null })
    const twice = body({ topCommitments: [...body().topCommitments, { ...body().topCommitments[0], commitmentId: 'c-2' }] })
    expect(subjectFromBody(twice), 'two listed rows with one label: neither is "that exact" commitment').toEqual({ commitmentId: null, lookUp: null })
  })

  it('reads the stored row by a bound date and resolves the listed id without a second read', async () => {
    h.queue.push([{ week_start: '2026-08-31', scheduled_for: '2026-09-07T05:00:00.000Z', sent_at: '2026-09-07T05:00:02.000Z', body: body() }])
    const s = await weeklySummary(ctx('owner'), '2026-08-31')
    expect(s).toMatchObject({ weekStart: '2026-08-31', sentAt: '2026-09-07T05:00:02.000Z', subjectCommitmentId: C1 })
    expect(s?.body?.committedTotalUsd).toBe('1410000')
    expect(h.txs[0].sql).toHaveLength(1)
    expect(h.txs[0].sql[0].sql).toContain('from register.weekly_digest where week_start = $1::date')
    expect(h.txs[0].sql[0].params).toEqual(['2026-08-31'])
  })

  it('looks a label up by a bound parameter, and only a unique match is "that exact" commitment', async () => {
    const other = body({ recommendedAction: { code: 'lock_imminent', subject: 'Azure PTU east' } })
    h.queue.push([{ week_start: '2026-08-31', scheduled_for: '2026-09-07T05:00:00.000Z', sent_at: null, body: other }], [{ id: 'c-9' }])
    expect((await weeklySummary(ctx('owner'), '2026-08-31'))?.subjectCommitmentId).toBe('c-9')
    const lookUp = h.txs[0].sql[1]
    expect(lookUp.sql).toContain('where c.label = $1')
    expect(lookUp.params[0]).toBe('Azure PTU east')

    h.queue.push([{ week_start: '2026-08-31', scheduled_for: '2026-09-07T05:00:00.000Z', sent_at: null, body: other }], [{ id: 'c-9' }, { id: 'c-10' }])
    expect((await weeklySummary(ctx('owner'), '2026-08-31'))?.subjectCommitmentId).toBeNull()
  })

  it('a body this build cannot read is null — the sheet will not recompute what was sent', async () => {
    h.queue.push([{ week_start: '2026-08-31', scheduled_for: '2026-09-07T05:00:00.000Z', sent_at: null, body: { schema: 'weekly-digest-v0' } }])
    const s = await weeklySummary(ctx('owner'), '2026-08-31')
    expect(s).toMatchObject({ body: null, subjectCommitmentId: null, sentAt: null })
  })

  it('no stored row is null', async () => {
    expect(await weeklySummary(ctx('owner'), '2026-08-24')).toBeNull()
  })
})

describe('"Email me weekly"', () => {
  it('without a row, the digest job\'s role rule: on for owner, admin, finops and finance', () => {
    for (const role of DIGEST_ROLES) expect(digestDefault(role), role).toBe(true)
    for (const role of ['engineer', 'viewer', 'signing_officer', 'buyer_officer', null]) expect(digestDefault(role), String(role)).toBe(false)
  })

  it('the person\'s own row decides, both ways', async () => {
    h.queue.push([{ subscribed: false }])
    expect(await digestPreference(ctx('owner'))).toBe(false)
    h.queue.push([{ subscribed: true }])
    expect(await digestPreference(ctx('engineer'))).toBe(true)
  })

  it('no row falls back to the role, and the read names the organisation and the person', async () => {
    expect(await digestPreference(ctx('finance'))).toBe(true)
    expect(await digestPreference(ctx('engineer'))).toBe(false)
    const [q] = h.txs[0].sql
    expect(q.sql).toContain('from register.digest_preference where tenant_id = $1::uuid and user_id = $2::uuid')
    expect(q.params).toEqual(['t-1', 'u-1'])
  })
})
