/* /mfa's two new states (Round 4 · Part 2, debt register #47; founder Q-F7) and the Passkeys card
   (debt register #3; founder Q4), rendered with the reads and the client forms stubbed.

     /mfa                 the code step offers "Lost your phone?" only while a challenge is live and
                          only where recovery is available (every seat customer or provider);
     /mfa?recovery=1      the consent tick and "Start recovery" for the challenge's account — or,
                          with a recovery open, the date two-step sign-in turns off; no challenge,
                          the expired sentence;
     /mfa?cancel=<token>  one sentence and one button, the token handed to the form and never read
                          by the page;
     Passkeys card        the list (named or by where it lives), Add only with two-step on and
                          under the limit, nothing offered under impersonation, an unreadable list
                          said as such. */
import { createElement as h, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

const s = vi.hoisted(() => ({
  challenge: { pending: true, trustOffered: true },
  challengeUser: '11111111-1111-4111-8111-111111111111' as string | null,
  open: null as null | { id: string; completesAt: string },
  reads: [] as string[],
}))

const t = (ns: string) =>
  Object.assign((key: string, values?: Record<string, string>) => `${ns}.${key}${values ? JSON.stringify(values) : ''}`, { has: () => true, raw: (key: string) => `${ns}.${key}` })

vi.mock('next-intl/server', () => ({ setRequestLocale: () => {}, getTranslations: async (ns: string) => t(ns), getLocale: async () => 'en' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ cookie: 'better-auth.two_factor=2fa-abcdefgh12345678.sig' }),
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
  usePathname: () => '/mfa',
}))
vi.mock('@/lib/auth/mfa', () => ({
  signInChallenge: async () => s.challenge,
  challengeUserId: async () => s.challengeUser,
}))
vi.mock('@/lib/jobs/two-step-recovery', () => ({
  openRecoveryOf: async (id: string) => (s.reads.push(`open:${id}`), s.open),
}))
vi.mock('@/components/auth/auth-card', () => ({
  AuthCard: ({ title, children }: { title: string; children?: ReactNode }) => h('main', { 'data-title': title }, children),
}))
vi.mock('@/components/account/sign-in-code', () => ({ SignInCodeForm: () => h('form', { 'data-sign-in-code': '' }) }))
vi.mock('@/components/account/labels', () => ({
  commonLabels: async () => ({ working: 'w', cancel: 'c', fallback: 'f', refusal: { label: 'l', rule: 'r', audited: 'a' }, refusals: {}, show: 's', hide: 'h' }),
}))
vi.mock('@/components/auth/recovery-forms', () => ({
  StartRecoveryForm: (p: { labels: { consent: string } }) => h('form', { 'data-start-recovery': '', 'data-consent': p.labels.consent }),
  CancelRecoveryForm: (p: { token: string }) => h('form', { 'data-cancel-recovery': '', 'data-token': p.token }),
}))
vi.mock('@/components/auth/passkey-forms', () => ({
  AddPasskeyForm: (p: { confirmHref: string }) => h('form', { 'data-add-passkey': '', 'data-confirm': p.confirmHref }),
  RemovePasskeyButton: (p: { passkeyId: string }) => h('form', { 'data-remove-passkey': p.passkeyId }),
}))

const { default: MfaPage } = await import('@/app/[locale]/(auth)/mfa/page')
const { PasskeysCard } = await import('@/components/auth/passkeys')

async function render(search: Record<string, string> = {}): Promise<string> {
  const el = await (MfaPage as (p: never) => Promise<unknown>)({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve(search) } as never)
  return renderServer(el as never)
}

beforeEach(() => {
  s.challenge = { pending: true, trustOffered: true }
  s.challengeUser = '11111111-1111-4111-8111-111111111111'
  s.open = null
  s.reads = []
})

describe('/mfa — the code step', () => {
  it('offers "Lost your phone?" while a challenge is live, where recovery is available', async () => {
    const html = await render()
    expect(html).toContain('data-sign-in-code')
    expect(html).toMatch(/href="\/mfa\?recovery=1"[^>]*data-recovery-link/)
    expect(s.reads).toEqual([])
  })

  it('not for a staff, index or regulator seat, and not with no challenge', async () => {
    s.challenge = { pending: true, trustOffered: false }
    expect(await render()).not.toContain('data-recovery-link')
    s.challenge = { pending: false, trustOffered: false }
    expect(await render()).not.toContain('data-recovery-link')
  })
})

