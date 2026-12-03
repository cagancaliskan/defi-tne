/* /compliance — Compliance › To do: compliance's one list (Wave 5, W5-L3, 26 Sep 2026;
   w5-staff-lists.md §5.4, W5-1, W5-3, W5-7, W5-11; BUILD-SPEC-W3-7 V18; DESIGN-DIRECTION T1).

   Every compliance seat lands here, on one list: "6 things need you. One is late." and then the rows
   — halts in force first (with their one chip), then late items, then items by due time. Every row
   is a LINK ROW: it opens the item as a sheet over this list (`?sheet=<kind>&id=<id>`), because
   every compliance decision needs its evidence first — no button, no form in a row (A5 W5-3). What
   waits on someone else (a two-person request the reader asked for, a person the reader added) sits
   under "Waiting on someone else", uncounted. No number boxes, no chart, no filter, no intro.

   UNDER THE LIST, TWO FACTS THAT ARE NOT WORK (W5-11): buyers over their concentration cap and
   verifications about to expire, each one muted line with a link to its page, drawn only when not
   zero. Neither has a compliance decision in the product.

   THE OFFICERS READ COUNTS, NEVER NAMES (A5 W5-7; founder answer 5; ADR-0012). The same page, in
   counts mode: a halt restore someone else asked for and this officer may approve comes first, with
   "Review"; then the halts in force (officers read halts in full); then one group, "With the
   compliance team" — one 40px row per kind with work open, "{n} open · {m} late", not a link, no
   name, no organisation (`composeComplianceCounts`, from the overview's counts, numbers only by
   construction). An officer opens a halt's sheet here and no other (`<ComplianceSheet>`).

   ONE READ OF THE LIST. `staffWorkFor` is cached per request, so the list here and the bell in the
   header count the same rows (R14). The page gates first (the area and its read rule), then reads
   the URL, then the list. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { InlineLink } from '@/components/app/inline-link'
import { WorkList } from '@/components/app/work-list'
import type { WorkEntry } from '@/components/app/work-rows'
import { areaGate } from '@/components/auth/customer-gate'
import { ComplianceFrame } from '@/components/compliance/frame'
import { renderStaffRows, staffHeading } from '@/components/staff/staff-rows'
import type { Locale } from '@/i18n/routing'
import { can } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { count } from '@/lib/fmt/fmt-v0'
import { complianceOverview } from '@/lib/queries/compliance/overview'
import { composeComplianceCounts, fetchComplianceFacts, infoLines, type ComplianceCount } from '@/lib/queries/staff/compliance'
import { countNeeds, staffWorkFor, stepOf, type StaffRow } from '@/lib/queries/staff/work-queue'
import { pathOf, routes } from '@/lib/routes'
import { ComplianceSheet, parseComplianceSheet, type SheetLink } from './_sheets'

/** The `kind:id` key a row opens as a sheet over To do, when it does. */
function sheetKeyOf(row: StaffRow): string | null {
  if (pathOf(row.href) !== routes.compliance.root) return null
  const q = new URLSearchParams(row.href.slice(row.href.indexOf('?') + 1))
  const kind = q.get('sheet')
  const id = q.get('id')
  return kind && id ? `${kind}:${id}` : null
}

/** One count of the officers' group: the kind's word, and "{n} open · {m} late". Not a link. */
function CountRow({ c, word, figures }: { c: ComplianceCount; word: string; figures: string }) {
  return (
    <div data-count-row={c.kind} className="flex min-h-10 flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-body">
      <span>{word}</span>
      <span className="text-footnote text-muted-foreground tabular-nums">{figures}</span>
    </div>
  )
}

export default async function ComplianceTodoPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('compliance')
  const session = await getSession()
  const refused = await areaGate(session, locale as Locale, routes.compliance.root, { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) {
    // The frame says "sign in" to a visitor without a session.
    return <ComplianceFrame locale={locale} current={routes.compliance.root} title={t('todo.title')}>{null}</ComplianceFrame>
  }

  const rt = await getTranslations()
  const caseReader = can(session, 'compliance.case.read')
  const sheet = parseComplianceSheet(routes.compliance.root, await searchParams)
  const rows = (await staffWorkFor(session)).compliance
  const now = clock().iso()
  const need = countNeeds(rows)
  const entries: WorkEntry[] = renderStaffRows(rows, { t: rt, locale: locale as Locale, now, surface: 'page' })

  let after = null
  if (caseReader) {
    // The info lines' counts come with the same (cached) facts the list was composed from.
    const facts = await fetchComplianceFacts(session)
    const lines = infoLines(facts.info)
    if (lines.length > 0) {
      after = lines.map((l) => (
        <p key={l.key} className="m-0" data-work-info={l.kind}>
          {rt(l.key as never, l.vars as never)}{' '}
          <InlineLink href={l.href}>{rt(l.labelKey as never)}</InlineLink>
        </p>
      ))
    }
  } else {
    // Counts mode: numbers only, by construction.
    const overview = await complianceOverview(session)
    const { counts } = composeComplianceCounts(overview, [], [])
    for (const c of counts) {
      entries.push({
        key: `count:${c.kind}`,
        kind: 'count',
        name: t(`todo.plural.${c.kind}` as never),
        mine: false,
        node: (
          <CountRow
            key={`count:${c.kind}`}
            c={c}
            word={t(`todo.plural.${c.kind}` as never)}
            figures={c.late > 0 ? t('todo.countOpenLate', { n: count(c.open), m: count(c.late) }) : t('todo.countOpen', { n: count(c.open) })}
          />
        ),
      })
    }
  }

  /* The sheet steps through the rows that open a sheet here, in the list's order; after a decision
     it offers the first row that still needs the reader and is not this record. */
  const selfKey = sheet ? `${sheet.kind}:${sheet.id}` : null
  const self = selfKey ? rows.find((r) => sheetKeyOf(r) === selfKey) : undefined
  const around = self ? stepOf(rows, self.key) : { prev: null, next: null }
  const nextRow = sheet ? rows.find((r) => r.counted && sheetKeyOf(r) !== null && sheetKeyOf(r) !== selfKey) : undefined
  const afterLink: SheetLink | null = nextRow ? { href: nextRow.href, label: rt('common.staff.stepper.nextItem', { item: rt(nextRow.title.key as never, nextRow.title.vars as never) }) } : null

  return (
    <ComplianceFrame locale={locale} current={routes.compliance.root} title={t('todo.title')}>
      <WorkList
        entries={entries}
        count={need.n}
        heading={staffHeading(rt, locale as Locale, need)}
        othersName={caseReader ? rt('common.work.othersName') : t('todo.team')}
        after={after}
      />
      {sheet ? (
        <ComplianceSheet
          {...sheet}
          session={session}
          locale={locale as Locale}
          stepper={{ prev: around.prev?.href ?? null, next: around.next?.href ?? null }}
          after={afterLink}
        />
      ) : null}
    </ComplianceFrame>
  )
}
