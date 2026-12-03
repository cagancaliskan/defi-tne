/* The Market area's registry (C-market-seller owns this file; `docs/ownership.json`). Both
   halves of the market live under one area key, so the buyer side's routes are registered here
   too. Labels resolve under `market-common.nav.*` / `market-common.views.*`. Assembled into
   lib/nav/index.ts by `pnpm gen-barrels`.

   ONE ITEM (Wave 2, BUILD-SPEC §3.3; 25 Sep 2026). The Market is one page that draws what the
   seat can do — Sell capacity for a seat that sells, the capacity region for a seat that buys,
   "Your transfers" for everyone — so the menu names the page and nothing else. The four blotter
   tabs it used to list (Transfers · Requests · Documents · Money) are gone: requests are rows,
   Money is a view, every signed document is a sheet.

   What stays in ⌘K through `paletteOnly` — out of the menu, never out of reach (ui-rules §4) —
   is what the page does not put in front of every seat: Sell capacity (for a seat that may
   sell), Money and the market activity sheet. W4 (B1-R, 26 Sep 2026) moved the payment method,
   the confidentiality agreement and every signed text into Settings (Payments, Agreements),
   which ⌘K reaches through the register registry's section rows. */
import { routes, withQuery } from '@/lib/routes'
import type { NavArea } from './types'

const market: NavArea = {
  key: 'market',
  labelKey: 'nav.areas.market',
  root: routes.market.root,
  groups: [
    {
      items: [
        { labelKey: 'nav.areas.market', href: routes.market.root },

        // Off the menu, still in ⌘K.
        { labelKey: 'market-common.nav.newListing', href: routes.market.transferNew, permissions: ['listing.create'], paletteOnly: true },
        { labelKey: 'market-common.nav.money', href: routes.market.view('money'), paletteOnly: true },
        { labelKey: 'market-common.nav.activity', href: withQuery(routes.market.root, { sheet: 'activity' }), paletteOnly: true },
      ],
    },
  ],
}

export default market
