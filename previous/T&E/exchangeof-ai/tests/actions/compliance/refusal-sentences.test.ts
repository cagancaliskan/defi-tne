/* A compliance refusal is one SENTENCE and a Details fold (Wave 1 quiet pass, 24 Sep 2026;
   BUILD-SPEC §2.3 W1-L6, DESIGN-DIRECTION X3).

   components/compliance/compliance-form.tsx and waitlist-decision.tsx render the house
   <Refusal>, whose visible words are `compliance.shared.refused.<code>` — the code, the corpus
   rule and the audit id sit in the fold. Before, the banner opened with an uppercase "REF · code"
   line and printed the action's raw `detail` (a permission slug, an English engineering note)
   as the only sentence. So every code a compliance form can meet needs a sentence, in both
   locales, and each sentence is the plain "what happened. Who can act." of §2.4: at most
   fifteen words, and no digit (a number reaches a message only through a placeholder).

   Read from `messages/**` directly — the source the merged bundle is built from. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { COMPLIANCE_REFUSALS, complianceRefusalRule } from '@/components/compliance/refusals'

const ROOT = join(__dirname, '..', '..', '..')
const LOCALES = ['en', 'tr'] as const
type Tree = { [k: string]: string | Tree }
const load = (locale: string): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', locale, 'compliance.json'), 'utf8')) as Tree

/** The codes the waitlist forms meet: they post to the auth package's actions
 *  (lib/actions/auth/waitlist.ts), whose refusals are auth codes. */
const WAITLIST_CODES = ['org_creation_refused', 'waitlist_application_incomplete', 'permission_denied', 'impersonation_refused'] as const

const words = (s: string) => s.split(/(?<=[.!?])\s+/).map((x) => x.split(/\s+/).filter((w) => /[\p{L}{]/u.test(w)).length)

describe('compliance refusals — a sentence for every code, in both locales', () => {
  for (const locale of LOCALES) {
    const refused = (load(locale).shared as Tree).refused as Record<string, string>

    it(`${locale}: every code in COMPLIANCE_REFUSALS, and every waitlist code, has its sentence`, () => {
      for (const code of [...Object.keys(COMPLIANCE_REFUSALS), ...WAITLIST_CODES]) expect(refused[code], code).toBeTruthy()
      expect(refused.fallback, 'the sentence for a code with none of its own').toBeTruthy()
    })

    it(`${locale}: each sentence is at most fifteen words, and carries no digit`, () => {
      for (const [code, text] of Object.entries(refused)) {
        for (const n of words(text)) expect(n, `${code}: "${text}"`).toBeLessThanOrEqual(15)
        expect(text, code).not.toMatch(/\d/)
      }
    })
  }

  it('the sentence is words, never the code again', () => {
    const refused = (load('en').shared as Tree).refused as Record<string, string>
    for (const [code, text] of Object.entries(refused)) expect(text, code).not.toMatch(/[a-z]+_[a-z_]+/)
  })

  it('the impersonation rule covers a halt as well as a four-eyes signature (Wave 0 residual)', () => {
    const rule = complianceRefusalRule('impersonation_refused')
    expect(rule).toMatch(/halt/)
    expect(rule).toMatch(/four-eyes/)
    expect(rule).toMatch(/08 §11/)
  })
})
