/* No underlines, no marker lines — the founder's rule, 24 Sep 2026.

   Shown the selected instrument card's 2px foot rail on the Market workspace, he wrote: "The
   underline on these provider boxes are banned. You are banned to use them in any place of
   design from now on." So a link is marked by weight and an arrow (<InlineLink>,
   components/app/inline-link.tsx), never by a line; the current tab, chip, card or nav item
   is a solid fill (`bg-accent-ui text-accent-ui-foreground`), never a line under, over or
   beside it; a note is a tinted box and a kicker a label, never a rail.

   What this file proves, statically, over every .ts/.tsx/.css under app/, components/ (but
   components/ui/**, the catalog's — rule 16) and lib/:
     R1 no text underline: no `underline`, `overline`, `underline-offset-*` or `decoration-*`
        class under any variant (`box-decoration-clone` is not one), no arbitrary
        `[text-decoration…:]` property, no CSS `text-decoration` but `none` or `line-through`
        (deleted text in a revision diff is struck through, not underlined), no
        `textDecoration` style but those two, and no underline styling (colour, thickness,
        style, offset, position) at all;
     R2 no rail: no line on ONE side of a box that is 2px or more, and none of any width that
        only a state draws. A class string is read as a box — `border`, `border-x|y`, each
        side, a zero width and a `transparent` colour, in Tailwind's order — so
        `border-y-2 border-t-transparent` and `border-2 border-t-0 border-x-0` are the rail
        they draw; `border-b border-transparent aria-[current=page]:border-foreground` and
        `[&[aria-current=page]]:border-b` are a line behind a state, and so is a CLASS-KEYED variant
        (`[&.active]:border-b`, `[.is-current_&]:border-b`: the line exists only while some class
        is on the element or on an ancestor, which is a state by another spelling); and a ternary, `&&` or
        `cn({…})` branch that draws a line the other branch does not is a line behind a state
        unless its condition is a position (`last`, `first`, `i < n`). Shadows: an inset or
        `inset-shadow-[…]` with one offset of 2px or more (or one computed by `calc()`/`var()`),
        an outer or `drop-shadow` one of 2px or more with no blur, and any inset one behind a
        state. Also `divide-x|y-2`+, `border-b-(length:…)`, any `border-image`. CSS and style
        objects: a side shorthand in any order (`border-bottom: solid 2px`, `thick solid`, a
        style alone is `medium`), `border-width: 0 0 2px 0`, `borderWidth`, `borderBottom`;
        and in a stylesheet each rule is read as a box too, with a state selector
        (`:hover`, `[aria-…]`, `[data-…]`) holding any one-sided line;
     R3 no drawn bar: a `before:`/`after:` pseudo-element 6px or thinner (`h-px` … `h-1.5`,
        `h-0.75`, `h-[0.125rem]`) with a background, or with a one-sided border; an absolutely
        positioned element that thin with a background, in one class string; a background
        sized into a line (`bg-[length:100%_2px]`, `background-size: 100% 2px`); and a
        stylesheet pseudo-element or absolute box that thin with a background;
     R4 no asking the catalog for one: `variant="link"` (Button, Badge) and `variant="line"`
        (Tabs) draw them — whether the word is the whole value or one branch of an expression
        (`variant={active ? 'default' : 'link'}`, `variant: cond && 'line'`), and AlertTitle, AlertDescription, DialogDescription, EmptyDescription
        and ItemDescription underline any link placed inside them. Control cases read the
        catalog files, so the words stay the right ones;
     R5 app/globals.css decorates no link: no rule whose selector names an `a` element sets
        `text-decoration` to anything but `none` — and `revert` counts, because it restores the
        BROWSER's underline, not the author's (the `.catalog a` rule that did exactly that);
     R6 no line as a marker in normal flow (Wave 0 round 4, verdict3-1 #10): a class string, an
        `@apply` or a stylesheet rule that gives a box a FIXED height and width, one 6px or
        thinner and the other at least twice that, and paints it — a `bg-` utility, or the
        element's own `style` background (a swatch whose colour is data) — is a dash, a tick or
        a rule standing in for a bullet or a key: `h-px w-4 bg-primary` beside a list item,
        `h-0.5 w-3` with a series colour in a legend. A marker is a dot (`size-1.5 rounded-full`),
        which is square and passes. Fluid lines (`h-px w-full`, `h-px flex-1`) are a divider
        between two regions, not a marker, and pass; pseudo-elements and absolute boxes are R3's.
   A 1px hairline that divides two regions (`border-b`, `divide-y`, an `inset 0 -1px 0` rule)
   is structure and passes. LINE_ALLOWANCES names the lines that mark nothing — the two
   connectors that join the steps of a sequence, one constant grey — by the
   mechanism of no-coloured-edges.test.ts's CONTROL_EDGES: a fragment that occurs once in its
   file and excuses only the findings inside that one span.

   Round 4 · Part 2 (debt #43a) added the shapes a verifier walked around it with on 24 Sep: a Tailwind
   ARBITRARY PROPERTY (`[border-bottom:2px_solid_red]`, `[box-shadow:inset_0_-2px_0_red]`,
   `[background-size:100%_2px]`) is read as the stylesheet rule it generates; a background SHORTHAND
   with the size after the slash (`bottom / 100% 2px`) is R3's; class-keyed variants are states (R2) and
   a `variant` expression with `link`/`line` as one branch is R4's. A `calc()` of fixed lengths is
   worked out (`height: calc(1px * 2)` on a `::after`, `after:h-[calc(1px*2)]` is a 2px bar), and a
   `var()` or `calc()` in a one-side WIDTH property of a style object (`borderBottomWidth: 'var(--w)'`)
   is a computed width, as it already was in a stylesheet.

   What it cannot see:
     · a `calc()` that holds anything not fixed (`%`, `vw`, `var()`) used as a pseudo-element's height,
       and a lone `var()` in a border SHORTHAND (`borderBottom: 'var(--rail)'`, which may be a colour);
     · classes built from fragments (`border-${side}-2`, `'under' + 'line'`);
     · widths passed in as props, and a width or colour interpolated into a CSS value;
     · a class list split across `cn()` arguments, where the width sits in one argument and
       the state's colour in another (a template literal's text IS read as the base of the
       ternaries inside it);
     · a style object read as a whole box (each declaration is judged alone; a stylesheet
       rule is read whole);
     · a marker line R6 cannot size: a width or height passed in as a prop or computed
       (`w-(--w)`, `style={{ width }}`), a fluid one (`w-full`, `flex-1`) used as a bullet, a
       one-sided 1px border on an empty fixed-width box (`w-4 border-t`), a `<Separator>` or an
       `<hr>` used as a marker, SVG lines, a `linear-gradient` background that is not sized;
     · catalog underlines beyond R4 (a component in components/ui/** that underlines on its own
       and is not named here).
   A rendered-DOM check — the computed `text-decoration-line` of every `main a`, and no
   `[aria-current]` element with a one-sided border or shadow — is next round.

   Hardened 24 Sep 2026 after a verifier's harness slipped 21 shapes past the first version
   (every one of them is in the live table below, under the rule that now catches it).

   Comments are blanked by the shared lexer (tests/helpers/lex.ts), so a rule quoted in prose
   is not a hit; strings are kept, because a class lives in one. It pairs with CLAUDE.md rule 6
   and docs/ui-rules.md §10. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { lex } from '../helpers/lex'
import { read, repoFiles, ROOT } from '../helpers/perimeter'

/* ── the vocabulary ────────────────────────────────────────────────────────────────────────── */

/** An arbitrary variant or value in brackets, one level of nesting allowed (`[&[aria-current=page]]`). */
const BR = String.raw`\[(?:[^\[\]\s]|\[[^\[\]\s]*\])*\]`
/** Any variant chain in front of a utility: `hover:`, `md:hover:`, `group-hover/row:`,
 *  `data-[state=active]:`, `has-[a:focus-visible]:`, `[&_a]:`, `[&[aria-current=page]]:`, `*:`. */
const V = String.raw`(?:(?:\*{1,2}|[\w-]+-${BR}|${BR}|[\w-]+\/[\w-]+|[\w-]+)(?:\/[\w-]+)?:)*`
/** A variant that is a STATE — the reader's pointer, focus, or the element's current/selected/
 *  open state. A line that appears only in one of these is a marker by construction. */
