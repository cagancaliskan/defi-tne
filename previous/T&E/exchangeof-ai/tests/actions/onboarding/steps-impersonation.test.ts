/* Every setup sheet that writes, under impersonation (Wave 0 round 4, verdict3-1 #9; ported to
   the Settings sheets at B1-R, 26 Sep 2026 — w4-settings-front.md §9.3).

   THE DEFECT IT HOLDS SHUT. An impersonated session only reads (lib/auth/access.ts), so `can()`
   is false for every write verb — and the onboarding steps used to tell an ops_admin acting as
   the owner "this step is not this seat's to fill in", while /settings/payout drew neither form
   and said nothing at all. Both were false: the seat is exactly the one that fills the step in.
   The reason is the impersonation.

   The steps are Settings sheets now (/onboarding/kyb → Company › verify, /onboarding/providers →
   Connections › provider account, /onboarding/payout and /settings/payout → Payments › payout;
   the acknowledgements are Agreements › read, held by tests/unit/settings/agreement-texts.test.ts,
   and the details form in place is Company's, held statically by tests/perimeter/settings-shape
   S5). For each sheet here:
     1. an impersonated seat that holds the verb meets the REFUSAL — code `impersonation_refused`,
        the sentence `auth.guard.impersonationRefused`, the audit id — where the form would be;
     2. the row is written first, once per session and sheet, naming the verb, the action the
        control would have run, the sheet's own URL and the administrator (`impersonatedBy`);
     3. an impersonated seat that does not hold the verb gets no sheet at all (the section renders
        alone — w4-settings-front.md §2.3): no form, no refusal, and nothing written;
     4. the person's own session is untouched: the form, no refusal, no row.

   Rendered to static markup with the translations, the reads, the clock and the audit writer
   stubbed; <RouteSheet> (a client portal) is stubbed to draw its children in place. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NextIntlClientProvider } from 'next-intl'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const ADMIN = '99999999-9999-4999-8999-999999999999'

const s = vi.hoisted(() => ({
  audits: [] as { key: string; input: Record<string, unknown> }[],
  can: false,
  accounts: [] as Record<string, unknown>[],
  session: {
    sessionId: 'sess-1',
    userId: '11111111-1111-4111-8111-111111111111',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Lakeshore',
    role: 'owner' as string | null,
    orgType: 'customer',
    impersonatedBy: null as string | null,
    ip: '203.0.113.7',
  },
}))

// A bare `ns.key` is what <Refusal> reads as an untranslated key path and drops (components/app/refusal.tsx
// KEY_PATH), so the stub brackets it: still greppable, never mistaken for a missing key.
const t = (ns: string) => Object.assign((key: string) => `[${ns}.${key}]`, { has: () => false, raw: (key: string) => (key === 'relative' || key === 'table' || key === 'providers.kinds' ? {} : `[${ns}.${key}]`) })

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useLinkStatus: () => ({ pending: false }),
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => '/settings',
  redirect: () => {},
}))
vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async (arg: string | { namespace: string }) => t(typeof arg === 'string' ? arg : arg.namespace),
}))
vi.mock('@/components/app/route-sheet', () => ({
  RouteSheet: ({ kind, children }: { kind: string; children?: ReactNode }) => h('div', { 'data-route-sheet': kind }, children),
}))
vi.mock('@/lib/actions/onboarding/profile', () => ({
  saveProfileAction: async () => ({ status: 'idle' }),
  savePersonalProfileAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/actions/onboarding/kyb', () => ({
  submitKybTierAction: async () => ({ status: 'idle' }),
  addUboAction: async () => ({ status: 'idle' }),
  runLivenessAction: async () => ({ status: 'idle' }),
  declareOwnAccountAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/actions/market-buyer/nda', () => ({ acceptNda: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/queries/auth/admission', () => ({ ownPersonalIdentity: async () => null, waitlistAdmissionFor: async () => null }))
vi.mock('@/lib/actions/onboarding/providers', () => ({
  addProviderAccountAction: async () => ({ status: 'idle' }),
  removeProviderAccountAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/actions/onboarding/payout', () => ({ addPayoutAccountAction: async () => ({ status: 'idle' }) }))
vi.mock('@/lib/actions/onboarding/acknowledgements', () => ({ signAcknowledgementAction: async () => ({ status: 'idle' }) }))
vi.mock('@/components/auth/auth-form', () => ({
  AuthForm: ({ children }: { children: (state: unknown) => ReactNode }) => h('form', null, children({ status: 'idle' })),
}))
vi.mock('@/components/settings/verify-level-form', () => ({ VerifyLevelForm: () => h('form', { 'data-verify-level-form': '' }) }))
vi.mock('@/lib/queries/auth/onboarding', () => ({
  kybChecksForApplicant: async () => [],
  providerAccountsOf: async () => [],
  payoutAccountsOf: async () => s.accounts,
  tenantAdmission: async () => ({ accountKind: 'company', admissionBasis: 'domain_proof', personalDetails: false, personalIdentity: false }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAuditOnce: async (key: string, input: Record<string, unknown>) => {
    s.audits.push({ key, input })
    return 'audit-42'
  },
}))
vi.mock('@/lib/clock', () => ({ clock: () => ({ iso: () => '2026-09-24T09:00:00.000Z', today: () => '2026-09-24' }) }))
vi.mock('@/components/register/frame', () => ({
  loadRegister: async (locale: string) => ({ locale, banner: {}, can: () => s.can }),
}))
/* The payout sheet's two forms draw their button in the sheet's footer (Round 4 · Part 1, S22); the
   sheet is what is under test here, so each stands in as the form it is. */
