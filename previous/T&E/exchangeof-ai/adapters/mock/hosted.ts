/* The mock vendors' hosted pages, acting (Round 4 · Part 3 · Stage A, lane L1). What a real vendor's page does when the
   person finishes it — the processor enables payouts, stores the card, passes 3-D Secure; the identity vendor
   completes the review or the video check — the mock does here, on the mock's own state, when the person presses a
   button on app/[locale]/dev/mock-hosted/[purpose]. Nothing else may call it: tests/perimeter/no-mock-imports.test.ts
   admits app/[locale]/dev/mock-hosted/** as an importer of adapters/mock/** and nothing else in app/.

   The answer to the app is never this call: as with a real vendor, the app learns the outcome by asking the adapter
   (`payeeStatus`, `setupSessionStatus`, `paymentStatus`, `poll`, `result`) — or, once lane L2's inbox exists, by the
   webhook. */
import type { PaymentMethodKind } from '@/adapters/types'
import type { VendorPurpose } from '@/lib/routes'
import { createMockLiveness } from './identity'
import { createMockKyb } from './kyb'
import { mockSql } from './db'
import { createMockPaymentsV2 } from './payments-v2'

export type HostedInput = {
  outcome: 'complete' | 'cancel' | 'fail'
  /** payout-account: the bank account the person enters on the processor's page. */
  holderName?: string
  last4?: string
  country?: string
  bankName?: string
  /** payment-method: what was added. */
  kind?: PaymentMethodKind
}

/** Act out the vendor's page for `purpose` on the case/session/account `ref`. */
export async function completeHosted(purpose: VendorPurpose, ref: string, input: HostedInput): Promise<void> {
  switch (purpose) {
    case 'payout-account': {
      if (input.outcome !== 'complete') return
      await createMockPaymentsV2().completePayeeOnboarding(ref, {
        holderName: input.holderName ?? 'Account holder',
        last4: /^[0-9]{4}$/.test(input.last4 ?? '') ? (input.last4 as string) : '6789',
        country: input.country ?? 'US',
        bankName: input.bankName ?? 'Mock Bank',
      })
      return
    }
    case 'payment-method': {
      if (input.outcome !== 'complete') return
      await createMockPaymentsV2().completeSetupSession(ref, { last4: input.last4 ?? '4242', kind: input.kind ?? 'card' })
      return
    }
    case 'payment-action':
      if (input.outcome === 'cancel') return
      await createMockPaymentsV2().completePaymentAction(ref, input.outcome === 'complete' ? 'complete' : 'fail')
      return
    case 'verify':
      await createMockKyb().completeHosted(ref, input.outcome === 'complete' ? 'complete' : 'cancel')
      return
    case 'liveness':
      await createMockLiveness().completeHosted(ref, input.outcome === 'complete' ? 'complete' : 'cancel')
      return
  }
}

/** What the mock processor's onboarding page shows pre-filled (lane L3b): the legal name and the country the app passed
 *  to `onboardPayee` (a real processor pre-fills its page the same way). The person can change either — an account in
 *  another name is then the app's TM4 refusal to demonstrate (lib/payments/payee.ts). */
export async function hostedDefaults(purpose: VendorPurpose, ref: string): Promise<{ holderName?: string; country?: string }> {
  if (purpose !== 'payout-account') return {}
  const rows = await mockSql()<{ legal_name: string | null; country: string }[]>`
    SELECT legal_name, country FROM mock.payee_account WHERE account_ref = ${ref}
  `
  const r = rows[0]
  return r ? { ...(r.legal_name ? { holderName: r.legal_name } : {}), country: r.country } : {}
}
