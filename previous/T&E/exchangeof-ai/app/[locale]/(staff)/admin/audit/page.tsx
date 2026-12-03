/* /admin/audit — Admin › Audit (examiner): IS THE RECORD INTACT, AND DID ANYONE CROSS THE BARRIER
   OR ACT AS A CUSTOMER? (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md §6.12.)

     Audit                                                                              ⋯
     30 of 30 chains verify · checked 26 Sep 2026, 03:00 UTC
     [██Chains██]  Barrier attempts  Acting as a customer
     │ Chain                 Events   Last event        Verdict      Last hash                 │
     │ Platform               1,204   26 Sep, 09:12     [Verifies]   9f2c41ab07de [Copy]    ⋯  │

   THE VERDICT IS THE NIGHTLY RUN'S (SECURITY-R1 SEC-016). One sentence says how many chains the
   last `audit_verify` run found intact and when it ran; it is never recomputed on load. "Check
   this chain now" (a row's ⋯) rehashes the ONE chain it names (`?verify=<chain key>`,
   `verifyRequestedChain` — a malformed or unknown key is no answer, never a 500), and that row
   shows the fresh verdict with its first break in words.

   AN EXAMINER PAGE KEEPS ITS ZEROS (plan rule 4; BUILD-SPEC-W3-7 §0 "examiner zeros are kept").
   A view with no rows says so in a sentence ("No one has tried to read across the barrier."), and
   a chain with no events reads 0. What went: the four number boxes, the red chips, the
   "recomputed as this page was read" footer. The hash is inline here — the one page where it is —
   with a word-labelled Copy (X5), because an examiner quotes it back.

   THREE VIEWS, one table each, and the header's ⋯ downloads the view on screen as CSV
   (./export/route.ts). The barrier and impersonation rows name who acted by their id, kept in
   the row's `title` and `data-actor`: the reads return no names yet (hand-off), and an id is
   not a word to put in a column. */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { AdminFrame } from '@/components/admin/admin-frame'
import { adminCommonLabels, one } from '@/components/admin/admin-labels'
import { AdminTable, type AdminRow } from '@/components/admin/admin-table'
import { CopyHash } from '@/components/admin/copy-hash'
import { gateHref, pickView, ViewStrip } from '@/components/admin/views'
import { areaGate } from '@/components/auth/customer-gate'
import { EmptyState } from '@/components/app/empty-state'
import { MoreMenu } from '@/components/app/more-menu'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { getPathname } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { can } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { getSession } from '@/lib/auth/session'
import { count, stamp } from '@/lib/fmt/fmt-v0'
import { barrierCrossingAttempts, impersonationLog, lastAuditVerdicts, listChains, verifyRequestedChain, type EventRow } from '@/lib/queries/admin/audit'
import { routes, withQuery } from '@/lib/routes'

type Verdict = 'verified' | 'broken' | 'not_checked'

/** 32px rows once a view is longer than this (A6 §6 "Tables"). */
const COMPACT_AFTER = 25

