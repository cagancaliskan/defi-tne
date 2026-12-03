/* Which processor a hosted hop is opened at (Round 4 · Part 3 · Stage A, lane L3b; plan "PART 3", deviation 1 and
   "Payments"; ADR-0017 §3 decision 5). Pure: no I/O, no clock, no environment read.

   The money route is lane L3a's (lib/transfers/processor-route.ts): it follows the BOOK and the PAYEE's residency. The
   hops follow the same facts, from the one side the person stands on:

     · THE PAYEE (`/go/payout-account`) is paid by iyzico when it is resident in Türkiye — the TRY book always, and the
       USD book once iyzico settles FX to a Turkish payee (F4) — and by Stripe Connect otherwise. So the payee's
       processor is its residency alone.
     · THE PAYER (`/go/payment-method`) pays through the processor the PAYEE is paid by. From an offer's Buy sheet the
       route is known exactly (`routeTrade`, the buyer paying a positive price); from Settings, where no offer is in view,
       the payer's own residency is the best guess — a Turkish buyer mostly buys in the TRY book, everyone else in the
       USD book from non-Turkish sellers. A method held at the other processor is not used for a trade it does not
       route to (lib/actions/transfers/core/processor.ts `resolvePayer` reads the method at the trade's processor).

   What each processor's page can store: Stripe Checkout `mode=setup` takes a card and US bank debit (ACH, CONNECT LIST
   row 20); iyzico's checkout form stores a card. */
import type { PaymentMethodKind } from '@/adapters/types'
import type { RoutedProcessor } from '@/lib/transfers/processor-route'

const norm = (c: string | null | undefined) => (c ?? '').trim().toUpperCase()

/** The processor a payee is onboarded at: iyzico for a Turkish resident, Stripe Connect for everyone else. */
export function payeeProcessorFor(residency: string | null | undefined): RoutedProcessor {
  return norm(residency) === 'TR' ? 'iyzico' : 'stripe'
}

/** The processor a payer adds a method at when no offer is in view (Settings): its own residency's. */
export function payerProcessorFor(residency: string | null | undefined): RoutedProcessor {
  return norm(residency) === 'TR' ? 'iyzico' : 'stripe'
}

/** The kinds of method each processor's hosted page is asked to offer. */
export const METHODS_AT: Readonly<Record<RoutedProcessor, readonly PaymentMethodKind[]>> = {
  stripe: ['card', 'bank_debit'],
  iyzico: ['card'],
}

/** The brand a method is shown under when the processor names none: a US bank debit has always read "ACH" here. */
export function brandOf(kind: PaymentMethodKind, brand: string | null | undefined): string | null {
  if (brand && brand.trim()) return brand.trim().toLowerCase()
  return kind === 'bank_debit' ? 'ach' : null
}
