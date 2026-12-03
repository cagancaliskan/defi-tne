/* <SeriesName> — a series as a reader names it: its plain name, and its ticker under it (Wave 6,
   W6-L4, 26 Sep 2026; w6-staff-merges.md §6.14–6.15).

   The name is words ("OpenAI capacity commitment · US-East · 6–12 months", `index.series.display_name`);
   the ticker is the code a licensee's system reads (`TE.openai_gc.us-east.D2.6-12`) — a copy-verbatim
   identifier, so it is the one mono string here, at 12px, muted, and `translate="no"` (rule 10: a
   ticker is the same in both locales). In a table the name is the row's own link (`data-row-link`, no
   arrow: the row is the affordance); on the record page it is plain text under the h1. */
import { Link } from '@/i18n/navigation'

export function SeriesName({ name, code, href }: { name: string; code: string; href?: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      {href ? (
        <Link href={href} data-row-link="" className="min-w-0 truncate rounded-sm font-medium text-foreground transition-colors hover:bg-muted" title={name}>
          {name}
        </Link>
      ) : (
        <span className="min-w-0 truncate font-medium">{name}</span>
      )}
      <Ticker code={code} />
    </span>
  )
}

/** The ticker alone: 12px mono, muted, never translated. */
export function Ticker({ code, className = '' }: { code: string; className?: string }) {
  return (
    <span translate="no" data-ticker="" className={`min-w-0 truncate font-mono text-caption text-muted-foreground ${className}`.trim()}>
      {code}
    </span>
  )
}
