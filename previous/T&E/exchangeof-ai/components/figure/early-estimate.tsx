/* <EarlyEstimate> — the words "early estimate" where a forecast has not been checked yet
   (Wave 1 quiet pass, BUILD-SPEC §2.2 item 13 and R9; plan §4.2).

   It replaces the word "unbacktested" and the `strand-v0.1` code on customer screens. A reader
   meets two plain words; a reader who asks gets the one sentence that says why
   (`common.figure.earlyEstimateNote`): the method has not yet been checked against what
   actually went unused, and there is no earlier forecast to compare with.

   Server wrapper: pass `labels` when the page already holds them, or leave them out and the
   component reads `common.figure.earlyEstimate` / `earlyEstimateNote` itself. The trigger is
   the client half (early-estimate-trigger.tsx) over the stock Popover. Used by W1-L2 wherever
   `register.unbacktested` rendered on a customer screen, and by the Home headline (W2). */
import { getTranslations } from 'next-intl/server'

import { EarlyEstimateTrigger } from './early-estimate-trigger'

export type EarlyEstimateLabels = { word: string; note: string }

export async function EarlyEstimate({ labels }: { labels?: EarlyEstimateLabels }) {
  if (labels) return <EarlyEstimateTrigger label={labels.word} note={labels.note} />
  const t = await getTranslations('common.figure')
  return <EarlyEstimateTrigger label={t('earlyEstimate')} note={t('earlyEstimateNote')} />
}