export default async function AdminAuditPage({ params, searchParams }: PageProps<'/[locale]'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations('admin')
  const session = await getSession()
  const sp = await searchParams
  const may = (p: Permission) => session !== null && can(session, p)
  const { view, explicit } = pickView('admin.audit', one(sp.view), may)
  // The gate BEFORE any read (SEC-016): a refused seat never reaches the chain readers.
  const refused = await areaGate(session, locale as Locale, gateHref(routes.admin.audit, { view: explicit }), { message: t('guard.permissionDenied') })
  if (refused) return refused
  if (!session) return <AdminFrame locale={locale} current={routes.admin.audit} title={t('audit.title')}>{null}</AdminFrame>

  const labels = await adminCommonLabels()
  const stored = await lastAuditVerdicts(session)
  const chains = await listChains(session)
  const okCount = chains.filter((ch) => stored.byChain[ch.chainKey]?.ok === true).length
  // Before the first nightly run there is no verdict to count: the line says so instead.
  const verdictLine = stored.verifiedAt
    ? t('audit.verdictLine', { ok: count(okCount), total: count(chains.length), when: stamp(stored.verifiedAt) })
    : `${t('audit.lastChecked')}: ${t('audit.notChecked')}`

  const csvHref = getPathname({ locale: locale as Locale, href: withQuery(routes.admin.auditExport, { view: view ?? 'chains' }) })
  const more = <MoreMenu label={labels.more} items={[{ label: t('regulator.csv'), href: csvHref, download: true, testId: 'audit-csv' }]} />
  const tabs = <ViewStrip tabKey="admin.audit" current={view} holds={may} label={t('audit.title')} />

  let body: ReactNode = null
  if (view === 'chains') {
    const checked = await verifyRequestedChain(session, one(sp.verify))
    const verdictOf = (chainKey: string): Verdict => {
      if (checked && checked.chainKey === chainKey) return checked.result.ok ? 'verified' : 'broken'
      const v = stored.byChain[chainKey]
      return !v ? 'not_checked' : v.ok ? 'verified' : 'broken'
    }
    const VERDICT: Record<Verdict, { gloss: string; tone: 'done' | 'refused' | 'progress' }> = {
      verified: { gloss: t('audit.verifies'), tone: 'done' },
      broken: { gloss: t('audit.chainBroken'), tone: 'refused' },
      not_checked: { gloss: t('audit.notChecked'), tone: 'progress' },
    }
    const firstBreak = checked && !checked.result.ok ? (checked.result.breaks[0] ?? null) : null
    const breakWords = (reason: string) => (t.has(`audit.breakReason.${reason}` as never) ? t(`audit.breakReason.${reason}` as never) : t('audit.broken'))
    const copyLabels = { copy: t('audit.copy'), copied: t('audit.copied') }

    const rows: AdminRow[] = chains.map((ch) => {
      const v = verdictOf(ch.chainKey)
      const now = checked?.chainKey === ch.chainKey
      const name = ch.tenantName ?? t('audit.platformChain')
      const verdict = (
        <span className="flex flex-wrap items-center gap-2" data-chain-verdict={v} data-checked-now={now ? 'true' : undefined}>
          <StateChip code={v} gloss={VERDICT[v].gloss} tone={VERDICT[v].tone} />
          {now && firstBreak ? (
            <span className="text-caption" title={firstBreak.id ?? undefined} data-break={firstBreak.reason}>
              {breakWords(firstBreak.reason)}
            </span>
          ) : null}
        </span>
      )
      return {
        key: ch.chainKey,
        cells: {
          chain: <span data-chain={ch.chainKey}>{name}</span>,
          events: ch.events,
          last: ch.lastAt ? <Stamp iso={ch.lastAt} /> : '—',
          verdict,
          hash: <CopyHash hash={ch.lastHash} labels={copyLabels} />,
          more: <MoreMenu label={labels.more} items={[{ label: t('audit.checkNow'), href: withQuery(routes.admin.audit, { verify: ch.chainKey }), testId: `check-chain-${ch.chainKey}` }]} />,
        },
        mobile: { title: name, chip: <StateChip code={v} gloss={VERDICT[v].gloss} tone={VERDICT[v].tone} />, meta: <CopyHash hash={ch.lastHash} labels={copyLabels} /> },
      }
    })
    body =
      chains.length === 0 ? (
        <EmptyState sentence={t('audit.chainsEmpty')} />
      ) : (
        <AdminTable
          where="admin:audit:chains"
          regionLabel={t('audit.views.chains')}
          labels={labels.table}
          density={chains.length > COMPACT_AFTER ? 'compact' : 'default'}
          columns={[
            { id: 'chain', header: t('audit.chain'), width: '24%', clip: true },
            { id: 'events', header: t('audit.events'), unit: 'count', decimals: 0, width: '10%' },
            { id: 'last', header: t('audit.lastAt'), width: '18%', hideBelowMd: true },
            { id: 'verdict', header: t('audit.verdict'), width: '16%' },
            { id: 'hash', header: t('audit.lastHash'), hideBelowMd: true },
            { id: 'more', header: t('users.actions'), width: '48px' },
          ]}
          rows={rows}
        />
      )
  } else if (view === 'barrier' || view === 'acting') {
    const events = view === 'barrier' ? await barrierCrossingAttempts(session) : await impersonationLog(session)
    body =
      events.length === 0 ? (
        <EmptyState sentence={view === 'barrier' ? t('audit.barrierEmpty') : t('audit.impersonationsEmpty')} />
      ) : (
        <EventsTable rows={events} where={`admin:audit:${view}`} regionLabel={view === 'barrier' ? t('audit.views.barrier') : t('audit.views.acting')} labels={labels.table} t={t} />
      )
  }

  return (
    <AdminFrame locale={locale} current={routes.admin.audit} title={t('audit.title')} aside={more} tabs={tabs}>
      <div className="grid grid-cols-1 gap-4" data-template="examiner" data-admin-audit={view ?? ''}>
        <p className="m-0 text-footnote text-muted-foreground" data-audit-verdict="" data-verified-at={stored.verifiedAt ?? ''}>
          {verdictLine}
        </p>
        {body}
      </div>
    </AdminFrame>
  )
}

/** When · Organisation · Action · Resource — one audited event a row. The action and the
 *  resource are what an examiner quotes back, so they stay as written, copyable. */
function EventsTable({ rows, where, regionLabel, labels, t }: { rows: EventRow[]; where: string; regionLabel: string; labels: Parameters<typeof AdminTable>[0]['labels']; t: Awaited<ReturnType<typeof getTranslations>> }) {
  const data: AdminRow[] = rows.map((r) => {
    const when = r.at ? <Stamp iso={r.at} /> : '—'
    return {
      key: r.id,
      cells: {
        when: (
          <span title={r.actorUserId ? `${t('audit.eventActor')}: ${r.actorUserId}` : undefined} data-actor={r.actorUserId ?? ''}>
            {when}
          </span>
        ),
        org: r.tenantName ?? '—',
        action: (
          <code translate="no" className="font-mono text-caption">
            {r.action}
          </code>
        ),
        resource: (
          <code translate="no" className="font-mono text-caption break-all text-muted-foreground">
            {r.resource ?? '—'}
          </code>
        ),
      },
      mobile: { title: r.tenantName ?? r.action, meta: when },
    }
  })
  return (
    <AdminTable
      where={where}
      regionLabel={regionLabel}
      labels={labels}
      density={rows.length > COMPACT_AFTER ? 'compact' : 'default'}
      columns={[
        { id: 'when', header: t('audit.eventAt'), width: '22%' },
        { id: 'org', header: t('users.org'), width: '22%', clip: true },
        { id: 'action', header: t('audit.eventAction'), width: '26%', clip: true },
        { id: 'resource', header: t('audit.eventResource'), clip: true, hideBelowMd: true },
      ]}
      rows={data}
    />
  )
}
