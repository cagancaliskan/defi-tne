/* Charts spec §8.3 — what a chart may never draw or read, as a static scan of the chart code
   K-charts owns: components/charts/{technical,simple}/** and components/charts/{series-chart,
   chart-link,chart-mode-memory}.tsx. None of it may name

     · `text-signal`             amber reaches the DOM only through <Figure>/<FigureCell>, where the
                                 amber gate sees it (C5, critique 1 A4) — never hand-written;
     · `backdrop-blur`           no frosted, translucent floating panel on a chart (critique 2 C3);
     · `Date.now` / `new Date`   no clock: `today` and every stamp come from the server (rule 4);
     · `setInterval`             nothing is live; a ticking value is a fabricated observation;
     · `innerHTML`               a note is painted with fillText and listed as a text node;
     · a hex colour or a Tailwind palette hue class — every colour is a theme token (C13);
     · `<abbr`                   O H L C are plain letters: an <abbr> draws a dotted underline;

   and app/globals.css declares no `--plot-` token (no new colour, §5.3).

   SCOPE. The house SVG charts that predate the chart spec (components/charts/{line-chart,
   area-chart,…}; funnel.tsx was deleted with debt register #27) are not K-charts' files. They
   stay under lint:tokens and the P0 gates; this test covers the files the chart spec builds.
   Comments are blanked first, so a rule quoted in prose is not a hit. Negative controls at the
   foot prove each rule fires. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const TREES = ['components/charts/technical', 'components/charts/simple']
const FILES_ALSO = ['components/charts/series-chart.tsx', 'components/charts/chart-link.tsx', 'components/charts/chart-mode-memory.tsx']

function walk(dir: string, out: string[] = []): string[] {
  const abs = join(ROOT, dir)
  if (!existsSync(abs)) return out
  for (const e of readdirSync(abs)) {
    const rel = `${dir}/${e}`
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out)
    else if (/\.(ts|tsx|css)$/.test(e)) out.push(rel)
  }
  return out
}

/** Comments blanked (newlines kept); strings kept — a class name lives in a string. */
function code(src: string): string {
  let out = ''
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!
    if (c === "'" || c === '"' || c === '`') {
      const q = c
      let j = i + 1
      while (j < src.length && src[j] !== q) j += src[j] === '\\' ? 2 : 1
      out += src.slice(i, j + 1)
      i = j
    } else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2)
      const stop = end < 0 ? src.length : end + 2
      out += src.slice(i, stop).replace(/[^\n]/g, ' ')
      i = stop - 1
    } else if (c === '/' && src[i + 1] === '/' && (i === 0 || !/[:\\]/.test(src[i - 1]!))) {
      const end = src.indexOf('\n', i)
      const stop = end < 0 ? src.length : end
      out += ' '.repeat(stop - i)
      i = stop - 1
    } else out += c
  }
  return out
}

const PALETTE = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
export const RULES: { name: string; re: RegExp }[] = [
  { name: 'hand-written amber (text-signal)', re: /(?<![\w-])text-signal\b/ },
  { name: 'backdrop-blur', re: /(?<![\w-])backdrop-blur\b/ },
  { name: 'Date.now', re: /\bDate\.now\s*\(/ },
  { name: 'new Date', re: /\bnew\s+Date\s*\(/ },
  { name: 'setInterval', re: /\bsetInterval\s*\(/ },
  { name: 'innerHTML', re: /\binnerHTML\b|dangerouslySetInnerHTML/ },
  { name: 'hex colour', re: /(?<![\w&#/-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/ },
  { name: 'palette hue class', re: new RegExp(String.raw`(?<![\w-])(?:[\w-]+:)*(?:text|bg|border|ring|fill|stroke|outline|from|to|via|decoration|shadow|accent|caret)-(?:${PALETTE})-\d{2,3}\b`) },
  { name: '<abbr>', re: /<abbr\b/ },
]

export function findings(file: string, src: string): string[] {
  const text = code(src)
  const out: string[] = []
  for (const r of RULES) {
    const m = r.re.exec(text)
    if (m) out.push(`${file}:${text.slice(0, m.index).split('\n').length} ${r.name}: ${m[0]}`)
  }
  return out
}

const FILES = [...TREES.flatMap((d) => walk(d)), ...FILES_ALSO.filter((f) => existsSync(join(ROOT, f)))]

describe('Charts §8.3 · what a chart may never draw or read', () => {
  it('scans the Technical workspace', () => {
    expect(FILES.some((f) => f.startsWith('components/charts/technical/'))).toBe(true)
  })

  it('no chart file names a forbidden mark, clock or sink', () => {
    const all = FILES.flatMap((f) => findings(f, readFileSync(join(ROOT, f), 'utf8')))
    expect(all, all.join('\n')).toEqual([])
  })

  it('app/globals.css declares no --plot- token', () => {
    expect(readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')).not.toMatch(/--plot-/)
  })

  it('negative controls: every rule fires, and prose, anchors and greys stay quiet', () => {
    const fires = (s: string) => findings('x.tsx', s).length
    expect(fires(`<span className="text-signal">x</span>`)).toBe(1)
    expect(fires(`className="backdrop-blur-sm"`)).toBe(1)
    expect(fires(`const t = Date.now()`)).toBe(1)
    expect(fires(`const d = new Date()`)).toBe(1)
    expect(fires(`setInterval(() => {}, 1000)`)).toBe(1)
    expect(fires(`el.innerHTML = note`)).toBe(1)
    expect(fires(`const c = '#e11d48'`)).toBe(1)
    expect(fires(`className="hover:text-green-600"`)).toBe(1)
    expect(fires(`<abbr title="Open">O</abbr>`)).toBe(1)
    expect(fires(`/* never text-signal, never new Date() */ const x = 1`)).toBe(0)
    expect(fires(`// setInterval is banned\nconst y = 2`)).toBe(0)
    expect(fires(`href={\`\${methodHref}#candles-v0\`}`)).toBe(0)
    expect(fires(`className="text-muted-foreground bg-muted text-zinc-500"`)).toBe(0)
  })
})
