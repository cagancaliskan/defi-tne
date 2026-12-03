/* The compliance refusal banner, rendered (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC §2.3
   W1-L6: "compliance-form.tsx:89–98 and waitlist-decision.tsx:35–39 get the refusal shape").

   It used to open with an uppercase tracked "REF · code" line, print the action's raw detail
   as its sentence, and offer its remedy as a hand-rolled link with a red edge. It is the house
   <Refusal> now, fed from `compliance.shared.refused.<code>`:
     · the sentence is visible and is the area's words, not the detail;
     · the code and the audit id are inside the closed <details> — and still reachable from
       role="alert" with no </div> between them (e2e/journeys/smoke.spec.ts's regex);
     · no uppercase, no tracking, no destructive edge.

   Rendered to static markup inside an intl provider, as the app renders it. Sentences are read
   from messages/**, not retyped. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { Banner } = await import('@/components/compliance/compliance-form')

type Tree = { [k: string]: string | Tree }
const load = (locale: string, ns: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${ns}.json`), 'utf8')) as Tree

/** The smoke journey's refusal matcher (e2e/journeys/smoke.spec.ts). */
const SMOKE = /role="alert"[^>]*>(?:(?!<\/div>)[\s\S])*?<code>([a-z_]+)<\/code>/

describe('compliance refusal: one sentence, and the code behind a Details fold', () => {
  for (const locale of ['en', 'tr'] as const) {
    const compliance = load(locale, 'compliance')
    const common = load(locale, 'common')
    const refusal = common.refusal as Record<string, string>
    /* The sentences arrive as a label, rendered on the server (SECURITY-R1 SEC-019,
       components/compliance/refusal-labels.ts), never looked up in the browser — so the banner
       renders with NO intl provider at all, which is also the proof that it needs none. */
    const sentences = (compliance.shared as Tree).refused as Record<string, string>
    const labels = {
      refusalLabel: refusal.label!,
      refusalRule: refusal.rule!,
      refusalAudited: refusal.audited!,
      fallback: (compliance.shared as Record<string, string>).genericError!,
      remedy: { label: (compliance.shared as Record<string, string>).openQueueAgain!, href: '/compliance/holds' },
      refused: sentences,
      remedies: { step_up_required: { label: (compliance.shared as Record<string, string>).confirmIt!, href: '/account/confirm?next=%2Fen%2Fcompliance%2Fholds' } },
    }
    const render = (state: Record<string, unknown>) => renderToStaticMarkup(h(Banner, { state: state as never, labels }))

    it(`${locale}: the sentence is the area's, not the action's detail`, () => {
      const html = render({ status: 'refused', code: 'impersonation_refused', ref: 'audit-42', detail: 'halt.seller' })
      expect(html).toContain(sentences.impersonation_refused!.replace(/'/g, '&#x27;'))
      expect(html).not.toContain('halt.seller')
    })

    it(`${locale}: the code and the audit id sit inside the fold, reachable from the alert`, () => {
      const html = render({ status: 'refused', code: 'already_decided', ref: 'audit-42' })
      const fold = html.slice(html.indexOf('<details'))
      expect(fold).toContain('<code>already_decided</code>')
      expect(fold).toContain('<code>audit-42</code>')
      expect(html.match(SMOKE)?.[1]).toBe('already_decided')
    })

    it(`${locale}: a code with no sentence of its own reads the fallback`, () => {
      const html = render({ status: 'refused', code: 'attestation_stale' })
      expect(html).toContain(sentences.fallback!)
    })

    it(`${locale}: step_up_required carries its own remedy — confirm it's you, then come back`, () => {
      const html = render({ status: 'refused', code: 'step_up_required', ref: 'audit-43' })
      expect(html).toContain(sentences.step_up_required!.replace(/'/g, '&#x27;'))
      expect(html).toContain('href="/account/confirm?next=%2Fen%2Fcompliance%2Fholds"')
      expect(html).not.toContain('href="/compliance/holds"')
    })

    it(`${locale}: no uppercase, no tracking, no red edge; the remedy is a link`, () => {
      const html = render({ status: 'refused', code: 'not_found' })
      expect(html).not.toMatch(/uppercase|tracking-/)
      // A bare `border-destructive` class; the stock Button's own `aria-invalid:` variant is not one.
      expect(html).not.toMatch(/(^|[\s"])border-destructive(?=[\s"])/)
      expect(html).toContain('href="/compliance/holds"')
    })
  }

  it('renders nothing, and asks for no translator, when the form has not answered', () => {
    const html = renderToStaticMarkup(
      h(Banner, { state: { status: 'idle' } as never, labels: { refusalLabel: 'x', refusalRule: 'y', refusalAudited: 'z', fallback: 'f', refused: {} } }),
    )
    expect(html).toBe('')
  })
})
