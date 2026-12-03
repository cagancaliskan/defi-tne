/* The one row-action map (W2 C0; BUILD-SPEC R3, §3.0). Every inbox kind maps to exactly one
   button — label key and href — or to none, as tabled; a transfer the viewer has nowhere to
   open gets no button; every label key is a real message in both locales.

   B1-S N-5 (w3-register.md §4.8; w4-settings-front.md §7.3 H-7): verify opens verify mode; a
   commitment with terms not entered yet is "Finish the terms" from the first one pending; the
   accounting checks open the accounting view; documents and billing sources live in Settings. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Viewer } from '@/lib/entity'
import type { InboxItem, InboxKind } from '@/lib/queries/inbox'
import { askCheckAction, capacityTarget, leaseReviewAction, workActionFor } from '@/lib/queries/work-actions'
import { routes, withQuery } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'

const MARKET: Viewer = { areas: ['register', 'market'] }
const REGISTER_ONLY: Viewer = { areas: ['register'] }
const base = { key: 'k', at: null } as const

const ITEMS: Record<InboxKind, InboxItem> = {
  funding: { ...base, kind: 'funding', permission: 'quote.accept', sliceId: 's-1', instrument: 'azure_ptu', requiresAction: false },
  buyer_confirm: { ...base, kind: 'buyer_confirm', permission: 'quote.accept', sliceId: 's-2', instrument: 'azure_ptu', dueAt: '2026-09-29T20:59:59.000Z' },
  quotes: { ...base, kind: 'quotes', permission: 'quote.accept', rfqId: 'r-1', instrument: 'openai_gc', quotes: 2 },
  document: { ...base, kind: 'document', permission: 'signature.sign', documentId: 'd-1', documentKind: 'acknowledgement', title: null },
  quote_request: { ...base, kind: 'quote_request', permission: 'quote.submit', rfqId: 'r-2', instrument: 'openai_gc' },
  amber_hold: { ...base, kind: 'amber_hold', permission: 'listing.create', listingId: 'l-1', instrument: 'vertex_gsu', distressSigned: false },
  verify: { ...base, kind: 'verify', permission: 'register.commitment.verify', commitmentId: 'c-1', label: 'Vertex GSU' },
  terms: { ...base, kind: 'terms', permission: 'register.commitment.write', commitmentId: 'c-3', label: 'Azure PTU', pending: 3, first: 'committed_rate' },
  draft: { ...base, kind: 'draft', permission: 'listing.create', listingId: 'l-2', instrument: 'azure_ptu', label: 'Azure', step: 'declaration' },
  eligibility: { ...base, kind: 'eligibility', permission: 'nda.accept', gap: 'nda' },
  alert: { ...base, kind: 'alert', permission: 'register.alert.prefs', alertId: 'a-1', alertType: 'strand_risk_opened', commitmentId: 'c-1', commitmentLabel: 'Vertex GSU' },
  stale_sources: { ...base, kind: 'stale_sources', permission: 'register.source.connect', stale: 1, blocked: 0 },
  // Round 3 · Stage 6 (0915): a followed instrument was offered.
  capacity: { ...base, kind: 'capacity', permission: 'quote.accept', wantId: 'w-1', instrument: 'azure_ptu', side: 'buy' },
}

describe('workActionFor — the table', () => {
  it.each([
    ['funding', 'common.work.action.retryPayment', routes.market.sheet('transfer', 's-1')],
    ['buyer_confirm', 'common.work.action.confirmTerms', routes.market.sheet('transfer', 's-2')],
    ['quotes', 'common.work.action.acceptPrice', routes.market.sheet('request', 'r-1')],
    ['quote_request', 'common.work.action.sendPrice', routes.market.sheet('request', 'r-2')],
    ['document', 'common.work.action.readAndSign', routes.market.document('d-1')],
    ['amber_hold', 'common.work.action.explainPrice', withQuery(routes.market.transferNew, { listing: 'l-1', step: 'price' })],
    ['draft', 'common.work.action.continue', withQuery(routes.market.transferNew, { listing: 'l-2' })],
    ['verify', 'common.work.action.verify', routes.register.verifyMode('c-1')],
    ['terms', 'common.work.action.finishTerms', routes.register.commitmentTerm('c-3', 'committed_rate')],
    ['stale_sources', 'common.work.action.reconnect', routes.settings.section('connections')],
  ] as const)('%s → %s', (kind, labelKey, href) => {
    expect(workActionFor(ITEMS[kind], MARKET)).toEqual({ labelKey, href })
  })

  it('alert and eligibility carry no button of their own (Home builds the alert row; setup rows replace the gaps)', () => {
    expect(workActionFor(ITEMS.alert, MARKET)).toBeNull()
    expect(workActionFor(ITEMS.eligibility, MARKET)).toBeNull()
  })

  it('a capacity notice carries no button of its own: its title opens the Market on the instrument, "Got it" is its button (Round 3 · Stage 6)', () => {
    expect(workActionFor(ITEMS.capacity, MARKET)).toBeNull()
    expect(capacityTarget('azure_ptu')).toBe(routes.market.instrument('azure_ptu'))
    expect(routes.market.instrument('azure_ptu')).toBe('/market?i=azure_ptu')
  })

  it('a collection the bank wants the payer to confirm says "Confirm with your bank", and still opens the transfer sheet (Round 4 · Part 3, lane L3b)', () => {
    expect(workActionFor({ ...ITEMS.funding, requiresAction: true } as InboxItem, MARKET)).toEqual({ labelKey: 'common.work.action.confirmPayment', href: routes.market.sheet('transfer', 's-1') })
    expect(workActionFor({ ...ITEMS.funding, requiresAction: true } as InboxItem, REGISTER_ONLY)).toBeNull()
  })

  it('a signed amber hold waits on compliance: no button', () => {
    expect(workActionFor({ ...ITEMS.amber_hold, distressSigned: true } as InboxItem, MARKET)).toBeNull()
  })

  it('the transfer terms are "Sign the transfer terms"; any other document is "Read and sign"; no id opens Settings › Agreements', () => {
    for (const k of ['seller_slice_schedule', 'slice_schedule', 'slice_schedule_buyer', 'buyer_slice_schedule']) {
      expect(workActionFor({ ...ITEMS.document, documentKind: k } as InboxItem, MARKET)?.labelKey, k).toBe('common.work.action.signTerms')
    }
    expect(workActionFor({ ...ITEMS.document, documentId: null } as InboxItem, MARKET)?.href).toBe(settingsHref('agreements'))
  })

  it('billing sources blocked but none stale: "Open sources"', () => {
    expect(workActionFor({ ...ITEMS.stale_sources, stale: 0, blocked: 2 } as InboxItem, MARKET)?.labelKey).toBe('common.work.action.openSources')
  })

  it('a transfer the viewer has nowhere to open gets no button, never a link to a refusal', () => {
    expect(workActionFor(ITEMS.funding, REGISTER_ONLY)).toBeNull()
    expect(workActionFor(ITEMS.buyer_confirm, REGISTER_ONLY)).toBeNull()
    expect(workActionFor(ITEMS.funding, { areas: ['market'], mayOpen: () => false })).toBeNull()
  })

  it('"Ask us to check" opens the commitment page, where the one button lives (J24)', () => {
    expect(askCheckAction('c-9')).toEqual({ labelKey: 'common.work.action.askCheck', href: routes.register.commitment('c-9') })
  })

  it('a `terms` row the Sell screen can finish carries the record\'s own "Put it on offer" and opens Sell on that commitment (walk loop 3)', () => {
    expect(workActionFor({ ...ITEMS.terms, sellable: true } as InboxItem, MARKET)).toEqual({
      labelKey: 'common.work.action.putOnOffer',
      href: withQuery(routes.market.transferNew, { commitment: 'c-3' }),
    })
  })

  it('"Finish the terms" with no known term to start from opens the edit flow at its start', () => {
    expect(workActionFor({ ...ITEMS.terms, first: null } as InboxItem, MARKET)).toEqual({ labelKey: 'common.work.action.finishTerms', href: routes.register.commitmentEdit('c-3') })
  })

  it('the accounting checks open the accounting view of Commitments (J35)', () => {
    expect(leaseReviewAction()).toEqual({ labelKey: 'common.work.action.review', href: routes.register.accounting() })
  })
})

describe('every label key is a message in both locales', () => {
  type Tree = { [k: string]: string | Tree }
  const load = (l: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', l, 'common.json'), 'utf8')) as Tree
  const at = (t: Tree, key: string): unknown => key.split('.').reduce<unknown>((n, k) => (n && typeof n === 'object' ? (n as Tree)[k] : undefined), t)

  it('each action the map can answer resolves under common.work.action', () => {
    const keys = new Set<string>([askCheckAction('c').labelKey, leaseReviewAction().labelKey])
    for (const item of Object.values(ITEMS)) {
      const a = workActionFor(item, MARKET)
      if (a) keys.add(a.labelKey)
    }
    keys.add('common.work.action.signTerms')
    keys.add('common.work.action.openSources')
    for (const l of ['en', 'tr']) {
      const tree = load(l)
      for (const k of keys) expect(typeof at(tree, k.replace(/^common\./, '')), `${l}: ${k}`).toBe('string')
    }
  })
})
