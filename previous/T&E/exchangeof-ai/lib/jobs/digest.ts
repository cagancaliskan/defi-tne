/* The `digest` job (05 §2.8 "Weekly digest (Monday 08:00 tenant-local)"; ADR-17).

   For every customer tenant whose most recent Monday 08:00 in its own time zone has passed,
   one `register.weekly_digest` row for the week that Monday closes (UNIQUE tenant+week, so a
   re-run is a no-op), built by `domain/alerts.digest()` from the same snapshot the alerts
   job reads plus the week's own usage aggregates — the eight contents: committed total ·
   90-day expiry wall · the week's spend against the forecast band · the top three
   commitments by expected stranded value with their lock dates · blended $/M dTok with its
   week-on-week change and panel decile · cache efficiency and reasoning ratio with the
   largest mover · ingest completeness · one recommended action. Then the Mailer sends
   `digest.weekly` to the register seats in each person's own language, and `sent_at` is set.

   Every amount in the body is a decimal string; the digest page and the email format them.
   A tenant time zone the calendar module does not carry falls back to UTC and says so in the
   body (`tzFallback`). Registration with the runner is P5-I's; this file exports `runDigest`.

   WHO GETS IT (B1-S N-8; w3-register.md §4.7, §5.7; BUILD-SPEC-W3-7 V28). "Email me weekly" is
   each person's own switch (0207 `register.digest_preference`, `setDigestPreferenceAction`). A
   row decides, both ways; no row keeps the role default (`DIGEST_ROLES`): the recipients are
   the members for whom `coalesce(subscribed, role ∈ DIGEST_ROLES)` holds (`digestRecipients`).
   The rows are read once per organisation through `register.digest_preferences_of(tenant)` —
   the definer that answers only the organisation's own engine run, which is how this job
   reads (a session with no person). */
import { adapters } from '@/adapters'
import { digest } from '@/domain/alerts'
import { addCalendarDays, type Timezone } from '@/domain/clock'
import { Decimal, ZERO, dec } from '@/domain/decimal'
import { clock } from '@/lib/clock'
import { withSession, type Tx } from '@/lib/db/withSession'
import { dateOnly, money, count } from '@/lib/fmt/fmt-v0'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { one, raw, rows } from '@/lib/queries/register/sql'
import { installMailBundles } from '@/lib/report/mail'
import { customerTenants, loadTenantSnapshotIn, membersOf, type Member } from './alerts'

import { DIGEST_ROLES, DIGEST_SCHEMA, lastDigestSlot, timezoneOf, type DigestBody, type RecommendedAction } from '@/lib/report/digest-plan'

export { DIGEST_ROLES, DIGEST_SCHEMA, lastDigestSlot, timezoneOf, type DigestBody, type RecommendedAction } from '@/lib/report/digest-plan'

const s = (d: Decimal | null) => (d === null ? null : d.toDecimalPlaces(6).toString())

/** One person's own answer to "Email me weekly", by user id (0207). */
export type DigestPreferences = ReadonlyMap<string, boolean>

/** Pure: who gets the weekly summary — a person's own switch where they set one, else their
 *  role's default (`DIGEST_ROLES`). A member who turned it off is never mailed; one who turned it
 *  on is mailed whatever their role. */
export function digestRecipients(members: readonly Member[], preferences: DigestPreferences): Member[] {
  return members.filter((m) => preferences.get(m.userId) ?? (DIGEST_ROLES as readonly string[]).includes(m.role))
}

/** The organisation's switches, read as its own engine run (`register.digest_preferences_of`). */
async function digestPreferencesIn(tx: Tx): Promise<DigestPreferences> {
  const found = await rows<{ user_id: string; subscribed: boolean }>(
    tx,
    raw`select user_id::text as user_id, subscribed from register.digest_preferences_of(core.current_tenant())`,
  )
  return new Map(found.map((r) => [r.user_id, r.subscribed === true]))
}

