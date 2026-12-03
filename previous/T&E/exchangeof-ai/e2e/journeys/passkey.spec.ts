/* Passkeys, end to end (Round 4 · Part 2, debt register #3; founder Q4, 11 Oct 2026: "a passkey with
   user verification IS two-step on its own; added only by someone with two-step on, after 'Confirm
   it's you'; password + code stays"). The gate journey L-AUTH specified (P2-W1-CONTRACTS.md, L-AUTH
   "#3 GATE JOURNEY"), in both locales:

     1. A seat turns two-step sign-in on (the wizard, e2e/fixtures/two-step.ts) and signs in again
        with its password and a code — the only way a seat with two-step on gets a session.
     2. "Confirm it's you" (/account/confirm, with a recovery code as the second factor — a TOTP
        code the sign-in just spent may not be accepted twice in one window).
     3. Account › Security › Passkeys: "Name this passkey", then "Add a passkey" (the form
        data-testid=passkey-add). Chromium's VIRTUAL AUTHENTICATOR answers the device's prompt:
        CDP `WebAuthn.enable`, then `WebAuthn.addVirtualAuthenticator` with an internal CTAP2
        authenticator that keeps resident keys and verifies the user — the shape the policy asks
        for (residentKey required, userVerification required; lib/auth/passkey-policy.ts). The card
        says "Passkey added." and lists it by its name.
     4. Signed out, /login draws "Use a passkey" (data-testid=passkey-sign-in, only where
        PublicKeyCredential exists — Chromium: yes) and it signs the seat in with NO /mfa step: the
        passkey is the second factor. ops.audit_event holds the platform `auth.sign_in` row with
        detail.method = 'passkey'.

   The relying party is the app's own host: playwright.config.ts serves on http://localhost:3100 and
   sets BETTER_AUTH_URL to it, so the rpID is `localhost` (an IP-address host would break WebAuthn).

   The seat is Northwind's Viewer — an OPTIONAL two-step seat (lib/auth/roles.ts
   TWO_STEP_OPTIONAL_ROLES) no other journey turns two-step on for. `finally` puts it back: its
   passkeys deleted, two-step cleared, its cached storage state forgotten — the next file signs it
   in with the demo password. */
import { expect, test, type Page } from '@playwright/test'

import { routes } from '../../lib/routes'
import { hasSession } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { stepUp } from '../fixtures/step-up'
import { clearTwoStep, codeStep, forgetStorage, label, LOGIN, MFA, passwordStep, superuser, totp, turnOnTwoStep, userIdOf } from '../fixtures/two-step'

isolateJourney(test)

const SEAT = 'northwind-viewer@northwind.example'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

const a = (locale: Locale, key: string) => msg(locale, 'account', key)

/** Chromium's virtual authenticator on this page's target: user-verifying, resident keys, presence
 *  answered automatically — so `navigator.credentials.create/get` resolve without a prompt. */
async function virtualAuthenticator(page: Page): Promise<{ count: () => Promise<number> }> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  })
  return { count: async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length }
}

async function removePasskeys(email: string): Promise<void> {
  await superuser((sql) => sql`delete from auth.passkey where user_id = (select id from auth."user" where email = ${email})`)
}

test.describe('passkeys', () => {
  test.describe.configure({ timeout: 240_000 })

  test('two-step on → confirm it\'s you → add a passkey → sign in with it, no code step', async ({ page }, info) => {
    const locale = localeOf(info.project.name)
    const name = `Gate laptop ${locale}`
    await clearTwoStep(SEAT)
    await removePasskeys(SEAT)
    const device = await virtualAuthenticator(page)
    const userId = await userIdOf(SEAT)
    try {
      // 1 · two-step on, then a sign-in with the password and a code.
      await passwordStep(page, locale, SEAT)
      const { key, codes } = await turnOnTwoStep(page, locale)
      await page.context().clearCookies()
      await passwordStep(page, locale, SEAT)
      await codeStep(page, locale, totp(key))
      expect(await hasSession(page.request), 'password + code signed the seat in').toBe(true)

      // 2 · "Confirm it's you", back to Account › Security.
      const security = `/${locale}${routes.account.security}`
      await page.goto(security)
      await stepUp(page, undefined, { next: security, code: codes[0] })

      // 3 · Add a passkey: its name, the device answers, the card lists it.
      await page.goto(`${security}#passkeys`)
      const add = page.getByTestId('passkey-add')
      await expect(add, 'the add form: two-step is on and the confirmation is fresh').toBeVisible()
      await add.getByLabel(label(a(locale, 'passkey.nameLabel'))).fill(name)
      await add.getByRole('button', { name: a(locale, 'passkey.add'), exact: true }).click()
      await expect(page.getByText(a(locale, 'passkey.added'), { exact: true })).toBeVisible({ timeout: 30_000 })
      await expect(page.locator('[data-passkeys] [data-passkey]').filter({ hasText: name })).toHaveCount(1)
      expect(await device.count(), 'the device keeps one discoverable credential').toBe(1)
      const rows = await superuser((sql) => sql<{ name: string | null }[]>`select name from auth.passkey where user_id = ${userId}::uuid`)
      expect(rows.map((r) => r.name)).toEqual([name])

      // 4 · Signed out: "Use a passkey" signs in, with no code step.
      await page.context().clearCookies()
      // `ops.audit_event.at` is business time (the demo clock): "after this moment" is asked by id.
      const since = await auditHighWater()
      await page.goto(`/${locale}/login`)
      const button = page.getByTestId('passkey-sign-in')
      await expect(button, 'drawn where PublicKeyCredential exists').toBeVisible()
      await expect(button).toHaveText(msg(locale, 'auth', 'login.passkey'))
      await button.click()
      await page.waitForURL((url) => !LOGIN.test(url.pathname), { timeout: 30_000 })
      expect(MFA.test(new URL(page.url()).pathname), 'a passkey is two-step on its own: no /mfa').toBe(false)
      expect(await hasSession(page.request), 'the passkey signed the seat in').toBe(true)
      const signIns = (await auditRowsAfter('auth.sign_in', since)).filter((r) => r.actor_user_id === userId && r.detail.method === 'passkey')
      expect(signIns.length, 'auth.sign_in rows say passkey (the platform chain and each organisation\'s)').toBeGreaterThanOrEqual(1)
    } finally {
      await removePasskeys(SEAT)
      await clearTwoStep(SEAT)
      forgetStorage(SEAT)
    }
  })
})
