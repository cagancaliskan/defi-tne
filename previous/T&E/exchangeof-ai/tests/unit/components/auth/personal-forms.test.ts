/* The sign-up chooser, the personal forms and the video check, rendered to static markup
   (W2-L7; DECISIONS-SPEC J23, J29, J32; DESIGN-DIRECTION §6, X1).

   What the markup must say before anyone presses anything:
     · the chooser: two rows in one card, "A company" chosen, the selected row painted by the house
       selection FILL for a chosen value (`has-[[data-state=checked]]:bg-primary`, Round 4 · D2: the light
       `accent-ui` fill means where you are), never a border or ring;
     · where it starts (landing audit #4, 17 Oct 2026): `initialKind` "personal" opens on "Just me"
       with only a person's fields, "company" is exactly the default, and nothing else changes;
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

/* Where the chooser starts (landing audit #4, 17 Oct 2026): the page hands the form its `?kind=`.
   "Join as yourself" opens on "Just me"; "Join as a company" — and no kind at all — on "A company".
   Only the starting answer moves: the fill, the fields of each answer, the rules on them and the
   one button are the ones above. */
describe('where the chooser starts (initialKind)', () => {
  const render = (initialKind?: 'company' | 'personal') =>
    renderToStaticMarkup(h(SignupForm, { locale: 'en', labels: L as never, countries, done: null, ...(initialKind ? { initialKind } : {}) }))
  /** The radio of one answer, as drawn: the stock RadioGroupItem carries the row's id. */
  const radio = (html: string, kind: 'company' | 'personal') => html.match(new RegExp(`<button[^>]*id="signup-kind-${kind}"[^>]*>`))?.[0] ?? ''
  /** The answers the form posts without JavaScript: the stock radio's hidden inputs that are checked. */
  const posted = (html: string) =>
    (html.match(/<input[^>]*name="kind"[^>]*>/g) ?? []).filter((i) => i.includes('checked=""')).map((i) => i.match(/value="(\w+)"/)?.[1])
  /** Each render draws a fresh idempotency key; it is not part of the form's shape. */
  const shape = (html: string) => html.replace(/name="idempotencyKey" value="[^"]*"/, 'name="idempotencyKey" value=""')
  const fallback = render()
  const personal = render('personal')
  const company = render('company')

  it('with no kind, "A company" is chosen and a company\'s fields are drawn', () => {
    expect(radio(fallback, 'company')).toMatch(/aria-checked="true"/)
    expect(radio(fallback, 'company')).toMatch(/data-state="checked"/)
    expect(radio(fallback, 'personal')).toMatch(/aria-checked="false"/)
    expect(posted(fallback)).toEqual(['company'])
    expect(fallback).toContain('data-kind-fields="company"')
    expect(fallback).not.toContain('data-kind-fields="personal"')
  })

  it('"company" is exactly the default — the same markup, byte for byte', () => {
    expect(shape(company)).toBe(shape(fallback))
  })

  it('"personal" opens on "Just me": that row chosen, only a person\'s fields, nothing answered for them', () => {
    expect(radio(personal, 'personal')).toMatch(/aria-checked="true"/)
    expect(radio(personal, 'personal')).toMatch(/data-state="checked"/)
    expect(radio(personal, 'company')).toMatch(/aria-checked="false"/)
    // Exactly one answer is chosen, in the radios and in what the form posts without JavaScript.
    expect(personal.match(/role="radio"[^>]*aria-checked="true"/g)?.length).toBe(1)
    expect(posted(personal)).toEqual(['personal'])
    // A person's fields: the country they live in and the business-use tick — no company fields.
    expect(personal).toContain('data-kind-fields="personal"')
    expect(personal).not.toContain('data-kind-fields="company"')
    for (const name of ['residence', 'businessUse']) expect(personal).toMatch(new RegExp(`name="${name}"`))
    for (const name of ['organisation', 'country', 'actsForCompany', 'registrationNumber']) expect(personal).not.toMatch(new RegExp(`name="${name}"`))
    // No country preselected, no box pre-ticked, the free-mail line still empty.
    expect(personal).toMatch(/<option value="" selected="">L:countryChoose<\/option>/)
    expect(personal).not.toMatch(/role="checkbox"[^>]*aria-checked="true"/)
    expect(personal).toMatch(/<p aria-live="polite" class="m-0 md:hidden" data-free-mail-note=""><\/p>/)
  })

  it('"personal" changes nothing else: the same fill, the same two-up rows, the same fields and one button', () => {
    expect(personal).toMatch(/has-\[\[data-state=checked\]\]:bg-primary has-\[\[data-state=checked\]\]:text-primary-foreground/)
    expect(personal).not.toMatch(/has-\[\[data-state=checked\]\]:(border|ring|outline|bg-accent-ui)/)
    expect(personal).toMatch(/data-kind-chooser[^]*grid-cols-\[1fr_auto_1fr\]/)
    expect(personal.match(/data-kind-option="(company|personal)"/g)).toEqual(['data-kind-option="company"', 'data-kind-option="personal"'])
    for (const name of ['name', 'email', 'password']) expect(personal).toMatch(new RegExp(`name="${name}"`))
    expect(personal.match(/type="submit"/g)?.length).toBe(1)
    expect(personal).toMatch(/<button[^>]*class="[^"]*max-md:h-11[^"]*" type="submit"/)
    // Everything before the answer's own fields is the default's, apart from which row is chosen
    // (its checked state, the dot drawn in the chosen radio, and the roving tab stop).
    const head = (html: string) =>
      shape(html)
        .split('data-kind-fields=')[0]
        .replace(/<span[^>]*data-slot="radio-group-indicator"[^>]*><span[^>]*><\/span><\/span>/g, '')
        .replace(/aria-checked="(true|false)"|data-state="(checked|unchecked)"|\s?checked=""|\s?tabindex="-?\d"/g, '')
    expect(head(personal)).toBe(head(fallback))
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
