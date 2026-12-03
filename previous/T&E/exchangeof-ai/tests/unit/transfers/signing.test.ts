/* The one e-signature door of the transfers package (lib/actions/transfers/core/signing.ts) and its fourth argument
   (Round 4 · Part 3 · Stage A, the SEAMS lane, item 1): each act records the document sha256 and the words its own
   screen showed — the Buy sheet's sentence, the buyer confirmation's whole act (whose consent sha256 is the
   confirmation text's own), the settled price's document under the default words. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sign = vi.fn<(envelopeId: string, act: unknown) => Promise<{ state: 'signed' }>>(async () => ({ state: 'signed' as const }))
vi.mock('@/adapters', () => ({ adapters: async () => ({ esign: { sign } }) }))

import { ESIGN_CONSENT, sha256Text, type SigningAct } from '@/lib/auth/signing-act'
import { BUY_ORDER_CONSENT_KEY, buyOrderConsent, buyerConfirmationConsent, signEnvelope } from '@/lib/actions/transfers/core/signing'
import { confirmationText } from '@/lib/transfers/confirmation-text'
import type { Actor } from '@/lib/actions/transfers/actor'
import enMarketBuyer from '@/messages/en/market-buyer.json'
import trMarketBuyer from '@/messages/tr/market-buyer.json'

const actor: Actor = {
  userId: '11111111-1111-4111-8111-111111111111',
  role: null,
  tenantId: '22222222-2222-4222-8222-222222222222',
  orgType: null,
  ip: '203.0.113.7',
  sessionId: 'session-1',
  stepUpAt: '2026-10-12T09:00:00.000Z',
  impersonatedBy: null,
}
const SHA = 'a'.repeat(64)

function lastAct(): SigningAct {
  const call = sign.mock.calls.at(-1)
  if (!call) throw new Error('esign.sign was not called')
  return call[1] as SigningAct
}

beforeEach(() => sign.mockClear())

describe('signEnvelope — the fourth argument', () => {
  it('without it, signs under the default words and the envelope’s own sha (the act before)', async () => {
    await expect(signEnvelope('env-1', actor, 'signer')).resolves.toEqual({ state: 'signed' })
    const act = lastAct()
    expect(act.consentTextKey).toBe(ESIGN_CONSENT.key)
    expect(act.consentTextSha256).toBe(sha256Text(ESIGN_CONSENT.text))
    expect(act).not.toHaveProperty('documentSha256')
  })

  it('passes the document sha256 the screen showed', async () => {
    await signEnvelope('env-1', actor, 'countersigner', { documentSha256: SHA })
    const act = lastAct()
    expect(act.documentSha256).toBe(SHA)
    expect(act.role).toBe('countersigner')
    expect(act.consentTextKey).toBe(ESIGN_CONSENT.key)
  })

  it('passes the consent words the screen showed', async () => {
    const consent = buyOrderConsent('tr')
    await signEnvelope('env-1', actor, 'signer', { documentSha256: SHA, consent })
    const act = lastAct()
    expect(act.consentTextKey).toBe(`${BUY_ORDER_CONSENT_KEY}@tr`)
    expect(act.consentTextSha256).toBe(sha256Text(trMarketBuyer.buy.confirm.consequence))
  })

  it('still refuses a job (no person) before anything is asked', async () => {
    await expect(signEnvelope('env-1', { ...actor, userId: null }, 'signer', { documentSha256: SHA })).rejects.toThrow()
    expect(sign).not.toHaveBeenCalled()
  })
})

describe('the words each transfers screen showed', () => {
  it('the buyer’s order: the Buy sheet’s sentence beside its button, per language', () => {
    expect(buyOrderConsent('en')).toEqual({ key: 'market-buyer.buy.confirm.consequence@en', text: enMarketBuyer.buy.confirm.consequence })
    expect(buyOrderConsent('tr').key).toBe('market-buyer.buy.confirm.consequence@tr')
    expect(buyOrderConsent('tr').text).toBe(trMarketBuyer.buy.confirm.consequence)
  })

  it('the buyer’s confirmation: the whole act, whose consent sha256 IS the confirmation text’s sha256', () => {
    for (const locale of ['en', 'tr'] as const) {
      const words = confirmationText(locale, { org: 'Lakeshore Analytics Ltd', billingMoves: true, priceBelowZero: false })
      const consent = buyerConfirmationConsent(words)
      expect(consent.key).toBe(`transfers.buyerConfirm.act.v1@${locale}`)
      expect(sha256Text(consent.text)).toBe(words.sha256)
      expect(consent.text.split('\n')).toEqual(words.lines)
    }
  })
})
