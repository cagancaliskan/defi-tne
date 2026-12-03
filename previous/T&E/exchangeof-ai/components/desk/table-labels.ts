/* The <DeskTable> strings, from messages `common.table` and `common.figure`.

   The `{placeholder}` templates ("Page {page} of {pages}", "{shown} of {total} rows") are
   passed RAW: <DataTable> fills them itself with a figure it formats through fmt-v0, and
   `t()` on a message whose placeholder has no value throws (tests/perimeter/
   raw-placeholder-labels.test.ts). Server-only — a client table imports the type, never
   this file. */
import { getTranslations } from 'next-intl/server'

import { reasonValues } from '@/components/transfers/labels'

import type { TableLabels } from '@/components/app/data-table'
import type { FigureLabels } from '@/components/figure/labels'
import type { DeskFormLabels } from './desk-form'
import type { DeskEnumGlosses, DeskFieldLabels } from './labels'
import { mayOpen } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { routes, withQuery } from '@/lib/routes'

export async function deskTableLabels(): Promise<TableLabels> {
  const c = await getTranslations('common')
  return {
    empty: c('table.empty'),
    previous: c('table.previous'),
    next: c('table.next'),
    sortAscending: c('table.sortAscending'),
    sortDescending: c('table.sortDescending'),
    scrollRegion: c('table.scrollRegion'),
    sortNone: c('table.sortNone'),
    qualityLegend: c.raw('figure.qualityLegend') as string,
    page: c.raw('table.page') as string,
    rowsShown: c.raw('table.rowsShown') as string,
  }
}

/** The figure chip words a <FigureCell> fills itself — raw, same reason. */
export async function deskFigureLabels(): Promise<FigureLabels> {
  const c = await getTranslations('common')
  return c.raw('figure') as FigureLabels
}

/* Every desk page built the same five-key `formLabels` literal by hand, and every one of
   them was missing the two states a form has to be able to say — "it worked" and "that
   answer was not accepted". One builder, so adding a state to <DeskForm> reaches all
   thirty-odd call sites at once. `cancel` rides along because every <ConfirmSubmit> needs
   the way out. */
export async function deskFormLabels(): Promise<DeskFormLabels & { submitting: string; cancel: string }> {
  const [t, c, x, a, session] = await Promise.all([getTranslations('desk'), getTranslations('common'), getTranslations('transfers'), getTranslations('auth'), getSession()])
  const f = t.raw('fields') as DeskFieldLabels
  return {
    refusalLabel: c('refusal.label'),
    refusalRule: c('refusal.rule'),
    refusalAudited: c('refusal.audited'),
    fallback: t('shared.genericError'),
    refusedGeneric: t('shared.refusedGeneric'),
    refusedPermission: t('shared.refusedPermission'),
    // Wave 0 residual: a held write under impersonation is a sentence, never its raw code.
    refusedImpersonation: t('shared.refusedImpersonation'),
    // SECURITY-R2 SEC2-025 (hand-off H-8): the way on from `step_up_required` (desk-form.tsx).
    stepUp: a('remedy.confirm'),
    // The sentence for a refusal's code: the Transfers core's (consent, match, execution doors),
    // then the desk's own, which win (SECURITY-R1 hand-off; messages/*/desk.json refusals).
    refused: {
      ...Object.fromEntries(Object.keys(x.raw('reason') as Record<string, unknown>).map((k) => [k, x(`reason.${k}` as never, reasonValues(k) as never)])),
      ...(t.raw('refusals') as Record<string, string>),
    },
    /* Every `name` a desk form posts → the words its control is labelled with (the same
       strings the controls take as `aria-label`), so an `invalid` answer names the field the
       reader can see rather than the form's attribute. A name not listed here is told by its
       message alone (components/desk/desk-form.tsx). */
    fieldNames: {
      ...f,
      channelEstablishedIndependently: f.channelQuestion,
      treatedRenewalRate: f.treatedRate,
      controlRenewalRate: f.controlRate,
      authorityId: t('consents.authority'),
      channel: t('consents.channel'),
      responseText: t('consents.responseDocument'),
      forecastId: t('deals.baselineForecast'),
      kind: t('deals.recoveryKind'),
      amount: t('deals.recoveryAmount'),
      evidenceUri: t('deals.recoveryEvidence'),
      occurredOn: t('deals.recoveryOccurredOn'),
      units: t('matching.units'),
      pricePerUnit: t('matching.agreedPrice'),
      buyerProviderTenantRef: t('executions.buyerProviderRef'),
      opProvisioned: t('executions.opProvisioned'),
      opObligationNetted: t('executions.opObligationNetted'),
      opBillingReattributed: t('executions.opBillingReattributed'),
    },
    done: t('shared.done'),
    invalidHint: t('shared.invalidHint'),
    submitting: t('shared.submitting'),
    cancel: t('shared.cancel'),
    // The boards a refusal can send a reader to — see DESK_REFUSAL_REMEDY in ./refusals.ts —
    // and only those the seat opens (ADR-0012): a remedy that lands on a page refusal is not
    // a way on. <DeskForm> draws no remedy for a route missing here.
    remedies: Object.fromEntries(
      (
        [
          [routes.desk.root, t('nav.today')],
          // Wave 6 (W6-L1): each remedy's new home (components/desk/refusals.ts).
          [withQuery(routes.desk.providers, { view: 'people' }), t('providers.views.people')],
          [routes.desk.transfers, t('nav.transfers')],
          [routes.admin.rules, t('nav.instrumentRules')],
          [routes.desk.providers, t('nav.providers')],
          [withQuery(routes.desk.reports, { view: 'reconciliation' }), t('reports.views.reconciliation')],
          [routes.desk.deals, t('nav.deals')],
          // A held session is lifted on the account page (mfa_required, trading_prohibition_stale).
          [routes.account.security, t('shared.openSecurity')],
        ] as const
      ).filter(([href]) => session !== null && mayOpen(session, href)),
    ),
  }
}

/** The accessible names for the desk's CRUD boxes — see components/desk/labels.ts. */
export async function deskFieldLabels(): Promise<DeskFieldLabels> {
  const t = await getTranslations('desk')
  return t.raw('fields') as DeskFieldLabels
}

/** The two enum tables whose codes are chosen from a <select> rather than only displayed. */
export async function deskEnumGlosses(): Promise<DeskEnumGlosses> {
  const t = await getTranslations('desk')
  return { priceMode: t.raw('states.priceMode') as DeskEnumGlosses['priceMode'], rateBasis: t.raw('states.rateBasis') as DeskEnumGlosses['rateBasis'] }
}
