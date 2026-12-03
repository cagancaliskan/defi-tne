'use server'
/* The document page's one action: sign (or countersign) an envelope.

   critic C17: the countersignature is an EVENT — the click — and not a vendor's optimistic
   state. `adapters.esign.sign` records the click as the person's own act (lane L5: the
   first-party e-signature, core.esign_sign — the signing act from the session, the document
   sha256 the page showed, the consent words, the audit row first); the envelope becomes
   `countersigned` only when every named party has clicked, and its countersignature
   reference is the document's sha256 (critic C28). Only a person NAMED on the envelope may
   sign it; a role on the organisation is not enough, because a signature is a person's.

   THE BYTES ARE HASHED AGAIN AT THE CLICK (W2-L5, DESIGN-DIRECTION AM-W2-15; SECURITY-R1
   SEC-063). The envelope commits to a sha256, and the reader signs what the document page
   showed — the bytes in the blob store. Until now nothing checked, at the moment of signing,
   that those bytes still hashed to the envelope's record: a person could countersign a
   document whose stored bytes had changed after it was filed. So the action reads the
   document(s) behind the envelope's sha256 that THIS organisation may read (RLS, the seller's
   own session), hashes their bytes now, and refuses `document_changed` unless they match. The
   refusal writes its audit row like every refusal (./guard), and the envelope is left exactly
   as it was: `esign.sign` is never called. A document this organisation cannot read is
   one its person cannot have read either — refused `document_unavailable`, never signed blind. */
import { adapters } from '@/adapters'
import { EsignRefusedError } from '@/adapters/errors'
import { signingActOf } from '@/lib/auth/signing-act'
import type { TenantContext } from '@/lib/auth/session'
import { envelopeById, sha256Hex } from '@/lib/queries/market-seller/documents'
import { asSeller, raw, rows } from '@/lib/queries/market-seller/sql'
import { MarketRefused, marketGuarded } from './guard'
import { CountersignSchema } from './schemas'
import { ok, type MarketActionState } from './state'

/** Whether the bytes behind `sha256`, as this organisation's session may read them, still hash
 *  to it: `unreadable` when no document with that record is visible to it. */
async function bytesStillMatch(tenant: TenantContext, sha256: string): Promise<'match' | 'changed' | 'unreadable'> {
  const docs = await asSeller(tenant, (tx) =>
    rows<{ storage_key: string }>(tx, raw`select storage_key from core.document where sha256 = ${sha256} order by uploaded_at desc limit 5`),
  )
  if (docs.length === 0) return 'unreadable'
  const a = await adapters()
  for (const d of docs) {
    const bytes = await a.blobs.get(d.storage_key)
    if (bytes && sha256Hex(bytes) === sha256) return 'match'
  }
  return 'changed'
}

export async function countersignAction(_prev: MarketActionState, form: FormData): Promise<MarketActionState> {
  return marketGuarded({ action: 'signature.sign', permission: 'signature.sign', schema: CountersignSchema, form }, async ({ session, tenant, input }) => {
    const envelope = await envelopeById(input.envelopeId, tenant)
    if (!envelope) throw new MarketRefused('envelope_unknown')
    if (envelope.state === 'declined') throw new MarketRefused('envelope_unknown', 'declined')
    const me = envelope.signers.find((s) => s.userId === session.userId)
    if (!me) throw new MarketRefused('not_a_signer')
    const bytes = await bytesStillMatch(tenant, envelope.documentSha256)
    if (bytes === 'unreadable') throw new MarketRefused('document_unavailable', 'no readable document behind the envelope')
    if (bytes === 'changed') throw new MarketRefused('document_changed', 'recomputed sha256 differs from the envelope')
    const a = await adapters()
    // The document page's one button has no tick (CountersignSchema): the act records the general
    // consent words, ESIGN_CONSENT (lib/auth/signing-act.ts), over the sha256 the page showed.
    const act = await signingActOf(session, me.role, { documentSha256: envelope.documentSha256 })
    const result = await a.esign.sign(envelope.id, act).catch((e: unknown) => {
      // The first-party record's own refusals, in this page's words (core.esign_sign, 0053).
      if (e instanceof EsignRefusedError) {
        if (e.reason === 'not_named' || e.reason === 'not_the_signer' || e.reason === 'impersonation_refused') throw new MarketRefused('not_a_signer')
        if (e.reason === 'hash_mismatch') throw new MarketRefused('document_changed', 'the envelope records another sha256')
        if (e.reason === 'declined' || e.reason === 'envelope_unknown') throw new MarketRefused('envelope_unknown', e.reason)
      }
      throw e
    })
    return ok(`envelope_${result.state}`)
  })
}
