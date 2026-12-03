/* <ShortcutsSheet> — the list `?` opens (plan v4.1 §1.3 "Keyboard", 22 Sep 2026).

   HAND-WRITTEN, AND WHY. `laziekiki/keyboard-shortcuts` (21st #26919) was pulled and read. It
   hand-rolls its own portal and focus trap — a second dialog implementation beside Radix's —
   and portals its `<kbd>`s past any `.catalog` wrapper, so the app's base styles would restyle
   them. What it gets right is kept: `parseCombo`/`glyph` (⌘ on a Mac, Ctrl elsewhere, decided
   AFTER mount so the server and the first client render agree) and the typing guard (in
   components/app/shortcuts.tsx). The shell is shadcn's own `Sheet` and the keys are its `Kbd`.

   SEVEN ROWS, EVERY ONE REAL. Each row names a key something in the product actually answers:
     ⌘K                 components/app/command-palette.tsx
     ?                  this sheet (components/app/shortcuts.tsx)
     ↑ ↓ · Home End     DataTable's roving tabIndex over a table's primary links
     Enter              follows the focused row's link (the browser's own)
     Esc                Radix closes the top sheet or dialog; ProvenanceDismiss closes a
                        provenance popover; on the market it clears the selected row
     ⌘B                 the sidebar's own toggle (components/ui/sidebar.tsx)
     ⌘↵                 submits the ticket's form from any field in it (the form's onKeyDown)
   No `j`/`k` in a table (plan §8: rejected) — the arrows are what a reader already knows
   (recognition over recall, Nielsen 6).

   TWO MORE FOR STAFF (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md W5-15). A staff sheet steps
   through its list with J and K (components/staff/sheet-stepper.tsx) and `g t` goes to the area's
   list (components/app/shortcuts.tsx). Their rows are drawn only for a staff seat (`staff`), and
   only once the messages carry their words (`common.shortcuts.row.step`, `.row.list`): a row
   whose key does nothing on this seat's screens is not a row. The count in
   `data-shortcuts-rows` is the rows drawn.

   THIS SCREEN replaces coachmarks: on /market, four sentences say what the four regions are
   for — once, on request, never as an overlay the reader must dismiss before working. */
'use client'

