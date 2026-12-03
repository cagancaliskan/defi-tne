/* POST /[locale]/register/usage-csv — a usage CSV, stored and validated (16 §5.1–§5.3; Round 4 ·
   Part 2, debt #56; SECURITY-R2 SEC2-021, the durable half of PR-01).

   WHY A HANDLER AND NOT AN ACTION. A Server Action's body is parsed by Next before any line of
   ours runs, under one global limit, and that limit had to be 26 MB while this upload rode in
   `csvAction` — for every action on every page, the signed-out ones included. A route handler
   reads its own body, so it asks who is asking FIRST and reads a byte only for a seat that may
   connect a source. With this and the Order Form (order-form-handler.ts) both handlers, Next's two
   body limits are back to 2 MB (next.config.ts). The LOAD step stays the Server Action
   `csvAction` (lib/actions/register/csv.ts): it names the stored file by its fingerprint and
   carries no file, so it is a small body.

   The route file is a one-line re-export of `POST`, as the Order Form's is. Not "use server": a
   route handler, never an action. In this order:
     1. the origin (403 `cross_origin`) — before the session is read;
     2. a session (401), a customer organisation and `register.source.connect` (403 — the hold, the
        permission or the impersonation, with the guards' own codes and one audit row) — BEFORE the
        body is touched;
     3. the declared length (413) and the body type (415 unless multipart) — still unread;
     4. the body, streamed and CAPPED at USAGE_CSV_BODY_LIMIT whatever the length header claimed
        (413) (lib/http/action-body-cap.ts `readCapped`);
     5. the fields (the adapter the person CHOSE — 16 §5.2, no sniffing — and the stated invoice)
        and one non-empty `file` part no larger than USAGE_CSV_MAX_BYTES;
     6. stored content-addressed (`tenant/<id>/usage-csv/<sha256>`, the BlobStore), parsed by the
        chosen adapter and gated by checks 1–10 in order (`checkUsageCsv`, shared with the load
        step). Nothing is loaded;
     7. the REQUIRED `register.csv.validate` row; a validation the chain cannot record hands back
        nothing (503);
     8. the answer. To a `fetch` that accepts JSON: the RegisterState the form renders —
        `ok('csv_validated', sha256, <CsvResult JSON>)`, or `refused`/`invalid` with the status.
        To a post made without JavaScript: 303 back to the upload sheet with `?csvFile=<sha256>`
        and the choices made (`csvAdapter`, `csvTotal`, `csvCurrency`), where the form offers Load
        for that file; a refusal goes back with `?csvRefused=<code>`, a rejected field with
        `?csvInvalid=<field>`. The load re-validates either way (a preview is not a pass).

   A refused file says `csv_unreadable` (its sentence is the register's: "The chosen adapter could
   not read this file."), with the reason — too large, not multipart, no file — in the detail.

   A CHUNKED UPLOAD (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 10). A file over Vercel's 4.5 MB request
   cap cannot arrive in one body, so with JavaScript the browser sends it first in 4 MiB parts to /api/uploads
   (components/app/chunked-upload.tsx, lib/uploads) and then posts the choices with `uploadId` in place of `file`.
   Step 5 consumes that session — this person's, purpose `usage_csv`, complete, once — and the concatenated bytes are
   stored, parsed and checked exactly as a file posted whole. A session that cannot be used is `csv_unreadable` with the
   upload's own code (`upload_expired`, `upload_incomplete`, …) in the detail and its status. */
import { z } from 'zod'

import { adapters } from '@/adapters'
import type { Decimal } from '@/domain/decimal'
import { dec } from '@/domain/decimal'
import { naturalKey, validate, type ValidationCheck } from '@/domain/ingest'
import { getPathname } from '@/i18n/navigation'
import { defaultLocale, locales, type Locale } from '@/i18n/routing'
import { loadIngestContext, type IngestLine } from '@/lib/actions/register/ingest'
import { CSV_ADAPTER_HEADERS, type CsvResult } from '@/lib/actions/register/csv-adapters'
import { assert, permissionRefusal } from '@/lib/auth/access'
import { handlerAuditMeta, type HandlerAuditDetail } from '@/lib/auth/handler-audit'
import { activeTenant, getSession, NotPermitted, type AppSession, type TenantContext } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { BodyTooLarge, crossOrigin, declaredBodyLength, readCapped } from '@/lib/http/action-body-cap'
import { log } from '@/lib/log'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asRegisterTenant } from '@/lib/queries/register/sql'
import { withQuery } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import { isUploadId } from '@/lib/uploads/plan'
import { consumeUpload, refusalOf, UPLOAD_REFUSAL_STATUS } from '@/lib/uploads/sessions'
import { invalid, ok, refused, type RegisterState } from '@/components/register/action-state'
import type { RegisterRefusalCode } from '@/components/register/refusals'

