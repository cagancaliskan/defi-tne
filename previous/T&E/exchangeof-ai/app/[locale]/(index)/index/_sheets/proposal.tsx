/* <ProposalSheet> — one proposed rule change, opened over Index › Rules (`/index/rules?sheet=proposal&id=
   <document>`) (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17, BUILD-SPEC-W3-7 §7.2 "proposal";
   DESIGN-DIRECTION T3).

   THE RECORD, TOP TO BOTTOM (T3):
     · the title is the proposed version (the proposal's own name, `translate="no"`), with its one chip:
       Waiting for oversight · Approved · Declined; Previous / Next step through the proposals (V10);
     · the next-step sentence: a waiting proposal is the committee's to decide — for an oversight member
       "Decide" goes to Governance › Oversight, where the decision is minuted (the form that was on
       /index/oversight); for anyone else, "Waiting for oversight approval." A decided one has nothing
       left to do;
     · the document itself — the proposal IS its text (the version, the parameters, the rationale), a
       copy-verbatim JSON body in the house code block;
     · a closed Details fold: who proposed it, when, and the document's fingerprint.

   Every read is the index role's through the page's gated context. */
import { getTranslations } from 'next-intl/server'
import { cache, Suspense } from 'react'

import { CodeBlock } from '@/components/app/code-block'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import type { IndexContext } from '@/components/index/index-frame'
import { proposalState, proposedVersion } from '@/components/index/method-params'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import { methodologyProposals, people } from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { readDocumentText } from '@/lib/queries/index/write'
import { routes } from '@/lib/routes'

export type ProposalSheetProps = {
  /** `?id=` — a proposal document id, or any string the URL carried. */
  id: string
  /** The proposals as the page lists them: Previous / Next step through them. */
  order: readonly string[]
  locale: Locale
  ctx: IndexContext
  closeHref: string
}

/** One read per proposal: the title and the body share it. An id that is not a proposal reads null. */
const readProposal = cache(async (session: AppSession, id: string) => {
  const found = await asReader(session, async (tx) => {
    const p = (await methodologyProposals(tx)).find((x) => x.documentId === id) ?? null
    if (!p) return null
    const by = p.uploadedBy ? ((await people(tx)).find((x) => x.id === p.uploadedBy)?.name ?? null) : null
    return { p, by }
  })
  if (!found) return null
  const body = await readDocumentText(found.p.storageKey).catch(() => null)
  return { ...found, body, version: proposedVersion(body) }
})

/** The document as it was written: pretty-printed when it is the JSON the propose action writes. */
function pretty(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
}

export async function ProposalSheet(p: ProposalSheetProps) {
  const [t, c, root] = await Promise.all([getTranslations('index'), getTranslations('common'), getTranslations()])
  const at = p.order.indexOf(p.id)
  const prev = at > 0 ? routes.index.sheet.proposal(p.order[at - 1]!) : null
  const next = at >= 0 && at < p.order.length - 1 ? routes.index.sheet.proposal(p.order[at + 1]!) : null
  return (
    <RouteSheet
      kind="proposal"
      id={p.id}
      closeHref={p.closeHref}
      title={<ProposalTitle id={p.id} session={p.ctx.session} />}
      description={t('oversight.proposalDocument')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      stepper={
        <SheetStepper
          prevHref={prev}
          nextHref={next}
          labels={{ group: root('common.staff.stepper.label'), previous: root('common.staff.stepper.previous'), next: root('common.staff.stepper.next') }}
        />
      }
    >
      <Suspense key={`proposal:${p.id}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <ProposalBody {...p} />
      </Suspense>
    </RouteSheet>
  )
}

async function ProposalTitle({ id, session }: { id: string; session: AppSession | null }) {
  const t = await getTranslations('index')
  const data = session ? await readProposal(session, id) : null
  if (!data) return <>{t('oversight.proposalDocument')}</>
  const state = proposalState(data.p.decision)
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span translate="no">{data.version ?? t('oversight.proposalDocument')}</span>
      <StateChip code={state.code} gloss={t(`rules.state.${state.code}`)} tone={state.tone} />
    </span>
  )
}

async function ProposalBody({ id, ctx }: ProposalSheetProps) {
  const [t, c, x] = await Promise.all([getTranslations('index'), getTranslations('common'), getTranslations('transfers')])
  const data = ctx.session ? await readProposal(ctx.session, id) : null
  if (!data) return <EmptyState sentence={t('refusal.not_found')} />
  const waiting = data.p.decision === null
  const decides = waiting && ctx.can('index.oversight.decide')

  return (
    <div className="flex flex-col gap-5" data-template="record" data-proposal-sheet={data.p.documentId}>
      <div className="flex flex-col gap-3" data-sheet-actions="">
        {decides ? (
          <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
            {t('today.row.proposal')} <InlineLink href={routes.index.sheet.governanceOpen('oversight')}>{t('today.action.decide')}</InlineLink>
          </p>
        ) : (
          <p className="m-0 max-w-[60ch] text-body" data-sheet-nothing="">
            {waiting ? t('today.row.proposal') : x('sheet.nothing')}
          </p>
        )}
      </div>

      {data.body !== null ? (
        <CodeBlock code={pretty(data.body)} name={t('oversight.proposalDocument')} labels={{ copy: t('api.copy'), copied: t('api.copied') }} />
      ) : (
        <p className="m-0 text-footnote text-muted-foreground">—</p>
      )}

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        <Fold name="details" summary={x('sheet.fold.details')}>
          <KeyValueList
            bordered={false}
            items={[
              ...(data.by ? [{ label: t('coi.col.person'), value: data.by }] : []),
              { label: t('methodology.col.uploaded'), value: <Stamp iso={data.p.uploadedAt} /> },
              { label: c('fingerprint'), value: <code translate="no" className="break-all text-caption">{data.p.sha256}</code> },
            ]}
          />
        </Fold>
      </div>
    </div>
  )
}
