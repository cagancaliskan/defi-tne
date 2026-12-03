/* <ProposeSheet> — "Propose a change…" over Index › Rules (`/index/rules?sheet=propose`) (Wave 6, W6-L4,
   26 Sep 2026; w6-staff-merges.md §6.17; DESIGN-DIRECTION T4).

   The propose form that sat at the foot of /index/methodology, moved into a flow sheet unchanged:
   `proposeMethodologyAction` with the new version, the parameters (prefilled with the version in
   force, as JSON), the rationale and impact, and whether the change is material (a material change
   takes effect after the public consultation). The proposal goes to oversight; Today and Governance
   › Oversight carry it from there. Only a holder of `index.methodology.propose` reaches it — the page
   draws neither the button nor the sheet for anyone else, and the action refuses them anyway.

   ONE NUMBER AT A TIME, THE ACT DOCKED (Round 4 · Part 2 · FIX, S38, 12 Oct 2026). The parameters
   were one ten-row JSON textarea: Propose sat 328 px under the first screen and `r_out` was on
   screen. Each number is a field with its word now, prefilled with the version in force, in a closed
   fold per group (<MethodParamsFields>, `methodParamSpecs`), and the form posts the same `params`
   JSON the action always took. Propose to oversight is drawn in the sheet's footer strip
   (`footerSlot`, <IndexActionForm docked>). */
import { getLocale, getTranslations } from 'next-intl/server'

import { IndexActionForm } from '@/components/index/action-form'
import { IndexFormSheet } from '@/components/index/form-sheet'
import type { IndexContext } from '@/components/index/index-frame'
import { methodParamSpecs, paramFieldLabel, PARAM_GROUPS } from '@/components/index/method-params'
import { MethodParamsFields, type ParamFieldGroup } from '@/components/index/method-params-fields'
import { drawParam } from '@/components/index/method-params-format'
import { proposeMethodologyAction } from '@/lib/actions/index/methodology'
import type { MethodologyRow } from '@/lib/queries/index/read'

export async function ProposeSheet({ current, ctx, closeHref }: { current: MethodologyRow; ctx: IndexContext; closeHref: string }) {
  const t = await getTranslations('index')
  const locale = await getLocale()
  const label = (k: string) => t(k as never)
  const specs = methodParamSpecs(current.params)
  const groups: ParamFieldGroup[] = PARAM_GROUPS.map((g) => ({
    name: g,
    summary: t(`methodology.group.${g}` as never),
    fields: specs
      .filter((sp) => sp.group === g)
      .map((sp) => ({ id: `propose-p-${sp.code.replace(/[^A-Za-z0-9]+/g, '-')}`, path: sp.path, code: sp.code, label: paramFieldLabel(sp, label), value: drawParam(sp.value, sp.percent, locale), percent: sp.percent })),
  })).filter((g) => g.fields.length > 0)
  const base = (current.params ?? {}) as Record<string, unknown>
  return (
    <IndexFormSheet kind="propose" title={t('methodology.propose')} closeHref={closeHref} footerSlot>
      <div data-template="flow" data-index-form-sheet="propose">
        <IndexActionForm
          id="propose"
          action={proposeMethodologyAction}
          hidden={{ baseVersion: current.version }}
          fields={[
            { kind: 'text', name: 'version', label: t('methodology.version'), required: true, hint: t('methodology.versionHint') },
            { kind: 'textarea', name: 'rationale', label: t('methodology.rationale'), required: true, rows: 3 },
            { kind: 'checkbox', name: 'material', label: t('methodology.material'), hint: t('methodology.materialHint') },
          ]}
          labels={ctx.form(t('methodology.propose'))}
          size="default"
          docked
        >
          <MethodParamsFields base={base} groups={groups} labels={{ heading: t('methodology.params'), hint: t('methodology.paramsHint'), notANumber: t('methodology.notANumber') }} />
        </IndexActionForm>
      </div>
    </IndexFormSheet>
  )
}
