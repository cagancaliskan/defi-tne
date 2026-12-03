/* No coloured edges — the founder's rule, 23 Sep 2026.

   Shown the Market workspace with each instrument card carrying its provider's identity hue as
   a 2px band along its top edge, he wrote: "these colorful things around those things are
   AI-slope, dont use them anymore never". Colour lives in the CONTENT — a dot beside a name, a
   chart's marks, a delta's ink, a state chip, a filled button — never around a container: no
   coloured border, rule, ring, outline, edge shadow or glow on a card, panel, strip, row, note,
   alert, chip or header.

   What this file can prove statically: the chromatic tokens — the six provider identities
   (`--identity-*`), the truth inks that carry hue (`--signal`, `--up`, `--down`), the state
   red (`--destructive`), the state-group fills and inks (`--state-progress|action|done|refused`
   and their `-foreground`, ADR-0010 §7) and the stock `--sidebar-primary` (neutral in light,
   chroma 0.243 in dark) — and any LITERAL colour with hue never appear in an edge-drawing
   utility or style anywhere in app/**, components/** (but components/ui/**) or lib/**, except
   on the CONTROLS named in CONTROL_EDGES (an action's own outline, an invalid field's ring —
   the colour is the control's affordance, not a frame round content). Fills and inks are
   allowed (a dot's background, a delta's text colour, an SVG mark's fill or stroke, an alert's
   tint). components/ui/** is the catalog's and is not read (rule 6); an installed component
   that did this would be caught by review, not here — which is why the one catalog variant
   that draws one (badge-delta's `solidOutline`) is banned from house callers below.

   WIDENED 23 Sep 2026, after a verifier found ten live red edges the scan could not see: it
   read seven folders of components/ and not lib/, and it matched a LITERAL `var(--x)` only, so
   `style={{ borderColor: tone }}` with `tone = 'var(--destructive)'` two lines up passed. Now
   the scan is every .ts/.tsx/.css under app/, components/ (but ui/) and lib/, and a per-file
   pass follows a NAME: an edge whose value names an identifier fails when that identifier is
   bound, in the same file, to an expression naming a chromatic colour — directly, through
   another such identifier, through a function that returns one, or as a chromatic key of the
   PDF's print palette (`c.critical`, read from lib/documents/render.ts).

   WIDENED AGAIN the same day (re-verification #8), each gap proved by running the guard's own
   code on a test string:
     · classes — the logical sides (`border-s-*`, `border-e-*`), Tailwind v4's `(--x)`
       shorthand (`border-l-(--destructive)`, `ring-(--signal)`), `inset-shadow-*` and
       `drop-shadow-*`, a Tailwind palette hue (`border-red-500`), and a literal colour in an
       arbitrary value (`border-[oklch(…)]`, `border-[#e11d48]`) — lint:tokens reads only
       app/** and three component folders;
     · `*-current` (and a bare `ring-N`, whose colour IS currentColor) on an element whose
       own text is a chromatic ink;
     · styles — `borderImage`, `filter: drop-shadow(…)`, `columnRule`, a literal colour
       (`oklch()`, hex, `rgb()`, `hsl()`, a named CSS colour) in any edge value, and an SVG
       `<rect>` stroked in a chromatic colour (a rect with a stroke is a frame; a stroked
       path, line or circle is a mark, and marks are content);
     · indirection — a colour handed through a custom property (`'--edge': 'var(--destructive)'`
       then `border-(--edge)`), a token WORD built into a name (`var(--${tone})` with
       `tone = 'destructive'`), a reassigned `let`, and a name imported from another scanned
       file (followed through barrels);
     · the comment stripper — it was a regex that blanked the rest of any line after a `//`
       inside a string, so `title="a // b" className="border-destructive"` passed. It is a
       walk now: strings, templates and regex literals are skipped, comments blanked;
     · the allowances — each was a fragment matched against any line of its file, and two
       shared `'hover:bg-destructive'`, so a red container anywhere in either file would have
       been excused. Each is now a fragment that occurs ONCE in its file, it excuses only the
       findings inside that one span, and a case proves each excuses exactly one line.
   Negative controls below prove every shape fires, and stays quiet on a fill or an ink.

   What it still cannot see: a colour passed in as a PROP from another file (the edge reads
   `tone`, the caller two files away passes the red), a namespace import, a currentColor edge
   whose red ink is set on another line or inherited from a parent, a frame drawn as a stroked
   path, and state paint spread onto a container (a fill, held by the state-chip rule below and
   by review).

   The state-group tokens have a second, tighter rule: they are painted by <StateChip> alone
   (components/figure/state-chip.tsx, through its STATE_PAINT map — the chip's own fill and
   ink), so no other scanned file names a `--state-` variable at all. A caller that needs the
   paint (the Your-move chip) imports STATE_PAINT rather than naming a variable.

   It pairs with docs/ui-rules.md §9 and ADR-0010 ("colour follows the entity — inside the
   content"). */
import { posix } from 'node:path'
import { describe, expect, it } from 'vitest'

import { lex } from '../helpers/lex'
import { read, repoFiles } from '../helpers/perimeter'

/* ── the vocabulary ────────────────────────────────────────────────────────────────────────── */

/** The tokens that carry hue, as regex fragments. A case below reads every block of
 *  app/globals.css and fails when a token with chroma > 0 is not named here. */
/* `landing-stage-2` (16 Oct 2026, the landing rebuild part 1c): the brand's light tint, the lit pixels
   of the hero's index matrix — a data mark, never an edge; named here so an edge drawn in it fails. */
const HUED = [String.raw`identity-[a-z_]+`, 'signal', 'up', 'down', 'destructive', 'sidebar-primary', String.raw`state-(?:progress|action|done|refused)(?:-foreground)?`, 'landing-stage-2']
const HUED_ALT = HUED.join('|')
const HUED_WHOLE = new RegExp(`^(?:${HUED_ALT})$`)
const GLOBALS = 'app/globals.css'

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const NAME = String.raw`[A-Za-z_$][\w$]*`

/** CSS named colours that carry hue — every named colour but the greys. */
const NAMED_HUES =
  'aliceblue|antiquewhite|aqua|aquamarine|azure|beige|bisque|blanchedalmond|blue|blueviolet|brown|burlywood|cadetblue|chartreuse|chocolate|coral|cornflowerblue|cornsilk|crimson|cyan|darkblue|darkcyan|darkgoldenrod|darkgreen|darkkhaki|darkmagenta|darkolivegreen|darkorange|darkorchid|darkred|darksalmon|darkseagreen|darkslateblue|darkslategray|darkslategrey|darkturquoise|darkviolet|deeppink|deepskyblue|dodgerblue|firebrick|floralwhite|forestgreen|fuchsia|ghostwhite|gold|goldenrod|green|greenyellow|honeydew|hotpink|indianred|indigo|ivory|khaki|lavender|lavenderblush|lawngreen|lemonchiffon|lightblue|lightcoral|lightcyan|lightgoldenrodyellow|lightgreen|lightpink|lightsalmon|lightseagreen|lightskyblue|lightslategray|lightslategrey|lightsteelblue|lightyellow|lime|limegreen|linen|magenta|maroon|mediumaquamarine|mediumblue|mediumorchid|mediumpurple|mediumseagreen|mediumslateblue|mediumspringgreen|mediumturquoise|mediumvioletred|midnightblue|mintcream|mistyrose|moccasin|navajowhite|navy|oldlace|olive|olivedrab|orange|orangered|orchid|palegoldenrod|palegreen|paleturquoise|palevioletred|papayawhip|peachpuff|peru|pink|plum|powderblue|purple|rebeccapurple|red|rosybrown|royalblue|saddlebrown|salmon|sandybrown|seagreen|seashell|sienna|skyblue|slateblue|slategray|slategrey|snow|springgreen|steelblue|tan|teal|thistle|tomato|turquoise|violet|wheat|yellow|yellowgreen'
const NAMED_RE = new RegExp(String.raw`(?<![\w-])(?:${NAMED_HUES})(?![\w(-])`, 'i')
/** Tailwind's palette hues (the greys — slate, gray, zinc, neutral, stone — are left out). */
const PALETTE = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'

