/* The people. Every user, every seat, and the four things a seat cannot work without.

   PASSWORDS GO THROUGH BETTER AUTH, never a raw INSERT (critic #35). The hash is scrypt
   with the library's own parameters and envelope; a hand-rolled row would sign in exactly
   once — in the seed's own test — and then fail for the founder in front of an audience.
   `hashPassword` from `better-auth/crypto` is the same function `signUpEmail` calls, which
   lets the seed keep running on one migrator connection and still produce a credential
   Better Auth will verify.

   Four things beyond the seat itself, each because something refuses without it:
     · `core.trading_prohibition_record` for every staff and index seat — the middleware
       holds a session whose record is older than a year (GOV4).
     · `core.acknowledgement` for every customer — `g_matched` will not match a buyer who
       has not signed the mirror-intermediation ban (ADR-04/ADR-15).
     · `compliance.trusted_payout_account` for every seller — a settlement may only reach a
       destination on the trusted list (08 §6). The FIRST destination needs no second
       approver (08 §6; 0009's `change_four_eyes_id` is NULL on the first account), so no
       four-eyes row is written for it: a change is what needs one.
     · `market.buyer_payment_method` and the NDA acceptance for every buyer — funding on
        consent needs a verified method (ADR-04).

   Plus `market.consent_authority.provider_user_id`, which tenants.ts leaves NULL: a consent
   from a name that is not on the register is "verbal comfort — i.e., nothing" (19 §5), so
   the register has to point at a real account that can sign.

   One pending `core.waitlist_entry` so `/waitlist` and `/compliance/waitlist` both have a
   live row on a fresh database.

   Every address ends in `.example`: this is a fixture, and a credentials table is printed at
   the end so the founder can read one off the screen and sign in as that seat.

   TWO PASSWORDS (FREE-STACK P6 and P8; founder, 19 Oct 2026). The customer, provider and index
   seats share SEED_PASSWORD; the T&E staff and regulator seats (demo-set.ts STAFF_PASSWORD_ORGS)
   share SEED_STAFF_PASSWORD. On this machine both default to today's one local password; on a
   hosted database both come from the shell, judged by db/seed/passwords.ts (the runner judged
   them before connecting), and the table prints their NAMES, never a hosted password. */
import { hashPassword } from 'better-auth/crypto'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { canonicalJson } from '@/domain/audit'
import type { SeedContext } from './index'
import { addressFor, DEPARTMENTS, holdsStaffPassword, seatsFor, WAITLIST_APPLICANT, type DemoSeat } from './demo-set'
import { id } from './ids'
import { passwordLines, seedPasswords, type SeedPasswords } from './passwords'
import { fromEpoch } from './scenario'

export const SEED_NAME = 'auth'

type Seat = DemoSeat

const STAFF_ORGS = new Set(['te-staff'])
const INDEX_ORGS = new Set(['benchmark'])

/** Which acknowledgement kinds a customer has signed. Versions match
 *  components/auth/acknowledgement-versions.ts. */
const CUSTOMER_ACKS = ['finality', 'telemetry_licence', 'marketing_constraints'] as const
const BUYER_ACKS = ['mirror_intermediation_ban'] as const

/* The demo set's markets (Stage 3): Northwind and Anadolu Enerji sell; Anadolu Enerji and
   Bosphorus buy (Bosphorus also sells, alone — its owner holds both grants). The personal
   account signs nothing yet: its binding texts are pending (lib/auth/personal-texts.ts), so it
   carries no acknowledgement, payout account or payment method — what an approved personal
   account carries the day it is approved. */
const SELLER_ORGS = ['northwind', 'anadolu-enerji', 'bosphorus']
const BUYER_ORGS = ['anadolu-enerji', 'bosphorus']
const CUSTOMER_ORGS = ['northwind', 'anadolu-enerji', 'bosphorus']

/** The personal account's person (0049): a valid T.C. identity number (domain/identity/tr-id.ts
 *  checks its digits; e2e's own personal accounts use 1… and 2…, this one 3…), the own-account
 *  statement signed at v1 (OWN_ACCOUNT_VERSION), and the identity check passed — T1. */
const PERSONAL = {
  org: 'personal-tr',
  seat: 'personal-tr-owner',
  legalName: 'Nilay Aksoy',
  dateOfBirth: '1991-04-23',
  tckn: '34512678938',
} as const

/** The own-account statement's Turkish text, as the person read it (messages/tr/onboarding.json). */
function ownAccountText(): string {
  const m = JSON.parse(readFileSync(join(process.cwd(), 'messages', 'tr', 'onboarding.json'), 'utf8')) as { kyb: { personal: { ownAccount: string } } }
  return m.kyb.personal.ownAccount
}

