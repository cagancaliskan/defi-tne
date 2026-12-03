/* View-model for `/desk/providers` and `/desk/providers/[p]` (P5B-desk.md build item 6).
   Integration depth reads market.instrument_rule (P1); phase-exit evidence, the offer
   ladder and the never-list read desk.provider_record / desk.offer_ladder_entry (this
   package's own migration 0300); contacts read desk.provider_contact (P1); median
   days_to_consent is computed from market.consent_request. */
import { raw, readAsDesk, rows, toIso } from './sql'
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'

export interface ProviderSummary {
  provider: string
  integrationDepths: string[]
  neverListed: boolean
  medianDaysToConsent: number | null
  contactCount: number
}

export async function providerList(session: AppSession): Promise<ProviderSummary[]> {
  return readAsDesk(session, needOf('desk/providers.providerList'), (tx) =>
    rows<{ provider: string; depths: string[]; never_listed: boolean | null; median_days: string | null; contact_count: number }>(
      tx,
      raw`
        select p.provider::text,
               coalesce((select array_agg(distinct r.integration_depth::text) from market.instrument_rule r where r.provider = p.provider), '{}') as depths,
               coalesce(pr.never_listed, false) as never_listed,
               (select percentile_cont(0.5) within group (order by cr.days_to_consent)
                  from market.consent_request cr join market.consent_authority a on a.id = cr.authority_id
                 where a.provider = p.provider and cr.days_to_consent is not null) as median_days,
               (select count(*) from desk.provider_contact c where c.provider = p.provider) as contact_count
          from (select unnest(enum_range(null::register.provider_kind)) as provider) p
          left join desk.provider_record pr on pr.provider = p.provider
         order by p.provider
      `,
    ).then((r) => r.map((x) => ({
      provider: x.provider, integrationDepths: x.depths, neverListed: x.never_listed ?? false,
      // lint-fmt-allow: a day count and a row count, neither is money
      medianDaysToConsent: x.median_days === null ? null : Math.round(Number(x.median_days)), contactCount: Number(x.contact_count),
    }))),
  )
}

export interface CarveOutProposalSummary {
  id: string
  instrument: string | null
  class: string
  signedAt: string | null
  appliedAt: string | null
}

export interface ProviderDetail extends ProviderSummary {
  neverListedReason: string | null
  phaseExitAtoB: { at: string | null; evidence: string | null }
  phaseExitBtoC: { at: string | null; evidence: string | null }
  carveOuts: string[]
  note: string | null
  contacts: { id: string; personName: string; role: string | null; email: string | null; relationshipStrength: number; lastContactAt: string | null; note: string | null }[]
  offerLadder: { id: string; rung: number; ceilingUsd: string | null; offeredAt: string | null; declinedAt: string | null; note: string | null }[]
  instrumentRules: { id: string; instrument: string; region: string; integrationDepth: string; priceMode: string; marketForm: string; consentStatus: string }[]
  /** The provider's own signed standing-carve-out proposals (market.carve_out_proposal,
   *  P5-G's 0800_provider_carveout.sql) — signed and not yet applied, or already applied. */
  carveOutProposals: CarveOutProposalSummary[]
}

export async function providerDetail(session: AppSession, provider: string): Promise<ProviderDetail | null> {
  const summary = (await providerList(session)).find((p) => p.provider === provider)
  if (!summary) return null

  return readAsDesk(session, needOf('desk/providers.providerDetail'), async (tx) => {
    const rec = (await rows<{ never_listed_reason: string | null; a: unknown; a_ev: string | null; b: unknown; b_ev: string | null; carve_outs: string[]; note: string | null }>(
      tx,
      raw`select never_listed_reason, phase_exit_a_to_b_at as a, phase_exit_a_to_b_evidence as a_ev,
                 phase_exit_b_to_c_at as b, phase_exit_b_to_c_evidence as b_ev, carve_outs, note
            from desk.provider_record where provider = ${provider}::register.provider_kind`,
    ))[0]

    const contacts = await rows<{ id: string; person_name: string; role: string | null; email: string | null; relationship_strength: number; last_contact_at: unknown; note: string | null }>(
      tx, raw`select id, person_name, role, email, relationship_strength, last_contact_at, note from desk.provider_contact where provider = ${provider}::register.provider_kind order by relationship_strength desc`,
    )
    const ladder = await rows<{ id: string; rung: number; ceiling_usd: string | null; offered_at: unknown; declined_at: unknown; note: string | null }>(
      tx, raw`select id, rung, ceiling_usd::text, offered_at, declined_at, note from desk.offer_ladder_entry where provider = ${provider}::register.provider_kind order by rung`,
    )
    const rules = await rows<{ id: string; instrument: string; region: string; integration_depth: string; price_mode: string; market_form: string; consent_status: string }>(
      tx, raw`select id, instrument::text, region, integration_depth::text, price_mode::text, market_form::text, consent_status::text from market.instrument_rule where provider = ${provider}::register.provider_kind and (effective_to is null or effective_to > ops.now()) order by instrument, region`,
    )
    const proposals = await rows<{ id: string; instrument: string | null; class: string; signed_at: unknown; applied_at: unknown }>(
      tx,
      raw`select id, instrument::text, class, signed_at, applied_at from market.carve_out_proposal where provider = ${provider}::register.provider_kind order by proposed_at desc`,
    )

    return {
      ...summary,
      neverListedReason: rec?.never_listed_reason ?? null,
      phaseExitAtoB: { at: toIso(rec?.a as never), evidence: rec?.a_ev ?? null },
      phaseExitBtoC: { at: toIso(rec?.b as never), evidence: rec?.b_ev ?? null },
      carveOuts: rec?.carve_outs ?? [],
      note: rec?.note ?? null,
      contacts: contacts.map((c) => ({ id: c.id, personName: c.person_name, role: c.role, email: c.email, relationshipStrength: c.relationship_strength, lastContactAt: toIso(c.last_contact_at as never), note: c.note })),
      offerLadder: ladder.map((l) => ({ id: l.id, rung: l.rung, ceilingUsd: l.ceiling_usd, offeredAt: toIso(l.offered_at as never), declinedAt: toIso(l.declined_at as never), note: l.note })),
      instrumentRules: rules.map((r) => ({ id: r.id, instrument: r.instrument, region: r.region, integrationDepth: r.integration_depth, priceMode: r.price_mode, marketForm: r.market_form, consentStatus: r.consent_status })),
      carveOutProposals: proposals.map((p) => ({ id: p.id, instrument: p.instrument, class: p.class, signedAt: toIso(p.signed_at as never), appliedAt: toIso(p.applied_at as never) })),
    }
  })
}
