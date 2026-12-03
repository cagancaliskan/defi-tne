/* The commitment form's Order Form lives in the closed "More details" fold (Round 4 · P13 / P14,
   11 Oct 2026): components/register/commitment-basics.tsx + order-form-drop.tsx, rendered to static
   markup the way ./quiet-pass.test.ts renders its components.

   What is proved:
     · the zone sits INSIDE <details data-fold="more-details">, which is closed on a plain visit;
     · the upload <form> is an EMPTY sibling OUTSIDE the basics' form — HTML forbids a form in a
       form — and the zone's file input and its Upload button name it with `form=`;
     · the fold is OPEN when the page comes back from a no-JavaScript upload (`?document=` /
       `?refused=`), so the answer is on screen;
     · the standalone zone (no `formId`) still draws its own multipart <form>. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: (p: { href: string; children?: unknown }) => h('a', { href: p.href }, p.children as never),
  useRouter: () => ({ push: () => {}, replace: () => {} }),
}))
vi.mock('@/lib/actions/register/commitments', () => ({ saveCommitmentAction: async () => ({ status: 'idle' }) }))

import { CommitmentBasics } from '@/components/register/commitment-basics'
import { OrderFormDrop } from '@/components/register/order-form-drop'
import type { OrderFormDropLabels } from '@/components/register/order-form-drop'

const dropLabels: OrderFormDropLabels = {
  prompt: 'Optional: drop the Order Form here, or choose a file.',
  choose: 'Choose file',
  limits: 'PDF, up to 20 MB',
  storing: 'Storing…',
  stored: '{name} is stored.',
  storedName: 'Order Form',
  replace: 'Replace',
  upload: 'Upload',
  details: 'Details',
  fingerprint: 'Fingerprint',
  refusals: {},
  fallback: 'Could not store it.',
}

const basics = (over: { initial?: { documentId: string; sha256: string } | null; initialIsNew?: boolean; refused?: { code: string; message: string } | null } = {}) =>
  renderToStaticMarkup(
    h(CommitmentBasics, {
      d: {
        label: '', provider: '', kind: '', amount: '', currency: 'USD', startsOn: '', endsOn: '',
        clauses: { amount: { page: '', quote: '', unknown: false }, starts_on: { page: '', quote: '', unknown: false }, ends_on: { page: '', quote: '', unknown: false } },
        providerAccountId: '', parentCommitmentId: '', stepChanges: '', providerCommitmentRef: '', providerCommitmentKind: '',
      },
      locale: 'en',
      providers: [{ value: 'anthropic', label: 'Anthropic' }],
      kinds: [{ value: 'spend_minimum', label: 'Spend minimum' }],
      more: { summary: 'Order Form and more details', hint: '18 not entered yet', note: 'Optional.', neededToSell: 'needed to sell', rows: [{ key: 'committed_rate', label: 'Committed rate', state: 'Not entered yet', sell: true }] },
      drop: {
        action: '/en/register/commitments/order-form',
        maxBytes: 1024,
        initial: over.initial ?? null,
        initialIsNew: over.initialIsNew ?? false,
        refused: over.refused ?? null,
        labels: dropLabels,
      },
      next: { to: 'record' },
      cancelHref: '/en/register/commitments',
      labels: {
        field: { label: 'Name', provider: 'Provider', kind: 'Kind', amount: 'Amount', currency: 'Currency', startsOn: 'Starts', endsOn: 'Ends' },
        providerPick: 'Choose', kindPick: 'Choose', datePick: 'Pick a date', submit: 'Save commitment', working: 'Saving…', cancel: 'Cancel', termInvalid: 'bad',
        banner: { messages: {}, fallback: 'x', refusal: { label: 'a', rule: 'b', audited: 'c' }, invalid: { lede: 'l', jump: 'j' } },
      },
    }),
  )

describe('the Order Form is the first thing in "More details"', () => {
  it('the zone is inside the closed fold, and the page is not otherwise about it', () => {
    const out = basics()
    const fold = /<details data-fold="more-details"([^>]*)>([\s\S]*?)<\/details>/.exec(out)
    expect(fold, 'the More details fold').not.toBeNull()
    expect(fold![1]).not.toMatch(/\bopen\b/)
    expect(fold![2]).toContain('data-order-form-drop')
    expect(fold![2]).toContain('id="order-form-file"')
    // The zone comes before the terms list inside the fold.
    expect(fold![2].indexOf('data-order-form-drop')).toBeLessThan(fold![2].indexOf('data-more-details'))
    // Nothing of the zone is outside the fold.
    expect(out.replace(fold![0], '')).not.toContain('data-order-form-drop')
  })

  it('the upload form is an empty sibling outside the basics form, and the controls name it', () => {
    const out = basics()
    const upload = /<form id="([^"]+)"[^>]*enctype="multipart\/form-data"[^>]*>([\s\S]*?)<\/form>/i.exec(out)
    expect(upload, 'the upload form').not.toBeNull()
    expect(upload![2]).not.toContain('<input type="file"')
    const id = upload![1]
    expect(out).toMatch(new RegExp(`<input[^>]*id="order-form-file"[^>]*form="${id}"|<input[^>]*form="${id}"[^>]*id="order-form-file"`))
    // No <form> opens inside another: the second form tag opens after the first has closed.
    const tags = [...out.matchAll(/<(\/?)form\b/g)].map((m) => m[1] === '/')
    let depth = 0
    for (const closing of tags) {
      depth += closing ? -1 : 1
      expect(depth, 'a form inside a form').toBeLessThanOrEqual(1)
    }
  })

  it('opens when the page comes back from a no-JavaScript upload', () => {
    const stored = basics({ initial: { documentId: 'd1', sha256: 'f'.repeat(64) }, initialIsNew: true })
    expect(stored).toMatch(/<details data-fold="more-details"[^>]*\bopen\b/)
    expect(stored).toContain('data-order-form-stored="d1"')
    const refused = basics({ refused: { code: 'order_form_not_pdf', message: 'Not a PDF.' } })
    expect(refused).toMatch(/<details data-fold="more-details"[^>]*\bopen\b/)
    expect(refused).toContain('data-refusal-code="order_form_not_pdf"')
  })

  it('a zone with no formId still draws its own multipart form', () => {
    const out = renderToStaticMarkup(h(OrderFormDrop, { action: '/en/x', maxBytes: 1, initial: null, labels: dropLabels }))
    expect(out).toMatch(/<form[^>]*enctype="multipart\/form-data"/i)
    expect(out).not.toMatch(/<input[^>]*type="file"[^>]*form=/)
  })
})
