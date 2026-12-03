/* THE FIRST-PARTY E-SIGNATURE (Round 4 · Part 3 · Stage A, lane L5; plan "PART 3", "First-party e-signature" and
   deviation 7 "E-sign has no mock: the first-party implementation is DB-only and deterministic"; ADR-0017 §3
   decision 8; CONNECT LIST row 23, live-ready in stage A).

   `ADAPTER_ESIGN=first_party` chooses it (adapters/index.ts REAL_FACTORIES.ESIGN.first_party), and so does `mock` in dev
   and staging: there is no stand-in left to choose — the old mock (adapters/mock/esign.ts, `mock.esign_*`) is gone, its
   rows copied by migration 1206. `qualified` stays AdapterNotBuiltError (no factory), and so does an envelope whose
   kind is in ESIGN_QUALIFIED_KINDS (empty until counsel, F31): a document that needs a qualified signature is never
   signed the simple way by accident.

   Everything is the application's own database (migration 0053), through four doors:
     · createEnvelope → core.esign_create      the id is uuid v5 of the document and the signers' ids, in the namespace
                                                the mock used (`mock_esign_envelope`), so the ids already stored on
                                                desk.deal / market.buyer_confirmation still name their envelopes;
     · sign           → writeAudit, then core.esign_sign
                                                named-in-this-role and the document sha are checked first (a refused act
                                                writes no audit row), then the audit row `esign.sign` is written and
                                                required (SEC-033: an act that cannot be recorded does not happen), then
                                                the definer records the
                                                act naming that row — as the signing person's own staff-shaped session
                                                (`app.user_id` = the signer; the definer refuses anyone else);
     · decline        → core.esign_decline;
     · status         reads the rows as staff.
   Every call runs on its own transaction, outside the caller's (as the mock's direct connection did): an envelope
   created for a document whose transaction then rolls back is an orphan nobody is named on twice (the id is
   deterministic), never a half-written signature.

   THE CONTRACT (SECURITY-R2 SEC2-005, now SQL): a role group with nobody in it is never satisfied. `signed` needs at
   least one named signer and every one of them signed; `countersigned` needs that and at least one named
   countersigner, every one of them signed. `status().signatures` returns who signed in which role, and the evidence pack
   checks those rows (evidence.ts), never the state alone. `completionSha256` (0053 §3) binds the document and every
   signature; `completionText` below is its TypeScript twin, so a third party can recompute it from the rows. */
import { AdapterNotBuiltError, EsignRefusedError, type EsignRefusalCode } from '@/adapters/errors'
import type { EnvelopeState, Esign, EsignSignature, IsoZ, Signer, SigningAct, SigningRole } from '@/adapters/types'
import { stableId } from '@/lib/ids'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, raw, rows, toIso } from '@/lib/queries/auth/sql'

/** The audit name of a signature (domain/audit/actions.ts). */
export const ESIGN_AUDIT_ACTION = 'esign.sign'

/** The id namespace: unchanged from the mock's, so every stored envelope id keeps its value (plan: "envelope ids keep
 *  their uuid-v5 values"). */
const ENVELOPE_ID_KIND = 'mock_esign_envelope'

/** uuid v5 of the document and the people it names (sorted ids — the order of the list does not make a second one). */
export function envelopeIdFor(sha256: string, signers: readonly Pick<Signer, 'userId'>[]): string {
  return stableId(ENVELOPE_ID_KIND, `${sha256}:${signers.map((s) => s.userId).sort().join(',')}`)
}

/** The kind an envelope is filed under: the caller's, else the title's head before ' · ' (`seller_slice_schedule ·
 *  <listing>` → `seller_slice_schedule`). ESIGN_QUALIFIED_KINDS names kinds. */
export function envelopeKindOf(title: string, kind?: string): string {
  const k = (kind ?? title.split(' · ')[0] ?? '').trim()
  return (k === '' ? 'document' : k).slice(0, 120)
}

/** ESIGN_QUALIFIED_KINDS: comma-separated kinds that need a qualified signature (empty — and unset — until counsel). */
export function qualifiedKinds(env: Readonly<Record<string, string | undefined>> = process.env): ReadonlySet<string> {
  return new Set(
    (env.ESIGN_QUALIFIED_KINDS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s !== ''),
  )
}

