/* Regression for the wave-3 gate-loop finding: `/market/documents/[id]` (the detail page;
   `/signatures/[documentId]` until M1)
   glosses the RAW `core.document.kind` (never the `inboxKind()`-normalised one the list page
   uses) through `market-common.json#documentKind.<kind>`. `core.document.kind` is free text
   (db/migrations/0004_core.sql — no enum), so every literal kind another package writes
   (P5-B's `desk_baseline`, seeded on Northwind and read by `e2e/routes.ts`'s
   `market.document` fixture) needs a translation here in BOTH locales, or
   next-intl throws `MISSING_MESSAGE` at render.

   This asserts market-common.json's `documentKind` covers every raw kind this package's own
   query layer (`lib/queries/market-seller/documents.ts`) knows about — `SELLER_DOCUMENT_KINDS`
   (documents this package writes) ∪ `INBOX_KINDS` (raw kinds the signatures inbox reads back,
   including `desk_baseline`) ∪ `'other'` (the `inboxKind()` fallback) — in both locales, so a
   future kind added to either list fails here instead of at e2e. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), authSql: () => ({}), loadClockOverride: async () => null }))

import { INBOX_KINDS, SELLER_DOCUMENT_KINDS } from '@/lib/queries/market-seller/documents'

const ROOT = process.cwd()
const en = JSON.parse(readFileSync(join(ROOT, 'messages/en/market-common.json'), 'utf8'))
const tr = JSON.parse(readFileSync(join(ROOT, 'messages/tr/market-common.json'), 'utf8'))

const keys = (o: unknown, p = ''): string[] =>
  typeof o === 'object' && o !== null ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]

describe('market-common messages — both locales, same keys', () => {
  it('en and tr carry exactly the same keys', () => {
    expect(keys(tr).sort()).toEqual(keys(en).sort())
  })
})

describe('documentKind covers every raw core.document.kind this package renders', () => {
  const required = new Set<string>([...SELLER_DOCUMENT_KINDS, ...INBOX_KINDS, 'other'])

  it('desk_baseline is covered (the finding: P5-B writes it, the detail page renders it raw)', () => {
    expect(required.has('desk_baseline')).toBe(true)
  })

  for (const kind of required) {
    it(`en.documentKind.${kind} and tr.documentKind.${kind} are non-empty`, () => {
      expect(typeof en.documentKind[kind], `en.documentKind.${kind}`).toBe('string')
      expect(en.documentKind[kind].length, `en.documentKind.${kind}`).toBeGreaterThan(0)
      expect(typeof tr.documentKind[kind], `tr.documentKind.${kind}`).toBe('string')
      expect(tr.documentKind[kind].length, `tr.documentKind.${kind}`).toBeGreaterThan(0)
    })
  }
})
