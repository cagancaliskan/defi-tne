/* <RevisionDiff> — what changed between two versions of a commitment's terms (16 §4.4: "it
   diffs, so 'the term was extended in July' becomes a reviewable change with a date").
   Sourced from 21st.dev: kvnkld/file-diff (id 23584) — the row shape (sign column, removed
   line then added line, +/- counts in the header) is kept; line numbers become field names,
   the icon and the custom CSS classes are replaced by tokens. Server component.

   The header is foreground ink, all of it (23 Sep 2026, re-verification #10). It is `bg-muted`,
   and in light --destructive on --muted is 4.37:1 and --muted-foreground on --muted 4.34:1 —
   the two stock pairs tests/unit/lib/contrast.test.ts pins as the reason neither red nor muted
   text sits on a muted surface. The −N count was red and the title muted; both missed AA at
   12px. The sign (+ / −) carries which count is which; the removed lines below keep their red,
   on the panel, where it reads (4.76:1 light, 6.19:1 dark).

   WORDS, NOT THE STORED FORM (Wave 1 quiet pass, 24 Sep 2026). The rows printed the revision
   snapshot as it is stored — `ends_on`, `"2027-02-28"`, `true`, `120000.00` — in mono. A field
   is its label now (`register.form.field.*`, built by `revisionFieldLabels`), a date is a
   <Stamp>, money is <Money> in the record's currency, a yes/no is "Yes" / "No", and anything
   that is still machine-shaped (an id, a hash, a JSON object) sits in a closed "Details" fold
   rather than on the row. The stored snapshot is unchanged and is what the export reads.

   THE FLAT MODE (W3-L2, 26 Sep 2026; w3-register.md §4.2, §6.2). The commitment page's History
   fold reads revisions grouped by person and day (`groupRevisions`), each group one sentence
   and one grey line per term — no header bar, no nested fold. The catalog was searched again for
   it (changelog and activity timelines #28446, #28471, #28356, #28340, #28443, #23363): each
   draws a rail, a version badge or an avatar per row, which the founder's line and icon rules
   refuse, so this file's own rows are reused. */
import type { ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { Card } from '@/components/ui/card'
import { isIsoZ, type Currency } from '@/lib/fmt/fmt-v0'
import { FORM_FIELDS } from './commitment-labels'

/** Snapshot fields whose value is money in the record's own currency. */
const MONEY_FIELDS = new Set(['amount', 'min_draw_per_period', 'termination_fee', 'committed_rate'])

const snake = (camel: string) => camel.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)

/** The structural shape of the `register` translator this needs. */
type Translator = { (key: string): string; has: (key: string) => boolean }

/** snake_case snapshot field → the label the form shows over it. The Order Form's hash is its
 *  fingerprint (`common.fingerprint`, passed in); a field with no label keeps its name. */
export function revisionFieldLabels(t: unknown, fingerprint: string): Record<string, string> {
  const tr = t as Translator
  const out: Record<string, string> = { source_document_sha256: fingerprint }
  for (const f of FORM_FIELDS) {
    const key = `form.field.${f}`
    if (tr.has(key)) out[snake(f)] = tr(key)
  }
  return out
}

export type RevisionLabels = {
  none: string
  /** snake_case field → its label (`revisionFieldLabels`). */
  fields?: Readonly<Record<string, string>>
  yes?: string
  no?: string
  /** The fold's summary for a machine-shaped value ("Details"). */
  details?: string
  currency?: Currency
  /** A stored code as its word — a provider's name, an enum's gloss — or undefined to keep the
   *  value as it is (`flat` mode; W3-L2). */
  words?: (field: string, code: string) => string | undefined
}

function parsed(json: string): unknown {
  try {
    return JSON.parse(json)
  } catch {
    return json
  }
}

/** A value that is copied, never read — an id, a hash, an object: `Value` folds it. */
function machineShaped(json: string): boolean {
  const v = parsed(json)
  if (v === null || typeof v === 'boolean' || typeof v === 'number') return false
  if (typeof v === 'string') return /^[0-9a-f-]{36}$/.test(v) || /^[0-9a-f]{64}$/.test(v)
  if (Array.isArray(v)) return !v.every((x) => typeof x === 'string')
  return true
}

function Value({ field, json, labels }: { field: string; json: string; labels: RevisionLabels }): ReactNode {
  const v = parsed(json)
  if (v === null || v === '') return <span className="text-muted-foreground">—</span>
  if (typeof v === 'string' && labels.words) {
    const word = labels.words(field, v)
    if (word !== undefined) return <span data-code={v}>{word}</span>
  }
  if (typeof v === 'boolean') return <span>{v ? (labels.yes ?? 'yes') : (labels.no ?? 'no')}</span>
  if ((typeof v === 'number' || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v))) && MONEY_FIELDS.has(field) && labels.currency) {
    return <Money v={String(v)} currency={labels.currency} />
  }
  if (typeof v === 'number' || (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v))) return <span className="tabular-nums">{String(v)}</span>
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return <Stamp iso={v} mode="dateOnly" />
  if (typeof v === 'string' && isIsoZ(v)) return <Stamp iso={v} />
  if (typeof v === 'string' && !/^[0-9a-f-]{36}$/.test(v) && !/^[0-9a-f]{64}$/.test(v)) return <span className="break-words">{v}</span>
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return <span>{v.length ? v.join(', ') : '—'}</span>
  /* An id, a hash or an object: copied, never read, so it is one step away. */
  return (
    <Fold name="revision-value" summary={labels.details ?? '…'}>
      <code className="block break-all text-caption">{typeof v === 'string' ? v : json}</code>
    </Fold>
  )
}

