/* Recovery from a lost phone, end to end (Round 4 · Part 2, debt register #47; founder Q-F7: a video
   check and a 72-hour hold), in both locales:

     1. A seat with two-step on (turned on here, e2e/fixtures/two-step.ts) passes the password step and
        meets the code step. Its seats are all customer ones, so the step offers "Lost your phone?"
        (`[data-recovery-link]`).
     2. /mfa?recovery=1 — the consent tick to the video check, "Start recovery" and "Back to the code":
        three controls in the card, inside the T6 budget of five (e2e/budgets.ts A1r measures this
        state signed out, where no challenge exists; only a live challenge draws the form, so it is
        counted here). Pressing Start without the tick is refused with its own code; with it, the
        mocked video check passes and the page says recovery started.
     3. The database holds one OPEN core.two_step_recovery row, due 72 hours on, and the outbox the
        "recovery started" mail — whose cancel link (`/mfa?cancel=…`) is MASKED on write (#79,
        adapters/mock/mailer.ts): the outbox never holds the token, so no journey can read it back.
     4. The cancel link cancels. The journey cannot read the mailed token, so it gives the open
        recovery a token of its own — the row's `cancel_token_sha256`, rewritten behind the
        application's back with the triggers off for that one statement (0112 makes the column
        immutable, rightly) — then opens /mfa?cancel=<token> signed out: one sentence, one button
        (A1c's state), and the button cancels it. The row is `cancelled`, the "cancelled" mail is
        queued, two-step sign-in is still on: the next sign-in asks for the code again.

   The seat is Northwind's Engineer (the gate's coverage seat) — an OPTIONAL two-step seat, whose
   two-step account-security.spec.ts also turns on and clears; the files run one after the other.
   Each locale starts one recovery and cancels it: two in thirty days, under the limit of three
   (0112). `finally` clears two-step, deletes the seat's recovery rows and forgets the cached session:
   a failed run leaves no OPEN row to refuse the next locale ('recovery_already_open'), and cancelled
   rows (counted by started_at, three in thirty days) do not pile up toward 'recovery_limited' across
   runs without an e2e reset. The rows are cleared before the test as well, so a run that was killed
   mid-way does not leave the next one refused. */
import { createHash, randomBytes } from 'node:crypto'
import { expect, test } from '@playwright/test'

import { routes, withQuery } from '../../lib/routes'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { clearTwoStep, forgetStorage, label, MFA, passwordStep, superuser, turnOnTwoStep, userIdOf, visibleControls } from '../fixtures/two-step'

isolateJourney(test)

const SEAT = 'coverage-engineer@northwind.example'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

const a = (locale: Locale, key: string) => msg(locale, 'account', key)

/** Every recovery the seat has started. A superuser delete with the triggers off: the application
 *  never deletes a recovery (0112), a journey that must be safe to run twice does. */
async function clearRecoveries(userId: string): Promise<void> {
  await superuser((sql) =>
    sql.begin(async (tx) => {
      await tx.unsafe('SET LOCAL session_replication_role = replica')
      await tx`delete from core.two_step_recovery where user_id = ${userId}::uuid`
    }),
  )
}

