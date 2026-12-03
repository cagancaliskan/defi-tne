/* Which verb each circuit-breaker scope needs (08 §11).

   It lived inside lib/actions/compliance/halts.ts, which is a `'use server'` module — and
   such a module may export only async functions, so the map could not be read by the page
   that needs it. That is why the scope <select> offered all seven scopes to every seat and
   the permission was checked only after submit: an incident officer chose `all`, typed the
   trigger narrative into the required textarea, pressed Halt, and got `permission_denied`
   on the one screen where seconds matter. A `compliance` seat holds two of the seven,
   `ops_admin` one, `officer_fin` five, and `desk` / `desk_lead` none at all.

   Same literal, its own module, so the page filters the options with the very map the
   action asserts against. */
import type { HaltScope } from '@/domain/enums'
import type { Permission } from '@/lib/auth/roles'

export const HALT_PERMISSION: Record<HaltScope, Permission> = {
  seller: 'halt.seller',
  settlement_run: 'halt.settlement_run',
  index_publication: 'halt.index_publication',
  provider_listings: 'halt.provider_listings',
  instrument_listings: 'halt.instrument_listings',
  secret_reads: 'halt.secret_reads',
  all: 'halt.all',
}
