/* The four steps of "How a transfer works", as data (the landing rebuild, part 2, 17 Oct 2026, lane L-HOW).

   A plain module, on purpose: app/[locale]/(landing)/page.tsx (a server component) reads `HOW_STATE` to fetch each step's gloss,
   and a value exported from a 'use client' file reaches a server component as a client reference, not as the value.
   So the constants live here and both the page and <HowScene> (components/landing/how-scene.tsx) import them.

   The data contract is the old section's (components/landing/how-it-works.tsx, retired): four `[data-landing-step]`
   in this order, each naming the state the reader will meet as ONE word — the gloss of its state in
   messages/<locale>/states.json, the code in `[data-landing-state]` — and the outline Request access on the last. */
import type { ReactNode } from 'react'

/** The four steps, in the order a transfer passes through them. */
export const HOW_STEPS = ['offer', 'buy', 'consent', 'delivered'] as const
export type HowStepKey = (typeof HOW_STEPS)[number]

/** The state each step names: its code (`data-landing-state`) and its gloss key in messages/<locale>/states.json. */
export const HOW_STATE: Record<HowStepKey, { code: string; key: string }> = {
  offer: { code: 'listed', key: 'listing.listed' },
  buy: { code: 'matched', key: 'slice.matched' },
  consent: { code: 'consented', key: 'slice.consented' },
  delivered: { code: 'settled', key: 'slice.settled' },
}

/** The step that carries the section's one door. */
export const HOW_DOOR: HowStepKey = 'delivered'

/** The data attribute the active step is written to, on the section (without `data-`). */
export const HOW_STEP_ATTR = 'landing-how-step'

/** Where each step starts on the pinned track, as a share of its travel (`--p`), in HOW_STEPS order. The audit's rank 2
 *  (17 Oct 2026, "after the first scroll there is nothing to press for about four screens"): a fifth of the travel
 *  each for the first three steps and the long end, the last two fifths, for step four — so its door opens at 60 % of
 *  the travel instead of 75 %. Read by components/landing/use-section-progress.ts (`stepAt`, `stepMiddles`). */
export const HOW_STARTS = [0, 0.2, 0.4, 0.6] as const

/** The id of a step's zero-height mark on the pinned track (`#how-step-buy` …): the target of the step's title link. */
export const howMarkId = (key: HowStepKey): string => `how-step-${key}`

export type HowStep = {
  key: HowStepKey
  /** `landing.how.<key>.title` */
  title: string
  /** `landing.how.<key>.line` */
  line: string
  /** The gloss of the step's state (`states.<HOW_STATE[key].key>`). */
  gloss: string
  /** The screen's name in the frame's top bar (`landing.how.frames.<frame>.screen`). */
  screen: string
  /** The rebuilt screen, rendered by the page on the server (components/landing/how-frames/*). */
  frame: ReactNode
}
