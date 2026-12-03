/* The two compliance sheets the first strict run of the gate's exhibits flagged (Round 4 · Part 2 ·
   FIX, 12 Oct 2026; e2e/budgets.ts S27d, S27k — the record template: ≤ 8 controls before the first
   fold, exactly one filled act, the fold's act inside the viewport at 390):

     S27d the waitlist applicant — the subject first; Approve the ONE filled act, drawn through the
          sheet's footer (<SheetFooter>, `form=` its form); the particulars (overrides only) in a
          closed fold; "Check domain proof" outline; nothing required that the action treats as
          optional;
     S27k the terms check — Confirm the terms is the one filled act and names its form, so the sheet
          docks it in its footer strip; Return… stays outline.

   Outside a sheet with a footer <SheetFooter> draws in place, which is what a static render sees.
   Rendered with `createElement` — vitest.config.ts collects `*.test.ts` only. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('no database in this suite')
  },
  authSql: () => {
    throw new Error('no database in this suite')
  },
  migratorSql: () => {
    throw new Error('no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({ NotSignedIn: class extends Error {}, NotPermitted: class extends Error {}, getSession: async () => null }))
vi.mock('@/lib/actions/auth/waitlist', () => ({
  approveWaitlistEntryAction: async () => ({ status: 'idle' }),
  declineWaitlistEntryAction: async () => ({ status: 'idle' }),
  verifyDomainAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/actions/compliance/terms-check', () => ({
  confirmTermsAction: async () => ({ status: 'idle' }),
  returnTermsAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({ writeAuditOnce: async () => null }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ replace: () => {}, push: () => {}, refresh: () => {} }),
  usePathname: () => '/compliance',
}))

const { ApproveWaitlistForm, DeclineWaitlistForm, VerifyDomainForm } = await import('@/components/compliance/waitlist-decision')
const { TermsCheckDecision } = await import('@/components/compliance/terms-check-decision')
const { ItemRecord } = await import('@/app/[locale]/(staff)/compliance/_sheets/item')

const LABELS = {
  approve: 'Approve', decline: 'Decline', verifyDomain: 'Check domain proof', submitting: 'Saving…',
  displayName: 'Organisation name', jurisdiction: 'Jurisdiction', taxResidency: 'Tax residency', addressLine1: 'Address', addressCity: 'City',
  addressPostalCode: 'Postal code', addressCountry: 'Country', reason: 'Internal note', refusalLabel: 'Details', refusalRuleLabel: 'Rule',
  audited: 'Audited', fallback: 'Something went wrong', approved: 'Approved.', declined: 'Declined.',
  cancel: 'Cancel', declineConfirmTitle: 'Decline this application', declineConfirmConsequence: 'The applicant is told.',
  domainChecked: 'Checked.', refused: { fallback: 'Refused' },
  registryName: 'Registry name', identityMatched: 'Identity matched', identityNotMatched: 'Identity not matched', overrideNote: 'Why the name differs',
  particulars: 'Account details',
  reasonCode: 'What the applicant is told', reasonCodes: { incomplete: 'Information missing', not_eligible: 'Not eligible', cannot_confirm: 'Could not confirm' },
}

const FILLED = /data-slot="button"[^>]*data-variant="default"|data-variant="default"[^>]*data-slot="button"/g
const filled = (html: string) => (html.match(FILLED) ?? []).length
const tag = (html: string, re: RegExp) => re.exec(html)?.[0] ?? ''

describe('S27d · the waitlist applicant', () => {
  const approve = (registry?: { name: string | null; identityMatched: boolean; differs: boolean }) =>
    renderToStaticMarkup(h(ApproveWaitlistForm, { entryId: 'e', locale: 'en', defaultJurisdiction: 'GB', registry, labels: LABELS, doneHref: '/compliance?sheet=waitlist&id=e' }))

  it('Approve is the one filled act, and it names its form so the sheet can dock it', () => {
    const html = approve()
    expect(filled(html)).toBe(1)
    const formId = /<form[^>]*\sid="([^"]+)"/.exec(html)?.[1]
    expect(formId, 'the approve form carries an id').toBeTruthy()
    const button = tag(html, /<button[^>]*type="submit"[^>]*>/)
    expect(button).toContain(`form="${formId}"`)
    expect(button).toContain('data-variant="default"')
  })

  it('the particulars are overrides in a closed fold, none marked required', () => {
    const html = approve()
    const fold = tag(html, /<details[^>]*data-fold="particulars"[^>]*>/)
    expect(fold).not.toBe('')
    expect(fold).not.toMatch(/\sopen(=""|\s|>)/)
    for (const name of ['displayName', 'jurisdiction', 'taxResidency', 'addressLine1', 'addressCity', 'addressPostalCode', 'addressCountry']) {
      const input = tag(html, new RegExp(`<input[^>]*name="${name}"[^>]*>`))
      expect(input, name).not.toBe('')
      expect(input, name).not.toMatch(/\srequired/)
    }
    // Every field sits inside the fold.
    const inside = html.slice(html.indexOf('data-fold="particulars"'))
    expect(inside).toContain('name="addressLine1"')
    expect(html.indexOf('name="displayName"')).toBeGreaterThan(html.indexOf('data-fold="particulars"'))
  })

  it('opens the fold by itself when the registry name differs: the note is then required', () => {
    const html = approve({ name: 'Cartwright Analytics Ltd', identityMatched: true, differs: true })
    expect(tag(html, /<details[^>]*data-fold="particulars"[^>]*>/)).toMatch(/\sopen(=""|\s|>)/)
    expect(tag(html, /<textarea[^>]*name="overrideNote"[^>]*>/)).toMatch(/\srequired/)
  })

  it('"Check domain proof" is outline, never a second filled act', () => {
    const html = renderToStaticMarkup(h(VerifyDomainForm, { entryId: 'e', locale: 'en', labels: LABELS }))
    expect(filled(html)).toBe(0)
    expect(html).toContain('data-variant="outline"')
    expect(html).toContain('Check domain proof')
  })

  it('Decline asks first: its trigger is outline, no filled button until the reader asks', () => {
    const html = renderToStaticMarkup(h(DeclineWaitlistForm, { entryId: 'e', locale: 'en', labels: LABELS }))
    expect(filled(html)).toBe(0)
    expect(html).toContain('name="reasonCode"')
  })

  it('the record draws its subject first, then the next sentence', () => {
    const html = renderToStaticMarkup(
      h(ItemRecord, {
        'data-template': 'record',
        kind: 'waitlist',
        subject: h('dl', { 'data-subject-facts': '' }, 'Rosalind Beck'),
        'data-sheet-next': 'Check the domain record, then approve or decline.',
        action: h('div', { 'data-act': '' }),
      }),
    )
    const subject = html.indexOf('data-sheet-subject')
    const next = html.indexOf('data-sheet-next')
    expect(subject).toBeGreaterThan(-1)
    expect(next).toBeGreaterThan(subject)
    expect(html).toContain('Check the domain record, then approve or decline.')
  })
})

describe('S27k · the terms check', () => {
  const T = {
    refusalLabel: 'Details', refusalRule: 'Rule', refusalAudited: 'Audited', fallback: 'Refused', refused: { fallback: 'Refused' },
    confirm: 'Confirm the terms', return: 'Return…', returnTitle: 'Return the request', returnConsequence: 'The customer is told why.',
    returnSubmit: 'Return', cancel: 'Cancel', reason: 'Why', reasons: [{ value: 'amount_differs', label: 'The amount differs' }],
    submitting: 'Saving…', confirmed: 'Confirmed.', returned: 'Returned.',
  }

  it('Confirm is the one filled act and names its form, so the sheet docks it in the footer', () => {
    const html = renderToStaticMarkup(h(TermsCheckDecision, { requestId: 'r', labels: T, doneHref: '/compliance?sheet=terms&id=r' }))
    expect(filled(html)).toBe(1)
    const button = tag(html, /<button[^>]*type="submit"[^>]*>/)
    expect(button).toContain('data-variant="default"')
    const formId = /form="([^"]+)"/.exec(button)?.[1]
    expect(formId, 'Confirm names its form').toBeTruthy()
    expect(html).toContain(`id="${formId}"`)
    expect(html).toContain('Return…')
  })
})
