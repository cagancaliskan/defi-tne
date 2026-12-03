/* No link that opens an account reaches /admin/mocks (Wave 0 round 4; verdict3-0 #1 and
   verdict3-1 #1, HIGH).

   THE ATTACK, as the round-3 verifier ran it (verify3/reset.probe.test.ts): an anonymous
   `POST /api/auth/request-password-reset` for the owner and for head_compliance; the reset
   links, token included, on `/admin/mocks` — an ops_admin's page — because `mockPanel()`
   selected every outbox body and the page printed it; both passwords set, both signed in
   (`impersonatedBy` null), and a payout four-eyes change requested and approved-and-applied
   by one person. The invitation mail is the same key in another shape: `/invite/<id>`, and
   sign-up needs no verified address.

   WHAT THIS FILE HOLDS:
     1. the masking itself, on the exact shapes the app sends — Better Auth's reset URL, the
        app's invitation and reset routes, a `token=` parameter — and nothing else touched;
     2. both halves of the fix are wired: the queue masks before it writes the row (since
        Round 4 · Part 2, debt register #79 — `enqueueOutbox` hands `Mailer.send` the TRUE link, as
        a real mailer needs it; since Part 3 · lane L2 the queue is lib/mail/outbox.ts for the mock
        and the real mailer alike, and seals the true values for the dispatcher), and `mockPanel()`
        masks every subject and body it returns;
     3. THE PROBE, end to end on a clone of the migrated template: an anonymous reset request
        and a real invitation, then `mockPanel()` — the function /admin/mocks renders — carries
        neither the token nor the invitation id, the stored row does not either, and whatever
        a reader could lift off the panel resets nothing. The real token (read from
        `auth.verification`, where only app_auth and the migrator reach) still works, so the
        mask is hiding a live secret, not a broken flow. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { redactSecretLinks, redactVars, SECRET_MASK } from '@/lib/queries/auth/redact-links'
import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))

const ROOT = join(__dirname, '..', '..')
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8')

const TOKEN = 'sDp2qmLhQSzOmPqi15ddzYX5' // the shape of the token the round-3 probe lifted
const INVITATION = '3f0c6a2e-7b1d-4c55-9a0e-2d8b1f4e6a90'

describe('the mask, on the links the app actually sends', () => {
  it("Better Auth's reset link keeps its shape and loses its token", () => {
    const url = `http://localhost:3000/api/auth/reset-password/${TOKEN}?callbackURL=http%3A%2F%2Flocalhost%3A3000%2Fen%2Freset%2F`
    const out = redactSecretLinks(url)
    expect(out).not.toContain(TOKEN)
    expect(out).toBe(`http://localhost:3000/api/auth/reset-password/${SECRET_MASK}?callbackURL=http%3A%2F%2Flocalhost%3A3000%2Fen%2Freset%2F`)
    // The reset link Better Auth mints with no redirect: the token ends the path.
    expect(redactSecretLinks(`http://localhost:3000/api/auth/reset-password/${TOKEN}?callbackURL=`)).not.toContain(TOKEN)
  })

  it('the invitation link, the reset page and a token parameter are masked too', () => {
    expect(redactSecretLinks(`http://localhost:3000/en/invite/${INVITATION}`)).toBe(`http://localhost:3000/en/invite/${SECRET_MASK}`)
    expect(redactSecretLinks(`http://localhost:3000/tr/reset/${TOKEN}`)).toBe(`http://localhost:3000/tr/reset/${SECRET_MASK}`)
    expect(redactSecretLinks(`http://localhost:3000/en/reset/?token=${TOKEN}&x=1`)).toBe(`http://localhost:3000/en/reset/?token=${SECRET_MASK}&x=1`)
    expect(redactSecretLinks(`/accept?invitationId=${INVITATION}`)).toBe(`/accept?invitationId=${SECRET_MASK}`)
  })

  it('the email confirmation link (SEC-L2) keeps its shape and loses its token, in both mails that carry it', () => {
    const token = 'q3Jd0_Vb7XwYk-2mLp9Zr4Tn6Hs8Gf1Ea5Uc0Oi7PyA' // 43 base64url characters, as minted
    expect(redactSecretLinks(`http://localhost:3000/tr/verify/${token}`)).toBe(`http://localhost:3000/tr/verify/${SECRET_MASK}`)
    expect(redactVars({ verifyUrl: `http://localhost:3000/en/verify/${token}`, name: 'Dana' })).toEqual({ verifyUrl: `http://localhost:3000/en/verify/${SECRET_MASK}`, name: 'Dana' })
    // Nothing else that merely says "verify" is touched: Better Auth's closed endpoints, a query flag.
    expect(redactSecretLinks('/api/auth/verify-email and /register/commitments/x?verify=1')).toBe('/api/auth/verify-email and /register/commitments/x?verify=1')
    for (const locale of ['en', 'tr'] as const) {
      const mail = JSON.parse(code(`messages/${locale}/mail.json`)) as Record<string, Record<string, { body: string }>>
      for (const body of [mail.waitlist!.received!.body, mail.auth!.verify_email!.body]) {
        const filled = body.replace('{name}', 'Dana').replace('{company}', 'Northwind').replace('{verifyUrl}', `http://localhost:3000/${locale}/verify/${token}`)
        const out = redactSecretLinks(filled)
        expect(out, locale).not.toContain(token)
        expect(out, locale).toContain(`/${locale}/verify/${SECRET_MASK}`)
      }
    }
  })

  it('inside a whole rendered mail, in both locales, every other word is left alone', () => {
    for (const locale of ['en', 'tr'] as const) {
      const mail = JSON.parse(code(`messages/${locale}/mail.json`)) as { password: { reset: { body: string } } }
      const body = mail.password.reset.body
        .replace('{name}', 'Dana')
        .replace('{expiresAt}', '—')
        .replace('{resetUrl}', `http://localhost:3000/api/auth/reset-password/${TOKEN}?callbackURL=`)
      const out = redactSecretLinks(body)
      expect(out, locale).not.toContain(TOKEN)
      expect(out, locale).toContain(`/reset-password/${SECRET_MASK}`)
      expect(out.replace(SECRET_MASK, TOKEN), locale).toBe(body)
    }
  })

  /* Round 4 · Part 2 (debt register #79; the C0b hand-off): the weekly prices mails' one-time
     links and the lost-phone recovery's cancel link are bearer secrets too. */
  it('the prices subscribe and unsubscribe links and the recovery cancel link lose their tokens', () => {
    const token = 'p9Qk3_Lm2Xw-Vb7Yz1Tn6Hs8Gf4Ea0Uc5Oi2PyRj3A'
    expect(redactSecretLinks(`http://localhost:3000/en/subscribe/${token}`)).toBe(`http://localhost:3000/en/subscribe/${SECRET_MASK}`)
    expect(redactSecretLinks(`http://localhost:3000/tr/unsubscribe/${token}`)).toBe(`http://localhost:3000/tr/unsubscribe/${SECRET_MASK}`)
    expect(redactSecretLinks(`http://localhost:3000/en/mfa?cancel=${token}`)).toBe(`http://localhost:3000/en/mfa?cancel=${SECRET_MASK}`)
    expect(redactVars({ cancelUrl: `http://localhost:3000/tr/mfa?cancel=${token}`, name: 'Dana' })).toEqual({ cancelUrl: `http://localhost:3000/tr/mfa?cancel=${SECRET_MASK}`, name: 'Dana' })
    for (const locale of ['en', 'tr'] as const) {
      const mail = JSON.parse(code(`messages/${locale}/mail.json`)) as { two_step: { recovery_started: { body: string } } }
      const body = mail.two_step.recovery_started.body.replace('{cancelUrl}', `http://localhost:3000/${locale}/mfa?cancel=${token}`)
      expect(redactSecretLinks(body), locale).not.toContain(token)
    }
  })

  it('a link that opens nothing is not touched (the waitlist mail sends the sign-in page)', () => {
    for (const s of ['http://localhost:3000/en/login', 'http://localhost:3000/en/forgot', 'Northwind Systems Inc', 'https://app.local/en/settings/payout']) {
      expect(redactSecretLinks(s)).toBe(s)
    }
    expect(redactVars({ name: 'Dana', inviteUrl: 'http://localhost:3000/en/login' })).toEqual({ name: 'Dana', inviteUrl: 'http://localhost:3000/en/login' })
  })

  /* Round 3 · Stage 6 (lane B; plan Part 5a): /contact. The receipt answers a signed-out form that
     anyone can fill with anyone's address, so it carries NO link at all — nothing to click, nothing
     for a forged sender to learn. The desk's "Invite to apply" carries the plain sign-up page, which
     opens nothing by itself, so the outbox keeps it whole. */
  it('the /contact receipt carries no link in either locale; the invitation to apply keeps its plain sign-up link', () => {
    const templates = code('lib/mail/catalogue.ts')
    expect(templates).toMatch(/t\('lead\.received', [^\n]*\['name', 'kind'\]\)/)
    for (const locale of ['en', 'tr'] as const) {
      const mail = JSON.parse(code(`messages/${locale}/mail.json`)) as { lead: { received: { subject: string; body: string }; invite: { body: string } } }
      const receipt = `${mail.lead.received.subject}\n${mail.lead.received.body}`
      expect(receipt, locale).not.toMatch(/https?:|\/\/|Url\}/)
      expect([...receipt.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), locale).toEqual(['kind', 'name', 'name'])
      const signup = `http://localhost:3000/${locale}/signup`
      expect(redactSecretLinks(mail.lead.invite.body.replace('{signupUrl}', signup)), locale).toContain(signup)
    }
    expect(code('lib/actions/public/leads.ts')).toMatch(/vars: \{ name: input\.name, kind: KIND_WORDS\[input\.locale\]\[input\.kind\] \}/)
  })
})

