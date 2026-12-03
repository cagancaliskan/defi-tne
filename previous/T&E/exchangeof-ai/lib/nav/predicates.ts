/* The facts a menu entry may wait for (Round 4 · Part 2, debt register #67).

   A nav item's `permissions` say who MAY open a page. Some entries should also wait for a fact:
   the provider's Briefing used to sit in the rail while the anonymity rule was not met, so every
   provider whose market is thin opened it to read one sentence saying there was nothing to show.
   `NavItem.visibleIf` names a predicate (lib/nav/types.ts `NavPredicate`); this file says how each
   is read, and components/app/shell-data.ts asks it once per request, for the rail and ⌘K alike.

   THE RULES.
     · A predicate is read for the request's own session (`getSession()`, cached per request), and
       only when the seat the shell was handed is that session's: a shell built for another seat
       reads nothing.
     · It is read only when an entry the seat could be shown names it — a customer page never pays
       for the provider's briefing.
     · A predicate that cannot be read is FALSE, and the failure is logged (`nav.predicate_unreadable`):
       an entry is hidden rather than offered to a page that may say nothing. The page itself keeps
       its own gate and its own sentence; hiding a link is not a guard, and the page still opens by
       its address.
     · Each reader asks the SAME question its page asks (`briefingCleared` is `briefing(session).ok`),
       never a cheaper look-alike that could disagree with the page.

   Session and query modules are imported dynamically: this file is reached from the shell, which
   lib/auth/access imports back (lib/queries/auth/shell.ts), and a static import of the session
   module here would close that loop. */
import type { AppSession } from '@/lib/auth/session'
import type { Role } from '@/lib/auth/roles'
import { log } from '@/lib/log'
import type { NavArea, NavItem, NavPredicate } from './types'

/** Every predicate a `visibleIf` may name, in one list a test can hold against the readers. */
export const NAV_PREDICATES = ['provider.briefingCleared'] as const satisfies readonly NavPredicate[]

export type NavPredicateReader = (session: AppSession) => Promise<boolean>

/** How each predicate is read for one session. */
export const NAV_PREDICATE_READERS: Readonly<Record<NavPredicate, NavPredicateReader>> = {
  /* The provider's Briefing (debt #67): drawn once the curve clears the anonymity rule for this
     provider's instrument — ≥ 5 contributing customers, none above the share cap. Only a provider
     seat with an organisation and no hold has a briefing to clear. */
  'provider.briefingCleared': async (session) => {
    if (session.orgType !== 'provider' || !session.organizationId || session.hold) return false
    const { briefingCleared } = await import('@/lib/queries/provider/briefing')
    return briefingCleared(session)
  },
}

/** The predicates the items of these areas name, each once. */
export function predicatesNamed(areas: readonly NavArea[]): NavPredicate[] {
  const out = new Set<NavPredicate>()
  for (const area of areas) for (const group of area.groups) for (const item of group.items) if (item.visibleIf) out.add(item.visibleIf)
  return [...out]
}

/** Whether an item may be drawn, given the predicates that hold. `holding` null means nobody is
 *  asking for a seat (signed out, the dev surfaces): nothing is filtered, as for `permissions`. */
export function shownBy(item: Pick<NavItem, 'visibleIf'>, holding: ReadonlySet<NavPredicate> | null): boolean {
  return !item.visibleIf || holding === null || holding.has(item.visibleIf)
}

/** The predicates among `needed` that hold for `session`. Each is read once, in parallel; one that
 *  throws is false and logged. No session: none hold. */
export async function resolveNavPredicates(
  needed: readonly NavPredicate[],
  session: AppSession | null,
  readers: Readonly<Record<NavPredicate, NavPredicateReader>> = NAV_PREDICATE_READERS,
): Promise<ReadonlySet<NavPredicate>> {
  if (!session || needed.length === 0) return new Set()
  const answers = await Promise.all(
    needed.map(async (predicate) => {
      try {
        return (await readers[predicate](session)) === true ? predicate : null
      } catch (error) {
        log.warn('nav.predicate_unreadable', { predicate, error })
        return null
      }
    }),
  )
  return new Set(answers.filter((p): p is NavPredicate => p !== null))
}

/** The predicates among `needed` that hold for THIS request's session — the shell's entry point.
 *  `role` is the seat the shell was handed: when it is not the request session's, nothing is read
 *  and nothing holds. */
export async function navPredicatesForRequest(needed: readonly NavPredicate[], role: Role | null): Promise<ReadonlySet<NavPredicate>> {
  if (needed.length === 0) return new Set()
  let session: AppSession | null
  try {
    const { getSession } = await import('@/lib/auth/session')
    session = await getSession()
  } catch (error) {
    log.warn('nav.predicate_unreadable', { predicate: needed.join(','), error })
    return new Set()
  }
  if (!session || (session.role ?? null) !== role) return new Set()
  return resolveNavPredicates(needed, session)
}
