/* Records › Rule changes › "Record a rule change" — `/compliance/records?view=rules&sheet=rule-change`
   (Wave 6, W6-L2, 26 Sep 2026; w6-staff-merges.md §6.7; BUILD-SPEC-W3-7 §7.2 S40, T4).

     Record a rule change                                                          ×
     Rule          [ structuring              ▾ ]
     Before        [                              ]
     After         [                              ]
     Rationale     [                              ]
     [██ Record tuning entry ██]

   The quarterly tuning entry that `/compliance/tm/tuning-log` carried at its top, as a flow sheet
   over the log it writes to (one form, rule 5). Only a seat holding `compliance.tm.tune` reaches it:
   the page's gate asks `QUERY_READ`'s `sheet=rule-change` row with the whole href before this
   renders, and the action asserts the verb again. Once recorded, the form replaces the address with
   the Rule changes view and `done=tuned`: the sheet closes onto the log, the new entry first, one
   status line above it. A rule is offered by its words ("structuring"); its code is the option's
   value and every row's `title`, never the text a reader chooses by. */
import { getTranslations } from 'next-intl/server'

import { RouteSheet } from '@/components/app/route-sheet'
import { complianceRefusalLabels } from '@/components/compliance/refusal-labels'
import { ruleChangeHref } from '@/components/compliance/records-model'
import { TuneRuleForm } from '@/components/compliance/tm-decision'
import { TM_RULE } from '@/domain/enums'
import type { Locale } from '@/i18n/routing'

export async function RuleChangeSheet({ locale, closeHref }: { locale: Locale; closeHref: string }) {
  const [t, c] = await Promise.all([getTranslations('compliance'), getTranslations('common')])
  const labels = {
    ...(await complianceRefusalLabels(locale, ruleChangeHref(), { label: t('shared.openQueueAgain'), href: closeHref })),
    // The triage half of the shared label type; the tuning form never draws it.
    triage: '', disposition: '', falsePositive: '', caseRef: '', triaged: '',
    submitting: t('shared.submitting'),
    rule: t('tm.field.rule'),
    before: t('tm.tuning.before'),
    after: t('tm.tuning.after'),
    rationale: t('tm.tuning.rationale'),
    tune: t('tm.tuning.submit'),
    tuned: t('tm.tuning.tunedNotice'),
  }
  const rules = TM_RULE.map((r) => ({ value: r, label: t(`tm.ruleShort.${r}`) }))
  return (
    <RouteSheet
      kind="rule-change"
      id=""
      closeHref={closeHref}
      title={t('records.recordRuleChange')}
      description={t('tm.tuning.newEntry')}
      descriptionHidden
      closeLabel={c('sheet.close')}
    >
      <div data-template="flow" data-compliance-sheet="rule-change">
        <TuneRuleForm labels={labels} rules={rules} doneHref={closeHref} />
      </div>
    </RouteSheet>
  )
}
