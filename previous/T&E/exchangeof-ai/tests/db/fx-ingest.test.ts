/* lib/jobs/fx-ingest.ts · migration 0210 · adapters/real/fx · against a real database (Round 4 · Part 3 · Stage A, lane L6;
   ADR-0017 §3 decision 11; CONNECT LIST row 11).

   The job runs for real on this file's clone through the app's own `withStaff`; only the two DOCUMENTS are handed in —
   the bank's bulletin and the ECB file that tests/contract/{tcmb,ecb}/fixtures recorded — so no endpoint is ever called.
   What it holds:

     · the job files what the bank PUBLISHED (register.fx_observation, once, with the document's hash) and then the RATE OF
       RECORD under the accountant's policy, citing the observation and the policy; a second run files nothing new;
     · the ECB cross-check: inside the tolerance the rate is filed; outside it, or with no ECB figure, NO RATE is filed that
       day and a Sev-3 lands in ops.internal_alert (the mock pager writes the same row the real one will);
     · a rate somebody else filed for the day is never overwritten (the desk's own entry stands);
     · FX_RECORD_KIND / FX_RECORD_DAY change what is filed and under which day; a bad word stops the job;
     · a missed day is caught up (the archive for the weekday, the ECB's 90-day file for its quote);
     · with ADAPTER_FX the mock the job does nothing, with a switch the tier refuses it throws;
     · the table's own rules: observations are append-only, a person never files a rate that cites an observation, the
       job never files a rate with no author and no observation, an observation-backed rate is not edited;
     · the real adapter answers from the rate of record only — never a seed:synthetic rate, never one older than ten days. */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { loadFixture } from '../contract/_harness/fixture'
import { testDatabase } from '../helpers/db'

const db = testDatabase('fxingest')
// 06:30 UTC on Monday 12 Oct: the cron's slot. The latest bulletin is Friday 9 Oct's.
const EPOCH = '2026-10-12T06:30:00.000Z'
const BULLETIN = '2026-10-09'
const PERSON = '00000000-0000-4000-8000-0000000000aa'

const TCMB_XML = loadFixture('tcmb', 'today').interactions[0]!.response.body
const ECB_XML = loadFixture('ecb', 'daily').interactions[0]!.response.body

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mod = {
  client: typeof import('@/lib/db/client')
  job: typeof import('@/lib/jobs/fx-ingest')
  real: typeof import('@/adapters/real/fx')
  mailer: typeof import('@/adapters/mock/mailer')
  factories: typeof import('@/adapters/index')
}
let m: Mod

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    job: await import('@/lib/jobs/fx-ingest'),
    real: await import('@/adapters/real/fx'),
    mailer: await import('@/adapters/mock/mailer'),
    factories: await import('@/adapters/index'),
  }
  const { setMockSql } = await import('@/adapters/mock/db')
  setMockSql(db.login as never)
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

beforeEach(async () => {
  await db.migrator`DELETE FROM register.fx_rate`
  await db.migrator`DELETE FROM register.fx_observation`
  await db.migrator`DELETE FROM ops.internal_alert`
})

// ── the documents: the recorded ones, and variants of them ──────────────────────────────────────────────────────────
const sha = (s: string) => createHash('sha256').update(s).digest('hex')

/** The recorded bulletin, redated and with the dollar's buying figure replaced (the selling figure moves with it). */
function bulletin(opts: { date?: string; no?: string; usdBuying?: string; usdSelling?: string } = {}): string {
  let xml = TCMB_XML
  if (opts.date) {
    const [y, mo, d] = opts.date.split('-')
    xml = xml.replace('Tarih="09.10.2026" Date="10/09/2026"', `Tarih="${d}.${mo}.${y}" Date="${mo}/${d}/${y}"`)
  }
  if (opts.no) xml = xml.replace('Bulten_No="2026/191"', `Bulten_No="${opts.no}"`)
  if (opts.usdBuying) xml = xml.replace('<ForexBuying>49.1274</ForexBuying>', `<ForexBuying>${opts.usdBuying}</ForexBuying>`)
  if (opts.usdSelling) xml = xml.replace('<ForexSelling>49.2160</ForexSelling>', `<ForexSelling>${opts.usdSelling}</ForexSelling>`)
  return xml
}

