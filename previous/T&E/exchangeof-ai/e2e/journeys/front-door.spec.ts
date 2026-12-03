/* The front door and the sign-in cards, signed out, in both locales (W4-L3, 26 Sep 2026;
   w4-settings-front.md §6, §9.1; DESIGN-DIRECTION T6).

     /          since Round 3 · Stage 10 (10 Oct 2026) the landing page, seven sections long —
                its own journey, e2e/journeys/landing.spec.ts, holds what the page draws (the
                sections, the hero's one filled button, the published band, no sideways scroll at
                390); the one-screen tests that were here are gone with the one-screen page. What
                stays here is the front door's own job, its doors: the header's ONE door is
                "Sign in" (ghost) and opens the sign-in card; "Request access" — the hero's filled
                button and the closing section's outline repeat — opens the sign-up card.
     /login     one 400 px card at 12vh, no aside, the other door ("Request access") in the header
                as a ghost button, "Forgotten your password?" on the password's label row and the
                word "Show" on its toggle; the legal line in the page's footer.
     /waitlist  signed out → /login?next=/<locale>/waitlist.
     /mfa       no challenge → the expired sentence, and nothing about single sign-on.

   THE DOOR FOR A PERSON NOT READY FOR AN ACCOUNT (Round 3 · Stage 6, plan Part 5a; the gate's
   rewrite, 10 Oct 2026). Signed out, in both locales:
     /          one muted line in the closing section, under its outline "Request access" —
                "Not ready for an account? Join the waitlist" (`p[data-join-waitlist]`) — opens
                /contact?about=waitlist; the footer's "Contact" opens /contact;
     /contact   ?about=waitlist "Join the waitlist" → a `core.lead` row (kind waitlist) and ONE
                `lead.received` receipt in the outbox, with no link in it; a question needs its
                message (refused at the field, nothing written) and then goes through;
                ?about=provider "For AI providers", its one sentence, "Enrol as an AI provider"
                already chosen → a lead with interest `provider`;
                the honeypot (`website`, drawn off screen): the same "Thanks" sentence, an audit
                row saying `honeypot`, and no row and no mail.
   Every send comes from a network of its own (`x-forwarded-for`, as auth.spec.ts's sign-ups do):
   `public.lead` allows ten messages an hour per /24 on a business clock the run pins, so a shared
   localhost bucket would be spent by the second locale (lib/actions/public/leads.ts).

   Every value is read from the messages files, never retyped. */
import { expect, test, type Page } from '@playwright/test'

