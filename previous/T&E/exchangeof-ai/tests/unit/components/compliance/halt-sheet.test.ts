/* The Halt… sheet (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §3.5, §5.6, §9.1, W5-4, W5-5;
   BUILD-SPEC-W3-7 V12).

     1. it offers exactly the scopes `HALT_PERMISSION` grants the seat — the map `haltAction`
        asserts against — and never "One seller's payouts" to a seat that reads no case (W5-5);
     2. no scope is preselected; with one scope there is no radio, one sentence says what stops;
     3. the target picker is drawn only for a chosen scope that names one;
     4. "Halt now" is never disabled: a missing answer is said at its field.
   Rendered with `createElement` — vitest.config.ts collects `*.test.ts` only. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import type { HaltScope } from '@/domain/enums'
import type { Role } from '@/lib/auth/roles'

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
vi.mock('@/lib/actions/compliance/halts', () => ({ haltAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/queries/compliance/halts', () => ({ haltTargets: async () => [] }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}))

const { haltScopesFor } = await import('@/app/[locale]/(staff)/compliance/_sheets/halt-new')
const { HaltNewForm } = await import('@/components/compliance/halt-new-form')
const { HALT_PERMISSION } = await import('@/lib/actions/compliance/halt-scopes')
const { hasPermission } = await import('@/lib/auth/roles')

const seat = (role: Role) =>
  ({
    sessionId: 's', userId: 'u', name: 'n', email: 'e@example.com', status: 'active', locale: 'en', organizationId: 'o', organizationName: 'T&E',
    role, orgType: 'te_staff', kybTier: 'T0', memberships: [], impersonatedBy: null, ip: null,
  }) as never

const LABELS = {
  refusalLabel: 'Details', refusalRule: 'Rule', refusalAudited: 'Audited', fallback: 'Refused', refused: { fallback: 'Refused' },
  what: 'What stops', why: 'Why', whyHint: 'Say what you saw.', footer: 'Undoing a halt needs a second person.', submit: 'Halt now', cancel: 'Cancel',
  submitting: 'Halting…', confirmTitle: {}, confirm: 'It stops.', chooseScope: 'Choose what stops.', chooseTarget: 'Choose which one.', giveReason: 'Say why.', choose: 'Choose',
}
const scopes = (list: HaltScope[]) => list.map((s) => ({ scope: s, label: `W(${s})` }))
const form = (list: HaltScope[], only: string | null = null) =>
  renderToStaticMarkup(h(HaltNewForm, { scopes: scopes(list), only, targets: { seller: { label: 'Which organisation', options: [{ value: 'x', label: 'X Ltd' }], required: true } }, labels: LABELS, doneHref: '/compliance/halts?done=halted' }))

describe('the scopes a seat is offered', () => {
  it.each([
    ['compliance', ['seller', 'settlement_run']],
    ['head_compliance', ['seller', 'settlement_run', 'index_publication', 'provider_listings', 'instrument_listings', 'secret_reads']],
    ['ops_admin', ['secret_reads']],
    ['officer_ceo', ['settlement_run', 'index_publication', 'provider_listings', 'instrument_listings', 'all']],
    ['officer_cto', ['settlement_run', 'provider_listings', 'instrument_listings', 'secret_reads', 'all']],
    ['officer_fin', ['settlement_run', 'provider_listings', 'instrument_listings', 'all']],
    ['desk', []],
    ['desk_lead', []],
  ] as [Role, HaltScope[]][])('%s', (role, expected) => {
    expect(haltScopesFor(seat(role))).toEqual(expected)
  })

  it('never more than the verbs grant, and one seller only for a case reader (W5-5)', () => {
    for (const role of ['compliance', 'head_compliance', 'ops_admin', 'officer_ceo', 'officer_cto', 'officer_fin'] as Role[]) {
      for (const s of haltScopesFor(seat(role))) expect(hasPermission(role, HALT_PERMISSION[s]), `${role} ${s}`).toBe(true)
      if (!hasPermission(role, 'compliance.case.read')) expect(haltScopesFor(seat(role))).not.toContain('seller')
    }
  })
})

describe('the form', () => {
  it('draws one radio per scope and checks none', () => {
    const html = form(['seller', 'settlement_run'])
    expect(html.match(/role="radio"/g)).toHaveLength(2)
    expect(html).not.toMatch(/aria-checked="true"/)
    expect(html).not.toMatch(/data-state="checked"/)
  })

  it('with one scope draws no radio: the scope is posted, and one sentence says what stops', () => {
    const html = form(['secret_reads'], 'Reading stored credentials stops.')
    expect(html).not.toMatch(/role="radio"/)
    expect(html).toContain('name="scope" value="secret_reads"')
    expect(html).toContain('data-halt-only="secret_reads"')
    expect(html).toContain('Reading stored credentials stops.')
  })

  it('draws no target picker before a scope that names one is chosen', () => {
    expect(form(['seller', 'settlement_run'])).not.toContain('data-halt-target')
  })

  it('a single scope that names a target draws its picker at once', () => {
    expect(form(['seller'])).toContain('data-halt-target="seller"')
  })

  it('Halt now is never disabled: a missing answer is said at its field, never by a lock', () => {
    const html = form(['seller', 'settlement_run'])
    const button = /<button[^>]*data-halt-now[^>]*>/.exec(html)?.[0] ?? ''
    expect(button).not.toBe('')
    // The attribute, not the stock button's `disabled:` style variants in its class.
    expect(button).not.toMatch(/\sdisabled(=""|\s|>)/)
    expect(button).not.toMatch(/aria-disabled="true"/)
    expect(html).toContain('name="trigger"')
  })
})
