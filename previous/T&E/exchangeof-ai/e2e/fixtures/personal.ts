/* A personal account for the journeys — its person, and its removal (DECISIONS-SPEC J12; W2-L7).

   No personal tenant enters the shared seed (new seeded customers move the k-rule counts, the
   briefing, the goldens and every shot). personal.spec.ts makes Deniz Kaya THROUGH THE SCREENS —
   sign-up "Just me" with a Gmail address, approval by compliance, the details, the own-account
   statement and the ID — so this file holds only what the screens cannot do and what must be
   undone afterwards:

     · `confirmAddress` — the applicant confirming their address, which only a mail link does
       (SEC-040's precondition for approval; the same footing full-lifecycle.spec.ts takes: set as
       the cluster superuser, a precondition, never a step under test);
     · `removePersonal` — every row that names the account, the waitlist entry, the person, their
       statements in the mock blob store and their mail, with the integrity triggers off for that
       one transaction (`session_replication_role = replica`, the tests/db fixture footing), so the
       append-only rows the journey wrote go with the account they belong to. The staff chain keeps
       its own rows.

   Each journey project (en, tr) has its own person: the address carries the locale, and so does
   the tax number — a second account with the same number would be flagged `duplicate_identity`
   (0908, J31), which is a different journey.

   THE BUDGET SWEEP'S PERSONAL SEAT (W7, 26 Sep 2026; w7-hold-line.md §3, §7.4). budgets.spec.ts
   and `pnpm sweep` measure a personal account as it stands the day it is approved — its texts
   pending, nothing entered — and D12's words on it ("company", "organisation", "officer" never
   reach it). They need that account BEFORE the screens have made one, so `createPersonal` writes
   the rows the approval writes (lib/actions/auth/create-tenant.ts: the organisation, the tenant
   with `account_kind = 'personal'` and `admission_basis = 'personal_email'`, the person, their
   password, their owner seat) as the cluster superuser — the seed's footing — under an address
   of its own (`sweepPersonalEmail`), so it never meets personal.spec.ts's Deniz. `removePersonal`
   takes it away: it finds a personal account by its waitlist entry OR by its one member. */
import 'dotenv/config'
import { randomBytes } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import postgres from 'postgres'

import { PASSWORD } from './auth'

type Sql = ReturnType<typeof postgres>

export const PERSONAL = {
  name: 'Deniz Kaya',
  /** A valid T.C. identity number per project (domain/identity/tr-id.ts checks its digits). */
  tckn: { en: '10000000146', tr: '20000000114' },
} as const

export function personalEmail(locale: 'en' | 'tr'): string {
  return `deniz.kaya.${locale}@gmail.com`
}

/** The budget sweep's personal seat (see the header): its own address, per locale. */
export function sweepPersonalEmail(locale: 'en' | 'tr'): string {
  return `deniz.sweep.${locale}@gmail.com`
}

