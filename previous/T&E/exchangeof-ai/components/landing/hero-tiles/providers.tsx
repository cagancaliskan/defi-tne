/* Hero tile · what changes hands, as marks and names (Round 4 · landing part 8, lane L8-BENTO, 18 Oct 2026; part 8b
   the same day; the marks and a size clamp in part 8c; REDRAWN as a rhythm in part 8d, the same day, by the orchestrator;
   its words on the landing editorial scale and its marks at text height in part 9, the same day).

   The founder, 18 Oct 2026, shown the screen after the hero (five tiles): "what's this screen for, maybe we can change
   it because we already explain all those on our landing page later on". Asked what it should become, he chose "index +
   what changes hands", and added: "we target from all providers like openai, anthropic, elevenlabs and etc. all". Then,
   shown the tile at a full window: "the space usage here is terrible. fix it" and "you can use maybe their logo too"
   (part 8c). Then, shown part 8c's names scaled to fill the tile (44 to 50 px): "logos and texts are fucking stacked.
   looking absurdly big. fix this as an UX UI expert" (part 8d). Then, shown the bento at his full window: "the main
   texts and titles are fucking small but examples and logos and etc. are fucking big" (part 9): the label and "and
   others" were 13 and 14 px, the line 14, while each mark stood 29 px beside a 24 px name.

   ONE FACT: the commitments that change hands sit at these providers. The label (`landing.tiles.providers.title`, "What
   changes hands"), one line on what moves (`.line`, "Reserved capacity and minimums at these providers."), the six
   providers in the founder's order — each its mark and its name (`.names.<key>`: the same strings in both locales) —
   and "and others" (`.more`).

   THE CLAIMS RULE (the master brief §0.2; ADR-0015). A name or a mark here says where the holders' commitments sit. It
   never claims a partnership, an integration or a market at that provider: Anthropic is stage 0, and AWS refused the
   transfer of Bedrock's provisioned throughput in writing (ADR-0015: `bedrock_pt` stays desk). Hence the line over the
   marks, "reserved capacity and minimums at these providers", never "bought here". The marks are the founder's call
   (part 8c, "you can use maybe their logo too"); nothing links, nothing is data, so there is no "Sample", no
   `[data-landing-data]` and no digit.

   THE MARKS (part 8c; at text height since part 9, `size-[1em]`): each provider's own mark, vendored under
   public/brand/providers/<key>.svg — served from this origin, so the browser makes no third-party request (CLAUDE.md
   rule 8; tests/perimeter/egress.test.ts) — and drawn as a CSS MASK on a span filled with the current ink
   (`bg-current`, `mask-image: url(...)`, `mask-size: contain`): every mark becomes a silhouette in the tile's own
   white, one family, whatever colours the source carries (Azure's gradient "A", Google Cloud's four-colour cloud). Not an <img>, not an inline <svg>: the landing's one chart and one image
   budget stay untouched (e2e/budgets.ts counts `[data-chart]`, `img` and `[role=img]`), and the mark can never be
   selected, dragged or read as content (`aria-hidden`; the name beside it is the text). Sources, 18 Oct 2026:
   OpenAI `openai_dark.svg` and Amazon Web Services `aws_dark.svg` (for Bedrock, an AWS service) and Microsoft Azure
   `azure.svg` from svgl.app (MIT; the marks their owners'), Anthropic, Google Cloud (for Vertex AI, a Google Cloud
   service) and ElevenLabs from simpleicons.org (CC0; the marks their owners'). The raw files are kept in
   work/landing/part-8-bento/marks-sources/.

   THE RHYTHM (part 8d). Part 8c filled the tile by SCALING the names to it (a width-and-height clamp, 44 px at 1440 and
   50 px at the founder's window) — a wall of giant type, "absurdly big". A tile is filled by rhythm, not by size: the
   names stay at the house roles — the title role (20) and, once the tile's content box is 24 rem wide (`@sm`, the
   cell at 432 px), the display role (24) — with the mark AT TEXT HEIGHT (part 9, `size-[1em]`: 20 and 24 px; part 8d's
   1.2em, 24 and 29 px, stood taller than the words beside it), and the LIST TAKES THE FREE HEIGHT: the `<ul>` is
   `flex-1` in the tile's column and a grid of six `auto-rows-fr` rows, so the rows share whatever height the cell gives
   them, each row's mark and name centred in its band. THE WORDS (part 9) are the landing editorial scale
   (app/globals.css): the label and "and others" `landing-t-label` (1.4 a line), the line `landing-t-line` (1.45; two
   lines in its 30ch, which grows with it). At 1440 × 900 (the content box 470 × 492: the label and the line 84, "and
   others" 30, the list's `pt-4` 16) the six rows share 362 px — 60 px a row for a 30 px line; at the founder's
   1728 × 975 window 66 px a row; in the 1000 × 540 pane (the content box 367 tall) 41 px a row for a 26 px line, close
   rows. So the list runs from under the line to "and others" at every window, with no block of air and no oversized
   type. Below `md` the tile is as tall as its content (the index cell takes the rest, hero-scene.tsx): the rows are
   tight there and the phone's two columns hold.

   LAYOUT. `square` (the cell from `md`, three of eight columns): the label and the line at the top, then the six rows
   sharing the free height, then "and others" at the foot — the tile NEEDS (part 9; p-6 48, the label 1.4 a line, the
   line mt-2 and two lines at 1.45, `pt-4` 16, six rows of 26 at the title role or 30 at display, "and others" mt-2
   and 1.4 a line) about 327 px at 1000 (title), 358 at 1440 and 362 at 1728 (display). `portrait` (the phone's cell, under the index):
   the six in TWO COLUMNS, in order, at the callout role with the mark at 1em — OpenAI · Anthropic / Microsoft Azure ·
   Amazon Bedrock / Google Vertex AI · ElevenLabs — never broken inside a name: at 390 wide a column is (318 − 16) / 2 =
   151 px and the longest row ("Amazon Bedrock", mark and gap included) about 147 (150 with part 8d's 1.2em mark), so
   the two columns need a content box of 19.5 rem (312 px; `@min-[19.5rem]:grid-cols-2`) and a narrower phone (375,
   360) gets ONE column, six rows, the tile about 318 px instead of 240 and the chart a little narrower there
   (unpinned). At 390 × 844 the tile is about 240 px tall (p-5 40, the label 19.6 + 8, the line two lines of 23.2,
   `pt-6` 24, three rows of 22 and two gap-1s, "and others" 8 + 19.6; 232 before part 9), so the index cell keeps the
   room the chart lands in (318 × 344, as in part 1g).

   CATALOG SEARCH (18 Oct 2026, `mcp__plugin_21st_21st__search`): "text-only list of company names typographic, no
   logos, in a card", "supported providers list wordmarks text bento tile" (part 8), "two column list of company names
   text only no logos inside a card", "bento row vertically centered content height two cells chart card" (part 8b).
   #12815 Pixel Logo Grid, #21466 Logo Cloud with CTA Card, #21465 Logo Cloud, #7496 and #29329 draw logo clouds of their
   own with motion or borders; #35508 Giant Wordmark Footer is one brand's footer; #8320, #27082, #18898, #622, #38308,
   #26901, #6541, #26904, #9205, #1197, #37507, #9206, #9594, #17354, #13814, #5737, #7303, #1775, #28132, #4759 and
   #1108 are whole bento grids or cards with their own cells, icons, metric tiles and borders, where the scene owns the
   grid; #9658 Analytics Bento is a chart card and #10457 Bento Card a tabbed card. None draws six marks and names in a
   given cell, so the tile is hand-written from house type roles. The marks come from the logo library
   (`mcp__plugin_21st_21st__search_logo` / svgl.app, and simpleicons.org for the three svgl lacks). No 21st AI was used. */
