#!/usr/bin/env tsx
/* The token gate — REDUCED 19 Sep 2026 on the founder's direction.

   It has been narrowed twice. It began as the doc-18 austerity (2px radius, no shadow, no
   blur, no gradient, no animation); on 18 Sep that went and it kept one rule, "no colour
   literal outside app/tokens.css". app/tokens.css is now deleted and the palette is
   shadcn's stock neutral, so the rule that survives is smaller again and reads:

     · NO HEX LITERAL IN app/**.

   Why only there, and why only hex. `app/**` is ours: the pages, the layouts and the one
   stylesheet. `components/ui/**` is NOT ours — it is what `shadcn add` and `21st add`
   write, and CLAUDE.md rule 6 now says those components keep their own classes and are
   never restyled. A gate that failed the build because a catalog component shipped a
   `#fff` would force exactly the restyling the rule forbids, which is how the product
   ended up with a house palette painted over everything it installed.

   `oklch()` is not banned: the theme in app/globals.css is written in it, and so is any
   component that follows shadcn's own conventions.

   An inline `lint-tokens-allow: reason` on the line above still exempts one line.

   WIDENED 22 Sep 2026 (ADR-0008, plan §3.5). Two changes, both to house code only:

     · THE ROOTS are `app/**` plus `components/{app,charts,figure}` — the wrappers and the
       figure family are ours as much as the pages are. `components/ui/**` is still never
       read, for the reason above.

     · A SECOND RULE: no Tailwind palette HUE class (`text-green-600`, `bg-red-500/20`,
       `dark:border-amber-400`, …) in those roots. Colour carries exactly two meanings in
       this product — direction (`--up`/`--down`/`--flat`, ADR-0008) and transacted
       (`--signal`, ADR-07) — and a state is a `Badge` variant. A palette hue is a third
       meaning nobody chose, and it does not follow a theme retune. Greys (`zinc`, `neutral`,
       …) are not hues and are not banned here.

   THE HEX REGEX, re-read against the wider roots. It used to skip any `#` straight after a
   quote, so that an anchor like `'#market'` was not read as a colour — which also let a real
   `fill="#fff"` or `strokeColor="#7E7E8F75"` through, in the exact wrapper code this pass
   brings into scope. Now:
       · a quoted hex IS a colour — unless it is three or four LETTERS that are not one
         repeated letter (`'#add'`, `'#fee'`, `'#face'`: anchor-shaped words; `'#fff'` and
         `'#eee'` are still caught, and so is anything with a digit or six/eight places);
       · a `#` after `}` is a fragment on an interpolated path (`${methodHref}#fee`), and
         `url(#…)` is an SVG id reference — neither is a colour.
   A word-shaped three-letter colour in quotes (`'#bad'`) is the one thing this cannot tell
   from an anchor, and the named miss is cheaper than an allow-list of anchor names. */
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { blankComments, lineOf, walk } from './lib/blank-comments'

const root = process.cwd()
const ROOTS = ['app', 'components/app', 'components/charts', 'components/figure']
const SKIP_DIRS = new Set(['node_modules', '.next'])
const EXTS = new Set(['.ts', '.tsx', '.css'])

type Finding = { file: string; line: number; col: number; rule: string; text: string }
const findings: Finding[] = []

const HEX = /(?<![\w#&%/}])(?<!url\()#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g

/** `'#add'` / `"#fee"` / `` `#face` ``: a quoted three- or four-letter word, not one letter
 *  repeated. Read as an anchor, not a colour (header). */
function anchorShaped(src: string, index: number, digits: string): boolean {
  return /['"`]/.test(src[index - 1] ?? '') && digits.length <= 4 && /^[a-fA-F]+$/.test(digits) && !/^(.)\1+$/i.test(digits)
}

const HUE = /(?<![\w-])(?:text|bg|border(?:-[trblxyse])?|stroke|fill|ring|decoration)-(?:green|emerald|lime|teal|red|rose|orange|yellow|amber)-\d{2,3}\b/g

function allowed(raw: string, line: number): boolean {
  const l = raw.split('\n')
  return /lint-tokens-allow/.test(l[line - 2] ?? '') || /lint-tokens-allow/.test(l[line - 1] ?? '')
}

const files = ROOTS.flatMap((r) => walk(join(root, r), { skipDirs: SKIP_DIRS, exts: EXTS }))
for (const f of files) {
  const rel = relative(root, f)
  const raw = readFileSync(f, 'utf8')
  const src = blankComments(rel, raw)
  HEX.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = HEX.exec(src))) {
    if (anchorShaped(src, m.index, m[1])) continue
    const { line, col } = lineOf(src, m.index)
    if (allowed(raw, line)) continue
    findings.push({ file: rel, line, col, rule: `hex literal ${m[0]}`, text: (src.split('\n')[line - 1] ?? '').trim().slice(0, 100) })
  }
  HUE.lastIndex = 0
  while ((m = HUE.exec(src))) {
    const { line, col } = lineOf(src, m.index)
    if (allowed(raw, line)) continue
    findings.push({
      file: rel,
      line,
      col,
      rule: `palette hue class ${m[0]} — direction is text-up/text-down/text-flat (ADR-0008), transacted is text-signal (ADR-07), a state is a Badge variant`,
      text: (src.split('\n')[line - 1] ?? '').trim().slice(0, 100),
    })
  }
}

if (findings.length) {
  console.error(`\n  lint:tokens — ${findings.length} violation${findings.length > 1 ? 's' : ''}\n`)
  for (const f of findings) {
    console.error(`  ${f.file}:${f.line}:${f.col}  ${f.rule}`)
    console.error(`    … ${f.text}\n`)
  }
  console.error(
    `  Colour in ${ROOTS.join(', ')} comes from the shadcn theme variables in app/globals.css, plus --signal (ADR-07) and --up/--down/--flat (ADR-0008). Components installed from 21st.dev keep their own classes and are never restyled (CLAUDE.md rule 6).\n`,
  )
  process.exit(1)
}
console.log(`  lint:tokens: clean — ${files.length} files in ${ROOTS.join(', ')}`)
