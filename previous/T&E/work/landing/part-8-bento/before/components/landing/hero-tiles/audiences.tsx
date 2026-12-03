/* Hero tile 3 · who it is for, as large words (Round 4 · landing part 1c, lane L-TILES, 16 Oct 2026). Square only:
   the bento's near-square cell, desktop only (SHORTLIST §3 hides it below `md`).

   ONE FACT: the three readers, in the founder's order (people and one-person companies first, ADR-0013; then finance
   and platform teams; then AI providers), as the largest words the house type roles allow — `text-title`, and
   `text-display` once the cell is 24 rem wide. The names are the landing's own (`landing.who.{people,teams,
   providers}.name`) and so is the label (`landing.who.title`), so this tile and the "Who it is for" section further
   down can never name a reader two ways. No link here (the section below carries the three), no icon, no card, no
   number — and no "Sample" footnote, because nothing on it is data.

   CATALOG SEARCH (16 Oct 2026): "large words audience list typography bento" — #26698 Stack Tower (words on a rotating
   cylinder: motion that hides two of three names at any moment), #4176 Modern animated multi words (one word cycling
   in place: the same), #15551 Slot Text (a label roll), #10470 Magnified Bento / #25310 About Bento / #6541 (grids
   with their own cells). A static list of three names needs none of them; hand-written from house type roles. */
import { getTranslations } from 'next-intl/server'

import { cn } from '@/lib/utils'

import { TILE_ROOT, type TileProps } from './sample-label'

const READERS = ['people', 'teams', 'providers'] as const

export async function AudiencesTile({ locale, layout }: TileProps) {
  const l = await getTranslations({ locale, namespace: 'landing' })

  return (
    <div data-landing-tile="audiences" data-layout={layout} className={TILE_ROOT}>
      <p className="m-0 text-footnote text-muted-foreground">{l('who.title')}</p>
      <ul className="m-0 mt-auto flex list-none flex-col gap-3 p-0 pt-6">
        {READERS.map((key) => (
          <li key={key} data-landing-reader={key} className={cn('max-w-[20ch] text-title font-medium', layout !== 'portrait' && '@sm:text-display')}>
            {l(`who.${key}.name`)}
          </li>
        ))}
      </ul>
    </div>
  )
}
