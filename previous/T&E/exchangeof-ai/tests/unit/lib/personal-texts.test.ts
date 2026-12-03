/* Personal accounts' binding texts are PROVISIONAL (DECISIONS-SPEC D11, J29; R32; Round 4 · Part 2,
   founder Q1, 11 Oct 2026: "YES, provisional on mocks"; debt register #82, production half #10).
   Every state of the status and of the build, by injection — the constant itself is flipped only
   in review.

     · the status ships `provisional`;
     · provisional: signable on the mock bundle (every adapter switch on, not production); refused
       `personal_texts_pending` in a production build or with any switch off; a company always signs;
     · pending: a personal account signs nothing, on any build; approved: everyone signs, on any build;
     · the caller's own refusal carries the one code;
     · the texts a personal account signs: each company key maps to a personal key that exists in
       both locales and is a legal key; the six W0 drafted are the provisional ones;
     · the pages that show a binding text render it through `bindingTextKey` (R27: never a company
       text under `v1-personal`) — a source pin on the five sites, so a site that goes back to the
       literal company key fails here by name. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { ADAPTER_NAMES, adapterSwitch } from '@/adapters/select'
import { MOCK_ADAPTER_FLAGS } from '@/adapters/types'
import {
  PERSONAL_TEXTS_PENDING,
  PERSONAL_TEXTS_STATUS,
  PERSONAL_TEXT_KEYS,
  PersonalTextsPending,
  bindingTextKey,
  isBindingTextKey,
  mockBundleInForce,
  personalTextsInForce,
  personalTextsSignable,
  requirePersonalTextsSignable,
  type BindingTextKey,
} from '@/lib/auth/personal-texts'
import { isLegal, PROVISIONAL_LEGAL_KEYS } from '../messages/legal-keys'

const PERSONAL = { accountKind: 'personal' as const }
const COMPANY = { accountKind: 'company' as const }

/** The bundle the adapter factory builds: every switch on, not production. `MOCK_*=1` is the
 *  dev alias (the existing .env); `ADAPTER_*=mock` is the switch itself (playwright.config.ts). */
const MOCK: Record<string, string> = Object.fromEntries(MOCK_ADAPTER_FLAGS.map((f) => [f, '1']))
const SWITCHED: Record<string, string> = Object.fromEntries(ADAPTER_NAMES.map((n) => [adapterSwitch(n), 'mock']))
const PRODUCTION = { ...MOCK, APP_ENV: 'production' }
const NO_SWITCHES: Record<string, string> = {}

