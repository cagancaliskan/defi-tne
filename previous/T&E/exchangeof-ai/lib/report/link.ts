/* Opening a signed report link — the database half of lib/report/token.ts, shared by the
   `/r/[id]` page and the three `/api/r/[id]/*` routes so all four surfaces apply the same
   gate in the same order.

   Who reads what, and why it is not a tenant session from the start: a link arrives with no
   session, and `withSession` needs the tenant to set the RLS boundary — the tenant is the
   thing being looked up. So exactly one read, of five columns (id, tenant, token hash,
   expiry, revocation), runs as `app_staff` (SELECT-only on register, `staff_r` policy),
   the same bootstrap exception P2 documents for the session lookup. Everything after the
   token matches — the access row, the results — runs inside the report's own tenant
   session (`app_tenant`, RLS). */
import { adapters } from '@/adapters'
import { RATE_LIMIT_BUCKETS } from '@/adapters/shared/rate-limit'
import { clientIp as trustedClientIp, type HeaderReader } from '@/lib/auth/client-ip'
import { clock } from '@/lib/clock'
import { loadClockOverride } from '@/lib/db/client'
import { withSession, withStaff } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { one, raw, toIso } from '@/lib/queries/register/sql'
import { toViewModel, type ReportViewModel } from './model'
import { linkAllowance } from './link-gate'
import { bucketAllows, takeBucketTokenSql } from './rate-bucket'
import { REPORT_RATE_BUCKET, accessHash, verifyLink, type LinkRow, type LinkVerdict } from './token'

export type Surface = 'html' | 'pdf' | 'csv' | 'json'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type Opened = { verdict: LinkVerdict; vm: ReportViewModel | null }

export async function openReport(input: { id: string; token: string | null; ip: string | null; ua: string | null; surface: Surface }): Promise<Opened> {
  if (!UUID.test(input.id)) return { verdict: 'not_found', vm: null }
  // `pnpm clock advance` moves ops.clock_override; refresh the snapshot at this entry point.
  await loadClockOverride().catch(() => null)

  const gate = await linkAllowance(
    input,
    { takeRequester: takeLinkToken, takeFailure: takeLinkToken },
    () =>
      withStaff({ userId: null, role: null }, async (tx) => {
        const r = await one<{ id: string; tenant_id: string; url_token_sha256: string | null; expires_at: string; revoked_at: string | null }>(
          tx,
          raw`select id::text, tenant_id::text, url_token_sha256, expires_at, revoked_at from register.report_run where id = ${input.id}::uuid`,
        )
        return r ? ({ id: r.id, tenantId: r.tenant_id, urlTokenSha256: r.url_token_sha256, expiresAt: toIso(r.expires_at) ?? '', revokedAt: toIso(r.revoked_at) } satisfies LinkRow) : null
      }),
    input.token,
  )
  const link = gate.row

  const nowIso = clock().iso()
  const verdict = verifyLink({ row: link, token: input.token, nowIso, allowed: gate.allowed })

  if (link) {
    const tokenMatched = gate.tokenMatched
    const ctx = { tenantId: link.tenantId, userId: null, orgType: 'customer' as const, role: null }
    try {
      await withSession(ctx, (tx) =>
        tx.execute(raw`insert into register.report_access (report_run_id, at, ip_hash, ua_hash, token_matched)
                       values (${link.id}::uuid, ${nowIso}::timestamptz, ${accessHash(input.ip)}, ${accessHash(input.ua)}, ${tokenMatched})`),
      )
    } catch (e) {
      // The access log failing must not open or close the report; it is logged with a code.
      log.error('report.access_log_failed', { reportId: link.id, code: (e as { code?: string }).code ?? null })
    }
  }

  if (verdict !== 'ok' || !link) return { verdict, vm: null }

  const row = await withSession({ tenantId: link.tenantId, userId: null, orgType: 'customer', role: null }, (tx) =>
    one<{ id: string; kind: string; report_lang: string; generated_at: string; expires_at: string; revoked_at: string | null; input_hash: string | null; recon_delta_pct: string | null; results: unknown }>(
      tx,
      raw`select id::text, kind::text as kind, report_lang, generated_at, expires_at, revoked_at, input_hash, recon_delta_pct::text as recon_delta_pct, results
            from register.report_run where id = ${link.id}::uuid`,
    ),
  )
  if (!row) return { verdict: 'not_found', vm: null }

  await writeAudit({ tenantId: link.tenantId, actorUserId: null, actorRole: 'report_link', action: 'report.access', resource: `report_run:${link.id}`, meta: { surface: input.surface, outcome: 'ok' } })

  return {
    verdict,
    vm: toViewModel({
      id: row.id,
      kind: row.kind,
      reportLang: row.report_lang,
      generatedAt: toIso(row.generated_at) ?? '',
      expiresAt: toIso(row.expires_at) ?? '',
      revokedAt: toIso(row.revoked_at),
      inputHash: row.input_hash,
      reconDeltaPct: row.recon_delta_pct,
      results: row.results,
    }),
  }
}

/** One token from a `report_link` bucket through the RateLimiter adapter — `key` is the
 *  report id (the per-link failure bucket) or `<id>:ip:<coarse ip>` (the per-requester one,
 *  lib/report/link-gate.ts). If the adapter itself throws (P4a's limiter currently fails on a
 *  timestamp the driver returns as text in the Next runtime — reported), the same token bucket
 *  is applied in SQL on the same table, so the link stays rate-limited rather than failing open
 *  or failing every request. */
async function takeLinkToken(key: string): Promise<{ allowed: boolean }> {
  try {
    const a = await adapters()
    return await a.rateLimiter.take(REPORT_RATE_BUCKET, key)
  } catch (e) {
    log.warn('report.rate_limiter_adapter_failed', { message: e instanceof Error ? e.message.slice(0, 120) : 'unknown' })
    // Wall clock, not the business clock: see lib/report/rate-bucket.ts (review P5-J#1).
    const spec = RATE_LIMIT_BUCKETS[REPORT_RATE_BUCKET]
    const r = await withStaff({ userId: null, role: null }, (tx) => one<{ tokens: number }>(tx, takeBucketTokenSql(`${REPORT_RATE_BUCKET}:${key}`, spec)))
    return { allowed: bucketAllows(r?.tokens) }
  }
}

/** The requester's address for the access log and the per-requester bucket: the one trusted
 *  reading (lib/auth/client-ip.ts — X-Forwarded-For from the right past TRUSTED_PROXIES, the
 *  platform header on Vercel), never the leftmost hop a client can write itself (SEC-013). */
export function clientIp(headers: HeaderReader): string | null {
  return trustedClientIp(headers)
}
