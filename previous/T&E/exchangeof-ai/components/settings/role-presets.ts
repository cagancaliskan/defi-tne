/* Which roles Invite and Change role offer, and how they are laid out — per experience (Round 3 ·
   Stage 3; plan Part 2 "What each experience shows"). Pure: no React, no next-intl.

     Just me, Team   three large cards — Owner · Trader · Viewer — and a "More roles…" fold with
                     Seller, Buyer, Admin, Finance, FinOps, Engineer (Just me only ever invites);
     Departments     all nine in four groups: Run the account (Owner, Admin) · Trade (Seller, Buyer,
                     Trader) · Money & commitments (Finance, FinOps) · Read (Engineer, Viewer).

   A preset IS a role: the form still posts `role` (lib/actions/auth/{invitation,members}.ts are
   unchanged at the door), so nothing here widens what a seat may give. Every list is cut to
   `assignable` — `assignableRoles(session)` (lib/actions/auth/guard.ts), the one list the actions'
   own refusals are built from — so an admin is never offered Owner, Seller, Buyer or Trader
   (`owner_by_owner_only`, `officer_by_owner_only`), and a card or a group with nothing left in it
   is not drawn. The form opens on the least powerful role (`DEFAULT_INVITE_ROLE`, Viewer). */
import type { Role } from '@/lib/auth/roles'
import type { Experience } from '@/lib/ui/audience'

/** The three cards of a Team (and of Just me's invitation). */
export const MAIN_PRESETS: readonly Role[] = ['owner', 'trader', 'viewer']
/** Behind "More roles…", in this order. */
export const MORE_PRESETS: readonly Role[] = ['signing_officer', 'buyer_officer', 'admin', 'finance', 'finops', 'engineer']

export const PRESET_GROUPS = ['run', 'trade', 'money', 'read'] as const
export type PresetGroup = (typeof PRESET_GROUPS)[number]

/** Departments: every customer role, in four groups. */
export const GROUPED_PRESETS: Readonly<Record<PresetGroup, readonly Role[]>> = {
  run: ['owner', 'admin'],
  trade: ['signing_officer', 'buyer_officer', 'trader'],
  money: ['finance', 'finops'],
  read: ['engineer', 'viewer'],
}

export type RolePresets =
  | { layout: 'cards'; main: Role[]; more: Role[] }
  | { layout: 'groups'; groups: { key: PresetGroup; roles: Role[] }[] }

/** The roles this experience offers, cut to what the seat may give. A personal account offers
 *  nothing (one person, for ever). */
export function rolePresets(experience: Experience, assignable: readonly Role[]): RolePresets {
  const may = (r: Role) => assignable.includes(r)
  if (experience === 'departments') {
    return {
      layout: 'groups',
      groups: PRESET_GROUPS.map((key) => ({ key, roles: GROUPED_PRESETS[key].filter(may) })).filter((g) => g.roles.length > 0),
    }
  }
  if (experience === 'personal') return { layout: 'cards', main: [], more: [] }
  return { layout: 'cards', main: MAIN_PRESETS.filter(may), more: MORE_PRESETS.filter(may) }
}

/** Every role a preset layout offers, in its drawn order. */
export function presetRoles(p: RolePresets): Role[] {
  return p.layout === 'cards' ? [...p.main, ...p.more] : p.groups.flatMap((g) => g.roles)
}

/** True when `role` sits behind the "More roles…" fold — so a Change role form whose seat holds
 *  such a role opens with the fold open, the current choice in sight. */
export function behindMore(p: RolePresets, role: string | null | undefined): boolean {
  return p.layout === 'cards' && role !== null && role !== undefined && (p.more as readonly string[]).includes(role)
}

/** The choice a form opens on: the role asked for when it is offered, else Viewer when offered,
 *  else the first offered role. */
export function presetDefault(p: RolePresets, wanted: string | null | undefined): Role | undefined {
  const all = presetRoles(p)
  if (wanted && (all as readonly string[]).includes(wanted)) return wanted as Role
  return all.includes('viewer') ? 'viewer' : all[0]
}
