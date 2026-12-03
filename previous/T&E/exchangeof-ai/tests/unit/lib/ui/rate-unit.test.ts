/* A committed rate's unit reads as words (Round 4 · Part 1, lane B; budget row P12): the
   commitment page printed `per_ptu_month` beside the rate. `rateUnitLabel` (lib/ui/labels.ts)
   reads `register.form.unit.*` and gives an unknown unit back as its own words, never a throw. */
import { describe, expect, it } from 'vitest'

import { rateUnitLabel } from '@/lib/ui/labels'
import enRegister from '@/messages/en/register.json'
import trRegister from '@/messages/tr/register.json'

/** A translator over one locale's register.json, namespaced like `getTranslations('register')`
 *  — or a root one when `root` is set. It THROWS on a missing key, as next-intl does. */
function translator(register: Record<string, unknown>, root: boolean) {
  const tree: Record<string, unknown> = root ? { register } : register
  const get = (key: string) => key.split('.').reduce<unknown>((a, k) => (a && typeof a === 'object' ? (a as Record<string, unknown>)[k] : undefined), tree)
  const t = (key: string) => {
    const v = get(key)
    if (typeof v !== 'string') throw new Error(`MISSING_MESSAGE: Could not resolve '${key}'`)
    return v
  }
  t.has = (key: string) => typeof get(key) === 'string'
  return t
}

describe('rateUnitLabel', () => {
  it('reads the four known units from the register messages, through the root translator', () => {
    const en = translator(enRegister, true)
    expect(rateUnitLabel(en, 'per_ptu_month')).toBe('per PTU-month')
    expect(rateUnitLabel(en, 'per_gsu_month')).toBe('per GSU-month')
    expect(rateUnitLabel(en, 'per_gpu_hour')).toBe('per GPU-hour')
    expect(rateUnitLabel(en, 'per_mtok')).toBe('per million tokens')
  })

  it('reads them through the register translator when given its prefix, in Turkish too', () => {
    const tr = translator(trRegister, false)
    expect(rateUnitLabel(tr, 'per_ptu_month', 'form.unit')).toBe((trRegister as { form: { unit: { ptuMonth: string } } }).form.unit.ptuMonth)
  })

  it('an unknown unit comes back as its own words, with no underscore and no throw', () => {
    const en = translator(enRegister, true)
    expect(rateUnitLabel(en, 'per_foo_bar')).toBe('per foo bar')
    expect(rateUnitLabel({}, 'per_ptu_month')).toBe('per ptu month')
  })
})