/** A literal colour with hue in this text, or null: hex, rgb(), hsl(), hwb(), (ok)lch(),
 *  (ok)lab(), color(), a named CSS colour. Tailwind's arbitrary values write `_` for a space. A
 *  grey (equal channels, zero chroma or saturation) is not a hue and passes. */
function literalHue(text: string): string | null {
  const num = (v: string) => (v.endsWith('%') ? Number(v.slice(0, -1)) * 2.55 : Number(v))
  for (const m of text.matchAll(new RegExp(String.raw`(?<![\w&#-])#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])`, 'gi'))) {
    const h = m[1]!.toLowerCase()
    const ch = h.length <= 4 ? [h[0]!, h[1]!, h[2]!] : [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)]
    if (new Set(ch).size > 1) return m[0]
  }
  const SEP = String.raw`[\s,_/]+`
  for (const m of text.matchAll(new RegExp(String.raw`\brgba?\(\s*([\d.]+%?)${SEP}([\d.]+%?)${SEP}([\d.]+%?)`, 'gi'))) {
    const [r, g, b] = [num(m[1]!), num(m[2]!), num(m[3]!)]
    if (Math.max(r, g, b) - Math.min(r, g, b) > 0.5) return m[0]
  }
  for (const m of text.matchAll(new RegExp(String.raw`\bhsla?\(\s*-?[\d.]+(?:deg|rad|grad|turn)?${SEP}([\d.]+)%?`, 'gi'))) if (Number(m[1]) > 0) return m[0]
  for (const m of text.matchAll(new RegExp(String.raw`\bhwb\(\s*-?[\d.]+\w*${SEP}([\d.]+)%?${SEP}([\d.]+)%?`, 'gi'))) if (Number(m[1]) + Number(m[2]) < 100) return m[0]
  for (const m of text.matchAll(new RegExp(String.raw`\b(?:ok)?lch\(\s*[\d.]+%?${SEP}([\d.]+)%?`, 'gi'))) if (Number(m[1]) > 0) return m[0]
  for (const m of text.matchAll(new RegExp(String.raw`\b(?:ok)?lab\(\s*[\d.]+%?${SEP}(-?[\d.]+)%?${SEP}(-?[\d.]+)`, 'gi'))) if (Number(m[1]) !== 0 || Number(m[2]) !== 0) return m[0]
  for (const m of text.matchAll(new RegExp(String.raw`\bcolor\(\s*[\w-]+${SEP}([\d.]+%?)${SEP}([\d.]+%?)${SEP}([\d.]+%?)`, 'gi'))) {
    const [r, g, b] = [num(m[1]!), num(m[2]!), num(m[3]!)]
    if (Math.max(r, g, b) - Math.min(r, g, b) > 0.001) return m[0]
  }
  return NAMED_RE.exec(text)?.[0] ?? null
}

/* ── expressions ───────────────────────────────────────────────────────────────────────────── */

/** The expression that starts at `from`, as source text: it ends at a `,` or `;` or an unbalanced
 *  closer at depth 0, or at a line break that neither follows nor precedes an operator (so a
 *  ternary written over four lines is one expression). Strings and template literals are
 *  walked, not read as code; a template's `${…}` is code again. */
function expressionAt(src: string, from: number): string {
  const holes: number[] = []
  let depth = 0
  let quote: string | null = null
  let i = from
  for (; i < src.length && i - from < 4000; i++) {
    const ch = src[i]!
    if (quote) {
      if (ch === '\\') i++
      else if (quote === '`' && ch === '$' && src[i + 1] === '{') {
        holes.push(depth)
        depth++
        i++
        quote = null
      } else if (ch === quote) quote = null
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch
    else if (ch === '(' || ch === '[' || ch === '{') depth++
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth--
      if (holes.length && depth === holes[holes.length - 1]) {
        holes.pop()
        quote = '`'
      } else if (depth < 0) break
    } else if (depth === 0 && (ch === ',' || ch === ';')) break
    else if (depth === 0 && ch === '\n') {
      const before = src.slice(from, i).trimEnd()
      const after = src.slice(i + 1).trimStart()
      if (before.length > 0 && !/[?:|&+=(>]$/.test(before) && !/^[?:|&+.]/.test(after)) break
    }
  }
  return src.slice(from, i)
}

/** An expression split into its code (string and template text blanked, a template's `${…}`
 *  kept) and the text of each string or template piece. */
function splitJs(expr: string): { code: string; strings: string[] } {
  let code = ''
  const strings: string[] = []
  let piece = ''
  const holes: number[] = []
  let depth = 0
  let quote: string | null = null
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i]!
    if (quote) {
      if (ch === '\\') {
        piece += expr[i + 1] ?? ''
        code += '  '
        i++
      } else if (quote === '`' && ch === '$' && expr[i + 1] === '{') {
        strings.push(piece)
        piece = ''
        holes.push(depth)
        depth++
        i++
        quote = null
        code += ' {'
      } else {
        if (ch === quote) {
          quote = null
          strings.push(piece)
          piece = ''
        } else piece += ch
        code += ch === '\n' ? '\n' : ' '
      }
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch
      code += ' '
      continue
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth--
      if (holes.length && depth === holes[holes.length - 1]) {
        holes.pop()
        quote = '`'
      }
    }
    code += ch
  }
  if (quote) strings.push(piece)
  return { code, strings }
}

/** The text of `src` from an opening `{` at `open` to its matching `}`, exclusive. */
function balanced(src: string, open: number): string {
  let depth = 0
  for (let i = open; i < src.length && i - open < 2000; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}' && --depth === 0) return src.slice(open + 1, i)
  }
  return src.slice(open + 1, open + 200)
}

/** A CSS value (in a .css file, a <style> block or a template): up to `;`, a `}` or a quote at
 *  depth 0; a template's `${…}` inside it is kept whole. */
function cssValueAt(src: string, from: number): string {
  let i = from
  let paren = 0
  for (; i < src.length && i - from < 2000; i++) {
    const ch = src[i]!
    if (ch === '$' && src[i + 1] === '{') {
      i += balanced(src, i + 1).length + 2
      continue
    }
    if (ch === '(') paren++
    else if (ch === ')') paren--
    else if (paren <= 0 && (ch === ';' || ch === '}' || ch === '"' || ch === "'" || ch === '`')) break
  }
  return src.slice(from, i)
}

/** A CSS value's text (holes blanked) and its `${…}` holes. */
function cssParts(value: string): { text: string; holes: string[] } {
  const holes: string[] = []
  let text = ''
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '$' && value[i + 1] === '{') {
      const hole = balanced(value, i + 1)
      holes.push(hole)
      text += ' '.repeat(hole.length + 3)
      i += hole.length + 2
    } else text += value[i]
  }
  return { text, holes }
}

/* ── the stylesheet's own derived names ────────────────────────────────────────────────────── */

/** Custom properties in app/globals.css whose value names a hued token (`--color-destructive:
 *  var(--destructive)`, the Tailwind theme's) — hued too, so `border-(--color-destructive)` and
 *  a `--color-x` utility built on one are caught. Derived, so a new alias needs no edit here. */
