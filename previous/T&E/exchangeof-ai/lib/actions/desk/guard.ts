/* The shape every Desk Server Action is built on — the same five-part discipline as
   lib/actions/auth/guard.ts (P2), which this package may not hand-edit: guard first line,
   zod boundary, idempotency key, one audit_event, refusal ≠ error. `writeAudit` and
   `withIdempotency` are P2's exported, provider-agnostic primitives (no auth-specific
   assumption in either) and are reused rather than duplicated — the codebase's own
   convention (P1's withSession, P0's clock, are consumed the same way by every package).

   This module is NOT "use server": it exports types and a helper. */
import type { z } from 'zod'

import { assert, permissionRefusal } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { isStepUpRequired, stepUpFresh, STEP_UP_REQUIRED } from '@/lib/auth/step-up'
import { NotPermitted, NotSignedIn, requireSession, type AppSession } from '@/lib/auth/session'
import { failed, invalid, ok, refused, type DeskActionState, type SubmittedValues } from '@/components/desk/action-state'
import type { DeskRefusalCode } from '@/components/desk/refusals'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { withIdempotency } from '@/lib/queries/auth/idempotency'
import { raw, rows, type Tx } from '@/lib/queries/desk/sql'

/* The refusals SECURITY-R1 added to this area (SEC-006 two people behind an authority, SEC-009
   delta invoicing, the frozen baseline, a second person behind a recovery). Their sentences are
   `desk.refusals.<code>`; the catalogue that carries their corpus rule is components/desk/
   refusals.ts, which Wave 1 owns while this lands — until it lists them, a refusal still
   renders through `anyRefusalRule`'s fallback, and this union keeps the type honest rather
   than casting to a code the catalogue does not have yet. `consent_needs_document` is the
   Transfers core's own code (lib/actions/transfers), refused here before the core is called. */
export type DeskIntegrityRefusalCode =
  | 'authority_second_person'
  | 'authority_evidence_required'
  | 'invoice_nothing_new'
  | 'baseline_frozen'
  | 'recovery_second_person'
  | 'recovery_currency_mismatch'
  | 'evidence_too_large'
  | 'consent_needs_document'
  // Fix round (verifier 2 #4, #6): an invoice in another currency than the fee needs a dated
  // rate; a desk-recorded provider refusal needs a second person like a consent does.
  | 'fx_rate_missing'
  | 'second_person_required'
  | 'refusal_needs_document'
  // SECURITY-R2 SEC2-003: the confirmer of a consent authority opens its evidence first, and
  // confirms the entry it was shown — not one edited since.
  | 'evidence_not_opened'
  | 'authority_changed'
  // SECURITY-R2 SEC2-025: a staff act that moves money or verifies asks for a fresh step-up
  // (`stepUp: true` below; SEC-011's ten minutes, lib/auth/step-up.ts).
  | typeof STEP_UP_REQUIRED

export class Refused extends Error {
  readonly code: DeskRefusalCode | DeskIntegrityRefusalCode
  readonly detail?: string
  constructor(code: DeskRefusalCode | DeskIntegrityRefusalCode, detail?: string) {
    super(code)
    this.name = 'Refused'
    this.code = code
    this.detail = detail
  }
}

export type Handler<TInput, TOut> = (ctx: {
  session: AppSession
  input: TInput
  audit: (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) => Promise<string | null>
}) => Promise<TOut>

export type GuardOptions<TSchema extends z.ZodType> = {
  action: string
  permission: Permission | null
  schema: TSchema
  form: FormData
  requireIdempotencyKey?: boolean
  resource?: string
  /** SECURITY-R2 SEC2-025: the act moves money or verifies — recording a provider's consent or an
   *  execution, confirming a consent authority or a recovery, issuing an invoice — so the session
   *  must have confirmed it is its person in the last ten minutes (SEC-011, lib/auth/step-up.ts).
   *  Checked after the permission and before the handler: refused `step_up_required` with a row,
   *  and the form links to `/account/confirm?next=<this page>` (hand-off H-8). An impersonated
   *  session is never fresh. */
  stepUp?: boolean
}

function formToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of form.entries()) {
    if (typeof v !== 'string') continue
    const prior = out[k]
    if (prior === undefined) out[k] = v
    else if (Array.isArray(prior)) prior.push(v)
    else out[k] = [prior, v]
  }
  return out
}

/* The submitted values, ready to hand back to the form that sent them (see
   components/desk/action-state.ts). Strings only — a repeated field arrives as an array and
   no desk control renders one — and never the idempotency key, which the wrapper re-mints
   for the next intent and must not be pinned to the old one. */
