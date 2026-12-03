/* The words the People forms of Round 3 · Stage 3 take, read once per sheet on the server and handed
   to the client forms (components/settings/people-forms.tsx) as props — the client never binds a
   translator for them. Role names and sentences are `admin.roleName.*` / `admin.roles.*` (lane A
   and Stage 2 wrote them); the rest is `settings.*`. */
import { getTranslations } from 'next-intl/server'

import { roleGloss, roleName } from '@/components/admin/glosses'
import type { Locale } from '@/i18n/routing'
import type { RolePickerLabels } from './role-picker'
import { PRESET_GROUPS, presetRoles, type RolePresets } from './role-presets'
import type { DepartmentRefusalLabels, SeatRefusalLabels } from './people-forms'

type Refusal = { label: string; rule: string; audited: string }

/** The picker's words for the roles a preset layout offers. */
export async function rolePickerLabels(locale: Locale, presets: RolePresets): Promise<RolePickerLabels> {
  const [s, adm] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'admin' })])
  const roles = presetRoles(presets)
  return {
    legend: s('members.inviteRole'),
    more: s('presets.more'),
    groups: Object.fromEntries(PRESET_GROUPS.map((g) => [g, s(`presets.groups.${g}`)])) as RolePickerLabels['groups'],
    names: Object.fromEntries(roles.map((r) => [r, roleName(adm, r)])),
    hints: Object.fromEntries(roles.map((r) => [r, roleGloss(adm, r)])),
  }
}

/** The seat-rule sentences both role forms map their refusals to. */
export async function seatRefusalLabels(locale: Locale, refusal: Refusal): Promise<SeatRefusalLabels> {
  const [s, a] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'auth' })])
  return {
    roleNotInOrg: s('members.roleNotInOrg'),
    ownerByOwner: s('members.ownerByOwner'),
    officerByOwner: s('members.officerByOwner'),
    fallback: a('shared.genericError'),
    refusal,
  }
}

/** The department forms' refusal sentences. */
export async function departmentRefusalLabels(locale: Locale, refusal: Refusal): Promise<DepartmentRefusalLabels> {
  const [s, a] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'auth' })])
  return {
    nameTaken: s('departments.refusals.nameTaken'),
    companyOnly: s('departments.refusals.companyOnly'),
    archived: s('departments.refusals.archived'),
    notFound: s('departments.refusals.notFound'),
    fallback: a('shared.genericError'),
    refusal,
  }
}