/** 16 §5.1: "email us your last six months" — a generous but finite ceiling for one file. */
export const USAGE_CSV_MAX_BYTES = 20 * 1024 * 1024

/** The multipart framing around the one file: boundaries, part headers and the small fields. */
export const MULTIPART_ALLOWANCE = 64 * 1024

/** The most this handler ever reads from one request body. */
export const USAGE_CSV_BODY_LIMIT = USAGE_CSV_MAX_BYTES + MULTIPART_ALLOWANCE

const PERMISSION = 'register.source.connect' as const
const ACTION = 'register.csv.validate'
const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

export type CsvAdapterId = keyof typeof CSV_ADAPTER_HEADERS
const ADAPTER_IDS = Object.keys(CSV_ADAPTER_HEADERS) as [CsvAdapterId, ...CsvAdapterId[]]

/** The choices that travel with a file: the adapter (chosen, never sniffed) and the stated
 *  invoice total for the month (check 10). Shared with the load step's input. */
export const CsvChoices = z.object({
  adapter: z.enum(ADAPTER_IDS),
  statedTotal: z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d+)?$/)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  statedCurrency: z.enum(['USD', 'TRY']).default('USD'),
})

export type StatedInvoice = { total: Decimal; currency: 'USD' | 'TRY' } | null

export function statedOf(choices: { statedTotal?: string; statedCurrency: 'USD' | 'TRY' }): StatedInvoice {
  return choices.statedTotal ? { total: dec(choices.statedTotal), currency: choices.statedCurrency } : null
}

export type CsvChecked = {
  lines: IngestLine[]
  warnings: string[]
  checks: ValidationCheck[]
  /** A hard check before 10 failed: nothing may be loaded. */
  blockedBeforeTen: boolean
  /** Any hard check failed (10 included). */
  blocked: boolean
  schema: { name: CsvAdapterId; header: readonly string[]; timezone: 'UTC' }
}

function headerOf(bytes: Uint8Array): string[] {
  const text = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '')
  const first = text.split(/\r?\n/, 1)[0] ?? ''
  return first.split(',').map((h) => h.trim().replace(/^"|"$/g, ''))
}

/** The file parsed by the CHOSEN adapter and gated by checks 1–10 in order (16 §5.2–§5.3). The
 *  validate step (this handler) and the load step (`csvAction`) both run exactly this. */
