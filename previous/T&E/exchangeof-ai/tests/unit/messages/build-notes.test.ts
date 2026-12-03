/* No build notes in the product's words (Wave 1 closing gate, 24 Sep 2026; BUILD-SPEC §2.8;
   plan §6 "Copy changes" 1).

   A sentence about how this build is put together — "in this build", "mock Stripe Connect", "a
   feature flag that is off", "hooks only", "in this wave", "not wired into any auth path yet",
   "read as app_regulator", "general availability" — told a customer about our engineering and
   nothing about their business. Wave 1 removed them; this keeps them out, in both locales.

   Two places may still say them, because saying them is their job: the admin demo tools (the
   mock control panel and the flag list — staff operating a demo) and `dev.json` (the
   component gallery). Nothing else is exempt. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')

type Tree = { [k: string]: string | Tree }
const load = (locale: 'en' | 'tr', ns: string): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8')) as Tree
const flat = (t: Tree, path = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${path}${k}`, v] as [string, string]] : flat(v, `${path}${k}.`)))

const NOTES: Record<'en' | 'tr', readonly RegExp[]> = {
  en: [/in this build/i, /\bmock/i, /hooks only/i, /feature flag/i, /in this wave/i, /not wired/i, /app_regulator/i, /general availability/i],
  tr: [/bu derleme/i, /bu sürümde/i, /özellik bayra/i, /bu dalgada/i, /yalnızca kanca/i, /app_regulator/i, /genel kullanıma/i, /\bsahte\b/i],
}

/** The admin demo tools: the pages whose subject IS the demo's mocks and flags — and, since W6-C0,
 *  Admin › Test tools (`admin.tools.*`, w6-staff-merges.md §6.13), the one page the clock and the
 *  mocked services merge into, which answers 404 in production. */
const DEMO_TOOLS = /^admin\.(?:mocks|flags|tools)\.|^admin\.nav\.(?:mocks|flags|tools)$/

const namespaces = (locale: 'en' | 'tr') =>
  readdirSync(join(ROOT, 'messages', locale))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -'.json'.length))
    .filter((ns) => ns !== 'dev')

describe('no build notes outside the admin demo tools and dev.json', () => {
  it.each([['en'], ['tr']] as const)('%s', (locale) => {
    const found: string[] = []
    for (const ns of namespaces(locale)) {
      for (const [key, text] of flat(load(locale, ns))) {
        const full = `${ns}.${key}`
        if (DEMO_TOOLS.test(full)) continue
        for (const re of NOTES[locale]) if (re.test(text)) found.push(`${full} ${re} "${text}"`)
      }
    }
    expect(found).toEqual([])
  })

  it('the scan reads every area namespace, and the patterns bite (negative control)', () => {
    expect(namespaces('en')).toEqual(expect.arrayContaining(['register', 'market-seller', 'auth', 'settings', 'admin', 'common']))
    expect(NOTES.en.some((re) => re.test('Payments are a mock in this build.'))).toBe(true)
    expect(NOTES.tr.some((re) => re.test('Bu derlemede ödemeler sahte.'))).toBe(true)
    expect(DEMO_TOOLS.test('admin.mocks.title')).toBe(true)
    expect(DEMO_TOOLS.test('admin.tools.mocks')).toBe(true)
    expect(DEMO_TOOLS.test('register.mocks')).toBe(false)
  })
})