vi.mock('@/components/settings/payout-forms', () => ({
  PayoutAddForm: () => h('form', { 'data-add-form': '' }),
  PayoutRequestForm: () => h('form', { 'data-change-form': '' }),
}))
vi.mock('@/lib/auth/session', () => ({ activeTenantRow: async () => ({ displayName: 'Lakeshore', jurisdiction: 'GB' }) }))
vi.mock('@/lib/queries/register/governance', () => ({ payoutRequests: async () => [] }))

const { PayoutSheet } = await import('@/app/[locale]/(customer)/settings/_sheets/payout')
const { ProviderAccountSheet } = await import('@/app/[locale]/(customer)/settings/_sheets/provider-account')
const { VerifySheet } = await import('@/app/[locale]/(customer)/settings/_sheets/verify')

/* <StateBanner> translates its own default sentences (components/auth/form-parts.tsx), so the
   client half renders inside the provider the root layout gives it. */
const intlMessages = (locale: 'en' | 'tr') => ({
  auth: JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'auth.json'), 'utf8')) as Record<string, unknown>,
  onboarding: JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'onboarding.json'), 'utf8')) as Record<string, unknown>,
})
const intl = (node: ReactNode, locale: 'en' | 'tr' = 'en') => h(NextIntlClientProvider, { locale, messages: intlMessages(locale), children: node })
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ').trim()

const REFUSAL = { label: 'Refused', rule: 'Rule', audited: 'Recorded.' }
const tenantOf = () => ({
  tenantId: s.session.organizationId,
  id: s.session.organizationId,
  displayName: 'Lakeshore',
  jurisdiction: 'GB',
  orgType: 'customer',
  role: s.session.role,
  kybTier: 'T1',
  accountKind: 'company',
  registeredAddress: { line1: '1 High St' },
})
/** The props every sheet takes (components/settings/section-kit.tsx and _sections/types.ts). */
const props = () => ({
  locale: 'en' as const,
  session: s.session,
  tenant: tenantOf(),
  can: () => s.can,
  reads: () => s.can,
  ctx: { session: s.session, tenant: tenantOf(), can: () => s.can, refusalLabels: REFUSAL, tableLabels: {} },
  audience: { personal: false, textsPending: false },
  query: {},
  q: {},
})

