/* View-model for `/provider/briefing` (P5G-provider.md build item 5) — the anonymised
   stranding curve for this provider's instrument, by expiry month (19 §4 rung 1; 05 §6).

   Computed on the fly, never persisted: P5-F's `register.panel_aggregate` answers a
   different question (the committed-USD distribution by decile) under its own
   `UNIQUE (provider, instrument, as_of)`, so a differently-shaped write here would collide.
   The brief names the fork ("panel_aggregate … OR compute on the fly with the same k-anon
   rule"); the rule is `domain/index.kAnon`, applied in `./briefing-curve.ts`.

   The read. Every commitment and forecast belongs to a CUSTOMER tenant, so a provider
   session sees none of it under RLS; `asProviderStaff` runs the join staff-side, scoped to
   the session's own resolved provider kind AND instrument (`register.commitment.
   instrument` — a commitment with no recorded instrument is not counted: a MACC is not a
   PTU reservation). The per-tenant amounts never leave this module — only the k-anonymised
   aggregate does.

   Currency (P5-G#2): each forecast carries its own currency; the dated `register.fx_rate`
   on or before the forecast's `as_of` is read beside it and the conversion is
   `domain/fx.usdRef` (./briefing-curve.ts).

   WHAT LEAVES THIS MODULE (SECURITY-R1 SEC-022, 25 Sep 2026). The briefing printed the
   largest customer's share of the total beside the month sums, and share × total named that
   customer's likely-unused value — the one number a provider must not have before a renewal.
   The share is no longer returned: a curve that cleared the rule has, by that rule, no
   organisation above the share cap, and that sentence is all the page and the PDF say. Each
   month is rounded to ten thousand US dollars (`publishedMonthUsd`) so a customer joining or
   leaving a month cannot be read off the difference. The weekly stored `panel_aggregate` row
   the finding also asks for (so a difference needs a week of change) is not built here. */
import { cache } from 'react'

import type { FxRateRow } from '@/domain/fx'
import { assembleCurve, publishedMonthUsd, type CurveMonth, type ForecastInput } from './briefing-curve'
import { asProviderStaff, primaryProviderKind, raw, rows } from './sql'
import type { AppSession } from '@/lib/auth/session'

export type StrandingMonthPoint = CurveMonth

export type BriefingResult =
  | {
      ok: true
      providerKind: string
      instrument: string
      asOf: string
      tenantCount: number
      /** Each month's value rounded to ten thousand US dollars (SEC-022). */
      byMonth: StrandingMonthPoint[]
      withheldMonths: number
      excludedNoFx: number
      fxRateDate: string | null
    }
  | { ok: false; providerKind: string | null; instrument: string | null; reasons: string[]; excludedNoFx: number }

/** The instrument this provider's curve is for — its named consent authority's instrument
 *  when there is exactly one, else the first instrument its `instrument_rule` register
 *  carries. */
async function briefingInstrument(session: AppSession, providerKind: string): Promise<string | null> {
  return asProviderStaff(session, async (tx) => {
    const named = await rows<{ instrument: string | null }>(
      tx,
      raw`select distinct instrument::text from market.consent_authority
           where provider = ${providerKind}::register.provider_kind and provider_tenant_id = ${session.organizationId}::uuid and instrument is not null`,
    )
    if (named.length === 1 && named[0]!.instrument) return named[0]!.instrument
    const rule = (await rows<{ instrument: string }>(
      tx,
      raw`select distinct instrument::text from market.instrument_rule where provider = ${providerKind}::register.provider_kind order by 1 limit 1`,
    ))[0]
    return rule?.instrument ?? null
  })
}

/** The staff-side read, exported for tests/db/provider.test.ts. Per-tenant rows — never
 *  hand this to a page; `briefing()` is the only caller that may. */
