/* /index/rules — Index › Rules (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17; BUILD-SPEC-W3-7
   §7.1 P37; V36 "Rules"). /index/methodology and /index/api-docs retire into it at W6-R (A6 §3.4).

   ONE QUESTION: HOW IS A VALUE CALCULATED, AND WHAT CHANGE IS PROPOSED?

     Rules                                                        [█ Propose a change… █]
     ref-v0 · in force since 1 Jan 2026   [approved by oversight]
     Minimum transactions                    5
     …
     Proposals   Version · Proposed by · State · When     (the row opens the proposal sheet)
     ▸ Earlier versions
     ▸ Publication API

   · THE METHOD IN FORCE: its version (the record's name, plain text, `translate="no"`), when it took
     effect, and its parameters as fact rows (components/index/method-params.tsx). Its signed record's
     fingerprint is one step away, in Earlier versions' own record.
   · PROPOSALS: the proposed version (read out of the proposal document — the version is what a reader
     names a proposal by), who proposed it (the administrator's own people, `index.v_person`), one chip
     (Waiting for oversight · Approved · Declined), and when. The row opens `?sheet=proposal&id=`, the
     document's text (../_sheets/proposal.tsx). The committee decides a waiting one in Governance ›
     Oversight, where Today's "Rule change" row lands.
   · THE ONE FILLED BUTTON, "Propose a change…" (`index.methodology.propose`), opens `?sheet=propose`.
   · FOLDS: Earlier versions (every version with its standing) and Publication API (`?open=api`, where
     /index/api-docs lands).

   WHAT WENT: the nightly-recompute list (an open alert is a Today row, "Recompute alert"), the
   proposals' sha256 and uploader id (a proposal's fingerprint is on its sheet), the intros. */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { Button } from '@/components/ui/button'
import { IndexFrame, Section, indexContext } from '@/components/index/index-frame'
import { IndexTable, type IndexRow } from '@/components/index/index-table'
import { methodParamItems, proposalState, proposedVersion } from '@/components/index/method-params'
import { PublicationApi } from '@/components/index/publication-api'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { currentMethodology, dbNow, methodologies, methodologyProposals, people } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { readDocumentText } from '@/lib/queries/index/write'
import { routes } from '@/lib/routes'
import { ProposalSheet } from '../_sheets/proposal'
import { ProposeSheet } from '../_sheets/propose'

/* Ten proposals, and each one costs a blob read for its version. The rest stay on the record. */
const PROPOSALS = 10

type Search = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined): string | undefined => (typeof v === 'string' ? v : undefined)

