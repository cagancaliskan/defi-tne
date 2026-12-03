/* <ConsentStatus> — where a slice stands with the provider's consent authority (19 §5;
   20 §3). Read-only; embedded by /market/matches/[id], /desk/consents/[id] and the provider
   inbox. The running `days_to_consent` is counted from the business clock, never the wall
   clock; the signed instrument or written refusal is shown by its document hash, which is
   the evidence (integrity §4.2). Server component.

   Wave C: it was a box with an h3 loose at the top and a bare `grid-cols-[max-content_1fr]`
   record. It is a module now — a named title and the shared fact rows — and since Round 4 · Part 1
   (lane Y) an unboxed section: the box is retired (§1.3; the rows carry their own rules and the
   sheet's fold frames it). It is not a <Panel> because the `data-transfers` hook has to stay on
   this section (e2e/journeys/provider.spec.ts:192).

   THE DAY COUNT HAS A LABEL (Wave 0, T18 — 24 Sep 2026). The running count used to sit under
   the record as a bare "2 days": its label was passed as the Figure's `n` TEMPLATE, which a
   figure with no `n` never prints, so the popover's words were wrong and the page had none.
   It is a fact row now, labelled like every other fact here, and the Figure gets the real
   `common.figure` labels.

   HASHES ARE ONE STEP AWAY (Wave 1 quiet pass, 24 Sep 2026). The signed instrument's and the
   written refusal's document hashes are the evidence, and they stay in the server HTML — in
   a closed "Fingerprint" fold on their row, not as 64 characters of hex in the reader's way.

   THE BASIS IS NAMED (Round 4 · Part 2, L-TRANSFERS; 0609). A recorded consent stands on the
   provider's answer to this letter ("Asked for this transfer") or on the standing carve-out it
   signed ("Standing carve-out"): one fact row, `data-consent-basis`. Under a carve-out the record
   also says so in one sentence above the rows — the desk hands in its own words ("No answer is
   needed"), every other reader gets `transfers.consent.recordedByCarveOut`. */
import { getTranslations } from 'next-intl/server'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { Figure, type FigureLabels } from '@/components/figure/figure'
import type { ConsentView } from '@/lib/queries/transfers/slice'
import { sliceTone } from '@/components/figure/state-groups'

export async function ConsentStatus({
  view,
  retry,
  methodHref,
  carveOutSentence,
}: {
  view: ConsentView | null
  retry?: React.ReactNode
  methodHref: string
  /** The reader's own sentence for a consent recorded under a standing carve-out (the desk's
   *  `desk.consents.recordedByCarveOut`); the transfers one when absent. */
  carveOutSentence?: string
}) {
  const t = await getTranslations('transfers')
  const c = await getTranslations('common')
  const figureLabels = c.raw('figure') as FigureLabels
  if (!view || !view.requestState) {
    return (
      <section data-transfers="consent" className="flex flex-col gap-3">
        <h3>{t('consent.title')}</h3>
        <EmptyState sentence={t('consent.notRequested')} />
      </section>
    )
  }
  const running = !view.respondedAt && view.sentAt
  const days = view.daysToConsent ?? (running ? Math.max(0, Math.floor((Date.parse(view.observedAt) - Date.parse(view.sentAt as string)) / 86_400_000)) : null)
  const fingerprint = (sha: string) => (
    <Fold name="fingerprint" summary={c('fingerprint')}>
      <code className="break-all text-caption">{sha}</code>
    </Fold>
  )
  const rows: KeyValueItem[] = [
    { label: t('consent.authority'), value: view.authorityName ?? '—' },
    { label: t('consent.sentAt'), value: view.sentAt ? <Stamp iso={view.sentAt} /> : '—' },
    { label: t('consent.respondedAt'), value: view.respondedAt ? <Stamp iso={view.respondedAt} /> : <StateChip code="sent" gloss={t('consent.running')} tone="progress" /> },
  ]
  if (view.basis !== null) {
    rows.push({
      label: t('consent.basis'),
      attrs: { 'data-consent-basis': view.basis },
      value: view.basis === 'standing_carve_out' ? t('consent.basisCarveOut') : t('consent.basisPerTransaction'),
    })
  }
  if (view.instrumentDocumentSha) rows.push({ label: t('consent.instrument'), value: fingerprint(view.instrumentDocumentSha) })
  if (view.refusalDocumentSha) rows.push({ label: t('consent.refusal'), value: fingerprint(view.refusalDocumentSha) })
  if (days !== null) {
    rows.push({
      label: t('consent.daysToConsent'),
      attrs: { 'data-kv': 'days-to-consent' },
      value: (
        <Figure
          where="transfers:consent:days"
          o={{ value: String(days), unit: 'days', decimals: 0, observedAt: view.observedAt, quality: 'measured', sourceKind: 'derived', method: '#consent' }}
          labels={figureLabels}
          methodHref={methodHref}
        />
      ),
    })
  }
  return (
    <section data-transfers="consent" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3>{t('consent.title')}</h3>
        <StateChip code={view.sliceState} gloss={t(`state.${view.sliceState}`)} tone={sliceTone(view.sliceState)} />
      </div>
      {view.basis === 'standing_carve_out' ? (
        <p className="m-0 text-footnote text-muted-foreground" data-consent-carve-out="">
          {carveOutSentence ?? t('consent.recordedByCarveOut')}
        </p>
      ) : null}
      <KeyValueList dense items={rows} />
      {view.fundingPending && (
        <div>
          <p className="m-0 text-destructive">{t('consent.fundingPending')}</p>
          {retry}
        </div>
      )}
    </section>
  )
}
