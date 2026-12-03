/* People › Departments — `?section=people&sheet=departments` (Round 3 · Stage 3; plan Part 2
   "Departments"; 0107).

   The company's live departments, one row each — its name (the row opens the department's own sheet,
   `sheet=department&id=`) and how many people are in it — then "Add a department": a name and one
   button. A department is a label and a filter, never a permission, and the sheet says so in its one
   sentence. Adding the first one turns the company's experience to Departments (derived:
   lib/ui/audience.ts `experienceOf`): the members table gains its Department column, the role
   choice lists all nine in groups, and Commitments and Spend draw the department chips.

   Opens for a seat that manages members (`settings.members.write`) in a company of more than one
   person (Team, Departments); under impersonation the refusal and its audit row stand where the form
   would be. Archived departments are history and are not listed. */
import { getTranslations } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { RouteSheet } from '@/components/app/route-sheet'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { CreateDepartmentForm } from '@/components/settings/people-forms'
import { departmentRefusalLabels } from '@/components/settings/people-labels'
import { commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { count } from '@/lib/fmt/fmt-v0'
import { departmentsOf } from '@/lib/queries/settings/people'
import { experienceOfAudience, settingsHref } from '@/lib/settings/sections'

/** Departments are a company's of more than one person: Team and Departments. */
export function mayHaveDepartments(p: Pick<SettingsSectionProps, 'audience'>): boolean {
  const e = experienceOfAudience(p.audience)
  return e === 'team' || e === 'departments'
}

export async function DepartmentsSheet(p: SettingsSectionProps) {
  const { locale, session, tenant, can } = p
  if (!mayHaveDepartments(p)) return null
  const [s, a, labels] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'auth' }), commonLabels(locale)])
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'settings.members.write',
    action: 'settings.department.create',
    resource: settingsHref('people', { sheet: 'departments' }),
    labels: labels.refusal,
  })
  if (!can('settings.members.write') && !refused) return null

  const org = session.organizationName ?? ''
  const departments = await departmentsOf(tenant.tenantId)
  const refusal = await departmentRefusalLabels(locale, labels.refusal)

  return (
    <RouteSheet
      kind="departments"
      id=""
      closeHref={settingsHref('people')}
      title={s('departments.title', { org })}
      description={s('departments.title', { org })}
      descriptionHidden
      closeLabel={labels.close}
    >
      <div data-template="flow" data-settings-sheet="departments" className="flex flex-col gap-6">
        <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground" data-departments-rule="">
          {s('departments.rule')}
        </p>
        {departments.length === 0 ? (
          <p className="m-0 text-body" data-departments-empty="">
            {s('departments.empty')}
          </p>
        ) : (
          <section data-departments-list="">
            <h3 className="mb-1">{s('departments.list')}</h3>
            <ul className="m-0 list-none p-0">
              {departments.map((d) => (
                <li key={d.id} data-department={d.id} className="flex items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0">
                  <InlineLink href={settingsHref('people', { sheet: 'department', id: d.id })} arrow={false} data-row-link="">
                    {d.name}
                  </InlineLink>
                  <span className="shrink-0 text-footnote text-muted-foreground">{d.members > 0 ? s(d.members === 1 ? 'departments.peopleOne' : 'departments.people', { n: count(d.members) }) : s('departments.nobody')}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section data-departments-add="">
          <h3 className="mb-2">{s('departments.add')}</h3>
          {refused ?? (
            <CreateDepartmentForm
              locale={locale}
              labels={{
                ...refusal,
                name: s('departments.name'),
                hint: s('departments.nameHint'),
                submit: s('departments.addSubmit'),
                submitting: a('shared.submitting'),
                created: s('departments.created'),
              }}
            />
          )}
        </section>
      </div>
    </RouteSheet>
  )
}
