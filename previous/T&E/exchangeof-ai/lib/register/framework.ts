/* The accounting standard a lease check was run against, as its NAME (Wave 1 quiet pass,
   24 Sep 2026; BUILD-SPEC §2.3 W1-L2).

   `register.lease_assessment.framework` stores the enum code (`ifrs16`, `asc842`), and the
   code is what the export, the CSV and the audit row carry (CLAUDE.md rule 10). A reader
   meets the standard's own name, "IFRS 16" or "ASC 842" — which is the same in English and
   Turkish, and which carries digits, so it cannot live in `messages/**` (lint:copy rejects a
   digit there). It lives here, as a constant, beside the code it names.

   A code with no name yet (a framework added by a later migration) falls back to itself, so
   the page degrades to what it showed before rather than to an empty cell. Pure. */
import { LEASE_FRAMEWORK, type LeaseFramework } from '@/domain/enums'

export const FRAMEWORK_NAME: Readonly<Record<LeaseFramework, string>> = {
  ifrs16: 'IFRS 16',
  asc842: 'ASC 842',
}

const isFramework = (code: string): code is LeaseFramework => (LEASE_FRAMEWORK as readonly string[]).includes(code)

/** `frameworkName('asc842')` → "ASC 842"; an unknown code comes back as itself. */
export function frameworkName(code: string): string {
  return isFramework(code) ? FRAMEWORK_NAME[code] : code
}
