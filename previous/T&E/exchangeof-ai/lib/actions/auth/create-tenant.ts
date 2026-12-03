/* `createTenant()` — the only way an organisation comes into existence.

   ADR-11. Better Auth is configured with `allowUserToCreateOrganization: false`, so there
   is exactly one door, and this is it: waitlist approval, an invitation that opens a new
   organisation, or the seed. The reason is not ceremony. `core.tenant` carries five NOT
   NULL columns — org_type, jurisdiction, tax_residency, registered_address,
   primary_timezone — that decide the settlement currency (20 §7), the sanctions lists
   screened against (08 §2.1) and when the Monday digest fires. A signup form cannot supply
   any of them honestly, and a venue whose admission story is "somebody decided" (09 §6(d))
   cannot have an organisation that nobody decided on.

   The two rows are written in ONE transaction: `auth.organization` and `core.tenant` share
   an id, and half of that pair is worse than neither.

   This module is not `"use server"`: it is a service the actions call, not an endpoint. */
import { randomUUID } from 'node:crypto'
import { z } from 'zod'

import type { KybTier, OrgType } from '@/domain/enums'
import { hasControlCharacter } from '@/domain/identity/names'
import type { Role } from '@/lib/auth/roles'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, raw, type Tx } from '@/lib/queries/auth/sql'

/* The registered address, as far as it is known at the moment the organisation is created.

   `country` is the one line that is always known and the only one that decides anything at
   T0: residency settles the invoicing entity (03 §4) and the settlement-currency rule
   (20 §7), and the applicant declares it on the signup form (product.md §1.1 — "corporate
   email, password, org name, country"). The street address is NOT known then. Nobody has
   it: the applicant was not asked for it, and the approver cannot verify it at T0, where
   the entity is unverified by definition (08 §2.1 — T0 is a corporate domain and a DNS
   proof, nothing more). It is collected from the organisation itself at
   `/onboarding/profile` (lib/actions/onboarding/profile.ts), which is where
   `lib/queries/auth/onboarding.ts` already refuses to mark the profile step complete
   without `line1` — and `submitKybTierAction` now refuses to open a KYB case while it is
   missing, so nothing climbs off T0 on a declaration-only address.

   Making the approver type a street address they cannot verify was the alternative, and it
   is how `/compliance/waitlist` dead-ended: the form asked for four particulars it had no
   source for, the click posted them empty, zod answered `invalid`, and the page said
   nothing (WAVE3-FIX items 3 and 4). */
export const AddressInput = z.object({
  line1: z.string().min(1).optional(),
  line2: z.string().optional(),
  city: z.string().min(1).optional(),
  postalCode: z.string().min(1).optional(),
  country: z.string().length(2),
})

export const CreateTenantInput = z.object({
  /** Mailed on every consent letter and invitation in the organisation's name (SECURITY-R1
   *  SEC-039): no line break, no control character, whoever the caller is. */
  displayName: z.string().min(2).max(200).refine((s) => !hasControlCharacter(s), 'must not contain a line break or a control character'),
  slug: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, 'a slug is lower-case letters, digits and hyphens'),
  orgType: z.enum(['customer', 'provider', 'te_staff', 'benchmark_admin', 'regulator_readonly']),
  jurisdiction: z.string().length(2),
  taxResidency: z.string().length(2),
  registeredAddress: AddressInput,
  primaryTimezone: z.string().min(1).default('UTC'),
  registrationNumber: z.string().optional(),
  corporateDomain: z.string().optional(),
  /** When control of `corporateDomain` was proved (SECURITY-R1 SEC-040): the waitlist entry's
   *  `domain_dns_proof_at`, carried onto the organisation it becomes. Absent: never proved. */
  domainDnsProofAt: z.string().nullable().optional(),
  /** The first seat. Every organisation has an owner-equivalent from the first second. */
  ownerUserId: z.string().uuid(),
  ownerRole: z.string().default('owner'),
  /** Only a customer climbs tiers (`tenant_tier_is_for_customers` CHECK). */
  kybTier: z.enum(['T0', 'T1', 'T2', 'T3']).default('T0'),
  /** Who decided. Null only for the seed. */
  decidedBy: z.string().uuid().nullable().default(null),
  /** `staff_created`: Admin › Organisations › Create organisation, or `pnpm te org create` for the
   *  very first operating organisation (Round 3 · Stage 6; lib/actions/admin/org-create.ts). */
  reason: z.enum(['waitlist_approval', 'invitation', 'seed', 'staff_created']),
  /** 0048 (DECISIONS-SPEC D6): who the account is for. Fixed at creation — the column refuses
   *  any later change (`account_kind_fixed`) — so it is written here or never. Only a customer
   *  can be personal (the CHECK). */
  accountKind: z.enum(['company', 'personal']).default('company'),
  /** 0048 (D9): how the account was admitted — `domain_proof`, `representative_check`,
   *  `personal_email` (waitlist approval), `invitation`, `seed`. Absent: not recorded. */
  admissionBasis: z.enum(['domain_proof', 'representative_check', 'personal_email', 'invitation', 'seed']).optional(),
})

