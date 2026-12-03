/* scripts/blobs-migrate.ts against a real database (Round 4 · Part 3 · Stage A, lane L7; CONNECT LIST row 3; stage C
   "blob migration"). The pure halves are held by tests/unit/uploads/blobs-migrate.test.ts; this file is the walk on a
   clone whose `mock.blob` holds three sound blobs and three that must never move:

     1  THE DRY RUN, IN PROCESS — `migrateBlobs(sql, null)` reads every row, re-hashes it, counts the sound ones by
        top-level prefix, names each refused one with its reason, and writes nothing;
     2  THE DRY RUN, AS THE OPERATOR RUNS IT — `pnpm tsx scripts/blobs-migrate.ts --dry-run` with the clone as
        DATABASE_MIGRATOR_URL prints exactly the plan and no byte of a document;
     3  THE COPY — on a fake store (no S3 in stage A) every sound blob lands on exactly the key `core.document` would
        hold, a refused blob is never put, and a second run copies nothing (idempotent);
        A chunked-upload part under `tmp/uploads/` is counted and skipped by every mode, never read or copied;
     4  NO MOCK SCHEMA — a database without `mock.blob` (production drops the mock schema) is "nothing to copy". */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { withDatabase } from '../../lib/db/migrate'
import { migrateBlobs, reportLines, type BlobRow } from '../../scripts/blobs-migrate'
import { testDatabase } from '../helpers/db'

const db = testDatabase('blobs_migrate')

const enc = (s: string) => Buffer.from(s, 'utf8')
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

/* The seed: a row is (storage_key, bytes, mime, sha256, byte_size) as adapters/mock/reference.ts writes it. The three
   refused rows are the three ways a stored blob can disagree with its own record. */
const ORDER_FORM = enc('%PDF-1.7 order form')
const USAGE_CSV = enc('occurred_on,provider\n2026-09-01,anthropic\n')
const BASELINE = enc('baseline bytes')
const FORGED = enc('forged bytes')
const SOUND: BlobRow[] = [
  { storage_key: `tenant/t1/order-forms/${sha(ORDER_FORM)}`, sha256: sha(ORDER_FORM), byte_size: ORDER_FORM.byteLength, mime: 'application/pdf' },
  { storage_key: `tenant/t2/usage-csv/${sha(USAGE_CSV)}`, sha256: sha(USAGE_CSV), byte_size: USAGE_CSV.byteLength, mime: 'text/csv' },
  { storage_key: `desk/baseline/${sha(BASELINE)}`, sha256: sha(BASELINE), byte_size: BASELINE.byteLength, mime: 'text/plain' },
]
const LEGACY_KEY = 'desk/baseline/d1.txt'
const FORGED_KEY = `index/x/${sha(BASELINE)}`
const SHORT_KEY = `tenant/t3/order-forms/${sha(ORDER_FORM)}`
const PART = enc('part one of an upload')
const PART_KEY = `tmp/uploads/00000000-0000-4000-8000-000000000001/1/${sha(PART)}`

beforeAll(async () => {
  const bytesOf = (r: BlobRow) => (r.storage_key.startsWith('tenant/t1') ? ORDER_FORM : r.storage_key.startsWith('tenant/t2') ? USAGE_CSV : BASELINE)
  for (const r of SOUND) {
    await db.migrator`INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size) VALUES (${r.storage_key}, ${bytesOf(r)}, ${r.mime}, ${r.sha256}, ${r.byte_size}::bigint)`
  }
  // a key that is not content-addressed (an old hand-named file), bytes forged under a sound record, a size that lies
  await db.migrator`INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size) VALUES (${LEGACY_KEY}, ${BASELINE}, 'text/plain', ${sha(BASELINE)}, ${BASELINE.byteLength}::bigint)`
  await db.migrator`INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size) VALUES (${FORGED_KEY}, ${FORGED}, 'text/plain', ${sha(BASELINE)}, ${FORGED.byteLength}::bigint)`
  await db.migrator`INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size) VALUES (${SHORT_KEY}, ${ORDER_FORM}, 'application/pdf', ${sha(ORDER_FORM)}, ${ORDER_FORM.byteLength + 1}::bigint)`
  // a sound, content-addressed chunked-upload part: S3 expires `tmp/`, so it is never copied
  await db.migrator`INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size) VALUES (${PART_KEY}, ${PART}, 'application/octet-stream', ${sha(PART)}, ${PART.byteLength}::bigint)`
})

const EXPECTED_PLAN = {
  blobs: 3,
  bytes: ORDER_FORM.byteLength + USAGE_CSV.byteLength + BASELINE.byteLength,
  byPrefix: { tenant: { blobs: 2, bytes: ORDER_FORM.byteLength + USAGE_CSV.byteLength }, desk: { blobs: 1, bytes: BASELINE.byteLength } },
  problems: [
    { key: LEGACY_KEY, problem: 'key_not_content_addressed' },
    { key: FORGED_KEY, problem: 'hash_mismatch' },
    { key: SHORT_KEY, problem: 'size_mismatch' },
  ],
}

