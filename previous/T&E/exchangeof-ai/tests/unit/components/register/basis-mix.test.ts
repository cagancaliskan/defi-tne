/* <BasisMix> (components/register/basis-mix.tsx) — T8, Wave 0, 24 Sep 2026.

   /register/commitments/[id] printed a spread's `reference_basis_mix` as `JSON.stringify(...)`
   and /register/price as a hand-built `{posted_rate: 1}`: a reader met `{}` and a bare number
   outside the figure family. Each basis is now its word and each share a percentage through
   <Rate>. Rendered to static markup with `createElement` (vitest collects `*.test.ts` only),
   the way tests/unit/components/app/impersonation-notice.test.ts renders its component. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { BasisMix, basisEntries, type BasisLabels } from '@/components/register/basis-mix'

const EN: BasisLabels = {
  venue_print: 'venue print',
  desk_brokered: 'desk-brokered print',
  venue_quote: 'expired quote',
  panel_contributed: 'panel contribution',
  observed_bilateral: 'observed bilateral rate',
  posted_rate: 'posted rate',
  modelled: 'modelled',
}
const TR: BasisLabels = {
  venue_print: 'platform işlemi',
  desk_brokered: 'masa aracılı işlem',
  venue_quote: 'süresi dolmuş teklif',
  panel_contributed: 'panel katkısı',
  observed_bilateral: 'gözlenen ikili oran',
  posted_rate: 'ilan edilmiş oran',
  modelled: 'modellenmiş',
}

const render = (mix: Record<string, unknown>, labels: BasisLabels = EN) => renderToStaticMarkup(h(BasisMix, { mix, labels }))
/** What a reader sees: the markup without its tags. */
const text = (html: string) => html.replace(/<[^>]+>/g, '')

describe('BasisMix — words and shares, never JSON', () => {
  it('an empty mix is the em dash, not `{}`', () => {
    const html = render({})
    expect(text(html)).toBe('—')
    expect(html).not.toContain('{')
  })

  it('an all-list-price mix reads as the word and a percentage, not `{posted_rate: 1}`', () => {
    const shown = text(render({ posted_rate: '1.0000' }))
    expect(shown).toBe('posted rate 100.0%')
    expect(shown).not.toMatch(/[{}]|posted_rate/)
  })

  it('shares are × 100 at one decimal, in the enum’s own order, zero shares dropped', () => {
    const shown = text(render({ modelled: '0.2500', observed_bilateral: '0.5000', venue_print: '0.2500', desk_brokered: '0' }))
    expect(shown).toBe('venue print 25.0%observed bilateral rate 50.0%modelled 25.0%')
  })

  it('a share jsonb kept as a number is read, not dropped; a non-number is dropped', () => {
    expect(basisEntries({ posted_rate: 1, modelled: 'n/a' })).toEqual([['posted_rate', '1']])
  })

  it('a key outside the enum is kept, last, as its code — nothing the database holds is hidden', () => {
    expect(basisEntries({ future_basis: '0.1', posted_rate: '0.9' }).map(([k]) => k)).toEqual(['posted_rate', 'future_basis'])
    expect(render({ future_basis: '0.1' })).toContain('<code>future_basis</code>')
  })

  it('both locales print the identical number string; only the words change', () => {
    const mix = { observed_bilateral: '0.3333', posted_rate: '0.6667' }
    const nums = (s: string) => s.match(/[\d.]+%/g)
    expect(nums(text(render(mix, TR)))).toEqual(nums(text(render(mix, EN))))
    expect(text(render(mix, TR))).toContain('gözlenen ikili oran')
  })
})