export type RevisionChange = { field: string; before: string; after: string }

export type RevisionLike = { version: number; at: string; changedBy: string | null; changed: RevisionChange[] }

/** Revisions GROUPED BY PERSON AND DAY (w3-register.md §4.2 History; A3 R5: a term saved one
 *  screen at a time is one revision per term, and a reader asks "who changed what, when", not
 *  "what was version 14"). Newest group first, as the revisions arrive. Within a group a field
 *  changed twice reads once: its first `before` and its last `after`; a field that came back to
 *  where it started is dropped. Only fields `keep` names count — a verification stamp or the
 *  list of terms still to enter is bookkeeping, not a change of terms. A group left with no
 *  field is not drawn. Pure. */
export function groupRevisions(revisions: readonly RevisionLike[], keep: (field: string) => boolean): { changedBy: string | null; day: string; changed: RevisionChange[] }[] {
  const groups = new Map<string, { changedBy: string | null; day: string; byField: Map<string, RevisionChange> }>()
  // Oldest first, so a field's first `before` and last `after` fall out of one pass.
  for (const r of [...revisions].sort((a, b) => a.version - b.version)) {
    const day = r.at.slice(0, 10)
    const key = `${r.changedBy ?? ''}|${day}`
    const g = groups.get(key) ?? { changedBy: r.changedBy, day, byField: new Map<string, RevisionChange>() }
    groups.set(key, g)
    for (const c of r.changed) {
      if (!keep(c.field)) continue
      const seen = g.byField.get(c.field)
      g.byField.set(c.field, seen ? { field: c.field, before: seen.before, after: c.after } : { ...c })
    }
  }
  const latest = new Map<string, number>()
  for (const r of revisions) {
    const key = `${r.changedBy ?? ''}|${r.at.slice(0, 10)}`
    latest.set(key, Math.max(latest.get(key) ?? -1, r.version))
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (latest.get(b) ?? 0) - (latest.get(a) ?? 0))
    .map(([, g]) => ({ changedBy: g.changedBy, day: g.day, changed: [...g.byField.values()].filter((c) => c.before !== c.after) }))
    .filter((g) => g.changed.length > 0)
}

export function RevisionDiff({
  title,
  changed,
  labels,
  flat = false,
}: {
  title: string
  changed: RevisionChange[]
  labels: RevisionLabels
  /** One group of the record's History fold (W3-L2): the sentence ("Sam Lee changed three terms
   *  on 2 Sep 2026.") and one 12 px line per field, "Label: before → after". Grey, like every
   *  timeline (ui-rules §9): no header bar, no counts, no red, and NO NESTED FOLD — a field whose
   *  value is machine-shaped (an id, a hash, an object) is not a line here; the full diff stays
   *  on the Edit page and in the export. */
  flat?: boolean
}) {
  if (flat) {
    const lines = changed.filter((c) => !machineShaped(c.before) && !machineShaped(c.after))
    return (
      <div data-revision-group="" className="border-t border-border py-2.5 first:border-t-0">
        <p className="m-0 text-footnote text-foreground">{title}</p>
        {lines.length > 0 ? (
          <ul className="m-0 mt-1 flex list-none flex-col gap-0.5 p-0 text-caption text-muted-foreground">
            {lines.map((c) => (
              <li key={c.field} data-field={c.field} className="break-words">
                <span title={c.field}>{labels.fields?.[c.field] ?? c.field}</span>
                {': '}
                <Value field={c.field} json={c.before} labels={labels} />
                {' → '}
                <Value field={c.field} json={c.after} labels={labels} />
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    )
  }
  return (
    <Card className="mb-3 gap-0 py-0">
      <div className="flex items-center justify-between border-b border-border bg-muted px-3.5 py-2.5 text-caption text-foreground">
        <span>{title}</span>
        <span className="tabular-nums">
          +{changed.length} −{changed.length}
        </span>
      </div>
      {changed.length === 0 ? (
        <p className="m-0 px-3 py-2 text-caption text-muted-foreground">{labels.none}</p>
      ) : (
        <div className="text-caption">
          {changed.map((c) => (
            <div key={c.field} className="border-b border-border last:border-0" data-field={c.field}>
              <div className="grid grid-cols-[180px_16px_1fr] px-3 py-1 text-destructive">
                <span className="text-muted-foreground" title={c.field}>
                  {labels.fields?.[c.field] ?? c.field}
                </span>
                <span aria-hidden>−</span>
                <Value field={c.field} json={c.before} labels={labels} />
              </div>
              <div className="grid grid-cols-[180px_16px_1fr] px-3 py-1 text-foreground">
                <span />
                <span aria-hidden>+</span>
                <Value field={c.field} json={c.after} labels={labels} />
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
