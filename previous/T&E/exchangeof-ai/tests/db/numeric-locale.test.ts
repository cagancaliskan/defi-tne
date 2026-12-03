/* Debt register #15 — NUMERIC text I/O does not follow `lc_numeric`.

   Every money, rate and quantity column in this schema is NUMERIC (numeric(20,6) · (20,10) ·
   (5,4) are 133 of the declarations), and the application exchanges them with Postgres as
   dot-decimal TEXT (postgres.js hands NUMERIC back as a string; the domain parses it). A
   database whose `lc_numeric` is tr_TR.UTF-8 — a Turkish operator's server, or a session that
   sets it — must not change a single byte of that. This file proves it on a real tr_TR.UTF-8
   cluster.

   WHY IT HAS ITS OWN DATABASE. The development image is postgres:17-alpine, which has no glibc
   locales (docs/adr/0002-deviations.md), so `SET lc_numeric = 'tr_TR.UTF-8'` is an error there.
   db/init/tr-locale/Dockerfile builds a Debian postgres:17 with the locale compiled in, and the
   `tr-locale` compose profile serves it on 127.0.0.1:5434:

       docker compose --profile tr-locale up -d --build --wait db-tr
       npx vitest run --config vitest.db.config.ts tests/db/numeric-locale.test.ts
       docker compose --profile tr-locale down db-tr

   SKIP, WITH ITS REASON. When nothing answers on that port (the usual day), or the server has no
   tr_TR.UTF-8 locale, every test below is skipped and one skipped test carries the reason — this file
   never fails because the profile is down, and never touches the shared template or a clone.
   CI runs it for real in the `db-tr-locale` job. TR_LOCALE_DATABASE_URL overrides the address. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import postgres from 'postgres'

const URL_ = process.env.TR_LOCALE_DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5434/exchangeof_ai'
const LOCALE = 'tr_TR.UTF-8'

/* Probe once, at collection time, so `describe.skipIf` can see the answer. Nothing here throws:
   an unreachable server or a missing locale is a reason, not a failure. */
async function probe(): Promise<{ reason: string | null }> {
  const sql = postgres(URL_, { max: 1, prepare: false, connect_timeout: 3, onnotice: () => {} })
  try {
    await sql.unsafe(`SET lc_numeric = '${LOCALE}'`)
    return { reason: null }
  } catch (e) {
    const err = e as { code?: string; message?: string }
    if (err.code === 'ECONNREFUSED' || err.code === 'CONNECT_TIMEOUT' || err.code === 'ENOTFOUND' || err.code === 'ECONNRESET') {
      return { reason: `no Postgres answers at ${new URL(URL_).host} — start the profile: docker compose --profile tr-locale up -d --build --wait db-tr` }
    }
    if (err.code === '22023') return { reason: `the server at ${new URL(URL_).host} has no ${LOCALE} locale (needs db/init/tr-locale/Dockerfile, not postgres:17-alpine)` }
    return { reason: `the tr-locale database is unusable (${err.code ?? 'error'}: ${err.message ?? 'unknown'})` }
  } finally {
    await sql.end({ timeout: 1 }).catch(() => {})
  }
}

const { reason } = await probe()

