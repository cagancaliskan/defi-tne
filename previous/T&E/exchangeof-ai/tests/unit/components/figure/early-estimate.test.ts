/* <EarlyEstimate>'s trigger (components/figure/early-estimate-trigger.tsx; Wave 1, BUILD-SPEC
   §2.2 item 13, R9): the words are a real button with weight 500 and nothing drawn under them —
   no underline, no dotted underline, no ⓘ (DESIGN-DIRECTION §6) — marked for tests. The note is
   the stock Popover's content, opened by the reader. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { EarlyEstimateTrigger } from '@/components/figure/early-estimate-trigger'
import enCommon from '@/messages/en/common.json'
import trCommon from '@/messages/tr/common.json'

describe('<EarlyEstimate> trigger', () => {
  it('a <button type="button"> with the word at weight 500, marked data-early-estimate, and no line under it', () => {
    const html = renderToStaticMarkup(h(EarlyEstimateTrigger, { label: 'early estimate', note: 'n' }))
    const button = /<button\b[^>]*>/.exec(html)?.[0] ?? ''
    expect(button).toContain('type="button"')
    expect(button).toContain('data-early-estimate')
    expect(button).toContain('font-medium')
    expect(button).not.toMatch(/underline|decoration|border-b|border-dotted/)
    expect(html).toContain('>early estimate</button>')
  })

  it('the words and the note exist in both locales, with no digit', () => {
    for (const c of [enCommon, trCommon]) {
      expect(c.figure.earlyEstimate).toBeTruthy()
      expect(c.figure.earlyEstimateNote).toBeTruthy()
      expect(c.figure.earlyEstimateNote).not.toMatch(/\d/)
    }
    expect(trCommon.figure.earlyEstimate).toBe('erken tahmin')
  })
})
