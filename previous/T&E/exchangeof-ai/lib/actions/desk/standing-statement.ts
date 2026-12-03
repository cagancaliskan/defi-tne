/* The desk lead's STANDING broker statement (Round 3 · Stage 5, plan 3d; founder, 9 Oct 2026:
   "after delivery nothing to sign"). Not "use server": the read helper is called inside other
   operations' transactions (the proof pack, the `evidence_assembly` job, Desk › Today); the one
   Server Action that signs it is `./standing-statement-action.ts`.

   WHAT IT REPLACES. Every proof pack carries the attestation that T&E acted as broker and never as
   principal (20 §9; Invariant 10). Until now the desk lead gave it pack by pack, by pressing
   "Complete the proof" on each transfer. On a posted offer nobody presses anything any more: the
   desk lead signs ONE statement that holds for ninety days, and every pack the job seals in that
   window cites it — by id and sha256, with who signed it and until when. With no statement in
   force the job seals nothing and Desk › Today shows the desk lead one row: sign the statement.
   Desk deals keep the desk lead's own press (20 §9 unchanged for them).

   THE RECORD. Canonical JSON (`domain/audit.canonicalJson`) in the blob store, registered in
   `core.document` under the desk's own organisation, kind `broker_statement`, uploaded by the
   desk lead, at `desk/broker-statement/<sha256>` — no new table (the spec preferred a document
   row). Its words, the person, the instant and the end of its ninety days are IN the bytes, so the
   sha256 the pack cites commits to all of them. The signature is the desk lead's own click through
   Esign over that sha256 (a one-party envelope, as the seller's offer and the buyer's order are
   signed).

   IN FORCE means, read every time and never cached: the newest statement whose bytes still hash to
   the recorded sha256, whose body names the person who filed it, whose ninety days have not ended
   by business time (`clock()`), and whose signer is STILL an active desk lead at T&E — a desk lead
   who has left stops attesting the day they leave. */
import { createHash } from 'node:crypto'
import { adapters } from '@/adapters'
import { canonicalJson, type Json } from '@/domain/audit'
import { addDaysToZ } from '@/domain/lifecycle'
import { clock } from '@/lib/clock'
import { BROKER_STATEMENT_DAYS, statementInForce } from '@/lib/ui/desk-steps'
import { one, raw, rows, type Tx } from '@/lib/queries/transfers/sql'
import { signingActOf, type SigningSession } from '@/lib/auth/signing-act'

/** `core.document.kind` of the statement. */
export const BROKER_STATEMENT_KIND = 'broker_statement' as const

/* How long one statement holds, and when Today asks for the next: pure, in lib/ui/desk-steps.ts
   (Today's composer reads them without a database). */
export { BROKER_STATEMENT_DAYS, BROKER_STATEMENT_RENEW_DAYS, statementDue, statementInForce as inForce } from '@/lib/ui/desk-steps'

/** The blob-store key prefix; the store appends `/<sha256>`. */
export const BROKER_STATEMENT_KEY = 'desk/broker-statement'

/** The words the desk lead signs (filed in English, the record's language; the sheet shows the
 *  reader's translation of the same sentence). Changing them changes every new statement's hash,
 *  never an old one's. */
export const BROKER_STATEMENT_TEXT =
  'T&E acted as broker, never as principal, in every transfer it arranged: it never bought, sold or held the capacity, and it never held the money. This statement holds for ninety days from the moment it is signed.'

export interface BrokerStatementBody {
  document: typeof BROKER_STATEMENT_KIND
  rule: string
  statement: string
  signed_by: string
  signed_at: string
  valid_until: string
}

