/* <InboxSheet> — the bell and the sheet it opens (plan v4.1 §1.4, 22 Sep 2026).

   The client half of <InboxBell>. The server renders every row; this owns only what a server
   cannot: the open state, the archive (a per-viewer move kept in this browser), the cursor
   cookie, and the two rules that keep the inbox from fighting the workspace.

   NEVER TWO DIALOGS. A row's link may open a record sheet (`?sheet=transfer&id=…`, a
   <RouteSheet>). Two modal dialogs stacked is a focus trap inside a focus trap, and Escape
   would close the wrong one. So the moment the URL changes while the inbox is open — a
   `?sheet=` appearing, or a row that leads to another page — the inbox closes itself, and the
   record takes the screen alone.

   THE CURSOR. Opening the bell writes `te-seen=<instant>` (path=/, a year, lax — the
   theme-switch.tsx:31 pattern). The instant is the BUSINESS clock's, taken on the server at
   the render the reader is looking at (`now`), never the wall clock: "seen" means "saw this
   list", and `pnpm clock advance` must move it with everything else (CLAUDE.md rule 4). The
   next render's "What changed" starts from it (lib/queries/inbox.ts SEEN_COOKIE — the same
   name; tests/perimeter/inbox-sessions.test.ts holds the two spellings together).

   THE COUNT is Home's (W2 F2, R14): the rows that are the reader's to act on, never archived.
   The archive is now "What changed"'s alone, read through an external store whose server
   snapshot is empty (storage is per browser and may be absent — a private window, blocked site
   data), so hydration matches the server exactly.

   `SheetContent` gets the same width class <RouteSheet> documents (a 0-3-0 selector, because
   the stock `data-[side=right]:sm:max-w-sm` outranks a plain `sm:max-w-*` and `cn` is not
   tailwind-merge). Its own Close button carries `common.sheet.close`.

   THE STAFF BELL (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.6) is this sheet with
   `changes={null}`: its rows are the counted rows of the seat's work lists (components/staff/
   staff-bell.tsx), and there is no "What changed" fold. The cursor cookie is still written on
   open — harmless, and one code path for both bells. */
'use client'

import { BellIcon, XIcon } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

import { Inbox, type InboxEntry, type InboxLabels } from '@/components/app/inbox'
import { fill } from '@/components/figure/labels'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { usePathname } from '@/i18n/navigation'
import { count } from '@/lib/fmt/fmt-v0'

/** lib/queries/inbox.ts SEEN_COOKIE — spelled out because that module is server-only. */
const SEEN_COOKIE = 'te-seen'
/** Where this browser keeps the reader's archived row keys. A convenience, never the record. */
const ARCHIVE_KEY = 'te-inbox-archived'
/** Enough for any real inbox; bounds what a stale browser can accumulate. */
const ARCHIVE_MAX = 200

const WIDE = 'data-[side=right]:data-[slot=sheet-content]:w-full data-[side=right]:data-[slot=sheet-content]:sm:max-w-md'

export type InboxSheetLabels = InboxLabels & {
  title: string
  description: string
  /** `common.sheet.close`. */
  close: string
  waitingNone: string
  waitingOne: string
  /** Carries `{n}` — the bell's accessible name when two or more items wait. */
  waiting: string
}

/* THE ARCHIVE STORE. `useSyncExternalStore` over this browser's storage: the server snapshot
   is "nothing archived", so hydration matches the server byte for byte and the stored moves
   apply right after. `memory` keeps a move for the life of the page when storage refuses it
   (a private window, blocked site data, a full quota). A `storage` event keeps two tabs in
   step. */
const ARCHIVE_EVENT = 'te-inbox-archive'
let memory: string | null = null

function archiveSnapshot(): string {
  if (memory !== null) return memory
  try {
    return window.localStorage.getItem(ARCHIVE_KEY) ?? '[]'
  } catch {
    return '[]'
  }
}

function subscribeArchive(onChange: () => void): () => void {
  window.addEventListener('storage', onChange)
  window.addEventListener(ARCHIVE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(ARCHIVE_EVENT, onChange)
  }
}

const serverArchive = () => '[]'

function parseArchive(raw: string): ReadonlySet<string> {
  try {
    const parsed: unknown = JSON.parse(raw)
    return new Set(Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string').slice(-ARCHIVE_MAX) : [])
  } catch {
    return new Set()
  }
}

function writeArchive(keys: ReadonlySet<string>): void {
  const raw = JSON.stringify([...keys].slice(-ARCHIVE_MAX))
  memory = raw
  try {
    window.localStorage.setItem(ARCHIVE_KEY, raw)
    memory = null
  } catch {
    // Storage refused: `memory` holds the move for this page; it will not survive a reload.
  }
  window.dispatchEvent(new Event(ARCHIVE_EVENT))
}

export function InboxSheet({
  now,
  labels,
  needs,
  changes,
  partial,
  since,
}: {
  /** The business clock at the server render — what `te-seen` records on open. */
  now: string
  labels: InboxSheetLabels
  needs: InboxEntry[]
  /** What changed since the last look; null draws no fold (the staff bell). */
  changes: InboxEntry[] | null
  partial: boolean
  since: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const archiveRaw = useSyncExternalStore(subscribeArchive, archiveSnapshot, serverArchive)
  const archived = useMemo(() => parseArchive(archiveRaw), [archiveRaw])
  const pathname = usePathname()
  const search = useSearchParams()
  const here = `${pathname}?${search.toString()}`
  const openedAt = useRef<string | null>(null)

  // Close on any navigation made while open (a row's link, a `?sheet=` appearing).
  useEffect(() => {
    if (open && openedAt.current !== null && here !== openedAt.current) setOpen(false)
  }, [here, open])

  const onOpenChange = useCallback(
    (next: boolean) => {
      if (next) {
        openedAt.current = here
        document.cookie = `${SEEN_COOKIE}=${now}; path=/; max-age=31536000; samesite=lax`
      }
      setOpen(next)
    },
    [here, now],
  )

  const move = useCallback(
    (key: string, into: boolean) => {
      const next = new Set(archived)
      if (into) next.add(key)
      else next.delete(key)
      writeArchive(next)
    },
    [archived],
  )

  // Home's count (R14): every need is the reader's to act on, and no need is archived — a row
  // leaves when the fact behind it does (W2 F2).
  const n = needs.length
  const name = n === 0 ? labels.waitingNone : n === 1 ? labels.waitingOne : fill(labels.waiting, { n: count(n) })

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* GHOST (Round 4 polish §1.5, 11 Oct 2026): the header already has its hairline, so its
          controls draw no box of their own — the bell and Search are ghost, a fill on hover. */}
      <SheetTrigger asChild>
        <Button type="button" variant="ghost" size={n > 0 ? 'default' : 'icon'} data-inbox-trigger data-count={n} aria-label={name} title={name}>
          <BellIcon aria-hidden />
          {n > 0 ? (
            <span aria-hidden className="text-footnote tabular-nums">
              {count(n)}
            </span>
          ) : null}
        </Button>
      </SheetTrigger>
      <SheetContent side="right" showCloseButton={false} data-inbox-sheet className={WIDE}>
        <ScrollArea className="h-full min-h-0">
          <SheetHeader className="pr-12">
            <SheetTitle>{labels.title}</SheetTitle>
            <SheetDescription>{labels.description}</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6" data-template="work-list">
            <Inbox
              needs={needs}
              changes={changes}
              archived={archived}
              onArchive={(k) => move(k, true)}
              onRestore={(k) => move(k, false)}
              since={since}
              partial={partial}
              labels={labels}
            />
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
