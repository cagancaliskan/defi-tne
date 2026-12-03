/* Token-level helpers shared by the gate scripts: blank comment bodies (preserving
   offsets), list string literals, walk directories.

   The website's version drove the TypeScript scanner naively; that mis-scans a regex
   literal (`/…/` is a SlashToken until rescanned) and a template substitution (`}` must
   be rescanned as TemplateMiddle/Tail), so a file with either could desynchronise and
   report a comment as prose. This version rescans both, the way the parser does.

   Comments are not a surface — they are stripped from the build and no reader ever sees
   them. Scanning them fires on every line that EXPLAINS why a word is banned. `keep` is
   tested against each comment body; a matching comment is NOT blanked (the copy gate
   passes the unfilled-placeholder pattern so `{{TR_DENYLIST_PENDING}}` fails everywhere). */
import { readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import ts from 'typescript'

const K = ts.SyntaxKind

/** Tokens after which a `/` cannot start a regex literal. */
const NO_REGEX_AFTER = new Set<ts.SyntaxKind>([
  K.Identifier, K.PrivateIdentifier, K.NumericLiteral, K.BigIntLiteral, K.StringLiteral,
  K.NoSubstitutionTemplateLiteral, K.TemplateTail, K.RegularExpressionLiteral, K.CloseParenToken,
  K.CloseBracketToken, K.CloseBraceToken, K.ThisKeyword, K.TrueKeyword, K.FalseKeyword, K.NullKeyword,
  K.SuperKeyword, K.PlusPlusToken, K.MinusMinusToken, K.GreaterThanToken,
])

type Tok = { kind: ts.SyntaxKind; start: number; end: number; value: string }

/** Every token in a TS/TSX file with regex and template rescans applied. */
export function tokens(src: string): Tok[] {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, src)
  const out: Tok[] = []
  let prev: ts.SyntaxKind = K.Unknown
  let depth = 0
  const tpl: number[] = [] // brace depth at which each open template substitution started
  let token = scanner.scan()
  while (token !== K.EndOfFileToken) {
    if ((token === K.SlashToken || token === K.SlashEqualsToken) && !NO_REGEX_AFTER.has(prev)) {
      token = scanner.reScanSlashToken()
    }
    if (token === K.OpenBraceToken) depth++
    else if (token === K.CloseBraceToken) {
      if (tpl.length && tpl[tpl.length - 1] === depth) {
        token = scanner.reScanTemplateToken(false)
        if (token === K.TemplateTail) tpl.pop()
      } else depth--
    }
    if (token === K.TemplateHead) tpl.push(depth)
    out.push({ kind: token, start: scanner.getTokenStart(), end: scanner.getTokenEnd(), value: scanner.getTokenValue() })
    if (token !== K.WhitespaceTrivia && token !== K.NewLineTrivia && token !== K.SingleLineCommentTrivia && token !== K.MultiLineCommentTrivia) prev = token
    token = scanner.scan()
  }
  return out
}

export function blankTsComments(src: string, keep?: RegExp): string {
  const out = src.split('')
  for (const t of tokens(src)) {
    if (t.kind === K.SingleLineCommentTrivia || t.kind === K.MultiLineCommentTrivia) {
      const body = src.slice(t.start, t.end)
      if (keep && keep.test(body)) continue
      for (let i = t.start; i < t.end; i++) if (out[i] !== '\n') out[i] = ' '
    }
  }
  return out.join('')
}

/** `/* … *​/` in SQL and CSS; `-- …` in SQL only (in CSS `--` starts a custom property). */
export function blankSqlOrCssComments(src: string, keep?: RegExp, sql = false): string {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => (keep && keep.test(m) ? m : m.replace(/[^\n]/g, ' ')))
  if (sql) out = out.replace(/--[^\n]*/g, (m) => (keep && keep.test(m) ? m : m.replace(/[^\n]/g, ' ')))
  return out
}

export function blankComments(file: string, src: string, keep?: RegExp): string {
  if (/\.(ts|tsx|mts|js|mjs)$/.test(file)) return blankTsComments(src, keep)
  if (/\.sql$/.test(file)) return blankSqlOrCssComments(src, keep, true)
  if (/\.css$/.test(file)) return blankSqlOrCssComments(src, keep, false)
  return src
}

/** Every string literal / template chunk in a TS file, with its start offset. */
export function stringLiterals(src: string): { text: string; start: number }[] {
  return tokens(src)
    .filter((t) => t.kind === K.StringLiteral || t.kind === K.NoSubstitutionTemplateLiteral || t.kind === K.TemplateHead || t.kind === K.TemplateMiddle || t.kind === K.TemplateTail)
    .map((t) => ({ text: t.value, start: t.start }))
}

export function lineOf(src: string, pos: number): { line: number; col: number } {
  const upto = src.slice(0, pos)
  const line = upto.split('\n').length
  return { line, col: pos - upto.lastIndexOf('\n') }
}

export function walk(dir: string, opts: { skipDirs: Set<string>; exts: Set<string> }, acc: string[] = []): string[] {
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return acc
  }
  for (const e of entries) {
    if (opts.skipDirs.has(e) || e.startsWith('.')) continue
    const p = join(dir, e)
    if (statSync(p).isDirectory()) walk(p, opts, acc)
    else if (opts.exts.has(extname(p))) acc.push(p)
  }
  return acc
}
