'use client'

/* <Beacon> — the landing's first-party counter (Round 3 · Stage 10, lane A; landing plan §6; the wire
   contract is lib/landing/contract.ts, the handler app/api/v1/landing/beacon/route.ts).

   Rendered once by `/` (signed out). It sends, with `navigator.sendBeacon`, to the app's own origin:
     · `{"event":"view","locale":…}` once when the page mounts;
     · `{"event":"band","locale":…}` the first time `[data-landing-band]` is at least half on screen and
       shown (an IntersectionObserver at 0.5, disconnected after it fires).
   The body is the contract's string (`beaconBody`), sent as `text/plain` — no cookie, no id, no
   query string, nothing about the reader. Where `sendBeacon` or IntersectionObserver is missing it
   does nothing, and it never throws: a counter must not break the page. It renders nothing.

   WHAT "BAND" MEANS (since part 4, 17 Oct 2026; the published-prices band that carried the name is
   retired): the hero's bento — the index tile with the price index, its value and its day, and the
   tiles beside it — at least half on screen. components/landing/hero-scene.tsx puts
   `data-landing-band` on the grid that carries `data-landing-tiles`. On every width that happens
   only after the first scroll: below the stage's first screen in the static tree (reduced motion),
   and, in the scroll tree, once the first scroll has brought the tiles in. The scroll tree's grid sits
   behind the words from the first frame, so it is on screen at once but `inert` and unseen until the
   tiles start (hero-scene.tsx); an IntersectionObserver alone would count every view, so the event
   also waits for `inert` to go (a MutationObserver on that one attribute). So band reach
   (band_seen ÷ views) says the same thing on a phone as on a wide screen: how many readers scrolled
   to the bento. The threshold stays at half the grid: it is not tuned to make the number look
   meaningful.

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
    let attribute: MutationObserver | null = null
    let frame = 0
    /* The target is read two frames after mount, not in this effect: under reduced motion the hero hydrates its
       scroll tree and re-renders the static tree right after (useSyncExternalStore), so a grid read here could be
       the one that is replaced a moment later (checker, part 4, 17 Oct 2026). */
    const arm = () => {
    try {
      const band = document.querySelector('[data-landing-band]')
      if (!band || typeof IntersectionObserver === 'undefined') return
      let half = false
      /* Seen = half on screen AND not `inert`: the scroll tree keeps the bento inert until its tiles start. */
      const check = () => {
        if (sent.current.band || !half || band.hasAttribute('inert')) return
        sent.current.band = true
        observer?.disconnect()
        attribute?.disconnect()
        send('band', locale)
      }
      observer = new IntersectionObserver(
        (entries) => {
          const latest = entries[entries.length - 1]
          half = !!latest && latest.isIntersecting && latest.intersectionRatio >= 0.5
          check()
        },
        { threshold: 0.5 },
      )
      if (typeof MutationObserver !== 'undefined') {
        attribute = new MutationObserver(check)
        attribute.observe(band, { attributes: true, attributeFilter: ['inert'] })
      }
      observer.observe(band)
    } catch {
      return
    }
    }
    if (typeof requestAnimationFrame === 'function') {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(arm)
      })
    } else arm()
    return () => {
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame)
      observer?.disconnect()
      attribute?.disconnect()
    }
  }, [locale])

  return null
}
