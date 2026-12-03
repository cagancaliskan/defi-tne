'use client'
/* The org's ledger lines, on the shared <DataTable>. `JournalTable` is the Money tab's
   `journal` view (`?tab=money&view=journal`, v4.3 debt #33 — see its own comment). The
   settlements table that served the retired /market/settlements page went with the page
   (M4, 23 Sep 2026); the Money tab's settlements view draws its own rows.

   Widths are on the same ch scale the rest of the product uses: a table that declares none
   is measured from its content, and one long name re-lays out every column a reader is
   comparing down. */
import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'

import { DataTable, type Column, type Density, type Pagination, type TableLabels } from '@/components/app/data-table'
import { IdentityMark, isInstrumentKind } from '@/components/app/identity'
import { LinkPending } from '@/components/app/link-pending'
import { Relative, type RelativeLabels } from '@/components/app/relative'
import { fill as fillTemplate } from '@/components/figure/labels'
import { Money } from '@/components/figure/money'
import { dec } from '@/domain/decimal'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { Link } from '@/i18n/navigation'
import type { Currency } from '@/lib/fmt/fmt-v0'
import type { LedgerEntryKind } from '@/lib/ledger/rules'
import type { OrgJournalLine } from '@/lib/queries/transfers/org'
import { routes, withQuery } from '@/lib/routes'

function cur(c: string): Currency {
  return c === 'TRY' ? 'TRY' : 'USD'
}

/** Where a row's transfer opens. `href` is a serialisable BASE (a server page cannot hand a
 *  function to this client component): the workspace passes its own URL ending in
 *  `sheet=transfer`, and the slice id is appended as `id`, so `sheet` and `id` stay adjacent
 *  for the sheet's focus return. Without it, the transfer sheet over a bare workspace — the
 *  match page it used to open answers 308 there since M3 (lib/routes.ts RETIRED). */
function transferHref(href: string | undefined, sliceId: string): string {
  return href === undefined ? routes.market.sheet('transfer', sliceId) : withQuery(href, { id: sliceId })
}

/** A journal line, optionally with the instrument of its transfer (blotter.ts `journalRowsOf`
 *  — the workspace passes it; the retired settlements page passed bare lines). */
type JournalLine = OrgJournalLine & { instrument?: string | null }

const UUID = /\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

/** An entry's description without the ids in it: the FALLBACK for an entry whose kind this
 *  build cannot read (`entryKind` null — an fx leg, a hand-inserted fixture), and for
 *  `entryLabel` called with no glosses (a unit test; <JournalTable> always has them). The descriptions are the ledger's own English machine text
 *  (lib/ledger/rules.ts: "payout for slice <uuid> — …"), and a uuid is not something a reader
 *  can use in a visible column (ui-rules §3); the transfer column already names the slice.
 *  The raw description, word for word, is in the CSV (`entry_description`). */
export function entryText(description: string): string {
  return description.replace(UUID, '').replace(/\s{2,}/g, ' ').trim()
}

/** The glosses an entry is read through: `kind` = transfers.entryKind.*, `reason` = the
 *  slice-state gloss (states.slice.*, the word the Transfers tab and the transfer sheet use
 *  for the same code), `refundBecause` = the raw transfers.settlementsPage.refundBecause
 *  template with its `{reason}`. Strings only, so they cross the server → client boundary. */
export type EntryGlosses = { kind: Record<LedgerEntryKind, string>; reason: Record<string, string>; refundBecause: string }

type EntryFields = Pick<OrgJournalLine, 'entryKind' | 'refundReason' | 'entryDescription'>

/** The Entry column's words: the kind's gloss, a refund's with its reason (debt #39). For a
 *  kind this build cannot read, or no glosses, the description without its ids (entryText).
 *  `g` stays optional on this helper so the fallback can be tested on its own; the table's
 *  `entryGlosses` is required, so the table can never reach it for a line whose kind it reads. */
export function entryLabel(r: EntryFields, g?: EntryGlosses): string {
  if (!g || !r.entryKind) return entryText(r.entryDescription)
  const reason = r.entryKind === 'refund' && r.refundReason ? g.reason[r.refundReason] : undefined
  return reason ? fillTemplate(g.refundBecause, { reason }) : g.kind[r.entryKind]
}

/** `title`: the entry's codes, which rule 10 puts one hover away and which read the same in
 *  both locales. The raw description only when there is no kind (it is then the visible text too). */
export function entryTitle(r: EntryFields): string {
  if (!r.entryKind) return r.entryDescription
  return r.refundReason ? `${r.entryKind} · ${r.refundReason}` : r.entryKind
}

/** The org's ledger lines. On the retired /market/settlements page: five columns under the
 *  settlements. In the workspace's Money tab (`?tab=money&view=journal`, debt #33) the same
 *  table in the blotter's shape — six columns, the transfer first and named by its
 *  instrument's IdentityMark dot and name (ADR-0010) as the Money tab's other two views name
 *  it, the date relative (ui-rules §3), the account a chip with its gloss rather than a
 *  snake_case code, and the blotter's own furniture passed straight through to <DataTable>:
 *  its toolbar (the view chips), `fill`, compact density, the page bar, the selected row and
 *  the roving keyboard stop on the transfer link (`data-primary`).

    The transfer column is drawn when `labels.transfer` is given; `names`, `accountGlosses`
    and `relative` fall back to the old page's code, code and <Stamp>.

    `entryGlosses` is REQUIRED (23 Sep 2026). While it was optional, a caller that dropped it
    fell back to the ledger's English machine text with every test still green, and a Turkish
    reader met English in the Entry column. Required, the compiler is the guard. */
