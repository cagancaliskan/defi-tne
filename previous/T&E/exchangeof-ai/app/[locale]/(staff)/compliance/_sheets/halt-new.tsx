/* The Halt… sheet — `/compliance/halts?sheet=halt-new` (Wave 5, W5-L3, 26 Sep 2026;
   w5-staff-lists.md §3.5, §5.6, W5-4, W5-5; BUILD-SPEC-W3-7 V12).

   The header's [Halt…] (components/staff/halt-link.tsx) opens this, for every seat holding a halt
   verb other than `halt.restore`. It offers ONLY the scopes this seat holds (`HALT_PERMISSION`,
   the very map `haltAction` asserts against), in the enum's order and in words:

     head_compliance   One seller's payouts · Every payout · Index publication · One provider's
                       offers — recorded only · One capacity type's offers — recorded only ·
                       Reading stored credentials — billing data stops
     compliance        One seller's payouts · Every payout
     the officers      their scopes, never "One seller's payouts" and never "Only for one
                       organisation": picking one means reading seller names (W5-5, Q8 default)
     ops_admin         one scope, so no radio: "Reading stored credentials stops. Billing data
                       stops with it."

   The organisation list is `haltTargets` (case readers only). Providers and capacity types are
   the enums' own, in words. The form is components/compliance/halt-new-form.tsx; the footer stays
   in view (`footerSlot`).

   WHERE IT CLOSES (Wave 6, W6-L2; V12). A halt called here closes onto the page the sheet was
   opened over, with `done=halted`: the halts page, or Records › Halts (`closeHref` keeps its
   `view=halts`), whose first row is then the new halt under one status line. */
import { getTranslations } from 'next-intl/server'

import { HaltNewForm, type HaltTargetSpec } from '@/components/compliance/halt-new-form'
import { sheetRefusalLabels } from '@/components/compliance/decision-labels'
import { HALT_SCOPE, INSTRUMENT_KIND, PROVIDER_KIND, type HaltScope } from '@/domain/enums'
import { HALT_PERMISSION } from '@/lib/actions/compliance/halt-scopes'
import { can } from '@/lib/auth/access'
import type { AppSession } from '@/lib/auth/session'
import { haltTargets } from '@/lib/queries/compliance/halts'
import { withQuery } from '@/lib/routes'
import { ItemRecord, SheetFrame } from './item'
import type { ComplianceSheetProps } from './types'

/** The providers whose offers a halt can name: the capacity providers, not the gateways and not
 *  the manual upload (a halt on those would name no offer). */
const HALTABLE_PROVIDERS = PROVIDER_KIND.filter((p) => !['litellm', 'openrouter', 'portkey', 'helicone', 'manual_csv'].includes(p))

/** The scopes this seat may call from the sheet, in the enum's order. A seat without the case read
 *  is never offered one seller's payouts (W5-5): it would have to read seller names to choose. */
export function haltScopesFor(session: AppSession): HaltScope[] {
  const caseReader = can(session, 'compliance.case.read')
  return HALT_SCOPE.filter((s) => can(session, HALT_PERMISSION[s]) && (s !== 'seller' || caseReader))
}

export async function HaltNewSheet({ p }: { p: ComplianceSheetProps }) {
  const [c, rt] = await Promise.all([getTranslations('common'), getTranslations()])
  const scopes = haltScopesFor(p.session)
  const title = c('staff.halt.title')
  if (scopes.length === 0) {
    const t = await getTranslations('compliance')
    return (
      <SheetFrame p={p} title={title}>
        <ItemRecord data-template="record" kind="halt-new" data-sheet-next={null} data-sheet-nothing={t('guard.permissionDenied')} />
      </SheetFrame>
    )
  }

  const scopeWord = (s: HaltScope) => c(`staff.halt.scope.${s}` as never)
  const caseReader = can(p.session, 'compliance.case.read')
  const orgs = caseReader && (scopes.includes('seller') || scopes.includes('settlement_run')) ? await haltTargets(p.session) : []
  const orgOptions = orgs.map((o) => ({ value: o.id, label: o.name }))
  const word = (key: string, code: string) => (rt.has(key as never) ? rt(key as never) : code)

  const targets: Partial<Record<HaltScope, HaltTargetSpec>> = {}
  if (scopes.includes('seller')) targets.seller = { label: c('staff.halt.which'), options: orgOptions, required: true }
  if (scopes.includes('settlement_run') && caseReader) {
    targets.settlement_run = { label: c('staff.halt.which'), options: orgOptions, required: false, allLabel: c('staff.halt.whichAll') }
  }
  if (scopes.includes('provider_listings')) {
    targets.provider_listings = {
      label: c('staff.halt.whichProvider'),
      options: HALTABLE_PROVIDERS.map((v) => ({ value: v, label: word(`common.provider.${v}`, v) })),
      required: true,
    }
  }
  if (scopes.includes('instrument_listings')) {
    targets.instrument_listings = {
      label: c('staff.halt.whichInstrument'),
      options: INSTRUMENT_KIND.map((v) => ({ value: v, label: word(`market-common.instrument.${v}`, v) })),
      required: true,
    }
  }

  const single = scopes.length === 1 ? scopes[0] : null
  const only = single === null ? null : single === 'secret_reads' ? c('staff.halt.onlySecretReads') : c('staff.halt.only', { scope: scopeWord(single) })
  const confirmTitle = Object.fromEntries(scopes.map((s) => [s, c('staff.halt.confirmTitle', { scope: scopeWord(s) })]))
  const t = await getTranslations('compliance')
  const labels = {
    ...(await sheetRefusalLabels(p.locale, p.selfHref)),
    what: c('staff.halt.what'),
    why: c('staff.halt.why'),
    whyHint: c('staff.halt.whyHint'),
    footer: c('staff.halt.footer'),
    submit: c('staff.halt.submit'),
    cancel: c('staff.fourEyes.cancel'),
    submitting: t('shared.submitting'),
    confirmTitle,
    confirm: c('staff.halt.confirm'),
    chooseScope: c('staff.halt.chooseScope'),
    chooseTarget: c('staff.halt.chooseTarget'),
    giveReason: c('staff.halt.giveReason'),
    choose: c('staff.halt.chooseTarget'),
  }

  return (
    <SheetFrame p={p} title={title} footerSlot>
      <div data-template="flow" data-compliance-sheet="halt-new">
        <HaltNewForm
          scopes={scopes.map((s) => ({ scope: s, label: scopeWord(s) }))}
          only={only}
          targets={targets}
          labels={labels}
          doneHref={withQuery(p.closeHref, { done: 'halted' })}
        />
      </div>
    </SheetFrame>
  )
}
