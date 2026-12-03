/* The `alerts` job (05 §2.8; Invariant 21; ADR-17). For every customer tenant:

     1. assemble a `TenantSnapshot` from the rows the other jobs wrote — the latest and the
        previous forecast per leaf commitment, 7-day run rates, provider-account freshness
        and spend share, served-provider / tokenizer drift, list-price moves over the
        tenant's own spend, open Desk engagements — plus the tenant's alert history;
     2. `domain/alerts.evaluate()` decides (dedupe key, cooldown bucket, suppression);
     3. each decision becomes one `register.alert` row (the dedupe UNIQUE index makes a
        re-run a no-op) and, unless suppressed, one `register.alert_delivery` row per
        recipient per channel:
          email          → Mailer (ops.outbox_message), to the tenant's owner/admin/finops
                           seats, plus the finance seats when the decision CCs finance;
          slack          → Mailer.sendSlack (the same outbox, channel 'slack');
          in_app         → delivered in place (the alerts page reads the row);
          internal_page  → InternalPager (ops.internal_alert) for ingest_stale;
     4. `audit_event(action = alert.fire | alert.suppress)` per decision.

   Runs by the business clock; idempotent. Reads that cross tenants (the tenant list, the
   member roster — `auth.*` is not granted to `app_tenant`) run as `app_staff`; everything
   tenant-scoped runs inside that tenant's own session. Registration with the runner is
   P5-I's (`lib/jobs/registry.ts`); this file exports `runAlerts` for it. */
import { adapters } from '@/adapters'
import { dedupeKey, evaluate, type AlertDecision, type AlertHistory, type CommitmentSnapshot, type PriceChangeEvent, type ProviderAccountSnapshot, type SubstitutionSignalInput, type TenantSnapshot } from '@/domain/alerts'
import { Decimal, ZERO, dec } from '@/domain/decimal'
import type { AlertType, ForecastQuality } from '@/domain/enums'
import { Z90 } from '@/domain/strand'
import { clock } from '@/lib/clock'
import { withSession, withStaff, type Tx } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { one, raw, rows, toIso, toIsoDate } from '@/lib/queries/register/sql'
import { installMailBundles } from '@/lib/report/mail'
import { SUPPRESSION_CODE, mailVars, planDeliveries, severityOf, type CommitmentLabel, type Member } from '@/lib/report/alert-plan'

export { ALERT_EMAIL_ROLES, CC_ROLE_SEATS, SUPPRESSION_CODE, mailVars, planDeliveries, severityOf, type DeliveryPlan, type Member } from '@/lib/report/alert-plan'

const OPEN_DEAL_STAGES_EXCLUDED = ['realised', 'closed_lost'] as const

export type AlertsJobSummary = { tenants: number; decisions: number; inserted: number; suppressed: number; deliveries: number; errors: number }

// ── the snapshot ────────────────────────────────────────────────────────────────────────

type Loaded = { snapshot: TenantSnapshot; history: AlertHistory; commitments: Map<string, CommitmentLabel>; accounts: Map<string, { provider: string; lastSuccessAt: string | null }>; priceEvents: Map<string, { model: string; oldRate: string | null; newRate: string | null; effectiveFrom: string }>; substitutions: Map<string, { model: string; servedProvider: string }> }

function asQuality(q: string | null): ForecastQuality {
  return q === 'high' || q === 'medium' || q === 'low' || q === 'insufficient_history' ? q : 'insufficient_history'
}

