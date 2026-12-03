/* COMPLIANCE › MEMBERS SEARCHES BY POST (Round 4 · Part 2, debt register #68; the /admin/orgs/find
   pattern, BUILD-SPEC-W3-7 V15, SECURITY-R2 SEC2-020).

   Members finds a member by part of its name — an organisation's name, or a personal account's
   name, which is the person's — and never by email: a query with an `@` in it is not run. The box
   POSTs to the handler beside the page (members/find/route.ts), which seals the query for this officer
   and the `members` scope (`sealSearch`, lib/actions/admin/search.ts) and answers 303 to Members
   with the opaque `?s=`. The page opens the seal, spends one search from the officer's budget
   (`takeSearchBudget`, shared with the admin searches), writes the search's keyed-hash audit row
   and runs `memberList` with the query. A query too short, too long or shaped like an address
   comes back as `?retry=1`; an empty one as the bare list.

   This module is the pure half both sides share. No I/O, no session. */
import { routes, withQuery } from '@/lib/routes'

/** The shortest member search that runs, and the longest. */
export const MEMBERS_QUERY_MIN = 2
export const MEMBERS_QUERY_MAX = 100

/** The most a search post may weigh: one short field. */
export const MEMBERS_SEARCH_BODY_LIMIT = 4096

/** The search as it will run: trimmed, and null when it is too short, too long, or an email
 *  address (anything with an `@`) — a member is never found by email. */
export function membersQuery(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const q = v.trim()
  if (q.includes('@')) return null
  return q.length >= MEMBERS_QUERY_MIN && q.length <= MEMBERS_QUERY_MAX ? q : null
}

/** A posted body, read: the query as it will run, '' for none, null when it may not run. */
export function readMembersPost(form: FormData): { query: string | null } {
  const raw = form.get('q')
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (text === '') return { query: '' }
  return { query: membersQuery(text) }
}

/** Members' own address with its sealed search, a "search again", its page and an open member's
 *  sheet. Never the query. */
export function membersSearchHref(extra: { s?: string | null; retry?: boolean; page?: number; member?: string | null; part?: string | null } = {}): string {
  const base = extra.member ? routes.compliance.member(extra.member) : routes.compliance.members
  return withQuery(base, {
    part: extra.member && extra.part && extra.part !== 'summary' ? extra.part : null,
    s: extra.s ?? null,
    retry: extra.retry ? '1' : null,
    page: extra.page && extra.page > 1 ? extra.page : null,
  })
}
