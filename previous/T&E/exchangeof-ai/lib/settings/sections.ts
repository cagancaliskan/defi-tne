/* THE SETTINGS PAGE, AS DATA (B1-C0, 26 Sep 2026; w4-settings-front.md §2.3, §2.4, §3.1, §5).

   One `/settings` page with six sections — Company · People · Connections · Payments ·
   Agreements · Security — each a query state of the page (`?section=`), never a page of its own.
   What this file decides, once, for every reader of it:

     · which sections exist for an account (a personal account has no People, and no Agreements
       while its texts are pending — the section is absent, not refused);
     · who may read each section: an any-of over verbs that already exist (`SECTION_READ`), asked
       through the seat's own `can()` — grant-aware, so an owner holding the `buy` grant reads
       Payments' payment method and Agreements' NDA — never `hasPermission(session.role, …)`;
     · which section a URL opens, or refuses (`resolveSection`): absent or unknown opens Company,
       a section this account does not have opens Company, a known one the seat cannot read is
       the section refusal (components/settings/section-refusal.tsx);
     · every `/settings` URL, in one fixed parameter order (`settingsHref`), which is the
       canonical URL the section list compares against;
     · which Home setup row a sheet completes (`SETUP_KEY_OF_SHEET`), so a save made from Home
       returns there with `?done=<key>`;
     · who may sign which side's text (`maySignOnSide`), the predicate Home's setup rows already
       used, so Settings and Home name the same people.

   PER EXPERIENCE (Round 3 Stage 2, 9 Oct 2026; plan Part 2). Which sections an account has is
   its experience's row (`SECTIONS_BY_EXPERIENCE`, lib/ui/audience.ts `experienceOf`):
     Personal          Your details · Connections · Payments · Agreements · Security
     Just me           + People — invite only (`peopleViewOf`: 'invite')
     Team, Departments + People — the members (`peopleViewOf`: 'members')
   Agreements stays for every experience (the buyer pledge's fix-it link points there); the one
   rule that is not about size — a personal account's texts pending counsel (D11) — still keeps
   it off a personal account until they are approved.

   PURE, AND IMPORTED BY RELATIVE PATH, like lib/auth/page-read.ts: e2e/routes.ts and
   lib/nav/tabs.ts load it outside Next (Playwright, tsx), so nothing here may reach next-intl,
   React, a session or the database. Type-only imports are erased. */
import { hasPermission, type Permission, type Role } from '../auth/roles'
import { routes, withQuery } from '../routes'
import type { SetupKey } from '../queries/work'
import type { Experience } from '../ui/audience'

/* ── the sections ───────────────────────────────────────────────────────────────────────── */

export const SETTINGS_SECTIONS = ['company', 'people', 'connections', 'payments', 'agreements', 'security'] as const
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

export function isSettingsSection(v: unknown): v is SettingsSection {
  return typeof v === 'string' && (SETTINGS_SECTIONS as readonly string[]).includes(v)
}

/** The message key of a section's name. A personal account's Company is "Your details". */
export function sectionLabelKey(s: SettingsSection, personal = false): string {
  return s === 'company' && personal ? 'settings.sections.companyPersonal' : `settings.sections.${s}`
}

/** Any-of. Every verb exists today (lib/auth/roles.ts); `register.read` is every customer seat.
 *  Payments is the money section: the plan, the payout account and the payment method. */
export const SECTION_READ: Readonly<Record<SettingsSection, readonly Permission[]>> = {
  company: ['register.read'],
  people: ['register.read'],
  connections: ['register.read'],
  payments: ['settings.billing.read', 'settings.payout.read', 'payment_method.write'],
  agreements: ['acknowledgement.sign', 'nda.accept', 'settings.org.write'],
  security: ['register.read'],
}

/** Who the account is, for the sections it has at all. `experience` absent (a caller that has
 *  none to give): personal from `personal`, else a team's — Just me and Team have the same
 *  sections, and differ only in what People shows. */
export type Audience = { personal: boolean; textsPending: boolean; experience?: Experience }

/** The sections each experience has at all, in the list's order (plan Part 2). */
export const SECTIONS_BY_EXPERIENCE: Readonly<Record<Experience, readonly SettingsSection[]>> = {
  personal: ['company', 'connections', 'payments', 'agreements', 'security'],
  solo: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
  team: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
  departments: ['company', 'people', 'connections', 'payments', 'agreements', 'security'],
}

/** The account's experience, as the Settings page knows it. */
export function experienceOfAudience(a: Audience): Experience {
  return a.experience ?? (a.personal ? 'personal' : 'team')
}

/** What Settings › People shows: nothing for a personal account (one seat for ever, D13); the
 *  invitation alone for Just me; the members for a team and for departments (Stage 3 groups them
 *  by department). */
export function peopleViewOf(e: Experience): 'invite' | 'members' | null {
  if (e === 'personal') return null
  return e === 'solo' ? 'invite' : 'members'
}

/** A section this account does not have at all — not a refusal: one its experience leaves out
 *  (People for a personal account); Agreements for a personal account while its texts are
 *  pending (D11). */
export function sectionExists(s: SettingsSection, a: Audience): boolean {
  if (!SECTIONS_BY_EXPERIENCE[experienceOfAudience(a)].includes(s)) return false
  if (s === 'agreements') return !(a.personal && a.textsPending)
  return true
}

/** True when the seat holds one of the section's read verbs. `holds` is `can(session, p)`. */
export function mayReadSection(holds: (p: Permission) => boolean, s: SettingsSection): boolean {
  return SECTION_READ[s].some(holds)
}

