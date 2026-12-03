/* Every reason a transfer can end with has its word (Round 4 · Part 2 · FIX, 12 Oct 2026).

   The Market's transfer sheet glosses an exit through `glosses().reason`
   (app/[locale]/(customer)/market/_components/labels.ts), and it used to look the code up blind:
   `MISSING_MESSAGE: market-common.exitReason.refused` took the whole sheet down for a slice the
   provider refused (e2e/journeys/workspace.spec.ts:309, "a row of Your transfers opens its sheet").
   A slice's exit reason defaults to its exit STATE (db/migrations/0602 `coalesce(exit_reason,
   state)`; the exits of db/migrations/0007's transition table), and the lifecycle writes its own
   (lib/actions/transfers/core/exits.ts). The two the buyer's own words carry
   (`buyer_declined`, `confirmation_lapsed`) are glossed from `transfers.exitReason`. */
import { describe, expect, it } from 'vitest'

import enMarket from '@/messages/en/market-common.json'
import trMarket from '@/messages/tr/market-common.json'
import enTransfers from '@/messages/en/transfers.json'
import trTransfers from '@/messages/tr/transfers.json'

/** The slice's exit states (0007) and the reasons the lifecycle writes (exits.ts). */
const SLICE_EXITS = ['withdrawn', 'expired', 'refused', 'failed_execution', 'refunded', 'funding_lapsed', 'withdrawn_after_match'] as const
const BUYER_EXITS = ['buyer_declined', 'confirmation_lapsed'] as const

describe('a transfer exit reads as words', () => {
  it.each([
    ['en', enMarket, enTransfers],
    ['tr', trMarket, trTransfers],
  ] as const)('%s', (_locale, market, transfers) => {
    const words = market.exitReason as Record<string, string>
    for (const code of SLICE_EXITS) {
      expect(words[code], `market-common.exitReason.${code}`).toBeTruthy()
    }
    for (const code of SLICE_EXITS) {
      expect(words[code], code).not.toMatch(/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/)
    }
    const buyer = transfers.exitReason as Record<string, string>
    for (const code of BUYER_EXITS) expect(buyer[code], `transfers.exitReason.${code}`).toBeTruthy()
  })
})
