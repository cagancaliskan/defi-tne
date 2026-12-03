#!/usr/bin/env tsx
/* `pnpm tsx scripts/migration-lint.ts [--pending | --base <git ref> | <file>…]` — EXPAND, THEN CONTRACT (Round 4 · Part 3 ·
   Stage A, lane L8; ADR-0017 §3 decision 13; the deploy workflow runs it before `pnpm db:migrate`).

   A deploy migrates the database first and swaps the code second, so for a few minutes the OLD code runs on the NEW
   schema, and a rollback runs the old code on it for longer. A migration that removes or reshapes something the old
   code uses breaks exactly then. So a deploy may only EXPAND (add tables, nullable or defaulted columns, functions,
   policies, grants, enum values, indexes); a CONTRACT step (drop, rename, retype, tighten) ships in a LATER deploy than
   the expand step that made it safe, and says so on a line of its own:

     -- contract-after: 1019 <why the old code no longer needs it>

   where 1019 is the migration that expanded — which must already be applied to the target (`--pending`) or, given
   files, must not be in the same batch. What counts as a contract statement is CONTRACT_RULES below; the `mock` schema
   is exempt (it stands for systems outside T&E, and production never has it), and so are temporary tables and a table
   the same file creates. A view or function dropped and created again in the same file is a replacement, not a
   contract; so is a policy or a trigger dropped and created again under its name on its table.

   TIGHTEN counts (batch 5 checker): a CHECK, UNIQUE, FOREIGN KEY or EXCLUDE constraint added to a table the file does
   not create (unless `NOT VALID`, which leaves existing rows alone — new writes are still checked, so mark it when the
   running code could write what it refuses), a REVOKE from a runtime role on an object the file does not create, a
   dropped policy and a dropped trigger. Each can refuse a write the running code still makes.

     --pending      the files on disk the target database has not applied (DATABASE_MIGRATOR_URL; ops.schema_migration)
     --base <ref>   the files added or changed since a git ref (CI on a pull request)
     <file>…        exactly these */
import 'dotenv/config'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import postgres from 'postgres'

import { migrationFiles } from '../lib/db/migrate'
import { databaseUrl } from '../lib/db/urls'

export type ContractRule = { id: string; re: RegExp; why: string; when?: (m: RegExpMatchArray) => boolean }

/** The roles the deployed code runs as (db/roles.sql); app_migrator and app_admin only run migrations. */
const RUNTIME_ROLE = /\bapp_(?:login|tenant|staff|compliance|index|regulator|auth)\b/i

