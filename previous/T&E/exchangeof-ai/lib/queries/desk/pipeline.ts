/* View-model for `/desk/pipeline` (P5B-desk.md build item 5) — every listing and slice by
   state, with the SLA clock computed from the corpus's 20 §3 table and desk-visible amber
   holds. Read-only; the moves themselves go through `transition()` (P5-E, `lib/actions/
   lifecycle/transition.ts`), called from `lib/actions/desk/pipeline.ts`. */
import { addBusinessDays } from '@/domain/clock'
import type { ListingState, SliceState } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { raw, readAsDesk, rows, toIso } from './sql'
import { needOf } from '@/lib/queries/staff-reads'
import type { AppSession } from '@/lib/auth/session'

const SLA_BD: Partial<Record<ListingState, number>> = { attested: 5, kyb_cleared: 5, consent_precheck: 0 }
const SLICE_SLA_BD: Partial<Record<SliceState, number>> = { executed: 10, printed: 2 }

export interface ListingRow {
  id: string
  tenantName: string
  instrument: string
  state: ListingState
  units: string
  unit: string
  screenBand: string | null
  corridorStatus: string | null
  enteredAt: string
  slaDeadline: string | null
  slaBreached: boolean
}

export interface SliceRow {
  id: string
  listingId: string
  buyerTenantName: string
  state: SliceState
  units: string
  matchedAt: string
  slaDeadline: string | null
  slaBreached: boolean
}

const ENTERED_AT_COL: Partial<Record<ListingState, string>> = {
  attested: 'attested_at', kyb_cleared: 'kyb_cleared_at', consent_precheck: 'consent_precheck_at', listed: 'listed_at',
}

function enteredAtFor(state: ListingState, l: Record<string, unknown>): unknown {
  const col = ENTERED_AT_COL[state]
  return col ? l[col] : l.intake_at
}

export async function pipelineBoard(session: AppSession): Promise<{ listings: ListingRow[]; slices: SliceRow[] }> {
  const today = clock().today()
  return readAsDesk(session, needOf('desk/pipeline.pipelineBoard'), async (tx) => {
    const listingRows = await rows<Record<string, unknown> & {
      id: string; tenant_name: string; instrument: string; state: ListingState; units: string; unit: string
      screen_band: string | null; corridor_status: string | null
      intake_at: unknown; attested_at: unknown; kyb_cleared_at: unknown; consent_precheck_at: unknown; listed_at: unknown
    }>(
      tx,
      raw`
        select l.id, t.display_name as tenant_name, r.instrument::text as instrument, l.state, l.units::text, l.unit,
               l.screen_band::text, l.corridor_status::text,
               l.intake_at, l.attested_at, l.kyb_cleared_at, l.consent_precheck_at, l.listed_at
          from market.listing l
          join core.tenant t on t.id = l.tenant_id
          join market.instrument_rule r on r.id = l.instrument_rule_id
         where l.state not in ('rejected','withdrawn','expired')
         order by l.intake_at desc
         limit 200
      `,
    )
    const listings: ListingRow[] = listingRows.map((l) => {
      const enteredIso = toIso(enteredAtFor(l.state, l) as never) ?? ''
      const slaBd = SLA_BD[l.state]
      const enteredDate = enteredIso.slice(0, 10)
      const slaDeadline = slaBd && enteredDate ? addBusinessDays(enteredDate, slaBd, 'US') : null
      return {
        id: l.id, tenantName: l.tenant_name, instrument: l.instrument, state: l.state, units: l.units, unit: l.unit,
        screenBand: l.screen_band, corridorStatus: l.corridor_status, enteredAt: enteredIso,
        slaDeadline, slaBreached: slaDeadline !== null && slaDeadline < today,
      }
    })

    const sliceRows = await rows<{ id: string; listing_id: string; buyer_tenant_name: string; state: SliceState; units: string; matched_at: unknown; executed_at: unknown; consented_at: unknown }>(
      tx,
      raw`
        select s.id, s.listing_id, t.display_name as buyer_tenant_name, s.state, s.units::text, s.matched_at, s.executed_at, s.consented_at
          from market.slice s
          join core.tenant t on t.id = s.buyer_tenant_id
         where s.state not in ('withdrawn','expired','refused','refunded')
         order by s.matched_at desc
         limit 200
      `,
    )
    const slices: SliceRow[] = sliceRows.map((s) => {
      const slaBd = SLICE_SLA_BD[s.state]
      const base = s.state === 'printed' ? s.executed_at : s.state === 'executed' ? s.consented_at : null
      const baseDate = base ? (toIso(base as never) ?? '').slice(0, 10) : null
      const slaDeadline = slaBd && baseDate ? addBusinessDays(baseDate, slaBd, 'US') : null
      return {
        id: s.id, listingId: s.listing_id, buyerTenantName: s.buyer_tenant_name, state: s.state, units: s.units,
        matchedAt: toIso(s.matched_at as never) ?? '', slaDeadline, slaBreached: slaDeadline !== null && slaDeadline < today,
      }
    })

    return { listings, slices }
  })
}
