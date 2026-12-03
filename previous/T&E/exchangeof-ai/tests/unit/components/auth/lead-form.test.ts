/* The /contact form, rendered to static markup (Round 3 gate fixes, 10 Oct 2026).

   A refused press keeps every value: React 19 resets a `<form action>` after the Server Action
   returns, and the four contact journeys (front-door, desk-enquiries, compliance) met the form
   empty again after "Required." — the name and the email gone with the missing message. The form
   now carries the shared reset guard (components/app/keep-values-on-reset.tsx), the same one the
   Sell screen has, INSIDE the <form>, where it can find the form it guards. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next-intl', () => ({ useLocale: () => 'en', useTranslations: () => (k: string) => k }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  usePathname: () => '/contact',
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}))
vi.mock('@/lib/actions/public/leads', () => ({ submitLeadAction: async () => ({ status: 'idle' }) }))

const { LeadForm } = await import('@/components/auth/lead-form')

const refusal = { label: 'Details', rule: 'Rule', audited: 'Recorded.' }
const interests = { buy: 'Buy', sell: 'Sell', both: 'Both', provider: 'Enrol', question: 'Ask' }
const L = new Proxy({} as Record<string, unknown>, {
  get: (_t, k) => (k === 'refusal' ? refusal : k === 'interests' ? interests : `L:${String(k)}`),
})

describe('the contact form keeps its values on a refused press', () => {
  const html = renderToStaticMarkup(h(LeadForm, { locale: 'en', kind: 'contact', labels: L as never }))

  it('carries the reset guard inside its <form>', () => {
    const form = html.slice(html.indexOf('<form'), html.indexOf('</form>'))
    expect(form).toContain('data-keep-values')
    expect(html.match(/data-keep-values/g)).toHaveLength(1)
  })

  it('still draws name, email, company, the chooser, the message and the honeypot', () => {
    for (const name of ['name', 'email', 'company', 'message', 'website']) expect(html).toContain(`name="${name}"`)
    expect(html).toContain('data-interest-chooser')
    expect(html).toContain('data-honeypot')
  })

  it('the guard is the shared one: a capture listener that cancels the reset before Radix hears it', () => {
    const keep = readFileSync('components/app/keep-values-on-reset.tsx', 'utf8')
    expect(keep).toContain("addEventListener('reset', keep, { capture: true })")
    expect(keep).toContain('e.preventDefault()')
    expect(keep).toContain('e.stopImmediatePropagation()')
    expect(readFileSync('components/auth/lead-form.tsx', 'utf8')).toContain("import { KeepValuesOnReset } from '@/components/app/keep-values-on-reset'")
  })
})