describe('personal texts — the status', () => {
  it('ships provisional (Q1, 11 Oct 2026), until counsel approves them (row 10)', () => {
    expect(PERSONAL_TEXTS_STATUS).toBe('provisional')
  })

  it('provisional: signable on the mock bundle only', () => {
    expect(personalTextsInForce('provisional', MOCK)).toBe(true)
    expect(personalTextsSignable(PERSONAL, 'provisional', MOCK)).toBe(true)
    expect(() => requirePersonalTextsSignable(PERSONAL, undefined, 'provisional', MOCK)).not.toThrow()
  })

  it('provisional: a production build refuses personal_texts_pending — APP_ENV, or NODE_ENV when APP_ENV is unset', () => {
    expect(personalTextsSignable(PERSONAL, 'provisional', PRODUCTION)).toBe(false)
    expect(personalTextsSignable(PERSONAL, 'provisional', { ...MOCK, NODE_ENV: 'production' })).toBe(false)
    expect(() => requirePersonalTextsSignable(PERSONAL, undefined, 'provisional', PRODUCTION)).toThrow(PersonalTextsPending)
    // The e2e run is `next start` (NODE_ENV=production) with APP_ENV=dev: not production.
    expect(personalTextsSignable(PERSONAL, 'provisional', { ...MOCK, NODE_ENV: 'production', APP_ENV: 'dev' })).toBe(true)
  })

  it('provisional: any adapter switch off is not the mock bundle — the dev default of an unset switch does not count', () => {
    expect(mockBundleInForce(MOCK)).toBe(true)
    expect(mockBundleInForce(NO_SWITCHES)).toBe(false)
    expect(mockBundleInForce({ APP_ENV: 'dev' })).toBe(false)
    for (const flag of MOCK_ADAPTER_FLAGS) {
      expect(mockBundleInForce({ ...MOCK, [flag]: '0' }), flag).toBe(false)
      expect(personalTextsSignable(PERSONAL, 'provisional', { ...MOCK, [flag]: '0' }), flag).toBe(false)
    }
  })

  it('provisional: ADAPTER_<NAME>=mock, each said out loud, is the mock bundle too; one real switch is not, and the switch wins over the alias', () => {
    expect(mockBundleInForce(SWITCHED)).toBe(true)
    expect(mockBundleInForce({ ...SWITCHED, NODE_ENV: 'production', APP_ENV: 'dev' })).toBe(true)
    expect(personalTextsSignable(PERSONAL, 'provisional', SWITCHED)).toBe(true)
    for (const name of ADAPTER_NAMES) {
      const real = name === 'ESIGN' ? 'first_party' : 'real'
      expect(mockBundleInForce({ ...SWITCHED, [adapterSwitch(name)]: real }), name).toBe(false)
      expect(mockBundleInForce({ ...MOCK, [adapterSwitch(name)]: real }), name).toBe(false)
    }
    // Staging with every mock explicit is a mock bundle (the staging journeys run on it); production never is.
    expect(mockBundleInForce({ ...SWITCHED, APP_ENV: 'staging' })).toBe(true)
    expect(mockBundleInForce({ ...MOCK, APP_ENV: 'staging' })).toBe(false)
    expect(mockBundleInForce({ ...SWITCHED, APP_ENV: 'production' })).toBe(false)
  })

  it('a company signs on every build and under every status', () => {
    for (const status of ['pending', 'provisional', 'approved'] as const) {
      for (const env of [MOCK, PRODUCTION, NO_SWITCHES]) {
        expect(personalTextsSignable(COMPANY, status, env)).toBe(true)
        expect(() => requirePersonalTextsSignable(COMPANY, undefined, status, env)).not.toThrow()
      }
    }
  })

  it('pending: a personal account signs nothing, even on the mock bundle', () => {
    expect(personalTextsSignable(PERSONAL, 'pending', MOCK)).toBe(false)
    expect(() => requirePersonalTextsSignable(PERSONAL, undefined, 'pending', MOCK)).toThrow(PersonalTextsPending)
  })

  it('approved: a personal account signs on every build', () => {
    for (const env of [MOCK, PRODUCTION, NO_SWITCHES]) expect(personalTextsSignable(PERSONAL, 'approved', env)).toBe(true)
  })

  it('refuses with the caller\'s own refusal and the one code', () => {
    class AreaRefused extends Error {
      constructor(readonly code: string) {
        super(code)
      }
    }
    let caught: unknown = null
    try {
      requirePersonalTextsSignable(PERSONAL, (code) => {
        throw new AreaRefused(code)
      }, 'provisional', PRODUCTION)
    } catch (e) {
      caught = e
    }
    expect(caught).toBeInstanceOf(AreaRefused)
    expect((caught as AreaRefused).code).toBe(PERSONAL_TEXTS_PENDING)
    expect(new PersonalTextsPending().code).toBe('personal_texts_pending')
  })
})

