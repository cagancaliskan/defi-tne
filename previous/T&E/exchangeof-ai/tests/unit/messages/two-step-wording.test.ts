/* Two-step sign-in is required for the ACCOUNT, not "your role" (DECISIONS-SPEC D2, J13; W2 C0).
   The six customer-reachable keys say "Your account needs…" — true for every seat that needs it,
   staff included, and free of a role word a personal or one-person account would meet (D12). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

type Tree = { [k: string]: string | Tree }
const load = (l: string, ns: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', l, `${ns}.json`), 'utf8')) as Tree
const at = (t: Tree, key: string): unknown => key.split('.').reduce<unknown>((n, k) => (n && typeof n === 'object' ? (n as Tree)[k] : undefined), t)

const HOLD = ['auth.refusals.mfa_required', 'account.security.holdMfa', 'account.refusals.mfa_required']
const CANNOT_TURN_OFF = ['auth.refusals.mfa_required_for_role', 'account.refusals.mfa_required_for_role']
const REQUIRED = ['account.twoStep.required']

const value = (l: string, full: string) => {
  const [ns, ...rest] = full.split('.')
  return at(load(l, ns), rest.join('.'))
}

describe('the two-step wording', () => {
  it.each([...HOLD, ...CANNOT_TURN_OFF, ...REQUIRED])('%s says "your account", never "your role", in both locales', (key) => {
    expect(value('en', key)).toMatch(/^(Your account needs two-step sign-in|Required for your account)/)
    expect(value('en', key)).not.toMatch(/\brole\b/i)
    expect(value('tr', key)).toMatch(/^Hesabınız/)
    expect(value('tr', key)).not.toMatch(/rol/i)
  })

  it('the hold keys read the same sentence, and so do the two cannot-turn-off keys', () => {
    for (const l of ['en', 'tr']) {
      expect(new Set(HOLD.map((k) => value(l, k))).size, l).toBe(1)
      expect(new Set(CANNOT_TURN_OFF.map((k) => value(l, k))).size, l).toBe(1)
    }
  })
})
