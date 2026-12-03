/* The landing counter in the database (1006_landing_daily.sql; Round 3 · Stage 10, lane C; landing
   plan §6). Proven against a real clone of the migrated template, as the application's roles:

     COUNTS     `ops.landing_count(event, locale)` as the signed-out handler calls it (app_staff, no
                person): two views are one row saying two; a band sighting is the same row's other
                count; a second locale is a second row; the next day is a new row;
     REFUSES    an unknown event or locale (22023) and writes nothing;
     HOLDS      a day, a locale and two counts — no identifier, address or agent column; no runtime
                role writes the table directly; app_staff alone may call the function; staff and
                the regulator read, no tenant or index session does;
     READS      ops.v_landing_daily: band reach and the day's sign-ups per landing view;
     THE PATH   the handler (lib/landing/beacon.ts) on this clone: a good beacon counts once and
                takes one token from `landing.beacon:<network>`; a bad one writes nothing at all. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { EPOCH, pointAtClone } from '../actions/auth/ba-harness'
import { testDatabase, type Sql } from '../helpers/db'

const db = testDatabase('landing_beacon')

const DAY = EPOCH.slice(0, 10)
const NEXT_DAY_AT = '2026-09-15T00:30:00.000Z'

async function failure(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? '?'
  }
}

type Row = { day: string; locale: string; views: number; band_seen: number }

const staff = <T>(fn: (tx: Sql) => Promise<T>) => db.as('app_staff', { userId: null }, fn)
const count = (event: string, locale: string) => staff((tx) => tx`SELECT ops.landing_count(${event}, ${locale})`)
const rowsOf = () =>
  db.migrator<Row[]>`SELECT day::text AS day, locale, views, band_seen FROM ops.landing_daily ORDER BY day, locale`

async function setClock(iso: string): Promise<void> {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${iso}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
}

type Mods = {
  beacon: typeof import('@/lib/landing/beacon')
  client: typeof import('@/lib/db/client')
  clock: typeof import('@/lib/clock')
}
let m: Mods

beforeAll(async () => {
  await pointAtClone(db)
  m = { beacon: await import('@/lib/landing/beacon'), client: await import('@/lib/db/client'), clock: await import('@/lib/clock') }
}, 120_000)

afterAll(async () => {
  m?.clock.resetClockProvider()
  await m?.client.closeDb()
})

describe('ops.landing_count — the one writer', () => {
  it('upserts: two views are one row saying two, and a band sighting is its other count', async () => {
    await count('view', 'en')
    await count('view', 'en')
    await count('band', 'en')
    expect(await rowsOf()).toEqual([{ day: DAY, locale: 'en', views: 2, band_seen: 1 }])
  })

  it('counts a second locale in a second row', async () => {
    await count('view', 'tr')
    expect(await rowsOf()).toEqual([
      { day: DAY, locale: 'en', views: 2, band_seen: 1 },
      { day: DAY, locale: 'tr', views: 1, band_seen: 0 },
    ])
  })

  it('refuses an unknown event or locale and writes nothing', async () => {
    const before = await rowsOf()
    expect(await failure(count('click', 'en'))).toBe('22023')
    expect(await failure(count('view', 'de'))).toBe('22023')
    expect(await failure(staff((tx) => tx`SELECT ops.landing_count(${null}, ${'en'})`))).toBe('22023')
    expect(await failure(staff((tx) => tx`SELECT ops.landing_count(${'view'}, ${null})`))).toBe('22023')
    expect(await rowsOf()).toEqual(before)
  })

  it('counts into the business clock\'s UTC day: the next day is a new row', async () => {
    await setClock(NEXT_DAY_AT)
    try {
      await count('view', 'en')
      expect((await rowsOf()).filter((r) => r.day === NEXT_DAY_AT.slice(0, 10))).toEqual([
        { day: NEXT_DAY_AT.slice(0, 10), locale: 'en', views: 1, band_seen: 0 },
      ])
    } finally {
      await setClock(EPOCH)
      await db.migrator`DELETE FROM ops.landing_daily WHERE day = ${NEXT_DAY_AT.slice(0, 10)}::date`
    }
  })
})

describe('what the table holds, and who may touch it', () => {
  it('holds a day, a locale and two counts — no identifier, address or agent', async () => {
    const cols = await db.migrator<{ name: string }[]>`
      SELECT a.attname::text AS name FROM pg_attribute a
       WHERE a.attrelid = 'ops.landing_daily'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`
    expect(cols.map((c) => c.name)).toEqual(['day', 'locale', 'views', 'band_seen'])
  })

  it('lets no runtime role write the table directly — only through the function', async () => {
    expect(await failure(staff((tx) => tx`INSERT INTO ops.landing_daily (day, locale, views) VALUES (${DAY}, 'en', 1000)`))).toBe('42501')
    expect(await failure(staff((tx) => tx`UPDATE ops.landing_daily SET views = 1000`))).toBe('42501')
    expect(await failure(db.as('app_regulator', { userId: null }, (tx) => tx`UPDATE ops.landing_daily SET views = 1000`))).toBe('42501')
    expect(await failure(db.as('app_tenant', { tenantId: null, userId: null }, (tx) => tx`INSERT INTO ops.landing_daily (day, locale) VALUES (${DAY}, 'tr')`))).toBe('42501')
  })

  it('lets app_staff alone call the function; staff and the regulator read, no tenant or index session does', async () => {
    expect(await failure(db.as('app_tenant', { tenantId: null, userId: null }, (tx) => tx`SELECT ops.landing_count('view', 'en')`))).toBe('42501')
    expect(await failure(db.as('app_index', { userId: null }, (tx) => tx`SELECT ops.landing_count('view', 'en')`))).toBe('42501')
    expect(await failure(db.as('app_regulator', { userId: null }, (tx) => tx`SELECT ops.landing_count('view', 'en')`))).toBe('42501')

    const read = (role: 'app_staff' | 'app_regulator') => db.as(role, { userId: null }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.landing_daily`)
    expect((await read('app_staff'))[0]!.n).toBe(2)
    expect((await read('app_regulator'))[0]!.n).toBe(2)
    expect(await failure(db.as('app_tenant', { tenantId: null, userId: null }, (tx) => tx`SELECT * FROM ops.landing_daily`))).toBe('42501')
    expect(await failure(db.as('app_index', { userId: null }, (tx) => tx`SELECT * FROM ops.landing_daily`))).toBe('42501')
    expect(await failure(db.as('app_tenant', { tenantId: null, userId: null }, (tx) => tx`SELECT * FROM ops.v_landing_daily`))).toBe('42501')
  })
})

describe('ops.v_landing_daily — the reader', () => {
  it('gives band reach per locale and the day\'s sign-ups per landing view', async () => {
    // Three applications on the day (and one the day before, which is not counted).
    await db.migrator`
      INSERT INTO core.waitlist_entry (email, requested_at) VALUES
        ('one@reader.example', ${`${DAY}T08:00:00Z`}), ('two@reader.example', ${`${DAY}T12:00:00Z`}),
        ('three@reader.example', ${`${DAY}T23:59:00Z`}), ('before@reader.example', '2026-09-13T23:59:00Z')`
    const view = await db.as('app_staff', { userId: null }, (tx) => tx<{ day: string; locale: string; views: number; band_seen: number; band_reach_pct: string | null; signups: number; signups_per_view: string | null }[]>`
      SELECT day::text AS day, locale, views, band_seen, band_reach_pct::text AS band_reach_pct, signups, signups_per_view::text AS signups_per_view
        FROM ops.v_landing_daily WHERE day = ${DAY}::date ORDER BY locale`)
    // en: 2 views, 1 band → 50.0 %; tr: 1 view, 0 band → 0.0 %. Sign-ups 3 ÷ 3 views that day.
    expect(view).toEqual([
      { day: DAY, locale: 'en', views: 2, band_seen: 1, band_reach_pct: '50.0', signups: 3, signups_per_view: '1.0000' },
      { day: DAY, locale: 'tr', views: 1, band_seen: 0, band_reach_pct: '0.0', signups: 3, signups_per_view: '1.0000' },
    ])
    const [reg] = await db.as('app_regulator', { userId: null }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.v_landing_daily`)
    expect(reg!.n).toBe(2)
  })
})

describe('the handler on this clone (lib/landing/beacon.ts)', () => {
  const post = (body: string, headers: Record<string, string> = {}) =>
    new Request('http://localhost:3000/api/v1/landing/beacon', {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=UTF-8', host: 'localhost:3000', origin: 'http://localhost:3000', 'x-forwarded-for': '203.0.113.9', ...headers },
      body,
    })
  const bucket = () => db.migrator<{ tokens: number }[]>`SELECT tokens FROM ops.rate_limit_bucket WHERE bucket_key = 'landing.beacon:203.0.113.0'`

  it('counts a good beacon once and takes one token from the coarse network\'s bucket', async () => {
    const res = await m.beacon.answerBeacon(post('{"event":"band","locale":"tr"}'))
    expect(res.status).toBe(204)
    expect(res.headers.get('set-cookie')).toBeNull()
    expect((await rowsOf()).find((r) => r.locale === 'tr')).toEqual({ day: DAY, locale: 'tr', views: 1, band_seen: 1 })
    expect(await bucket()).toEqual([{ tokens: 1 }])
  })

  it('writes nothing — no count, no token — for a bad body, a wrong type or another site', async () => {
    const before = await rowsOf()
    for (const req of [
      post('{"event":"view","locale":"tr","id":"x"}'),
      post('{"event":"view"}'),
      post('{"event":"view","locale":"tr"}', { 'content-type': 'application/x-www-form-urlencoded' }),
      post('{"event":"view","locale":"tr"}', { 'sec-fetch-site': 'cross-site' }),
      post('{"event":"view","locale":"tr"}', { origin: 'https://elsewhere.example' }),
      post(`{"event":"view","locale":"tr","pad":"${'x'.repeat(300)}"}`),
    ]) {
      expect((await m.beacon.answerBeacon(req)).status).toBe(204)
    }
    expect(await rowsOf()).toEqual(before)
    expect(await bucket()).toEqual([{ tokens: 1 }])
  })
})