import { getTranslations } from 'next-intl/server'

import { cn } from '@/lib/utils'

import { TILE_ROOT, type TileProps } from './sample-label'

/** The providers the tile names, in the founder's order: the keys of `landing.tiles.providers.names`. */
export const PROVIDERS = ['openai', 'anthropic', 'azure', 'bedrock', 'vertex', 'elevenlabs'] as const
export type ProviderKey = (typeof PROVIDERS)[number]

/** Each provider's mark, served from this origin: public/brand/providers/<key>.svg. */
export const providerMarkSrc = (key: ProviderKey): string => `/brand/providers/${key}.svg`

/** A row: the mark, then the name; never broken inside a name. */
const ROW = 'flex min-w-0 items-center gap-3 whitespace-nowrap'

/** A provider's mark: a silhouette in the current ink, the SVG as a mask (see THE MARKS above), at the height of the
 *  name beside it (part 9: `1em`). */
function Mark({ k }: { k: ProviderKey }) {
  return (
    <span
      aria-hidden="true"
      data-landing-provider-mark={k}
      className="inline-block size-[1em] shrink-0 bg-current mask-center mask-contain mask-no-repeat"
      style={{ maskImage: `url(${providerMarkSrc(k)})` }}
    />
  )
}

export async function ProvidersTile({ locale, layout }: TileProps) {
  const l = await getTranslations({ locale, namespace: 'landing' })
  const phone = layout === 'portrait'

  return (
    <div data-landing-tile="providers" data-layout={layout} className={TILE_ROOT}>
      <p className="m-0 landing-t-label text-muted-foreground">{l('tiles.providers.title')}</p>
      <p className="m-0 mt-2 max-w-[30ch] landing-t-line text-muted-foreground">{l('tiles.providers.line')}</p>
      <ul
        className={cn(
          'm-0 grid list-none p-0 font-medium',
          phone ? 'mt-auto grid-cols-1 gap-x-4 gap-y-1 pt-6 text-callout @min-[19.5rem]:grid-cols-2' : 'min-h-0 flex-1 auto-rows-fr grid-cols-1 pt-4 text-title @sm:text-display',
        )}
      >
        {PROVIDERS.map((key) => (
          <li key={key} data-landing-provider={key} className={ROW}>
            <Mark k={key} />
            <span>{l(`tiles.providers.names.${key}`)}</span>
          </li>
        ))}
      </ul>
      <p className="m-0 mt-2 landing-t-label text-muted-foreground">{l('tiles.providers.more')}</p>
    </div>
  )
}
