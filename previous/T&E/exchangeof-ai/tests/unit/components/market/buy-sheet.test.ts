/* <BuySheetForm> (components/market/buy-sheet-form.tsx) — the "Before you buy" sheet's one form
   (Round 3 · Stage 5, lane B). Static render, no database:

     · only the sections the server says are missing are drawn — the payment method as a plain
       anchor to the processor's own page (`/go/payment-method?id=<offer>`, Round 4 · Part 3, lane
       L3b: no card digits are typed here any more); the pledge and the agreement as a tick with the
       text in a fold;
     · ONE button, Buy, in the footer with the total for the units typed (or, while the agreement
       withholds it, the words saying so — never a false amount);
     · the form posts the ask it showed and the agreed maximum (SEC-026), and posts to buyAction;
     · ONE PRESS (walk loop 2, E5): the button says what the press does ("Agree and buy" while a
       pledge or the agreement is in the sheet), and a refusal keeps every typed value — the form
       dispatches its action itself, so React 19's form reset never runs (source shape: the repo
       has no DOM testing library). */
import { readFileSync } from 'node:fs'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children?: ReactNode }) => h('a', { href }, children),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  getPathname: ({ locale, href }: { locale: string; href: string }) => `/${locale}${href}`,
}))
vi.mock('@/lib/actions/market-buyer/buy', () => ({ buyAction: async () => ({ status: 'idle' }) }))

const { BuySheetForm } = await import('@/components/market/buy-sheet-form')
type Props = Parameters<typeof BuySheetForm>[0]

const labels: Props['labels'] = {
  readText: 'Read the text',
  tickFirst: 'Tick the box to sign.',
  units: 'Units',
  unitsHint: 'Up to the units on offer.',
  unitsWhole: 'This offer is sold whole.',
  invalidUnits: 'Enter the units.',
  submit: 'Buy',
  submitting: 'Buying…',
  done: 'Bought.',
  refusal: { label: 'Refused', rule: 'Rule', audited: 'Audited' },
  refusalRule: {},
  fallback: 'Something went wrong.',
}
const base: Props = {
  listingId: 'listing-1',
  expectedAsk: '95.0000000000',
  maxUnits: '10',
  sections: [],
  lead: h('p', { 'data-consequence': '' }, 'The provider must approve this transfer. You pay when it does.'),
  sheetBase: '/market',
  locale: 'en',
  sheetTotal: { perUnit: '100.5', pending: 'shown after the agreement', currency: 'USD', template: 'Total for {units} {unit}', unitsUnit: 'count', unitsDecimals: 0, unitWord: 'PTU-month' },
  labels,
}
/** The card step's door, as the page builds it (`goDoorHref(locale, 'payment-method', <offer>)`). */
const DOOR = { href: '/en/go/payment-method?id=listing-1', label: 'Add a payment method', hop: 'You add it on the payment processor’s own page, then come back here.' }
const render = (p: Partial<Props> = {}) => renderToStaticMarkup(h(BuySheetForm, { ...base, ...p }))

