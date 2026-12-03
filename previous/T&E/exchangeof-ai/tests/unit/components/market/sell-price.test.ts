/* <SellForm>'s buyer side (components/market/sell-flow.tsx; the transfer walk Z9, 10 Oct 2026:
   "Zeynep's $120 became $270 to buyers", and nothing on the Sell screen said so). Static render,
   no database:

     · next to the price, "What the buyer pays" — the price plus the provider bill the buyer takes
       over plus the buyer fee — and the list rate it is compared with;
     · the bill the buyer takes over is said in a sentence only when there is one;
     · while the price is above the ceiling, one plain line says nobody buys (the press is refused
       `price_outside_corridor`); at or below it, no such line;
     · no buyer side without a corridor. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => h('a', { href }, children),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))
vi.mock('@/lib/actions/market-seller/wizard', () => ({
  sellAction: async () => ({ status: 'idle' }),
  discardDraftAction: async () => ({ status: 'idle' }),
  requestDeliveryStartAction: async () => ({ status: 'idle' }),
}))

const { SellForm } = await import('@/components/market/sell-flow')
const { obs } = await import('@/lib/queries/market-seller/observations')
type Props = Parameters<typeof SellForm>[0]

const banner: Props['banner'] = { messages: {}, fallback: 'Something went wrong.', refusal: { label: 'Refused', rule: 'Rule', audited: 'Audited' }, confirmRequired: 'Tick the box.' }

// Zeynep's commitment: take-or-pay, committed 150 at a list rate of 150 — the ceiling is 0.
const ZEYNEP_BUYER: NonNullable<Props['money']['buyer']> = {
  billing: '150.0000000000',
  fee: '0.0000000000',
  listRate: '150.0000000000',
  ceiling: '0.0000000000',
  labels: { pays: 'What the buyer pays', listRate: 'List rate' },
  takesOver: h('span', { 'data-takes-over': '' }, 'Buyers also take over your provider bill.'),
  above: h('span', { 'data-above-text': '' }, 'At this price a buyer pays more than the list rate, so nobody buys.'),
}

function props(price: string | undefined, buyer: Props['money']['buyer']): Props {
  return {
    hidden: { listingId: 'listing-1' },
    units: { editable: false, label: 'Units', value: '200', node: h('span', null, 'two hundred'), note: 'Units are fixed.' },
    price: { label: 'Your price per PTU-month', hint: 'Buyers see this price.', fixed: price },
    corridor: null,
    money: {
      currency: 'USD',
      decimals: 2,
      fee: '12.0000000000',
      feeNode: h('span', null, 'fee'),
      perUnit: 'per PTU-month',
      labels: { ask: 'Your price', fee: 'T&E fee', net: 'You receive about', total: 'You receive about, for the whole offer' },
      total: { o: obs(null, { unit: 'USD', decimals: 2, observedAt: '2026-10-10T07:00:00.000Z', sourceKind: 'derived', quality: 'derived', method: '#corridor' }), labels: {}, methodHref: '/en/method' },
      buyer,
    },
    consequence: '',
    act: { signingAs: 'Signing as Zeynep.', confirm: 'I confirm.', tickFirst: 'Tick first.', submit: 'Put it on offer', submitting: 'Putting it on offer…' },
    banner,
  }
}
const render = (price: string | undefined, buyer: Props['money']['buyer'] = ZEYNEP_BUYER) => renderToStaticMarkup(h(SellForm, props(price, buyer)))
const block = (html: string) => html.slice(html.indexOf('data-buyer-pays'), html.indexOf('data-seller-net'))

describe('SellForm — what the seller\'s price means to a buyer', () => {
  it('shows what the buyer pays (price + the bill it takes over + the buyer fee) beside the list rate', () => {
    const html = render('120')
    const b = block(html)
    expect(b).toContain('What the buyer pays')
    expect(b).toContain('$270.00')
    expect(b).toContain('List rate')
    expect(b).toContain('$150.00')
    expect(b).toContain('data-takes-over')
  })

  it('above the ceiling: one plain line says nobody buys — no colour, no edge', () => {
    const html = render('120')
    expect(html.match(/data-price-above/g)).toHaveLength(1)
    const line = html.slice(html.indexOf('<p role="status" data-price-above'), html.indexOf('</p>', html.indexOf('data-price-above')))
    expect(line).not.toMatch(/border|ring-|text-destructive|text-signal|bg-/)
  })

  it('at or below the ceiling: no such line', () => {
    expect(render('0')).not.toContain('data-price-above')
    expect(render('-20')).not.toContain('data-price-above')
    expect(block(render('-20'))).toContain('$130.00')
  })

  it('no bill to take over (prepaid): no sentence about one; no corridor: no buyer side at all', () => {
    const prepaid = render('100', { ...ZEYNEP_BUYER, billing: '0.0000000000', ceiling: '150.0000000000', takesOver: undefined })
    expect(prepaid).not.toContain('data-takes-over')
    expect(block(prepaid)).toContain('$100.00')
    expect(prepaid).not.toContain('data-price-above')
    expect(renderToStaticMarkup(h(SellForm, props('120', undefined)))).not.toContain('data-buyer-pays')
  })
})

describe('SellForm — the fee and the payout wait for the rate (walk loop 3: "$—" twice)', () => {
  const noFee = (price?: string) => {
    const p = props(price, undefined)
    return renderToStaticMarkup(h(SellForm, { ...p, money: { ...p.money, fee: null } }))
  }

  it('with no corridor yet there is no fee line, no payout line and no total to show as a dash', () => {
    const html = noFee('120')
    expect(html).not.toContain('data-seller-net')
    expect(html).not.toContain('data-sell-total')
    expect(html).not.toContain('T&amp;E fee')
    expect(html).not.toContain('You receive about')
  })

  it('with the fee known, the three lines and the total are there', () => {
    const html = render('120')
    expect(html).toContain('data-seller-net')
    expect(html).toContain('data-sell-total')
    expect(html).toContain('T&amp;E fee')
    expect(html).toContain('You receive about')
  })
})

describe('SellForm — what the seller competes with (walk loop 2, S4)', () => {
  it('beside what the buyer pays, the cheapest offer now; without one, no such row', () => {
    const withCheapest = render('0', { ...ZEYNEP_BUYER, labels: { ...ZEYNEP_BUYER.labels, cheapest: 'Cheapest offer now' }, cheapest: h('span', { 'data-figure': 'sell:cheapest' }, '$95.00') })
    const b = block(withCheapest)
    expect(b).toContain('Cheapest offer now')
    expect(b).toContain('data-cheapest-offer')
    expect(b.indexOf('Cheapest offer now')).toBeGreaterThan(b.indexOf('What the buyer pays'))
    expect(block(render('0'))).not.toContain('data-cheapest-offer')
  })

  it('a ceiling at or below zero is said in one plain sentence — no colour, no edge', () => {
    const html = render('0', { ...ZEYNEP_BUYER, atList: 'Your committed rate is at the list rate, so a buyer only gains if you pay them.' })
    expect(html.match(/data-at-list/g)).toHaveLength(1)
    const line = html.slice(html.indexOf('<p data-at-list'), html.indexOf('</p>', html.indexOf('data-at-list')))
    expect(line).not.toMatch(/border|ring-|text-destructive|text-signal|bg-/)
    expect(render('0')).not.toContain('data-at-list')
  })

  it('a refused press keeps every value: the form carries the reset guard', () => {
    expect(render('120')).toContain('data-keep-values')
  })
})
