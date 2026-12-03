/* One Turkish word per thing (Wave 0 round 3, verdict2-1 #12; 24 Sep 2026).

   Two things had two Turkish names, and a reader who meets both assumes two things:

     · A HALT (ops.halt, 08 §11) was "Duraklatma" on /compliance/halts and "Durdurma" on the
       regulator's register and in the seat glosses on /admin/users — the same row, two
       words, on two pages a regulator may read side by side. It is "Duraklatma" (the
       noun) and "duraklat-" (the verb) everywhere in compliance and admin now. A scope's
       EFFECT keeps "durur" ("tüm ödemeler durur", payouts stop): that is what stops, not
       the halt. And "duraklat-" means a halt and nothing else — an index series that is
       SUSPENDED reads "askıya alındı", the word index.json already uses for it, where it
       used to read "yayım duraklatıldı".
     · The BUYER (`buyer_officer`) was "alım yetkilisi" in the market and in the refusal
       sentences, and "Satın alma yetkilisi" as the seat's title on /admin/users. Since
       Round 3 · Stage 2 (9 Oct 2026) the two roles that carried "officer" read SELLER
       (`signing_officer`, "Satıcı") and BUYER ("Alıcı") on screen — the slugs stay — and no
       Turkish message says "yetkilisi" for either (tests/unit/messages/no-officer-words.test.ts).

   Read from `messages/**` directly, both locales side by side: a Turkish value is judged by
   what its English twin says it is. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')

type Tree = { [k: string]: string | Tree }
const load = (locale: 'en' | 'tr', ns: string): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8')) as Tree
const flat = (t: Tree, path = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${path}${k}`, v] as [string, string]] : flat(v, `${path}${k}.`)))

/** EN and TR leaves of one namespace, paired by key. */
function pairs(ns: string): { key: string; en: string; tr: string }[] {
  const tr = new Map(flat(load('tr', ns)))
  return flat(load('en', ns)).map(([key, en]) => ({ key: `${ns}.${key}`, en, tr: tr.get(key) ?? '' }))
}

const HALT_AREAS = ['compliance', 'admin'] as const
/** The halt's own words in Turkish: the noun and the verb, never the other stem. */
const DURAKLAT = /duraklat/i
const DURDURMA = /durdurma|durdurul|durdurabil|durdurması/i

describe('Turkish: a halt is "Duraklatma", in compliance and in admin', () => {
  const all = HALT_AREAS.flatMap(pairs)

  it('every message whose English names a halt says "duraklat-" in Turkish, and never "durdurma"', () => {
    const halting = all.filter((p) => /\bhalt/i.test(p.en))
    // nav, the page, the seat glosses, the regulator's register, the suspend lede (the KPI
    // strip's two left with the Wave 1 quiet pass, 24 Sep 2026)
    expect(halting.length).toBeGreaterThanOrEqual(23)
    for (const p of halting) {
      expect(p.tr, `${p.key}: "${p.en}"`).toMatch(DURAKLAT)
      expect(p.tr, `${p.key}: "${p.en}"`).not.toMatch(DURDURMA)
    }
  })

  it('no Turkish message in these areas uses "durdurma" for anything', () => {
    for (const p of all) expect(p.tr, p.key).not.toMatch(DURDURMA)
  })

  it('"duraklat-" means a halt and nothing else: its English twin names a halt', () => {
    for (const p of all.filter((x) => DURAKLAT.test(x.tr))) expect(p.en, `${p.key}: "${p.tr}"`).toMatch(/\bhalt/i)
  })

  it('a suspended index series is "askıya alındı", as in the index area', () => {
    const suspended = pairs('admin').find((p) => p.key === 'admin.states.seriesState.suspended')!
    expect(suspended.tr).toMatch(/askıya alındı/)
    const index = new Map(flat(load('tr', 'index')))
    expect([...index.values()].some((v) => /askıya al/.test(v))).toBe(true)
  })

  it('the regulator names its halt register as compliance names its page', () => {
    const tr = load('tr', 'admin')
    const compliance = load('tr', 'compliance')
    expect((tr.regulator as Tree).halts).toBe((compliance.halts as Tree).title)
  })
})

describe('Turkish: the Seller is "Satıcı" and the Buyer is "Alıcı", everywhere', () => {
  const namespaces = readdirSync(join(ROOT, 'messages', 'en')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''))
  const all = namespaces.flatMap(pairs)

  it("the seats' own names and glosses", () => {
    const admin = load('tr', 'admin')
    expect((admin.roleName as Tree).signing_officer).toBe('Satıcı')
    expect((admin.roleName as Tree).buyer_officer).toBe('Alıcı')
    expect((admin.roles as Tree).signing_officer).toMatch(/^şirket adına satar/)
    expect((admin.roles as Tree).buyer_officer).toMatch(/^şirket adına alır/)
  })

  it('the English names are the Turkish ones: Seller and Buyer', () => {
    const admin = load('en', 'admin')
    expect((admin.roleName as Tree).signing_officer).toBe('Seller')
    expect((admin.roleName as Tree).buyer_officer).toBe('Buyer')
  })

  it('no Turkish message calls anyone a "satın alma yetkilisi", an "alım yetkilisi" or an "imza yetkilisi"', () => {
    for (const p of all) {
      expect(p.tr, p.key).not.toMatch(/satın alma yetkili/i)
      expect(p.tr, p.key).not.toMatch(/alım yetkili/i)
      expect(p.tr, p.key).not.toMatch(/imza yetkilisi/i)
    }
  })

  it('the two owner grants say sell and buy, in both languages', () => {
    const en = new Map(flat(load('en', 'settings')))
    const tr = new Map(flat(load('tr', 'settings')))
    expect(en.get('members.authority.sign.name')).toBe('Can sell for the company')
    expect(en.get('members.authority.buy.name')).toBe('Can buy for the company')
    expect(tr.get('members.authority.sign.name')).toBe('Şirket adına satabilir')
    expect(tr.get('members.authority.buy.name')).toBe('Şirket adına satın alabilir')
  })

  /* Round 3 · Stage 6 (lane B; plan Part 5a; founder line, 9 Oct 2026): "Join the waitlist" /
     "Bekleme listesine katılın" is the name of the NO-ACCOUNT door, /contact?about=waitlist — a
     different thing from the applicant's own page, which stays "Your request". Its words are the
     only exemption: the /contact form, the front door's one line, and the desk's Enquiries. */
  const NO_ACCOUNT_WAITLIST = /^(auth\.contact\.|landing\.(notReady|joinWaitlist)$|desk\.enquiries\.)/

  it('the applicant page is "Your request" / "Başvurunuz", and no sentence calls it a waitlist', () => {
    expect(load('en', 'auth').waitlist).toMatchObject({ title: 'Your request' })
    expect(load('tr', 'auth').waitlist).toMatchObject({ title: 'Başvurunuz' })
    for (const p of namespaces.filter((n) => !['compliance', 'admin', 'method', 'mail'].includes(n)).flatMap(pairs).filter((x) => !NO_ACCOUNT_WAITLIST.test(x.key))) {
      expect(p.en, p.key).not.toMatch(/waitlist page|the waitlist/i)
      expect(p.tr, p.key).not.toMatch(/bekleme listesi/i)
    }
  })
})