async function weekAggregatesIn(tx: Tx, weekStart: string, weekEnd: string) {
  const agg = (from: string, to: string) =>
    one<{ cost: string | null; dtok: string | null; cache_read: string | null; input_all: string | null; visible: string | null; reasoning: string | null; completeness: string | null }>(
      tx,
      raw`select sum(cost_usd_ref)::text as cost, sum(dtok)::text as dtok,
                 sum(quantity) filter (where class = 'input_cache_read')::text as cache_read,
                 sum(quantity) filter (where class in ('input_uncached', 'input_cache_read', 'input_cache_write_5m', 'input_cache_write_1h'))::text as input_all,
                 sum(quantity) filter (where class = 'output_visible')::text as visible,
                 sum(quantity) filter (where class = 'output_reasoning')::text as reasoning,
                 round(100.0 * count(*) filter (where dtok is not null) / nullif(count(*), 0), 2)::text as completeness
            from register.usage_line_current where occurred_on between ${from}::date and ${to}::date`,
    )
  const cur = await agg(weekStart, weekEnd)
  const prev = await agg(addCalendarDays(weekStart, -7), addCalendarDays(weekEnd, -7))
  const movers = await rows<{ model: string; cur: string | null; prev: string | null }>(
    tx,
    raw`select model,
               (sum(quantity) filter (where class = 'input_cache_read' and occurred_on between ${weekStart}::date and ${weekEnd}::date)
                / nullif(sum(quantity) filter (where class::text like 'input%' and occurred_on between ${weekStart}::date and ${weekEnd}::date), 0))::text as cur,
               (sum(quantity) filter (where class = 'input_cache_read' and occurred_on between ${addCalendarDays(weekStart, -7)}::date and ${addCalendarDays(weekEnd, -7)}::date)
                / nullif(sum(quantity) filter (where class::text like 'input%' and occurred_on between ${addCalendarDays(weekStart, -7)}::date and ${addCalendarDays(weekEnd, -7)}::date), 0))::text as prev
          from register.usage_line_current where model is not null and occurred_on between ${addCalendarDays(weekStart, -7)}::date and ${weekEnd}::date
         group by model`,
  )
  const rate = (x: typeof cur) => (x?.cost && x.dtok && dec(x.dtok).gt(0) ? dec(x.cost).div(dec(x.dtok).div(1_000_000)) : null)
  const r0 = rate(cur)
  const r1 = rate(prev)
  let mover: string | null = null
  let best = ZERO
  for (const m of movers) {
    if (m.cur === null || m.prev === null) continue
    const delta = dec(m.cur).minus(dec(m.prev)).abs()
    if (delta.gt(best)) {
      best = delta
      mover = m.model
    }
  }
  return {
    spend: cur?.cost ? dec(cur.cost) : null,
    blended: r0,
    wow: r0 && r1 && !r1.isZero() ? r0.div(r1).minus(1).times(100) : null,
    cacheHit: cur?.cache_read && cur.input_all && dec(cur.input_all).gt(0) ? dec(cur.cache_read).div(dec(cur.input_all)).times(100) : null,
    reasoning: cur?.reasoning && cur.visible && dec(cur.visible).gt(0) ? dec(cur.reasoning).div(dec(cur.visible)).times(100) : null,
    mover,
    completeness: cur?.completeness ?? null,
  }
}

export async function buildDigestIn(tx: Tx, tenantId: string, slot: { weekStart: string; weekEnd: string; scheduledFor: string }, tz: { tz: Timezone; fallback: boolean }, nowIso: string): Promise<DigestBody> {
  const loaded = await loadTenantSnapshotIn(tx, tenantId, slot.weekEnd, nowIso)
  const w = await weekAggregatesIn(tx, slot.weekStart, slot.weekEnd)
  const base = digest(loaded.snapshot, { iso: () => nowIso, today: () => slot.weekEnd }, tz.tz)

  let low = ZERO
  let high = ZERO
  let banded = false
  for (const c of loaded.snapshot.commitments) {
    if (c.forecastBandLowUsd && c.forecastBandHighUsd) {
      low = low.plus(Decimal.max(ZERO, c.forecastBandLowUsd).times(7))
      high = high.plus(c.forecastBandHighUsd.times(7))
      banded = true
    }
  }
  const lockSoon = loaded.snapshot.commitments.find((c) => c.lockDate && c.lockDate >= slot.weekEnd && c.lockDate <= addCalendarDays(slot.weekEnd, 14))
  const opened = base.topCommitmentsByExpectedStranded[0]
  const stale = loaded.snapshot.providerAccounts.find((a) => a.hoursSinceLastSuccessfulRun >= 48)
  const recommendedAction: RecommendedAction = lockSoon
    ? { code: 'lock_imminent', subject: loaded.commitments.get(lockSoon.commitmentId)?.label ?? null }
    : opened && opened.expectedStrandedUsd.gt(0)
      ? { code: 'review_stranding', subject: loaded.commitments.get(opened.commitmentId)?.label ?? null }
      : stale
        ? { code: 'fix_ingest', subject: loaded.accounts.get(stale.providerAccountId)?.provider ?? null }
        : { code: 'none', subject: null }

  return {
    schema: DIGEST_SCHEMA,
    observedAt: nowIso,
    weekStart: slot.weekStart,
    weekEnd: slot.weekEnd,
    tz: tz.tz,
    tzFallback: tz.fallback,
    committedTotalUsd: base.committedTotalUsd.toDecimalPlaces(6).toString(),
    expiryWallCount90d: base.expiryWallCount90d,
    weekSpend: w.spend && banded ? { spendUsd: w.spend.toDecimalPlaces(6).toString(), bandLowUsd: low.toDecimalPlaces(6).toString(), bandHighUsd: high.toDecimalPlaces(6).toString() } : null,
    topCommitments: base.topCommitmentsByExpectedStranded.map((t) => ({ commitmentId: t.commitmentId, label: loaded.commitments.get(t.commitmentId)?.label ?? t.commitmentId, expectedStrandedUsd: t.expectedStrandedUsd.toDecimalPlaces(6).toString(), lockDate: t.lockDate })),
    blendedRateUsdPerMDtok: s(w.blended),
    blendedRateWowDeltaPct: s(w.wow),
    panelDecile: base.panelDecile,
    cacheHitRatePct: s(w.cacheHit),
    reasoningRatioPct: s(w.reasoning),
    largestCacheMover: w.mover,
    ingestCompletenessPct: w.completeness,
    recommendedAction,
  }
}

