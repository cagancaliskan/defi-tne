/* The Pixel Flow Field, as installed (the landing rebuild, part 5e, 17 Oct 2026, lane L5E-CLOSE; docs/ui-rules.md §5,
   "educalvolpz/pixel-flow-field #30145"). The founder chose it for the closing from the catalog's candidates ("pixel
   flow field may be good"); components/ui/pixel-flow-field.tsx is the MCP payload's `component.componentCode`
   (mcp__plugin_21st_21st__get_component, id 30145) BYTE FOR BYTE, and CLAUDE.md rule 16 says it is never edited. This
   pins the file's sha256, the precedent being the house's pinned renders (tests/unit/components/app/workspace-kit.test.ts
   `sha`): a later edit — a gate's minimal one, or a re-install — must re-record the hash here AND in docs/ui-rules.md
   §5 (a Named deviation if it is an edit), never silently.

   Held: the hash; the payload's shape (one default export, the props the closing passes, the three imports it was
   shipped with and no other); that the dependencies it needs are the house's (`motion` is installed, `cn` is
   `@/lib/utils`); and that only the closing uses it, through `next/dynamic`. */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const FILE = join(ROOT, 'components', 'ui', 'pixel-flow-field.tsx')
/** sha256 of components/ui/pixel-flow-field.tsx as written from the payload, 17 Oct 2026 (`shasum -a 256`). */
export const PIXEL_FLOW_FIELD_SHA256 = 'd182bafbf1b16b2c7da3ca3c5b7f11d288e0c4fe90784570d0e0252fe143ac99'

const src = readFileSync(FILE, 'utf8')

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(relative(ROOT, p))
  }
  return out
}

describe('components/ui/pixel-flow-field.tsx — 21st.dev #30145, byte for byte', () => {
  it('its sha256 is the one recorded at install (an edit re-records it here and in docs/ui-rules.md §5)', () => {
    expect(createHash('sha256').update(readFileSync(FILE)).digest('hex')).toBe(PIXEL_FLOW_FIELD_SHA256)
  })

  it('the payload\'s shape: a client file, three imports, one default export, the props the closing passes', () => {
    expect(src.startsWith('"use client";\n')).toBe(true)
    expect([...src.matchAll(/^import [^\n]* from "([^"]+)";$/gm)].map((m) => m[1])).toEqual(['@/lib/utils', 'motion/react', 'react'])
    expect(src).toMatch(/\nexport default PixelFlowField;\n$/)
    for (const prop of ['cellSize', 'children', 'className', 'colors', 'gap', 'paused', 'pointerRadius', 'pointerStrength', 'scatter', 'shape', 'speed', 'src', 'text', 'weight'])
      expect(src, prop).toMatch(new RegExp(`\\n  ${prop}\\?: `))
    // The behaviour the closing relies on (docs/ui-rules.md §5): one re-form on the first run, the gates, the still frame.
    for (const k of ['const REFORM_MS = 1750;', 'const MAX_CELLS = 14_000;', 'const MIN_COLS = 44;', 'const FIELD_ALPHA = 0.24;', 'new IntersectionObserver(', '"visibilitychange"', 'drawResolved', 'aria-hidden="true"'])
      expect(src, k).toContain(k)
  })

  it('what it needs is the house\'s: `motion` is a dependency, `cn` is @/lib/utils', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { dependencies: Record<string, string> }
    expect(pkg.dependencies.motion).toBeTruthy()
    expect(readFileSync(join(ROOT, 'lib', 'utils.ts'), 'utf8')).toMatch(/\bcn\b/)
  })

  it('only the closing imports it, and only through next/dynamic (its own chunk, never in the hero\'s bundle)', () => {
    const users = walk(join(ROOT, 'app'))
      .concat(walk(join(ROOT, 'components')), walk(join(ROOT, 'lib')))
      .filter((f) => /['"]@\/components\/ui\/pixel-flow-field['"]/.test(readFileSync(join(ROOT, f), 'utf8')))
    expect(users).toEqual(['components/landing/closing-scene.tsx'])
    const scene = readFileSync(join(ROOT, users[0]!), 'utf8')
    expect(scene).toContain("dynamic(() => import('@/components/ui/pixel-flow-field'), { ssr: false })")
    expect(scene, 'no static import').not.toMatch(/^import [^\n]*pixel-flow-field/m)
  })
})
