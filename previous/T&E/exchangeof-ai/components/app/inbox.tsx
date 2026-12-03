/* <Inbox> — the list inside the bell's sheet (plan v4.1 §1.4, 22 Sep 2026).

   HAND-WRITTEN, AND WHY. `uvain/notification-panel` (21st #27135) was pulled and read: its
   behaviours are the right ones — two sections, repeats collapsed, archive as a move — and its
   markup is not usable here. Every row is `<div role="button" tabIndex={0}>` holding the row
   menu and the action `<button>`s, which is axe `nested-interactive` (serious); it ships an
   inline `Inter` font stack, `bg-amber-500` on the request kind (amber is `transacted` and
   nothing else, ADR-07), and relative times as bare strings computed from the wall clock.
   So this keeps the behaviours and is written on shadcn's own `Button` and `Badge`:

     · a row is an `<li>`; the thing the row is about is its ONE link (<EntityRef>, rendered
       on the server into `node`); the buttons are SIBLINGS of that link, never around it;
     · "Needs you" first, then "What changed" since the reader last opened the bell;
     · archive is a MOVE, never a delete: the row settles into a quiet resolved line at the
       foot of the list with "Move back" beside it (Nielsen 3 — user control and freedom);
     · an empty section is one sentence ("Nothing needs you.") — ui-rules §7.

   Archive is a per-viewer convenience, kept by <InboxSheet> in this browser's storage; it
   never hides anything from anybody else and it does not change the record. An archived row
   comes back by itself when the fact behind it changes, because its key is the fact's key.

   W2 F2 (AM-W2-4): "Needs you" is Home's list — the same divided rows (components/app/
   work-item.tsx) in one bordered container, every button outline, and NO archive: a need
   leaves when the fact behind it does, and the bell's count is Home's. "What changed" sits in a
   fold, open only while nothing needs you, and keeps its archive and move-back.

   WAVE 5 (W5-L1, 26 Sep 2026; w5-staff-lists.md §3.6): `changes` may be null — the staff bell,
   whose rows are the seat's work lists and nothing else. Null draws no "What changed" fold and no
   archive at all: a staff seat has no customer transfers moving under it, and an empty fold
   would be furniture.

   Client component: it owns the archive buttons. Everything readable arrives pre-rendered. */
'use client'

import { ArchiveIcon, CheckIcon, Undo2Icon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Fold } from '@/components/app/fold'
import { fill } from '@/components/figure/labels'
import { Button } from '@/components/ui/button'
import { ItemGroup } from '@/components/ui/item'

export type InboxEntry = {
  /** Stable per fact (`document:<id>`, `slice:<id>` …) — the archive key. */
  key: string
  /** The item kind, for tests and for styling hooks — never shown. */
  kind: string
  /** The row's subject in plain text, for the archive buttons' accessible names. */
  name: string
  /** The row's content, rendered on the server: the one link, its chips, the sentence. */
  node: ReactNode
}

export type InboxLabels = {
  needs: string
  changed: string
  empty: string
  changedEmpty: string
  partial: string
  /** Carries `{item}`. */
  archive: string
  moveBack: string
  /** Carries `{item}`. */
  moveBackItem: string
  archived: string
}

export function Inbox({
  needs,
  changes,
  archived,
  onArchive,
  onRestore,
  since,
  partial,
  labels,
}: {
  /** Home's rows that are the reader's, rendered on the server as <WorkItem>s. */
  needs: InboxEntry[]
  /** What moved since the last look; null (the staff bell) draws no fold at all. */
  changes: InboxEntry[] | null
  archived: ReadonlySet<string>
  onArchive: (key: string) => void
  onRestore: (key: string) => void
  /** "Since you last looked · 14 Sep 2026 09:00 UTC" — rendered by the server. */
  since: ReactNode
  partial: boolean
  labels: InboxLabels
}) {
  const recent = (changes ?? []).filter((e) => !archived.has(e.key))
  const settled = (changes ?? []).filter((e) => archived.has(e.key))

  return (
    <div className="flex flex-col gap-5" data-inbox>
      {partial ? (
        <p role="status" className="m-0 rounded-lg border border-dashed px-3 py-2 text-footnote text-muted-foreground">
          {labels.partial}
        </p>
      ) : null}

      <section aria-labelledby="inbox-needs" data-inbox-section="needs">
        <h3 id="inbox-needs" className="m-0 mb-2 text-callout font-medium">
          {labels.needs}
        </h3>
        {needs.length === 0 ? (
          <p className="m-0 rounded-lg border px-4 py-3 text-muted-foreground" data-inbox-empty>
            {labels.empty}
          </p>
        ) : (
          /* One divided list (AM-W2-2): the rows' own dividers, no gap, no card per row. */
          <div className="catalog overflow-hidden rounded-lg border border-border" data-inbox-list>
            <ItemGroup className="gap-0 has-data-[size=sm]:gap-0" aria-labelledby="inbox-needs">
              {needs.map((e) => e.node)}
            </ItemGroup>
          </div>
        )}
      </section>

      {changes === null ? null : (
        <section data-inbox-section="changed">
          <Fold name="changed" summary={labels.changed} open={needs.length === 0}>
            <p className="m-0 mb-2 text-footnote text-muted-foreground">{since}</p>
            {recent.length === 0 ? (
              <p className="m-0 rounded-lg border px-4 py-3 text-muted-foreground">{labels.changedEmpty}</p>
            ) : (
              <ul className="m-0 list-none overflow-hidden rounded-lg border p-0">
                {recent.map((e) => (
                  <li key={e.key} data-inbox-item={e.kind} className="flex items-start gap-2 border-b px-3 py-2.5 last:border-b-0">
                    <div className="min-w-0 flex-1">{e.node}</div>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={fill(labels.archive, { item: e.name })} title={fill(labels.archive, { item: e.name })} onClick={() => onArchive(e.key)}>
                      <ArchiveIcon aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Fold>
        </section>
      )}

      {settled.length > 0 ? (
        <section aria-labelledby="inbox-archived" data-inbox-section="archived">
          <h3 id="inbox-archived" className="m-0 mb-2 text-footnote font-normal text-muted-foreground">
            {labels.archived}
          </h3>
          <ul className="m-0 list-none p-0">
            {settled.map((e) => (
              <li key={e.key} data-inbox-archived={e.kind} className="flex items-center gap-2 py-1 text-footnote text-muted-foreground">
                <CheckIcon aria-hidden className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{e.name}</span>
                <Button type="button" variant="ghost" size="sm" aria-label={fill(labels.moveBackItem, { item: e.name })} onClick={() => onRestore(e.key)}>
                  <Undo2Icon aria-hidden />
                  {labels.moveBack}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
