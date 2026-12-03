/* One door for the route: the provider's verifier (Round 4 · Part 3 · Stage A, lane L2; ADR-0017 §3 decision 3). */
import { verify as iyzico } from './iyzico'
import { verify as postmark } from './postmark'
import { verify as stripe } from './stripe'
import { verify as sumsub } from './sumsub'
import { WEBHOOK_PROVIDERS, type VerifyInput, type VerifyResult, type WebhookProvider } from './types'

export { WEBHOOK_PROVIDERS, type VerifyInput, type VerifyResult, type WebhookProvider }

const VERIFIERS: Record<WebhookProvider, (input: VerifyInput) => VerifyResult> = { stripe, sumsub, iyzico, postmark }

export function isWebhookProvider(p: string): p is WebhookProvider {
  return (WEBHOOK_PROVIDERS as readonly string[]).includes(p)
}

/** Verify one request for its provider. Pure. */
export function verifyWebhook(provider: WebhookProvider, input: VerifyInput): VerifyResult {
  return VERIFIERS[provider](input)
}
