/* Account › Security, rendered from props (components/account/security-view.tsx; SECURITY-R1
   SEC-036, SEC-011, SEC-014, SEC-015, SEC-066).

   The client forms are stubbed to marked elements, so what is asserted is the page's own
   decisions: which card is drawn, in what order, which control each offers and to whom.
     1. Every card for an ordinary session; each offers its one action.
     2. A session HELD at two-step enrolment sees the two-step card first, under one sentence;
        one held at the trading prohibition sees that card first.
     3. Under IMPERSONATION nothing is offered — no form of any kind — and one sentence says so;
        the facts stay readable.
     4. Two-step: Off → Turn on; On → New recovery codes, and Turn off only when no seat needs it;
        a required role reads "Required for your account."
     5. Sessions: one line per browser in words, the current one marked and never offered its own
        Sign out, a support session named as such, an unrecognised browser "Unknown device";
        Sign out everywhere else only when there is somewhere else; a failed read says so and
        still offers it; an empty list draws nothing.
     6. Recent activity in words, newest first as given, with This wasn't me; none → no card.
     7. Trading prohibition only for staff and index seats; Sign only when a seat is due.
   Rendered with `createElement` — vitest.config.ts collects `*.test.ts` only. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

const t = (ns: string) =>
  Object.assign((key: string, values?: Record<string, string>) => `${ns}.${key}${values ? JSON.stringify(values) : ''}`, { has: () => true, raw: (key: string) => `${ns}.${key}` })

vi.mock('next-intl/server', () => ({ getTranslations: async (ns: string) => t(ns) }))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}))
const stub = (name: string) => (props: Record<string, unknown>) =>
  h('form', { 'data-stub': name, 'data-id': (props.sessionId ?? props.organizationId ?? '') as string })
vi.mock('@/components/account/forms', () => ({
  RevokeSessionButton: stub('revoke-one'),
  RevokeOthersForm: stub('revoke-others'),
  NotMeForm: stub('not-me'),
  SignProhibitionForm: stub('sign-prohibition'),
  LeaveForm: stub('leave'),
}))
vi.mock('@/components/account/password-form', () => ({ PasswordForm: stub('password') }))
/* The two-step wizard stays mounted whether two-step sign-in is off or on (turning it on
   re-renders the page before the recovery codes are shown): off, it is "Turn on"; on, it draws
   the On controls the page hands it as children. The stub says which, and draws the children. */
vi.mock('@/components/account/two-step', () => ({
  TwoStepSetup: (props: { enabled?: boolean; children?: ReactNode }) =>
    props.enabled ? h('div', { 'data-two-step-on': '' }, props.children) : h('form', { 'data-stub': 'two-step-setup' }),
  NewRecoveryCodes: stub('two-step-new-codes'),
  TurnOffTwoStep: stub('two-step-off'),
}))

const { SecurityView } = await import('@/components/account/security-view')
type Props = Parameters<typeof SecurityView>[0]

const base = (): Props => ({
  locale: 'en',
  email: 'northwind-owner@northwind.example',
  impersonating: false,
  hold: null,
  passwordChangedAt: '2026-09-01T09:00:00.000Z',
  twoStep: { enabled: false, required: true, enforced: false, canTurnOff: false },
  sessions: [
    { id: 's-current', current: true, support: false, device: 'Chrome · macOS', startedAt: '2026-09-24T08:00:00.000Z', lastActiveAt: '2026-09-24T09:00:00.000Z' },
    { id: 's-phone', current: false, support: false, device: null, startedAt: '2026-09-20T08:00:00.000Z', lastActiveAt: '2026-09-21T09:00:00.000Z' },
    { id: 's-support', current: false, support: true, device: 'Firefox · Linux', startedAt: '2026-09-23T08:00:00.000Z', lastActiveAt: '2026-09-23T08:30:00.000Z' },
  ],
  events: [
    { id: '30', kind: 'signed_in', at: '2026-09-24T08:00:00.000Z' },
    { id: '29', kind: 'sign_in_failed', at: '2026-09-23T08:00:00.000Z' },
  ],
  prohibition: [],
  organisations: [{ id: 'org-1', name: 'Northwind' }],
})

async function render(over: Partial<Props> = {}): Promise<string> {
  return renderToStaticMarkup((await SecurityView({ ...base(), ...over })) as never)
}

/** The order the cards' headings appear in. */
const headings = (html: string) => [...html.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1])
const stubs = (html: string) => [...html.matchAll(/data-stub="([^"]+)"/g)].map((m) => m[1])

describe('Account › Security: the cards and their one action each', () => {
  it('draws every card for an ordinary session, in order, each with its control', async () => {
    const html = await render()
    expect(headings(html)).toEqual([
      'account.password.heading',
      'account.twoStep.heading',
      'account.sessions.heading',
      'account.activity.heading',
      'account.organisations.heading',
    ])
    expect(stubs(html)).toEqual(['password', 'two-step-setup', 'revoke-one', 'revoke-one', 'revoke-others', 'not-me', 'leave'])
    expect(html).toContain('account.password.lastChanged')
    expect(html).toMatch(/<time dateTime="2026-09-01T09:00:00.000Z"/)
    expect(html).not.toContain('data-hold')
  })

  it('a session held at enrolment sees two-step first, under one sentence', async () => {
    const html = await render({ hold: 'mfa_enrolment' })
    expect(headings(html)[0]).toBe('account.twoStep.heading')
    expect(html).toMatch(/role="status"[^>]*data-hold="mfa_enrolment"[^>]*>account\.security\.holdMfa</)
    expect(headings(html).filter((x) => x === 'account.twoStep.heading')).toHaveLength(1)
  })

  it('a session held at the trading prohibition sees that card first', async () => {
    const html = await render({
      hold: 'trading_prohibition',
      prohibition: [{ organizationId: 'staff-org', organizationName: 'Exchange of AI', signedAt: null, fresh: false }],
    })
    expect(headings(html)[0]).toBe('account.prohibition.heading')
    expect(html).toContain('account.security.holdProhibition')
    expect(stubs(html)).toContain('sign-prohibition')
  })

  it('under impersonation offers nothing, says so once, and keeps the facts readable', async () => {
    const html = await render({ impersonating: true })
    expect(stubs(html)).toEqual([])
    expect(html.match(/account\.security\.impersonating/g)).toHaveLength(1)
    expect(headings(html)).toContain('account.sessions.heading')
    expect(headings(html)).toContain('account.activity.heading')
    expect(headings(html)).not.toContain('account.organisations.heading')
  })
})

