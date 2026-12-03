/* The desk's Wave 6 sheets keep the staff sheet rules (W6-L1, 26 Sep 2026; BUILD-SPEC-W3-7 V8, V10,
   V16, V17; w6-staff-merges.md §6).

     V17  every form in a W6 desk sheet takes `sheetFormLabels()`, whose step-up wording is the staff
          one ("Confirm it's you first", `common.staff.fourEyes.stepUpFirst`) — so a
          `step_up_required` refusal links to /account/confirm and back to the sheet;
     V10  the stepper is the words Previous and Next (`common.staff.stepper.*`), never ‹ ›;
     V16  the second-person confirm shows where the letters go, the domain flag and the evidence
          download, and posts the page's fingerprint;
     V8   no identity dot or icon beside a provider's name in the Providers views. */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
/** The file without its comments, so a rule named in prose cannot trip or satisfy a scan. */
const code = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const SHEETS = join('app', '[locale]', '(staff)', 'desk', '_sheets')
const W6 = ['deal', 'lead', 'provider', 'new-person', 'add-rate', 'numbers', 'renewal']

describe('the W6 desk sheets', () => {
  it('exist, and each takes the staff form labels and the shared frame', () => {
    const files = readdirSync(join(ROOT, SHEETS))
    for (const name of W6) {
      expect(files, name).toContain(`${name}.tsx`)
      const src = read(join(SHEETS, `${name}.tsx`))
      expect(src, `${name}: the shared frame`).toMatch(/<DeskSheetFrame\b/)
      expect(src, `${name}: the staff step-up wording (V17)`).toMatch(/\bsheetFormLabels\(\)/)
    }
  })

  it('sheetFormLabels sets the step-up link to the staff words (V17)', () => {
    expect(read('components/desk/sheet-frame.tsx')).toMatch(/stepUp: c\('staff\.fourEyes\.stepUpFirst'\)/)
  })

  it('steps with the words Previous and Next (V10)', () => {
    const frame = read('components/desk/sheet-frame.tsx')
    expect(frame).toMatch(/previous: c\('staff\.stepper\.previous'\)/)
    expect(frame).toMatch(/next: c\('staff\.stepper\.next'\)/)
    for (const name of W6) expect(code(join(SHEETS, `${name}.tsx`)), name).not.toMatch(/[‹›]/)
  })
})

describe('the second-person confirm (V16)', () => {
  const src = read('components/desk/authority-row.tsx')
  it('is a controlled ConfirmSubmit that posts the fingerprint', () => {
    expect(src).toMatch(/<ConfirmSubmit[\s\S]*?open=\{asking\}/)
    expect(src).toMatch(/hidden=\{\{ authorityId, fingerprint \}\}/)
  })
  it('shows the letter address, the domain flag and the evidence download', () => {
    expect(src).toMatch(/data-letter-to/)
    expect(src).toMatch(/data-domain-unknown/)
    expect(src).toMatch(/<a href=\{evidenceHref\} download/)
  })
  it('is offered only to a confirmer who did not add the person', () => {
    const view = read(join('app', '[locale]', '(staff)', 'desk', '_views', 'providers.tsx'))
    expect(view).toMatch(/if \(!mayConfirm \|\| a\.createdBy === session\.userId\) return null/)
  })
})

describe('no dot and no icon beside a provider (V8)', () => {
  it('draws the provider as a word', () => {
    const view = code(join('app', '[locale]', '(staff)', 'desk', '_views', 'providers.tsx'))
    expect(view).not.toMatch(/●|IdentityDot|<Identity\b|lucide-react/)
  })
})
