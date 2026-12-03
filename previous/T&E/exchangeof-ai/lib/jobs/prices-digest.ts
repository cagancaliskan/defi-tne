/* The weekly prices email: its store, its links, its lines, and the job that sends it
   (`prices_digest`, Mondays 07:00 UTC, vercel.json; migration 1008 gives it its job-kind slot,
   1007 its table). Round 4 · Part 2 (plan "PART 2", the weekly prices email; founder, 11 Oct 2026:
   built now — form, double opt-in, unsubscribe, audit row, job — the real delivery later,
   CONNECT LIST row 34).

   THE FLOW (1007 says the same from the table's side).
     1. The landing's closing section: one address field, "Email me the prices weekly"
        (`subscribePricesAction`). A new address is written PENDING with the SHA-256 of a one-time
        confirm token that lasts 48 hours, and gets `prices.confirm`. The answer is always "Check
        your inbox": for a new, a pending, a confirmed and a throttled address alike.
     2. /subscribe/<token>: one sentence and one POST button (`confirmPricesAction`), so a mail
        scanner's prefetch confirms nothing. The row becomes CONFIRMED and the link is spent.
     3. This job, Mondays 07:00 UTC: when something was published in the seven days before the
        run, every confirmed address gets `prices.weekly` — one line per published series, "<series>
        · <value> · <kind word> · <as-of date> UTC", built here through lib/fmt from the published
        points, never from anybody's text — keyed `prices_weekly:<id>:<isoWeek>` and stamped with
        that week, so a rerun sends nothing twice. A week with nothing published sends nothing.
     4. /unsubscribe/<token> (every weekly mail's footer): one button (`unsubscribePricesAction`)
        DELETES the row; the audit row keeps `email_sha256`. Retention deletes a pending row after
        seven days (lib/jobs/retention.ts).

   THE UNSUBSCRIBE TOKEN is HMAC-SHA-256(BETTER_AUTH_SECRET, label + row id), so the job can put it
   in every weekly mail while the table keeps only its SHA-256 (rule 14). It dies with the row. A
   rotated secret makes a new token: the job sees the stored hash no longer matches and re-mints it
   (an older mail's link then answers "not valid", nothing changed). The confirm token is random.

   Not a 'use server' file: the store helpers are read by lib/actions/public/prices.ts and are
   never a door the browser can call. Rows are app_staff's (`asStaff(null, …)`), the way /contact
   writes core.lead. The database client and the adapters are imported lazily, so the pure helpers
   and a unit test load without a pool. */
import { createHash, createHmac, randomBytes } from 'node:crypto'

import { clock, DAY_MS } from '@/lib/clock'
import { requireSecret } from '@/lib/env/secret'
import { dateOnly, withUnit } from '@/lib/fmt/fmt-v0'
import { decimalsFor, seriesUnit } from '@/lib/index/observations'
import { log } from '@/lib/log'
import { routes } from '@/lib/routes'
import enIndex from '@/messages/en/index.json'
import trIndex from '@/messages/tr/index.json'

export type PricesDigestSummary = {
  kind: 'prices_digest'
  at: string
  /** Confirmed subscribers looked at. */
  examined: number
  /** Mails enqueued this run. */
  changed: number
  detail: Record<string, string | number | boolean | null>
}

export type PricesLocale = 'en' | 'tr'

/** How long a confirm link works. The mail says "two days" in words (lint:copy: no digits). */
export const PRICES_CONFIRM_TTL_HOURS = 48
/** Retention: a pending row (never confirmed) is deleted after this many days. */
export const PRICES_PENDING_DAYS = 7
/** A series counts as published this week when its latest day is within this many days of the run. */
export const PRICES_WINDOW_DAYS = 7
/** `seriesLines` holds at most this many lines (adapters/mock/interpolate.ts STRUCTURED_VARS). */
export const SERIES_LINES_MAX = 64
/** One line is at most this many characters (the same shape). */
export const SERIES_LINE_MAX = 200
/** A token this module mints or derives: 32 bytes as unpadded base64url is exactly 43 characters. */
export const PRICES_TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/
/** Subscribers read per page by the job. */
const PAGE = 500

const UNSUBSCRIBE_LABEL = 'exchangeof-ai.prices.unsubscribe:'

/** SHA-256 hex — the only form of a token (or an address) the table holds. */
export function sha256Hex(s: string): string {
  return createHash('sha256').update(s).digest('hex')
}

