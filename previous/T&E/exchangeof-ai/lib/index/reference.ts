/* insertMarketReference — the door for the two reference rows that do NOT come through
   `market.print()`.

   ADR-03 makes `market.print(slice_id)` the only path for a PRINT. Two other kinds of row
   enter `index.market_reference` from the operating side, and both belong to other
   packages' flows:

     · `observed_bilateral` (ADR-14; 16 §6.3 step 1) — verifying a commitment records the
       committed rate the customer attested. Called by P5-A's verify action.
     · `venue_quote` (20 §4 Mode 2; 04 §8.2 rank 4) — an unfilled RFQ quote, retained at its
       rank once it has expired. Called by P5-D's `quote_expiry` job.

   Neither caller can write `index.*` (ADR-10: the schema is granted to app_index only), so
   this helper opens its OWN transaction as app_index. It never joins the caller's
   transaction — a tenant-role transaction must not be able to reach across the barrier,
   and the reference row is not part of the caller's unit of work: a verify that commits
   and a reference insert that fails is logged and retried, never rolled back into a
   verify that did not happen.

   What it enforces, so neither caller has to:
     1. the basis is one of the two above (a print through here is refused);
     2. idempotency — `sourceKey` becomes a uuid v5 id, so a re-run of the verify or the job
        inserts nothing the second time;
     3. the outlier hold (20 §5 (ii)) — a rate outside the methodology band of the last
        unflagged published point for the same instrument · region · data class is written
        `held_for_review`; it is still recorded, it is simply not an input until released;
     4. one audit row (`index.reference.insert`).

   Money is a decimal string or a Decimal; the rate is stored at numeric(20,10). */
import { v5 as uuidv5 } from 'uuid'

import { dec, type Decimal } from '@/domain/decimal'
import type { InstrumentKind } from '@/domain/enums'
import { outlierHold, tenorBucket } from '@/domain/index'
import { decStr } from '@/lib/index/assessment'
import { diffDays, dateOfZ, isIsoZ } from '@/domain/lifecycle/time'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asIndex, raw, rows, toDecimalString } from '@/lib/queries/index/sql'

/** Fixed for the life of the project: uuid v5 of 'exchangeof-ai.index.market_reference'. */
export const REFERENCE_NAMESPACE = uuidv5('exchangeof-ai.index.market_reference', uuidv5.URL)

export const INSERTABLE_BASES = ['observed_bilateral', 'venue_quote'] as const
export type InsertableBasis = (typeof INSERTABLE_BASES)[number]

/** The methodology default when no signed record carries `outlier_band` (20 §5 (ii) [EST]). */
const DEFAULT_OUTLIER_BAND = '0.30'

export type ReferenceInsert = {
  basis: InsertableBasis
  /** A stable name for the source row: `commitment:<id>:v<version>`, `quote:<id>`. */
  sourceKey: string
  instrument: InstrumentKind
  region: string
  dataClass: string
  /** The instrument unit as the instrument rule spells it (`PTU-month`, `USD`, `GPU-hour`). */
  unit: string
  rate: Decimal | string
  currency: string
  /** ISO 8601 Z — when the rate was observed (commitment verified / quote expired). */
  observedAt: string
  effectiveFrom?: string
  tenorStart?: string | null
  tenorEnd?: string | null
  nInputs?: number
  contributorTenantId?: string | null
  sellerTenantId?: string | null
  buyerTenantId?: string | null
  /** Who caused it (the verifying human, or null for a job). */
  actorUserId: string | null
}

export type ReferenceInsertResult =
  | { ok: true; id: string; inserted: boolean; heldForReview: boolean }
  | { ok: false; reasonCode: 'basis_not_insertable' | 'invalid_observed_at' | 'invalid_rate'; detail: string }

export function referenceIdFor(basis: InsertableBasis, sourceKey: string): string {
  return uuidv5(`${basis}:${sourceKey}`, REFERENCE_NAMESPACE)
}