/** The recorded ECB file, with the given days added before its own (each USD and TRY per euro). */
function ecbWith(extra: { date: string; usd: string; try: string }[] = [], redate?: string): string {
  let xml = ECB_XML
  if (redate) xml = xml.replace("time='2026-10-09'", `time='${redate}'`)
  const days = extra.map((d) => `<Cube time='${d.date}'><Cube currency='USD' rate='${d.usd}'/><Cube currency='TRY' rate='${d.try}'/></Cube>`).join('')
  return days ? xml.replace(/(<Cube time=')/, `${days}$1`) : xml
}

type Calls = string[]
function feedOf(o: { today?: string; archive?: Record<string, string>; ecbDaily?: string; ecbWide?: string; calls?: Calls }) {
  const calls = o.calls ?? []
  const tcmb = (xml: string) => ({ bulletin: m.real.parseTcmbDaily(xml), sha256: sha(xml) })
  return {
    async tcmbToday() {
      calls.push('tcmbToday')
      return tcmb(o.today ?? bulletin())
    },
    async tcmbOn(date: string) {
      calls.push(`tcmbOn:${date}`)
      const xml = o.archive?.[date]
      return xml ? tcmb(xml) : null
    },
    async ecb(window: 'daily' | '90d' | 'all') {
      calls.push(`ecb:${window}`)
      const xml = window === 'daily' ? (o.ecbDaily ?? ECB_XML) : (o.ecbWide ?? o.ecbDaily ?? ECB_XML)
      return { days: m.real.parseEcb(xml), sha256: sha(xml) }
    },
  }
}

const pager = () => m.mailer.createMockPager()

type Rate = { rate_date: string; rate: string; source: string; policy: string | null; source_observation_id: string | null; entered_by: string | null }
const rates = () =>
  db.migrator<Rate[]>`SELECT rate_date::text, rate::text, source, policy, source_observation_id::text, entered_by::text FROM register.fx_rate WHERE base = 'USD' AND quote = 'TRY' ORDER BY rate_date`
const observations = () =>
  db.migrator<{ source: string; kind: string; base: string; quote: string; rate_date: string; rate: string; bulletin_no: string | null; payload_sha256: string }[]>`
    SELECT source, kind, base, quote, rate_date::text, rate::text, bulletin_no, payload_sha256 FROM register.fx_observation ORDER BY source, base, quote, kind, rate_date`
const alerts = () => db.migrator<{ severity: number; title: string; body: string; subject_ref: string | null }[]>`SELECT severity, title, body, subject_ref FROM ops.internal_alert ORDER BY paged_at, title`

describe('fx_ingest — observe, record, cross-check', () => {
  it('files what the bank and the ECB published, then the rate of record under the default policy', async () => {
    const calls: Calls = []
    const out = await m.job.fxIngest({ feed: feedOf({ calls }), pager: pager(), env: {} })
    expect(out).toMatchObject({ kind: 'fx_ingest', examined: 1, changed: 1 })
    expect(out.detail).toMatchObject({ bulletin_date: BULLETIN, policy: 'tcmb/forex_buying/same_day', recorded: BULLETIN, refused: 0, ecb_wide_file: false })

    const obs = await observations()
    // the dollar's and the euro's four figures against the lira, and the ECB's dollar and lira per euro
    expect(obs.filter((o) => o.source === 'tcmb' && o.base === 'USD')).toHaveLength(4)
    expect(obs.filter((o) => o.source === 'tcmb' && o.base === 'EUR')).toHaveLength(4)
    expect(obs.filter((o) => o.source === 'ecb').map((o) => `${o.base}/${o.quote}`)).toEqual(['EUR/TRY', 'EUR/USD'])
    const usdBuying = obs.find((o) => o.source === 'tcmb' && o.base === 'USD' && o.kind === 'forex_buying')!
    expect(usdBuying).toMatchObject({ rate_date: BULLETIN, rate: '49.1274000000', bulletin_no: '2026/191', payload_sha256: sha(bulletin()) })

    const [rate, ...rest] = await rates()
    expect(rest).toEqual([])
    expect(rate).toMatchObject({ rate_date: BULLETIN, rate: '49.1274000000', policy: 'tcmb/forex_buying/same_day', entered_by: null })
    expect(rate!.source).toContain('tcmb forex_buying, bulletin 2026/191 of 2026-10-09')
    expect(rate!.source).toContain('ecb cross-check 2026-10-09 0.0928 %')
    const [cited] = await db.migrator<{ id: string }[]>`SELECT id::text FROM register.fx_observation WHERE source = 'tcmb' AND base = 'USD' AND kind = 'forex_buying'`
    expect(rate!.source_observation_id).toBe(cited!.id)
    expect(await alerts()).toEqual([])
    // the four weekdays before the bulletin were asked of the archive (no bulletin in this feed: nothing to file)
    expect(calls).toEqual(['tcmbToday', 'tcmbOn:2026-10-05', 'tcmbOn:2026-10-06', 'tcmbOn:2026-10-07', 'tcmbOn:2026-10-08', 'ecb:daily'])
    expect(out.detail.no_bulletin).toBe('2026-10-05,2026-10-06,2026-10-07,2026-10-08')
  })

  it('a second run files nothing new: the first reading of every figure stands', async () => {
    await m.job.fxIngest({ feed: feedOf({}), pager: pager(), env: {} })
    const before = { obs: await observations(), rates: await rates() }
    const again = await m.job.fxIngest({ feed: feedOf({}), pager: pager(), env: {} })
    expect(again).toMatchObject({ examined: 1, changed: 0 })
    expect(again.detail).toMatchObject({ observed_new: 0, already_recorded: 1 })
    expect({ obs: await observations(), rates: await rates() }).toEqual(before)
  })

  it('FX_RECORD_KIND=selling files the selling figure; FX_RECORD_DAY=previous_day files it under the next day', async () => {
    await m.job.fxIngest({ feed: feedOf({}), pager: pager(), env: { FX_RECORD_KIND: 'selling', FX_RECORD_DAY: 'previous_day' } })
    const [rate] = await rates()
    expect(rate).toMatchObject({ rate_date: '2026-10-10', rate: '49.2160000000', policy: 'tcmb/forex_selling/previous_day' })
  })

  it('refuses a rate outside the tolerance: no rate that day, and a Sev-3 that says why', async () => {
    const out = await m.job.fxIngest({ feed: feedOf({ today: bulletin({ usdBuying: '52.0000' }) }), pager: pager(), env: {} })
    expect(out).toMatchObject({ examined: 1, changed: 0 })
    expect(out.detail).toMatchObject({ refused: 1, recorded: null })
    expect(await rates()).toEqual([])
    // the observation is still on file: the bank DID publish it
    expect((await observations()).find((o) => o.source === 'tcmb' && o.base === 'USD' && o.kind === 'forex_buying')).toMatchObject({ rate: '52.0000000000' })
    const a = await alerts()
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ severity: 3, title: 'fx.crosscheck_failed', subject_ref: `fx:USD/TRY:${BULLETIN}` })
    expect(a[0]!.body).toMatch(/no USD\/TRY rate of record for 2026-10-09: TCMB forex_buying 52 \(bulletin 2026-10-09\) is 5\.7\d+ % from the ECB-derived 49\.173 \(2026-10-09\), beyond the 1\.5 % tolerance/)
  })

  it('a wider tolerance admits what a narrow one refuses', async () => {
    const feed = () => feedOf({ today: bulletin({ usdBuying: '49.5000' }) }) // 0.66 % from the ECB-derived rate
    await m.job.fxIngest({ feed: feed(), pager: pager(), env: { FX_CROSSCHECK_TOLERANCE_PCT: '0.5' } })
    expect(await rates()).toEqual([])
    expect((await alerts())[0]).toMatchObject({ title: 'fx.crosscheck_failed' })
    await m.job.fxIngest({ feed: feed(), pager: pager(), env: { FX_CROSSCHECK_TOLERANCE_PCT: '1' } })
    expect((await rates())[0]).toMatchObject({ rate_date: BULLETIN, rate: '49.5000000000' })
  })

  it('refuses a day the ECB cannot confirm, asks its wide file first, and files the rate once the ECB has the day', async () => {
    const calls: Calls = []
    // The ECB's daily file is days older than the bulletin, and its 90-day file has nothing nearer either.
    const stale = ecbWith([], '2026-10-01')
    const out = await m.job.fxIngest({ feed: feedOf({ calls, ecbDaily: stale }), pager: pager(), env: {} })
    expect(out.changed).toBe(0)
    expect(out.detail).toMatchObject({ refused: 1, ecb_wide_file: true })
    expect(calls).toContain('ecb:90d')
    expect((await alerts())[0]).toMatchObject({ severity: 3, title: 'fx.crosscheck_unavailable', subject_ref: `fx:USD/TRY:${BULLETIN}` })

    // The next day's run: the ECB's file now carries the day. The undecided bulletin is still in the window, and is filed.
    const fixed = await m.job.fxIngest({ feed: feedOf({ ecbDaily: ECB_XML }), pager: pager(), env: {} })
    expect(fixed.changed).toBe(1)
    expect((await rates())[0]).toMatchObject({ rate_date: BULLETIN, policy: 'tcmb/forex_buying/same_day' })
  })

  it('uses the latest ECB day within four before the bulletin when the ECB published none that day (a TARGET holiday)', async () => {
    const out = await m.job.fxIngest({ feed: feedOf({ ecbDaily: ecbWith([], '2026-10-07') }), pager: pager(), env: {} })
    expect(out.changed).toBe(1)
    expect((await rates())[0]!.source).toContain('ecb cross-check 2026-10-07')
  })

  it('never overwrites a rate somebody already filed for the day: the desk\'s own entry stands', async () => {
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', ${BULLETIN}, 49.2, 'desk: typed by hand')`
    const out = await m.job.fxIngest({ feed: feedOf({}), pager: pager(), env: {} })
    expect(out).toMatchObject({ examined: 1, changed: 0 })
    expect(out.detail).toMatchObject({ already_recorded: 1 })
    const [rate, ...rest] = await rates()
    expect(rest).toEqual([])
    expect(rate).toMatchObject({ rate: '49.2000000000', source: 'desk: typed by hand', policy: null, source_observation_id: null })
  })

  it('catches up a missed weekday from the archive and the ECB\'s 90-day file, oldest first', async () => {
    const calls: Calls = []
    const thursday = bulletin({ date: '2026-10-08', no: '2026/190', usdBuying: '49.0000' })
    const wide = ecbWith([{ date: '2026-10-08', usd: '1.1200', try: '55.0000' }])
    const out = await m.job.fxIngest({ feed: feedOf({ calls, archive: { '2026-10-08': thursday }, ecbWide: wide }), pager: pager(), env: {} })
    expect(out).toMatchObject({ examined: 2, changed: 2 })
    expect(out.detail).toMatchObject({ recorded: '2026-10-08,2026-10-09', ecb_wide_file: true })
    expect((await rates()).map((r) => [r.rate_date, r.rate])).toEqual([['2026-10-08', '49.0000000000'], ['2026-10-09', '49.1274000000']])
    expect(calls).toContain('tcmbOn:2026-10-08')
    expect(calls).not.toContain('tcmbOn:2026-10-09') // the latest bulletin is not asked of the archive again
  })

  it('backfill walks a range through the same steps', async () => {
    const archive = { '2026-10-08': bulletin({ date: '2026-10-08', no: '2026/190' }), '2026-10-09': bulletin() }
    const wide = ecbWith([{ date: '2026-10-08', usd: '1.1200', try: '55.0000' }])
    const out = await m.job.backfillFx({ from: '2026-10-08', to: '2026-10-11' }, { feed: feedOf({ archive, ecbWide: wide }), pager: pager(), env: {} })
    expect(out).toMatchObject({ examined: 2, changed: 2 })
    expect((await rates()).map((r) => r.rate_date)).toEqual(['2026-10-08', '2026-10-09'])
    await expect(m.job.backfillFx({ from: '2026-10-11', to: '2026-10-08' }, { feed: feedOf({}), pager: pager(), env: {} })).rejects.toThrow(RangeError)
  })

  it('stops, loudly, on a policy word it does not know — nothing is fetched or filed', async () => {
    const calls: Calls = []
    await expect(m.job.fxIngest({ feed: feedOf({ calls }), pager: pager(), env: { FX_RECORD_DAY: 'tomorrow' } })).rejects.toThrow(/FX_RECORD_DAY/)
    expect(calls).toEqual([])
    expect(await observations()).toEqual([])
  })

  it('a feed that is down throws, and files nothing', async () => {
    const feed = { ...feedOf({}), tcmbToday: async () => Promise.reject(new Error('www.tcmb.gov.tr unreachable')) }
    await expect(m.job.fxIngest({ feed, pager: pager(), env: {} })).rejects.toThrow(/unreachable/)
    expect(await rates()).toEqual([])
  })
})

