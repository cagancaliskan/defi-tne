/* The local CsvAdapter contract this package implements — deliberately narrower than the
   one `adapters/types.ts` (P0) declares. Both are named `CsvAdapter` and shaped
   `{ adapter; parse(file, opts) → { rows, header, warnings } }`, but they disagree on what
   `CanonicalRow` IS. See the P4b report §"Requests to other packages" for the full
   writeup; in one line:

   - `adapters/types.ts`'s `CanonicalRow` is a connector-oriented row: `billingClass` is
     REQUIRED (non-null), and it carries `sourceLineId` + `statementVersion` fields that
     exist nowhere in the corpus's own canonical-row definition.
   - The corpus's canonical row (16 §5.2, the ten-column CSV shown verbatim, mirrored by
     P3a as `domain/ingest.CanonicalRow`) has `billing_class: BillingClass | None` —
     nullable is LOAD-BEARING (05 §2.2.3: an Azure/GCP/AWS cost line with no token
     classification is legal and must render as an honest unclassified row, not be dropped
     or mis-tagged as some billing class it is not). It carries no `sourceLineId` /
     `statementVersion` at all — restatement is modelled by `naturalKey` + `compareReload`
     (same key, changed cost/quantity), not by a version field on the row.

   This package's brief (P4b-csv.md) names `domain/ingest` as the `CanonicalRow` owner and
   says to "code against the shape in 16 §5.2" if P3a's module is not there yet — so every
   adapter below targets THAT row, not `adapters/types.ts`'s. `pnpm typecheck` will not
   reconcile the two on its own: whoever wires `CSV_ADAPTERS` into `adapters/index.ts`'s
   `Adapters.csv: Record<string, CsvAdapter>` (P4a, against P0's type) needs either
   `adapters/types.ts`'s `CanonicalRow.billingClass` widened to `BillingClass | null`, or a
   mapping layer at that boundary. Not fixed here — this package does not own
   `adapters/types.ts` or `adapters/index.ts`. */
import type { Decimal } from '@/domain/decimal'
import type { CanonicalRow } from '@/domain/ingest'

export type { CanonicalRow }

/** A row from a gateway export (LiteLLM, OpenRouter — debt-register row 8). The canonical
 *  row plus the two `usage_line` columns a gateway is the only source of (16 §7 +
 *  `served_provider`, `qty_reference`; `lib/actions/register/ingest.ts` `IngestLine` reads
 *  both, and `csvAction` spreads the adapter's row into the line, so they arrive intact):
 *  - `servedProvider`: who served the request behind the gateway, verbatim as the gateway
 *    names it (`custom_llm_provider`, `provider_name`); null when the bucket was served by
 *    more than one, or the export left it empty.
 *  - `qtyReference`: the gateway's own normalised token count, set ONLY when the export
 *    carries it beside the provider's native count (native in `quantity`, always
 *    preferred). Never a recount: nothing here has the request text, so nothing here
 *    tokenises. Neither pinned export carries a second count, so it is null today. */
export type GatewayRow = CanonicalRow & {
  servedProvider: string | null
  qtyReference: Decimal | null
}

export interface CsvParseResult {
  rows: CanonicalRow[]
  header: string[]
  warnings: string[]
}

export interface CsvAdapter {
  readonly adapter: string
  parse(file: Uint8Array, opts: { timezone: string }): CsvParseResult
}
