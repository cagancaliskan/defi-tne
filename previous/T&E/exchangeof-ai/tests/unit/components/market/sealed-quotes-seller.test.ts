/* <SealedQuotes>'s seller chip says WHICH tier the seller's identity file stands at, by the
   tier's own name — never the column's label (ADR-0010 §7; chip re-verification #4, 23 Sep 2026).

   The chip used to be `gloss={labels.seller}`, so every revealed row read "Seller" and the tier
   was only in `title`. It reads the tier's name from the ladder (`onboarding.kyb.tiers.*.name`,
   the words /onboarding/kyb teaches) through the client provider, keeps the code in `data-code`
   and `title`, and stays grey: a tier is an attribute. A code the ladder has no name for shows
   as itself rather than as a key path. Rendered against the MERGED bundles the app loads. */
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
// Never called by a static render; stubbing keeps the database modules out of a unit test.
vi.mock('@/lib/actions/market-buyer/rfq', () => ({ acceptQuote: async () => ({ status: 'idle' }), declineQuote: async () => ({ status: 'idle' }) }))

// The client half: <SealedQuotes> (./sealed-quotes.tsx) is the async server wrapper that asks
// `quote.accept` and completes the refusal map, and hands everything to this table.
const { SealedQuotesTable } = await import('@/components/market/sealed-quotes-table')
type Props = Parameters<typeof SealedQuotesTable>[0]

const ROOT = join(__dirname, '..', '..', '..', '..')
const messages = (l: 'en' | 'tr') => JSON.parse(readFileSync(join(ROOT, '.generated', 'messages', `${l}.json`), 'utf8')) as Record<string, unknown>

const rl = { label: 'Refused', rule: 'Rule', audited: 'Audited' }
const labels: Props['labels'] = {
  sealed: 'Sealed', sealedNote: 'SN', price: 'Price', units: 'Units', seller: 'SELLER-COLUMN-LABEL', validUntil: 'Valid', state: 'State',
  accept: 'Accept', accepting: 'Accepting', decline: 'Decline', declining: 'Declining', accepted: 'Accepted', declined: 'Declined',
  declineConfirmTitle: 'DT', declineConfirmConsequence: 'DC', declineKeep: 'DK', refusal: rl, refusalRule: {}, fallback: 'F', empty: 'E',
  quoteState: { sealed: 'sealed', revealed: 'revealed', accepted: 'accepted', declined: 'declined', expired: 'expired' },
}
const tableLabels = { observed: 'Observed', empty: 'Empty' } as unknown as Props['tableLabels']
const quote = (id: string, sellerKybTier: string) => ({ id, sellerRef: `seller-${id}`, sellerKybTier, price: '1.5', currency: 'USD', units: '10', validUntil: '2026-09-25T09:00:00.000Z', state: 'accepted' })

const render = (locale: 'en' | 'tr', tiers: string[]) =>
  renderToStaticMarkup(
    h(NextIntlClientProvider, {
      locale,
      messages: messages(locale),
      timeZone: 'UTC',
      children: h(SealedQuotesTable, { view: { sealed: false, quotes: tiers.map((t, i) => quote(`q${i}`, t)) }, labels, tableLabels, observedAt: '2026-09-23T09:00:00.000Z', mayAccept: true }),
    }),
  )

/** The seller chip of every row: its code, its group, and its visible words. */
const sellerChips = (html: string) =>
  [...html.matchAll(/<span[^>]*data-state-chip="true"[^>]*data-state-group="([^"]*)"[^>]*data-code="(T\d|[A-Z]\w*)"[^>]*>([^<]*)<\/span>/g)].map((m) => ({ group: m[1], code: m[2], text: m[3] }))

describe('the seller chip on a revealed quote says the tier, by name', () => {
  for (const locale of ['en', 'tr'] as const) {
    it(`${locale}: each row names its own tier from the ladder, and never the column label`, () => {
      const tiers = (messages(locale).onboarding as { kyb: { tiers: Record<string, { name: string }> } }).kyb.tiers
      const html = render(locale, ['T2', 'T3'])
      const chips = sellerChips(html)
      expect(chips.map((c) => c.code)).toEqual(['T2', 'T3'])
      expect(chips.map((c) => c.text)).toEqual([tiers.t2.name, tiers.t3.name])
      expect(chips[0].text).not.toBe(chips[1].text)
      expect(html).not.toContain('>SELLER-COLUMN-LABEL</span>')
      // An attribute: grey, in every row.
      expect(chips.every((c) => c.group === 'neutral')).toBe(true)
    })
  }

  it('a tier the ladder has no name for shows as its own code, not as a key path', () => {
    const chips = sellerChips(render('en', ['T9']))
    expect(chips).toEqual([{ group: 'neutral', code: 'T9', text: 'T9' }])
  })
})
