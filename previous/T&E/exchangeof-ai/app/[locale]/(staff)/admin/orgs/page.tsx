/* /admin/orgs — Admin › Organisations: WHICH ORGANISATION OR PERSON IS THIS, AND ARE THEY ALLOWED
   IN? (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md §6.9; BUILD-SPEC-W3-7 V15 and §8.2.)

     Organisations
     [██Organisations██]  People
     Find an organisation [ north                        ] [Find]
     Part of its name. Each search is recorded.
     (nothing is listed until a search)

   SEARCH FIRST (founder Q-F2: "a search box, never an unfiltered list"; SECURITY-R2 SEC2-015,
   lens LP2-01). Before a search the Organisations view draws the box and nothing else — no
   table, no count. A search is three letters or more; it runs `findOrgs`, which reads at most
   twenty-one, shows twenty, spends one of the operator's sixty searches an hour and writes its
   REQUIRED `admin.orgs.search` row before a row renders. A search that cannot be recorded shows
   nothing.

   THE QUERY NEVER RIDES IN A URL (SEC2-020, lens LP2-05). The box POSTs to the sealing handler
   beside this page (./find/route.ts), which answers with an opaque `?s=` sealed for this operator
   and this view, for thirty minutes (components/admin/org-search.ts). This page opens the seal and
   runs the read; an expired or foreign seal is "That search has expired. Search again." An old
   `/admin/users?q=` bookmark lands here through its RETIRED row with its `q`, which is never read:
   the page answers with the same view, the `q` gone, and an empty search.

   PEOPLE is LP-3's audited search, moved (A6 §6.9, §11): part of a name or an organisation's
   name (a whole address is the reveal's, SEC2-019), twenty rows, the email masked in SQL, and
   the person's acts in their sheet. "Find people in …" from an organisation's sheet scopes it to
   that organisation (`findPeople(…, { orgId })`). Before a search it shows the one list LP-3
   drew unasked: our own staff and index seats whose trading prohibition is out of date, when
   there are any.

   THE ORGANISATION SHEET HAS NO MEMBER TABLE (_sheets/org.tsx). The table's "Verified to" column
   and the sheet's jurisdiction are not drawn: they are compliance's facts, which neither read
   selects (ADR-0012).

   GATE FIRST (tests/perimeter/area-gates.test.ts). The area gate is asked about the whole href —
   the explicit view and the open sheet — so a view's or a sheet's own read rule (`QUERY_READ`)
   refuses with its row before anything is read; the frame keeps the bare path so the rail stays
   lit.

   CREATE ORGANISATION (Round 3 · Stage 6, plan Part 4d). For a seat that holds `admin.orgs` the
   header carries one button, "Create organisation", which opens `?sheet=new-org` over this page
   (_sheets/org.tsx `AdminNewOrgSheet`): a provider, a regulator or the index administrator, for a
   person who already has an account. The search stays the page's only content.

   THE DOOR IS OUTLINE (Round 4 · Part 1, P31/P31p, 11 Oct 2026): the page has no filled act — the
   search is sent with Enter (its button is `sr-only`, components/admin/admin-search.tsx), and the
   one filled submit of the bootstrap is in the sheet it opens (S60). */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { AdminFrame } from '@/components/admin/admin-frame'
import { adminCommonLabels, one } from '@/components/admin/admin-labels'
import { AdminSearch } from '@/components/admin/admin-search'
import { AdminTable, type AdminColumn, type AdminRow } from '@/components/admin/admin-table'
import { roleName } from '@/components/admin/glosses'
import { searchPageHref, type OrgsSearchScope } from '@/components/admin/org-search'
import { adminRefusalRule } from '@/components/admin/refusals'
import { adminFormLabels } from '@/components/admin/form-labels'
import { gateHref, pickView, ViewStrip } from '@/components/admin/views'
import { areaGate } from '@/components/auth/customer-gate'
import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { Button } from '@/components/ui/button'
import { Refusal } from '@/components/app/refusal'
import { StateChip } from '@/components/figure/state-chip'
import { userStatusTone } from '@/components/figure/state-groups'
import { Link, redirect } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { openSearch } from '@/lib/actions/admin/search'
import { can } from '@/lib/auth/access'
import { getSession } from '@/lib/auth/session'
import { isUuid } from '@/lib/ids'
import { findOrgs, orgSheet, ORGS_QUERY_MAX, type OrgRow, type OrgsFound } from '@/lib/queries/admin/orgs'
import { findPeople, listUsers, PEOPLE_QUERY_MAX, type AdminUserRow, type PeopleFound } from '@/lib/queries/admin/users'
import { routes, withQuery } from '@/lib/routes'
import { AdminNewOrgSheet, AdminOrgSheet, kindWord, Standing } from '../_sheets/org'
import { AdminPersonSheet } from '../_sheets/person'

