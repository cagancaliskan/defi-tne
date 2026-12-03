/* View-model for `/provider/executions/[sliceId]` (P5G-provider.md build item 2) — the
   three-operations checklist and the ten-business-day window countdown (19 §2; 20 §3).
   Confirming/reporting a failure is P5-E's `recordExecution`/`reportExecutionFailure`
   (`lib/actions/transfers/execution.ts`) — this package only reads. The slice comes from
   `market.v_provider_slice` (0016_provider_read_path.sql), filtered to slices a consent
   request addressed to this provider tenant; `market.execution_confirmation` is read
   directly under its `provider_r` policy (P5-G#1). */
import { executionDeadline } from '@/domain/lifecycle'
import { clock } from '@/lib/clock'
import { asProvider, raw, rows, toIso } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface ExecutionDetail {
  sliceId: string
  listingId: string
  instrument: string
  sellerKybTier: string
  buyerKybTier: string
  units: string
  unit: string
  state: string
  consentedAt: string | null
  windowDeadline: string | null
  /** The business clock when this was read, ISO-Z. */
  observedAt: string
  confirmation: {
    id: string
    confirmedAt: string
    opProvisioned: boolean
    opBillingReattributed: boolean
    opObligationNetted: boolean
    buyerProviderTenantRef: string
  } | null
}

export async function executionDetail(session: AppSession, sliceId: string): Promise<ExecutionDetail | null> {
  return asProvider(session, async (tx) => {
    const row = (await rows<{
      slice_id: string; listing_id: string; instrument: string; seller_kyb: string; buyer_kyb: string
      units: string; unit: string; state: string; consented_at: unknown
    }>(
      tx,
      raw`
        select v.slice_id, v.listing_id, v.instrument::text as instrument,
               v.seller_kyb_tier::text as seller_kyb, v.buyer_kyb_tier::text as buyer_kyb,
               v.units::text as units, v.unit, v.state::text as state, v.consented_at
          from market.v_provider_slice v
         where v.slice_id = ${sliceId}::uuid
      `,
    ))[0]
    if (!row) return null

    const confirmation = (await rows<{
      id: string; confirmed_at: unknown; op_provisioned: boolean; op_billing_reattributed: boolean
      op_obligation_netted: boolean; buyer_provider_tenant_ref: string
    }>(
      tx,
      raw`select id, confirmed_at, op_provisioned, op_billing_reattributed, op_obligation_netted, buyer_provider_tenant_ref
            from market.execution_confirmation where slice_id = ${sliceId}::uuid`,
    ))[0]

    const consentedAt = toIso(row.consented_at as never)
    return {
      sliceId: row.slice_id,
      listingId: row.listing_id,
      instrument: row.instrument,
      sellerKybTier: row.seller_kyb,
      buyerKybTier: row.buyer_kyb,
      units: row.units,
      unit: row.unit,
      state: row.state,
      consentedAt,
      windowDeadline: consentedAt ? executionDeadline(consentedAt, 'US') : null,
      observedAt: clock().iso(),
      confirmation: confirmation
        ? {
            id: confirmation.id,
            confirmedAt: toIso(confirmation.confirmed_at as never) ?? '',
            opProvisioned: confirmation.op_provisioned,
            opBillingReattributed: confirmation.op_billing_reattributed,
            opObligationNetted: confirmation.op_obligation_netted,
            buyerProviderTenantRef: confirmation.buyer_provider_tenant_ref,
          }
        : null,
    }
  })
}
