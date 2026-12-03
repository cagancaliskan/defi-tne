/* lib/charts/layout-schema.ts — what a Technical layout may be when it comes back from the device
   (charts spec §3.5).

   `localStorage` is untrusted input: another tab, an extension or an older build may have written
   it. So nothing stored is ever used before `LayoutV1` / `SetsV1` accept it, a value over a size
   cap is ignored whole, and an invalid one falls back to the defaults — never half-applied. Keys
   embed the server's per-viewer HMAC (`viewerKey`, lane A), so two people on one browser never
   share a layout and no raw or guessable user id is written. Nothing stored carries a timestamp:
   the browser's clock is never read.

   The one module that touches `localStorage` is components/charts/technical/layout-store.ts
   (lane C); this file is its pure half — schema, limits, keys, parse and serialise — and is
   safe on the server and the client. */
import { z } from 'zod'
import { INDICATORS, INTERVALS, type IndicatorKind, type IndicatorRef } from '@/domain/indicators'
import { CHART_LIMITS, CHART_TYPES, COMPARE_MODES, PANEL_TABS, RIGHT_OFFSET, SCALES } from './types'

export const LAYOUT_LIMITS = {
  /** Per stored key, in UTF-8 bytes of the JSON. */
  bytes: 64 * 1024,
  drawings: 200,
  /** Saved indicator sets per viewer, and indicators per set. */
  sets: 20,
  setIndicators: 6,
  indicators: CHART_LIMITS.indicators,
  noteChars: 280,
  setNameChars: 40,
  idChars: 64,
  /** A drawing anchor may reach into the right margin, never further. */
  dxMax: RIGHT_OFFSET,
} as const

/** The stored schema version. A different `v` is ignored in favour of the defaults. */
export const LAYOUT_VERSION = 1

const KEY_PREFIX = 'te-chart:v1'
const VIEWER_KEY = /^[0-9a-f]{16}$/

/** `te-chart:v1:<viewerKey>:<seriesCode>` — one layout per viewer and series. */
export function layoutKey(viewerKey: string, seriesCode: string): string {
  if (!VIEWER_KEY.test(viewerKey)) throw new TypeError('lib/charts/layout-schema: viewerKey must be 16 lowercase hex')
  return `${KEY_PREFIX}:${viewerKey}:${seriesCode}`
}

/** `te-chart:v1:<viewerKey>:sets` — the viewer's saved indicator sets. */
export function setsKey(viewerKey: string): string {
  if (!VIEWER_KEY.test(viewerKey)) throw new TypeError('lib/charts/layout-schema: viewerKey must be 16 lowercase hex')
  return `${KEY_PREFIX}:${viewerKey}:sets`
}

// ── pieces ────────────────────────────────────────────────────────────────────────────────

const IsoDateZ = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
/** A price as the chart stores it: a decimal string, never a float. */
const PriceZ = z.string().regex(/^-?\d{1,20}(?:\.\d{1,20})?$/)
const IdZ = z.string().min(1).max(LAYOUT_LIMITS.idChars)
const WidthZ = z.union([z.literal(1), z.literal(2), z.literal(3)])

/** A published day and a price; `dx` = bars beyond the last day, inside the right margin. */
export const AnchorZ = z.object({ t: IsoDateZ, p: PriceZ, dx: z.number().min(0).max(LAYOUT_LIMITS.dxMax).optional() })

/** Ink is foreground or muted only: never amber, never up/down, and there is no colour picker. */
export const DrawingStyleZ = z.object({
  w: WidthZ,
  dash: z.enum(['solid', 'dotted']),
  ink: z.enum(['fg', 'muted']),
  extL: z.boolean().optional(),
  extR: z.boolean().optional(),
  labels: z.boolean().optional(),
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
})

const base = { id: IdZ, style: DrawingStyleZ }

/** The 13 saved tools (spec §3.3.7); Measure is transient and never stored. */
export const DrawingZ = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.enum(['trend', 'ray', 'extended', 'rect', 'fib', 'arrow', 'range']), a: AnchorZ, b: AnchorZ }),
  z.object({ ...base, kind: z.enum(['channel', 'fibExt']), a: AnchorZ, b: AnchorZ, c: AnchorZ }),
  z.object({ ...base, kind: z.literal('hline'), p: PriceZ }),
  z.object({ ...base, kind: z.literal('hray'), a: AnchorZ }),
  z.object({ ...base, kind: z.literal('vline'), t: IsoDateZ }),
  /** Plain text, painted with fillText and listed as a React text node: it cannot inject markup. */
  z.object({ ...base, kind: z.literal('note'), a: AnchorZ, text: z.string().min(1).max(LAYOUT_LIMITS.noteChars) }),
])