export async function briefingInputs(
  session: AppSession,
  providerKind: string,
  instrument: string,
): Promise<{ inputs: ForecastInput[]; asOf: string }> {
  return asProviderStaff(session, async (tx) => {
    const clockRow = (await rows<{ now: string; today: string }>(
      tx,
      raw`select to_char(ops.now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as now, to_char(ops.now() at time zone 'UTC', 'YYYY-MM-DD') as today`,
    ))[0]!
    const found = await rows<{
      tenant_id: string; ends_on: string; stranded_p50: string; currency: string
      fx_id: string | null; fx_base: string | null; fx_quote: string | null; fx_rate: string | null; fx_rate_date: string | null
    }>(
      tx,
      raw`
        select c.tenant_id, to_char(c.ends_on, 'YYYY-MM-DD') as ends_on, f.stranded_p50::text as stranded_p50, f.currency::text as currency,
               fx.id as fx_id, fx.base as fx_base, fx.quote as fx_quote, fx.rate::text as fx_rate, to_char(fx.rate_date, 'YYYY-MM-DD') as fx_rate_date
          from register.commitment c
          join core.tenant t on t.id = c.tenant_id and t.org_type = 'customer'
          join lateral (
            select sf.stranded_p50, sf.currency, sf.as_of from register.stranding_forecast sf
             where sf.commitment_id = c.id order by sf.as_of desc, sf.computed_at desc, sf.id limit 1
          ) f on true
          left join lateral (
            select r.id, r.base, r.quote, r.rate, r.rate_date from register.fx_rate r
             where f.currency <> 'USD'
               and ((r.base = 'USD' and r.quote = f.currency) or (r.base = f.currency and r.quote = 'USD'))
               and r.rate_date <= f.as_of
             order by r.rate_date desc limit 1
          ) fx on true
         where c.provider = ${providerKind}::register.provider_kind
           and c.instrument = ${instrument}::market.instrument_kind
           and c.ends_on > ${clockRow.today}::date
           and c.parent_commitment_id is null and not c.promotional
           and f.stranded_p50 > 0
      `,
    )
    const inputs: ForecastInput[] = found.map((r) => {
      const fx: FxRateRow | null =
        r.fx_id && r.fx_base && r.fx_quote && r.fx_rate
          ? { id: r.fx_id, base: r.fx_base, quote: r.fx_quote, rate: r.fx_rate, rateDate: r.fx_rate_date ?? '' }
          : null
      return { tenantId: r.tenant_id, endsOn: r.ends_on, strandedP50: r.stranded_p50, currency: r.currency, fx }
    })
    return { inputs, asOf: clockRow.now }
  })
}

/* ONE READ PER REQUEST (Round 4 · Part 2, debt #67). The provider's rail draws "Briefing" only
   once the briefing has cleared (lib/nav/predicates.ts `provider.briefingCleared`, resolved by
   components/app/shell-data.ts on every provider page), and the briefing page asks the same
   question to draw its curve. `cache` keys on the session object, which `getSession()` hands both
   of them, so a request computes the curve once. Outside a server render it is a plain call. */
export const briefing = cache(readBriefing)

/** Whether this provider's briefing clears the anonymity rule today — what its menu entry waits
 *  for (debt #67). The same answer as the page's `briefing(session).ok`, never a separate rule:
 *  a menu that showed the entry for a page that then says "not enough contributing tenants" is
 *  the defect this closes. */
export async function briefingCleared(session: AppSession): Promise<boolean> {
  return (await briefing(session)).ok
}

async function readBriefing(session: AppSession): Promise<BriefingResult> {
  /* A RESOLUTION FAILURE IS NOT A K-ANONYMITY REFUSAL (21 Sep 2026).

     Both of these returned `fewer_than_min_contributors`, which is the suppression reason
     for "too few contributing tenants to show a curve without identifying one of them"
     (domain/index/index.ts:167). But neither of these IS that: `primaryProviderKind` returns
     null when the tenant has NO provider kind AND when it has more than one (sql.ts:71 —
     ambiguity is folded in with absence), and `briefingInstrument` returns null when there
     is no instrument to brief on. A provider registered as the consent authority for two
     kinds was told the market was too thin to show it anything, which is a statement about
     the market and was actually a statement about our own lookup. */
  const providerKind = await primaryProviderKind(session)
  if (!providerKind) return { ok: false, providerKind: null, instrument: null, reasons: ['provider_kind_unresolved'], excludedNoFx: 0 }
  const instrument = await briefingInstrument(session, providerKind)
  if (!instrument) return { ok: false, providerKind, instrument: null, reasons: ['instrument_unresolved'], excludedNoFx: 0 }

  const { inputs, asOf } = await briefingInputs(session, providerKind, instrument)
  const curve = assembleCurve(inputs)
  if (!curve.ok) return { ok: false, providerKind, instrument, reasons: curve.reasons, excludedNoFx: curve.excludedNoFx }

  return {
    ok: true,
    providerKind,
    instrument,
    asOf,
    tenantCount: curve.tenantCount,
    // SEC-022: rounded to ten thousand; the largest share is not handed on at all.
    byMonth: curve.months.map((m) => ({ ...m, strandedP50Usd: publishedMonthUsd(m.strandedP50Usd) })),
    withheldMonths: curve.withheldMonths,
    excludedNoFx: curve.excludedNoFx,
    fxRateDate: curve.fxRateDate,
  }
}
