/* CHUNKED UPLOADS — THE RULES, PURE (Round 4 · Part 3 · Stage A, lane L7; plan deviation 2: "Large uploads: chunked,
   same-origin (≤ 4 MiB parts to our own route handlers, concatenated server-side); CSP unchanged"; ADR-0017 §3
   decision 10; migration 1303).

   Shared by the browser (components/app/chunked-upload.tsx: how to cut the file), the routes (app/api/uploads/**: what
   to accept) and the database (1303's CHECKs say the same numbers; tests/unit/uploads/plan.test.ts holds them equal).
   No I/O, no imports: the client bundle loads this file.

   Why 4 MiB: Vercel refuses a function request body over 4.5 MB, and a part plus its request line and headers must stay
   under that with room to spare. Exactly 4 MiB per part (the last one is what is left), so the server knows each part's
   size from the file's and refuses anything else. */

/** Every part is exactly this many bytes, except the last. 1303's `upload_part_size` CHECK. */
export const UPLOAD_PART_BYTES = 4 * 1024 * 1024

/** The purposes an upload may serve, each with the handler that consumes it and that handler's own cap. */
export const UPLOAD_PURPOSES = {
  /** lib/actions/register/order-form-handler.ts (ORDER_FORM_MAX_BYTES), `register.commitment.write`. */
  order_form: { maxBytes: 25 * 1024 * 1024, permission: 'register.commitment.write' },
  /** lib/actions/register/csv-handler.ts (USAGE_CSV_MAX_BYTES), `register.source.connect`. */
  usage_csv: { maxBytes: 20 * 1024 * 1024, permission: 'register.source.connect' },
} as const

export type UploadPurpose = keyof typeof UPLOAD_PURPOSES

export const UPLOAD_PURPOSE_IDS = Object.keys(UPLOAD_PURPOSES) as UploadPurpose[]

export function isUploadPurpose(v: unknown): v is UploadPurpose {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(UPLOAD_PURPOSES, v)
}

/** How many parts a file of `byteSize` is cut into. */
export function partCountOf(byteSize: number): number {
  return Math.ceil(byteSize / UPLOAD_PART_BYTES)
}

/** The size part `n` (0-based) of a file of `byteSize` must have, or null for a part that does not exist. */
export function partBytesOf(byteSize: number, n: number): number | null {
  const count = partCountOf(byteSize)
  if (!Number.isInteger(n) || n < 0 || n >= count) return null
  return n === count - 1 ? byteSize - UPLOAD_PART_BYTES * (count - 1) : UPLOAD_PART_BYTES
}

/** The byte ranges `[start, end)` the browser slices the file into. */
export function partRanges(byteSize: number): { n: number; start: number; end: number }[] {
  return Array.from({ length: partCountOf(byteSize) }, (_, n) => ({ n, start: n * UPLOAD_PART_BYTES, end: Math.min(byteSize, (n + 1) * UPLOAD_PART_BYTES) }))
}

/** Why a session of this shape is refused before the database is asked, or null. */
export function openRefusal(purpose: unknown, byteSize: unknown): 'upload_purpose_unknown' | 'upload_empty' | 'upload_too_large' | null {
  if (!isUploadPurpose(purpose)) return 'upload_purpose_unknown'
  if (typeof byteSize !== 'number' || !Number.isSafeInteger(byteSize) || byteSize <= 0) return 'upload_empty'
  if (byteSize > UPLOAD_PURPOSES[purpose].maxBytes) return 'upload_too_large'
  return null
}

/** The declared type, as the session stores it: a plain `type/subtype` or `application/octet-stream`. */
export function normaliseMime(v: unknown): string {
  const s = typeof v === 'string' ? v.split(';')[0]!.trim().toLowerCase() : ''
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(s) && s.length <= 100 ? s : 'application/octet-stream'
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function isUploadId(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v)
}