export async function checkUsageCsv(tenant: TenantContext, adapterId: CsvAdapterId, bytes: Uint8Array, stated: StatedInvoice): Promise<CsvChecked> {
  const csv = (await adapters()).csv[adapterId]
  const expectedHeader = CSV_ADAPTER_HEADERS[adapterId]
  const schema = { name: adapterId, header: expectedHeader, timezone: 'UTC' as const }
  const today = clock().today()

  let lines: IngestLine[] = []
  let warnings: string[] = []
  let checks: ValidationCheck[]
  let parseError: string | null = null
  try {
    const parsed = csv.parse(bytes, { timezone: 'UTC' })
    warnings = parsed.warnings
    lines = parsed.rows.map((r) => ({ ...r, sourceLineId: naturalKey(r), statementVersion: 1 }))
  } catch (e) {
    parseError = e instanceof Error ? e.message : String(e)
  }

  if (parseError !== null) {
    // The adapter refused the file. Report it where the corpus puts it: check 1 when the header
    // is wrong, check 4 otherwise — every other check has nothing to run on.
    checks = validate([], schema, { today, header: headerOf(bytes), pricePoints: new Set(), statedInvoice: undefined }).checks
    const headerOk = checks.find((c) => c.n === 1)?.passed ?? false
    if (headerOk) {
      const four = checks.find((c) => c.n === 4)
      if (four) Object.assign(four, { passed: false, detail: parseError.slice(0, 400) })
    }
  } else {
    const ctx = await asRegisterTenant(tenant, (tx) => loadIngestContext(tx, tenant.tenantId, today))
    checks = validate(
      lines.map((l) => ({ occurred_on: l.occurredOn, provider: l.provider, account_ref: l.accountRef, project_ref: l.projectRef, model: l.model, billing_class: l.billingClass, quantity: l.quantity.toString(), unit: l.unit, cost: l.cost.toString(), currency: l.currency })),
      schema,
      { today, header: expectedHeader, pricePoints: ctx.resolvableModels, statedInvoice: stated ?? undefined },
    ).checks
  }
  return {
    lines,
    warnings,
    checks,
    blockedBeforeTen: checks.some((c) => c.level === 'hard' && !c.passed && c.n !== 10),
    blocked: checks.some((c) => c.level === 'hard' && !c.passed),
    schema,
  }
}

// ── the handler ──────────────────────────────────────────────────────────────────────────────

/** `fetch` asks for JSON; a form posted without JavaScript asks for a page. */
function wantsJson(req: Request): boolean {
  return (req.headers.get('accept') ?? '').toLowerCase().includes('application/json')
}

/** The upload sheet a no-JavaScript post came from, with what this answer hands back to it. */
function sheetPath(locale: Locale, query: Record<string, string | undefined>): string {
  return getPathname({ locale, href: withQuery(settingsHref('connections', { sheet: 'upload' }), query) })
}

function json(status: number, body: RegisterState): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...NO_STORE, 'Content-Type': 'application/json; charset=utf-8' } })
}

function seeOther(location: string): Response {
  return new Response(null, { status: 303, headers: { ...NO_STORE, Location: location } })
}

/** A refused file: the RegisterState and its status to `fetch`, or back to the sheet. */
function refuseFile(req: Request, locale: Locale, code: RegisterRefusalCode, status: 413 | 415 | 422, detail: string): Response {
  return wantsJson(req) ? json(status, refused(code, undefined, detail)) : seeOther(sheetPath(locale, { csvRefused: code }))
}

/** The one row a validation writes: its outcome, on the stored file when there is one. */
function writeRow(session: AppSession, resource: string | undefined, meta: HandlerAuditDetail, required = false): Promise<string | null> {
  return writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action: ACTION,
    resource,
    ip: session.ip,
    meta: handlerAuditMeta(session, meta),
    required,
  })
}

/** By code, not `instanceof` (`AuditUnavailable`): a test that replaces the audit module still
 *  reaches this branch. */
function isAuditUnavailable(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'audit_unavailable'
}

