/* The applicant confirms their email address, end to end on a clone of the migrated template
   (SEC-L2; founder decision 29 Sep 2026, option A). The real Better Auth makes the account, the
   real Server Actions issue, mail, spend and resend the link, and the real approval reads the flag
   — nothing here sets `email_verified` with a superuser or migrator UPDATE.

     · sign-up issues a link for the NEW account and puts it in the receipt; the database keeps
       only its hash, and the stored outbox row keeps only its shape (the raw token is taken from
       the mailer call before the mask, never from the database);
     · confirming sets `email_verified`, audits `auth.email.verified` with the account as subject,
       and then `approveWaitlistEntryAction` approves — SEC-040's refusal was the whole problem;
     · a link works once; a wrong one gets the same answer as a used one; an expired one (the
       business clock moved a day) is refused and confirms nothing;
     · "Send the link again" kills the older link, is metered (three an hour), and says "Already
       confirmed" to a confirmed account; links issued concurrently still leave one live;
     · OPENING the page spends nothing: the page function runs, the row is still there, and only
       the action's POST consumes it. */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { testDatabase } from '../../helpers/db'
import { addMember, makeUser, singletonTenant } from '../../helpers/factories'
import { EPOCH, form, harness, pointAtClone } from './ba-harness'

type Mail = { to: string; template: string; locale: string; vars: Record<string, string> }

const h = vi.hoisted(() => ({
  cookie: '',
  ip: '198.51.100.60',
  /** A session the test stands in for (the approving compliance seat); null = the real one. */
  as: null as null | Record<string, unknown>,
  /** Every mail as the caller handed it to the outbox — BEFORE the mask. */
  sent: [] as { to: string; template: string; locale: string; vars: Record<string, string> }[],
}))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ ...(h.cookie ? { cookie: h.cookie } : {}), 'x-forwarded-for': h.ip, 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Firefox/130.0' }),
  cookies: async () => {
    throw new Error('`cookies` was called outside a request scope.')
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))
vi.mock('@/i18n/navigation', () => ({ redirect: () => undefined, Link: () => null, usePathname: () => '/', useRouter: () => ({}), getPathname: () => '/' }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (k: string) => k, setRequestLocale: () => undefined, getLocale: async () => 'en' }))
vi.mock('@/lib/auth/session', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/auth/session')>()
  return {
    ...real,
    getSession: async () => h.as ?? real.getSession(),
    requireSession: async () => h.as ?? real.requireSession(),
  }
})
vi.mock('@/lib/queries/auth/outbox', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/queries/auth/outbox')>()
  return {
    ...real,
    enqueueOutbox: async (m: Parameters<typeof real.enqueueOutbox>[0]) => {
      h.sent.push({ to: m.to, template: m.template, locale: m.locale, vars: { ...m.vars } })
      return real.enqueueOutbox(m)
    },
  }
})

const db = testDatabase('sec_l2_email_verify')
const IDLE = { status: 'idle' } as const
const PW = 'verify-email-password-001'

type Mods = {
  server: typeof import('@/lib/auth/server')
  signUp: typeof import('@/lib/actions/auth/sign-up')
  verify: typeof import('@/lib/actions/auth/email-verify')
  waitlist: typeof import('@/lib/actions/auth/waitlist')
  store: typeof import('@/lib/queries/auth/email-verify')
  clock: typeof import('@/lib/clock')
  client: typeof import('@/lib/db/client')
}
let m: Mods
let H: ReturnType<typeof harness>
let staffOrg: string
let staffUser: string

beforeAll(async () => {
  await pointAtClone(db)
  m = {
    server: await import('@/lib/auth/server'),
    signUp: await import('@/lib/actions/auth/sign-up'),
    verify: await import('@/lib/actions/auth/email-verify'),
    waitlist: await import('@/lib/actions/auth/waitlist'),
    store: await import('@/lib/queries/auth/email-verify'),
    clock: await import('@/lib/clock'),
    client: await import('@/lib/db/client'),
  }
  H = harness(db, m.server, 'verify.example')
  staffOrg = (await singletonTenant(db, 'te_staff')).id
  staffUser = await makeUser(db, { name: 'Compliance Approver', email: `approver.${Math.random().toString(36).slice(2, 7)}@te-staff.example` })
  await addMember(db, staffOrg, staffUser, 'compliance')
}, 120_000)

