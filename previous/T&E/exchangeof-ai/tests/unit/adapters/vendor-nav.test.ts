/* The vendor doors (Round 4 · Part 3 · Stage A, lane L1; ADR-0017 §3 decision 2): `/go/<purpose>` and
   `/back/<purpose>` answer 303 and nothing else, never redirect off the allowed hosts, and the mock hosted pages exist
   only where the mock vendor does. No database: the session is replaced, and the registry is driven through its
   exported tables. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const session = { current: null as null | { userId: string } }
vi.mock('@/lib/auth/session', () => ({ getSession: async () => session.current }))
// The localised path, as next-intl's getPathname writes it for an `always` prefix (it cannot load under vitest).
vi.mock('@/i18n/navigation', () => ({ getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}` }))

import { backHref, goHref, isVendorPurpose, mockHostedCompleteHref, mockHostedHref, VENDOR_PURPOSES } from '@/lib/routes'
import { backHandler, goHandler } from '@/lib/vendor-nav/handlers'
import { mockHostedAllowed } from '@/lib/vendor-nav/mock-hosted'
import { BACK, BACK_LANDING, GO, goId, type GoResolver } from '@/lib/vendor-nav/registry'
import { navigationTarget, sameOriginReturn } from '@/lib/vendor-nav/target'
import { mockHostedUrl } from '@/adapters/mock/hosted-url'

const ORIGIN = 'http://localhost:3100'
const params = (purpose: string, locale = 'en') => Promise.resolve({ locale, purpose })
const GO_MUT = GO as Record<string, GoResolver | null>
/** The resolvers the lanes registered (L4: verify, liveness), restored after each test that replaces one. */
const REGISTERED = { ...GO }

beforeEach(() => {
  session.current = { userId: 'u1' }
})
afterEach(() => {
  for (const p of VENDOR_PURPOSES) GO_MUT[p] = REGISTERED[p]
})

describe('the doors\' paths (lib/routes.ts, beside `routes`)', () => {
  it('are the five purposes, as anchors and landings', () => {
    expect(VENDOR_PURPOSES).toEqual(['verify', 'liveness', 'payout-account', 'payment-method', 'payment-action'])
    expect(goHref('verify', 'abc')).toBe('/go/verify?id=abc')
    expect(goHref('payment-method')).toBe('/go/payment-method')
    expect(backHref('liveness', { outcome: 'complete', ref: 's1' })).toBe('/back/liveness?outcome=complete&ref=s1')
    expect(mockHostedHref('verify', { ref: 'c1', return: '/en/back/verify' })).toBe('/dev/mock-hosted/verify?ref=c1&return=%2Fen%2Fback%2Fverify')
    expect(mockHostedCompleteHref('payout-account')).toBe('/dev/mock-hosted/payout-account/complete')
    expect(isVendorPurpose('verify')).toBe(true)
    expect(isVendorPurpose('elsewhere')).toBe(false)
  })

  it('a mock hosted URL keeps the person\'s locale and origin from the return URL', () => {
    expect(mockHostedUrl('payment-method', 'ss_1', 'http://localhost:3100/tr/back/payment-method')).toBe('http://localhost:3100/tr/dev/mock-hosted/payment-method?ref=ss_1&return=http%3A%2F%2Flocalhost%3A3100%2Ftr%2Fback%2Fpayment-method')
    expect(mockHostedUrl('verify', 'c1', null)).toBe('/en/dev/mock-hosted/verify?ref=c1')
    expect(mockHostedUrl('verify', 'c1', null, 'tr')).toBe('/tr/dev/mock-hosted/verify?ref=c1')
  })
})

describe('where /go may send a person', () => {
  it('a same-origin path or a vendor hosted-page host — never anywhere else', () => {
    expect(navigationTarget('/en/dev/mock-hosted/verify?ref=1', ORIGIN)).toBe(`${ORIGIN}/en/dev/mock-hosted/verify?ref=1`)
    expect(navigationTarget('https://checkout.stripe.com/c/pay/cs_test_1', ORIGIN)).toBe('https://checkout.stripe.com/c/pay/cs_test_1')
    expect(navigationTarget('https://in.sumsub.com/websdk/p/abc', ORIGIN)).toBe('https://in.sumsub.com/websdk/p/abc')
    expect(navigationTarget('//evil.example/x', ORIGIN)).toBeNull()
    expect(navigationTarget('/\\evil.example', ORIGIN)).toBeNull()
    expect(navigationTarget('https://evil.example/x', ORIGIN)).toBeNull()
    expect(navigationTarget('http://checkout.stripe.com/x', ORIGIN)).toBeNull()
    expect(navigationTarget('https://user:pw@checkout.stripe.com/x', ORIGIN)).toBeNull()
    expect(navigationTarget('javascript:alert(1)', ORIGIN)).toBeNull()
  })

  it('a mock page sends the person back to this origin only', () => {
    expect(sameOriginReturn('/en/back/verify', ORIGIN)).toBe(`${ORIGIN}/en/back/verify`)
    expect(sameOriginReturn(`${ORIGIN}/tr/back/verify?ref=1`, ORIGIN)).toBe(`${ORIGIN}/tr/back/verify?ref=1`)
    expect(sameOriginReturn('https://evil.example/', ORIGIN)).toBeNull()
    expect(sameOriginReturn('//evil.example/', ORIGIN)).toBeNull()
    expect(sameOriginReturn(null, ORIGIN)).toBeNull()
  })

  it('an id is a short token', () => {
    expect(goId('6f1c2d3e-0000-4000-8000-000000000001')).toBe('6f1c2d3e-0000-4000-8000-000000000001')
    expect(goId(' acct_1 ')).toBe('acct_1')
    expect(goId('<script>')).toBeNull()
    expect(goId('x'.repeat(129))).toBeNull()
    expect(goId(null)).toBeNull()
  })
})