const ALIASES: string[] = (() => {
  const css = lex(read(GLOBALS), true).text
  const decls = [...css.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((m) => ({ name: m[1]!, value: m[2]! }))
  const out = new Set<string>()
  for (let grew = true; grew; ) {
    grew = false
    const alt = [HUED_ALT, ...[...out].map(esc)].join('|')
    const re = new RegExp(String.raw`var\(\s*--(?:${alt})\s*[,)]`)
    for (const d of decls) {
      if (out.has(d.name) || HUED_WHOLE.test(d.name) || !re.test(d.value)) continue
      out.add(d.name)
      grew = true
    }
  }
  return [...out].sort()
})()
/** The utility names the aliases make (`--color-x` → `border-x`), beyond the hued names. */
const CLASS_ALT = [HUED_ALT, ...ALIASES.filter((a) => a.startsWith('color-')).map((a) => esc(a.slice(6)))].join('|')

/** The PrintPalette keys (lib/documents/render.ts PRINT_KEYS) whose token is chromatic — the
 *  PDF's `c.critical` is `--destructive` converted to hex, so an edge in it is a red edge. Read
 *  from the source, so a chromatic key added there is covered here without an edit. */
const PRINT_CHROMATIC: string[] = (() => {
  const block = /const PRINT_KEYS[^{]*\{([\s\S]*?)\n\}/.exec(read('lib/documents/render.ts'))?.[1] ?? ''
  return [...block.matchAll(/(\w+):\s*'([\w-]+)'/g)].filter((m) => HUED_WHOLE.test(m[2]!)).map((m) => m[1]!)
})()

/* ── the analysis ──────────────────────────────────────────────────────────────────────────── */

/** The utilities that draw an edge: every side and logical side of a border, the dividers,
 *  ring, outline, the shadows (drop-shadow is a glow round the element) and the underline. */
const UTIL = String.raw`(?:border(?:-(?:[trblxyse]|b[se]|i[se]))?|divide(?:-[xy])?|ring(?:-offset)?|inset-ring|outline|shadow|inset-shadow|drop-shadow|decoration)`
const TOKEN_CLASS = new RegExp(String.raw`(?<![\w-])${UTIL}-(?:${CLASS_ALT})(?![\w-])`, 'g')
const HUE_CLASS = new RegExp(String.raw`(?<![\w-])${UTIL}-(?:${PALETTE})-\d{2,3}(?![\w-])`, 'g')
const ARB_CLASS = new RegExp(String.raw`(?<![\w-])${UTIL}-\[([^\]\n]*)\]`, 'g')
const PAREN_CLASS = new RegExp(String.raw`(?<![\w-])${UTIL}-\(([^)\n]*)\)`, 'g')
const BUILT_CLASS = new RegExp(String.raw`(?<![\w-])${UTIL}-(?:\$\{|['"\`]\s*\+)`, 'g')
/** An element's own chromatic text ink, for the `*-current` rule. */
const INK_CLASS = new RegExp(String.raw`(?<![\w-])text-(?:${CLASS_ALT})(?![\w-])`)
const CURRENT_CLASS = new RegExp(String.raw`(?<![\w-])(?:border(?:-(?:[trblxyse]|b[se]|i[se]))?|divide(?:-[xy])?|ring|inset-ring|outline)-(?:current|\[currentcolor\])(?![\w-])`, 'i')
/** A ring with a width and no colour of its own is drawn in currentColor (Tailwind v4). */
const BARE_RING = new RegExp(String.raw`(?<![\w-])(?:inset-)?ring(?:-\d+(?:\.\d+)?|-\[[\d.]+(?:px|rem|em)\])?(?![\w\-/[(])`)
const RING_COLOUR = new RegExp(String.raw`(?<![\w-])(?:inset-)?ring-(?!offset|inset\b|\d|\[[\d.]|\(length)`)

/** The inline-style properties that draw an edge, as React writes them, and as CSS does. */
const JS_EDGE = String.raw`border(?:Top|Right|Bottom|Left|Inline|Block)?(?:Start|End)?(?:Color)?|borderImage(?:Source)?|outline(?:Color)?|boxShadow|WebkitBoxShadow|textDecoration(?:Color)?|columnRule(?:Color)?|filter|WebkitFilter|backdropFilter|WebkitBackdropFilter`
const CSS_EDGE = String.raw`border(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?(?:-color)?|border-image(?:-source)?|outline(?:-color)?|(?:-webkit-)?box-shadow|text-decoration(?:-color)?|column-rule(?:-color)?|(?:-webkit-)?(?:backdrop-)?filter`
const EDGE_KEY = new RegExp(String.raw`(?<![\w$-])(?:${JS_EDGE}|${CSS_EDGE})['"]?\s*:(?!:)`, 'g')
const INK_KEY = new RegExp(String.raw`(?<![\w$-])color['"]?\s*:(?!:)`, 'g')
/** An edge property written as a QUOTED or COMPUTED object key — `'borderColor': …`,
 *  `"border-color": …`, `['boxShadow']: …`. EDGE_KEY reads a key that sits inside quotes as
 *  CSS text, so these went unread (round 3, reverify #6); this pass reads the value as the
 *  JavaScript expression it is. */
const QUOTED_EDGE_KEY = new RegExp(String.raw`(?:\[\s*)?(['"\`])(?:${JS_EDGE}|${CSS_EDGE})\1\s*\]?\s*:(?!:)`, 'g')
/** `const|let|var name (: type)? =`, a destructured default (`{ tone = …`), `function name(`,
 *  and a reassignment (`if (bad) edge = …`, spaced — a JSX attribute `a=` is not one). */
const ASSIGN = new RegExp(
  String.raw`\b(?:const|let|var)\s+(${NAME})\s*(?::[^=\n;]+)?=(?![=>])|[{,(]\s*(${NAME})\s*=(?![=>])|\bfunction\s+(${NAME})\s*(?=[(<])|(?:^|[;{})])[ \t]*(${NAME})[ \t]+=(?![=>])`,
  'gm',
)
const JS_CUSTOM = /(['"`])--([\w-]+)\1(?:\s+as\s+[\w<>[\]| ]+)?\s*\]?\s*:(?!:)/g
const CSS_CUSTOM = new RegExp(String.raw`(?<![\w-])--([\w-]+)\s*:(?!:)`, 'g')

type Finding = { line: number; index: number; end: number; what: string }
type Seed = { hot: Set<string>; word: Set<string> }
type Env = { VAR: RegExp; WORD: RegExp; hot: Set<string>; word: Set<string>; palettes: Set<string> }

function envFor(local: Set<string>, hot: Set<string>, word: Set<string>, palettes: Set<string>): Env {
  const tok = [HUED_ALT, ...ALIASES.map(esc), ...[...local].map(esc)].join('|')
  return {
    VAR: new RegExp(String.raw`var\(\s*--(?:(?:${tok})\s*[,)]|(?:color-)?(?:identity|state)-\$\{)`),
    WORD: new RegExp(String.raw`^(?:color-)?(?:${tok}|${CLASS_ALT})$`),
    hot,
    word,
    palettes,
  }
}

/** Does this code name an identifier bound to a colour, or a print palette's chromatic key? */
function namesHot(code: string, env: Env): boolean {
  for (const m of code.matchAll(new RegExp(String.raw`(?<![\w$.])(${NAME})(?:\s*\??\.\s*(${NAME}))?`, 'g'))) {
    if (env.hot.has(m[1]!)) return true
    if (env.palettes.has(m[1]!) && m[2] && PRINT_CHROMATIC.includes(m[2])) return true
  }
  return false
}

/** Does this expression carry a token WORD — a string that is exactly a hued token's name, or
 *  an identifier bound to one — the half of `var(--${tone})` a regex cannot see? */
function namesWord(expr: string, env: Env): boolean {
  const { code, strings } = splitJs(expr)
  if (strings.some((s) => env.WORD.test(s.trim()))) return true
  for (const m of code.matchAll(new RegExp(String.raw`(?<![\w$.])(${NAME})`, 'g'))) if (env.word.has(m[1]!)) return true
  return false
}

/** A custom-property name built from a hole or a concatenation (`--${x}`, `'--' + x`) whose
 *  part names a token word. */
function builtWord(text: string, env: Env): boolean {
  for (const m of text.matchAll(/--\$\{/g)) if (namesWord(balanced(text, m.index + 3), env)) return true
  for (const m of text.matchAll(/--['"`]\s*\+/g)) if (namesWord(expressionAt(text, m.index + m[0].length), env)) return true
  return false
}

/** Does a JS expression (an inline-style value, a prop) name a colour with hue? */
function jsHued(expr: string, env: Env): boolean {
  if (env.VAR.test(expr)) return true
  const { code, strings } = splitJs(expr)
  if (strings.some((s) => literalHue(s) !== null)) return true
  return namesHot(code, env) || builtWord(expr, env)
}

/** Does a CSS value (text, with `${…}` holes that are code) name a colour with hue? */
function cssHued(value: string, env: Env): boolean {
  const { text, holes } = cssParts(value)
  if (env.VAR.test(text) || literalHue(text) !== null) return true
  return holes.some((h) => jsHued(h, env)) || builtWord(value, env)
}

/** Every coloured edge in one source, before the CONTROL_EDGES allowance. `seed` carries the
 *  names this file imports that another file binds to a colour (or to a token word). */
function analyse(source: string, opts: { css?: boolean; seed?: Seed } = {}): { findings: Finding[]; hot: Set<string>; word: Set<string> } {
  const css = !!opts.css
  const { text: T, inString } = lex(source, css)
  const starts = [0]
  for (let i = 0; i < T.length; i++) if (T[i] === '\n') starts.push(i + 1)
  const lineOf = (index: number) => {
    let lo = 0
    let hi = starts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (starts[mid]! <= index) lo = mid
      else hi = mid - 1
    }
    return lo + 1
  }
  const lineText = (line: number) => T.slice(starts[line - 1], (starts[line] ?? T.length + 1) - 1)

  /* Bindings: names bound to a colour (hot) or to a token word (word), to a fixpoint. */
  const decls: { name: string; expr: string }[] = []
  if (!css) {
    for (const m of T.matchAll(ASSIGN)) {
      const name = (m[1] ?? m[2] ?? m[3] ?? m[4])!
      if (inString[m.index + m[0].lastIndexOf(name)]) continue
      decls.push({ name, expr: expressionAt(T, m.index + m[0].length) })
    }
  }
  const palettes = new Set(decls.filter((d) => /^\s*printPalette\(\)\s*$/.test(d.expr)).map((d) => d.name))
  const hot = new Set(opts.seed?.hot ?? [])
  const word = new Set(opts.seed?.word ?? [])
  const local = new Set<string>()
  let env = envFor(local, hot, word, palettes)
  for (let grew = true; grew; ) {
    grew = false
    for (const d of decls) {
      if (!hot.has(d.name) && !palettes.has(d.name) && jsHued(d.expr, env)) {
        hot.add(d.name)
        grew = true
      }
      if (!word.has(d.name) && namesWord(d.expr, env)) {
        word.add(d.name)
        grew = true
      }
    }
    /* Custom properties set to a colour in this file: `'--edge': 'var(--destructive)'` in a
       style object, `--edge: var(--signal)` in CSS text. A `var(--edge)` / `(--edge)` edge is
       then a coloured edge. */
    if (!css) {
      for (const m of T.matchAll(JS_CUSTOM)) {
        const colon = m.index + m[0].length - 1
        if (inString[colon] || local.has(m[2]!)) continue
        if (jsHued(expressionAt(T, colon + 1), env)) {
          local.add(m[2]!)
          grew = true
        }
      }
    }
    for (const m of T.matchAll(CSS_CUSTOM)) {
      if (!(css || inString[m.index]) || local.has(m[1]!)) continue
      if (cssHued(cssValueAt(T, m.index + m[0].length), env)) {
        local.add(m[1]!)
        grew = true
      }
    }
    if (grew) env = envFor(local, hot, word, palettes)
  }

  const findings: Finding[] = []
  const push = (index: number, length: number, what: string) => {
    if (!findings.some((f) => f.index === index)) findings.push({ line: lineOf(index), index, end: index + length, what })
  }
  const valueAt = (keyEnd: number, keyIndex: number) => (css || inString[keyIndex] ? { v: cssValueAt(T, keyEnd), mode: 'css' as const } : { v: expressionAt(T, keyEnd), mode: 'js' as const })
  const hued = (v: string, mode: 'css' | 'js') => (mode === 'css' ? cssHued(v, env) : jsHued(v, env))
  /** Is this line's own text a chromatic ink — a `text-<hued>` class or a hued `color:`? */
  const inkOnLine = (line: number) => {
    const at = starts[line - 1]!
    const text = lineText(line)
    if (INK_CLASS.test(text)) return true
    for (const m of text.matchAll(INK_KEY)) {
      const { v, mode } = valueAt(at + m.index + m[0].length, at + m.index)
      if (hued(v, mode)) return true
    }
    return false
  }

  /* 1 · classes */
  for (const re of [TOKEN_CLASS, HUE_CLASS]) for (const m of T.matchAll(re)) push(m.index, m[0].length, m[0])
  for (const re of [ARB_CLASS, PAREN_CLASS]) {
    for (const m of T.matchAll(re)) {
      const inner = m[1]!
      const named = re === PAREN_CLASS ? `var(${inner.replace(/^[\w-]+:(?=--)/, '')})` : inner
      if (env.VAR.test(named) || literalHue(inner.replace(/_/g, ' ')) !== null || builtWord(inner, env)) push(m.index, m[0].length, m[0])
    }
  }
  for (const m of T.matchAll(BUILT_CLASS)) {
    const after = m.index + m[0].length
    const part = m[0].endsWith('{') ? balanced(T, after - 1) : expressionAt(T, after)
    if (namesWord(part, env)) push(m.index, m[0].length, `${m[0]}…  (a token word built into the class)`)
  }
  for (let line = 1; line <= starts.length; line++) {
    const text = lineText(line)
    const current = CURRENT_CLASS.exec(text) ?? (RING_COLOUR.test(text) ? null : BARE_RING.exec(text))
    if (current && inkOnLine(line)) push(starts[line - 1]! + current.index, current[0].length, `${current[0]}  (currentColor on a chromatic ink)`)
  }

  /* 2 · edge styles, inline or CSS */
  for (const m of T.matchAll(EDGE_KEY)) {
    const { v, mode } = valueAt(m.index + m[0].length, m.index)
    if (hued(v, mode)) push(m.index, m[0].length, `${m[0]} ${v.trim().slice(0, 70)}`)
    else if (/currentcolor/i.test(mode === 'js' ? splitJs(v).strings.join(' ') : v) && inkOnLine(lineOf(m.index))) push(m.index, m[0].length, `${m[0]} ${v.trim().slice(0, 50)}  (currentColor on a chromatic ink)`)
  }

  for (const m of T.matchAll(QUOTED_EDGE_KEY)) {
    if (inString[m.index] && !/^[\['"`]/.test(m[0])) continue
    const v = expressionAt(T, m.index + m[0].length)
    if (jsHued(v, env)) push(m.index, m[0].length, `${m[0]} ${v.trim().slice(0, 70)}  (a quoted style key)`)
  }

  /* 3 · a stroked <rect> is a frame (a stroked path, line or circle is a mark) */
  if (!css) {
    const frames: { at: number; body: string }[] = []
    for (const m of T.matchAll(/<(?:rect|Rect)\b/g)) {
      if (inString[m.index]) continue
      let depth = 0
      let k = m.index
      for (; k < T.length && k - m.index < 3000; k++) {
        if (inString[k]) continue
        if (T[k] === '{') depth++
        else if (T[k] === '}') depth--
        else if (T[k] === '>' && depth === 0) break
      }
      frames.push({ at: m.index, body: T.slice(m.index, k) })
    }
    for (const m of T.matchAll(/\b(?:h|createElement)\(\s*(?:Rect|'rect'|"rect")\s*,/g)) frames.push({ at: m.index, body: expressionAt(T, m.index + m[0].length) })
    for (const { at, body } of frames) {
      for (const s of body.matchAll(new RegExp(String.raw`(?<![\w-])stroke\s*(=|:)`, 'g'))) {
        const from = s.index + s[0].length
        let v: string
        if (s[1] === ':') v = expressionAt(body, from)
        else if (body[from] === '{') v = balanced(body, from)
        else v = /^(['"])(.*?)\1/.exec(body.slice(from))?.[0] ?? ''
        if (jsHued(v, env)) push(at + s.index, s[0].length, `<rect stroke${s[1]}${v.trim().slice(0, 60)}>  (a frame)`)
      }
      const cls = new RegExp(String.raw`(?<![\w-])stroke-(?:(${CLASS_ALT})(?![\w-])|\[([^\]]*)\]|\(([^)]*)\))`).exec(body)
      const arb = cls?.[2]
      const paren = cls?.[3]
      if (cls && (cls[1] || (arb !== undefined && (env.VAR.test(arb) || literalHue(arb.replace(/_/g, ' ')) !== null)) || (paren !== undefined && env.VAR.test(`var(${paren.replace(/^[\w-]+:(?=--)/, '')})`)))) {
        push(at + cls.index, cls[0].length, `<rect ${cls[0]}>  (a frame)`)
      }
    }
  }

  return { findings: findings.sort((a, b) => a.index - b.index), hot, word }
}

/* ── the project: imports and exports between scanned files ───────────────────────────────── */

const IMPORT = /\bimport\s+(?!type\b)(?:[A-Za-z_$][\w$]*\s*,\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g
const EXPORT_DECL = /\bexport\s+(?:default\s+)?(?:async\s+)?(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)/g
const EXPORT_LIST = /\bexport\s*\{([^}]*)\}(?!\s*from)/g
const REEXPORT = /\bexport\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g
const REEXPORT_ALL = /\bexport\s*\*\s*from\s*['"]([^'"]+)['"]/g

/** `a`, `a as b`, `type a` — the (source name, local name) pairs of a brace list. */
function specifiers(list: string): [string, string][] {
  return list
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('type '))
    .map((s) => {
      const [a, b] = s.split(/\s+as\s+/)
      return [a!.trim(), (b ?? a)!.trim()]
    })
}

function resolveSpec(from: string, spec: string, known: Set<string>): string | null {
  const base = spec.startsWith('@/') ? spec.slice(2) : spec.startsWith('.') ? posix.normalize(posix.join(posix.dirname(from), spec)) : null
  if (base === null) return null
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) if (known.has(c)) return c
  return null
}

/** Every file's findings, with the names each imports seeded from what the exporting file
 *  binds — to a fixpoint, so a chain of re-exports and imports is followed. */
function analyseProject(sources: Map<string, string>): Map<string, Finding[]> {
  const known = new Set(sources.keys())
  const shape = new Map<string, { imports: [string, string, string][]; locals: [string, string][]; re: [string, string, string][]; all: string[] }>()
  for (const [file, src] of sources) {
    const T = file.endsWith('.css') ? '' : lex(src).text
    const at = (spec: string) => resolveSpec(file, spec, known)
    shape.set(file, {
      imports: [...T.matchAll(IMPORT)].flatMap((m) => {
        const target = at(m[2]!)
        return target ? specifiers(m[1]!).map(([name, local]) => [target, name, local] as [string, string, string]) : []
      }),
      locals: [...[...T.matchAll(EXPORT_DECL)].map((m) => [m[1]!, m[1]!] as [string, string]), ...[...T.matchAll(EXPORT_LIST)].flatMap((m) => specifiers(m[1]!).map(([local, name]) => [name, local] as [string, string]))],
      re: [...T.matchAll(REEXPORT)].flatMap((m) => {
        const target = at(m[2]!)
        return target ? specifiers(m[1]!).map(([name, as]) => [target, name, as] as [string, string, string]) : []
      }),
      all: [...T.matchAll(REEXPORT_ALL)].map((m) => at(m[1]!)).filter((t): t is string => t !== null),
    })
  }
  const results = new Map<string, { findings: Finding[]; hot: Set<string>; word: Set<string>; key: string }>()
  const exported = (file: string, seen = new Set<string>()): Map<string, { hot: boolean; word: boolean }> => {
    const out = new Map<string, { hot: boolean; word: boolean }>()
    if (seen.has(file)) return out
    seen.add(file)
    const s = shape.get(file)
    const r = results.get(file)
    if (!s) return out
    if (r) for (const [name, local] of s.locals) out.set(name, { hot: r.hot.has(local), word: r.word.has(local) })
    for (const [target, name, as] of s.re) {
      const got = exported(target, new Set(seen)).get(name)
      if (got) out.set(as, got)
    }
    for (const target of s.all) for (const [name, got] of exported(target, new Set(seen))) if (!out.has(name)) out.set(name, got)
    return out
  }
  for (let round = 0; round < 10; round++) {
    let changed = false
    for (const [file, src] of sources) {
      const seed: Seed = { hot: new Set(), word: new Set() }
      for (const [target, name, local] of shape.get(file)!.imports) {
        const got = exported(target).get(name)
        if (got?.hot) seed.hot.add(local)
        if (got?.word) seed.word.add(local)
      }
      const key = `${[...seed.hot].sort().join(',')}|${[...seed.word].sort().join(',')}`
      if (results.get(file)?.key === key) continue
      results.set(file, { ...analyse(src, { css: file.endsWith('.css'), seed }), key })
      changed = true
    }
    if (!changed) break
  }
  return new Map([...results].map(([f, r]) => [f, r.findings]))
}

/* ── the scan ──────────────────────────────────────────────────────────────────────────────── */

/** Edges that belong to a CONTROL, not a container — each with a fragment that occurs ONCE in
 *  its file and covers the coloured edge it excuses, and why. A finding is excused only when it
 *  lies inside that one span; a fragment that occurs twice excuses nothing. */
/* Shrinking (Wave 1, AM-W1-5, 24 Sep 2026): <Refusal>'s remedy and <ConfirmSubmit>'s trigger are
   stock `outline` Buttons now — a neutral edge, red only as a critical trigger's INK — so their
   two rows are gone. The compliance refusal's row went with W1-L6's refusal shape (the
   compliance forms render <Refusal> now), and the wizard's goes with AM-W2-10; the list is
   empty at the Wave 2 closing gate. */
/* W2-L4 (AM-W2-10): the wizard's invalid-checkbox ring is gone — the tick's error is words at the
   box, in destructive ink — and the list is empty, as the design direction asked. */
const CONTROL_EDGES: { file: string; fragment: string; why: string }[] = []

const FILES = repoFiles(['app', 'components', 'lib'], ['.ts', '.tsx', '.css']).filter((f) => !f.startsWith('components/ui/'))
const SOURCES = new Map(FILES.map((f) => [f, read(f)]))
let project: Map<string, Finding[]> | undefined
const PROJECT = () => (project ??= analyseProject(SOURCES))

/** The one span each allowance covers in `src`, or null when its fragment is not there exactly once. */
function allowanceSpan(c: (typeof CONTROL_EDGES)[number], src: string): [number, number] | null {
  const T = lex(src, c.file.endsWith('.css')).text
  const at = T.indexOf(c.fragment)
  if (at < 0 || T.indexOf(c.fragment, at + 1) >= 0) return null
  return [at, at + c.fragment.length]
}
const excused = (file: string, src: string, f: Finding) =>
  CONTROL_EDGES.some((c) => {
    if (c.file !== file) return false
    const span = allowanceSpan(c, src)
    return span !== null && f.index >= span[0] && f.end <= span[1]
  })

/** A snippet's finding lines (a fresh single-file analysis). */
const linesOf = (src: string, css = false) => [...new Set(analyse(src, { css }).findings.map((f) => f.line))]
const fires = (src: string, css = false) => analyse(src, { css }).findings.length > 0

describe('no coloured edges (founder, 23 Sep 2026)', () => {
  it('scans every .ts/.tsx/.css under app/, components/ (but ui/) and lib/', () => {
    for (const f of ['components/index/checklist.tsx', 'components/report/document.tsx', 'components/desk/desk-form.tsx', 'components/compliance/compliance-form.tsx', 'lib/report/pdf.ts', GLOBALS]) {
      expect(FILES, `${f} is scanned`).toContain(f)
    }
    expect(FILES.some((f) => f.startsWith('components/ui/')), 'components/ui/** is the catalog and is not read (rule 6)').toBe(false)
    expect(FILES.filter((f) => f.startsWith('lib/')).length, 'lib/** is read').toBeGreaterThan(50)
  })

  it("no chromatic colour (a hued token, an alias of one, a literal) is drawn on a container's border, ring, outline, edge shadow, glow or frame — by class, by style, or through a name", () => {
    const findings: string[] = []
    for (const [file, list] of PROJECT()) for (const f of list) if (!excused(file, SOURCES.get(file)!, f)) findings.push(`${file}:${f.line}  ${f.what}`)
    expect(findings, 'colour lives inside the content, never around a container').toEqual([])
    // The whole-project pass (every scanned file, lexed and followed through names) takes
    // about two seconds alone and ran past vitest's default five under full-suite load
    // (5854 ms, verdict-1 #7) — a timeout, not a finding. The limit is explicit instead.
  }, 30_000)

  it('names every hued token app/globals.css defines, in every block (sidebar-primary joined 23 Sep 2026)', () => {
    /* The list the scan reads is written by hand; this is what keeps it whole. A token given
       hue in any block — light, dark, system, print — that is not in HUED fails here. */
    const css = lex(read(GLOBALS), true).text
    const hued = new Set<string>()
    for (const m of css.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) if (literalHue(m[2]!) !== null) hued.add(m[1]!)
    expect([...hued], 'the reader finds the hued tokens (negative control)').toEqual(expect.arrayContaining(['destructive', 'sidebar-primary', 'signal', 'state-refused', 'identity-azure_ptu']))
    expect([...hued].filter((t) => !HUED_WHOLE.test(t)), 'a token with hue is missing from HUED').toEqual([])
    expect(ALIASES, 'the theme aliases of a hued token are hued too').toEqual(expect.arrayContaining(['color-destructive', 'color-sidebar-primary', 'color-signal', 'color-identity-azure_ptu']))
    expect(ALIASES).not.toContain('color-border')
  })

  it('every token that paints an edge is neutral (chroma 0) in every theme block and the print block', () => {
    /* The class scan above cannot see through a token: `border-accent-ui`, the current chip's
       and tab's fill and the cards' `ring-panel-ring` are edges by construction, and they stay
       legal only while their tokens carry no hue. A chromatic "accent" for the primary action
       is a FILL and needs its own token — it may never be one of these. */
    const css = lex(read(GLOBALS), true).text
    const EDGE_TOKEN = /--(border|input|ring|sidebar-border|sidebar-ring|surface-[a-z]+|panel-ring|accent-ui(?:-soft)?)\s*:\s*([^;]+);/g
    const found: string[] = []
    const chromatic: string[] = []
    for (const m of css.matchAll(EDGE_TOKEN)) {
      const [, name, value] = m
      found.push(name!)
      const oklch = /^oklch\(\s*[\d.]+%?\s+([\d.]+)\s+[\d.]+/.exec(value!.trim())
      if (!oklch || Number(oklch[1]) !== 0) chromatic.push(`--${name}: ${value!.trim()}`)
    }
    expect(new Set(found)).toEqual(new Set(['border', 'input', 'ring', 'sidebar-border', 'sidebar-ring', 'surface-plane', 'surface-panel', 'surface-band', 'surface-raised', 'panel-ring', 'accent-ui', 'accent-ui-soft']))
    expect(chromatic, 'an edge token carries hue — colour lives inside the content').toEqual([])
  })

  it('the scan is live: it catches the round-1 identity rule, a ring, a border class and an inline border', () => {
    /* Negative control — a scan that never matches passes vacuously. */
    expect(fires(`<div className="shadow-[inset_0_2px_0_var(--identity-azure_ptu)]" />`)).toBe(true)
    expect(fires(`<div className="ring-2 ring-[var(--identity-openai_gc)]" />`)).toBe(true)
    expect(fires(`<div className="border-t-2 border-up" />`)).toBe(true)
    expect(fires(`<div style={{ boxShadow: \`inset 0 2px 0 var(--identity-vertex_gsu)\` }} />`)).toBe(true)
    expect(fires(`const s = { borderColor: 'var(--signal)' }`)).toBe(true)
    expect(fires(`.card { border-top: 2px solid var(--identity-bedrock_pt); }`, true)).toBe(true)
    expect(fires(`<div className="border-l-2 border-l-destructive" />`)).toBe(true)
    expect(fires(`<div className="border border-[color-mix(in_srgb,var(--destructive)_40%,transparent)]" />`)).toBe(true)
    // The longhands the first version let through, and a computed identity name.
    expect(fires(`const s = { borderTopColor: 'var(--destructive)' }`)).toBe(true)
    expect(fires(`const s = { borderInlineStartColor: 'var(--down)' }`)).toBe(true)
    expect(fires(`const s = { outlineColor: \`var(--identity-\${code})\` }`)).toBe(true)
    expect(fires(`.row { border-left-color: var(--signal); }`, true)).toBe(true)
    // The state groups (23 Sep 2026, ADR-0010 §7): an edge in any of them is caught…
    expect(fires(`<div className="ring-2 ring-[var(--state-action)]" />`)).toBe(true)
    expect(fires(`<div className="border-state-refused" />`)).toBe(true)
    expect(fires(`const s = { borderColor: 'var(--state-done)' }`)).toBe(true)
    expect(fires(`<div style={{ boxShadow: 'inset 2px 0 0 var(--state-progress)' }} />`)).toBe(true)
    expect(fires(`.chip { outline: 1px solid var(--state-refused-foreground); }`, true)).toBe(true)
    // …and it leaves colour inside the content alone.
    expect(fires(`<div className="bg-[var(--identity-azure_ptu)] text-up" />`)).toBe(false)
    expect(fires(`<div style={{ backgroundColor: 'var(--identity-azure_ptu)' }} />`)).toBe(false)
    expect(fires(`.dot { fill: var(--identity-azure_ptu); }`, true)).toBe(false)
    expect(fires(`<div className="bg-[color-mix(in_srgb,var(--destructive)_10%,transparent)] text-destructive" />`)).toBe(false)
    expect(fires(`const s = { borderRadius: 4, color: 'var(--destructive)' }`)).toBe(false)
    // …and a chip's own fill and ink (STATE_PAINT's shape) is content, not an edge.
    expect(fires(`const s = { backgroundColor: 'var(--state-action)', color: 'var(--state-action-foreground)' }`)).toBe(false)
  })

  it('the widened class scan is live (#8): logical sides, the (--x) shorthand, the shadows, palette hues, literal colours, sidebar-primary, currentColor on a red ink', () => {
    const cases: [string, boolean][] = [
      [`border-s-2 border-s-destructive`, true],
      [`border-e-destructive`, true],
      [`border-l-2 border-l-(--destructive)`, true],
      [`ring-2 ring-(--signal)`, true],
      [`outline-(color:--destructive)`, true],
      [`border border-(--color-destructive)/40`, true],
      [`inset-shadow-destructive`, true],
      [`drop-shadow-(--identity-azure_ptu)`, true],
      [`border-red-500`, true],
      [`hover:ring-emerald-400/50`, true],
      [`border-[oklch(0.577_0.245_27.325)]`, true],
      [`border-[#e11d48]`, true],
      [`shadow-[0_0_0_1px_rgb(225,29,72)]`, true],
      [`ring-[hsl(350_80%_50%)]`, true],
      [`border-[crimson]`, true],
      [`border-sidebar-primary`, true],
      [`ring-1 ring-current text-destructive`, true],
      [`border border-current text-up`, true],
      [`ring-1 text-destructive`, true],
      // quiet: neutral literals and tokens, a ring with its own neutral colour, currentColor on plain ink
      [`border-[oklch(0.9_0_0)]`, false],
      [`border-[#e5e5e5]`, false],
      [`shadow-[0_1px_2px_rgb(0,0,0)]`, false],
      [`border-sidebar-primary-foreground`, false],
      [`border-gray-200 ring-zinc-300`, false],
      [`ring-1 ring-border text-destructive`, false],
      [`focus-visible:ring-3 focus-visible:ring-ring/50 text-destructive`, false],
      [`border border-current text-foreground`, false],
      [`bg-red-500/10 text-destructive`, false],
    ]
    for (const [cls, want] of cases) expect(fires(`<div className="${cls}" />`), cls).toBe(want)
  })

  it('the widened style scan is live (#8): border-image, a drop-shadow filter, a column rule, literal colours, currentColor on a red ink', () => {
    const cases: [string, boolean][] = [
      [`{ borderImage: 'linear-gradient(var(--identity-azure_ptu), transparent) 1' }`, true],
      [`{ filter: 'drop-shadow(0 0 4px var(--destructive))' }`, true],
      [`{ columnRuleColor: 'var(--signal)' }`, true],
      [`{ borderColor: 'oklch(0.577 0.245 27.325)' }`, true],
      [`{ boxShadow: '0 0 0 1px #e11d48' }`, true],
      [`{ outline: '1px solid crimson' }`, true],
      [`{ border: '1px solid rgb(225, 29, 72)' }`, true],
      [`{ borderColor: 'currentColor', color: 'var(--destructive)' }`, true],
      [`{ borderColor: '#e5e5e5' }`, false],
      [`{ boxShadow: '0 1px 2px rgb(0 0 0 / 0.1)' }`, false],
      [`{ filter: 'grayscale(1)' }`, false],
      [`{ borderColor: 'currentColor', color: 'var(--foreground)' }`, false],
      [`{ backgroundColor: 'crimson' }`, false],
    ]
    for (const [style, want] of cases) expect(fires(`<div style={${style}} />`), style).toBe(want)
    const sheets: [string, boolean][] = [
      [`.x { border-image: linear-gradient(var(--signal), transparent) 1; }`, true],
      [`.x { filter: drop-shadow(0 0 2px var(--up)); }`, true],
      [`.x { border-color: #e11d48; }`, true],
      [`.x { -webkit-box-shadow: 0 0 0 1px var(--destructive); }`, true],
      [`.x { border-color: #e5e5e5; }`, false],
      [`.x { color: var(--destructive); background: color-mix(in srgb, var(--destructive) 8%, transparent); }`, false],
      [`:root { --destructive: oklch(0.577 0.245 27.325); --color-destructive: var(--destructive); }`, false],
    ]
    for (const [sheet, want] of sheets) expect(fires(sheet, true), sheet).toBe(want)
  })

  it('a stroked <rect> is a frame: a chromatic stroke on one fails; a stroked mark (circle, path, line) and a rect fill do not', () => {
    expect(fires(`<svg><rect width="10" height="10" fill="none" stroke="var(--destructive)" /></svg>`)).toBe(true)
    expect(fires(`const tone = 'var(--signal)'\n<svg><rect\n  width={w}\n  stroke={tone}\n/></svg>`)).toBe(true)
    expect(fires(`<rect className="stroke-destructive" />`)).toBe(true)
    expect(fires(`<rect stroke="#e11d48" />`)).toBe(true)
    expect(fires(`const c = printPalette()\nh(Rect, { x: 0, width: 10, stroke: c.critical })`)).toBe(true)
    expect(fires(`<svg><circle cx="7" cy="7" r="6" fill="none" stroke="var(--destructive)" /></svg>`)).toBe(false)
    expect(fires(`<path d="M0 0L1 1" stroke="var(--up)" />`)).toBe(false)
    expect(fires(`<rect x={x} fill="var(--up)" stroke="var(--border)" strokeWidth={1} />`)).toBe(false)
    expect(fires(`const c = printPalette()\nh(Rect, { fill: c.critical, stroke: c.line })`)).toBe(false)
  })

  it('a quoted or computed style key is still an edge (round 3, reverify #6)', () => {
    expect(fires(`const s = { 'borderColor': 'var(--destructive)' }`)).toBe(true)
    expect(fires(`const s = { "border-color": "var(--destructive)" }`)).toBe(true)
    expect(fires(`const s = { "boxShadow": "inset 0 1px 0 var(--signal)" }`)).toBe(true)
    expect(fires(`const s = { ['borderColor']: 'var(--destructive)' }`)).toBe(true)
    expect(fires(`const s = { ['outline-color']: tone }\nconst tone = 'var(--up)'`)).toBe(true)
    // …and a quoted INK key is not an edge.
    expect(fires(`const s = { 'color': 'var(--destructive)' }`)).toBe(false)
    expect(fires(`const s = { ['backgroundColor']: 'var(--destructive)' }`)).toBe(false)
  })

  it('the indirections are followed (#8): a custom property, a token word built into a name, a reassigned let', () => {
    // A colour handed through a custom property, by style object or by CSS text…
    expect(linesOf(`<div className="border border-(--edge)" style={{ ['--edge' as string]: 'var(--destructive)' }} />`)).toEqual([1])
    expect(linesOf(`const tone = 'var(--up)'\nconst s = { '--edge': tone }\n<div className="border-[var(--edge)]" />`)).toEqual([3])
    expect(linesOf(`.x { --edge: var(--signal); }\n.y { border-color: var(--edge); }`, true)).toEqual([2])
    // …a token word built into the name…
    expect(linesOf(`const tone = 'destructive'\n<div style={{ borderLeft: \`2px solid var(--\${tone})\` }} />`)).toEqual([2])
    expect(linesOf(`const TONE = { bad: 'destructive', ok: 'border' }\n<div className={\`border border-\${TONE[k]}\`} />`)).toEqual([2])
    expect(linesOf(`const tone = level === 'bad' ? 'signal' : 'border'\nconst c = 'border-' + tone`)).toEqual([2])
    expect(linesOf(`const s = { outlineColor: 'var(--' + (bad ? 'destructive' : 'border') + ')' }`)).toEqual([1])
    // …and a reassigned let.
    expect(linesOf(`let edge = 'var(--border)'\nif (bad) edge = 'var(--destructive)'\n<div style={{ borderColor: edge }} />`)).toEqual([3])
    // Quiet: a custom property used as a fill, a neutral one on an edge, a word built into an ink.
    expect(linesOf(`<div className="bg-(--fill)" style={{ ['--fill' as string]: 'var(--destructive)' }} />`)).toEqual([])
    expect(linesOf(`<div className="border-(--edge)" style={{ ['--edge' as string]: 'var(--border)' }} />`)).toEqual([])
    expect(linesOf(`const tone = 'destructive'\n<div className={\`text-\${tone}\`} style={{ color: \`var(--\${tone})\` }} />`)).toEqual([])
    expect(linesOf(`const w = 'border'\n<div style={{ borderColor: \`var(--\${w})\` }} />`)).toEqual([])
  })

  it('a name imported from another scanned file is followed, through a barrel', () => {
    const files = new Map([
      ['lib/tones.ts', `export const CRIT = 'var(--destructive)'\nexport const HAIR = 'var(--border)'\nexport const WORD = 'signal'`],
      ['lib/index.ts', `export * from './tones'`],
      ['components/a.tsx', `import { CRIT as red, HAIR } from '@/lib/tones'\n<div style={{ borderColor: red }} />\n<div style={{ borderColor: HAIR }} />`],
      ['components/b.tsx', `import { CRIT } from '../lib'\nconst glow = { boxShadow: \`0 0 4px \${CRIT}\` }`],
      ['components/c.tsx', `import { WORD } from '@/lib/tones'\n<div style={{ outlineColor: \`var(--\${WORD})\` }} />`],
      ['components/d.tsx', `import { CRIT } from '@/lib/tones'\n<div style={{ backgroundColor: CRIT, color: CRIT }} />`],
    ])
    const got = analyseProject(files)
    expect(got.get('components/a.tsx')!.map((f) => f.line)).toEqual([2])
    expect(got.get('components/b.tsx')!.map((f) => f.line)).toEqual([2])
    expect(got.get('components/c.tsx')!.map((f) => f.line)).toEqual([2])
    expect(got.get('components/d.tsx'), 'a fill and an ink are content').toEqual([])
  })

  it('the lexer blanks comments and only comments (#8: a `//` inside a string no longer hides the rest of the line)', () => {
    expect(fires(`<a title="a // b" className="border border-destructive" />`)).toBe(true)
    expect(fires(`<a href="https://x.test/p" className="border-l-2 border-l-signal" />`)).toBe(true)
    expect(fires(`const re = /['"]/\n<div className="border-up" />`)).toBe(true)
    expect(fires(`<p>Don't</p>\n<div className="ring-2 ring-destructive" />`)).toBe(true)
    expect(fires(`const u = 'https://x.test' // border-destructive`)).toBe(false)
    expect(fires(`<div>{/* border-destructive */}</div>`)).toBe(false)
    expect(fires(`/* .x { border-color: var(--destructive) } */`, true)).toBe(false)
    expect(lex(`a /* x\ny */ b`).text).toBe(`a     \n     b`)
  })

  it('the named pass is live: it follows a colour through a name to an edge, and leaves fills and inks alone', () => {
    // The three alert banners the first version passed (components/auth/form-parts.tsx):
    expect(
      linesOf(`const tone = state.status === 'ok' ? 'var(--foreground)' : 'var(--destructive)'
return <div role="alert" className="r border" style={{ borderColor: tone, color: tone }} />`),
    ).toEqual([2])
    // A ternary over four lines, a second name, and a template edge shadow.
    expect(
      linesOf(`const colour =
  tone === 'critical'
    ? 'var(--destructive)'
    : 'var(--primary)'
const edge = colour
const glow = { boxShadow: \`inset 0 2px 0 \${edge}\` }`),
    ).toEqual([6])
    // A destructured default, a function that returns a computed identity, a CSS template.
    expect(linesOf(`function Box({ label, tone = 'var(--signal)' }) { return <div style={{ borderLeftColor: tone }}>{label}</div> }`)).toEqual([1])
    expect(linesOf(`function hueOf(k: string) {\n  return \`var(--identity-\${k})\`\n}\nconst s = { outlineColor: hueOf(kind) }`)).toEqual([4])
    expect(linesOf(`const hue = 'var(--up)'\nconst css = \`.card { border-top: 2px solid \${hue}; }\``)).toEqual([2])
    // The PDF: a chromatic key of the print palette on an edge, and a neutral one.
    expect(PRINT_CHROMATIC, 'the print palette keys are read (negative control)').toEqual(expect.arrayContaining(['critical', 'signal']))
    expect(PRINT_CHROMATIC).not.toContain('line')
    expect(linesOf(`const c = printPalette()\nh(Text, { style: [s.para, { borderWidth: 0.8, borderColor: c.critical, padding: 6 }] })`)).toEqual([2])
    expect(linesOf(`const c = printPalette()\nh(View, { style: { borderWidth: 0.8, borderColor: c.line } }, h(Path, { stroke: c.critical }))`)).toEqual([])
    // …and it stays quiet on a fill or an ink, a neutral edge, and a name in a comment or a string.
    expect(linesOf(`const tone = 'var(--destructive)'\n<div className="r border border-border" style={{ color: tone, backgroundColor: \`color-mix(in srgb, \${tone} 8%, transparent)\` }} />`)).toEqual([])
    expect(linesOf(`const tone = 'var(--destructive)'\nconst edge = 'var(--border)'\n<div style={{ borderColor: edge, color: tone }} />`)).toEqual([])
    expect(linesOf(`const tone = 'var(--destructive)'\n<div style={{ borderColor: 'tone', color: tone }} /> // borderColor: tone`)).toEqual([])
    expect(linesOf(`const edge = 'var(--primary)'\ntype P = { borderColor: string }\n<div style={{ borderColor: edge }} />`)).toEqual([])
  })

  it('the shipped sites the named pass exists for are clean: the red is ink, tint or mark, the edge is neutral', () => {
    /* The ten the widened scan found on 23 Sep 2026 (verifier 0 F1, verifier 2 #5), the PDF's
       twin of the report's withheld headline, and the four this round touched. Each is also
       covered by the scan above; this names them so a regression reads as the site it is. */
    for (const file of [
      'components/auth/form-parts.tsx',
      'components/market/listing-wizard.tsx',
      'components/app/confirm-submit.tsx',
      'lib/report/pdf.ts',
      'components/index/checklist.tsx',
      'components/index/threshold-panel.tsx',
      'components/index/action-form.tsx',
      'components/desk/desk-form.tsx',
      'components/compliance/compliance-form.tsx',
      'components/compliance/waitlist-decision.tsx',
      'components/report/document.tsx',
      'components/app/refusal.tsx',
      'components/app/timeline.tsx',
      'components/register/revision-diff.tsx',
    ]) {
      const left = PROJECT().get(file)!.filter((f) => !excused(file, SOURCES.get(file)!, f))
      expect(left.map((f) => `${file}:${f.line}  ${f.what}`), file).toEqual([])
    }
  })

  it('state colour lives in the chip: no scanned file but components/figure/state-chip.tsx names a --state- variable', () => {
    /* ADR-0010 §7, ui-rules §9: the group is painted through <StateChip>'s STATE_PAINT and
       nowhere else — not a row tint, not a rail, not a hand-rolled chip. The tokens are not in
       `@theme inline` either, so no `bg-state-*` utility exists; a hit here is a `var(--state-…)`
       written by hand. Comments are blanked, so a rule quoted in prose is not a hit; the
       stylesheet that defines the tokens is not a caller. */
    const PAINTER = 'components/figure/state-chip.tsx'
    expect(FILES, 'the painter is inside the scanned folders').toContain(PAINTER)
    expect(lex(read(PAINTER)).text, 'the painter still paints (negative control)').toMatch(/var\(--state-action\)/)
    const hits = FILES.filter((f) => f !== PAINTER && f !== GLOBALS && lex(SOURCES.get(f)!).text.includes('--state-'))
    expect(hits, 'import STATE_PAINT from @/components/figure instead of naming a --state- variable').toEqual([])
  })

  it('no state-group token is exposed as a Tailwind utility (@theme inline), so none can be spent on an edge by class', () => {
    const css = lex(read(GLOBALS), true).text
    const theme = /@theme inline\s*\{([\s\S]*?)\n\}/.exec(css)
    expect(theme, 'app/globals.css has an @theme inline block').not.toBeNull()
    expect(theme![1]).not.toMatch(/--state-/)
  })

  it("badge-delta's solidOutline (a direction ring round a chip) is never passed by house code (#13)", () => {
    /* components/ui/badge-delta.tsx is the catalog's and keeps its variant (rule 16); its
       `solidOutline` arm draws `ring-[color-mix(…var(--up|--down)…)]` round the chip — a
       coloured edge the scan cannot read in components/ui/**. So the ban is on the callers:
       the word never appears in scanned code (comments blanked). Unused on 23 Sep 2026. */
    const catalog = read('components/ui/badge-delta.tsx')
    expect(catalog, 'the variant still exists in the catalog file, so the word is the right one (negative control)').toMatch(/\bsolidOutline:\s*'[^']*ring-1/)
    const names = (src: string) => /\bsolidOutline\b/.test(lex(src).text)
    expect(names(`<BadgeDelta variant="solidOutline" deltaType="increase" value={v} />`)).toBe(true)
    expect(names(`badgeDeltaVariants({ variant: 'solidOutline' })`)).toBe(true)
    expect(names(`{/* solidOutline draws a ring */}`)).toBe(false)
    expect(FILES.filter((f) => !f.endsWith('.css') && names(SOURCES.get(f)!))).toEqual([])
  })

  it('every CONTROL_EDGES entry covers one span that excuses a live edge on exactly one line — and nothing outside it', () => {
    expect(new Set(CONTROL_EDGES.map((c) => c.fragment)).size, 'each control has its own fragment').toBe(CONTROL_EDGES.length)
    for (const c of CONTROL_EDGES) {
      const src = SOURCES.get(c.file)!
      expect(allowanceSpan(c, src), `${c.file}: "${c.fragment}" must occur exactly once — ${c.why}`).not.toBeNull()
      const lines = new Set(PROJECT().get(c.file)!.filter((f) => excused(c.file, src, f)).map((f) => f.line))
      expect(lines.size, `${c.file}: the allowance excuses ${lines.size} lines; it must excuse exactly one live coloured edge (${c.why})`).toBe(1)
    }
  })

  it('CONTROL_EDGES is empty: house code carries no coloured edge at all (AM-W2-10)', () => {
    expect(CONTROL_EDGES).toEqual([])
  })

  it.runIf(CONTROL_EDGES.length > 0)('an allowance excuses only its own span: a red container added to the same file fails, and so does a second copy of the control', () => {
    const c = CONTROL_EDGES[0]!
    const src = SOURCES.get(c.file)!
    const left = (s: string) => analyse(s).findings.filter((f) => !excused(c.file, s, f)).length
    expect(left(src), 'the file as shipped is clean').toBe(0)
    expect(left(`${src}\nexport const Box = () => <div className="rounded-lg border-l-2 border-l-destructive" />`), 'a container edge elsewhere in the file').toBe(1)
    expect(left(`${src}\nexport const Twin = () => <a className="${c.fragment}" />`), 'the fragment twice excuses nothing').toBe(2)
  })
})