describe('both halves are wired', () => {
  it('#79: enqueueOutbox hands the mailer the true link, and the queue masks it before it renders and writes the row', () => {
    const outbox = code('lib/queries/auth/outbox.ts')
    expect(outbox).toMatch(/mailer\.send\(\{[\s\S]*?vars: msg\.vars/)
    expect(outbox).not.toMatch(/redactVars\(/)
    // Both mailers queue through lib/mail/outbox.ts (Part 3 · lane L2).
    expect(code('adapters/mock/mailer.ts')).toMatch(/queueMail\(msg, \{ channel, render: renderMock \}\)/)
    expect(code('adapters/real/mailer.ts')).toMatch(/queueMail\(msg, \{ channel: 'email' \}\)/)
    const queue = code('lib/mail/outbox.ts')
    // The mask is lib/mail/rules.ts `maskVars`, over the link mask.
    expect(code('lib/mail/rules.ts')).toContain("import { redactSecretLinks, SECRET_MASK } from '@/lib/queries/auth/redact-links'")
    expect(queue).toMatch(/import \{[^}]*\bmaskVars\b[^}]*\} from '\.\/rules'/)
    // The variables are masked first; the subject and body are rendered from the masked copy, and the row is written
    // from that rendering; the true variables reach only the envelope.
    const body = queue.slice(queue.indexOf('export async function queueMail('))
    const maskAt = body.indexOf('const masked = maskVars(tpl, msg.vars)')
    expect(maskAt).toBeGreaterThan(-1)
    expect(maskAt).toBeLessThan(body.indexOf('render(msg.locale, msg.template, masked)'))
    expect(body).toMatch(/sealToString\(JSON\.stringify\(msg\.vars\)/)
    expect(body.match(/msg\.vars\b/g)?.length, 'msg.vars reaches the mask, the secret check and the envelope only').toBe(3)
    expect(body).toMatch(/\$\{rendered\.subject\}, \$\{rendered\.body\}/)
  })

  it('mockPanel masks every outbox subject and body it returns', () => {
    const src = code('lib/queries/admin/mocks.ts')
    const outboxMap = src.split('\n').find((l) => l.trim().startsWith('outbox: outbox.map(')) ?? ''
    expect(outboxMap).toContain('subject: redactSecretLinks(r.subject)')
    expect(outboxMap).toContain('body: redactSecretLinks(r.body)')
    expect(outboxMap).not.toMatch(/(subject|body): r\.(subject|body)\b/)
  })

  // W6-R: /admin/mocks is Test tools › Sent mail (`RETIRED`); the same rule holds there.
  it('Test tools prints the outbox only from mockPanel()', () => {
    const page = code('app/[locale]/(staff)/admin/tools/page.tsx')
    expect(page).toContain("import { mockPanel } from '@/lib/queries/admin/mocks'")
    expect(page).not.toMatch(/outbox_message/)
  })
})

/* ── the probe ─────────────────────────────────────────────────────────────────────── */

const db = testDatabase('outbox_no_secrets')
const EPOCH = '2026-09-14T09:00:00.000Z'
const PASSWORD = { owner: 'owner-password-000001', invitee: 'invitee-password-00001' }

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

type Mods = {
  server: typeof import('@/lib/auth/server')
  mocks: typeof import('@/lib/queries/admin/mocks')
  client: typeof import('@/lib/db/client')
}
let m: Mods
let ORIGIN = 'http://localhost:3000'

function jar(res: Response): string {
  const map = new Map<string, string>()
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [pair] = c.split(';')
    const i = pair.indexOf('=')
    map.set(pair.slice(0, i), pair.slice(i + 1))
  }
  return [...map].filter(([, v]) => v !== '').map(([k, v]) => `${k}=${v}`).join('; ')
}
async function post(path: string, body: unknown, cookie = ''): Promise<{ status: number; cookie: string }> {
  const res = await m.server.auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  )
  await res.text()
  return { status: res.status, cookie: jar(res) }
}
async function withPassword(userId: string, password: string): Promise<void> {
  const ctx = await m.server.auth.$context
  await ctx.internalAdapter.createAccount({ userId, providerId: 'credential', accountId: userId, password: await ctx.password.hash(password) })
}
/** The panel is empty to anyone but an admin.mocks seat (SEC-016 fix round). */
const OPS_ADMIN_READER = { userId: '00000000-0000-4000-8000-0000000000ad', role: 'ops_admin', orgType: 'te_staff', organizationId: null, hold: null, impersonatedBy: null } as never
/** The outbox row for this address and template, as /admin/mocks receives it (the mailer may
 *  run after the endpoint answers: Better Auth's `runInBackgroundOrAwait`). The panel shows the
 *  addressee masked (SECURITY-R2 SEC2-048: the whole address is the audited reveal's alone), so
 *  the row is found by the id the database gives it — and its masked addressee is checked too. */
