/* The person's Impersonate control — /admin/users until W6-R, the person sheet over Organisations ›
   People since (Wave 0 round 3, verdict2-1 #7).

   TWO DEFECTS, ONE CONTROL.
     1. The page drew Impersonate on every row. Only a person whose every seat is in a customer
        organisation may be impersonated (lib/actions/auth/impersonate.ts), so on a staff,
        provider, regulator or index row — or a person with no seat — the button was a promise
        the product always refused. The page now asks the action's own predicate over the
        person's seats, gathered across every row: `listUsers` returns one row per membership,
        so a customer seat on one row and a staff seat on the next is a staff seat on both —
        which is why each row carries `seatOrgTypes`, every seat of the person read in SQL
        (LP-3, 25 Sep 2026): a search that matched only the customer row still sees the staff
        seat.
     2. A refusal printed the bare code under the button ("impersonation_refused"). It renders
        the auth package's refusal now — code, rule, the translated sentence, audit id — for
        both of the action's refusal codes, in both locales.

   Rendered to static markup (`createElement`, since vitest.config.ts collects `*.test.ts`
   only), the page with its frame, its data and the button stubbed, and the button with its
   form's state set by the test. The sentences are read from messages/**, not retyped. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({
  state: { status: 'idle' } as Record<string, unknown>,
  users: [] as Record<string, unknown>[],
}))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useLinkStatus: () => ({ pending: false }),
  // <StateBanner> works out "this page" for its default remedies (components/auth/form-parts.tsx).
  usePathname: () => '/admin/users',
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  redirect: () => {},
}))
vi.mock('@/lib/actions/auth/impersonate', () => ({
  impersonateUserAction: async () => ({ status: 'idle' }),
  stopImpersonatingAction: async () => ({ status: 'idle' }),
}))
vi.mock('@/lib/actions/admin/users', () => ({
  setUserStatusAction: async () => ({ status: 'idle' }),
  resetTwoStepAction: async () => ({ status: 'idle' }),
  revealEmailAction: async () => ({ status: 'idle' }),
}))
// The form's state is the test's to set: AuthForm renders its children with it.
vi.mock('@/components/auth/auth-form', () => ({
  AuthForm: ({ children }: { children: (state: unknown) => ReactNode }) => h('form', null, children(s.state)),
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/unit: no database')
  },
  authSql: () => {
    throw new Error('tests/unit: no database')
  },
  migratorSql: () => {
    throw new Error('tests/unit: no database')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))

const { ImpersonateButton: Bare } = await import('@/components/admin/impersonate-button')
/* <StateBanner> translates its own defaults since SECURITY-R1 (the auth and onboarding
   sentences), so the button renders inside the provider the page gives it, with exactly the
   namespaces the browser receives for it (i18n/client-messages.ts). */
function ImpersonateButton(props: Parameters<typeof Bare>[0]) {
  return h(NextIntlClientProvider, {
    locale: props.locale,
    messages: { auth: messages(props.locale, 'auth'), onboarding: messages(props.locale, 'onboarding') },
    children: h(Bare, props),
  })
}

