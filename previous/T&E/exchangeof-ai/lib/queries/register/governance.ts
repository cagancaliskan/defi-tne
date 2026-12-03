/* Reads for the Register's governance pages: overview, lease, attribution rules, alerts,
   audit, billing, payout. All tenant-scoped through `withSession` except the two platform
   records a tenant is entitled to see a slice of — its own four-eyes requests (those whose
   subject is one of its own payout accounts) — which are read as staff and joined to them. */
import { verifyChain, type AuditRow } from '@/domain/audit'
import { Decimal, ZERO, dec } from '@/domain/decimal'
import { calendarDateMath } from '@/domain/strand'
import type { Permission } from '@/lib/auth/roles'
import type { TenantContext } from '@/lib/auth/session'
import { asRegisterStaff, asRegisterTenant, one, raw, rows, toIso, toIsoDate, type Num } from './sql'

// ── overview (05 §2.1 Persona C; product.md §1.3 Overview) ─────────────────────────────

export type Overview = {
  expectedStrandedUsd: Num
  p10Usd: Num
  p90Usd: Num
  earliestLockDate: string | null
  forecastsCounted: number
  forecastsRefused: number
  qoqPriorUsd: Num
  coverageRatio: Num
  nearest: { id: string; label: string; endsOn: string; daysRemaining: number } | null
  wall90Usd: Num
  sources: number
  staleSources: number
  openAlerts: number
  commitments: number
  unverified: number
  forecastComputedAt: string | null
  latestReport: { id: string; generatedAt: string } | null
}

