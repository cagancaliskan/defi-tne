/* The five provider connectors (PRD §2.2.1), as fixture readers.

   Everything a real connector would do over the network this one does against a committed
   CSV — but the SHAPE is the real shape, because the shape is what the product has to be
   honest about:

     · `probeScopes` reads the secret through `SecretStore.withSecret` and classifies the
       VALUE. A `sk-write-…` is write-capable and a `sk-ant-api03-…`/`sk-proj-…` is a
       request-path key; both are refused at the door (Invariant 1 / 16, 16 §10.3) and the
       connect flow logs the prefix to `register.connector_refusal`, never the value.
     · `fetchWindow` returns the highest statement version for the window, so a restated
       month changes the ingest idempotency key `(source, source_line_id, statement_version)`
       rather than updating a row (PRD §2.2.2 — never UPDATE a raw row).
     · `earliestAvailable` is a real answer for GCP: the detailed billing export is NOT
       backfilled, so history starts the day the customer enabled it, and the connect page
       has to say so on the spot.
     · `statedInvoiceTotal` is the other side of reconciliation check 10 — the number the
       connector total is compared against for the 0.5% / 2% bands (Invariant 22).

   No randomness, no clock: the same secret name, window and fixture anchor always return the
   same rows. The anchor (`mock.fixture_anchor`, written by the seed: the calendar day the
   data was made) is the one thing read from the database besides the vault: the committed
   files are dated against 2026-09-14 and are re-dated on read by `anchor − 2026-09-14` days
   (adapters/fixtures, round 3 · plan Part 4a), so a seed made today has history that ends
   yesterday. No table or no row ⇒ shift 0, the files as committed. */
import { Decimal, dec } from '@/domain/decimal'
import type { ProviderKind } from '@/domain/enums'
import type { CanonicalRow, FetchWindow, IsoDate, IsoMonth, ProbeResult, ProviderConnector, SecretStore } from '@/adapters/types'
import { fixtureShiftDays, readInvoiceFixture, readUsageFixture } from '@/adapters/fixtures'
import { mockSql } from './db'
import { MOCK_ADAPTERS, MOCK_PROVIDERS, classifySecret, parseSecretName, type MockProvider } from './rules'
import { ConnectorRefusedError, UnknownSecretNameError } from '@/adapters/errors'

// Defined in adapters/errors.ts (one class for the mock and the real adapter); re-exported where it always was.
export { ConnectorRefusedError, UnknownSecretNameError }

function providerOfAdapter(adapter: string): MockProvider | null {
  return MOCK_PROVIDERS.find((p) => MOCK_ADAPTERS[p] === adapter) ?? null
}

function resolve(secretName: string, expected: MockProvider): { tenantSlug: string } {
  const parsed = parseSecretName(secretName)
  if (!parsed) throw new UnknownSecretNameError(secretName)
  const provider = providerOfAdapter(parsed.adapter)
  if (provider !== expected) throw new UnknownSecretNameError(secretName)
  return { tenantSlug: parsed.tenantSlug }
}

/* ── the fixture anchor ──────────────────────────────────────────────────────────────
   Read once per process: the first answer that FINDS a row is kept for the life of the
   process, so a server left running across a reseed made on ANOTHER day keeps the old shift
   until it is restarted (the seed and `pnpm jobs` are their own processes and always read
   fresh). An absent table (a database before migration 1203, or production, where the
   mock schema is dropped) or an absent row is NOT kept, so a seed that writes the row after
   the first read is still seen by the next one. Any other error is not swallowed: a
   connector that silently served un-shifted history would be a wrong answer, not a missing one. */
let anchorMemo: IsoDate | undefined

const ABSENT_RELATION = new Set(['42P01', '3F000']) // undefined_table, invalid_schema_name

/** The day the seed anchored the fixtures to, or null when there is none. */
export async function fixtureAnchor(): Promise<IsoDate | null> {
  if (anchorMemo) return anchorMemo
  try {
    const rows = await mockSql()<{ anchored_on: string }[]>`SELECT anchored_on::text AS anchored_on FROM mock.fixture_anchor LIMIT 1`
    const anchor = rows[0]?.anchored_on ?? null
    if (anchor) anchorMemo = anchor
    return anchor
  } catch (e) {
    const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : ''
    if (ABSENT_RELATION.has(code)) return null
    throw e
  }
}

