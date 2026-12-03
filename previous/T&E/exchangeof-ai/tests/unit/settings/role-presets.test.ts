/* The role presets of Invite and Change role, per experience (Round 3 · Stage 3;
   components/settings/role-presets.ts, components/settings/role-picker.tsx).

     1. Team and Just me: three cards — Owner · Trader · Viewer — and "More roles…" with the other
        six; Departments: all nine customer roles in four groups, each role exactly once.
     2. Every list is cut to what the seat may give (`assignableRoles`): an admin is offered no
        Owner, Seller, Buyer or Trader, and an empty card row or group is not drawn.
     3. The form opens on Viewer, or on the role asked for when it is offered; a current role behind
        the fold opens the fold.
     4. Rendered: the cards and the fold post one `role` radio group, selection is a fill — the
        picker draws no border colour and no underline of its own. */
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { RolePicker } from '@/components/settings/role-picker'
import { GROUPED_PRESETS, MAIN_PRESETS, MORE_PRESETS, behindMore, presetDefault, presetRoles, rolePresets } from '@/components/settings/role-presets'
import { CUSTOMER_ROLES, type Role } from '@/lib/auth/roles'

/* `assignableRoles` (lib/actions/auth/guard.ts) as lane A's contract states it — an owner gives
   every customer role; an admin gives admin, finops, finance, engineer and viewer. The guard module
   loads Better Auth, so the two lists are written here; tests/actions/auth/guard.test.ts holds the
   function to them. */
const owner: readonly Role[] = CUSTOMER_ROLES
const admin: readonly Role[] = CUSTOMER_ROLES.filter((r) => !['owner', 'signing_officer', 'buyer_officer', 'trader'].includes(r))

describe('what each experience offers', () => {
  it('Team and Just me: Owner · Trader · Viewer as cards, the other six behind the fold', () => {
    for (const e of ['team', 'solo'] as const) {
      const p = rolePresets(e, owner)
      expect(p).toEqual({ layout: 'cards', main: ['owner', 'trader', 'viewer'], more: ['signing_officer', 'buyer_officer', 'admin', 'finance', 'finops', 'engineer'] })
    }
  })

  it('Departments: all nine, grouped Run the account · Trade · Money and commitments · Read', () => {
    const p = rolePresets('departments', owner)
    expect(p.layout).toBe('groups')
    if (p.layout !== 'groups') return
    expect(p.groups.map((g) => g.key)).toEqual(['run', 'trade', 'money', 'read'])
    expect(p.groups.find((g) => g.key === 'trade')?.roles).toEqual(['signing_officer', 'buyer_officer', 'trader'])
    expect([...presetRoles(p)].sort()).toEqual([...CUSTOMER_ROLES].sort())
  })

  it('the three lists between them name every customer role exactly once', () => {
    expect([...MAIN_PRESETS, ...MORE_PRESETS].sort()).toEqual([...CUSTOMER_ROLES].sort())
    expect(Object.values(GROUPED_PRESETS).flat().sort()).toEqual([...CUSTOMER_ROLES].sort())
  })

  it('a personal account offers nothing', () => {
    expect(presetRoles(rolePresets('personal', owner))).toEqual([])
  })
})

describe('cut to what the seat may give', () => {
  it('an admin: no Owner, Seller, Buyer or Trader anywhere', () => {
    const team = rolePresets('team', admin)
    expect(team).toEqual({ layout: 'cards', main: ['viewer'], more: ['admin', 'finance', 'finops', 'engineer'] })
    const deps = rolePresets('departments', admin)
    expect(presetRoles(deps)).not.toEqual(expect.arrayContaining(['owner']))
    for (const r of ['owner', 'signing_officer', 'buyer_officer', 'trader']) expect(presetRoles(deps)).not.toContain(r)
    // The Trade group is empty for an admin, so it is not drawn.
    expect(deps.layout === 'groups' && deps.groups.map((g) => g.key)).toEqual(['run', 'money', 'read'])
  })
})

describe('where the form opens', () => {
  it('on Viewer, or on the role asked for when offered', () => {
    const p = rolePresets('team', owner)
    expect(presetDefault(p, undefined)).toBe('viewer')
    expect(presetDefault(p, 'finance')).toBe('finance')
    expect(presetDefault(rolePresets('team', admin), 'owner')).toBe('viewer')
  })

  it('a current role behind "More roles…" opens the fold', () => {
    const p = rolePresets('team', owner)
    expect(behindMore(p, 'finance')).toBe(true)
    expect(behindMore(p, 'trader')).toBe(false)
    expect(behindMore(rolePresets('departments', owner), 'finance')).toBe(false)
  })
})

describe('<RolePicker>, rendered', () => {
  const labels = {
    legend: 'Role',
    more: 'More roles…',
    groups: { run: 'Run the account', trade: 'Trade', money: 'Money and commitments', read: 'Read' },
    names: Object.fromEntries(CUSTOMER_ROLES.map((r) => [r, `name:${r}`])),
    hints: Object.fromEntries(CUSTOMER_ROLES.map((r) => [r, `hint:${r}`])),
  }

  it('Team: three cards and a closed fold, one radio group named role, opening on Viewer', () => {
    const html = renderToStaticMarkup(h(RolePicker, { presets: rolePresets('team', owner), defaultRole: 'viewer', idPrefix: 'x', labels }))
    expect(html.match(/data-role-card=""/g)).toHaveLength(3)
    expect(html).toContain('data-fold="more-roles"')
    expect(html).not.toMatch(/<details[^>]*open/)
    expect(html).toContain('hint:trader')
    expect(html.match(/role="radiogroup"/g)).toHaveLength(1)
    expect(html).toMatch(/value="viewer"[^>]*data-state="checked"|data-state="checked"[^>]*value="viewer"/)
  })

  it('Departments: four groups of rows, no cards, no fold', () => {
    const html = renderToStaticMarkup(h(RolePicker, { presets: rolePresets('departments', owner), defaultRole: 'viewer', idPrefix: 'x', labels }))
    expect(html.match(/data-role-group="/g)).toHaveLength(4)
    expect(html).not.toContain('data-role-card')
    expect(html).not.toContain('data-fold')
  })

  it('selection is a fill: no border colour and no underline in the picker', () => {
    const html = renderToStaticMarkup(h(RolePicker, { presets: rolePresets('team', owner), moreOpen: true, idPrefix: 'x', labels }))
    expect(html).toContain('has-[[data-state=checked]]:bg-accent-ui')
    // The radio's own dot is a control (CONTROL_EDGES); everything the picker wraps it in is not.
    const wrappers = html.replace(/<button[^>]*><\/button>/g, '')
    expect(wrappers).not.toMatch(/border-(primary|accent|ring)|ring-(primary|accent)|underline|decoration-/)
    expect(html).toMatch(/<details[^>]*open/)
  })
})
