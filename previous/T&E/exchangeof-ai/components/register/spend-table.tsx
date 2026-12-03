/* <SpendTable> — Spend's door into the house <DataTable> (W3-L4, 26 Sep 2026; w3-register.md §4.6,
   §6.1; DESIGN-DIRECTION T2).

   <DataTable> is a client component and its accessors are functions, which cannot cross the
   server → client boundary, so the server page builds each ROW — an `AppObservation` for every
   number, a rendered node for everything else, the href the row opens and its two-line mobile
   form — and this wrapper supplies the accessors. The same shape as <RegisterTable>, with the
   three things a T2 table page needs that <RegisterTable> does not forward:

     · THE WHOLE ROW OPENS (`href`): the row's name is its link (`data-row-link`), and a click
       anywhere else on the row clicks that link (DataTable `rowHref`);
     · STACKED ROWS UNDER 640px (`mobile`): name and one right-hand figure, then one muted line —
       no sideways scroll at 390 (DataTable `mobileRow` + `stackBelow: 'sm'`);
     · A ROW WITH NO FIGURES: the "{n} more" row. A numeric column here renders its own
       <FigureCell> (right-aligned and tabular, as DataTable draws a numeric column), and a row
       that carries no observation for it leaves the cell empty — never an em dash that claims a
       value is missing where there is no value to have.

   21st.dev, searched 26 Sep 2026 ("spend breakdown by team table share column cost analytics"):
   #29468 Leaderboard Table, #29463, #30455 Sankey, #21218, #6611, #2708, #28342, #6417 — score
   bars, charts, pricing grids and status-badge tables, each a chart-in-a-table or a second
   primitive set. The house DataTable (shadcn/data-table #1050 over the stock Table) is the table. */
'use client'
'use no memo' // DataTable's TanStack table returns unmemoisable functions (docs/adr/0001-pins.md)

import { MoreHorizontal } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

import { DataTable, type Column, type MobileRow, type TableLabels } from '@/components/app/data-table'
import { FigureCell } from '@/components/figure/figure-cell'
import type { FigureLabels } from '@/components/figure/labels'
import type { RegisterState } from '@/components/register/action-state'
import { Banner, RegisterForm, type BannerLabels } from '@/components/register/form'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useRouter } from '@/i18n/navigation'
import { toggleRuleAction } from '@/lib/actions/register/attribution'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'

export type SpendColumn = {
  id: string
  header: string
  /** A numeric column: its cells are observations, drawn at this unit and precision. */
  unit?: Unit
  decimals?: number
  width?: string
  clip?: boolean
  hideBelowMd?: boolean
}

export type SpendTableRow = {
  key: string
  /** The record this row opens; its name cell carries the link (`data-row-link`). */
  href?: string
  /** An observation per numeric column, a node per other column; absent is an empty cell. */
  cells: Record<string, AppObservation | ReactNode>
  /** The row as two lines under 640px. With `href`, `title` is plain text: the row is the link. */
  mobile?: MobileRow
}