export async function insertMarketReference(input: ReferenceInsert): Promise<ReferenceInsertResult> {
  if (!(INSERTABLE_BASES as readonly string[]).includes(input.basis)) {
    return { ok: false, reasonCode: 'basis_not_insertable', detail: `${input.basis} enters only through market.print (ADR-03)` }
  }
  if (!isIsoZ(input.observedAt)) {
    return { ok: false, reasonCode: 'invalid_observed_at', detail: `observedAt must be ISO 8601 Z, got ${JSON.stringify(input.observedAt)}` }
  }
  let rate: Decimal
  try {
    rate = dec(input.rate)
  } catch {
    return { ok: false, reasonCode: 'invalid_rate', detail: 'rate is not a decimal' }
  }
  if (rate.isNegative()) {
    // A negative rate is a seller paying to get out — a real price on a PRINT (20 §5), but
    // never an attested committed rate or a quote.
    return { ok: false, reasonCode: 'invalid_rate', detail: 'observed and quoted rates are never negative' }
  }

  const id = referenceIdFor(input.basis, input.sourceKey)

  const result = await asIndex(input.actorUserId, async (tx) => {
    const existing = await rows<{ id: string; held_for_review: boolean }>(
      tx,
      raw`select id::text, held_for_review from index.market_reference where id = ${id}::uuid`,
    )
    if (existing[0]) return { id, inserted: false, heldForReview: existing[0].held_for_review }

    // The comparator for the hold: the last unflagged published point on the same key,
    // restricted to the tenor bucket when the row has a tenor.
    const bucket = input.tenorEnd && isIsoZ(input.tenorEnd) ? tenorBucket(Math.max(0, diffDays(dateOfZ(input.observedAt), dateOfZ(input.tenorEnd)))) : null
    const last = await rows<{ value: string | null; band: string | null }>(
      tx,
      raw`select p.value::text as value, (m.params->>'outlier_band') as band
            from index.series_point p
            join index.series s on s.id = p.series_id
            left join index.methodology m on m.version = p.methodology_version
           where s.instrument = ${input.instrument}::market.instrument_kind
             and s.region = ${input.region} and s.data_class = ${input.dataClass}
             and (${bucket}::text is null or s.tenor_bucket = ${bucket})
             and p.published_at is not null and not p.flagged and p.value is not null
           order by p.as_of desc, p.revision_no desc
           limit 1`,
    )
    const comparator = last[0]?.value ?? null
    const band = dec(last[0]?.band ?? DEFAULT_OUTLIER_BAND)
    const held = comparator !== null && outlierHold(rate, dec(comparator), band)

    await rows(
      tx,
      raw`insert into index.market_reference (
            id, instrument, region, data_class, tenor_start, tenor_end, basis, unit, rate, currency,
            n_inputs, methodology_version, effective_from, observed_at,
            seller_tenant_id, buyer_tenant_id, contributor_tenant_id, is_print, held_for_review, hold_reason
          ) values (
            ${id}::uuid, ${input.instrument}::market.instrument_kind, ${input.region}, ${input.dataClass},
            ${input.tenorStart ?? null}::timestamptz, ${input.tenorEnd ?? null}::timestamptz,
            ${input.basis}::index.reference_basis, ${input.unit}, ${decStr(rate)}::numeric, ${input.currency},
            ${input.nInputs ?? 1},
            (select version from index.methodology order by effective_from desc limit 1),
            ${input.effectiveFrom ?? input.observedAt}::timestamptz, ${input.observedAt}::timestamptz,
            ${input.sellerTenantId ?? null}::uuid, ${input.buyerTenantId ?? null}::uuid, ${input.contributorTenantId ?? null}::uuid,
            false, ${held}, ${held ? 'outlier_band' : null}
          )
          on conflict (id) do nothing`,
    )
    return { id, inserted: true, heldForReview: held, comparator: toDecimalString(comparator) }
  })

  if (result.inserted) {
    await writeAudit({
      tenantId: null,
      actorUserId: input.actorUserId,
      action: 'index.reference.insert',
      resource: `market_reference:${id}`,
      meta: { basis: input.basis, instrument: input.instrument, region: input.region, held_for_review: result.heldForReview },
    }).catch((e: unknown) => log.warn('index.reference.audit_failed', { id, error: e }))
  }
  return { ok: true, id: result.id, inserted: result.inserted, heldForReview: result.heldForReview }
}
