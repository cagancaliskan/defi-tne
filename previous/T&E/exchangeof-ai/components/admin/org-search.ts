/* THE SUPPORT SEARCH TRAVELS BY POST (Wave 6, W6-L3, 26 Sep 2026; BUILD-SPEC-W3-7 V15; SECURITY-R2
   SEC2-020, lens LP2-05).

   Admin › Organisations finds an organisation, and its People view a person, by a query that
   never rides in a URL: the form POSTs it to a route handler beside the page
   (`app/[locale]/(staff)/admin/orgs/find/route.ts`), which seals it for this operator and this
   view (`sealSearch`, lib/actions/admin/search.ts — AES-GCM, thirty minutes, the actor and the
   view as associated data) and answers 303 to the page with the opaque `?s=<sealed>`. The page
   opens the seal (`openSearch`) and runs the audited, capped, budgeted read (`findOrgs` /
   `findPeople`), whose required row is written before a row renders. A query too short to run
   comes back as `?short=1`; an empty one as the bare view. An old `?q=` is never read.

   This module is the pure half both sides share: the handler's path, the two scopes, and how a
   posted body becomes the address to answer with. No I/O, no session. */
import { isUuid } from '@/lib/ids'
import { orgsQuery } from '@/lib/queries/admin/orgs'
import { peopleQuery } from '@/lib/queries/admin/users'
import { routes, withQuery } from '@/lib/routes'

/** Where the search form posts. HAND-OFF (W6-R, B2-I): this becomes `routes.admin.orgsFind` in
 *  lib/routes.ts, with its `HANDLERS` row in e2e/routes.ts — a lane does not edit either file. */
export const ORGS_FIND_PATH = `${routes.admin.orgs}/find`

/** The views a sealed search belongs to (`SearchScope`, lib/actions/admin/search.ts). */
export type OrgsSearchScope = 'orgs' | 'people'

/** The most a search post may weigh: one short field and three hidden ones. */
export const SEARCH_BODY_LIMIT = 4096

export type SearchPost = {
  scope: OrgsSearchScope
  /** "Find people in …": one organisation's seats (People only). */
  orgId: string | null
  /** The query as it will run (trimmed), '' for none, or null when it is too short or too long. */
  query: string | null
}

/** A posted body, read: the scope (Organisations unless it says People), the organisation when
 *  People is scoped to one, and the query as its view's rule takes it. */
export function readSearchPost(form: FormData): SearchPost {
  const scope: OrgsSearchScope = form.get('view') === 'people' ? 'people' : 'orgs'
  const org = form.get('org')
  const orgId = scope === 'people' && typeof org === 'string' && isUuid(org) ? org : null
  const raw = form.get('q')
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (text === '') return { scope, orgId, query: '' }
  return { scope, orgId, query: scope === 'orgs' ? orgsQuery(text) : peopleQuery(text) }
}

/** The page's address for one view of Organisations, with its sealed search, a "too short", or
 *  neither. Never the query. */
export function searchPageHref(scope: OrgsSearchScope, extra: { s?: string | null; short?: boolean; orgId?: string | null } = {}): string {
  return withQuery(routes.admin.orgs, {
    view: scope === 'orgs' ? null : 'people',
    org: scope === 'people' ? (extra.orgId ?? null) : null,
    s: extra.s ?? null,
    short: extra.short ? '1' : null,
  })
}

/** The href the handler's gate asks about: the page with the view named, so the view's own
 *  read rule (`QUERY_READ`) is asked as well as the page's. */
export function searchGateHref(scope: OrgsSearchScope): string {
  return withQuery(routes.admin.orgs, { view: scope })
}
