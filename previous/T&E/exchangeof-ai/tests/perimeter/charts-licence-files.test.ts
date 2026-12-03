/* Charts spec §1.6 — the Apache-2.0 §4 obligation for the Technical engine.

   lightweight-charts and its HLC-area plugin are Apache-2.0. We redistribute them in the bundle,
   so each one's LICENSE, and its NOTICE when it ships one, is copied verbatim to
   public/licenses/<package>/ and served with the site, and /method#software (lane D1) prints the
   NOTICE text. This test compares the copies byte for byte with the INSTALLED packages, so an
   upgrade that changes a licence or adds a NOTICE fails here until the copy follows it. The
   in-chart attribution logo is off (`attributionLogo: false`, lane C's engine-options test)
   because its link sends the page's host and path to a third party. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')

const PACKAGES = [
  { name: 'lightweight-charts', dir: 'lightweight-charts', version: '5.2.1' },
  { name: '@tradingview/lwc-plugin-hlc-area-series', dir: 'lwc-plugin-hlc-area-series', version: '1.0.0' },
] as const

describe('Charts §1.6 · the engine\'s licence and notice ship with the site, byte for byte', () => {
  for (const p of PACKAGES) {
    const installed = join(ROOT, 'node_modules', p.name)
    const served = join(ROOT, 'public', 'licenses', p.dir)

    it(`${p.name} is pinned exactly, Apache-2.0`, () => {
      const pkg = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')) as { version: string; license: string }
      expect(pkg.version).toBe(p.version)
      expect(pkg.license).toBe('Apache-2.0')
      const app = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { dependencies: Record<string, string> }
      expect(app.dependencies[p.name], 'an exact pin, no range').toBe(p.version)
    })

    it(`${p.name}: LICENSE and NOTICE (when the package ships one) are copied verbatim`, () => {
      for (const file of ['LICENSE', 'NOTICE']) {
        const src = join(installed, file)
        const dst = join(served, file)
        if (!existsSync(src)) {
          expect(existsSync(dst), `${dst} has no source in the package`).toBe(false)
          continue
        }
        expect(existsSync(dst), `copy ${src} to ${dst}`).toBe(true)
        expect(readFileSync(dst).equals(readFileSync(src)), `${dst} differs from the installed ${file}`).toBe(true)
      }
    })
  }
})
