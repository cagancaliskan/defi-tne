'use server'
/* Server Actions: the provider's own standing carve-out proposal (19 §3 — the Phase A→B
   exit criterion; 19 §5 — the consent authority signs). `market.carve_out_proposal` is this
   package's own table (db/migrations/0800_provider_carveout.sql) — provider-level, no
   `tenant_id`; authorised precisely here (account_owner, an active register-verified
   authority, the session's own provider kind) AND, since 0801, by RLS on
   `proposed_by_tenant_id` (a provider tenant reads and writes only its own proposals).

   Both actions run through P5-E's `operation` (lib/actions/transfers/run.ts): the 24h
   idempotency replay (Invariant 23), the refusal/error split, and one audit row per call
   written after the commit (P5-G#4).

   Applying a SIGNED proposal to `market.instrument_rule.consent_status = 'standing'` for the
   class is the desk's own action (P5-B; not yet wired — see the P5-G report's "Requests to
   other packages"). This package only records the provider's propose/sign and pages the desk
   through the internal alert (`adapters/types.ts#InternalPager`) — not a new mail template,
   since `adapters/mock/templates.ts`'s 33 ids are P4a's closed catalogue and P5-J owns their
   bodies; `InternalPager.page()` needs neither.

   WHO SIGNS, AND WHAT (SECURITY-R1 SEC-031). Once the desk applies a standing carve-out,
   every future slice of the class skips per-transaction consent — so the signature is the
   whole control, and it used to prove nothing: any `account_owner` signed (the action only
   checked that SOME verified authority existed in the tenant), the proposer could sign their
   own proposal, and the signed document was `{kind, proposal_id, at}`, naming no terms.
   Now:
     · the SIGNER must be an active, register-verified consent authority of this provider —
       `market.consent_authority.provider_user_id` is the session's own user
       (`no_active_authority` otherwise). app_tenant may not read that column (0020), so it
       is read as the platform (`asStaff`), keyed to the session's own tenant and user and
       nothing posted;
     · the signer is not the proposer (`signer_is_proposer`) — two people of the provider;
     · the signed document carries the canonical terms and their sha256, both computed by the
       database (0803 `market.carve_out_terms` / `…_sha256`), and the row's `terms_sha256` is
       stamped by 0803's trigger in the same UPDATE, from the same function — the document,
       the row and the hash cannot disagree, and the terms cannot change afterwards. */
import { ProposeCarveOut, SignCarveOut } from './carve-out-form'
import { withSession } from '@/lib/db/withSession'
import { adapters } from '@/adapters'
import { clock } from '@/lib/clock'
import { asStaff, raw, rows, type Tx } from '@/lib/queries/auth/sql'
import type { Actor } from '@/lib/actions/transfers/actor'
import { runForm } from '@/lib/actions/transfers/form'
import { operation } from '@/lib/actions/transfers/run'
import { ok, refused, TransferRefusal, type TransferState } from '@/lib/actions/transfers/state'

/** Only the consent authority (19 §5) proposes or signs a carve-out. */
const PROVIDER_AUTHORITY_ROLE = 'account_owner'

type Out = Record<string, string | number | boolean | null>

/** The provider's own session as `app_tenant`, the same shape `asProvider` (lib/queries/
 *  provider/sql.ts) builds from an `AppSession` — here built from the operation's `Actor`,
 *  because these Server Actions run through `runForm`, which hands the op an `Actor`. */
function providerCtx(actor: Actor) {
  if (actor.orgType !== 'provider' || !actor.tenantId) {
    throw new TransferRefusal('not_party', 'a provider tenant session is required')
  }
  return { tenantId: actor.tenantId, userId: actor.userId, orgType: 'provider' as const, role: actor.role }
}

async function resolveProviderKind(tx: Tx, tenantId: string): Promise<string> {
  const found = await rows<{ provider: string }>(
    tx,
    raw`select distinct provider::text from market.consent_authority where provider_tenant_id = ${tenantId}::uuid`,
  )
  if (found.length !== 1) throw new TransferRefusal('provider_kind_unresolved', 'a carve-out is proposed for exactly one provider')
  return found[0]!.provider
}

export async function proposeCarveOutAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(ProposeCarveOut, form, (input, actor) =>
    // Invariant 23: `operation` keys the 24h replay on (idempotencyKey, action, resource), so a
    // double submit, a network retry or a back-button resubmit returns the FIRST proposal
    // instead of writing a second row. The audit row is written once, after the commit.
    operation<Out>({ action: 'provider.carve_out.propose', actor, resource: `provider_tenant:${actor.tenantId ?? 'none'}` }, async () => {
      if (actor.role !== PROVIDER_AUTHORITY_ROLE) return refused<Out>('permission_denied', 'provider.carve_out.write')
      if ((input.capPerQuarter === undefined) !== (input.capCurrency === undefined)) {
        return refused<Out>('carve_out_cap_pair', 'a per-quarter cap needs its currency, and only together')
      }
      const ctx = providerCtx(actor)
      const inserted = await withSession(ctx, async (tx) => {
        const providerKind = await resolveProviderKind(tx, ctx.tenantId)
        const row = (
          await rows<{ id: string }>(
            tx,
            raw`insert into market.carve_out_proposal
                  (provider, instrument, class, cap_per_quarter, cap_currency, evidence_pack_as_consent_record,
                   proposed_by_tenant_id, proposed_by_user_id, proposed_at, note)
                values (${providerKind}::register.provider_kind, ${input.instrument ?? null}::market.instrument_kind, ${input.class},
                        ${input.capPerQuarter ?? null}::numeric, ${input.capCurrency ?? null}, ${input.evidencePackAsConsentRecord},
                        ${ctx.tenantId}::uuid, ${actor.userId}::uuid, ops.now(), ${input.note ?? null})
                returning id`,
          )
        )[0]
        if (!row) throw new Error('carve_out_proposal insert returned nothing')
        return row.id
      })
      return ok<Out>('proposed', { proposalId: inserted })
    }),
  )
}

