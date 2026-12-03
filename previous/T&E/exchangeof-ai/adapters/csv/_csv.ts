/* Shared CSV mechanics for every adapter in this directory — decoding, header extraction,
   record parsing, and the header-match gate (16 §5.3 check 1: "Header matches the
   adapter's expected schema exactly" — Hard). Internal to this package; nothing outside
   `adapters/csv/**` imports from here.

   `Number(` and `parseFloat(` are banned by `pnpm lint:fmt` everywhere under `adapters/`
   (money-path scope) even though this file only ever parses token/unit COUNTS, never
   money — money always goes through `domain/decimal`'s `Decimal`. `parseInt` is not
   banned and is what `parseCount` uses. */
import { parse } from 'csv-parse/sync'

/* SECURITY-R1 SEC-038: no single record may exceed 64 KiB. A usage export's widest real row
   (an Azure line with a full resource id) is a few hundred characters; without a cap one crafted
   cell near the upload limit was parsed, and then matched, in one synchronous call on the
   shared server. csv-parse counts characters and throws CSV_MAX_RECORD_SIZE, which the adapter
   reports as a parse failure (check 4) rather than a crash. */
export const MAX_RECORD_SIZE = 64 * 1024

/** Decode file bytes as UTF-8, tolerant of a BOM (Excel exports commonly carry one). */
export function decodeCsvBytes(file: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(file)
}

/** The literal header row, in order, exactly as the file has it — quote-aware so a header
 *  cell containing a comma is not mis-split. */
export function readHeaderRow(text: string): string[] {
  const rows = parse(text, { to: 1, columns: false, skip_empty_lines: true, bom: true, max_record_size: MAX_RECORD_SIZE }) as string[][]
  return rows[0] ?? []
}

/** Every data row as a plain object keyed by the header. */
export function readRecords(text: string): Record<string, string>[] {
  return parse(text, { columns: true, skip_empty_lines: true, bom: true, trim: false, max_record_size: MAX_RECORD_SIZE }) as Record<string, string>[]
}

/** Check 1 (16 §5.3): header matches the adapter's own declared schema, in order, exactly.
 *  Hard — a header mismatch throws rather than degrading into a best-effort guess: "16
 *  §5.2: Adapter selection is manual... No sniffing, no auto-detect — guessing wrong about
 *  which column is cost is exactly the failure you cannot detect downstream." */
export function requireExactHeader(actual: readonly string[], expected: readonly string[], adapterId: string): void {
  const matches = actual.length === expected.length && actual.every((col, i) => col === expected[i])
  if (!matches) {
    throw new Error(
      `${adapterId}: header mismatch — expected [${expected.join(',')}], got [${actual.join(',')}]. ` +
        'Adapter selection is manual and the header must match exactly (16 §5.2); pick a different adapter or fix the export.',
    )
  }
}

/** `''` from an empty CSV cell means "absent", never the literal string `""` — normalise
 *  before it reaches a nullable canonical field (`project_ref` / `model` / `billing_class`,
 *  16 §5.2). */
export function emptyToNull(v: string | undefined): string | null {
  const t = (v ?? '').trim()
  return t.length > 0 ? t : null
}

/** Strict integer parse for a token/unit COUNT column — never a money column (those are
 *  `Decimal` via `domain/decimal`, never `parseInt`/`Number`). Throws on anything that is
 *  not a clean integer string, including empty — a malformed count is a hard parse
 *  failure, not a silent zero. */
export function parseCount(v: string | undefined, column: string, adapterId: string): number {
  const t = (v ?? '').trim()
  if (!/^-?\d+$/.test(t)) throw new Error(`${adapterId}: ${column} is not an integer: ${JSON.stringify(v)}`)
  return parseInt(t, 10)
}

/** `occurred_on` from an ISO-8601 timestamp column (`2026-08-14T00:00:00Z`): the date part
 *  only, validated as a real calendar date by the caller. No `Date` object anywhere
 *  (Invariant 9) — this is a string split, not a parse-and-reformat. */
export function dateOnlyFromTimestamp(isoTimestamp: string): string {
  return isoTimestamp.split('T')[0] ?? isoTimestamp
}
