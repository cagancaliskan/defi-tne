'use client'
/* <ChartModeMemory> — remembers the chart mode on this device, and only when the reader chose it
   (charts spec §3.2, C9; critique 2 A11).

   Renders nothing. One delegated `click` listener on the document: when the click lands on an
   element marked `[data-chart-mode-link]` — the Simple chart's "Technical chart →"
   (chart-link.tsx) or the workspace's "Simple chart" / "‹" (components/charts/technical/
   {header-row,top-bar}.tsx) — it writes the first-party cookie `te-chart=<mode>`, with the
   attributes components/app/remember-instrument.tsx uses: the whole site, a year, `samesite=lax`.
   `resolveChartMode` (lib/charts/url.ts) reads it on the next bare URL: param > cookie > simple.

   LANDING NEVER WRITES IT. A shared `?chart=technical` link opens Technical for the person who
   follows it and leaves their default alone — the URL decides that one page, the click decides the
   device. So there is no effect on the mode itself here, only on a click. A value that is not a
   mode is not written. This is the one cookie write in the chart trees
   (tests/perimeter/charts-storage.test.ts). No fetch, no timer, no storage. */
import { useEffect } from 'react'
import { CHART_COOKIE, CHART_MODES } from '@/lib/charts/types'

/** The cookie a click on a mode link writes, or null when the element is not one. */
export function modeCookieFor(target: EventTarget | null): string | null {
  if (!target || typeof (target as Element).closest !== 'function') return null
  const mode = (target as Element).closest('[data-chart-mode-link]')?.getAttribute('data-chart-mode-link') ?? null
  if (mode === null || !(CHART_MODES as readonly string[]).includes(mode)) return null
  return `${CHART_COOKIE}=${mode}; path=/; max-age=31536000; samesite=lax`
}

export function ChartModeMemory(): null {
  useEffect(() => {
    // Capture phase: the cookie is written before the link's own navigation starts.
    const onClick = (e: MouseEvent) => {
      const cookie = modeCookieFor(e.target)
      if (cookie) document.cookie = cookie
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
  return null
}
