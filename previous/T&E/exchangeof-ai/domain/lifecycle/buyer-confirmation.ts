/* The buyer's confirmation of a Mode 1 match's price and units, as data (DECISIONS-SPEC D4;
   decisions/buyer-confirm.md §4.1). Types only — W2 C0 declares them so the Market rows, the
   inbox and the transfer sheet can carry the field before W2-L8 builds what writes it.

   A buyer organisation may choose, as an option off by default, that the desk asks the provider
   only after a person who can buy for it has confirmed the price and units of a Mode 1 match.
   While it waits the confirmation is `pending`; a confirmation by that person is `confirmed`;
   a decline ends the transfer `matched → withdrawn` (`buyer_declined`, no cost); two business
   days of silence end it `matched → expired` (`lapsed`, `confirmation_lapsed`); `void` is a
   pending confirmation whose match ended some other way first. The matrix (transitions.ts) is
   unchanged: these are guards on two existing exits, not new states of the slice. */

export const BUYER_CONFIRMATION_STATES = ['pending', 'confirmed', 'declined', 'lapsed', 'void'] as const
export type BuyerConfirmationState = (typeof BUYER_CONFIRMATION_STATES)[number]

/** Why a buyer declined — optional, one of four, shown to the desk only. */
export const DECLINE_REASONS = ['price', 'units', 'timing', 'other'] as const
export type DeclineReason = (typeof DECLINE_REASONS)[number]