type Msgs = Record<string, Record<string, string>>
function messages(locale: 'en' | 'tr', area: string): Msgs {
  return JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${area}.json`), 'utf8')) as Msgs
}

/** Tags out, entities back, whitespace collapsed. */
const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()

describe('ImpersonateButton: a refusal is the sentence, the code and the audit id', () => {
  for (const locale of ['en', 'tr'] as const) {
    const guard = messages(locale, 'auth').guard
    const common = messages(locale, 'common')
    const users = messages(locale, 'admin').users
    const props = {
      userId: '33333333-3333-4333-8333-333333333333',
      locale,
      label: 'Impersonate',
      pendingLabel: '…',
      messages: {
        impersonation_refused: guard.impersonationTargetRefused,
        barrier_crossing: guard.impersonationBarrier,
        fallback: messages(locale, 'admin').shared.genericError,
      },
      refusalLabels: { label: common.refusal.label, rule: common.refusal.rule, audited: common.refusal.audited },
      // SEC-014: the reason field and the real submit sit behind <ConfirmSubmit>'s trigger.
      confirm: {
        title: users.impersonateTitle,
        consequence: users.impersonateConsequence,
        reason: users.impersonateReason,
        reasonHint: users.impersonateReasonHint,
        cancel: messages(locale, 'admin').shared.cancel,
      },
    }

    for (const [code, sentence] of [
      ['impersonation_refused', guard.impersonationTargetRefused],
      ['barrier_crossing', guard.impersonationBarrier],
    ] as const) {
      it(`${locale}: ${code}`, () => {
        s.state = { status: 'refused', code, ref: 'audit-77', detail: 'the target holds a seat elsewhere' }
        const html = renderToStaticMarkup(h(ImpersonateButton, props))
        expect(sentence, 'the sentence exists in this locale').toBeTruthy()
        expect(text(html)).toContain(sentence)
        expect(html).toMatch(new RegExp(`role="alert"[\\s\\S]*<code>${code}</code>`))
        expect(html).toContain('<code>audit-77</code>')
        // Not the raw detail, and not the code as the whole message.
        expect(text(html)).not.toContain('the target holds a seat elsewhere')
      })
    }
  }

  it('draws nothing but the button until the action answers', () => {
    s.state = { status: 'idle' }
    const html = renderToStaticMarkup(
      h(ImpersonateButton, {
        userId: 'u',
        locale: 'en',
        label: 'Impersonate',
        pendingLabel: '…',
        messages: { impersonation_refused: 'a', barrier_crossing: 'b', fallback: 'c' },
        refusalLabels: { label: 'x', rule: 'y', audited: 'z' },
        confirm: { title: 't', consequence: 'k', reason: 'r', reasonHint: 'h', cancel: 'n' },
      }),
    )
    expect(html).not.toContain('role="alert"')
    expect(text(html)).toBe('Impersonate')
  })

  it('never prints the bare code as its own paragraph again', () => {
    const src = readFileSync(join(process.cwd(), 'components/admin/impersonate-button.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(src).not.toMatch(/\{state\.code\}/)
  })
})

/* ── the page ─────────────────────────────────────────────────────────────────────────── */

vi.mock('next-intl/server', () => ({
  setRequestLocale: () => {},
  getTranslations: async (ns: string) => Object.assign((key: string) => `${ns}.${key}`, { has: () => false, raw: () => ({}) }),
}))
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => ({ sessionId: 's', userId: 'ops', role: 'ops_admin', organizationId: 'staff', impersonatedBy: null }),
  requireSession: async () => {
    throw new Error('not used')
  },
  NotSignedIn: class extends Error {},
  NotPermitted: class extends Error {},
}))
// No search: the page shows `listUsers` (here, every fixture row).
vi.mock('@/lib/queries/admin/users', () => ({
  listUsers: async () => s.users,
  findPeople: async () => null,
  peopleQuery: () => null,
  PEOPLE_QUERY_MAX: 100,
}))
vi.mock('@/components/admin/admin-frame', () => ({ AdminFrame: ({ children }: { children?: ReactNode }) => h('main', null, children) }))
// The page gates before `listUsers` (SEC-016); the gate itself is tests/perimeter/area-gates.test.ts's.
vi.mock('@/components/auth/customer-gate', () => ({ areaGate: async () => null }))
vi.mock('@/components/charts/stacked-bars', () => ({ StackedBars: () => null }))
vi.mock('@/components/charts/crosshair', () => ({ ChartLegend: () => null }))

function row(userId: string, name: string, orgType: string | null, organizationName: string | null) {
  return {
    userId,
    name,
    emailMasked: `${name.slice(0, 1).toLowerCase()}•••@example.test`,
    status: 'active',
    orgType,
    seatOrgTypes: [] as string[],
    role: orgType ? 'owner' : null,
    organizationName,
    prohibitionRequired: orgType === 'te_staff' || orgType === 'benchmark_admin',
    prohibitionOk: orgType === 'te_staff' || orgType === 'benchmark_admin' ? true : null,
    prohibitionSignedAt: null,
  }
}

/* W6-R (26 Sep 2026): /admin/users retired into Organisations › People (`RETIRED`), and a person's
   acts moved into the person sheet (`admin/_sheets/person.tsx`, W6-L3), under its More fold. The
   rule is unchanged — "View as this person…" is drawn only for a person whose every seat is a
   customer seat — and the sheet asks the action's own predicate over `seatOrgTypes`, every seat
   of the person read in SQL. This holds the predicate over the fixture people the old page
   rendered, and the sheet's wiring to it. */
describe('the person sheet draws "View as" only for a person whose every seat is a customer seat', () => {
  beforeEach(() => {
    s.users = [
      row('ruth', 'Ruth Adeyemi', 'customer', 'Lakeshore'),
      row('cara', 'Cara Two Orgs', 'customer', 'Northwind'),
      row('cara', 'Cara Two Orgs', 'customer', 'Lakeshore'),
      row('cem', 'Cem Bilgin', 'te_staff', 'Exchange of AI'),
      row('pat', 'Pat Both', 'customer', 'Northwind'),
      row('pat', 'Pat Both', 'te_staff', 'Exchange of AI'),
      row('ivy', 'Ivy Index', 'benchmark_admin', 'Index Administrator'),
      row('prov', 'Pia Provider', 'provider', 'Provider Co'),
      row('reg', 'Rex Regulator', 'regulator_readonly', 'Regulator'),
      row('nora', 'Nora No Seat', null, null),
    ]
    for (const r of s.users) r.seatOrgTypes = s.users.filter((o) => o.userId === r.userId && o.orgType !== null).map((o) => o.orgType as string)
  })

  it('the action\'s predicate over every seat: customer-only people yes, anyone with another seat no', async () => {
    const { impersonationTargetRefusal } = await import('@/lib/actions/auth/guard')
    const viewAs = (name: string) => s.users.filter((r) => r.name === name).map((r) => impersonationTargetRefusal(r.seatOrgTypes as string[]) === null)
    expect(viewAs('Ruth Adeyemi')).toEqual([true])
    expect(viewAs('Cara Two Orgs'), 'two customer seats: a customer').toEqual([true, true])
    expect(viewAs('Pat Both'), 'a customer seat beside a staff seat: refused on BOTH rows').toEqual([false, false])
    for (const name of ['Cem Bilgin', 'Ivy Index', 'Pia Provider', 'Rex Regulator', 'Nora No Seat']) expect(viewAs(name), name).toEqual([false])
  })

  it('the sheet draws the control behind that predicate, and nowhere else', () => {
    const src = readFileSync(join(process.cwd(), 'app/[locale]/(staff)/admin/_sheets/person.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(src).toMatch(/viewAs: impersonationTargetRefusal\(row\.seatOrgTypes\) === null/)
    expect(src).toMatch(/\{acts\.viewAs \? \(\s*<ImpersonateButton/)
    expect(src.match(/<ImpersonateButton/g)).toHaveLength(1)
  })
})