describe('1 · the dry run reads, checks and writes nothing', () => {
  it('plans the three sound blobs by prefix and refuses the three that disagree with their record', async () => {
    const [before] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM mock.blob`
    const run = await migrateBlobs(db.migrator, null)
    expect(run.hasMock).toBe(true)
    expect(run.copied).toBe(0)
    expect(run.present).toBe(0)
    expect(run.skippedTmp).toBe(1)
    expect({ ...run.plan, problems: [...run.plan.problems].sort((a, b) => a.key.localeCompare(b.key)) })
      .toEqual({ ...EXPECTED_PLAN, problems: [...EXPECTED_PLAN.problems].sort((a, b) => a.key.localeCompare(b.key)) })
    const [after] = await db.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM mock.blob`
    expect(after.n).toBe(before.n)
  })
})

describe('2 · the script as the operator runs it', () => {
  it('`--dry-run` against the clone prints the plan and no byte of a document', () => {
    const clone = withDatabase(process.env.DATABASE_MIGRATOR_URL as string, db.name)
    const out = execFileSync('pnpm', ['exec', 'tsx', join('scripts', 'blobs-migrate.ts'), '--dry-run'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 120_000,
      // Both names, so a `.env` DATABASE_ADMIN_URL cannot point the script at the founder's database.
      env: { ...process.env, DATABASE_ADMIN_URL: clone, DATABASE_MIGRATOR_URL: clone },
    })
    const lines = out.split('\n').filter((l) => l.startsWith('  '))
    expect(lines[0]).toBe(`  blobs-migrate --dry-run: 3 blob(s), ${EXPECTED_PLAN.bytes} byte(s) to the S3 documents bucket`)
    expect(lines).toContain(`    tenant/  2 blob(s)  ${EXPECTED_PLAN.byPrefix.tenant.bytes} byte(s)`)
    expect(lines).toContain(`    desk/  1 blob(s)  ${EXPECTED_PLAN.byPrefix.desk.bytes} byte(s)`)
    expect(lines).toContain('  1 upload part(s) under tmp/ skipped (chunked uploads; never copied)')
    expect(lines).toContain('  3 blob(s) refused (never copied):')
    expect(lines).toContain(`    key_not_content_addressed  ${LEGACY_KEY}`)
    expect(lines).toContain(`    hash_mismatch  ${FORGED_KEY}`)
    expect(lines).toContain(`    size_mismatch  ${SHORT_KEY}`)
    // The tally line belongs to `--execute` alone (the refusal line above says "never copied" and must stay).
    expect(out).not.toMatch(/^\s*copied \d+, already there \d+/m)
    for (const secret of ['%PDF', 'anthropic', 'baseline bytes', 'forged', 'part one']) expect(out).not.toContain(secret)
  })
})

describe('3 · the copy lands key for key and runs twice without harm', () => {
  it('puts every sound blob on its own key, never a refused one, and the second run copies nothing', async () => {
    const objects = new Map<string, Uint8Array>()
    const puts: string[] = []
    const store = {
      async exists(key: string) {
        return objects.has(key)
      },
      async put(prefix: string, bytes: Uint8Array, _mime: string) {
        const storageKey = `${prefix}/${sha(bytes)}`
        puts.push(storageKey)
        objects.set(storageKey, bytes)
        return { storageKey, sha256: sha(bytes), byteSize: bytes.byteLength }
      },
    }
    const first = await migrateBlobs(db.migrator, store)
    expect({ copied: first.copied, present: first.present, blobs: first.plan.blobs, refused: first.plan.problems.length }).toEqual({ copied: 3, present: 0, blobs: 3, refused: 3 })
    expect([...objects.keys()].sort()).toEqual(SOUND.map((r) => r.storage_key).sort())
    for (const r of SOUND) expect(sha(objects.get(r.storage_key)!)).toBe(r.sha256)
    for (const key of [LEGACY_KEY, FORGED_KEY, SHORT_KEY, PART_KEY]) expect(objects.has(key)).toBe(false)

    const second = await migrateBlobs(db.migrator, store)
    expect({ copied: second.copied, present: second.present }).toEqual({ copied: 0, present: 3 })
    expect(puts).toHaveLength(3)
    expect(reportLines(second, true).at(-1)).toBe('  copied 0, already there 3')
  })
})

describe('4 · a database without the mock schema', () => {
  it('is "nothing to copy", in process and in the report', async () => {
    await db.migrator`DROP TABLE mock.blob`
    const run = await migrateBlobs(db.migrator, null)
    expect(run).toEqual({ hasMock: false, plan: { blobs: 0, bytes: 0, byPrefix: {}, problems: [] }, copied: 0, present: 0, skippedTmp: 0 })
    expect(reportLines(run, false)).toEqual(['  blobs-migrate: no mock.blob in this database (production drops the mock schema) — nothing to copy'])
  })
})
