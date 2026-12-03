/* Walk loop 2 re-walk: a lift refused by the transfer core (`buyer_concentration`,
   `attestation_failed`, `price_outside_corridor`, `listing_not_listed`) reaches the Buy sheet under
   its own code (`toBuyerState`), and the sheet shows `labels.refusalRule[code] ?? labels.fallback`.
   Without its own sentence the buyer read "Something went wrong" for a press that cannot succeed.
   This pins that the sheet words each of them, in both locales, and that none carries a digit
   or the core's detail. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const CODES = ['buyer_concentration', 'attestation_failed', 'price_outside_corridor', 'listing_not_listed'] as const

describe('the Buy sheet words the core refusals a lift can meet', () => {
  it('lists each code among the sheet refusals', () => {
    const sheet = readFileSync(join(ROOT, 'app/[locale]/(customer)/market/_sheets/buy.tsx'), 'utf8')
    const list = sheet.slice(sheet.indexOf('function buyerRefusals('), sheet.indexOf('] as const', sheet.indexOf('function buyerRefusals(')))
    for (const code of CODES) expect(list, code).toContain(`'${code}'`)
  })

  it.each(['en', 'tr'])('%s: every one has a sentence of its own, without a digit', (locale) => {
    const m = JSON.parse(readFileSync(join(ROOT, `messages/${locale}/market-buyer.json`), 'utf8')) as { refusals: Record<string, string> }
    for (const code of CODES) {
      expect(m.refusals[code], `${locale} ${code}`).toBeTruthy()
      expect(m.refusals[code], `${locale} ${code}`).not.toMatch(/\d/)
    }
  })
})
