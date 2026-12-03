/* Creating an organisation that is not a customer — the bootstrap door (Round 3 · Stage 6; plan
   "make it real" Part 4d).

   ONLY CUSTOMERS COULD BE MADE IN THE PRODUCT. `createTenant()` (ADR-11) is the one door into an
   organisation, and until this stage every caller of it was the waitlist approval, which makes a
   customer. A provider's portal, the regulator's reader and the index administrator existed only
   because the seed wrote them, and an empty database had no operating organisation at all — so no
   ops admin, so nobody who could make one. This module is the service both callers share:

     · Admin › Organisations › "Create organisation" (`createOrgAction`, lib/actions/admin/orgs.ts):
       an ops admin, after a fresh "Confirm it's you", makes a provider, a regulator, or the index
       administrator (only while there is none);
     · `pnpm te org create --type te_staff --name "…" --first <email>` (scripts/te.ts): the very first
       operating organisation, on a database that has no staff seat yet (docs/delivery.md).

   THE RULES, IN THE ORDER THEY ARE ASKED.
     1. The type is one of the four non-customer types. A customer comes through the waitlist.
     2. The operating organisation and the index administrator are one each (0004's partial unique
        indexes `tenant_one_te_staff` / `tenant_one_benchmark_admin`): `staff_org_exists` /
        `index_org_exists`. Asked first so the answer is a sentence, and caught again from the
        index's 23505 so two concurrent creates still meet the same refusal.
     3. The first person already has an account (`first_person_no_account`) — an invitation is not
        something app_staff can write (0022), and an organisation nobody can sign in to is worse
        than none. A suspended account is not one either.
     4. The first person holds no seat anywhere yet (`first_person_has_seat`). A staff or index seat
        must be the person's only kind of seat (0104); a provider's or regulator's first person is
        a fresh account by the same rule, which keeps "who is this organisation's first person"
        answerable. A race past the check meets 0104's trigger, whose `barrier_membership:` message
        is `org_type_exclusivity`.
     5. `createTenant({ reason: 'staff_created', ownerRole: ownerRoleFor(type) })` in one transaction;
        its `after` step activates a waitlisted account and closes that person's open waitlist
        entry (decided, with the organisation it became), so the applicant's row leaves
        Compliance's queue in the same commit.
     6. The person is told in their language: `waitlist.approved`, whose link is sign-in.

   NOT "use server": a service the action and the CLI call, never an endpoint. */
import type { OrgType } from '@/domain/enums'
import { createTenant, ownerRoleFor, slugify } from '@/lib/actions/auth/create-tenant'
import { appUrl } from '@/lib/auth/server'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'

/** The organisation types made here. A customer is admitted through the waitlist (ADR-11). */
export const STAFF_CREATED_ORG_TYPES = ['provider', 'regulator_readonly', 'benchmark_admin', 'te_staff'] as const satisfies readonly OrgType[]
export type StaffCreatedOrgType = (typeof STAFF_CREATED_ORG_TYPES)[number]

/** The refusals this door answers with — the same bytes as components/admin/refusals.ts. */
export type OrgCreateRefusal = 'staff_org_exists' | 'index_org_exists' | 'first_person_no_account' | 'first_person_has_seat' | 'org_type_exclusivity'

export class OrgCreateRefused extends Error {
  readonly code: OrgCreateRefusal
  readonly detail?: string
  constructor(code: OrgCreateRefusal, detail?: string) {
    super(code)
    this.name = 'OrgCreateRefused'
    this.code = code
    this.detail = detail
  }
}

export type CreateStaffOrgInput = {
  orgType: StaffCreatedOrgType
  /** The organisation's name, as people will read it. */
  name: string
  /** The first person's email; they must already have an account. */
  firstEmail: string
  /** Who decided: the ops admin, or null for the operator CLI. */
  decidedBy: string | null
  /** Country of residence and registration, ISO 3166 alpha-2. */
  jurisdiction: string
}

export type CreatedStaffOrg = {
  organizationId: string
  slug: string
  orgType: StaffCreatedOrgType
  firstUserId: string
  /** Whether a waitlist entry of the first person's was closed by this act. */
  waitlistClosed: boolean
  /** Whether the account was waitlisted and is active now. */
  activated: boolean
}

/** The single organisation a type allows, and its refusal; null for a type that has many. */
function singleton(orgType: StaffCreatedOrgType): OrgCreateRefusal | null {
  if (orgType === 'te_staff') return 'staff_org_exists'
  if (orgType === 'benchmark_admin') return 'index_org_exists'
  return null
}

/** The Postgres error under a Drizzle error (kept as `cause`), or the error itself. */
function pgFacts(e: unknown): { code?: string; constraint?: string; message: string } {
  for (const err of [e, typeof e === 'object' && e !== null ? (e as { cause?: unknown }).cause : undefined]) {
    if (typeof err !== 'object' || err === null) continue
    const { code, constraint_name: constraint, message } = err as { code?: string; constraint_name?: string; message?: string }
    if (code) return { code, constraint, message: message ?? '' }
  }
  return { message: e instanceof Error ? e.message : String(e) }
}

