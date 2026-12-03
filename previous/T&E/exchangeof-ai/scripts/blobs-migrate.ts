#!/usr/bin/env tsx
/* `pnpm tsx scripts/blobs-migrate.ts --dry-run` · `… --execute` (Round 4 · Part 3 · Stage A, lane L7; plan "Storage/
   secrets/audit (AWS)": "`scripts/blobs-migrate.ts --dry-run`"; CONNECT LIST row 3; stage C "blob migration").

   Until `ADAPTER_BLOBS=real`, every document's bytes live in `mock.blob` (adapters/mock/reference.ts). Switching the
   adapter does not move them: a `core.document.storage_key` written under the mock would name an object S3 does not
   have. This script copies them, KEY FOR KEY — the mock and the S3 store share the content-addressed rule
   (`<prefix>/<sha256>`), so the copy lands on exactly the key `core.document` already holds and no row is rewritten.

     --dry-run   (the default) reads every `mock.blob` row and reports, per top-level prefix, how many and how many bytes
                 would move; re-hashes every blob against its `sha256` column and against the sha256 its key ends in, and
                 lists any that disagree. Touches no network and writes nothing.
     --execute   the copy. Refused unless `ADAPTER_BLOBS=real`, the S3 names are set (`S3_BUCKET_DOCUMENTS`, and
                 `KMS_KEY_ID_DOCUMENTS` outside the dev MinIO) and `CONFIRM_BLOBS_MIGRATE=1` says so out loud. A blob
                 that fails its hash is skipped and reported, never copied; one that S3 already has is skipped
                 (idempotent: run it again after an interruption).
     Both skip `tmp/` (the chunked-upload parts of lib/uploads/sessions.ts, under `tmp/uploads/<id>/<n>/`): S3 expires
     that prefix by lifecycle and nothing in the mock does, so they are counted and reported, never copied.

   Reads `mock.blob` on the migrator's connection (`DATABASE_ADMIN_URL`, else `DATABASE_MIGRATOR_URL`): the mock schema is
   the migrator's. Prints names, keys, counts and sizes — never a byte of a document. */
import { createHash } from 'node:crypto'

import type { Sql } from 'postgres'

import type { BlobStore } from '../adapters/types'

export type BlobRow = { storage_key: string; sha256: string; byte_size: number; mime: string }

export type BlobCheck = { key: string; problem: 'hash_mismatch' | 'key_not_content_addressed' | 'size_mismatch' }

export type MigrationPlan = {
  blobs: number
  bytes: number
  byPrefix: Record<string, { blobs: number; bytes: number }>
  problems: BlobCheck[]
}

/** The checks one blob must pass before it may be copied (pure). */
export function checkBlob(row: BlobRow, bytes: Uint8Array): BlobCheck | null {
  const sha = createHash('sha256').update(bytes).digest('hex')
  if (bytes.byteLength !== Number(row.byte_size)) return { key: row.storage_key, problem: 'size_mismatch' }
  if (sha !== row.sha256) return { key: row.storage_key, problem: 'hash_mismatch' }
  const last = row.storage_key.split('/').pop() ?? ''
  if (last !== sha) return { key: row.storage_key, problem: 'key_not_content_addressed' }
  return null
}

/** Fold the rows into the plan the dry run prints (pure). */
export function planOf(rows: readonly (BlobRow & { problem: BlobCheck | null })[]): MigrationPlan {
  const plan: MigrationPlan = { blobs: 0, bytes: 0, byPrefix: {}, problems: [] }
  for (const r of rows) {
    if (r.problem) {
      plan.problems.push(r.problem)
      continue
    }
    const prefix = r.storage_key.split('/')[0] ?? ''
    const p = (plan.byPrefix[prefix] ??= { blobs: 0, bytes: 0 })
    p.blobs++
    p.bytes += Number(r.byte_size)
    plan.blobs++
    plan.bytes += Number(r.byte_size)
  }
  return plan
}

/** Why `--execute` may not run here, or null (pure; names variables, never values). */
export function executeRefusal(env: Readonly<Record<string, string | undefined>>): string | null {
  if ((env.ADAPTER_BLOBS ?? '').trim().toLowerCase() !== 'real') return 'set ADAPTER_BLOBS=real: the copy goes to the real store'
  if (!(env.S3_BUCKET_DOCUMENTS ?? '').trim()) return 'S3_BUCKET_DOCUMENTS is not set'
  if (env.CONFIRM_BLOBS_MIGRATE !== '1') return 'set CONFIRM_BLOBS_MIGRATE=1 to copy (an explicit operator act)'
  return null
}