export async function seed(ctx: SeedContext): Promise<void> {
  const { sql, log } = ctx
  // Judged for the migrator URL's host (db/seed/passwords.ts); db/seed/index.ts refused a bad pair before connecting.
  const passwords = seedPasswords()
  const passwordHash = await hashPassword(passwords.seat)
  const staffPasswordHash = passwords.staff === passwords.seat ? passwordHash : await hashPassword(passwords.staff)
  const SEATS: readonly Seat[] = seatsFor(ctx.scenario)

  // ── users and seats ─────────────────────────────────────────────────────
  for (const seat of SEATS) {
    const userId = id(`user:${seat.key}`)
    const orgId = id(`tenant:${seat.org}`)
    const email = addressFor(seat)

    await sql.begin(async (tx) => {
      await tx`
        INSERT INTO auth."user" (id, name, email, email_verified, status, locale, role, created_at, updated_at)
        VALUES (${userId}, ${seat.name}, ${email}, true, 'active', ${seat.locale ?? 'en'},
                ${seat.role === 'ops_admin' ? 'ops_admin' : 'viewer'}, ${fromEpoch(-400)}, ${fromEpoch(-400)})
        ON CONFLICT (id) DO NOTHING
      `
      // Better Auth stores the credential on `auth.account` with provider_id 'credential'.
      // SECURITY-R1 SEC-048 (fix round): a re-seed never overwrites a password. A seeded person
      // who changed theirs keeps it; `pnpm db:reset` (truncate first) is how the demo ones return.
      await tx`
        INSERT INTO auth.account (id, account_id, provider_id, user_id, password, created_at, updated_at)
        VALUES (${id(`account:${seat.key}`)}, ${userId}, 'credential', ${userId}, ${holdsStaffPassword(seat) ? staffPasswordHash : passwordHash},
                ${fromEpoch(-400)}, ${fromEpoch(-400)})
        ON CONFLICT (id) DO NOTHING
      `
      // A Trader, a Seller or a Buyer seat is an owner's to give (0106/0107); the migrator — this
      // seed — is exempt, and writes the seat directly.
      await tx`
        INSERT INTO auth.member (id, organization_id, user_id, role, created_at)
        VALUES (${id(`member:${seat.key}`)}, ${orgId}, ${userId}, ${seat.role}, ${fromEpoch(-400)})
        ON CONFLICT (id) DO NOTHING
      `
    })

    for (const tag of seat.tags ?? []) {
      await sql`
        INSERT INTO core.staff_tag (tenant_id, user_id, tag, added_at)
        VALUES (${orgId}, ${userId}, ${tag}, ${fromEpoch(-400)})
        ON CONFLICT DO NOTHING
      `
    }
  }
  const coverage = SEATS.filter((s) => s.key.startsWith('coverage-')).length
  log(`  auth: ${SEATS.length - coverage} people and seats${coverage ? ` + ${coverage} coverage seats (scenario ${ctx.scenario})` : ''} (${passwords.staff === passwords.seat ? 'one password' : 'two passwords: the T&E staff and regulator seats have their own'}, below)`)

  // ── GOV4 · the trading prohibition, for every staff and index seat ──────
  const prohibited = SEATS.filter((s) => STAFF_ORGS.has(s.org) || INDEX_ORGS.has(s.org))
  for (const seat of prohibited) {
    await sql`
      INSERT INTO core.trading_prohibition_record (id, user_id, tenant_id, signed_at, reaffirmed_at)
      VALUES (${id(`prohibition:${seat.key}`)}, ${id(`user:${seat.key}`)}, ${id(`tenant:${seat.org}`)},
              ${fromEpoch(-380)}, ${fromEpoch(-30)})
      ON CONFLICT (user_id, tenant_id, signed_at) DO NOTHING
    `
  }
  log(`  auth: ${prohibited.length} trading prohibition records, all reaffirmed inside the year (GOV4)`)

  // ── D7 · "Just me": Bosphorus's one person signs and buys (0105, sole_member) ──
  /* The sole member's first grants, given to themselves when the account opened (0105 D7):
     the only member, an owner, once per account. The migrator is exempt from "inside the
     approval transaction" only. INSERT … WHERE NOT EXISTS, not ON CONFLICT: the trigger is
     BEFORE INSERT and would refuse a second `sign` before the conflict were ever detected, so
     a re-seed must not reach it at all. */
  const SEEDED_GRANTS: { seat: string; authority: 'sign' | 'buy' }[] = [
    { seat: 'bosphorus-owner', authority: 'sign' },
    { seat: 'bosphorus-owner', authority: 'buy' },
  ]
  /* GATE ONLY (SEED_SCENARIO=gate; the e2e database). The personal account's one person gets the
     grants approval gives every personal account (lib/actions/auth/sole-member.ts: "implicit for a
     personal account"), so she can buy in the gate's intra-group exhibit (db/seed/transfers.ts).
     The founder's demo keeps her texts pending: walkthrough and default write none. */
  const GATE_GRANTS: { seat: string; authority: 'sign' | 'buy' }[] = [
    { seat: 'personal-tr-owner', authority: 'sign' },
    { seat: 'personal-tr-owner', authority: 'buy' },
  ]
  for (const g of ctx.scenario === 'gate' ? [...SEEDED_GRANTS, ...GATE_GRANTS] : SEEDED_GRANTS) {
    const seat = SEATS.find((s) => s.key === g.seat)
    if (!seat) continue
    const grantId = id(`grant:${g.seat}:${g.authority}`)
    await sql`
      INSERT INTO core.member_grant (id, tenant_id, user_id, authority, granted_by, granted_at, basis)
      SELECT ${grantId}, ${id(`tenant:${seat.org}`)}, ${id(`user:${g.seat}`)},
             ${g.authority}, ${id(`user:${g.seat}`)}, ${fromEpoch(-300)}, 'sole_member'
       WHERE NOT EXISTS (SELECT 1 FROM core.member_grant WHERE id = ${grantId})
    `
  }
  log(`  auth: ${SEEDED_GRANTS.length} sole-member grants (Bosphorus's owner signs and buys alone; 0105 D7)${ctx.scenario === 'gate' ? `, + ${GATE_GRANTS.length} for the personal account (gate)` : ''}`)

  // ── 19 §5 · the consent authority points at a real account ─────────────
  const AUTHORITY_USER: Record<string, string> = { azure: 'provider-azure-authority' }
  for (const [authority, userKey] of Object.entries(AUTHORITY_USER)) {
    await sql`
      UPDATE market.consent_authority
         SET provider_user_id = ${id(`user:${userKey}`)}
       WHERE id = ${id(`consent_authority:${authority}`)}
    `
  }
  log(`  auth: ${Object.keys(AUTHORITY_USER).length} consent authority bound to its provider account (19 §5)`)

  // ── ADR-15 · acknowledgements, per company customer ────────────────────
  let acks = 0
  for (const org of CUSTOMER_ORGS) {
    const signer = SEATS.find((s) => s.org === org && s.role === 'owner')
    if (!signer) continue
    const kinds: string[] = [...CUSTOMER_ACKS, ...(BUYER_ORGS.includes(org) ? BUYER_ACKS : [])]
    for (const kind of kinds) {
      await sql`
        INSERT INTO core.acknowledgement (id, tenant_id, kind, version, signed_by, signed_at, ip)
        VALUES (${id(`ack:${org}:${kind}`)}, ${id(`tenant:${org}`)}, ${kind}::core.acknowledgement_kind,
                'v1', ${id(`user:${signer.key}`)}, ${fromEpoch(-200)}, '203.0.113.10'::inet)
        ON CONFLICT (tenant_id, kind, version) DO NOTHING
      `
      acks++
    }
  }
  log(`  auth: ${acks} acknowledgements (finality · telemetry licence · marketing constraints; buyers also the mirror-intermediation ban)`)

  // ── 08 §6 · a trusted payout destination per seller ───────────────────
  /* THE FIRST ACCOUNT CARRIES NO FOUR-EYES ROW (Wave 0, 24 Sep 2026): the account is what
     onboarding's own first add writes — `change_four_eyes_id` NULL; a CHANGE is what needs a
     second approver (db/seed/compliance.ts's pending Northwind change). */
  for (const org of SELLER_ORGS) {
    await sql`
      INSERT INTO compliance.trusted_payout_account
        (id, tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, added_at, verified_at, active, change_four_eyes_id)
      SELECT ${id(`payout:${org}`)}, t.id, ${`acct_${org}`}, t.display_name, t.jurisdiction,
             ${fromEpoch(-188)}, ${fromEpoch(-187)}, true, NULL
        FROM core.tenant t WHERE t.id = ${id(`tenant:${org}`)}
      ON CONFLICT (tenant_id, processor_external_account_ref) DO NOTHING
    `
  }
  log(`  auth: ${SELLER_ORGS.length} trusted payout destinations, the first per seller — no second approver (08 §6)`)

  // ── ADR-04 · buyers can fund ───────────────────────────────────────────
  for (const org of BUYER_ORGS) {
    await sql`
      INSERT INTO market.buyer_payment_method (id, tenant_id, processor_ref, brand, last4, verified_at, active, added_at)
      VALUES (${id(`payment_method:${org}`)}, ${id(`tenant:${org}`)}, ${`pm_${org}`}, 'card', '4242',
              ${fromEpoch(-150)}, true, ${fromEpoch(-151)})
      ON CONFLICT (id) DO NOTHING
    `
  }
  log(`  auth: ${BUYER_ORGS.length} verified buyer payment methods`)

  // ── 0107 · Anadolu Enerji's departments, and who works in which ────────
  /* Written as the migrator, exempt from 0107's "an owner or admin of the company" person check
     only: the department is still a live one of a customer company, and each person still holds
     a seat there. Creating the first department is what makes the company's experience
     "Departments" (lib/ui/audience.ts experienceOf — derived, never stored). */
  for (const d of DEPARTMENTS) {
    await sql`
      INSERT INTO core.department (id, tenant_id, name, created_at)
      VALUES (${id(`department:${d.org}:${d.key}`)}, ${id(`tenant:${d.org}`)}, ${d.name}, ${fromEpoch(-200)})
      ON CONFLICT (id) DO NOTHING
    `
  }
  const placed = SEATS.filter((s) => s.department)
  for (const seat of placed) {
    await sql`
      INSERT INTO core.member_department (tenant_id, user_id, department_id)
      VALUES (${id(`tenant:${seat.org}`)}, ${id(`user:${seat.key}`)}, ${id(`department:${seat.org}:${seat.department}`)})
      ON CONFLICT (tenant_id, user_id) DO NOTHING
    `
  }
  log(`  auth: ${DEPARTMENTS.length} departments, ${placed.length} people placed in one (0107)`)

  // ── 0049 / 0908 · the personal account: its person, the statement, the identity check ──
  /* What a personal account looks like once its identity check has passed: "Your details"
     complete, the own-account statement signed at the version in force (J29), and a cleared T1
     check of a PERSON (0908: subject_kind follows the account's kind on insert). Its binding
     texts stay unsigned — pending counsel (lib/auth/personal-texts.ts) — as every personal
     account's are today. INSERT … WHERE NOT EXISTS: 0908's duplicate flag and 0009's tier
     trigger are BEFORE INSERT, so a re-seed does not reach them. */
  const personalTenant = id(`tenant:${PERSONAL.org}`)
  if (SEATS.some((s) => s.key === PERSONAL.seat)) {
    // The statement as lib/actions/onboarding/kyb.ts `declareOwnAccountAction` stores it: the
    // canonical JSON of the text the person read (Turkish, messages/tr/onboarding.json) at v1.
    const ownAccountDoc = id(`document:own_account:${PERSONAL.org}`)
    const body = canonicalJson({
      kind: 'own_account_statement',
      version: 'v1',
      locale: 'tr',
      text: ownAccountText(),
      tenantId: personalTenant,
      signedBy: id(`user:${PERSONAL.seat}`),
      signedByName: PERSONAL.legalName,
    })
    const bytes = Buffer.from(body, 'utf8')
    const sha = createHash('sha256').update(bytes).digest('hex')
    const storageKey = `own-account/${personalTenant}/v1/${id(`user:${PERSONAL.seat}`)}.json`
    await sql`
      INSERT INTO mock.blob (storage_key, bytes, mime, sha256, byte_size, created_at)
      VALUES (${storageKey}, ${bytes}, 'application/json', ${sha}, ${bytes.byteLength}, ${fromEpoch(-120)})
      ON CONFLICT (storage_key) DO NOTHING
    `
    await sql`
      INSERT INTO core.document (id, tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
      VALUES (${ownAccountDoc}, ${personalTenant}, 'own_account_statement', ${storageKey}, ${sha}, ${bytes.byteLength}, 'application/json',
              ${id(`user:${PERSONAL.seat}`)}, ${fromEpoch(-120)})
      ON CONFLICT (id) DO NOTHING
    `
    await sql`
      INSERT INTO core.personal_identity
        (tenant_id, legal_name, date_of_birth, nationality, residence, tax_id_scheme, tax_id,
         own_account_declared_at, own_account_version, own_account_document_id, created_at, updated_at)
      SELECT ${personalTenant}, ${PERSONAL.legalName}, ${PERSONAL.dateOfBirth}::date, 'TR', 'TR', 'tr_tckn', ${PERSONAL.tckn},
             ${fromEpoch(-120)}, 'v1', ${ownAccountDoc}, ${fromEpoch(-121)}, ${fromEpoch(-120)}
       WHERE NOT EXISTS (SELECT 1 FROM core.personal_identity WHERE tenant_id = ${personalTenant})
    `
    const checkId = id(`kyb:${PERSONAL.org}:t1`)
    await sql`
      INSERT INTO compliance.kyb_check
        (id, tenant_id, tier_requested, tier_granted, status, vendor_ref, checked_at, expires_at,
         id_document_kind, id_document_country, identity_checked_at, liveness_consent_at, video_liveness_at, created_at)
      SELECT ${checkId}, ${personalTenant}, 'T1', 'T1', 'cleared', 'mock-kyc-personal-tr', ${fromEpoch(-118)}, ${fromEpoch(247)},
             'national_id', 'TR', ${fromEpoch(-118)}, ${fromEpoch(-119)}, ${fromEpoch(-119)}, ${fromEpoch(-120)}
       WHERE NOT EXISTS (SELECT 1 FROM compliance.kyb_check WHERE id = ${checkId})
    `
    log('  auth: the personal account — details complete, own-account statement v1, identity check passed (T1)')
  }

  // ── one live waitlist application ──────────────────────────────────────
  const applicantId = id('user:waitlist-applicant')
  await sql.begin(async (tx) => {
    await tx`
      INSERT INTO auth."user" (id, name, email, email_verified, status, locale, created_at, updated_at)
      VALUES (${applicantId}, ${WAITLIST_APPLICANT.name}, ${WAITLIST_APPLICANT.email}, false, 'waitlisted', 'en',
              ${fromEpoch(-3)}, ${fromEpoch(-3)})
      ON CONFLICT (id) DO NOTHING
    `
    await tx`
      INSERT INTO auth.account (id, account_id, provider_id, user_id, password, created_at, updated_at)
      VALUES (${id('account:waitlist-applicant')}, ${applicantId}, 'credential', ${applicantId}, ${passwordHash},
              ${fromEpoch(-3)}, ${fromEpoch(-3)})
      ON CONFLICT (id) DO NOTHING
    `
    await tx`
      INSERT INTO core.waitlist_entry (id, email, company, corporate_domain, jurisdiction, note, requested_at)
      VALUES (${id('waitlist:cartwright')}, ${WAITLIST_APPLICANT.email}, ${WAITLIST_APPLICANT.company},
              'cartwright.example', 'GB', 'jurisdiction=GB', ${fromEpoch(-3)})
      ON CONFLICT (email) DO UPDATE
         SET company = excluded.company,
             corporate_domain = excluded.corporate_domain,
             jurisdiction = excluded.jurisdiction
    `
  })
  // The entity screen the waitlist page reads (08 §2.1 T0: the entity is screened before
  // anyone decides).
  await sql`
    INSERT INTO compliance.sanctions_screen (id, tenant_id, subject_type, subject_ref, lists, result, screened_at)
    VALUES (${id('screen:waitlist:cartwright')}, NULL, 'org', ${id('waitlist:cartwright')},
            ARRAY['OFAC','EU','UK','UN','TR_6415','TR_7262','BIS']::compliance.sanctions_list[],
            'clear', ${fromEpoch(-3)})
    ON CONFLICT (id) DO NOTHING
  `
  log('  auth: one pending waitlist application, entity screen clear')

  printCredentials(log, SEATS, passwords)
}

function printCredentials(log: (s: string) => void, seats: readonly Seat[], passwords: SeedPasswords): void {
  const orgs = [...new Set(seats.map((s) => s.org))]
  log('')
  log('  ┌─ seeded credentials ──────────────────────────────────────────────────────────')
  for (const line of passwordLines(passwords)) log(`  │ ${line}`)
  for (const org of orgs) {
    log(`  │`)
    log(`  │ ${org}`)
    for (const seat of seats.filter((s) => s.org === org)) {
      log(`  │   ${addressFor(seat).padEnd(46)} ${seat.role.padEnd(22)} ${seat.name}`)
    }
  }
  log('  │')
  log('  │ waitlisted (no organisation yet)')
  log(`  │   ${WAITLIST_APPLICANT.email.padEnd(46)} ${'—'.padEnd(22)} ${WAITLIST_APPLICANT.name}`)
  log('  └───────────────────────────────────────────────────────────────────────────────')
  log('')
}
