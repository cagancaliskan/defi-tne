#!/usr/bin/env tsx
/* THE TYPE-ROLE CODEMOD — Round 4 · Part 1 · Wave 3, lane Y (11 Oct 2026). RUN ONCE, KEPT.

   Rewrites every font-size utility in SCREEN code to the seven type roles of app/globals.css
   (`@theme static`, plan §1.1):

       text-[12px] · text-xs                       → text-caption     12/16
       text-[13px]                                 → text-footnote    13/18
       text-[14px] · text-sm                       → text-body        14/20
       text-[15px] · text-[16px] · text-base       → text-callout     15/22   (text-[14.5px] too: /method)
       text-[17px] · text-lg                       → text-headline    17/24
       text-[20px] · text-[22px] · text-xl         → text-title       20/26
       text-[24px] · text-[28px] · text-2xl        → text-display     24/30

   SCREEN code is house `app/**` and `components/**` (.ts/.tsx) without `components/ui/**` (the
   catalog is installed unmodified, rule 6), `components/report/**` and `app/r/**` (the printed
   report, which has its own type), and `app/[locale]/dev/**` (the gallery) — the same set as
   tests/perimeter/house-style.test.ts. Comments are blanked before scanning, so only code is
   rewritten; a comment that quotes an old class stays as history.

   LEADING. A role carries its own line-height, so a `leading-*` in the same class string that
   equals the role's default is deleted (`text-[12px] leading-4` → `text-caption`). One that
   differs is an OVERRIDE:
     · in components/landing/** and app/[locale]/method/** it is merged into the size as
       `text-callout/6` (the one place an override is allowed, plan §1.1);
     · everywhere else it is DELETED: the role's own line-height wins (plan §1.1 "overrides only
       in landing and /method"). Three exceptions are kept and listed in the report (keepLeading):
       `leading-none`, which is box geometry (a segmented control, a kbd hint, a label pinned
       over a field) rather than a reading rhythm; components/figure/figure.tsx, whose `full`
       row and badge are what the printed report renders (tests/golden/report pins them; the
       report has its own type); and PLAN_PINNED, a leading the plan itself writes (the auth
       field's label row `leading-4`, which the sign-up arithmetic counts at 16 px).
   Only the variant-matched leading is considered (`md:` with `md:`), and a size whose class
   string has no leading simply takes the role's line-height. A size already written as a role
   is paired the same way, so a run over converted code strips what a branch brings back.
   (Wave 3 follow-up, 12 Oct 2026: the first run kept 87 overrides; the second deleted 79.)

   LAYOUT. It is a type move, not a layout-neutral one: a role sets its own line-height, so an old
   `text-[13px]` (or 12, 15) that had no `leading-*` and inherited the body's now takes the role's
   (13px: 20 or 18.57 → 18; 12px: 17.14 → 16; 15px: 20 → 22), and a deleted override (`leading-5`,
   `leading-[21px]`, `leading-8`) is the role's too. Most of this shortens pages by a line's few
   pixels; a `callout` heading that had `leading-5` GROWS 20 → 22. A fold that breaks is fixed at
   its site, not by reverting the codemod. In landing and /method an inherited 20px that must stay
   is written out (`text-callout/5`), as components/landing/questions.tsx does.

   Usage:   tsx scripts/codemods/type-roles.ts            dry run: counts + the kept overrides
            tsx scripts/codemods/type-roles.ts --write    rewrite the files in place
            tsx scripts/codemods/type-roles.ts --map      print the reverse token map as JSON
   The REVERSE TOKEN MAP (`REVERSE`) is what turns a new golden's HTML back into the old one:
   tests/golden and the workspace-kit pins are re-pinned by applying it and diffing. */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.cwd()

export type Role = 'caption' | 'footnote' | 'body' | 'callout' | 'headline' | 'title' | 'display'

/** Each role's own line-height in px (app/globals.css `--text-*--line-height`). */
export const ROLE_LEADING_PX: Record<Role, number> = { caption: 16, footnote: 18, body: 20, callout: 22, headline: 24, title: 26, display: 30 }

/** The size spelled by the old class → its role. */
export const ROLE_OF: Record<string, Role> = {
  '[12px]': 'caption',
  xs: 'caption',
  '[13px]': 'footnote',
  '[14px]': 'body',
  sm: 'body',
  '[14.5px]': 'callout',
  '[15px]': 'callout',
  '[16px]': 'callout',
  base: 'callout',
  '[17px]': 'headline',
  lg: 'headline',
  '[20px]': 'title',
  '[22px]': 'title',
  xl: 'title',
  '[24px]': 'display',
  '[28px]': 'display',
  '2xl': 'display',
}

/** The reverse token map: a role back to the one size it was most often (and in the goldens, only) written as. */
export const REVERSE: Record<Role, string> = {
  caption: 'text-[12px]',
  footnote: 'text-[13px]',
  body: 'text-[14px]',
  callout: 'text-[15px]',
  headline: 'text-[17px]',
  title: 'text-[20px]',
  display: 'text-[24px]',
}

