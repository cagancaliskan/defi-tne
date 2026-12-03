'use client'

/* useEffectiveTheme() — the ground the page is ACTUALLY painted on, light or dark (the landing
   rebuild, 14 Oct 2026). The hero's screen band shows the product in the theme of the page around
   it (lib/landing/screens.ts: one image set per theme), so it needs the answer the `dark` variant
   gives (app/globals.css), not the visitor's cookie:

     · <html data-theme="light|dark"> — the stamp the root layout writes from the `te-theme` cookie
       (lib/theme.ts), or the one components/theme-switch.tsx writes when it flips;
     · no stamp — the operating system, `(prefers-color-scheme: dark)`. Since 14 Oct 2026 that is a
       stranger's ground (app/[locale]/layout.tsx).

   useSyncExternalStore over both sources: a MutationObserver on the stamp and the media query's
   own change event. The server answers 'light' — the server cannot see the operating system — and
   the band is invisible until its own ResizeObserver has measured (the catalog's `opacity: 0`
   until then), so the swap after hydration is never seen. */
import { useSyncExternalStore } from 'react'

import type { ScreenTheme } from '@/lib/landing/screens'

const DARK = '(prefers-color-scheme: dark)'

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia(DARK)
  media.addEventListener('change', onChange)
  const stamp = new MutationObserver(onChange)
  stamp.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => {
    media.removeEventListener('change', onChange)
    stamp.disconnect()
  }
}

/** The painted ground: the stamp when there is one, else the operating system. */
export function effectiveTheme(stamp: string | undefined, systemDark: boolean): ScreenTheme {
  if (stamp === 'light' || stamp === 'dark') return stamp
  return systemDark ? 'dark' : 'light'
}

const snapshot = (): ScreenTheme => effectiveTheme(document.documentElement.dataset.theme, window.matchMedia(DARK).matches)
const serverSnapshot = (): ScreenTheme => 'light'

export function useEffectiveTheme(): ScreenTheme {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot)
}