function echoable(raw: Record<string, unknown>): SubmittedValues {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'idempotencyKey') continue
    if (typeof v === 'string') out[k] = v
  }
  return out
}

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const path = issue.path.join('.') || '_'
    if (!(path in out)) out[path] = issue.message
  }
  return out
}

/* AN IMPERSONATION IS NEVER RECORDED AS THE PERSON'S OWN ACT (Wave 0 round 3, verdict2-0 #2).
   An impersonated session carries the id of the person being impersonated, so every row it
   wrote read as theirs alone. Every row this wrapper writes for one — the handler's step rows,
   the outcome, a refusal, an error — carries `impersonatedBy`, set last so no handler detail
   overwrites it. A session that is the person's own writes exactly the detail it always did.
   The same stamp is in every area's guard (lib/actions/auth/guard.ts has the long form). */
function stamped(session: AppSession, meta: Record<string, string | number | boolean | null> | undefined): Record<string, string | number | boolean | null> | undefined {
  const by = session.impersonatedBy ?? null
  return by === null ? meta : { ...(meta ?? {}), impersonatedBy: by }
}

/* A HELD WRITE UNDER IMPERSONATION IS `impersonation_refused`, NOT `permission_denied` (Wave 0
   round 4, verdict3-0 #6). `assert` (lib/auth/access.ts) refuses an impersonated session every
   verb that is not a read, with its own code; `permissionRefusal` turns either code into the
   state, the detail and the audit row every area's guard writes the same way. A NotPermitted a
   handler throws goes the same way, with its row — it used to come back with no row at all. */
async function refuseNotPermitted(session: AppSession, thrownCode: string, permission: Permission | null, ctx: { action: string; resource?: string; values: SubmittedValues }): Promise<DeskActionState> {
  const r = permissionRefusal(session, thrownCode, permission)
  const ref = await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: ctx.action,
    resource: ctx.resource,
    ip: session.ip,
    meta: stamped(session, r.meta),
  })
  return refused(r.code, ref ?? undefined, r.detail, ctx.values)
}

export async function guarded<TSchema extends z.ZodType>(
  opts: GuardOptions<TSchema>,
  handler: Handler<z.output<TSchema>, DeskActionState>,
): Promise<DeskActionState> {
  const raw = formToObject(opts.form)
  const values = echoable(raw)
  const parsed = opts.schema.safeParse(raw)
  if (!parsed.success) return invalid(fieldErrors(parsed.error), values)
  const input = parsed.data as z.output<TSchema> & { idempotencyKey?: string }

  if (opts.requireIdempotencyKey !== false && !input.idempotencyKey) {
    log.error('desk.action.missing_idempotency_key', { action: opts.action })
    return failed('missing_idempotency_key', undefined, values)
  }

  let session: AppSession
  try {
    session = await requireSession()
  } catch (e) {
    if (e instanceof NotSignedIn) return failed('not_signed_in', undefined, values)
    throw e
  }

  try {
    if (opts.permission) assert(session, opts.permission)
  } catch (e) {
    if (e instanceof NotPermitted) return refuseNotPermitted(session, e.code, opts.permission, { action: opts.action, resource: opts.resource, values })
    throw e
  }

  if (opts.stepUp && !stepUpFresh(session)) return refuseStepUp(session, { action: opts.action, resource: opts.resource, values })

  const audit = (action: string, resource?: string, meta?: Record<string, string | number | boolean | null>) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, action, resource, ip: session.ip, meta: stamped(session, meta) })

  try {
    const key = input.idempotencyKey ?? `${opts.action}:${session.userId}:${session.sessionId}`
    const { value, replayed } = await withIdempotency(key, opts.action, () => handler({ session, input, audit }), { id: session.organizationId ?? session.userId, tenantId: session.organizationId })
    if (!replayed) await audit(opts.action, opts.resource, { outcome: value.status })
    return value
  } catch (e) {
    return await toState(e, { action: opts.action, resource: opts.resource, session, values })
  }
}

/* The step-up refusal (SEC-011's shape, as every area's guard writes it): the reason, and whether
   the session had ever confirmed — never the stamp itself. */
async function refuseStepUp(session: AppSession, ctx: { action: string; resource?: string; values: SubmittedValues }): Promise<DeskActionState> {
  const ref = await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: ctx.action,
    resource: ctx.resource,
    ip: session.ip,
    meta: stamped(session, { outcome: 'refused', reason: 'step_up_required', confirmedBefore: Boolean(session.stepUpAt) }),
  })
  return refused(STEP_UP_REQUIRED, ref ?? undefined, undefined, ctx.values)
}

