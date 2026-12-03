/* components/market/idempotency.ts (plan v4.1 §1.1 "Idempotency", 22 Sep 2026) and the forms it
   fixed: BuySheetForm (once BidButton), RfqForm, QuoteForm (via MarketForm) and SealedQuotes.

   The rule: the key rotates when a NEW ANSWER arrives — a different object, whatever its
   status — never on a status change, which is blind to refused → refused. Plus the ⌘↵
   submit every sheet form carries.

   Round 4 · Part 2 (debt 40, 12 Oct 2026): `BidButton` (the `row` and `ticket` layouts) and the
   `page` and `ticket` layouts of RfqForm and QuoteForm had no caller after M4 and are deleted; the
   byte-for-byte hash pins that held them (taken on 22 Sep 2026) went with them. What is pinned
   now is the SHEET layout's shape, the only one left: the hidden idempotency key, the form's id
   and the submit button named by `form=` in the sheet's footer. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode; scroll?: boolean }) => {
    const attrs: Record<string, unknown> = { ...rest }
    delete attrs.scroll
    return h('a', { href, ...attrs }, children)
  },
  useLinkStatus: () => ({ pending: false }),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))
// The Server Actions are never called by a static render; stubbing them keeps the database
// modules they import out of a unit test.
vi.mock('@/lib/actions/market-buyer/buy', () => ({ buyAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/market-buyer/rfq', () => ({ createRfq: async () => ({ status: 'idle' }), acceptQuote: async () => ({ status: 'idle' }), declineQuote: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/market-seller/quotes', () => ({ submitQuoteAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/market-seller/listing', () => ({ updateAskAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/market-seller/wizard', () => ({}))

const { shouldRotate, isCommandEnter, submitOnCommandEnter } = await import('@/components/market/idempotency')
const { RfqForm } = await import('@/components/market/rfq-form')
const { QuoteForm } = await import('@/components/market/quote-form')

type S = { status: 'idle' } | { status: 'ok'; ref?: string } | { status: 'refused'; code: string } | { status: 'error'; code: string } | { status: 'invalid'; fields: Record<string, string> }

describe('shouldRotate — result identity, not status', () => {
  const idle: S = { status: 'idle' }
  it('the idle seed never rotates, and the same answer seen twice never rotates', () => {
    expect(shouldRotate(idle, idle)).toBe(false)
    const refused: S = { status: 'refused', code: 'tier_required' }
    expect(shouldRotate(refused, refused)).toBe(false)
  })
  it('refused → refused rotates: two answers, two objects — the bug the status compare had', () => {
    const first: S = { status: 'refused', code: 'tier_required' }
    const second: S = { status: 'refused', code: 'tier_required' }
    expect(shouldRotate(first, second)).toBe(true)
    // What the old rule computed for the same pair: no status change, no rotation.
    expect(first.status !== second.status).toBe(false)
  })
  it('every kind of answer after another rotates', () => {
    const answers: S[] = [{ status: 'ok', ref: 's1' }, { status: 'refused', code: 'x' }, { status: 'error', code: 'e' }, { status: 'invalid', fields: { units: 'decimal' } }]
    for (const prev of [idle, ...answers]) for (const next of answers) if (prev !== next) expect(shouldRotate(prev, next), `${prev.status} → ${next.status}`).toBe(true)
  })
  it('a return to idle (a reset) does not rotate — no answer arrived', () => {
    expect(shouldRotate<S>({ status: 'refused', code: 'x' }, { status: 'idle' })).toBe(false)
  })
  it('no form still compares statuses to decide a rotation', () => {
    const root = process.cwd()
    for (const f of ['components/market/buy-sheet-form.tsx', 'components/market/rfq-form.tsx', 'components/market/sealed-quotes-table.tsx']) {
      const src = readFileSync(join(root, f), 'utf8')
      expect(src, f).not.toMatch(/prevStatus/)
      expect(src, f).toMatch(/useIdempotencyKey\(/)
    }
  })
})

describe('⌘↵ / Ctrl↵ submits the form', () => {
  const key = (over: Partial<Parameters<typeof isCommandEnter>[0]> = {}) => ({ key: 'Enter', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, nativeEvent: { isComposing: false }, ...over })
  it('recognises ⌘↵ and Ctrl↵, and nothing else', () => {
    expect(isCommandEnter(key({ metaKey: true }))).toBe(true)
    expect(isCommandEnter(key({ ctrlKey: true }))).toBe(true)
    expect(isCommandEnter(key())).toBe(false)
    expect(isCommandEnter(key({ metaKey: true, shiftKey: true }))).toBe(false)
    expect(isCommandEnter(key({ ctrlKey: true, altKey: true }))).toBe(false)
    expect(isCommandEnter(key({ key: 'a', metaKey: true }))).toBe(false)
    expect(isCommandEnter(key({ metaKey: true, nativeEvent: { isComposing: true } }))).toBe(false)
  })

  const form = (disabled = false) => {
    const f = { submitted: 0, requestSubmit() { f.submitted++ }, querySelector: (s: string) => (disabled && s.includes(':disabled') ? {} : null) }
    return f
  }
  const event = (target: object, over: object = { metaKey: true }) => {
    const e = { ...key(over as Partial<Parameters<typeof isCommandEnter>[0]>), currentTarget: target, prevented: false, preventDefault() { e.prevented = true } }
    return e
  }

  it('on the form itself: requestSubmit(), once, and the keystroke is consumed', () => {
    const f = form()
    const e = event(f)
    submitOnCommandEnter(e)
    expect(f.submitted).toBe(1)
    expect(e.prevented).toBe(true)
  })
  it('on an element inside the form: finds the form through closest()', () => {
    const f = form()
    submitOnCommandEnter(event({ closest: (s: string) => (s === 'form' ? f : null) }, { ctrlKey: true }))
    expect(f.submitted).toBe(1)
  })
  it('a submit already in flight (the button is disabled) is not doubled', () => {
    const f = form(true)
    const e = event(f)
    submitOnCommandEnter(e)
    expect(f.submitted).toBe(0)
    expect(e.prevented).toBe(true)
  })
  it('a plain Enter is left to the browser (implicit submission is its job)', () => {
    const f = form()
    const e = event(f, {})
    submitOnCommandEnter(e)
    expect(f.submitted).toBe(0)
    expect(e.prevented).toBe(false)
  })
  it('outside any form: nothing happens', () => {
    const e = event({ closest: () => null })
    submitOnCommandEnter(e)
    expect(e.prevented).toBe(false)
  })
})

/* ── the forms ─────────────────────────────────────────────────────────────────────────── */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g
const render = (el: ReturnType<typeof h>) => renderToStaticMarkup(el).replace(UUID, 'U')
const rl = { label: 'Refused', rule: 'Rule', audited: 'Audited' }

