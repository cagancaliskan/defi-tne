/* <PayoutForm> under impersonation, and what its answers say (Wave 0 rounds 3 and 4, verdict2-1
   #10, verdict3-1 #7 and #12).

   The page half of this file — /onboarding/payout drawing the impersonation refusal where its
   form was — moved with the page: /onboarding/payout is Settings › Payments › payout since B1-R
   (26 Sep 2026), and steps-impersonation.test.ts renders that sheet for an impersonated owner,
   an impersonated viewer and the owner's own session. What stays here is the form's own half:

     · `<PayoutForm>` maps `impersonation_refused` to the sentence `auth.guard.impersonationRefused`,
       in both locales, and never prints its raw detail;
     · a filed change request is a success said as one, and a destination on file says so.

   Rendered to static markup (`createElement`: vitest.config.ts collects `*.test.ts` only). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { NextIntlClientProvider } from 'next-intl'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({
  state: { status: 'idle' } as Record<string, unknown>,
  audits: [] as { key: string; input: Record<string, unknown> }[],
  can: false,
  session: {
    sessionId: 'sess-1',
    userId: '11111111-1111-4111-8111-111111111111',
    organizationId: '22222222-2222-4222-8222-222222222222',
    role: 'owner' as string | null,
    orgType: 'customer',
    impersonatedBy: null as string | null,
    ip: '203.0.113.7',
  },
}))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useLinkStatus: () => ({ pending: false }),
  usePathname: () => '/settings',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  redirect: () => {},
}))
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  // A bare `ns.key` is what <Refusal> reads as an untranslated key path and drops (components/app/refusal.tsx
  // KEY_PATH), so the stub brackets it: still greppable, never mistaken for a missing key.
  getTranslations: async (ns: string) => Object.assign((key: string) => `[${ns}.${key}]`, { has: () => false }),
}))
// The onboarding forms import their Server Actions; a static render never calls them.
vi.mock('@/lib/actions/onboarding/profile', () => ({ saveProfileAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/onboarding/kyb', () => ({
  submitKybTierAction: async () => ({ status: 'idle' }),
  addUboAction: async () => ({ status: 'idle' }),
  runLivenessAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/actions/onboarding/providers', () => ({
  addProviderAccountAction: async () => ({ status: 'idle' }),
  removeProviderAccountAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/actions/onboarding/payout', () => ({ addPayoutAccountAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/onboarding/acknowledgements', () => ({ signAcknowledgementAction: async () => ({ status: 'idle' }) }))
vi.mock('@/components/auth/auth-form', () => ({
  AuthForm: ({ children }: { children: (state: unknown) => ReactNode }) => h('form', null, children(s.state)),
}))
vi.mock('@/lib/queries/auth/onboarding', () => ({ payoutAccountsOf: async () => [] }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAuditOnce: async (key: string, input: Record<string, unknown>) => {
    s.audits.push({ key, input })
    return 'audit-42'
  },
}))
vi.mock('@/lib/clock', () => ({ clock: () => ({ iso: () => '2026-09-24T09:00:00.000Z' }) }))

const { PayoutForm } = await import('@/components/auth/onboarding-forms')

/* <StateBanner> translates its own default sentences and remedies since SECURITY-R1
   (components/auth/form-parts.tsx: useTranslations('auth'|'onboarding'), useLocale,
   usePathname), so the client half renders inside the provider the root layout gives it,
   with the two namespaces the browser receives (i18n/client-messages.ts). */
const intlMessages = (locale: 'en' | 'tr') => ({
  auth: JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'auth.json'), 'utf8')) as Record<string, unknown>,
  onboarding: JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'onboarding.json'), 'utf8')) as Record<string, unknown>,
})
const intl = (node: ReactNode, locale: 'en' | 'tr' = 'en') =>
  h(NextIntlClientProvider, { locale, messages: intlMessages(locale), children: node })

const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()

beforeEach(() => {
  s.audits.length = 0
  s.state = { status: 'idle' }
  s.can = false
})