/** One signature as the completion text names it. */
export interface CompletionLine {
  role: SigningRole
  userId: string
  consentTextSha256: string
  documentSha256: string
  /** UTC, millisecond precision, `Z` — as Postgres' to_char in 0053 §3 prints it. */
  signedAt: IsoZ
}

/** The canonical text the completion sha256 is taken over — core.esign_completion_text's twin. */
export function completionText(envelopeId: string, documentSha256: string, lines: readonly CompletionLine[]): string {
  const ordered = [...lines].sort((a, b) =>
    a.role === b.role ? (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0) : a.role === 'signer' ? -1 : 1,
  )
  const head = ['esign-completion/v1', `envelope:${envelopeId}`, `document:${documentSha256}`]
  return [...head, ...ordered.map((g) => [g.role, g.userId, g.consentTextSha256, g.documentSha256, g.signedAt].join('|'))].join('\n')
}

/** The database's refusal as EsignRefusedError (`esign_<code>: …`, drizzle may wrap the driver's error as its cause);
 *  anything else stays itself. */
export function esignRefusalOf(e: unknown): EsignRefusedError | null {
  const messages: string[] = []
  let cur: unknown = e
  for (let i = 0; i < 3 && cur && typeof cur === 'object'; i++) {
    const m = (cur as { message?: unknown }).message
    if (typeof m === 'string') messages.push(m)
    cur = (cur as { cause?: unknown }).cause
  }
  for (const m of messages) {
    const hit = /esign_([a-z_]+):\s*([\s\S]*)$/.exec(m)
    if (!hit) continue
    const code = hit[1] as EsignRefusalCode
    const known: readonly EsignRefusalCode[] = ['envelope_unknown', 'envelope_conflict', 'declined', 'complete', 'not_named', 'not_the_signer', 'hash_mismatch', 'audit_missing', 'invalid']
    if (known.includes(code)) return new EsignRefusedError(code, hit[2]?.split('\n')[0])
  }
  return null
}

async function refusing<T>(p: Promise<T>): Promise<T> {
  try {
    return await p
  } catch (e) {
    throw esignRefusalOf(e) ?? e
  }
}

function iso(v: Date | string | null | undefined): IsoZ | undefined {
  return toIso(v) ?? undefined
}

interface EnvelopeRow {
  state: EnvelopeState
  document_sha256: string
  signed_at: Date | string | null
  countersignature_ref: string | null
  completion_sha256: string | null
}

export interface FirstPartyEsignDeps {
  env?: Readonly<Record<string, string | undefined>>
  /** The audit writer (tests stand in for it); lib/queries/auth/audit.ts `writeAudit` otherwise. */
  audit?: typeof writeAudit
}