const instruments = [
  { id: 'r1', instrument: 'azure_ptu', provider: 'azure_foundry', region: 'westeurope', dataClass: 'standard', unit: 'ptu_month', minLot: null, consentCycleDaysP50: 12 },
  { id: 'r2', instrument: 'openai_gc', provider: 'openai', region: 'us-east', dataClass: 'standard', unit: 'usd_credit', minLot: null, consentCycleDaysP50: null },
]
const rfqLabels = { instrument: 'I', units: 'U', unitsHint: 'UH', region: 'R', dataClass: 'D', transferBy: 'T', consentCycle: 'C', consentCycleNote: 'CN', window: 'W', windowHint: 'WH', submit: 'S', submitting: 'SS', created: 'CR', refusal: rl, refusalRule: {}, fallback: 'F' }
const quoteProps = { rfqId: 'q1', defaults: { price: '1', units: '2' }, labels: { submit: 'S', submitting: 'SS', banner: { messages: {}, fallback: 'F', refusal: rl, confirmRequired: 'CR' }, price: 'P', priceHint: 'PH', units: 'U', unitsHint: 'UH', confirm: 'C' } }

/** The markers the sheet contract names, and their order: lead → fields → outcome. The sheet's
 *  one button is drawn in the sheet's footer, outside this form, and names the form with `form=`
 *  (there is no footer in a static render, so the button is a portal and absent here). */
function expectSheetShape(html: string, lead: string) {
  const at = (s: string) => html.indexOf(s)
  expect(at(lead)).toBeGreaterThan(-1)
  expect(at('data-ticket-outcome')).toBeGreaterThan(at(lead))
  // The outcome region carries NO aria-live: each answer announces itself once through its own
  // role (status / alert). A live region around a role=alert was read twice (the M2 review).
  expect(html).toMatch(/<div data-ticket-outcome="true"/)
  expect(html).not.toMatch(/data-ticket-outcome="true"[^>]*aria-live/)
  // The retired ticket's pinned CTA is gone with its layout.
  expect(html).not.toContain('data-page-actions')
}

describe('the sheet layouts (the only ones left)', () => {
  it('RfqForm: lead, fields, outcome; the picker starts on a preset instrument CODE', () => {
    const html = render(h(RfqForm, { instruments, labels: rfqLabels, preset: 'openai_gc', lead: h('p', { 'data-lead': '' }, 'facts') }))
    expectSheetShape(html, 'data-lead')
    expect(html).toContain('data-rfq-form=""')
    expect(html).toMatch(/<option value="r2" selected="">/)
    expect(html).toContain('name="idempotencyKey" value="U"')
    expect(html).toContain('name="transferBy"')
    // Invariant 4 / 20 §10: no delivery-date field is ever offered.
    expect(html).not.toMatch(/deliveryDate|delivery_date|deliveryStart/)
    expect(html).not.toContain('data-slot="card"')
  })
  it('RfqForm preset: a rule id works, an unknown preset falls back to the first rule', () => {
    expect(render(h(RfqForm, { instruments, labels: rfqLabels, preset: 'r2' }))).toMatch(/<option value="r2" selected="">/)
    expect(render(h(RfqForm, { instruments, labels: rfqLabels, preset: 'nope' }))).toMatch(/<option value="r1" selected="">/)
  })
  it('RfqForm with one rule on offer posts it hidden instead of drawing a picker', () => {
    const html = render(h(RfqForm, { instruments: instruments.slice(0, 1), labels: rfqLabels }))
    expect(html).toContain('<input type="hidden" name="instrumentRuleId" value="r1"/>')
    expect(html).not.toContain('<select')
  })
  it('QuoteForm: lead, the pair of numbers in sans tabular figures, the same test ids', () => {
    const html = render(h(QuoteForm, { ...quoteProps, lead: h('p', { 'data-lead': '' }, 'request') }))
    expectSheetShape(html, 'data-lead')
    for (const id of ['quote-price', 'quote-units', 'confirm-quote']) expect(html).toContain(`data-testid="${id}"`)
    expect(html).toContain('name="pricePerUnit"')
    expect(html).toContain('name="idempotencyKey"')
    expect(html).toMatch(/grid-cols-2/)
    expect(html).not.toContain('font-mono')
  })
})
