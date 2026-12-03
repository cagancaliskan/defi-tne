/* <IndexFrame> and `indexContext()` — what every /index page shares.

   The (index) route group's layout (P2) already refuses a staff seat and writes
   `barrier_crossing_attempt`. This frame adds the other half: these administration pages
   are for the administrator's own seats only (index_admin, index_analyst, the oversight
   members — plan page map "Index (benchmark_admin)"). Anyone else — a customer, a
   provider, and the regulator's `reader` seat — gets a named REF and an audit row, not a
   403 and not a blank (product.md §0).

   `ctx.allowed` reads `mayEnterArea` (lib/auth/access.ts, P2's) — the one predicate
   `AREAS_BY_ROLE` (lib/queries/auth/shell.ts) backs, already exhaustively checked role ×
   area in tests/actions/auth/area-gate.test.ts — rather than a second, hand-maintained role
   list. A prior build kept its own `INDEX_READ_ROLES` set here that also (wrongly) admitted
   `reader`, which both contradicted `AREAS_BY_ROLE` (reader's only area is `regulator`,
   never `index`) and crashed: `computeWindow` → `windowRows` reads
   `market.v_slice_for_index`, a view granted to `app_index` only (0012_grants.sql:101) and
   missed by the late-grants backfill (0017_late_table_grants_rls.sql, whose loop is
   `relkind IN ('r','p')` — tables, never views) — `reader` got a raw `permission denied for
   view v_slice_for_index` 500 instead of the REF below. `app_regulator` does hold SELECT on
   `index.*` at the database layer (ADR-10; integrity.md §2.4 layer 1), but that grant backs
   the regulator's OWN read-only landing (`/regulator`, owned by P5-I; plan page map row
   "Admin (ops_admin)"), not this administrator console — the two-list drift is exactly the
   failure mode `mayEnterArea` was built to close for `MarketFrame`/`RegisterFrame`
   (components/auth/customer-gate.tsx), and this frame had not been moved onto it yet. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { PageHeader } from '@/components/app/page-header'
import { Shell, type ShellWidth } from '@/components/app/shell'
import { areaGate } from '@/components/auth/customer-gate'
import { StaffHeader } from '@/components/staff/staff-header'
import type { TableLabels } from '@/components/app/data-table'
import type { FigureKindWords, FigureLabels } from '@/components/figure/labels'
import type { Locale } from '@/i18n/routing'
import { can, mayEnterArea } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { getSession, type AppSession } from '@/lib/auth/session'
import { authedShellData } from '@/lib/queries/auth/shell'
import { routes } from '@/lib/routes'
import type { IndexFormLabels } from './action-form'
import { INDEX_REFUSALS } from './refusals'

export type IndexContext = {
  session: AppSession | null
  allowed: boolean
  tableLabels: TableLabels
  figureLabels: Partial<FigureLabels> & { sourceKinds?: FigureKindWords }
  refusalLabels: { label: string; rule: string; audited: string }
  /** Form labels with the area's refusal sentences filled in. */
  form: (submit: string, done?: string) => IndexFormLabels
  can: (permission: Permission) => boolean
}

export async function indexContext(): Promise<IndexContext> {
  const session = await getSession()
  const t = await getTranslations('index')
  const c = await getTranslations('common')
  const refusalLabels = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }
  const refusals: Record<string, string> = {}
  for (const code of Object.keys(INDEX_REFUSALS)) refusals[code] = t(`refusal.${code}`)
  return {
    session,
    allowed: !!session && mayEnterArea(session, 'index'),
    tableLabels: {
      empty: c('table.empty'),
      previous: c('table.previous'),
      next: c('table.next'),
      sortAscending: c('table.sortAscending'),
      sortDescending: c('table.sortDescending'),
      scrollRegion: c('table.scrollRegion'),
      sortNone: c('table.sortNone'),
      qualityLegend: c('figure.qualityLegend'),
      page: c.raw('table.page') as string,
      rowsShown: c.raw('table.rowsShown') as string,
    },
    figureLabels: {
      n: c.raw('figure.n') as string,
      pairs: c.raw('figure.pairs') as string,
      complete: c.raw('figure.complete') as string,
      method: c('figure.method'),
      draft: c('figure.draft'),
      suppressed: c('figure.suppressed'),
      provenance: c('figure.provenance'),
      /* The full row's source-kind word on a screen (the series page's headline figure). */
      sourceKinds: c.raw('figure.sourceKind') as FigureKindWords,
    },
    refusalLabels,
    form: (submit, done) => ({ submit, submitting: t('shared.submitting'), done: done ?? t('shared.done'), fallback: t('shared.error'), refusal: refusalLabels, refusals }),
    can: (p) => !!session && can(session, p),
  }
}

