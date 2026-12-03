/* The admin area's and the Regulator's CSV files (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md
   §6.8, §6.12). The machine form of exactly what a view shows, from the view's own read:

     · columns are codes, identical in both locales (CLAUDE.md rule 10), and every value is the
       database's own — an enum code, an id, an ISO instant, a count as its digits;
     · every cell goes through fmt-v0's `csvEscape` (RFC 4180 quoting, formula neutralising,
       SEC-046);
     · `observed_at` is the business clock's instant, and the file is named for the business day
       (lib/clock.ts — never the wall clock);
     · a list is refused LOUDLY: an unknown or repeated `view` is a 400 naming the parameter, never
       another view's rows under this one's name (the Market export's rule). */
import { clock } from '@/lib/clock'
import { csvEscape } from '@/lib/fmt/fmt-v0'

export const NO_STORE = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }

/** One CSV document: the header row, then each row, CRLF-terminated (RFC 4180). */
export function csvOf(header: readonly string[], rows: readonly (readonly (string | null)[])[]): string {
  const line = (cells: readonly (string | null)[]) => cells.map((c) => csvEscape(c)).join(',')
  return [line(header), ...rows.map(line)].map((l) => `${l}\r\n`).join('')
}

/** The file, named `<name>-<business day>.csv`, never cached. */
export function csvResponse(name: string, body: string): Response {
  return new Response(body, {
    headers: {
      ...NO_STORE,
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${name}-${clock().today()}.csv"`,
    },
  })
}

/** A refusal a script can read: the status and the bare code. */
export function refuse(status: number, code: string): Response {
  return new Response(`${code}\n`, { status, headers: { ...NO_STORE, 'content-type': 'text/plain; charset=utf-8' } })
}

/** The one value of `key`: undefined when absent, null when repeated. */
export function single(params: URLSearchParams, key: string): string | null | undefined {
  const all = params.getAll(key)
  if (all.length === 0) return undefined
  return all.length === 1 ? all[0] : null
}
