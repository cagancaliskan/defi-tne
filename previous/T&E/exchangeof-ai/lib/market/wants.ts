/* CAPACITIES I WANT — who is told when an instrument is offered or asked for (Round 3 · Stage 6,
   lane C; plan Part 4d; 0915 `market.want`).

   A buying seat follows an instrument from the capacity region ("Tell me when this is offered",
   side `buy`); a selling seat follows one from "Capacities you follow" ("Tell me when this is
   requested", side `sell`). Two moments in the market answer them, and only two:

     offered   a listing reaches `listed`        lib/actions/market-seller/wizard.ts finishOffer
                                                  (at once), or lib/jobs/listing-advance.ts (an offer
                                                  first held, listed on a later hourly run — called
                                                  directly, the job has no response to run after)
     asked     a buyer opens a request for prices lib/actions/market-buyer/rfq.ts createRfq

   EVENT-DRIVEN, NOT A JOB (no new job kind). Each moment calls `tellFollowersAfter(event)`, which
   hands `tellFollowers` to Next's `after()` (next/server): the matcher runs once the response is
   sent, so the seller's "Put it on offer" and the buyer's "Ask for prices" never wait on anyone
   else's mail, and a matcher that fails never undoes the act that triggered it.

   TWO HALVES.
     followersToTell(event, wants, nowIso)   PURE. Which follower rows are told: the right side of
                                             the right instrument; never the acting organisation
                                             and never the acting person (in any organisation);
                                             only a person still a live member of a non-suspended
                                             organisation; at most once per 24 hours per row.
                                             tests/unit/market/wants.test.ts pins every rule.
     tellFollowers(event)                    I/O. Staff-shaped (app_staff reads every follower of
                                             an instrument — 0915 `staff_r`): resolves the event,
                                             reads the candidates, filters them through the pure
                                             half, then per follower CLAIMS the row with one
                                             conditional UPDATE (`notified_at IS NULL OR
                                             notified_at < ops.now() - interval '24 hours'`
                                             RETURNING) and queues ONE mail keyed
                                             `want:<id>:<ref>`. Two matchers racing on one row:
                                             the database lets one claim it.

   THE MAIL (`want.offered` / `want.asked`, adapters/mock/templates.ts) names the instrument and
   links to the Market opened on it (`routes.market.instrument(i)`) — never a party, a price or a
   quantity. The same answer whoever offered or asked: the follower learns that the instrument
   moved, not who moved it (no customer-facing answer reveals another customer). */
import { after } from 'next/server'

import type { InstrumentKind } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { isUuid } from '@/lib/ids'
import { log } from '@/lib/log'
import { enqueueOutbox } from '@/lib/queries/auth/outbox'
import type { TenantContext } from '@/lib/auth/session'
import { asStaff, asTenant, raw, rows, toIso } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'
import enMarket from '@/messages/en/market-common.json'
import trMarket from '@/messages/tr/market-common.json'

/* ── the event and the rows ──────────────────────────────────────────────────────────── */

/** What happened. `actorUserId` is the person who did it, when the caller knows: they are never
 *  told about their own act, in any organisation they belong to. */
export type WantEvent =
  | { kind: 'offered'; listingId: string; actorUserId?: string | null }
  | { kind: 'asked'; rfqId: string; actorUserId?: string | null }

export type WantSide = 'buy' | 'sell'

/** The event, resolved: which instrument, who acted, and the reference the notice carries. */
export type ResolvedEvent = {
  kind: WantEvent['kind']
  instrument: InstrumentKind
  actorTenantId: string
  actorUserId: string | null
  /** `offered:<listing id>` | `asked:<rfq id>` — `market.want.notified_ref`, and the outbox key's tail. */
  ref: string
}

/** One follower row as the matcher reads it (staff-shaped), with the facts the rules need. */
export type WantCandidate = {
  id: string
  tenantId: string
  userId: string
  instrument: InstrumentKind
  side: WantSide
  notifiedAt: string | null
  /** The person is still a member of the organisation, and their account is active. */
  live: boolean
  /** The organisation may trade (`market.party_trading_blocked` is false). */
  orgOpen: boolean
  email: string
  name: string
  locale: 'en' | 'tr'
}

/** The side a moment speaks to: an offer tells buyers, a request tells sellers. */
export function sideFor(kind: WantEvent['kind']): WantSide {
  return kind === 'offered' ? 'buy' : 'sell'
}