export async function loadTenantSnapshotIn(tx: Tx, tenantId: string, today: string, nowIso: string): Promise<Loaded> {
  const cs = await rows<{
    id: string; label: string; amount: string; currency: string; amount_usd_ref: string | null; ends_on: string; exchangeable: boolean; final_exchange_used: boolean
    provider_account_id: string | null; starts_on: string
    p_strand: string | null; stranded_p50: string | null; lock_date: string | null; quality: string | null; observed_run_rate: string | null
    sd: string | null; horizon: string | null; l: string | null; prev_p_strand: string | null; remaining: string | null
  }>(
    tx,
    raw`select c.id::text, c.label, c.amount::text as amount, c.currency, c.amount_usd_ref::text as amount_usd_ref, c.ends_on::text as ends_on,
               c.exchangeable, c.final_exchange_used, c.provider_account_id::text as provider_account_id, c.starts_on::text as starts_on,
               f.p_strand::text as p_strand, f.stranded_p50::text as stranded_p50, f.lock_date::text as lock_date, f.quality::text as quality,
               f.observed_run_rate::text as observed_run_rate, f.params->>'sd' as sd, f.horizon_days::text as horizon, f.params->>'L' as l,
               f.params->>'remaining' as remaining,
               (select p.p_strand::text from register.stranding_forecast p where p.commitment_id = c.id and p.as_of < f.as_of order by p.as_of desc limit 1) as prev_p_strand
          from register.commitment c
          left join lateral (select * from register.stranding_forecast x where x.commitment_id = c.id order by x.as_of desc, x.computed_at desc limit 1) f on true
         where not exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id)
         order by c.ends_on, c.id`,
  )
  const runRates = await rows<{ provider_account_id: string; rate: string | null }>(
    tx,
    raw`select provider_account_id::text as provider_account_id, (sum(cost_usd_ref) / 7)::text as rate
          from register.usage_line_current where occurred_on > ${today}::date - 7 and occurred_on <= ${today}::date and provider_account_id is not null
         group by 1`,
  )
  const rr = new Map(runRates.map((r) => [r.provider_account_id, r.rate]))

  const commitments = new Map<string, CommitmentLabel>()
  const snaps: CommitmentSnapshot[] = cs.map((c) => {
    const usdPerUnit = c.currency === 'USD' ? new Decimal(1) : c.amount_usd_ref && dec(c.amount).gt(0) ? dec(c.amount_usd_ref).div(dec(c.amount)) : null
    const toUsd = (v: string | null) => (v === null || usdPerUnit === null ? null : dec(v).times(usdPerUnit))
    commitments.set(c.id, { id: c.id, label: c.label, currency: c.currency, usdPerUnit, endsOn: c.ends_on, expectedUsd: toUsd(c.stranded_p50)?.toString() ?? null, remainingUsd: toUsd(c.remaining)?.toString() ?? null, lockDate: c.lock_date })
    const daysToExpiry = Math.round((Date.parse(`${c.ends_on}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
    let sigma: Decimal | null = null
    if (c.sd && c.horizon && c.l && dec(c.horizon).gt(0) && dec(c.l).gt(0)) sigma = dec(c.sd).div(dec(c.horizon).times(dec(c.l)).sqrt())
    const mu = toUsd(c.observed_run_rate)
    const sigmaUsd = sigma && usdPerUnit ? sigma.times(usdPerUnit) : null
    return {
      commitmentId: c.id,
      amountUsd: (toUsd(c.amount) ?? ZERO).toString(),
      pStrand: c.p_strand === null ? null : dec(c.p_strand),
      previousPStrand: c.prev_p_strand === null ? null : dec(c.prev_p_strand),
      expectedStrandedUsd: toUsd(c.stranded_p50),
      daysToExpiry,
      endsOn: c.ends_on,
      lockDate: c.lock_date,
      forecastQuality: asQuality(c.quality),
      exchangeable: c.exchangeable,
      finalExchangeUsed: c.final_exchange_used,
      runRateUsd7d: c.provider_account_id && rr.get(c.provider_account_id) ? dec(rr.get(c.provider_account_id) as string) : null,
      forecastBandLowUsd: mu && sigmaUsd ? mu.minus(sigmaUsd.times(Z90)) : null,
      forecastBandHighUsd: mu && sigmaUsd ? mu.plus(sigmaUsd.times(Z90)) : null,
      forecastSigmaUsd: sigmaUsd,
    }
  })

  const deals = await rows<{ commitment_id: string }>(
    tx,
    raw`select distinct commitment_id::text as commitment_id from desk.deal
         where commitment_id is not null and stage::text not in (${OPEN_DEAL_STAGES_EXCLUDED[0]}, ${OPEN_DEAL_STAGES_EXCLUDED[1]})`,
  )

  const acc = await rows<{ id: string; provider: string; last_success_at: string | null; created_at: string; share: string | null }>(
    tx,
    raw`with spend as (select provider_account_id, sum(cost_usd_ref) as cost from register.usage_line_current
                        where occurred_on > ${today}::date - 30 and occurred_on <= ${today}::date group by 1),
             total as (select sum(cost) as t from spend)
        select pa.id::text, pa.provider::text as provider, pa.last_success_at, pa.created_at,
               (coalesce(s.cost, 0) / nullif((select t from total), 0))::text as share
          from register.provider_account pa left join spend s on s.provider_account_id = pa.id
         where pa.revoked_at is null and pa.ingest_enabled`,
  )
  const accounts = new Map<string, { provider: string; lastSuccessAt: string | null }>()
  const nowMs = Date.parse(nowIso)
  const accountSnaps: ProviderAccountSnapshot[] = acc.map((a) => {
    const last = toIso(a.last_success_at)
    accounts.set(a.id, { provider: a.provider, lastSuccessAt: last })
    const since = last ?? toIso(a.created_at) ?? nowIso
    return { providerAccountId: a.id, shareOfSpendPct: a.share ? dec(a.share) : ZERO, hoursSinceLastSuccessfulRun: Math.floor((nowMs - Date.parse(since)) / 3_600_000) }
  })

  const subs = await rows<{ model: string; provider: string; drift: string | null; served: string | null }>(
    tx,
    raw`select model, provider::text as provider, (avg(tokenizer_delta_pct) / 100)::text as drift,
               max(served_provider) filter (where served_provider is not null and served_provider <> provider::text) as served
          from register.usage_line_current
         where occurred_on > ${today}::date - 7 and occurred_on <= ${today}::date and model is not null
         group by 1, 2`,
  )
  const substitutions = new Map<string, { model: string; servedProvider: string }>()
  const subSnaps: SubstitutionSignalInput[] = subs.map((s) => {
    substitutions.set(`${s.provider}/${s.model}`, { model: s.model, servedProvider: s.served ?? s.provider })
    return { model: s.model, provider: s.provider, tokenizerDeltaPct: s.drift === null ? null : dec(s.drift), servedProviderDiverges: s.served !== null }
  })

  const moves = await rows<{ id: string; provider: string; model: string; effective_from: string; new_rate: string; old_rate: string | null; share: string | null; monthly: string | null }>(
    tx,
    raw`with spend as (select provider::text as provider, model, sum(cost_usd_ref) as cost from register.usage_line_current
                        where occurred_on > ${today}::date - 30 and occurred_on <= ${today}::date group by 1, 2),
             total as (select sum(cost) as t from spend)
        select p.id::text, p.provider::text as provider, p.model, p.effective_from, p.rate::text as new_rate,
               (select q.rate::text from register.price_point q where q.tenant_id is null and q.provider = p.provider and q.model = p.model
                   and q.class = p.class and q.rate_basis = p.rate_basis and q.effective_to = p.effective_from limit 1) as old_rate,
               (s.cost / nullif((select t from total), 0))::text as share, s.cost::text as monthly
          from register.price_point p
          join spend s on s.provider = p.provider::text and s.model = p.model
         where p.tenant_id is null and p.class = 'input_uncached' and p.rate_basis = 'list'
           and p.effective_from > (${today}::date - 30) and p.effective_from <= (${today}::date + 60)`,
  )
  const priceEvents = new Map<string, { model: string; oldRate: string | null; newRate: string | null; effectiveFrom: string }>()
  const eventSnaps: PriceChangeEvent[] = []
  for (const m of moves) {
    if (!m.old_rate || dec(m.old_rate).isZero()) continue
    const change = dec(m.new_rate).div(dec(m.old_rate)).minus(1)
    priceEvents.set(m.id, { model: m.model, oldRate: m.old_rate, newRate: m.new_rate, effectiveFrom: toIsoDate(m.effective_from) ?? today })
    eventSnaps.push({
      priceEventId: m.id,
      commitmentId: null,
      shareOfTrailing30dSpendPct: m.share ? dec(m.share) : ZERO,
      changePct: change,
      // [EST] the tenant's 30-day spend on the model times the move — the list-rate share only
      blastRadiusUsdPerMonth: m.monthly ? dec(m.monthly).times(change) : ZERO,
      observedAt: nowIso,
    })
  }

  const hist = await rows<{ commitment_id: string | null; alert_type: string; bucket: string; fired_at: string }>(
    tx,
    raw`select commitment_id::text as commitment_id, alert_type::text as alert_type, bucket, fired_at from register.alert`,
  )

  const digest = await one<{ committed: string | null; wall: string }>(
    tx,
    raw`select sum(case when currency = 'USD' then amount else amount_usd_ref end)::text as committed,
               count(*) filter (where ends_on <= ${today}::date + 90 and ends_on >= ${today}::date)::text as wall
          from register.commitment c where not exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id)`,
  )

  return {
    snapshot: {
      tenantId,
      openDealCommitmentIds: new Set(deals.map((d) => d.commitment_id)),
      commitments: snaps,
      providerAccounts: accountSnaps,
      substitutionSignals: subSnaps,
      priceChangeEvents: eventSnaps,
      committedTotalUsd: digest?.committed ? dec(digest.committed) : ZERO,
      expiryWallCount90d: Number.parseInt(digest?.wall ?? '0', 10),
      weekSpend: null,
      blendedRateUsdPerMDtok: null,
      blendedRateWowDeltaPct: null,
      panelDecile: null,
      cacheHitRatePct: null,
      reasoningRatioPct: null,
      largestCacheMover: null,
      ingestCompletenessPct: null,
      recommendedAction: null,
    },
    history: { firedAlerts: hist.map((h) => ({ tenantId, commitmentId: h.commitment_id, alertType: h.alert_type as AlertType, bucket: h.bucket, firedAt: toIso(h.fired_at) ?? nowIso })) },
    commitments,
    accounts,
    priceEvents,
    substitutions,
  }
}

// ── writing ─────────────────────────────────────────────────────────────────────────────

export type TenantRow = { id: string; slug: string }

export async function customerTenants(): Promise<TenantRow[]> {
  return withStaff({ userId: null, role: null }, (tx) => rows<TenantRow>(tx, raw`select id::text, slug from core.tenant where org_type = 'customer' and admin_suspended_at is null order by slug`))
}

export async function membersOf(tenantId: string): Promise<Member[]> {
  return withStaff({ userId: null, role: null }, (tx) =>
    rows<{ user_id: string; email: string; locale: string | null; role: string }>(
      tx,
      raw`select u.id::text as user_id, auth.email_for_mail(u.id) as email, u.locale, m.role from auth.member m join auth."user" u on u.id = m.user_id
           where m.organization_id = ${tenantId}::uuid order by m.role, email`,
    ),
  ).then((r) => r.map((x) => ({ userId: x.user_id, email: x.email, locale: x.locale === 'tr' ? 'tr' : 'en', role: x.role })))
}

/** Record one decision (and its deliveries). Returns whether a new row was written. */
export async function recordDecision(
  tenant: TenantRow,
  d: AlertDecision,
  ctx: { members: Member[]; rules: Map<string, string>; loaded: Pick<Loaded, 'commitments' | 'accounts' | 'priceEvents' | 'substitutions'>; exhibit?: string },
): Promise<{ inserted: boolean; deliveries: number }> {
  const a = await adapters()
  await installMailBundles()
  const detail = d.detail as Record<string, unknown>
  const payload = { ...detail, priority: d.priority, dedupe_key: d.dedupeKey, channels: d.channels, cc_roles: d.ccRoles, ...(ctx.exhibit ? { seed_exhibit: ctx.exhibit } : {}) }
  const providerAccountId = typeof detail.providerAccountId === 'string' ? detail.providerAccountId : null

  const alertId = await withSession({ tenantId: tenant.id, userId: null, orgType: 'customer', role: null }, async (tx) => {
    const r = await one<{ id: string }>(
      tx,
      raw`insert into register.alert (tenant_id, commitment_id, provider_account_id, alert_type, bucket, severity, payload, fired_at, suppressed_reason)
          values (${tenant.id}::uuid, ${d.commitmentId}::uuid, ${providerAccountId}::uuid, ${d.alertType}::register.alert_type, ${d.bucket},
                  ${severityOf(d, ctx.rules.get(d.alertType))}, ${JSON.stringify(payload)}::jsonb, ${d.firedAt}::timestamptz,
                  ${d.suppressed ? SUPPRESSION_CODE[d.suppressed.reason] : null})
          on conflict do nothing
          returning id::text`,
    )
    return r?.id ?? null
  })
  if (!alertId) return { inserted: false, deliveries: 0 }

  await writeAudit({ tenantId: tenant.id, actorUserId: null, actorRole: 'job:alerts', action: d.suppressed ? 'alert.suppress' : 'alert.fire', resource: `alert:${alertId}`, meta: { alert_type: d.alertType, bucket: d.bucket, suppressed: d.suppressed?.reason ?? null } })

  const plan = planDeliveries(d, ctx.members, tenant.slug)
  const c = d.commitmentId ? ctx.loaded.commitments.get(d.commitmentId) : undefined
  const account = providerAccountId ? ctx.loaded.accounts.get(providerAccountId) : undefined
  const ev = d.alertType === 'price_change_detected' ? ctx.loaded.priceEvents.get(d.bucket) : undefined
  const sub = d.alertType === 'substitution_signal' ? ctx.loaded.substitutions.get(`${String(detail.provider)}/${String(detail.model)}`) : undefined
  const vars = mailVars(d, c, { provider: account?.provider, lastSuccessAt: account?.lastSuccessAt, model: ev?.model ?? sub?.model, servedProvider: sub?.servedProvider, oldRate: ev?.oldRate, newRate: ev?.newRate, effectiveFrom: ev?.effectiveFrom })
  const template = `alert.${d.alertType}`

  let n = 0
  for (const p of plan) {
    let outboxId: string | null = null
    let status = 'queued'
    let deliveredAt: string | null = null
    try {
      if (p.channel === 'email') outboxId = (await a.mailer.send({ to: p.recipient, template, locale: p.locale, vars, idempotencyKey: `alert:${alertId}:email:${p.recipient}` })).outboxId
      else if (p.channel === 'slack') outboxId = (await a.mailer.sendSlack({ to: p.recipient, template, locale: p.locale, vars, idempotencyKey: `alert:${alertId}:slack` })).outboxId
      else if (p.channel === 'internal_page') {
        await a.pager.page({ severity: 'sev3', code: d.alertType, summary: `tenant=${tenant.slug} provider=${account?.provider ?? ''} last_success_at=${account?.lastSuccessAt ?? 'none'}`, ref: `alert:${alertId}` })
        status = 'delivered'
        deliveredAt = clock().iso()
      } else {
        status = 'delivered'
        deliveredAt = clock().iso()
      }
    } catch (e) {
      status = 'failed'
      log.error('alerts.delivery_failed', { alertId, channel: p.channel, code: (e as { code?: string }).code ?? 'unknown' })
    }
    await withSession({ tenantId: tenant.id, userId: null, orgType: 'customer', role: null }, (tx) =>
      tx.execute(raw`insert into register.alert_delivery (alert_id, channel, recipient, queued_at, delivered_at, status, outbox_message_id)
                     values (${alertId}::uuid, ${p.channel}::register.alert_channel, ${p.recipient}, ${d.firedAt}::timestamptz, ${deliveredAt}::timestamptz, ${status}, ${outboxId}::uuid)`),
    )
    n++
  }
  return { inserted: true, deliveries: n }
}

export async function alertRules(): Promise<Map<string, string>> {
  const r = await withStaff({ userId: null, role: null }, (tx) => rows<{ alert_type: string; severity_default: string }>(tx, raw`select alert_type::text as alert_type, severity_default from register.alert_rule`))
  return new Map(r.map((x) => [x.alert_type, x.severity_default]))
}

/** The job. `only` narrows to some tenant slugs (the seed and the tests use it). */
export async function runAlerts(opts: { only?: readonly string[] } = {}): Promise<AlertsJobSummary> {
  await adapters() // installs the business clock
  const nowIso = clock().iso()
  const today = clock().today()
  const summary: AlertsJobSummary = { tenants: 0, decisions: 0, inserted: 0, suppressed: 0, deliveries: 0, errors: 0 }
  const rules = await alertRules()
  const tenants = (await customerTenants()).filter((t) => !opts.only || opts.only.includes(t.slug))
  for (const tenant of tenants) {
    summary.tenants++
    try {
      const loaded = await withSession({ tenantId: tenant.id, userId: null, orgType: 'customer', role: null }, (tx) => loadTenantSnapshotIn(tx, tenant.id, today, nowIso))
      const decisions = evaluate(loaded.snapshot, { iso: () => nowIso, today: () => today }, loaded.history)
      if (decisions.length === 0) continue
      const members = await membersOf(tenant.id)
      for (const d of decisions) {
        summary.decisions++
        const r = await recordDecision(tenant, d, { members, rules, loaded })
        if (r.inserted) summary.inserted++
        if (d.suppressed) summary.suppressed++
        summary.deliveries += r.deliveries
      }
    } catch (e) {
      summary.errors++
      log.error('alerts.tenant_failed', { tenant: tenant.slug, code: (e as { code?: string }).code ?? 'unknown', message: e instanceof Error ? e.message.slice(0, 160) : '' })
    }
  }
  return summary
}

export { dedupeKey }
