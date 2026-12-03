/* lib/auth/signing-act.ts — what a first-party signature records besides the click (Round 4 · Part 3 · Stage A, lane L5;
   ADR-0017 §3 decision 8). The database side (core.esign_sign storing it, refusing a mismatch) is
   tests/db/esign-sign.test.ts; this is the pure act:

     · the person and the organisation from the session; an impersonated session, or none, builds no act;
     · the NETWORK, never the machine (coarsenIp: IPv4 /24, IPv6 /48);
     · the session as a sha256 under its own label — never the id;
     · the step-up instant as the MFA time, a malformed one dropped;
     · the consent words by key and sha256, the default ESIGN_CONSENT or the act's own;
     · the document sha256 the person was shown, normalised, a malformed one refused;
     · the user agent one line, at most 512 characters; null outside a request. */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { EsignRefusedError } from '@/adapters/errors'
import { buildSigningAct, clampUserAgent, consentWordsOf, ESIGN_CONSENT, sessionSha256, signingActOf, USER_AGENT_MAX } from '@/lib/auth/signing-act'

const ME = '11111111-1111-4111-8111-111111111111'
const ORG = '22222222-2222-4222-8222-222222222222'
const SHA = 'ab'.repeat(32)
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex')

const session = {
  sessionId: 'sess_7Hq2-very-secret-bearer',
  userId: ME,
  organizationId: ORG,
  ip: '198.51.100.23',
  stepUpAt: '2026-10-12T08:30:00.000Z',
  impersonatedBy: null,
}

describe('buildSigningAct', () => {
  it('records the person, the organisation, the network, the session hash, the step-up time and the consent words', () => {
    const act = buildSigningAct(session, 'signer', { documentSha256: SHA.toUpperCase(), userAgent: 'Mozilla/5.0' })
    expect(act).toEqual({
      userId: ME,
      role: 'signer',
      tenantId: ORG,
      ip: '198.51.100.0',
      userAgent: 'Mozilla/5.0',
      sessionSha256: sha(`esign-session/v1:${session.sessionId}`),
      mfaAt: '2026-10-12T08:30:00.000Z',
      consentTextKey: 'esign.consent.first_party.v1',
      consentTextSha256: sha(ESIGN_CONSENT.text),
      documentSha256: SHA,
    })
    expect(JSON.stringify(act)).not.toContain(session.sessionId)
    expect(sessionSha256(session.sessionId)).toBe(act.sessionSha256)
  })

  it('keeps an IPv6 address to its /48', () => {
    expect(buildSigningAct({ ...session, ip: '2001:db8:abcd:12::1' }, 'countersigner').ip).toBe('2001:db8:abcd::')
  })

  it('records the act\'s own consent words when the screen showed others', () => {
    const act = buildSigningAct(session, 'countersigner', { consent: { key: 'market.buyer.confirm.tick', text: 'I confirm the price and units.' } })
    expect(act.consentTextKey).toBe('market.buyer.confirm.tick')
    expect(act.consentTextSha256).toBe(sha('I confirm the price and units.'))
    expect(act.documentSha256).toBeUndefined()
  })

  it('leaves out what the session does not have (a seeded signature): no network, session, MFA time or organisation', () => {
    const act = buildSigningAct({ userId: ME }, 'signer')
    expect(act).toMatchObject({ tenantId: null, ip: null, userAgent: null, sessionSha256: null, mfaAt: null })
  })

  it('drops a step-up stamp that is not an instant', () => {
    expect(buildSigningAct({ ...session, stepUpAt: 'yesterday' }, 'signer').mfaAt).toBeNull()
  })

  it('refuses an impersonated session, a session with no person, a malformed sha256 and malformed consent words', () => {
    const reason = (f: () => unknown): string | null => {
      try {
        f()
        return null
      } catch (e) {
        return e instanceof EsignRefusedError ? e.reason : 'other'
      }
    }
    expect(reason(() => buildSigningAct({ ...session, impersonatedBy: '33333333-3333-4333-8333-333333333333' }, 'signer'))).toBe('impersonation_refused')
    expect(reason(() => buildSigningAct({ ...session, userId: null }, 'signer'))).toBe('not_the_signer')
    expect(reason(() => buildSigningAct({ ...session, userId: 'not-a-uuid' }, 'signer'))).toBe('not_the_signer')
    expect(reason(() => buildSigningAct(session, 'signer', { documentSha256: 'xyz' }))).toBe('invalid')
    expect(reason(() => buildSigningAct(session, 'signer', { consent: { key: 'Bad Key', text: 'words' } }))).toBe('invalid')
    expect(reason(() => buildSigningAct(session, 'signer', { consent: { key: 'ok.key', text: '  ' } }))).toBe('invalid')
    // A screen's key carries its message path and language: `market-seller.sell.act.confirmPersonal@tr` is a key.
    expect(buildSigningAct(session, 'signer', { consent: { key: 'market-seller.sell.act.confirmPersonal@tr', text: 'words' } }).consentTextKey).toBe('market-seller.sell.act.confirmPersonal@tr')
  })
})

