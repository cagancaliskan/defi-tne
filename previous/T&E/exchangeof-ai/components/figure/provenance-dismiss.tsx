'use client'
/* Escape dismisses an open provenance popover. WCAG 2.2 SC 1.4.13 "Content on Hover or
   Focus" requires additional content to be DISMISSIBLE without moving the pointer and
   without moving focus. ADR-0005 shipped without it and said so; this is that gap closed.

   ONE LISTENER FOR THE WHOLE DOCUMENT, and no state on any figure. A page can carry two
   hundred figures; two hundred `useState`s to answer one key is the wrong shape, and any
   per-figure state would have to live in `<Figure>` — which is a server component whose
   static markup is byte-pinned by tests/golden. Nothing here touches that markup. The
   golden files do not move because of this file, and they must not: if a run ever asks to
   update them after a change to this component, the change is wrong.

   HOW IT DISMISSES SOMETHING CSS OPENED. The popover opens from `:hover` and
   `:focus-within` (app/globals.css). Focus is dismissible directly — blur the trigger.
   Hover is not: the pointer is still over the number and `:hover` is still true, so the only
   way to suppress it without moving the pointer is to say so in a way the stylesheet can
   read. `data-prov-dismissed` on <html> does that, and app/globals.css re-clips the panel
   while it is set.

   It clears on the next pointer move or the next keystroke, so the suppression lasts
   exactly as long as the gesture that asked for it. Dismissing one popover does not
   disable the others for the rest of the session.

   It does nothing at all unless a popover is actually open, and it never calls
   preventDefault or stopPropagation: Escape belongs to the ⌘K palette and to every dialog
   too, and a key handler that swallows it for them would trade one defect for a worse one.

   A CLICK FOCUSES THE TRIGGER (24 Sep 2026, ADR-0005 amendment). Safari on macOS and iOS
   does not focus a <button> on click or tap, so "a tap focuses the button, which is
   focus-within" — the whole of how a touch reader opens the popover — was false there. One
   more document listener makes it true: a click inside a `[data-provenance-trigger]` focuses
   that trigger. Where the browser already focused it this is a no-op. It adds no markup, so
   the golden bytes do not move. */
import { useEffect } from 'react'

const FLAG = 'data-prov-dismissed'

export function ProvenanceDismiss() {
  useEffect(() => {
    const root = document.documentElement
    const clear = () => root.removeAttribute(FLAG)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') {
        clear()
        return
      }
      // Only when something is actually open. `:hover` and `:focus-within` are the two
      // states the stylesheet opens on, so they are the two to ask about.
      if (!document.querySelector('.prov:hover, .prov:focus-within')) return

      const active = document.activeElement
      if (active instanceof HTMLElement && active.closest('.prov')) active.blur()
      root.setAttribute(FLAG, '')
    }

    // Safari does not focus a button on click or tap; the popover opens on focus-within.
    const onClick = (e: MouseEvent) => {
      const t = (e.target as Element | null)?.closest?.('[data-provenance-trigger]')
      if (t instanceof HTMLElement) t.focus()
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointermove', clear, { passive: true })
    document.addEventListener('click', onClick)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointermove', clear)
      document.removeEventListener('click', onClick)
      clear()
    }
  }, [])

  return null
}