test.describe('recovery from a lost phone', () => {
  test.describe.configure({ timeout: 240_000 })

  test('Lost your phone? → consent → start → the cancel link cancels; two-step stays on', async ({ page }, info) => {
    const locale = localeOf(info.project.name)
    await clearTwoStep(SEAT)
    const userId = await userIdOf(SEAT)
    await clearRecoveries(userId)
    try {
      // 1 · two-step on; the password step lands on the code step, which offers the way out.
      await passwordStep(page, locale, SEAT)
      await turnOnTwoStep(page, locale)
      await page.context().clearCookies()
      await passwordStep(page, locale, SEAT)
      await expect(page).toHaveURL(MFA)
      const link = page.locator('[data-recovery-link]')
      // InlineLink draws a trailing arrow after the words (components/app/inline-link), so the
      // assertion reads the words, not the whole text.
      await expect(link).toContainText(a(locale, 'recovery.link'))
      await link.click()
      await page.waitForURL((url) => url.searchParams.get('recovery') === '1', { timeout: 30_000 })

      // 2 · the recovery state: the tick, Start, Back to the code — inside the card's five.
      await expect(page.getByRole('heading', { name: a(locale, 'recovery.title'), level: 1 })).toBeVisible()
      const consent = page.getByTestId('recovery-consent')
      await expect(consent).toBeVisible()
      await expect(page.getByRole('link', { name: a(locale, 'recovery.back') })).toBeVisible()
      expect(await visibleControls(page), 'the recovery form: consent, Start recovery, Back to the code').toBeLessThanOrEqual(5)

      const start = page.getByRole('button', { name: a(locale, 'recovery.start'), exact: true })
      await start.click()
      await expect(page.locator('[data-refusal-code="liveness_consent_missing"]'), 'no video check without the tick').toBeVisible()
      await consent.check()
      await start.click()
      await expect(page.locator('[data-recovery-started]')).toHaveText(a(locale, 'recovery.started'), { timeout: 30_000 })

      // 3 · one open recovery, and its mail — the cancel link's shape, never its token.
      const open = await superuser((sql) => sql<{ id: string; hours: number }[]>`
        select id::text, round(extract(epoch from completes_at - started_at) / 3600)::int as hours
          from core.two_step_recovery where user_id = ${userId}::uuid and state = 'open'`)
      expect(open, 'one open recovery').toHaveLength(1)
      expect(open[0]!.hours, 'held for 72 hours').toBe(72)
      const started = await superuser((sql) => sql<{ body: string }[]>`
        select body from ops.outbox_message
         where to_address = ${SEAT} and template = 'two_step.recovery_started' order by queued_at desc, id desc limit 1`)
      expect(started, 'the "recovery started" mail is queued').toHaveLength(1)
      expect(started[0]!.body, 'it carries the cancel link').toContain('/mfa?cancel=')

      // 4 · the cancel link, with a token the journey holds (header, step 4).
      const token = randomBytes(32).toString('base64url')
      const sha = createHash('sha256').update(token).digest('hex')
      await superuser((sql) =>
        sql.begin(async (tx) => {
          await tx.unsafe('SET LOCAL session_replication_role = replica')
          await tx`update core.two_step_recovery set cancel_token_sha256 = ${sha} where id = ${open[0]!.id}::uuid`
        }),
      )
      await page.context().clearCookies()
      await page.goto(`/${locale}${withQuery(routes.auth.mfa, { cancel: token })}`)
      await expect(page.getByRole('heading', { name: a(locale, 'recovery.cancelTitle'), level: 1 })).toBeVisible()
      expect(await visibleControls(page), 'one sentence, one button').toBeLessThanOrEqual(5)
      await page.getByRole('button', { name: a(locale, 'recovery.cancelSubmit'), exact: true }).click()
      await expect(page.locator('[data-recovery-cancelled]')).toHaveText(a(locale, 'recovery.cancelled'), { timeout: 30_000 })

      const after = await superuser((sql) => sql<{ state: string }[]>`select state from core.two_step_recovery where id = ${open[0]!.id}::uuid`)
      expect(after[0]?.state).toBe('cancelled')
      await expect
        .poll(
          async () => (await superuser((sql) => sql<{ n: number }[]>`select count(*)::int as n from ops.outbox_message where to_address = ${SEAT} and template = 'two_step.recovery_cancelled'`))[0]?.n ?? 0,
          { message: 'the "recovery cancelled" mail is queued', timeout: 15_000 },
        )
        .toBeGreaterThan(0)

      // The link is spent: pressing it again says it no longer works, and two-step is still on.
      await page.goto(`/${locale}${withQuery(routes.auth.mfa, { cancel: token })}`)
      await page.getByRole('button', { name: a(locale, 'recovery.cancelSubmit'), exact: true }).click()
      await expect(page.locator('[data-refusal-code="recovery_link_invalid"]')).toBeVisible()
      await passwordStep(page, locale, SEAT)
      await expect(page, 'two-step sign-in stays on').toHaveURL(MFA)
      await expect(page.getByTestId('sign-in-code-form').getByLabel(label(a(locale, 'signInCode.code')))).toBeVisible()
    } finally {
      await clearTwoStep(SEAT)
      await clearRecoveries(userId)
      forgetStorage(SEAT)
    }
  })
})