export const DRAWING_KINDS = ['trend', 'ray', 'extended', 'rect', 'fib', 'arrow', 'range', 'channel', 'fibExt', 'hline', 'hray', 'vline', 'note'] as const

const int = (b: { min: number; max: number }) => z.number().int().min(b.min).max(b.max)

/** The Bollinger (and linear-regression) widths in bounds: 0.5 to 4 in steps of 0.5, spelled as
 *  `clampParams` spells them. */
export const BB_WIDTHS = ['0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4'] as const

/** kind + params, each exactly in bounds (a stored layout was clamped when it was written). */
export const IndicatorRefZ = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('sma'), params: z.object({ length: int(INDICATORS.sma.bounds.length) }) }),
  z.object({ kind: z.literal('ema'), params: z.object({ length: int(INDICATORS.ema.bounds.length) }) }),
  z.object({ kind: z.literal('bb'), params: z.object({ length: int(INDICATORS.bb.bounds.length), width: z.enum(BB_WIDTHS) }) }),
  z.object({ kind: z.literal('rsi'), params: z.object({ length: int(INDICATORS.rsi.bounds.length) }) }),
  z.object({
    kind: z.literal('macd'),
    params: z
      .object({ fast: int(INDICATORS.macd.bounds.fast), slow: int(INDICATORS.macd.bounds.slow), signal: int(INDICATORS.macd.bounds.signal) })
      .refine((p) => p.fast < p.slow, { message: 'fast must be below slow' }),
  }),
  z.object({ kind: z.literal('roc'), params: z.object({ length: int(INDICATORS.roc.bounds.length) }) }),
  z.object({ kind: z.literal('wma'), params: z.object({ length: int(INDICATORS.wma.bounds.length) }) }),
  z.object({ kind: z.literal('donchian'), params: z.object({ length: int(INDICATORS.donchian.bounds.length) }) }),
  z.object({ kind: z.literal('stdev'), params: z.object({ length: int(INDICATORS.stdev.bounds.length) }) }),
  z.object({ kind: z.literal('hv'), params: z.object({ length: int(INDICATORS.hv.bounds.length) }) }),
  z.object({ kind: z.literal('linreg'), params: z.object({ length: int(INDICATORS.linreg.bounds.length), width: z.enum(BB_WIDTHS) }) }),
  z.object({ kind: z.literal('corr'), params: z.object({ length: int(INDICATORS.corr.bounds.length) }) }),
  /** No parameter at all: any key is refused. */
  z.object({ kind: z.literal('drawdown'), params: z.record(z.string(), z.never()) }),
])

// Every kind has a schema, and what the schema accepts is an IndicatorRef: compile errors otherwise.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const everyKind: Same<z.infer<typeof IndicatorRefZ>['kind'], IndicatorKind> = true
const isRef: z.infer<typeof IndicatorRefZ> extends IndicatorRef ? true : false = true
void everyKind
void isRef

/** An indicator on the chart: its ref plus the reader's style (width 1/2/3, visibility; colours are fixed). */
export const IndicatorSpecZ = z.intersection(IndicatorRefZ, z.object({ uid: IdZ, visible: z.boolean(), width: WidthZ }))

// ── the two stored documents ──────────────────────────────────────────────────────────────