/** The read rule for a bare role (e2e/routes.ts), like `mayOpenRole`: the role's own verbs, no
 *  grants. A question about a SEAT asks `mayReadSection` with `can`. */
export function mayReadSectionRole(role: Role, s: SettingsSection): boolean {
  return mayReadSection((p) => hasPermission(role, p), s)
}

/** The sections this seat's list shows, in order: those the account has and the seat reads. */
export function sectionsFor(holds: (p: Permission) => boolean, a: Audience): SettingsSection[] {
  return SETTINGS_SECTIONS.filter((s) => sectionExists(s, a) && mayReadSection(holds, s))
}

/** The first section every customer seat reads — the landing section. */
export const FIRST_SECTION: SettingsSection = 'company'

/** What `?section=` opens. Absent, unknown, or a section this account does not have: the first
 *  section (no refusal — nothing was asked for that exists). Known, present, not readable: the
 *  section refusal, which the page renders in the content column with its audit row. */
export function resolveSection(
  param: string | undefined,
  holds: (p: Permission) => boolean,
  a: Audience,
): { kind: 'show'; section: SettingsSection } | { kind: 'refuse'; section: SettingsSection } {
  if (!isSettingsSection(param) || !sectionExists(param, a)) return { kind: 'show', section: FIRST_SECTION }
  return mayReadSection(holds, param) ? { kind: 'show', section: param } : { kind: 'refuse', section: param }
}

/* ── the sheets ─────────────────────────────────────────────────────────────────────────── */

/** Each section's sheets (`?sheet=`), w4-settings-front.md §2.4. */
export const SETTINGS_SHEETS = {
  company: ['verify'],
  // `departments` (the list, add) and `department` (one: rename, archive) — Round 3 Stage 3, for a
  // seat that manages members in a company (an owner creates the first one from a Team's People).
  people: ['invite', 'roles', 'authority', 'member', 'departments', 'department'],
  connections: ['connect', 'upload', 'source', 'provider-account'],
  payments: ['payout', 'payment-method'],
  agreements: ['read'],
  security: [],
} as const satisfies Readonly<Record<SettingsSection, readonly string[]>>
export type SettingsSheet = (typeof SETTINGS_SHEETS)[SettingsSection][number]

/** True when `sheet` is one of `section`'s sheets. A sheet named under another section is not
 *  opened (the section renders alone). */
export function isSheetOf(section: SettingsSection, sheet: unknown): sheet is SettingsSheet {
  return typeof sheet === 'string' && (SETTINGS_SHEETS[section] as readonly string[]).includes(sheet)
}

/* ── the URL ────────────────────────────────────────────────────────────────────────────── */

export type SettingsHrefOptions = { sheet?: SettingsSheet; id?: string; edit?: 'details'; from?: 'home' }

/** Every `/settings` URL, parameters in the fixed order section · sheet · id · edit · from. */
export function settingsHref(section: SettingsSection, o: SettingsHrefOptions = {}): string {
  return withQuery(routes.settings.root, { section, sheet: o.sheet, id: o.id, edit: o.edit, from: o.from })
}

/* ── Home's setup rows (w4-settings-front.md §5) ───────────────────────────────────────── */

/** The Home setup row a sheet completes, when it is opened from Home (`from=home`). `read`
 *  answers per text (`READ_SETUP_KEY`); the Company details form is `edit=details`, not a sheet. */
export const SETUP_KEY_OF_SHEET: Readonly<Partial<Record<SettingsSheet, SetupKey>>> = {
  verify: 'verification',
  authority: 'people',
  connect: 'data',
  payout: 'payout',
  'provider-account': 'provider_account',
  'payment-method': 'payment_method',
}

/** `sheet=read&id=<kind>`: the text's own setup row. The two texts every organisation signs share
 *  the one "agreements" row. */
export const READ_SETUP_KEY: Readonly<Record<string, SetupKey>> = {
  finality: 'finality',
  mirror_intermediation_ban: 'mirror_ack',
  nda: 'nda',
  telemetry_licence: 'agreements',
  marketing_constraints: 'agreements',
}

/** The setup key a Settings URL completes, or null when it completes none. */
export function setupKeyOf(q: { section: SettingsSection; sheet?: string; id?: string; edit?: string }): SetupKey | null {
  if (q.section === 'company' && q.edit === 'details' && !q.sheet) return 'company'
  if (q.sheet === 'read') return (q.id !== undefined ? READ_SETUP_KEY[q.id] : undefined) ?? null
  if (q.sheet !== undefined && isSheetOf(q.section, q.sheet)) return SETUP_KEY_OF_SHEET[q.sheet] ?? null
  if (q.section === 'agreements' && q.sheet === undefined) return 'agreements'
  return null
}

/* ── who signs which side ───────────────────────────────────────────────────────────────── */

/** The side a text or a setup step gates: the seller's (finality, payout), the buyer's (the own-
 *  use pledge, the NDA, the provider account), or neither. */
export type SignSide = 'sell' | 'buy' | null

/** True when the seat may act on a step that gates `side`: nothing gated, or the seat runs the
 *  organisation, or it holds that side's verbs. `setupRows()` in lib/queries/work.ts asks the same
 *  question (SR2 hand-off H-8 imports this). */
export function maySignOnSide(holds: (p: Permission) => boolean, side: SignSide): boolean {
  if (side === null || holds('settings.members.write')) return true
  return side === 'sell' ? holds('listing.create') : holds('rfq.create') || holds('quote.accept')
}