export default async function IndexRulesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  const t = await getTranslations('index')
  const root = await getTranslations()
  const ctx = await indexContext()
  const data = ctx.allowed && ctx.session
    ? await asReader(ctx.session, async (tx) => ({
        now: (await dbNow(tx)).now,
        current: await currentMethodology(tx),
        all: await methodologies(tx),
        proposals: (await methodologyProposals(tx)).slice(0, PROPOSALS),
        people: await people(tx),
      }))
    : null

  const proposals = data
    ? await Promise.all(data.proposals.map(async (p) => ({ p, version: proposedVersion(await readDocumentText(p.storageKey).catch(() => null)) })))
    : []
  const names = new Map((data?.people ?? []).map((p) => [p.id, p.name]))
  const mayPropose = ctx.can('index.methodology.propose') && !!data?.current

  const rows: IndexRow[] = proposals.map(({ p, version }) => {
    const href = routes.index.sheet.proposal(p.documentId)
    const state = proposalState(p.decision)
    const chip = <StateChip code={state.code} gloss={t(`rules.state.${state.code}`)} tone={state.tone} />
    const by = p.uploadedBy ? (names.get(p.uploadedBy) ?? null) : null
    const label = version ?? t('methodology.version')
    return {
      key: p.documentId,
      href,
      cells: {
        version: { t: 'node', v: <Link href={href} data-row-link="" translate="no" className="rounded-sm font-medium text-foreground transition-colors hover:bg-muted">{label}</Link> },
        by: by ? { t: 'text', v: by } : { t: 'empty' },
        state: { t: 'node', v: chip },
        when: { t: 'stamp', iso: p.uploadedAt, mode: 'date' },
      },
      mobile: { title: <span translate="no">{label}</span>, chip, meta: by ?? undefined },
    }
  })

  const open = one(sp.open)
  const sheet = one(sp.sheet)
  const sheetId = one(sp.id)

  return (
    <IndexFrame
      locale={locale}
      current={routes.index.rules}
      ctx={ctx}
      title={t('rules.title')}
      actions={
        mayPropose ? (
          <Button asChild>
            <Link href={routes.index.sheet.propose()} scroll={false} className="plain">
              {t('rules.propose')}
            </Link>
          </Button>
        ) : undefined
      }
    >
      {data ? (
        <div className="flex flex-col gap-8" data-template="table">
          <Section title={t('methodology.currentHeading')}>
            {data.current ? (
              <div className="flex flex-col gap-3" data-method-current={data.current.version}>
                {/* A facts line, not prose (Round 4 · P37): the version, when it took effect and its
                    state — a <div>, so the budget's prose count does not read it as a paragraph. */}
                <div data-method-facts="" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body">
                  <span className="font-medium" translate="no">
                    {data.current.version}
                  </span>
                  <span className="text-footnote text-muted-foreground">
                    {t('methodology.effective')} <Stamp iso={data.current.effectiveFrom} mode="date" />
                  </span>
                  <StateChip code={data.current.approvedDecisionId ? 'approved' : 'seeded'} gloss={t(`states.${data.current.approvedDecisionId ? 'approved' : 'seeded'}`)} tone={data.current.approvedDecisionId ? 'done' : 'neutral'} />
                </div>
                <KeyValueList items={methodParamItems(data.current, (k) => t(k as never), ctx.figureLabels)} />
              </div>
            ) : (
              <EmptyState sentence={t('methodology.none')} />
            )}
          </Section>

          {/* No proposal: the region is not drawn (the header's button is the way to make one). */}
          {rows.length === 0 ? null : (
            <Section title={t('methodology.proposalsHeading')}>
              <IndexTable
                where="index/rules:proposals"
                columns={[
                  { id: 'version', header: t('methodology.col.version'), width: '30%' },
                  { id: 'by', header: root('common.staff.fourEyes.askedBy'), width: '28%', clip: true },
                  { id: 'state', header: t('methodology.col.state'), width: '24%' },
                  { id: 'when', header: t('methodology.col.uploaded'), width: '18%' },
                ]}
                rows={rows}
                caption={{ observedAt: data.now, note: t('methodology.proposalsCaption') }}
                labels={ctx.tableLabels}
                regionLabel={t('methodology.proposalsHeading')}
              />
            </Section>
          )}

          <div className="flex flex-col divide-y border-t [&>details]:py-3">
            <Fold name="earlier" summary={t('rules.earlier')} open={open === 'earlier'}>
              <ul className="m-0 flex list-none flex-col p-0">
                {data.all.map((m) => {
                  /* ONE VERSION IS IN FORCE — the one `currentMethodology` returns. Every other
                     version whose date has passed was replaced by a later one (ADR-0010 §7). */
                  const standing = m.effectiveFrom > data.now ? 'in_consultation' : m.id === data.current?.id ? 'in_force' : 'superseded'
                  return (
                    <li key={m.id} title={m.signedSha256 ?? undefined} className="flex flex-wrap items-center gap-3 border-b border-border py-2 text-footnote last:border-b-0">
                      <span className="font-medium" translate="no">
                        {m.version}
                      </span>
                      <StateChip code={standing} gloss={t(`states.${standing}`)} tone={standing === 'in_consultation' ? 'progress' : standing === 'in_force' ? 'done' : 'neutral'} />
                      <Stamp iso={m.effectiveFrom} mode="date" className="ml-auto text-caption text-muted-foreground" />
                    </li>
                  )
                })}
              </ul>
            </Fold>
            <Fold name="api" summary={t('nav.apiDocs')} open={open === 'api'}>
              <PublicationApi />
            </Fold>
          </div>

          {sheet === 'proposal' && sheetId ? (
            <ProposalSheet
              id={sheetId}
              order={data.proposals.map((p) => p.documentId)}
              locale={locale as Locale}
              ctx={ctx}
              closeHref={routes.index.rules}
            />
          ) : null}
          {sheet === 'propose' && mayPropose && data.current ? <ProposeSheet current={data.current} ctx={ctx} closeHref={routes.index.rules} /> : null}
        </div>
      ) : null}
    </IndexFrame>
  )
}