export async function POST(req: Request, { params }: { params: Promise<{ locale: string }> }): Promise<Response> {
  const { locale: asked } = await params
  const locale: Locale = (locales as readonly string[]).includes(asked) ? (asked as Locale) : defaultLocale

  // 1–2. Who is asking, before a byte of the body.
  if (crossOrigin(req)) return new Response('cross_origin', { status: 403, headers: NO_STORE })
  const session = await getSession()
  if (!session) return new Response('not_signed_in', { status: 401, headers: NO_STORE })
  const tenant = session.orgType === 'customer' ? activeTenant(session) : null
  if (!tenant) return new Response('permission_denied', { status: 403, headers: NO_STORE })
  try {
    assert(session, PERMISSION)
  } catch (e) {
    if (!(e instanceof NotPermitted)) throw e
    // The hold, the missing verb, or the impersonation — the guards' codes and their row.
    const r = permissionRefusal(session, e.code, PERMISSION)
    await writeRow(session, undefined, r.meta)
    return new Response(r.code, { status: 403, headers: NO_STORE })
  }

  // 3. What it says it is, still before reading it.
  const declared = declaredBodyLength(req)
  if (declared !== null && declared > USAGE_CSV_BODY_LIMIT) return refuseFile(req, locale, 'csv_unreadable', 413, 'file too large')
  const type = req.headers.get('content-type') ?? ''
  if (!type.trim().toLowerCase().startsWith('multipart/form-data')) return refuseFile(req, locale, 'csv_unreadable', 415, 'not a form upload')

  // 4. The body, capped as it streams.
  let body: Uint8Array<ArrayBuffer>
  try {
    body = await readCapped(req.body, USAGE_CSV_BODY_LIMIT)
  } catch (e) {
    if (e instanceof BodyTooLarge) return refuseFile(req, locale, 'csv_unreadable', 413, 'file too large')
    throw e
  }
  let form: FormData
  try {
    form = await new Response(body, { headers: { 'Content-Type': type } }).formData()
  } catch {
    return refuseFile(req, locale, 'csv_unreadable', 415, 'not a form upload')
  }

  // 5. The choices, then one file under the cap.
  const field = (k: string): string | undefined => {
    const v = form.get(k)
    return typeof v === 'string' ? v : undefined
  }
  const parsed = CsvChoices.safeParse({ adapter: field('adapter'), statedTotal: field('statedTotal'), statedCurrency: field('statedCurrency') || undefined })
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const name = issue.path.join('.') || '_'
      if (!(name in fields)) fields[name] = issue.message
    }
    if (wantsJson(req)) return json(422, invalid(fields))
    return seeOther(sheetPath(locale, { csvInvalid: Object.keys(fields)[0] }))
  }
  const choices = parsed.data
  let bytes: Uint8Array
  const uploadId = form.get('uploadId')
  if (typeof uploadId === 'string' && uploadId !== '') {
    // The file arrived in parts (lib/uploads): consume the person's own complete session, once.
    if (!isUploadId(uploadId)) return json(404, refused('csv_unreadable', undefined, 'upload_not_found'))
    try {
      bytes = (await consumeUpload(tenant, uploadId, 'usage_csv')).bytes
    } catch (e) {
      const r = refusalOf(e)
      if (!r) throw e
      return json(UPLOAD_REFUSAL_STATUS[r.code], refused('csv_unreadable', undefined, r.code))
    }
    if (bytes.byteLength > USAGE_CSV_MAX_BYTES) return refuseFile(req, locale, 'csv_unreadable', 413, 'file too large')
  } else {
    const file = form.get('file')
    if (file === null || typeof file === 'string' || file.size === 0) return refuseFile(req, locale, 'csv_unreadable', 415, 'no file')
    if (file.size > USAGE_CSV_MAX_BYTES) return refuseFile(req, locale, 'csv_unreadable', 413, 'file too large')
    bytes = new Uint8Array(await file.arrayBuffer())
  }

  // 6. Stored by its hash, then read by the chosen adapter and checked. Nothing is loaded.
  const put = await (await adapters()).blobs.put(`tenant/${tenant.tenantId}/usage-csv`, bytes, 'text/csv')
  const checked = await checkUsageCsv(tenant, choices.adapter, bytes, statedOf(choices))
  const result: CsvResult = {
    step: 'validate',
    adapter: choices.adapter,
    storageKey: put.storageKey,
    sha256: put.sha256,
    rowsIn: checked.lines.length,
    blocked: checked.blocked,
    checks: checked.checks,
    warnings: checked.warnings,
  }

  // 7. Recorded, or not handed back.
  try {
    await writeRow(session, `blob:${put.sha256}`, { outcome: 'ok', adapter: choices.adapter, rows: checked.lines.length, blocked: checked.blocked, byte_size: put.byteSize }, true)
  } catch (e) {
    if (!isAuditUnavailable(e)) throw e
    log.error('register.csv.validate_unrecorded', { sha256: put.sha256 })
    return new Response('audit_unavailable', { status: 503, headers: NO_STORE })
  }

  // 8. The report, to the script or back to the sheet.
  if (wantsJson(req)) return json(200, ok('csv_validated', put.sha256, JSON.stringify(result)))
  return seeOther(sheetPath(locale, { csvFile: put.sha256, csvAdapter: choices.adapter, csvTotal: choices.statedTotal, csvCurrency: choices.statedTotal ? choices.statedCurrency : undefined }))
}