export async function signCarveOutAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  return runForm(SignCarveOut, form, (input, actor) =>
    // Replayed for 24h on the same key (Invariant 23): a second submit returns the first
    // signature and neither records a second document nor pages the desk twice.
    operation<Out>({ action: 'provider.carve_out.sign', actor, resource: `carve_out_proposal:${input.proposalId}` }, async () => {
      if (actor.role !== PROVIDER_AUTHORITY_ROLE) return refused<Out>('permission_denied', 'provider.carve_out.write')
      const ctx = providerCtx(actor)
      if (!actor.userId || !(await isVerifiedAuthority(ctx.tenantId, actor.userId))) {
        // The register's own refusal: an unlisted signer is treated as nothing (19 §5).
        return refused<Out>('no_active_authority', 'only an active, verified consent authority of this provider signs (19 §5)')
      }
      const signed = await withSession(ctx, async (tx) => {
        const proposal = (
          await rows<{ id: string; proposed_by_user_id: string | null; signed_at: unknown; terms: unknown; terms_sha256: string }>(
            tx,
            raw`select p.id::text as id, p.proposed_by_user_id::text as proposed_by_user_id, p.signed_at,
                       market.carve_out_terms(p) as terms, market.carve_out_terms_sha256(p) as terms_sha256
                  from market.carve_out_proposal p
                 where p.id = ${input.proposalId}::uuid and p.proposed_by_tenant_id = ${ctx.tenantId}::uuid`,
          )
        )[0]
        if (!proposal || (proposal.signed_at !== null && proposal.signed_at !== undefined)) {
          throw new TransferRefusal('proposal_not_signable', 'not found, not yours, or already signed')
        }
        if (proposal.proposed_by_user_id === actor.userId) {
          throw new TransferRefusal('signer_is_proposer', 'a second consent authority signs, never the proposer (19 §5)')
        }

        const doc = await recordDoc(tx, ctx.tenantId, actor.userId, {
          proposalId: proposal.id,
          terms: proposal.terms,
          termsSha256: proposal.terms_sha256,
        })
        const row = (
          await rows<{ id: string; class: string; terms_sha256: string | null }>(
            tx,
            raw`update market.carve_out_proposal
                   set signed_at = ops.now(), signed_document_id = ${doc}::uuid, signed_by_user_id = ${actor.userId}::uuid
                 where id = ${input.proposalId}::uuid and proposed_by_tenant_id = ${ctx.tenantId}::uuid and signed_at is null
                returning id, class, terms_sha256`,
          )
        )[0]
        if (!row) throw new TransferRefusal('proposal_not_signable', 'not found, not yours, or already signed')
        // The trigger stamped the hash from the same function the document was built from.
        if (row.terms_sha256 !== proposal.terms_sha256) throw new Error('carve_out_terms_drift: the signed terms are not the terms on the row')
        return row
      })
      const a = await adapters()
      await a.pager.page({
        severity: 'sev3',
        code: 'provider.carve_out.signed',
        summary: `a provider signed a standing carve-out proposal (${signed.class}) — apply to instrument_rule.consent_status`,
        ref: `carve_out_proposal:${signed.id}`,
      })
      return ok<Out>('signed', { proposalId: signed.id })
    }),
  )
}

/** Is `userId` an active, register-verified consent authority of `tenantId` (19 §5)? Read as
 *  the platform: `provider_user_id` is a column app_tenant may not read (0020). The ids are the
 *  session's own, never a posted value. */
async function isVerifiedAuthority(tenantId: string, userId: string): Promise<boolean> {
  const found = await asStaff(null, (tx) =>
    rows<{ n: number }>(
      tx,
      raw`select count(*)::int as n from market.consent_authority
           where provider_tenant_id = ${tenantId}::uuid and provider_user_id = ${userId}::uuid
             and active and verified_at is not null`,
    ),
  )
  return (found[0]?.n ?? 0) > 0
}

/** The signature document: the canonical terms and their hash (both the database's, 0803),
 *  who signed and when — not just "a proposal was signed". */
async function recordDoc(tx: Tx, tenantId: string, userId: string | null, signed: { proposalId: string; terms: unknown; termsSha256: string }): Promise<string> {
  const a = await adapters()
  const body = JSON.stringify({
    kind: 'carve_out_signature',
    proposal_id: signed.proposalId,
    terms: signed.terms,
    terms_sha256: signed.termsSha256,
    signed_by: userId,
    at: clock().iso(),
  })
  const blob = await a.blobs.put('provider/carve_out_signature', new TextEncoder().encode(body), 'application/json')
  const row = (
    await rows<{ id: string }>(
      tx,
      raw`insert into core.document (tenant_id, kind, storage_key, sha256, mime, byte_size, uploaded_by, uploaded_at)
          values (${tenantId}::uuid, 'carve_out_signature', ${blob.storageKey}, ${blob.sha256}, 'application/json',
                  ${blob.byteSize}, ${userId}::uuid, ops.now())
          returning id`,
    )
  )[0]
  if (!row) throw new Error('core.document insert returned nothing')
  return row.id
}
