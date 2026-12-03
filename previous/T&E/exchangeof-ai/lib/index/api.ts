/* The machine form of a published point (05 §5; PRD §2.11.2).

   "Machine surfaces get the full stored precision, unrounded, with the unit in a separate
   field." Numbers are strings exactly as `numeric` stored them; the unit is its own field;
   every body carries `methodology_version`. The serialisers are pure; `answerPointOn` is the
   one decision the per-date route makes, with its reads injected. */
import { dec } from '@/domain/decimal'
import { fact } from '@/content/facts'
import { decStr } from './assessment'
import type { AppSession } from '@/lib/auth/session'
import type { PublicPoint, Restatement } from '@/lib/queries/index/public'

export type ApiPoint = {
  series: string
  as_of: string
  revision_no: number
  value: string | null
  unit: string
  currency: string
  tier_composition_pct: Record<string, string>
  contributor_count: number
  n_tx: number
  n_pairs: number
  flagged: boolean
  flag_reason: string | null
  /** 04 §8.3: below threshold the point is an assessment and is labelled one. */
  label: 'index' | 'assessment'
  attribution: { pricing: string | null; mix: string | null; composition: string | null }
  methodology_version: string
  observed_at: string
  revised_at: string | null
  series_state: string
}

export function toApiPoint(p: PublicPoint): ApiPoint {
  const composition: Record<string, string> = {}
  for (const [basis, share] of Object.entries(p.basisComposition ?? {})) composition[basis] = decStr(dec(share).mul(100))
  return {
    series: p.code,
    as_of: p.asOf,
    revision_no: p.revisionNo,
    value: p.value,
    unit: p.unit,
    currency: p.currency,
    tier_composition_pct: composition,
    contributor_count: p.counterparties,
    n_tx: p.nTx,
    n_pairs: p.nPairs,
    flagged: p.flagged,
    flag_reason: p.flagReason,
    label: p.flagged ? 'assessment' : 'index',
    attribution: { pricing: p.attribution?.pricing ?? null, mix: p.attribution?.mix ?? null, composition: p.attribution?.composition ?? null },
    methodology_version: p.methodologyVersion,
    observed_at: p.publishedAt,
    revised_at: p.revisedAt,
    series_state: p.seriesState,
  }
}

export function toApiRestatement(r: Restatement) {
  return {
    series: r.code,
    as_of: r.asOf,
    old_value: r.oldValue,
    new_value: r.newValue,
    unit: r.unit,
    currency: r.currency,
    reason: r.reason,
    published_at: r.publishedAt,
    methodology_version: r.methodologyVersion,
  }
}

/** The 402-style refusal: which licence tiers include history, from the sourced facts. */
export function licenceRequiredBody(methodologyVersion: string | null) {
  const tier = (kind: string, key: Parameters<typeof fact>[0], per: string) => {
    const f = fact(key)
    return { kind, price: f.value, unit: f.unit, per, source: f.source, provenance: f.tag }
  }
  return {
    error: 'licence_required',
    rule: '05 §5 — history, tick data and redistribution are a licensed feed; the free tier is the current-day headline',
    methodology_version: methodologyVersion,
    tiers: [
      tier('terminal', 'licence.terminal_usd_per_seat_month', 'seat-month'),
      tier('feed', 'licence.feed_usd_per_year', 'year'),
      tier('redistribution', 'licence.redistribution_usd_per_year', 'year'),
      tier('settlement', 'licence.settlement_usd_per_year', 'year'),
    ],
    settlement_per_contract: { price: fact('licence.settlement_usd_per_contract').value, unit: fact('licence.settlement_usd_per_contract').unit },
    status: 'later',
  }
}

/* ── WHOSE LICENCE A REQUEST MAY USE ───────────────────────────────────────────────────────

   The history API is machine access to a licensed feed (05 §5; Q-F7: what stays paid after the
   founder opened the chart to every verified customer). A request uses the licence of the
   caller's own active organisation — and only when the person at the keyboard is that seat's own
   person, in a session that holds something:

     · an IMPERSONATED session is refused: `ops_admin` may act in a customer's seat (audited), but
       the eyes are te_staff's, and C10 gives te_staff no history — the chart refuses the same
       session `acting` (lib/charts/entitlement.ts). Before 25 Sep 2026 an impersonator of a
       licensee's seat could page through `/history` on the customer's licence;
     · a HELD session (SEC-011 two-step enrolment, SEC-015 a stale trading-prohibition
       declaration) is refused: under a hold every area refuses, and this door is no exception.

   Both answer exactly what an unlicensed caller gets — 402 with the tiers — and read nothing:
   the refusal reveals nothing about the organisation's licence. Pure, so the order is testable
   without a session. */