export function createFirstPartyEsign(deps: FirstPartyEsignDeps = {}): Esign {
  const env = deps.env ?? process.env
  const audit = deps.audit ?? writeAudit

  async function envelope(envelopeId: string): Promise<{ row: EnvelopeRow; signatures: EsignSignature[]; named: EsignSignature[] } | null> {
    return asStaff(null, async (tx) => {
      const found = await rows<EnvelopeRow>(
        tx,
        raw`select state, document_sha256::text as document_sha256, signed_at, countersignature_ref::text as countersignature_ref,
                   completion_sha256::text as completion_sha256
              from core.esign_envelope where id = ${envelopeId}::uuid`,
      )
      if (!found[0]) return null
      const signed = await rows<{ user_id: string; role: SigningRole }>(
        tx,
        raw`select user_id::text as user_id, role from core.esign_signature where envelope_id = ${envelopeId}::uuid order by signed_at, user_id`,
      )
      const named = await rows<{ user_id: string; role: SigningRole }>(
        tx,
        raw`select user_id::text as user_id, role from core.esign_signer where envelope_id = ${envelopeId}::uuid`,
      )
      return {
        row: found[0],
        signatures: signed.map((s) => ({ userId: s.user_id, role: s.role })),
        named: named.map((s) => ({ userId: s.user_id, role: s.role })),
      }
    })
  }

  return {
    async createEnvelope(doc) {
      const kind = envelopeKindOf(doc.title, doc.kind)
      // A kind counsel listed needs a qualified signature: there is no provider yet (F31), so it is refused here rather
      // than signed the simple way.
      if (qualifiedKinds(env).has(kind)) throw new AdapterNotBuiltError('ADAPTER_ESIGN', 'qualified')
      const sha = doc.sha256.trim().toLowerCase()
      const envelopeId = envelopeIdFor(sha, doc.signers)
      const signers = doc.signers.map((s) => ({ userId: s.userId, role: s.role, name: s.name }))
      await refusing(
        asStaff(null, (tx) =>
          rows(tx, raw`select core.esign_create(${envelopeId}::uuid, ${doc.title.slice(0, 300)}, ${kind}, ${sha}, ${JSON.stringify(signers)}::jsonb) as id`),
        ),
      )
      return { envelopeId }
    },

    async status(envelopeId) {
      const found = await envelope(envelopeId)
      if (!found) return { state: 'sent', signatures: [] }
      const { row, signatures } = found
      return {
        state: row.state,
        signedAt: iso(row.signed_at),
        countersignatureRef: row.countersignature_ref?.trim() || undefined,
        completionSha256: row.completion_sha256?.trim() || undefined,
        signatures,
      }
    },

    async sign(envelopeId, act: SigningAct) {
      const found = await envelope(envelopeId)
      if (!found) throw new EsignRefusedError('envelope_unknown', envelopeId)
      if (found.row.state === 'declined') throw new EsignRefusedError('declined', envelopeId)
      // The same person signing again is the same signature: no second audit row, no second act.
      if (found.signatures.some((g) => g.userId === act.userId && g.role === act.role)) {
        const shown = act.documentSha256?.trim().toLowerCase()
        if (shown !== undefined && shown !== found.row.document_sha256.trim()) throw new EsignRefusedError('hash_mismatch', envelopeId)
        return { state: found.row.state as 'sent' | 'signed' | 'countersigned', completionSha256: found.row.completion_sha256?.trim() || undefined }
      }
      const documentSha256 = (act.documentSha256 ?? found.row.document_sha256).trim().toLowerCase()
      // core.esign_sign's own refusals, asked before the audit row is written: a refused act (a stranger, the wrong
      // role, another document) must leave no `esign.sign` row in the append-only chain. The definer still decides.
      if (!found.named.some((g) => g.userId === act.userId && g.role === act.role)) throw new EsignRefusedError('not_named', envelopeId)
      if (documentSha256 !== found.row.document_sha256.trim()) throw new EsignRefusedError('hash_mismatch', envelopeId)

      // SEC-033: the record first. A row that cannot be written throws AuditUnavailable and nothing is signed.
      const auditId = await audit({
        tenantId: act.tenantId,
        actorUserId: act.userId,
        action: ESIGN_AUDIT_ACTION,
        resource: `esign_envelope:${envelopeId}`,
        ip: act.ip,
        meta: { role: act.role, documentSha256, consentTextKey: act.consentTextKey },
        required: true,
      })
      if (!auditId) throw new EsignRefusedError('audit_missing', envelopeId)

      const out = await refusing(
        asStaff(act.userId, (tx) =>
          rows<{ o_state: 'sent' | 'signed' | 'countersigned'; o_completion_sha256: string | null }>(
            tx,
            raw`select o_state, o_completion_sha256 from core.esign_sign(
                  ${envelopeId}::uuid, ${act.userId}::uuid, ${act.role}, ${act.tenantId}::uuid, ${act.ip}::inet, ${act.userAgent},
                  ${act.consentTextKey}, ${act.consentTextSha256}, ${documentSha256}, ${act.sessionSha256},
                  ${act.mfaAt}::timestamptz, ${auditId}::bigint)`,
          ),
        ),
      )
      const r = out[0]
      if (!r) throw new EsignRefusedError('envelope_unknown', envelopeId)
      return { state: r.o_state, completionSha256: r.o_completion_sha256 ?? undefined }
    },

    async decline(envelopeId, reason) {
      await refusing(asStaff(null, (tx) => rows(tx, raw`select core.esign_decline(${envelopeId}::uuid, ${reason}) as state`)))
    },
  }
}
