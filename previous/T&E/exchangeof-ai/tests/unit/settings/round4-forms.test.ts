/* Round 4 · Part 1, lane F (settings and account): the markup the strict budget rows read.

   · S13e — the verified company's edit form folds its three optional fields (address line 2, the
     corporate domain, the primary timezone) into one closed "More details" fold, keeps every field
     name the action reads, opens the fold when a folded field was refused, and docks Save on a phone
     (fixed above the bottom bar from below `md`, in the flow from `md`);
   · S22 — the payout sheet's forms draw no submit of their own: the one filled button is a
     `<SheetFooter>` child that names its form with `form=` (with no footer strip around it, as here,
     it falls back to its place in the form);
   · the settings row reads like a fact row: a `.label` key in a 12rem column, a 14 foreground value,
     a caption for the detail. */
import { createElement as h, Fragment, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next-intl', () => ({ useLocale: () => 'en', useTranslations: () => (k: string) => k }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  usePathname: () => '/settings',
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}))
vi.mock('@/lib/actions/auth/organization', () => ({ updateOrganizationAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/onboarding/payout', () => ({ addPayoutAccountAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/register/payout', () => ({ requestPayoutChangeAction: async () => ({ status: 'idle' }) }))

const { CompanyIdentityForm } = await import('@/components/settings/company-form')
const { PayoutAddForm, PayoutRequestForm } = await import('@/components/settings/payout-forms')
const { SettingsRow } = await import('@/components/settings/settings-row')

const refusal = { label: 'Details', rule: 'Rule', audited: 'Recorded.' }
const countries = [
  { value: 'US', label: 'United States' },
  { value: 'TR', label: 'Türkiye' },
]
const timezones = [{ value: 'UTC', label: 'UTC' }]
const L = new Proxy({} as Record<string, string>, { get: (_t, k) => (k === 'refusal' ? refusal : `L:${String(k)}`) })

describe('S13e — the company identity form', () => {
  const html = renderToStaticMarkup(
    h(CompanyIdentityForm, {
      locale: 'en',
      labels: L as never,
      countries,
      timezones,
      defaults: { displayName: 'Northwind', registrationNumber: '1', jurisdiction: 'US', taxResidency: 'US', line1: '1 Way', line2: '', city: 'NY', postalCode: '10001', country: 'US', domain: '', timezone: 'UTC' },
    }),
  )

  it('posts every field the action reads', () => {
    for (const name of ['displayName', 'registrationNumber', 'jurisdiction', 'taxResidency', 'addressLine1', 'addressLine2', 'addressCity', 'addressPostalCode', 'addressCountry', 'corporateDomain', 'primaryTimezone']) {
      expect(html, name).toContain(`name="${name}"`)
    }
  })

  it('folds the three optional fields into one closed fold, and nothing else', () => {
    const fold = html.match(/<details[^>]*data-fold="more-details"[^>]*>[\s\S]*?<\/details>/)?.[0] ?? ''
    expect(fold).not.toBe('')
    expect(fold).not.toMatch(/<details[^>]*\sopen/)
    for (const name of ['addressLine2', 'corporateDomain', 'primaryTimezone']) expect(fold).toContain(`name="${name}"`)
    for (const name of ['displayName', 'registrationNumber', 'addressLine1', 'addressCity']) expect(fold).not.toContain(`name="${name}"`)
    expect(fold).toContain('L:more')
  })

  it('docks Save on a phone: fixed above the bottom bar, 44 px, full width; in the flow from md', () => {
    const dock = html.match(/<div class="([^"]*max-md:fixed[^"]*)"[^>]*><button[^>]*type="submit"/)
    expect(dock?.[1]).toContain('max-md:bottom-[calc(var(--bottom-bar-h,3.5rem)')
    const cls = (dock?.[1] ?? '').replace(/&amp;/g, '&').replace(/&gt;/g, '>')
    expect(cls).toContain('max-md:[&>button]:h-11')
    expect(cls).toContain('max-md:[&>button]:w-full')
    expect(html).toContain('max-md:pb-16')
    expect(html.match(/type="submit"/g)).toHaveLength(1)
  })
})

describe('S22 — the payout forms leave their button to the sheet footer', () => {
  const add = renderToStaticMarkup(
    h(PayoutAddForm, { locale: 'en', labels: L as never, countries, defaultHolder: 'Northwind', defaultJurisdiction: 'US' }),
  )
  const change = renderToStaticMarkup(
    h(PayoutRequestForm, {
      locale: 'en',
      countries,
      accounts: [{ value: 'a1', label: 'Northwind · …0001' }],
      defaults: { holder: 'Northwind', jurisdiction: 'US' },
      labels: L as never,
    }),
  )

  for (const [name, html] of [['add', add], ['change', change]] as const) {
    it(`${name}: one submit, filled, naming the form it belongs to`, () => {
      const form = html.match(/<form[^>]*\sid="([^"]+)"/)
      expect(form?.[1]).toBeTruthy()
      const buttons = html.match(/<button[^>]*type="submit"[^>]*>/g) ?? []
      expect(buttons).toHaveLength(1)
      expect(buttons[0]).toContain(`form="${form![1]}"`)
      expect(buttons[0]).toContain('data-variant="default"')
    })
  }

  it('the change form names the account it replaces, as a hidden field when there is one', () => {
    expect(change).toMatch(/<input type="hidden" name="accountId" value="a1"\/>/)
    expect(change).toContain('data-change-form')
  })

  it('both are one column', () => {
    expect(add).toContain('max-w-[28rem]')
    expect(change).toContain('max-w-[28rem]')
  })
})

describe('the settings row reads like a fact row', () => {
  const html = renderToStaticMarkup(h(Fragment, null, h(SettingsRow, { name: 'legal-name', label: 'Legal name', value: 'Northwind', detail: 'Registration 1' })))

  it('the key is the label role in a 12rem column; the value is the body size in the foreground ink; the detail a caption', () => {
    expect(html).toMatch(/<div class="label [^"]*md:w-48[^"]*">Legal name<\/div>/)
    expect(html).toMatch(/class="[^"]*text-body text-foreground[^"]*"/)
    expect(html).toMatch(/class="[^"]*text-caption text-muted-foreground[^"]*">Registration 1</)
  })
})
