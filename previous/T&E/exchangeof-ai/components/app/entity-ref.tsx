/* <EntityRef> — name a thing, and link to it when the reader can open it.

   THE PATTERN THIS REPLACES. Across sixteen page files the same shape recurs: a query
   returns both `<thing>Id` and `<thing>Name`, the page renders the NAME and parks the id in
   a `data-*` attribute — while a route builder for that exact id already exists in
   `lib/routes.ts`. `compliance/holds/page.tsx:79` is the canonical example:

       <span data-listing-id={h.listingId}>{h.tenantName}</span>

   The id is right there. The address exists. The reader still cannot get to it. That is most
   of why the product reads as a set of islands, and it is what this component closes.

   IT DECIDES NOTHING ITSELF. `hrefFor` (lib/entity.ts) answers "where does this live for
   THIS seat", and `null` is a legitimate answer — a compliance officer's page may name an
   organisation that a customer reader may not open. In that case the name renders as plain
   text, with the id still on the element for the tests and the exports that read it. No dead
   link, no refusal page, no permission logic here.

   THE `data-*` ATTRIBUTE STAYS. `ui-rules.md` §3 puts internal identifiers in `data-*`, the
   detail page and every export, never in a visible column, and several e2e assertions read
   them. Linking the name does not change where the id may be SEEN; it changes whether the
   reader can follow it.

   Server component, and deliberately so: it takes plain data, so a server page can render it
   inside a `DataTable` cell without sending a function across the client boundary — the
   constraint that shaped `components/index/index-table.tsx` and `seller-table.tsx`.

   Type: sentence-case name, never mono — an organisation is not an identifier (§6). Where the
   visible text IS an identifier (a provider code, an instrument), pass `mono`: sans with
   tabular figures since the Wave 1 quiet pass. */
import type { ReactNode } from 'react'

import { Link } from '@/i18n/navigation'
import { hrefFor, type EntityKind, type Viewer } from '@/lib/entity'

/** The `data-*` attribute each kind has been parked under, kept so nothing that reads one breaks. */
const DATA_ATTR: Record<EntityKind, string> = {
  org: 'data-tenant-id',
  commitment: 'data-commitment-id',
  listing: 'data-listing-id',
  slice: 'data-slice-id',
  rfq: 'data-rfq-id',
  deal: 'data-deal-id',
  consent: 'data-consent-id',
  provider: 'data-provider',
  series: 'data-series-id',
  evidence: 'data-evidence-pack-id',
  document: 'data-document-id',
  report: 'data-report-id',
}

export function EntityRef({
  kind,
  id,
  viewer,
  children,
  mono = false,
  className = '',
  ...rest
}: {
  kind: EntityKind
  id: string
  viewer: Viewer
  /** What the reader sees — a name, a code, a reference. Never the raw uuid (§3). */
  children: ReactNode
  mono?: boolean
  className?: string
  /* Extra `data-*` for a row that carries a SECOND id — a payout row names both the
     organisation and the account. TypeScript does not type-check hyphenated JSX attributes,
     so without this they would be accepted at the call site and silently dropped here. */
} & Record<`data-${string}`, string | undefined>) {
  const href = hrefFor({ kind, id }, viewer)
  const attrs = { [DATA_ATTR[kind]]: id }
  /* `mono` no longer means Geist Mono (Wave 1 quiet pass, 24 Sep 2026): an identifier a reader
     meets (a provider or instrument code) is in the page's own sans, with tabular figures so
     its digits align; Geist Mono is for strings a person copies character by character. */
  const type = mono ? 'tabular-nums' : ''

  if (!href) {
    return (
      <span {...rest} {...attrs} className={`${type} ${className}`.trim() || undefined}>
        {children}
      </span>
    )
  }

  /* The same affordance <RowLink> settled on (24 Sep 2026: no underline anywhere): weight
     500 in the foreground ink, a muted ink on hover, and the row's own hover fill is the
     affordance around it. The name is the primary thing in its cell, so no arrow. */
  return (
    <Link {...rest} {...attrs} href={href} className={`plain font-medium text-foreground transition-colors hover:text-muted-foreground ${type} ${className}`.trim()}>
      {children}
    </Link>
  )
}