describe('fx_ingest — which adapter it reads through', () => {
  it('does nothing while ADAPTER_FX is the mock: it reads no feed and files nothing', async () => {
    for (const env of [{}, { ADAPTER_FX: 'mock' }, { MOCK_FX: '1' }]) {
      const out = await m.job.fxIngest({ env })
      expect(out).toMatchObject({ kind: 'fx_ingest', examined: 0, changed: 0 })
      expect(out.detail.skipped).toMatch(/mock/)
    }
    expect(await observations()).toEqual([])
  })

  it('throws when the tier refuses the switch (staging with ADAPTER_FX unset, a word outside the vocabulary)', async () => {
    await expect(m.job.fxIngest({ env: { APP_ENV: 'staging' } })).rejects.toMatchObject({ reason: 'switch_missing' })
    await expect(m.job.fxIngest({ env: { ADAPTER_FX: 'sandbox' } })).rejects.toMatchObject({ reason: 'switch_invalid' })
  })

  it('a backfill refuses the mock: backfilling synthetic data would be a fabrication', async () => {
    await expect(m.job.backfillFx({ from: '2026-10-01', to: '2026-10-08' }, { env: {} })).rejects.toThrow(/ADAPTER_FX=real/)
  })

  it('is what REAL_FACTORIES.FX.real builds', async () => {
    const make = m.factories.REAL_FACTORIES.FX?.real
    expect(make).toBeTypeOf('function')
    expect(await make!()).toHaveProperty('rate')
  })
})