async function toState(e: unknown, ctx: { action: string; resource?: string; session: AppSession; values: SubmittedValues }): Promise<DeskActionState> {
  if (e instanceof Refused) {
    const ref = await writeAudit({
      tenantId: ctx.session.organizationId,
      actorUserId: ctx.session.userId,
      action: ctx.action,
      resource: ctx.resource,
      ip: ctx.session.ip,
      meta: stamped(ctx.session, { outcome: 'refused', reason: e.code }),
    })
    return refused(e.code, ref ?? undefined, e.detail, ctx.values)
  }
  // A handler that calls `requireStepUp` itself gets the step-up refusal, not the generic one.
  if (isStepUpRequired(e)) return refuseStepUp(ctx.session, ctx)
  if (e instanceof NotPermitted) return refuseNotPermitted(ctx.session, e.code, null, ctx)
  if (e instanceof NotSignedIn) return failed('not_signed_in', undefined, ctx.values)

  const ref = await writeAudit({
    tenantId: ctx.session.organizationId,
    actorUserId: ctx.session.userId,
    action: ctx.action,
    resource: ctx.resource,
    ip: ctx.session.ip,
    meta: stamped(ctx.session, { outcome: 'error' }),
  })
  log.error('desk.action.failed', { action: ctx.action, resource: ctx.resource, ref, error: e })
  return failed('action_failed', ref ?? undefined, ctx.values)
}

/* WHAT THE DATABASE REFUSED BY NAME. The 0304 triggers hold the same rules as the actions and
   raise `<code>: <sentence>`; when a race gets past the action's own check, the trigger's
   refusal comes back as that code, not as "something went wrong". The driver's error may
   arrive wrapped (drizzle keeps the Postgres error as `cause`), so both are read. */
function pgErrors(e: unknown): { code?: string; message?: string }[] {
  const out: { code?: string; message?: string }[] = []
  for (const err of [e, typeof e === 'object' && e !== null ? (e as { cause?: unknown }).cause : undefined]) {
    if (typeof err === 'object' && err !== null) out.push(err as { code?: string; message?: string })
  }
  return out
}

export function dbRefusal(e: unknown, codes: readonly DeskIntegrityRefusalCode[]): Refused | null {
  for (const err of pgErrors(e)) {
    const message = typeof err.message === 'string' ? err.message : ''
    const hit = codes.find((c) => message.startsWith(`${c}:`))
    if (hit) return new Refused(hit)
  }
  return null
}

/** SQLSTATE 23505 — a UNIQUE constraint said no. */
export function isUniqueViolation(e: unknown): boolean {
  return pgErrors(e).some((err) => err.code === '23505')
}

/* A DOCUMENT FROM THE FORM. The zod boundary above reads strings only; a desk form that
   carries the provider's written consent or the evidence behind a consent authority sends a
   File, which the action takes from the FormData itself through this. An empty file input
   arrives as a zero-byte File and counts as nothing sent.

   The cap sits UNDER Next's 2 MB body limits (next.config.ts, lib/http/action-body-cap.ts
   ACTION_BODY_LIMIT): this document reaches the action inside a Server Action's multipart body,
   and a body over 2 MB is refused by Next — or cut short by the proxy's buffer — before the
   action can say `evidence_too_large`. 1900 KiB leaves the form's other fields ~150 KiB.
   tests/actions/register/usage-csv-handler.test.ts holds the two together. */
export const MAX_DESK_DOCUMENT_BYTES = 1900 * 1024

export function uploadedFile(form: FormData, name: string): File | null {
  const v = form.get(name)
  return v instanceof File && v.size > 0 ? v : null
}

/** Stores the bytes and records them as a hashed `core.document` in the same transaction as
 *  the row that points at it. Refuses above `MAX_DESK_DOCUMENT_BYTES`. */
export async function storeDeskDocument(
  tx: Tx,
  doc: { file: File; tenantId: string | null; kind: string; uploadedBy: string; keyPrefix: string },
): Promise<{ id: string; sha256: string }> {
  if (doc.file.size > MAX_DESK_DOCUMENT_BYTES) throw new Refused('evidence_too_large')
  const bytes = new Uint8Array(await doc.file.arrayBuffer())
  const mime = doc.file.type || 'application/octet-stream'
  // Loaded on use: the adapter bundle is heavy, and this module is imported by every desk
  // action and by guard-level tests that never store a document.
  const { adapters } = await import('@/adapters')
  const blob = await (await adapters()).blobs.put(doc.keyPrefix, bytes, mime)
  const row = await rows<{ id: string }>(
    tx,
    raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
          values (${doc.tenantId}::uuid, ${doc.kind}, ${blob.storageKey}, ${blob.sha256}, ${blob.byteSize}, ${mime}, ${doc.uploadedBy}::uuid)
          returning id::text`,
  )
  return { id: row[0].id, sha256: blob.sha256 }
}

export { ok, refused, failed, invalid }