async function panelMessage(to: string, template: string) {
  for (let i = 0; i < 40; i++) {
    const ids = new Set(
      (await db.migrator<{ id: string }[]>`SELECT id::text FROM ops.outbox_message WHERE to_address = ${to} AND template = ${template}`).map((r) => r.id),
    )
    const found = (await m.mocks.mockPanel(OPS_ADMIN_READER)).outbox.find((x) => ids.has(x.id) && x.template === template)
    if (found) {
      expect(found.toAddress, 'the panel shows the addressee masked (SEC2-048)').toBe(m.mocks.maskAddress(to))
      expect(found.toAddress).not.toContain(to)
      return found
    }
    await new Promise((r) => setTimeout(r, 50))
  }
  return undefined
}

let owner: { id: string; email: string; cookie: string }
let tenantId: string

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.DATABASE_AUTH_URL = onClone(process.env.DATABASE_AUTH_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    server: await import('@/lib/auth/server'),
    mocks: await import('@/lib/queries/admin/mocks'),
    client: await import('@/lib/db/client'),
  }
  ORIGIN = m.server.appUrl()
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
              ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()

  tenantId = (await makeTenant(db, { name: 'Outbox Probe Holdings', kybTier: 'T2' })).id
  const email = `owner.${Math.random().toString(36).slice(2, 8)}@outbox-probe.example`
  const id = await makeUser(db, { name: 'Owner', email })
  await addMember(db, tenantId, id, 'owner')
  await withPassword(id, PASSWORD.owner)
  const signedIn = await post('/sign-in/email', { email, password: PASSWORD.owner })
  expect(signedIn.status).toBe(200)
  owner = { id, email, cookie: signedIn.cookie }
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('the probe: request a reset, read /admin/mocks', () => {
  it('an anonymous reset request queues the mail — and neither the panel nor the stored row holds its token', async () => {
    /* SECURITY-R1 SEC-003: `/request-password-reset` and `/reset-password` are closed over HTTP
       (lib/actions/auth/password.ts is the door, throttled), and the link is the app's own
       `/<locale>/reset/<token>` page. The probe asks and resets through Better Auth's own
       server-side API, anonymously — the same calls the actions make. */
    const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<unknown>>
    expect((await post('/request-password-reset', { email: owner.email })).status, 'closed over HTTP').toBe(404)
    await api.requestPasswordReset({ body: { email: owner.email } }) // no session: anyone
    const reset = (token: string, newPassword: string) =>
      api.resetPassword({ body: { token, newPassword } }).then(
        () => 200,
        (e: { statusCode?: number }) => e.statusCode ?? 500,
      )

    const msg = await panelMessage(owner.email, 'password.reset')
    expect(msg, 'the reset mail is queued and on the panel').toBeDefined()

    const [verification] = await db.migrator<{ identifier: string }[]>`
      SELECT identifier FROM auth.verification WHERE value = ${owner.id} AND identifier LIKE 'reset-password:%'
      ORDER BY created_at DESC LIMIT 1`
    const token = verification.identifier.slice('reset-password:'.length)
    expect(token.length).toBeGreaterThanOrEqual(16)

    // What /admin/mocks renders.
    expect(msg!.body).not.toContain(token)
    expect(msg!.subject).not.toContain(token)
    expect(msg!.body).toContain(`/reset/${SECRET_MASK}`)
    expect(msg!.body).not.toContain('/api/auth/')
    // What the database keeps.
    const stored = await db.migrator<{ body: string; subject: string }[]>`
      SELECT subject, body FROM ops.outbox_message WHERE to_address = ${owner.email}`
    expect(stored.length).toBeGreaterThan(0)
    for (const r of stored) {
      expect(r.body).not.toContain(token)
      expect(r.subject).not.toContain(token)
    }

    // Whatever a reader could lift off the panel resets nothing …
    const lifted = msg!.body.match(/\/reset\/([^\s?#]+)/)?.[1] ?? ''
    expect(await reset(lifted, 'attacker-chosen-pw-111')).not.toBe(200)
    expect((await post('/sign-in/email', { email: owner.email, password: 'attacker-chosen-pw-111' })).status).not.toBe(200)
    expect((await post('/sign-in/email', { email: owner.email, password: PASSWORD.owner })).status).toBe(200)

    // … while the real token, which only the person's own mailbox would carry, still works:
    // the mask hides a live secret, not a broken flow.
    expect(await reset(token, 'owner-new-password-02')).toBe(200)
    expect((await post('/sign-in/email', { email: owner.email, password: 'owner-new-password-02' })).status).toBe(200)
  })

  it('an invitation mail reaches the panel without the invitation id', async () => {
    const api = m.server.auth.api as unknown as Record<string, (ctx: Record<string, unknown>) => Promise<{ id?: string }>>
    const fresh = await post('/sign-in/email', { email: owner.email, password: 'owner-new-password-02' })
    const inviteeEmail = `invitee.${Math.random().toString(36).slice(2, 8)}@outbox-probe.example`
    const created = await api.createInvitation({
      body: { email: inviteeEmail, role: 'viewer', organizationId: tenantId },
      headers: new Headers({ cookie: fresh.cookie }),
    })
    expect(created.id).toBeTruthy()

    const msg = await panelMessage(inviteeEmail, 'invitation.sent')
    expect(msg, 'the invitation mail is queued and on the panel').toBeDefined()
    expect(msg!.body).not.toContain(created.id as string)
    expect(msg!.body).toContain(`/invite/${SECRET_MASK}`)
    const stored = await db.migrator<{ body: string }[]>`SELECT body FROM ops.outbox_message WHERE to_address = ${inviteeEmail}`
    expect(stored.length).toBeGreaterThan(0)
    for (const r of stored) expect(r.body).not.toContain(created.id as string)
  })

  it('a row written before the fix, with its token in it, is masked on the way out', async () => {
    const to = `legacy.${Math.random().toString(36).slice(2, 8)}@outbox-probe.example`
    await db.migrator`
      INSERT INTO ops.outbox_message (channel, to_address, locale, template, subject, body)
      VALUES ('email', ${to}, 'en', 'password.reset', 'Reset your password',
              ${`Use this link.\nhttp://localhost:3000/api/auth/reset-password/${TOKEN}?callbackURL=`})`
    const msg = await panelMessage(to, 'password.reset')
    expect(msg).toBeDefined()
    expect(msg!.body).not.toContain(TOKEN)
    expect(msg!.body).toContain(`/reset-password/${SECRET_MASK}?callbackURL=`)
  })
})
