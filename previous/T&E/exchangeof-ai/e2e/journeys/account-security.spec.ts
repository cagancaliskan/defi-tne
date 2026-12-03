/* Account › Security, end to end (SECURITY-R1 SEC-011, SEC-003, SEC-036; lane SEC-L8).

   Four journeys, in the order a person meets them, in both locales:

     1. TWO-STEP SIGN-IN, TURNED ON AND USED. An optional seat (the Northwind engineer) turns it
        on from /account/security — password, the QR code's key, the first code, the ten recovery
        codes shown once, "I've saved these" before Finish — then signs in again: password, then
        /mfa, a wrong code refused, the right code in. A recovery code signs in ONCE; the same code
        again is refused. Then it is turned off, with a recovery code as the confirmation.
     2. A REQUIRED SEAT IS HELD AT ENROLMENT when the rule is on (the `mfa` flag; production has it
        always on). The signing officer signs in, is refused at their own landing, finds the
        two-step card first on /account/security under one sentence, turns it on, and gets in.
     3. STEP-UP LASTS TEN MINUTES. The owner confirms at /account/confirm?next=<members>, is sent
        back, and invites someone; with the confirmation aged past ten minutes, the next invitation
        is refused `step_up_required`. The stamp is WALL-clock time (lib/auth/step-up.ts), which
        `pnpm clock` does not move, so it is aged in the database rather than by the demo clock.
     4. PASSWORD RECOVERY WORKS (SEC-003): forgot → the reset token (read from Better Auth's own
        row, which the mail's link carries) → the OLD link shape `/reset?token=` lands on the form
        → a new password → the old session is refused → sign-in with the new password; and a
        broken old link says it has expired.

   Every journey restores what it changed in `finally`: two-step sign-in cleared, the flag off,
   the password hash put back, the invitations removed, the cached storage state of each touched
   seat forgotten — the journeys share one database, and the next file signs these people in with
   the demo password. Writes run as the cluster superuser, like e2e/fixtures/isolation.ts. */
import 'dotenv/config'
import { createHmac } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import postgres from 'postgres'

import { SystemClock } from '../../lib/clock'
import { AUTH_DIR, PASSWORD, baseURL, hasSession, signInAs } from '../fixtures/auth'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'

isolateJourney(test)

// ── helpers ───────────────────────────────────────────────────────────────

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

const a = (locale: Locale, key: string) => msg(locale, 'account', key)

/** A label, exactly — "Password" never matches "Show password". */
function label(text: string): RegExp {
  return new RegExp('^' + text.replace(/[.*+?^$()|[\]\\{}]/g, (c) => `\\${c}`) + '$')
}

/** The application's own alert, never Next's route announcer. */
function appAlert(page: Page) {
  return page.getByRole('alert').and(page.locator(':not(#__next-route-announcer__)'))
}