/** A fresh one-time confirm token and the SHA-256 kept in its place. */
export function newConfirmToken(): { token: string; sha256: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, sha256: sha256Hex(token) }
}

/** The unsubscribe token of a row: HMAC-SHA-256 of the row id under BETTER_AUTH_SECRET. */
export function unsubscribeTokenFor(subscriberId: string, secret: string = requireSecret('BETTER_AUTH_SECRET')): string {
  return createHmac('sha256', secret).update(`${UNSUBSCRIBE_LABEL}${subscriberId}`, 'utf8').digest('base64url')
}

// ── links ────────────────────────────────────────────────────────────────────────────────────

async function base(): Promise<string> {
  const { appUrl } = await import('@/lib/auth/server')
  return appUrl()
}

/** The confirm link `prices.confirm` carries. The outbox masks `/subscribe/<token>` on write. */
export async function subscribeUrlFor(locale: PricesLocale, token: string): Promise<string> {
  return `${await base()}/${locale}${routes.auth.subscribe(token)}`
}

/** The unsubscribe link every `prices.weekly` carries. Masked on write like the confirm link. */
export async function unsubscribeUrlFor(locale: PricesLocale, token: string): Promise<string> {
  return `${await base()}/${locale}${routes.auth.unsubscribe(token)}`
}

/** The public Prices page (`/series`), in the reader's language. */
export async function pricesUrlFor(locale: PricesLocale): Promise<string> {
  return `${await base()}/${locale}${routes.prices}`
}

// ── weeks (pure date arithmetic on YYYY-MM-DD; no clock read) ────────────────────────────────

function daysOf(isoDate: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!m) throw new Error(`prices-digest: expected YYYY-MM-DD, got ${JSON.stringify(isoDate)}`)
  return Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) / DAY_MS
}

/** Days since 1970-01-01 → YYYY-MM-DD (civil-from-days, proleptic Gregorian). */
function dateOfDays(days: number): string {
  const z = days + 719_468
  const era = Math.floor(z / 146_097)
  const doe = z - era * 146_097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365)
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1
  const mo = mp < 10 ? mp + 3 : mp - 9
  const y = yoe + era * 400 + (mo <= 2 ? 1 : 0)
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** ISO weekday, Monday 1 … Sunday 7 (1970-01-01 was a Thursday). */
function isoWeekday(days: number): number {
  return (((days + 3) % 7) + 7) % 7 + 1
}

/** `n` days after (or before, negative) a date. */
export function addDays(isoDate: string, n: number): string {
  return dateOfDays(daysOf(isoDate) + n)
}

/** The Monday of the ISO week a date falls in. */
export function mondayOf(isoDate: string): string {
  const d = daysOf(isoDate)
  return dateOfDays(d - isoWeekday(d) + 1)
}

/** The ISO week of a date, `2026-W42` (the year is the week's Thursday's). */
export function isoWeekOf(isoDate: string): string {
  const d = daysOf(isoDate)
  const thursday = d - isoWeekday(d) + 4
  const year = dateOfDays(thursday).slice(0, 4)
  const week = Math.floor((thursday - daysOf(`${year}-01-01`)) / 7) + 1
  return `${year}-W${String(week).padStart(2, '0')}`
}

// ── the lines ────────────────────────────────────────────────────────────────────────────────

/** What a line needs from a published point (lib/queries/index/public.ts `PublicPoint`). */
export type DigestPoint = { code: string; displayName: string; unit: string; asOf: string; value: string | null; nTx: number; flagged: boolean }

/** The kind word, as the Prices table's status chip says it (`index.public.*Gloss`). */
const KIND_WORDS: Record<PricesLocale, { index: string; assessment: string }> = {
  en: { index: enIndex.public.indexGloss, assessment: enIndex.public.assessmentGloss },
  tr: { index: trIndex.public.indexGloss, assessment: trIndex.public.assessmentGloss },
}

/** Control characters, line separators and bidirectional overrides become a space. */
const UNSAFE = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069]', 'g')

/** The points that go in this week's mail: a value, at least one transaction, and a latest day
 *  inside the seven days that end on the run's date. Sorted by code, as the Prices page. */
export function pointsThisWeek<P extends DigestPoint>(points: readonly P[], runDate: string): P[] {
  const from = addDays(runDate, -PRICES_WINDOW_DAYS)
  return points
    .filter((p) => p.value !== null && p.nTx > 0 && p.asOf > from && p.asOf <= runDate)
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
}

