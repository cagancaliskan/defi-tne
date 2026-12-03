'use client'

/* <Beacon> — the landing's first-party counter (Round 3 · Stage 10, lane A; landing plan §6; the wire
   contract is lib/landing/contract.ts, the handler app/api/v1/landing/beacon/route.ts).

   Rendered once by `/` (signed out). It sends, with `navigator.sendBeacon`, to the app's own origin:
     · `{"event":"view","locale":…}` once when the page mounts;
     · `{"event":"band","locale":…}` the first time `[data-landing-band]` is at least half on screen
       (an IntersectionObserver at 0.5, disconnected after it fires).
   The body is the contract's string (`beaconBody`), sent as `text/plain` — no cookie, no id, no
   query string, nothing about the reader. Where `sendBeacon` or IntersectionObserver is missing it
   does nothing, and it never throws: a counter must not break the page. It renders nothing.

   What "band reach" (band_seen ÷ views) can say: only where the band starts below the fold. On a wide
   screen the hero fills the first screen (components/landing/hero.tsx), so the band is seen only by
   a reader who scrolls. On a phone the band sits on the first screen, so there every view is also a
   band seen and the ratio says nothing. The threshold stays at half the band: it is not tuned to
   make the number look meaningful.

   A ref keeps each event to once per mount (React's development double-mount included); a new visit
   to `/` is a new mount and a new view. */
import { useEffect, useRef } from 'react'

import { beaconBody, LANDING_BEACON_PATH, type BeaconEvent } from '@/lib/landing/contract'
import type { Locale } from '@/i18n/routing'

function send(event: BeaconEvent, locale: Locale): void {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') return
    navigator.sendBeacon(LANDING_BEACON_PATH, beaconBody({ event, locale }))
  } catch {
    /* A counter never breaks the page. */
  }
}

export function Beacon({ locale }: { locale: Locale }) {
  const sent = useRef<{ view: boolean; band: boolean }>({ view: false, band: false })

  useEffect(() => {
    if (!sent.current.view) {
      sent.current.view = true
      send('view', locale)
    }
    if (sent.current.band) return
    let observer: IntersectionObserver | null = null
    try {
      const band = document.querySelector('[data-landing-band]')
      if (!band || typeof IntersectionObserver === 'undefined') return
      observer = new IntersectionObserver(
        (entries) => {
          if (sent.current.band || !entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5)) return
          sent.current.band = true
          observer?.disconnect()
          send('band', locale)
        },
        { threshold: 0.5 },
      )
      observer.observe(band)
    } catch {
      return
    }
    return () => observer?.disconnect()
  }, [locale])

  return null
}
