/* CSV upload — the front door, not the escape hatch (16 §5.1).

   Two steps, because the corpus's order is "Validate → Load":
     · VALIDATE  is the authenticated route handler `POST /[locale]/register/usage-csv`
                 (lib/actions/register/csv-handler.ts; Round 4 · Part 2, debt #56): the file is
                 stored (BlobStore, content-addressed; the sha256 is shown), parsed by the adapter
                 the operator CHOSE (16 §5.2: no sniffing), and gated by checks 1–10 in order.
                 Nothing is loaded. It left this action because a file in a Server Action held
                 Next's global body limit at 26 MB for every action (SECURITY-R2 SEC2-021).
     · LOAD      is this action. It names the stored file — by its storage key, or by its
                 fingerprint after a post made without JavaScript — and carries no file, so it is
                 a small body. The file is read back, validated again (the gate is not a warning,
                 and a preview is not a pass: `checkUsageCsv`, the very function the handler ran),
                 and loaded through the one loader. Re-loading the same file shows "0 new rows,
                 0 cost delta".

   The result travels back as JSON in `detail` so the client can render the report. */
'use server'

import { createHash } from 'node:crypto'
import { z } from 'zod'

import { CsvChoices, checkUsageCsv, statedOf } from '@/lib/actions/register/csv-handler'
import { Refused, guardedRegister, ok } from '@/lib/actions/register/guard'
import { loadIngestContext, loadIngestRun } from '@/lib/actions/register/ingest'
import type { CsvResult } from '@/lib/actions/register/csv-adapters'
import { isOwnUsageCsvKey, usageCsvPrefix } from '@/lib/actions/register/storage-key'
import { adapters } from '@/adapters'
import { clock } from '@/lib/clock'
import { asRegisterTenant, raw } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'

const SHA256_HEX = /^[0-9a-f]{64}$/

/* The load names its file and carries none. `step` is kept on the wire (the form has always
   sent it) and is only ever `load`: a file posted here would be refused by Next's 2 MB limit
   before this line, and a `validate` is the handler's. */
const Input = CsvChoices.extend({
  step: z.literal('load').default('load'),
  storageKey: z.string().max(400).optional(),
  sha256: z.string().regex(SHA256_HEX).optional(),
  idempotencyKey: z.string().min(8),
})

export async function csvAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.csv', permission: 'register.source.connect', schema: Input, form },
    async ({ session, tenant, input, audit }) => {
      // The stored file this load names: its key as the validate step handed it back, or the
      // key its fingerprint makes in THIS organisation's own prefix. Only that exact shape, and
      // only the caller's own tenant (storage-key.ts).
      const storageKey = input.storageKey ?? (input.sha256 ? `${usageCsvPrefix(tenant.tenantId)}${input.sha256}` : undefined)
      if (!isOwnUsageCsvKey(storageKey, tenant.tenantId)) throw new Refused('not_found')
      const bytes = await (await adapters()).blobs.get(storageKey)
      if (!bytes) throw new Refused('not_found')
      const sha256 = createHash('sha256').update(bytes).digest('hex')

      const today = clock().today()
      const stated = statedOf(input)
      const { lines, warnings, checks, blocked, blockedBeforeTen, schema } = await checkUsageCsv(tenant, input.adapter, bytes, stated)
      const expectedHeader = schema.header

      const base: CsvResult = { step: input.step, adapter: input.adapter, storageKey, sha256, rowsIn: lines.length, blocked, checks, warnings }

      if (blockedBeforeTen) throw new Refused('validation_blocked', JSON.stringify(base))

      const accountRef = lines[0]?.accountRef ?? 'unknown'
      const result = await asRegisterTenant(tenant, async (tx) => {
        const ctx = await loadIngestContext(tx, tenant.tenantId, today)
        await tx.execute(
          raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
              select ${tenant.tenantId}::uuid, 'usage_csv', ${storageKey}, ${sha256}, ${bytes.byteLength}, 'text/csv', ${session.userId}::uuid
               where not exists (select 1 from core.document where tenant_id = ${tenant.tenantId}::uuid and sha256 = ${sha256} and kind = 'usage_csv')`,
        )
        return loadIngestRun(
          tx,
          ctx,
          { providerAccountId: null, adapter: input.adapter, sourceId: `csv:${input.adapter}:${accountRef}`, statementVersion: 1, adapterSchema: schema, header: expectedHeader, inputSha256: sha256 },
          lines,
          stated,
        )
      })
      const payload: CsvResult = {
        ...base,
        checks: result.checks,
        blocked: result.status === 'blocked',
        runId: result.id,
        rowsNew: result.rowsNew,
        costDelta: result.costDelta.toString(),
        currency: result.currency,
        status: result.status,
      }
      await audit('register.csv.load', `ingest_run:${result.id}`, { adapter: input.adapter, rows_new: result.rowsNew, cost_delta: result.costDelta.toString(), status: result.status })
      if (result.reconVerdict === 'block') {
        // Loaded, and the month is over the 2% band: say so as the refusal it becomes at the
        // report boundary (16 §5.3 check 10), with the run's own figures.
        return ok('csv_loaded_recon_blocked', result.id ?? undefined, JSON.stringify(payload))
      }
      return ok(result.rowsNew === 0 ? 'csv_reloaded_no_change' : 'csv_loaded', result.id ?? undefined, JSON.stringify(payload))
    },
  )
}