describe('two-step sign-in card', () => {
  it('Off offers Turn on; a required role reads "Required for your account."', async () => {
    const html = await render()
    expect(html).toContain('data-two-step-state="off"')
    expect(html).toContain('account.twoStep.required')
    expect(stubs(html)).toContain('two-step-setup')
  })

  it('On and required: New recovery codes, never Turn off', async () => {
    const html = await render({ twoStep: { enabled: true, required: true, enforced: true, canTurnOff: false } })
    expect(html).toContain('data-two-step-state="on"')
    expect(html, 'the wizard is told it is on, and draws the On controls instead of Turn on').toContain('data-two-step-on')
    expect(stubs(html)).toContain('two-step-new-codes')
    expect(stubs(html)).not.toContain('two-step-off')
    expect(stubs(html)).not.toContain('two-step-setup')
  })

  it('On and optional: Turn off is offered too, and no "required" line', async () => {
    const html = await render({ twoStep: { enabled: true, required: false, enforced: false, canTurnOff: true } })
    expect(stubs(html)).toEqual(expect.arrayContaining(['two-step-new-codes', 'two-step-off']))
    expect(html).not.toContain('account.twoStep.required')
  })
})

describe('where you are signed in', () => {
  it('names each browser in words, marks this one, and names a support session', async () => {
    const html = await render()
    expect(html).toContain('Chrome · macOS')
    expect(html).toContain('account.sessions.thisBrowser')
    expect(html).toContain('account.sessions.unknownDevice')
    expect(html).toMatch(/data-session="support"[\s\S]*?account\.sessions\.support/)
    expect(html).not.toContain('Firefox · Linux')
  })

  it('never offers the current session its own Sign out', async () => {
    const html = await render()
    const ids = [...html.matchAll(/data-stub="revoke-one" data-id="([^"]+)"/g)].map((m) => m[1])
    expect(ids).toEqual(['s-phone', 's-support'])
  })

  it('offers Sign out everywhere else only when there is somewhere else', async () => {
    const one = await render({ sessions: [base().sessions![0]] })
    expect(stubs(one)).not.toContain('revoke-others')
    expect(stubs(one)).not.toContain('revoke-one')
  })

  it('a failed read says so and still offers Sign out everywhere else; an empty list draws nothing', async () => {
    const failed = await render({ sessions: null })
    expect(failed).toContain('account.sessions.unreadable')
    expect(stubs(failed)).toContain('revoke-others')
    const empty = await render({ sessions: [] })
    expect(headings(empty)).not.toContain('account.sessions.heading')
  })
})

describe('recent activity', () => {
  it('prints each event as words with its stamp, and offers This wasn’t me', async () => {
    const html = await render()
    expect(html).toMatch(/data-event="signed_in"[\s\S]*?account\.activity\.kinds\.signed_in/)
    expect(html).toContain('account.activity.kinds.sign_in_failed')
    expect(html.indexOf('kinds.signed_in')).toBeLessThan(html.indexOf('kinds.sign_in_failed'))
    expect(stubs(html)).toContain('not-me')
  })

  it('draws no card when nothing happened, and says so when the read failed', async () => {
    expect(headings(await render({ events: [] }))).not.toContain('account.activity.heading')
    expect(await render({ events: null })).toContain('account.activity.unreadable')
  })
})

describe('trading prohibition (GOV4)', () => {
  it('is drawn only for staff and index seats', async () => {
    expect(headings(await render())).not.toContain('account.prohibition.heading')
  })

  it('offers Sign only when a seat is due', async () => {
    const fresh = await render({ prohibition: [{ organizationId: 'staff-org', organizationName: 'Exchange of AI', signedAt: '2026-06-01T00:00:00.000Z', fresh: true }] })
    expect(headings(fresh)).toContain('account.prohibition.heading')
    expect(fresh).toContain('account.prohibition.signedAt')
    expect(stubs(fresh)).not.toContain('sign-prohibition')
    const due = await render({ prohibition: [{ organizationId: 'staff-org', organizationName: 'Exchange of AI', signedAt: '2025-06-01T00:00:00.000Z', fresh: false }] })
    expect(stubs(due)).toContain('sign-prohibition')
  })

  it('the statement is a legal act — marked, so it is read whole and counted as no prose (A2)', async () => {
    const html = await render({ prohibition: [{ organizationId: 'staff-org', organizationName: 'Exchange of AI', signedAt: null, fresh: false }] })
    expect(html).toMatch(/<div[^>]*data-legal-act="trading_prohibition"[^>]*><p[^>]*>account\.prohibition\.statement<\/p><\/div>/)
  })
})
