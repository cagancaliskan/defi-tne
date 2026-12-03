/* <FourEyesReview> — X2, maker–checker (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.4, §9.1;
   BUILD-SPEC-W3-7 V17).

     · the checker sees the summary, the one step-up line and the area's two forms, Return first;
     · the requester and a viewer the rule excludes get the sentence naming who can approve — and
       no form, even when the page hands one over;
     · Was and Now are two rows with their own labels: no strikethrough, no arrow in one cell;
     · this component draws no button of its own: the one filled Approve and apply is the area's
       form, so it stays the only one.
   The component is an async server component; it is awaited and its element rendered. The words
   come from messages/en/common.json through a stand-in for next-intl's server translator. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..', '..')
const COMMON = JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'common.json'), 'utf8')) as Record<string, unknown>

vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string, values?: Record<string, string>) => {
    const raw = key.split('.').reduce<unknown>((n, k) => (n as Record<string, unknown>)?.[k], COMMON)
    if (typeof raw !== 'string') throw new Error(`no message common.${key}`)
    return raw.replace(/\{(\w+)\}/g, (_m, v: string) => values?.[v] ?? `{${v}}`)
  },
}))

const { FourEyesReview, approversSentence } = await import('@/components/staff/four-eyes-review')
type Props = Parameters<typeof FourEyesReview>[0]

const SUMMARY: Props['summary'] = [
  { label: 'What', value: 'Payout account' },
  { label: 'Was', value: 'Garanti BBVA 4411' },
  { label: 'Now', value: 'Akbank 0937' },
  { label: 'Asked by', value: 'Leyla Kurtuluş' },
  { label: 'Asked on', value: '25 Sep 2026' },
  { label: 'Why', value: 'The company changed banks.' },
]
const RETURN = h('button', { type: 'button', 'data-slot-form': 'return' }, 'Return…')
const APPROVE = h('button', { type: 'submit', 'data-slot-form': 'approve' }, 'Approve and apply')

async function render(over: Partial<Props>): Promise<string> {
  const node = await FourEyesReview({ locale: 'en', summary: SUMMARY, viewer: 'checker', approvers: ['İpek Doğan', 'Leyla Kurtuluş'], returnForm: RETURN, approveForm: APPROVE, ...over })
  return renderToStaticMarkup(h('div', null, node))
}

describe('<FourEyesReview> (X2)', () => {
  it('checker: the summary, the step-up line, then Return… and Approve and apply — in that order', async () => {
    const html = await render({})
    expect(html).toContain('data-four-eyes="checker"')
    expect(html).toContain("You confirm it&#x27;s you before this applies.")
    const r = html.indexOf('data-slot-form="return"')
    const a = html.indexOf('data-slot-form="approve"')
    expect(r).toBeGreaterThan(-1)
    expect(a).toBeGreaterThan(r)
    expect(html).not.toContain('data-sheet-next')
  })

  it('Was and Now are two rows with their own labels — no strikethrough, no arrow in a cell', async () => {
    const html = await render({})
    const dts = [...html.matchAll(/<dt[^>]*>([^<]*)<\/dt>/g)].map((m) => m[1])
    expect(dts).toEqual(['What', 'Was', 'Now', 'Asked by', 'Asked on', 'Why'])
    expect(html).not.toMatch(/line-through|<s>|<del>|→/)
    const src = readFileSync(join(ROOT, 'components', 'staff', 'four-eyes-review.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(src).not.toMatch(/line-through|<Button|type="submit"|'use server'/)
  })

  it('requester: the summary and "You asked for this. … can approve it." — and no form, even when handed one', async () => {
    const html = await render({ viewer: 'requester' })
    expect(html).toContain('You asked for this. İpek Doğan or Leyla Kurtuluş can approve it.')
    expect(html).toContain('data-sheet-next')
    expect(html).not.toContain('data-slot-form')
    expect(html).not.toContain('before this applies')
  })

  it('a viewer the rule excludes: the others are named, and no form', async () => {
    const html = await render({ viewer: 'excluded', approvers: ['İpek Doğan'] })
    expect(html).toContain('İpek Doğan can approve it.')
    expect(html).not.toContain('You asked for this')
    expect(html).not.toContain('data-slot-form')
  })

  it('nobody else holds the verb: "No one else here can approve it yet."', async () => {
    const html = await render({ viewer: 'requester', approvers: [] })
    expect(html).toContain('No one else here can approve it yet.')
  })

  it('checker without a return path: Approve and apply alone; a note sits under the summary', async () => {
    const html = await render({ returnForm: null, note: 'The first payout to the new account is held for a day.' })
    expect(html).not.toContain('data-slot-form="return"')
    expect(html).toContain('data-slot-form="approve"')
    expect(html.indexOf('held for a day')).toBeLessThan(html.indexOf('data-slot-form="approve"'))
  })

  it('the names are joined with "or" in the reader’s language', () => {
    const t = (key: string, v?: Record<string, string>) => `${key}|${v?.names ?? ''}`
    expect(approversSentence(t, 'en', 'requester', ['A', 'B'])).toBe('staff.fourEyes.yours|A or B')
    expect(approversSentence(t, 'tr', 'excluded', ['A', 'B'])).toBe('staff.fourEyes.others|A veya B')
  })
})
