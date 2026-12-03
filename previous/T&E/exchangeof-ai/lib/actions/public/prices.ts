/* The weekly prices email — the three signed-out actions (Round 4 · Part 2; plan "PART 2", the
   weekly prices email; founder, 11 Oct 2026: built now, the real delivery later — CONNECT LIST row
   34). The table is core.prices_subscriber (1007); the store, the links and the weekly job are
   lib/jobs/prices-digest.ts.

     · subscribePricesAction — the landing's "Email me the prices weekly" field. ALWAYS answers
       `ok('check_inbox')` — "Check your inbox" — for a new, a pending, a confirmed and a throttled
       address alike, so the form tells nobody whether an address is subscribed. NO CAPTCHA
       (CLAUDE.md rule 8); the three guards of /contact (lib/actions/public/leads.ts), in order:
         1. PER NETWORK. `public.prices:<the /24 or /48>` — ten an hour (lib/auth/client-ip.ts,
            never the raw address). Past it: the same answer, an audit row saying
            `network_limited`, nothing written or sent.
         2. THE HONEYPOT. The form draws a `website` field no person sees; a filled one is a
            script: the same answer, an audit row saying `honeypot`, nothing else.
         3. PER ADDRESS. `public.prices.email:<sha256>` — three a day — then the same answer with
            nothing written or sent: a stranger cannot fill somebody's inbox with our links.
       A new address is written PENDING and a pending one gets a fresh link (the old one dies);
       either way `prices.confirm` goes, with the TRUE link (#79: the mock outbox masks
       /subscribe/<token> on write). A confirmed address gets nothing. Audit
       `public.prices.subscribe`.
     · confirmPricesAction — the one button on /subscribe/[token] (routes.auth.subscribe). Opening
       the page spends nothing (a mail scanner's prefetch); this POST does. A live link answers
       `ok('prices_confirmed')`; an unknown, used or expired one `ok('prices_link_invalid')` — one
       answer for all three, a sentence and "Sign up again", never a refusal. Audit
       `public.prices.confirmed`.
     · unsubscribePricesAction — the one button on /unsubscribe/[token] (routes.auth.unsubscribe):
       the row is DELETED. `ok('prices_unsubscribed')`, or `ok('prices_link_invalid')` for a token
       that names no row. Audit `public.prices.unsubscribed`, which keeps `email_sha256` (the row
       does not).

   Registered in lib/actions/auth/registry.ts (a signed-out row's `null` permission is the auth
   fragment's alone), like public/leads. */
'use server'

import { randomUUID } from 'node:crypto'

import { headers } from 'next/headers'
import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import { emailAddress } from '@/domain/identity/names'
import { guardedPublic } from '@/lib/actions/auth/guard'
import { clientIp, coarsenIp } from '@/lib/auth/client-ip'
import {
  confirmByToken,
  confirmMailKey,
  deleteByUnsubscribeToken,
  newConfirmToken,
  subscribeUrlFor,
  writePending,
} from '@/lib/jobs/prices-digest'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import { emailKey, takeToken } from '@/lib/queries/auth/rate-limit'

/** The two buckets. [EST] The plan ("PART 2", the weekly prices email) names both numbers, the
 *  same as /contact's: ten an hour from one network, three a day from one address. Nobody reads
 *  them — the answer carries no number. */
const PRICES_NETWORK_LIMIT = 10
const PRICES_NETWORK_WINDOW_MINUTES = 60
const PRICES_EMAIL_LIMIT = 3
const PRICES_EMAIL_WINDOW_MINUTES = 1440

/** The answers' codes (not exported: a 'use server' file exports async functions only). The landing
 *  form and the two pages (components/landing/prices-subscribe.tsx) draw their own sentences. */
const PRICES_CHECK_INBOX = 'check_inbox'
const PRICES_CONFIRMED = 'prices_confirmed'
const PRICES_UNSUBSCRIBED = 'prices_unsubscribed'
const PRICES_LINK_INVALID = 'prices_link_invalid'

