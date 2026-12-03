/* MOCK CODE STAYS OUT OF PRODUCT CODE (Round 4 · Part 3 · Stage A, lane L1; the planner's §2A; ADR-0017 §3 decision 2).

   A mock stands in for a system outside T&E. The product reaches every such system through the adapter bundle
   (`adapters()`), which picks the mock or the real implementation per `ADAPTER_<NAME>` (adapters/select.ts). A product
   module that imports `adapters/mock/**` directly keeps calling the mock after the switch says `real` — which is how
   `instrumentVerifies` kept deciding real cards, and how `PayoutRefusedError` made the money path import the mock to
   catch a refusal the real processor raises too. So:

     1. ONLY these import from adapters/mock/**: the seed (db/seed/**), the fixture generator (scripts/gen-fixtures.ts),
        the tests, the factory (adapters/index.ts — and only lazily, `await import('./mock/…')`, so a process with
        every adapter real never loads mock code), the mock hosted pages (app/[locale]/dev/mock-hosted/** →
        adapters/mock/hosted.ts) and Admin › Test tools (lib/queries/admin/mocks.ts → adapters/mock/panel.ts).
     2. PENDING names the product modules that still import a mock, each with the lane that removes it in stage A and
        what replaces it. A pending module that no longer imports the mock FAILS here — delete its row — so the list
        only shrinks.
     3. Negative control: the scan finds a synthetic import. */
import { describe, expect, it } from 'vitest'

import { code, repoFiles } from '../helpers/perimeter'

/** Where product code lives. tests/** and e2e/** are test code. */
const PRODUCT_DIRS = ['app', 'components', 'lib', 'domain', 'adapters', 'db', 'scripts', 'hooks', 'i18n']
const PRODUCT_FILES = ['proxy.ts', 'instrumentation.ts', 'next.config.ts']

/** Importer → the mock modules it may import (a prefix match on the module path after `adapters/mock/`). */
const ALLOWED: readonly { importer: RegExp; modules: RegExp; why: string }[] = [
  { importer: /^adapters\/mock\//, modules: /.*/, why: 'the mocks themselves' },
  { importer: /^db\/seed\//, modules: /.*/, why: 'the seed arms the mocks (the planner\'s §2A: allowed importer)' },
  { importer: /^scripts\/gen-fixtures\.ts$/, modules: /.*/, why: 'the fixture generator writes the mock vendors\' files (§2A: allowed importer)' },
  { importer: /^adapters\/index\.ts$/, modules: /.*/, why: 'the factory: lazy `await import(\'./mock/…\')` per adapter, plus type-only imports for the widened bundle' },
  { importer: /^app\/\[locale\]\/dev\/mock-hosted\//, modules: /^hosted$/, why: 'the mock hosted pages are the mock vendor\'s own pages (adapters/mock/hosted.ts)' },
  { importer: /^lib\/queries\/admin\/mocks\.ts$/, modules: /^panel$/, why: 'Admin › Test tools reads mock state through adapters/mock/panel.ts (§2A: allowed)' },
]

/** Still importing a mock, and who removes it (stage A), with what. */
/* Empty since Round 4 · Part 3 · Stage A: L2 removed lib/report/mail.ts's row (lib/mail/catalogue.ts, render.ts), and
   L3b removed lib/actions/market-buyer/{payment-method,steps}.ts's — the typed card is gone, a method is added on the
   processor's page (`/go/payment-method`) and verified by `payments.setupSessionStatus` / `paymentMethodStatus`
   (lib/payments/method.ts). A new row needs a lane that removes it. */
const PENDING: Readonly<Record<string, { lane: string; replacement: string }>> = {}

/** Every module path an importer names under adapters/mock, static, dynamic or relative. */
export function mockImports(file: string, src: string): string[] {
  const out: string[] = []
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g
  for (const m of src.matchAll(re)) {
    const spec = m[1]!
    let target: string | null = null
    if (spec.startsWith('@/adapters/mock/')) target = spec.slice('@/adapters/mock/'.length)
    else if (spec.startsWith('.')) {
      const parts = file.split('/').slice(0, -1)
      for (const seg of spec.split('/')) {
        if (seg === '.') continue
        if (seg === '..') parts.pop()
        else parts.push(seg)
      }
      const joined = parts.join('/')
      if (joined.startsWith('adapters/mock/')) target = joined.slice('adapters/mock/'.length)
    }
    if (target !== null) out.push(target.replace(/\.(ts|tsx)$/, ''))
  }
  return out
}

const FILES = [...repoFiles(PRODUCT_DIRS), ...PRODUCT_FILES]

describe('mock code stays out of product code', () => {
  const found = FILES.map((f) => ({ file: f, mods: mockImports(f, code(f)) })).filter((x) => x.mods.length > 0)

  it('scans the tree (not vacuous)', () => {
    expect(FILES.length).toBeGreaterThan(500)
    expect(found.some((x) => x.file === 'adapters/index.ts')).toBe(true)
  })

  it('every importer of adapters/mock/** is allowed, for the modules it is allowed, or pending with its lane', () => {
    const problems: string[] = []
    for (const { file, mods } of found) {
      if (PENDING[file]) continue
      for (const mod of mods) {
        const rule = ALLOWED.find((a) => a.importer.test(file))
        if (!rule || !rule.modules.test(mod)) problems.push(`${file} → adapters/mock/${mod}`)
      }
    }
    expect(problems, 'reach the integration through adapters() or adapters/shared/** — never the mock').toEqual([])
  })

  it('a pending row still imports a mock (delete the row when its lane lands)', () => {
    for (const file of Object.keys(PENDING)) expect(found.some((x) => x.file === file), `${file}: no longer imports a mock — delete its PENDING row`).toBe(true)
  })

  it('the factory imports every mock lazily: no static value import of ./mock/* in adapters/index.ts', () => {
    const src = code('adapters/index.ts')
    const staticValue = [...src.matchAll(/^import\s+(?!type\b)[^\n]*from\s+['"]\.\/mock\/[^'"]+['"]/gm)].map((m) => m[0])
    expect(staticValue).toEqual([])
    expect(src).toMatch(/await import\('\.\/mock\/payments-v2'\)/)
  })

  it('the scan bites (negative control)', () => {
    expect(mockImports('lib/x.ts', "import { a } from '@/adapters/mock/rules'")).toEqual(['rules'])
    expect(mockImports('adapters/index.ts', "const m = await import('./mock/kyb')")).toEqual(['kyb'])
    expect(mockImports('adapters/real/x.ts', "import { b } from '../mock/db'")).toEqual(['db'])
    expect(mockImports('lib/x.ts', "import { a } from '@/adapters/shared/providers'")).toEqual([])
  })
})
