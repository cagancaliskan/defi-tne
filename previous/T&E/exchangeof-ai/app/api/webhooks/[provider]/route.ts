/* POST /api/webhooks/<provider> — the webhook inbox's door (Round 4 · Part 3 · Stage A, lane L2; plan "PART 3",
   "Webhooks": "route `app/api/webhooks/[provider]` (raw bytes ≤ 1 MB, verify per vendor — Stripe signature/5-min
   tolerance, Sumsub HMAC digest, iyzico HMAC, Postmark Basic + IP — insert ON CONFLICT DO NOTHING, `after()` process,
   200)"; ADR-0017 §3 decision 3; tests/perimeter/webhook-verifiers.test.ts; tests/perimeter/api-route-guards.test.ts).

   The gate is the provider's own proof, checked FIRST: nothing is parsed, stored or acted on before the verifier
   (lib/webhooks/verify/*) passed over the raw bytes exactly as they arrived. The order, and why:
     1. a known provider, else 404;
     2. at most 1 MB of raw body (the declared length, then a capped read that stops the stream past it), else 413;
     3. verify — a signature (Stripe, Sumsub, iyzico) or Basic credentials and Postmark's source addresses — on the WALL
        clock (a provider stamps its signatures on it; the business clock may be the demo's). A provider with no secret
        configured here answers 404 (nothing is connected); a bad, missing or expired proof 401, with the reason code;
     4. store with ON CONFLICT DO NOTHING (lib/webhooks/inbox.ts) — a retry or a replay adds nothing;
     5. 200 at once; the work runs after the response (`after()`), and the `webhook_process` job picks up anything
        that did not finish.
   No session, no cookie and no CSRF token: a provider has none of them. maxDuration 30 s (vercel.json). */
import { after } from 'next/server'

import { clientIp } from '@/lib/auth/client-ip'
import { SystemClock } from '@/lib/clock'
import { BodyTooLarge, declaredBodyLength, readCapped } from '@/lib/http/action-body-cap'
import { log } from '@/lib/log'
import { isWebhookProvider, verifyWebhook } from '@/lib/webhooks/verify'
import { sha256Hex } from '@/lib/webhooks/verify/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** The raw body cap: 1 MB. A provider's event is a few kilobytes. */
const MAX_WEBHOOK_BYTES = 1024 * 1024

function answer(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}

export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }): Promise<Response> {
  const { provider } = await ctx.params
  if (!isWebhookProvider(provider)) return answer(404, { refused: 'webhook_unknown_provider' })

  const declared = declaredBodyLength(req)
  if (declared !== null && declared > MAX_WEBHOOK_BYTES) return answer(413, { refused: 'webhook_too_large' })
  let raw: Uint8Array
  try {
    raw = await readCapped(req.body, MAX_WEBHOOK_BYTES)
  } catch (e) {
    if (e instanceof BodyTooLarge) return answer(413, { refused: 'webhook_too_large' })
    throw e
  }

  const verdict = verifyWebhook(provider, {
    raw,
    headers: req.headers,
    nowSec: Math.floor(new SystemClock().now().getTime() / 1000),
    env: process.env,
    ip: clientIp(req.headers),
  })
  if (!verdict.ok) {
    log.warn('webhook.refused', { provider, reason: verdict.reason })
    return answer(verdict.reason === 'webhook_unconfigured' ? 404 : 401, { refused: verdict.reason })
  }

  const { storeWebhookEvent, processWebhookEvents } = await import('@/lib/webhooks/inbox')
  const stored = await storeWebhookEvent(provider, verdict, sha256Hex(raw))
  if (stored.inserted) {
    after(async () => {
      try {
        await processWebhookEvents({ ids: [stored.id] })
      } catch (e) {
        // The five-minute job retries it; the failure is the row's, not the provider's.
        log.warn('webhook.inline_process_failed', { provider, code: (e as { code?: string }).code ?? 'unknown' })
      }
    })
  }
  return answer(200, { received: true, duplicate: !stored.inserted })
}