async function superuser<T>(fn: (sql: ReturnType<typeof postgres>) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('account-security: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    return await fn(sql)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** Turn a person's two-step sign-in off behind the application's back — the journey's own
 *  precondition and clean-up, never a step under test. */
async function clearTwoStep(email: string): Promise<void> {
  await superuser(async (sql) => {
    await sql`delete from auth.two_factor where user_id = (select id from auth."user" where email = ${email})`
    await sql`update auth."user" set two_factor_enabled = false where email = ${email}`
  })
}

async function twoStepOn(email: string): Promise<boolean> {
  return superuser(async (sql) => (await sql<{ on: boolean }[]>`select two_factor_enabled as on from auth."user" where email = ${email}`)[0]?.on === true)
}

async function setMfaFlag(on: boolean): Promise<void> {
  await superuser((sql) => sql`update ops.feature_flag set enabled = ${on} where key = 'mfa'`)
}

/** A cached storage state names a session this journey may have ended or replaced. */
function forgetStorage(email: string): void {
  rmSync(join(AUTH_DIR, `${email}.json`), { force: true })
}

/** RFC 6238 from the key the wizard shows (base32, in groups of four) — what an authenticator
 *  app computes, on the wall clock an app reads. */
function totp(key: string, offset = 0): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const c of key.replace(/[\s=]/g, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0')
  const secret = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => Number.parseInt(b, 2)))
  const counter = Math.floor(new SystemClock().now().getTime() / 30_000) + offset
  const msgBuf = Buffer.alloc(8)
  msgBuf.writeBigUInt64BE(BigInt(counter))
  const mac = createHmac('sha1', secret).update(msgBuf).digest()
  const o = mac[mac.length - 1] & 0xf
  return ((mac.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0')
}

/** Six digits the app would NOT accept now (nor one step either side). */
function wrongCode(key: string): string {
  const near = new Set([totp(key, -1), totp(key), totp(key, 1)])
  for (let i = 0; ; i++) {
    const c = String((314159 + i) % 1_000_000).padStart(6, '0')
    if (!near.has(c)) return c
  }
}

const LOGIN = /\/(en|tr)\/login\/?$/
const MFA = /\/(en|tr)\/mfa\/?$/

/** The password half of a sign-in, through the form. Returns once the page has left /login. */
async function passwordStep(page: Page, locale: Locale, email: string, password = PASSWORD): Promise<void> {
  await page.goto(`/${locale}/login`)
  await page.getByLabel(label(msg(locale, 'auth', 'shared.emailLabel'))).fill(email)
  await page.getByLabel(label(msg(locale, 'auth', 'shared.passwordLabel'))).fill(password)
  await page.getByRole('button', { name: msg(locale, 'auth', 'login.submit'), exact: true }).click()
  try {
    await page.waitForURL((url) => !LOGIN.test(url.pathname), { timeout: 30_000 })
  } catch (cause) {
    const banner = (await appAlert(page).first().textContent({ timeout: 2_000 }).catch(() => null))?.trim()
    throw new Error(`account-security: signing ${email} in never left /${locale}/login` + (banner ? ` — the page says: ${banner}` : ''), { cause })
  }
}

async function signedIn(page: Page): Promise<boolean> {
  return hasSession(page.request)
}

/** Enrol from /account/security and answer the ten recovery codes and the key. */
async function turnOnTwoStep(page: Page, locale: Locale): Promise<{ key: string; codes: string[] }> {
  await page.goto(`/${locale}/account/security`)
  await page.getByTestId('two-step-turn-on').click()
  const start = page.getByTestId('two-step-password')
  await start.getByLabel(label(a(locale, 'twoStep.password'))).fill(PASSWORD)
  await start.getByRole('button', { name: a(locale, 'twoStep.continue') }).click()

  const scan = page.getByTestId('two-step-scan')
  await expect(scan.getByRole('img', { name: a(locale, 'twoStep.qrLabel') })).toBeVisible()
  const key = ((await scan.getByTestId('two-step-key').textContent()) ?? '').replace(/\s+/g, '')
  expect(key, 'the key is shown as text for an app that cannot scan').toMatch(/^[A-Z2-7]{16,}$/)
  await scan.getByLabel(label(a(locale, 'twoStep.code'))).fill(totp(key))
  await scan.getByRole('button', { name: a(locale, 'twoStep.confirm') }).click()

  const step = page.getByTestId('recovery-codes-step')
  await expect(step).toBeVisible()
  const codes = (await step.getByTestId('recovery-codes').locator('code').allTextContents()).map((c) => c.trim())
  expect(codes).toHaveLength(10)
  // Finish before the tick is answered with the sentence, not a disabled button.
  await step.getByRole('button', { name: a(locale, 'twoStep.finish') }).click()
  await expect(step.getByText(a(locale, 'twoStep.savedMissing'))).toBeVisible()
  await step.getByTestId('recovery-codes-saved').check()
  await step.getByRole('button', { name: a(locale, 'twoStep.finish') }).click()
  await expect(page.locator('[data-two-step-state="on"]')).toBeVisible()
  return { key, codes }
}

/** The code half of a sign-in, on /mfa. */
async function codeStep(page: Page, locale: Locale, code: string, recovery = false): Promise<void> {
  await expect(page).toHaveURL(MFA)
  if (recovery) await page.getByTestId('sign-in-code-switch').click()
  const form = page.getByTestId(recovery ? 'sign-in-recovery-form' : 'sign-in-code-form')
  await form.getByLabel(label(a(locale, recovery ? 'signInCode.recovery' : 'signInCode.code'))).fill(code)
  await form.getByRole('button', { name: a(locale, 'signInCode.submit') }).click()
}

// ── 1 · turned on and used ────────────────────────────────────────────────

test.describe('two-step sign-in', () => {
  test.describe.configure({ timeout: 180_000 })

  test('turns on, signs in with a code, and a recovery code works exactly once', async ({ page }, info) => {
    const locale = localeOf(info.project.name)
    // An OPTIONAL seat (engineer): the gate scenario's coverage seat at Northwind (db/seed/demo-set.ts).
    const email = 'coverage-engineer@northwind.example'
    await clearTwoStep(email)
    try {
      await passwordStep(page, locale, email)
      const { key, codes } = await turnOnTwoStep(page, locale)
      expect(await twoStepOn(email)).toBe(true)

      // Password, then the code step: a wrong code is refused and counted, the right one lets in.
      await page.context().clearCookies()
      await passwordStep(page, locale, email)
      await codeStep(page, locale, wrongCode(key))
      await expect(page.locator('[data-refusal-code="mfa_code_invalid"]')).toBeVisible()
      await page.getByTestId('sign-in-code-form').getByLabel(label(a(locale, 'signInCode.code'))).fill(totp(key))
      await page.getByTestId('sign-in-code-form').getByRole('button', { name: a(locale, 'signInCode.submit') }).click()
      await page.waitForURL((url) => !MFA.test(url.pathname), { timeout: 30_000 })
      expect(await signedIn(page)).toBe(true)

      // A recovery code signs in once…
      await page.context().clearCookies()
      await passwordStep(page, locale, email)
      await codeStep(page, locale, codes[0], true)
      await page.waitForURL((url) => !MFA.test(url.pathname), { timeout: 30_000 })
      expect(await signedIn(page)).toBe(true)

      // …and never again.
      await page.context().clearCookies()
      await passwordStep(page, locale, email)
      await codeStep(page, locale, codes[0], true)
      await expect(page.locator('[data-refusal-code="mfa_code_invalid"]')).toBeVisible()
      expect(await signedIn(page)).toBe(false)
      const again = page.getByTestId('sign-in-recovery-form')
      await again.getByLabel(label(a(locale, 'signInCode.recovery'))).fill(codes[1])
      await again.getByRole('button', { name: a(locale, 'signInCode.submit') }).click()
      await page.waitForURL((url) => !MFA.test(url.pathname), { timeout: 30_000 })

      // The recent activity says so, in words.
      await page.goto(`/${locale}/account/security`)
      await expect(page.locator('[data-event="signed_in_recovery"]').first()).toBeVisible()
      await expect(page.locator('[data-event="two_step_on"]').first()).toBeVisible()

      // An optional seat may turn it off: the password and a code (a recovery code will do).
      await page.getByTestId('two-step-turn-off').click()
      await page.getByLabel(label(a(locale, 'twoStep.password'))).fill(PASSWORD)
      await page.getByLabel(label(a(locale, 'twoStep.confirmCode'))).fill(codes[2])
      /* The submit of THIS form, by its exact name: in tr `twoStep.offSubmit` is "Kapat", a
         substring of the Sessions card's "Oturumu kapat" and "Diğer tüm oturumları kapat", so a
         page-wide substring match resolved to five buttons (en's "Turn off" happened to be unique). */
      const offForm = page.locator('form', { has: page.getByLabel(label(a(locale, 'twoStep.confirmCode'))) })
      await offForm.getByRole('button', { name: a(locale, 'twoStep.offSubmit'), exact: true }).click()
      await expect(page.locator('[data-two-step-state="off"]')).toBeVisible()
      expect(await twoStepOn(email)).toBe(false)
    } finally {
      await clearTwoStep(email)
      forgetStorage(email)
    }
  })

  // ── 2 · held at enrolment ───────────────────────────────────────────────

  test('a required seat is held at enrolment while the rule is on, and gets in once it is on', async ({ page }, info) => {
    const locale = localeOf(info.project.name)
    // A REQUIRED seat (trader, lib/auth/roles.ts TWO_STEP_REQUIRED_ROLES): Northwind's Trader since
    // the demo set (Round 3 · Stage 3) — its signer became the Trader.
    const email = 'northwind-trader@northwind.example'
    await clearTwoStep(email)
    await setMfaFlag(true)
    try {
      await passwordStep(page, locale, email)
      const landing = new URL(page.url()).pathname
      await expect(page.locator('[role="alert"][data-refusal-code]').first(), 'every area refuses a held session').toBeVisible()

      await page.goto(`/${locale}/account/security`)
      await expect(page.locator('[data-hold="mfa_enrolment"]')).toBeVisible()
      // The first CARD of the page (components/account/security-view.tsx), not the first h2 in
      // <main>: the shell's header, inside <main>, carries the search dialog's own sr-only title.
      await expect(page.locator('[data-account-security] section h2').first()).toHaveText(a(locale, 'twoStep.heading'))
      await expect(page.locator('[data-two-step-required]')).toBeVisible()

      await turnOnTwoStep(page, locale)
      await expect(page.locator('[data-hold]')).toHaveCount(0)
      await page.goto(landing)
      await expect(page.locator('[role="alert"][data-refusal-code]')).toHaveCount(0)
    } finally {
      await setMfaFlag(false)
      await clearTwoStep(email)
      forgetStorage(email)
    }
  })
})

// ── 3 · step-up ───────────────────────────────────────────────────────────

test('a confirmation lasts ten minutes, then the sensitive act asks again', async ({ page }, info) => {
  const locale = localeOf(info.project.name)
  const email = 'northwind-owner@northwind.example'
  const invitees = [`step-up-fresh-${locale}@northwind.example`, `step-up-aged-${locale}@northwind.example`]
  try {
    await passwordStep(page, locale, email)
    // W4 (B1-R): inviting is Settings › People › Invite (/settings/members answers 308 to People).
    const next = `/${locale}/settings?section=people&sheet=invite`
    await page.goto(`/${locale}/account/confirm?next=${encodeURIComponent(next)}`)
    const form = page.getByTestId('step-up-form')
    await form.getByLabel(label(a(locale, 'confirm.password'))).fill(PASSWORD)
    await form.getByRole('button', { name: a(locale, 'confirm.submit') }).click()
    await page.waitForURL((url) => `${url.pathname}${url.search}` === next, { timeout: 30_000 })

    // This browser's session row, by its own token.
    const cookie = (await page.context().cookies()).find((c) => /better-auth\.session_token$/.test(c.name))
    const token = decodeURIComponent(cookie?.value ?? '').split('.')[0]
    const stamped = await superuser((sql) => sql<{ id: string; step_up_at: Date | null }[]>`select id::text, step_up_at from auth.session where token = ${token}`)
    expect(stamped[0]?.step_up_at, 'the confirmation is stamped on this session').not.toBeNull()

    const invite = async (to: string) => {
      await page.getByLabel(label(msg(locale, 'settings', 'members.inviteEmail'))).fill(to)
      await page.getByRole('button', { name: msg(locale, 'settings', 'members.inviteSend') }).click()
    }
    await invite(invitees[0])
    await expect(page.getByText(msg(locale, 'settings', 'members.inviteSent'))).toBeVisible()

    // Eleven minutes later, by the wall clock the stamp is read with.
    await superuser((sql) => sql`update auth.session set step_up_at = step_up_at - interval '11 minutes' where id = ${stamped[0].id}::uuid`)
    await page.reload()
    await invite(invitees[1])
    await expect(page.locator('[data-refusal-code="step_up_required"]')).toBeVisible()
  } finally {
    await superuser((sql) => sql`delete from auth.invitation where email in ${sql(invitees)}`)
  }
})

// ── 4 · password recovery (SEC-003) ───────────────────────────────────────

test('forgot → the reset link, old shape included → a new password; the old session ends', async ({ page, browser }, info) => {
  const locale = localeOf(info.project.name)
  // One seat per locale: the forgot form is throttled per account (three an hour).
  // The demo set's two optional finance seats (Round 3 · Stage 3): Northwind's FinOps (a coverage
  // seat under SEED_SCENARIO=gate) and Anadolu Enerji's Finance.
  const email = locale === 'tr' ? 'coverage-finops@northwind.example' : 'anadolu-enerji-finance@anadolu-enerji.example'
  const NEW_PASSWORD = `${PASSWORD}-${locale}-renewed`
  const saved = await superuser((sql) => sql<{ user_id: string; password: string }[]>`
    select a.user_id::text, a.password from auth.account a join auth."user" u on u.id = a.user_id
     where u.email = ${email} and a.provider_id = 'credential'`)
  expect(saved).toHaveLength(1)
  const other = await browser.newContext({ baseURL: baseURL() })
  try {
    await signInAs(other, email)
    expect(await hasSession(other.request), 'a session to be ended by the reset').toBe(true)

    await page.goto(`/${locale}/forgot`)
    await page.getByLabel(label(msg(locale, 'auth', 'shared.emailLabel'))).fill(email)
    await page.getByRole('button', { name: msg(locale, 'auth', 'forgot.submit') }).click()
    await expect(page.getByText(msg(locale, 'auth', 'forgot.sent'))).toBeVisible()

    // The mail is queued after the response (SEC-054), so both reads wait for it.
    let token = ''
    await expect
      .poll(async () => {
        const found = await superuser((sql) => sql<{ token: string }[]>`
          select substr(identifier, length('reset-password:') + 1) as token from auth.verification
           where identifier like 'reset-password:%' and value = ${saved[0].user_id}
           order by created_at desc limit 1`)
        token = found[0]?.token ?? ''
        return token.length
      }, { message: 'the reset was issued', timeout: 15_000 })
      .toBeGreaterThan(0)
    await expect
      .poll(
        async () => (await superuser((sql) => sql<{ n: number }[]>`select count(*)::int as n from ops.outbox_message where to_address = ${email} and template = 'password.reset'`))[0]?.n ?? 0,
        { message: 'the reset mail is in the outbox', timeout: 15_000 },
      )
      .toBeGreaterThan(0)

    // A link of the old shape still lands on the form.
    await page.goto(`/${locale}/reset?token=${encodeURIComponent(token)}`)
    await page.waitForURL((url) => url.pathname === `/${locale}/reset/${token}`, { timeout: 30_000 })
    await page.getByLabel(label(msg(locale, 'auth', 'shared.passwordLabel'))).fill(NEW_PASSWORD)
    await page.getByRole('button', { name: msg(locale, 'auth', 'reset.submit') }).click()
    await expect(page.getByText(msg(locale, 'auth', 'reset.done'))).toBeVisible()

    expect(await hasSession(other.request), 'the old session is refused after a reset').toBe(false)
    await passwordStep(page, locale, email, NEW_PASSWORD)
    expect(await signedIn(page)).toBe(true)

    // A broken old link says it has expired, and offers a new one.
    await page.goto(`/${locale}/reset?error=INVALID_TOKEN`)
    await expect(page.getByText(msg(locale, 'auth', 'reset.expired'))).toBeVisible()
    await expect(page.getByRole('link', { name: a(locale, 'reset.requestAnother') })).toBeVisible()
  } finally {
    await other.close()
    await superuser((sql) => sql`update auth.account set password = ${saved[0].password} where user_id = ${saved[0].user_id}::uuid and provider_id = 'credential'`)
    forgetStorage(email)
  }
})
