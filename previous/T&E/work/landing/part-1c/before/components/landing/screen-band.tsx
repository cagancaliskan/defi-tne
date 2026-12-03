'use client'

/* <ScreenBand> — the hero's curved, streaming band of real product screens (the landing rebuild,
   14 Oct 2026). A thin client wrapper over the catalog's `ruixen.ui/tilted-grid-hero` #36749
   (components/ui/tilted-grid-hero.tsx, written verbatim — docs/ui-rules.md §5), the pattern of
   band-marquee.tsx: the catalog draws, this file feeds it and names its state.

     · THE IMAGES are the eight HERO_SCREENS (lib/landing/screens.ts — the shots lane's contract),
       in the page's language and in the theme the page is ACTUALLY painted in
       (useEffectiveTheme: the stamp, else the operating system). Same origin, same size; the
       catalog marks the whole band `aria-hidden`, so the alt words travel only as data.
     · THE SETTINGS are calm on purpose: a tile advances every 6 s (the catalog's 4 s reads as a
       carousel), the row bends 40° by the frame's edge (the demo's 80° curls the ends at the reader),
       the row sits on the band's centre line, the tile is 62% of the band's height at the screens'
       own aspect, and 12% of the width fades at each end.
     · PAUSING (WCAG 2.2.2). The band holds still while it is off screen, while the pointer is over
       it, and while focus is inside it (the catalog draws nothing focusable today; the arm is there
       for parity with the marquee), and whenever the reader has pressed Pause — an explicit Pause
       wins until Play is pressed. The pause itself is ONE rule in app/globals.css,
       `[data-motion-paused] * { animation-play-state: paused !important }`: the catalog moves each
       tile with an inline `animation` shorthand, which nothing short of `!important` outranks.
     · REDUCED MOTION. `data-landing-hero-band="static"`, the Pause button is not drawn, and the
       wrapper still carries `data-motion-paused`: the catalog's own reduced-motion pause loses to its
       inline shorthand, and the global reduced-motion block (app/globals.css) collapses every
       duration, so the band is a still — the front tile, flat at the centre.
     · THE CAPTION ROW is 52 px tall whether or not the control is drawn (`min-h-13`), so reduced
       motion, which drops the control after hydration, moves nothing below it.
     · THE CONTROL is the stock Button, `ghost`, `size="icon"` at 44 px (`size-11`), `aria-pressed`
       for the reader's own Pause. Its name stays "Pause the screens" whatever its state (a toggle's
       name never changes; `aria-pressed` says whether it is on); the icon turns to Play while it is
       pressed, and its `title` says what pressing it will do. Ghost, never filled: the hero's one
       filled button is Request access (e2e/budgets.ts P01).

   The wrapper's `data-landing-hero-band` is `moving` | `paused` | `static`; `data-motion-paused` is
   present whenever the band is not moving. Both are read by e2e/journeys/landing.spec.ts. */
import { useMemo, useState, type FocusEvent } from 'react'
import { Pause, Play } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useInView } from '@/components/ui/marquee-utils/use-in-view'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { TiltedGridHero } from '@/components/ui/tilted-grid-hero'
import { HERO_SCREENS, SCREEN_SIZE, screenSrc, type ScreenSlug } from '@/lib/landing/screens'

import { useEffectiveTheme } from './use-effective-theme'

export type ScreenBandLabels = {
  caption: string
  pause: string
  play: string
  /** Each screen's words, from `landing.screens.<slug>.alt`. */
  alts: Record<ScreenSlug, string>
}

export type HeroBandState = 'moving' | 'paused' | 'static'

export function ScreenBand({ locale, labels }: { locale: 'en' | 'tr'; labels: ScreenBandLabels }) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const theme = useEffectiveTheme()
  const [observe, inView] = useInView<HTMLDivElement>()
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [held, setHeld] = useState(false)

  const state: HeroBandState = reduced ? 'static' : held || hover || focus || !inView ? 'paused' : 'moving'
  const { alts } = labels
  const images = useMemo(() => HERO_SCREENS.map((slug) => ({ src: screenSrc(slug, locale, theme), alt: alts[slug] })), [locale, theme, alts])

  const leave = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false)
  }

  return (
    <div
      ref={observe}
      className="catalog flex w-full flex-col lg:min-h-0"
      data-landing-hero-band={state}
      data-motion-paused={state === 'moving' ? undefined : ''}
    >
      <TiltedGridHero
        images={images}
        speed={6}
        tileHeight={62}
        aspectRatio={SCREEN_SIZE.width / SCREEN_SIZE.height}
        gap={6}
        axis={50}
        curve={40}
        fade={12}
        className="h-[40svh] w-full lg:h-auto lg:max-h-[46svh] lg:min-h-40 lg:flex-1"
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocus={() => setFocus(true)}
        onBlur={leave}
      />
      <div className="mx-auto flex min-h-13 w-full max-w-7xl items-center justify-between gap-4 px-6 pt-2">
        <p className="m-0 text-caption text-muted-foreground">{labels.caption}</p>
        {reduced ? null : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            aria-label={labels.pause}
            aria-pressed={held}
            title={held ? labels.play : labels.pause}
            data-landing-hero-pause=""
            onClick={() => setHeld((h) => !h)}
          >
            {held ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </Button>
        )}
      </div>
    </div>
  )
}
