/* The entity record on /settings/org.

   Every identity field on this form is an event trigger for re-verification (08 §2.1 T2:
   "annual and event-driven on UBO change, payout change, jurisdiction change"): the legal
   name, the registration number, the jurisdiction and residency, the registered address and
   the corporate domain. Changing one does not just save a row — above T0 it re-opens
   know-your-business for what changed, and the tier that was granted against the old facts
   is no longer granted against the new ones. The form says so before the save, and the
   answer (`saved_re_kyb`) says so after.

   SECURITY-R1 SEC-004, 24 Sep 2026 — THE DATABASE OPENS THE CHECKS NOW, NOT THIS FILE.

   This action used to insert the `compliance.kyb_check` itself, for residency, jurisdiction
   and address only — while the onboarding profile rewrote the legal name, registration and
   domain with no check at all, and TM4 compared every payout holder with whatever the row
   said that minute. `core.tenant_identity_rekyb` (db/migrations/0044) opens one pending check
   per event whoever writes the row, and voids the DNS proof when the domain changes; this
   action no longer writes a check of its own. What it adds:

     · a changed identity needs the person to have confirmed it's them in the last ten
       minutes (`requireStepUp`, lib/auth/step-up.ts) — a laptop left open is not the owner;
     · the organisation's own chain records WHICH fields changed and whether KYB re-opened
       (booleans only); the old and new VALUES go to the staff chain, where compliance reviews
       the re-opened check and no tenant reads;
     · the owners and admins are told (`org_identity_changed`, lib/notify/security.ts);
     · the fields are held to domain/identity/names.ts (SEC-039): a legal name is mailed to
       providers' authorities on every consent letter. */
'use server'

import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import type { KybTier } from '@/domain/enums'
import {
  addressIdentity,
  anyIdentityChange,
  identityChanges,
  reKybEvents,
  type TenantIdentity,
} from '@/domain/identity/tenant-identity'
import { addressLine, corporateDomain, countryCode, entityName, postalCode, registrationNumber } from '@/domain/identity/names'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import { requireStepUp } from '@/lib/auth/step-up'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

/** A field the form renders but the person left empty is ABSENT, not the empty string. */
function blank<T extends z.ZodType>(schema: T) {
  return z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), schema.optional())
}

const UpdateOrgInput = z.object({
  displayName: entityName,
  registrationNumber: blank(registrationNumber),
  jurisdiction: countryCode,
  taxResidency: countryCode,
  addressLine1: addressLine,
  addressLine2: blank(addressLine),
  addressCity: addressLine,
  addressPostalCode: postalCode,
  addressCountry: countryCode,
  primaryTimezone: z.string().min(1).max(64),
  corporateDomain: blank(corporateDomain),
  idempotencyKey: z.string().min(8),
})

type TenantRow = {
  kyb_tier: KybTier
  display_name: string
  registration_number: string | null
  jurisdiction: string
  tax_residency: string
  registered_address: unknown
  corporate_domain: string | null
}

export async function updateOrganizationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'auth.organization.update', permission: 'settings.org.write', schema: UpdateOrgInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId || !session.orgType || !session.role) throw new Refused('org_creation_refused', 'no active organisation')

      const found = await asStaff(session.userId, (tx) =>
        rows<TenantRow>(
          tx,
          raw`select kyb_tier, display_name, registration_number, jurisdiction, tax_residency, registered_address, corporate_domain
                from core.tenant where id = ${tenantId}::uuid`,
        ),
      )
      const prior = found[0]
      if (!prior) throw new Refused('org_creation_refused', 'no tenant row')

      const address = {
        line1: input.addressLine1,
        line2: input.addressLine2 ?? null,
        city: input.addressCity,
        postalCode: input.addressPostalCode,
        country: input.addressCountry,
      }
      const before: TenantIdentity = {
        displayName: prior.display_name,
        registrationNumber: prior.registration_number,
        jurisdiction: prior.jurisdiction,
        taxResidency: prior.tax_residency,
        address: addressIdentity(prior.registered_address),
        corporateDomain: prior.corporate_domain,
      }
      const after: TenantIdentity = {
        displayName: input.displayName,
        registrationNumber: input.registrationNumber ?? null,
        jurisdiction: input.jurisdiction,
        taxResidency: input.taxResidency,
        address: addressIdentity(address),
        corporateDomain: input.corporateDomain ?? null,
      }
      const changed = identityChanges(before, after)
      const identityChanged = anyIdentityChange(changed)
      const events = reKybEvents(changed, prior.kyb_tier)

      // A changed identity is a sensitive act: confirmed in the last ten minutes, before any write.
      if (identityChanged) requireStepUp(session)

      await asStaff(session.userId, async (tx) => {
        // The address is MERGED into the stored object: `taxId` and `reportingFramework` live
        // beside it (lib/actions/onboarding/profile.ts) and are not this form's to drop.
        await tx.execute(raw`
          update core.tenant
             set display_name = ${input.displayName},
                 registration_number = ${input.registrationNumber ?? null},
                 jurisdiction = ${input.jurisdiction},
                 tax_residency = ${input.taxResidency},
                 registered_address = (case when jsonb_typeof(registered_address) = 'object' then registered_address else '{}'::jsonb end)
                                      || ${JSON.stringify(address)}::jsonb,
                 primary_timezone = ${input.primaryTimezone},
                 corporate_domain = ${input.corporateDomain ?? null}
           where id = ${tenantId}::uuid
        `)
        await tx.execute(raw`update auth.organization set name = ${input.displayName} where id = ${tenantId}::uuid`)
      })

      const reKyb = events.length > 0
      // The organisation's own chain: what changed, never the values.
      const ref = await audit('auth.organization.update', `tenant:${tenantId}`, {
        legalNameChanged: changed.legalName,
        registrationChanged: changed.registration,
        jurisdictionChanged: changed.jurisdiction,
        residencyChanged: changed.residency,
        addressChanged: changed.address,
        domainChanged: changed.domain,
        reKyb,
      })

      if (identityChanged) {
        // Compliance's copy: the values, old and new, beside the checks the database opened.
        await writeAudit({
          tenantId: null,
          actorUserId: session.userId,
          actorRole: session.role,
          action: 'auth.organization.update',
          resource: `tenant:${tenantId}`,
          ip: session.ip,
          meta: {
            tenantId,
            kybTier: prior.kyb_tier,
            reKybEvents: events.join(',') || null,
            legalNameBefore: changed.legalName ? before.displayName : null,
            legalNameAfter: changed.legalName ? after.displayName : null,
            registrationBefore: changed.registration ? before.registrationNumber : null,
            registrationAfter: changed.registration ? after.registrationNumber : null,
            jurisdictionBefore: changed.jurisdiction ? before.jurisdiction : null,
            jurisdictionAfter: changed.jurisdiction ? after.jurisdiction : null,
            residencyBefore: changed.residency ? before.taxResidency : null,
            residencyAfter: changed.residency ? after.taxResidency : null,
            addressBefore: changed.address ? JSON.stringify(before.address) : null,
            addressAfter: changed.address ? JSON.stringify(after.address) : null,
            domainBefore: changed.domain ? before.corporateDomain : null,
            domainAfter: changed.domain ? after.corporateDomain : null,
            impersonatedBy: session.impersonatedBy ?? null,
          },
        })
        await notifySecurity({ event: 'org_identity_changed', tenantId, subjectUserId: session.userId, actorUserId: session.userId, auditRowId: ref })
      }

      return ok(reKyb ? 'saved_re_kyb' : 'saved')
    },
  )
}
