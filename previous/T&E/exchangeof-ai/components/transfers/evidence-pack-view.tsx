/* <EvidencePackView> — the 20 §9 items, each on file or missing, the hours to close, the
   beneficial-owner check and the pack hash. `complete` is the database's GENERATED column,
   not a flag (0007). Each document item carries its `core.document.sha256` — the hash IS the
   evidence (integrity §4.2). Read-only; embedded by /market/evidence/[packId], the match
   page and /index/intake.
   Server component.

   Wave C: a named title, a ruled row per item so the on-file/missing column reads as a
   checklist rather than a run of paragraphs. Since Round 4 · Part 1 (lane Y) an unboxed
   section (the `.pnl` box is retired, §1.3: the rows carry their own rules), not a <Panel>,
   so the `data-transfers` hook stays on this section.

   THE HOURS HAVE A LABEL (Wave 0, T18 — 24 Sep 2026). "Hours to close" was passed as the
   Figure's `n` TEMPLATE, which a figure with no `n` never prints, so the page showed a bare
   "288" and the popover's words were wrong. It is a labelled fact row now, and the Figure
   gets the real `common.figure` labels.

   HASHES ARE ONE STEP AWAY (Wave 1 quiet pass, 24 Sep 2026). Every item's document hash and
   the pack hash are still the evidence and still in the server HTML — together, in ONE
   closed "Fingerprint" fold under the checklist, one row per document and the pack's last.
   A fold per item would have put the same word under every row; a mono line of hex under
   every row was the checklist nobody could read.

   `variant="summary"` (W2-L5; DESIGN-DIRECTION T3 "Proof", AM-W2-11) is the transfer sheet's
   Proof fold: one sentence — "Proof complete. Every item is on file." or when it will be ready —
   "Download (JSON)", and a plain list of the transfer's signed documents, each opening its own
   page. No chips and no hashes: the hashes are the JSON's and each document page's. */
import { getTranslations } from 'next-intl/server'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { Figure, type FigureLabels } from '@/components/figure/figure'
import { StateChip } from '@/components/figure/state-chip'
import type { EvidenceView } from '@/lib/queries/transfers/slice'

export async function EvidencePackView({
  view,
  methodHref,
  variant = 'panel',
  jsonHref,
  documents = [],
}: {
  view: EvidenceView | null
  methodHref: string
  /** `panel` (default): the checklist with its fingerprints. `summary`: the transfer sheet's fold. */
  variant?: 'panel' | 'summary'
  /** summary: the pack's canonical JSON, locale-prefixed (a route handler — a native link). */
  jsonHref?: string
  /** summary: the transfer's documents this reader holds, named, each opening its page. */
  documents?: { id: string; name: string; href: string }[]
}) {
  const t = await getTranslations('transfers')
  const c = await getTranslations('common')
  const figureLabels = c.raw('figure') as FigureLabels
  if (variant === 'summary') {
    return (
      <div data-transfers="evidence" data-evidence-complete={view?.complete ? 'yes' : 'no'} className="flex flex-col gap-2 text-body">
        <p className="m-0">{view?.complete ? t('sheet.proof.complete') : t('sheet.proof.pending')}</p>
        {view && jsonHref ? (
          <p className="m-0 text-footnote">
            <InlineLink href={jsonHref} native arrow="↓" data-evidence-json="">
              {t('sheet.proof.download')}
            </InlineLink>
          </p>
        ) : null}
        {documents.length > 0 ? (
          <div className="flex flex-col gap-1">
            <p className="m-0 text-footnote text-muted-foreground">{t('sheet.proof.documents')}</p>
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {documents.map((d) => (
                <li key={d.id} className="text-footnote">
                  <InlineLink href={d.href} data-document-link={d.id}>
                    {d.name}
                  </InlineLink>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    )
  }
  if (!view) {
    return (
      <section data-transfers="evidence" className="flex flex-col gap-3">
        <h3>{t('evidence.title')}</h3>
        <EmptyState sentence={t('evidence.none')} />
      </section>
    )
  }
  const hashes = [
    ...view.items.flatMap((i) => (i.sha256 ? [{ label: t(`evidence.${i.key}`), sha256: i.sha256 }] : [])),
    ...(view.packSha256 ? [{ label: t('evidence.packHash'), sha256: view.packSha256 }] : []),
  ]
  return (
    <section data-transfers="evidence" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3>{t('evidence.title')}</h3>
        <StateChip code={view.complete ? 'complete' : 'incomplete'} gloss={t(view.complete ? 'evidence.complete' : 'evidence.incomplete')} tone={view.complete ? 'done' : 'progress'} />
      </div>
      <ul className="m-0 list-none p-0">
        {view.items.map((i) => (
          <li key={i.key} className="grid grid-cols-1 gap-1 border-b border-border py-1.5 last:border-b-0" data-evidence-item={i.key}>
            <span className="flex items-baseline justify-between gap-3">
              <span>{t(`evidence.${i.key}`)}</span>
              <StateChip code={i.present ? 'on_file' : 'missing'} gloss={t(i.present ? 'evidence.present' : 'evidence.missing')} tone={i.present ? 'done' : 'progress'} />
            </span>
          </li>
        ))}
      </ul>
      {view.uboOverlap && <p className="m-0 text-muted-foreground">{t('evidence.notPrint')}</p>}
      {view.hoursToClose !== null && (
        <KeyValueList
          dense
          items={[
            {
              label: t('evidence.hoursToClose'),
              attrs: { 'data-kv': 'hours-to-close' },
              value: (
                <Figure
                  where="transfers:evidence:hours"
                  o={{ value: view.hoursToClose, unit: 'count', decimals: 2, observedAt: view.observedAt, quality: 'measured', sourceKind: 'derived', method: '#evidence' }}
                  labels={figureLabels}
                  methodHref={methodHref}
                />
              ),
            },
          ]}
        />
      )}
      {hashes.length > 0 && (
        <Fold name="fingerprint" summary={c('fingerprint')}>
          <KeyValueList
            bordered={false}
            items={hashes.map((h) => ({ label: h.label, value: <code className="break-all text-caption">{h.sha256}</code> }))}
          />
        </Fold>
      )}
    </section>
  )
}
