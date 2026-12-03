/* onerousIndicated — 05 §2.6: "a boolean with a reason string, never a conclusion." This
   file also runs the reason text through the real copy-gate deny list
   (scripts/copy-gate/deny.ts) directly, per the brief: "reasons pass the copy gate (run
   scripts/copy-gate deny list in the test)". This is a package-local guard in addition to
   the whole-app `pnpm lint:copy` gate — it fails here, in-package, before a bad reason
   string ever reaches the app-wide scan. */
import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { basisMix, onerousIndicated } from '@/domain/spread'
import type { MarketReference } from '@/domain/spread'
import { DENY, PATTERNS } from '@/scripts/copy-gate/deny'
import { ALLOW } from '@/scripts/copy-gate/allowlist'

function ref(basis: MarketReference['basis'], weight = 1): MarketReference {
  return { basis, rate: new Decimal(10), weight: new Decimal(weight) }
}

/** A minimal, direct re-application of the deny list + patterns to one string, honouring
 *  the same allowlist rows the real lint-copy.ts does (so 'provision question' passes). */
function copyGateViolations(text: string): string[] {
  const violations: string[] = []
  const lower = text.toLowerCase()
  for (const { s } of DENY) {
    const needle = s.toLowerCase()
    let at = lower.indexOf(needle)
    while (at !== -1) {
      const allowed = ALLOW.some((a) => {
        if (a.file !== '*') return false
        const n = a.needle.toLowerCase()
        let i = lower.indexOf(n)
        while (i !== -1) {
          if (at >= i && at < i + n.length) return true
          i = lower.indexOf(n, i + 1)
        }
        return false
      })
      if (!allowed) violations.push(`DENY "${s}"`)
      at = lower.indexOf(needle, at + 1)
    }
  }
  for (const { re, why } of PATTERNS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
    if (g.test(text)) violations.push(`PATTERN ${re} (${why})`)
  }
  return violations
}

describe('onerousIndicated', () => {
  it('flags false when the committed rate is at or below market p50', () => {
    const out = onerousIndicated(new Decimal(10), new Decimal(12), basisMix([ref('desk_brokered')]))
    expect(out.flag).toBe(false)
  })
  it('flags true when the committed rate is above market p50', () => {
    const out = onerousIndicated(new Decimal(15), new Decimal(10), basisMix([ref('desk_brokered')]))
    expect(out.flag).toBe(true)
  })
  it('notes the suppressed basis mix in the reason when posted/modelled > 0.80', () => {
    const suppressed = onerousIndicated(new Decimal(15), new Decimal(10), basisMix([ref('posted_rate', 100)]))
    expect(suppressed.reason).toMatch(/80%/)
    const unsuppressed = onerousIndicated(new Decimal(15), new Decimal(10), basisMix([ref('desk_brokered', 100)]))
    expect(unsuppressed.reason).not.toMatch(/80%/)
  })
  it('uses the PRD §2.6-permitted wording "provision question"', () => {
    const out = onerousIndicated(new Decimal(15), new Decimal(10), basisMix([ref('desk_brokered')]))
    expect(out.reason).toContain('provision question')
  })

  it('every reason string this function can produce passes the copy gate deny list', () => {
    const scenarios: [Decimal, Decimal, ReturnType<typeof basisMix>][] = [
      [new Decimal(10), new Decimal(12), basisMix([ref('desk_brokered')])],
      [new Decimal(10), new Decimal(10), basisMix([])],
      [new Decimal(15), new Decimal(10), basisMix([ref('desk_brokered', 100)])],
      [new Decimal(15), new Decimal(10), basisMix([ref('posted_rate', 100)])],
      [new Decimal(15), new Decimal(10), basisMix([ref('posted_rate', 79), ref('desk_brokered', 21)])],
    ]
    for (const [committed, market, mix] of scenarios) {
      const { reason } = onerousIndicated(committed, market, mix)
      expect(copyGateViolations(reason), reason).toEqual([])
    }
  })
})