export function licenceSeatOf(s: Pick<AppSession, 'organizationId' | 'userId' | 'impersonatedBy' | 'hold'> | null): { tenantId: string; userId: string } | null {
  if (!s || !s.organizationId || s.impersonatedBy || s.hold) return null
  return { tenantId: s.organizationId, userId: s.userId }
}

/* ── GET /api/v1/index/{series}/{date} — THE LICENCE BEFORE THE READ (CHARTS-SPEC §0.1 F-2b) ──

   The route used to read the point first and then ask for the licence: 404 for a day that was
   not published, 402 for one that was — which told an unlicensed caller, day by day, which
   days the index published (and, once history is revoked at the database, would answer 404
   where 402 is owed). Now:

     · `latest`                  the current headline, free;
     · a malformed date          400, nothing read;
     · the headline's own as_of  the current headline, free — it is the one day the free tier
                                 publishes, so asking for it by date is asking for `latest`;
     · any other valid date      without a licence, 402 with the tiers, and the date is NEVER
                                 read; with one, the point is read and answered (404 when that
                                 day has no published point).

   A series with no headline answers 404 whatever the date: whether a series exists is public
   (/series lists them). The reads are injected so the order is testable without a database;
   the route passes the defaults. */

export type PointAnswer = { status: 200 | 400 | 402 | 404; body: unknown }

export type PointOnDeps = {
  currentHeadline(series: string): Promise<PublicPoint | null>
  pointOn(series: string, date: string): Promise<{ point: PublicPoint | null; isCurrent: boolean }>
  /** The caller's history licence: false for a signed-out caller or a seat with none. */
  licensed(): Promise<boolean>
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export async function answerPointOn(series: string, date: string, deps?: PointOnDeps): Promise<PointAnswer> {
  const d = deps ?? (await defaultPointOnDeps())
  if (date === 'latest') {
    const p = await d.currentHeadline(series)
    return p ? { status: 200, body: toApiPoint(p) } : { status: 404, body: { error: 'not_found', methodology_version: null } }
  }
  if (!ISO_DATE.test(date)) return { status: 400, body: { error: 'invalid_date', methodology_version: null } }
  const headline = await d.currentHeadline(series)
  if (!headline) return { status: 404, body: { error: 'not_found', methodology_version: null } }
  if (date === headline.asOf) return { status: 200, body: toApiPoint(headline) }
  if (!(await d.licensed())) return { status: 402, body: licenceRequiredBody(headline.methodologyVersion) }
  const { point } = await d.pointOn(series, date)
  return point ? { status: 200, body: toApiPoint(point) } : { status: 404, body: { error: 'not_found', methodology_version: headline.methodologyVersion } }
}

/** The reads the route uses. Imported on first call so this module stays importable (and its
 *  serialisers pure) wherever the session and the database are not.
 *
 *  The day is read in the caller's OWN tenant session (CHARTS-SPEC §2.4 M-1): after the licence
 *  check above, `index.v_licensed_history` (0707) checks it again and returns an earlier day only
 *  to a licensed organisation. The session is read once for both, and an impersonated or held
 *  session has no seat here (`licenceSeatOf`): it is the signed-out caller. */
async function defaultPointOnDeps(): Promise<PointOnDeps> {
  const [{ getSession }, q] = await Promise.all([import('@/lib/auth/session'), import('@/lib/queries/index/public')])
  let session: ReturnType<typeof getSession> | undefined
  const reader = async (): Promise<{ tenantId: string; userId: string } | null> => licenceSeatOf(await (session ??= getSession()))
  return {
    currentHeadline: q.currentHeadline,
    pointOn: async (series, date) => q.pointOn(await reader(), series, date),
    licensed: async () => {
      const r = await reader()
      return r ? q.hasHistoryLicence(r.tenantId, r.userId) : false
    },
  }
}