/** The search's record could not be written (`writeAudit({ required: true })`): by code, so a
 *  module copy of `AuditUnavailable` still matches. */
function isAuditUnavailable(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'audit_unavailable'
}

/** Runs `read`, or answers 'unrecorded' when its required row could not be written. */
async function recorded<T>(read: () => Promise<T>): Promise<T | 'unrecorded'> {
  try {
    return await read()
  } catch (e) {
    if (!isAuditUnavailable(e)) throw e
    return 'unrecorded'
  }
}

const SHEETS = ['org', 'person'] as const
type SheetKind = (typeof SHEETS)[number]

export default async function AdminOrgsPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('admin')
  const session = await getSession()
  const sp = await searchParams
  const may = (p: Parameters<typeof can>[1]) => session !== null && can(session, p)

  const askedSheet = one(sp.sheet)
  const sheet: SheetKind | null = askedSheet !== null && (SHEETS as readonly string[]).includes(askedSheet) ? (askedSheet as SheetKind) : null
  const sheetId = sheet ? one(sp.id) : null
  // "Create organisation" — drawn only for the seat that may make one (the action asks again).
  const newOrg = askedSheet === 'new-org' && may('admin.orgs')
  const { view, explicit } = pickView('admin.orgs', one(sp.view), may)

  const refused = await areaGate(session, locale as Locale, gateHref(routes.admin.orgs, { view: explicit, sheet: sheet && sheetId ? sheet : newOrg ? 'new-org' : null }), {
    message: t('guard.permissionDenied'),
  })
  if (refused) return refused
  if (!session) return <AdminFrame locale={locale} current={routes.admin.orgs} title={t('orgs.title')}>{null}</AdminFrame>

  // LP-3's GET search is gone: a `q` in the address (an old bookmark) is never read, and does not stay.
  if (one(sp.q) !== null) redirect({ href: withQuery(routes.admin.orgs, { view: explicit }), locale: locale as Locale })

  const scope: OrgsSearchScope = view === 'people' ? 'people' : 'orgs'
  const token = one(sp.s)
  const query = token ? openSearch(token, { actor: session.userId, scope }) : null
  const expired = token !== null && query === null
  const short = one(sp.short) === '1'
  const askedOrg = scope === 'people' ? one(sp.org) : null
  const orgId = askedOrg !== null && isUuid(askedOrg) ? askedOrg : null

  const labels = await adminCommonLabels()
  const tabs = <ViewStrip tabKey="admin.orgs" current={view} holds={may} label={t('orgs.title')} />
  const clearHref = searchPageHref(scope, { orgId })

  /* The page's own address with its view, search and scope, for the sheets' close and return. */
  const hereHref = searchPageHref(scope, { orgId, s: token })
  const sheetHrefs = sheet && sheetId ? { closeHref: hereHref, selfHref: withQuery(hereHref, { sheet, id: sheetId }) } : null

  let body: ReactNode
  let personRows: AdminUserRow[] = []

  if (scope === 'orgs') {
    const found: OrgsFound | null | 'unrecorded' = query ? await recorded(() => findOrgs(session, query)) : null
    body = (
      <div className="grid grid-cols-1 gap-6" data-template="table" data-admin-orgs="">
        <AdminSearch
          locale={locale as Locale}
          scope="orgs"
          maxLength={ORGS_QUERY_MAX}
          tooShort={short}
          clearHref={query ? clearHref : undefined}
          labels={{ label: t('orgs.search'), hint: t('orgs.searchHint'), tooShort: t('orgs.tooShort'), submit: t('users.findSubmit'), clear: t('users.findClear') }}
        />
        <SearchOutcome expired={expired} found={found} labels={labels.refusal} locale={locale} t={t}>
          {(f: OrgsFound) =>
            f.rows.length === 0 ? (
              <EmptyState sentence={t('orgs.none')} />
            ) : (
              <div className="grid grid-cols-1 gap-2" data-orgs-found={f.rows.length}>
                <OrgsTable rows={f.rows} token={token} selected={sheet === 'org' ? sheetId : null} labels={labels.table} t={t} />
              </div>
            )
          }
        </SearchOutcome>
      </div>
    )
  } else {
    const scopeOrg: OrgRow | null = orgId && may('admin.orgs') ? await orgSheet(session, orgId) : null
    const found: PeopleFound | null | 'unrecorded' = query ? await recorded(() => findPeople(session, query, orgId ? { orgId } : {})) : null
    // Before a search: our own seats whose trading prohibition is out of date (LP-3), and no one else.
    const stale: AdminUserRow[] = query === null && !orgId ? await listUsers(session, { staleOnly: true }) : []
    personRows = [...(found && found !== 'unrecorded' ? found.rows : []), ...stale]
    body = (
      <div className="grid grid-cols-1 gap-6" data-template="table" data-admin-people="">
        <AdminSearch
          locale={locale as Locale}
          scope="people"
          orgId={orgId}
          maxLength={PEOPLE_QUERY_MAX}
          tooShort={short}
          clearHref={query ? clearHref : undefined}
          labels={{
            label: scopeOrg ? t('orgs.sheet.findPeople', { org: scopeOrg.displayName }) : t('users.find'),
            hint: t('users.findHint'),
            tooShort: t('users.findTooShort'),
            submit: t('users.findSubmit'),
            clear: t('users.findClear'),
          }}
        />
        <SearchOutcome expired={expired} found={found} labels={labels.refusal} locale={locale} t={t}>
          {(f: PeopleFound) =>
            f.rows.length === 0 ? (
              <EmptyState sentence={t('users.findNone')} />
            ) : (
              <div className="grid grid-cols-1 gap-2" data-people-found={f.rows.length}>
                <PeopleTable rows={f.rows} token={token} orgId={orgId} labels={labels.table} t={t} />
                {f.more ? <p className="m-0 text-footnote text-muted-foreground">{t('users.findMore')}</p> : null}
              </div>
            )
          }
        </SearchOutcome>
        {stale.length > 0 ? (
          <section className="grid grid-cols-1 gap-2" data-people-stale="">
            <h2 className="m-0 text-callout font-semibold">{t('overview.kpiProhibition')}</h2>
            <PeopleTable rows={stale} token={null} orgId={null} labels={labels.table} t={t} />
          </section>
        ) : null}
      </div>
    )
  }

  const create = may('admin.orgs') ? (
    <Button asChild variant="outline">
      <Link href={withQuery(hereHref, { sheet: 'new-org' })} scroll={false} className="plain" data-create-org="">
        {t('orgs.create.open')}
      </Link>
    </Button>
  ) : undefined

  return (
    <AdminFrame locale={locale} current={routes.admin.orgs} title={t('orgs.title')} tabs={tabs} aside={create}>
      {body}
      {newOrg ? <AdminNewOrgSheet locale={locale as Locale} closeHref={hereHref} selfHref={withQuery(hereHref, { sheet: 'new-org' })} /> : null}
      {sheet === 'org' && sheetId && sheetHrefs ? <AdminOrgSheet session={session} locale={locale as Locale} id={sheetId} {...sheetHrefs} /> : null}
      {sheet === 'person' && sheetId && sheetHrefs ? (
        <AdminPersonSheet session={session} locale={locale as Locale} id={sheetId} row={personRows.find((r) => r.userId === sheetId) ?? null} {...sheetHrefs} />
      ) : null}
    </AdminFrame>
  )
}

