/* "Confirm it's you" for the journeys (SECURITY-R1 SEC-011, 25 Sep 2026).

   A sensitive act — every four-eyes approve/apply, a payout change, invite / role change /
   remove, impersonation, suspend and restore, the index restore — now calls `requireStepUp`
   (lib/auth/step-up.ts): the session must have confirmed the password (and the two-step code,
   when it is on) in the last ten minutes of WALL-clock time, or the act is refused
   `step_up_required` and the form links to `/account/confirm?next=<this page>`.

   `stepUp(page)` is exactly that detour, taken the way a person takes it: it opens
   `routes.account.confirm` with `next` = the page the browser is on (path + query, locale
   prefix included — what `safeNextPath` accepts), types the password into the one form there
   (`data-testid="step-up-form"`, components/account/confirm-form.tsx), presses Confirm, and
   comes back to `next`. The journey then presses the sensitive button as it always did.

   The confirmation belongs to the SESSION (`auth.session.step_up_at`), so it is taken after
   the journey signs the acting seat in (`signInAs` mints a new session) and before the act.
   It lasts ten minutes by the wall clock, which `pnpm clock advance` and /admin/clock do not
   move — a step-up before a clock advance still holds after it if the run is quick; take it
   right before the act rather than counting on that.

   When the app does not send the person back by itself — a `next` it refuses (a query with a
   character outside `safeNextPath`'s set) makes the page confirm and stay, saying so — the
   fixture goes to `next` itself, so the journey always resumes where it was. A refusal on the
   confirm page (a wrong password: `step_up_failed`; five of them: `step_up_locked`) fails
   loudly with its code. */
import { expect, type Page } from '@playwright/test'

import { routes, withQuery } from '../../lib/routes'
import { PASSWORD } from './auth'
import { exactly, msg, type Locale } from './messages'

const LOCALE_PREFIX = /^\/(en|tr)(?=\/|$)/

export type StepUpOptions = {
  /** Where to come back to, locale-prefixed (`/en/compliance/payouts`). Default: the page the
   *  browser is on now. Required when the page has not been navigated anywhere yet. */
  next?: string
  /** The code from the authenticator app, or a recovery code — only for a seat with two-step
   *  sign-in on (the confirm page then draws the code field). */
  code?: string
}

/** Confirm it's you at `/account/confirm`, then return to `next` (default: the current page). */
export async function stepUp(page: Page, password: string = PASSWORD, opts: StepUpOptions = {}): Promise<void> {
  const here = page.url().startsWith('http') ? new URL(page.url()) : null
  const next = opts.next ?? (here ? `${here.pathname}${here.search}` : null)
  const locale = next ? (LOCALE_PREFIX.exec(next)?.[1] as Locale | undefined) : undefined
  if (!next || !locale) {
    throw new Error(`e2e/fixtures/step-up: no locale-prefixed page to come back to (the browser is on ${page.url()}) — open the page first or pass { next: '/en/…' }`)
  }
  const nextPath = next.split('?')[0].replace(/\/$/, '') || '/'

  await page.goto(`/${locale}${withQuery(routes.account.confirm, { next })}`)
  const form = page.getByTestId('step-up-form')
  await expect(form, 'the confirm page draws its form for a signed-in, non-impersonated seat').toBeVisible()
  await form.locator('input[name="password"]').fill(password)
  if (opts.code !== undefined) await form.locator('input[name="code"]').fill(opts.code)
  await form.getByRole('button', { name: exactly(msg(locale, 'account', 'confirm.submit')) }).click()

  /* Three ways it can end: sent back to `next` (the usual), confirmed and staying (a `next` the
     app would not carry), or refused. Whichever shows first decides. */
  const back = (u: URL) => (u.pathname.replace(/\/$/, '') || '/') === nextPath
  const stayed = form.getByText(exactly(msg(locale, 'account', 'confirm.done')))
  const refused = form.locator('[data-refusal-code]')
  await expect
    .poll(
      async () => {
        if (back(new URL(page.url()))) return 'back'
        if (await refused.count()) return 'refused'
        if (await stayed.count()) return 'stayed'
        return 'pending'
      },
      { timeout: 30_000, message: `e2e/fixtures/step-up: confirming at /${locale}${routes.account.confirm} never finished` },
    )
    .not.toBe('pending')

  if (back(new URL(page.url()))) {
    await page.waitForLoadState('load')
    return
  }
  if (await refused.count()) {
    const code = await refused.first().getAttribute('data-refusal-code')
    throw new Error(`e2e/fixtures/step-up: the confirmation was refused (${code}) — a wrong password is step_up_failed, five in fifteen minutes step_up_locked`)
  }
  // Confirmed, and the app kept the person on the page: go back by hand.
  await page.goto(next)
}
