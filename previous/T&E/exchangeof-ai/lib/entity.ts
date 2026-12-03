/* THE ENTITY RESOLVER — "where does this thing live, for the person looking at it?"

   The product had no answer to that question. `lib/ids.ts` names the kinds of thing that
   exist; `lib/routes.ts` names the addresses that exist; nothing joined them, so a page
   holding a tenant id and a tenant name rendered the NAME and dropped the id — sixteen page
   files park one in a `data-*` attribute while a route builder for that exact id already
   sits in `lib/routes.ts`. That is most of why the product reads as a set of islands.

   TWO THINGS MAKE THIS MORE THAN A LOOKUP TABLE.

   1 · THE ANSWER DEPENDS ON WHO IS ASKING. One organisation is its sheet over Admin ›
       Organisations to `ops_admin` and its member file over Compliance › Members to a
       compliance seat. One listing is
       the transfer sheet over `/market` to the seller who owns it and the desk's transfer
       sheet to the desk brokering it. So the resolver takes the areas the seat may enter, in
       preference order, and returns the FIRST address that seat can actually open.

   2 · `null` IS A REAL ANSWER, AND IT IS HOW THE BARRIER STAYS INTACT. A thing the viewer
       may not open resolves to null, and `<EntityRef>` renders the name as plain text
       instead of a dead link. No new permission logic: an index seat asking for a desk
       address gets null because `index` is not in its areas, which is the same sentence
       `0012_grants.sql:163` writes in SQL (`REVOKE ALL ON SCHEMA desk FROM app_index`).

   WHY THE KINDS ARE THE DATABASE'S WORDS AND NOT THE PRODUCT'S. The founder's v3 decision is
   one user-facing noun — "transfer" — over what the schema calls a listing, a slice and a
   match. That rename belongs to `messages/**` and to the route paths, not here: this module
   joins ids to addresses, and an id belongs to a TABLE. Keeping `listing` and `slice`
   distinct internally is what lets the resolver know that one is 1:N over the other
   (`slice_listing_idx` is not unique — a divisible listing carries several). The copy layer
   says "transfer"; this layer keeps the truth that makes the copy correct.

   `IdKind` in lib/ids.ts ends `| (string & {})` so `stableId()` can seed anything; that is
   right for seeding and wrong for dispatch, because a `switch` over it gets no `never`
   check. `EntityKind` below is closed on purpose. */
import type { AreaKey } from '@/lib/routes'
import { routes } from '@/lib/routes'

/* THE DESK'S TRANSFER SHEET (Wave 5, W5-L2; Wave 6, W6-R, 26 Sep 2026; w5-staff-lists.md §7.4,
   w6-staff-merges.md §7.2). A listing, a slice and a consent request are one transfer to the desk
   too, opened as a sheet that takes any of the three ids (lib/queries/desk/transfer.ts
   `resolveDeskTransfer`). Its host is Desk › Transfers, the transfer's home (BUILD-SPEC-W3-7 V13),
   not Today: Transfers is the one desk page both the desk and compliance open (the pipeline's
   seats and the transfer record's, lib/auth/page-read.ts), so a link from anywhere lands on a page
   its reader may open. Today's own rows open the same sheet over Today. */
const deskTransfer = (id: string): string => routes.desk.transfer(id)

/** Every kind of thing that can be pointed AT. Closed: adding one must break the switch. */
export type EntityKind =
  | 'org'
  | 'commitment'
  | 'listing'
  | 'slice'
  | 'rfq'
  | 'deal'
  | 'consent'
  | 'provider'
  | 'series'
  | 'evidence'
  | 'document'
  | 'report'

export type EntityRef = { kind: EntityKind; id: string }

/** What the resolver needs to know about the person asking: the areas the seat may enter
 *  and — for a session — whether a page's read rule opens for it (`entityViewerOf`,
 *  lib/queries/auth/shell.ts; ADR-0012). Without `mayOpen` the areas decide alone. */
