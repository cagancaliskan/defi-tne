/* The glossary, held (Wave 1 closing gate, 24 Sep 2026; BUILD-SPEC §2.4, §2.8; plan §6).

   A customer or a provider reads the product's words, not its schema's. Wave 1 rewrote every
   customer-facing message that used an internal term — "slice" is a transfer, "lift" is buy,
   "seat" is a role or a person, "stranded" is likely to go unused, "attest" is a statement or
   an ownership check, "unbacktested" is an early estimate, "RFQ" is a request for prices, "KYB"
   is company verification — and Turkish the same way through the drafted term map. This test
   keeps them out of the namespaces those readers see.

   Staff namespaces (desk, index, compliance, admin) are not scanned: staff keep their working
   terms, and the index keeps "print" and "slice" (BUILD-SPEC §2.4). The report, method and mail
   namespaces are golden-pinned and out of Wave 1.

   Exempt keys live in `glossary-allow.ts`, each with a reason — the R27 legal texts first. An
   allowance that no longer matches, or whose key has gone, fails here too. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { GLOSSARY_ALLOW } from './glossary-allow'

const ROOT = join(__dirname, '..', '..', '..')

type Tree = { [k: string]: string | Tree }
const load = (locale: 'en' | 'tr', ns: string): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8')) as Tree
const flat = (t: Tree, path = ''): [string, string][] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${path}${k}`, v] as [string, string]] : flat(v, `${path}${k}.`)))

/** The namespaces a customer or a provider reads (BUILD-SPEC §2.8). */
const CUSTOMER_NS = ['register', 'alerts', 'market-common', 'market-buyer', 'market-seller', 'transfers', 'onboarding', 'settings', 'auth', 'landing', 'common', 'states', 'provider'] as const

/** English: the glossary's banned terms (BUILD-SPEC §2.8). */
const EN: readonly RegExp[] = [/\bslices?\b/i, /\blift(s|ed)?\b/i, /\bseats?\b/i, /\bstrand(ed|ing)?\b/i, /\battest(s|ed|ation)?\b/i, /\bunbacktested\b/i, /\bRFQs?\b/, /\bKYB\b/]

/** Turkish: the `wave1-glossary-keys.tsv` term map — koltuk → rol / kişi / erişim; dilim → devir;
 *  atıl → muhtemelen kullanılmayacak; KYB → şirket doğrulama; amber/kehribar → düşük fiyat;
 *  veri alımı → güncelleme. "saat dilimi" (a time zone) is the ordinary word, so it is not
 *  matched. ("doğrulama → sahiplik kontrolü" is the attestation sense only; "doğrulama" is also
 *  plain verification — "Şirket doğrulaması" — so it cannot be banned as a word.) */
const TR: readonly RegExp[] = [/koltu[kğ]/iu, /(?<!saat )(?<!\p{L})dilim/iu, /(?<!\p{L})atıl(?!\p{L})/iu, /\bKYB\b/u, /kehribar/iu, /\bamber\b/iu, /veri alım/iu]

const allowed = new Set(GLOSSARY_ALLOW.map((a) => `${a.locale}:${a.key}`))

function hits(locale: 'en' | 'tr'): string[] {
  const res = locale === 'en' ? EN : TR
  const out: string[] = []
  for (const ns of CUSTOMER_NS) {
    for (const [key, text] of flat(load(locale, ns))) {
      const full = `${ns}.${key}`
      for (const re of res) if (re.test(text) && !allowed.has(`${locale}:${full}`)) out.push(`${full} ${re} "${text}"`)
    }
  }
  return out
}

describe('the glossary holds in every customer and provider namespace', () => {
  it('English: no slice, lift, seat, stranded, attest, unbacktested, RFQ or KYB', () => {
    expect(hits('en')).toEqual([])
  })

  it('Turkish: no koltuk, dilim (a slice), atıl, KYB, kehribar/amber or veri alımı', () => {
    expect(hits('tr')).toEqual([])
  })

  it('every allowance names a key that exists and still carries a banned word — no stale holes', () => {
    for (const a of GLOSSARY_ALLOW) {
      const ns = a.key.slice(0, a.key.indexOf('.'))
      expect(CUSTOMER_NS as readonly string[], `${a.key}: not a scanned namespace`).toContain(ns)
      const text = new Map(flat(load(a.locale, ns))).get(a.key.slice(ns.length + 1))
      expect(text, `${a.locale}:${a.key} no longer exists`).toBeTypeOf('string')
      expect((a.locale === 'en' ? EN : TR).some((re) => re.test(text!)), `${a.locale}:${a.key} no longer needs an allowance`).toBe(true)
      expect(a.why.length, `${a.key}: an allowance says why`).toBeGreaterThan(0)
    }
  })

  it('the patterns bite (negative control)', () => {
    expect(EN.some((re) => re.test('List a slice of your seat'))).toBe(true)
    expect(TR.some((re) => re.test('Bir dilim listeleyin'))).toBe(true)
    expect(TR.some((re) => re.test('Kuruluşunuzun saat diliminde'))).toBe(false)
    // "atıl" is the word, not a stem of "atıldı" (was sent) or "atılım" — Turkish letters are
    // not \w to a JavaScript \b, so the boundary is a Unicode letter test.
    expect(TR.some((re) => re.test('Kapasite atıl kaldı'))).toBe(true)
    expect(TR.some((re) => re.test('İlk adım atıldı'))).toBe(false)
  })
})