/** Days every fixture date moves by: `anchor − 2026-09-14`, 0 without an anchor. */
export async function fixtureShift(): Promise<number> {
  return fixtureShiftDays(await fixtureAnchor())
}

/** Forget the anchor read (tests that write a different one into another database). */
export function resetFixtureAnchor(): void {
  anchorMemo = undefined
}

/** `YYYY-MM-DD` bounds, inclusive on both ends — the window a nightly refresh asks for. */
function inWindow(occurredAt: string, from: IsoDate, to: IsoDate): boolean {
  const day = occurredAt.slice(0, 10)
  return day >= from && day <= to
}

export function createMockConnector(provider: MockProvider, secrets: SecretStore): ProviderConnector {
  const adapter = MOCK_ADAPTERS[provider]

  return {
    provider: provider as ProviderKind,
    adapter,

    async probeScopes(secretName: string): Promise<ProbeResult> {
      resolve(secretName, provider)
      // The value is classified INSIDE the callback and never leaves it: what comes back
      // is a scope list, which is what `register.provider_account.granted_scopes` stores.
      return secrets.withSecret(secretName, async (value) => classifySecret(provider, value))
    },

    async fetchWindow(secretName: string, from: IsoDate, to: IsoDate): Promise<FetchWindow> {
      const { tenantSlug } = resolve(secretName, provider)
      const probe = await this.probeScopes(secretName)
      if (probe.writeCapable) throw new ConnectorRefusedError('write_capable_key', secretName)
      if (probe.requestPathKey) throw new ConnectorRefusedError('request_path_key', secretName)

      const shift = await fixtureShift()
      const all = readUsageFixture(provider, tenantSlug, shift)
      const rows: CanonicalRow[] = []
      let statementVersion = 1
      for (const row of all) {
        if (row.marker === 'restatement') {
          // The marker names a restated month; if the window touches it, the whole window
          // is served at the higher version (PRD §2.2.2).
          if (inWindow(row.occurredAt, from.slice(0, 7) + '-01', to)) {
            statementVersion = Math.max(statementVersion, row.statementVersion ?? 1)
          }
          continue
        }
        if (!inWindow(row.occurredAt, from, to)) continue
        statementVersion = Math.max(statementVersion, row.statementVersion ?? 1)
        rows.push({
          provider: row.provider,
          servedProvider: row.servedProvider,
          model: row.model,
          billingClass: row.billingClass,
          quantity: row.quantity,
          quantityUnit: row.quantityUnit,
          quantityReference: row.quantityReference,
          cost: row.cost,
          currency: row.currency,
          region: row.region,
          occurredAt: row.occurredAt,
          sourceLineId: row.sourceLineId,
          statementVersion: row.statementVersion,
          dimensions: row.dimensions,
        })
      }

      const invoices = readInvoiceFixture(provider, tenantSlug, shift)
      return { rows, statementVersion, earliestAvailable: invoices?.earliestAvailable ?? null }
    },

    async statedInvoiceTotal(secretName: string, month: IsoMonth): Promise<{ total: Decimal; currency: string } | null> {
      const { tenantSlug } = resolve(secretName, provider)
      const invoices = readInvoiceFixture(provider, tenantSlug, await fixtureShift())
      const stated = invoices?.totals[month]
      if (!invoices || stated === undefined) return null
      return { total: dec(stated), currency: invoices.currency }
    },
  }
}

/** The whole bundle, one connector per provider surface this build connects. */
export function createMockConnectors(secrets: SecretStore): Partial<Record<ProviderKind, ProviderConnector>> {
  const out: Partial<Record<ProviderKind, ProviderConnector>> = {}
  for (const provider of MOCK_PROVIDERS) out[provider as ProviderKind] = createMockConnector(provider, secrets)
  return out
}
