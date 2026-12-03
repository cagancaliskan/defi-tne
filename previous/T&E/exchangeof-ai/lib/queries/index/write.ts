/* Writes shared by the index actions and the index jobs. Every function takes a transaction
   opened as app_index; none opens its own, so a caller decides the unit of work. */
import { createHash } from 'node:crypto'

import { adapters } from '@/adapters'
import { dec } from '@/domain/decimal'
import {
  assessWindow,
  attributionJson,
  basketOf,
  compositionJson,
  decStr,
  inTenorBucket,
  methodologyParams,
  share4,
  type Assessment,
  type MethodologyParams,
} from '@/lib/index/assessment'
import { currentMethodology, dbNow, pointFor, previousPublished, storedInputs, windowRows, type SeriesRow } from './read'
import { raw, rows, type Tx } from './sql'

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** Store a text document (minutes, a proposal, a policy) through the BlobStore adapter and
 *  register it as `core.document`. The kind is always `index.*` — the 0702 insert policy
 *  refuses anything else. */
export async function storeIndexDocument(
  tx: Tx,
  doc: { kind: `index.${string}`; body: string; mime?: string; uploadedBy: string | null },
): Promise<{ id: string; sha256: string; storageKey: string }> {
  const bytes = new TextEncoder().encode(doc.body)
  const mime = doc.mime ?? 'text/plain; charset=utf-8'
  const put = await (await adapters()).blobs.put(`index/${doc.kind.slice('index.'.length)}`, bytes, mime)
  const inserted = await rows<{ id: string }>(
    tx,
    raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
        values (null, ${doc.kind}, ${put.storageKey}, ${put.sha256}, ${put.byteSize}, ${mime}, ${doc.uploadedBy}::uuid)
        returning id::text`,
  )
  return { id: inserted[0]!.id, sha256: put.sha256, storageKey: put.storageKey }
}

export async function readDocumentText(storageKey: string): Promise<string | null> {
  const bytes = await (await adapters()).blobs.get(storageKey)
  return bytes ? new TextDecoder().decode(bytes) : null
}

export type ComputedWindow = {
  params: MethodologyParams
  asOf: string
  assessment: Assessment
  attribution: ReturnType<typeof attributionJson>
  candidates: number
}

/** Assess the window ending `asOf` for a series — no write. The page's live preview and the
 *  compute action both call this. */
export async function computeWindow(tx: Tx, series: SeriesRow, asOf?: string): Promise<ComputedWindow> {
  const m = await currentMethodology(tx)
  const params = methodologyParams(m?.version ?? 'ref-v0', m?.params ?? null)
  const day = asOf ?? (await dbNow(tx)).today
  const candidates = (await windowRows(tx, series, day, params.windowDays)).filter((r) => inTenorBucket(r, series.tenorBucket))
  const assessment = assessWindow(candidates, params.caps)
  const prev = await previousPublished(tx, series.id, day)
  const prevBasket = prev ? await (async () => {
    const s = await storedInputs(tx, prev.id)
    return basketOf(s.rows, s.decisions)
  })() : null
  return { params, asOf: day, assessment, attribution: attributionJson(prevBasket, assessment.basket, prev?.asOf ?? null), candidates: candidates.length }
}

/** Write the draft point for `asOf` and its full input trail. An unpublished draft for the
 *  same day is a working calculation and is replaced; a published one never is. */
export async function writeDraft(tx: Tx, series: SeriesRow, w: ComputedWindow, decidedBy: string): Promise<{ pointId: string; replaced: string | null }> {
  const existing = await pointFor(tx, series.id, w.asOf)
  if (existing?.publishedAt) throw Object.assign(new Error('already_published'), { indexRefusal: 'already_published' as const })
  let replaced: string | null = null
  if (existing) {
    await rows(tx, raw`delete from index.series_point where id = ${existing.id}::uuid and published_at is null`)
    replaced = existing.id
  }
  const d = w.assessment.draft
  const flagReason = d.flagged ? d.flagReason.join(',') : null
  const value = d.nTx === 0 ? null : decStr(d.value)
  const inserted = await rows<{ id: string }>(
    tx,
    raw`insert into index.series_point (
          series_id, as_of, revision_no, value, value_p10, value_p90, currency, n_tx, n_pairs, max_pair_share, max_contributor_share,
          basis_composition, flagged, flag_reason, attribution, methodology_version
        ) values (
          ${series.id}::uuid, ${w.asOf}::date, 0, ${value}::numeric,
          ${d.nTx === 0 ? null : decStr(d.p10)}::numeric, ${d.nTx === 0 ? null : decStr(d.p90)}::numeric,
          ${series.currency}, ${d.nTx}, ${d.nPairs}, ${share4(d.maxPairShare)}::numeric, ${share4(d.maxContributorShare)}::numeric,
          ${JSON.stringify(compositionJson(d))}::jsonb, ${d.flagged}, ${flagReason},
          ${JSON.stringify(w.attribution)}::jsonb, ${w.params.version}
        ) returning id::text`,
  )
  const pointId = inserted[0]!.id
  for (const c of w.assessment.decisions) {
    await rows(
      tx,
      raw`insert into index.series_point_input (series_point_id, market_reference_id, weight, included, exclusion_reason, decided_by)
          values (${pointId}::uuid, ${c.referenceId}::uuid, ${c.weight}::numeric, ${c.included}, ${c.exclusionReason}, ${decidedBy}::uuid)`,
    )
  }
  return { pointId, replaced }
}

/** Revision value arithmetic stays Decimal; the stored new value is the string. */
export function normaliseValue(v: string): string {
  return decStr(dec(v))
}