export type Viewer = { areas: readonly AreaKey[]; mayOpen?: (href: string) => boolean }

/* 3 · AN AREA IS NOT A PAGE (25 Sep 2026, ADR-0012). A staff page carries a read rule
   (lib/auth/page-read.ts), so being in the compliance area no longer means opening a KYB file:
   the officers enter it for the counts and the halts. Each arm below is a list of candidates,
   and the resolver returns the first whose area the viewer holds AND whose page the viewer may
   open — so an officer's organisation name is plain text rather than a link to a refusal. */
function first(viewer: Viewer, candidates: readonly (readonly [AreaKey, string])[]): string | null {
  for (const [area, href] of candidates) {
    if (!viewer.areas.includes(area)) continue
    if (viewer.mayOpen && !viewer.mayOpen(href)) continue
    return href
  }
  return null
}

/* The address of one thing, for one viewer, or null when that viewer has nowhere to open it.
   Each arm is ordered: the area that OWNS the thing first, then the areas that observe it. */
export function hrefFor(ref: EntityRef, viewer: Viewer): string | null {
  const { kind, id } = ref
  if (!id) return null

  switch (kind) {
    case 'org':
      // Admin holds the record; compliance holds the file on it. Neither is "the" answer. Since
      // W6-R the file is the member sheet over Members (V13), whose page opens for the case
      // readers alone — an officer in the compliance area gets the name as plain text.
      return first(viewer, [['admin', routes.admin.org(id)], ['compliance', routes.compliance.member(id)]])

    case 'commitment':
      return first(viewer, [['register', routes.register.commitment(id)]])

    /* THE MARKET OPENS THINGS IN A SHEET OVER THE WORKSPACE (M2, 22 Sep 2026, plan §1.1).
       A listing and a slice are ONE noun to the reader — a transfer — so both open the
       transfer sheet: `?sheet=transfer&id=` takes either id and resolves which one it was
       (lib/queries/market/transfer.ts `resolveTransfer`), which is why the id is passed
       through unchanged. */
    case 'listing':
      // The seller's own offer, or the desk's transfer sheet over it (its match step).
      return first(viewer, [['market', routes.market.sheet('transfer', id)], ['desk', deskTransfer(id)]])

    case 'slice':
      // The same slice is three sheets: the market's transfer sheet, the desk's transfer
      // sheet, the provider's request sheet. The provider arm is last because a provider seat
      // holds only `provider`, so it can never be shadowed by the two above.
      return first(viewer, [
        ['market', routes.market.sheet('transfer', id)],
        ['desk', deskTransfer(id)],
        ['provider', routes.provider.sheet('request', id)],
      ])

    case 'rfq':
      return first(viewer, [['market', routes.market.sheet('request', id)]])

    case 'deal':
      return first(viewer, [['desk', routes.desk.deal(id)]])

    case 'consent':
      // A consent request opens its transfer (the desk) or the request itself (the provider).
      return first(viewer, [['desk', deskTransfer(id)], ['provider', routes.provider.sheet('request', id)]])

    case 'provider':
      // `id` here is the provider ENUM code (`azure_foundry`), not a uuid — its sheet over
      // Providers, desk.provider(p), which only the desk's own seats read (`QUERY_READ`).
      return first(viewer, [['desk', routes.desk.provider(id)]])

    case 'series':
      // The administrator's series, or the public page anyone may read. The public page is
      // the fallback precisely because it carries no party and no single print.
      return first(viewer, [['index', routes.index.series(id)]]) ?? routes.series(id)

    case 'evidence':
      return first(viewer, [['market', routes.market.evidence(id)]])

    case 'document':
      return first(viewer, [['market', routes.market.document(id)]])

    case 'report':
      // Outside the locale and token-gated: the holder of the link is the audience, so
      // there is no seat to check and no in-app address to offer.
      return null
  }
}

/** True when this viewer has somewhere to open this thing. */
export function canOpen(ref: EntityRef, viewer: Viewer): boolean {
  return hrefFor(ref, viewer) !== null
}