export async function overviewView(ctx: TenantContext): Promise<Overview> {
  return asRegisterTenant(ctx, async (tx) => {
    const head = await one<Record<string, unknown>>(
      tx,
      raw`with latest as (
            select distinct on (f.commitment_id) f.*
              from register.stranding_forecast f
              join register.commitment c on c.id = f.commitment_id
             where not exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id)
               and c.ends_on > ops.today()
             order by f.commitment_id, f.as_of desc, f.computed_at desc
          )
          select sum(stranded_p50) filter (where currency = 'USD' and quality <> 'insufficient_history')::text as p50,
                 sum(stranded_p10) filter (where currency = 'USD' and quality <> 'insufficient_history')::text as p10,
                 sum(stranded_p90) filter (where currency = 'USD' and quality <> 'insufficient_history')::text as p90,
                 min(lock_date) filter (where quality <> 'insufficient_history')::text as lock,
                 count(*) filter (where quality <> 'insufficient_history')::int as counted,
                 count(*) filter (where quality = 'insufficient_history')::int as refused,
                 max(computed_at) as computed_at
            from latest`,
    )
    // QoQ: the same sum from forecasts at least ninety days older than today's.
    const prior = await one<{ p50: string | null }>(
      tx,
      raw`with prior as (
            select distinct on (f.commitment_id) f.*
              from register.stranding_forecast f
             where f.as_of <= ops.today() - 90 and f.quality <> 'insufficient_history' and f.currency = 'USD'
             order by f.commitment_id, f.as_of desc
          ) select sum(stranded_p50)::text as p50 from prior`,
    )
    const coverage = await rows<{ amount: string; starts_on: string; ends_on: string; consumed: string | null; usd_factor: string | null }>(
      tx,
      raw`with latest as (
            select distinct on (f.commitment_id) f.commitment_id, (f.params->>'consumed_to_date') as consumed
              from register.stranding_forecast f order by f.commitment_id, f.as_of desc, f.computed_at desc
          )
          select c.amount::text as amount, c.starts_on::text as starts_on, c.ends_on::text as ends_on, l.consumed,
                 (c.amount_usd_ref / nullif(c.amount, 0))::text as usd_factor
            from register.commitment c
            left join latest l on l.commitment_id = c.id
           where not exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id)
             and c.starts_on <= ops.today() and c.ends_on > ops.today()`,
    )
    const asOf = await one<{ d: string }>(tx, raw`select ops.today()::text as d`)
    let committedToDate = ZERO
    let consumed = ZERO
    for (const c of coverage) {
      const f = c.usd_factor ? dec(c.usd_factor) : null
      if (!f || !c.consumed || !asOf) continue
      const elapsed = calendarDateMath.diffDays(c.starts_on, asOf.d)
      const length = calendarDateMath.diffDays(c.starts_on, c.ends_on)
      if (length <= 0) continue
      committedToDate = committedToDate.plus(dec(c.amount).times(f).times(elapsed).dividedBy(length))
      consumed = consumed.plus(Decimal.min(dec(c.consumed), dec(c.amount)).times(f))
    }
    const nearest = await one<{ id: string; label: string; ends_on: string; days: string }>(
      tx,
      raw`select c.id::text, c.label, c.ends_on::text as ends_on, (c.ends_on - ops.today())::text as days
            from register.commitment c
           where c.ends_on > ops.today()
             and not exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id)
           order by c.ends_on limit 1`,
    )
    const counts = await one<Record<string, unknown>>(
      tx,
      raw`select (select sum(amount_usd_ref) from register.commitment c
                   where c.ends_on > ops.today() and c.ends_on <= ops.today() + 90
                     and not exists (select 1 from register.commitment ch where ch.parent_commitment_id = c.id))::text as wall,
                 (select count(*) from register.provider_account where revoked_at is null)::int as sources,
                 (select count(*) from register.provider_account where revoked_at is null and ingest_enabled
                   and (last_success_at is null or last_success_at < ops.now() - interval '48 hours'))::int as stale,
                 (select count(*) from register.alert where acknowledged_at is null and suppressed_reason is null)::int as alerts,
                 (select count(*) from register.commitment)::int as commitments,
                 (select count(*) from register.commitment where data_quality = 'unverified')::int as unverified`,
    )
    const report = await one<{ id: string; generated_at: string }>(
      tx,
      raw`select id::text, generated_at from register.report_run where revoked_at is null and expires_at > ops.now() order by generated_at desc limit 1`,
    )
    return {
      expectedStrandedUsd: (head?.p50 as string | null) ?? null,
      p10Usd: (head?.p10 as string | null) ?? null,
      p90Usd: (head?.p90 as string | null) ?? null,
      earliestLockDate: toIsoDate((head?.lock as string | null) ?? null),
      forecastsCounted: Number.parseInt(String(head?.counted ?? '0'), 10),
      forecastsRefused: Number.parseInt(String(head?.refused ?? '0'), 10),
      qoqPriorUsd: prior?.p50 ?? null,
      coverageRatio: committedToDate.greaterThan(0) ? consumed.dividedBy(committedToDate).toDecimalPlaces(4).toString() : null,
      nearest: nearest ? { id: nearest.id, label: nearest.label, endsOn: nearest.ends_on, daysRemaining: Number.parseInt(nearest.days, 10) } : null,
      wall90Usd: (counts?.wall as string | null) ?? null,
      sources: Number.parseInt(String(counts?.sources ?? '0'), 10),
      staleSources: Number.parseInt(String(counts?.stale ?? '0'), 10),
      openAlerts: Number.parseInt(String(counts?.alerts ?? '0'), 10),
      commitments: Number.parseInt(String(counts?.commitments ?? '0'), 10),
      unverified: Number.parseInt(String(counts?.unverified ?? '0'), 10),
      forecastComputedAt: toIso((head?.computed_at as string | null) ?? null),
      latestReport: report ? { id: report.id, generatedAt: toIso(report.generated_at) ?? '' } : null,
    }
  })
}

// ── lease (05 §2.7) ───────────────────────────────────────────────────────────────────

export type ScheduleRow = { commitmentId: string; label: string; startsOn: string; endsOn: string; amount: Num; currency: string; verdict: string; framework: string; reviewedAt: string | null; notYetCommenced: boolean }

