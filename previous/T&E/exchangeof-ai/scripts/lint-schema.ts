#!/usr/bin/env tsx
/* The schema gate. Invariant 1 and the money rule, over db/migrations/*.sql:

     · every numeric column named *amount|cost|rate|fee|price|value* has a sibling
       *currency* column in the same table (rates included: a rate has a currency side)
     · no column named *key|secret|token* except *_sha256 and secret_name — T&E never
       holds a credential (16 §10.1; 08 §2.2)

   `-- lint-schema: allow <column> <reason>` inside the CREATE TABLE exempts one column
   (an FX rate table has base/quote instead of a currency column, and says so). */
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { walk } from './lib/blank-comments'

const root = process.cwd()
const files = walk(join(root, 'db', 'migrations'), { skipDirs: new Set(), exts: new Set(['.sql']) }).sort()

type Finding = { file: string; table: string; rule: string }
const findings: Finding[] = []

const MONEY_NAME = /(amount|cost|rate|fee|price|value)/i
const CURRENCY_NAME = /currency/i
const SECRET_NAME = /(key|secret|token)/i
const SECRET_OK = /(_sha256$|^secret_name$|_key_id$|^idempotency_key$|^pair_key$|^storage_key$|^bucket_key$)/i

function tables(sql: string): { name: string; body: string; allow: Set<string> }[] {
  const out: { name: string; body: string; allow: Set<string> }[] = []
  const re = /create\s+table\s+(?:if\s+not\s+exists\s+)?([\w."]+)\s*\(/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(sql))) {
    let depth = 1
    let i = re.lastIndex
    while (i < sql.length && depth > 0) {
      if (sql[i] === '(') depth++
      else if (sql[i] === ')') depth--
      i++
    }
    const body = sql.slice(re.lastIndex, i - 1)
    const allow = new Set(Array.from(body.matchAll(/--\s*lint-schema:\s*allow\s+(\w+)/g), (x) => x[1].toLowerCase()))
    out.push({ name: m[1].replace(/"/g, ''), body, allow })
  }
  return out
}

function columns(body: string): { name: string; type: string }[] {
  const cols: { name: string; type: string }[] = []
  let depth = 0
  let cur = ''
  const parts: string[] = []
  for (const ch of body) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      parts.push(cur)
      cur = ''
    } else cur += ch
  }
  parts.push(cur)
  for (const p of parts) {
    const line = p.replace(/--[^\n]*/g, '').trim()
    if (!line || /^(constraint|primary\s+key|unique|check|foreign\s+key|exclude|like)\b/i.test(line)) continue
    const m = /^"?(\w+)"?\s+([\w.]+(?:\s*\([^)]*\))?)/.exec(line)
    if (m) cols.push({ name: m[1].toLowerCase(), type: m[2].toLowerCase() })
  }
  return cols
}

for (const f of files) {
  const rel = relative(root, f)
  const sql = readFileSync(f, 'utf8')
  for (const t of tables(sql)) {
    const cols = columns(t.body)
    const hasCurrency = cols.some((c) => CURRENCY_NAME.test(c.name))
    for (const c of cols) {
      if (t.allow.has(c.name)) continue
      if (/^numeric/.test(c.type) && MONEY_NAME.test(c.name) && !hasCurrency) {
        findings.push({ file: rel, table: t.name, rule: `numeric column "${c.name}" has no sibling *currency* column` })
      }
      if (SECRET_NAME.test(c.name) && !SECRET_OK.test(c.name)) {
        findings.push({ file: rel, table: t.name, rule: `column "${c.name}" looks like a credential — T&E never holds one (only *_sha256 / secret_name)` })
      }
    }
  }
}

if (findings.length) {
  console.error(`\n  lint:schema — ${findings.length} violation${findings.length > 1 ? 's' : ''}\n`)
  for (const f of findings) console.error(`  ${f.file}  ${f.table}: ${f.rule}`)
  console.error('')
  process.exit(1)
}
console.log(`  lint:schema: clean — ${files.length} migration${files.length === 1 ? '' : 's'}`)