afterAll(async () => {
  await m?.client.closeDb()
})

let n = 0
/** A personal applicant through the real sign-up door; answers the address and the account id. */
async function applicant(name: string): Promise<{ email: string; userId: string }> {
  h.as = null
  h.cookie = ''
  h.ip = `198.51.${100 + (++n % 50)}.10` // a fresh /24 per applicant: the sign-up meter is per network
  const email = `${name.toLowerCase().replace(/[^a-z]+/g, '.')}.${Math.random().toString(36).slice(2, 7)}@verify.example`
  const answer = await m.signUp.signUpAction(IDLE, form({ kind: 'personal', name, email, password: PW, residence: 'GB', businessUse: 'on', locale: 'en' }))
  expect(answer).toMatchObject({ status: 'ok', code: 'waitlisted' })
  const [u] = await db.migrator<{ id: string }[]>`SELECT id::text FROM auth."user" WHERE lower(email) = lower(${email})`
  return { email, userId: u!.id }
}

/** The raw token of the last link mailed to `to` — read off the mailer call, before the mask. */
function lastToken(to: string): string {
  const mail = [...h.sent].reverse().find((x) => x.to === to && x.vars.verifyUrl !== undefined) as Mail | undefined
  const token = /\/verify\/([A-Za-z0-9_-]+)$/.exec(mail?.vars.verifyUrl ?? '')?.[1]
  if (!token) throw new Error(`no confirmation link was mailed to ${to}`)
  return token
}

async function verified(userId: string): Promise<boolean> {
  return (await db.migrator<{ v: boolean }[]>`SELECT email_verified AS v FROM auth."user" WHERE id = ${userId}`)[0]!.v
}

async function linkRows(userId: string): Promise<{ identifier: string; expires_at: string }[]> {
  return db.migrator`SELECT identifier, expires_at::text FROM auth.verification WHERE value = ${userId} AND identifier LIKE 'verify-email:%'`
}

const confirm = (token: string) => m.verify.confirmEmailAction(IDLE, form({ token, locale: 'en' }))
const shape = (s: { status: string; code?: string }) => ({ status: s.status, code: s.code })

function staffSession(): Record<string, unknown> {
  return {
    sessionId: 'sec-l2-approver',
    userId: staffUser,
    name: 'Compliance Approver',
    email: 'approver@te-staff.example',
    status: 'active',
    locale: 'en',
    organizationId: staffOrg,
    organizationName: 'Exchange of AI (staff)',
    role: 'compliance',
    orgType: 'te_staff',
    kybTier: 'T0',
    grants: [],
    accountKind: 'company',
    activeMembers: 1,
    memberships: [],
    impersonatedBy: null,
    ip: null,
    stepUpAt: new m.clock.SystemClock().iso(),
    hold: null,
  }
}

