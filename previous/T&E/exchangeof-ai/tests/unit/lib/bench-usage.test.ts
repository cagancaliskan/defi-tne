/* scripts/bench-usage.ts, the parts that need no database: the percentile arithmetic, the partitioning
   rule (debt-register row 6: p95 under 1.5 s -> no partitioning, else monthly range partitions on
   occurred_on), the argument and target guards, the loader's SQL text, and that every statement it times
   is still the application's own (each cited file must still contain the statement's marker). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  BENCH_DATABASE,
  BENCH_THRESHOLD_MS,
  DEFAULT_ROWS,
  INGEST_QUERY,
  INGEST_SQL,
  LOAD_CHUNK,
  QUERIES,
  assertBenchName,
  assertExternalTarget,
  assertLocalTarget,
  chunksOf,
  decide,
  fmtBytes,
  fmtInt,
  fmtMs,
  keepNotes,
  NOTES_MARKER,
  loadSql,
  parseArgs,
  percentile,
  renderReport,
  summarise,
  type BenchRun,
  type Measured,
} from '../../../scripts/bench-usage'

const ROOT = join(__dirname, '..', '..', '..')
const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

describe('percentile and summarise', () => {
  it('is the nearest rank: with 20 samples p95 is the 2nd slowest, p50 the 10th', () => {
    const s = Array.from({ length: 20 }, (_, i) => (i + 1) * 10) // 10..200
    expect(percentile(s, 95)).toBe(190)
    expect(percentile(s, 50)).toBe(100)
    expect(percentile(s, 100)).toBe(200)
    expect(percentile(s, 0)).toBe(10)
  })

  it('does not depend on the order the samples arrive in, and does not sort the caller\'s array', () => {
    const s = [30, 10, 20]
    expect(percentile(s, 50)).toBe(20)
    expect(s).toEqual([30, 10, 20])
  })

  it('one sample is every percentile', () => {
    expect(percentile([42], 95)).toBe(42)
  })

  it('refuses no samples and a percentile outside 0-100', () => {
    expect(() => percentile([], 95)).toThrow(/no samples/)
    expect(() => percentile([1], 101)).toThrow(/0-100/)
    expect(() => percentile([1], -1)).toThrow(/0-100/)
    expect(() => summarise([])).toThrow(/no samples/)
  })

  it('summarises n, min, p50, p95, max and mean', () => {
    const r = summarise([4, 1, 3, 2])
    expect(r).toEqual({ n: 4, min: 1, p50: 2, p95: 4, max: 4, mean: 2.5 })
  })
})

describe('the partitioning rule', () => {
  const m = (id: string, klass: Measured['class'], p95: number): Measured => ({ id, class: klass, p95 })

  it('is 1.5 seconds', () => {
    expect(BENCH_THRESHOLD_MS).toBe(1500)
  })

  it('does not partition when the slowest page is under the threshold', () => {
    const v = decide([m('price', 'page', 400), m('spend', 'page', 1499.9)])
    expect(v.partition).toBe(false)
    expect(v.worstId).toBe('spend')
    expect(v.text).toMatch(/^Do not partition/)
  })

  it('partitions at the threshold exactly and above it (the rule says "under")', () => {
    expect(decide([m('price', 'page', 1500)]).partition).toBe(true)
    const v = decide([m('price', 'page', 200), m('report', 'page', 2600)])
    expect(v.partition).toBe(true)
    expect(v.worstId).toBe('report')
    expect(v.text).toMatch(/^Partition/)
    expect(v.text).toMatch(/monthly range partitions on occurred_on/i)
  })

  it('is decided by pages only: a slow job or a slow upload chunk changes nothing', () => {
    const v = decide([m('price', 'page', 300), m('nightly_usage_agg', 'job', 90_000), m('ingest_chunk', 'write', 9_000)])
    expect(v.partition).toBe(false)
    expect(v.worstId).toBe('price')
  })

  it('takes the threshold as a parameter', () => {
    expect(decide([m('price', 'page', 400)], 300).partition).toBe(true)
  })

  it('refuses to decide with no page measured', () => {
    expect(() => decide([m('digest', 'job', 5)])).toThrow(/no page/)
  })
})

describe('formatting', () => {
  it('writes milliseconds and seconds', () => {
    expect(fmtMs(87.04)).toBe('87.0 ms')
    expect(fmtMs(412.6)).toBe('413 ms')
    expect(fmtMs(1234.5)).toBe('1.23 s')
  })
  it('writes counts and sizes', () => {
    expect(fmtInt(1_000_000)).toBe('1,000,000')
    expect(fmtInt(999)).toBe('999')
    expect(fmtBytes(2048)).toBe('2 KiB')
    expect(fmtBytes(5 * 1024 ** 2)).toBe('5 MiB')
    expect(fmtBytes(3 * 1024 ** 3)).toBe('3.00 GiB')
  })
})

describe('parseArgs', () => {
  it('defaults to one million rows in the scratch database', () => {
    const o = parseArgs([])
    expect(o.rows).toBe(DEFAULT_ROWS)
    expect(o.rows).toBe(1_000_000)
    expect(o.database).toBe(BENCH_DATABASE)
    expect(o.keep).toBe(false)
    expect(o.external).toBe(false)
    expect(o.thresholdMs).toBe(1500)
  })

  it('reads numbers with underscores, paths and flags', () => {
    const o = parseArgs(['--rows', '50_000_000', '--runs', '5', '--report', 'x.md', '--json', 'x.json', '--keep', '--i-know-this-is-a-scratch-branch'])
    expect(o).toMatchObject({ rows: 50_000_000, runs: 5, report: 'x.md', json: 'x.json', keep: true, scratchBranch: true })
  })

  it('--load-only implies --keep', () => {
    expect(parseArgs(['--load-only'])).toMatchObject({ loadOnly: true, keep: true })
    expect(parseArgs([]).loadOnly).toBe(false)
  })

  it('is external when either bench URL is in the environment', () => {
    expect(parseArgs([], { BENCH_DATABASE_URL: 'postgres://x' }).external).toBe(true)
    expect(parseArgs([], {}).external).toBe(false)
  })

  it('refuses an unknown flag, a missing value, a non-number and an out-of-range number', () => {
    expect(() => parseArgs(['--nope'])).toThrow(/unknown argument/)
    expect(() => parseArgs(['--rows'])).toThrow(/whole number/)
    expect(() => parseArgs(['--rows', 'lots'])).toThrow(/whole number/)
    expect(() => parseArgs(['--rows', '10'])).toThrow(/must be/)
    expect(() => parseArgs(['--runs', '1'])).toThrow(/must be/)
    expect(() => parseArgs(['--report'])).toThrow(/needs a path/)
  })
})

describe('the target guards', () => {
  it('accepts only a scratch name ending in _bench', () => {
    expect(() => assertBenchName('exchangeof_ai_bench')).not.toThrow()
    for (const bad of ['exchangeof_ai', 'exchangeof_ai_e2e', 'exchangeof_ai_tpl', 'bench', 'x_bench; drop database y', 'Exchange_bench', '"quoted"_bench', '_bench']) {
      expect(() => assertBenchName(bad), bad).toThrow(/refusing database/)
    }
  })

  const env = {
    DATABASE_URL: 'postgres://app_login:pw@127.0.0.1:5432/exchangeof_ai',
    DATABASE_MIGRATOR_URL: 'postgres://app_migrator:pw@localhost:5432/exchangeof_ai',
    DATABASE_SUPERUSER_URL: 'postgres://postgres:pw@127.0.0.1:5432/exchangeof_ai',
  }

  it('local mode runs on this machine only, and never on a database .env names', () => {
    expect(() => assertLocalTarget('exchangeof_ai_bench', env)).not.toThrow()
    expect(() => assertLocalTarget('exchangeof_ai_bench', { DATABASE_URL: 'postgres://u:p@db.example.com:5432/exchangeof_ai' })).toThrow(/not this machine/)
    expect(() => assertLocalTarget('exchangeof_ai_bench', { DATABASE_URL: 'postgres://u:p@127.0.0.1:5432/exchangeof_ai_bench' })).toThrow(/different one/)
  })

  it('external mode needs both doors, one database, and a _bench name or an explicit say-so', () => {
    const m = 'postgres://m:pw@ep-x.neon.tech/branch_bench'
    const l = 'postgres://l:pw@ep-x.neon.tech/branch_bench'
    expect(assertExternalTarget({ BENCH_DATABASE_MIGRATOR_URL: m, BENCH_DATABASE_URL: l }, false).database).toBe('branch_bench')
    expect(() => assertExternalTarget({ BENCH_DATABASE_URL: l }, false)).toThrow(/BOTH/)
    expect(() => assertExternalTarget({ BENCH_DATABASE_MIGRATOR_URL: m, BENCH_DATABASE_URL: 'postgres://l:pw@h/other_bench' }, false)).toThrow(/different databases/)
    const neon = { BENCH_DATABASE_MIGRATOR_URL: 'postgres://m:pw@h/neondb', BENCH_DATABASE_URL: 'postgres://l:pw@h/neondb' }
    expect(() => assertExternalTarget(neon, false)).toThrow(/does not end in _bench/)
    expect(assertExternalTarget(neon, true).database).toBe('neondb')
  })
})

describe('the loader', () => {
  it('covers 1..rows in order, once each, in chunks of at most LOAD_CHUNK', () => {
    const c = chunksOf(1_000_000)
    expect(c).toEqual([[1, 250_000], [250_001, 500_000], [500_001, 750_000], [750_001, 1_000_000]])
    const odd = chunksOf(10, 4)
    expect(odd).toEqual([[1, 4], [5, 8], [9, 10]])
    expect(chunksOf(1, LOAD_CHUNK)).toEqual([[1, 1]])
    expect(() => chunksOf(0)).toThrow(/positive/)
    expect(() => chunksOf(1.5)).toThrow(/positive/)
  })

  it('writes the range as integers and everything else as a parameter', () => {
    const sql = loadSql(1, 250_000)
    expect(sql).toContain('generate_series(1::bigint, 250000::bigint)')
    for (const p of ['$1::uuid', '$2::uuid[]', '$3::text[]', '$4::date', '$5::int']) expect(sql).toContain(p)
    expect(sql).not.toMatch(/\$6/)
    // no quote-delimited value comes from a caller: the only literals are fixed words
    expect(sql).not.toMatch(/\$\{/)
  })

  it('refuses a range that is not a whole non-negative number (it is interpolated)', () => {
    expect(() => loadSql(-1, 5)).toThrow(/whole number/)
    expect(() => loadSql(1, 5.5)).toThrow(/whole number/)
    expect(() => loadSql(1, Number.NaN)).toThrow(/whole number/)
  })

  it('restates every 34th row as version 2 of the row before it', () => {
    const sql = loadSql(1, 100)
    expect(sql).toContain('CASE WHEN s.g % 34 = 0 THEN 2 ELSE 1 END')
    expect(sql).toContain('CASE WHEN g % 34 = 0 THEN g - 1 ELSE g END AS k')
  })
})

describe('what is timed', () => {
  it('has unique ids and at least one statement each', () => {
    const ids = QUERIES.map((q) => q.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const q of QUERIES) expect(q.statements.length, q.id).toBeGreaterThan(0)
  })

  it('has pages (they decide the rule), jobs and a write path', () => {
    expect(QUERIES.filter((q) => q.class === 'page').length).toBeGreaterThanOrEqual(5)
    expect(QUERIES.some((q) => q.class === 'job')).toBe(true)
    expect(INGEST_QUERY.class).toBe('write')
  })

  it('reads only: nothing a page or a job times writes, drops or alters (a refresh is the one exception)', () => {
    for (const q of QUERIES) {
      for (const s of q.statements) {
        const text = squash(s.sql).toLowerCase()
        if (q.as === 'migrator') {
          expect(text, q.id).toMatch(/^refresh materialized view register\.mv_[a-z_]+$/)
          continue
        }
        expect(text, `${q.id}/${s.label}`).not.toMatch(/\b(insert|update|delete|drop|alter|truncate|create|grant)\b/)
      }
    }
  })

  it('numbers its parameters from $1 and supplies exactly as many arguments as it uses', () => {
    for (const q of QUERIES) {
      for (const s of q.statements) {
        const used = [...s.sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]))
        const top = used.length ? Math.max(...used) : 0
        const given = s.args ? s.args({ today: '2026-10-12' }).length : 0
        expect(given, `${q.id}/${s.label}`).toBe(top)
      }
    }
  })

  it('reads the view the application reads, not the table underneath it', () => {
    for (const q of QUERIES) {
      if (q.as === 'migrator') continue
      for (const s of q.statements) expect(s.sql, `${q.id}/${s.label}`).toMatch(/register\.usage_line_current|register\.provider_account/)
    }
  })

  it("quotes the application's own text: each cited file still holds the statement's marker", () => {
    for (const q of [...QUERIES, INGEST_QUERY]) {
      const src = squash(readFileSync(join(ROOT, q.file), 'utf8'))
      expect(src.includes(squash(q.marker)), `${q.id}: "${q.marker}" is no longer in ${q.file}; re-copy the statement and its source line`).toBe(true)
    }
  })

  it('names a file:line source for every read', () => {
    for (const q of [...QUERIES, INGEST_QUERY]) expect(q.source, q.id).toMatch(/\.(ts|sql):\d+/)
  })

  it('writes a chunk through the same insert the upload does, and rolls it back (its parameters are tenant, account, rows)', () => {
    expect(INGEST_SQL).toContain('jsonb_to_recordset($3::text::jsonb)')
    expect(INGEST_SQL).toContain('on conflict do nothing')
    expect(INGEST_SQL).not.toMatch(/\$4/)
  })
})

describe('the report', () => {
  const stat = (p50: number, p95: number) => ({ n: 20, min: p50 / 2, p50, p95, max: p95 * 1.1, mean: p50 })
  const run = (p95: number): BenchRun => {
    const results = [
      { id: 'price', class: 'page' as const, what: 'Prices page', source: 'lib/queries/register/views.ts:273', runs: 20, firstMs: 900, summary: stat(500, p95), statements: [{ label: 'by model', summary: stat(120, 180) }, { label: 'blended', summary: stat(110, 150) }] },
      { id: 'nightly_usage_agg', class: 'job' as const, what: 'Nightly', source: 'lib/jobs/register.ts:381', runs: 20, firstMs: 9000, summary: stat(8000, 9000), statements: [{ label: 'whole history', summary: stat(8000, 9000) }] },
      { id: 'ingest_chunk', class: 'write' as const, what: 'Upload chunk', source: 'lib/actions/register/ingest.ts:295', runs: 20, firstMs: 80, summary: stat(60, 90), statements: [{ label: 'chunk', summary: stat(60, 90) }] },
    ]
    return {
      database: 'exchangeof_ai_bench',
      mode: 'local',
      rowsRequested: 1_000_000,
      rowsInBigTenant: 1_000_000,
      rowsTotal: 1_020_000,
      days: 365,
      today: '2026-10-12',
      runs: 20,
      warmup: 1,
      loadSeconds: 52.3,
      loadRowsPerSecond: 19_500,
      sizes: { table: 400 * 1024 ** 2, indexes: 200 * 1024 ** 2, total: 600 * 1024 ** 2 },
      postgres: 'PostgreSQL 17.1',
      peakNodeRssBytes: 120 * 1024 ** 2,
      results,
      plan: { id: 'price', label: 'by model', text: 'HashAggregate\n  ->  Seq Scan on usage_line' },
      verdict: decide(results.map((r) => ({ id: r.id, class: r.class, p95: r.summary.p95 }))),
    }
  }

  it('leads with the verdict and carries the three tables, the plan and the caveats', () => {
    const md = renderReport(run(700))
    expect(md).toMatch(/^# Usage-line benchmark/)
    expect(md).toContain('**Do not partition')
    for (const h of ['## Verdict', '## Setup', '## Customer page reads (these decide)', '## Nightly and weekly jobs', '## Upload chunk', '## Statement by statement', '## Plan of the slowest statement', '## What this does not show']) {
      expect(md).toContain(h)
    }
    expect(md).toContain('1,000,000')
    expect(md).toContain('HashAggregate')
  })

  it('says Partition and marks the page that is over', () => {
    const md = renderReport(run(2400))
    expect(md).toContain('**Partition:')
    expect(md).toContain('**over**')
  })

  it('keeps the hand-written tail of the file it rewrites, and only that', () => {
    const fresh = renderReport(run(700))
    const old = `# old\nstale numbers\n\n${NOTES_MARKER}\n\n## Reading\nmine\n`
    const out = keepNotes(fresh, old)
    expect(out.startsWith(fresh.trimEnd())).toBe(true)
    expect(out).toContain('## Reading\nmine')
    expect(out).not.toContain('stale numbers')
    expect(keepNotes(fresh, '# old\nno marker')).toBe(fresh)
    expect(keepNotes(fresh, null)).toBe(fresh)
  })

  it('is the same text for the same run', () => {
    expect(renderReport(run(700))).toBe(renderReport(run(700)))
  })
})