export function SpendTable({
  columns,
  rows,
  where,
  labels,
  figureLabels,
  caption,
  regionLabel,
}: {
  columns: SpendColumn[]
  rows: SpendTableRow[]
  where: string
  labels: TableLabels
  figureLabels?: Partial<FigureLabels>
  caption: { observedAt: string; note?: string }
  /** What this table is, for its scroll region and its stacked list. */
  regionLabel: string
}) {
  const cols: Column<SpendTableRow>[] = columns.map((c) => {
    const unit = c.unit
    return unit !== undefined
      ? {
          id: c.id,
          header: c.header,
          align: 'right' as const,
          width: c.width,
          clip: c.clip,
          hideBelowMd: c.hideBelowMd,
          accessor: (r: SpendTableRow) => {
            const o = r.cells[c.id] as AppObservation | undefined
            if (!o) return null
            const cell = <FigureCell o={o} column={{ unit, decimals: c.decimals ?? 2 }} where={`${where}:${c.id}`} labels={figureLabels} />
            /* A withheld value keeps its reason CODE where <Suppressed> keeps it — `data-reason`,
               for a test or an export — while the cell shows the words or the greyed amount. */
            return o.suppressed ? <span data-reason={o.suppressed.reason}>{cell}</span> : cell
          },
        }
      : {
          id: c.id,
          header: c.header,
          width: c.width,
          clip: c.clip,
          hideBelowMd: c.hideBelowMd,
          accessor: (r: SpendTableRow) => (r.cells[c.id] ?? null) as ReactNode,
        }
  })
  const opens = rows.some((r) => r.href !== undefined)
  const stacks = rows.some((r) => r.mobile !== undefined)
  return (
    <DataTable
      columns={cols}
      rows={rows}
      rowKey={(r) => r.key}
      caption={caption}
      labels={labels}
      figureLabels={figureLabels}
      where={where}
      regionLabel={regionLabel}
      rowHref={opens ? (r) => r.href : undefined}
      mobileRow={stacks ? (r) => r.mobile ?? { title: r.key } : undefined}
      stackBelow={stacks ? 'sm' : undefined}
    />
  )
}

/* <RuleMenu> — the rules table's one row action, in the row's `⋯` (the spending-rules sheet;
   w3-register.md §4.6 "a row ⋯ Disable/Enable for writers"; DESIGN-DIRECTION T2 "Row actions":
   rare actions go in a last-column `⋯`, a ghost icon whose `aria-label` names the row).

   The pattern of 21st.dev #23696 "Table Row Actions" (searched again 26 Sep 2026, "rules table
   row overflow menu enable disable toggle": #23696, #22175, #396, #16937, #505, #723, #94, #9291),
   built from the STOCK dropdown menu and button — #23696's registry payload ships a second
   primitive set that would overwrite components/ui/dropdown-menu.tsx (rule 16), the verdict
   <MoreMenu> already records. <MoreMenu> holds links; this item submits a form, so it lives here.

   The menu portals out of the form, so its item presses the form's own hidden submit: the
   action is `toggleRuleAction` through <RegisterForm> (the idempotency key, the locale, the
   refusal banner), exactly as the Disable button on /register/attribution posted it. Enabling
   and disabling are both reversible, so there is no confirmation step. On `ok` the sheet is read
   again (`router.refresh()`), so the row shows its new state; a refusal is one sentence at the
   row. Pending: the trigger is busy and disabled until the answer arrives. */
export function RuleMenu({
  ruleId,
  active,
  locale,
  label,
  item,
  banner,
}: {
  ruleId: string
  active: boolean
  locale: 'en' | 'tr'
  /** The trigger's accessible name: the row's own words ("Project: acme-search"). */
  label: string
  /** "Disable" or "Enable". */
  item: string
  banner: BannerLabels
}) {
  return (
    <RegisterForm action={toggleRuleAction} locale={locale} hidden={{ ruleId, active: active ? 'false' : 'true' }} className="inline-flex flex-col items-end gap-1">
      {(state) => <RuleMenuBody state={state} label={label} item={item} banner={banner} />}
    </RegisterForm>
  )
}

function RuleMenuBody({ state, label, item, banner }: { state: RegisterState; label: string; item: string; banner: BannerLabels }) {
  const submit = useRef<HTMLButtonElement>(null)
  const router = useRouter()
  const { pending } = useFormStatus()
  useEffect(() => {
    if (state.status === 'ok') router.refresh()
  }, [state, router])
  return (
    <>
      {state.status === 'refused' || state.status === 'error' ? <Banner state={state} labels={banner} /> : null}
      <button ref={submit} type="submit" hidden tabIndex={-1} aria-hidden="true" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={label} title={label} aria-busy={pending || undefined} disabled={pending} data-rule-menu="">
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem onSelect={() => submit.current?.click()} data-rule-toggle="">
            {item}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
