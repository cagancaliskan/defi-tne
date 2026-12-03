/* WHO AT THE DESK THIS ORGANISATION TALKS TO (Wave 2, BUILD-SPEC §3.3 "Desk contact").

   A desk-brokered instrument has no book to show: the desk brings offers to the buyer. The
   capacity region says so in one sentence, and names the person when there is one —
   "Arranged by the T&E desk. Your desk contact is Ruth Adeyemi." (market-common
   capacity.how.desk) — so the reader knows whom the desk's mail will come from.

   The person is the owner of this organisation's NEWEST OPEN desk lead (`desk.lead`, status
   `open`), else of its newest open deal (`desk.deal`, not closed), joined to `auth."user"` for
   the name. Nothing else leaves the statement: no email, no role, no lead or deal fact — the
   sentence needs a name and nothing more (answer 5, least data).

   STAFF-SHAPED, THE TENANT FILTER FIRST. `desk.*` and `auth."user"` are read by `app_staff`
   (0012_grants.sql: SELECT on the desk schema and on auth."user"); a customer session reads
   neither. So it runs in a staff-shaped transaction, read-only, and the organisation is the
   first predicate of both halves — the caller passes its own session's tenant id, never one
   from input. `deskContactIn` runs inside the caller's `asMarketReader` (the Market's one
   market-wide wrapper, lib/queries/market/workspace.ts); `deskContactFor` opens its own. */
import { asMarketReader, raw, rows, type Tx } from '@/lib/queries/market-buyer/sql'

/** The desk contact's name inside the caller's staff-shaped transaction, or null. */
export async function deskContactIn(tx: Tx, tenantId: string): Promise<string | null> {
  const found = await rows<{ name: string | null }>(
    tx,
    raw`select u.name
          from (
            select l.owner_user_id, 1 as rank, l.created_at as at
              from desk.lead l
             where l.tenant_id = ${tenantId}::uuid and l.status = 'open' and l.owner_user_id is not null
            union all
            select d.owner_user_id, 2 as rank, d.opened_at as at
              from desk.deal d
             where d.tenant_id = ${tenantId}::uuid and d.closed_at is null and d.owner_user_id is not null
          ) c
          join auth."user" u on u.id = c.owner_user_id
         where u.name is not null and u.name <> ''
         order by c.rank, c.at desc
         limit 1`,
  )
  return found[0]?.name ?? null
}

/** The same, in a staff-shaped transaction of its own. */
export function deskContactFor(tenantId: string): Promise<string | null> {
  return asMarketReader((tx) => deskContactIn(tx, tenantId))
}