export async function IndexFrame({
  locale,
  current,
  ctx,
  title,
  lede,
  /** Right of the title: the page's own primary action. */
  actions,
  /** Extra standing context under the title, beside the barrier notice. */
  meta,
  /** `wide` for a route whose table is wider than the document measure. */
  width = 'measure',
  /** A workspace owns the screen (charts spec C3, §4.3): the Shell's `fit` at full width, so the
   *  document does not scroll at ≥ md, and NO PageHeader — the workspace's own header row carries
   *  the h1 (one h1, and no band above a region that takes the whole height). The gate is the
   *  same either way. Used only by /index/series/[id]?chart=technical. */
  fit = false,
  /** The href the gate asks, when it is more than `current`: a sheet with its own read rule
   *  (`?sheet=new-series`, lib/auth/page-read.ts QUERY_RULES) is refused to a seat that reads
   *  the page but not the sheet, with the REF and its audit row. `current` stays the rail's. */
  gate,
  children,
}: {
  locale: string
  current: string
  ctx: IndexContext
  title: string
  lede?: string
  actions?: ReactNode
  meta?: ReactNode
  width?: ShellWidth
  fit?: boolean
  gate?: string
  children: ReactNode
}) {
  const shell = await authedShellData(ctx.session, locale as Locale, current)
  const t = await getTranslations('index')
  const a = await getTranslations('auth')

  if (!ctx.session) {
    return (
      <Shell {...shell}>
        <EmptyState sentence={a('guard.signInRequired')} action={{ label: a('login.submit'), href: routes.auth.login }} />
      </Shell>
    )
  }

  // The shared gate (components/auth/customer-gate.tsx): a staff seat meets GOV3's
  // `barrier_crossing` (the same row the (index) layout wrote — one per request), any other
  // seat outside the index area a `permission_denied` with its `index.access_denied` row.
  // `ctx.allowed` is the same predicate, so no page below has queried for a refused seat.
  const refused = await areaGate(ctx.session, locale as Locale, gate ?? current, { title, message: t('refusal.index_role_required') })
  if (refused) return refused

  /* No crumb trail here (M4, 23 Sep 2026; debt #35). This frame built one — Overview /
     <parent> / <title>, from a `parent` prop the two detail pages passed — for a <PageHeader>
     that had not drawn a crumb since B7, so deleting it changes nothing on screen. Where a page
     sits is the shell's breadcrumb in the top bar (the area, then the lit rail item). */
  /* THE STAFF HEADER (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.1): past the gate, the
     Shell's header carries Halt… (for a seat that may halt) and the staff bell, through its `aside`
     (components/staff/staff-header.tsx). Never on a refusal or a signed-out page. This frame's own
     `aside` prop is still the page's actions beside the title. */
  const header = <StaffHeader session={ctx.session} locale={locale as Locale} />
  if (fit) {
    return (
      <Shell {...shell} width="full" fit aside={header}>
        {children}
      </Shell>
    )
  }

  // The meta row is drawn only when it has something in it: an empty row is a gap.
  const notice = current === routes.index.root
  return (
    <Shell {...shell} width={width} aside={header}>
      <PageHeader
        title={title}
        lede={lede}
        actions={actions}
        meta={
          !notice && !meta ? undefined : (
          <>
            {/* GOV3 is the standing fact about this whole area, not a decoration: it is a
                label in the foreground ink, so it reads as the area's own notice rather than a
                caption. No rail beside it (founder, 24 Sep 2026: no marker line anywhere). It
                is said ONCE, on the area's first page (Wave 1 quiet pass, 24 Sep 2026): the
                same sentence under every title in the area is furniture a reader stops
                reading, and the barrier itself is enforced by the layout, not by the notice. */}
            {notice ? <span className="label text-foreground">{t('shared.barrierNotice')}</span> : null}
            {meta}
          </>
          )
        }
      />
      {children}
    </Shell>
  )
}

/* The area's titled region. It used to be declared here, taking `lede`, while
   components/register/frame.tsx declared a second one taking `note` — two `Section`s with
   clashing props. One now, in components/app/panel.tsx, for every area. */
export { Panel, Section } from '@/components/app/panel'