export type MigrationRun = {
  /** False when the database has no `mock.blob` (production drops the mock schema): nothing to copy. */
  hasMock: boolean
  plan: MigrationPlan
  copied: number
  present: number
  /** Blobs under `tmp/` (chunked-upload parts): counted, never read, never copied. */
  skippedTmp: number
}

/** The prefix the walk never copies: chunked-upload parts, which S3's lifecycle expires and the mock never does. */
export const TMP_PREFIX = 'tmp/'

/** The walk itself, on an open migrator connection (tests/db/blobs-migrate.test.ts drives it on a clone). With `store`
 *  null it is the dry run: every row read, re-hashed and checked, nothing written anywhere. With a store it is the copy:
 *  a checked blob the store does not have is put under its own prefix and must land on exactly its key. One blob is in
 *  memory at a time. */
export async function migrateBlobs(sql: Sql, store: Pick<BlobStore, 'exists' | 'put'> | null): Promise<MigrationRun> {
  const [has] = await sql<{ ok: boolean }[]>`SELECT to_regclass('mock.blob') IS NOT NULL AS ok`
  if (!has?.ok) return { hasMock: false, plan: planOf([]), copied: 0, present: 0, skippedTmp: 0 }
  const tmpLike = `${TMP_PREFIX}%`
  const [tmp] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM mock.blob WHERE storage_key LIKE ${tmpLike}`
  const listed = await sql<BlobRow[]>`SELECT storage_key, sha256, byte_size::int AS byte_size, mime FROM mock.blob WHERE storage_key NOT LIKE ${tmpLike} ORDER BY storage_key`
  const checked: (BlobRow & { problem: BlobCheck | null })[] = []
  let copied = 0
  let present = 0
  for (const row of listed) {
    const [b] = await sql<{ bytes: Uint8Array }[]>`SELECT bytes FROM mock.blob WHERE storage_key = ${row.storage_key}`
    const bytes = new Uint8Array(b!.bytes)
    const problem = checkBlob(row, bytes)
    checked.push({ ...row, problem })
    if (!store || problem) continue
    if (await store.exists(row.storage_key)) {
      present++
      continue
    }
    const prefix = row.storage_key.slice(0, row.storage_key.lastIndexOf('/'))
    const put = await store.put(prefix, bytes, row.mime)
    if (put.storageKey !== row.storage_key) throw new Error(`blobs-migrate: ${row.storage_key} landed as ${put.storageKey}; stopping`)
    copied++
  }
  return { hasMock: true, plan: planOf(checked), copied, present, skippedTmp: tmp?.n ?? 0 }
}

/** The lines the script prints: names, keys, counts and sizes — never a byte of a document (pure). */
export function reportLines(run: MigrationRun, execute: boolean): string[] {
  if (!run.hasMock) return ['  blobs-migrate: no mock.blob in this database (production drops the mock schema) — nothing to copy']
  const { plan } = run
  const lines = [`  blobs-migrate ${execute ? '--execute' : '--dry-run'}: ${plan.blobs} blob(s), ${plan.bytes} byte(s) to the S3 documents bucket`]
  for (const [prefix, p] of Object.entries(plan.byPrefix).sort()) lines.push(`    ${prefix}/  ${p.blobs} blob(s)  ${p.bytes} byte(s)`)
  if (run.skippedTmp) lines.push(`  ${run.skippedTmp} upload part(s) under ${TMP_PREFIX} skipped (chunked uploads; never copied)`)
  if (plan.problems.length) {
    lines.push(`  ${plan.problems.length} blob(s) refused (never copied):`)
    for (const p of plan.problems) lines.push(`    ${p.problem}  ${p.key}`)
  }
  if (execute) lines.push(`  copied ${run.copied}, already there ${run.present}`)
  return lines
}

async function main(): Promise<void> {
  await import('dotenv/config')
  const args = process.argv.slice(2)
  const execute = args.includes('--execute')
  if (execute && args.includes('--dry-run')) throw new Error('blobs-migrate: --dry-run and --execute together; choose one')
  if (execute) {
    const why = executeRefusal(process.env)
    if (why) throw new Error(`blobs-migrate: refused — ${why}`)
  }
  const url = (process.env.DATABASE_ADMIN_URL ?? '').trim() || (process.env.DATABASE_MIGRATOR_URL ?? '').trim()
  if (!url) throw new Error('blobs-migrate: DATABASE_ADMIN_URL or DATABASE_MIGRATOR_URL names the database whose mock.blob is copied')
  const { default: postgres } = await import('postgres')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    const store = execute ? (await import('../adapters/real/aws/s3')).createS3Blobs() : null
    const run = await migrateBlobs(sql, store)
    for (const line of reportLines(run, execute)) console.log(line)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

if (process.argv[1] && /blobs-migrate\.ts$/.test(process.argv[1])) {
  main().catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : String(e))
    process.exit(1)
  })
}