describe('consentWordsOf', () => {
  const catalogue = {
    namespace: 'market-seller',
    en: { sell: { act: { confirm: 'I confirm and sign.', pledge: 'I sign this pledge for {company}.' } } },
    tr: { sell: { act: { confirm: 'Onaylıyor ve imzalıyorum.', pledge: '{company} adına bu taahhüdü imzalıyorum.' } } },
  }

  it('reads the tick\'s words by full key in the language the form posted, and keys them `<key>@<locale>`', () => {
    expect(consentWordsOf(catalogue, 'market-seller.sell.act.confirm', 'tr')).toEqual({ key: 'market-seller.sell.act.confirm@tr', text: 'Onaylıyor ve imzalıyorum.' })
    expect(consentWordsOf(catalogue, 'market-seller.sell.act.confirm', 'en').text).toBe('I confirm and sign.')
    expect(buildSigningAct(session, 'signer', { consent: consentWordsOf(catalogue, 'market-seller.sell.act.confirm', 'en') })).toMatchObject({
      consentTextKey: 'market-seller.sell.act.confirm@en',
      consentTextSha256: sha('I confirm and sign.'),
    })
  })

  it('fills the label\'s arguments with what the screen showed, and refuses one left unfilled', () => {
    expect(consentWordsOf(catalogue, 'market-seller.sell.act.pledge', 'en', { company: 'Acme Ltd' }).text).toBe('I sign this pledge for Acme Ltd.')
    expect(() => consentWordsOf(catalogue, 'market-seller.sell.act.pledge', 'en')).toThrow(EsignRefusedError)
  })

  it('refuses a key outside the namespace, or one the catalogue does not hold', () => {
    expect(() => consentWordsOf(catalogue, 'transfers.sheet.sign', 'en')).toThrow(EsignRefusedError)
    expect(() => consentWordsOf(catalogue, 'market-seller.sell.act.nothing', 'en')).toThrow(EsignRefusedError)
    expect(() => consentWordsOf(catalogue, 'market-seller.sell.act', 'en')).toThrow(EsignRefusedError)
  })
})

describe('the user agent', () => {
  it('is one line and at most USER_AGENT_MAX characters; empty is none', () => {
    expect(clampUserAgent('a\nb\tc')).toBe('a b c')
    expect(clampUserAgent('x'.repeat(USER_AGENT_MAX + 50))).toHaveLength(USER_AGENT_MAX)
    expect(clampUserAgent('   ')).toBeNull()
    expect(clampUserAgent(undefined)).toBeNull()
  })

  it('is null outside a request (no headers to read), and the caller\'s when given', async () => {
    expect((await signingActOf(session, 'signer')).userAgent).toBeNull()
    expect((await signingActOf(session, 'signer', { userAgent: 'curl/8' })).userAgent).toBe('curl/8')
  })
})