describe('/mfa?recovery=1', () => {
  it('the consent tick and "Start recovery" for the challenge\'s account', async () => {
    const html = await render({ recovery: '1' })
    expect(html).toContain('data-title="account.recovery.title"')
    expect(html).toContain('data-start-recovery')
    expect(html).toContain('data-consent="account.recovery.consent"')
    expect(html).toContain('account.recovery.whyWait')
    expect(html).toContain('href="/mfa"')
    expect(s.reads).toEqual(['open:11111111-1111-4111-8111-111111111111'])
  })

  it('a recovery already under way says when two-step sign-in turns off, and offers no second start', async () => {
    s.open = { id: 'r-1', completesAt: '2026-09-17T09:00:00.000Z' }
    const html = await render({ recovery: '1' })
    expect(html).toContain('data-recovery-pending')
    expect(html).toContain('account.recovery.pending{&quot;date&quot;:&quot;17 Sep 2026&quot;}')
    expect(html).not.toContain('data-start-recovery')
  })

  it('no challenge: the expired sentence, and nothing is read', async () => {
    s.challenge = { pending: false, trustOffered: false }
    const html = await render({ recovery: '1' })
    expect(html).toContain('account.signInCode.expired')
    expect(html).not.toContain('data-start-recovery')
    expect(s.reads).toEqual([])
  })
})

describe('/mfa?cancel=<token>', () => {
  it('one sentence and one button; the token goes to the form, the page reads nothing', async () => {
    const html = await render({ cancel: 'tok_abcdefghijklmnopqrstuvwxyz0123456789' })
    expect(html).toContain('data-title="account.recovery.cancelTitle"')
    expect(html).toContain('account.recovery.cancelBody')
    expect(html).toContain('data-token="tok_abcdefghijklmnopqrstuvwxyz0123456789"')
    expect(html).not.toContain('data-sign-in-code')
    expect(s.reads).toEqual([])
  })
})

describe('the Passkeys card', () => {
  const ROW = { id: 'pk-1', name: 'Work laptop', deviceType: 'multiDevice', createdAt: '2026-09-14T09:00:00.000Z', lastUsedAt: null }

  it('lists each passkey with its device word, added and last used, and offers Add with two-step on', async () => {
    const html = await renderServer((await PasskeysCard({ locale: 'en', passkeys: [ROW, { ...ROW, id: 'pk-2', name: null, deviceType: 'singleDevice' }], twoStepOn: true, acting: true })) as never)
    expect(html).toContain('Work laptop')
    expect(html).toContain('account.passkey.deviceSynced')
    expect(html).toContain('account.passkey.deviceSingle')
    expect(html).toContain('account.passkey.neverUsed')
    expect(html).toContain('data-remove-passkey="pk-1"')
    expect(html).toContain('data-add-passkey')
    expect(html).toContain('data-confirm="/account/confirm?next=%2Fen%2Faccount%2Fsecurity"')
  })

  it('with two-step off: says so and offers no Add; at the limit: no Add', async () => {
    const off = await renderServer((await PasskeysCard({ locale: 'en', passkeys: [], twoStepOn: false, acting: true })) as never)
    expect(off).toContain('account.passkey.none')
    expect(off).toContain('account.passkey.needsTwoStep')
    expect(off).not.toContain('data-add-passkey')
    const full = await renderServer((await PasskeysCard({ locale: 'en', passkeys: Array.from({ length: 10 }, (_, i) => ({ ...ROW, id: `pk-${i}` })), twoStepOn: true, acting: true })) as never)
    expect(full).not.toContain('data-add-passkey')
  })

  it('under impersonation it reads and offers nothing; an unreadable list is said as such', async () => {
    const support = await renderServer((await PasskeysCard({ locale: 'en', passkeys: [ROW], twoStepOn: true, acting: false })) as never)
    expect(support).toContain('Work laptop')
    expect(support).not.toContain('data-remove-passkey')
    expect(support).not.toContain('data-add-passkey')
    const unread = await renderServer((await PasskeysCard({ locale: 'en', passkeys: null, twoStepOn: true, acting: true })) as never)
    expect(unread).toContain('data-passkeys="unreadable"')
    expect(unread).not.toContain('account.passkey.none')
    expect(unread).not.toContain('data-add-passkey')
  })
})