const SHEETS = {
  payout: (p: ReturnType<typeof props>) => PayoutSheet(p as never),
  providerAccount: (p: ReturnType<typeof props>) => ProviderAccountSheet(p as never),
  verify: (p: ReturnType<typeof props>) => VerifySheet(p as never),
}
async function render(sheet: keyof typeof SHEETS): Promise<string> {
  const tree = await SHEETS[sheet](props())
  return tree === null ? '' : renderToStaticMarkup(intl(tree as ReactNode))
}

/** The sheet, the verb it asserts, the audit action its control runs, its URL, and a role that
 *  does not hold that verb. */
const STEPS = [
  { sheet: 'verify', permission: 'settings.org.write', action: 'onboarding.kyb.submit', path: '/settings?section=company&sheet=verify', without: 'signing_officer' },
  { sheet: 'providerAccount', permission: 'register.source.connect', action: 'onboarding.provider_account.add', path: '/settings?section=connections&sheet=provider-account', without: 'viewer' },
  { sheet: 'payout', permission: 'settings.payout.write', action: 'onboarding.payout.add', path: '/settings?section=payments&sheet=payout', without: 'viewer' },
] as const

beforeEach(() => {
  s.audits.length = 0
  s.can = false
  s.accounts = []
  s.session.role = 'owner'
  s.session.impersonatedBy = null
})

describe.each(STEPS)('the $sheet sheet', ({ sheet, permission, action, path, without }) => {
  it('an impersonated owner meets the impersonation refusal — code, sentence, audit id — where the form was', async () => {
    s.session.impersonatedBy = ADMIN
    const html = await render(sheet)
    expect(html).toMatch(/role="alert"[\s\S]*<code>impersonation_refused<\/code>/)
    expect(text(html)).toContain('auth.guard.impersonationRefused')
    expect(html).toContain('<code>audit-42</code>')
    expect(html).not.toContain('<form')
  })

  it('writes the row first, once: the verb, the action, the sheet, the administrator', async () => {
    s.session.impersonatedBy = ADMIN
    await render(sheet)
    expect(s.audits).toHaveLength(1)
    expect(s.audits[0].key).toBe(`sess-1|${action}|${path}`)
    expect(s.audits[0].input).toMatchObject({
      tenantId: s.session.organizationId,
      actorUserId: s.session.userId,
      action,
      resource: path,
      meta: { outcome: 'refused', reason: 'impersonation_refused', permission, role: 'owner', impersonatedBy: ADMIN },
    })
  })

  it(`an impersonated ${without}, who does not hold the verb anyway, gets no sheet, and nothing is written`, async () => {
    s.session.impersonatedBy = ADMIN
    s.session.role = without
    expect(await render(sheet)).toBe('')
    expect(s.audits).toEqual([])
  })

  it('the owner in their own session gets the form, and nothing is refused or written', async () => {
    s.can = true
    const html = await render(sheet)
    expect(html).toContain('<form')
    expect(html).not.toContain('impersonation_refused')
    expect(s.audits).toEqual([])
  })
})

describe('the payout sheet with an account on file', () => {
  const ACTIVE = { id: 'a1', active: true, accountHolderName: 'Lakeshore', bankJurisdiction: 'GB', reference: '0001', holdUntil: null, verifiedAt: null, addedAt: '2026-09-01T09:00:00.000Z' }

  it('an impersonated owner: the refusal where the change request was, and its row names the change', async () => {
    s.session.impersonatedBy = ADMIN
    s.accounts = [ACTIVE]
    const html = await render('payout')
    expect(html).toMatch(/<code>impersonation_refused<\/code>/)
    expect(html).not.toContain('data-change-form')
    expect(s.audits[0].input).toMatchObject({ action: 'settings.payout.change_requested', resource: '/settings?section=payments&sheet=payout', meta: { permission: 'settings.payout.write' } })
  })

  it('the owner in their own session: Was, the three consequences, and the change form — never the whole reference', async () => {
    s.can = true
    s.accounts = [ACTIVE]
    const html = await render('payout')
    expect(html).toContain('data-payout-was')
    expect(html).toContain('data-payout-consequences')
    expect(html).toContain('data-change-form')
    expect(html).toContain('…0001')
    expect(s.audits).toEqual([])
  })
})