/** `<namespace>.<path>` → the string in messages/<locale>/<namespace>.json, or undefined. */
function message(locale: 'en' | 'tr', key: string): unknown {
  const [ns, ...path] = key.split('.')
  let node: unknown = JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${ns}.json`), 'utf8'))
  for (const p of path) node = node && typeof node === 'object' ? (node as Record<string, unknown>)[p] : undefined
  return node
}

describe('personal texts — the text a personal account signs (R27: new keys, never the company texts moved)', () => {
  const pairs = Object.entries(PERSONAL_TEXT_KEYS) as [BindingTextKey, string][]

  it('every company text and its personal version exist in both locales, as sentences, and differ', () => {
    for (const [company, personal] of pairs) {
      for (const locale of ['en', 'tr'] as const) {
        expect(typeof message(locale, company), `${locale} ${company}`).toBe('string')
        expect(typeof message(locale, personal), `${locale} ${personal}`).toBe('string')
        expect(message(locale, personal), `${locale} ${personal}`).not.toBe(message(locale, company))
      }
    }
  })

  it('every personal version is a legal key; the six W0 drafted are the provisional ones', () => {
    for (const [, personal] of pairs) expect(isLegal(personal), personal).toBe(true)
    const provisional = pairs.map(([, p]) => p).filter((p) => PROVISIONAL_LEGAL_KEYS.some((re) => re.test(p)))
    expect(provisional.sort()).toEqual([
      'market-buyer.nda.bodyPersonal',
      'market-seller.sell.act.confirmPersonal',
      'onboarding.acknowledgements.kinds.finality.bodyPersonal',
      'onboarding.acknowledgements.kinds.marketing_constraints.bodyPersonal',
      'onboarding.acknowledgements.kinds.mirror_intermediation_ban.bodyPersonal',
      'onboarding.acknowledgements.kinds.telemetry_licence.bodyPersonal',
    ])
  })

  it('bindingTextKey: the personal version for a personal account, the company text otherwise', () => {
    for (const [company, personal] of pairs) {
      expect(bindingTextKey(company, PERSONAL)).toBe(personal)
      expect(bindingTextKey(company, COMPANY)).toBe(company)
    }
  })

  it('isBindingTextKey: a key built at run time is a binding text only when it has a personal version', () => {
    for (const [company] of pairs) expect(isBindingTextKey(company), company).toBe(true)
    // A notice and the contributor code have one body for everyone; a personal key is not a company key.
    expect(isBindingTextKey('onboarding.acknowledgements.kinds.contributor_code.body')).toBe(false)
    expect(isBindingTextKey('onboarding.acknowledgements.kinds.imbalance_terms.body')).toBe(false)
    expect(isBindingTextKey('market-buyer.nda.bodyPersonal')).toBe(false)
    expect(isBindingTextKey('toString')).toBe(false)
  })
})

/* THE SITES (R32): every page that shows a binding text asks `bindingTextKey` for the key it
   renders. The literal company key stays in the call (greppable), so the pin is that the literal
   is never handed to a translator directly. */
const SITES: Record<string, string[]> = {
  'app/[locale]/(customer)/market/_sheets/buy.tsx': ['onboarding.acknowledgements.kinds.mirror_intermediation_ban.body', 'market-buyer.nda.body'],
  'app/[locale]/(customer)/market/_sheets/buyer-steps.tsx': ['onboarding.acknowledgements.kinds.mirror_intermediation_ban.body', 'market-buyer.nda.body'],
  'app/[locale]/(customer)/settings/_sheets/read.tsx': ['market-buyer.nda.body'],
  'app/[locale]/(customer)/market/transfers/new/_screens/sell.tsx': ['market-seller.sell.act.confirm'],
}

describe('personal texts — the pages render the text this account signs', () => {
  it.each(Object.entries(SITES))('%s asks bindingTextKey for each binding text it shows', (file, keys) => {
    const src = readFileSync(join(process.cwd(), file), 'utf8')
    for (const key of keys) {
      expect(src, `${file}: ${key}`).toContain(`bindingTextKey('${key}'`)
      const [, ...path] = key.split('.')
      // Neither the full key nor its namespace-relative path is handed to a translator as a
      // literal — only to bindingTextKey.
      const literal = (k: string) => new RegExp(`(?<!bindingTextKey)\\(\\s*['"]${k.replace(/\./g, '\\.')}['"]`)
      expect(src, `${file}: literal ${key}`).not.toMatch(literal(key))
      expect(src, `${file}: literal ${path.join('.')}`).not.toMatch(literal(path.join('.')))
    }
  })

  it('the read sheet derives the acknowledgement body through isBindingTextKey (kinds are built at run time)', () => {
    const src = readFileSync(join(process.cwd(), 'app/[locale]/(customer)/settings/_sheets/read.tsx'), 'utf8')
    expect(src).toContain('isBindingTextKey(companyKey)')
    expect(src).toContain("textOf(kind, locale, tenant)")
  })
})
