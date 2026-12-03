/* components/transfers — words, not codes (Wave 1 quiet pass, W1-L4, 24 Sep 2026).

   The reconciliation run's kind, a settlement's paying side and each invoice's side were printed
   as codes (`ledger_processor`, `buyer`); the consent and evidence hashes sat in the reader's way
   as 64 characters of hex. The words come from `transfers.recon.kindName.*` and
   `transfers.settlement.side.*`; the hashes are in closed "Fingerprint" folds. Read against the
   MERGED bundles the app loads, in both locales.

   Round 4 · Part 2 (debt 69, 12 Oct 2026): `components/transfers/reconciliation-table.tsx` had no
   page caller since W6-R (Reports › Reconciliation draws its own table, `ReconciliationView` in
   app/[locale]/(staff)/desk/_views/reports.tsx) and only this file rendered it. It is deleted,
   and with it the severity column it alone drew; the kind's word is held against the live view's
   source instead. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const src = (p: string) => readFileSync(join(ROOT, p), 'utf8')
type Tree = { [k: string]: string | Tree }
const bundle = (l: 'en' | 'tr') => JSON.parse(readFileSync(join(ROOT, '.generated', 'messages', `${l}.json`), 'utf8')) as Tree
const at = (t: Tree, path: string): string | undefined => {
  let n: string | Tree | undefined = t
  for (const k of path.split('.')) n = typeof n === 'object' ? n[k] : undefined
  return typeof n === 'string' ? n : undefined
}

/** The run kinds the database can hold (ops.recon_kind, 0003_enums.sql). */
const RECON_KINDS = [...src('db/migrations/0003_enums.sql').match(/CREATE TYPE ops\.recon_kind AS ENUM \(([^)]*)\)/)![1]!.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]!)

describe('the reconciliation view says the kind in words', () => {
  it('the enum is read from the migration (the scan is live)', () => {
    expect(RECON_KINDS).toContain('ledger_processor')
    expect(RECON_KINDS.length).toBeGreaterThanOrEqual(5)
  })

  it('the live view reads the kind through its word, and the dead table is gone', () => {
    const view = src('app/[locale]/(staff)/desk/_views/reports.tsx')
    expect(view).toMatch(/recon\.kindName\.\$\{k\}/)
    expect(() => readFileSync(join(ROOT, 'components/transfers/reconciliation-table.tsx'))).toThrow()
  })

  for (const l of ['en', 'tr'] as const) {
    it(`${l}: every run kind has a word`, () => {
      const b = bundle(l)
      for (const k of RECON_KINDS) expect(at(b, `transfers.recon.kindName.${k}`), k).toBeTruthy()
    })
  }
})

describe('sides are words; hashes are folded', () => {
  it('settlement summary: the paying side and the invoice side are words, the invoice number is plain text', () => {
    const s = src('components/transfers/settlement-summary.tsx')
    expect(s).not.toMatch(/<code>\{view\.payerIsBuyer/)
    expect(s).not.toMatch(/<code>\{i\.side\}<\/code>/)
    expect(s).not.toMatch(/<code>\{i\.number/)
    expect(s).toMatch(/settlement\.side\.\$\{side\}/)
    for (const l of ['en', 'tr'] as const) for (const side of ['buyer', 'seller', 'provider']) expect(at(bundle(l), `transfers.settlement.side.${side}`), `${l} ${side}`).toBeTruthy()
  })

  it.each(['components/transfers/consent-status.tsx', 'components/transfers/evidence-pack-view.tsx'])('%s keeps every hash inside a <Fold>', (file) => {
    const s = src(file)
    expect(s).toMatch(/<Fold name="fingerprint"/)
    // no hash is printed outside the fold's body
    const outside = s.replace(/<Fold[\s\S]*?<\/Fold>/g, '')
    expect(outside).not.toMatch(/Sha(256)?\}<\/code>|sha256\}<\/code>|packSha256\}/)
  })

  it('the action form: the outcome code and the error reference are in a Details fold, not on the sentence line', () => {
    const s = src('components/transfers/action-form.tsx')
    expect(s).not.toMatch(/\{labels\.done\} <code>/)
    expect(s).not.toMatch(/\{labels\.error\} <code>/)
    expect((s.match(/<Fold /g) ?? []).length).toBe(2)
  })
})
