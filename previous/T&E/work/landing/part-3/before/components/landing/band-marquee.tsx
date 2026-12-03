'use client'

/* <BandMarquee> — the published band's moving strip (Round 3 · Stage 10, lane A; landing plan §3 row 2, §4
   "Motion"). A thin client wrapper over the catalog's `kevingirelli/marquee` #35200
   (components/ui/marquee.tsx, written verbatim — docs/ui-rules.md §5): it adds nothing to the strip
   but the two attributes the page's contract reads.

     · `data-landing-band` — "moving", or "static" under `prefers-reduced-motion: reduce`, where the
       catalog itself turns the strip into a named, focusable hand-scroll region and renders no
       animation at all (`motion-safe:` keyframes; the duplicate copies are `motion-reduce:hidden`).
       The flag reads the same `useMediaQuery` the catalog reads, so the two never disagree.
     · `data-paused` — "true" while the strip holds still: pointer over it, focus inside it, or off
       screen (the same 100 px margin the catalog watches with). The catalog pauses itself through
       CSS; this mirrors that state as data for e2e/journeys/landing.spec.ts (b), and draws nothing.

   The items are the server's (components/landing/published-band.tsx): one link a series, holding
   its dot, its name and a quiet <FigureCell>. House code never imports `motion` (ADR-0007 §5). */
import { useState, type FocusEvent, type ReactNode } from 'react'

import { Marquee } from '@/components/ui/marquee'
import { useInView } from '@/components/ui/marquee-utils/use-in-view'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'

export function BandMarquee({ label, children }: { label: string; children: ReactNode }) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [observe, inView] = useInView<HTMLDivElement>({ rootMargin: '100px' })
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const paused = reduced || hover || focus || !inView

  const leave = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false)
  }

  return (
    <Marquee
      ref={observe}
      label={label}
      pauseOnHover
      gap="1.5rem"
      duration={60}
      className="w-full py-1"
      data-landing-band={reduced ? 'static' : 'moving'}
      data-paused={paused ? 'true' : 'false'}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={leave}
    >
      {children}
    </Marquee>
  )
}