describe('register.fx_observation and register.fx_rate — the table\'s own rules (0210)', () => {
  async function observe(tx: typeof db.login): Promise<string> {
    const [o] = await tx<{ id: string }[]>`
      INSERT INTO register.fx_observation (source, kind, base, quote, rate_date, rate, bulletin_no, payload_sha256)
      VALUES ('tcmb', 'forex_buying', 'USD', 'TRY', ${BULLETIN}, 49.1274, '2026/191', ${sha('x')}) RETURNING id::text`
    return o!.id
  }

  it('the job\'s session may file an observation and read it, and may not rewrite or delete one', async () => {
    const id = await db.as('app_staff', {}, observe)
    await expect(db.as('app_staff', {}, (tx) => tx`UPDATE register.fx_observation SET rate = 1 WHERE id = ${id}`)).rejects.toThrow(/permission denied/)
    await expect(db.as('app_staff', {}, (tx) => tx`DELETE FROM register.fx_observation WHERE id = ${id}`)).rejects.toThrow(/permission denied/)
    const read = await db.as('app_regulator', {}, (tx) => tx`SELECT id::text FROM register.fx_observation WHERE id = ${id}`)
    expect(read).toHaveLength(1)
  })

  it('a tenant has no grant on the observations', async () => {
    await expect(db.as('app_tenant', { tenantId: '00000000-0000-4000-8000-0000000000bb' }, (tx) => tx`SELECT 1 FROM register.fx_observation`)).rejects.toThrow(/permission denied/)
  })

  it('the table refuses an impossible observation: the ECB with a bank\'s figure, a pair with itself, a zero, a bad hash', async () => {
    const bad = (cols: string) => db.migrator.unsafe(`INSERT INTO register.fx_observation (source, kind, base, quote, rate_date, rate, payload_sha256) VALUES ${cols}`)
    const h = sha('y')
    await expect(bad(`('ecb', 'forex_buying', 'EUR', 'TRY', '${BULLETIN}', 55, '${h}')`)).rejects.toThrow(/fx_observation_kind_of_source/)
    await expect(bad(`('tcmb', 'reference', 'USD', 'TRY', '${BULLETIN}', 49, '${h}')`)).rejects.toThrow(/fx_observation_kind_of_source/)
    await expect(bad(`('tcmb', 'forex_buying', 'USD', 'USD', '${BULLETIN}', 1, '${h}')`)).rejects.toThrow(/fx_observation_pair/)
    await expect(bad(`('tcmb', 'forex_buying', 'USD', 'TRY', '${BULLETIN}', 0, '${h}')`)).rejects.toThrow(/fx_observation_positive/)
    await expect(bad(`('tcmb', 'forex_buying', 'USD', 'TRY', '${BULLETIN}', 49, 'not-a-hash')`)).rejects.toThrow(/payload_sha256/)
  })

  it('a signed-in person never files a rate that cites an observation, by the door or by hand', async () => {
    const id = await db.as('app_staff', {}, observe)
    await expect(db.as('app_staff', { userId: PERSON }, (tx) => tx`SELECT register.fx_file_rate(${id}::uuid, ${BULLETIN}::date, 'tcmb/forex_buying/same_day', 'typed')`)).rejects.toThrow(/rate_of_record_is_the_jobs/)
    await expect(
      db.as('app_staff', { userId: PERSON }, (tx) => tx`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source, source_observation_id, policy) VALUES ('USD', 'TRY', ${BULLETIN}, 49.1274, 'typed', ${id}, 'tcmb/forex_buying/same_day')`),
    ).rejects.toThrow(/rate_of_record_is_the_jobs/)
    expect(await rates()).toEqual([])
  })

  it('a person\'s rate carries no policy tag; a rate with neither author nor observation is refused', async () => {
    await expect(
      db.as('app_staff', { userId: PERSON }, (tx) => tx`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source, policy) VALUES ('USD', 'TRY', ${BULLETIN}, 49, 'typed', 'seed:synthetic')`),
    ).rejects.toThrow(/rate_of_record_is_the_jobs/)
    await expect(
      db.as('app_staff', {}, (tx) => tx`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', ${BULLETIN}, 49, 'nobody')`),
    ).rejects.toThrow(/reference_author_unknown/)
    // and the job cannot cite an observation except through the door
    const id = await db.as('app_staff', {}, observe)
    await expect(
      db.as('app_staff', {}, (tx) => tx`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source, source_observation_id, policy) VALUES ('USD', 'TRY', ${BULLETIN}, 49.1274, 'job', ${id}, 'tcmb/forex_buying/same_day')`),
    ).rejects.toThrow(/reference_author_unknown|rate_of_record_is_the_jobs/)
  })

  it('register.fx_file_rate is a pinned-path definer owned by the migrator, executable by app_staff alone', async () => {
    const [p] = await db.admin<{ definer: boolean; config: string[] | null; owner: string; public_exec: boolean; grantees: string[] }[]>`
      SELECT p.prosecdef AS definer, p.proconfig AS config, pg_get_userbyid(p.proowner) AS owner,
             has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
             coalesce((SELECT array_agg(DISTINCT g.rolname ORDER BY g.rolname) FROM aclexplode(p.proacl) a JOIN pg_roles g ON g.oid = a.grantee
                        WHERE a.privilege_type = 'EXECUTE' AND g.rolname <> 'app_migrator' AND g.rolname LIKE 'app%'), '{}') AS grantees
        FROM pg_proc p WHERE p.oid = 'register.fx_file_rate(uuid,date,text,text)'::regprocedure`
    expect(p).toMatchObject({ definer: true, owner: 'app_migrator', public_exec: false, grantees: ['app_staff'] })
    expect(p!.config).toContain('search_path=pg_catalog, pg_temp')
  })

  it('the door files the observation\'s own value, only the bank\'s, only for its day or the next, and leaves a filed day alone', async () => {
    const id = await db.as('app_staff', {}, observe)
    const file = (tx: typeof db.login, day: string, observation = id) => tx`SELECT register.fx_file_rate(${observation}::uuid, ${day}::date, 'tcmb/forex_buying/same_day', 'job') AS id`
    await expect(db.as('app_staff', {}, (tx) => file(tx, '2026-10-12'))).rejects.toThrow(/rate_of_record_day/)
    await expect(db.as('app_staff', {}, (tx) => file(tx, BULLETIN, '99d95860-eae7-4244-b91f-99ce703f1b97'))).rejects.toThrow(/fx_observation_unknown/)
    const [ecb] = await db.migrator<{ id: string }[]>`
      INSERT INTO register.fx_observation (source, kind, base, quote, rate_date, rate, payload_sha256) VALUES ('ecb', 'reference', 'EUR', 'TRY', ${BULLETIN}, 55.1033, ${sha('z')}) RETURNING id::text`
    await expect(db.as('app_staff', {}, (tx) => file(tx, BULLETIN, ecb!.id))).rejects.toThrow(/rate_of_record_source/)

    const [first] = await db.as('app_staff', {}, (tx) => file(tx, '2026-10-10')) // the next day
    expect(first!.id).toBeTruthy()
    const [again] = await db.as('app_staff', {}, (tx) => file(tx, '2026-10-10'))
    expect(again!.id).toBeNull() // already filed: nothing overwritten
    const [r] = await rates()
    expect(r).toMatchObject({ rate_date: '2026-10-10', rate: '49.1274000000', entered_by: null, policy: 'tcmb/forex_buying/same_day' })
  })

  it('once filed, a cited rate is fixed: neither its value nor its citation can be edited', async () => {
    const id = await db.as('app_staff', {}, observe)
    await db.as('app_staff', {}, (tx) => tx`SELECT register.fx_file_rate(${id}::uuid, ${BULLETIN}::date, 'tcmb/forex_buying/same_day', 'job')`)
    await expect(db.as('app_staff', {}, (tx) => tx`UPDATE register.fx_rate SET rate = 50 WHERE rate_date = ${BULLETIN}`)).rejects.toThrow(/rate_of_record_fixed/)
    await expect(db.as('app_staff', {}, (tx) => tx`UPDATE register.fx_rate SET policy = 'seed:synthetic' WHERE rate_date = ${BULLETIN}`)).rejects.toThrow(/rate_of_record_fixed/)
    await expect(db.as('app_staff', {}, (tx) => tx`UPDATE register.fx_rate SET source_observation_id = NULL WHERE rate_date = ${BULLETIN}`)).rejects.toThrow(/rate_of_record_fixed/)
    // a person's own dated rate stays editable by the desk, as before: only the provenance columns are fenced
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', '2026-10-08', 49, 'desk: typed by hand')`
    await db.as('app_staff', { userId: PERSON }, (tx) => tx`UPDATE register.fx_rate SET rate = 49.1 WHERE rate_date = '2026-10-08'`)
    await expect(db.as('app_staff', { userId: PERSON }, (tx) => tx`UPDATE register.fx_rate SET policy = 'tcmb/forex_buying/same_day' WHERE rate_date = '2026-10-08'`)).rejects.toThrow(/rate_of_record_fixed/)
  })

  it('the table refuses a policy tag it does not know, and a seed rate that cites an observation', async () => {
    const id = await db.as('app_staff', {}, observe)
    await expect(db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source, policy) VALUES ('USD', 'TRY', ${BULLETIN}, 49, 'x', 'Whatever Goes')`).rejects.toThrow(/fx_rate_policy_shape/)
    await expect(db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source, policy, source_observation_id) VALUES ('USD', 'TRY', ${BULLETIN}, 49, 'x', 'seed:synthetic', ${id})`).rejects.toThrow(/fx_rate_observation_has_policy/)
  })
})