export function JournalTable({
  rows,
  observedAt,
  labels,
  tableLabels,
  href,
  names,
  accountGlosses,
  entryGlosses,
  relative,
  where = 'market:settlements:journal',
  toolbar,
  density,
  fill,
  pagination,
  selectedKey,
  keyboardNavigation,
  regionLabel,
}: {
  rows: JournalLine[]
  observedAt: string
  labels: { posted: string; entry: string; account: string; debit: string; credit: string; reversal: string; caption: string; transfer?: string }
  tableLabels: TableLabels
  /** Base href for the transfer link (see `transferHref`); omitted → the bare workspace. */
  href?: string
  /** Instrument code → its display name; a code without one shows as the code. */
  names?: Record<string, string>
  /** Ledger account type code → its gloss (the code stays in the chip's `title`/`data-code`). */
  accountGlosses?: Record<string, string>
  /** Entry kind and refund reason → glosses (debt #39). Required: see the note above. */
  entryGlosses: EntryGlosses
  /** The posting date relative to `now` (lib/clock, passed in), the absolute one in `title`. */
  relative?: { now: string; labels: RelativeLabels }
  where?: string
  toolbar?: ReactNode
  density?: Density
  fill?: boolean
  pagination?: Pagination
  selectedKey?: string
  keyboardNavigation?: boolean
  regionLabel?: string
}) {
  const t = useTranslations('transfers')
  const accountWord = (type: string) => (t.has(`accountType.${type}` as never) ? t(`accountType.${type}` as never) : type)
  const transfer = labels.transfer
  const columns: Column<JournalLine>[] = [
    { id: 'posted', header: labels.posted, width: relative ? '12ch' : '20ch', accessor: (r) => (relative ? <Relative iso={r.postedAt} now={relative.now} labels={relative.labels} className="whitespace-nowrap" /> : <Stamp iso={r.postedAt} />) },
    {
      id: 'entry',
      header: labels.entry,
      width: transfer ? '26ch' : '38ch',
      clip: true,
      // The reversal chip LEADS: after the text, a clipped column cut off the one word that
      // says this line undoes another (a refund is a reversing entry, never an edit). It is a
      // line type, not a state: the neutral chip. The kind is words, never a colour — it is
      // neither a state nor a direction (ADR-0008, ADR-0010 §7). `data-entry-kind`, not
      // `data-code`, so a `[data-code]` chip selector never matches the text.
      accessor: (r) => (
        <span title={entryTitle(r)} data-entry-kind={r.entryKind ?? undefined}>
          {r.reversal ? <StateChip className="mr-2" code="reversal" gloss={labels.reversal} /> : null}
          {entryLabel(r, entryGlosses)}
        </span>
      ),
    },
    {
      id: 'account',
      header: labels.account,
      width: transfer ? '16ch' : '20ch',
      clip: true,
      // The caller's gloss, else this area's own word (transfers.accountType.*), else the
      // code as itself — never a bare code chip in a visible column (Wave 1 quiet pass).
      accessor: (r) => <StateChip code={r.accountType} gloss={accountGlosses?.[r.accountType] ?? accountWord(r.accountType)} />,
    },
    { id: 'debit', header: labels.debit, width: transfer ? '16ch' : '18ch', align: 'right', accessor: (r) => (dec(r.debit).isZero() ? '—' : <Money v={r.debit} currency={cur(r.currency)} />) },
    { id: 'credit', header: labels.credit, width: transfer ? '16ch' : '18ch', align: 'right', accessor: (r) => (dec(r.credit).isZero() ? '—' : <Money v={r.credit} currency={cur(r.currency)} />) },
  ]
  if (transfer) {
    columns.unshift({
      id: 'transfer',
      header: transfer,
      width: '24ch',
      clip: true,
      accessor: (r) => {
        if (!r.sliceId) return '—'
        const code = r.instrument ?? null
        const name = code ? (names?.[code] ?? code) : transfer
        return (
          <Link
            href={transferHref(href, r.sliceId)}
            scroll={href === undefined ? undefined : false}
            data-primary=""
            data-testid={`journal-transfer-${r.lineId}`}
            title={code ? `${name} · ${code}` : name}
            className="plain flex min-w-0 items-center gap-2 font-medium text-foreground transition-colors hover:text-muted-foreground"
          >
            {code && isInstrumentKind(code) ? <IdentityMark instrument={code} className="shrink-0" /> : null}
            <span className="min-w-0 truncate">{name}</span>
            <LinkPending />
          </Link>
        )
      },
    })
  }
  return (
    <DataTable
      where={where}
      rows={rows}
      rowKey={(r) => r.lineId}
      caption={{ observedAt, note: labels.caption }}
      labels={tableLabels}
      columns={columns}
      toolbar={toolbar}
      density={density}
      fill={fill}
      pagination={pagination}
      selectedKey={selectedKey}
      keyboardNavigation={keyboardNavigation}
      regionLabel={regionLabel}
    />
  )
}