describe('sign-up → the link → approval (SEC-040 is no longer a dead end)', () => {
  it('issues a link for the new account, keeps only its hash, and masks the stored mail', async () => {
    const { email, userId } = await applicant('Ada Lovelace')
    const receipt = h.sent.find((x) => x.to === email && x.template === 'waitlist.received')
    expect(receipt?.vars.verifyUrl).toMatch(/^http:\/\/localhost:3000\/en\/verify\/[A-Za-z0-9_-]{43}$/)
    const token = lastToken(email)

    const rows = await linkRows(userId)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.identifier).toBe(`verify-email:${createHash('sha256').update(token).digest('hex')}`)
    expect(await db.migrator`SELECT 1 FROM auth.verification WHERE identifier LIKE ${`%${token}%`} OR value LIKE ${`%${token}%`}`).toHaveLength(0)
    // One day on the business clock.
    expect(Date.parse(rows[0]!.expires_at)).toBe(Date.parse(EPOCH) + 24 * 3_600_000)

    const stored = await db.migrator<{ body: string }[]>`SELECT body FROM ops.outbox_message WHERE to_address = ${email} AND template = 'waitlist.received'`
    expect(stored).toHaveLength(1)
    expect(stored[0]!.body).not.toContain(token)
    expect(stored[0]!.body).toContain('/en/verify/••••••')
    expect(await verified(userId)).toBe(false)
    const sent = await db.migrator`SELECT 1 FROM ops.audit_event WHERE action = 'auth.email.verify_sent' AND resource_id = ${userId}`
    expect(sent).toHaveLength(1)
  })

  it('confirming sets the flag and audits it; approval then succeeds with no UPDATE by hand; the link works once', async () => {
    const { email, userId } = await applicant('Grace Hopper')
    const [entry] = await db.migrator<{ id: string }[]>`SELECT id::text FROM core.waitlist_entry WHERE lower(email) = lower(${email})`

    // Before: SEC-040 refuses, as it did for every real applicant.
    h.as = staffSession()
    expect(await m.waitlist.approveWaitlistEntryAction(IDLE, form({ entryId: entry!.id }))).toMatchObject({ status: 'refused', code: 'email_unverified' })

    h.as = null
    h.cookie = ''
    const token = lastToken(email)
    expect(await confirm(token)).toMatchObject({ status: 'ok', code: 'email_confirmed' })
    expect(await verified(userId)).toBe(true)
    expect(await linkRows(userId)).toHaveLength(0)
    const audit = await db.migrator<{ actor_user_id: string; resource_type: string; tenant_id: string | null }[]>`
      SELECT actor_user_id::text, resource_type, tenant_id::text FROM ops.audit_event WHERE action = 'auth.email.verified' AND resource_id = ${userId}`
    expect(audit).toEqual([{ actor_user_id: userId, resource_type: 'user', tenant_id: null }])

    h.as = staffSession()
    expect(await m.waitlist.approveWaitlistEntryAction(IDLE, form({ entryId: entry!.id }))).toMatchObject({ status: 'ok', code: 'approved' })
    const [decided] = await db.migrator<{ approved: boolean }[]>`SELECT approved_at IS NOT NULL AS approved FROM core.waitlist_entry WHERE id = ${entry!.id}`
    expect(decided!.approved).toBe(true)

    // Single use: the same link again is the expired sentence.
    h.as = null
    expect(shape(await confirm(token))).toEqual({ status: 'refused', code: 'email_link_expired' })
  })

  it('a wrong link, a malformed one and a used one all get the same answer, and confirm nothing', async () => {
    const { userId } = await applicant('Lin Chen')
    const used = await applicant('Dana Whitfield')
    expect(await confirm(lastToken(used.email))).toMatchObject({ status: 'ok' })

    const answers = [
      await confirm(m.store.newEmailVerifyToken()),
      await confirm('not-a-token'),
      await confirm(lastToken(used.email)),
    ].map(shape)
    expect(answers).toEqual([
      { status: 'refused', code: 'email_link_expired' },
      { status: 'refused', code: 'email_link_expired' },
      { status: 'refused', code: 'email_link_expired' },
    ])
    expect(await verified(userId)).toBe(false)
  })

  it('an expired link (the business clock moved past a day) is refused and confirms nothing', async () => {
    const { email, userId } = await applicant('Mary Somerville')
    const token = lastToken(email)
    m.clock.setClockProvider(() => new m.clock.FixedClock('2026-09-15T09:00:00.001Z'))
    try {
      expect(shape(await confirm(token))).toEqual({ status: 'refused', code: 'email_link_expired' })
    } finally {
      await m.client.loadClockOverride()
    }
    expect(await verified(userId)).toBe(false)
    // Spent all the same: moving the clock back does not revive it.
    expect(shape(await confirm(token))).toEqual({ status: 'refused', code: 'email_link_expired' })
  })
})

