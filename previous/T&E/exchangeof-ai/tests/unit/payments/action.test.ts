/* The payer's own step, without a database (Round 4 · Part 3 · Stage A, lane L3b; lib/payments/action.ts). The trip
   itself — the open collect, the processor's page, the way back through the reconciler — and the mail's row run on a
   clone in tests/db/payment-method-v2.test.ts. Here: the mail is in the catalogue with nothing to seal, the link is
   the app's own door, the key is per operation and person, and a notice that cannot read anything queues nothing
   and throws nothing (the collection is recorded whatever the mail does). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: async () => {
    throw new Error('no database here')
  },
  raw: () => ({}),
  rows: async () => [],
  toIso: (v: unknown) => v,
}))

import { mailTemplate } from '@/lib/mail/catalogue'
import { mailBody } from '@/lib/mail/render'
import { PAYMENT_ACTION_MAIL, noticePaymentAction, payerFundingStep, paymentActionMailKey, paymentActionMailUrl } from '@/lib/payments/action'

const SLICE = '0f1e2d3c-4b5a-4968-8776-655443322110'

describe('payment.action_required (the mail)', () => {
  it('is in the catalogue: transactional, name + instrument + url, nothing sealed (the door opens nothing without a seat)', () => {
    const t = mailTemplate(PAYMENT_ACTION_MAIL)
    expect(t).toMatchObject({ id: 'payment.action_required', class: 'transactional', sealedVars: [] })
    expect([...(t?.vars ?? [])].sort()).toEqual(['instrument', 'name', 'url'])
    for (const locale of ['en', 'tr'] as const) {
      const b = mailBody(locale, PAYMENT_ACTION_MAIL)
      expect(b?.body, locale).toContain('{url}')
      expect(b?.body, locale).toContain('{instrument}')
      expect(b?.body, locale).toContain('{name}')
    }
  })

  it("links the app's own door for the slice, in the reader's locale, under the app's origin", () => {
    expect(paymentActionMailUrl('http://localhost:3000', 'en', SLICE)).toBe(`http://localhost:3000/en/go/payment-action?id=${SLICE}`)
    expect(paymentActionMailUrl('https://app.example/', 'tr', SLICE)).toBe(`https://app.example/tr/go/payment-action?id=${SLICE}`)
    expect(paymentActionMailUrl('https://app.example', 'tr', SLICE)).not.toContain('mock-hosted')
  })

  it('is keyed once per operation and person', () => {
    expect(paymentActionMailKey('op-1', 'u-1')).toBe('payment_action:op-1:u-1')
    expect(paymentActionMailKey('op-1', 'u-2')).not.toBe(paymentActionMailKey('op-1', 'u-1'))
  })

  it('a notice that cannot read the operation queues nothing and never throws', async () => {
    const send = vi.fn()
    await expect(noticePaymentAction('op-1', { adapters: async () => ({ mailer: { send } as never }), origin: 'http://localhost:3000' })).resolves.toBe(0)
    expect(send).not.toHaveBeenCalled()
  })
})

describe("the transfer sheet's funding step (the Home row 'Confirm with your bank' lands here)", () => {
  it('is offered to the buyer while the slice waits at consent_requested with funding pending (0606 keeps it there)', () => {
    expect(payerFundingStep('consent_requested', true, 'buying')).toBe(true)
    expect(payerFundingStep('consented', true, 'buying')).toBe(true)
    expect(payerFundingStep('consent_requested', false, 'buying')).toBe(false)
    expect(payerFundingStep('consent_requested', true, 'selling')).toBe(false)
    expect(payerFundingStep('executed', true, 'buying')).toBe(false)
  })

  it("is tested before the plain consent_requested step, so the door to /go/payment-action is drawn", () => {
    const src = readFileSync(join(process.cwd(), 'app/[locale]/(customer)/market/_sheets/transfer.tsx'), 'utf8')
    const step = src.indexOf('payerFundingStep(slice.state, slice.fundingPending, model.side)')
    const plain = src.indexOf("slice.state === 'consent_requested'")
    expect(step).toBeGreaterThan(-1)
    expect(plain).toBeGreaterThan(step)
    expect(src.slice(step, plain)).toContain("'payment-action'")
  })
})