/** What a search answered, when it is not rows: an expired seal, a record that could not be
 *  written, or a refusal (the hourly budget; a whole address). Rows go to `children`. */
async function SearchOutcome<F extends { refused: string | null }>({
  expired,
  found,
  labels,
  locale,
  t,
  children,
}: {
  expired: boolean
  found: F | null | 'unrecorded'
  labels: { label: string; rule: string; audited: string }
  locale: string
  t: T
  children: (f: F) => ReactNode
}) {
  if (expired) return <EmptyState sentence={t('shared.refused.search_expired')} />
  if (found === null) return null
  if (found === 'unrecorded') return <EmptyState sentence={t('users.findUnrecorded')} />
  if (found.refused) {
    const formLabels = await adminFormLabels(locale, routes.admin.orgs)
    return (
      <Refusal
        code={found.refused}
        rule={adminRefusalRule(found.refused as Parameters<typeof adminRefusalRule>[0])}
        message={formLabels.refused[found.refused]}
        fallback={formLabels.refusedFallback}
        labels={labels}
      />
    )
  }
  return <>{children(found)}</>
}

type T = Awaited<ReturnType<typeof getTranslations>>

/** Organisation · Kind · People · Standing — the row opens the organisation's sheet. */
function OrgsTable({ rows, token, selected, labels, t }: { rows: OrgRow[]; token: string | null; selected: string | null; labels: Parameters<typeof AdminTable>[0]['labels']; t: T }) {
  const columns: AdminColumn[] = [
    { id: 'name', header: t('users.org'), width: '40%', clip: true },
    { id: 'kind', header: t('orgs.col.kind'), width: '24%' },
    { id: 'people', header: t('orgs.col.people'), unit: 'count', decimals: 0, width: '14%' },
    { id: 'standing', header: t('orgs.col.standing') },
  ]
  const data: AdminRow[] = rows.map((o) => {
    // The builder the whole app uses for an organisation (a sheet over this page from W6-R), with
    // the sealed search kept so closing the sheet returns to these rows.
    const href = withQuery(routes.admin.org(o.id), { s: token })
    const kind = (
      <span title={o.orgType} data-code={o.orgType}>
        {kindWord(t, o.orgType)}
      </span>
    )
    return {
      key: o.id,
      href,
      cells: {
        name: (
          <InlineLink href={href} arrow={false} data-row-link="" data-slug={o.slug}>
            {o.displayName}
          </InlineLink>
        ),
        kind,
        people: o.memberCount,
        standing: <Standing suspended={o.suspended} t={t} />,
      },
      mobile: { title: o.displayName, chip: <Standing suspended={o.suspended} t={t} />, meta: kind },
    }
  })
  return <AdminTable columns={columns} rows={data} labels={labels} where="admin:orgs:found" selectedKey={selected ?? undefined} regionLabel={t('orgs.title')} />
}

