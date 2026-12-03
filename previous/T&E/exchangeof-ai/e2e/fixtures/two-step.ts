/* Two-step sign-in for the journeys that need a seat with it on (Round 4 · Part 2, W2b, lane
   L-GATE): e2e/journeys/passkey.spec.ts (a passkey is added only with two-step on, founder Q4) and
   e2e/journeys/recovery.spec.ts (recovery from a lost phone is offered only on the code step).

   The same steps e2e/journeys/account-security.spec.ts takes, the way a person takes them — the
   password half through the form, the wizard on /account/security (password, the key shown as text,
   the first code, the ten recovery codes, "I've saved these"), the code half on /mfa — lifted here
   so the two new journeys do not each carry a copy. account-security.spec.ts keeps its own (it is
   the journey OF these steps, and reads its asserts inline).

   A seat with two-step on cannot be minted by e2e/fixtures/auth.ts (a password alone gives no
   session), so every journey that turns it on clears it in its own `finally` with
   `clearTwoStep` + `forgetStorage`, behind the application's back — a precondition and a clean-up,
   never a step under test. Writes run as the cluster superuser, like e2e/fixtures/isolation.ts. */
import 'dotenv/config'
import { createHmac } from 'node:crypto'
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page } from '@playwright/test'
import postgres from 'postgres'

import { SystemClock } from '../../lib/clock'
import { AUTH_DIR, PASSWORD } from './auth'
import { msg, type Locale } from './messages'

export const LOGIN = /\/(en|tr)\/login\/?$/
export const MFA = /\/(en|tr)\/mfa\/?$/

const a = (locale: Locale, key: string) => msg(locale, 'account', key)

/** A label, exactly — "Password" never matches "Show password". */
export function label(text: string): RegExp {
  return new RegExp('^' + text.replace(/[.*+?^$()|[\]\\{}]/g, (c) => `\\${c}`) + '$')
}

/** The application's own alert, never Next's route announcer. */
export function appAlert(page: Page) {
  return page.getByRole('alert').and(page.locator(':not(#__next-route-announcer__)'))
}

export async function superuser<T>(fn: (sql: ReturnType<typeof postgres>) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('e2e/fixtures/two-step: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    return await fn(sql)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** The person's id by address. */
export async function userIdOf(email: string): Promise<string> {
  const found = await superuser((sql) => sql<{ id: string }[]>`select id::text from auth."user" where email = ${email}`)
  if (!found[0]) throw new Error(`e2e/fixtures/two-step: no seeded person ${email}`)
  return found[0].id
}

/** Turn a person's two-step sign-in off behind the application's back. */
export async function clearTwoStep(email: string): Promise<void> {
  await superuser(async (sql) => {
    await sql`delete from auth.two_factor where user_id = (select id from auth."user" where email = ${email})`
    await sql`update auth."user" set two_factor_enabled = false where email = ${email}`
  })
}

/** A cached storage state names a session this journey may have ended or replaced. */
export function forgetStorage(email: string): void {
  rmSync(join(AUTH_DIR, `${email}.json`), { force: true })
}

/** RFC 6238 from the key the wizard shows (base32, in groups of four) — what an authenticator app
 *  computes, on the wall clock an app reads. */
export function totp(key: string, offset = 0): string {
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

/** The password half of a sign-in, through the form. Returns once the page has left /login. */
export async function passwordStep(page: Page, locale: Locale, email: string, password = PASSWORD): Promise<void> {
  await page.goto(`/${locale}/login`)
  await page.getByLabel(label(msg(locale, 'auth', 'shared.emailLabel'))).fill(email)
  await page.getByLabel(label(msg(locale, 'auth', 'shared.passwordLabel'))).fill(password)
  await page.getByRole('button', { name: msg(locale, 'auth', 'login.submit'), exact: true }).click()
  try {
    await page.waitForURL((url) => !LOGIN.test(url.pathname), { timeout: 30_000 })
  } catch (cause) {
    const banner = (await appAlert(page).first().textContent({ timeout: 2_000 }).catch(() => null))?.trim()
    throw new Error(`e2e/fixtures/two-step: signing ${email} in never left /${locale}/login` + (banner ? ` — the page says: ${banner}` : ''), { cause })
  }
}

/** Enrol from /account/security (the seat is signed in) and answer the key and the ten recovery codes. */
export async function turnOnTwoStep(page: Page, locale: Locale): Promise<{ key: string; codes: string[] }> {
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
  await step.getByTestId('recovery-codes-saved').check()
  await step.getByRole('button', { name: a(locale, 'twoStep.finish') }).click()
  await expect(page.locator('[data-two-step-state="on"]')).toBeVisible()
  return { key, codes }
}

/** The code half of a sign-in, on /mfa: a code from the app, or (`recovery`) a recovery code. */
export async function codeStep(page: Page, locale: Locale, code: string, recovery = false): Promise<void> {
  await expect(page).toHaveURL(MFA)
  if (recovery) await page.getByTestId('sign-in-code-switch').click()
  const form = page.getByTestId(recovery ? 'sign-in-recovery-form' : 'sign-in-code-form')
  await form.getByLabel(label(a(locale, recovery ? 'signInCode.recovery' : 'signInCode.code'))).fill(code)
  await form.getByRole('button', { name: a(locale, 'signInCode.submit') }).click()
  await page.waitForURL((url) => !MFA.test(url.pathname), { timeout: 30_000 })
}

/** What the budget gate counts as a control (e2e/fixtures/measure.ts §Control), visible, inside
 *  `scope` — for a state of a page no seat of the registry can open (a live sign-in challenge). */
export async function visibleControls(page: Page, scope = 'main'): Promise<number> {
  return page.locator(scope).evaluate((root) => {
    const CONTROL =
      'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="tab"], [role="combobox"], [role="radio"], [role="checkbox"], [role="switch"], [role="menuitem"]'
    const shown = (el: Element) => {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      return r.width >= 2 && r.height >= 2 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[hidden], [aria-hidden="true"], .sr-only, .visually-hidden')
    }
    const all = Array.from(root.querySelectorAll(CONTROL)).filter(shown)
    return all.filter((el) => !all.some((other) => other !== el && other.contains(el))).length
  })
}
