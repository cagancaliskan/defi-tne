/* People › "Invite someone to {org}" — `?section=people&sheet=invite` (W4-L2, 26 Sep 2026;
   w4-settings-front.md §2.4; DESIGN-DIRECTION T4, T5).

   A flow of one screen: the address, then the role, opening on Viewer — the role that can do the
   least (`DEFAULT_INVITE_ROLE`), never on the list's first entry, which is Owner. The role choice
   is per experience (Round 3 · Stage 3; components/settings/role-presets.ts): Just me and Team see
   three cards — Owner · Trader · Viewer — and a "More roles…" fold; Departments sees all nine in
   four groups. An administrator is not offered Owner (`owner_by_owner_only`, the action's own
   rule), nor Seller, Buyer or Trader (`officer_by_owner_only`, SECURITY-R2 SEC2-002): every list is
   cut to `assignableRoles`, the one list the action's own refusal is built from. The form's one
   filled button is its submit.

   Opens for a seat that manages members (`settings.members.write`). Under impersonation the
   refusal and its audit row stand where the form would be (impersonationRefusal); any other seat
   that follows the link gets the section alone. The same action and the same answer as before,
   so an invitation to an address that already has an account says nothing about it
   (no-existence-oracle.test). */
import { getTranslations } from 'next-intl/server'

import { RouteSheet } from '@/components/app/route-sheet'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { PresetInviteForm } from '@/components/settings/people-forms'
import { rolePickerLabels, seatRefusalLabels } from '@/components/settings/people-labels'
import { presetDefault, rolePresets } from '@/components/settings/role-presets'
import { commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { assignableRoles } from '@/lib/actions/auth/guard'
import { DEFAULT_INVITE_ROLE } from '@/lib/auth/roles'
import { experienceOfAudience, settingsHref } from '@/lib/settings/sections'

export async function InviteSheet({ locale, session, tenant, can, audience }: SettingsSectionProps) {
  const [s, a, labels] = await Promise.all([
    getTranslations({ locale, namespace: 'settings' }),
    getTranslations({ locale, namespace: 'auth' }),
    commonLabels(locale),
  ])
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'settings.members.write',
    action: 'auth.invitation.create',
    resource: settingsHref('people', { sheet: 'invite' }),
    labels: labels.refusal,
  })
  if (!can('settings.members.write') && !refused) return null

  const org = session.organizationName ?? ''
  const viewer = { role: session.role, orgType: tenant.orgType }
  const presets = rolePresets(experienceOfAudience(audience), assignableRoles(viewer))
  const defaultRole = presetDefault(presets, (DEFAULT_INVITE_ROLE as Partial<Record<string, string>>)[tenant.orgType])
  const [picker, seat] = await Promise.all([rolePickerLabels(locale, presets), seatRefusalLabels(locale, labels.refusal)])

  return (
    <RouteSheet
      kind="invite"
      id=""
      closeHref={settingsHref('people')}
      title={s('people.inviteTitle', { org })}
      description={s('people.inviteTitle', { org })}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="flow" data-settings-sheet="invite">
        {refused ?? (
          <PresetInviteForm
            locale={locale}
            presets={presets}
            defaultRole={defaultRole}
            picker={picker}
            labels={{
              ...seat,
              email: s('members.inviteEmail'),
              submit: s('members.inviteSend'),
              submitting: a('shared.submitting'),
              sent: s('members.inviteSent'),
              freeMail: s('members.freeMail'),
            }}
          />
        )}
      </div>
    </RouteSheet>
  )
}
