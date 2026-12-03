/* No officer word in customer copy (DECISIONS-SPEC §3.4 step 3, §2.11 ui-rules §4 vocabulary; W2
   closing gate, 25 Sep 2026; widened to every customer-facing namespace in Round 3 · Stage 2,
   9 Oct 2026).

   The founder: a one-person company or a personal account never reads "officer" — and a sentence
   that says who does something names PEOPLE ("people who can buy for the company") or says "you",
   never a role. The two customer roles that used to carry the word are now the Seller
   (`signing_officer`) and the Buyer (`buyer_officer`); the slugs stay, the words on screen do not.
   Most customer copy cannot know whether its reader is one person or a team, so the rule holds
   for all of it: in every namespace a customer or an applicant can read, no English `officer(s)`
   and no Turkish `yetkilisi` / `yetkiliniz` / `yetkilileri`.

   The scan covers EVERY namespace in messages/ except the staff-only ones below, so a namespace
   added later is under the rule from its first commit.

   Outside the rule, by design (each with why):
     · STAFF_ONLY namespaces — `desk`, `compliance`, `dev`: pages only venue staff open; "compliance
       officer" is the staff job title there;
     · `admin.roleName.officer_cto` / `officer_fin` — the STAFF halt-holders' job titles ("Chief
       technology officer", "Chief financial officer"), in the staff catalogue; the customer
       roles in the same block are NOT exempt;
     · LEGAL keys a counsel-approved text binds, listed below with why (none today). */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

type Tree = { [k: string]: string | Tree }
const MESSAGES = join(process.cwd(), 'messages')
const load = (locale: string, ns: string): Tree => JSON.parse(readFileSync(join(MESSAGES, locale, `${ns}.json`), 'utf8')) as Tree
const leaves = (t: Tree, p = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)))

/** Namespaces only venue staff open. */
const STAFF_ONLY = ['desk', 'compliance', 'dev']

const ALL_NS = readdirSync(join(MESSAGES, 'en'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace(/\.json$/, ''))
const CUSTOMER_NS = ALL_NS.filter((ns) => !STAFF_ONLY.includes(ns))

/** Keys outside the rule by design (see the header). */
const EXEMPT = [/^admin\.roleName\.officer_(cto|fin)$/]

/** [LEGAL] keys whose binding words name a role, each with why. Empty: no legal text does today. */
const LEGAL_ALLOW: Record<string, string> = {}

const EN = /\bofficers?\b/i
const TR = /yetkili(si|niz|leri)/i // the spec's two forms, plus the plural ("yetkilileriniz")

function hits(locale: 'en' | 'tr'): string[] {
  const out: string[] = []
  for (const ns of CUSTOMER_NS) {
    for (const [k, v] of leaves(load(locale, ns))) {
      const key = `${ns}.${k}`
      if (EXEMPT.some((r) => r.test(key)) || key in LEGAL_ALLOW) continue
      if ((locale === 'en' ? EN : TR).test(v)) out.push(`${key}: ${v}`)
    }
  }
  return out
}

describe('no officer word in customer copy', () => {
  it('reads every customer namespace, the market, admin, mail and nav ones included', () => {
    expect(CUSTOMER_NS).toEqual(
      expect.arrayContaining(['market-common', 'market-buyer', 'market-seller', 'settings', 'transfers', 'admin', 'mail', 'nav', 'common', 'auth', 'register', 'index', 'landing']),
    )
    for (const ns of STAFF_ONLY) expect(CUSTOMER_NS).not.toContain(ns)
  })

  it('the exemptions name keys that exist and still say the word', () => {
    const en = ALL_NS.flatMap((ns) => leaves(load('en', ns)).map(([k, v]) => [`${ns}.${k}`, v] as [string, string]))
    for (const rule of EXEMPT) {
      const matched = en.filter(([k]) => rule.test(k))
      expect(matched.length, String(rule)).toBeGreaterThan(0)
      for (const [k, v] of matched) expect(v, k).toMatch(EN)
    }
  })

  it('the Seller and the Buyer carry no officer word, in either language', () => {
    for (const locale of ['en', 'tr'] as const) {
      const names = load(locale, 'admin').roleName as Tree
      const gloss = load(locale, 'admin').roles as Tree
      for (const slug of ['signing_officer', 'buyer_officer']) {
        expect(names[slug], `${locale} ${slug}`).not.toMatch(locale === 'en' ? EN : TR)
        expect(gloss[slug], `${locale} ${slug} gloss`).not.toMatch(locale === 'en' ? EN : TR)
      }
    }
    expect((load('en', 'admin').roleName as Tree).signing_officer).toBe('Seller')
    expect((load('en', 'admin').roleName as Tree).buyer_officer).toBe('Buyer')
  })

  it.each([['en'], ['tr']] as const)('%s: none in any customer-facing namespace', (locale) => {
    expect(hits(locale)).toEqual([])
  })

  it('every LEGAL allowance names a key that exists and still says the word', () => {
    for (const key of Object.keys(LEGAL_ALLOW)) {
      const [ns, ...rest] = key.split('.')
      const en = new Map(leaves(load('en', ns!))).get(rest.join('.'))
      expect(en, key).toBeDefined()
      expect(en, key).toMatch(EN)
    }
  })

  it('the patterns are live', () => {
    expect('Only your buyer officers open requests.').toMatch(EN)
    expect('Teklifleri kuruluşun imza yetkilisi imzalar.').toMatch(TR)
    expect('İmza yetkilileriniz okur.').toMatch(TR)
    expect('Only people who can buy for the company open requests.').not.toMatch(EN)
  })
})