/** Invariant 18: the 59(b)(iv) export reads `lease_assessment_reviewed` and nothing else. */
export async function reviewedScheduleRows(ctx: TenantContext): Promise<ScheduleRow[]> {
  return asRegisterTenant(ctx, async (tx) => {
    const r = await rows<Record<string, unknown>>(
      tx,
      raw`select distinct on (l.commitment_id)
                 c.id::text as commitment_id, c.label, c.starts_on::text as starts_on, c.ends_on::text as ends_on,
                 c.amount::text as amount, c.currency, l.verdict::text as verdict, l.framework::text as framework,
                 l.reviewed_at, (c.starts_on > ops.today()) as not_yet_commenced
            from register.lease_assessment_reviewed l
            join register.commitment c on c.id = l.commitment_id
           order by l.commitment_id, l.created_at desc`,
    )
    return r.map((x) => ({
      commitmentId: String(x.commitment_id),
      label: String(x.label),
      startsOn: String(x.starts_on),
      endsOn: String(x.ends_on),
      amount: (x.amount as string | null) ?? null,
      currency: String(x.currency),
      verdict: String(x.verdict),
      framework: String(x.framework),
      reviewedAt: toIso((x.reviewed_at as string | null) ?? null),
      notYetCommenced: Boolean(x.not_yet_commenced),
    }))
  })
}

// ── attribution rules (05 §2.1 Persona A) ────────────────────────────────────────────

export type WorkloadRow = { id: string; key: string; displayName: string; team: string | null }
export type RuleRow = { id: string; seq: number; match: Record<string, string>; workloadKey: string | null; team: string | null; active: boolean }
export type UnmappedRow = { projectRef: string; costUsd: Num }

export async function attributionRules(ctx: TenantContext): Promise<{ workloads: WorkloadRow[]; rules: RuleRow[]; unmapped: UnmappedRow[] }> {
  return asRegisterTenant(ctx, async (tx) => {
    const workloads = await rows<{ id: string; key: string; display_name: string; team: string | null }>(tx, raw`select id::text, key, display_name, team from register.workload order by key`)
    const rules = await rows<{ id: string; seq: number; match: Record<string, string>; workload_key: string | null; team: string | null; active: boolean }>(
      tx,
      raw`select r.id::text, r.seq, r.match, w.key as workload_key, r.team, r.active
            from register.attribution_rule r left join register.workload w on w.id = r.workload_id order by r.seq`,
    )
    const unmapped = await rows<{ project_ref: string; cost: string | null }>(
      tx,
      raw`select coalesce(project_ref, '(none)') as project_ref, sum(cost_usd_ref)::text as cost
            from register.usage_line_current
           where workload_ref is null and occurred_on >= ops.today() - 90
           group by 1 order by sum(cost_usd_ref) desc nulls last limit 20`,
    )
    return {
      workloads: workloads.map((w) => ({ id: w.id, key: w.key, displayName: w.display_name, team: w.team })),
      rules: rules.map((r) => ({ id: r.id, seq: Number.parseInt(String(r.seq), 10), match: r.match ?? {}, workloadKey: r.workload_key, team: r.team, active: r.active })),
      unmapped: unmapped.map((u) => ({ projectRef: u.project_ref, costUsd: u.cost })),
    }
  })
}

// ── alerts (05 §2.8; Invariant 21) ───────────────────────────────────────────────────

export type AlertRow = { id: string; alertType: string; commitmentId: string | null; commitmentLabel: string | null; bucket: string; severity: string; firedAt: string; suppressedReason: string | null; acknowledgedAt: string | null }
export type AlertRuleRow = { alertType: string; cooldownHours: number; severity: string; buckets: string[]; ccRoles: string[]; pagesInternal: boolean }
export type DigestRow = { weekStart: string; scheduledFor: string; sentAt: string | null }

