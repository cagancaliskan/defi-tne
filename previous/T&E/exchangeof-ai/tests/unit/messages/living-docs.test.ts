/* THE OLD NAME IS GONE FROM WHAT PEOPLE READ NOW (Wave 7, W7-L1, 26 Sep 2026; w7-hold-line.md §7.2;
   founder Q-F1, 25 Sep 2026: the staff page is "Weekly review", the customer's mail and sheet
   "Weekly summary" — BUILD-SPEC-W3-7 V34).

   plain-words.test.ts keeps the weekday out of every message catalogue. This keeps the old page
   names out of the documents a person reads today:
     · docs/ui-rules.md, docs/runbooks/**, docs/adr/**;
     · the walkthrough: scripts/walkthrough.ts, whose text `pnpm walkthrough --write-doc` writes to
       docs/walkthrough.md — always — and that generated copy too, when this machine has one. Since
       FREE-STACK P6 (19 Oct 2026) the copy is git-ignored (it carries the password), so a fresh
       clone has none, and the generator is what the founder reads either way;
     · CLAUDE.md;
     · messages/{en,tr}/mail.json.

   Records are exempt — docs/build/reports/**, docs/design/panel/** and the dated design records
   under docs/design/2026-* are the history, and the founder's line is about what people read.
   "demo switch" is NOT banned in docs: ADR-0003 and CLAUDE.md state its removal. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()

/** The old names, EN and TR. */
export const OLD_NAMES: readonly RegExp[] = [/friday\s+(sheet|five)/i, /cuma\s+(tablosu|sayfası|sayfasi)/i]

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(relative(ROOT, p))
  }
  return out
}

/** The walkthrough's generator, always; its generated, git-ignored copy only where it exists (see the header). */
const WALKTHROUGH = ['scripts/walkthrough.ts', ...['docs/walkthrough.md'].filter((f) => existsSync(join(ROOT, f)))]

const LIVING = [
  'docs/ui-rules.md',
  'CLAUDE.md',
  'messages/en/mail.json',
  'messages/tr/mail.json',
  ...walk(join(ROOT, 'docs', 'runbooks')),
  ...walk(join(ROOT, 'docs', 'adr')),
]
  .filter((f) => /\.(md|json)$/.test(f))
  .concat(WALKTHROUGH)

/** Every line of `text` that carries an old name, as `file:line`. */
export function oldNameLines(file: string, text: string): string[] {
  return text.split('\n').flatMap((l, i) => (OLD_NAMES.some((re) => re.test(l)) ? [`${file}:${i + 1} ${l.trim().slice(0, 100)}`] : []))
}

describe('the old weekly page names are gone from the living docs and the mail (Q-F1)', () => {
  it('reads the living documents (the list is not empty)', () => {
    expect(LIVING).toEqual(expect.arrayContaining(['docs/ui-rules.md', 'CLAUDE.md', 'messages/en/mail.json', 'scripts/walkthrough.ts']))
    expect(LIVING.some((f) => f.startsWith('docs/adr/'))).toBe(true)
  })

  it('no "Friday sheet", "Friday five" or "Cuma tablosu" in them', () => {
    expect(LIVING.flatMap((f) => oldNameLines(f, readFileSync(join(ROOT, f), 'utf8')))).toEqual([])
  })

  it('the scan bites (negative control), and a record is not read', () => {
    expect(oldNameLines('x.md', 'Open the Friday sheet every week.')).toHaveLength(1)
    expect(oldNameLines('x.md', 'Cuma tablosu')).toHaveLength(1)
    expect(oldNameLines('x.md', 'The Weekly review, every Friday.')).toHaveLength(0)
    expect(LIVING.some((f) => f.startsWith('docs/build/') || f.startsWith('docs/design/'))).toBe(false)
  })
})
