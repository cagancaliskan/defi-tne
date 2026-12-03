/* The chip a provider's request carries follows the transfer once it moves past the provider's
   approval (walk loop 3: "the chip still says Consented after delivery"). */
import { describe, expect, it } from 'vitest'

import { requestChipOf } from '@/lib/ui/request-chip'

describe('requestChipOf', () => {
  it('keeps the request\'s own word until the transfer moves on', () => {
    expect(requestChipOf('sent', 'consent_requested')).toMatchObject({ table: 'request', code: 'sent' })
    expect(requestChipOf('consented', 'consented')).toMatchObject({ table: 'request', code: 'consented' })
    expect(requestChipOf('refused', 'refused')).toMatchObject({ table: 'request', code: 'refused' })
    expect(requestChipOf('consented', null)).toMatchObject({ table: 'request', code: 'consented' })
  })

  it('follows the transfer after delivery: Delivered, Paid, Complete', () => {
    expect(requestChipOf('consented', 'executed')).toEqual({ table: 'slice', code: 'executed', tone: 'progress' })
    expect(requestChipOf('consented', 'settled')).toEqual({ table: 'slice', code: 'settled', tone: 'done' })
    expect(requestChipOf('consented', 'printed')).toEqual({ table: 'slice', code: 'printed', tone: 'done' })
  })

  it('says so when a consented transfer fell through', () => {
    expect(requestChipOf('consented', 'failed_execution')).toEqual({ table: 'slice', code: 'failed_execution', tone: 'refused' })
    expect(requestChipOf('consented', 'refunded')).toMatchObject({ table: 'slice', code: 'refunded' })
  })
})
