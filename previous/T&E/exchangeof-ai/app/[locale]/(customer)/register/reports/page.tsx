/* /register/reports — Reports (W3-L5, 26 Sep 2026; w3-register.md §4.7, W3-D10, W3-D11, W3-D14;
   BUILD-SPEC-W3-7 §3.0, §7.1 P16; DESIGN-DIRECTION T2). The customer menu's "Reports".

     Reports                                  Email me weekly (●──)   [██ Generate ▾ ██]
     Reports cover the last closed month, Aug 2026.
     ┌ Report · Created · Likely unused · Link ┐   newest first; a row opens its sheet
     ▸ Alerts                                   Earlier alerts and how they work

   ONE TABLE OF EVERYTHING THIS ORGANISATION HAS BEEN SENT OR HAS MADE: the report runs (16 §7–§8)
   and the weekly summaries (05 §2.8), newest first. Four columns — its name, when it was made,
   its headline (what is likely to go unused, or its suppression; the column is not drawn when
   every row would say the same), and one chip: the link's life for a report, sent or not for a
   summary. The row opens its sheet (`?sheet=report&id=`, `?sheet=weekly&week=`). No action
   column: revoking a link is in the report sheet's More fold.

   ONE BUTTON: "Generate ▾" (components/register/generate-menu.tsx) — the report kinds this seat
   may make now, each opening the generate sheet (`?sheet=generate&kind=`), then the two CSV
   downloads. A seat that may only export gets "Download ▾", outline; a seat that may do neither
   gets nothing. What a customer may generate is SECURITY-R2 SEC2-054's list (monthly, scan,
   accounting); the desk baseline is the desk's document and is not offered. The accounting
   report and the accounting schedule are company things: a personal account is offered neither.
   Both downloads carry `register.export` — the commitments export's raised gate (SEC2 PR-02,
   V27) — so the menu never offers a file the handler would refuse.

   THE RECONCILIATION GATE (16 §5.3 check 10; Invariant 22) is one sentence above the table. When
   the last closed month is over the 2% band it is the refusal instead — "Blocked: the worst gap in
   {month} is {value}." with "Open the sources" and the code in its Details fold — and the menu
   drops the report kinds (the downloads stay). A seat that cannot generate is not told about a
   gate it cannot meet (plan §7).

   "EMAIL ME WEEKLY" is the reader's own switch (components/register/digest-switch.tsx; 0207): their
   own row, else the role default the digest job uses. An operator in an impersonated session is
   refused the write, so the switch is not drawn for one.

   DEPARTMENTS (Round 4 · Part 2, debt #84; plan Part 2 "department chip on Commitments, Spend,
   Reports"). In the Departments experience (lib/ui/audience.ts `experienceOf`) the table gets the
   chip row Commitments has — All · each live department · No department (`?dept=<id|none>`,
   components/settings/department-chips.tsx) — and the Generate sheet asks who the report is FOR:
   the whole company or one department, stored as `params.departmentId` and read through
   `register.commitment_department` (lib/report/generate.ts). A report for a department is filed
   under it (its frozen `results.department`, lib/report/model.ts `departmentOfResults`) and its row
   names it; a whole-company report and a weekly summary are filed under no department, so they
   are what "No department" lists. A report for a department archived since reads as No
   department, as a commitment filed under one does. The chip the list is filtered to rides
   into the Generate menu's links and preselects that department in the sheet.

   ALERTS. /register/alerts retires into Home at the batch's closing gate: the open alerts are Home
   rows and the bell. What else it held is the closed "Alerts" fold here — the earlier alerts, and
   how alerts work with every type's cooldown in words (alert-inbox.tsx <AlertHistory>).

   No number boxes, no chart (plan rule 8), no intro. Every number is a <FigureCell> or a <Figure>. */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { Refusal } from '@/components/app/refusal'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { cooldownPhrase, partition, subjectOf, targetOf, type AlertSubject } from '@/components/register/alert-groups'