/** A field the form renders but the sender left empty is ABSENT, not the empty string. */
const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

const SubscribeInput = z.object({
  email: emailAddress,
  // The honeypot: any value is accepted so a script meets the same answer as a person; it is
  // judged in the handler, not by zod.
  website: z.preprocess(blank, z.string().max(2000).optional()),
  locale: z.enum(['en', 'tr']).default('en'),
  idempotencyKey: z.string().min(8),
})

const TokenInput = z.object({
  // Any string the route could carry; a token of the wrong shape is simply not one we minted.
  token: z.string().min(1).max(256),
  idempotencyKey: z.string().min(8),
})

export async function subscribePricesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'public.prices.subscribe', schema: SubscribeInput, form }, async ({ input, audit }) => {
    const network = coarsenIp(clientIp(await headers())) ?? 'unknown'
    const byNetwork = await takeToken(`public.prices:${network}`, PRICES_NETWORK_LIMIT, PRICES_NETWORK_WINDOW_MINUTES)
    if (!byNetwork.allowed) {
      await audit('public.prices.subscribe', undefined, { outcome: 'network_limited' })
      return ok(PRICES_CHECK_INBOX)
    }

    // A script filled the field no person sees: the same answer, one row saying so, nothing else.
    if (input.website !== undefined) {
      await audit('public.prices.subscribe', undefined, { outcome: 'honeypot' })
      return ok(PRICES_CHECK_INBOX)
    }

    const key = emailKey(input.email)
    const byEmail = await takeToken(`public.prices.email:${key}`, PRICES_EMAIL_LIMIT, PRICES_EMAIL_WINDOW_MINUTES)
    if (!byEmail.allowed) {
      await audit('public.prices.subscribe', undefined, { outcome: 'email_limited' })
      return ok(PRICES_CHECK_INBOX)
    }

    const confirm = newConfirmToken()
    const written = await writePending({ id: randomUUID(), email: input.email, emailSha256: key, locale: input.locale, confirmSha256: confirm.sha256 })
    if (written.status === 'confirmed') {
      // Already receiving it: nothing to send, and the answer does not say so.
      await audit('public.prices.subscribe', undefined, { outcome: 'already_confirmed' })
      return ok(PRICES_CHECK_INBOX)
    }

    await enqueueOutbox({
      to: input.email,
      template: 'prices.confirm', // adapters/mock/templates.ts catalogue id
      locale: input.locale,
      vars: { confirmUrl: await subscribeUrlFor(input.locale, confirm.token) },
      idempotencyKey: confirmMailKey(written.id, confirm.sha256),
    })
    await audit('public.prices.subscribe', `prices_subscriber:${written.id}`, { outcome: written.inserted ? 'pending' : 'link_reissued' })
    return ok(PRICES_CHECK_INBOX)
  })
}

export async function confirmPricesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'public.prices.confirmed', schema: TokenInput, form }, async ({ input, audit }) => {
    const row = await confirmByToken(input.token)
    if (!row) {
      await audit('public.prices.confirmed', undefined, { outcome: 'link_invalid' })
      return ok(PRICES_LINK_INVALID)
    }
    await audit('public.prices.confirmed', `prices_subscriber:${row.id}`, { outcome: 'confirmed' })
    return ok(PRICES_CONFIRMED)
  })
}

export async function unsubscribePricesAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guardedPublic({ action: 'public.prices.unsubscribed', schema: TokenInput, form }, async ({ input, audit }) => {
    const row = await deleteByUnsubscribeToken(input.token)
    if (!row) {
      await audit('public.prices.unsubscribed', undefined, { outcome: 'link_invalid' })
      return ok(PRICES_LINK_INVALID)
    }
    // The row is gone; the audit keeps which address it was, as its hash (plan: "audit keeps email_key").
    await audit('public.prices.unsubscribed', `prices_subscriber:${row.id}`, { outcome: 'unsubscribed', emailSha256: row.emailSha256 })
    return ok(PRICES_UNSUBSCRIBED)
  })
}
