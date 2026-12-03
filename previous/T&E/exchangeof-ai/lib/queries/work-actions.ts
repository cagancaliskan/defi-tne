/* THE ONE ROW-ACTION MAP (W2 C0; BUILD-SPEC R3).

   Home's rows, the bell's rows and the Market's "Your transfers" rows each end in one button,
   and a Home row and its Market row must never disagree about what that button says or where
   it goes. So there is one map: an inbox item (lib/queries/inbox.ts) → the label key under
   `common.work.action.*` and the href, or null when the row has no button of its own (an alert
   group, which Home builds itself with its "Got it"; an eligibility gap, which Home's setup rows
   replace; a signed amber hold, which waits on compliance and on nobody here).

   PURE. It reads nothing and decides nothing about permission: an item exists only when the
   seat holds the verb acting on it (`composeInbox` filters on `permission` last), and the href
   is resolved for THIS viewer (`hrefFor`, lib/entity.ts) — a transfer the viewer has nowhere to
   open gets no button rather than a link to a refusal. tests/unit/queries/work-actions.test.ts
   runs every inbox kind through it.

   WAVES 3 AND 4 (B1-S N-5; w3-register.md §4.8, w4-settings-front.md §7.3 H-7). A commitment is
   verified in its own page's verify mode (`verifyMode`), and one whose terms are not all entered
   is finished term by term from the first one pending (`terms` → "Finish the terms") — unless the
   Sell screen can finish them (`sellable`: it asks the rate and the model lock), when the row
   carries the record's own "Put it on offer" and opens Sell (walk loop 3). The
   accounting checks are a view of Commitments (`leaseReviewAction`). The documents and the
   billing sources live in Settings: Agreements and Connections. */
import { hrefFor, type Viewer } from '@/lib/entity'
import type { InboxItem } from '@/lib/queries/inbox'
import { routes, withQuery } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'

export type WorkAction = { labelKey: `common.work.action.${string}`; href: string }

/** The document kinds whose signature is the transfer terms: "Sign the transfer terms". Every
 *  other document a person signs is "Read and sign". */
export const TRANSFER_TERMS_DOCUMENTS: ReadonlySet<string> = new Set([
  'seller_slice_schedule', 'slice_schedule', 'slice_schedule_buyer', 'buyer_slice_schedule',
])

function action(label: string, href: string | null): WorkAction | null {
  return href === null ? null : { labelKey: `common.work.action.${label}`, href }
}

/** The one button a row carries for this item, for this viewer, or null. */
export function workActionFor(item: InboxItem, viewer: Viewer): WorkAction | null {
  switch (item.kind) {
    // Round 4 · Part 3 (lane L3b): a collection the bank wants the payer to confirm is not retried — the sheet's
    // button is the door to the processor's page ("Confirm with your bank"), and Home says the same words.
    case 'funding':
      return action(item.requiresAction ? 'confirmPayment' : 'retryPayment', hrefFor({ kind: 'slice', id: item.sliceId }, viewer))
    // D4 (DECISIONS-SPEC; W2-L8): the buyer confirms the price and units in the transfer sheet.
    case 'buyer_confirm':
      return action('confirmTerms', hrefFor({ kind: 'slice', id: item.sliceId }, viewer))
    case 'quotes':
      return action('acceptPrice', routes.market.sheet('request', item.rfqId))
    case 'quote_request':
      return action('sendPrice', routes.market.sheet('request', item.rfqId))
    case 'document':
      return action(
        TRANSFER_TERMS_DOCUMENTS.has(item.documentKind) ? 'signTerms' : 'readAndSign',
        item.documentId ? routes.market.document(item.documentId) : settingsHref('agreements'),
      )
    case 'amber_hold':
      // Signed: the review is compliance's, so the row waits and carries no button.
      return item.distressSigned ? null : action('explainPrice', withQuery(routes.market.transferNew, { listing: item.listingId, step: 'price' }))
    case 'draft':
      return action('continue', withQuery(routes.market.transferNew, { listing: item.listingId }))
    case 'verify':
      return action('verify', routes.register.verifyMode(item.commitmentId))
    // Walk loop 3: a commitment the Sell screen can finish (it asks the rate and the model lock
    // itself) carries the record's own button — "Put it on offer" — here too; "Finish the terms"
    // stays for one that cannot be sold yet for another reason.
    case 'terms':
      if (item.sellable) return action('putOnOffer', withQuery(routes.market.transferNew, { commitment: item.commitmentId }))
      return action('finishTerms', item.first ? routes.register.commitmentTerm(item.commitmentId, item.first) : routes.register.commitmentEdit(item.commitmentId))
    case 'stale_sources':
      return action(item.stale > 0 ? 'reconnect' : 'openSources', routes.settings.section('connections'))
    case 'alert':
    case 'eligibility':
    // Round 3 · Stage 6: a capacity notice's title opens the Market on its instrument, and its one
    // button is "Got it" (components/app/work-rows.tsx), like an alert group's.
    case 'capacity':
      return null
  }
}

/** D8 (DECISIONS-SPEC; W2-L2's `terms_check` row): "Ask us to check" opens the commitment's own
 *  page, where the one button that asks lives (J24) — Home's row is a link, never a second form. */
export function askCheckAction(commitmentId: string): WorkAction {
  return { labelKey: 'common.work.action.askCheck', href: routes.register.commitment(commitmentId) }
}

/** J35 (W2-L6; B1-S N-5): a finance seat's accounting-checks row opens the accounting view of
 *  Commitments, where Review sits beside each draft — one button, "Review". */
export function leaseReviewAction(): WorkAction {
  return { labelKey: 'common.work.action.review', href: routes.register.accounting() }
}

/** Round 3 · Stage 6 (0915): where a capacity notice's title goes — the Market opened on the
 *  instrument it is about, the same place its mail links to. Its button is "Got it". */
export function capacityTarget(instrument: string): string {
  return routes.market.instrument(instrument)
}