/** How many EARLIER alerts (seen, or noticed and not sent) `alertsView` reads — the newest.
 *  The open ones are never windowed: see `alertsView`. */
export const EARLIER_ALERTS = 200

/* EVERY OPEN ALERT, AND THE NEWEST EARLIER ONES (24 Sep 2026). This used to be the newest 200
   rows of any state. Rolling buckets and suppressed rows pile up, so an old alert nobody had
   acknowledged fell out of that window: it vanished from the inbox's "Needs you" and from the
   bell (lib/queries/inbox.ts), a group's "Got it" came up short of it, and the page could say
   "You're all caught up." while it was still open — the bug lib/queries/index/read.ts
   `openIndexAlertCount` fixed for index alerts. So the open set (neither acknowledged nor
   suppressed, the same predicate as the overview's count above and alert-groups.ts `isOpen`)
   is read whole, and only the earlier ones take the window. The open set stays small by
   construction: one row per (commitment, type, bucket), and the first "Got it" empties a
   group. One list, newest first, as every caller already reads it. */
export async function alertsView(ctx: TenantContext): Promise<{ alerts: AlertRow[]; rules: AlertRuleRow[]; digests: DigestRow[] }> {
  return asRegisterTenant(ctx, async (tx) => {
    const alerts = await rows<Record<string, unknown>>(
      tx,
      raw`select a.id::text, a.alert_type::text as alert_type, a.commitment_id::text as commitment_id, c.label, a.bucket, a.severity,
                 a.fired_at, a.suppressed_reason, a.acknowledged_at
            from register.alert a left join register.commitment c on c.id = a.commitment_id
           where (a.acknowledged_at is null and a.suppressed_reason is null)
              or a.id in (select e.id from register.alert e
                           where e.acknowledged_at is not null or e.suppressed_reason is not null
                           order by e.fired_at desc limit ${EARLIER_ALERTS})
           order by a.fired_at desc`,
    )
    const rules = await rows<Record<string, unknown>>(tx, raw`select alert_type::text as alert_type, cooldown_hours, severity_default, buckets, cc_roles, pages_internal from register.alert_rule order by alert_type`)
    const digests = await rows<Record<string, unknown>>(tx, raw`select week_start::text as week_start, scheduled_for, sent_at from register.weekly_digest order by week_start desc limit 12`)
    return {
      alerts: alerts.map((x) => ({
        id: String(x.id),
        alertType: String(x.alert_type),
        commitmentId: (x.commitment_id as string | null) ?? null,
        commitmentLabel: (x.label as string | null) ?? null,
        bucket: String(x.bucket),
        severity: String(x.severity),
        firedAt: toIso(x.fired_at as string) ?? '',
        suppressedReason: (x.suppressed_reason as string | null) ?? null,
        acknowledgedAt: toIso((x.acknowledged_at as string | null) ?? null),
      })),
      rules: rules.map((x) => ({
        alertType: String(x.alert_type),
        cooldownHours: Number.parseInt(String(x.cooldown_hours), 10),
        severity: String(x.severity_default),
        buckets: (x.buckets as string[] | null) ?? [],
        ccRoles: (x.cc_roles as string[] | null) ?? [],
        pagesInternal: Boolean(x.pages_internal),
      })),
      digests: digests.map((x) => ({ weekStart: String(x.week_start), scheduledFor: toIso(x.scheduled_for as string) ?? '', sentAt: toIso((x.sent_at as string | null) ?? null) })),
    }
  })
}

// ── audit (05 §2.9: customer-visible, hash-chained) ──────────────────────────────────

