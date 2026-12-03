/* The exact words of the buyer's confirmation (founder decision 4, D4; decisions/buyer-confirm.md
   §4.6). ONE SOURCE for the page that shows them and the action that checks them: the transfer
   sheet renders `lines` verbatim (components/transfers/buyer-confirm-act.tsx), and
   `confirmBuyerTerms` recomputes them from the same catalogue and compares version and sha256 —
   so what was signed is what was on the screen, byte for byte, in the reader's locale.

   The lines, in order: the title, the body (`bodyBelowZero` when the price is below zero, the
   buyer being paid), the billing sentence only when the provider's billing moves to the buyer
   (take-or-pay), the deadline, the tick. No digit in any of them (`lint:copy`): the terms sit in
   the money lines above the words, which refer to "the price above".

   The version lives in the key path (`transfers.buyerConfirm.act.v1.*`). A v2 is a new key set;
   v1 stays for the record and no legal key ever moves (R27). Read straight from the message
   files, as lib/actions/auth/authority-words.ts does: the action runs outside a page request, and
   the words must not depend on which request asked. Server-only (node:crypto). */
import { createHash } from 'node:crypto'

import enTransfers from '@/messages/en/transfers.json'
import trTransfers from '@/messages/tr/transfers.json'

export const BUYER_CONFIRMATION_TEXT_VERSION = 'v1'

export type ConfirmationLocale = 'en' | 'tr'
export type ConfirmationFacts = { org: string; billingMoves: boolean; priceBelowZero: boolean }
export type ConfirmationText = { version: string; locale: ConfirmationLocale; lines: string[]; sha256: string }

type ActWords = { title: string; body: string; bodyBelowZero: string; billing: string; deadline: string; tick: string }

function actOf(catalogue: unknown): ActWords {
  const act = (catalogue as { buyerConfirm?: { act?: Record<string, ActWords> } }).buyerConfirm?.act?.[BUYER_CONFIRMATION_TEXT_VERSION]
  if (!act) throw new Error(`transfers.buyerConfirm.act.${BUYER_CONFIRMATION_TEXT_VERSION} is missing from the catalogue`)
  return act
}

const ACT: Record<ConfirmationLocale, ActWords> = { en: actOf(enTransfers), tr: actOf(trTransfers) }

/** `{org}` is the only placeholder in the act; the organisation's name is put in as it is. */
function put(template: string, org: string): string {
  return template.split('{org}').join(org)
}

/** The sha256 of the words as signed: each line NFC-normalised, joined by a newline. */
export function confirmationSha256(lines: readonly string[]): string {
  return createHash('sha256').update(lines.map((l) => l.normalize('NFC')).join('\n'), 'utf8').digest('hex')
}

/** The act's words for `locale` and these facts, with their version and hash. */
export function confirmationText(locale: ConfirmationLocale, f: ConfirmationFacts): ConfirmationText {
  const a = ACT[locale === 'tr' ? 'tr' : 'en']
  const lines = [
    a.title,
    put(f.priceBelowZero ? a.bodyBelowZero : a.body, f.org),
    ...(f.billingMoves ? [put(a.billing, f.org)] : []),
    a.deadline,
    put(a.tick, f.org),
  ]
  return { version: BUYER_CONFIRMATION_TEXT_VERSION, locale: locale === 'tr' ? 'tr' : 'en', lines, sha256: confirmationSha256(lines) }
}
