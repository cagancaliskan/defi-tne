/* <DeclineTransfer> — "Decline this transfer…" in the transfer sheet's More fold, for a `holder`
   reader while the buyer's confirmation is pending (founder decision 4, D4; X2 medium;
   decisions/buyer-confirm.md §7.4). W2-L5 mounts it; the props are C0's.

   The server half: it draws nothing for any other reader or state, and hands the client form
   (./decline-transfer-form.tsx) the question's way out, whose word lives in a namespace the
   browser is not sent (i18n/client-messages.ts). */
import { getTranslations } from 'next-intl/server'

import type { Locale } from '@/i18n/routing'
import type { SheetConfirmation } from '@/lib/queries/market/buyer-confirmation'
import { DeclineTransferForm } from './decline-transfer-form'

export type DeclineTransferProps = { confirmation: SheetConfirmation; sliceId: string; locale: Locale }

export async function DeclineTransfer({ confirmation, sliceId }: DeclineTransferProps) {
  if (confirmation.reader !== 'holder' || confirmation.state !== 'pending') return null
  const s = await getTranslations('settings')
  return <DeclineTransferForm confirmation={confirmation} sliceId={sliceId} cancel={s('members.authority.cancel')} />
}