describe('GET /go/<purpose>', () => {
  const req = (path: string) => new Request(`${ORIGIN}${path}`)

  it('404 for an unknown purpose, and for a purpose with no resolver yet', async () => {
    expect((await goHandler(req('/en/go/elsewhere'), params('elsewhere'))).status).toBe(404)
    GO_MUT.verify = null
    const r = await goHandler(req('/en/go/verify?id=c1'), params('verify'))
    expect(r.status).toBe(404)
    expect(await r.text()).toBe('not_available')
  })

  it('sends a signed-out person to sign in first', async () => {
    session.current = null
    GO_MUT.verify = async () => ({ url: '/en/dev/mock-hosted/verify?ref=c1' })
    const r = await goHandler(req('/en/go/verify?id=c1'), params('verify'))
    expect(r.status).toBe(303)
    expect(r.headers.get('location')).toBe(`/en/login?next=${encodeURIComponent('/en/go/verify?id=c1')}`)
    const tr = await goHandler(req('/tr/go/payment-method'), params('payment-method', 'tr'))
    expect(tr.headers.get('location')).toBe(`/tr/login?next=${encodeURIComponent('/tr/go/payment-method')}`)
    // an id the door would not carry is dropped, never smuggled into `next`
    const odd = await goHandler(req('/en/go/verify?id=a%2F..%2Fb'), params('verify'))
    expect(odd.headers.get('location')).toBe(`/en/login?next=${encodeURIComponent('/en/go/verify')}`)
  })

  it('303 to the resolver\'s vendor URL, no referrer, no cache; the resolver gets the id, the locale and the back URL', async () => {
    let seen: Parameters<GoResolver>[0] | null = null
    GO_MUT.verify = async (ctx) => {
      seen = ctx
      return { url: 'https://in.sumsub.com/websdk/p/abc' }
    }
    const r = await goHandler(req('/tr/go/verify?id=check-1'), params('verify', 'tr'))
    expect(r.status).toBe(303)
    expect(r.headers.get('location')).toBe('https://in.sumsub.com/websdk/p/abc')
    expect(r.headers.get('referrer-policy')).toBe('no-referrer')
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(seen).toMatchObject({ id: 'check-1', locale: 'tr', origin: ORIGIN, backUrl: `${ORIGIN}/tr/back/verify` })
  })

  it('a refusal, a thrown error or a stranger\'s URL lands on the purpose\'s page with ?refused=', async () => {
    GO_MUT['payment-method'] = async () => ({ refused: 'not_your_settlement' })
    let r = await goHandler(req('/en/go/payment-method'), params('payment-method'))
    expect(r.status).toBe(303)
    expect(r.headers.get('location')).toBe('/en/settings?section=payments&returned=payment-method&refused=not_your_settlement')
    GO_MUT['payment-method'] = async () => {
      throw new Error('vendor down')
    }
    r = await goHandler(req('/en/go/payment-method'), params('payment-method'))
    expect(r.headers.get('location')).toContain('refused=vendor_unavailable')
    GO_MUT['payment-method'] = async () => ({ url: 'https://evil.example/phish' })
    r = await goHandler(req('/en/go/payment-method'), params('payment-method'))
    expect(r.headers.get('location')).toContain('refused=vendor_unavailable')
  })
})

describe('GET /back/<purpose>', () => {
  it('lands on the purpose\'s page, carrying only `returned` and a known outcome', async () => {
    const r = await backHandler(new Request(`${ORIGIN}/en/back/verify?outcome=complete&ref=c1&evil=1`), params('verify'))
    expect(r.status).toBe(303)
    expect(r.headers.get('location')).toBe('/en/settings?section=company&sheet=verify&returned=verify&outcome=complete')
    const odd = await backHandler(new Request(`${ORIGIN}/tr/back/payment-action?outcome=hacked`), params('payment-action', 'tr'))
    expect(odd.headers.get('location')).toBe('/tr/market?returned=payment-action')
    expect((await backHandler(new Request(`${ORIGIN}/en/back/x`), params('x'))).status).toBe(404)
  })

  it('every purpose has a landing; every lane registered its purposes, both ways', () => {
    for (const p of VENDOR_PURPOSES) expect(BACK_LANDING[p], p).toMatch(/^\//)
    expect(BACK.verify).not.toBeNull()
    expect(BACK.liveness).not.toBeNull()
    expect(REGISTERED.verify).not.toBeNull()
    expect(REGISTERED.liveness).not.toBeNull()
    // Lane L3b (Round 4 · Part 3): the three payment purposes, both ways (lib/payments/doors.ts).
    for (const p of ['payout-account', 'payment-method', 'payment-action'] as const) {
      expect(REGISTERED[p], p).not.toBeNull()
      expect(BACK[p], p).not.toBeNull()
    }
  })
})

describe('the mock hosted pages exist only where the mock vendor does', () => {
  it('dev and an explicit staging mock: yes; production or a real adapter: no', () => {
    expect(mockHostedAllowed('verify', { APP_ENV: 'dev' })).toBe(true)
    expect(mockHostedAllowed('payment-method', { APP_ENV: 'staging', ADAPTER_PAYMENTS: 'mock' })).toBe(true)
    expect(mockHostedAllowed('payment-method', { APP_ENV: 'staging' })).toBe(false)
    expect(mockHostedAllowed('verify', { APP_ENV: 'production', ADAPTER_KYB: 'mock' })).toBe(false)
    expect(mockHostedAllowed('liveness', { APP_ENV: 'dev', ADAPTER_LIVENESS: 'real' })).toBe(false)
    expect(mockHostedAllowed('elsewhere', { APP_ENV: 'dev' })).toBe(false)
  })
})
