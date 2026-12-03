/* Round 4 · Part 1, Wave 2, lane G (11 Oct 2026): the staff and provider sheets take the polish
   system's sheet anatomy (PART1-PLAN §1.9) and the budget rows' fixes stay fixed.

     · a record's chip is the sheet's `status` line, never part of its title;
     · the provider's request sheet draws its acts in the sheet's FOOTER (S31/S31a), through the
       forms' own <FooterAct>;
     · the company check's one filled act is Approve; Defer and Reject sit in a fold (S27b);
     · the Briefing page is named by the menu's word (P40);
     · Admin's search is sent with Enter and its door is outline (P31/P31p, P32);
     · Desk › Reports' week-by-week table is a fold (P26) and Desk › Transfers' views one select (P22).
   Source scans, comments stripped, as the neighbouring conventions tests read them. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const S = (area: string, ...rest: string[]) => join('app', '[locale]', area, ...rest)

const SHEETS = [
  S('(staff)', 'desk', '_sheets', 'enquiry.tsx'),
  S('(staff)', 'desk', '_sheets', 'lead.tsx'),
  S('(staff)', 'desk', '_sheets', 'deal.tsx'),
  S('(staff)', 'desk', '_sheets', 'provider.tsx'),
  S('(staff)', 'desk', '_sheets', 'transfer.tsx'),
  S('(staff)', 'compliance', '_sheets', 'cases.tsx'),
  S('(staff)', 'compliance', '_sheets', 'halt.tsx'),
  S('(staff)', 'compliance', '_sheets', 'member.tsx'),
  S('(staff)', 'admin', '_sheets', 'org.tsx'),
  S('(staff)', 'admin', '_sheets', 'person.tsx'),
  S('(provider)', 'provider', '_sheets', 'request.tsx'),
]

describe('a record sheet\'s chip is its status line, not part of its title', () => {
  it('the shared frames take `status` and hand it to <RouteSheet>', () => {
    expect(code('components/desk/sheet-frame.tsx')).toMatch(/status=\{status\}/)
    expect(code(S('(staff)', 'compliance', '_sheets', 'item.tsx'))).toMatch(/status=\{status\}/)
  })

  it.each(SHEETS)('%s keeps no StateChip in a title', (file) => {
    const src = code(file)
    expect(src, 'a <SheetTitle chip=…>').not.toMatch(/<SheetTitle\b[^>]*\bchip=/)
    // `title={<span …><StateChip …/></span>}` — the old shape of every desk and admin title.
    expect(src, 'a chip inside a title={…} expression').not.toMatch(/\btitle=\{\s*(?:row|deal|lead|e|detail\?)?[^}]*<StateChip/)
    expect(src, 'the status slot is used').toMatch(/\bstatus=\{|\bstatus\b[\s\S]*StateChip|<\w*Status\b/)
  })
})

describe('the provider request sheet docks its acts (S31, S31a)', () => {
  const sheet = code(S('(provider)', 'provider', '_sheets', 'request.tsx'))
  it('has a footer strip', () => {
    expect(sheet).toMatch(/\bfooterSlot\b/)
  })
  it('each form draws its button through <SheetFooter> and names its form', () => {
    for (const f of ['components/provider/consent-forms.tsx', 'components/provider/execution-forms.tsx']) {
      const src = code(f)
      expect(src, f).toMatch(/<SheetFooter>/)
      expect(src, f).toMatch(/<FooterAct\b/)
    }
    expect(code('components/provider/provider-form.tsx')).toMatch(/type="submit" form=\{formId\}/)
  })
  it('while a refusal is written, Consent steps out of the footer', () => {
    expect(sheet).toMatch(/<ConsentAnswerGroup>[\s\S]*<RefuseConsentForm[\s\S]*<SignConsentForm[\s\S]*<\/ConsentAnswerGroup>/)
    expect(code('components/provider/consent-forms.tsx')).toMatch(/if \(group\?\.refusing\) return null/)
  })
})

describe('the company check has one filled act (S27b)', () => {
  const cases = code(S('(staff)', 'compliance', '_sheets', 'cases.tsx'))
  it('Defer and Reject sit in a fold, after Approve', () => {
    const approve = cases.indexOf('<ApproveKybForm')
    const fold = cases.indexOf('name="other-decisions"')
    expect(approve).toBeGreaterThan(-1)
    expect(fold).toBeGreaterThan(approve)
    expect(cases.indexOf('<DeferKybForm')).toBeGreaterThan(fold)
    expect(cases.indexOf('<RejectKybForm')).toBeGreaterThan(fold)
  })
  it('Defer is outline', () => {
    expect(code('components/compliance/kyb-decision.tsx')).toMatch(/label=\{labels\.defer\}[^>]*variant="outline"/)
  })
})

describe('the staff pages\' budget rows', () => {
  it('P40: the Briefing page is named by the menu\'s word', () => {
    expect(code(S('(provider)', 'provider', 'briefing', 'page.tsx'))).toMatch(/title=\{t\('nav\.briefing'\)\}/)
  })
  it('P31/P31p: the search is sent with Enter and the door is outline', () => {
    expect(code('components/admin/admin-search.tsx')).toMatch(/<button type="submit"[^>]*className="sr-only"/)
    expect(code(S('(staff)', 'admin', 'orgs', 'page.tsx'))).toMatch(/<Button asChild variant="outline">\s*<Link href=\{withQuery\(hereHref, \{ sheet: 'new-org' \}\)\}/)
  })
  it('P32: the door is outline and the three views are one select', () => {
    const page = code(S('(staff)', 'admin', 'rules', 'page.tsx'))
    expect(page).toMatch(/<Button asChild variant="outline">\s*<Link href=\{withQuery\(here, \{ sheet: 'new-rule' \}\)\}/)
    expect(page).toMatch(/as="select"/)
    expect(code('components/admin/views.tsx')).toMatch(/<ViewSelect\b/)
  })
  it('P26: the week-by-week table is a fold', () => {
    expect(code(S('(staff)', 'desk', '_views', 'reports.tsx'))).toMatch(/<Fold name="weekly-four"/)
  })
  it('P22: Desk › Transfers\' two views are one select, not two tabs', () => {
    const page = code(S('(staff)', 'desk', 'transfers', 'page.tsx'))
    expect(page).toMatch(/<ViewSelect\b/)
    expect(page).not.toMatch(/PageTabs/)
  })
})
