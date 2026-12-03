/* The refusal sentences a provider form can meet, by code — built on the server and handed to
   <ProviderForm> as a label (SECURITY-R1 hand-off, 25 Sep 2026).

   The banner used to lead a refusal with `state.detail`: the operation's own detail, written
   for the audit row in English (`over the agreed total`, `8 < 10`, a transition guard's
   note), so a Turkish provider read an English fragment, and an English one read a code-like
   line where a sentence belonged. It now leads with the sentence for the CODE, from the
   catalogues that already exist:

     · `transfers.reason.<code>` — every refusal the Transfers core raises (consent,
       execution, suspension …), the same sentence the market and the desk show for it;
     · `provider.shared.refused.<code>` — this area's own (the carve-out signer rules:
       `no_active_authority`, `signer_is_proposer`), which win over the first.

   A code in neither falls back to the page's `refusedFallback`; the code and its rule stay
   in the Details fold, never the headline (components/app/refusal.tsx). Server-only: it is a
   map of strings by the time it reaches the client form, so no namespace has to ship to the
   browser for it (i18n/client-messages.ts). */
import { getTranslations } from 'next-intl/server'

import { reasonValues } from '@/components/transfers/labels'

export async function providerRefusedSentences(): Promise<Record<string, string>> {
  const x = await getTranslations('transfers')
  const t = await getTranslations('provider')
  const out: Record<string, string> = {}
  for (const code of Object.keys(x.raw('reason') as Record<string, unknown>)) {
    out[code] = x(`reason.${code}` as never, reasonValues(code) as never)
  }
  for (const code of Object.keys(t.raw('shared.refused') as Record<string, unknown>)) {
    out[code] = t(`shared.refused.${code}` as never)
  }
  return out
}
