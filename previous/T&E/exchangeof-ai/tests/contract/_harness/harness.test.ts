/* The contract harness, testing itself (Round 4 · Part 3 · Stage A, lane L1). The vendor contract tests
   (tests/contract/<vendor>/, lanes L2–L10) stand on this: replay through the one network path, the scrubbing every
   recording passes, the live switch. The fixture here is SYNTHETIC (it says so in its `source`). */
import { afterEach, describe, expect, it } from 'vitest'

import { EgressRefusedError } from '@/adapters/errors'
import { observeForRecording, vendorFetch } from '@/adapters/shared/http'
import { loadFixture, type VendorFixture } from './fixture'
import { contractMode, liveSkipReason, matchKey, replayFixture, type Replay } from './replay'
import { SCRUBBED, scrubBody, scrubHeaders, scrubJson, scrubString, scrubUrl } from './scrub'

const FIXTURE = 'tests/contract/_harness/fixtures/ecb-daily.json'
let r: Replay | undefined

afterEach(() => {
  r?.done()
  r = undefined
})

describe('replay through the one network path', () => {
  it('answers in recorded order (the 503 is retried, as the allowlist says), and every interaction is used', async () => {
    const f = loadFixture('ecb', 'harness-self-test', FIXTURE)
    r = replayFixture(f)
    const res = await vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', headers: { Accept: 'application/xml' } })
    expect(res.status).toBe(200)
    expect(res.text()).toContain('currency="TRY"')
    expect(r.sent).toHaveLength(2)
    expect(r.sent[0]!.headers.accept).toBe('application/xml')
    r.assertAllConsumed()
  })

  it('refuses a request the fixture did not record — net connect is impossible while replaying', async () => {
    const f = loadFixture('ecb', 'harness-self-test', FIXTURE)
    r = replayFixture({ ...f, interactions: f.interactions.slice(1) })
    await expect(vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml' })).rejects.toThrow(/expected GET/)
  })

  it('reports an interaction never requested', () => {
    r = replayFixture(loadFixture('ecb', 'harness-self-test', FIXTURE))
    expect(() => r!.assertAllConsumed()).toThrow(/never requested/)
  })

  it('still enforces the allowlist under replay: a refused URL never reaches the fixture', async () => {
    r = replayFixture(loadFixture('ecb', 'harness-self-test', FIXTURE))
    await expect(vendorFetch({ vendor: 'ecb', method: 'POST', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml' })).rejects.toBeInstanceOf(EgressRefusedError)
    expect(r.sent).toHaveLength(0)
  })

  it('replay is the same twice (replay sameness)', async () => {
    const f: VendorFixture = loadFixture('ecb', 'harness-self-test', FIXTURE)
    const once = async () => {
      const rr = replayFixture(f)
      try {
        return (await vendorFetch({ vendor: 'ecb', method: 'GET', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml' })).text()
      } finally {
        rr.done()
      }
    }
    expect(await once()).toBe(await once())
  })

  it('matches on method, origin, path and the query KEYS', () => {
    expect(matchKey('GET', 'https://api.stripe.com/v1/x?b=2&a=1')).toBe('GET https://api.stripe.com/v1/x?a&b')
    expect(matchKey('GET', 'https://api.stripe.com/v1/x?a=[SCRUBBED]')).toBe(matchKey('GET', 'https://api.stripe.com/v1/x?a=real'))
  })
})

describe('scrubbing a recording', () => {
  it('keeps only allowlisted header names, and scrubs the secret ones to their name', () => {
    const h = scrubHeaders({ Authorization: 'Bearer sk_live_abcdefghijkl', 'Idempotency-Key': 'collect:1', Cookie: 'sid=1', 'Stripe-Signature': 't=1,v1=abc', 'Request-Id': 'req_1' })
    expect(h).toEqual({ authorization: SCRUBBED, 'idempotency-key': 'collect:1', 'stripe-signature': SCRUBBED, 'request-id': 'req_1' })
  })

  it('scrubs people, bank accounts and credentials out of JSON and forms, and key shapes anywhere', () => {
    const json = scrubJson({ id: 'cus_1', email: 'a@b.example', individual: { first_name: 'Ada', dob: { day: 1 } }, external_account: { iban: 'TR00', last4: '6789' }, note: 'key sk_test_abcdefghij in prose' }) as Record<string, unknown>
    expect(json.id).toBe('cus_1')
    expect(json.email).toBe(SCRUBBED)
    expect((json.individual as Record<string, unknown>).first_name).toBe(SCRUBBED)
    expect((json.external_account as Record<string, unknown>).iban).toBe(SCRUBBED)
    expect((json.external_account as Record<string, unknown>).last4).toBe('6789')
    expect(json.note).toBe(`key ${SCRUBBED} in prose`)
    expect(scrubBody('amount=100&customer_email=x%40y.example&metadata[name]=Ada', 'application/x-www-form-urlencoded')).not.toMatch(/Ada|x%40y/)
    expect(scrubBody('{"token":"prd:abcdefghijk"}', 'application/json')).not.toContain('prd:')
  })

  it('scrubs a Postmark message: parties by key and addresses by shape, in prose too', () => {
    const out = JSON.parse(
      scrubBody(
        JSON.stringify({
          From: 'Exchange <noreply@exchangeof.example>',
          To: 'ayse.yilmaz@example.com',
          Cc: 'ops@example.com',
          Bcc: 'audit@example.com',
          ReplyTo: 'help@example.com',
          ToFull: [{ Email: 'ayse.yilmaz@example.com', Name: 'Ayse Yilmaz', MailboxHash: '' }],
          Subject: 'Hello',
          TextBody: 'Write to ayse.yilmaz@example.com or call +905350000000.',
          MessageID: 'b7bc2f4a-e38e-4336-af7d-e6c392c2f817',
          Tag: 'verify',
        }),
        'application/json',
      ),
    ) as Record<string, unknown>
    for (const k of ['From', 'To', 'Cc', 'Bcc', 'ReplyTo']) expect(out[k]).toBe(SCRUBBED)
    expect(out.ToFull).toEqual([{ Email: SCRUBBED, Name: SCRUBBED, MailboxHash: '' }])
    expect(out.TextBody).toBe(`Write to ${SCRUBBED} or call ${SCRUBBED}.`)
    expect(out.Subject).toBe('Hello')
    expect(out.MessageID).toBe('b7bc2f4a-e38e-4336-af7d-e6c392c2f817')
    expect(out.Tag).toBe('verify')
  })

  it('scrubs an iyzico payment: camelCase people, addresses, phones, cards and bank accounts', () => {
    const text = scrubBody(
      JSON.stringify({
        conversationId: 'c-1',
        price: '1.0',
        buyer: { id: 'BY789', name: 'Ayse', surname: 'Yilmaz', gsmNumber: '+905350000000', email: 'ayse@example.com', identityNumber: '74300864791', registrationAddress: 'Nisbetiye Mah. 1', city: 'Istanbul', zipCode: '34732', ip: '85.34.78.112' },
        paymentCard: { cardHolderName: 'Ayse Yilmaz', cardNumber: '5528790000000008', expireMonth: '12', cardUserKey: 'uk-1' },
        subMerchant: { contactName: 'Ayse', contactSurname: 'Yilmaz', legalCompanyTitle: 'Ornek Ltd', taxNumber: '9261877', iban: 'TR180006200119000006672315', subMerchantKey: 'smk-1' },
        status: 'success',
        paymentId: '12345',
      }),
      'application/json',
    )
    expect(text).not.toMatch(/Ayse|Yilmaz|\+90535|74300864791|Nisbetiye|5528790000000008|TR1800062|Ornek|9261877|34732|85\.34|uk-1|smk-1/)
    const out = JSON.parse(text) as Record<string, Record<string, string> | string>
    expect(out.conversationId).toBe('c-1')
    expect((out.buyer as Record<string, string>).id).toBe('BY789')
    expect(out.status).toBe('success')
    expect(out.paymentId).toBe('12345')
  })

  it('scrubs by value shape where no key names the person: emails, +E.164 phones, TR IBANs, 11-digit national ids', () => {
    expect(scrubBody('contact ayse@example.com / +90 535 and +905350000000, TR180006200119000006672315, TR18 0006 2001 1900 0006 6723 15, id 74300864791.', 'text/plain')).toBe(
      `contact ${SCRUBBED} / +90 535 and ${SCRUBBED}, ${SCRUBBED}, ${SCRUBBED}, id ${SCRUBBED}.`,
    )
    expect(scrubString('order 123456789012 at 1.5')).toBe('order 123456789012 at 1.5')
    expect(scrubBody('to=a%40b.example&date_from=2026-01-01&note=mail+x%40y.example', 'application/x-www-form-urlencoded')).toBe(`to=${encodeURIComponent(SCRUBBED)}&date_from=2026-01-01&note=mail+${encodeURIComponent(SCRUBBED)}`)
  })

  it('scrubs credential query values and a Slack webhook\'s secret path', () => {
    expect(scrubUrl('https://api.example.com/x?api_key=abc&limit=10')).toBe(`https://api.example.com/x?api_key=${SCRUBBED}&limit=10`)
    expect(scrubUrl('https://hooks.slack.com/services/T1/B2/zzSecret')).not.toContain('zzSecret')
  })
})

describe('recording and the live switch', () => {
  it('recording needs RECORD_VENDOR=1 and is never allowed in production', () => {
    const noop = () => {}
    expect(() => observeForRecording(noop, { APP_ENV: 'staging' })).toThrow(/RECORD_VENDOR=1/)
    expect(() => observeForRecording(noop, { RECORD_VENDOR: '1', APP_ENV: 'production' })).toThrow(/never allowed in production/)
    expect(() => observeForRecording(noop, { RECORD_VENDOR: '1', APP_ENV: 'staging' })).not.toThrow()
    observeForRecording(null)
  })

  it('a live run needs CONTRACT_LIVE=1, the staging tier and the vendor\'s keys, and says which is missing', () => {
    expect(contractMode({})).toBe('replay')
    expect(contractMode({ CONTRACT_LIVE: '1' })).toBe('live')
    expect(liveSkipReason(['STRIPE_SECRET_KEY'], {})).toMatch(/not a live run/)
    expect(liveSkipReason(['STRIPE_SECRET_KEY'], { CONTRACT_LIVE: '1', APP_ENV: 'dev' })).toMatch(/staging tier/)
    expect(liveSkipReason(['STRIPE_SECRET_KEY'], { CONTRACT_LIVE: '1', APP_ENV: 'staging' })).toBe('missing STRIPE_SECRET_KEY')
    expect(liveSkipReason(['STRIPE_SECRET_KEY'], { CONTRACT_LIVE: '1', APP_ENV: 'staging', STRIPE_SECRET_KEY: 'sk_test_x' })).toBeNull()
  })
})