function superuser(): Sql {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('e2e/fixtures/personal: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  return postgres(url, { max: 1, prepare: false, onnotice: () => {} })
}

/** The account the approval created for this address, or null before it. */
export async function personalTenantId(email: string): Promise<string | null> {
  const sql = superuser()
  try {
    const rows = await sql<{ id: string }[]>`
      SELECT w.created_org_id::text AS id FROM core.waitlist_entry w WHERE lower(w.email) = lower(${email}) AND w.created_org_id IS NOT NULL`
    return rows[0]?.id ?? null
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** SEC-040's precondition: the applicant confirmed their address (a mail link, in life). */
export async function confirmAddress(email: string): Promise<void> {
  const sql = superuser()
  try {
    const touched = await sql`UPDATE auth."user" SET email_verified = true WHERE lower(email) = lower(${email}) RETURNING id`
    if (touched.length !== 1) throw new Error(`e2e/fixtures/personal: no account for ${email}`)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** A personal account as its approval leaves it (texts pending, T0), for the budget sweep: the
 *  rows `createTenant` writes, plus the person and their password. A leftover from a run that died
 *  before its teardown is removed first. */
export async function createPersonal(locale: 'en' | 'tr'): Promise<{ email: string; tenantId: string }> {
  const email = sweepPersonalEmail(locale)
  await removePersonal(email)
  const passwordHash = await hashPassword(PASSWORD)
  // `p-` and eight hex digits, as `personalSlug()` makes one (lib/actions/auth/create-tenant.ts).
  const slug = `p-${randomBytes(4).toString('hex')}`
  const sql = superuser()
  try {
    return (await sql.begin(async (tx) => {
      const t = tx as unknown as Sql
      await t`SELECT set_config('app.env', 'dev', true)`
      const [org] = await t<{ id: string }[]>`
        INSERT INTO auth.organization (name, slug, created_at) VALUES (${PERSONAL.name}, ${slug}, ops.now()) RETURNING id::text AS id`
      await t`
        INSERT INTO core.tenant (id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency, registered_address,
                                 primary_timezone, account_kind, admission_basis, created_at)
        VALUES (${org.id}, ${slug}, ${PERSONAL.name}, 'customer', 'T0'::core.kyb_tier, 'TR', 'TR',
                ${t.json({ line1: 'Moda Cd. 1', city: 'İstanbul', country: 'TR' })}, 'Europe/Istanbul',
                'personal'::core.account_kind, 'personal_email', ops.now())`
      const [user] = await t<{ id: string }[]>`
        INSERT INTO auth."user" (name, email, email_verified, status, locale, created_at, updated_at)
        VALUES (${PERSONAL.name}, ${email}, true, 'active', ${locale}, ops.now(), ops.now()) RETURNING id::text AS id`
      await t`
        INSERT INTO auth.account (account_id, provider_id, user_id, password, created_at, updated_at)
        VALUES (${user.id}, 'credential', ${user.id}, ${passwordHash}, ops.now(), ops.now())`
      await t`INSERT INTO auth.member (organization_id, user_id, role, created_at) VALUES (${org.id}, ${user.id}, 'owner', ops.now())`
      return { email, tenantId: org.id }
    })) as { email: string; tenantId: string }
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** Everything the journey made for this address: the account, its person, its entry, its mail. */
export async function removePersonal(email: string): Promise<void> {
  const sql = superuser()
  try {
    await sql.begin(async (tx) => {
      const t = tx as unknown as Sql
      await t`SET LOCAL session_replication_role = replica`
      const tenants = await t<{ id: string }[]>`
        SELECT created_org_id::text AS id FROM core.waitlist_entry WHERE lower(email) = lower(${email}) AND created_org_id IS NOT NULL
        UNION
        SELECT m.organization_id::text AS id FROM auth.member m
          JOIN auth."user" u ON u.id = m.user_id
          JOIN core.tenant tn ON tn.id = m.organization_id
         WHERE lower(u.email) = lower(${email}) AND tn.account_kind = 'personal'`
      const tables = await t<{ q: string }[]>`
        SELECT format('%I.%I', c.table_schema, c.table_name) AS q
          FROM information_schema.columns c
          JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name AND tb.table_type = 'BASE TABLE'
         WHERE c.column_name = 'tenant_id'
           AND c.table_schema IN ('core', 'register', 'desk', 'market', 'compliance', 'ledger', 'ops')`
      for (const { id } of tenants) {
        for (const { q } of tables) await t.unsafe(`DELETE FROM ${q} WHERE tenant_id = $1`, [id])
        await t`DELETE FROM ops.audit_chain_head WHERE chain_key = ${id}`
        await t`DELETE FROM mock.blob WHERE storage_key LIKE ${`own-account/${id}/%`}`
        await t`DELETE FROM auth.member WHERE organization_id = ${id}`
        await t`DELETE FROM core.tenant WHERE id = ${id}`
        await t`DELETE FROM auth.organization WHERE id = ${id}`
      }
      await t`DELETE FROM core.waitlist_entry WHERE lower(email) = lower(${email})`
      await t`DELETE FROM ops.outbox_message WHERE lower(to_address) = lower(${email})`
      const users = await t<{ id: string }[]>`SELECT id::text AS id FROM auth."user" WHERE lower(email) = lower(${email})`
      for (const u of users) {
        await t`DELETE FROM auth.session WHERE user_id = ${u.id}`
        await t`DELETE FROM auth.account WHERE user_id = ${u.id}`
        await t`DELETE FROM auth.member WHERE user_id = ${u.id}`
        await t`DELETE FROM auth."user" WHERE id = ${u.id}`
      }
    })
  } finally {
    await sql.end({ timeout: 5 })
  }
}
