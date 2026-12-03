/* <Shortcuts> — the product's one document-level key listener (plan v4.1 §1.3, 22 Sep 2026).

     <Shortcuts labels={t.raw('common.shortcuts')} listHref={…} />      mounted ONCE, by <Shell>

   Three keys, and a deliberate list of what it does NOT do:

     ?     opens the shortcuts sheet (components/app/shortcuts-sheet.tsx)
     Esc   on the market workspace, clears the selected board row (`?sel=` and the `?ticket=`
           it chose) — the ticket falls back to the seat's default, nothing else moves
     g t   (Wave 5, A5 W5-15) a staff seat goes to this area's list — `listHref`, which <Shell>
           passes for a staff, index, provider or regulator seat and never for a customer. Two
           characters within a second and a half, measured on the events' own `timeStamp`
           (never the wall clock); `g d` is dropped

     J K   step a staff sheet — the sheet's own listener (components/staff/sheet-stepper.tsx),
           which reads the single-key switch and the typing guard exported below

     ⌘K    is the command palette's own listener (components/app/command-palette.tsx)
     ⌘B    is the sidebar's own (components/ui/sidebar.tsx)
     ↑ ↓ Home End Enter   live in DataTable's roving tabIndex, where the focus is
     ⌘↵    lives on the ticket's <form onKeyDown>, because this listener is inert while typing

   INERT WHILE TYPING, INERT UNDER A DIALOG — the ProvenanceDismiss pattern
   (components/figure/provenance-dismiss.tsx). A `?` typed into a field is a character, not a
   command; an Escape pressed inside a sheet, a dialog, a menu or a listbox belongs to that
   layer (Radix closes it), and an Escape over an open provenance popover belongs to
   ProvenanceDismiss. This listener never calls preventDefault on anything it does not act on,
   and it checks `defaultPrevented` first, so a layer that handled the key keeps it.

   NO `useSearchParams`. Shell renders on every page, some of them static; a search-param hook
   here would force a Suspense boundary around the whole shell. The URL is read at the moment
   the key is pressed (`window.location`), which is also the only moment it matters.

   Labels arrive raw from the server (`common.shortcuts`); the Close name is read from the
   client message provider the root layout mounts (`common.sheet.close`), so the one prop the
   contract fixes stays the one prop. The Market's "This screen" tour (instruments, board,
   ticket, blotter) described regions Wave 2 removed and went at its closing gate (25 Sep 2026):
   the page by role says what it is on its own. */
'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { ShortcutsSheet, type ShortcutsSheetLabels } from '@/components/app/shortcuts-sheet'
import { usePathname, useRouter } from '@/i18n/navigation'
import { routes, withQuery } from '@/lib/routes'

export type ShortcutsLabels = Record<string, unknown>

/** A field that takes text: its keys are characters, never commands. Exported for the staff
 *  sheet's J / K (components/staff/sheet-stepper.tsx), so the two listeners agree on what typing
 *  is. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(type)
  }
  const role = target.getAttribute('role')
  return role === 'textbox' || role === 'combobox' || role === 'searchbox'
}

/** A layer that owns the keyboard right now: a sheet, a dialog, a menu, an open listbox. */
function layerOpen(): boolean {
  return !!document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')
}

/** Per-viewer: `off` turns the single-character `?` off (WCAG 2.2 SC 2.1.4). Browser storage
 *  is the right home — a convenience of this reader on this device, never shared state — and
 *  every access is guarded: blocked storage falls back to this page's memory. Read through
 *  `useSyncExternalStore` (server snapshot "on"), the pattern the sheet uses for ⌘ vs Ctrl. */
const SINGLE_KEY_STORE = 'te-keys-single'
let singleKeyMemory: boolean | null = null
const singleKeyListeners = new Set<() => void>()
function readSingleKey(): boolean {
  if (singleKeyMemory !== null) return singleKeyMemory
  try {
    return window.localStorage.getItem(SINGLE_KEY_STORE) !== 'off'
  } catch {
    return true
  }
}
function writeSingleKey(on: boolean): void {
  singleKeyMemory = on
  try {
    if (on) window.localStorage.removeItem(SINGLE_KEY_STORE)
    else window.localStorage.setItem(SINGLE_KEY_STORE, 'off')
  } catch {
    /* storage refused: the memory above still holds for this page */
  }
  for (const l of singleKeyListeners) l()
}
function subscribeSingleKey(l: () => void): () => void {
  singleKeyListeners.add(l)
  return () => singleKeyListeners.delete(l)
}
const serverSingleKey = () => true

/** Whether single-character shortcuts are on for this reader (`?`, `g t`, a staff sheet's J / K):
 *  one switch for all of them, the one the shortcuts sheet shows (WCAG 2.2 SC 2.1.4). */
export function useSingleKey(): boolean {
  return useSyncExternalStore(subscribeSingleKey, readSingleKey, serverSingleKey)
}

/** How long the `t` of `g t` may follow the `g`, in milliseconds of event time. */
const SEQUENCE_MS = 1500

export function Shortcuts({ labels, listHref = null }: { labels: ShortcutsLabels; listHref?: string | null }) {
  const [open, setOpen] = useState(false)
  const singleKey = useSingleKey()
  const pathname = usePathname()
  const router = useRouter()
  const t = useTranslations('common')

  useEffect(() => {
    /* The `g` of `g t`: the event time of the last `g` pressed, or null. A value in the closure,
       not state — nothing renders from it, and the listener is rebuilt when its inputs change. */
    let gAt: number | null = null
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return
      // ⌘/ (Ctrl+/ elsewhere): the shortcut that always works, even with `?` switched off.
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key === '/') {
        if (layerOpen()) return
        e.preventDefault()
        setOpen(true)
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTyping(e.target)) return
      if (layerOpen()) return

      if (e.key === '?' && singleKey) {
        e.preventDefault()
        setOpen(true)
        return
      }

      /* `g t` — this area's list (A5 W5-15). Single characters, so it follows the same switch. */
      if (listHref && singleKey && (e.key === 'g' || e.key === 't')) {
        if (e.key === 'g') {
          gAt = e.timeStamp
          return
        }
        const after = gAt
        gAt = null
        if (after !== null && e.timeStamp - after <= SEQUENCE_MS) {
          e.preventDefault()
          router.push(listHref)
        }
        return
      }
      gAt = null

      if (e.key === 'Escape') {
        // A provenance popover open under the pointer or the focus is ProvenanceDismiss's.
        if (document.querySelector('.prov:hover, .prov:focus-within')) return
        // Inside the ticket, Escape belongs to the reader's own work there (a select, a field
        // they just left): it never throws the ticket away (22 Sep 2026, the M2 review).
        if (e.target instanceof HTMLElement && e.target.closest('[data-ticket]')) return
        if (pathname !== routes.market.root) return
        const params = new URLSearchParams(window.location.search)
        if (!params.has('sel')) return
        params.delete('sel')
        params.delete('ticket')
        e.preventDefault()
        router.replace(withQuery(routes.market.root, Object.fromEntries(params)), { scroll: false })
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [pathname, router, singleKey, listHref])

  const sheetLabels = { ...(labels as Omit<ShortcutsSheetLabels, 'close'>), close: t('sheet.close') } as ShortcutsSheetLabels
  return (
    <ShortcutsSheet
      open={open}
      onOpenChange={setOpen}
      labels={sheetLabels}
      tour={null}
      singleKey={singleKey}
      onSingleKeyChange={writeSingleKey}
      staff={listHref !== null}
    />
  )
}