describe('"Send the link again" on the Waitlist page', () => {
  it('needs the applicant’s own session; a new link kills the old one and is mailed on its own', async () => {
    const { email, userId } = await applicant('Emmy Noether')
    const first = lastToken(email)

    h.cookie = ''
    expect(await m.verify.resendVerificationAction(IDLE, form({ locale: 'en' }))).toMatchObject({ status: 'error', code: 'not_signed_in' })

    const signedIn = await H.signIn(userId, PW)
    expect(signedIn.status).toBe(200)
    h.cookie = signedIn.cookie
    expect(await m.verify.resendVerificationAction(IDLE, form({ locale: 'en' }))).toMatchObject({ status: 'ok', code: 'verify_sent' })
    const again = h.sent.at(-1)!
    expect(again).toMatchObject({ to: email, template: 'auth.verify_email' })
    const second = lastToken(email)
    expect(second).not.toBe(first)
    expect(await linkRows(userId)).toHaveLength(1)
    const stored = await db.migrator<{ body: string }[]>`SELECT body FROM ops.outbox_message WHERE to_address = ${email} AND template = 'auth.verify_email'`
    expect(stored).toHaveLength(1)
    expect(stored[0]!.body).not.toContain(second)

    h.cookie = ''
    expect(shape(await confirm(first))).toEqual({ status: 'refused', code: 'email_link_expired' })
    expect(await verified(userId)).toBe(false)
    expect(await confirm(second)).toMatchObject({ status: 'ok', code: 'email_confirmed' })
    expect(await verified(userId)).toBe(true)

    // Confirmed: the resend says so, and sends nothing.
    h.cookie = signedIn.cookie
    const before = h.sent.length
    expect(await m.verify.resendVerificationAction(IDLE, form({ locale: 'en' }))).toMatchObject({ status: 'ok', code: 'email_already_confirmed' })
    expect(h.sent.length).toBe(before)
    h.cookie = ''
  })

  it('is metered: three an hour per account, then a plain refusal and no new link', async () => {
    const { email, userId } = await applicant('Sophie Germain')
    h.cookie = (await H.signIn(userId, PW)).cookie
    const out: string[] = []
    for (let i = 0; i < 4; i += 1) {
      const s = await m.verify.resendVerificationAction(IDLE, form({ locale: 'en' }))
      out.push(s.status === 'ok' ? `ok:${s.code}` : `${s.status}:${(s as { code?: string }).code}`)
    }
    expect(out).toEqual(['ok:verify_sent', 'ok:verify_sent', 'ok:verify_sent', 'refused:email_verify_limited'])
    expect(h.sent.filter((x) => x.to === email && x.template === 'auth.verify_email')).toHaveLength(3)
    expect(await linkRows(userId)).toHaveLength(1)
    h.cookie = ''
  })

  it('links issued at the same moment still leave one live: the issues for an account run in turn', async () => {
    const { email, userId } = await applicant('Ada Byron')
    const receipt = lastToken(email)
    const tokens = await Promise.all([0, 1, 2].map(() => m.store.issueEmailVerification(userId)))
    const rows = await linkRows(userId)
    expect(rows).toHaveLength(1)
    const survivor = tokens.find((t) => rows[0]!.identifier === `verify-email:${createHash('sha256').update(t).digest('hex')}`)
    expect(survivor).toBeDefined()

    for (const dead of [receipt, ...tokens.filter((t) => t !== survivor)]) expect(await m.store.consumeEmailVerification(dead)).toBeNull()
    expect(await verified(userId)).toBe(false)
    expect(await m.store.consumeEmailVerification(survivor!)).toBe(userId)
    expect(await verified(userId)).toBe(true)
  })
})

describe('opening the link spends nothing (mail scanners prefetch links)', () => {
  it('the page runs without touching the row; only the POST consumes it', async () => {
    const { email, userId } = await applicant('Hedy Lamarr')
    const token = lastToken(email)
    const { default: VerifyEmailPage } = await import('@/app/[locale]/(auth)/verify/[token]/page')
    for (let i = 0; i < 3; i += 1) await VerifyEmailPage({ params: Promise.resolve({ locale: 'en', token }) } as never)
    expect(await linkRows(userId)).toHaveLength(1)
    expect(await verified(userId)).toBe(false)
    expect(await confirm(token)).toMatchObject({ status: 'ok', code: 'email_confirmed' })
    expect(await linkRows(userId)).toHaveLength(0)
  })

  it('the page imports no store and no action but the form; the store is spent only by the action', () => {
    const strip = (p: string) => readFileSync(join(process.cwd(), p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const page = strip('app/[locale]/(auth)/verify/[token]/page.tsx')
    expect(page).not.toMatch(/email-verify|consumeEmailVerification|authSql|lib\/db|lib\/queries/)
    expect(page).toMatch(/<ConfirmEmailForm\b/)
    expect(strip('components/auth/simple-forms.tsx')).toMatch(/action=\{confirmEmailAction\}/)
    const spenders = ['lib/actions/auth/email-verify.ts', 'lib/actions/auth/sign-up.ts', 'app/[locale]/(auth)/waitlist/page.tsx']
      .filter((f) => /consumeEmailVerification\(/.test(strip(f)))
    expect(spenders).toEqual(['lib/actions/auth/email-verify.ts'])
  })
})
