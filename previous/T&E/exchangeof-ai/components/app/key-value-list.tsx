/* <KeyValueList> — fact rows: a label and its value, one per line, for a record (the entity
   record, a publication's header, an evidence pack's identity, a commitment's terms).

   Sourced from 21st.dev: corr/key-value-list (demo id 25162), the house fact list
   (DESIGN-DIRECTION §7). Moved here from components/index/ in the Wave 1 quiet pass (24 Sep
   2026, BUILD-SPEC §2.2 item 11): it is the target of every `TO-FACTS` row in every area, so
   it is a house component, not an Index one. `components/index/key-value-list.tsx` re-exports
   it, so no caller moved.

   What the rows are (AM-W1-3):
     · the KEY is the `.label` register — 13px, weight 500, muted, sentence case. No mono, no
       uppercase, no tracking: a field name is read, not decoded. A key that is already a node
       (a <code> identifier, a <StateChip>) keeps its own typography — `dtok.base_weight` and
       an enum code are spelled exactly as they are, in either locale (CLAUDE.md rule 10);
     · the key column is 12rem, and a key may break anywhere — a spaceless identifier like
       `dtok.base_weight.input_cache_write_1h` (/index/methodology) would otherwise run across
       the value beside it;
     · a VALUE NEVER TRUNCATES: a registration number that is cut off is a registration
       number nobody can check. Numbers arrive as <Figure>/<FigureCell> nodes;
     · no hover fill: a fact row is not clickable (DESIGN-DIRECTION §2.6), and a hover on
       something that does nothing is a promise the row cannot keep;
     · the dividers are the neutral hairline.

   UNBOXED BY DEFAULT (Round 4 · polish §1.3 and §1.7, 11 Oct 2026). Fact rows already have row
   rules, so a box round them is a second line saying the same thing. `bordered` now defaults to
   false: the rows are divided by the hairline (`divide-y`) with no side padding, so a key starts
   at the x every label, first table cell and list row on the page starts at. `bordered` still
   draws the container (radius tier 14, `rounded-xl`) for the rare list that sits on a busy
   ground.

   THE OLD CANCELLING MARGIN IS IGNORED. Unboxed rows used to keep their 14px of padding, so
   callers wrote `className="-mx-3.5"` to pull the keys back to the page's x. With `px-0` that
   margin would push them 14px out of the well, so it is dropped here until every caller has
   deleted it (the area lanes of Round 4 · Wave 2).

   `dense` (Round 4 · Part 1 · Wave 3, 12 Oct 2026): 6px rows instead of 10px — the rhythm of the
   retired `.kv-r` shim (`padding: 6px 0`). The callers that were `.kv` rows pass it (the consent
   letter, the transfer sheet's settlement / consent / evidence / execution facts, /invite and
   /waitlist), so retiring the shim removed their boxes without growing their lists. A new list
   takes the default. */
import type { ReactNode } from 'react'

/** `attrs`: data hooks for the row (`data-field`, `data-kv`), the places a test or a script finds a fact by. */
export type KeyValueItem = { label: ReactNode; value: ReactNode; description?: ReactNode; attrs?: Record<`data-${string}`, string> }

/** `-mx-3.5` cancelled the padding unboxed rows no longer have. */
const LEGACY_PULL = /(^|\s)-mx-3\.5(?=\s|$)/g

export function KeyValueList({ items, bordered = false, dense = false, className }: { items: KeyValueItem[]; bordered?: boolean; dense?: boolean; className?: string }) {
  const extra = (className ?? '').replace(LEGACY_PULL, ' ').trim()
  return (
    <dl className={`m-0 grid text-footnote ${bordered ? 'overflow-hidden rounded-xl border border-border bg-card' : 'divide-y divide-border'}${extra ? ` ${extra}` : ''}`}>
      {items.map((item, i) => (
        <div key={i} {...item.attrs} className={`grid gap-1 ${dense ? 'py-1.5' : 'py-2.5'} sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4 ${bordered ? `px-3.5${i > 0 ? ' border-t border-border' : ''}` : 'px-0'}`}>
          <dt className={`min-w-0 pt-0.5 [overflow-wrap:anywhere] ${typeof item.label === 'string' ? 'label' : 'text-muted-foreground'}`}>{item.label}</dt>
          <dd className="m-0 min-w-0 break-words">
            <div>{item.value}</div>
            {item.description ? <div className="mt-1 text-caption text-muted-foreground">{item.description}</div> : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}
