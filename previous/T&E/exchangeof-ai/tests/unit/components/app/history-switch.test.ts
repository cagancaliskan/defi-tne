/* <HistorySwitch> (components/app/history-switch.tsx; W6-C0, w6-staff-merges.md §9.1): the switch
   writes `?history=1` and removes it, keeps every other key of the page's query, and navigates
   with `scroll: false`. The markup is the stock Switch and Label, unmodified. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: () => {} }) }))

const { HistorySwitch, historyHref, toggleHistory } = await import('@/components/app/history-switch')

describe('historyHref', () => {
  it('writes history=1 onto a bare path and removes it again', () => {
    expect(historyHref('/desk/rates', true)).toBe('/desk/rates?history=1')
    expect(historyHref('/desk/rates?history=1', false)).toBe('/desk/rates')
  })

  it('keeps every other key, in order, and the fragment', () => {
    expect(historyHref('/desk/rates?view=fx', true)).toBe('/desk/rates?view=fx&history=1')
    expect(historyHref('/desk/reports?view=reconciliation&history=1&sheet=renewal', false)).toBe('/desk/reports?view=reconciliation&sheet=renewal')
    expect(historyHref('/desk/rates?view=models#top', true)).toBe('/desk/rates?view=models&history=1#top')
  })

  it('setting it twice is still one key', () => {
    expect(historyHref('/desk/rates?history=1', true)).toBe('/desk/rates?history=1')
  })
})

describe('toggleHistory', () => {
  it('pushes the new href with scroll: false', () => {
    const push = vi.fn()
    const toggle = toggleHistory(push, '/desk/rates?view=list')
    toggle(true)
    toggle(false)
    expect(push.mock.calls).toEqual([
      ['/desk/rates?view=list&history=1', { scroll: false }],
      ['/desk/rates?view=list', { scroll: false }],
    ])
  })
})

describe('<HistorySwitch>', () => {
  it('a stock switch named by its label, checked when on', () => {
    const on = renderToStaticMarkup(h(HistorySwitch, { href: '/desk/rates', on: true, label: 'Show history' }))
    expect(on).toContain('data-history-switch=""')
    expect(on).toMatch(/role="switch"/)
    expect(on).toMatch(/aria-checked="true"/)
    expect(on).toContain('Show history</label>')
    const off = renderToStaticMarkup(h(HistorySwitch, { href: '/desk/rates', on: false, label: 'Show history' }))
    expect(off).toMatch(/aria-checked="false"/)
  })
})