import { routes } from '../../lib/routes'
import { auditHighWater, auditRowsAfter, readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { exactly, msg, type Locale } from '../fixtures/messages'

isolateJourney(test)

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

/** A stock `default` Button — the filled one. Ghost and outline buttons carry no `bg-primary`. */
function filledButtons(page: Page) {
  return page.locator('[data-slot="button"][class*="bg-primary"]')
}

test.describe('the front door\'s doors', () => {
  test('/: the header\'s one door is "Sign in", a ghost button, and it opens the sign-in card', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}`)
    await expect(page.locator('main[data-landing]')).toBeVisible()

    const doors = page.locator('header [data-signed-out-doors]')
    await expect(doors.getByRole('link'), 'Sign in only: the hero owns "Request access"').toHaveCount(1)
    const signIn = doors.getByRole('link', { name: msg(locale, 'nav', 'items.login') })
    await expect(signIn).toHaveAttribute('data-variant', 'ghost')
    await signIn.click()
    await page.waitForURL((u) => u.pathname === `/${locale}${routes.auth.login}`)
    await expect(page.locator('[data-auth-card]')).toBeVisible()
  })

  test('/: "Request access" opens the sign-up card — the hero\'s filled button and the closing\'s outline repeat', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    for (const cta of [
      'section[data-landing-section="hero"] a[data-landing-cta="request-access"]',
      'section[data-landing-section="closing"] a[data-landing-cta="request-access-outline"]',
    ]) {
      await page.goto(`/${locale}`)
      const door = page.locator(`main[data-landing] ${cta}`)
      await expect(door).toHaveText(msg(locale, 'landing', 'requestAccess'))
      await door.click()
      await page.waitForURL((u) => u.pathname === `/${locale}${routes.auth.signup}`)
      await expect(page.locator('[data-auth-card]'), cta).toBeVisible()
    }
  })
})

test.describe('the sign-in card', () => {
  test.use({ viewport: { width: 1440, height: 810 } })

  test('/login: one 400 px card at 12vh, no aside, "Request access" is the header door (ghost)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/login`)

    const card = page.locator('[data-auth-card]')
    const box = await card.boundingBox()
    expect(box, 'the card is drawn').not.toBeNull()
    expect(Math.round(box!.width)).toBe(400)
    // 12vh of 810 below the 56 px header, give or take a pixel of rounding.
    expect(Math.abs(box!.y - (56 + 0.12 * 810))).toBeLessThanOrEqual(2)
    await expect(page.locator('aside')).toHaveCount(0)

    const door = page.locator('header [data-signed-out-doors]').getByRole('link', { name: msg(locale, 'nav', 'items.requestAccess') })
    await expect(door).toBeVisible()
    await expect(door).not.toHaveClass(/bg-primary/)
    // The card's one filled button is its submit.
    await expect(filledButtons(page)).toHaveCount(1)
    await expect(page.getByRole('contentinfo').getByText(msg(locale, 'auth', 'shared.legalLine'), { exact: true })).toBeVisible()
  })

  test('/login: "Forgotten your password?" sits on the password label row; the toggle is the word "Show"', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/login`)
    const forgot = page.locator('[data-forgot-link]')
    await expect(forgot).toHaveText(msg(locale, 'auth', 'login.forgot'))
    const password = page.getByLabel(new RegExp(`^${msg(locale, 'auth', 'shared.passwordLabel')}$`))
    const [f, p] = [await forgot.boundingBox(), await password.boundingBox()]
    expect(f!.y + f!.height, 'the link sits above the input, on its label row').toBeLessThanOrEqual(p!.y)
    expect(f!.x + f!.width, 'right-aligned with the input').toBeGreaterThan(p!.x + p!.width - 4)

    const toggle = page.locator('[data-password-toggle]')
    await expect(toggle).toHaveText(msg(locale, 'auth', 'shared.passwordShowWord'))
    await expect(toggle).toHaveAccessibleName(msg(locale, 'auth', 'shared.passwordShow'))
    await toggle.click()
    await expect(toggle).toHaveText(msg(locale, 'auth', 'shared.passwordHideWord'))
    await expect(password).toHaveAttribute('type', 'text')
  })

  for (const path of ['signup', 'forgot'] as const) {
    test(`/${path}: the card, "Sign in" as the header door, the legal line in the footer`, async ({ page }, testInfo) => {
      const locale = localeOf(testInfo.project.name)
      await page.goto(`/${locale}/${path}`)
      await expect(page.locator('[data-auth-card]')).toBeVisible()
      await expect(page.locator('aside')).toHaveCount(0)
      await expect(page.locator('header [data-signed-out-doors]').getByRole('link', { name: msg(locale, 'nav', 'items.login') })).toBeVisible()
      await expect(page.getByRole('contentinfo').getByText(msg(locale, 'auth', 'shared.legalLine'), { exact: true })).toBeVisible()
    })
  }

  test('the footer opens the same page in the other language', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const other: Locale = locale === 'en' ? 'tr' : 'en'
    await page.goto(`/${locale}/forgot`)
    await page.locator(`[data-locale-link="${other}"]`).click()
    await page.waitForURL(new RegExp(`/${other}/forgot$`))
  })
})

test.describe('the other cards', () => {
  test('/waitlist signed out goes to sign in, and comes back', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/waitlist`)
    await page.waitForURL((url) => url.pathname === `/${locale}/login`)
    expect(new URL(page.url()).searchParams.get('next')).toBe(`/${locale}/waitlist`)
  })

  test('/mfa with no challenge: the expired sentence, and nothing about single sign-on', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/mfa`)
    await expect(page.getByText(msg(locale, 'account', 'signInCode.expired'), { exact: true })).toBeVisible()
    // Literal on purpose: `auth.mfa.ssoBody` is pruned at the batch-1 close (A4 §1.3, §8.3).
    await expect(page.getByText(locale === 'tr' ? /Tek oturum açma|SAML/ : /Single sign-on|SAML/)).toHaveCount(0)
  })
})

// ── /contact: the waitlist, a question, a provider's enrolment (Round 3 · Stage 6) ──────────────

/** A /24 nobody else uses (RFC 2544's benchmarking range, never routed) — see the header. */
function freshNetwork(): string {
  const third = Math.floor(Math.random() * 512)
  return `198.${18 + (third >> 8)}.${third & 255}.${1 + Math.floor(Math.random() * 254)}`
}

/** An address of its own per send: the per-address bucket allows three a day. */
function leadEmail(locale: Locale, what: string): string {
  return `lead-${what}-${locale}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}@front-door.example`
}

type LeadRow = { kind: string; interest: string; locale: string; company: string | null; message: string | null; handled_at: string | null; invited_at: string | null }

async function leadsFor(email: string): Promise<LeadRow[]> {
  return readDb((sql) => sql<LeadRow[]>`
    SELECT kind, interest, locale, company, message, handled_at::text, invited_at::text FROM core.lead WHERE lower(email) = lower(${email})`)
}

async function receiptsFor(email: string): Promise<{ template: string | null; body: string; subject: string }[]> {
  return readDb((sql) => sql<{ template: string | null; body: string; subject: string }[]>`
    SELECT template, body, subject FROM ops.outbox_message WHERE lower(to_address) = lower(${email})`)
}

/** `trap` is what a script writes into the honeypot. It goes in LAST, once the chosen row reads
 *  checked (a hydrated page), and is read back before the press. At the gate (10 Oct 2026, TR) it
 *  was filled 0.1 s after navigation: the trace's snapshot just after that fill shows the field
 *  still empty, the POST carried `website` empty, and the lead written was a person's lead. */
async function fillLead(page: Page, locale: Locale, f: { name: string; email: string; company?: string; interest?: string; message?: string; trap?: string }): Promise<void> {
  const a = (k: string) => msg(locale, 'auth', k)
  await page.locator('#lead-name').fill(f.name)
  await page.locator('#lead-email').fill(f.email)
  if (f.company) await page.locator('#lead-company').fill(f.company)
  if (f.interest) {
    await page.locator(`[data-interest-option="${f.interest}"]`).click()
    await expect(page.locator(`[data-interest-option="${f.interest}"] [role="radio"]`)).toHaveAttribute('aria-checked', 'true')
  }
  if (f.message !== undefined) await page.locator('#lead-message').fill(f.message)
  if (f.trap !== undefined) {
    const trap = page.locator('#lead-website')
    await trap.fill(f.trap, { force: true })
    await expect(trap).toHaveValue(f.trap)
  }
  await page.getByRole('button', { name: exactly(a('contact.submit')) }).click()
}

async function expectThanks(page: Page, locale: Locale): Promise<void> {
  await expect(page.locator('[data-lead-done]')).toHaveText(msg(locale, 'auth', 'contact.done'), { timeout: 20_000 })
}

test.describe('/contact — a person not ready for an account', () => {
  test.beforeEach(async ({ page }) => {
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': freshNetwork() })
  })

  test('the landing line opens the waitlist form, and the footer opens Contact', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}`)
    // The one line, in the closing section under its outline "Request access".
    await expect(page.locator('main [data-join-waitlist]')).toHaveCount(1)
    const line = page.locator('main[data-landing] section[data-landing-section="closing"] p[data-join-waitlist]')
    await expect(line).toContainText(msg(locale, 'landing', 'notReady'))
    const join = line.getByRole('link', { name: msg(locale, 'landing', 'joinWaitlist') })
    await join.click()
    await page.waitForURL((u) => u.pathname === `/${locale}${routes.contact}` && u.searchParams.get('about') === 'waitlist')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(msg(locale, 'auth', 'contact.titleWaitlist'))
    // The other door stays a link, never a second filled button on the card.
    await expect(page.locator('[data-auth-card]').getByRole('link', { name: msg(locale, 'nav', 'items.requestAccess') })).toHaveAttribute('href', `/${locale}${routes.auth.signup}`)

    await page.goto(`/${locale}/login`)
    const contact = page.getByRole('contentinfo').locator('[data-footer-contact]')
    await expect(contact).toHaveText(msg(locale, 'auth', 'shared.footerContact'))
    await contact.click()
    await page.waitForURL((u) => u.pathname === `/${locale}${routes.contact}` && !u.searchParams.has('about'))
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(msg(locale, 'auth', 'contact.titleContact'))
  })

  test('Join the waitlist: one row, one receipt with no link, the same "Thanks"', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const email = leadEmail(locale, 'waitlist')
    await page.goto(`/${locale}${routes.joinWaitlist()}`)
    await fillLead(page, locale, { name: 'Mira Lowell', email, company: 'Lowell Analytics Ltd', interest: 'buy' })
    await expectThanks(page, locale)

    const rows = await leadsFor(email)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'waitlist', interest: 'buy', locale, company: 'Lowell Analytics Ltd', handled_at: null, invited_at: null })
    const mail = await receiptsFor(email)
    expect(mail.map((m) => m.template), 'one receipt, lead.received').toEqual(['lead.received'])
    expect(`${mail[0].subject} ${mail[0].body}`, 'the receipt carries no link (lib/actions/public/leads.ts)').not.toMatch(/https?:\/\/|\/(en|tr)\//)
  })

  test('Ask a question: the message is required, then it goes through', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const email = leadEmail(locale, 'question')
    await page.goto(`/${locale}${routes.contact}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(msg(locale, 'auth', 'contact.titleContact'))
    // Nothing is chosen for a plain "Contact us".
    await expect(page.locator('[data-interest-chooser] [role="radio"][aria-checked="true"]')).toHaveCount(0)

    // The browser's own `required` stops an empty question first; the server's answer is the
    // same sentence at the field. Either way nothing is written.
    await page.locator('#lead-message').evaluate((el) => el.removeAttribute('required'))
    await fillLead(page, locale, { name: 'Jonas Field', email, interest: 'question', message: '' })
    await expect(page.locator('#lead-message-error')).toHaveText(msg(locale, 'auth', 'contact.messageRequired'))
    expect(await leadsFor(email), 'a question without its message writes nothing').toHaveLength(0)
    // The refused press keeps what was typed (components/app/keep-values-on-reset.tsx): only the
    // message is asked for, never the name, the address or the choice again.
    await expect(page.locator('#lead-name')).toHaveValue('Jonas Field')
    await expect(page.locator('#lead-email')).toHaveValue(email)
    await expect(page.locator('[data-interest-option="question"] [role="radio"]')).toHaveAttribute('aria-checked', 'true')

    await page.locator('#lead-message').fill('Can a provider-held reservation be offered in part?')
    await page.getByRole('button', { name: exactly(msg(locale, 'auth', 'contact.submit')) }).click()
    await expectThanks(page, locale)
    const rows = await leadsFor(email)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'contact', interest: 'question', message: 'Can a provider-held reservation be offered in part?' })
    expect((await receiptsFor(email)).map((m) => m.template)).toEqual(['lead.received'])
  })

  test('For AI providers: the title, its one sentence, "Enrol as an AI provider" chosen → a provider lead', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const email = leadEmail(locale, 'provider')
    await page.goto(`/${locale}${routes.forProviders()}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(msg(locale, 'auth', 'contact.titleProvider'))
    await expect(page.locator('[data-auth-card]')).toContainText(msg(locale, 'auth', 'contact.providerLede'))
    await expect(page.locator('[data-interest-option="provider"] [role="radio"]')).toHaveAttribute('aria-checked', 'true')

    await fillLead(page, locale, { name: 'Priya Natarajan', email, company: 'Orbital Compute Inc' })
    await expectThanks(page, locale)
    const rows = await leadsFor(email)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'contact', interest: 'provider', company: 'Orbital Compute Inc' })
  })

  test('the honeypot: the same "Thanks", an audit row saying so, and no row and no mail', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const email = leadEmail(locale, 'honeypot')
    await page.goto(`/${locale}${routes.contact}`)
    // No person reaches the field: it is outside the tab order, inside an aria-hidden box.
    const trap = page.locator('#lead-website')
    await expect(trap).toHaveAttribute('tabindex', '-1')
    await expect(page.locator('[data-honeypot]')).toHaveAttribute('aria-hidden', 'true')

    const before = await auditHighWater()
    await fillLead(page, locale, { name: 'Script Kiddie', email, interest: 'sell', trap: 'https://spam.example' })
    await expectThanks(page, locale)
    expect(await leadsFor(email), 'a filled honeypot writes no lead').toHaveLength(0)
    expect(await receiptsFor(email), 'and sends no mail').toHaveLength(0)
    const rows = await auditRowsAfter('public.lead.submit', before)
    expect(rows.some((r) => r.detail.outcome === 'honeypot'), 'the attempt is on file as a honeypot').toBe(true)
  })
})