describe('the seed\'s random walk is tagged (0210)', () => {
  it('the migration tags rows written before it as seed:synthetic in policy and in source, and leaves a person\'s rows alone', async () => {
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES
      ('USD', 'TRY', '2026-09-01', 41.5, 'mock_fx [EST] — the corpus carries no FX series; deterministic from SEED_RNG'),
      ('USD', 'TRY', '2026-09-02', 41.6, 'desk: typed by hand')`
    const sqlText = readFileSync('db/migrations/0210_fx_observation.sql', 'utf8')
    const update = /UPDATE register\.fx_rate[\s\S]*?;/.exec(sqlText)![0]
    await db.migrator.unsafe(update)
    const rows = await rates()
    expect(rows.map((r) => [r.rate_date, r.policy, r.source.slice(0, 22)])).toEqual([
      ['2026-09-01', 'seed:synthetic', 'seed:synthetic [EST] —'],
      ['2026-09-02', null, 'desk: typed by hand'],
    ])
    await db.migrator.unsafe(update) // idempotent
    expect((await rates())[0]!.source.startsWith('seed:synthetic [EST]')).toBe(true)
  })
})

describe('the real adapter answers from the rate of record only', () => {
  const real = () => m.real.createFx()

  it('never answers from a seed:synthetic rate, which the mock does', async () => {
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source, policy) VALUES ('USD', 'TRY', ${BULLETIN}, 41.5, 'seed:synthetic [EST]', 'seed:synthetic')`
    await expect(real().rate('USD', 'TRY', BULLETIN)).rejects.toMatchObject({ code: 'fx_rate_missing' })
  })

  it('answers the rate of record, and the nearest prior date over a weekend, naming the date it used', async () => {
    await m.job.fxIngest({ feed: feedOf({}), pager: pager(), env: {} })
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source, policy) VALUES ('USD', 'TRY', '2026-10-10', 41.5, 'seed:synthetic [EST]', 'seed:synthetic')`
    const got = await real().rate('USD', 'TRY', '2026-10-11')
    expect(got.rateDate).toBe(BULLETIN)
    expect(got.rate.toString()).toBe('49.1274')
    expect(got.source).toContain('tcmb forex_buying')
  })

  it('answers a desk person\'s dated entry too (it is a named person\'s rate, not a seed)', async () => {
    await db.migrator`INSERT INTO register.fx_rate (base, quote, rate_date, rate, source) VALUES ('USD', 'TRY', ${BULLETIN}, 49.2, 'desk: typed by hand')`
    expect((await real().rate('USD', 'TRY', BULLETIN)).rate.toString()).toBe('49.2')
  })

  it('refuses a rate older than ten days: a missed ingest is not a holiday', async () => {
    await m.job.fxIngest({ feed: feedOf({}), pager: pager(), env: {} })
    expect((await real().rate('USD', 'TRY', '2026-10-19')).rateDate).toBe(BULLETIN)
    await expect(real().rate('USD', 'TRY', '2026-10-20')).rejects.toMatchObject({ code: 'fx_rate_missing' })
    await expect(real().rate('USD', 'TRY', '2026-10-08')).rejects.toMatchObject({ code: 'fx_rate_missing' })
  })
})