/* The reason is the test's NAME, so it shows in every reporter, not only in a console. */
describe.skipIf(reason !== null)(`NUMERIC text I/O under lc_numeric = ${LOCALE} (#15)`, () => {
  let sql: ReturnType<typeof postgres>

  beforeAll(async () => {
    // One connection: SET is per session, and the temp table lives in it.
    sql = postgres(URL_, { max: 1, prepare: false, onnotice: () => {} })
    await sql.unsafe(`SET lc_numeric = '${LOCALE}'`)
    // The three widths the schema uses most (db/migrations: numeric(20,6) money, (20,10) rates, (5,4) shares).
    await sql.unsafe(`CREATE TEMP TABLE locale_probe (amount numeric(20,6) NOT NULL, rate numeric(20,10) NOT NULL, share numeric(5,4) NOT NULL)`)
  })

  afterAll(async () => {
    await sql?.end({ timeout: 2 })
  })

  it('is a real tr_TR session: lc_numeric is set and to_char() groups with dots and decimals with commas', async () => {
    const [r] = await sql<{ lc: string; shown: string; data_lc: string }[]>`
      SELECT current_setting('lc_numeric') AS lc,
             to_char(1234567.891::numeric, 'FM9G999G999D99') AS shown,
             (SELECT datctype FROM pg_database WHERE datname = current_database()) AS data_lc`
    expect(r.lc).toBe(LOCALE)
    // The positive control: the locale is live, so everything below is a statement about NUMERIC and not about a C locale.
    expect(r.shown).toBe('1.234.567,89')
    expect(r.data_lc).toBe(LOCALE)
  })

  it('writes NUMERIC as dot-decimal text, whatever the session locale', async () => {
    const [r] = await sql<{ a: string; b: string; c: string; d: string; e: string }[]>`
      SELECT 1234567.891::numeric(20,6)::text AS a,
             (0.0123456789::numeric(20,10))::text AS b,
             (0.5::numeric(5,4))::text AS c,
             sum(x)::text AS d,
             avg(x)::numeric(20,6)::text AS e
        FROM (VALUES (1000.5::numeric), (2000.25::numeric)) v(x)`
    expect(r).toEqual({ a: '1234567.891000', b: '0.0123456789', c: '0.5000', d: '3000.75', e: '1500.375000' })
  })

  it('reads dot-decimal text into NUMERIC and refuses the Turkish comma form', async () => {
    const [ok] = await sql<{ n: string }[]>`SELECT '1234.5'::numeric(20,6)::text AS n`
    expect(ok.n).toBe('1234.500000')
    await expect(sql.unsafe(`SELECT '1234,5'::numeric`)).rejects.toMatchObject({ code: '22P02' })
    // A thousands separator is not NUMERIC syntax either; a locale must not make it so.
    await expect(sql.unsafe(`SELECT '1.234,5'::numeric`)).rejects.toMatchObject({ code: '22P02' })
  })

  it('round-trips the schema widths through a table and a bound parameter without a byte of drift', async () => {
    await sql`INSERT INTO locale_probe (amount, rate, share) VALUES (${'1234567.891'}, ${'0.0123456789'}, ${'0.4999'})`
    const [r] = await sql<{ amount: string; rate: string; share: string }[]>`SELECT amount::text, rate::text, share::text FROM locale_probe`
    expect(r).toEqual({ amount: '1234567.891000', rate: '0.0123456789', share: '0.4999' })
    // postgres.js returns NUMERIC columns as strings; they are dot-decimal too.
    const [raw] = await sql<{ amount: string; rate: string; share: string }[]>`SELECT amount, rate, share FROM locale_probe`
    expect(raw).toEqual({ amount: '1234567.891000', rate: '0.0123456789', share: '0.4999' })
  })

  it('keeps the arithmetic and the JSON form locale-free', async () => {
    const [r] = await sql<{ product: string; rounded: string; j: { v: number }; f: string }[]>`
      SELECT (1234.5::numeric * 0.0123456789::numeric)::text AS product,
             round(2.675::numeric, 2)::text AS rounded,
             jsonb_build_object('v', 1234.5::numeric) AS j,
             (1234.5::float8)::text AS f`
    expect(r.product).toBe('15.24074060205')
    expect(r.rounded).toBe('2.68')
    expect(r.j).toEqual({ v: 1234.5 })
    expect(r.f).toBe('1234.5')
  })
})

/* Declared ONLY when skipping: the CI job fails on the word SKIPPED in the verbose output, and a
   verbose reporter lists skipped tests by name, so a live run must not even register this one. */
if (reason !== null) {
  describe('NUMERIC text I/O under lc_numeric = tr_TR.UTF-8 (#15) — skipped', () => {
    it.skip(`SKIPPED: ${reason}`, () => {})
  })
}
