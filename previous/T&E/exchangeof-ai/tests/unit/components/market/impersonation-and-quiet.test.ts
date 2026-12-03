/* W1-L4 (Wave 1 quiet pass, 24 Sep 2026) and the Wave 0 residual it carries (verdict 4-1 #4).

   1. AN IMPERSONATED SESSION MEETS A SENTENCE, NEVER A CODE. The buyer's NDA and payment-method
      pages hand their forms a refusal map that now carries `impersonation_refused`, and the three
      client forms fall back to the page's sentence — never to `state.code` — for a code the map
      does not name (the code itself is in the refusal's Details fold).
   2. ACCEPT AND DECLINE ARE GATED ON THE VERB THE ACTION ASSERTS. <SealedQuotes> is a server
      wrapper that asks `quote.accept` through the session-aware `seatCan()` and completes the
      refusal map; <SealedQuotesTable> draws the two buttons only when it may.
   3. THE SEALED COUNT IS A FIGURE, NOT `n = 3` in mono (rule 1).

   Rendered against the MERGED bundles the app loads (`pnpm merge-messages`). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => h('a', { href }, children),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))
vi.mock('@/lib/actions/market-buyer/rfq', () => ({ acceptQuote: async () => ({ status: 'idle' }), declineQuote: async () => ({ status: 'idle' }) }))

const { SealedQuotesTable } = await import('@/components/market/sealed-quotes-table')
type Props = Parameters<typeof SealedQuotesTable>[0]

const ROOT = join(__dirname, '..', '..', '..', '..')
const src = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const messages = (l: 'en' | 'tr') => JSON.parse(readFileSync(join(ROOT, '.generated', 'messages', `${l}.json`), 'utf8')) as Record<string, Record<string, Record<string, string>>>

const labels: Props['labels'] = {
  sealed: 'Sealed', sealedNote: 'SN', price: 'Price', units: 'Units', seller: 'Seller', validUntil: 'Valid', state: 'State',
  accept: 'ACCEPT-BUTTON', accepting: 'Accepting', decline: 'DECLINE-BUTTON', declining: 'Declining', accepted: 'Accepted', declined: 'Declined',
  declineConfirmTitle: 'DT', declineConfirmConsequence: 'DC', declineKeep: 'DK', refusal: { label: 'Details', rule: 'Rule', audited: 'Audited' }, refusalRule: {}, fallback: 'F', empty: 'E',
  quoteState: { sealed: 'sealed', revealed: 'revealed', accepted: 'accepted', declined: 'declined', expired: 'expired' },
}
const tableLabels = { observed: 'Observed', empty: 'Empty' } as unknown as Props['tableLabels']
const revealed = { id: 'q1', sellerRef: 'seller-1', sellerKybTier: 'T2', price: '1.5', currency: 'USD', units: '10', validUntil: '2026-09-25T09:00:00.000Z', state: 'revealed' }

const render = (props: Partial<Props>) =>
  renderToStaticMarkup(
    h(NextIntlClientProvider, {
      locale: 'en',
      messages: messages('en'),
      timeZone: 'UTC',
      children: h(SealedQuotesTable, { view: { sealed: false, quotes: [revealed] }, labels, tableLabels, observedAt: '2026-09-23T09:00:00.000Z', mayAccept: true, ...props }),
    }),
  )

describe('Accept and Decline are drawn only for a session that may accept', () => {
  it('may accept: both buttons on a revealed quote', () => {
    const html = render({ mayAccept: true })
    expect(html).toContain('ACCEPT-BUTTON')
    expect(html).toContain('DECLINE-BUTTON')
  })

  it('may not (another seat, or an impersonation, which only reads): neither button', () => {
    const html = render({ mayAccept: false })
    expect(html).not.toContain('ACCEPT-BUTTON')
    expect(html).not.toContain('DECLINE-BUTTON')
    expect(html).not.toMatch(/<form/)
  })

  it('the server half asks the verb both actions assert, through the session-aware predicate', () => {
    const wrapper = src('components/market/sealed-quotes.tsx')
    expect(wrapper).not.toMatch(/^'use client'/m)
    expect(wrapper).toMatch(/seatCan\(\)/)
    expect(wrapper).toMatch(/mayAccept=\{may\('quote\.accept'\)\}/)
    expect(wrapper).toMatch(/impersonation_refused: b\('refusals\.impersonation_refused'\)/)
    // …and the page's own sentence for the same code wins over the default
    expect(wrapper.indexOf("impersonation_refused: b('refusals.impersonation_refused')")).toBeLessThan(wrapper.indexOf('...labels.refusalRule'))
    // the actions assert exactly this verb (accept and decline)
    const actions = src('lib/actions/market-buyer/rfq.ts')
    expect(actions).toMatch(/action: 'market_buyer\.quote\.accept', permission: 'quote\.accept'/)
    expect(actions).toMatch(/action: 'market_buyer\.quote\.decline', permission: 'quote\.accept'/)
  })
})

describe('the sealed count is a figure', () => {
  it('no `n =` and no mono: the word and a <Rate>', () => {
    const html = render({ view: { sealed: true, n: 3 } })
    expect(html).not.toMatch(/n = /)
    expect(html).not.toContain('font-mono')
    expect(html).toContain('data-sealed-count="3"')
    expect(html).toMatch(/Sealed · /)
  })
})

describe('a refusal is a sentence: impersonation is named, and no form falls back to the code', () => {
  // W4 (B1-R): the NDA and payment-method pages are Settings sheets (Agreements › read, Payments).
  it.each([
    'app/[locale]/(customer)/settings/_sheets/read.tsx',
    'app/[locale]/(customer)/settings/_sheets/payment-method.tsx',
  ])('%s hands its forms the impersonation sentence', (file) => {
    expect(src(file)).toMatch(/impersonation_refused: b\('refusals\.impersonation_refused'\)/)
  })

  it.each([
    'components/market/nda-form.tsx',
    'components/market/payment-method-form.tsx',
    'components/market/sealed-quotes-table.tsx',
  ])('%s never shows the bare code as the message', (file) => {
    const s = src(file)
    expect(s).not.toMatch(/\?\? state\.code\}/)
    expect(s).toMatch(/message=\{[^}]*\?\? (labels\.)?fallback\}/)
  })

  it.each(['en', 'tr'] as const)('%s: the sentence exists, carries no digit, and no sentence of it runs over fifteen words', (l) => {
    const v = messages(l)['market-buyer']!.refusals!.impersonation_refused!
    expect(v).toBeTruthy()
    expect(v).not.toMatch(/\d/)
    if (l === 'en') for (const s of v.split(/(?<=[.!?])\s+/)) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(15)
  })
})