import { Fragment, useSyncExternalStore, type ReactNode } from 'react'
import { XIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'

const WIDE = 'data-[side=right]:data-[slot=sheet-content]:w-full data-[side=right]:data-[slot=sheet-content]:sm:max-w-md'

export type ShortcutRowKey = 'palette' | 'help' | 'rows' | 'follow' | 'dismiss' | 'sidebar' | 'submit'

/** The staff-only rows (Wave 5): J / K in a staff sheet, and `g t`. */
export type StaffShortcutRowKey = 'step' | 'list'

/** The `common.shortcuts` block, read with `t.raw`. */
export type ShortcutsSheetLabels = {
  title: string
  description: string
  everywhere: string
  screen: string
  close: string
  row: Record<ShortcutRowKey, string> & Partial<Record<StaffShortcutRowKey, string>>
  key: { command: string; control: string; up: string; down: string; home: string; end: string; enter: string; escape: string }
  /** The switch for the single-character shortcut (`?`) — WCAG 2.2 SC 2.1.4. */
  singleKey: string
  singleKeyNote: string
}

/** One region of the market workspace, said in one sentence (`common.workspace.tour`). */
export type TourRow = { key: string; name: string; body: string }

/** A key combination, as data: `mod` resolves to ⌘ or Ctrl after mount. */
type Key = 'mod' | 'K' | 'B' | '/' | '?' | 'up' | 'down' | 'home' | 'end' | 'enter' | 'escape' | 'J' | 'g' | 't'

const STAFF_ROWS: { key: StaffShortcutRowKey; combos: Key[][] }[] = [
  // J next, K previous — single keys, off with the switch below.
  { key: 'step', combos: [['J'], ['K']] },
  // `g` then `t`: a sequence, drawn as two keys.
  { key: 'list', combos: [['g', 't']] },
]

const ROWS: { key: ShortcutRowKey; combos: Key[][] }[] = [
  { key: 'palette', combos: [['mod', 'K']] },
  // ⌘/ always; `?` alone only while single-character shortcuts are on (the switch below).
  { key: 'help', combos: [['mod', '/'], ['?']] },
  { key: 'rows', combos: [['up'], ['down'], ['home'], ['end']] },
  { key: 'follow', combos: [['enter']] },
  { key: 'dismiss', combos: [['escape']] },
  { key: 'sidebar', combos: [['mod', 'B']] },
  { key: 'submit', combos: [['mod', 'enter']] },
]

/** ⌘ on Apple platforms, Ctrl elsewhere. Read through `useSyncExternalStore` with a server
 *  snapshot of `null`, so hydration renders exactly what the server did and the platform is
 *  resolved after mount — never a hydration mismatch, never a guess on the server. */
function isApple(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
  const platform = nav.userAgentData?.platform ?? nav.platform ?? ''
  return /mac|iphone|ipad|ipod/i.test(platform)
}
const noSubscribe = () => () => {}
const serverPlatform = () => null

export function ShortcutsSheet({
  open,
  onOpenChange,
  labels,
  tour,
  singleKey,
  onSingleKeyChange,
  staff = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  labels: ShortcutsSheetLabels
  /** The "This screen" rows, or null on a screen that has none. */
  tour: TourRow[] | null
  /** Whether `?` alone opens this sheet; the reader turns it off here (SC 2.1.4). */
  singleKey: boolean
  onSingleKeyChange: (on: boolean) => void
  /** A staff seat's screen: J / K and `g t` answer here, so their rows are drawn. */
  staff?: boolean
}) {
  const apple = useSyncExternalStore<boolean | null>(noSubscribe, isApple, serverPlatform)
  const rows: { key: ShortcutRowKey | StaffShortcutRowKey; label: string; combos: Key[][] }[] = [
    ...ROWS.map((r) => ({ ...r, label: labels.row[r.key] })),
    ...(staff ? STAFF_ROWS.flatMap((r) => (labels.row[r.key] ? [{ ...r, label: labels.row[r.key] as string }] : [])) : []),
  ]

  const glyph = (k: Key): { text: string; name: string } => {
    switch (k) {
      case 'mod':
        return apple === false ? { text: 'Ctrl', name: labels.key.control } : { text: '⌘', name: labels.key.command }
      case 'up':
        return { text: '↑', name: labels.key.up }
      case 'down':
        return { text: '↓', name: labels.key.down }
      case 'home':
        return { text: 'Home', name: labels.key.home }
      case 'end':
        return { text: 'End', name: labels.key.end }
      case 'enter':
        return { text: '↵', name: labels.key.enter }
      case 'escape':
        return { text: 'Esc', name: labels.key.escape }
      default:
        return { text: k, name: k }
    }
  }

  const combo = (keys: Key[]): ReactNode => (
    <KbdGroup>
      {keys.map((k) => {
        const g = glyph(k)
        return (
          <Kbd key={k} title={g.name}>
            <span aria-hidden>{g.text}</span>
            <span className="sr-only">{g.name}</span>
          </Kbd>
        )
      })}
    </KbdGroup>
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" showCloseButton={false} data-shortcuts-sheet className={WIDE}>
        <ScrollArea className="h-full min-h-0">
          <SheetHeader className="pr-12">
            <SheetTitle>{labels.title}</SheetTitle>
            <SheetDescription>{labels.description}</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-6 px-4 pb-6">
            <section aria-labelledby="shortcuts-everywhere">
              <h3 id="shortcuts-everywhere" className="m-0 mb-2 text-callout font-medium">
                {labels.everywhere}
              </h3>
              <dl className="m-0 overflow-hidden rounded-lg border" data-shortcuts-rows={rows.length}>
                {rows.map((row) => (
                  <div key={row.key} data-shortcut={row.key} className="flex items-center justify-between gap-4 border-b px-3 py-2 last:border-b-0">
                    <dt className="text-footnote">{row.label}</dt>
                    <dd className="m-0 flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      {row.combos.map((keys, i) => (
                        <Fragment key={i}>{combo(keys)}</Fragment>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
              {/* WCAG 2.2 SC 2.1.4: a shortcut that is one printable character must be able to
                  be turned off — a speech or switch user "types" characters without meaning a
                  command. ⌘/ keeps working either way. */}
              <div className="mt-3 flex items-start justify-between gap-4">
                <label htmlFor="shortcuts-single-key" className="flex flex-col gap-0.5 text-footnote">
                  <span>{labels.singleKey}</span>
                  <span className="text-caption text-muted-foreground">{labels.singleKeyNote}</span>
                </label>
                <Switch id="shortcuts-single-key" checked={singleKey} onCheckedChange={onSingleKeyChange} className="mt-0.5 shrink-0" />
              </div>
            </section>

            {tour && tour.length > 0 ? (
              <section aria-labelledby="shortcuts-screen" data-shortcuts-tour>
                <h3 id="shortcuts-screen" className="m-0 mb-2 text-callout font-medium">
                  {labels.screen}
                </h3>
                <dl className="m-0 flex flex-col gap-3">
                  {tour.map((r) => (
                    <div key={r.key} data-tour={r.key}>
                      <dt className="text-footnote font-medium">{r.name}</dt>
                      <dd className="m-0 text-footnote text-muted-foreground">{r.body}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
          </div>
        </ScrollArea>
        <SheetClose asChild>
          <Button type="button" variant="ghost" size="icon-sm" className="absolute top-3 right-3" aria-label={labels.close}>
            <XIcon aria-hidden />
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  )
}