const SIZES = Object.keys(ROLE_OF).map((k) => k.replace(/[[\].]/g, '\\$&')).join('|')
/** A size utility as a whole class token: boundary, optional variant prefix, the size, boundary. */
const SIZE_TOKEN = new RegExp(String.raw`(?<=^|[\s"'\`}{(,])(?<prefix>[^\s"'\`]*?:)?text-(?<size>${SIZES})(?=$|[\s"'\`}),])`, 'g')

/** Source with comments blanked to spaces — the same blanking tests/perimeter/house-style.test.ts scans. */
export function blank(file: string, src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])(\/\/.*)$/gm, (_m, a: string, b: string) => (file.endsWith('.css') ? _m : a + ' '.repeat(b.length)))
}

export const isScreen = (rel: string) =>
  /\.(ts|tsx)$/.test(rel) &&
  (rel.startsWith('app/') || rel.startsWith('components/')) &&
  !rel.startsWith('components/ui/') &&
  !rel.startsWith('components/report/') &&
  !rel.startsWith('app/r/') &&
  !rel.startsWith('app/[locale]/dev/')

/** Landing and /method may carry a line-height override, written `text-callout/6`. */
export const overridesAllowed = (rel: string) => rel.startsWith('components/landing/') || rel.startsWith('app/[locale]/method/')

/** A leading utility's value in px, or null when it is a ratio or a name. */
function leadingPx(value: string): number | null {
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * 4
  const px = /^\[(\d+(?:\.\d+)?)px\]$/.exec(value)
  return px ? Number(px[1]) : null
}

/** The `/…` modifier for a leading value (`6`, `[21px]`, `[1.6]`, `tight`). */
const modifier = (value: string) => `/${value}`

/** Files whose overrides are what the PRINTED report renders (screen and paper share the markup). */
export const PRINT_SHARED = ['components/figure/figure.tsx']
/** Leadings the plan writes by name. components/auth/field.tsx: PART1-PLAN §2 "label row + `*`
 *  leading-4" — the sign-up arithmetic (578 ≤ 617 at 390 px) counts each label row at 16 px. */
export const PLAN_PINNED: Record<string, string[]> = { 'components/auth/field.tsx': ['4'] }
/** An override outside landing and /method that is kept: box geometry, markup paper shares, or the plan's own. */
export const keepLeading = (rel: string, value: string) => value === 'none' || PRINT_SHARED.includes(rel) || (PLAN_PINNED[rel]?.includes(value) ?? false)

const ROLES = Object.keys(ROLE_LEADING_PX).join('|')
/** A role already written (no `/…` modifier): paired with its leading like an old size. */
const ROLE_TOKEN = new RegExp(String.raw`(?<=^|[\s"'\`}{(,])(?<prefix>[^\s"'\`]*?:)?text-(?<role>${ROLES})(?=$|[\s"'\`}),])`, 'g')

export type Kept = { file: string; line: number; text: string }
export type Result = {
  out: string
  replaced: number
  leadingDeleted: number
  leadingMerged: number
  /** Overrides outside landing and /method deleted: the role's own line-height wins. */
  leadingStripped: number
  kept: Kept[]
  unmapped: string[]
}