const STATE = String.raw`(?:hover|focus(?:-visible|-within)?|active|visited|target|open|checked|selected|aria-[\w-]+|aria-\[[^\]]+\]|data-[\w-]+|data-\[[^\]]+\]|(?:group|peer)-[\w-]*(?:\[[^\]]+\])?(?:\/[\w-]+)?|has-\[[^\]]+\]|in-[\w-]+)`
const STATE_WHOLE = new RegExp(`^${STATE}$`)
/** An arbitrary variant that is a state: `[&[aria-current=page]]`, `[&:hover]`, `[&[data-state=open]]`. */
const ARB_STATE = /:(?:hover|focus(?:-visible|-within)?|active|checked|target|visited|open|popover-open|has\()|\[(?:open|aria-(?:current|selected|pressed|expanded|checked)|data-(?:state|active|selected|current|highlighted|open|checked|pressed))\b/
/** An arbitrary variant keyed on a CLASS: `[&.active]` (the element has it), `[.is-current_&]` (an
 *  ancestor has it), `[&.is-open_li]`-style compounds. A line that exists only while a class is
 *  on is a marker whatever the class is called (debt #43a). `[.dark_&]` is the theme, not a state. */
const ARB_CLASS_KEYED = /^\[(?:&\.(?!dark\b)[\w-]+|\.(?!dark_)[\w-]+_&)(?:[\w.:[\]=_-]*)\]$/
/** One side of a box, physical or logical. The two-letter ones first, so `border-bs-2` is read whole. */
const SIDE = '(?:bs|be|is|ie|t|r|b|l|s|e)'

/** The segments of a variant chain (`md:hover:` → `md`, `hover`), brackets kept whole. */
const segments = (chain: string) => [...chain.matchAll(new RegExp(String.raw`(?:\*{1,2}|[\w-]+-${BR}|${BR}|[\w-]+)(?:\/[\w-]+)?(?=:)`, 'g'))].map((m) => m[0])
const isState = (seg: string) => STATE_WHOLE.test(seg) || (seg.startsWith('[') && (ARB_STATE.test(seg) || ARB_CLASS_KEYED.test(seg)))
const isPseudo = (seg: string) => /^(?:before|after|\[&?::?(?:before|after)\])$/.test(seg)
/** A variant that styles ANOTHER element than the one the class sits on (a child, a descendant). */
const isOther = (seg: string) => /^(?:\*{1,2}|placeholder|file|marker|selection|first-letter|first-line|backdrop|\[&?[_>+~].*\])$/.test(seg)
const behindState = (chain: string) => segments(chain).some(isState)
const behindPseudo = (chain: string) => segments(chain).some(isPseudo)

/** A CSS length in px (`2px`, `0.125rem`, a bare `2`). */
const px = (n: string, unit?: string) => Number(n) * (unit === 'rem' || unit === 'em' ? 16 : unit === 'pt' ? 4 / 3 : 1)
/** A length in px: `2px`, `0.125rem`, `thick`; NaN when it is computed (`calc()`, and `var()`
 *  where only a length can stand); null when it is not a length at all. */
function lengthOf(value: string, varIsLength = false): number | null {
  const s = value.replace(/!important/g, '').trim()
  const keyword = ({ thin: 1, medium: 3, thick: 5 } as Record<string, number>)[s]
  if (keyword !== undefined) return keyword
  const m = /^(-?\d*\.?\d+)(px|rem|em|pt)?$/.exec(s)
  if (m) return px(m[1]!, m[2])
  if (/^calc\(/.test(s)) return calcPx(s.slice(5, -1)) ?? NaN
  if (/^(?:min|max|clamp)\(/.test(s) || (varIsLength && /^var\(/.test(s))) return NaN
  return null
}
/** A `calc()` of fixed lengths and numbers only (`1px * 2`, `0.125rem + 1px`), in px; null when it
 *  holds anything that is not fixed (`%`, `vw`, `var()`), so the caller keeps it as computed (debt #43a). */
function calcPx(expr: string): number | null {
  const toks = expr.match(/\d*\.?\d+(?:px|rem|em|pt)?|[-+*/()]|\S+/g) ?? []
  if (!toks.some((t) => /\d(?:px|rem|em|pt)$/.test(t))) return null
  let i = 0
  const atom = (): number | null => {
    const t = toks[i++]
    if (t === '(') {
      const v = sum()
      return toks[i++] === ')' ? v : null
    }
    if (t === '-') {
      const v = atom()
      return v === null ? null : -v
    }
    const n = t === undefined ? null : /^(\d*\.?\d+)(px|rem|em|pt)?$/.exec(t)
    return n ? px(n[1]!, n[2]) : null
  }
  const product = (): number | null => {
    let v = atom()
    while (v !== null && (toks[i] === '*' || toks[i] === '/')) {
      const op = toks[i++]
      const r = atom()
      v = r === null || (op === '/' && r === 0) ? null : op === '*' ? v * r : v / r
    }
    return v
  }
  const sum = (): number | null => {
    let v = product()
    while (v !== null && (toks[i] === '+' || toks[i] === '-')) {
      const op = toks[i++]
      const r = product()
      v = r === null ? null : op === '+' ? v + r : v - r
    }
    return v
  }
  const v = sum()
  return v !== null && i === toks.length && Number.isFinite(v) ? v : null
}
/** Split at a separator outside parentheses and brackets. */
function splitTop(value: string, sep: ',' | ' '): { at: number; text: string }[] {
  const out: { at: number; text: string }[] = []
  let depth = 0
  let from = 0
  for (let i = 0; i <= value.length; i++) {
    const c = value[i]
    if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    if (i === value.length || (depth === 0 && (sep === ' ' ? /\s/.test(c!) : c === sep))) {
      const text = value.slice(from, i)
      if (text.trim()) out.push({ at: from + (text.length - text.trimStart().length), text: text.trim() })
      from = i + 1
    }
  }
  return out
}

/* R1 */
const R1_CLASS = new RegExp(String.raw`(?<![\w-])${V}(?:underline|overline|underline-offset-[\w.[\]-]+|decoration-(?!clone\b|slice\b)[\w.[\]()/-]+)(?![\w-])`, 'g')
const R1_ARBITRARY = /\[text-decoration[\w-]*:|\[text-underline-(?:offset|position):/g
const R1_CSS = /(?<![\w-])text-decoration(?:-line)?\s*:(?!\s*(?:none|line-through)\b)/g
const R1_CSS_STYLING = /(?<![\w-])(?:text-decoration-(?:color|thickness|style)|text-underline-(?:offset|position))\s*:/g
const R1_STYLE = /(?<![\w$])textDecoration(?:Line)?\s*:(?!\s*['"`](?:none|line-through)['"`])/g
const R1_STYLE_STYLING = /(?<![\w$])(?:textDecoration(?:Color|Thickness|Style)|textUnderline(?:Offset|Position))\s*:/g

/* R2 — by pattern */
const R2_WIDE = new RegExp(String.raw`(?<![\w-])${V}border-${SIDE}-(?:[2-9]|\d{2,}|\[[^\]]*\]|\(length:[^)]*\))(?![\w-])`, 'g')
const CLASS_KEYED = String.raw`\[(?:&\.(?!dark\b)[\w-]+|\.(?!dark_)[\w-]+_&)[\w.:=_-]*(?:\[[^\[\]\s]*\])?\]`
const R2_STATE = new RegExp(String.raw`(?<![\w-])(?:${STATE}|${CLASS_KEYED}):[\w:/-]*?border-${SIDE}(?:-[\w[\]./-]+)?(?![\w-])`, 'g')
const R2_DIVIDE = new RegExp(String.raw`(?<![\w-])${V}divide-[xy]-(?:[2-9]|\d{2,}|\[[^\]]*\]|\(length:[^)]*\))(?![\w-])`, 'g')
const R2_SHADOW_CLASS = new RegExp(String.raw`(?<![\w-])(${V})(inset-shadow|drop-shadow|shadow)-\[([^\]\s]+)\]`, 'g')
const R2_INSET_CSS = /\binset\s+(-?\d*\.?\d+)(px|rem|em)?\s+(-?\d*\.?\d+)(px|rem|em)?/g
const R2_SHADOW_CSS = /(?<![\w-])box-shadow\s*:\s*([^;{}"'`\n]*)/g
const R2_SHADOW_STYLE = /(?<![\w$])boxShadow\s*:\s*(['"`])([^'"`\n]*)\1/g
const R2_DROP_SHADOW_FN = /(?<![\w-])drop-shadow\(((?:[^()]|\([^()]*\))*)\)/g
const R2_WIDTH_STYLE = /(?<![\w$])border(?:Top|Right|Bottom|Left|BlockStart|BlockEnd|InlineStart|InlineEnd)Width\s*:\s*['"`]?\s*((?:var|calc|min|max|clamp)\([^'"`\n]*\)|\d*\.?\d+(?:px|rem|em)?|thin|medium|thick)/g
const R2_SIDE_CSS = /(?<![\w-])border-(?:top|right|bottom|left|block-start|block-end|inline-start|inline-end)(-width)?\s*:\s*([^;{}"'`\n]*)/g
const R2_SIDE_STYLE = /(?<![\w$])border(?:Top|Right|Bottom|Left|BlockStart|BlockEnd|InlineStart|InlineEnd)\s*:\s*(?:(['"`])([^'"`\n]*)\1|(-?\d*\.?\d+))/g
const R2_WIDTHS_CSS = /(?<![\w-])border(?:-(block|inline))?-width\s*:\s*([^;{}"'`\n]*)/g
const R2_WIDTHS_STYLE = /(?<![\w$])border(Block|Inline)?Width\s*:\s*(['"`])([^'"`\n]*)\2/g
const R2_BORDER_IMAGE = /(?<![\w-])border-image(?:-source)?\s*:(?!\s*(?:none|initial|unset)\b)|(?<![\w$])borderImage(?:Source)?\s*:(?!\s*['"`]none['"`])|\[border-image[\w-]*:/g

/* R3 — 6px or thinner (spacing ≤ 1.5, or an arbitrary length) */
const THIN = String.raw`(?:h|w)-(px|\d*\.?\d+|\[(?:length:)?-?\d*\.?\d+(?:px|rem|em)\]|\[calc\([^\]\s]*\)\])(?![\w.\/[-])`
const thinPx = (v: string) => {
  const n = v === 'px' ? 1 : v.startsWith('[') ? lengthOf(v.slice(1, -1).replace(/^length:/, '').replace(/_/g, ' ')) ?? 0 : Number(v) * 4
  return n > 0 && n <= 6
}
const R3_PSEUDO_THIN = new RegExp(String.raw`(?<![\w-])(${V})${THIN}`, 'g')
const R3_PSEUDO_FILL = new RegExp(String.raw`(?<![\w-])(${V})bg-`, 'g')
const R3_ABSOLUTE = /(?<![\w:-])absolute(?![\w-])/
const R3_BAR_THIN = new RegExp(String.raw`(?<![\w:-])${THIN}`, 'g')
const R3_BAR_FILL = /(?<![\w:-])bg-/
const R3_BG_SIZE_CLASS = new RegExp(String.raw`(?<![\w-])${V}bg-(?:\[length:([^\]\s]+)\]|size-\[([^\]\s]+)\])`, 'g')
const R3_BG_SIZE_CSS = /(?<![\w-])background-size\s*:\s*([^;{}"'`\n]*)/g
/** `background: <image> bottom / 100% 2px no-repeat` — the size sits after the slash. */
const R3_BG_SHORTHAND_CSS = /(?<![\w-])background(?:-image)?\s*:[^;{}"'`\n]*?\/\s*([^;{}"'`\n,]*)/g
const R3_BG_SHORTHAND_STYLE = /(?<![\w$])background(?:Image)?\s*:\s*(['"`])[^'"`\n]*?\/\s*([^'"`\n,]*)\1/g
const R3_BG_SIZE_STYLE = /(?<![\w$])backgroundSize\s*:\s*(['"`])([^'"`\n]*)\1/g

/* R4 */
const R4_VARIANT = /(?<![\w-])variant\s*(?:=\{?\s*|:\s*)['"`](?:link|line)['"`]/g
/** `variant={` or `variant:` — the start of a value that may be an expression. */
const R4_VARIANT_EXPR = /(?<![\w-])variant\s*(=\s*\{|:)/g
/** The catalog parts that underline a link placed inside them (checked against the catalog below). */
const HOLDERS: [name: string, file: string][] = [
  ['AlertTitle', 'components/ui/alert.tsx'],
  ['AlertDescription', 'components/ui/alert.tsx'],
  ['DialogDescription', 'components/ui/dialog.tsx'],
  ['EmptyDescription', 'components/ui/empty.tsx'],
  ['ItemDescription', 'components/ui/item.tsx'],
]
const HOLDER_OPEN = new RegExp(`<(${HOLDERS.map(([n]) => n).join('|')})\\b`, 'g')
/** A link, or a house component that renders one. */
const LINK_OPEN = /<(?:Link|a|InlineLink|ActionLink|RowLink|EntityRef)\b/g

/* ── a line's geometry ─────────────────────────────────────────────────────────────────────── */

/** One shadow layer: `inset` or not, and its offsets and blur in px (NaN when computed). A
 *  `var()` followed by another length is itself a length; one at the end is the colour. */
type Layer = { at: number; inset: boolean; x: number; y: number; blur: number }
function shadowLayers(value: string, allInset = false): Layer[] {
  return splitTop(value, ',').map(({ at, text }) => {
    const toks = splitTop(text, ' ').map((t) => t.text)
    const lengths: number[] = []
    toks.forEach((t, i) => {
      const n = lengthOf(t)
      if (n !== null) lengths.push(n)
      else if (/^var\(/.test(t) && toks.slice(i + 1).some((u) => lengthOf(u) !== null)) lengths.push(NaN)
    })
    return { at, inset: allInset || toks.includes('inset'), x: lengths[0] ?? 0, y: lengths[1] ?? 0, blur: lengths[2] ?? 0 }
  })
}
const nonZero = (v: number) => Number.isNaN(v) || v !== 0
/** A shadow layer that draws ONE line: exactly one offset non-zero, 2px or more (or computed,
 *  or any size when `anySize`), and — for an outer shadow — no blur. */
const shadowLine = (l: Layer, anySize = false) => {
  if (nonZero(l.x) === nonZero(l.y)) return false
  const off = nonZero(l.x) ? l.x : l.y
  return (anySize || Number.isNaN(off) || Math.abs(off) >= 2) && (l.inset || l.blur === 0)
}
/** A border shorthand's width in any order (`2px solid`, `solid 2px`, `thick solid`); a style
 *  alone is `medium`, 3px. NaN when computed, null when nothing can be read. */
function shorthandWidth(value: string): number | null {
  if (value.includes('${')) return null
  let width: number | null = null
  let styled = false
  for (const { text } of splitTop(value.replace(/!important/g, ''), ' ')) {
    if (/^(?:none|hidden)$/.test(text)) return 0
    const n = lengthOf(text)
    if (n !== null) width = n
    else if (/^(?:solid|dashed|dotted|double|groove|ridge|inset|outset)$/.test(text)) styled = true
  }
  return width ?? (styled ? 3 : null)
}
/** The four widths a `border-width` value sets, top-right-bottom-left (two for block/inline). */
function expand(values: number[], axis?: string): Partial<Record<Side, number>> {
  const [a, b = a, c = a, d = b] = values
  if (axis === 'block' || axis === 'Block') return { t: a, b: b }
  if (axis === 'inline' || axis === 'Inline') return { l: a, r: b }
  return { t: a, r: b, b: c, l: d }
}
/** Widths that draw exactly one side, 2px or more (or computed). */
const oneWide = (w: Partial<Record<Side, number>>) => {
  const on = Object.values(w).filter((n) => n === undefined || nonZero(n))
  return on.length === 1 && (Number.isNaN(on[0]!) || on[0]! >= 2)
}
/** A background sized into a line: one dimension 6px or thinner, the other not. */
function sizedIntoLine(value: string): boolean {
  const dims = splitTop(splitTop(value, ',')[0]?.text ?? '', ' ').slice(0, 2).map(({ text }) => {
    const n = lengthOf(text)
    return n !== null && n > 0 && n <= 6
  })
  return dims.length === 1 ? dims[0]! : dims.length === 2 && dims[0] !== dims[1]
}

/* ── a class string, read as a box ─────────────────────────────────────────────────────────── */

type Side = 't' | 'r' | 'b' | 'l'
const ALL: Side[] = ['t', 'r', 'b', 'l']
const SIDES: Record<string, Side[]> = { '': ALL, x: ['l', 'r'], y: ['t', 'b'], t: ['t'], r: ['r'], b: ['b'], l: ['l'], s: ['l'], e: ['r'], is: ['l'], ie: ['r'], bs: ['t'], be: ['b'] }

/** One class token: where it sits, its variant chain, and its utility (`md:hover:border-b-2!`
 *  → [md, hover], `border-b-2`). */
type Tok = { at: number; chain: string[]; u: string }
function classTokens(text: string, at: number): Tok[] {
  const out: Tok[] = []
  for (const m of text.matchAll(/[^\s'"`]+/g)) {
    const parts: string[] = []
    let depth = 0
    let from = 0
    for (let i = 0; i < m[0].length; i++) {
      const c = m[0][i]
      if (c === '[' || c === '(') depth++
      else if (c === ']' || c === ')') depth--
      else if (c === ':' && depth === 0) {
        parts.push(m[0].slice(from, i))
        from = i + 1
      }
    }
    out.push({ at: at + m.index!, chain: parts, u: m[0].slice(from).replace(/^!|!$/g, '') })
  }
  return out
}

/** What one border utility does: the sides it reaches, and a width, a colour or `none`.
 *  `tier` is Tailwind's order — all sides, then an axis, then one side — so `border-t-0`
 *  beats `border-2` wherever it sits in the string. */
type Edge = { at: number; sides: Side[]; tier: number; width?: number; ink?: string; none?: true }
function edgeOf(t: Tok): Edge | null {
  const m = /^border(?:-(bs|be|is|ie|x|y|t|r|b|l|s|e))?(?:-(.+))?$/.exec(t.u)
  if (!m) return null
  const key = m[1] ?? ''
  const v = m[2]
  const e = { at: t.at, sides: SIDES[key]!, tier: key === '' ? 0 : key === 'x' || key === 'y' ? 1 : 2 }
  if (v === undefined) return { ...e, width: 1 }
  if (/^\d*\.?\d+$/.test(v)) return { ...e, width: Number(v) }
  const arb = /^\[(.*)\]$|^\((.*)\)$/.exec(v)
  if (arb) {
    const inner = (arb[1] ?? arb[2]!).replace(/_/g, ' ')
    if (inner.startsWith('length:')) return { ...e, width: lengthOf(inner.slice(7), true) ?? NaN }
    const w = inner.startsWith('color:') ? null : lengthOf(inner)
    return w === null ? { ...e, ink: v } : { ...e, width: w }
  }
  if (key === '' && /^(?:spacing|collapse|separate|solid|dashed|dotted|double)(?:-|$)/.test(v)) return null
  if (key === '' && /^(?:none|hidden)$/.test(v)) return { ...e, none: true }
  return { ...e, ink: v }
}

type Box = Record<Side, { w: number; ink: string; at: number }>
/** Layers applied in order (the element's own classes, then a variant's); within a layer, by tier. */
function boxOf(layers: Edge[][]): Box {
  const box = Object.fromEntries(ALL.map((s) => [s, { w: 0, ink: '', at: -1 }])) as Box
  for (const layer of layers) {
    for (const e of [...layer].sort((a, b) => a.tier - b.tier)) {
      for (const s of e.sides) {
        if (e.none) box[s] = { ...box[s], w: 0 }
        if (e.width !== undefined) box[s] = { ...box[s], w: e.width, at: e.at }
        if (e.ink !== undefined) box[s] = { ...box[s], ink: e.ink }
      }
    }
  }
  return box
}
const clearInk = (ink: string) => ink === 'transparent' || /\/0$/.test(ink)
/** The sides a box actually draws: a width above zero (or computed) in a colour you can see. */
const drawn = (b: Box) => ALL.filter((s) => nonZero(b[s].w) && !clearInk(b[s].ink))

/** R2/R3 on one class string: each variant chain is read on top of what the element already
 *  has, and a chain that leaves exactly one side drawn is a line — behind a state at any
 *  width, on a pseudo-element at any width (R3), and otherwise at 2px or more. */
function boxLines(toks: Tok[], push: (rule: Rule, at: number, len: number, what: string) => void) {
  const groups = new Map<string, { chain: string[]; edges: Edge[] }>()
  for (const t of toks) {
    const e = edgeOf(t)
    if (!e) continue
    const k = t.chain.join(':')
    if (!groups.has(k)) groups.set(k, { chain: t.chain, edges: [] })
    groups.get(k)!.edges.push(e)
  }
  const layer = (chain: string[]) => groups.get(chain.join(':'))?.edges ?? []
  for (const { chain, edges } of groups.values()) {
    const other = chain.some(isOther)
    const pseudo = chain.some(isPseudo)
    const state = chain.some(isState)
    const rest = chain.filter((s) => !isState(s))
    const layers: Edge[][] = []
    if (chain.length && !other && !pseudo) layers.push(layer([]))
    if (rest.length && rest.length < chain.length) layers.push(layer(rest))
    layers.push(edges)
    const box = boxOf(layers)
    const on = drawn(box)
    if (on.length !== 1) continue
    const w = box[on[0]!].w
    const at = edges.find((e) => e.sides.includes(on[0]!))?.at ?? edges[0]!.at
    const tok = toks.find((t) => t.at === at)!
    const what = `${[...tok.chain, tok.u].join(':')}  (${chain.join(':') || 'no variant'} leaves one side drawn: ${on[0]}, ${Number.isNaN(w) ? 'a computed width' : `${w}px`})`
    if (pseudo) push('R3', at, tok.u.length, `${what} — a pseudo-element line`)
    else if (state) push('R2', at, tok.u.length, `${what} — a line behind a state`)
    else if (Number.isNaN(w) || w >= 2) push('R2', at, tok.u.length, what)
  }
}

/* ── R6 · a line drawn as a marker, in normal flow ──────────────────────────────────────────── */

/** A fixed size on one axis: `h-px`, `w-4`, `size-1.5`, `h-[2px]`, `w-[0.75rem]`. Fluid ones
 *  (`w-full`, `w-1/2`, `flex-1`, `h-[calc(…)]`) are not fixed and never make a marker. */
const DIM = /^(h|w|size)-(px|\d*\.?\d+|\[[^\]]+\])$/
function dimOf(u: string): { axis: 'h' | 'w' | 'size'; px: number } | null {
  const m = DIM.exec(u)
  if (!m) return null
  const v = m[2]!
  const n = v === 'px' ? 1 : v.startsWith('[') ? lengthOf(v.slice(1, -1).replace(/^length:/, '')) : Number(v) * 4
  return n === null || Number.isNaN(n) ? null : { axis: m[1] as 'h' | 'w' | 'size', px: n }
}
/** A background utility that paints (a colour, a gradient, an image) — not one that only
 *  places, sizes, clips or clears one. */
const PAINT = /^bg-(?!(?:transparent|none|auto|cover|contain|fixed|local|scroll|center|no-repeat)$|(?:clip|origin|repeat|blend|size|position|top|bottom|left|right)(?:-|$)|\[(?:length|position|size):)/
/** A box 6px or thinner on one axis and at least twice that on the other: a dash, a tick, a
 *  rule — never a dot, which is square (`size-1.5 rounded-full`). */
const markerShape = (h: number, w: number) => {
  const thin = Math.min(h, w)
  return thin > 0 && thin <= 6 && Math.max(h, w) >= 2 * thin
}
const R6_WHAT = 'a line used as a marker; a marker is a dot (size-1.5 rounded-full)'

/** R6 on one class string: per variant chain (read over the element's own classes), a fixed
 *  height and width that make a line, filled — by a `bg-` utility, or by `painted()` (the
 *  element's own `style` background, for a swatch whose colour is data). Pseudo-elements and
 *  absolutely placed boxes are R3's. */
function markerLines(toks: Tok[], push: (rule: Rule, at: number, len: number, what: string) => void, painted: () => boolean) {
  if (toks.some((t) => !t.chain.length && /^(?:absolute|fixed)$/.test(t.u))) return
  const chains = new Map<string, string[]>([['', []]])
  for (const t of toks) if (t.chain.length && !t.chain.some(isPseudo) && !t.chain.some(isOther)) chains.set(t.chain.join(':'), t.chain)
  for (const [key, chain] of chains) {
    const mine = toks.filter((t) => (t.chain.length === 0 || t.chain.join(':') === key) && !t.chain.some(isPseudo))
    let h: { px: number; at: number; u: string } | null = null
    let w: { px: number; at: number; u: string } | null = null
    for (const t of [...mine.filter((x) => !x.chain.length), ...mine.filter((x) => x.chain.length)]) {
      const d = dimOf(t.u)
      if (!d) continue
      if (d.axis !== 'w') h = { px: d.px, at: t.at, u: t.u }
      if (d.axis !== 'h') w = { px: d.px, at: t.at, u: t.u }
    }
    if (!h || !w || !markerShape(h.px, w.px)) continue
    if (!mine.some((t) => PAINT.test(t.u)) && !painted()) continue
    const thin = h.px <= w.px ? h : w
    push('R6', thin.at, thin.u.length, `${[...chain, thin.u].join(':')}  (${h.u} ${w.u}: ${w.px}×${h.px}px, filled, in normal flow — ${R6_WHAT})`)
  }
}

/** The JSX opening tag a literal sits in (its attributes), or '' when it sits in none. */
function tagAround(T: string, inString: Uint8Array, at: number, end: number): string {
  let s = at - 1
  for (let depth = 0; s >= 0; s--) {
    if (inString[s]) continue
    const c = T[s]!
    if (c === '}') depth++
    else if (c === '{') depth = Math.max(0, depth - 1)
    else if (depth === 0 && c === '>') return ''
    else if (depth === 0 && c === '<' && /[A-Za-z]/.test(T[s + 1] ?? '')) break
  }
  if (s < 0) return ''
  let e = end
  for (let depth = 0; e < T.length; e++) {
    if (inString[e]) continue
    const c = T[e]!
    if (c === '{') depth++
    else if (c === '}') depth--
    else if (depth === 0 && c === '>') break
  }
  return T.slice(s, e + 1)
}
const STYLE_PAINT = /\bstyle\s*=\s*\{\{[^}]*?\bbackground(?:Color|Image)?\s*:/

/** A condition that is a POSITION, not a state: the last row loses its divider. */
const POSITIONAL = /\b(?:is)?(?:last|first|odd|even)\b|\b(?:i|j|k|idx|index)\s*(?:[<>]=?|[!=]==?)|\.length\b|\bcount\b/i

/* ── the scan ──────────────────────────────────────────────────────────────────────────────── */

type Rule = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6'
type Finding = { rule: Rule; line: number; index: number; end: number; what: string }

const lineAt = (T: string, index: number) => {
  let line = 1
  for (let i = 0; i < index; i++) if (T[i] === '\n') line++
  return line
}

/** Every string and template literal in lexed source, a template with its `${…}` holes kept in
 *  its text (so `absolute w-px ${done ? 'bg-primary' : 'bg-border'}` is ONE class string) and
 *  their spans listed. A literal nested in a hole is also returned on its own. */
type Lit = { at: number; text: string; holes: [number, number][] }
function literals(T: string, inString: Uint8Array): Lit[] {
  const out: Lit[] = []
  const closers = new Set<number>()
  for (let i = 0; i < T.length; i++) {
    if (!inString[i] || (i > 0 && inString[i - 1]) || closers.has(i)) continue
    const q = T[i]
    if (q !== '"' && q !== "'" && q !== '`') continue
    const holes: [number, number][] = []
    let k = i + 1
    if (q !== '`') {
      while (k < T.length && inString[k]) k++
    } else {
      while (k < T.length) {
        if (inString[k]) {
          if (T[k] === '\\') k += 2
          else if (T[k] === '`') {
            closers.add(k)
            k++
            break
          } else k++
          continue
        }
        const from = k
        let depth = 0
        for (; k < T.length; k++) {
          if (inString[k]) continue
          if (T[k] === '{') depth++
          else if (T[k] === '}' && --depth === 0) {
            k++
            break
          }
        }
        holes.push([from - i, k - i])
      }
    }
    out.push({ at: i, text: T.slice(i, k), holes })
  }
  return out
}
/** A literal's own text: its holes and its quotes blanked, offsets kept. */
const ownText = (lit: Lit) => {
  const chars = lit.text.split('')
  for (const [a, b] of lit.holes) for (let k = a; k < b; k++) if (chars[k] !== '\n') chars[k] = ' '
  return chars.join('').replace(/['"`]/g, ' ')
}

/** R2's conditional line: a literal that is one branch of `c ? '…' : '…'`, `c && '…'` or
 *  `cn({ '…': c })`, read on top of the template around it, that draws a one-sided line the
 *  other branch does not (or paints the same one a different colour) — unless `c` is a
 *  position. */
function conditionalLines(T: string, inString: Uint8Array, lits: Lit[], push: (rule: Rule, at: number, len: number, what: string) => void) {
  const byAt = new Map(lits.map((l) => [l.at, l]))
  const codeBefore = (i: number) => {
    let k = i - 1
    while (k >= 0 && !inString[k] && /\s/.test(T[k]!)) k--
    return k
  }
  const codeAfter = (i: number) => {
    let k = i
    while (k < T.length && !inString[k] && /\s/.test(T[k]!)) k++
    return k
  }
  /** The condition in front of an operator at `p`, back to the enclosing bracket or separator. */
  const conditionBefore = (p: number) => {
    let k = p - 1
    for (let depth = 0; k >= 0 && p - k < 200; k--) {
      if (inString[k]) continue
      const c = T[k]!
      if (c === ')' || c === ']' || c === '}') depth++
      else if (c === '(' || c === '[' || c === '{') {
        if (depth === 0) break
        depth--
      } else if (depth === 0 && (c === ',' || c === ';' || c === '?' || (c === ':' && T[k - 1] !== ':'))) break
      else if (depth === 0 && ((c === '&' && T[k - 1] === '&') || (c === '|' && T[k - 1] === '|'))) break
      else if (depth === 0 && c === '=' && !/[=!<>]/.test(T[k - 1]!) && !/[=>]/.test(T[k + 1]!)) break
    }
    return T.slice(k + 1, p)
  }
  const around = (lit: Lit) => {
    let best: Lit | undefined
    for (const t of lits) {
      if (t === lit || T[t.at] !== '`' || !(t.at < lit.at && lit.at < t.at + t.text.length)) continue
      if (!t.holes.some(([a, b]) => t.at + a <= lit.at && lit.at < t.at + b)) continue
      if (!best || t.at > best.at) best = t
    }
    return best
  }
  const base = (toks: Tok[]) => toks.filter((t) => t.chain.length === 0).map(edgeOf).filter((e): e is Edge => e !== null)

  for (const lit of lits) {
    const end = lit.at + lit.text.length
    const p = codeBefore(lit.at)
    const n = codeAfter(end)
    let other: Lit | null | undefined
    let cond: string | undefined
    if (T[p] === '?' && T[p - 1] !== '?') {
      cond = conditionBefore(p)
      if (T[n] !== ':') continue
      const q = codeAfter(n + 1)
      other = byAt.get(q) ?? null
    } else if (T[p] === '&' && T[p - 1] === '&') {
      cond = conditionBefore(p - 1)
      other = null
    } else if ((T[p] === '{' || T[p] === ',') && T[n] === ':' && T[n + 1] !== ':') {
      let k = n + 1
      for (let depth = 0; k < T.length; k++) {
        if (inString[k]) continue
        if (T[k] === '(' || T[k] === '[' || T[k] === '{') depth++
        else if (T[k] === ')' || T[k] === ']') depth--
        else if (T[k] === '}' && depth-- === 0) break
        else if (T[k] === ',' && depth === 0) break
      }
      cond = T.slice(n + 1, k)
      other = null
    } else continue
    const mine = classTokens(ownText(lit), lit.at)
    const mineEdges = base(mine)
    if (!mineEdges.length && !(other && base(classTokens(ownText(other), other.at)).length)) continue
    const tpl = around(lit)
    const under = tpl ? base(classTokens(ownText(tpl), tpl.at)) : []
    const A = boxOf([under, mineEdges])
    const B = boxOf([under, other ? base(classTokens(ownText(other), other.at)) : []])
    const onA = drawn(A)
    const onB = drawn(B)
    const lineIn = (x: Side[], y: Side[]) => x.length === 1 && !y.includes(x[0]!)
    const repainted = onA.length === 1 && onB.length === 1 && onA[0] === onB[0] && A[onA[0]!].ink !== B[onB[0]!].ink
    if (!(lineIn(onA, onB) || lineIn(onB, onA) || repainted) || POSITIONAL.test(cond)) continue
    push('R2', lit.at, lit.text.length, `${lit.text.replace(/\s+/g, ' ').slice(0, 60)}  (only one branch of \`${cond.trim().slice(0, 40)} ? …\` draws this line)`)
  }
}

/** A stylesheet's rules, nested selectors resolved, each with its own declarations. */
type CssRule = { selector: string; decls: { prop: string; value: string; at: number }[] }
function cssRules(T: string): CssRule[] {
  const out: CssRule[] = []
  const stack: CssRule[] = []
  let seg = 0
  for (let i = 0; i < T.length; i++) {
    const ch = T[i]
    if (ch === '{') {
      const sel = T.slice(seg, i).trim()
      const parent = stack[stack.length - 1]
      const nested = parent && !parent.selector.startsWith('@') && !sel.startsWith('@')
      const rule: CssRule = { selector: nested ? (sel.includes('&') ? sel.replace(/&/g, parent.selector) : `${parent.selector} ${sel}`) : sel, decls: [] }
      stack.push(rule)
      out.push(rule)
      seg = i + 1
    } else if (ch === ';' || ch === '}') {
      const decl = T.slice(seg, i)
      const m = /^\s*(@apply|[\w-]+)\s*(?::|(?=\s))\s*([\s\S]*?)\s*$/.exec(decl)
      if (m && stack.length && (m[1] === '@apply' || decl.includes(':'))) stack[stack.length - 1]!.decls.push({ prop: m[1]!, value: m[2]!, at: seg + decl.indexOf(m[1]!) })
      if (ch === '}') stack.pop()
      seg = i + 1
    }
  }
  return out
}
const CSS_SIDES: Record<string, Side[]> = { top: ['t'], right: ['r'], bottom: ['b'], left: ['l'], 'block-start': ['t'], 'block-end': ['b'], 'inline-start': ['l'], 'inline-end': ['r'], block: ['t', 'b'], inline: ['l', 'r'] }
const STATE_SELECTOR = /:(?:hover|focus(?:-visible|-within)?|active|checked|target|visited|open|popover-open|has\()|\[(?:open|aria-|data-)/
/** One rule's box: its `@apply` classes, then its declarations in order. */
function cssBox(rule: CssRule): Box {
  const applied: Edge[] = []
  const own: Edge[] = []
  const at = (d: { at: number }) => ({ at: d.at, tier: 0 })
  for (const d of rule.decls) {
    const v = d.value.replace(/!important/g, '').trim()
    if (d.prop === '@apply') {
      for (const t of classTokens(v, d.at)) if (!t.chain.length) applied.push(...[edgeOf(t)].filter((e): e is Edge => e !== null))
      continue
    }
    const m = /^border(?:-(top|right|bottom|left|block-start|block-end|inline-start|inline-end|block|inline))?(?:-(width|color|style))?$/.exec(d.prop)
    if (!m) continue
    const sides = m[1] ? CSS_SIDES[m[1]]! : ALL
    const values = splitTop(v, ' ').map((x) => x.text)
    const per = (xs: string[]): string[] => {
      if (m[1] === 'block' || m[1] === 'inline') return [xs[0]!, xs[1] ?? xs[0]!]
      if (m[1]) return [xs[0]!]
      const [a, b = a, c = a, e = b] = xs
      return [a!, b!, c!, e!]
    }
    const order: Side[] = m[1] === 'block' ? ['t', 'b'] : m[1] === 'inline' ? ['l', 'r'] : m[1] ? sides : ['t', 'r', 'b', 'l']
    if (!m[2]) {
      const w = shorthandWidth(v)
      const ink = values.find((x) => lengthOf(x) === null && !/^(?:none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)$/.test(x))
      own.push({ ...at(d), sides, ...(w === null ? {} : { width: w }), ...(ink ? { ink } : {}) })
    } else if (values.length) {
      per(values).forEach((x, i) => {
        const s = [order[i]!]
        if (m[2] === 'width') own.push({ ...at(d), sides: s, width: lengthOf(x, true) ?? NaN })
        else if (m[2] === 'color') own.push({ ...at(d), sides: s, ink: x })
        else if (/^(?:none|hidden)$/.test(x)) own.push({ ...at(d), sides: s, none: true })
      })
    }
  }
  return boxOf([applied, own])
}

/** R1–R4 and R6 in one source, before LINE_ALLOWANCES. */
function scan(source: string, css = false): Finding[] {
  const { text: T, inString } = lex(source, css)
  const out: Finding[] = []
  const push = (rule: Rule, index: number, length: number, what: string) => {
    if (!out.some((f) => f.rule === rule && f.index === index)) out.push({ rule, line: lineAt(T, index), index, end: index + length, what })
  }
  const each = (re: RegExp, rule: Rule, keep: (m: RegExpMatchArray) => boolean = () => true) => {
    for (const m of T.matchAll(re)) if (keep(m)) push(rule, m.index!, m[0].length, m[0].trim())
  }
  /** Each value a pattern captures, at its own place in the text. */
  const values = (re: RegExp, group: number, test: (value: string, m: RegExpMatchArray) => { at: number; len: number; what: string }[]) => {
    for (const m of T.matchAll(re)) {
      const v = m[group]
      if (v === undefined) continue
      const from = m.index! + m[0].lastIndexOf(v)
      for (const f of test(v, m)) push('R2', from + f.at, f.len, f.what)
    }
  }

  /* R1 · a text underline */
  each(R1_CLASS, 'R1')
  each(R1_ARBITRARY, 'R1')
  each(R1_CSS, 'R1')
  each(R1_CSS_STYLING, 'R1')
  if (!css) {
    each(R1_STYLE, 'R1')
    each(R1_STYLE_STYLING, 'R1')
  }

  /* R2 · a rail, by pattern */
  each(R2_WIDE, 'R2')
  each(R2_STATE, 'R2')
  each(R2_DIVIDE, 'R2')
  each(R2_BORDER_IMAGE, 'R2')
  for (const m of T.matchAll(R2_SHADOW_CLASS)) {
    const state = behindState(m[1]!)
    for (const l of shadowLayers(m[3]!.replace(/_/g, ' '), m[2] === 'inset-shadow')) {
      const inset = l.inset && m[2] !== 'drop-shadow'
      if ((state && inset) || shadowLine({ ...l, inset }, state)) push('R2', m.index!, m[0].length, m[0])
    }
  }
  each(R2_INSET_CSS, 'R2', (m) => shadowLine({ at: 0, inset: true, x: px(m[1]!, m[2]), y: px(m[3]!, m[4]), blur: 0 }))
  const shadowFindings = (v: string, allInset = false) =>
    shadowLayers(v, allInset)
      .filter((l) => shadowLine(l))
      .map((l) => ({ at: l.at, len: v.length - l.at, what: `${v.slice(l.at).split(',')[0]!.trim()}  (a shadow that draws one line)` }))
  values(R2_SHADOW_CSS, 1, (v) => shadowFindings(v))
  values(R2_DROP_SHADOW_FN, 1, (v) => shadowFindings(v))
  values(R2_SIDE_CSS, 2, (v, m) => {
    const w = m[1] ? lengthOf(v, true) : shorthandWidth(v)
    return w !== null && (Number.isNaN(w) || w > 1) ? [{ at: 0, len: v.length, what: `${m[0].trim()}  (one side, ${Number.isNaN(w) ? 'a computed width' : `${w}px`})` }] : []
  })
  values(R2_WIDTHS_CSS, 2, (v, m) => {
    const ws = splitTop(v.replace(/!important/g, ''), ' ').map((x) => lengthOf(x.text, true) ?? NaN)
    return ws.length && oneWide(expand(ws, m[1])) ? [{ at: 0, len: v.length, what: `${m[0].trim()}  (one side drawn)` }] : []
  })
  if (!css) {
    /* a one-side width property: a `var()` or `calc()` here can only be a length, so it counts as computed (debt #43a) */
    each(R2_WIDTH_STYLE, 'R2', (m) => {
      const w = lengthOf(m[1]!, true)
      return w !== null && (Number.isNaN(w) || w > 1)
    })
    values(R2_SHADOW_STYLE, 2, (v) => shadowFindings(v))
    for (const m of T.matchAll(R2_SIDE_STYLE)) {
      const w = m[3] !== undefined ? Number(m[3]) : shorthandWidth(m[2]!)
      if (w !== null && (Number.isNaN(w) || w > 1)) push('R2', m.index!, m[0].length, `${m[0].trim()}  (one side, ${Number.isNaN(w) ? 'a computed width' : `${w}px`})`)
    }
    values(R2_WIDTHS_STYLE, 3, (v, m) => {
      const ws = splitTop(v, ' ').map((x) => lengthOf(x.text, true) ?? NaN)
      return ws.length && oneWide(expand(ws, m[1])) ? [{ at: 0, len: v.length, what: `${m[0].trim()}  (one side drawn)` }] : []
    })
  }

  /* R3 · a background sized into a line */
  for (const re of css ? [R3_BG_SIZE_CLASS, R3_BG_SIZE_CSS, R3_BG_SHORTHAND_CSS] : [R3_BG_SIZE_CLASS, R3_BG_SIZE_CSS, R3_BG_SIZE_STYLE, R3_BG_SHORTHAND_CSS, R3_BG_SHORTHAND_STYLE]) {
    for (const m of T.matchAll(re)) {
      const v = (re === R3_BG_SIZE_STYLE || re === R3_BG_SHORTHAND_STYLE ? m[2] : m[1] ?? m[2])!
      if (sizedIntoLine(re === R3_BG_SIZE_CLASS ? v.replace(/_/g, ' ') : v)) push('R3', m.index!, m[0].length, `${m[0].trim()}  (a background sized into a line)`)
    }
  }

  if (css) {
    /* R2/R3 · each stylesheet rule read whole */
    for (const rule of cssRules(T)) {
      const at = rule.decls[0]?.at ?? 0
      const state = STATE_SELECTOR.test(rule.selector)
      const box = cssBox(rule)
      const on = drawn(box)
      const w = on.length === 1 ? box[on[0]!].w : 0
      if (on.length === 1 && (state || Number.isNaN(w) || w >= 2)) {
        push('R2', at, 1, `${rule.selector} { … }  (draws one side, ${on[0]}${state ? ', behind a state' : `, ${w}px`})`)
      }
      const get = (p: RegExp) => rule.decls.filter((d) => p.test(d.prop)).map((d) => d.value.replace(/!important/g, '').trim())
      const thin = get(/^(?:height|width|block-size|inline-size)$/).some((v) => {
        const n = lengthOf(v)
        return n !== null && n > 0 && n <= 6
      })
      const filled = get(/^background(?:-color|-image)?$/).some((v) => !/^(?:none|transparent)$/.test(v))
      const placed = /::?(?:before|after)\b/.test(rule.selector) || get(/^position$/).some((v) => /^(?:absolute|fixed)$/.test(v))
      if (thin && filled && placed) push('R3', at, 1, `${rule.selector} { … }  (a thin box with a background)`)
      /* R6 · the same box in normal flow, 6px or thinner on one axis and twice that on the other */
      const fixed = (p: RegExp) => get(p).map((v) => lengthOf(v)).find((n): n is number => n !== null && !Number.isNaN(n)) ?? null
      const hh = fixed(/^(?:height|block-size)$/)
      const ww = fixed(/^(?:width|inline-size)$/)
      if (!placed && filled && hh !== null && ww !== null && markerShape(hh, ww)) push('R6', at, 1, `${rule.selector} { … }  (${ww}×${hh}px, filled, in normal flow — ${R6_WHAT})`)
      for (const d of rule.decls) {
        if (d.prop !== '@apply') continue
        const toks = classTokens(d.value, d.at)
        boxLines(toks, push)
        if (!placed) markerLines(toks, push, () => false)
      }
    }
    return out.sort((a, b) => a.index - b.index)
  }

  const lits = literals(T, inString)
  for (const lit of lits) {
    /* R3 · a drawn bar, judged per class string */
    const thinPseudo = [...lit.text.matchAll(R3_PSEUDO_THIN)].filter((m) => behindPseudo(m[1]!) && thinPx(m[2]!))
    if (thinPseudo.length && [...lit.text.matchAll(R3_PSEUDO_FILL)].some((m) => behindPseudo(m[1]!))) {
      for (const m of thinPseudo) push('R3', lit.at + m.index!, m[0].length, `${m[0]}  (a pseudo-element bar)`)
    }
    if (R3_ABSOLUTE.test(lit.text) && R3_BAR_FILL.test(lit.text)) {
      for (const m of lit.text.matchAll(R3_BAR_THIN)) {
        if (thinPx(m[1]!)) push('R3', lit.at + m.index!, m[0].length, `${m[0]}  (an absolute bar: ${lit.text.replace(/\s+/g, ' ').slice(0, 80)})`)
      }
    }
    /* R2/R3 · the class string read as a box */
    const toks = classTokens(ownText(lit), lit.at)
    boxLines(toks, push)
    /* R6 · a line drawn as a marker, in normal flow */
    markerLines(toks, push, () => STYLE_PAINT.test(tagAround(T, inString, lit.at, lit.at + lit.text.length)))
    /* R2/R3 · a Tailwind ARBITRARY PROPERTY is a stylesheet declaration in a class: `[border-bottom:2px_solid_red]`,
       `[box-shadow:inset_0_-2px_0_red]`, `hover:[border-bottom:1px_solid]`. Read it as the rule it generates
       (behind a state selector when a state variant leads it) and let the stylesheet reading judge it (debt #43a). */
    for (const t of toks) {
      const m = /^\[([a-z-]+):(.+)\]$/.exec(t.u)
      if (!m || t.u.includes('&')) continue
      const sel = t.chain.some(isState) ? '.x:hover' : t.chain.some(isPseudo) ? '.x::after' : '.x'
      for (const f of scan(`${sel} { ${m[1]}: ${m[2]!.replace(/_/g, ' ')}; }`, true)) {
        if (f.rule !== 'R1') push(f.rule, t.at, t.u.length, `${[...t.chain, t.u].join(':')}  (an arbitrary property: ${f.what})`)
      }
    }
  }
  /* R2 · a line only one branch of a condition draws */
  conditionalLines(T, inString, lits, push)

  /* R4 · asking the catalog for one */
  each(R4_VARIANT, 'R4', (m) => !inString[m.index!])
  /* …and the word as one branch of an expression: `variant={on ? 'link' : 'ghost'}`,
     `variant: cond && 'line'`, `variant={cn(…, 'link')}` (debt #43a). Every string literal inside
     the value that is exactly `link` or `line` is one. */
  for (const m of T.matchAll(R4_VARIANT_EXPR)) {
    if (inString[m.index!]) continue
    const open = m.index! + m[0].length
    let end = open
    for (let depth = 0; end < T.length; end++) {
      if (inString[end]) continue
      const c = T[end]!
      if (c === '(' || c === '[' || c === '{') depth++
      else if (c === ')' || c === ']' || c === '}') {
        if (depth === 0) break
        depth--
      } else if (depth === 0 && (m[1] === ':' ? c === ',' || c === ';' || c === '\n' : false)) break
    }
    for (const l of lits) {
      if (l.at >= open && l.at < end && /^['"`](?:link|line)['"`]$/.test(l.text)) push('R4', l.at, l.text.length, `variant … ${l.text}  (a catalog variant that draws a line, as one branch of an expression)`)
    }
  }
  for (const m of T.matchAll(HOLDER_OPEN)) {
    if (inString[m.index!]) continue
    let k = m.index! + m[0].length
    for (let depth = 0; k < T.length; k++) {
      if (inString[k]) continue
      if (T[k] === '{') depth++
      else if (T[k] === '}') depth--
      else if (T[k] === '>' && depth === 0) break
    }
    if (T[k - 1] === '/') continue
    const tags = new RegExp(`<${m[1]}\\b|</${m[1]}>`, 'g')
    tags.lastIndex = k
    let close = T.length
    for (let depth = 1, t = tags.exec(T); t; t = tags.exec(T)) {
      if (inString[t.index]) continue
      depth += t[0].startsWith('</') ? -1 : 1
      if (depth === 0) {
        close = t.index
        break
      }
    }
    const body = T.slice(k, close)
    for (const l of body.matchAll(LINK_OPEN)) {
      if (!inString[k + l.index!]) push('R4', k + l.index!, l[0].length, `${l[0]} inside <${m[1]}>, which underlines it`)
    }
  }

  return out.sort((a, b) => a.index - b.index)
}

/** R5 — a stylesheet's rules that name an `a` element and decorate it. A nested `&…` rule
 *  inherits its parent's selector. */
const A_ELEMENT = /(?:^|[\s>+~(,])a(?=$|[\s.:#[>+~),])/
function r5(source: string): Finding[] {
  const T = lex(source, true).text
  const out: Finding[] = []
  const stack: { names: boolean }[] = []
  let seg = 0
  for (let i = 0; i < T.length; i++) {
    const ch = T[i]
    if (ch === '{') {
      const sel = T.slice(seg, i).trim()
      const parent = stack[stack.length - 1]
      stack.push({ names: sel.split(',').some((s) => A_ELEMENT.test(s.trim())) || (sel.includes('&') && !!parent?.names) })
      seg = i + 1
    } else if (ch === ';' || ch === '}') {
      const decl = T.slice(seg, i)
      const at = seg + (decl.length - decl.trimStart().length)
      if (stack[stack.length - 1]?.names) {
        const td = /^\s*text-decoration(?:-line)?\s*:\s*([\s\S]*)$/.exec(decl)
        if (td && td[1]!.replace(/!important/, '').trim() !== 'none') out.push({ rule: 'R5', line: lineAt(T, at), index: at, end: at + decl.trim().length, what: decl.trim() })
        const apply = /^\s*@apply\b([\s\S]*)$/.exec(decl)
        if (apply && /(?<![\w-])(?:[\w-]+:)*(?:underline|overline)(?![\w-])/.test(apply[1]!)) out.push({ rule: 'R5', line: lineAt(T, at), index: at, end: at + decl.trim().length, what: decl.trim() })
      }
      if (ch === '}') stack.pop()
      seg = i + 1
    }
  }
  return out
}

/* ── the tree ──────────────────────────────────────────────────────────────────────────────── */

/** Lines that mark nothing — each a fragment that occurs ONCE in its file (lexed, comments
 *  blanked), excusing only the findings inside that one span, and why. */
const LINE_ALLOWANCES: { file: string; fragment: string; why: string }[] = [
  {
    file: 'components/app/stepper.tsx',
    fragment: 'absolute top-6 left-[9px] h-[calc(100%-1.5rem)] w-px bg-border',
    why: "the stepper's connector: structure between two steps, one constant grey, marks nothing",
  },
  {
    /* R6 (round 4) reads it: a 1×16px grey box. It stands BETWEEN two state chips of the
       lifecycle rail, drawn after every chip but the last (a position, not a state) — the
       horizontal twin of the stepper's connector above, and marks nothing on its own. */
    file: 'components/app/timeline.tsx',
    fragment: 'mx-1 h-px w-4 bg-border',
    why: "the lifecycle rail's connector: structure between two state chips, one constant grey, marks nothing",
  },
  {
    /* W2-L4 (AM-W2-7, DESIGN-DIRECTION §0.3): the inline tracker's 8 px hairline between two
       step names — a separator in one constant grey, drawn between every pair (a position, not
       a state). The current step is the fill; the line marks nothing. */
    file: 'components/app/stepper.tsx',
    fragment: 'mx-1 h-px w-2 shrink-0 bg-border',
    why: "the inline tracker's separator: structure between two step names, one constant grey, marks nothing",
  },
  {
    /* W2-L5 (T3, AM-W2-11; added at the W2 closing gate): the transfer sheet's seven-station
       progress line. An 8 px grey hairline between two station words, drawn between every pair
       (a position, not a state) — the twin of the lifecycle rail's connector above. The current
       station is the fill; the line marks nothing. */
    file: 'components/transfers/progress-line.tsx',
    fragment: 'mx-1 h-px w-2 bg-border',
    why: "the progress line's connector: structure between two stations, one constant grey, marks nothing",
  },
]

const GLOBALS = 'app/globals.css'
const FILES = repoFiles(['app', 'components', 'lib'], ['.ts', '.tsx', '.css']).filter((f) => !f.startsWith('components/ui/'))
const SOURCES = new Map(FILES.map((f) => [f, read(f)]))
let tree: Map<string, Finding[]> | undefined
const TREE = () =>
  (tree ??= new Map(
    FILES.map((f) => {
      const css = f.endsWith('.css')
      return [f, css ? [...scan(SOURCES.get(f)!, true), ...r5(SOURCES.get(f)!)] : scan(SOURCES.get(f)!)]
    }),
  ))

function allowanceSpan(a: (typeof LINE_ALLOWANCES)[number], src: string): [number, number] | null {
  const T = lex(src, a.file.endsWith('.css')).text
  const at = T.indexOf(a.fragment)
  if (at < 0 || T.indexOf(a.fragment, at + 1) >= 0) return null
  return [at, at + a.fragment.length]
}
const excused = (file: string, src: string, f: Finding) =>
  LINE_ALLOWANCES.some((a) => {
    if (a.file !== file) return false
    const span = allowanceSpan(a, src)
    return span !== null && f.index >= span[0] && f.end <= span[1]
  })

/** What is left in the tree for these rules, as `file:line  rule what`. */
const left = (rules: Rule[], files: string[] = FILES) =>
  files.flatMap((file) =>
    (TREE().get(file) ?? [])
      .filter((f) => rules.includes(f.rule) && !excused(file, SOURCES.get(file)!, f))
      .map((f) => `${file}:${f.line}  ${f.rule} ${f.what}`),
  )

/** The rules a snippet fires (a fresh single-source scan, no allowance). */
const rulesOf = (src: string, css = false) => new Set((css ? [...scan(src, true), ...r5(src)] : scan(src)).map((f) => f.rule))

describe('no underlines, no marker lines (founder, 24 Sep 2026)', () => {
  // The whole-tree lex runs once, here, under its own budget: left to the first rule that reads
  // TREE() (R1), it took that rule past vitest's 5 s default when the perimeter files ran in
  // parallel (1.7 s alone).
  beforeAll(() => {
    TREE()
  }, 60_000)

  it('scans every .ts/.tsx/.css under app/, components/ (but ui/) and lib/', () => {
    for (const f of ['components/app/page-header.tsx', 'components/app/market-layout.tsx', 'components/app/data-table.tsx', 'components/app/bottom-bar.tsx', 'components/app/work-item.tsx', 'components/app/work-list.tsx', GLOBALS, 'lib/report/pdf.ts']) {
      expect(FILES, `${f} is scanned`).toContain(f)
    }
    expect(FILES.some((f) => f.startsWith('components/ui/')), 'components/ui/** is the catalog and is not read (rule 16)').toBe(false)
    expect(FILES.filter((f) => f.startsWith('lib/')).length, 'lib/** is read').toBeGreaterThan(50)
  })

  it('R1: no text underline — by class, arbitrary property, stylesheet or style object', () => {
    expect(left(['R1']), 'a link is weight and an arrow (<InlineLink>), never a line').toEqual([])
  })

  it('R2: no rail — no one-sided border or shadow of 2px or more, and none of any width behind a state', () => {
    expect(left(['R2']), 'selection is a solid fill; a note is a tinted box; a 1px hairline between two regions is structure').toEqual([])
  })

  it('R3: no drawn bar outside an allowance — a thin pseudo-element, absolute element or sized background', () => {
    expect(left(['R3']), 'a bar under, over or beside the current thing is a line; the current thing is a fill').toEqual([])
  })

  it('R6: no line as a marker — a fixed, filled box 6px or thinner on one axis is a dash; a marker is a dot', () => {
    expect(left(['R6']), 'a bullet, a key or a tick is a dot (size-1.5 rounded-full); a line between two regions is fluid, not a fixed dash').toEqual([])
  })

  it('R4: no catalog variant that draws a line, and no link inside a catalog part that underlines it — and the catalog still says so', () => {
    expect(left(['R4'])).toEqual([])
    /* The controls: if the catalog renames these, R4 is looking for the wrong words. */
    for (const f of ['components/ui/button.tsx', 'components/ui/badge.tsx']) {
      expect(read(f), `${f}: the link variant underlines`).toMatch(/\blink:\s*["'`][^"'`]*underline/)
    }
    const tabs = read('components/ui/tabs.tsx')
    expect(tabs, 'tabs.tsx: the line variant exists').toContain('variant=line')
    expect(tabs, 'tabs.tsx: the line variant draws an ::after bar').toContain('after:')
    expect(read('components/ui/alert.tsx')).toContain('[&_a]:underline')
    expect(read('components/ui/dialog.tsx')).toContain('[a]:underline')
    for (const f of ['components/ui/item.tsx', 'components/ui/empty.tsx']) {
      if (existsSync(join(ROOT, f))) expect(read(f), `${f}: its description underlines a child link`).toMatch(/a\]:underline/)
    }
    /* …and each part R4 names is the one that does it (the class sits in that function). */
    for (const [name, file] of HOLDERS) {
      if (!existsSync(join(ROOT, file))) continue
      const src = read(file)
      const at = src.indexOf(`function ${name}(`)
      expect(at, `${file} defines ${name}`).toBeGreaterThanOrEqual(0)
      const next = src.indexOf('\nfunction ', at + 1)
      expect(src.slice(at, next < 0 ? undefined : next), `${name} underlines a link inside it`).toMatch(/a\]:underline/)
    }
  })

  it('R5: app/globals.css decorates no link — `revert` counts, since it restores the browser underline', () => {
    expect(left(['R5'], [GLOBALS])).toEqual([])
    /* Negative control: the base link rule as it stood on 24 Sep 2026 before this round
       (app/globals.css:389, as Tailwind compiled it — `text-decoration: underline; thickness 1px;
       offset 3px; colour --border`), the hover rule beside it, the `.catalog` revert and the
       print rule. */
    const was = `@layer base {\n  a { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; @apply decoration-border; }\n}`
    expect(r5(was).map((f) => f.line), 'the old base link rule fires').toEqual([2])
    expect(r5(`table a:hover { text-decoration: underline; }`)).toHaveLength(1)
    expect(r5(`.catalog a:not(.plain) { text-decoration: revert; text-decoration-thickness: revert; }`)).toHaveLength(1)
    expect(r5(`@media print { main a { border-bottom: 0 !important; text-decoration: underline; } }`)).toHaveLength(1)
    expect(r5(`a { color: inherit; &:hover { @apply underline; } }`)).toHaveLength(1)
    expect(r5(`a, a:hover { text-decoration: none; }`)).toEqual([])
    expect(r5(`main a[href^='http']::after { content: ' (' attr(href) ')'; }`)).toEqual([])
    expect(r5(`abbr[title] { text-decoration: underline dotted; } .label::after { text-decoration: underline; }`), 'a selector that names no `a` element is R1\'s, not R5\'s').toEqual([])
  })

  it('the scan is live: every shape fires under the rule it breaks, and structure stays quiet', () => {
    const cls = (c: string) => `<div className="${c}" />`
    const style = (s: string) => `<div style={${s}} />`
    const fire: [src: string, rule: Rule, css?: boolean][] = [
      [cls('focus-visible:underline'), 'R1'],
      [cls('hover:border-b'), 'R2'],
      [cls('aria-[current=page]:border-b-foreground'), 'R2'],
      [cls('group-hover/row:underline'), 'R1'],
      [cls('data-[state=active]:shadow-[inset_0_-1px_0_var(--x)]'), 'R2'],
      [cls('[text-decoration:underline]'), 'R1'],
      [cls('border-s-4'), 'R2'],
      [cls('border-t-[3px]'), 'R2'],
      [cls('after:h-px after:bg-border'), 'R3'],
      [cls('relative after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-border'), 'R3'],
      [`<Button variant="link">x</Button>`, 'R4'],
      /* debt #43(a): the word as one branch of an expression, and a line keyed on a class. */
      [`<Button variant={active ? 'default' : 'link'}>x</Button>`, 'R4'],
      [`<Button variant={active ? "link" : "ghost"}>x</Button>`, 'R4'],
      [`<Badge variant={cn(on && 'link')} />`, 'R4'],
      [`const t = { variant: on ? 'line' : 'default', size: 'sm' }`, 'R4'],
      [`<TabsList variant={\`\${a}\` === 'x' ? 'line' : undefined} />`, 'R4'],
      [cls('[border-bottom:2px_solid_red]'), 'R2'],
      [cls('[box-shadow:inset_0_-2px_0_red]'), 'R2'],
      [cls('[border-bottom-width:2px]'), 'R2'],
      [cls('aria-[current=page]:[border-bottom:1px_solid_red]'), 'R2'],
      [cls('[background-size:100%_2px]'), 'R3'],
      [cls('[background:linear-gradient(red,red)_bottom/100%_2px_no-repeat]'), 'R3'],
      [`.x{background: linear-gradient(red,red) bottom / 100% 2px no-repeat}`, 'R3', true],
      [style(`{ background: 'linear-gradient(red,red) bottom / 100% 2px no-repeat' }`), 'R3'],
      [cls('[&.active]:border-b'), 'R2'],
      [cls('[&.is-current]:border-b-foreground'), 'R2'],
      [cls('[.is-current_&]:border-b'), 'R2'],
      [cls('border-b border-transparent [&.active]:border-foreground'), 'R2'],
      [cls('md:[&.active]:border-b'), 'R2'],
      [cls('[&.active]:shadow-[inset_0_-1px_0_var(--x)]'), 'R2'],
      [cls('[.is-current_&]:border-l'), 'R2'],
      [`const c = tabsListVariants({ variant: 'line' })`, 'R4'],
      [style(`{textDecoration:'underline'}`), 'R1'],
      [style(`{textUnderlineOffset:3}`), 'R1'],
      [style(`{boxShadow:'inset 0 -2px 0 red'}`), 'R2'],
      [style(`{borderLeftWidth:2}`), 'R2'],
      [cls('overline'), 'R1'],
      [cls('decoration-2 decoration-dotted'), 'R1'],
      [`<ItemDescription><Link href="/x">x</Link></ItemDescription>`, 'R4'],
      [`a{text-decoration:revert}`, 'R1', true],
      [`a{text-decoration:revert}`, 'R5', true],
      [`.tab{border-bottom:2px solid}`, 'R2', true],
      [`.tab[aria-selected] { box-shadow: inset 0 -2px 0 currentColor; }`, 'R2', true],
      [`.note { @apply decoration-border; }`, 'R1', true],
      /* …and the shapes this tree actually had on 24 Sep 2026. */
      [cls('shadow-[inset_0_-2px_0_var(--accent-ui)]'), 'R2'],
      [cls('shadow-[inset_2px_0_0_var(--accent-ui)]'), 'R2'],
      [cls('before:absolute before:inset-x-3 before:top-0 before:h-0.5 before:rounded-full before:bg-foreground'), 'R3'],
      [cls('plain text-primary underline-offset-2 hover:underline group-hover/row:underline'), 'R1'],
      [cls('label border-l-2 border-primary pl-2'), 'R2'],
      [cls('absolute inset-x-0 bottom-0 h-0.5 bg-foreground'), 'R3'],
      [`<i className={\`absolute left-0 w-[2px] \${on ? 'bg-foreground' : 'bg-border'}\`} />`, 'R3'],
      [`const s = { borderTopWidth: 1.5 }`, 'R2'],
      [style(`{ borderLeft: '2px solid var(--border)' }`), 'R2'],
      [`<AlertDescription>See <InlineLink href={h}>more</InlineLink></AlertDescription>`, 'R4'],
      /* …and the 28 shapes of the verifier's harness (24 Sep 2026), 21 of which slipped the first version. */
      [cls('border-y-2 border-t-transparent'), 'R2'],
      [cls('border-2 border-t-0 border-x-0 border-foreground'), 'R2'],
      [cls('shadow-[0_2px_0_0_var(--foreground)]'), 'R2'],
      [cls('inset-shadow-[0_-2px_0_var(--accent-ui)]'), 'R2'],
      [cls('relative after:absolute after:inset-x-0 after:bottom-0 after:h-0.75 after:bg-foreground'), 'R3'],
      [cls('relative after:absolute after:inset-x-0 after:bottom-0 after:h-[0.125rem] after:bg-foreground'), 'R3'],
      [cls('border-b border-transparent aria-[current=page]:border-foreground'), 'R2'],
      [cls('[&[aria-current=page]]:border-b [&[aria-current=page]]:border-foreground'), 'R2'],
      ['<a className={`px-3 ${current ? "border-b border-foreground" : ""}`} />', 'R2'],
      [cls('bg-[linear-gradient(currentColor,currentColor)] bg-[length:100%_2px] bg-bottom bg-no-repeat'), 'R3'],
      [style(`{ boxShadow: '0 2px 0 var(--foreground)' }`), 'R2'],
      [`.tab[aria-current] { border-style: solid; border-width: 0 0 2px 0; }`, 'R2', true],
      [`.tab[aria-current] { border-bottom: solid 2px currentColor; }`, 'R2', true],
      [`.tab[aria-current] { border-bottom: thick solid; }`, 'R2', true],
      [style(`{ 'text-decoration': 'underline' }`), 'R1'],
      [cls('divide-y-2 divide-foreground'), 'R2'],
      [cls('relative before:absolute before:inset-x-0 before:bottom-0 before:border-b before:border-foreground'), 'R3'],
      [`.x { text-decoration: var(--td); }`, 'R1', true],
      [`.tab { border-image: linear-gradient(red,red) 0 0 2 0 / 0 0 2px 0; }`, 'R2', true],
      [style(`{ borderBottom: 'solid 2px var(--x)' }`), 'R2'],
      [style(`{ borderStyle: 'solid', borderWidth: '0 0 2px 0' }`), 'R2'],
      [cls('border-b-(length:--rail)'), 'R2'],
      [cls('group-aria-[current=page]/tab:underline'), 'R1'],
      [cls('hover:underline!'), 'R1'],
      [cls('hover:!underline'), 'R1'],
      [cls('border-b-12'), 'R2'],
      [cls('shadow-[inset_0_calc(-1*var(--w))_0_var(--x)]'), 'R2'],
      [cls('drop-shadow-[0_2px_0_var(--foreground)]'), 'R2'],
      /* …and the same shapes in the other spellings the box reading now sees. */
      ["<a className={current ? 'border-b' : ''} />", 'R2'],
      ["<a className={`border-b ${on ? 'border-foreground' : 'border-transparent'}`} />", 'R2'],
      ["<a className={`border-b ${selected && 'border-primary'}`} />", 'R2'],
      ["<a className={cn('px-3', { 'border-b border-foreground': selected })} />", 'R2'],
      [cls('md:border-2 md:border-t-0 md:border-x-0'), 'R2'],
      [cls('hover:shadow-[0_1px_0_var(--foreground)]'), 'R2'],
      [cls('*:border-b-2'), 'R2'],
      [cls('divide-x-[3px]'), 'R2'],
      [cls('bg-size-[2px_100%]'), 'R3'],
      [cls('border-b-[length:var(--rail)]'), 'R2'],
      [style(`{ borderBottom: 'thick solid' }`), 'R2'],
      [style(`{ backgroundSize: '100% 2px' }`), 'R3'],
      [style(`{ filter: 'drop-shadow(0 3px 0 red)' }`), 'R2'],
      [`.x { border: 2px solid; border-top: 0; border-left: 0; border-right: 0; }`, 'R2', true],
      [`.x { border: 1px solid; border-color: transparent transparent currentColor; border-width: 0 0 3px; }`, 'R2', true],
      [`.tab:hover { @apply border-b; }`, 'R2', true],
      [`.tab { &[aria-current] { border-bottom: 1px solid currentColor; } }`, 'R2', true],
      [`.tab::after { content: ''; position: absolute; inset-inline: 0; bottom: 0; height: 2px; background: currentColor; }`, 'R3', true],
      [`.x { box-shadow: 0 2px 0 var(--foreground); }`, 'R2', true],
      [`.x { filter: drop-shadow(0 -2px 0 red); }`, 'R2', true],
      [`.x { background-size: 100% 0.125rem; }`, 'R3', true],
      [`.x { border-block-end: medium solid; }`, 'R2', true],
      [`.x { border-bottom-width: var(--rail); }`, 'R2', true],
      [`.x { @apply border-2 border-t-0 border-x-0; }`, 'R2', true],
      /* debt #43a, the last two shapes: a computed height on a pseudo-element, a var() side width in a style object */
      [`.tab::after { content: ''; position: absolute; inset-inline: 0; bottom: 0; height: calc(1px * 2); background: currentColor; }`, 'R3', true],
      [cls('relative after:absolute after:inset-x-0 after:bottom-0 after:h-[calc(1px*2)] after:bg-border'), 'R3'],
      [style(`{ borderBottomWidth: 'var(--w)' }`), 'R2'],
      [style(`{ borderInlineStartWidth: 'calc(1px * 3)' }`), 'R2'],
      /* R6 — the landing page's bullet as it stood (app/[locale]/page.tsx:162, 24 Sep 2026), the
         auth card's twin, the round-2 legend swatch, and the other spellings of a dash. */
      [`<span aria-hidden className="mt-2.5 h-px w-4 shrink-0 bg-primary" />`, 'R6'],
      [`<span aria-hidden className="mt-2 h-px w-4 shrink-0 bg-primary" />`, 'R6'],
      [`<span className="inline-block h-[2px] w-3 shrink-0" style={{ background: s.colour }} />`, 'R6'],
      [`<i className="h-0.5 w-3" style={{ backgroundColor: c }} aria-hidden />`, 'R6'],
      [cls('w-px h-3 bg-foreground'), 'R6'],
      [cls('h-1 w-4 rounded-full bg-primary'), 'R6'],
      [cls('h-1.5 w-6 bg-muted-foreground'), 'R6'],
      [cls('h-[0.125rem] w-[12px] bg-current'), 'R6'],
      [cls('h-px w-4 hover:bg-primary'), 'R6'],
      [cls('size-1.5 w-4 bg-primary'), 'R6'],
      [`<li className={\`flex gap-3 \${x}\`}><span className="h-px w-5 bg-border" />{t}</li>`, 'R6'],
      [`.dash { display: inline-block; width: 16px; height: 1px; background: var(--primary); }`, 'R6', true],
      [`.dash { @apply h-px w-4 bg-primary; }`, 'R6', true],
    ]
    for (const [src, rule, css] of fire) expect([...rulesOf(src, css)], src).toContain(rule)

    const quiet: [src: string, css?: boolean][] = [
      [cls('no-underline line-through box-decoration-clone')],
      [cls('border-b border-t divide-y')],
      [cls('shadow-[inset_0_-1px_0_var(--border)] shadow-sm')],
      [cls("after:absolute after:inset-0 after:content-['']")],
      [cls('has-[a:focus-visible]:ring-2 ring-inset outline-2')],
      [style(`{textDecoration:'none'}`)],
      [style(`{textDecoration:'line-through'}`)],
      [style(`{borderBottomWidth:0.4, borderTopWidth:1}`)],
      [cls('data-[state=selected]:bg-muted aria-pressed:bg-accent-ui')],
      [`<Button variant="ghost">x</Button>`],
      [`<Button variant={active ? 'default' : 'ghost'}>x</Button>`],
      [`<Button variant={linkLike ? 'outline' : 'secondary'} />`],
      [`type P = { variant?: 'default' | 'link' }`],
      [cls('[&.active]:bg-accent-ui [.is-current_&]:font-medium [&.active]:border-border')],
      [cls('[.dark_&]:border-b [&.dark]:border-b')],
      [cls('[border-bottom:1px_solid_var(--border)] [box-shadow:inset_0_-1px_0_var(--border)] [background-size:4px_4px]')],
      [cls('[mask-image:linear-gradient(black,transparent)] [--x:2px] [grid-template-columns:1fr_2px]')],
      [`.x{background: linear-gradient(red,red) center / cover no-repeat; background-size: 4px 4px}`, true],
      [style(`{ background: 'url(/a.png) center / 100% 100% no-repeat' }`)],
      [cls('[&_.active]:border-b-0 [&.active]:border-transparent')],
      [`<div>{/* hover:underline */}</div>\n// hover:underline border-l-2`],
      [cls('hover:border-border focus-visible:border-primary')],
      [`.x { text-decoration: none; }`, true],
      [`del { text-decoration: line-through; }`, true],
      /* …and the house shapes that replaced the lines. */
      [cls('rounded-sm font-medium text-foreground box-decoration-clone transition-colors hover:bg-muted')],
      [cls('rounded-md bg-muted px-3 py-2 text-[13px]')],
      [cls('border-transparent bg-accent-ui text-accent-ui-foreground hover:bg-muted aria-pressed:border-transparent')],
      [cls('border-x-2 border-y-4 border-2 border-l-0 border-t-1')],
      [cls('shadow-[inset_0_0_0_1px_var(--border)] shadow-[inset_2px_2px_0_var(--x)]')],
      [cls('pointer-events-none absolute inset-0 z-10 bg-background/60')],
      [cls('relative after:absolute after:inset-x-0 after:-bottom-2 after:h-2')],
      [`<ItemDescription className="m-0">{t('say')}</ItemDescription>\n<Link href="/x">x</Link>`],
      [`<ItemDescription className="m-0" />\n<a href="/x">x</a>`],
      [`<span className="absolute h-px" />\n<i className="bg-border" />`],
      [`.x { clip-path: inset(50%); inset: 0 auto auto 0; box-shadow: inset 0 0 0 1px var(--border), inset 0 -1px 0 var(--border); }`, true],
      [`.x { border-top: 1px solid var(--border); border-left: 0; }`, true],
      /* …and the structure the box reading must leave alone (one per new rule). */
      [cls('border-2 border-t-0')],
      [cls('border-y border-t-transparent')],
      [cls('border-y-2')],
      [cls('border border-transparent aria-[current=page]:border-foreground')],
      [cls('border-b border-transparent hover:bg-muted aria-[current=page]:bg-accent-ui')],
      [cls('[&_tr]:border-b [&>li]:border-b')],
      [cls('border-b md:border-b-0 dark:border-border/50')],
      [cls('shadow-[0_2px_8px_rgba(0,0,0,0.1)] shadow-[0_1px_0_var(--border)] shadow-[0_0_0_1px_var(--sidebar-border)]')],
      [cls('inset-shadow-[0_-1px_0_var(--border)] inset-shadow-sm drop-shadow-sm drop-shadow-[0_1px_2px_rgba(0,0,0,.1)]')],
      [cls('relative after:absolute after:inset-x-0 after:h-2 after:bg-muted before:h-[0.5rem] before:bg-muted')],
      [cls('before:absolute before:inset-0 before:border before:border-border')],
      [cls('bg-[length:4px_4px] bg-[length:200%_100%] bg-size-[auto_100%]')],
      [cls('divide-y divide-border divide-y-reverse divide-x')],
      /* R6 — a dot is square; a fluid line is a divider; an unpainted box is space. */
      [cls('mt-2 size-1.5 shrink-0 rounded-full bg-primary')],
      [cls('size-2 rounded-full')],
      [`<span className="size-2 rounded-full" style={{ background: s.colour }} />`],
      [cls('h-1.5 w-1.5 rounded-full bg-foreground')],
      [cls('h-px w-full bg-border')],
      [cls('h-px flex-1 bg-border')],
      [cls('h-1.5 w-full rounded-full bg-muted')],
      [cls('h-px w-4')],
      [cls('h-4 w-24 shimmer rounded bg-muted')],
      [cls('h-2 w-8 bg-muted')],
      [cls('h-[calc(100%-1.5rem)] w-px bg-border')],
      [cls('relative h-1 w-4 bg-transparent')],
      [`.bar { width: 100%; height: 2px; background: var(--muted); } .dot { width: 6px; height: 6px; background: currentColor; }`, true],
      [cls('border-b-(--my-colour) border-spacing-2 border-collapse border-solid')],
      ["<li className={last ? '' : 'border-b'} />"],
      ["<li className={`py-2 ${i < rows.length - 1 ? 'border-b' : ''}`} />"],
      ["<a className={current ? 'bg-accent-ui text-accent-ui-foreground' : 'hover:bg-muted'} />"],
      ["<a className={`border ${current ? 'border-foreground' : 'border-border'}`} />"],
      [style(`{ borderBottom: '1px solid var(--border)', borderWidth: '1px', boxShadow: '0 1px 2px rgba(0,0,0,.05)', backgroundSize: 'cover' }`)],
      [style(`{ borderWidth: '0 1px', borderTop: 0, borderLeft: 'none' }`)],
      [`.x { border-width: 1px !important; border-style: solid; border-bottom: 1px solid var(--border); border-top: none; }`, true],
      [`.x { border-image: none; background-size: 4px 4px; box-shadow: 0 8px 24px -12px rgba(0,0,0,.3); filter: drop-shadow(0 2px 4px red); }`, true],
      [`.dt tbody tr { @apply border-b; } .dt tbody tr:last-child { border-bottom: 0; } .dt tbody tr:hover { @apply bg-muted/50; }`, true],
      [`.x:hover > .panel { border-width: 1px; border-style: solid; } [data-x] .y { border-width: 0; }`, true],
      [`.bridge::before { content: ''; position: absolute; inset-inline: 0; bottom: 100%; height: 8px; }`, true],
      [`.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; border: 0; }`, true],
      [`.veil::after { content: ''; position: absolute; inset-inline: 0; height: calc(100% - 2px); background: var(--muted); }`, true],
      [`.x { border-bottom: calc(0.5px + 0.5px) solid var(--border); border-top-width: calc(1px); }`, true],
      [style(`{ borderBottomWidth: 'calc(0.5px + 0.5px)' }`)],
      [cls('relative after:absolute after:inset-0 after:h-[calc(100%-2px)] after:bg-muted')],
    ]
    for (const [src, css] of quiet) expect([...rulesOf(src, css)], src).toEqual([])
  })

  it("the founder's sites are clean, each by name so a regression names itself", () => {
    for (const file of ['components/app/market-layout.tsx', 'components/app/page-header.tsx', 'components/app/data-table.tsx', 'components/app/bottom-bar.tsx', 'components/app/toolbar.tsx', 'components/app/work-item.tsx', 'components/app/work-list.tsx', 'components/figure/figure.tsx', 'components/charts/crosshair.tsx', 'app/[locale]/(landing)/page.tsx', GLOBALS]) {
      expect(left(['R1', 'R2', 'R3', 'R4', 'R5', 'R6'], [file]), file).toEqual([])
    }
  })

  it('every LINE_ALLOWANCES entry occurs exactly once in its file and excuses one span holding a live line', () => {
    expect(new Set(LINE_ALLOWANCES.map((a) => a.fragment)).size, 'each allowance has its own fragment').toBe(LINE_ALLOWANCES.length)
    for (const a of LINE_ALLOWANCES) {
      const src = SOURCES.get(a.file)
      expect(src, `${a.file} is scanned`).toBeDefined()
      const span = allowanceSpan(a, src!)
      expect(span, `${a.file}: "${a.fragment}" must occur exactly once — ${a.why}`).not.toBeNull()
      // THIS allowance's span (a file may hold two: the stepper's rail connector and its inline separator, W2-L4).
      const lines = new Set(TREE().get(a.file)!.filter((f) => span !== null && f.index >= span[0] && f.end <= span[1]).map((f) => f.line))
      expect(lines.size, `${a.file}: the allowance must excuse exactly one live line (${a.why})`).toBe(1)
    }
  })

  it('an allowance excuses only its own span: a bar elsewhere in the same file fails, and so does a second copy of the fragment', () => {
    const a = LINE_ALLOWANCES[0]!
    const remaining = (src: string) => scan(src).filter((f) => !excused(a.file, src, f)).length
    const shipped = `export const Rail = () => <div className="${a.fragment}" />`
    expect(scan(shipped).length, 'the fragment is a live line (negative control)').toBeGreaterThan(0)
    expect(remaining(shipped), 'the fragment alone is excused').toBe(0)
    expect(remaining(`${shipped}\nexport const Foot = () => <span className="absolute inset-x-0 bottom-0 h-0.5 bg-foreground" />`), 'a bar elsewhere in the file').toBe(1)
    expect(remaining(`${shipped}\nexport const Twin = () => <div className="${a.fragment}" />`), 'the fragment twice excuses nothing').toBe(2)
  })
})
