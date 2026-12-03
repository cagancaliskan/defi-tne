/* No decision is taken from a list (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md W5-3, §9.2).

   Every control inside a staff row is a LINK: it opens the record, at the step, in a sheet where
   the decision sits next to its evidence and behind its confirm. The safety property is
   structural, not a matter of wording: the files that draw a work row — the row itself
   (components/app/work-item.tsx), the list (work-list.tsx), the staff row renderer
   (components/staff/staff-rows.tsx) and the staff header's Halt… (halt-link.tsx) — render no
   `<form>`, no submit, and import no server action. Home's renderer (work-rows.tsx) keeps its one
   sanctioned form, "Got it" on an alert group, and is not in this list. */
import { describe, expect, it } from 'vitest'

import { code } from '../helpers/perimeter'

const FILES = ['components/app/work-item.tsx', 'components/app/work-list.tsx', 'components/staff/staff-rows.tsx', 'components/staff/halt-link.tsx', 'components/staff/staff-bell.tsx', 'components/staff/staff-header.tsx']

describe('no decision from a list (A5 W5-3)', () => {
  it.each(FILES)('%s renders no form and no submit, and imports no server action', (file) => {
    const src = code(file)
    expect(src).not.toMatch(/<form\b|<Form\b|type=["']submit["']|formAction|useActionState/)
    expect(src).not.toMatch(/from ['"]@\/lib\/actions\/(?!compliance\/halt-scopes['"])/)
    expect(src).not.toMatch(/['"]use server['"]/)
  })

  it('a staff row action is a Link inside the stock Button, never a button of its own', () => {
    const src = code('components/staff/staff-rows.tsx')
    expect(src).toMatch(/<Button asChild[^>]*>\s*<Link /)
    expect(src).not.toMatch(/<button\b|onClick=/)
  })
})

/* WAVE 6 (W6-R, 26 Sep 2026; w6-staff-merges.md §9.1). The merged pages hold the same line:
   Index › Inputs takes no Accept or Reject from a row (the pack's decision is in its intake sheet,
   next to its evidence); a signed carve-out on Admin › Rules and a person on Providers › People who
   can consent are put into effect or confirmed through <ConfirmSubmit>, which states the
   consequence before the real submit — never a button that acts from the row. */
describe('no decision from a list (W6)', () => {
  it('Index › Inputs imports no intake decision; its one row act (Hold…) asks first', () => {
    const page = code('app/[locale]/(index)/index/inputs/page.tsx')
    expect(page).not.toMatch(/from ['"]@\/lib\/actions\//)
    expect(page).not.toMatch(/<form\b|type=["']submit["']/)
    const hold = code('components/index/reference-hold.tsx')
    expect(hold).toMatch(/<ConfirmSubmit\b/)
  })

  it('Admin › Rules puts a carve-out into effect only through the confirming form', () => {
    const page = code('app/[locale]/(staff)/admin/rules/page.tsx')
    expect(page).not.toMatch(/applyCarveOutAction/)
    expect(page).toMatch(/<ApplyCarveOutForm\b/)
    const forms = code('components/desk/admin-forms.tsx')
    expect(forms).toMatch(/<ConfirmSubmit tone="default" labels=\{\{ title: labels\.confirmTitle, consequence: labels\.confirmConsequence, trigger: labels\.apply/)
  })

  it('Providers › People who can consent confirms a person only through <ConfirmSubmit> (V16)', () => {
    const row = code('components/desk/authority-row.tsx')
    expect(row).toMatch(/<ConfirmSubmit\b/)
    expect(row.indexOf('confirmAuthorityAction')).toBeGreaterThan(-1)
    expect(row).not.toMatch(/onClick=\{[^}]*confirmAuthorityAction/)
  })
})
