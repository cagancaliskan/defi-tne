/* The Provider area's sidebar registry. Assembled into lib/nav/index.ts by
   scripts/gen-barrels.ts (`pnpm gen-barrels`) — this file is never imported directly by a
   page. Message keys resolve under `provider.nav.*`.

   THREE ENTRIES, NO HEADINGS (Wave 6, W6-R, 26 Sep 2026; w6-staff-merges.md §4): Requests — the
   landing, where each consent request and delivery opens as a sheet — then Briefing and Your
   record, whose Standing carve-outs fold took the carve-outs page (`/provider/carve-outs`
   answers 308 there).

   BRIEFING WAITS FOR ITS CURVE (Round 4 · Part 2, debt #67): the entry is drawn only once the
   briefing clears the anonymity rule for this provider (`visibleIf: 'provider.briefingCleared'`,
   lib/nav/predicates.ts, resolved per request by components/app/shell-data.ts). Until then the
   rail is Requests and Your record; the page still opens by its address and says why it is empty. */
import { routes } from '@/lib/routes'
import type { NavArea } from './types'

const provider: NavArea = {
  key: 'provider',
  labelKey: 'nav.areas.provider',
  root: routes.provider.root,
  groups: [
    {
      items: [
        { labelKey: 'provider.nav.requests', href: routes.provider.root },
        { labelKey: 'provider.nav.briefing', href: routes.provider.briefing, visibleIf: 'provider.briefingCleared' },
        { labelKey: 'provider.nav.record', href: routes.provider.record },
      ],
    },
  ],
}

export default provider
