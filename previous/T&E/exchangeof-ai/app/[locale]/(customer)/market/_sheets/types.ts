/* The Market's sheets — the one contract W2-L3 (the page) and W2-L5 (the sheets) share
   (W2 C0; BUILD-SPEC §3.0). The page parses the URL and hands the dispatcher these props;
   the dispatcher (./index.tsx) picks the sheet. W2-L3 never edits `_sheets/**`; W2-L5 never
   changes `MarketSheetProps`. */
import type { Locale } from '@/i18n/routing'
import type { AppSession, TenantContext } from '@/lib/auth/session'

/* `follow` (Round 3 · Stage 6, 0915): the seller's "Capacities you follow" — id-less, reads its own data. */
export const MARKET_SHEET_KINDS = ['transfer', 'request', 'activity', 'buy', 'ask', 'follow'] as const
export type MarketSheetKind = (typeof MARKET_SHEET_KINDS)[number]

export type MarketSheetProps = {
  kind: MarketSheetKind
  /** `?id=` — a transfer's slice or listing id, a request's id, the offer to buy. May be any
   *  string the URL carried (a sheet answers a malformed one with its own E0 sentence). */
  id: string | null
  /** `?i=` — the instrument the sheet is about (activity, ask). */
  i: string | null
  /** `?step=` — Buy's and Ask's step (`pay`, `pledge`, `nda`). */
  step: string | null
  /** `?range=` — the activity sheet's range (`12w`, `26w`, `52w`). */
  range: string | null
  session: AppSession
  tenant: TenantContext
  locale: Locale
  closeHref: string
}