export interface BrokerStatement {
  id: string
  sha256: string
  signedBy: string
  signedByName: string
  signedAt: string
  validUntil: string
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/** The body a statement signed by `userId` at `signedAt` carries. Pure. */
export function statementBody(userId: string, signedAt: string): BrokerStatementBody {
  return {
    document: BROKER_STATEMENT_KIND,
    rule: '20 §9; Invariant 10; founder 9 Oct 2026 — a standing broker-not-principal statement, every 90 days',
    statement: BROKER_STATEMENT_TEXT,
    signed_by: userId,
    signed_at: signedAt,
    valid_until: addDaysToZ(signedAt, BROKER_STATEMENT_DAYS),
  }
}

/** The statement in force now, or null (see the header for what "in force" means). Runs in the
 *  caller's transaction, as the broker (`app_staff`) or the desk's own session. */
export async function brokerStatementInForce(tx: Tx): Promise<BrokerStatement | null> {
  const now = clock().iso()
  const found = await rows<{ id: string; storage_key: string; sha256: string; uploaded_by: string | null; name: string | null; still_lead: boolean }>(
    tx,
    raw`select d.id::text as id, d.storage_key, trim(d.sha256) as sha256, d.uploaded_by::text as uploaded_by, u.name,
               (u.status = 'active' and exists (
                  select 1 from auth.member m join core.tenant t on t.id = m.organization_id
                   where m.user_id = d.uploaded_by and m.role = 'desk_lead' and t.org_type = 'te_staff')) as still_lead
          from core.document d
          left join auth."user" u on u.id = d.uploaded_by
         where d.kind = ${BROKER_STATEMENT_KIND} and d.storage_key like ${`${BROKER_STATEMENT_KEY}/%`}
         order by d.uploaded_at desc, d.id desc
         limit 5`,
  )
  const a = await adapters()
  for (const d of found) {
    if (!d.uploaded_by || !d.still_lead) continue
    const bytes = await a.blobs.get(d.storage_key)
    if (!bytes || sha256Hex(bytes) !== d.sha256) continue
    let body: Partial<BrokerStatementBody>
    try {
      body = JSON.parse(new TextDecoder().decode(bytes)) as Partial<BrokerStatementBody>
    } catch {
      continue
    }
    if (body.document !== BROKER_STATEMENT_KIND || body.signed_by !== d.uploaded_by) continue
    if (typeof body.signed_at !== 'string' || typeof body.valid_until !== 'string' || !statementInForce(body.valid_until, now)) continue
    return { id: d.id, sha256: d.sha256, signedBy: d.uploaded_by, signedByName: d.name ?? '', signedAt: body.signed_at, validUntil: body.valid_until }
  }
  return null
}

/** Files and signs a new statement for the desk lead `userId` (the caller has checked the seat).
 *  Returns the statement now in force. The bytes go to the blob store first (content-addressed,
 *  not enlisted in the transaction); the Esign click follows, over the same sha256 — the desk
 *  lead's own first-party signature (lane L5: `signing` is their session, lib/auth/signing-act.ts). */
export async function fileBrokerStatement(
  tx: Tx,
  signer: { userId: string; tenantId: string; name: string; email: string },
  signing: SigningSession,
): Promise<BrokerStatement> {
  const signedAt = clock().iso()
  const body = statementBody(signer.userId, signedAt)
  const bytes = new TextEncoder().encode(canonicalJson(body as unknown as Json))
  const a = await adapters()
  const put = await a.blobs.put(BROKER_STATEMENT_KEY, bytes, 'application/json')
  const row = await one<{ id: string }>(
    tx,
    raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by, uploaded_at)
        values (${signer.tenantId}::uuid, ${BROKER_STATEMENT_KIND}, ${put.storageKey}, ${put.sha256}, ${put.byteSize},
                'application/json', ${signer.userId}::uuid, ${signedAt}::timestamptz)
        returning id::text as id`,
  )
  if (!row) throw new Error('core.document insert returned nothing for broker_statement')
  const { envelopeId } = await a.esign.createEnvelope({
    title: `${BROKER_STATEMENT_KIND} · ${signedAt.slice(0, 10)}`,
    sha256: put.sha256,
    signers: [{ userId: signer.userId, name: signer.name, email: signer.email, role: 'signer' }],
  })
  const status = await a.esign.status(envelopeId)
  if (!status.signatures.some((g) => g.userId === signer.userId && g.role === 'signer')) {
    // "Sign the statement" is a button with no tick: the act records the general consent words,
    // ESIGN_CONSENT (lib/auth/signing-act.ts).
    await a.esign.sign(envelopeId, await signingActOf(signing, 'signer', { documentSha256: put.sha256 }))
  }
  return { id: row.id, sha256: put.sha256, signedBy: signer.userId, signedByName: signer.name, signedAt, validUntil: body.valid_until }
}
