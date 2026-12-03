/* <Chain> — the one line that says what this thing is part of.

   The founder's complaint, 20 September 2026: "Each page seems to be independent from other
   one … it is hard for a human mind to understand what's going on." A transfer's life runs
   Commitment → Listed → Matched → Consented → Settled → Printed, across five areas and six
   seats, and until now no page said so. This strip sits under the page title, costs one
   line, and lights the station you are standing at.

   FOUR STATES, AND THE FOURTH IS THE POINT.

     done      · it happened, and here is the way back to it
     current   · you are here
     ahead     · it has not happened yet
     withheld  · it happened, and it is not yours to see

   `withheld` exists because RLS cannot say it. `market.listing_state_event` is party-scoped
   to the seller (0020_tenant_read_perimeter.sql:212-214), so a BUYER opening a transfer gets
   an empty listing lane — and an empty lane rendered as "nothing happened" is a false
   statement about a legal event. `lib/queries/thread.ts` returns the distinction; this
   renders it, in the spirit of <Suppressed>: never a zero, never an em dash pretending
   nothing happened.

   A STATION WITH NOWHERE TO GO IS TEXT, NOT A DEAD LINK. `href` comes from
   `hrefFor()` (lib/entity.ts), which answers per seat and returns null when that reader has
   no page for it — which is also how the index barrier stays intact here for free.

   FROM THE CATALOG? NO — AND HERE IS WHICH ONES AND WHY (CLAUDE.md rule 16).
     · `originui/stepper` (21st #769): React context behind `"use client"`, so a read-only
       strip on a server page becomes a client island; its `StepperTrigger` is a button with
       an onClick, not a link; and its check icon imports `@radix-ui/react-icons`, which this
       repo does not have (it has `lucide-react`). Swapping that import is not one of the four
       edits rule 16 permits.
     · `sean0205/stepper` (#3734): the same state-in-context objection, already recorded in
       components/app/stepper.tsx's own header when that file was written.
     · The rest of the catalog's "progress" family (#23549, #19566, #11889, #19133, #22025,
       #4298) are PERCENTAGE bars — a filled track, no per-station link.
   Nothing in the catalog is a server-rendered, link-per-station strip, so this is written by
   hand and says so. It deliberately reuses components/app/stepper.tsx's visual idiom — the
   `size-5` bordered indicator, the 13px label — so the two read as one family.

   Server component. No number reaches the DOM here: a station is a name and a state. */
import { Link } from '@/i18n/navigation'
import type { ChainState } from '@/lib/chain'

export type { ChainState }

export type ChainStation = {
  /** Stable key — the enum code of the station, never translated (rule 10). */
  key: string
  /** The translated name of the station. */
  label: string
  /** Where this reader opens it, or null when they have nowhere to go. */
  href: string | null
  state: ChainState
  /** A pre-formatted line for the station's `title` — e.g. when it was reached. Optional;
   *  the plan's transfer sheet header (v4.1 §0.4, 22 Sep 2026) is the first caller. */
  title?: string
}

export type ChainLabels = {
  /** Names the whole strip for a screen reader, e.g. "Where this transfer stands". */
  region: string
  /** Read out after a withheld station's name, e.g. "not visible to your organisation". */
  withheld: string
}

const DOT: Record<ChainState, string> = {
  done: 'border-border bg-background text-foreground',
  current: 'border-primary bg-primary text-background',
  ahead: 'border-border bg-background text-muted-foreground',
  withheld: 'border-dashed border-border bg-background text-muted-foreground',
}

const TEXT: Record<ChainState, string> = {
  done: 'text-foreground',
  current: 'text-foreground',
  ahead: 'text-muted-foreground',
  withheld: 'text-muted-foreground',
}

export function Chain({ stations, labels }: { stations: ChainStation[]; labels: ChainLabels }) {
  if (stations.length === 0) return null

  return (
    <nav aria-label={labels.region} data-slot="chain" className="mb-4 -mt-2">
      <ol className="m-0 flex list-none flex-wrap items-center gap-x-1 gap-y-2 p-0">
        {stations.map((station, i) => {
          /* A WITHHELD STATION NEVER LINKS, whatever `hrefFor` said. The two can disagree
             honestly: a buyer holds the `market` area, so `hrefFor` answers with the seller's
             listing page — while `market.listing_state_event` is party-scoped and the buyer
             cannot read a thing on it. Offering "not visible to your organisation" and a link
             to it in the same breath is a contradiction, and following it would land on a
             refusal. The component decides; the resolver only advises. */
          const s = station.state === 'withheld' ? { ...station, href: null } : station
          const inner = (
            <>
              <span aria-hidden className={`r inline-flex size-5 shrink-0 items-center justify-center border text-caption ${DOT[s.state]}`}>
                {s.state === 'done' ? '✓' : s.state === 'withheld' ? '·' : ''}
              </span>
              <span className={`text-footnote ${TEXT[s.state]}`}>{s.label}</span>
              {/* The reason a withheld station is not simply missing, said out loud for a
                  reader who cannot see the dashed border. */}
              {s.state === 'withheld' ? <span className="sr-only">{labels.withheld}</span> : null}
            </>
          )
          return (
            <li key={s.key} data-state={s.state} data-station={s.key} title={s.title} className="flex items-center gap-1">
              {s.href ? (
                <Link
                  href={s.href}
                  aria-current={s.state === 'current' ? 'page' : undefined}
                  className="plain inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors hover:bg-accent"
                >
                  {inner}
                </Link>
              ) : (
                <span aria-current={s.state === 'current' ? 'page' : undefined} className="inline-flex items-center gap-1.5 px-1.5 py-0.5">
                  {inner}
                </span>
              )}
              {i < stations.length - 1 ? (
                <span aria-hidden className="select-none px-0.5 text-footnote text-muted-foreground">
                  ›
                </span>
              ) : null}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