/** Pure: the email variables for `digest.weekly`. */
export function digestMailVars(body: DigestBody, locale: 'en' | 'tr', headline: (b: DigestBody) => string): Record<string, string> {
  void locale
  return { periodStart: dateOnly(body.weekStart), periodEnd: dateOnly(body.weekEnd), headline: headline(body), decile: body.panelDecile === null ? '—' : count(body.panelDecile) }
}

function headlineLine(b: DigestBody): string {
  const top = b.topCommitments[0]
  const parts = [`${money(b.committedTotalUsd, 'USD', 0)} · ${count(b.expiryWallCount90d)} ≤ 90d`]
  if (top) parts.push(`${top.label}: ${money(top.expectedStrandedUsd, 'USD', 0)}${top.lockDate ? ` · ${dateOnly(top.lockDate)}` : ''}`)
  return parts.join('\n')
}

export type DigestJobSummary = { tenants: number; written: number; sent: number; notDue: number; errors: number }

export async function runDigest(opts: { only?: readonly string[]; at?: string } = {}): Promise<DigestJobSummary> {
  await adapters()
  await installMailBundles()
  const nowIso = opts.at ?? clock().iso()
  const out: DigestJobSummary = { tenants: 0, written: 0, sent: 0, notDue: 0, errors: 0 }
  const tenants = (await customerTenants()).filter((t) => !opts.only || opts.only.includes(t.slug))
  const a = await adapters()
  for (const tenant of tenants) {
    out.tenants++
    try {
      const ctx = { tenantId: tenant.id, userId: null, orgType: 'customer' as const, role: null }
      const tzRow = await withSession(ctx, (tx) => one<{ tz: string | null }>(tx, raw`select primary_timezone as tz from core.tenant where id = core.current_tenant()`))
      const tz = timezoneOf(tzRow?.tz ?? null)
      const slot = lastDigestSlot(tz.tz, nowIso)
      if (Date.parse(slot.scheduledFor) > Date.parse(nowIso)) {
        out.notDue++
        continue
      }
      const existing = await withSession(ctx, (tx) => one<{ id: string; sent_at: string | null }>(tx, raw`select id::text, sent_at::text as sent_at from register.weekly_digest where week_start = ${slot.weekStart}::date`))
      if (existing?.sent_at) continue
      const body = await withSession(ctx, (tx) => buildDigestIn(tx, tenant.id, slot, tz, nowIso))
      const id = await withSession(ctx, async (tx) => {
        const r = await one<{ id: string }>(
          tx,
          raw`insert into register.weekly_digest (tenant_id, week_start, scheduled_for, body)
              values (${tenant.id}::uuid, ${slot.weekStart}::date, ${slot.scheduledFor}::timestamptz, ${JSON.stringify(body)}::jsonb)
              on conflict (tenant_id, week_start) do update set body = register.weekly_digest.body
              returning id::text`,
        )
        return r?.id ?? null
      })
      if (!existing) out.written++
      const preferences = await withSession(ctx, (tx) => digestPreferencesIn(tx))
      const members: Member[] = digestRecipients(await membersOf(tenant.id), preferences)
      for (const m of members) {
        await a.mailer.send({ to: m.email, template: 'digest.weekly', locale: m.locale, vars: digestMailVars(body, m.locale, headlineLine), idempotencyKey: `digest:${tenant.id}:${slot.weekStart}:${m.email}` })
      }
      await withSession(ctx, (tx) => tx.execute(raw`update register.weekly_digest set sent_at = ${nowIso}::timestamptz where id = ${id}::uuid and sent_at is null`))
      await writeAudit({ tenantId: tenant.id, actorUserId: null, actorRole: 'job:digest', action: 'digest.send', resource: `weekly_digest:${id}`, meta: { week_start: slot.weekStart, recipients: members.length } })
      out.sent++
    } catch (e) {
      out.errors++
      log.error('digest.tenant_failed', { tenant: tenant.slug, code: (e as { code?: string }).code ?? 'unknown', message: e instanceof Error ? e.message.slice(0, 160) : '' })
    }
  }
  return out
}
