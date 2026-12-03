/* The request sheet's sentence for a seat that reads no requests (Wave 0 T6, its residual —
   verdict-1 #9, 24 Sep 2026 — and the W2 closing gate, 25 Sep 2026).

   `requestSheet` (lib/queries/market/request.ts) answers `{ seat: 'none' }` to every seat
   holding neither `rfq.create` nor `quote.submit` — owner, admin, finops — before any read.
   The sentence names who DOES open one: the people who buy for the company (their own
   requests) and the people who sign for it (the requests they may price) — never a role word
   (DECISIONS-SPEC §2.11: a page a one-person or personal account can open says "people" or
   "you"). Wave 2 moved it from `market-common.sheet.request.whoCanOpen` to
   `market-buyer.request.onlyBuyers`; the old key is deleted. Read from `messages/**` directly —
   the source the merged bundle is built from. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
type Tree = { [k: string]: string | Tree }
const tree = (locale: 'en' | 'tr', ns: string): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8')) as Tree
const sentence = (locale: 'en' | 'tr'): string => (tree(locale, 'market-buyer').request as Tree).onlyBuyers as string

describe('request sheet — who reads a request, told to a seat that reads none', () => {
  it('en names both sides by what people can do, never by a role', () => {
    const s = sentence('en')
    expect(s).toContain('buy')
    expect(s).toContain('sign')
    expect(s).not.toMatch(/\bofficers?\b/i)
  })

  it('tr names both sides as well, never by a role', () => {
    const s = sentence('tr')
    expect(s).toContain('satın alabilen')
    expect(s).toContain('imza atabilen')
    expect(s).not.toMatch(/yetkili/i)
  })

  it.each([['en'], ['tr']] as const)('%s carries no digit (lint:copy)', (locale) => {
    expect(sentence(locale)).not.toMatch(/\d/)
  })

  it('the sheet renders this key for the seat that reads none, and the old key is gone', () => {
    const src = readFileSync(join(ROOT, 'app', '[locale]', '(customer)', 'market', '_sheets', 'request.tsx'), 'utf8')
    expect(src).toContain("if (data.seat === 'none') return <EmptyState sentence={b('request.onlyBuyers'")
    for (const locale of ['en', 'tr'] as const) expect(((tree(locale, 'market-common').sheet as Tree).request as Tree).whoCanOpen).toBeUndefined()
  })
})
