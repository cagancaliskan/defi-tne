/* <ReportSheet> — one report run, opened over Reports: `/register/reports?sheet=report&id=…`
   (W3-L5, 26 Sep 2026; w3-register.md §4.7 "Report sheet"; DESIGN-DIRECTION T3; BUILD-SPEC-W3-7
   §7.2 S10).

   THE T3 ANATOMY, and what this sheet puts in each slot:
     title       "Monthly report · 13 Sep 2026", or "Monthly report · 13 Sep 2026 · Platform" for a
                 report made for one department (debt #84); the link's one chip (Link open / expired / revoked)
                 is the sheet's status line under the title (Round 4 · polish §1.9);
     one number  the report's headline — what is likely to go unused — as the one full row this
                 sheet is about (the page draws it with `density="full"`, see `headline`), or its
                 suppression words when the month did not reconcile tightly enough to print a
                 dollar figure (16 §8);
     sentences   "Made 13 Sep 2026 by Ruth Adeyemi." and what the link does now — it stops
                 opening on a date, stopped, or was revoked. The second is the sheet's
                 `data-sheet-nothing`: there is nothing to do here;
     folds       Details (method versions, completeness, the reconciliation delta, the language)
                 and, for a live link and a seat that may revoke, More › Revoke link.

   WHY NO "OPEN THE REPORT" HERE (a deviation from A3 §4.7, reported). A report opens only
   through its signed link, `/r/<id>?t=<token>`, and the token is shown ONCE, to the person who
   made it, and never stored — only its peppered sha256 is (16 §10.8; lib/report/token.ts
   `verifyLink`). Without the token `/r/<id>` and its PDF / CSV / JSON answer not-found for
   everyone, the owner included, so a button or a format link here would lead to a dead page.
   The generate sheet shows the link and "Open the report" at the moment it exists.

   THE SHEET READS ITS OWN ROW (`reportRunOf`, the reader's tenant session): an id from another
   organisation is not found exactly like an id that does not exist, and the page then draws no
   sheet at all — the list is what the reader sees.

   21st.dev (searched 26 Sep 2026, "report detail side sheet signed share link expiry revoke
   download pdf csv"): #26993 Share Dialog, #23636 Share Menu, #26144 Team Invite Sheet, #25010
   Sheet with Scrollable Content (shadcnspace/sheet-02, already the house <RouteSheet>'s
   composition), #26142 — sharing dialogs with visibility pickers and invite forms, nothing that
   states a link's life. The house <RouteSheet>, <KeyValueList> (#25162) and <Fold> are the sheet. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { Figure } from '@/components/figure/figure'
import { StateChip } from '@/components/figure/state-chip'
import { ActionButton } from '@/components/register/action-button'
import type { RegisterPage } from '@/components/register/frame'
import { revokeReportAction } from '@/lib/actions/register/reports'
import type { AppObservation } from '@/lib/fmt/figure'
import { date } from '@/lib/fmt/fmt-v0'
import { reportRunOf, type ReportRunRow } from '@/lib/queries/register/reports'
import { departmentOfResults, reportSubject, toViewModel } from '@/lib/report/model'

type T = Awaited<ReturnType<typeof getTranslations<'register'>>>

/** "Monthly report", "Commitment scan", "Accounting report" — the words the Generate menu uses.
 *  A kind the menu does not offer (an old desk baseline) takes its gloss, first letter up. */
export function reportKindWord(t: T, kind: string): string {
  if (t.has(`reports.menu.${kind}`)) return t(`reports.menu.${kind}`)
  const gloss = t.has(`reports.kind.${kind}`) ? t(`reports.kind.${kind}`) : kind
  return gloss.charAt(0).toUpperCase() + gloss.slice(1)
}

/** A run's name, as the table row and the sheet title both print it: "{kind} · {date}". */
export function reportTitle(t: T, run: Pick<ReportRunRow, 'kind' | 'generatedAt'>): string {
  return t('reports.row.title', { kind: reportKindWord(t, run.kind), date: date(run.generatedAt) })
}

/** The link's one chip. Open is the done group; an ended link is uncoloured (ADR-0010 §7). */
export function linkChip(t: T, state: ReportRunRow['state']) {
  return <StateChip code={state} gloss={t(`reports.state.${state}`)} tone={state === 'valid' ? 'done' : 'neutral'} />
}

