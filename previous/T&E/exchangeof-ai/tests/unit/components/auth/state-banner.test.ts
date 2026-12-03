/* <StateBanner> — every auth, onboarding and settings form's answer — after SECURITY-R1 (W1-L3,
   25 Sep 2026). components/auth/form-parts.tsx.

   What it has to do now that the server answers with codes no form names:
     · `step_up_required` — the sentence and ONE link, to /account/confirm with this page as
       `next`; the code stays in the fold (the smoke sweep's `role="alert" … <code>` shape);
     · a hold — the sentence and the account page;
     · `sign_in_to_accept` — an ERROR, not a refusal — the sentence and the way to sign in;
     · a refusal the form DID name keeps the form's own sentence and remedy;
     · a code nobody knows still renders, with the form's fallback, and never throws.

   The messages are the real catalogues (messages/{en,tr}/{auth,onboarding}.json), read the way
   next-intl reads them; the path is `@/i18n/navigation`'s, locale-less. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ locale: 'en', pathname: '/settings/members' }))

type Tree = { [k: string]: string | Tree }
const load = (locale: string, ns: string): Tree => JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, `${ns}.json`), 'utf8')) as Tree
function at(tree: Tree, key: string): string {
  let node: string | Tree | undefined = tree
  for (const part of key.split('.')) node = typeof node === 'object' ? node[part] : undefined
  if (typeof node !== 'string') throw new Error(`missing message ${key}`)
  return node
}

vi.mock('next-intl', () => ({
  useLocale: () => env.locale,
  useTranslations: (ns: string) => (key: string) => at(load(env.locale, ns), key),
}))
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
  usePathname: () => env.pathname,
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}))

const { StateBanner } = await import('@/components/auth/form-parts')

const refusalLabels = { label: 'Details', rule: 'Rule', audited: 'This refusal is recorded.' }
const FRAME_REFUSAL = /role="alert"[^>]*>(?:(?!<\/div>)[\s\S])*?<code>([a-z_]+)<\/code>/
const render = (state: Parameters<typeof StateBanner>[0]['state'], extra: Partial<Parameters<typeof StateBanner>[0]> = {}) =>
  renderToStaticMarkup(h(StateBanner, { state, messages: { fallback: 'The request could not be completed.' }, refusalLabels, ...extra }))
const decode = (s: string) => s.replace(/&amp;/g, '&')

beforeEach(() => {
  env.locale = 'en'
  env.pathname = '/settings/members'
})

describe('<StateBanner> — the step-up', () => {
  it('says "Confirm it\'s you to continue." and links to /account/confirm with this page as next', () => {
    const html = render({ status: 'refused', code: 'step_up_required' as never, ref: 'ae-9' })
    expect(html).toContain('Confirm it&#x27;s you to continue.')
    expect(FRAME_REFUSAL.exec(html)?.[1]).toBe('step_up_required')
    expect(decode(html)).toContain('href="/account/confirm?next=%2Fen%2Fsettings%2Fmembers"')
    // The rule is the catalogue's own now, not a missing one.
    expect(html).toContain('confirmed in the last ten minutes')
  })

  it('in Turkish, comes back to the Turkish page', () => {
    env.locale = 'tr'
    env.pathname = '/onboarding/payout'
    const html = render({ status: 'refused', code: 'step_up_required' as never })
    expect(html).toContain('Devam etmek için kimliğinizi doğrulayın.')
    expect(decode(html)).toContain('href="/account/confirm?next=%2Ftr%2Fonboarding%2Fpayout"')
  })
})

describe('<StateBanner> — the other SECURITY-R1 codes', () => {
  it('a hold names what to do and links to the account page', () => {
    const html = render({ status: 'refused', code: 'mfa_required' as never })
    // D2 / J13 (W2 C0): "Your account needs…" — true for every seat that needs it.
    expect(html).toContain('Your account needs two-step sign-in.')
    expect(html).toContain('href="/account/security"')
    expect(html).toContain('Turn on two-step sign-in')
  })

  it('mfa_reset_elsewhere says who resets it, with no remedy of its own', () => {
    const html = render({ status: 'refused', code: 'mfa_reset_elsewhere' as never })
    expect(html).toContain('Exchange of AI support resets their two-step sign-in')
    expect(html).not.toContain('href=')
  })

  it('an onboarding code reads the onboarding catalogue, and a locked profile points at settings', () => {
    const html = render({ status: 'refused', code: 'profile_locked_use_settings' as never })
    expect(html).toContain('Change these details in Settings')
    // W4 (B1-R): /settings/org is Settings › Company.
    expect(html).toContain('href="/settings?section=company"')
    expect(render({ status: 'refused', code: 'identity_reverification_pending' as never })).toContain('being checked again')
  })

  it('invitation_email_unverified links to /forgot', () => {
    const html = render({ status: 'refused', code: 'invitation_email_unverified' as never })
    expect(html).toContain('href="/forgot"')
  })

  it('sign_in_to_accept is an error with a way on: sign in, and back to the invitation', () => {
    env.pathname = '/invite/3f1c2a4e-9b7d-4c1e-8f2a-0123456789ab.proof_-x'
    const html = render({ status: 'error', code: 'sign_in_to_accept' })
    expect(html).toContain('You already have an account.')
    expect(decode(html)).toContain('href="/login?next=%2Fen%2Finvite%2F3f1c2a4e-9b7d-4c1e-8f2a-0123456789ab.proof_-x"')
    expect(html).toContain('data-remedy="sign_in_to_accept"')
  })

  it('sign_up_limited and invitation_link_required say their sentence, never the generic failure', () => {
    expect(render({ status: 'refused', code: 'sign_up_limited' as never })).toContain('Too many sign-ups from this network.')
    const link = render({ status: 'refused', code: 'invitation_link_required' as never })
    expect(link).toContain('Open this invitation from the email it was sent in')
    expect(link).not.toContain('The request could not be completed.')
  })
})

describe('<StateBanner> — the form still has the last word', () => {
  it('a form\'s own sentence and remedy win over the defaults', () => {
    const html = render(
      { status: 'refused', code: 'step_up_required' as never },
      { messages: { step_up_required: 'Own words.', fallback: 'x' }, remedies: { step_up_required: { label: 'Own way', href: '/own' } } },
    )
    expect(html).toContain('Own words.')
    expect(html).toContain('href="/own"')
    expect(html).not.toContain('/account/confirm')
  })

  it('an unknown refusal renders the fallback with its code in the fold, and no rule', () => {
    const html = render({ status: 'refused', code: 'brand_new_code' as never })
    expect(html).toContain('The request could not be completed.')
    expect(FRAME_REFUSAL.exec(html)?.[1]).toBe('brand_new_code')
    expect(html).not.toContain('Rule:')
  })

  it('an unnamed success is silent; an unknown error says the fallback without a link', () => {
    expect(render({ status: 'ok', code: 'mfa_reset' })).toBe('')
    const err = render({ status: 'error', code: 'action_failed', ref: '42' })
    expect(err).toContain('The request could not be completed.')
    expect(err).not.toContain('href=')
    expect(err).toContain('<code>42</code>')
  })
})