/** One notice per row per day. */
export const WANT_COOLDOWN_MS = 24 * 3_600_000

/** PURE. The follower rows to tell about `event`, in a stable order (oldest notice first, then
 *  id). Every rule is here; the I/O half only reads and writes. */
export function followersToTell(event: ResolvedEvent, wants: readonly WantCandidate[], nowIso: string): WantCandidate[] {
  const side = sideFor(event.kind)
  const now = Date.parse(nowIso)
  return wants
    .filter((w) => w.instrument === event.instrument && w.side === side)
    .filter((w) => w.tenantId !== event.actorTenantId)
    .filter((w) => event.actorUserId === null || w.userId !== event.actorUserId)
    .filter((w) => w.live && w.orgOpen)
    .filter((w) => w.notifiedAt === null || now - Date.parse(w.notifiedAt) >= WANT_COOLDOWN_MS)
    .sort((a, b) => {
      const x = a.notifiedAt ?? ''
      const y = b.notifiedAt ?? ''
      return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
}

/* ── the words ────────────────────────────────────────────────────────────────────────── */

const INSTRUMENT_NAMES: Record<'en' | 'tr', Record<string, string>> = {
  en: (enMarket as { instrument?: Record<string, string> }).instrument ?? {},
  tr: (trMarket as { instrument?: Record<string, string> }).instrument ?? {},
}

/** The instrument in the reader's words ("Azure provisioned throughput"); a code with no name
 *  yet comes back as itself. */
export function wantInstrumentName(code: string, locale: 'en' | 'tr'): string {
  return INSTRUMENT_NAMES[locale][code] ?? code
}

export const WANT_TEMPLATE: Record<WantEvent['kind'], 'want.offered' | 'want.asked'> = { offered: 'want.offered', asked: 'want.asked' }

/** The outbox key: one mail per row per event, so a retried matcher queues nothing twice. */
export function wantMailKey(wantId: string, ref: string): string {
  return `want:${wantId}:${ref}`
}

/* ── the reader's own switches ──────────────────────────────────────────────────────────── */

/** The instruments this person follows in this organisation, per side — what the switches show.
 *  TENANT session: `market.want`'s policy answers the person's own rows and nobody else's. */
export async function myWants(ctx: TenantContext): Promise<{ buy: Set<InstrumentKind>; sell: Set<InstrumentKind> }> {
  const found = await asTenant({ tenantId: ctx.tenantId, userId: ctx.userId, orgType: ctx.orgType, role: ctx.role }, (tx) =>
    rows<{ instrument: InstrumentKind; side: WantSide }>(
      tx,
      raw`select w.instrument::text as instrument, w.side from market.want w
           where w.tenant_id = core.current_tenant() and w.user_id = core.current_user()`,
    ),
  )
  const out = { buy: new Set<InstrumentKind>(), sell: new Set<InstrumentKind>() }
  for (const r of found) out[r.side].add(r.instrument)
  return out
}

/* ── the I/O half ─────────────────────────────────────────────────────────────────────── */

type Tx = Parameters<Parameters<typeof asStaff>[1]>[0]

/** The instrument and the acting organisation behind the event; null when the record is gone. */
async function resolve(tx: Tx, event: WantEvent): Promise<ResolvedEvent | null> {
  if (event.kind === 'offered') {
    const found = await rows<{ instrument: InstrumentKind; tenant_id: string; created_by: string | null }>(
      tx,
      raw`select ir.instrument::text as instrument, l.tenant_id::text as tenant_id, l.created_by::text as created_by
            from market.listing l join market.instrument_rule ir on ir.id = l.instrument_rule_id
           where l.id = ${event.listingId}::uuid and l.state = 'listed'`,
    )
    const r = found[0]
    if (!r) return null
    return { kind: 'offered', instrument: r.instrument, actorTenantId: r.tenant_id, actorUserId: event.actorUserId ?? r.created_by, ref: `offered:${event.listingId}` }
  }
  const found = await rows<{ instrument: InstrumentKind; tenant_id: string }>(
    tx,
    raw`select ir.instrument::text as instrument, r.tenant_id::text as tenant_id
          from market.rfq r join market.instrument_rule ir on ir.id = r.instrument_rule_id
         where r.id = ${event.rfqId}::uuid and r.state = 'open'`,
  )
  const r = found[0]
  if (!r) return null
  return { kind: 'asked', instrument: r.instrument, actorTenantId: r.tenant_id, actorUserId: event.actorUserId ?? null, ref: `asked:${event.rfqId}` }
}

/** Every follower of one instrument on one side, with the facts `followersToTell` needs. */
async function candidatesFor(tx: Tx, instrument: InstrumentKind, side: WantSide): Promise<WantCandidate[]> {
  const found = await rows<{
    id: string
    tenant_id: string
    user_id: string
    instrument: InstrumentKind
    side: WantSide
    notified_at: Date | string | null
    live: boolean
    org_open: boolean
    email: string
    name: string | null
    locale: string | null
  }>(
    tx,
    raw`select w.id::text as id, w.tenant_id::text as tenant_id, w.user_id::text as user_id,
               w.instrument::text as instrument, w.side, w.notified_at,
               (u.status = 'active' and exists (
                  select 1 from auth.member m where m.organization_id = w.tenant_id and m.user_id = w.user_id
               )) as live,
               not market.party_trading_blocked(w.tenant_id) as org_open,
               auth.email_for_mail(u.id) as email, u.name, u.locale
          from market.want w
          join auth."user" u on u.id = w.user_id
         where w.instrument = ${instrument}::market.instrument_kind and w.side = ${side}
         order by w.id`,
  )
  return found.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    userId: r.user_id,
    instrument: r.instrument,
    side: r.side,
    notifiedAt: toIso(r.notified_at),
    live: r.live,
    orgOpen: r.org_open,
    email: r.email,
    name: r.name ?? '',
    locale: r.locale === 'tr' ? 'tr' : 'en',
  }))
}