/** One line, "<series> · <value> · <kind word> · <as-of date> UTC", at most two hundred printable
 *  characters: the value through lib/fmt (fmt-v0 `withUnit`, the column's precision), the date
 *  through `dateOnly`. A long series name is cut, never the figure. */
export function seriesLine(p: DigestPoint, locale: PricesLocale): string {
  const u = seriesUnit(p.unit)
  const tail = ` · ${withUnit(p.value, u, decimalsFor(u))} · ${p.flagged ? KIND_WORDS[locale].assessment : KIND_WORDS[locale].index} · ${dateOnly(p.asOf)} UTC`
  let name = p.displayName.replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim() || p.code
  const room = SERIES_LINE_MAX - tail.length
  if (name.length > room) name = `${name.slice(0, Math.max(1, room - 1)).trimEnd()}…`
  return `${name}${tail}`
}

/** The mail's `seriesLines`: one line per point, at most sixty-four (the rest are on the Prices
 *  page the mail links to). */
export function seriesLinesFor(points: readonly DigestPoint[], locale: PricesLocale): string {
  return points.slice(0, SERIES_LINES_MAX).map((p) => seriesLine(p, locale)).join('\n')
}

/** The outbox key of one weekly mail: one per subscriber per ISO week. */
export function weeklyMailKey(subscriberId: string, isoWeek: string): string {
  return `prices_weekly:${subscriberId}:${isoWeek}`
}

/** The outbox key of one confirm mail: the row and the first sixteen hex of the token's hash. */
export function confirmMailKey(subscriberId: string, confirmSha256: string): string {
  return `prices_confirm:${subscriberId}:${confirmSha256.slice(0, 16)}`
}

// ── the store (app_staff) ────────────────────────────────────────────────────────────────────

async function sqlKit() {
  return import('@/lib/queries/auth/sql')
}

export type PendingWrite = { id: string; email: string; emailSha256: string; locale: PricesLocale; confirmSha256: string }

/** Write an address as pending, or re-issue a pending row's confirm link (and its language). A
 *  confirmed address is left alone: the answer is `confirmed` and nothing is sent. Answers the
 *  row's id when a confirm mail should go. */
export async function writePending(w: PendingWrite): Promise<{ status: 'pending'; id: string; inserted: boolean } | { status: 'confirmed' }> {
  const { asStaff, raw, rows } = await sqlKit()
  const unsubscribeSha256 = sha256Hex(unsubscribeTokenFor(w.id))
  const got = await asStaff(null, (tx) =>
    rows<{ id: string; inserted: boolean }>(
      tx,
      raw`insert into core.prices_subscriber (id, email, email_sha256, locale, confirm_token_sha256, confirm_expires_at, unsubscribe_token_sha256)
          values (${w.id}::uuid, ${w.email}, ${w.emailSha256}, ${w.locale}, ${w.confirmSha256},
                  ops.now() + make_interval(hours => ${PRICES_CONFIRM_TTL_HOURS}), ${unsubscribeSha256})
          on conflict (email_sha256) do update set
            confirm_token_sha256 = excluded.confirm_token_sha256,
            confirm_expires_at = excluded.confirm_expires_at,
            locale = excluded.locale
          where core.prices_subscriber.status = 'pending'
          returning id::text as id, (xmax = 0) as inserted`,
    ),
  )
  const row = got[0]
  return row ? { status: 'pending', id: row.id, inserted: row.inserted === true } : { status: 'confirmed' }
}

/** Spend a confirm link: a live pending row becomes confirmed. Answers the row, or null for an
 *  unknown, spent or expired link — one answer for all three. */
export async function confirmByToken(token: string): Promise<{ id: string; emailSha256: string } | null> {
  if (!PRICES_TOKEN_SHAPE.test(token)) return null
  const { asStaff, raw, rows } = await sqlKit()
  const got = await asStaff(null, (tx) =>
    rows<{ id: string; email_sha256: string }>(
      tx,
      raw`update core.prices_subscriber
             set status = 'confirmed', confirmed_at = ops.now(), confirm_token_sha256 = null, confirm_expires_at = null
           where confirm_token_sha256 = ${sha256Hex(token)} and status = 'pending' and confirm_expires_at > ops.now()
          returning id::text as id, email_sha256`,
    ),
  )
  const row = got[0]
  return row ? { id: row.id, emailSha256: row.email_sha256 } : null
}

