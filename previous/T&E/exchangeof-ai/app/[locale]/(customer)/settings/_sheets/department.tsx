/* People › one department — `?section=people&sheet=department&id=<department id>` (Round 3 · Stage 3;
   0107).

   A record sheet: the department's name as its title, how many people are in it, then what may be
   done — Rename (its name and the sheet's one filled button, Round 4 · S16e), and in the More fold "Archive this department…",
   behind a confirmation that says what follows: its people move to "No department", its name is free
   again, its commitments keep it for the record, and it cannot come back (0107: archiving is final).

   Opens for a seat that manages members (`settings.members.write`) in a Team or Departments company.
   An id that is not one of this company's live departments answers one sentence (200), never a 404
   and never another company's name. */
import { getTranslations } from 'next-intl/server'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { impersonationRefusal } from '@/components/auth/impersonation-refusal'
import { ArchiveDepartmentButton, RenameDepartmentForm } from '@/components/settings/people-forms'
import { departmentRefusalLabels } from '@/components/settings/people-labels'
import { commonLabels, type SettingsSectionProps } from '@/components/settings/section-kit'
import { count } from '@/lib/fmt/fmt-v0'
import { departmentsOf } from '@/lib/queries/settings/people'
import { settingsHref } from '@/lib/settings/sections'
import { mayHaveDepartments } from './departments'

export async function DepartmentSheet(p: SettingsSectionProps & { id: string }) {
  const { locale, session, tenant, can, id } = p
  if (!mayHaveDepartments(p)) return null
  const [s, a, labels] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'auth' }), commonLabels(locale)])
  const refused = await impersonationRefusal({
    session,
    can,
    permission: 'settings.members.write',
    action: 'settings.department.rename',
    resource: settingsHref('people', { sheet: 'department', id }),
    labels: labels.refusal,
  })
  if (!can('settings.members.write') && !refused) return null

  const department = (await departmentsOf(tenant.tenantId)).find((d) => d.id === id) ?? null
  const closeHref = settingsHref('people', { sheet: 'departments' })
  const title = department?.name ?? s('departments.list')
  const refusal = await departmentRefusalLabels(locale, labels.refusal)

  return (
    <RouteSheet kind="department" id={id} closeHref={closeHref} title={title} description={title} descriptionHidden closeLabel={labels.close}>
      <div data-template="record" data-settings-sheet="department" className="flex flex-col gap-4">
        {!department ? (
          <p className="m-0 text-body" data-sheet-nothing="" data-department-gone="">
            {s('departments.gone')}
          </p>
        ) : (
          <>
            <KeyValueList
              items={[{ label: s('people.members'), value: department.members > 0 ? s(department.members === 1 ? 'departments.peopleOne' : 'departments.people', { n: count(department.members) }) : s('departments.nobody') }]}
            />
            {refused ?? (
              <>
                <RenameDepartmentForm
                  locale={locale}
                  departmentId={department.id}
                  currentName={department.name}
                  labels={{ ...refusal, name: s('departments.name'), submit: s('departments.rename'), submitting: a('shared.submitting'), renamed: s('departments.renamed') }}
                />
                <Fold name="more" summary={labels.fold.more}>
                  <ArchiveDepartmentButton
                    locale={locale}
                    departmentId={department.id}
                    labels={{
                      ...refusal,
                      submit: s('departments.archiveSubmit'),
                      submitting: a('shared.submitting'),
                      archivedDone: s('departments.archived'),
                      confirm: {
                        title: s('departments.archiveTitle', { name: department.name }),
                        consequence: s('departments.archiveConsequence'),
                        trigger: s('departments.archiveTrigger'),
                        cancel: s('departments.archiveCancel'),
                      },
                    }}
                  />
                </Fold>
              </>
            )}
          </>
        )}
      </div>
    </RouteSheet>
  )
}
