/* View-model for `/provider/carve-outs` (P5G-provider.md build item 3): the provider's own
   standing-carve-out proposals (`market.carve_out_proposal`, this package's own
   0800_provider_carveout.sql) and the Phase A→B exit progress.

   "3 closed slices with 2 providers → carve-out" (19 §3's exit criterion, as the brief
   paraphrases it) is read here as: THREE of this provider's own slices have reached a
   closed state (settled or printed — the trade actually completed, not merely executed),
   demonstrated across AT LEAST TWO of the provider's own named consent authorities — i.e.
   the track record does not rest on a single point of contact. The corpus text itself
   (19 §3) was not in this package's reading list beyond the brief's own paraphrase, so this
   reading is flagged `[EST]`/decision in the P5-G report; `closedSliceCount` and
   `distinctAuthorityCount` are both exposed so the page (and a future correction) can show
   the real numbers regardless of which threshold reading is right. */
import { clock } from '@/lib/clock'
import { asProvider, primaryProviderKind, raw, rows, toIso } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface CarveOutProposal {
  id: string
  instrument: string | null
  class: string
  capPerQuarter: string | null
  capCurrency: string | null
  evidencePackAsConsentRecord: boolean
  proposedAt: string
  proposalDocumentId: string | null
  signedAt: string | null
  signedDocumentId: string | null
  appliedAt: string | null
  note: string | null
  /** This session's own user proposed it (Wave 6, W6-L4): the proposer never signs their own
   *  proposal (`signer_is_proposer`, SECURITY-R1 SEC-031), so it does not wait for their signature. */
  proposedByYou: boolean
}

export interface PhaseExitProgress {
  closedSliceCount: number
  distinctAuthorityCount: number
  threshold: { closedSlices: number; authorities: number }
  ready: boolean
}

export interface CarveOutsPage {
  providerKind: string | null
  proposals: CarveOutProposal[]
  progress: PhaseExitProgress
  /** The business clock when this was read, ISO-Z. */
  observedAt: string
}

const THRESHOLD = { closedSlices: 3, authorities: 2 } as const

export async function carveOutsPage(session: AppSession): Promise<CarveOutsPage> {
  const providerKind = await primaryProviderKind(session)
  if (!providerKind) return { providerKind: null, proposals: [], progress: { closedSliceCount: 0, distinctAuthorityCount: 0, threshold: THRESHOLD, ready: false }, observedAt: clock().iso() }

  const proposals = await asProvider(session, (tx) =>
    rows<{
      id: string; instrument: string | null; class: string; cap_per_quarter: string | null; cap_currency: string | null
      evidence_pack_as_consent_record: boolean; proposed_at: unknown; proposal_document_id: string | null
      signed_at: unknown; signed_document_id: string | null; applied_at: unknown; note: string | null; proposed_by_you: boolean
    }>(
      tx,
      raw`select id, instrument::text as instrument, class, cap_per_quarter::text as cap_per_quarter, cap_currency,
                 evidence_pack_as_consent_record, proposed_at, proposal_document_id, signed_at, signed_document_id, applied_at, note,
                 coalesce(proposed_by_user_id = ${session.userId}::uuid, false) as proposed_by_you
            from market.carve_out_proposal
           where provider = ${providerKind}::register.provider_kind
           order by proposed_at desc`,
    ),
  )

  // The exit progress counts this provider tenant's own closed slices through the provider
  // read path (market.v_provider_consent_request, 0016) — no staff-side read of the listing.
  const progress = await asProvider(session, async (tx) => {
    // ::int, not the bare bigint count(): postgres.js returns int8 as a string (lint:fmt
    // bans Number() on lib/queries/**).
    const row = (await rows<{ closed: number; authorities: number }>(
      tx,
      raw`
        select count(distinct v.slice_id) filter (where v.slice_state in ('settled', 'printed'))::int as closed,
               count(distinct v.authority_id) filter (where v.slice_state in ('settled', 'printed'))::int as authorities
          from market.v_provider_consent_request v
      `,
    ))[0]
    return { closed: row?.closed ?? 0, authorities: row?.authorities ?? 0 }
  })

  return {
    providerKind,
    observedAt: clock().iso(),
    proposals: proposals.map((p) => ({
      id: p.id,
      instrument: p.instrument,
      class: p.class,
      capPerQuarter: p.cap_per_quarter,
      capCurrency: p.cap_currency,
      evidencePackAsConsentRecord: p.evidence_pack_as_consent_record,
      proposedAt: toIso(p.proposed_at as never) ?? '',
      proposalDocumentId: p.proposal_document_id,
      signedAt: toIso(p.signed_at as never),
      signedDocumentId: p.signed_document_id,
      appliedAt: toIso(p.applied_at as never),
      note: p.note,
      proposedByYou: p.proposed_by_you === true,
    })),
    progress: {
      closedSliceCount: progress.closed,
      distinctAuthorityCount: progress.authorities,
      threshold: THRESHOLD,
      ready: progress.closed >= THRESHOLD.closedSlices && progress.authorities >= THRESHOLD.authorities,
    },
  }
}