export type CreateTenantArgs = z.input<typeof CreateTenantInput>

export type CreatedTenant = { organizationId: string; slug: string; orgType: OrgType; kybTier: KybTier; memberId: string }

/* THE DECISION AND THE ORGANISATION COMMIT TOGETHER (SECURITY-R1 SEC-040).

   A door that creates an organisation from something else — a waitlist entry — has to mark
   that something as used in the SAME transaction, or two approvals read "undecided" at the
   same moment and both create a tenant. `hooks.before` runs first inside the transaction (take
   the locks, re-read what the decision rests on, refuse by throwing — nothing is written);
   `hooks.after` runs last, with the new ids (stamp the entry, activate the applicant). A throw
   from either rolls the whole organisation back. */
export type CreateTenantHooks = {
  before?: (tx: Tx) => Promise<void>
  after?: (tx: Tx, created: { organizationId: string; memberId: string }) => Promise<void>
}

/* THE SLUG IS NEVER WHY AN APPROVAL FAILS (SECURITY-R2 SEC2-034, 26 Sep 2026).

   `slugify(displayName)` is deterministic and `slug` is UNIQUE on both rows, so the second
   applicant whose name slugified the same — "Ömer Yazılım" after "Omer Yazilim" — met a 23505
   that surfaced as a generic `action_failed`, and could not be approved at all. Now:
     · a PERSONAL account's slug is `p-<8 hex>`: opaque, and never the person's name (a slug
       travels into exports and support conversations);
     · a company keeps its readable slug, and a taken one is retried with a random suffix, up to
       SLUG_ATTEMPTS times. The whole transaction is retried — the unique violation aborted it —
       so `hooks.before` takes its locks and re-reads again, as it must. */
const SLUG_ATTEMPTS = 5

/** An opaque slug for a personal account: `p-` and eight hex digits. */
export function personalSlug(): string {
  return `p-${randomUUID().replace(/-/g, '').slice(0, 8)}`
}

/** A taken company slug, with a random suffix; still inside the slug rule and its 64 characters. */
function suffixedSlug(base: string): string {
  return `${base.slice(0, 55).replace(/-+$/, '')}-${randomUUID().replace(/-/g, '').slice(0, 6)}`
}

/** SQLSTATE 23505 on a slug: the organisation's or the tenant's. Drizzle keeps the Postgres
 *  error as `cause`, so both are read. */
function isSlugTaken(e: unknown): boolean {
  for (const err of [e, typeof e === 'object' && e !== null ? (e as { cause?: unknown }).cause : undefined]) {
    if (typeof err !== 'object' || err === null) continue
    const { code, constraint_name: constraint, message } = err as { code?: string; constraint_name?: string; message?: string }
    if (code === '23505' && `${constraint ?? ''} ${message ?? ''}`.includes('slug')) return true
  }
  return false
}