/* A COLLEAGUE'S SIGN-IN ADDRESS IS FOR THE SEATS THAT ACT ON IT (LP-5, ADR-0012; least-privilege
   §2.7). Every seat that reads the register used to read every colleague's IP here, viewer
   included. It is now read only for the holders of `settings.security.write` — owner and admin,
   the seats that end sessions and change the security settings — and only by the one caller
   that prints it, the CSV export. The caller asks `can(session, AUDIT_IP_VERB)`, so a held or
   impersonated session is refused it like any other write. For everyone else `host(e.ip)` is
   not selected and the row has no `ip` key at all: absent, never an empty column.

   The chain verifier below still reads the address, because the hash covers it; it hands back
   a verdict and nothing else. */
export const AUDIT_IP_VERB = 'settings.security.write' satisfies Permission

export type AuditEventRow = { id: string; actorName: string | null; actorRole: string | null; action: string; resource: string | null; ip?: string | null; at: string; hash: string; prevHash: string }

export async function auditEvents(ctx: TenantContext, limit = 100, seen: { ip: boolean } = { ip: false }): Promise<AuditEventRow[]> {
  return asRegisterTenant(ctx, async (tx) => {
    const r = await rows<Record<string, unknown>>(
      tx,
      raw`select e.id::text, register.member_name(e.actor_user_id) as actor_name, e.actor_role, e.action,
                 case when e.resource_type is null then null else e.resource_type || coalesce(':' || e.resource_id, '') end as resource,
                 ${seen.ip ? raw`host(e.ip) as ip,` : raw``} e.at, e.hash, e.prev_hash
            from ops.audit_event e
           where e.tenant_id = core.current_tenant()
           order by e.id desc limit ${limit}`,
    )
    return r.map((x) => ({
      id: String(x.id),
      actorName: (x.actor_name as string | null) ?? null,
      actorRole: (x.actor_role as string | null) ?? null,
      action: String(x.action),
      resource: (x.resource as string | null) ?? null,
      ...(seen.ip ? { ip: (x.ip as string | null) ?? null } : {}),
      at: toIso(x.at as string) ?? '',
      hash: String(x.hash),
      prevHash: String(x.prev_hash),
    }))
  })
}

export type ChainVerdict = { ok: boolean; rows: number; brokenAtId: string | null; headHash: string | null }

/** Recompute the tenant's whole chain with `domain/audit.verifyChain` (ADR-05): the same
 *  canonical bytes the writer hashed (`lib/queries/auth/audit.ts`), from the stored columns. */
export async function verifyTenantChain(ctx: TenantContext): Promise<ChainVerdict> {
  return asRegisterTenant(ctx, async (tx) => {
    const r = await rows<Record<string, unknown>>(
      tx,
      raw`select id::text, tenant_id::text, actor_user_id::text, actor_role, action, resource_type, resource_id, host(ip) as ip,
                 at, detail, prev_hash, hash
            from ops.audit_event e where e.tenant_id = core.current_tenant() order by e.id`,
    )
    const chain: AuditRow[] = r.map((x) => ({
      id: String(x.id),
      tenant_id: (x.tenant_id as string | null) ?? null,
      actor_user_id: (x.actor_user_id as string | null) ?? null,
      actor_role: (x.actor_role as string | null) ?? null,
      action: String(x.action),
      resource_type: (x.resource_type as string | null) ?? null,
      resource_id: (x.resource_id as string | null) ?? null,
      ip: (x.ip as string | null) ?? null,
      at: toIso(x.at as string) ?? '',
      detail: (x.detail as Record<string, string | number | boolean | null>) ?? {},
      prev_hash: String(x.prev_hash),
      hash: String(x.hash),
    }))
    const v = verifyChain(chain)
    return { ok: v.ok, rows: chain.length, brokenAtId: v.ok || v.brokenAt === undefined ? null : (chain[v.brokenAt]?.id as string), headHash: chain.at(-1)?.hash ?? null }
  })
}

// ── billing (06-v2 §1) ────────────────────────────────────────────────────────────────

export type SubscriptionRow = { tier: string; platformFee: Num; feeCurrency: string; bps: number; connectorsCap: number | null; refresh: string | null; designPartner: boolean; startsOn: string; endsOn: string | null }

