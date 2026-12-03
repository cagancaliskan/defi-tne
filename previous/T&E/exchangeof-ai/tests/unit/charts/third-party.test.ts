/* content/third-party.ts is copied, not written (charts spec §1.6; CLAUDE.md rule 2).

   /method#software prints each package's attribution notice. Every line of it must be in the
   INSTALLED package, word for word — a notice retyped from memory, or carried over from a
   version we no longer ship, is an invented legal statement. So this test reads each source file
   the entry names back out of node_modules and finds each line in it, and it holds the version
   and the licence to the package's own package.json and to our exact pin. A markdown autolink
   (`<https://…>`) is read as its URL, which is how the README renders it. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { SOFTWARE_NOTICES } from '@/content/third-party'

const ROOT = join(__dirname, '..', '..', '..')

/** The file as a reader sees it: autolinks unwrapped, every run of whitespace one space. */
function rendered(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/<(https?:\/\/[^>\s]+)>/g, '$1')
    .replace(/\s+/g, ' ')
}

describe('content/third-party.ts · every notice line is in the installed package, verbatim', () => {
  it('lists both chart packages, each once', () => {
    expect(SOFTWARE_NOTICES.map((n) => n.package)).toEqual(['lightweight-charts', '@tradingview/lwc-plugin-hlc-area-series'])
  })

  for (const n of SOFTWARE_NOTICES) {
    const dir = join(ROOT, 'node_modules', n.package)

    it(`${n.package}: the version and the licence are the package's own, and our exact pin`, () => {
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string; license: string }
      expect(pkg.version).toBe(n.version)
      expect(pkg.license).toBe(n.licence)
      const app = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { dependencies: Record<string, string> }
      expect(app.dependencies[n.package]).toBe(n.version)
    })

    it(`${n.package}: each notice line is copied from ${n.source.join(' / ')}`, () => {
      const text = n.source.map((f) => rendered(join(dir, f))).join(' ')
      expect(n.notice.length).toBeGreaterThan(0)
      for (const line of n.notice) expect(text, line).toContain(line.replace(/\s+/g, ' '))
    })

    it(`${n.package}: the product name and the creator appear in the package's own words`, () => {
      const text = ['README.md', 'NOTICE', 'LICENSE']
        .map((f) => {
          try {
            return rendered(join(dir, f))
          } catch {
            return ''
          }
        })
        .join(' ')
      expect(text).toContain(n.product)
      expect(text).toContain(n.creator.name)
      expect(n.creator.href).toBe('https://www.tradingview.com/')
    })
  }

  it('lightweight-charts still ships no NOTICE file (if one arrives, print it instead of the LICENSE line)', () => {
    expect(() => readFileSync(join(ROOT, 'node_modules', 'lightweight-charts', 'NOTICE'))).toThrow()
  })
})