/** Rewrite one file's source. Pure: nothing is read or written here. */
export function transform(rel: string, src: string): Result {
  const code = blank(rel, src)
  const edits: { at: number; end: number; text: string }[] = []
  const kept: Kept[] = []
  const unmapped: string[] = []
  let leadingDeleted = 0
  let leadingMerged = 0
  let leadingStripped = 0
  let replaced = 0

  // String literals, left to right on the blanked code; a template literal is one literal, `${…}` and all.
  // Quotes and double quotes end at the line (JSX text has stray apostrophes); only a backtick may run on.
  const literal = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/g
  for (const lit of code.matchAll(literal)) {
    const base = lit.index as number
    const body = lit[0]
    // Old sizes (rewritten) and roles already written (left, but their leading is paired too).
    const sizes = [
      ...[...body.matchAll(SIZE_TOKEN)].map((m) => ({ m, prefix: m.groups?.prefix ?? '', role: ROLE_OF[m.groups?.size as string], old: true })),
      ...[...body.matchAll(ROLE_TOKEN)].map((m) => ({ m, prefix: m.groups?.prefix ?? '', role: m.groups?.role as Role, old: false })),
    ]
    if (!sizes.length) continue
    // The variant prefixes that appear more than once cannot be paired with a leading: skip their leading.
    const perPrefix = new Map<string, number>()
    for (const s of sizes) perPrefix.set(s.prefix, (perPrefix.get(s.prefix) ?? 0) + 1)

    for (const { m: s, prefix, role, old } of sizes) {
      const start = base + (s.index as number)
      const sizeEnd = start + s[0].length
      let text = `${prefix}text-${role}`
      if (perPrefix.get(prefix) === 1) {
        const re = new RegExp(String.raw`(?<=^|[\s"'\`}{(,])${prefix.replace(/[[\]\\^$.*+?()|{}]/g, '\\$&')}leading-(?<value>[^\s"'\`}),]+)(?=$|[\s"'\`}),])`, 'g')
        for (const l of body.matchAll(re)) {
          // A prefixless leading must not be read inside a prefixed one (`md:leading-5` is not `leading-5`).
          const before = body.slice(0, l.index as number)
          if (prefix === '' && /[^\s"'`}{(,]$/.test(before)) continue
          const value = l.groups?.value as string
          const lStart = base + (l.index as number)
          const lEnd = lStart + l[0].length
          const px = leadingPx(value)
          if (px === ROLE_LEADING_PX[role]) {
            // Delete the leading and one adjoining space.
            const eatBefore = src[lStart - 1] === ' '
            edits.push({ at: eatBefore ? lStart - 1 : lStart, end: eatBefore ? lEnd : lEnd + (src[lEnd] === ' ' ? 1 : 0), text: '' })
            leadingDeleted++
          } else if (overridesAllowed(rel)) {
            text += modifier(value)
            const eatBefore = src[lStart - 1] === ' '
            edits.push({ at: eatBefore ? lStart - 1 : lStart, end: eatBefore ? lEnd : lEnd + (src[lEnd] === ' ' ? 1 : 0), text: '' })
            leadingMerged++
          } else if (keepLeading(rel, value)) {
            const line = src.slice(0, lStart).split('\n').length
            kept.push({ file: rel, line, text: `${prefix}text-${role} + ${l[0]} (default ${ROLE_LEADING_PX[role]}px)` })
          } else {
            const eatBefore = src[lStart - 1] === ' '
            edits.push({ at: eatBefore ? lStart - 1 : lStart, end: eatBefore ? lEnd : lEnd + (src[lEnd] === ' ' ? 1 : 0), text: '' })
            leadingStripped++
          }
        }
      }
      if (!old && text === s[0]) continue
      edits.push({ at: start, end: sizeEnd, text })
      if (old) replaced++
    }
  }

  // Apply back to front; overlapping edits cannot occur (a leading and a size are disjoint tokens).
  let out = src
  for (const e of edits.sort((a, b) => b.at - a.at)) out = out.slice(0, e.at) + e.text + out.slice(e.end)

  // Anything the size regex saw but ROLE_OF does not know stays, and is reported.
  for (const m of code.matchAll(/(?<=^|[\s"'`}{(,])[^\s"'`]*?:?text-(\[\d+(?:\.\d+)?px\]|xs|sm|base|lg|xl|[2-9]xl)(?=$|[\s"'`}),/])/g)) {
    if (!(m[1] in ROLE_OF)) unmapped.push(`${rel}: ${m[0]}`)
  }
  return { out, replaced, leadingDeleted, leadingMerged, leadingStripped, kept, unmapped }
}

/** The reverse map as a function: every role utility back to a pixel size (the golden proof). */
export function reverseRoles(html: string): string {
  return html.replace(/(?<![\w-])text-(caption|footnote|body|callout|headline|title|display)(?![\w-])/g, (_m, r: Role) => REVERSE[r])
}

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(relative(ROOT, p))
  }
}

function main() {
  if (process.argv.includes('--map')) {
    console.log(JSON.stringify(REVERSE, null, 2))
    return
  }
  const write = process.argv.includes('--write')
  const all: string[] = []
  walk(join(ROOT, 'app'), all)
  walk(join(ROOT, 'components'), all)
  const files = all.filter(isScreen).sort()
  let changed = 0
  let replaced = 0
  let deleted = 0
  let merged = 0
  let stripped = 0
  const kept: Kept[] = []
  const unmapped: string[] = []
  for (const rel of files) {
    const src = readFileSync(join(ROOT, rel), 'utf8')
    const r = transform(rel, src)
    kept.push(...r.kept)
    unmapped.push(...r.unmapped)
    if (r.out === src) continue
    changed++
    replaced += r.replaced
    deleted += r.leadingDeleted
    merged += r.leadingMerged
    stripped += r.leadingStripped
    if (write) writeFileSync(join(ROOT, rel), r.out)
  }
  console.log(`${write ? 'rewrote' : 'would rewrite'} ${changed} of ${files.length} screen files: ${replaced} size utilities → roles, ${deleted} default leadings deleted, ${merged} overrides merged (landing, /method), ${stripped} overrides deleted elsewhere`)
  console.log(`${kept.length} leading override(s) kept outside landing and /method (leading-none, print-shared, plan-pinned):`)
  for (const k of kept) console.log(`  ${k.file}:${k.line}  ${k.text}`)
  console.log(`${unmapped.length} size utilit(ies) with no role (left as written):`)
  for (const u of unmapped) console.log(`  ${u}`)
}

if (process.argv[1]?.endsWith('type-roles.ts')) main()
