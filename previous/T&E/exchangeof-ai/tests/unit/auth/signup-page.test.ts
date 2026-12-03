/* /signup reads `?kind=` (landing audit #4, 17 Oct 2026), rendered with the form and the card
   stubbed so the page's own decision is what is read.

     ?kind=personal   the form starts on "Just me" — the landing's "Join as yourself";
     ?kind=company    the form starts on "A company" — the landing's "Join as a company";
     anything else    no starting answer, so the form's own first one, "A company" — never a 404,
                      never a guess from a near miss ("Personal", an empty value, a repeated key).

   The footer's other-language link keeps the kind, so switching language keeps the answer the
   door promised; without one it is plain /signup, as before. The form's own half (which row is
   chosen for each value) is tests/unit/components/auth/personal-forms.test.ts. */
import { createElement as h, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

const t = (ns: string) =>
  Object.assign((key: string, values?: Record<string, unknown>) => `${ns}.${key}${values ? JSON.stringify(values) : ''}`, { has: () => true, raw: (key: string) => `${ns}.${key}` })

vi.mock('next-intl/server', () => ({ setRequestLocale: () => {}, getTranslations: async (ns: string) => t(ns), getLocale: async () => 'en' }))
vi.mock('@/components/auth/auth-card', () => ({
  AuthCard: ({ here, title, children }: { here: string; title: string; children?: ReactNode }) => h('main', { 'data-here': here, 'data-title': title }, children),
}))
vi.mock('@/components/auth/password-field', () => ({ PasswordFieldProvider: ({ children }: { children?: ReactNode }) => h('div', null, children) }))
vi.mock('@/components/auth/signup-form', () => ({
  SignupForm: (p: { initialKind?: string; locale: string }) => h('form', { 'data-initial-kind': p.initialKind ?? 'none', 'data-locale': p.locale }),
}))
vi.mock('@/components/auth/countries', () => ({ countryOptions: () => [] }))
vi.mock('@/components/auth/facts', () => ({ authFigure: () => '15' }))
vi.mock('@/components/app/inline-link', () => ({ InlineLink: ({ href, children }: { href: string; children?: ReactNode }) => h('a', { href }, children) }))

const { default: SignupPage } = await import('@/app/[locale]/(auth)/signup/page')

async function render(search: Record<string, string | string[]> = {}, locale = 'en'): Promise<{ kind: string; here: string; html: string }> {
  const el = await (SignupPage as (p: never) => Promise<unknown>)({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(search) } as never)
  const html = await renderServer(el as never)
  return {
    kind: html.match(/data-initial-kind="([^"]*)"/)?.[1] ?? '',
    here: (html.match(/data-here="([^"]*)"/)?.[1] ?? '').replace(/&amp;/g, '&'),
    html,
  }
}

describe('/signup — where the chooser starts', () => {
  it('?kind=personal starts on "Just me", and the other-language link keeps it', async () => {
    const r = await render({ kind: 'personal' })
    expect(r.kind).toBe('personal')
    expect(r.here).toBe('/signup?kind=personal')
  })

  it('?kind=company starts on "A company", and the other-language link keeps it', async () => {
    const r = await render({ kind: 'company' })
    expect(r.kind).toBe('company')
    expect(r.here).toBe('/signup?kind=company')
  })

  it('no kind: no starting answer (the form opens on "A company"), and the link is plain /signup', async () => {
    const r = await render()
    expect(r.kind).toBe('none')
    expect(r.here).toBe('/signup')
  })

  it('any other value is no answer — never a guess, never a 404', async () => {
    for (const kind of ['Personal', 'COMPANY', 'person', 'business', '', ' personal']) {
      const r = await render({ kind })
      expect(r.kind, JSON.stringify(kind)).toBe('none')
      expect(r.here, JSON.stringify(kind)).toBe('/signup')
    }
    // A repeated key arrives as a list: neither of its values is chosen for the visitor.
    const repeated = await render({ kind: ['personal', 'company'] })
    expect(repeated.kind).toBe('none')
    expect(repeated.here).toBe('/signup')
  })

  it('the kind changes nothing else on the page: the title, the form and its locale are the same', async () => {
    const plain = await render({}, 'tr')
    const personal = await render({ kind: 'personal' }, 'tr')
    expect(personal.html.match(/data-locale="([^"]*)"/)?.[1]).toBe('tr')
    const shape = (html: string) => html.replace(/data-initial-kind="[^"]*"/, '').replace(/data-here="[^"]*"/, '')
    expect(shape(personal.html)).toBe(shape(plain.html))
    expect(plain.html).toContain('data-title="auth.signup.title"')
  })
})