describe('BuySheetForm — the one Buy form', () => {
  it('nothing missing: no section, the units, the consequence, one Buy button', () => {
    const html = render()
    expect(html).not.toMatch(/data-buy-step=/)
    expect(html).toContain('data-testid="buy-units"')
    expect(html).toContain('data-consequence=""')
    expect(html.match(/data-testid="buy-submit"/g)).toHaveLength(1)
    expect(html).toMatch(/<button[^>]*data-testid="buy-submit"[^>]*>Buy<\/button>/)
  })

  it('posts the ask it showed and the agreed maximum (SEC-026), with the listing', () => {
    const html = render()
    expect(html).toContain('name="listingId" value="listing-1"')
    expect(html).toContain('name="expectedAsk" value="95.0000000000"')
    expect(html, 'units × the ask shown').toContain('name="maxTotal" value="950"')
  })

  it('the footer states the total for the units typed', () => {
    const html = render()
    expect(html).toContain('data-figure="market:sheet:buy:total"')
    expect(html).not.toContain('data-buy-total-pending')
  })

  it('while the agreement withholds the total, the footer says so in words — never an amount', () => {
    const html = render({ sheetTotal: { ...base.sheetTotal, perUnit: null } })
    expect(html).not.toContain('data-figure="market:sheet:buy:total"')
    expect(html).toContain('shown after the agreement')
  })

  it('only the missing sections, in order, each with its own inputs', () => {
    const html = render({
      sections: [
        { kind: 'payment_method', title: 'Payment method', why: 'Add the card or account you pay with.', door: DOOR },
        { kind: 'pledge', title: 'Own-use pledge', tick: 'I sign this pledge for Anadolu.', body: 'PLEDGE TEXT', signingAs: 'Signing as Ayse.' },
        { kind: 'nda', title: 'Confidentiality agreement', tick: 'I accept this agreement for Anadolu.', body: 'NDA TEXT', signingAs: 'Signing as Ayse.' },
      ],
    })
    const order = ['data-buy-step="pay"', 'data-buy-step="pledge"', 'data-buy-step="nda"', 'data-testid="buy-units"'].map((m) => html.indexOf(m))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    // The method is the processor's: a plain anchor out and back, never a typed card (lane L3b).
    expect(html).toContain('<a href="/en/go/payment-method?id=listing-1" data-go="payment-method"')
    expect(html).toContain('Add a payment method')
    expect(html).not.toContain('name="brand"')
    expect(html).not.toContain('name="last4"')
    // The text sits in a closed fold; the tick and the signing-as line are outside it.
    expect(html).toMatch(/<details data-fold="text-pledge"[^>]*>[\s\S]*PLEDGE TEXT[\s\S]*<\/details>/)
    expect(html).toMatch(/<details data-fold="text-nda"[^>]*>[\s\S]*NDA TEXT[\s\S]*<\/details>/)
    expect(html).toContain('data-testid="confirm-mirror_intermediation_ban"')
    expect(html).toContain('data-testid="confirm-nda"')
    // An unticked act posts nothing for it: the hidden "yes" is there only once ticked.
    expect(html).not.toContain('name="pledge"')
    expect(html).not.toContain('name="nda"')
    expect(html.match(/data-testid="buy-submit"/g), 'still ONE button').toHaveLength(1)
  })

  it('an indivisible offer is bought whole: the units are the lot, read-only, and the agreed total is for the lot', () => {
    const html = render({ divisible: false })
    expect(html).toMatch(/<input[^>]*readOnly=""[^>]*data-testid="buy-units"|<input[^>]*data-testid="buy-units"[^>]*readOnly=""/)
    expect(html).toMatch(/<input[^>]*name="units"[^>]*value="10"/)
    expect(html).toContain('data-units-fixed=""')
    expect(html).toContain('This offer is sold whole.')
    expect(html).not.toContain('Up to the units on offer.')
    expect(html, 'the lot × the ask shown').toContain('name="maxTotal" value="950"')
    // A divisible offer keeps its editable field and its own hint.
    const divisible = render()
    expect(divisible).not.toContain('readOnly')
    expect(divisible).not.toContain('data-units-fixed')
    expect(divisible).toContain('Up to the units on offer.')
  })

  it('a section never names the seller or carries a second button', () => {
    const html = render({ sections: [{ kind: 'payment_method', title: 'Payment method', why: 'why', door: DOOR }] })
    expect(html.match(/<button/g)?.length ?? 0).toBe(1)
    // The door is an anchor, a top-level navigation — never a button that posts, never the client router.
    expect(html.match(/data-go="payment-method"/g)).toHaveLength(1)
  })
})

describe('BuySheetForm — one press, and a refusal keeps what was typed (walk loop 2, E5)', () => {
  it('the button carries the label the page chose for the press', () => {
    const html = render({ labels: { ...labels, submit: 'Agree and buy' }, sections: [{ kind: 'nda', title: 'Confidentiality agreement', tick: 't', body: 'b', signingAs: 's' }] })
    expect(html).toMatch(/<button[^>]*data-testid="buy-submit"[^>]*>Agree and buy<\/button>/)
    expect(html, 'no review step is drawn any more').not.toContain('data-buy-review')
  })

  const src = readFileSync('components/market/buy-sheet-form.tsx', 'utf8')
  const sheet = src.slice(src.indexOf('export function BuySheetForm'))

  it('the form dispatches its own action inside a transition, so React never resets it after a refusal', () => {
    expect(sheet).toMatch(/onSubmit=\{submit\}/)
    const handler = sheet.slice(sheet.indexOf('const submit = '), sheet.indexOf('const bought'))
    expect(handler).toMatch(/if \(e\.defaultPrevented\) return/)
    expect(handler).toMatch(/e\.preventDefault\(\)/)
    expect(handler).toMatch(/startTransition\(\(\) => action\(data\)\)/)
    // The guard still runs first: an unticked act sends nothing.
    expect(handler.indexOf('pledgeTick.guard(e)')).toBeLessThan(handler.indexOf('e.defaultPrevented'))
  })

  it('a refusal never navigates: only an ok with the new slice opens the transfer', () => {
    expect(sheet).toMatch(/if \(state\.status === 'ok' && state\.ref\) router\.replace/)
    expect(sheet).not.toContain('reviewTotal')
  })
})