import { AlertHistory, around, type AlertTypeLine, type EarlierAlertLine } from '@/components/register/alert-inbox'
import { DigestSwitch } from '@/components/register/digest-switch'
import { RegisterFrame, loadRegister } from '@/components/register/frame'
import { GenerateMenu, type DownloadItem, type GenerateItem } from '@/components/register/generate-menu'
import { GenerateSheet, type GenerateFor } from '@/components/register/generate-sheet'
import { ReportSheet, linkChip, reportKindWord, reportTitle } from '@/components/register/report-sheet'
import { registerRefusalRule } from '@/components/register/refusals'
import { SpendTable, type SpendTableRow } from '@/components/register/spend-table'
import { DepartmentChips } from '@/components/settings/department-chips'
import { WeeklySheet, sentChip, weeklyTitle } from '@/components/register/weekly-sheet'
import { ALERT_TYPE } from '@/domain/enums'
import type { Locale } from '@/i18n/routing'
import { clock } from '@/lib/clock'
import { count, dateOnly, pct } from '@/lib/fmt/fmt-v0'
import type { AppObservation } from '@/lib/fmt/figure'
import { alertsView } from '@/lib/queries/register/governance'
import {
  ALL_DEPARTMENTS,
  commitmentPasses,
  deptFilterOf,
  deptParam,
  liveDepartmentsIn,
  resolveDeptFilter,
  type LiveDepartment,
} from '@/lib/queries/register/department-filter'
import { digestPreference, isRunId, isWeek, listReportRuns, reconGateIn } from '@/lib/queries/register/reports'
import { asRegisterTenant } from '@/lib/queries/register/sql'
import { departmentOfResults, reportSubject, toViewModel } from '@/lib/report/model'
import { routes, withQuery } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { accountKindOf, experienceOf } from '@/lib/ui/audience'

type Search = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined): string | undefined => (typeof v === 'string' ? v : undefined)

/** A closed month, `YYYY-MM`, in the product's one date grammar: "Aug 2026" in both locales
 *  (lib/fmt `dateOnly` of its first day, without the day). */
function monthWord(month: string | null): string {
  return month ? dateOnly(`${month}-01`).replace(/^\d+ /, '') : '—'
}

/** The report kinds a customer may generate (SECURITY-R2 SEC2-054: `generateReportAction`'s own
 *  list), in menu order; the accounting report is a company's. */
const REPORT_KINDS = ['monthly', 'scan', 'lease'] as const