/** Name · Organisation · Role · Standing — the row opens the person's sheet (the reason step). */
function PeopleTable({ rows, token, orgId, labels, t }: { rows: AdminUserRow[]; token: string | null; orgId: string | null; labels: Parameters<typeof AdminTable>[0]['labels']; t: T }) {
  const columns: AdminColumn[] = [
    { id: 'name', header: t('users.name'), width: '28%', clip: true },
    { id: 'org', header: t('users.org'), width: '30%', clip: true },
    { id: 'role', header: t('users.role'), width: '20%', hideBelowMd: true },
    { id: 'status', header: t('users.status') },
  ]
  const data: AdminRow[] = rows.map((u) => {
    const href = withQuery(routes.admin.person(u.userId), { s: token, org: orgId })
    const status = (
      <span className="flex flex-wrap items-center gap-1.5">
        <StateChip code={u.status} gloss={t(`users.statusShort.${u.status}` as never)} tone={userStatusTone(u.status)} />
        {u.prohibitionRequired && u.prohibitionOk === false ? <StateChip code="stale" gloss={t('users.prohibitionStale')} tone="progress" /> : null}
      </span>
    )
    const role = u.role ? (
      <span title={u.role} data-code={u.role}>
        {roleName(t, u.role)}
      </span>
    ) : (
      '—'
    )
    return {
      // A person with two seats is two rows.
      key: `${u.userId}:${u.organizationName ?? ''}`,
      href,
      cells: {
        name: (
          <InlineLink href={href} arrow={false} data-row-link="" data-user={u.userId}>
            {u.name}
          </InlineLink>
        ),
        org: u.organizationName ?? '—',
        role,
        status,
      },
      mobile: { title: u.name, chip: status, meta: u.organizationName ?? undefined },
    }
  })
  return <AdminTable columns={columns} rows={data} labels={labels} where="admin:orgs:people" regionLabel={t('orgs.views.people')} />
}

