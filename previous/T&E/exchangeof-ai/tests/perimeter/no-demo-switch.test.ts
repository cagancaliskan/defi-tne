/* No demo switch — the founder, 25 Sep 2026 (DECISIONS-SPEC D3, answer 3): "Dont do a demo
   switch. It will look bad."

   The dev-only "switch to a seeded user" is deleted, not relabelled: lib/auth/demo.ts, its
   Server Action, /api/dev/demo, /admin/demo, the `admin.demo_switch` permission, the
   `auth.demo_switch` audit action, the nav row, the message keys and the `demo_switch` flag row
   (db/migrations/1003_admin_flags_prune_demo_switch.sql). Walkthroughs, journeys and shots sign
   in as the seat (e2e/fixtures/auth.ts, db/seed/auth.ts's shared password). This keeps it gone:
   no source, seed, route, message or journey may name the mechanism again, and no product
   string says "demo" at all.

   Exempt: db/migrations/** (1000 created the row and is never edited; 1003 deletes it), docs/**
   (the ADR and the dated audits are history), e2e/.viewport/** (gitignored sweep reports), and
   messages/{en,tr}/dev.json (the dev-only component gallery, notFound() in production). The mock
   clock (`demo_clock`, /admin/clock) is a different thing and stays. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ROOT, read, repoFiles } from '../helpers/perimeter'

const MECHANISM = /demoSwitch|demo_switch|\/api\/dev\/demo|\/admin\/demo|switchToSeededUser|DEMO_PASSWORD/

const SCANNED = ['app', 'lib', 'components', 'e2e', 'scripts', 'db/seed', 'domain', 'messages']
const EXTS = ['.ts', '.tsx', '.js', '.mjs', '.json', '.css', '.sql', '.md']
const EXEMPT = /^e2e\/\.viewport\//

const DELETED = [
  'lib/auth/demo.ts',
  'lib/actions/auth/demo.ts',
  'app/api/dev/demo/route.ts',
  'app/[locale]/(staff)/admin/demo/page.tsx',
  'app/[locale]/(staff)/admin/demo/loading.tsx',
  'components/admin/demo-switch-button.tsx',
]

type Tree = { [k: string]: string | Tree }
const flat = (t: Tree, path = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${path}${k}`, v] as [string, string]] : flat(v, `${path}${k}.`)))

describe('no demo switch (founder, 25 Sep 2026)', () => {
  it('its files are gone', () => {
    expect(DELETED.filter((f) => existsSync(join(ROOT, f)))).toEqual([])
  })

  it('no source, seed, route, message or journey names the mechanism', () => {
    const files = repoFiles(SCANNED, EXTS).filter((f) => !EXEMPT.test(f))
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((f) => MECHANISM.test(read(f)))).toEqual([])
  })

  it.each([['en'], ['tr']] as const)('no %s product string or key says "demo" (dev.json, the gallery, aside)', (locale) => {
    const dir = join(ROOT, 'messages', locale)
    const found: string[] = []
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'dev.json')) {
      const ns = file.slice(0, -'.json'.length)
      for (const [key, text] of flat(JSON.parse(read(`messages/${locale}/${file}`)) as Tree)) {
        if (/\bdemo\b/i.test(key) || /\bdemo\b/i.test(text)) found.push(`${ns}.${key} "${text}"`)
      }
    }
    expect(found).toEqual([])
  })

  it('the patterns bite (negative control)', () => {
    for (const hit of ['demoSwitchEnabled()', "'admin.demo_switch'", "'/api/dev/demo'", '`/${locale}/admin/demo`', 'switchToSeededUser({', 'DEMO_PASSWORD']) {
      expect(MECHANISM.test(hit), hit).toBe(true)
    }
    expect(MECHANISM.test("'demo_clock'")).toBe(false)
    expect(/\bdemo\b/i.test('Demo geçişi')).toBe(true)
    expect(/\bdemo\b/i.test('Demokrasi ve Millî Birlik Günü')).toBe(false)
  })
})