export default async function ReportsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const { locale } = await params
  const sp = await searchParams
  setRequestLocale(locale)
  const t = await getTranslations('register')
  const c = await getTranslations('common')
  const page = await loadRegister(locale as Locale)
  const frame = { page, current: routes.register.reports, title: t('reports.title') }
  if (!page.tenant) return <RegisterFrame {...frame}>{null}</RegisterFrame>
  const tenant = page.tenant

  const now = clock().iso()
  /* The department chips and the sheet's "For": the Departments experience only. */
  const byDepartment = experienceOf({ accountKind: accountKindOf(tenant), activeMembers: tenant.activeMembers, departments: tenant.departments ?? 0 }) === 'departments'
  const [runs, gate, history, subscribed, live] = await Promise.all([
    listReportRuns(tenant),
    asRegisterTenant(tenant, (tx) => reconGateIn(tx, clock().today())),
    alertsView(tenant),
    digestPreference(tenant),
    byDepartment ? asRegisterTenant(tenant, (tx) => liveDepartmentsIn(tx)) : Promise.resolve([] as LiveDepartment[]),
  ])
  const dept = live.length > 0 ? resolveDeptFilter(deptFilterOf(one(sp.dept)), live) : ALL_DEPARTMENTS
  const deptQuery = { dept: deptParam(dept) }
  /** The live department a report is filed under, or null: a whole-company report, or one for a
   *  department archived since (it reads as No department, as a commitment filed under one does). */
  const filedUnder = (results: unknown): LiveDepartment | null => {
    const d = departmentOfResults(results)
    return d && live.some((x) => x.id === d.id) ? d : null
  }
  const relative = c.raw('relative') as RelativeLabels
  const fl = page.figureLabels

  /* ── what this seat may do ─────────────────────────────────────────────────────────── */
  const canGenerate = page.can('register.report.generate')
  const canExport = page.can('register.export')
  const company = tenant.accountKind !== 'personal'
  const kinds: string[] = REPORT_KINDS.filter((k) => k !== 'lease' || company)
  const reportItems: GenerateItem[] =
    canGenerate && !gate.blocked ? kinds.map((k) => ({ kind: k, label: reportKindWord(t, k), href: withQuery(routes.register.generate(k), deptQuery) })) : []
  /* The two files, as plain links (a document request, not a client navigation), beside
     Commitments since B1-R (V27): /register/commitments/export{,/accounting}. */
  const downloads: DownloadItem[] = canExport
    ? [
        ...(company ? [{ kind: 'schedule', label: t('reports.menu.schedule'), href: `/${page.locale}${routes.register.accountingExport}` }] : []),
        { kind: 'commitments', label: t('reports.menu.commitments'), href: `/${page.locale}${routes.register.commitmentsExport}` },
      ]
    : []

  /* ── the one sentence: what reports cover, or why none can be made ───────────────────── */
  const period = gate.month === null ? t('reports.noRecon') : t('reports.period', { month: monthWord(gate.month) })
  const blockedMessage = t('reports.gateSentence', { month: monthWord(gate.month), value: gate.worstDeltaPct === null ? '—' : pct(gate.worstDeltaPct.toString(), 2) })
  const openSources = { label: t('reports.blockedAction'), href: settingsHref('connections') }

  const actions = (
    <>
      {page.session?.impersonatedBy ? null : <DigestSwitch locale={page.locale} subscribed={subscribed} labels={{ label: t('reports.email'), saved: t('reports.emailSaved'), banner: page.banner }} />}
      <GenerateMenu label={reportItems.length > 0 ? t('reports.generate') : t('reports.download')} filled={reportItems.length > 0} reports={reportItems} downloads={downloads} />
    </>
  )

  /* ── the table: reports and weekly summaries, newest first ───────────────────────────── */
  type Line = { at: string; headline: string; row: SpendTableRow }
  const lines: Line[] = []
  /* Every row there is, before the chip filters it: the chips are drawn only when there is a
     list to filter (the Commitments rule). */
  const unfiltered = runs.length + history.digests.length
  for (const r of runs) {
    const department = departmentOfResults(r.results)
    if (!commitmentPasses(dept, filedUnder(r.results)?.id ?? null)) continue
    const vm = toViewModel(r)
    const headline: AppObservation = vm.block0.expected.suppressed
      ? { ...vm.block0.expected, suppressed: { ...vm.block0.expected.suppressed, show: t('reports.headlineSuppressed') } }
      : vm.block0.expected
    const href = withQuery(routes.register.report(r.id), deptQuery)
    // A report for a department names it, as its own title does ("… · Platform").
    const name = reportSubject(reportTitle(t, r), department)
    lines.push({
      at: r.generatedAt,
      headline: headline.suppressed ? 'suppressed' : String(headline.value),
      row: {
        key: `report:${r.id}`,
        href,
        cells: {
          name: (
            <InlineLink arrow={false} href={href} data-row-link="" data-report-row={r.id} data-code={r.kind} data-report-department={department?.id ?? ''}>
              {name}
            </InlineLink>
          ),
          created: <Relative iso={r.generatedAt} now={now} labels={relative} />,
          unused: headline,
          link: linkChip(t, r.state),
        },
        mobile: {
          title: name,
          chip: linkChip(t, r.state),
          meta: (
            <>
              <Relative iso={r.generatedAt} now={now} labels={relative} /> ·{' '}
              <FigureCell o={headline} column={{ unit: 'USD', decimals: 0 }} where="register:reports:table:unused" labels={fl} />
            </>
          ),
        },
      },
    })
  }
  // A weekly summary is the company's: filed under no department.
  for (const d of commitmentPasses(dept, null) ? history.digests : []) {
    const href = withQuery(routes.register.weeklySummary(d.weekStart), deptQuery)
    const name = weeklyTitle(t, d.weekStart)
    const at = d.sentAt ?? d.scheduledFor
    lines.push({
      at,
      headline: 'none',
      row: {
        key: `weekly:${d.weekStart}`,
        href,
        cells: {
          name: (
            <InlineLink arrow={false} href={href} data-row-link="" data-digest-week={d.weekStart}>
              {name}
            </InlineLink>
          ),
          created: <Relative iso={at} now={now} labels={relative} />,
          link: sentChip(t, d.sentAt),
        },
        mobile: { title: name, chip: sentChip(t, d.sentAt), meta: <Relative iso={at} now={now} labels={relative} /> },
      },
    })
  }
  lines.sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0))
  /* A value identical on every row is not a column (DESIGN-DIRECTION T2 "Constant sentence"). */
  const showUnused = new Set(lines.map((l) => l.headline)).size > 1

  /* ── the Alerts fold: the earlier alerts, and how alerts work ────────────────────────── */
  const nameOf = (subject: AlertSubject, label: string | null) => (subject === 'commitment' && label ? label : t(`alerts.subject.${subject}`))
  const { earlier } = partition(history.alerts)
  const earlierLines: EarlierAlertLine[] = earlier.map((a) => {
    const subject = subjectOf(a)
    return {
      id: a.id,
      href: targetOf(subject, a.commitmentId),
      code: a.alertType,
      severity: a.severity,
      title: nameOf(subject, a.commitmentLabel),
      sentence: t.has(`alerts.say.${a.alertType}`) ? t(`alerts.say.${a.alertType}`) : a.alertType,
      note: a.acknowledgedAt
        ? around(t.raw('alerts.seen') as string, 'when', <Relative iso={a.acknowledgedAt} now={now} labels={relative} />)
        : a.suppressedReason && t.has(`alerts.suppressed.${a.suppressedReason}`)
          ? t(`alerts.suppressed.${a.suppressedReason}`)
          : null,
    }
  })
  /* "Once per event", "once a day", in days, or in hours — never "every 0 hours" or "every 8,760
     hours" (alert-groups.ts `cooldownPhrase`). */
  const cooldownOf = (hours: number): string => {
    const p = cooldownPhrase(hours)
    switch (p.key) {
      case 'cooldownEach':
        return t('alerts.cooldownEach')
      case 'cooldownOnce':
        return t('alerts.cooldownOnce')
      case 'cooldownDaily':
        return t('alerts.cooldownDaily')
      case 'cooldownDays':
        return t('alerts.cooldownDays', { days: count(p.n) })
      case 'cooldown':
        return t('alerts.cooldown', { hours: count(p.n) })
    }
  }
  const typeLines: AlertTypeLine[] = ALERT_TYPE.map((type) => {
    const rule = history.rules.find((r) => r.alertType === type)
    return {
      type,
      name: t(`alerts.type.${type}.name`),
      trigger: t(`alerts.type.${type}.trigger`),
      channel: t(`alerts.type.${type}.channel`),
      cooldown: rule ? cooldownOf(rule.cooldownHours) : null,
      buckets: rule ? rule.buckets.join(' ') : '',
    }
  })

  /* ── the sheet the URL asks for ──────────────────────────────────────────────────────── */
  const closeHref = withQuery(routes.register.reports, deptQuery)
  const sheetKind = one(sp.sheet)
  const id = one(sp.id)
  const week = one(sp.week)
  const kind = one(sp.kind)
  let sheet: ReactNode = null
  if (sheetKind === 'report' && isRunId(id)) {
    /* The page's one full figure (rule 1): the report sheet's headline, the number that sheet is
       about. It is drawn here so scripts/lint-density.ts counts it in this file. */
    sheet = (
      <ReportSheet
        page={page}
        id={id}
        closeHref={closeHref}
        headline={(o) => <Figure o={o} density="full" where="register:reports:sheet:headline" labels={fl} methodHref={page.methodHref} />}
      />
    )
  }
  else if (sheetKind === 'weekly' && isWeek(week)) sheet = <WeeklySheet page={page} week={week} closeHref={closeHref} />
  else if (sheetKind === 'generate' && canGenerate && kind !== undefined && kinds.includes(kind)) {
    /* Who the report is for: the whole company, or one department — preselected from the chip. */
    const forWhom: GenerateFor | null =
      live.length > 0 ? { label: t('reports.gen.for'), whole: t('reports.gen.wholeCompany'), options: live, selected: dept.kind === 'one' ? dept.id : null } : null
    sheet = (
      <GenerateSheet
        kind={kind}
        locale={page.locale}
        closeHref={closeHref}
        labels={{
          title: reportKindWord(t, kind),
          period,
          close: c('sheet.close'),
          submit: t('reports.generateSubmit'),
          pending: t('common.working'),
          made: t('reports.gen.made'),
          once: t('reports.once'),
          link: t('reports.signedLink'),
          copy: t('reports.copy'),
          copied: t('reports.copied'),
          open: t('reports.sheet.open'),
          banner: page.banner,
        }}
        blocked={gate.blocked ? { note: t('reports.generateNote'), message: blockedMessage, action: openSources } : null}
        forWhom={forWhom}
      />
    )
  }

  return (
    <RegisterFrame {...frame} actions={actions}>
      <div data-template="table" data-reports="" className="flex flex-col gap-4">
        {gate.blocked ? (
          canGenerate ? (
            <div data-generation-blocked="">
              <Refusal code="recon_delta_blocked" rule={registerRefusalRule('recon_delta_blocked')} message={blockedMessage} action={openSources} labels={page.refusalLabels} />
            </div>
          ) : null
        ) : (
          <p className="m-0 max-w-[68ch]" data-reports-period={gate.month ?? ''}>
            {period}
          </p>
        )}

        {live.length > 0 && unfiltered > 0 ? (
          <DepartmentChips
            label={t('departments.label')}
            live={live}
            current={dept}
            hrefOf={(d) => withQuery(routes.register.reports, { dept: d })}
            words={{ all: t('departments.all'), none: t('departments.none') }}
          />
        ) : null}

        {lines.length === 0 ? (
          <EmptyState sentence={dept.kind === 'all' ? t('reports.empty') : t('departments.empty')} />
        ) : (
          <SpendTable
            where="register:reports:table"
            regionLabel={t('reports.title')}
            columns={[
              { id: 'name', header: t('reports.col.report'), width: '46%', clip: true },
              { id: 'created', header: t('reports.col.created') },
              ...(showUnused ? [{ id: 'unused', header: t('col.expectedStranded'), unit: 'USD' as const, decimals: 0 }] : []),
              { id: 'link', header: t('reports.col.link') },
            ]}
            rows={lines.map((l) => l.row)}
            caption={{ observedAt: now }}
            labels={page.tableLabels}
            figureLabels={fl}
          />
        )}

        <div className="border-t pt-3">
          <Fold name="alerts" summary={t('reports.alerts.title')} hint={t('reports.alerts.hint')}>
            <AlertHistory
              earlier={earlierLines}
              types={typeLines}
              labels={{
                earlier: t('alerts.earlier'),
                earlierEmpty: t('alerts.earlierEmpty'),
                how: t('alerts.how'),
                lines: [t('alerts.howUrgent'), t('alerts.howGotIt'), t('alerts.howNotSent')],
                typesNote: t('alerts.typesNote'),
              }}
            />
          </Fold>
        </div>
      </div>
      {sheet}
    </RegisterFrame>
  )
}
