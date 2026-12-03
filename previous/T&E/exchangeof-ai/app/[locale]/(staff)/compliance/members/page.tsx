/* /compliance/members — Compliance › Members (Wave 6, W6-L2, 26 Sep 2026; w6-staff-merges.md §6.6;
   BUILD-SPEC-W3-7 V11, V15, §7.1 P28; DESIGN-DIRECTION T2).

     Members
     ┌ Member                 Kind       Verified to   Standing        Last check ┐
     │ Demir Yazılım          Company    Buy           [In review]     today      │   a row opens its file
     │ Northwind Systems Inc  Company    Sell          [Active]        12 days ago│
     └ 25 of 31 rows · Page 1 of 2                             Previous   Next    ┘

   "What do we know about this member, and are they cleared to trade?" One table of the customer
   organisations — name, kind, how far they are verified, their standing and their last check —
   sorted by name, 25 a page. A row opens the member file as a sheet over the list
   (`?sheet=member&id=`, app/[locale]/(staff)/compliance/_sheets/member.tsx), which absorbs the
   business-check detail, the re-verification history, the trusted payout accounts and card-cap use
   the queue pages carried. Nothing is decided here: a decision is taken in To do (V11).

   SEARCH BY NAME, NEVER BY EMAIL (Round 4 · Part 2, debt register #68; A6 §6.6). Above the table,
   one box — "Search by name or organisation" — that POSTs to ./find/route.ts, so the query never
   rides in a URL: the handler seals it for this officer (`sealSearch`, scope `members`) and answers
   with the opaque `?s=`. This page opens the seal, spends one search from the officer's hourly
   budget (`takeSearchBudget`, shared with the admin searches; spent → "Too many searches…"),
   writes the search's REQUIRED audit row (`compliance.members.search`) — a keyed hash of the
   query, its length and shape, never the text (`searchAuditFacts`) — and only then reads
   `memberList` with the query. A query with an
   `@`, or too short or too long, comes back as `?retry=1` and is not run. The box is the stock
   input group the admin search composes (21st.dev #29850, searched again 12 Oct 2026); Enter sends
   it and its button is read out, not drawn. No list row shows an email, an address or a person: a
   member is its organisation's name.

   The page gates first (the compliance area and `/compliance(/.*)?`'s `compliance.case.read`), then
   reads the URL, then the list; the sheet reads through that gated session only. */
import { Search } from 'lucide-react'
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { InlineLink } from '@/components/app/inline-link'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { areaGate } from '@/components/auth/customer-gate'
import { ComplianceFrame } from '@/components/compliance/frame'
import { memberAsk, memberHref, membersHref, pageOf, tierWordKey } from '@/components/compliance/records-model'
import { ComplianceTable, type ComplianceColumn, type ComplianceRow } from '@/components/compliance/table'
import { complianceTableLabels } from '@/components/compliance/table-labels'
import { StateChip } from '@/components/figure'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { getPathname, Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { openSearch, searchAuditFacts, takeSearchBudget } from '@/lib/actions/admin/search'
import { getSession, type AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { memberList, type MemberRow } from '@/lib/queries/compliance/members'
import { writeAudit } from '@/lib/queries/auth/audit'
import { routes } from '@/lib/routes'
import { MEMBERS_QUERY_MAX, membersSearchHref } from '../_views/members-search'
import { MemberSheet, STANDING_TONE } from '../_sheets/member'

/** The search box: a label, one field in the stock input group, a read-out submit, one sentence. */
function MembersSearch({ locale, labels, retry, clearHref }: { locale: Locale; labels: { label: string; hint: string; submit: string; clear: string }; retry: boolean; clearHref: string | null }) {
  const id = 'members-find'
  return (
    <form method="post" action={getPathname({ locale, href: routes.compliance.membersFind() })} role="search" className="grid max-w-xl grid-cols-1 gap-1.5" data-members-search="">
      <label htmlFor={id} className="text-footnote text-muted-foreground">
        {labels.label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="min-w-0 flex-1">
          <InputGroupAddon>
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput id={id} type="search" name="q" maxLength={MEMBERS_QUERY_MAX} autoComplete="off" aria-describedby={`${id}-hint`} />
        </InputGroup>
        <button type="submit" tabIndex={-1} className="sr-only">
          {labels.submit}
        </button>
        {clearHref ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={clearHref} scroll={false}>
              {labels.clear}
            </Link>
          </Button>
        ) : null}
      </div>
      <p id={`${id}-hint`} className="m-0 text-footnote text-muted-foreground" role={retry ? 'status' : undefined} data-search-retry={retry ? '' : undefined}>
        {labels.hint}
      </p>
    </form>
  )
}

type MemberSearch = { query: string; refused: boolean }

/** The sealed search the URL carries, opened for this officer, with its budget spent and its
 *  refusal recorded — or null when there is none (an expired or foreign seal reads as none). */
async function openMemberSearch(session: AppSession, sealed: string | null): Promise<MemberSearch | null> {
  const query = sealed ? openSearch(sealed, { actor: session.userId, scope: 'members' }) : null
  if (query === null) return null
  if (await takeSearchBudget(session)) return { query, refused: false }
  await recordSearch(session, query, { outcome: 'refused', reason: 'search_budget' })
  return { query, refused: true }
}

/* The search's REQUIRED row: the keyed hash, length and shape of the query, never its text
   (`compliance.members.search`, domain/audit/actions.ts; the shape /admin/orgs writes for its own
   search, under this area's name). */
async function recordSearch(session: AppSession, query: string, meta: Record<string, string | number | boolean | null>): Promise<void> {
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: 'compliance.members.search',
    ip: session.ip,
    meta: { ...searchAuditFacts(query), ...meta },
    required: true,
  })
}