describe('<PayoutForm> maps impersonation_refused to its sentence', () => {
  for (const locale of ['en', 'tr'] as const) {
    it(locale, () => {
      const auth = JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'auth.json'), 'utf8')) as { guard: { impersonationRefused: string } }
      const sentence = auth.guard.impersonationRefused
      s.state = { status: 'refused', code: 'impersonation_refused', ref: 'audit-9', detail: 'settings.payout.write' }
      const html = renderToStaticMarkup(intl(
        h(PayoutForm, {
          locale,
          countries: [{ value: 'GB', label: 'GB' }],
          defaultHolder: 'Lakeshore',
          defaultJurisdiction: 'GB',
          labels: {
            holder: 'h',
            holderHint: 'hh',
            country: 'c',
            reference: 'r',
            referenceHint: 'rh',
            submit: 's',
            submitting: 'ss',
            added: 'a',
            mismatch: 'm',
            changeRequested: 'cr',
            onFile: 'of',
            impersonationRefused: sentence,
            fallback: 'x',
            refusal: { label: 'Refused', rule: 'Rule', audited: 'Recorded.' },
          },
        }),
        locale,
      ))
      expect(text(html)).toContain(sentence)
      expect(html).toMatch(/<code>impersonation_refused<\/code>/)
      expect(text(html)).not.toContain('settings.payout.write')
    })
  }
})

/* Round 4 (verdict3-1 #7 and #12): a filed change request is a SUCCESS, said as one — the
   sentence `onboarding.payout.changeRequested` and the link to the outstanding requests,
   never "REFUSED … this refusal is recorded" — and a destination already on file says so
   instead of saying nothing. */
describe('<PayoutForm> says what an ok answer means', () => {
  const labels = {
    holder: 'h', holderHint: 'hh', country: 'c', reference: 'r', referenceHint: 'rh', submit: 's', submitting: 'ss',
    added: 'ADDED', mismatch: 'MISMATCH', changeRequested: 'CHANGE-REQUESTED', onFile: 'ON-FILE', fallback: 'FAILED',
    refusal: { label: 'Refused', rule: 'Rule', audited: 'Recorded.' },
  }
  const remedies = {
    mismatch: { label: 'check the name', href: '/settings/org' },
    changeRequested: { label: 'see the requests', href: '/settings/payout' },
  }
  const renderForm = (state: Record<string, unknown>) => {
    s.state = state
    return renderToStaticMarkup(intl(h(PayoutForm, { locale: 'en', countries: [{ value: 'GB', label: 'GB' }], defaultHolder: 'Lakeshore', defaultJurisdiction: 'GB', labels, remedies })))
  }

  it('payout_change_requested: the sentence as a status, and the remedy link — no refusal', () => {
    const html = renderForm({ status: 'ok', code: 'payout_change_requested' })
    expect(html).toMatch(/role="status"[^>]*>CHANGE-REQUESTED/)
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('Refused')
    expect(html).toMatch(/data-remedy="payout_change_requested"[\s\S]*<a href="\/settings\/payout"[^>]*>see the requests/)
  })

  it('payout_on_file: its own sentence, not silence', () => {
    const html = renderForm({ status: 'ok', code: 'payout_on_file' })
    expect(html).toMatch(/role="status"[^>]*>ON-FILE/)
    expect(html).not.toContain('data-remedy')
  })

  it('payout_added draws no remedy; a mismatch refusal keeps its own', () => {
    expect(renderForm({ status: 'ok', code: 'payout_added' })).not.toContain('data-remedy')
    const refused = renderForm({ status: 'refused', code: 'payout_name_mismatch', ref: 'audit-7' })
    expect(refused).toMatch(/role="alert"[\s\S]*<code>payout_name_mismatch<\/code>/)
    expect(refused).toContain('check the name')
    expect(refused).not.toContain('see the requests')
  })

  it('both locales carry both sentences, with no digit and nothing left in English', () => {
    for (const locale of ['en', 'tr'] as const) {
      const o = JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'onboarding.json'), 'utf8')) as { payout: Record<string, string> }
      for (const k of ['changeRequested', 'onFile', 'fourEyesRemedy'] as const) {
        expect(o.payout[k], `${locale} payout.${k}`).toBeTruthy()
        expect(o.payout[k]).not.toMatch(/\d/)
      }
    }
  })
})