/** Claim one row for this event: the conditional UPDATE is the cooldown's only enforcement, so
 *  two matchers racing on one row queue one mail. True when this call claimed it. */
async function claim(id: string, ref: string): Promise<boolean> {
  const claimed = await asStaff(null, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`update market.want set notified_at = ops.now(), notified_ref = ${ref}
           where id = ${id}::uuid
             and (notified_at is null or notified_at < ops.now() - interval '24 hours')
          returning id::text as id`,
    ),
  )
  return claimed.length === 1
}

/** Tell every follower `event` concerns: one claimed row, one mail. Returns how many were told.
 *  Never throws — the act has happened by the time this runs; a failure is logged with its ref. */
export async function tellFollowers(event: WantEvent): Promise<number> {
  if (!isUuid(event.kind === 'offered' ? event.listingId : event.rfqId)) return 0
  try {
    const found = await asStaff(null, async (tx) => {
      const resolved = await resolve(tx, event)
      if (!resolved) return null
      return { resolved, candidates: await candidatesFor(tx, resolved.instrument, sideFor(resolved.kind)) }
    })
    if (!found) return 0
    const { resolved, candidates } = found
    const tell = followersToTell(resolved, candidates, clock().iso())
    if (tell.length === 0) return 0
    const { appUrl } = await import('@/lib/auth/server')
    const base = appUrl()
    let told = 0
    for (const w of tell) {
      if (!(await claim(w.id, resolved.ref))) continue
      try {
        await enqueueOutbox({
          to: w.email,
          template: WANT_TEMPLATE[resolved.kind], // adapters/mock/templates.ts catalogue id
          locale: w.locale,
          vars: { name: w.name, instrument: wantInstrumentName(resolved.instrument, w.locale), url: `${base}/${w.locale}${routes.market.instrument(resolved.instrument)}` },
          idempotencyKey: wantMailKey(w.id, resolved.ref),
          tenantId: w.tenantId,
        })
        told++
      } catch (error) {
        log.error('market.want.mail_failed', { want: w.id, ref: resolved.ref, error })
      }
    }
    log.info('market.want.told', { ref: resolved.ref, told })
    return told
  } catch (error) {
    log.error('market.want.match_failed', { kind: event.kind, error })
    return 0
  }
}

/** The hook the two moments call: the matcher runs after the response (`after`, next/server).
 *  Outside a request — a script, a test driving the action directly — there is no response to
 *  run after, `after` throws, and nobody is told; the act itself is never refused for it. */
export function tellFollowersAfter(event: WantEvent): void {
  try {
    after(() => tellFollowers(event))
  } catch (error) {
    log.warn('market.want.after_unavailable', { kind: event.kind, error })
  }
}