export async function subscriptionOf(ctx: TenantContext): Promise<SubscriptionRow | null> {
  return asRegisterTenant(ctx, async (tx) => {
    const x = await one<Record<string, unknown>>(
      tx,
      raw`select tier::text as tier, platform_fee::text as platform_fee, fee_currency, bps, connectors_cap, refresh, design_partner,
                 starts_on::text as starts_on, ends_on::text as ends_on
            from core.subscription where tenant_id = core.current_tenant() order by starts_on desc limit 1`,
    )
    if (!x) return null
    return {
      tier: String(x.tier),
      platformFee: (x.platform_fee as string | null) ?? null,
      feeCurrency: String(x.fee_currency),
      bps: Number.parseInt(String(x.bps ?? '0'), 10),
      connectorsCap: x.connectors_cap === null ? null : Number.parseInt(String(x.connectors_cap), 10),
      refresh: (x.refresh as string | null) ?? null,
      designPartner: Boolean(x.design_partner),
      startsOn: String(x.starts_on),
      endsOn: (x.ends_on as string | null) ?? null,
    }
  })
}

// ── payout four-eyes requests (08 §6) ────────────────────────────────────────────────

/* ONE SUBJECT FORMAT (Wave 0, 24 Sep 2026). Requests used to be keyed
   `tenant:<tenantId>:payout:<ref>` here and `payout_account:<uuid>` on /compliance/payouts, so
   the two never met. Now a request names the account it replaces, and this organisation's
   slice of the platform table is the requests whose account is one of ITS accounts — a join,
   not a string prefix. The reference shown is the one the request asks for (`payload`). */

export type FourEyesRow = {
  id: string
  /** The reference the request asks to move payouts to. */
  toRef: string | null
  requestedAt: string
  approvedAt: string | null
  executedAt: string | null
  /** Compliance closed it without approving it (0912, W5-S): it will never apply. The reason is
   *  compliance's record and is not read here. */
  returnedAt: string | null
  /** A newer request for the same account replaced it, or the account has moved on since it
   *  was made; compliance cannot apply it. */
  superseded: boolean
  note: string | null
}

/** The subject a payout-destination change is recorded under: the account it replaces. */
export function payoutSubject(accountId: string): string {
  return `payout_account:${accountId}`
}

export async function payoutRequests(ctx: TenantContext): Promise<FourEyesRow[]> {
  return asRegisterStaff(async (tx) => {
    const r = await rows<Record<string, unknown>>(
      tx,
      raw`select f.id::text, f.payload ->> 'processor_ref' as to_ref, f.requested_at, f.approved_at, f.executed_at, f.returned_at, f.note,
                 (f.executed_at is null and (
                    coalesce(f.payload ->> 'from_ref', '') <> a.processor_external_account_ref
                    or exists (select 1 from ops.four_eyes_action g
                                where g.kind = 'payout_destination_change' and g.subject_ref = f.subject_ref
                                  and g.id <> f.id and (g.payload -> 'supersedes') @> jsonb_build_array(f.id::text))
                 )) as superseded
            from ops.four_eyes_action f
            join compliance.trusted_payout_account a
              on f.subject_ref = 'payout_account:' || a.id::text and a.tenant_id = ${ctx.tenantId}::uuid
           where f.kind = 'payout_destination_change'
           order by f.requested_at desc, f.id`,
    )
    return r.map((x) => ({
      id: String(x.id),
      toRef: (x.to_ref as string | null) ?? null,
      requestedAt: toIso(x.requested_at as string) ?? '',
      approvedAt: toIso((x.approved_at as string | null) ?? null),
      executedAt: toIso((x.executed_at as string | null) ?? null),
      returnedAt: toIso((x.returned_at as string | null) ?? null),
      superseded: x.superseded === true,
      note: (x.note as string | null) ?? null,
    }))
  })
}
