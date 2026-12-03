/* /compliance/records — Compliance › Records, the examiner's page (Wave 6, W6-L2, 26 Sep 2026;
   w6-staff-merges.md §6.7; BUILD-SPEC-W3-7 V12, V36, §7.1 P29, §9).

     Records                                               [Record a rule change]   ⋯
     [Screening]  Decisions  Penalties and appeals  Halts  Limits  Rule changes
     ┌ When               Checked      Hits     Near misses ┐
     │ 26 Sep, 06:00          412         0              1  │
     └──────────────────────────────────────────────────────┘

   "What did compliance screen, decide, halt and change, and when?" Six views of one page, on
   `?view=` (TABS['compliance.records'], lib/nav/tabs.ts), absorbing the sanctions log, the
   penalty ladder, the concentration caps, the tuning log and the halts page. Each view's body is
   app/[locale]/(staff)/compliance/_views/records.tsx; this file is the gate, the choice of view,
   the header and the sheets.

   THE GATE SEES THE WHOLE HREF (the W6-C0 hand-off). The page rule admits the case readers and
   the halts readers (ops_admin, the officers); each view narrows it back to its old page's seats
   through its own rule (`QUERY_READ`, lib/auth/page-read.ts), and so does each sheet. `areaGate`
   only applies a query rule to the href it is given, so the page asks it about ITSELF WITH the view
   and the sheet the URL names: an explicit `?view=` the seat may not read is refused like a page —
   the house REF and one audit row (`compliance.access_denied`, the view in its resource) — before
   anything is read. The frame is then handed the bare path, so the rail item stays lit.

   THE VIEW. Without `?view=`, the page opens on the first view the seat may read (`firstReadable`):
   Screening for compliance, Halts for ops_admin and the officers — with no refusal. The strip
   draws only the views that admit the seat; a seat that reads one view gets no strip, and the page
   is named by that view (V36: ops_admin's and the officers' "Halts").

   THE HEADER. `⋯` → "Download CSV (this view)" (the `recordsExport` handler, gated by the same
   rules). On Rule changes, for a seat holding `compliance.tm.tune`, the one filled button: "Record
   a rule change", the tuning form as a sheet (`?sheet=rule-change`).

   THE HALT SHEETS LIVE HERE (V12). `?sheet=halt-new` (the header's Halt…) and `?sheet=halt&id=`
   (one halt's record) open over Records through the one compliance dispatcher
   (`parseComplianceSheet`), exactly as they open over /compliance/halts until W6-R flips the two
   builders and retires that page. A halt called here closes onto Records › Halts with `done=halted`
   and its status line.

   EVERY ZERO IS KEPT; no number box, no chart, no role-code list, no build note. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { PageTabs } from '@/components/app/page-header'
import { MoreMenu } from '@/components/app/more-menu'
import { areaGate } from '@/components/auth/customer-gate'
import { ComplianceFrame } from '@/components/compliance/frame'
import { recordsAsk, recordsGateHref, recordsViewHref, ruleChangeHref, RECORDS_VIEWS, type RecordsView } from '@/components/compliance/records-model'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { can, mayOpen } from '@/lib/auth/access'
import { firstReadable } from '@/lib/auth/page-read'
import { getSession } from '@/lib/auth/session'
import { routes, withQuery } from '@/lib/routes'
import { ComplianceSheet, parseComplianceSheet } from '../_sheets'
import { RuleChangeSheet } from '../_sheets/rule-change'
import { DecisionsView, HaltsView, LimitsView, PenaltiesView, RulesView, ScreeningView } from '../_views/records'

const BODY: Record<RecordsView, typeof ScreeningView> = {
  screening: ScreeningView,
  decisions: DecisionsView,
  penalties: PenaltiesView,
  halts: HaltsView,
  limits: LimitsView,
  rules: RulesView,
}

/** `?done=` as the two acts that end here say it; anything else is no outcome. */
const DONE = ['halted', 'tuned'] as const

export default async function ComplianceRecordsPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('compliance')
  const session = await getSession()
  const sp = await searchParams
  const ask = recordsAsk(sp)
  const refused = await areaGate(session, locale as Locale, recordsGateHref(ask), { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) {
    // Signed out: the frame says so and offers the sign-in.
    return <ComplianceFrame locale={locale} current={routes.compliance.records}>{null}</ComplianceFrame>
  }

  const readable = RECORDS_VIEWS.filter((v) => mayOpen(session, withQuery(routes.compliance.records, { view: v })))
  const opensOn = firstReadable(routes.compliance.records, 'view', RECORDS_VIEWS, (p) => can(session, p)) as RecordsView | null
  const view: RecordsView = ask.view ?? opensOn ?? readable[0] ?? 'halts'
  const viewWord = (v: RecordsView): string => t(`records.views.${v}`)
  const done = typeof sp.done === 'string' && (DONE as readonly string[]).includes(sp.done) ? sp.done : null

  const mayTune = can(session, 'compliance.tm.tune')
  const aside = (
    <>
      {view === 'rules' && mayTune ? (
        <Button asChild>
          <Link href={ruleChangeHref()} scroll={false} data-records-rule-change="">
            {t('records.recordRuleChange')}
          </Link>
        </Button>
      ) : null}
      <MoreMenu
        label={t('records.more')}
        items={[{ label: t('records.csv'), href: `/${locale}${withQuery(routes.compliance.recordsExport, { view })}`, download: true, testId: 'records-export' }]}
      />
    </>
  )

  const strip =
    readable.length > 1 ? (
      <PageTabs label={t('records.title')} scroll={false} items={readable.map((v) => ({ label: viewWord(v), href: recordsViewHref(v, opensOn), current: v === view }))} />
    ) : null

  const Body = BODY[view]
  const haltSheet = parseComplianceSheet(routes.compliance.records, sp)
  // The tuning form closes onto the log it writes to, whatever view it was opened over.
  const rulesHref = withQuery(routes.compliance.records, { view: 'rules' })

  return (
    <ComplianceFrame locale={locale} current={routes.compliance.records} title={readable.length === 1 ? viewWord(view) : t('records.title')} aside={aside}>
      <div className="grid grid-cols-1 gap-4" data-template="examiner" data-records-view={view}>
        {strip}
        <Body session={session} done={done} />
      </div>
      {ask.sheet === 'rule-change' && mayTune ? <RuleChangeSheet locale={locale as Locale} closeHref={rulesHref} /> : null}
      {haltSheet ? <ComplianceSheet {...haltSheet} session={session} locale={locale as Locale} stepper={null} after={null} /> : null}
    </ComplianceFrame>
  )
}
