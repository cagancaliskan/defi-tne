/* /admin/instruments — the `instrument_rule` editor (P5I brief build item 1: "price_mode/
   market_form/integration_depth per instrument-region with EXCLUDE validity; mode change
   audited; standardised disabled with 'chosen with counsel'"). */
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsAdmin, rows, toIso } from './sql'

export type InstrumentRuleRow = {
  id: string
  provider: string
  instrument: string
  region: string
  dataClass: string
  priceMode: string
  marketForm: string
  integrationDepth: string
  consentStatus: string
  effectiveFrom: string | null
  effectiveTo: string | null
  current: boolean
}

export async function listInstrumentRules(session: AppSession): Promise<InstrumentRuleRow[]> {
  const found = await readAsAdmin(session, needOf('admin/instruments.listInstrumentRules'), (tx) =>
    rows<{
      id: string
      provider: string
      instrument: string
      region: string
      data_class: string
      price_mode: string
      market_form: string
      integration_depth: string
      consent_status: string
      effective_from: string
      effective_to: string | null
    }>(
      tx,
      raw`select id::text, provider::text, instrument::text, region, data_class, price_mode::text, market_form::text,
                 integration_depth::text, consent_status::text, effective_from::text, effective_to::text
          from market.instrument_rule
          order by provider, instrument, region, effective_from desc`,
    ),
  )
  return found.map((r) => ({
    id: r.id,
    provider: r.provider,
    instrument: r.instrument,
    region: r.region,
    dataClass: r.data_class,
    priceMode: r.price_mode,
    marketForm: r.market_form,
    integrationDepth: r.integration_depth,
    consentStatus: r.consent_status,
    effectiveFrom: toIso(r.effective_from),
    effectiveTo: toIso(r.effective_to),
    current: r.effective_to === null,
  }))
}