export const LayoutV1 = z.object({
  v: z.literal(LAYOUT_VERSION),
  type: z.enum(CHART_TYPES),
  interval: z.enum(INTERVALS),
  scale: z.enum(SCALES),
  compareMode: z.enum(COMPARE_MODES),
  indicators: z.array(IndicatorSpecZ).max(LAYOUT_LIMITS.indicators),
  drawings: z.array(DrawingZ).max(LAYOUT_LIMITS.drawings),
  /** `snap`, `lockAll` and `hideAll` arrived with the drawing tools (C-M2); optional, so a layout
   *  stored before them still parses (and takes their defaults). */
  settings: z.object({ grid: z.boolean(), lastValue: z.boolean(), invert: z.boolean(), snap: z.boolean().optional(), lockAll: z.boolean().optional(), hideAll: z.boolean().optional() }),
  panel: z.object({ open: z.boolean(), tab: z.enum(PANEL_TABS) }),
}).superRefine((l, ctx) => {
  // What the workspace could never have written (state.ts refuses each at the add): more than the
  // price pane or the extra panes hold, or two indicators or two drawings under one id — the engine
  // keys a line `ind:<uid>:…` and a drawing by its id, so a twin would overwrite the first.
  const price = l.indicators.filter((i) => INDICATORS[i.kind].pane === 'price').length
  if (price > CHART_LIMITS.priceAdditions) ctx.addIssue({ code: 'custom', path: ['indicators'], message: `more than ${CHART_LIMITS.priceAdditions} on the price pane` })
  if (l.indicators.length - price > CHART_LIMITS.extraPanes) ctx.addIssue({ code: 'custom', path: ['indicators'], message: `more than ${CHART_LIMITS.extraPanes} in own panes` })
  if (new Set(l.indicators.map((i) => i.uid)).size !== l.indicators.length) ctx.addIssue({ code: 'custom', path: ['indicators'], message: 'two indicators share a uid' })
  if (new Set(l.drawings.map((d) => d.id)).size !== l.drawings.length) ctx.addIssue({ code: 'custom', path: ['drawings'], message: 'two drawings share an id' })
})
export type Layout = z.infer<typeof LayoutV1>
export type Drawing = z.infer<typeof DrawingZ>
export type DrawingStyle = z.infer<typeof DrawingStyleZ>
export type Anchor = z.infer<typeof AnchorZ>
export type IndicatorSpec = z.infer<typeof IndicatorSpecZ>
export type DrawingKind = (typeof DRAWING_KINDS)[number]

export const SetsV1 = z.object({
  v: z.literal(LAYOUT_VERSION),
  sets: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(LAYOUT_LIMITS.setNameChars),
        indicators: z.array(z.intersection(IndicatorRefZ, z.object({ width: WidthZ }))).min(1).max(LAYOUT_LIMITS.setIndicators),
      }),
    )
    .max(LAYOUT_LIMITS.sets),
})
export type SavedSets = z.infer<typeof SetsV1>

// ── parse and serialise ───────────────────────────────────────────────────────────────────

/** UTF-8 bytes of a string, with no TextEncoder dependency on the server. */
function utf8Bytes(s: string): number {
  let n = 0
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c < 0x80) n += 1
    else if (c < 0x800) n += 2
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4
      i++
    } else n += 3
  }
  return n
}

function parseStored<T>(schema: z.ZodType<T>, raw: string | null): T | null {
  if (raw === null || utf8Bytes(raw) > LAYOUT_LIMITS.bytes) return null
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return null
  }
  const got = schema.safeParse(json)
  return got.success ? got.data : null
}

/** A stored layout string → the layout, or null (absent, oversized, not JSON, wrong version,
 *  over a limit, or malformed anywhere): the caller then uses the defaults. */
export function parseStoredLayout(raw: string | null): Layout | null {
  return parseStored(LayoutV1, raw)
}

export function parseStoredSets(raw: string | null): SavedSets | null {
  return parseStored(SetsV1, raw)
}

/** A layout → the string to store, or the reason it may not be stored (`states.storageFull` for
 *  `tooLarge`). A write that would exceed a limit is refused, never truncated. */
export function serializeLayout(layout: Layout): { ok: true; json: string } | { ok: false; reason: 'invalid' | 'tooLarge' } {
  return serialize(LayoutV1, layout)
}

export function serializeSets(sets: SavedSets): { ok: true; json: string } | { ok: false; reason: 'invalid' | 'tooLarge' } {
  return serialize(SetsV1, sets)
}

function serialize<T>(schema: z.ZodType<T>, value: T): { ok: true; json: string } | { ok: false; reason: 'invalid' | 'tooLarge' } {
  const got = schema.safeParse(value)
  if (!got.success) return { ok: false, reason: 'invalid' }
  const json = JSON.stringify(got.data)
  return utf8Bytes(json) > LAYOUT_LIMITS.bytes ? { ok: false, reason: 'tooLarge' } : { ok: true, json }
}