export async function ReportSheet({
  page,
  id,
  closeHref,
  headline: drawHeadline,
}: {
  page: RegisterPage
  id: string
  closeHref: string
  /** Draws the headline as the one full row. The PAGE draws it, so its `density="full"` sits in
   *  the page file where scripts/lint-density.ts counts it once per page, and components/** keeps
   *  the report as its only full caller (tests/perimeter/inv-17-figures.test.ts). */
  headline: (o: AppObservation) => ReactNode
}) {
  const tenant = page.tenant
  const run = tenant ? await reportRunOf(tenant, id) : null
  if (!run) return null

  const t = await getTranslations('register')
  const c = await getTranslations('common')
  const root = await getTranslations()
  const vm = toViewModel(run)
  /* The headline, or its suppression in words (16 §8: no dollar figure above 0.5%). */
  const headline: AppObservation = vm.block0.expected.suppressed
    ? { ...vm.block0.expected, suppressed: { ...vm.block0.expected.suppressed, show: t('reports.headlineSuppressed') } }
    : vm.block0.expected
  const fl = page.figureLabels
  const mh = page.methodHref
  // A report for a department names it, as the table row and the document title do (#84).
  const title = reportSubject(reportTitle(t, run), departmentOfResults(run.results))
  const life =
    run.state === 'revoked' && run.revokedAt
      ? t('reports.sheet.revoked', { date: date(run.revokedAt) })
      : run.state === 'expired'
        ? t('reports.sheet.expired', { date: date(run.expiresAt) })
        : t('reports.sheet.expires', { date: date(run.expiresAt) })
  const canRevoke = run.state === 'valid' && page.can('register.report.revoke')
  const versions = Object.values(vm.versions).join(' · ')

  return (
    <RouteSheet
      kind="report"
      id={run.id}
      closeHref={closeHref}
      title={<span data-sheet-title="">{title}</span>}
      status={linkChip(t, run.state)}
      description={life}
      descriptionHidden
      closeLabel={c('sheet.close')}
    >
      <div data-template="record" data-report-sheet={run.id} data-report-state={run.state} className="flex flex-col gap-5">
        <div data-sheet-number="">
          <div className="text-display font-semibold">
            {drawHeadline(headline)}
          </div>
          <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{t('col.expectedStranded')}</p>
        </div>

        <div className="flex flex-col gap-1 text-body">
          {run.generatedByName ? <p className="m-0">{t('reports.sheet.made', { when: date(run.generatedAt), name: run.generatedByName })}</p> : null}
          <p className="m-0" data-sheet-nothing="">
            {life}
          </p>
        </div>

        <div className="flex flex-col divide-y border-t [&>details]:py-3">
          <Fold name="details" summary={c('details')}>
            <KeyValueList
              bordered={false}
              className="-mx-3.5"
              items={[
                {
                  label: t('col.versions'),
                  value: (
                    <span translate="no" data-allow-digits>
                      {versions}
                    </span>
                  ),
                },
                { label: t('col.completeness'), value: <Figure o={vm.block1.completeness} where="register:reports:sheet:completeness" labels={fl} methodHref={mh} /> },
                { label: t('col.reconDelta'), value: <Figure o={vm.block1.reconDelta} where="register:reports:sheet:recon" labels={fl} methodHref={mh} /> },
                { label: t('col.lang'), value: t.has(`reports.lang.${run.reportLang}`) ? t(`reports.lang.${run.reportLang}`) : run.reportLang },
              ]}
            />
          </Fold>
          {canRevoke ? (
            /* "More" is the record sheets' own word for the fold that holds an irreversible
               act (transfers.sheet.fold.more; DESIGN-DIRECTION T3 "More"). */
            <Fold name="more" summary={root('transfers.sheet.fold.more')}>
              <div data-report-revoke="">
                <ActionButton
                  action={revokeReportAction}
                  locale={page.locale}
                  hidden={{ reportId: run.id }}
                  label={t('reports.revoke')}
                  pendingLabel={t('common.working')}
                  banner={page.banner}
                  tone="critical"
                  confirm={{
                    title: t('reports.revokeConfirm.title'),
                    consequence: t('reports.revokeConfirm.consequence'),
                    cancel: t('reports.revokeConfirm.cancel'),
                    submit: t('reports.revokeConfirm.submit'),
                  }}
                  refreshOnOk
                />
              </div>
            </Fold>
          ) : null}
        </div>
      </div>
    </RouteSheet>
  )
}
