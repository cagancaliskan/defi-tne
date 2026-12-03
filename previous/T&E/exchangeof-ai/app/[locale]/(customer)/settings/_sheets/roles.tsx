/* People › "What each role can do" — `?section=people&sheet=roles` (W4-L2, 26 Sep 2026;
   w4-settings-front.md §2.4, §4.4).

   Replaces /settings/roles, whose matrix counted verbs per family in a six-column table. A reader
   comes here to answer "what can a finance seat do?", so the sheet is one row per role this kind
   of organisation has — its NAME and its one sentence (`admin.roles.*`, the sentence /invite and
   the invite sheet print beside the same role) — then the two grants an owner can also hold.

   The verbs behind each role are the record's own words (CLAUDE.md rule 10): an auditor who asks
   for them opens "For auditors: the permissions behind each role", a closed fold listing every
   verb each role holds, read from `PERMS` — the table `assert()` enforces, so this sheet cannot
   describe a model the application does not have. Nothing in the fold is a code a first-time
   reader has to meet.

   A reference to read, not a record to act on: `data-template="document"`. Never opened for a
   one-person company (the People section does not open it), and a personal account has no
   People at all. Searched 26 Sep 2026 (21st): #24929 "Role Permissions Picker" (coloured scope
   badges, a checkbox picker), #24862 (an avatar accordion) — neither is a list of sentences, so
   it is two stock-free lists and one <Fold>. */
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { RouteSheet } from '@/components/app/route-sheet'
import { roleGloss, roleName } from '@/components/admin/glosses'
import { commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { PERMS, ROLES_BY_ORG_TYPE, type Role } from '@/lib/auth/roles'
import { settingsHref } from '@/lib/settings/sections'

export async function RolesSheet({ locale, tenant }: SettingsSectionProps) {
  const [s, adm, labels] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'admin' }), commonLabels(locale)])
  const roles = ROLES_BY_ORG_TYPE[tenant.orgType] as readonly Role[]

  return (
    <RouteSheet
      kind="roles"
      id=""
      closeHref={settingsHref('people')}
      title={s('people.rolesTitle')}
      description={s('people.rolesTitle')}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="document" data-settings-sheet="roles" className="flex flex-col gap-6">
        <ul className="m-0 list-none p-0" data-roles-list="">
          {roles.map((r) => (
            <li key={r} data-role={r} className="border-b border-border py-2.5 last:border-b-0">
              <p className="m-0 text-body font-medium" title={r}>
                {roleName(adm, r)}
              </p>
              <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground">{roleGloss(adm, r)}</p>
            </li>
          ))}
        </ul>

        {/* W2-L1 (F1, ADR-0003 #9 amended): an owner may also hold one or both grants, whose verbs
            are the two officers' own. Customer organisations only — the grants exist nowhere else. */}
        {tenant.orgType === 'customer' ? (
          <section data-grants-list="">
            <h3 className="mb-1">{s('roles.grantsHeading')}</h3>
            <ul className="m-0 list-none p-0">
              <li className="border-b border-border py-2 text-footnote text-muted-foreground">{s('roles.grantSign')}</li>
              <li className="py-2 text-footnote text-muted-foreground">{s('roles.grantBuy')}</li>
            </ul>
          </section>
        ) : null}

        <Fold name="codes" summary={s('people.forAuditors')}>
          <dl className="m-0 flex flex-col gap-3 text-caption">
            {roles.map((r) => (
              <div key={r}>
                <dt className="font-medium">{roleName(adm, r)}</dt>
                <dd className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
                  {PERMS[r].map((p) => (
                    <code key={p} translate="no">
                      {p}
                    </code>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </Fold>
      </div>
    </RouteSheet>
  )
}
