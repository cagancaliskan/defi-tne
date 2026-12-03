/* The source lexer the perimeter tests share — moved unchanged out of
   tests/perimeter/no-coloured-edges.test.ts on 24 Sep 2026 so that
   tests/perimeter/no-underlines.test.ts reads source the same way: comments blanked (every
   newline kept, so a finding's line is the file's own), strings and template text marked. */

export type Lexed = { text: string; inString: Uint8Array }

/** Comments blanked to spaces with every newline kept (so a finding's line is the file's own),
 *  and a mask of the characters that are string or template TEXT (a template's `${…}` is code).
 *  A walk, not a regex: the first version blanked everything after a `//` inside a string. A
 *  '…' or "…" string ends at its line — an apostrophe in JSX text opens one that must not
 *  swallow the file — and a `/` where a regex literal can begin skips the literal, so `/['"]/`
 *  opens nothing. CSS has block comments only. Every mistake this can make leaves a comment in
 *  (over-reporting), never blanks code. */
export function lex(src: string, css = false): Lexed {
  const out = src.split('')
  const inString = new Uint8Array(src.length)
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' '
  }
  const holes: number[] = []
  let brace = 0
  let mode: 'code' | "'" | '"' | '`' = 'code'
  let last = ''
  let i = 0
  while (i < src.length) {
    const ch = src[i]!
    const nx = src[i + 1]
    if (mode === "'" || mode === '"') {
      if (ch === '\n') {
        mode = 'code'
        i++
        continue
      }
      inString[i] = 1
      if (ch === '\\') {
        if (nx !== '\n') inString[i + 1] = 1
        i += 2
        continue
      }
      if (ch === mode) {
        mode = 'code'
        last = ch
      }
      i++
      continue
    }
    if (mode === '`') {
      if (ch === '\\') {
        inString[i] = 1
        inString[i + 1] = 1
        i += 2
        continue
      }
      if (ch === '$' && nx === '{') {
        holes.push(brace)
        brace++
        mode = 'code'
        last = '{'
        i += 2
        continue
      }
      inString[i] = 1
      if (ch === '`') {
        mode = 'code'
        last = '`'
      }
      i++
      continue
    }
    if (ch === '/' && nx === '*') {
      const end = src.indexOf('*/', i + 2)
      const stop = end < 0 ? src.length : end + 2
      blank(i, stop)
      i = stop
      continue
    }
    if (!css && ch === '/' && nx === '/' && src[i - 1] !== ':') {
      const end = src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i)
      blank(i, end)
      i = end
      continue
    }
    if (!css && ch === '/' && (last === '' || '(,=:[!&|?;{'.includes(last))) {
      let k = i + 1
      let cls = false
      for (; k < src.length && src[k] !== '\n'; k++) {
        const c = src[k]
        if (c === '\\') k++
        else if (cls) cls = c !== ']'
        else if (c === '[') cls = true
        else if (c === '/') break
      }
      if (src[k] === '/') {
        for (let q = i; q <= k; q++) inString[q] = 1
        i = k + 1
        while (/[a-z]/i.test(src[i] ?? '')) i++
        last = '/'
        continue
      }
    }
    if (ch === "'" || ch === '"' || (!css && ch === '`')) {
      mode = ch as "'" | '"' | '`'
      inString[i] = 1
      i++
      continue
    }
    if (ch === '{') brace++
    else if (ch === '}') {
      brace--
      if (holes.length && brace === holes[holes.length - 1]) {
        holes.pop()
        mode = '`'
        i++
        continue
      }
    }
    if (!/\s/.test(ch)) last = ch
    i++
  }
  return { text: out.join(''), inString }
}
