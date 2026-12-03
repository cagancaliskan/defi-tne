/* The sign-up chooser, the personal forms and the video check, rendered to static markup
   (W2-L7; DECISIONS-SPEC J23, J29, J32; DESIGN-DIRECTION §6, X1).

   What the markup must say before anyone presses anything:
     · the chooser: two rows in one card, "A company" chosen, the selected row painted by the house
       selection FILL for a chosen value (`has-[[data-state=checked]]:bg-primary`, Round 4 · D2: the light
       `accent-ui` fill means where you are), never a border or ring;
     · no country is preselected, and no box is pre-ticked;
     · the video check: the consent tick directly before the one button, which is not disabled;
     · on a phone (Round 4, D3): the question and the hints are read out only, the fields 40 px;
     · the own-account statement: the X1 shape — the title, the full text, the signing-as line,
       the tick, the button (never disabled). */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next-intl', () => ({ useLocale: () => 'en', useTranslations: () => (k: string) => k }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  usePathname: () => '/signup',
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}))
vi.mock('@/lib/actions/auth/sign-up', () => ({ signUpAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/onboarding/profile', () => ({ savePersonalProfileAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/onboarding/kyb', () => ({
  declareOwnAccountAction: async () => ({ status: 'idle' }),
  submitKybTierAction: async () => ({ status: 'idle' }),
}))

const { SignupForm } = await import('@/components/auth/signup-form')
const { OwnAccountStatementForm, PersonalIdForm } = await import('@/components/auth/personal-forms')
const { VideoCheckForm } = await import('@/components/auth/video-check-form')

const refusal = { label: 'Details', rule: 'Rule', audited: 'Recorded.' }
const countries = [
  { value: 'GB', label: 'United Kingdom' },
  { value: 'TR', label: 'Türkiye' },
]
const L = new Proxy({} as Record<string, string>, { get: (_t, k) => (k === 'refusal' ? refusal : `L:${String(k)}`) })

describe('the sign-up chooser (J23)', () => {
  const html = renderToStaticMarkup(h(SignupForm, { locale: 'en', labels: L as never, countries, done: null }))

  it('two rows in one card, "A company" chosen, selection a fill — never an edge', () => {
    expect(html).toContain('data-kind-chooser')
    const rows = html.match(/data-kind-option="(company|personal)"/g) ?? []
    expect(rows).toEqual(['data-kind-option="company"', 'data-kind-option="personal"'])
    expect(html).toMatch(/has-\[\[data-state=checked\]\]:bg-primary has-\[\[data-state=checked\]\]:text-primary-foreground/)
    expect(html).not.toMatch(/has-\[\[data-state=checked\]\]:bg-accent-ui/)
    expect(html).not.toMatch(/has-\[\[data-state=checked\]\]:(border|ring|outline)/)
    expect(html).toMatch(/role="radio"[^>]*aria-checked="true"[^>]*value="company"|value="company"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-state="checked"[^>]*value="company"/)
  })

  it('no country preselected, and the declaration not pre-ticked', () => {
    expect(html).toMatch(/<option value="" selected="">L:countryChoose<\/option>/)
    expect(html).toContain('data-declaration="actsForCompany"')
    expect(html).not.toMatch(/role="checkbox"[^>]*aria-checked="true"/)
  })

  /* One phone screen (Round 4 · Part 1, D3): CSS only, `max-md:` only — every field, hint and the
     question stay in the markup (read out), they only stop taking height below `md`. */
  it('on a phone: the question and the hints read out only, 40 px fields, a 44 px submit, the chooser two-up', () => {
    expect(html).toMatch(/<legend[^>]*class="[^"]*max-md:sr-only[^"]*"[^>]*>L:kind<\/legend>/)
    for (const hint of ['emailHint', 'organisationHint']) expect(html).toMatch(new RegExp(`class="[^"]*max-md:sr-only[^"]*">L:${hint}<`))
    expect(html).toMatch(new RegExp('class="[^"]*max-md:sr-only[^"]*">L:kindCompanyHint<'))
    // The password's hint rides on its label line instead.
    expect(html).toMatch(/<span id="[^"]*-hint" class="[^"]*">L:passwordHint<\/span>/)
    const inputs = html.match(/<input[^>]*data-slot="input"[^>]*>/g) ?? []
    expect(inputs.length).toBeGreaterThanOrEqual(3)
    for (const i of inputs) expect(i).toContain('max-md:h-10')
    expect(html).toMatch(/<select[^>]*class="[^"]*max-md:h-10/)
    expect(html).toMatch(/<button[^>]*class="[^"]*max-md:h-11[^"]*" type="submit"/)
    expect(html).toMatch(/data-kind-chooser[^]*grid-cols-\[1fr_auto_1fr\]/)
    // The free-mail line is an empty live region until a free-mail address is typed.
    expect(html).toMatch(/<p aria-live="polite" class="m-0 md:hidden" data-free-mail-note=""><\/p>/)
  })
})

describe('the video check (J32)', () => {
  const html = renderToStaticMarkup(
    h(VideoCheckForm, {
      action: async () => ({ status: 'idle' }) as const,
      locale: 'en',
      labels: { consent: 'I agree', consentFirst: 'Tick first', start: 'Start the check', starting: '…', done: { default: 'Done' }, fallback: 'x', refusal },
    }),
  )
  it('the consent tick comes directly before the one button, which is never disabled', () => {
    const tick = html.indexOf('data-act-tick')
    const button = html.indexOf('Start the check')
    expect(tick).toBeGreaterThan(-1)
    expect(button).toBeGreaterThan(tick)
    expect(html).not.toMatch(/role="checkbox"[^>]*aria-checked="true"/)
    expect(html).not.toMatch(/<button[^>]*type="submit"[^>]*disabled/)
    // Unticked, nothing says consent.
    expect(html).not.toContain('name="livenessConsent"')
  })
})

describe('the own-account statement (X1, J29)', () => {
  const labels = { heading: 'Own-account statement', text: 'I act for myself.', signingAs: 'Signing as Deniz Kaya, for yourself.', tick: 'I confirm', tickFirst: 'Tick first', sign: 'Sign the statement', signing: '…', done: 'You signed this statement.', fallback: 'x', refusal }
  it('title, text, signing-as, tick, button — in that order; signed, one line', () => {
    const html = renderToStaticMarkup(h(OwnAccountStatementForm, { locale: 'en', labels, signed: false }))
    const order = ['Own-account statement', 'I act for myself.', 'Signing as Deniz Kaya, for yourself.', 'data-act-tick', 'Sign the statement'].map((s) => html.indexOf(s))
    expect(order.every((i) => i > -1)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(html).toContain('rounded-lg border p-4')
    const signed = renderToStaticMarkup(h(OwnAccountStatementForm, { locale: 'en', labels, signed: true }))
    expect(signed).toContain('You signed this statement.')
    expect(signed).not.toContain('Sign the statement<')
  })
})

describe('the ID form', () => {
  it('asks the document, where it was issued and the PEP question — none answered for her', () => {
    const html = renderToStaticMarkup(
      h(PersonalIdForm, {
        locale: 'en',
        countries,
        idKinds: [{ value: 'national_id', label: 'National ID card' }],
        labels: L as never,
      }),
    )
    for (const name of ['idDocumentKind', 'idDocumentCountry', 'pep']) expect(html).toMatch(new RegExp(`name="${name}"`))
    expect(html.match(/<option value="" selected="">/g)?.length).toBe(3)
  })
})