describe('BuySheetForm — the bound before the agreement (walk loop 3)', () => {
  const ceiling = { listRate: '150.0000000000', template: 'You pay at most {total} ({units} × the {rate} list rate).', rateDecimals: 2 }
  const withheld = { ...base.sheetTotal, perUnit: null, ceiling }

  it('the footer says the most she pays as a number: units × the list rate, beside the one button', () => {
    const html = render({ maxUnits: '50', sheetTotal: withheld, labels: { ...labels, submit: 'Agree and buy' } })
    expect(html).toContain('data-buy-ceiling=""')
    expect(html).toMatch(/You pay at most [\s\S]*7,500\.00[\s\S]*\(<[\s\S]*50[\s\S]* × the [\s\S]*150\.00[\s\S]* list rate\)\./)
    expect(html).toContain('data-figure="market:sheet:buy:ceiling"')
    expect(html, 'the words instead of an amount are gone once the bound is known').not.toContain('shown after the agreement')
    expect(html, 'never the exact total: the agreement still withholds it').not.toContain('data-figure="market:sheet:buy:total"')
    const footer = html.slice(html.indexOf('data-buy-footer'))
    expect(footer.indexOf('data-buy-ceiling')).toBeLessThan(footer.indexOf('data-testid="buy-submit"'))
    expect(html.match(/data-testid="buy-submit"/g)).toHaveLength(1)
  })

  it('it follows the units typed (the bound for the units, not the lot)', () => {
    const src = readFileSync('components/market/buy-sheet-form.tsx', 'utf8')
    expect(src).toMatch(/<Money v=\{totalFor\(units, sheetTotal\.ceiling\.listRate\)\}/)
  })

  it('without a stored list rate the words stay; after the agreement the exact total stays', () => {
    expect(render({ sheetTotal: { ...base.sheetTotal, perUnit: null } })).toContain('shown after the agreement')
    const after = render({ sheetTotal: { ...base.sheetTotal, ceiling } })
    expect(after, 'a known total wins over the bound').toContain('data-figure="market:sheet:buy:total"')
    expect(after).not.toContain('data-buy-ceiling')
  })
})

describe('the Buy sheet page — concentration is a blocker, said before the press (walk loop 3)', () => {
  const page = readFileSync('app/[locale]/(customer)/market/_sheets/buy.tsx', 'utf8')
  const body = page.slice(page.indexOf('async function BuyBody'))
  const branch = body.slice(body.indexOf('if (limits.concentrated)'), body.indexOf('const missing = '))

  it('the sheet asks the rule before it draws the form', () => {
    expect(body).toMatch(/const limits = await buyLimitsFor\(tenant, row, clock\(\)\.today\(\)\)/)
    expect(body.indexOf('if (limits.concentrated)')).toBeGreaterThan(0)
    expect(body.indexOf('if (limits.concentrated)')).toBeLessThan(body.indexOf('<BuySheetForm'))
  })

  it('refused: one sentence with the date, in the blocker shape, and no Buy button', () => {
    expect(branch).toMatch(/return \(/)
    expect(branch).toContain('data-buy-blocked="buyer_concentration"')
    expect(branch).toMatch(/dated\(b\.raw\('buy\.blocked\.buyer_concentration'\) as string, limits\.buyAgainOn\)/)
    expect(branch).not.toContain('BuySheetForm')
    expect(branch).not.toContain('buy-submit')
    expect(branch).not.toContain('<Button')
  })

  it('the date is the house stamp', () => {
    const dated = page.slice(page.indexOf('function dated('))
    expect(dated).toMatch(/<Stamp iso=\{isoDate\} mode="dateOnly" \/>/)
  })

  it('the bound reaches the footer only while the agreement withholds the total', () => {
    expect(body).toMatch(/ceiling: row\.ndaRedacted && limits\.listRate !== null \?/)
  })
})

describe('the Buy sheet page — no "Seller · Seller" (walk loop 3)', () => {
  const page = readFileSync('app/[locale]/(customer)/market/_sheets/buy.tsx', 'utf8')
  it('the seller line is drawn only for a weak ownership check, and never prints the tier name', () => {
    expect(page).toMatch(/\.\.\.\(row\.attestationStrength === 'weak' \? \[\{ label: b\('buy\.seller'\), value: <StateChip code="weak"/)
    expect(page).not.toMatch(/g\.tier\(row\.sellerKybTier\)/)
  })
})

describe('the Buy sheet page — the units box holds the units as typed (walk loop 3)', () => {
  it('the trailing zeros of the column are trimmed before the box gets them', () => {
    const page = readFileSync('app/[locale]/(customer)/market/_sheets/buy.tsx', 'utf8')
    expect(page).toMatch(/maxUnits=\{dec\(row\.unitsAvailable\)\.toString\(\)\}/)
  })
})