/** Unsubscribe: the row an unsubscribe token names is deleted. Answers what the audit keeps, or
 *  null for a token that names no row (already gone, or never minted). */
export async function deleteByUnsubscribeToken(token: string): Promise<{ id: string; emailSha256: string } | null> {
  if (!PRICES_TOKEN_SHAPE.test(token)) return null
  const { asStaff, raw, rows } = await sqlKit()
  const got = await asStaff(null, (tx) =>
    rows<{ id: string; email_sha256: string }>(
      tx,
      raw`delete from core.prices_subscriber where unsubscribe_token_sha256 = ${sha256Hex(token)}
          returning id::text as id, email_sha256`,
    ),
  )
  const row = got[0]
  return row ? { id: row.id, emailSha256: row.email_sha256 } : null
}

// ── the job ──────────────────────────────────────────────────────────────────────────────────

type Due = { id: string; email: string; locale: PricesLocale; unsubscribe_token_sha256: string }

export async function pricesDigest(): Promise<PricesDigestSummary> {
  const at = clock().iso()
  const runDate = at.slice(0, 10)
  const week = isoWeekOf(runDate)

  const { publishedSeries } = await import('@/lib/queries/index/public')
  const points = pointsThisWeek(await publishedSeries(), runDate)
  if (points.length === 0) {
    // Nothing published in the week: nothing is sent, and no row is stamped.
    return { kind: 'prices_digest', at, examined: 0, changed: 0, detail: { week, published: 0, sent: 0, skipped: 'nothing_published' } }
  }

  const vars: Record<PricesLocale, { weekOf: string; seriesLines: string; url: string }> = {
    en: { weekOf: dateOnly(mondayOf(runDate)), seriesLines: seriesLinesFor(points, 'en'), url: await pricesUrlFor('en') },
    tr: { weekOf: dateOnly(mondayOf(runDate)), seriesLines: seriesLinesFor(points, 'tr'), url: await pricesUrlFor('tr') },
  }

  const { asStaff, raw, rows } = await sqlKit()
  const { enqueueOutbox } = await import('@/lib/queries/auth/outbox')
  let examined = 0
  let sent = 0
  let failed = 0
  let reminted = 0
  let after = '00000000-0000-0000-0000-000000000000'
  for (;;) {
    const due = await asStaff(null, (tx) =>
      rows<Due>(
        tx,
        raw`select id::text as id, email, locale, unsubscribe_token_sha256 from core.prices_subscriber
             where status = 'confirmed' and last_sent_week is distinct from ${week} and id > ${after}::uuid
             order by id limit ${PAGE}`,
      ),
    )
    if (due.length === 0) break
    after = due[due.length - 1]!.id
    for (const s of due) {
      examined++
      try {
        const token = unsubscribeTokenFor(s.id)
        const hash = sha256Hex(token)
        if (hash !== s.unsubscribe_token_sha256) {
          // The secret changed since the row was written: the link the mail carries must work.
          await asStaff(null, (tx) => rows(tx, raw`update core.prices_subscriber set unsubscribe_token_sha256 = ${hash} where id = ${s.id}::uuid`))
          reminted++
        }
        const locale: PricesLocale = s.locale === 'tr' ? 'tr' : 'en'
        await enqueueOutbox({
          to: s.email,
          template: 'prices.weekly', // adapters/mock/templates.ts catalogue id
          locale,
          vars: { ...vars[locale], unsubscribeUrl: await unsubscribeUrlFor(locale, token) },
          idempotencyKey: weeklyMailKey(s.id, week),
        })
        await asStaff(null, (tx) => rows(tx, raw`update core.prices_subscriber set last_sent_week = ${week} where id = ${s.id}::uuid and status = 'confirmed'`))
        sent++
      } catch (e) {
        failed++
        log.error('jobs.prices_digest.send_failed', { subscriber: s.id, week, error: e })
      }
    }
    if (due.length < PAGE) break
  }

  // A mail that did not go is a failed run (the runner records it; a rerun sends only the rest:
  // the stamped rows are skipped and the outbox key is the same).
  if (failed > 0) throw new Error(`prices_digest: ${failed} of ${examined} weekly mails were not queued for ${week}`)
  return { kind: 'prices_digest', at, examined, changed: sent, detail: { week, published: points.length, sent, reminted } }
}
