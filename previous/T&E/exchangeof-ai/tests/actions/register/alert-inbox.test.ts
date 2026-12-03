/* The alerts inbox's parts, rendered (components/register/alert-inbox.tsx, 24 Sep 2026).

   The founder asked for a page "even a dumbass must be able to use". What that means in
   markup, checked here without a browser or a database:
     · <AlertRow> is one row per group: its grouping keys in `data-*`, one sentence, one
       "Open …" link and — only for a seat that may acknowledge — one "Got it" that posts the
       group's ids; the only chip is the urgent one, and there is no <code> on it;
     · every link carries the house focus outline (`FOCUS`), because the
       catalog's own `outline-none` otherwise removes it (WCAG 1.4.11);
     · `around` lets the language place the time: "Seen 2 days ago" / "2 gün önce görüldü".

   The e2e journeys (home.spec.ts rows, reports.spec.ts fold) prove the same against the seed; this
   file covers what the seed cannot reach. <AlertFold> and <CaughtUp> went with /register/alerts
   at B1-R (26 Sep 2026): the open alerts are Home rows. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))
// Never called by a static render; the stub keeps the guard, the session and the pool out.
vi.mock('@/lib/actions/register/alerts', () => ({ acknowledgeAlertAction: async () => ({ status: 'idle' }) }))

const { AlertRow, around } = await import('@/components/register/alert-inbox')
const { groupOpen } = await import('@/components/register/alert-groups')
const { routes } = await import('@/lib/routes')
const { settingsHref } = await import('@/lib/settings/sections')
type RowProps = Parameters<typeof AlertRow>[0]
type Alert = Parameters<typeof groupOpen>[0][number]

const ROOT = join(__dirname, '..', '..', '..')
const common = JSON.parse(readFileSync(join(ROOT, '.generated', 'messages', 'en.json'), 'utf8')).common as { relative: RowProps['relative'] }

const NOW = '2026-09-14T09:00:00.000Z'
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const alert = (over: Partial<Alert>): Alert => ({
  id: ID(1),
  alertType: 'strand_risk_opened',
  commitmentId: 'c-1',
  commitmentLabel: 'Northwind credits',
  severity: 'warning',
  firedAt: '2026-09-12T09:00:00.000Z',
  suppressedReason: null,
  acknowledgedAt: null,
  ...over,
})

const labels: RowProps['labels'] = {
  title: 'Northwind credits',
  sentence: 'Likely to go partly unused, and it ends within ninety days.',
  also: 'Also: likely to go unused',
  urgent: 'urgent',
  open: 'Open commitment',
}
const ack: RowProps['ack'] = {
  locale: 'en',
  label: 'Got it',
  pendingLabel: 'Working…',
  banner: { messages: {}, fallback: 'F', refusal: { label: 'Refused', rule: 'Rule', audited: 'Audited' }, invalid: { lede: 'L', jump: 'J' } },
}

const row = (group: RowProps['group'], over: Partial<RowProps> = {}) =>
  renderToStaticMarkup(h(AlertRow, { group, labels, now: NOW, relative: common.relative, ack, ...over }))

const count = (html: string, re: RegExp) => [...html.matchAll(re)].length
const anchors = (html: string) => [...html.matchAll(/<a\b([^>]*)>/g)].map((m) => m[1])
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]

describe('<AlertRow>', () => {
  const [urgent] = groupOpen([
    alert({ id: ID(1), alertType: 'strand_risk_critical', severity: 'critical', firedAt: '2026-09-13T09:00:00.000Z' }),
    alert({ id: ID(2), alertType: 'strand_risk_opened' }),
  ])

  it('carries its group in data-*, one sentence, the also-line and a relative time', () => {
    const html = row(urgent)
    expect(html).toMatch(/data-alert-group="c-1"/)
    expect(html).toMatch(/data-urgent=""/)
    expect(html).toMatch(/data-code="strand_risk_critical"/)
    expect(html).toMatch(/data-severity="critical"/)
    expect(html).toMatch(/role="listitem"/)
    expect(html).toContain(labels.title)
    expect(html).toContain(labels.sentence)
    expect(html).toContain(labels.also as string)
    expect(html).toMatch(/<time[^>]*dateTime="2026-09-13T09:00:00.000Z"/)
  })

  it('has exactly one link, to the group, with the house focus outline', () => {
    const html = row(urgent)
    const links = anchors(html)
    expect(links).toHaveLength(1)
    expect(attr(links[0], 'href')).toBe(routes.register.commitment('c-1'))
    expect(attr(links[0], 'class')).toContain('focus-visible:outline-solid')
    expect(html).toContain(`>${labels.open}</a>`)
  })

  it('has exactly one button, "Got it", posting every open id of the group', () => {
    const html = row(urgent)
    expect(count(html, /<button\b/g)).toBe(1)
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Got it<\/button>/)
    expect(html).toContain(`name="alertIds" value="${[ID(1), ID(2)].join(',')}"`)
  })

  it('shows the urgent chip and no other, and no <code>', () => {
    const html = row(urgent)
    const chips = [...html.matchAll(/<span[^>]*data-state-chip[^>]*>/g)].map((m) => attr(m[0], 'data-code'))
    expect(chips).toEqual(['critical'])
    expect(html).toMatch(/data-state-chip[^>]*>urgent</)
    expect(html).not.toMatch(/<code\b/)
  })

  it('a group that is not urgent has no chip at all, and no also-line when it is alone', () => {
    const [calm] = groupOpen([alert({ commitmentId: null, commitmentLabel: null, alertType: 'ingest_stale', severity: 'warning' })])
    const html = row(calm, { labels: { ...labels, title: 'Data sources', also: null, open: 'Open sources' } })
    expect(html).not.toMatch(/data-urgent/)
    expect(html).not.toMatch(/data-state-chip/)
    expect(html).not.toContain('Also:')
    expect(attr(anchors(html)[0], 'href')).toBe(settingsHref('connections'))
  })

  it('a seat that may not acknowledge gets the link and no form, no button', () => {
    const html = row(urgent, { ack: null })
    expect(anchors(html)).toHaveLength(1)
    expect(html).not.toMatch(/<form\b/)
    expect(html).not.toMatch(/<button\b/)
    expect(html).not.toContain('alertIds')
  })
})

describe('around', () => {
  const when = h('time', null, 'yesterday')
  const render = (template: string) => renderToStaticMarkup(h(Fragment, null, around(template, 'when', when)))

  it('puts the part where the language puts it', () => {
    expect(render('Seen {when}')).toBe('Seen <time>yesterday</time>')
    expect(render('{when} görüldü')).toBe('<time>yesterday</time> görüldü')
  })

  it('a template without the slot still renders the part, after the words', () => {
    expect(render('Seen')).toBe('Seen<time>yesterday</time>')
  })
})
