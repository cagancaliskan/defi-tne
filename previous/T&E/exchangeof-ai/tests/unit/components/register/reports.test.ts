/* Reports' parts, rendered without a browser or a database (W3-L5, 26 Sep 2026; w3-register.md §4.7):

     · <GenerateMenu> — one button, and no menu at all when a seat has nothing to generate or
       download (a menu never opens empty); its report items open the generate sheet and its files
       are plain `<a download>`;
     · <DigestSwitch> — the reader's own switch: a labelled stock Switch showing the server's value
       and posting `subscribed=on|off`; no "Saved." before anything was saved;
     · <AlertHistory> — the closed Alerts fold's body: the earlier alerts as links back to their
       subjects, and every alert type with its cooldown in words; codes and buckets only in
       `data-*`, never a <code>;
     · the weekly sheet's recommended action: the commitment it names, else Commitments; a stopped
       source opens the sources; "nothing crossed a threshold" is a sentence with no button. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
}))
// Never called by a static render; the stubs keep the guard, the session and the pool out.
vi.mock('@/lib/actions/register/alerts', () => ({ acknowledgeAlertAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/register/digest', () => ({ setDigestPreferenceAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/register/reports', () => ({ generateReportAction: async () => ({ status: 'idle' }), revokeReportAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/queries/register/reports', () => ({ weeklySummary: async () => null, reportRunOf: async () => null }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => Object.assign((k: string) => k, { has: () => true, raw: (k: string) => k }) }))

const { GenerateMenu } = await import('@/components/register/generate-menu')
const { DigestSwitch } = await import('@/components/register/digest-switch')
const { AlertHistory } = await import('@/components/register/alert-inbox')
const { recommendedTarget } = await import('@/components/register/weekly-sheet')
const { routes } = await import('@/lib/routes')

const banner = { messages: {}, fallback: 'Something went wrong.', refusal: { label: 'Details', rule: 'Rule', audited: 'Recorded.' }, invalid: { lede: 'Check', jump: 'Go' } }

describe('<GenerateMenu>', () => {
  it('draws nothing for a seat that may neither generate nor download', () => {
    expect(renderToStaticMarkup(h(GenerateMenu, { label: 'Generate', filled: true, reports: [], downloads: [] }))).toBe('')
  })

  it('is one button that names itself in words, filled only when it generates', () => {
    const filled = renderToStaticMarkup(h(GenerateMenu, { label: 'Generate', filled: true, reports: [{ kind: 'monthly', label: 'Monthly report', href: routes.register.generate('monthly') }], downloads: [] }))
    expect(filled).toContain('data-generate-menu')
    expect(filled).toContain('Generate')
    expect(filled.match(/<button/g)).toHaveLength(1)
    const outline = renderToStaticMarkup(h(GenerateMenu, { label: 'Download', filled: false, reports: [], downloads: [{ kind: 'commitments', label: 'All commitments (CSV)', href: '/en/register/commitments/export' }] }))
    expect(outline).toContain('Download')
    expect(outline).toContain('data-variant="outline"')
  })

  it('opens each report kind on the generate sheet', () => {
    expect(routes.register.generate('scan')).toBe('/register/reports?sheet=generate&kind=scan')
  })
})

describe('<DigestSwitch>', () => {
  const render = (subscribed: boolean) => renderToStaticMarkup(h(DigestSwitch, { locale: 'en', subscribed, labels: { label: 'Email me weekly', saved: 'Saved.', banner } }))

  it('is a labelled switch showing the server value, posting the same value until pressed', () => {
    const on = render(true)
    expect(on).toContain('role="switch"')
    expect(on).toContain('aria-checked="true"')
    expect(on).toMatch(/<label[^>]*for="([^"]+)"[^>]*>Email me weekly<\/label>[\s\S]*id="\1"/)
    expect(on).toMatch(/name="subscribed"[^>]*value="on"|value="on"[^>]*name="subscribed"/)
    const off = render(false)
    expect(off).toContain('aria-checked="false"')
    expect(off).toMatch(/name="subscribed"[^>]*value="off"|value="off"[^>]*name="subscribed"/)
  })

  it('says nothing until something was saved: no status line, no banner', () => {
    const html = render(true)
    expect(html).not.toContain('Saved.')
    expect(html).not.toContain('role="alert"')
    expect(html).toContain('name="idempotencyKey"')
  })
})

describe('<AlertHistory>', () => {
  const labels = { earlier: 'Earlier alerts', earlierEmpty: 'Nothing earlier yet.', how: 'How alerts work', lines: ['Urgent: …', 'Got it: …', 'Not sent: …'], typesNote: 'All commitment alerts are suppressed while a desk engagement is open.' }
  const types = [{ type: 'strand_lock_imminent', name: 'two weeks from the date after which nothing saves it', trigger: 'The last day to act is within two weeks.', channel: 'email and in-app', cooldown: 'Sent once', buckets: '14d' }]

  it('an empty history is one sentence; the types keep their cooldown in words and their codes off the screen', () => {
    const html = renderToStaticMarkup(h(AlertHistory, { earlier: [], types, labels }))
    expect(html).toContain('Nothing earlier yet.')
    expect(html).toContain('Sent once')
    expect(html).toContain('data-code="strand_lock_imminent"')
    expect(html).toContain('data-buckets="14d"')
    expect(html).not.toContain('<code')
    expect(html.replace(/data-[a-z-]+="[^"]*"/g, '')).not.toContain('strand_lock_imminent')
  })

  it('an earlier alert is a link back to its subject, with why it was not sent', () => {
    const earlier = [{ id: 'a-1', href: routes.register.spend, code: 'price_change_detected', severity: 'warning', title: 'List prices', sentence: 'A list price you pay has changed.', note: 'not sent: the same alert fired too recently' }]
    const html = renderToStaticMarkup(h(AlertHistory, { earlier, types, labels }))
    expect(html).toContain(`href="${routes.register.spend}"`)
    expect(html).toContain('data-alert-id="a-1"')
    expect(html).toContain('not sent: the same alert fired too recently')
  })
})

describe('the weekly summary\'s recommended action', () => {
  it('opens the commitment it names, else Commitments', () => {
    expect(recommendedTarget({ code: 'review_stranding', subject: 'Anthropic' }, 'c-1')).toEqual({ kind: 'commitment', href: routes.register.commitment('c-1') })
    expect(recommendedTarget({ code: 'lock_imminent', subject: 'Anthropic' }, null)).toEqual({ kind: 'commitment', href: routes.register.commitments })
  })

  it('a stopped source opens the sources; nothing to do draws no button', () => {
    expect(recommendedTarget({ code: 'fix_ingest', subject: 'openai' }, null)).toEqual({ kind: 'sources', href: routes.settings.section('connections') })
    expect(recommendedTarget({ code: 'none', subject: null }, null)).toBeNull()
    expect(recommendedTarget({ code: 'review_stranding', subject: null }, null)).toBeNull()
  })
})