export default async function ComplianceMembersPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('compliance')
  const session = await getSession()
  const refused = await areaGate(session, locale as Locale, routes.compliance.members, { message: t('guard.permissionDenied') })
  if (refused) return refused
  const sp = await searchParams
  const page = pageOf(sp)
  const ask = memberAsk(sp)
  const sealed = typeof sp.s === 'string' && sp.s !== '' ? sp.s : null
  const search = session ? await openMemberSearch(session, sealed) : null
  const s = search ? sealed : null
  const list = session && !search?.refused ? await memberList(session, { page, nameContains: search?.query ?? null }) : null
  if (session && search && !search.refused && list) await recordSearch(session, search.query, { results: list.total })
  const [c, labels] = await Promise.all([getTranslations('common'), complianceTableLabels()])
  const relative = c.raw('relative') as RelativeLabels
  const now = clock().iso()

  const tier = (r: MemberRow): string => {
    const key = tierWordKey(r.tier)
    return key ? t(key) : r.tier
  }
  const columns: ComplianceColumn[] = [
    { id: 'member', header: t('members.col.member'), width: '30ch', clip: true },
    { id: 'kind', header: t('members.col.kind'), width: '12ch' },
    { id: 'verified', header: t('members.col.verified'), width: '12ch' },
    { id: 'standing', header: t('members.col.standing'), width: '20ch' },
    { id: 'lastCheck', header: t('members.col.lastCheck'), width: '14ch' },
  ]
  const rows: ComplianceRow[] = (list?.rows ?? []).map((r) => {
    const href = s ? membersSearchHref({ member: r.tenantId, page, s }) : memberHref(r.tenantId, page)
    const chip = <StateChip code={r.standing} gloss={t(`members.standing.${r.standing}`)} tone={STANDING_TONE[r.standing]} />
    const last = r.lastCheckAt ? <Relative iso={r.lastCheckAt} now={now} labels={relative} /> : '—'
    return {
      key: r.tenantId,
      href,
      cells: {
        member: (
          <InlineLink href={href} arrow={false} data-row-link="" data-member={r.tenantId}>
            {r.name}
          </InlineLink>
        ),
        kind: t(`members.kind.${r.kind}`),
        verified: <span translate={tierWordKey(r.tier) ? undefined : 'no'}>{tier(r)}</span>,
        standing: chip,
        lastCheck: last,
      },
      mobile: {
        title: r.name,
        chip,
        meta: (
          <>
            {t(`members.kind.${r.kind}`)} · {tier(r)} · {last}
          </>
        ),
      },
    }
  })

  return (
    <ComplianceFrame locale={locale} current={routes.compliance.members} title={t('members.title')}>
      <div className="grid grid-cols-1 gap-4" data-template="table" data-members="">
        <MembersSearch
          locale={locale as Locale}
          labels={{ label: t('members.search.label'), hint: t('members.search.hint'), submit: t('members.search.submit'), clear: t('members.search.clear') }}
          retry={sp.retry === '1'}
          clearHref={search ? routes.compliance.members : null}
        />
        {search?.refused ? (
          <EmptyState sentence={t('members.search.limited')} />
        ) : !list || list.total === 0 ? (
          <EmptyState sentence={search ? t('members.search.empty') : t('members.empty')} />
        ) : (
          <ComplianceTable
            columns={columns}
            rows={rows}
            labels={labels}
            where="compliance/members"
            regionLabel={t('members.title')}
            stackBelow="sm"
            pagination={list.total > list.pageSize ? { page: list.page, pageSize: list.pageSize, total: list.total, baseHref: s ? membersSearchHref({ s }) : routes.compliance.members } : undefined}
          />
        )}
      </div>
      {session && ask ? (
        <MemberSheet session={session} id={ask.id} part={ask.part} page={page} closeHref={s ? membersSearchHref({ s, page }) : membersHref(page)} siblings={(list?.rows ?? []).map((r) => r.tenantId)} s={s} />
      ) : null}
    </ComplianceFrame>
  )
}