export async function createTenant(args: CreateTenantArgs, hooks: CreateTenantHooks = {}): Promise<CreatedTenant> {
  const input = CreateTenantInput.parse(args)
  if (input.orgType !== 'customer' && input.kybTier !== 'T0') {
    throw new Error(`createTenant: only a customer climbs KYB tiers (core.tenant CHECK); got ${input.orgType} at ${input.kybTier}`)
  }

  const organizationId = randomUUID()
  const memberId = randomUUID()
  const personal = input.accountKind === 'personal'
  let slug = personal ? personalSlug() : input.slug

  for (let attempt = 1; ; attempt++) {
    try {
      await asStaff(input.decidedBy, async (tx) => {
        if (hooks.before) await hooks.before(tx)
        await tx.execute(raw`
          insert into auth.organization (id, name, slug)
          values (${organizationId}::uuid, ${input.displayName}, ${slug})
        `)
        await tx.execute(raw`
          insert into core.tenant (
            id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency,
            registered_address, registration_number, corporate_domain, domain_dns_proof_at, primary_timezone,
            account_kind, admission_basis
          ) values (
            ${organizationId}::uuid, ${slug}, ${input.displayName}, ${input.orgType}::core.org_type,
            ${input.kybTier}::core.kyb_tier, ${input.jurisdiction.toUpperCase()}, ${input.taxResidency.toUpperCase()},
            ${JSON.stringify(input.registeredAddress)}::jsonb, ${input.registrationNumber ?? null},
            ${input.corporateDomain ?? null}, ${input.domainDnsProofAt ?? null}::timestamptz, ${input.primaryTimezone},
            ${input.accountKind}::core.account_kind, ${input.admissionBasis ?? null}
          )
        `)
        // The membership goes through the same trigger the hook mirrors (ADR-09): a seat in
        // both the operating organisation and the index administrator is refused here too.
        await tx.execute(raw`
          insert into auth.member (id, organization_id, user_id, role)
          values (${memberId}::uuid, ${organizationId}::uuid, ${input.ownerUserId}::uuid, ${input.ownerRole})
        `)
        if (hooks.after) await hooks.after(tx, { organizationId, memberId })
      })
      break
    } catch (e) {
      if (attempt >= SLUG_ATTEMPTS || !isSlugTaken(e)) throw e
      log.info('auth.tenant.slug_taken', { attempt })
      slug = personal ? personalSlug() : suffixedSlug(input.slug)
    }
  }

  await writeAudit({
    tenantId: organizationId,
    actorUserId: input.decidedBy,
    action: 'tenant.create',
    resource: `tenant:${organizationId}`,
    meta: {
      reason: input.reason,
      orgType: input.orgType,
      jurisdiction: input.jurisdiction.toUpperCase(),
      taxResidency: input.taxResidency.toUpperCase(),
      kybTier: input.kybTier,
      ownerRole: input.ownerRole,
      domainProven: Boolean(input.domainDnsProofAt),
      accountKind: input.accountKind,
      admissionBasis: input.admissionBasis ?? null,
    },
  })

  log.info('auth.tenant.created', { organizationId, orgType: input.orgType, reason: input.reason })

  return { organizationId, slug, orgType: input.orgType as OrgType, kybTier: input.kybTier as KybTier, memberId }
}

/** A slug from a legal name: what the organisation is called, made addressable. Never in a
 *  URL (ADR-08) — it is for the org switcher, exports and support conversations. */
export function slugify(name: string): string {
  // The Turkish dotless ı has no decomposition, so NFD leaves it and it became a hyphen
  // ("yaz-l-m"); it is an i, as İ already is once its dot is stripped.
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return base.length >= 2 ? base : `org-${randomUUID().slice(0, 8)}`
}

/** The first seat's role for a new organisation of this kind. */
export function ownerRoleFor(orgType: OrgType): Role {
  switch (orgType) {
    case 'customer':
      return 'owner'
    case 'provider':
      return 'account_owner'
    case 'te_staff':
      return 'ops_admin'
    case 'benchmark_admin':
      return 'index_admin'
    case 'regulator_readonly':
      return 'reader'
  }
}
