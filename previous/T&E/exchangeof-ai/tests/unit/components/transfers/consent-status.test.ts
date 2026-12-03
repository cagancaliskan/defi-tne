/* <ConsentStatus> — where a slice stands with the provider's consent authority (Round 4 · Part 2,
   L-TRANSFERS 0609; the provider half, L-PROVIDER follow-up).

     · a consent recorded under the provider's standing carve-out draws ONE sentence above the rows
       (`transfers.consent.recordedByCarveOut`) and one fact row, "Basis · Standing carve-out";
     · the desk hands in its own words (`desk.consents.recordedByCarveOut`) and they replace the default;
     · a consent given for this transfer draws the basis row and no sentence;
     · before any consent instrument (basis null) there is no basis row and no sentence;
     · both locales carry the keys the component names.
   The component is an async server component; it is awaited and its element rendered, with the
   words from messages/en through a stand-in for next-intl's server translator. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..', '..')
const load = (locale: string, ns: string) => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8')) as Record<string, unknown>
const at = (tree: unknown, key: string) => key.split('.').reduce<unknown>((n, k) => (n as Record<string, unknown> | undefined)?.[k], tree)

vi.mock('next-intl/server', () => ({
  getTranslations: async (ns: string) => {
    const tree = load('en', ns)
    const fn = (key: string, values?: Record<string, string>) => {
      const raw = at(tree, key)
      if (typeof raw !== 'string') throw new Error(`no message ${ns}.${key}`)
      return raw.replace(/\{(\w+)\}/g, (_m, v: string) => values?.[v] ?? `{${v}}`)
    }
    return Object.assign(fn, { raw: (key: string) => at(tree, key), has: (key: string) => typeof at(tree, key) === 'string' })
  },
}))

vi.mock('@/i18n/navigation', () => ({ Link: 'a', useRouter: () => ({}), usePathname: () => '/', redirect: () => undefined }))

const { ConsentStatus } = await import('@/components/transfers/consent-status')
type Props = Parameters<typeof ConsentStatus>[0]
type View = NonNullable<Props['view']>

const VIEW: View = {
  sliceId: 's-1',
  sliceState: 'consented',
  fundingPending: false,
  requestState: 'consented',
  authorityName: 'Jane Park',
  sentAt: '2026-09-24T09:00:00.000Z',
  respondedAt: '2026-09-24T09:00:00.000Z',
  daysToConsent: 0,
  instrumentDocumentSha: 'a'.repeat(64),
  refusalDocumentSha: null,
  basis: 'standing_carve_out',
  carveOutSignedAt: '2026-09-04T10:00:00.000Z',
  carveOutCovers: false,
  observedAt: '2026-09-24T09:00:00.000Z',
}

async function render(over: Partial<View> | null, extra: Partial<Props> = {}): Promise<string> {
  const view = over === null ? null : { ...VIEW, ...over }
  return renderToStaticMarkup(h('div', null, await ConsentStatus({ view, methodHref: '/en/method', ...extra })))
}

const EN = (ns: string, key: string) => at(load('en', ns), key) as string
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
const sentence = (html: string) => {
  const m = /data-consent-carve-out="">([^<]*)</.exec(html)
  return m ? decode(m[1]!) : undefined
}

describe('<ConsentStatus> — the basis a consent stands on', () => {
  it('under a standing carve-out: one sentence above the rows, and the Basis row says Standing carve-out', async () => {
    const html = await render({})
    expect(sentence(html)).toBe(EN('transfers', 'consent.recordedByCarveOut'))
    expect(html.indexOf('data-consent-carve-out')).toBeLessThan(html.indexOf('<dl'))
    expect(html).toMatch(/data-consent-basis="standing_carve_out"/)
    expect(html).toContain(EN('transfers', 'consent.basisCarveOut'))
    expect(html).not.toContain(EN('transfers', 'consent.basisPerTransaction'))
  })

  it('the desk hands in its own sentence and it replaces the default', async () => {
    const own = EN('desk', 'consents.recordedByCarveOut')
    const html = await render({}, { carveOutSentence: own })
    expect(sentence(html)).toBe(own)
    expect(sentence(html)).not.toBe(EN('transfers', 'consent.recordedByCarveOut'))
    expect(html.match(/data-consent-carve-out/g)).toHaveLength(1)
  })

  it('a consent given for this transfer: the Basis row says it, and there is no carve-out sentence', async () => {
    const html = await render({ basis: 'per_transaction', carveOutSignedAt: null })
    expect(html).toMatch(/data-consent-basis="per_transaction"/)
    expect(html).toContain(EN('transfers', 'consent.basisPerTransaction'))
    expect(html).not.toContain('data-consent-carve-out')
  })

  it('before any consent instrument there is no basis row and no sentence', async () => {
    const html = await render({ basis: null, carveOutSignedAt: null, requestState: 'sent', respondedAt: null, instrumentDocumentSha: null, sliceState: 'consent_requested' })
    expect(html).not.toContain('data-consent-basis')
    expect(html).not.toContain('data-consent-carve-out')
  })

  it('no request at all: the empty sentence, nothing about a carve-out', async () => {
    const html = await render(null)
    expect(html).toContain(EN('transfers', 'consent.notRequested'))
    expect(html).not.toContain('data-consent-')
  })

  it.each(['en', 'tr'])('%s carries every key the component names', (locale) => {
    const t = load(locale, 'transfers')
    for (const k of ['consent.basis', 'consent.basisPerTransaction', 'consent.basisCarveOut', 'consent.recordedByCarveOut']) expect(at(t, k), `${locale} transfers.${k}`).toBeTruthy()
    const d = load(locale, 'desk')
    for (const k of ['consents.recordedByCarveOut', 'consents.carveOutLetterNote']) expect(at(d, k), `${locale} desk.${k}`).toBeTruthy()
  })
})