/** A database refusal this door names, lifted; anything else is rethrown by the caller. */
export function orgCreateRefusalFromDb(e: unknown, orgType: StaffCreatedOrgType): OrgCreateRefusal | null {
  const f = pgFacts(e)
  const text = `${f.constraint ?? ''} ${f.message}`
  if (f.code === '23505' && /tenant_one_te_staff|tenant_one_benchmark_admin/.test(text)) return singleton(orgType)
  if (/barrier_membership|org_type_exclusivity/.test(text)) return 'org_type_exclusivity'
  return null
}

/** The time zone a new operating-side organisation starts in: the venue's own for a Turkish one. */
function zoneFor(jurisdiction: string): string {
  return jurisdiction.toUpperCase() === 'TR' ? 'Europe/Istanbul' : 'UTC'
}

export async function createStaffOrg(input: CreateStaffOrgInput): Promise<CreatedStaffOrg> {
  const country = input.jurisdiction.toUpperCase()
  const one = singleton(input.orgType)

  const found = await asStaff(input.decidedBy, async (tx) => {
    const existing = one
      ? await rows<{ id: string }>(tx, raw`select id::text as id from core.tenant where org_type = ${input.orgType}::core.org_type limit 1`)
      : []
    // 0110 (debt #60): app_staff reads no address. The account is found by the address the
    // operator typed (`auth.user_id_by_email`, an id back), and the welcome mail's address is the
    // fenced mail senders' door (`auth.email_for_mail`).
    const people = await rows<{ id: string; name: string | null; email: string; locale: string | null; status: string; seats: number }>(
      tx,
      raw`select u.id::text as id, u.name, auth.email_for_mail(u.id) as email, u.locale, u.status,
                 (select count(*)::int from auth.member m where m.user_id = u.id) as seats
            from auth."user" u
           where u.id = auth.user_id_by_email(${input.firstEmail.trim()})
           limit 1`,
    )
    return { exists: existing.length > 0, person: people[0] ?? null }
  })
  if (one && found.exists) throw new OrgCreateRefused(one)
  const person = found.person
  if (!person) throw new OrgCreateRefused('first_person_no_account')
  if (person.status === 'suspended') throw new OrgCreateRefused('first_person_no_account', 'the account is suspended')
  if (person.seats > 0) throw new OrgCreateRefused('first_person_has_seat')

  let waitlistClosed = false
  let activated = false
  let created
  try {
    created = await createTenant(
      {
        displayName: input.name.trim(),
        slug: slugify(input.name),
        orgType: input.orgType,
        jurisdiction: country,
        taxResidency: country,
        // Country only: the street address is the organisation's to give (lib/actions/auth/create-tenant.ts AddressInput).
        registeredAddress: { country },
        primaryTimezone: zoneFor(country),
        ownerUserId: person.id,
        ownerRole: ownerRoleFor(input.orgType),
        kybTier: 'T0',
        decidedBy: input.decidedBy,
        reason: 'staff_created',
        accountKind: 'company',
      },
      {
        // The person's seats, read again under the lock 0104's trigger takes for every seat write of
        // one person (`auth.member:<user id>`): a seat that arrived since the read above is refused
        // here, by name, and one that tries to arrive now waits for this commit.
        before: async (tx) => {
          await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('auth.member:' || ${person.id}, 0))`)
          const again = await rows<{ n: number }>(tx, raw`select count(*)::int as n from auth.member where user_id = ${person.id}::uuid`)
          if ((again[0]?.n ?? 0) > 0) throw new OrgCreateRefused('first_person_has_seat')
        },
        after: async (tx, made) => {
          const woke = await rows<{ id: string }>(
            tx,
            raw`update auth."user" set status = 'active' where id = ${person.id}::uuid and status = 'waitlisted' returning id::text as id`,
          )
          activated = woke.length > 0
          const closed = await rows<{ id: string }>(
            tx,
            raw`update core.waitlist_entry
                   set approved_at = ops.now(), approved_by = ${input.decidedBy}::uuid, created_org_id = ${made.organizationId}::uuid
                 where lower(email) = lower(${person.email}) and approved_at is null and rejected_at is null
             returning id::text as id`,
          )
          waitlistClosed = closed.length > 0
        },
      },
    )
  } catch (e) {
    if (e instanceof OrgCreateRefused) throw e
    const lifted = orgCreateRefusalFromDb(e, input.orgType)
    if (lifted) throw new OrgCreateRefused(lifted)
    throw e
  }

  const locale = person.locale === 'tr' ? 'tr' : 'en'
  await enqueueOutbox({
    to: person.email,
    template: 'waitlist.approved', // adapters/mock/templates.ts catalogue id
    locale,
    // The person already has an account; the organisation is theirs from now, so the link is sign-in.
    vars: { name: person.name ?? person.email, inviteUrl: `${appUrl()}/${locale}${routes.auth.login}` },
    idempotencyKey: `org_created:${created.organizationId}`,
  })

  return { organizationId: created.organizationId, slug: created.slug, orgType: input.orgType, firstUserId: person.id, waitlistClosed, activated }
}