/** Statements that take something away from code that may still be running. Matched on SQL with comments removed. */
export const CONTRACT_RULES: readonly ContractRule[] = [
  { id: 'drop_table', re: /\bDROP\s+TABLE\b(?:\s+IF\s+EXISTS)?\s+([\w."]+)/gi, why: 'a table the running code may read or write' },
  { id: 'drop_column', re: /\bDROP\s+COLUMN\b(?:\s+IF\s+EXISTS)?\s+([\w"]+)/gi, why: 'a column the running code may select or insert' },
  { id: 'rename', re: /\bRENAME\s+(?:COLUMN\s+|CONSTRAINT\s+)?(?:[\w"]+\s+)?TO\s+([\w"]+)/gi, why: 'a rename is a drop for the running code' },
  { id: 'alter_type', re: /\bALTER\s+COLUMN\s+([\w"]+)\s+(?:SET\s+DATA\s+)?TYPE\b/gi, why: 'a retyped column can refuse what the running code writes' },
  { id: 'set_not_null', re: /\bALTER\s+COLUMN\s+([\w"]+)\s+SET\s+NOT\s+NULL\b/gi, why: 'the running code may insert without it' },
  {
    id: 'not_null_without_default',
    re: /\bADD\s+COLUMN\b(?:\s+IF\s+NOT\s+EXISTS)?\s+([\w"]+)([^,;]*)/gi,
    when: (m) => /\bNOT\s+NULL\b/i.test(m[2] ?? '') && !/\b(?:DEFAULT|GENERATED)\b/i.test(m[2] ?? ''),
    why: 'the running code inserts rows without the new column',
  },
  { id: 'drop_schema', re: /\bDROP\s+SCHEMA\b(?:\s+IF\s+EXISTS)?\s+([\w"]+)/gi, why: 'a whole schema' },
  { id: 'drop_type', re: /\bDROP\s+TYPE\b(?:\s+IF\s+EXISTS)?\s+([\w."]+)/gi, why: 'a type the running code casts to' },
  { id: 'rename_enum_value', re: /\bRENAME\s+VALUE\s+('[^']*')/gi, why: 'an enum value the running code writes' },
  { id: 'drop_function', re: /\bDROP\s+FUNCTION\b(?:\s+IF\s+EXISTS)?\s+([\w."]+)/gi, why: 'a function the running code calls' },
  { id: 'drop_view', re: /\bDROP\s+(?:MATERIALIZED\s+)?VIEW\b(?:\s+IF\s+EXISTS)?\s+([\w."]+)/gi, why: 'a view the running code reads' },
  {
    id: 'add_constraint',
    re: /\bALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?([\w."]+)[^;]*?\bADD\s+(?:CONSTRAINT\s+[\w"]+\s+)?(?:CHECK|UNIQUE|FOREIGN\s+KEY|EXCLUDE)\b([^;]*)/gi,
    when: (m) => !/\bNOT\s+VALID\b/i.test(m[2] ?? ''),
    why: 'a new constraint can refuse what the running code writes',
  },
  {
    id: 'revoke_runtime',
    re: /\bREVOKE\b[^;]*?\bON\s+(?:TABLE\s+|FUNCTION\s+|SEQUENCE\s+|SCHEMA\s+|ALL\s+(?:TABLES|FUNCTIONS|SEQUENCES)\s+IN\s+SCHEMA\s+)?([\w."]+)[^;]*?\bFROM\b([^;]*)/gi,
    when: (m) => RUNTIME_ROLE.test(m[2] ?? ''),
    why: 'a privilege the running code may use',
  },
  { id: 'drop_policy', re: /\bDROP\s+POLICY\b(?:\s+IF\s+EXISTS)?\s+([\w"]+\s+ON\s+[\w."]+)/gi, why: 'a policy the running code reads or writes through' },
  { id: 'drop_trigger', re: /\bDROP\s+TRIGGER\b(?:\s+IF\s+EXISTS)?\s+([\w"]+\s+ON\s+[\w."]+)/gi, why: 'a trigger the running code relies on' },
]

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Whether the file creates this table, view or sequence itself (the running code cannot know it yet). */
function createdHere(object: string, body: string): boolean {
  const name = object.replace(/\(.*$/, '')
  return new RegExp(`\\bCREATE\\s+(?:TEMP(?:ORARY)?\\s+)?(?:TABLE|SEQUENCE|(?:MATERIALIZED\\s+)?VIEW)\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${esc(name)}\\b`, 'i').test(body)
}

/** Whether a dropped `<name> on <table>` policy or trigger is created again in the same file. */
function recreatedOn(kind: 'POLICY' | 'TRIGGER', object: string, body: string): boolean {
  const [name, table] = object.split(/\s+on\s+/i)
  if (!name || !table) return false
  const head = kind === 'TRIGGER' ? '(?:OR\\s+REPLACE\\s+)?(?:CONSTRAINT\\s+)?TRIGGER' : 'POLICY'
  return new RegExp(`\\bCREATE\\s+${head}\\s+${esc(name)}\\b[^;]*?\\bON\\s+${esc(table)}\\b`, 'i').test(body)
}

export type Finding = { file: string; rule: string; object: string; why: string }

/** SQL with `--` and block comments removed (string literals are left alone; a migration's comments are prose). */
export function stripComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, '')
}

const unquote = (s: string) => s.replace(/"/g, '').toLowerCase()

/** The `-- contract-after: NNNN …` markers a file carries. */
export function contractAfter(sql: string): string[] {
  return [...sql.matchAll(/^--\s*contract-after:\s*(\d{4})\b/gim)].map((m) => m[1]!)
}

/**
 * The contract statements in one migration's text that are not replacements and not in the mock schema. Pure.
 * A file with a `contract-after` marker reports nothing here; `lintBatch` judges the marker.
 */
export function contractStatements(file: string, sql: string): Finding[] {
  const body = stripComments(sql)
  const out: Finding[] = []
  for (const rule of CONTRACT_RULES) {
    for (const m of body.matchAll(rule.re)) {
      const object = unquote(m[1] ?? '')
      if (object === 'mock' || object.startsWith('mock.') || object.startsWith('pg_temp.') || / on (?:mock|pg_temp)\./.test(object)) continue
      // A table this same file creates (a scratch table, a copy) is not one the running code knows.
      if (rule.id === 'drop_table') {
        const created = new RegExp(`\\bCREATE\\s+(?:TEMP(?:ORARY)?\\s+)?TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${object.replace(/\./g, '\\.')}\\b`, 'i')
        if (created.test(body.replace(/"/g, ''))) continue
      }
      // A view, function or materialised view dropped and created again in the same file is a replacement.
      if (rule.id === 'drop_view' || rule.id === 'drop_function') {
        const name = object.replace(/\(.*$/, '')
        const recreate = new RegExp(`\\bCREATE\\s+(?:OR\\s+REPLACE\\s+)?(?:MATERIALIZED\\s+)?(?:VIEW|FUNCTION)\\s+${name.replace(/\./g, '\\.')}\\b`, 'i')
        if (recreate.test(body.replace(/"/g, ''))) continue
      }
      // A constraint added to, or a privilege revoked on, an object this same file creates takes nothing away.
      if ((rule.id === 'add_constraint' || rule.id === 'revoke_runtime') && createdHere(object, body.replace(/"/g, '').toLowerCase())) continue
      // A policy or trigger dropped and created again under its name on its table is a replacement.
      if (rule.id === 'drop_policy' && recreatedOn('POLICY', object, body.replace(/"/g, ''))) continue
      if (rule.id === 'drop_trigger' && recreatedOn('TRIGGER', object, body.replace(/"/g, ''))) continue
      if (rule.when && !rule.when(m)) continue
      out.push({ file, rule: rule.id, object, why: rule.why })
    }
  }
  return out
}

export type BatchVerdict = { problems: string[]; checked: string[] }

/**
 * Judge a batch of migrations about to be applied together. `applied` is what the target already has (for --pending;
 * null when unknown; an EMPTY set is a fresh database, which nothing runs on yet). A contract statement needs a `contract-after` marker naming an expand migration that is applied
 * already, or (when `applied` is unknown) at least not in this batch.
 */
export function lintBatch(files: readonly { file: string; sql: string }[], applied: ReadonlySet<string> | null): BatchVerdict {
  // A database with nothing applied runs no code yet: its first migration run has nothing to break.
  if (applied && applied.size === 0) return { problems: [], checked: files.map((f) => f.file) }
  const problems: string[] = []
  const batch = new Set(files.map((f) => f.file.slice(0, 4)))
  const appliedNumbers = applied ? new Set([...applied].map((f) => f.slice(0, 4))) : null
  for (const { file, sql } of files) {
    const found = contractStatements(file, sql)
    if (!found.length) continue
    const after = contractAfter(sql)
    if (!after.length) {
      for (const f of found) problems.push(`${file}: ${f.rule} ${f.object} — ${f.why}. Ship the expand step first and mark this file \`-- contract-after: NNNN <why>\`.`)
      continue
    }
    for (const n of after) {
      if (batch.has(n)) problems.push(`${file}: contract-after ${n} is in this same deploy — the expand must ship in an earlier one.`)
      else if (appliedNumbers && !appliedNumbers.has(n)) problems.push(`${file}: contract-after ${n} is not applied to the target yet.`)
    }
  }
  return { problems, checked: files.map((f) => f.file) }
}

async function pendingFiles(dir: string): Promise<{ files: string[]; applied: Set<string> }> {
  const sql = postgres(databaseUrl('migrator'), { max: 1, prepare: false, onnotice: () => {} })
  try {
    const exists = await sql<{ r: string | null }[]>`SELECT to_regclass('ops.schema_migration')::text AS r`
    const applied = new Set(exists[0]?.r ? (await sql<{ filename: string }[]>`SELECT filename FROM ops.schema_migration`).map((r) => r.filename) : [])
    return { files: migrationFiles(dir).filter((f) => !applied.has(f)), applied }
  } finally {
    await sql.end({ timeout: 5 })
  }
}

function changedSince(ref: string): string[] {
  if (!/^[\w./~^-]+$/.test(ref)) throw new Error('migration-lint: --base takes a git ref')
  return execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', `${ref}...HEAD`, '--', 'db/migrations'], { encoding: 'utf8' })
    .split('\n')
    .filter((f) => /^db\/migrations\/\d{4}_[a-z0-9_]+\.sql$/.test(f))
    .map((f) => basename(f))
}

async function main(): Promise<void> {
  const dir = join(process.cwd(), 'db', 'migrations')
  const argv = process.argv.slice(2)
  let names: string[]
  let applied: Set<string> | null = null
  if (argv[0] === '--pending') {
    const p = await pendingFiles(dir)
    names = p.files
    applied = p.applied
  } else if (argv[0] === '--base') {
    names = changedSince(argv[1] ?? '')
  } else names = argv.map((f) => basename(f))
  const verdict = lintBatch(names.map((file) => ({ file, sql: readFileSync(join(dir, file), 'utf8') })), applied)
  console.log(`  migration-lint: ${verdict.checked.length} migration(s) checked${verdict.checked.length ? ` (${verdict.checked.join(', ')})` : ''}`)
  for (const p of verdict.problems) console.error(`  contract: ${p}`)
  if (verdict.problems.length) process.exitCode = 1
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]
if (isEntrypoint) {
  main().catch((e: unknown) => {
    console.error(`  migration-lint failed: ${e instanceof Error ? e.message : String(e)}`)
    process.exit(1)
  })
}
